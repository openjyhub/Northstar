import { hostOf, normUrl } from './url';
import type { Bookmark, Folder, Library, TrashEntry } from './types';
import * as store from './storage';

export const ARCHIVE_NAME = '📦 Archive';

export async function loadLibrary(): Promise<Library> {
  const [root] = await chrome.bookmarks.getTree();
  const items: Bookmark[] = [];
  const folders: Folder[] = [];
  const byId = new Map<string, Bookmark | Folder>();

  function walk(node: chrome.bookmarks.BookmarkTreeNode, pathArr: string[], parent: Folder | null) {
    if (node.url) {
      const it: Bookmark = {
        kind: 'bm', id: node.id, parentId: node.parentId!, index: node.index ?? 0,
        title: node.title || node.url, url: node.url, pathArr, path: pathArr.join(' / '),
        dateAdded: node.dateAdded || 0,
        dateLastUsed: (node as { dateLastUsed?: number }).dateLastUsed || 0,
        norm: normUrl(node.url), host: hostOf(node.url),
      };
      items.push(it);
      byId.set(it.id, it);
      parent?.bmIds.push(it.id);
      return;
    }
    let f: Folder | null = null;
    let p = pathArr;
    if (node.id !== '0') {
      const name = node.title || '(untitled)';
      p = [...pathArr, name];
      f = {
        kind: 'folder', id: node.id, parentId: node.parentId!, index: node.index ?? 0, title: name,
        pathArr: p, path: p.join(' / '), depth: p.length, dateAdded: node.dateAdded || 0,
        childFolderIds: [], bmIds: [], total: 0, isRoot: node.parentId === '0',
      };
      folders.push(f);
      byId.set(f.id, f);
      parent?.childFolderIds.push(f.id);
    }
    for (const c of node.children || []) walk(c, p, f);
    if (f) f.total = f.bmIds.length + f.childFolderIds.reduce((s, id) => s + (byId.get(id) as Folder).total, 0);
  }
  walk(root, [], null);

  const byNorm = new Map<string, Bookmark[]>();
  for (const it of items) {
    const arr = byNorm.get(it.norm);
    if (arr) arr.push(it);
    else byNorm.set(it.norm, [it]);
  }
  return { items, folders, byId, byNorm, rootFolders: folders.filter(f => f.isRoot) };
}

export interface HistoryInfo {
  visitCount: number;
  lastVisit: number;
}

/** Chrome keeps about 90 days of history; aggregate by normalized URL */
export async function loadHistory(): Promise<Map<string, HistoryInfo>> {
  const m = new Map<string, HistoryInfo>();
  try {
    const res = await chrome.history.search({ text: '', startTime: 0, maxResults: 100000 });
    for (const h of res) {
      if (!h.url) continue;
      const k = normUrl(h.url);
      const e = m.get(k) || { visitCount: 0, lastVisit: 0 };
      e.visitCount += h.visitCount || 0;
      e.lastVisit = Math.max(e.lastVisit, h.lastVisitTime || 0);
      m.set(k, e);
    }
  } catch (e) {
    console.warn('history unavailable', e);
  }
  return m;
}

export async function ensureFolderPath(parentId: string, names: string[]): Promise<string> {
  let pid = parentId;
  for (const name of names) {
    const kids = await chrome.bookmarks.getChildren(pid);
    let f = kids.find(k => !k.url && k.title === name);
    if (!f) f = await chrome.bookmarks.create({ parentId: pid, title: name });
    pid = f.id;
  }
  return pid;
}

/** Id of the "Other bookmarks" root (it is 2 across browsers and locales, but fall back just in case) */
export async function otherRootId(): Promise<string> {
  const [root] = await chrome.bookmarks.getTree();
  return root.children?.[1]?.id ?? root.children?.[0]?.id ?? '1';
}

/** Delete a bookmark: write it to the trash first, then remove it */
export async function trashBookmarks(lib: Library, ids: string[]): Promise<TrashEntry[]> {
  const now = Date.now();
  const entries: TrashEntry[] = [];
  for (const id of ids) {
    const it = lib.byId.get(id);
    if (!it || it.kind !== 'bm') continue;
    entries.push({ title: it.title, url: it.url, pathArr: it.pathArr, dateAdded: it.dateAdded, deletedAt: now });
  }
  await store.update('trash', t => [...entries, ...t].slice(0, 10000));
  for (const id of ids) await chrome.bookmarks.remove(id).catch(() => {});
  return entries;
}

