import { useEffect, useMemo, useState } from 'preact/hooks';
import * as store from '../../lib/storage';
import type { Bookmark, Folder, Library as Lib, LinkStatus } from '../../lib/types';
import { computeHealth, folderBookmarks } from '../../lib/health';
import { runChecks, type CheckRun } from '../../lib/checker';
import { restoreEntries, trashFolder } from '../../lib/bookmarks';
import { fmt, fmtDate, relTime, t } from '../../i18n';
import { Btn, Empty, Favicon, Icon, IconBtn, Kbd, Tabs, Tip, confirmDialog, formDialog, toast } from '../components/ui';
import { BookmarkRow, BulkBar, useSelection } from '../components/BookmarkRow';
import { RatingCard } from '../components/RatingCard';
import { countCleanup } from '../../lib/rating';
import { aiOrganize } from '../components/AiOrganize';
import { ALL_ORIGINS, archiveWithToast, ensureOrigins, go, lastUse, usage, useLib } from '../state';

/* ================= Link checking (module level, survives view switches) ================= */
let activeRun: CheckRun | null = null;
const progressListeners = new Set<(p: { done: number; total: number } | null) => void>();
let progress: { done: number; total: number } | null = null;
const emit = () => progressListeners.forEach(l => l(progress));

export async function startCheck(urls: string[]) {
  if (activeRun || !urls.length) return;
  if (!(await ensureOrigins(ALL_ORIGINS))) {
    toast(t('需要授权访问网站才能检测链接', 'Site access is required to check links'), { kind: 'error' });
    return;
  }
  const s = await store.get('settings');
  const buf: Record<string, LinkStatus> = {};
  const flush = async () => {
    const copy = { ...buf };
    for (const k of Object.keys(buf)) delete buf[k];
    if (Object.keys(copy).length) await store.update('status', st => ({ ...st, ...copy }));
  };
  progress = { done: 0, total: urls.length };
  emit();
  activeRun = runChecks([...new Set(urls)], {
    concurrency: s.checkConcurrency,
    timeout: s.checkTimeout,
    onResult: (url, r, done, total) => {
      buf[url] = r;
      progress = { done, total };
      emit();
      if (done % 20 === 0) flush();
    },
    onDone: async stopped => {
      await flush();
      activeRun = null;
      progress = null;
      emit();
      toast(stopped ? t('已停止检测', 'Check stopped') : t('链接检测完成', 'Link check finished'));
    },
  });
}

function useCheckProgress() {
  const [p, setP] = useState(progress);
  useEffect(() => {
    const l = (x: typeof progress) => setP(x ? { ...x } : null);
    progressListeners.add(l);
    return () => { progressListeners.delete(l); };
  }, []);
  return p;
}

function CheckBar({ urls, label }: { urls: string[]; label?: string }) {
  const p = useCheckProgress();
  if (p) {
    return (
      <div class="checkbar">
        <div class="progress"><div style={{ width: `${(p.done / p.total) * 100}%` }} /></div>
        <span class="small">{p.done} / {p.total}</span>
        <Btn small onClick={() => activeRun?.stop()}>{t('停止', 'Stop')}</Btn>
      </div>
    );
  }
  return <Btn small icon="pulse" onClick={() => startCheck(urls)}>{label || t('检测链接', 'Check links')}</Btn>;
}

/* ================= Browse ================= */
type Sort = 'manual' | 'newest' | 'oldest' | 'used' | 'title' | 'status';

function Tree({ lib, cur, onPick }: { lib: Lib; cur: string; onPick: (id: string) => void }) {
  const [open, setOpen] = useState<Set<string>>(() => {
    const s = new Set(lib.rootFolders.map(r => r.id));
    let f = lib.byId.get(cur) as Folder | undefined;
    while (f && f.kind === 'folder') { s.add(f.id); f = lib.byId.get(f.parentId) as Folder | undefined; }
    return s;
  });
  const node = (f: Folder) => {
    const has = f.childFolderIds.length > 0;
    const isOpen = open.has(f.id);
    return (
      <div key={f.id}>
        <div class={`tn ${cur === f.id ? 'on' : ''}`} style={{ paddingLeft: `${(f.depth - 1) * 14 + 4}px` }} onClick={() => onPick(f.id)}>
          <span class={`tw ${isOpen ? 'open' : ''} ${has ? '' : 'none'}`} onClick={e => { e.stopPropagation(); setOpen(s => { const n = new Set(s); n.has(f.id) ? n.delete(f.id) : n.add(f.id); return n; }); }}>
            <Icon name="chev" size={12} />
          </span>
          <Icon name="folder" size={14} />
          <span class="tn-name">{f.title}</span>
          <span class="count">{f.total || ''}</span>
        </div>
        {has && isOpen && f.childFolderIds.map(id => node(lib.byId.get(id) as Folder))}
      </div>
    );
  };
  return <div class="tree">{lib.rootFolders.map(node)}</div>;
}

