import { createContext } from 'preact';
import { useContext, useEffect, useState, useCallback } from 'preact/hooks';
import * as store from '../lib/storage';
import { archiveBookmarks, loadHistory, loadLibrary, restoreEntries, trashBookmarks, type HistoryInfo } from '../lib/bookmarks';
import type { Bookmark, Folder, Library } from '../lib/types';
import { isWebUrl, normUrl, uid } from '../lib/url';
import { fmt, t } from '../i18n';
import { Favicon, formDialog, modal, toast, Btn, contextMenu, confirmDialog } from './components/ui';

export type View = 'home' | 'radar' | 'inbox' | 'library' | 'settings';

interface Ctx {
  lib: Library | null;
  hist: Map<string, HistoryInfo>;
  reload: () => Promise<void>;
  pins: string[];
  status: store.Schema['status'];
  clicks: store.Schema['clicks'];
}
const LibCtx = createContext<Ctx>({ lib: null, hist: new Map(), reload: async () => {}, pins: [], status: {}, clicks: {} });
export const useLib = () => useContext(LibCtx);
/** Current library (for non-component code such as the context menu) */
let currentLib: Library | null = null;

export function LibProvider({ children }: { children: preact.ComponentChildren }) {
  const [lib, setLib] = useState<Library | null>(null);
  const [hist, setHist] = useState<Map<string, HistoryInfo>>(new Map());
  const reload = useCallback(async () => setLib(await loadLibrary()), []);
  useEffect(() => {
    reload();
    loadHistory().then(setHist);
    let timer = 0;
    const onChange = () => {
      clearTimeout(timer);
      timer = window.setTimeout(reload, 250);
    };
    const evs = [chrome.bookmarks.onCreated, chrome.bookmarks.onRemoved, chrome.bookmarks.onChanged, chrome.bookmarks.onMoved, chrome.bookmarks.onChildrenReordered, chrome.bookmarks.onImportEnded];
    evs.forEach(e => (e as chrome.events.Event<() => void>).addListener(onChange));
    return () => evs.forEach(e => (e as chrome.events.Event<() => void>).removeListener(onChange));
  }, [reload]);
  const pins = store.useStored('pins');
  const status = store.useStored('status');
  const clicks = store.useStored('clicks');
  currentLib = lib;
  return <LibCtx.Provider value={{ lib, hist, reload, pins, status, clicks }}>{children}</LibCtx.Provider>;
}

