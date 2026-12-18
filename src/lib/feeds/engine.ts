import * as store from '../storage';
import type { FeedItem, SourceConfig, Topic } from '../types';
import { isWebUrl, normUrl, safeUrl } from '../url';
import { matcher } from '../interests';
import { ADAPTERS } from './adapters';
import { FEED_URL_FIXES, topicAliases } from './presets';
import type { RawItem } from './types';

const HOUR = 36e5;

export function sourceOrigins(src: SourceConfig): string[] {
  return ADAPTERS[src.type]?.origins(src.params) ?? [];
}

/** Build topic matchers */
export function topicMatchers(topics: Topic[]) {
  return topics.filter(t => t.enabled && t.keywords.length)
    .map(t => ({ name: t.name, ms: matcher([...new Set([...t.keywords, ...topicAliases(t.id)])]) }));
}

/** Whether an item is Chinese: the title has enough CJK characters */
export function isZh(it: { title: string }): boolean {
  const n = it.title.match(/[\u4e00-\u9fff]/g)?.length || 0;
  return n >= 4 || n / Math.max(1, it.title.length) > 0.3;
}

/**
 * Reorder to a target share of Chinese items (order within each language is kept). share=0 means no change;
 * when one language runs out, fill with the other.
 */
export function mixByLang<T extends { title: string }>(sorted: T[], share: number): T[] {
  if (!share || share <= 0) return sorted;
  const zh: T[] = [], en: T[] = [];
  for (const x of sorted) (isZh(x) ? zh : en).push(x);
  if (!zh.length || !en.length) return sorted;
  const out: T[] = [];
  let zi = 0, ei = 0;
  while (zi < zh.length || ei < en.length) {
    const wantZh = zi < Math.round(share * (out.length + 1));
    if ((wantZh && zi < zh.length) || ei >= en.length) out.push(zh[zi++]);
    else out.push(en[ei++]);
  }
  return out;
}

export function scoreItem(raw: RawItem, tms: ReturnType<typeof topicMatchers>): { matched: string[]; base: number } {
  const text = ` ${raw.title} ${raw.summary || ''} `.toLowerCase();
  const titleText = ` ${raw.title} `.toLowerCase();
  const matched: string[] = [];
  let base = 0;
  for (const t of tms) {
    if (t.ms.some(m => m.test(titleText))) {
      matched.push(t.name);
      base += 12;
    } else if (t.ms.some(m => m.test(text))) {
      matched.push(t.name);
      base += 6;
    }
  }
  base += Math.log10((raw.points || 0) + 1) * 4 + Math.log10((raw.comments || 0) + 1) * 2;
  return { matched, base };
}

/** Per-source include/exclude regexes and minimum popularity; invalid regexes are ignored */
export function compileRules(src: SourceConfig) {
  const re = (p?: string) => { try { return p?.trim() ? new RegExp(p, 'i') : null; } catch { return null; } };
  return { include: re(src.rules?.include), exclude: re(src.rules?.exclude), minPoints: Number(src.rules?.minPoints) || 0 };
}

function passesRules(raw: RawItem, r: ReturnType<typeof compileRules>): boolean {
  const text = `${raw.title} ${raw.summary || ''}`;
  if (r.include && !r.include.test(text)) return false;
  if (r.exclude && r.exclude.test(text)) return false;
  return !(r.minPoints && (raw.points ?? 0) < r.minPoints);
}

/** Display score = base score × time decay (halves roughly every 36 hours) */
export function displayScore(it: FeedItem, now = Date.now()): number {
  const age = Math.max(0, (now - (it.publishedAt || it.fetchedAt)) / HOUR);
  return (it.baseScore + 1) / Math.pow(1 + age / 36, 1.2);
}