function Browse({ lib, folderId }: { lib: Lib; folderId: string }) {
  const { hist, clicks, status } = useLib();
  const [deep, setDeep] = useState(false);
  const [sort, setSort] = useState<Sort>('manual');
  const [q, setQ] = useState('');
  const f = (lib.byId.get(folderId) as Folder | undefined) || lib.rootFolders[0];

  const items = useMemo(() => {
    let l = folderBookmarks(lib, f.id, deep || !!q);
    if (q) {
      const ks = q.toLowerCase().split(/\s+/).filter(Boolean);
      l = l.filter(it => ks.every(k => `${it.title} ${it.url}`.toLowerCase().includes(k)));
    }
    const order: Record<string, number> = { dead: 0, auth: 1, uncertain: 2, intranet: 3, redirect: 4, ok: 5, skip: 6 };
    const cmp: Record<Sort, (a: Bookmark, b: Bookmark) => number> = {
      manual: () => 0,
      newest: (a, b) => b.dateAdded - a.dateAdded,
      oldest: (a, b) => a.dateAdded - b.dateAdded,
      used: (a, b) => usage(b, hist, clicks) - usage(a, hist, clicks) || lastUse(b, hist, clicks) - lastUse(a, hist, clicks),
      title: (a, b) => a.title.localeCompare(b.title),
      status: (a, b) => (order[status[a.url]?.status ?? 'z'] ?? 9) - (order[status[b.url]?.status ?? 'z'] ?? 9),
    };
    return sort === 'manual' ? l : [...l].sort(cmp[sort]);
  }, [lib, f.id, deep, q, sort, hist, clicks, status]);
  const sel = useSelection(items.map(i => i.id));

  const rename = async () => {
    const v = await formDialog(t('重命名文件夹', 'Rename folder'), [{ name: 'title', label: t('名称', 'Name'), value: f.title, required: true }]);
    if (v) chrome.bookmarks.update(f.id, { title: v.title });
  };
  const create = async () => {
    const v = await formDialog(t('新建子文件夹', 'New subfolder'), [{ name: 'title', label: t('名称', 'Name'), required: true }]);
    if (v) chrome.bookmarks.create({ parentId: f.id, title: v.title });
  };
  const remove = async () => {
    if (!(await confirmDialog(t('删除文件夹', 'Delete folder'), fmt(t('删除「{f}」及其中的 {n} 个书签？书签会进入回收站。', 'Delete “{f}” and its {n} bookmark(s)? They go to Trash.'), { f: f.title, n: f.total }), t('删除', 'Delete'), true))) return;
    const n = await trashFolder(lib, f.id);
    toast(fmt(t('已删除文件夹，{n} 个书签进入回收站', 'Folder deleted; {n} bookmark(s) moved to Trash'), { n }));
    go('library', 'browse:' + f.parentId);
  };

  const subfolders = q ? [] : f.childFolderIds.map(id => lib.byId.get(id) as Folder);
  return (
    <div class="split">
      <aside class="side tree-side"><Tree lib={lib} cur={f.id} onPick={id => go('library', 'browse:' + id)} /></aside>
      <div class="main-col">
        <Tip id="browse-actions">
          {t('鼠标移到书签上可以置顶、编辑、移动、归档、删除；勾选多条可批量操作。按', 'Hover a bookmark to pin, edit, move, archive or delete it; tick several for bulk actions. Press')} <Kbd>?</Kbd> {t('查看键盘快捷键。', 'for keyboard shortcuts.')}
        </Tip>
        <div class="crumbs">
          {f.pathArr.map((p, i) => {
            let x: Folder | undefined = f;
            for (let k = f.pathArr.length - 1; k > i && x; k--) x = lib.byId.get(x.parentId) as Folder;
            return <>{i > 0 && <span class="sep">/</span>}<a href={`#/library/browse:${x?.id}`}>{p}</a></>;
          })}
          <span class="muted small">· {f.total}</span>
        </div>
        <div class="toolbar">
          <input class="input sm" placeholder={t('在此文件夹中筛选…', 'Filter in this folder…')} value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} />
          <label class="chk"><input type="checkbox" checked={deep} onChange={() => setDeep(!deep)} /> {t('包含子文件夹', 'Include subfolders')}</label>
          <select class="input sm" value={sort} onChange={e => setSort((e.target as HTMLSelectElement).value as Sort)}>
            <option value="manual">{t('默认顺序', 'Manual order')}</option>
            <option value="newest">{t('最新添加', 'Newest')}</option>
            <option value="oldest">{t('最早添加', 'Oldest')}</option>
            <option value="used">{t('最常用', 'Most used')}</option>
            <option value="title">{t('标题', 'Title')}</option>
            <option value="status">{t('链接状态', 'Link status')}</option>
          </select>
          <div class="grow" />
          <CheckBar urls={folderBookmarks(lib, f.id, true).map(b => b.url).filter(u => /^https?:/.test(u))} label={t('检测此文件夹', 'Check folder')} />
          <Btn small icon="sparkle" onClick={() => aiOrganize(lib, folderBookmarks(lib, f.id, deep))}>{t('AI 归类', 'AI organize')}</Btn>
          <IconBtn icon="plus" title={t('新建子文件夹', 'New subfolder')} onClick={create} />
          {!f.isRoot && <IconBtn icon="edit" title={t('重命名', 'Rename')} onClick={rename} />}
          {!f.isRoot && <IconBtn icon="trash" title={t('删除文件夹', 'Delete folder')} onClick={remove} />}
        </div>
        {subfolders.length > 0 && (
          <div class="folder-grid">
            {subfolders.map(sf => (
              <a class="folder-card" href={`#/library/browse:${sf.id}`} title={sf.path}>
                <Icon name="folder" size={16} />
                <span class="fc-name">{sf.title}</span>
                <span class="count">{sf.total}</span>
              </a>
            ))}
          </div>
        )}
        <div class="list">
          {items.length > 0 && (
            <div class="list-head">
              <label class="chk"><input type="checkbox" checked={sel.sel.size > 0 && sel.sel.size === items.length} onChange={() => (sel.sel.size === items.length ? sel.clear() : sel.all())} /> {t('全选', 'Select all')}</label>
              <span class="muted small">{items.length}</span>
            </div>
          )}
          {items.map(it => <BookmarkRow key={it.id} it={it} selected={sel.sel.has(it.id)} onToggle={sel.toggle} showPath={deep || !!q} highlight={q ? q.split(/\s+/) : undefined} />)}
          {!items.length && !subfolders.length && <Empty icon="folder" title={t('空文件夹', 'Empty folder')} />}
        </div>
        <BulkBar ids={[...sel.sel]} onClear={sel.clear} />
      </div>
    </div>
  );
}

