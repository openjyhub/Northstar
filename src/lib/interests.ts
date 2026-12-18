// Infer interests from bookmarks: recently added and frequently visited ones weigh more
import type { Library } from './types';
import { TOPIC_CATALOG, type TopicDef } from './feeds/presets';
import { githubRepo } from './url';
import type { HistoryInfo } from './bookmarks';

export interface InterestSuggestion {
  def: TopicDef;
  score: number;
  /** Number of matching bookmarks */
  hits: number;
}

function matcher(words: string[]) {
  return words.map(w => {
    const k = w.toLowerCase();
    // Use word boundaries for ASCII terms so "go" does not match "google"
    if (/^[\x20-\x7e]+$/.test(k)) {
      const t = k.trim();
      const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(^|[^a-z0-9])${esc}($|[^a-z0-9])`, 'i');
    }
    return { test: (s: string) => s.includes(k) } as Pick<RegExp, 'test'>;
  });
}

export function suggestInterests(lib: Library, hist: Map<string, HistoryInfo>): InterestSuggestion[] {
  const now = Date.now();
  const res: InterestSuggestion[] = [];
  const docs = lib.items.map(it => {
    const ageYears = (now - it.dateAdded) / (365 * 864e5);
    const recency = ageYears < 1 ? 3 : ageYears < 2 ? 2 : ageYears < 4 ? 1 : 0.5;
    const visits = hist.get(it.norm)?.visitCount || 0;
    return {
      text: `${it.title} ${it.pathArr.slice(1).join(' ')} ${it.host} ${it.url}`.toLowerCase(),
      weight: recency + Math.log10(visits + 1) * 2,
    };
  });
  for (const def of TOPIC_CATALOG) {
    const ms = matcher([...def.keywords, ...(def.hints || [])]);
    let score = 0, hits = 0;
    for (const d of docs) {
      if (ms.some(m => m.test(d.text))) {
        score += d.weight;
        hits++;
      }
    }
    if (hits >= 2) res.push({ def, score, hits });
  }
  return res.sort((a, b) => b.score - a.score);
}

export interface RepoSuggestion {
  repo: string;
  title: string;
  dateAdded: number;
}

/** GitHub repos found in bookmarks (deduped, newest first) */
export function bookmarkedRepos(lib: Library): RepoSuggestion[] {
  const m = new Map<string, RepoSuggestion>();
  for (const it of lib.items) {
    const r = githubRepo(it.url);
    if (!r) continue;
    const key = r.toLowerCase();
    const prev = m.get(key);
    if (!prev || prev.dateAdded < it.dateAdded) m.set(key, { repo: r, title: it.title, dateAdded: it.dateAdded });
  }
  return [...m.values()].sort((a, b) => b.dateAdded - a.dateAdded);
}

export { matcher };
