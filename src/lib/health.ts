import type { Bookmark, Folder, Library, LinkStatus, Settings } from './types';
import type { HistoryInfo } from './bookmarks';
import { isArchived } from './bookmarks';

export interface Health {
  dead: Bookmark[];
  attention: Bookmark[];
  moved: Bookmark[];
  dupGroups: Bookmark[][];
  dupExtra: number;
  suspicious: Bookmark[];
  stale: Bookmark[];
  emptyFolders: Folder[];
  inboxFolders: Folder[];
  unchecked: Bookmark[];
  checked: number;
  lastChecked: number;
}

export function computeHealth(
  lib: Library,
  status: Record<string, LinkStatus>,
  settings: Settings,
  hist: Map<string, HistoryInfo>,
  clicks: Record<string, { count: number; last: number }>,
): Health {
  const now = Date.now();
  const susp = settings.suspiciousDomains.map(d => d.toLowerCase()).filter(Boolean);
  let inboxRe: RegExp;
  try {
    inboxRe = new RegExp(settings.inboxFolderPattern, 'i');
  } catch {
    inboxRe = /^$/;
  }
  const staleCut = now - settings.staleDays * 864e5;
  const recentUse = now - 90 * 864e5;

  const h: Health = {
    dead: [], attention: [], moved: [], dupGroups: [], dupExtra: 0, suspicious: [], stale: [],
    emptyFolders: [], inboxFolders: [], unchecked: [], checked: 0, lastChecked: 0,
  };
  for (const it of lib.items) {
    const s = status[it.url];
    if (s) {
      h.checked++;
      h.lastChecked = Math.max(h.lastChecked, s.checkedAt);
      if (s.status === 'dead') h.dead.push(it);
      else if (s.status === 'auth' || s.status === 'uncertain' || s.status === 'intranet') h.attention.push(it);
      else if (s.status === 'redirect' || s.upgrade) h.moved.push(it);
    } else if (/^https?:/i.test(it.url)) h.unchecked.push(it);

    const url = it.url.toLowerCase();
    if (susp.some(d => it.host.includes(d) || url.includes(d))) h.suspicious.push(it);

    if (!isArchived(it) && it.dateAdded < staleCut) {
      const used = Math.max(hist.get(it.norm)?.lastVisit || 0, it.dateLastUsed || 0, clicks[it.id]?.last || 0);
      if (used < recentUse) h.stale.push(it);
    }
  }
  for (const arr of lib.byNorm.values()) {
    if (arr.length > 1) {
      h.dupGroups.push([...arr].sort((a, b) => a.dateAdded - b.dateAdded));
      h.dupExtra += arr.length - 1;
    }
  }
  for (const f of lib.folders) {
    if (!f.isRoot && f.total === 0 && f.childFolderIds.length === 0) h.emptyFolders.push(f);
    if (!f.isRoot && inboxRe.test(f.title.trim()) && f.total > 0) h.inboxFolders.push(f);
  }
  return h;
}

/** Collect all bookmarks under a folder (including subfolders) */
export function folderBookmarks(lib: Library, folderId: string, deep: boolean): Bookmark[] {
  const f = lib.byId.get(folderId);
  if (!f || f.kind !== 'folder') return [];
  const out = f.bmIds.map(id => lib.byId.get(id) as Bookmark);
  if (deep) for (const c of f.childFolderIds) out.push(...folderBookmarks(lib, c, true));
  return out;
}