/* ================= Health ================= */
type HTab = 'dead' | 'attention' | 'moved' | 'dups' | 'suspicious' | 'stale' | 'empty';

function Health({ lib }: { lib: Lib }) {
  const { hist, clicks, status } = useLib();
  const settings = store.useStored('settings');
  const [tab, setTab] = useState<HTab>('dead');
  const h = useMemo(() => computeHealth(lib, status, settings, hist, clicks), [lib, status, settings, hist, clicks]);

  const listFor: Record<Exclude<HTab, 'empty' | 'dups'>, Bookmark[]> = {
    dead: h.dead, attention: h.attention, moved: h.moved, suspicious: h.suspicious, stale: h.stale,
  };
  const items = tab === 'dups' ? h.dupGroups.flat() : tab === 'empty' ? [] : listFor[tab];
  const sel = useSelection(items.map(i => i.id));

  const fixMoved = async () => {
    const ids = sel.sel.size ? [...sel.sel] : h.moved.map(b => b.id);
    let n = 0;
    for (const id of ids) {
      const b = lib.byId.get(id) as Bookmark;
      const s = status[b?.url];
      if (s?.finalUrl) { await chrome.bookmarks.update(id, { url: s.finalUrl }); n++; }
    }
    toast(fmt(t('已更新 {n} 个链接为新地址', 'Updated {n} link(s) to their new address'), { n }));
    sel.clear();
    if (n) await countCleanup();
  };
  const pickDupExtras = () => sel.set(new Set(h.dupGroups.flatMap(g => g.slice(1).map(b => b.id))));
  const delEmpty = async () => {
    for (const f of h.emptyFolders) await chrome.bookmarks.remove(f.id).catch(() => {});
    toast(fmt(t('已删除 {n} 个空文件夹', 'Removed {n} empty folder(s)'), { n: h.emptyFolders.length }));
    await countCleanup();
  };

  const desc: Record<HTab, string> = {
    dead: t('返回 404、域名失效或跳回首页的链接。确认后可删除，或归档留作记录。', 'Links returning 404, failing DNS, or bouncing to the homepage.'),
    attention: t('需要登录、超时、内网地址等，无法自动判断，请手动确认。', 'Login walls, timeouts and intranet links — needs a human look.'),
    moved: t('页面已搬到新地址（或可升级为 HTTPS），可一键更新书签。', 'Pages that moved (or support HTTPS). Update bookmarks in one click.'),
    dups: t('同一页面被收藏了多次（已忽略跟踪参数和末尾斜杠）。', 'Same page saved more than once (ignoring tracking params).'),
    suspicious: t('联盟推广/跳转链接，通常是某些插件或导入工具自动加入的。', 'Affiliate / redirect links, often injected by extensions or import tools.'),
    stale: fmt(t('收藏超过 {d} 天且近 90 天未访问。建议归档：不删除，只是挪出视线。', 'Saved over {d} days ago and not opened in 90 days. Archiving keeps them out of the way without deleting.'), { d: settings.staleDays }),
    empty: t('不含任何书签的文件夹。', 'Folders with no bookmarks.'),
  };

  return (
    <div class="page">
      <div class="health-summary">
        <div class="hs-item"><b>{lib.items.length}</b><span>{t('书签', 'Bookmarks')}</span></div>
        <div class="hs-item"><b>{lib.folders.length}</b><span>{t('文件夹', 'Folders')}</span></div>
        <div class="hs-item"><b>{h.checked}</b><span>{t('已检测', 'Checked')}{h.lastChecked ? ` · ${relTime(h.lastChecked)}` : ''}</span></div>
        <div class="grow" />
        {h.unchecked.length > 0 && <CheckBar urls={h.unchecked.map(b => b.url)} label={fmt(t('检测 {n} 个未检测链接', 'Check {n} unchecked'), { n: h.unchecked.length })} />}
        {h.checked > 0 && !h.unchecked.length && <CheckBar urls={lib.items.map(b => b.url).filter(u => /^https?:/.test(u))} label={t('全部重新检测', 'Re-check all')} />}
      </div>
      <Tabs<HTab> value={tab} onChange={v => { setTab(v); sel.clear(); }} items={[
        { value: 'dead', label: t('失效', 'Dead'), count: h.dead.length },
        { value: 'attention', label: t('待确认', 'Needs a look'), count: h.attention.length },
        { value: 'moved', label: t('已搬家', 'Moved'), count: h.moved.length },
        { value: 'dups', label: t('重复', 'Duplicates'), count: h.dupExtra },
        { value: 'suspicious', label: t('推广链接', 'Affiliate'), count: h.suspicious.length },
        { value: 'stale', label: t('沉睡', 'Dormant'), count: h.stale.length },
        { value: 'empty', label: t('空文件夹', 'Empty folders'), count: h.emptyFolders.length },
      ]} />
      <div class="toolbar">
        <span class="muted small">{desc[tab]}</span>
        <div class="grow" />
        {items.length > 0 && <Btn small onClick={() => (sel.sel.size === items.length ? sel.clear() : sel.all())}>{sel.sel.size === items.length ? t('取消全选', 'Select none') : t('全选', 'Select all')}</Btn>}
        {tab === 'dups' && h.dupGroups.length > 0 && <Btn small onClick={pickDupExtras}>{t('选中多余副本（保留最早）', 'Select extras (keep oldest)')}</Btn>}
        {tab === 'moved' && h.moved.length > 0 && <Btn small variant="primary" onClick={fixMoved}>{sel.sel.size ? t('更新选中项', 'Update selected') : t('全部更新为新地址', 'Update all')}</Btn>}
        {tab === 'empty' && h.emptyFolders.length > 0 && <Btn small variant="danger" onClick={delEmpty}>{t('全部删除', 'Delete all')}</Btn>}
        {tab === 'stale' && h.stale.length > 0 && <Btn small variant="primary" icon="archive" onClick={async () => {
          if (await confirmDialog(t('全部归档', 'Archive all'), fmt(t('把 {n} 个沉睡书签移到「其他书签 / 📦 Archive」，并保留原来的文件夹结构。随时可以搬回来。', 'Move {n} dormant bookmarks to “Other bookmarks / 📦 Archive”, keeping their folder structure. You can move them back anytime.'), { n: h.stale.length }), t('归档', 'Archive'))) {
            await archiveWithToast(lib, h.stale.map(b => b.id));
            await countCleanup();
          }
        }}>{fmt(t('全部归档 {n}', 'Archive all {n}'), { n: h.stale.length })}</Btn>}
      </div>

      {(tab === 'dead' || tab === 'attention' || tab === 'moved') && !h.checked && (
        <Empty icon="pulse" title={t('还没有检测过链接', 'Links have not been checked')}>
          <p>{t('检测会逐个访问你的书签链接（只取响应头，不下载正文），全部在本机完成。', 'Each bookmark URL is requested from your browser (headers only). Nothing leaves your machine.')}</p>
          <CheckBar urls={h.unchecked.map(b => b.url)} label={t('开始检测', 'Start checking')} />
        </Empty>
      )}

      <div class="list">
        {tab === 'dups' && h.dupGroups.map(g => (
          <div class="dup-group">
            {g.map((it, i) => <BookmarkRow key={it.id} it={it} selected={sel.sel.has(it.id)} onToggle={sel.toggle} extra={i === 0 ? <span class="badge b-ok">{t('最早', 'oldest')}</span> : undefined} />)}
          </div>
        ))}
        {tab === 'empty' && h.emptyFolders.map(f => (
          <div class="row folder-row"><Icon name="folder" /><div class="row-main"><div class="row-title">{f.title}</div><div class="row-meta">{f.pathArr.slice(0, -1).join(' / ')}</div></div>
            <IconBtn icon="trash" title={t('删除', 'Delete')} onClick={() => chrome.bookmarks.remove(f.id)} /></div>
        ))}
        {tab === 'stale' && <StaleGroups lib={lib} items={h.stale} sel={sel} />}
        {tab !== 'dups' && tab !== 'empty' && tab !== 'stale' && items.slice(0, 500).map(it => (
          <BookmarkRow key={it.id} it={it} selected={sel.sel.has(it.id)} onToggle={sel.toggle}
            extra={tab === 'moved' && status[it.url]?.finalUrl ? <div class="moved-to">→ {status[it.url].finalUrl}</div> : undefined} />
        ))}
        {tab !== 'stale' && items.length > 500 && <div class="muted center">{fmt(t('仅显示前 500 条（共 {n}），可全选后批量处理', 'Showing 500 of {n}; select all to act on every item'), { n: items.length })}</div>}
        {h.checked > 0 && tab !== 'empty' && !items.length && <Empty icon="check" title={t('很干净', 'All clean')} />}
        {tab === 'empty' && !h.emptyFolders.length && <Empty icon="check" title={t('很干净', 'All clean')} />}
      </div>
      <BulkBar ids={[...sel.sel]} onClear={sel.clear} onCleaned={countCleanup} />
      <RatingCard busy={sel.sel.size > 0} />
    </div>
  );
}

