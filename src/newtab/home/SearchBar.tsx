import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import * as store from '../../lib/storage';
import type { Bookmark } from '../../lib/types';
import { isArchived } from '../../lib/bookmarks';
import { ENGINES, engineName, fetchSuggestions, suggestOrigin, webSearch, type Engine } from '../../lib/search';
import { fmt, relTime, t } from '../../i18n';
import { Favicon, Icon, IconBtn, Kbd } from '../components/ui';
import { bookmarkMenu, deleteBookmark, go, openUrl, recordClick, usage, useLib } from '../state';

/* One box: Enter = web search (like a search engine home page); ↑↓ picks a suggestion or a local result (bookmarks, tabs, history, Radar, inbox) */
interface Hit {
  kind: 'suggest' | 'bm' | 'tab' | 'hist' | 'feed' | 'inbox' | 'folder';
  key: string;
  title: string;
  url: string;
  sub: string;
  bmId?: string;
  tabId?: number;
  windowId?: number;
  folderId?: string;
}

const tokenize = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);

function useLocalHits(q: string): Hit[] {
  const { lib, hist, clicks } = useLib();
  const feed = store.useStored('feedItems');
  const inbox = store.useStored('inbox');
  const [tabs, setTabs] = useState<chrome.tabs.Tab[]>([]);
  const [histHits, setHistHits] = useState<chrome.history.HistoryItem[]>([]);

  useEffect(() => {
    if (!q.trim()) return;
    chrome.tabs.query({}).then(setTabs);
    const timer = setTimeout(() => chrome.history.search({ text: q, maxResults: 20, startTime: 0 }).then(setHistHits), 120);
    return () => clearTimeout(timer);
  }, [q]);

  return useMemo(() => {
    const toks = tokenize(q);
    if (!toks.length || !lib) return [];
    const match = (s: string) => toks.every(k => s.includes(k));
    const hits: Hit[] = [];
    for (const tb of tabs.filter(tb => tb.url && !tb.url.startsWith('chrome-extension://') && match(`${tb.title} ${tb.url}`.toLowerCase())).slice(0, 3))
      hits.push({ kind: 'tab', key: 't' + tb.id, title: tb.title || tb.url!, url: tb.url!, sub: t('已打开的标签页', 'Open tab'), tabId: tb.id, windowId: tb.windowId });

    const scored: [Bookmark, number][] = [];
    for (const it of lib.items) {
      const title = it.title.toLowerCase();
      if (!match(`${title} ${it.url.toLowerCase()} ${it.path.toLowerCase()}`)) continue;
      let s = 0;
      for (const k of toks) s += title.includes(k) ? (title.startsWith(k) ? 14 : 10) : it.host.includes(k) ? 6 : 2;
      s += Math.log2(usage(it, hist, clicks) + 1) * 3 - (isArchived(it) ? 5 : 0);
      scored.push([it, s]);
    }
    scored.sort((a, b) => b[1] - a[1]);
    const seen = new Set<string>();
    for (const [it] of scored.slice(0, 8)) {
      seen.add(it.norm);
      hits.push({ kind: 'bm', key: 'b' + it.id, title: it.title, url: it.url, sub: it.pathArr.slice(1).join(' / ') || it.host, bmId: it.id });
    }
    for (const f of lib.folders.filter(f => !f.isRoot && match(f.title.toLowerCase())).slice(0, 2))
      hits.push({ kind: 'folder', key: 'f' + f.id, title: f.title, url: '', sub: f.path, folderId: f.id });
    for (const x of inbox.filter(x => match(`${x.title} ${x.url}`.toLowerCase())).slice(0, 3))
      hits.push({ kind: 'inbox', key: 'i' + x.id, title: x.title, url: x.url, sub: t('收件箱', 'Inbox') });
    for (const x of feed.filter(x => match(`${x.title} ${x.summary || ''}`.toLowerCase())).slice(0, 3))
      hits.push({ kind: 'feed', key: 'r' + x.id, title: x.title, url: x.url, sub: `${x.sourceNames[0]} · ${relTime(x.publishedAt)}` });
    let h = 0;
    for (const x of histHits) {
      if (!x.url || seen.has(x.url) || h >= 4) continue;
      h++;
      hits.push({ kind: 'hist', key: 'h' + x.id, title: x.title || x.url, url: x.url, sub: `${t('历史', 'History')} · ${relTime(x.lastVisitTime || 0)}` });
    }
    return hits;
  }, [q, lib, hist, clicks, feed, inbox, tabs, histHits]);
}