/** Delete a whole folder (all bookmarks inside go to the trash) */
export async function trashFolder(lib: Library, folderId: string): Promise<number> {
  const f = lib.byId.get(folderId);
  if (!f || f.kind !== 'folder' || f.isRoot) return 0;
  const ids: string[] = [];
  const collect = (fid: string) => {
    const x = lib.byId.get(fid) as Folder;
    ids.push(...x.bmIds);
    x.childFolderIds.forEach(collect);
  };
  collect(folderId);
  const now = Date.now();
  const entries = ids.map(id => {
    const it = lib.byId.get(id) as Bookmark;
    return { title: it.title, url: it.url, pathArr: it.pathArr, dateAdded: it.dateAdded, deletedAt: now };
  });
  await store.update('trash', t => [...entries, ...t].slice(0, 10000));
  await chrome.bookmarks.removeTree(folderId);
  return ids.length;
}

/** Restore from trash: recreate folders along the original path */
export async function restoreEntries(entries: TrashEntry[]): Promise<void> {
  const [root] = await chrome.bookmarks.getTree();
  const roots = root.children || [];
  for (const e of entries) {
    const r = roots.find(x => x.title === e.pathArr[0]) || roots[1] || roots[0];
    const pid = await ensureFolderPath(r.id, e.pathArr.slice(1));
    await chrome.bookmarks.create({ parentId: pid, title: e.title, url: e.url });
  }
  const keys = new Set(entries.map(e => e.url + '|' + e.deletedAt));
  await store.update('trash', t => t.filter(x => !keys.has(x.url + '|' + x.deletedAt)));
}

/** Archive: move to Other bookmarks/📦 Archive/<original path>, keeping the structure */
export async function archiveBookmarks(lib: Library, ids: string[]): Promise<number> {
  const other = await otherRootId();
  const cache = new Map<string, string>();
  let n = 0;
  for (const id of ids) {
    const it = lib.byId.get(id);
    if (!it || it.kind !== 'bm' || isArchived(it)) continue;
    const key = it.pathArr.slice(1).join('/');
    let pid = cache.get(key);
    if (!pid) {
      pid = await ensureFolderPath(other, [ARCHIVE_NAME, ...it.pathArr.slice(1)]);
      cache.set(key, pid);
    }
    await chrome.bookmarks.move(id, { parentId: pid });
    n++;
  }
  return n;
}

export const isArchived = (x: { pathArr: string[] }) => x.pathArr.includes(ARCHIVE_NAME);

export async function snapshotTree() {
  const [root] = await chrome.bookmarks.getTree();
  return root;
}

/** Netscape bookmark HTML: importable by every major browser */
export function toNetscapeHtml(root: chrome.bookmarks.BookmarkTreeNode): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const sec = (t?: number) => Math.floor((t || Date.now()) / 1000);
  const out = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Bookmarks</TITLE>', '<H1>Bookmarks</H1>', '<DL><p>',
  ];
  const walk = (n: chrome.bookmarks.BookmarkTreeNode, d: number) => {
    const pad = '    '.repeat(d);
    if (n.url) {
      out.push(`${pad}<DT><A HREF="${esc(n.url)}" ADD_DATE="${sec(n.dateAdded)}">${esc(n.title || '')}</A>`);
      return;
    }
    const bar = n.parentId === '0' && n.index === 0 ? ' PERSONAL_TOOLBAR_FOLDER="true"' : '';
    out.push(`${pad}<DT><H3 ADD_DATE="${sec(n.dateAdded)}"${bar}>${esc(n.title || '')}</H3>`, `${pad}<DL><p>`);
    (n.children || []).forEach(c => walk(c, d + 1));
    out.push(`${pad}</DL><p>`);
  };
  (root.children || []).forEach(c => walk(c, 1));
  out.push('</DL><p>');
  return out.join('\n');
}

export function download(filename: string, text: string, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