/* ================= Trash ================= */
function Trash() {
  const trash = store.useStored('trash');
  const [limit, setLimit] = useState(200);
  const restoreAll = async () => {
    await restoreEntries(trash);
    toast(t('已全部恢复', 'All restored'));
  };
  const empty = async () => {
    if (await confirmDialog(t('清空回收站', 'Empty Trash'), t('永久删除回收站中的所有记录？此操作无法撤销。', 'Permanently remove everything in Trash? This cannot be undone.'), t('清空', 'Empty'), true)) {
      await store.set('trash', []);
    }
  };
  if (!trash.length) return <Empty icon="trash" title={t('回收站是空的', 'Trash is empty')}><p>{t('在这里删除的书签都会先进回收站，随时可以按原路径恢复。', 'Bookmarks you delete here land in Trash and can be restored to their original folder.')}</p></Empty>;
  return (
    <div class="page">
      <div class="toolbar">
        <span class="muted small">{fmt(t('{n} 条记录', '{n} item(s)'), { n: trash.length })}</span>
        <div class="grow" />
        <Btn small icon="undo" onClick={restoreAll}>{t('全部恢复', 'Restore all')}</Btn>
        <Btn small variant="danger" icon="trash" onClick={empty}>{t('清空', 'Empty')}</Btn>
      </div>
      <div class="list">
        {trash.slice(0, limit).map(e => (
          <div class="row">
            <Favicon url={e.url} />
            <div class="row-main">
              <a class="row-title" href={e.url} target="_blank" rel="noreferrer">{e.title}</a>
              <div class="row-meta"><span><Icon name="folder" size={12} /> {e.pathArr.slice(1).join(' / ')}</span><span>{t('删除于', 'deleted')} {fmtDate(e.deletedAt)}</span></div>
            </div>
            <div class="row-acts show"><IconBtn icon="undo" title={t('恢复', 'Restore')} onClick={() => restoreEntries([e])} /></div>
          </div>
        ))}
      </div>
      {trash.length > limit && <div class="center"><Btn onClick={() => setLimit(l => l + 200)}>{t('加载更多', 'Load more')}</Btn></div>}
    </div>
  );
}

