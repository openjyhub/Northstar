// Incremental organizing: bookmarks added since the last review → dedupe, link check, AI folder suggestion, optional auto-move
import * as store from './storage';
import type { AutoMove, Bookmark, Folder, Library, ReviewState, Suggestion } from './types';
import { ensureFolderPath, isArchived, loadLibrary } from './bookmarks';
import { checkUrl } from './checker';
import { classifyBookmarks, isConfigured } from './ai';

const ALL = { origins: ['http://*/*', 'https://*/*'] };

/** Bookmarks added since the last review and not yet handled (newest first) */
export function newSince(lib: Library, review: ReviewState): Bookmark[] {
  if (!review.since) return [];
  return lib.items
    .filter(b => b.dateAdded > review.since && !review.handled[b.id] && /^https?:/i.test(b.url) && !isArchived(b))
    .sort((a, b) => b.dateAdded - a.dateAdded);
}

/** Existing bookmarks that duplicate a new one (same normalized URL) */
export function duplicatesOf(lib: Library, b: Bookmark): Bookmark[] {
  return (lib.byNorm.get(b.norm) || []).filter(x => x.id !== b.id);
}

export function folderPathList(lib: Library): string[] {
  return lib.folders.filter(f => !f.isRoot && !isArchived(f)).map(f => f.pathArr.join('/'));
}

export function findFolderByPath(lib: Library, path: string): Folder | undefined {
  const norm = path.split('/').map(s => s.trim()).filter(Boolean).join('/');
  return lib.folders.find(f => f.pathArr.join('/') === norm);
}

/** Resolve a folder path (including the root name) to an id, creating folders as needed */
export async function resolveFolderPath(lib: Library, path: string): Promise<string> {
  const parts = path.split('/').map(s => s.trim()).filter(Boolean);
  const exact = findFolderByPath(lib, path);
  if (exact) return exact.id;
  const root = lib.rootFolders.find(r => r.title === parts[0]);
  if (root) return ensureFolderPath(root.id, parts.slice(1));
  return ensureFolderPath(lib.rootFolders[1]?.id || lib.rootFolders[0].id, parts);
}

export async function markHandled(ids: string[]) {
  if (!ids.length) return;
  const now = Date.now();
  await store.update('review', r => ({ ...r, handled: { ...r.handled, ...Object.fromEntries(ids.map(id => [id, now])) } }));
}

/** Mark everything as organized: move the checkpoint to now */
export async function markAllReviewed() {
  await store.set('review', { since: Date.now(), handled: {} });
  await store.set('suggestions', {});
}

/** Set the starting point on first use so existing bookmarks are not all treated as "new" */
export async function ensureReviewStart() {
  const r = await store.get('review');
  if (!r.since) await store.set('review', { since: Date.now(), handled: {} });
}

/**
 * Auto mode only moves a bookmark when the user did not pick a folder:
 * it sits in a root (Bookmarks bar/Other bookmarks) or an unsorted folder (Temp, Inbox…)
 */
function isUnsorted(lib: Library, b: Bookmark, inboxRe: RegExp): boolean {
  const parent = lib.byId.get(b.parentId) as Folder | undefined;
  return !!parent && (parent.isRoot || inboxRe.test(parent.title.trim()));
}

export interface ProcessResult {
  pending: number;
  checked: number;
  suggested: number;
  moved: number;
}

/**
 * Process new bookmarks. Called on a timer by the background, or manually from a page.
 * allowChromeAI: the Chrome built-in model is unavailable in service workers, so only pages allow it.
 */
export async function processNew(opts: { allowChromeAI?: boolean; force?: boolean } = {}): Promise<ProcessResult> {
  return navigator.locks.request('organize-new', { ifAvailable: true }, async lock => {
    const res: ProcessResult = { pending: 0, checked: 0, suggested: 0, moved: 0 };
    if (!lock) return res;
    const [settings, review] = await Promise.all([store.get('settings'), store.get('review')]);
    if (settings.autoOrganize === 'off' && !opts.force) return res;
    let lib = await loadLibrary();
    const pending = newSince(lib, review);
    res.pending = pending.length;
    if (!pending.length) return res;

    // 1. Link check (when permitted)
    if (await chrome.permissions.contains(ALL)) {
      const status = await store.get('status');
      const todo = pending.filter(b => !status[b.url]).slice(0, 50);
      const results = await Promise.all(todo.map(async b => [b.url, await checkUrl(b.url, settings.checkTimeout)] as const));
      if (results.length) await store.update('status', s => ({ ...s, ...Object.fromEntries(results) }));
      res.checked = results.length;
    }

    // 2. AI suggestions
    const canAI = isConfigured(settings) && (settings.ai.provider !== 'chrome' || opts.allowChromeAI);
    if (canAI) {
      const existing = await store.get('suggestions');
      const todo = pending.filter(b => !existing[b.id]).slice(0, 80);
      const paths = folderPathList(lib);
      const fresh: Record<string, Suggestion> = {};
      for (let i = 0; i < todo.length; i += 40) {
        const chunk = todo.slice(i, i + 40);
        try {
          const out = await classifyBookmarks(chunk.map(b => ({ id: b.id, title: b.title, url: b.url })), paths);
          for (const r of out) fresh[r.id] = { folder: r.folder, reason: r.reason, at: Date.now(), exists: !!findFolderByPath(lib, r.folder) };
        } catch (e) {
          console.warn('classify failed', e);
          break;
        }
      }
      if (Object.keys(fresh).length) await store.update('suggestions', s => ({ ...s, ...fresh }));
      res.suggested = Object.keys(fresh).length;
    }

    // 3. Auto-move (auto mode only; existing folders only; logged so it can be undone)
    if (settings.autoOrganize === 'auto') {
      let inboxRe: RegExp;
      try { inboxRe = new RegExp(settings.inboxFolderPattern, 'i'); } catch { inboxRe = /^$/; }
      const sugg = await store.get('suggestions');
      lib = await loadLibrary();
      const log: AutoMove[] = [];
      for (const b of newSince(lib, await store.get('review'))) {
        const s = sugg[b.id];
        const target = s && findFolderByPath(lib, s.folder);
        if (!target || target.id === b.parentId || !isUnsorted(lib, b, inboxRe)) continue;
        await chrome.bookmarks.move(b.id, { parentId: target.id });
        log.push({ id: b.id, title: b.title, fromId: b.parentId, fromPath: b.pathArr.join('/'), toPath: target.pathArr.join('/'), at: Date.now() });
      }
      if (log.length) {
        await store.update('autoLog', l => [...log, ...l].slice(0, 300));
        await markHandled(log.map(x => x.id));
      }
      res.moved = log.length;
    }
    return res;
  });
}

export async function undoAutoMoves(entries: AutoMove[]) {
  for (const e of entries) await chrome.bookmarks.move(e.id, { parentId: e.fromId }).catch(() => {});
  const ids = new Set(entries.map(e => e.id + e.at));
  await store.update('autoLog', l => l.filter(x => !ids.has(x.id + x.at)));
  // After undo, back to unsorted
  await store.update('review', r => {
    const handled = { ...r.handled };
    for (const e of entries) delete handled[e.id];
    return { ...r, handled };
  });
}
