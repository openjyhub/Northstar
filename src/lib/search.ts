// Web search: engines and suggestions
import type { Settings } from './types';
import { t } from '../i18n';

export type Engine = Settings['searchEngine'];

export const ENGINES: Record<Exclude<Engine, 'default'>, { name: string; url: string; home: string; suggest?: string }> = {
  google: { name: 'Google', url: 'https://www.google.com/search?q=', home: 'https://www.google.com', suggest: 'https://suggestqueries.google.com/complete/search?client=chrome&q=' },
  bing: { name: 'Bing', url: 'https://www.bing.com/search?q=', home: 'https://www.bing.com', suggest: 'https://api.bing.com/osjson.aspx?query=' },
  baidu: { name: '百度', url: 'https://www.baidu.com/s?wd=', home: 'https://www.baidu.com' },
  duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=', home: 'https://duckduckgo.com', suggest: 'https://duckduckgo.com/ac/?type=list&q=' },
};

export function engineName(e: Engine): string {
  return e === 'default' ? t('网页', 'the web') : ENGINES[e].name;
}

export function suggestOrigin(e: Engine): string | null {
  if (e === 'default') return null;
  const s = ENGINES[e].suggest;
  return s ? new URL(s).origin + '/*' : null;
}

/** Run a web search; open the input directly if it is a URL */
export function webSearch(q: string, engine: Engine, newTab: boolean) {
  const text = q.trim();
  if (!text) return;
  const looksUrl = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/i.test(text) && !/\s/.test(text);
  const url = looksUrl
    ? (/^https?:\/\//i.test(text) ? text : `https://${text}`)
    : engine === 'default' ? null : ENGINES[engine].url + encodeURIComponent(text);
  if (!url) {
    chrome.search.query({ text, disposition: newTab ? 'NEW_TAB' : 'CURRENT_TAB' });
    return;
  }
  if (newTab) chrome.tabs.create({ url, active: false });
  else location.href = url;
}

const cache = new Map<string, string[]>();
export async function fetchSuggestions(q: string, engine: Engine, signal: AbortSignal): Promise<string[]> {
  if (engine === 'default' || !ENGINES[engine].suggest || !q.trim()) return [];
  const key = engine + '|' + q;
  if (cache.has(key)) return cache.get(key)!;
  const r = await fetch(ENGINES[engine].suggest + encodeURIComponent(q), { signal, credentials: 'omit' });
  const d = await r.json();
  // OpenSearch format used by Google/Bing/DDG: [query, [suggestions...]]
  const list = (Array.isArray(d) && Array.isArray(d[1]) ? d[1] : []).map(String).filter((x: string) => x && x !== q).slice(0, 6);
  cache.set(key, list);
  return list;
}
