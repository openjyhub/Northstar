import { describe, expect, it } from 'vitest';
import { computeHealth, folderBookmarks } from '../src/lib/health';
import { DEFAULT_SETTINGS } from '../src/lib/storage';
import { normUrl, hostOf } from '../src/lib/url';
import type { Bookmark, Folder, Library, LinkStatus } from '../src/lib/types';

const DAY = 864e5;
const NOW = Date.now();

function folder(id: string, title: string, parentId: string, extra: Partial<Folder> = {}): Folder {
  return { kind: 'folder', id, parentId, index: 0, title, pathArr: [title], path: title, depth: 1, dateAdded: 0, childFolderIds: [], bmIds: [], total: 0, isRoot: false, ...extra };
}
function bm(id: string, url: string, parentId: string, ageDays = 1): Bookmark {
  return { kind: 'bm', id, parentId, index: 0, title: id, url, pathArr: ['Bar'], path: 'Bar', dateAdded: NOW - ageDays * DAY, dateLastUsed: 0, norm: normUrl(url), host: hostOf(url) };
}
function library(folders: Folder[], items: Bookmark[]): Library {
  for (const f of folders) {
    f.bmIds = items.filter(b => b.parentId === f.id).map(b => b.id);
    f.childFolderIds = folders.filter(c => c.parentId === f.id).map(c => c.id);
  }
  for (const f of [...folders].reverse()) f.total = f.bmIds.length + f.childFolderIds.reduce((s, c) => s + folders.find(x => x.id === c)!.total, 0);
  const byNorm = new Map<string, Bookmark[]>();
  for (const b of items) byNorm.set(b.norm, [...(byNorm.get(b.norm) || []), b]);
  return { items, folders, byId: new Map<string, Bookmark | Folder>([...folders, ...items].map(x => [x.id, x])), byNorm, rootFolders: folders.filter(f => f.isRoot) };
}

const root = folder('1', 'Bar', '0', { isRoot: true });
const dev = folder('10', 'Dev', '1');
const sub = folder('11', 'Docs', '10');
const empty = folder('12', 'Empty', '1');
const later = folder('13', 'Read later', '1');
const items = [
  bm('a', 'https://www.example.com/a?utm_source=x', '10'),
  bm('a2', 'https://example.com/a/', '11'),
  bm('dead', 'https://gone.example.org/', '10'),
  bm('old', 'https://old.example.net/', '10', 800),
  bm('aff', 'https://www.awin1.com/click?x', '13'),
];
const lib = library([root, dev, sub, empty, later], items);
const ok = (status: LinkStatus['status']): LinkStatus => ({ status, checkedAt: NOW });

describe('computeHealth', () => {
  const h = computeHealth(lib, { [items[2].url]: ok('dead'), [items[0].url]: ok('ok') }, DEFAULT_SETTINGS, new Map(), {});

  it('groups duplicates by normalized URL', () => {
    expect(h.dupGroups).toHaveLength(1);
    expect(h.dupGroups[0].map(b => b.id).sort()).toEqual(['a', 'a2']);
    expect(h.dupExtra).toBe(1);
  });
  it('lists dead, unchecked and affiliate links', () => {
    expect(h.dead.map(b => b.id)).toEqual(['dead']);
    expect(h.checked).toBe(2);
    expect(h.unchecked).toHaveLength(3);
    expect(h.suspicious.map(b => b.id)).toEqual(['aff']);
  });
  it('finds stale bookmarks, empty folders and read-later folders', () => {
    expect(h.stale.map(b => b.id)).toEqual(['old']);
    expect(h.emptyFolders.map(f => f.id)).toEqual(['12']);
    expect(h.inboxFolders.map(f => f.id)).toEqual(['13']);
  });
  it('does not mark recently visited old bookmarks as stale', () => {
    const hist = new Map([[items[3].norm, { visitCount: 3, lastVisit: NOW - DAY }]]);
    expect(computeHealth(lib, {}, DEFAULT_SETTINGS, hist, {}).stale).toHaveLength(0);
  });
});

describe('folderBookmarks', () => {
  it('collects bookmarks with or without subfolders', () => {
    expect(folderBookmarks(lib, '10', false).map(b => b.id)).toEqual(['a', 'dead', 'old']);
    expect(folderBookmarks(lib, '10', true).map(b => b.id)).toEqual(['a', 'dead', 'old', 'a2']);
    expect(folderBookmarks(lib, 'nope', true)).toEqual([]);
  });
});