function useSuggestions(q: string, engine: Engine, enabled: boolean) {
  const [list, setList] = useState<string[]>([]);
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    const o = suggestOrigin(engine);
    if (!enabled || !o) return setAllowed(false);
    chrome.permissions.contains({ origins: [o] }).then(setAllowed);
  }, [engine, enabled]);
  useEffect(() => {
    if (!allowed || !q.trim()) return setList([]);
    const ctrl = new AbortController();
    const timer = setTimeout(() => fetchSuggestions(q, engine, ctrl.signal).then(setList).catch(() => {}), 110);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [q, engine, allowed]);
  return list;
}

const KIND = () => ({
  suggest: '', folder: t('文件夹', 'Folder'), tab: t('标签页', 'Tab'), bm: t('书签', 'Bookmark'), inbox: t('收件箱', 'Inbox'),
  feed: t('雷达', 'Radar'), hist: t('历史', 'History'),
});

export function EngineIcon({ engine, size = 18 }: { engine: Engine; size?: number }) {
  if (engine === 'default') return <Icon name="search" size={size} />;
  return <Favicon url={ENGINES[engine].home} size={size} />;
}

export function SearchBar({ variant = 'hero' }: { variant?: 'hero' | 'compact' }) {
  const settings = store.useStored('settings');
  const engine = settings.searchEngine;
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(-1);
  const [menu, setMenu] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const local = useLocalHits(q);
  const sugg = useSuggestions(q, engine, settings.searchSuggest);
  const items: Hit[] = useMemo(() => [
    ...sugg.slice(0, 5).map(s => ({ kind: 'suggest' as const, key: 's' + s, title: s, url: '', sub: '' })),
    ...local.slice(0, 12),
  ], [sugg, local]);
  const toks = tokenize(q);

  useEffect(() => setIdx(-1), [q]);
  useEffect(() => {
    // Typing anywhere on the page starts a search
    const on = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || document.querySelector('dialog[open]')) return;
      if (e.key === '/' || (e.key.length === 1 && e.key !== '?' && !e.ctrlKey && !e.metaKey && !e.altKey)) {
        inputRef.current?.focus();
        if (e.key === '/') e.preventDefault();
      }
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
  useEffect(() => {
    document.querySelector('.sr-item.on')?.scrollIntoView({ block: 'nearest' });
  }, [idx]);

  const activate = (h: Hit, background: boolean) => {
    if (h.kind === 'suggest') return webSearch(h.title, engine, background);
    if (h.kind === 'folder') return go('library', 'browse:' + h.folderId);
    if (h.kind === 'tab' && h.tabId) {
      chrome.tabs.update(h.tabId, { active: true });
      if (h.windowId) chrome.windows.update(h.windowId, { focused: true });
      return;
    }
    if (h.bmId) recordClick(h.bmId);
    openUrl(h.url, { background });
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(i => Math.min(i + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(i => Math.max(i - 1, -1)); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const bg = e.ctrlKey || e.metaKey || e.shiftKey;
      if (idx >= 0 && items[idx]) activate(items[idx], bg);
      else webSearch(q, engine, bg);
    } else if (e.key === 'Escape') setQ('');
  };

  const pickEngine = (e: Engine) => {
    setMenu(false);
    store.patchSettings({ searchEngine: e });
    inputRef.current?.focus();
  };
  const labels = KIND();
  const hl = (text: string) => (toks.length
    ? text.split(new RegExp(`(${toks.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'ig')).map((p, j) => (j % 2 ? <mark>{p}</mark> : p))
    : text);

  return (
    <div class={`search search-${variant}`}>
      <div class="search-box">
        <button type="button" class="engine-btn" title={t('切换搜索引擎', 'Change search engine')} onClick={() => setMenu(!menu)}>
          <EngineIcon engine={engine} />
          <Icon name="chev" size={10} class="engine-chev" />
        </button>
        <input ref={inputRef} value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} onKeyDown={onKey}
          placeholder={fmt(t('在 {e} 中搜索，或查找书签、标签页、历史', 'Search {e}, or find bookmarks, tabs and history'), { e: engineName(engine) })}
          aria-label={t('搜索', 'Search')} autoFocus={variant === 'hero'} />
        {q ? <IconBtn icon="x" title={t('清除', 'Clear')} onClick={() => setQ('')} /> : <Kbd>/</Kbd>}
      </div>
      {menu && (
        <div class="engine-menu" role="menu">
          {(['google', 'bing', 'baidu', 'duckduckgo', 'default'] as Engine[]).map(e => (
            <button type="button" role="menuitem" class={engine === e ? 'on' : ''} onClick={() => pickEngine(e)}>
              <EngineIcon engine={e} size={16} /> {e === 'default' ? t('浏览器默认', 'Browser default') : ENGINES[e as Exclude<Engine, 'default'>].name}
            </button>
          ))}
        </div>
      )}
      {q.trim() && (
        <div class="search-results" role="listbox">
          <div role="option" aria-selected={idx === -1} class={`sr-item sr-web ${idx === -1 ? 'on' : ''}`} onMouseEnter={() => setIdx(-1)} onClick={e => webSearch(q, engine, e.ctrlKey || e.metaKey)}>
            <EngineIcon engine={engine} />
            <div class="sr-main"><div class="sr-title">{fmt(t('用 {e} 搜索 “{q}”', 'Search {e} for “{q}”'), { e: engineName(engine), q })}</div></div>
            <Kbd>Enter</Kbd>
          </div>
          {items.map((h, i) => (
            <div key={h.key} role="option" aria-selected={i === idx} class={`sr-item ${i === idx ? 'on' : ''} ${h.kind === 'suggest' ? 'sr-sug' : ''}`}
              onMouseEnter={() => setIdx(i)}
              onClick={e => activate(h, e.ctrlKey || e.metaKey)}
              onAuxClick={e => e.button === 1 && activate(h, true)}
              onContextMenu={h.bmId ? e => bookmarkMenu(e, h.bmId!) : undefined}>
              {h.kind === 'suggest' ? <Icon name="search" /> : h.kind === 'folder' ? <Icon name="folder" /> : <Favicon url={h.url} />}
              <div class="sr-main">
                <div class="sr-title">{hl(h.title)}</div>
                {h.sub && <div class="sr-sub">{h.sub}</div>}
              </div>
              {h.kind !== 'suggest' && <span class={`kind k-${h.kind}`}>{labels[h.kind]}</span>}
              {h.bmId && <button type="button" class="del-x sr-del" title={t('删除书签（可撤销）', 'Delete bookmark (undoable)')} aria-label={t('删除', 'Delete')}
                onClick={e => { e.stopPropagation(); deleteBookmark(h.bmId!); }}><Icon name="trash" size={12} /></button>}
            </div>
          ))}
          <div class="sr-hint"><Kbd>Enter</Kbd> {t('网页搜索', 'web search')} <Kbd>↑↓</Kbd> {t('选择书签/联想', 'pick a result')} <Kbd>Ctrl+Enter</Kbd> {t('后台新标签', 'background tab')}</div>
        </div>
      )}
    </div>
  );
}