/** Fetch all enabled sources, merge and dedupe, then store. Callable from pages and the background (Web Locks prevent re-entry) */
export async function refreshFeeds(opts: { onlyIds?: string[] } = {}): Promise<{ added: number; errors: number }> {
  return navigator.locks.request('feed-refresh', { ifAvailable: true }, async lock => {
    if (!lock) return { added: 0, errors: 0 };
    let [sources, topics, settings] = await Promise.all([store.get('sources'), store.get('topics'), store.get('settings')]);
    // Fix feed URLs that no longer work
    if (sources.some(x => FEED_URL_FIXES[x.params.url])) {
      sources = await store.update('sources', l => l.map(x => {
        const fix = FEED_URL_FIXES[x.params.url];
        if (!fix) return x;
        return typeof fix === 'string' ? { ...x, params: { ...x.params, url: fix } } : { ...x, name: fix.name, params: { ...x.params, url: fix.url } };
      }));
    }
    const prevErrors = (await store.get('feedMeta')).errors || {};
    const backingOff = (id: string) => {
      const e = prevErrors[id];
      if (!e || (e.count || 1) < 3 || opts.onlyIds) return false; // a manual refresh of one source always tries
      return Date.now() - e.at < Math.min(24, 2 ** ((e.count || 1) - 3)) * HOUR;
    };
    const targets = sources.filter(s => s.enabled && (!opts.onlyIds || opts.onlyIds.includes(s.id)) && !backingOff(s.id));
    await store.update('feedMeta', m => ({ ...m, running: true }));

    const tms = topicMatchers(topics);
    const mutes = settings.muteWords.map(w => w.toLowerCase()).filter(Boolean);
    const now = Date.now();
    const errors: Record<string, { message: string; at: number; count?: number }> = {};
    const fresh: FeedItem[] = [];

    // Fetch sources on the same site sequentially to avoid rate limits (e.g. Reddit, GitHub)
    const groups = new Map<string, SourceConfig[]>();
    for (const src of targets) {
      const key = ADAPTERS[src.type]?.origins(src.params)[0] || src.id;
      groups.set(key, [...(groups.get(key) || []), src]);
    }
    const fetchOne = async (src: SourceConfig) => {
      const adapter = ADAPTERS[src.type];
      if (!adapter) return;
      try {
        const origins = adapter.origins(src.params);
        if (origins.length && !(await chrome.permissions.contains({ origins }))) throw new Error('permission');
        const raws = await adapter.fetch(src.params);
        const rules = compileRules(src);
        for (const raw of raws.slice(0, 80)) {
          if (!isWebUrl(raw.url)) continue;
          const lower = `${raw.title} ${raw.summary || ''}`.toLowerCase();
          if (mutes.some(w => lower.includes(w))) continue;
          const { matched, base } = scoreItem(raw, tms);
          if (src.filter && matched.length === 0) continue;
          if (!passesRules(raw, rules)) continue;
          fresh.push({
            id: normUrl(raw.url),
            url: raw.url,
            title: raw.title,
            summary: raw.summary,
            author: raw.author,
            publishedAt: raw.publishedAt && raw.publishedAt <= now + HOUR ? raw.publishedAt : now,
            fetchedAt: now,
            points: raw.points,
            comments: raw.comments,
            commentsUrl: safeUrl(raw.commentsUrl),
            image: safeUrl(raw.image),
            sourceIds: [src.id],
            sourceNames: [src.name],
            matched,
            baseScore: base,
          });
        }
      } catch (e) {
        errors[src.id] = { message: (e as Error).message || String(e), at: now, count: (prevErrors[src.id]?.count || 0) + 1 };
      }
    };
    await Promise.all([...groups.values()].map(async list => {
      for (const [i, src] of list.entries()) {
        if (i > 0) await new Promise(r => setTimeout(r, 1500));
        await fetchOne(src);
      }
    }));

    let added = 0;
    const cutoff = now - settings.feedRetentionDays * 864e5;
    await store.update('feedItems', old => {
      const map = new Map(old.filter(x => x.fetchedAt >= cutoff || x.publishedAt >= cutoff).map(x => [x.id, x]));
      for (const it of fresh) {
        const prev = map.get(it.id);
        if (!prev) {
          map.set(it.id, it);
          added++;
          continue;
        }
        // Same item from several sources: merge sources, keep the highest popularity, rescore
        const sourceIds = [...new Set([...prev.sourceIds, ...it.sourceIds])];
        const sourceNames = [...new Set([...prev.sourceNames, ...it.sourceNames])];
        const points = Math.max(prev.points || 0, it.points || 0) || undefined;
        const comments = Math.max(prev.comments || 0, it.comments || 0) || undefined;
        const matched = [...new Set([...prev.matched, ...it.matched])];
        map.set(it.id, {
          ...prev, points, comments, matched, sourceIds, sourceNames,
          commentsUrl: prev.commentsUrl || it.commentsUrl,
          summary: prev.summary || it.summary,
          image: prev.image || it.image,
          baseScore: Math.max(prev.baseScore, it.baseScore) + (sourceIds.length - 1) * 3,
        });
      }
      return [...map.values()].sort((a, b) => b.publishedAt - a.publishedAt).slice(0, 3000);
    });

    // Drop expired read/hidden marks
    await store.update('feedState', st => {
      const keep = (r: Record<string, number>) => Object.fromEntries(Object.entries(r).filter(([, t]) => t >= cutoff - 30 * 864e5));
      return { read: keep(st.read), hidden: keep(st.hidden) };
    });

    await store.update('feedMeta', m => {
      const errs = { ...m.errors };
      for (const s of targets) delete errs[s.id];
      return { lastRefresh: now, errors: { ...errs, ...errors }, running: false };
    });
    return { added, errors: Object.keys(errors).length };
  });
}

/** After topics change, rescore cached items (no refetch needed) */
export async function rescoreAll(): Promise<void> {
  const tms = topicMatchers(await store.get('topics'));
  await store.update('feedItems', items => items.map(it => {
    const { matched, base } = scoreItem(it, tms);
    return { ...it, matched, baseScore: base + (it.sourceIds.length - 1) * 3 };
  }));
}