/* ---------------- Routing ---------------- */
export function useRoute(): [View, string, (v: View, sub?: string) => void] {
  const parse = (): [View, string] => {
    const [v, s = ''] = location.hash.replace(/^#\/?/, '').split('/');
    const views: View[] = ['home', 'radar', 'inbox', 'library', 'settings'];
    return [views.includes(v as View) ? (v as View) : 'home', decodeURIComponent(s)];
  };
  const [r, setR] = useState(parse);
  useEffect(() => {
    const on = () => setR(parse());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return [r[0], r[1], (v, sub) => { location.hash = `/${v}${sub ? '/' + encodeURIComponent(sub) : ''}`; }];
}
export const go = (v: View, sub?: string) => { location.hash = `/${v}${sub ? '/' + encodeURIComponent(sub) : ''}`; };

/* ---------------- Usage ---------------- */
export function usage(it: Bookmark, hist: Map<string, HistoryInfo>, clicks: store.Schema['clicks']) {
  return (hist.get(it.norm)?.visitCount || 0) + (clicks[it.id]?.count || 0) * 3;
}
export function lastUse(it: Bookmark, hist: Map<string, HistoryInfo>, clicks: store.Schema['clicks']) {
  return Math.max(hist.get(it.norm)?.lastVisit || 0, it.dateLastUsed || 0, clicks[it.id]?.last || 0);
}

/* ---------------- Opening links (records clicks; chrome:// and similar need the tabs API) ---------------- */
export async function recordClick(id: string) {
  await store.update('clicks', c => ({ ...c, [id]: { count: (c[id]?.count || 0) + 1, last: Date.now() } }));
}

/** Open a link per the "open links" setting; Ctrl/Shift/middle click always opens a background tab */
export async function openUrl(url: string, opts: { background?: boolean; forceCurrent?: boolean } = {}) {
  const newTab = !opts.forceCurrent && store.peek('settings').openIn === 'new';
  if (opts.background) return chrome.tabs.create({ url, active: false });
  if (newTab) return chrome.tabs.create({ url, active: true });
  if (isWebUrl(url)) location.href = url;
  else chrome.tabs.update({ url });
}

export function linkProps(url: string, bookmarkId?: string, onOpen?: () => void) {
  return {
    href: url,
    rel: 'noreferrer',
    onClick: async (e: MouseEvent) => {
      onOpen?.();
      e.preventDefault();
      const background = e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1;
      if (bookmarkId) await recordClick(bookmarkId);
      openUrl(url, { background });
    },
    onAuxClick: (e: MouseEvent) => {
      if (e.button === 1) {
        e.preventDefault();
        onOpen?.();
        if (bookmarkId) recordClick(bookmarkId);
        chrome.tabs.create({ url, active: false });
      }
    },
    onContextMenu: bookmarkId ? (e: MouseEvent) => bookmarkMenu(e, bookmarkId) : undefined,
  };
}

/** Bookmark context menu: open / edit / move / pin / archive / delete */
export function bookmarkMenu(e: MouseEvent, id: string) {
  const lib = currentLib;
  const it = lib?.byId.get(id);
  if (!lib || it?.kind !== 'bm') return;
  const pinned = store.peek('pins').includes(id);
  contextMenu(e, [
    { icon: 'ext', label: t('在新标签页打开', 'Open in new tab'), run: () => { recordClick(id); chrome.tabs.create({ url: it.url, active: true }); } },
    { icon: 'edit', label: t('编辑', 'Edit'), run: () => editBookmark(it) },
    { icon: 'move', label: t('移动到…', 'Move to…'), run: () => moveWithPicker(lib, [id]) },
    { icon: 'star', label: pinned ? t('取消置顶', 'Unpin') : t('置顶到首页', 'Pin to home'), run: () => togglePin(id) },
    { icon: 'archive', label: t('归档', 'Archive'), run: () => archiveWithToast(lib, [id]) },
    { icon: 'trash', label: t('删除', 'Delete'), danger: true, run: () => deleteWithUndo(lib, [id]) },
  ]);
}

/** Delete by id (to trash, undoable) where no library context is available */
export function deleteBookmark(id: string) {
  if (currentLib) return deleteWithUndo(currentLib, [id]);
}

/* ---------------- Common actions ---------------- */
export async function togglePin(id: string) {
  await store.update('pins', p => (p.includes(id) ? p.filter(x => x !== id) : [id, ...p]));
}

export async function deleteWithUndo(lib: Library, ids: string[]) {
  const bms = ids.map(id => lib.byId.get(id)).filter((x): x is Bookmark => x?.kind === 'bm');
  if (!bms.length) return false;
  const one = bms.length === 1 ? bms[0] : null;
  const msg = one
    ? <><div class="confirm-bm"><b>{one.title}</b><div class="muted small">{one.url}</div></div>{t('删除后进入回收站，可恢复。', 'It goes to Trash and can be restored.')}</>
    : fmt(t('删除选中的 {n} 个书签？删除后进入回收站，可恢复。', 'Delete {n} selected bookmarks? They go to Trash and can be restored.'), { n: bms.length });
  if (!(await confirmDialog(one ? t('删除书签', 'Delete bookmark') : t('批量删除书签', 'Delete bookmarks'), msg, t('删除', 'Delete'), true))) return false;
  const entries = await trashBookmarks(lib, bms.map(b => b.id));
  toast(fmt(t('已删除 {n} 个书签，可在回收站恢复', 'Deleted {n} bookmark(s) — recoverable from Trash'), { n: entries.length }), {
    action: { label: t('撤销', 'Undo'), run: () => restoreEntries(entries) },
  });
  return true;
}

export async function archiveWithToast(lib: Library, ids: string[]) {
  const n = await archiveBookmarks(lib, ids);
  toast(fmt(t('已归档 {n} 个书签', 'Archived {n} bookmark(s)'), { n }));
}

export async function editBookmark(it: Bookmark) {
  const v = await formDialog(t('编辑书签', 'Edit bookmark'), [
    { name: 'title', label: t('标题', 'Title'), value: it.title },
    { name: 'url', label: 'URL', value: it.url, required: true },
  ]);
  if (v) await chrome.bookmarks.update(it.id, { title: v.title, url: v.url });
}

/** Folder picker (searchable) */
export function pickFolder(lib: Library, title: string, suggestion?: string): Promise<string | null> {
  return modal<string>(close => <FolderPicker lib={lib} title={title} onPick={close} suggestion={suggestion} />);
}

function FolderPicker({ lib, title, onPick, suggestion }: { lib: Library; title: string; onPick: (id: string | null) => void; suggestion?: string }) {
  const [q, setQ] = useState('');
  const list = lib.folders.filter(f => !q || f.path.toLowerCase().includes(q.toLowerCase())).slice(0, 200);
  const sug = suggestion ? lib.folders.find(f => f.path === suggestion) : undefined;
  return (
    <div class="picker">
      <h3>{title}</h3>
      <input class="input" placeholder={t('搜索文件夹…', 'Search folders…')} value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} autoFocus />
      {sug && <button type="button" class="picker-row sug" onClick={() => onPick(sug.id)}>✨ {sug.path}</button>}
      <div class="picker-list">
        {list.map((f: Folder) => (
          <button type="button" class="picker-row" style={{ paddingLeft: `${(f.depth - 1) * 14 + 10}px` }} onClick={() => onPick(f.id)}>
            📁 {q ? f.path : f.title} <span class="muted">{f.total}</span>
          </button>
        ))}
      </div>
      <div class="modal-actions">
        <Btn onClick={() => onPick(null)}>{t('取消', 'Cancel')}</Btn>
      </div>
    </div>
  );
}

export async function moveWithPicker(lib: Library, ids: string[]) {
  const pid = await pickFolder(lib, fmt(t('移动 {n} 项到…', 'Move {n} item(s) to…'), { n: ids.length }));
  if (!pid) return;
  for (const id of ids) await chrome.bookmarks.move(id, { parentId: pid }).catch(() => {});
  toast(t('已移动', 'Moved'));
}

/** Inbox: add an item (deduped) */
export async function addToInbox(url: string, title: string, source: 'feed' | 'manual' | 'page' | 'link' = 'manual') {
  if (!isWebUrl(url)) return;
  const n = normUrl(url);
  let dup = false;
  await store.update('inbox', list => {
    if (list.some(x => normUrl(x.url) === n)) { dup = true; return list; }
    return [{ id: uid(), url, title, addedAt: Date.now(), source }, ...list];
  });
  toast(dup ? t('已经在收件箱里了', 'Already in inbox') : t('已加入收件箱', 'Saved to inbox'));
}

/** Save as bookmark (pick a folder) */
export async function saveAsBookmark(lib: Library, url: string, title: string, suggestion?: string): Promise<boolean> {
  const existing = lib.byNorm.get(normUrl(url));
  if (existing?.length) {
    toast(fmt(t('已收藏在：{p}', 'Already bookmarked in: {p}'), { p: existing[0].path }));
    return true;
  }
  const pid = await pickFolder(lib, t('存为书签到…', 'Save bookmark to…'), suggestion);
  if (!pid) return false;
  await chrome.bookmarks.create({ parentId: pid, title, url });
  toast(t('已存为书签', 'Bookmarked'));
  return true;
}

export function FavTitle({ url, title }: { url: string; title: string }) {
  return <span class="favtitle"><Favicon url={url} /> <span>{title}</span></span>;
}

/** Request host permissions (needs a user gesture) */
export async function ensureOrigins(origins: string[]): Promise<boolean> {
  if (!origins.length) return true;
  if (await chrome.permissions.contains({ origins })) return true;
  try {
    return await chrome.permissions.request({ origins });
  } catch {
    return false;
  }
}
export const ALL_ORIGINS = ['http://*/*', 'https://*/*'];