/* ================= Entry ================= */
export function LibraryView({ sub }: { sub: string }) {
  const { lib } = useLib();
  const [mode, arg] = sub.includes(':') ? [sub.split(':')[0], sub.split(':')[1]] : [sub || 'browse', ''];
  if (!lib) return null;
  return (
    <div>
      <div class="page-title">
        <h2>{t('知识库', 'Library')}</h2>
        <span class="muted">{fmt(t('{a} 个书签 · {b} 个文件夹', '{a} bookmarks · {b} folders'), { a: lib.items.length, b: lib.folders.length })}</span>
        <div class="grow" />
        <Tabs value={mode} onChange={v => go('library', v)} items={[
          { value: 'browse', label: <><Icon name="folder" size={14} /> {t('浏览与整理', 'Browse')}</> },
          { value: 'health', label: <><Icon name="pulse" size={14} /> {t('体检', 'Health check')}</> },
          { value: 'trash', label: <><Icon name="trash" size={14} /> {t('回收站', 'Trash')}</> },
        ]} />
      </div>
      {mode === 'browse' && <Browse lib={lib} folderId={arg || lib.rootFolders[0]?.id} />}
      {mode === 'health' && <Health lib={lib} />}
      {mode === 'trash' && <Trash />}
    </div>
  );
}

