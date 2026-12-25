import type { FeedItem, FeedState } from '../types';
import { displayScore, mixByLang } from './engine';
import { onlyRansomLive } from './security';

/** One event: the best report plus other sources' reports of the same thing */
export interface Story {
  it: FeedItem;
  dups: FeedItem[];
}

const WINDOW = 72 * 36e5;
/** Older items are not grouped: they rank low, and this runs on every new tab */
const RECENT = 5 * 864e5;
const STOP = new Set(('the and for with from that this into over after have has had are was were will its his her their your our you not but can all any new now one two '
  + 'how why what when who which about than then more most just out off via use using used get says said report reports launch launches launched '
  + 'release releases released announce announces announced introducing introduces show ask').split(' '));
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+/gu;

/** Title keywords: words, numbers and versions; CJK text as character pairs because it has no spaces */
export function storyTokens(title: string): Set<string> {
  const out = new Set<string>();
  const text = title.toLowerCase().replace(/[’']s\b/g, '');
  for (const [run] of text.matchAll(CJK)) for (let i = 0; i + 1 < run.length; i++) out.add(run.slice(i, i + 2));
  for (const [w] of text.replace(CJK, ' ').matchAll(/[\p{L}\p{N}]+(?:[.-][\p{L}\p{N}]+)*/gu)) {
    if (/\d/.test(w)) out.add(w);
    else if (w.length >= 3 && !STOP.has(w)) out.add(w.length > 4 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);
  }
  return out;
}

const isPair = (w: string) => w.length === 2 && w.search(CJK) === 0;
const numbers = (ts: Set<string>) => [...ts].filter(w => /\d/.test(w));

/**
 * Group reports of the same story from different sources. Deliberately strict: a missed merge costs one
 * extra row, a wrong merge hides news. Rare words count more than common ones; titles naming different
 * versions or numbers never merge, nor do two items of one source (those are usually a series).
 * Items are expected best first; the first item of a group becomes its head.
 */
export function clusterStories(items: FeedItem[]): Story[] {
  const tokens = items.map(x => storyTokens(x.title));
  const df = new Map<string, number>();
  for (const ts of tokens) for (const w of ts) df.set(w, (df.get(w) || 0) + 1);
  const weights = new Map([...df].map(([w, n]) => [w, Math.log(1 + items.length / n)]));
  const weight = (w: string) => weights.get(w)!;
  const total = tokens.map(ts => [...ts].reduce((n, w) => n + weight(w), 0));
  // Very common words cannot make a match on their own, so they are not used to look up candidates
  const common = Math.max(20, items.length * 0.02);

  const out: Story[] = [];
  const heads: number[] = []; // story → item index of its head
  const index = new Map<string, number[]>(); // word → stories whose head has it
  const sources: Set<string>[] = [];

  items.forEach((it, i) => {
    const cands = new Set<number>();
    for (const w of tokens[i]) if (df.get(w)! <= common) for (const s of index.get(w) || []) cands.add(s);
    let best = -1, bestSim = 0;
    for (const s of cands) {
      const h = heads[s];
      if (Math.abs(items[h].publishedAt - it.publishedAt) > WINDOW || it.sourceIds.some(x => sources[s].has(x))) continue;
      const shared = [...tokens[i]].filter(w => tokens[h].has(w));
      let sim = (2 * shared.reduce((n, w) => n + weight(w), 0)) / (total[i] + total[h]);
      if (shared.some(w => /^cve-\d{4}-\d+$/.test(w))) sim = 1;
      else {
        if (numbers(tokens[i]).length && numbers(tokens[h]).length && !shared.some(w => /\d/.test(w))) continue;
        const words = shared.reduce((n, w) => n + (isPair(w) ? 0.5 : 1), 0);
        if (!((words >= 3 && sim >= 0.5) || (words >= 2 && sim >= 0.8))) continue;
      }
      if (sim > bestSim) { best = s; bestSim = sim; }
    }
    if (best >= 0) {
      out[best].dups.push(it);
      it.sourceIds.forEach(x => sources[best].add(x));
      return;
    }
    const s = out.push({ it, dups: [] }) - 1;
    heads.push(i);
    sources.push(new Set(it.sourceIds));
    for (const w of tokens[i]) {
      const l = index.get(w);
      if (l) l.push(s);
      else index.set(w, [s]);
    }
  });
  return out;
}

export const members = (s: Story): FeedItem[] => [s.it, ...s.dups];
/** Reading or hiding one report covers the whole story, including reports that arrive later */
export const isRead = (s: Story, read: FeedState['read']) => members(s).some(x => read[x.id]);

/** All visible stories, best first. ransomware.live entries are left out (summarized in the Security section) */
export function buildStories(items: FeedItem[], hidden: FeedState['hidden'], now = Date.now()): Story[] {
  const score = new Map(items.map(x => [x.id, displayScore(x, now)]));
  const byScore = (a: FeedItem, b: FeedItem) => score.get(b.id)! - score.get(a.id)!;
  // Items matching a topic come first, so they become heads
  const sorted = items.filter(x => !onlyRansomLive(x)).sort((a, b) => Number(b.matched.length > 0) - Number(a.matched.length > 0) || byScore(a, b));
  const recent = (x: FeedItem) => now - x.publishedAt < RECENT;
  const stories = [...clusterStories(sorted.filter(recent)), ...sorted.filter(x => !recent(x)).map(it => ({ it, dups: [] }))];
  return stories.filter(s => !members(s).some(x => hidden[x.id])).sort((a, b) => byScore(a.it, b.it));
}

/** "For you": stories matching a topic, mixed to the preferred language share */
export function forYou(stories: Story[], zhShare: number): Story[] {
  const l = stories.filter(s => s.it.matched.length).map(s => ({ s, title: s.it.title }));
  return mixByLang(l, zhShare).map(x => x.s);
}