/* ================= Dormant bookmarks grouped by folder ================= */
function StaleGroups({ lib, items, sel }: { lib: Lib; items: Bookmark[]; sel: ReturnType<typeof useSelection> }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const groups = useMemo(() => {
    const m = new Map<string, Bookmark[]>();
    for (const b of items) {
      const k = b.pathArr.join(' / ');
      m.set(k, [...(m.get(k) || []), b]);
    }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [items]);
  if (!items.length) return null;
  return (
    <>
      {groups.map(([path, bms]) => {
        const isOpen = open.has(path);
        const oldest = Math.min(...bms.map(b => b.dateAdded));
        const allSel = bms.every(b => sel.sel.has(b.id));
        return (
          <div class="sg">
            <div class="sg-head" onClick={() => setOpen(s => { const n = new Set(s); n.has(path) ? n.delete(path) : n.add(path); return n; })}>
              <span class={`tw ${isOpen ? 'open' : ''}`}><Icon name="chev" size={12} /></span>
              <Icon name="folder" size={15} />
              <span class="sg-path">{path.split(' / ').slice(1).join(' / ') || path}</span>
              <span class="badge b-muted">{bms.length}</span>
              <span class="muted small">{fmt(t('最早 {d}', 'since {d}'), { d: fmtDate(oldest) })}</span>
              <div class="grow" />
              <Btn small variant="ghost" onClick={e => { e.stopPropagation(); sel.set(s => { const n = new Set(s); bms.forEach(b => (allSel ? n.delete(b.id) : n.add(b.id))); return n; }); }}>
                {allSel ? t('取消选择', 'Unselect') : t('选中这组', 'Select group')}
              </Btn>
              <Btn small icon="archive" onClick={e => { e.stopPropagation(); archiveWithToast(lib, bms.map(b => b.id)).then(countCleanup); }}>{t('归档这组', 'Archive group')}</Btn>
            </div>
            {isOpen && bms.map(it => <BookmarkRow key={it.id} it={it} selected={sel.sel.has(it.id)} onToggle={sel.toggle} showPath={false} />)}
          </div>
        );
      })}
    </>
  );
}
