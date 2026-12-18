import { useEffect, useMemo, useState } from 'preact/hooks';
import * as store from '../../lib/storage';
import type { Bookmark, InboxItem, Library } from '../../lib/types';
import { computeHealth, folderBookmarks } from '../../lib/health';
import { archiveBookmarks, trashBookmarks, restoreEntries } from '../../lib/bookmarks';
import { classifyBookmarks, isConfigured, summarizeUrl } from '../../lib/ai';
import { fmt, fmtDate, relTime, t } from '../../i18n';
import { Btn, Empty, Favicon, Icon, IconBtn, Kbd, Markdown, Spinner, Tabs, toast } from '../components/ui';
import { BookmarkRow, BulkBar, StatusBadge, useSelection } from '../components/BookmarkRow';
import { aiOrganize, folderPaths, resolveFolderPath } from '../components/AiOrganize';
import { duplicatesOf, markAllReviewed, markHandled, newSince, processNew, undoAutoMoves } from '../../lib/organize';
import type { Suggestion } from '../../lib/types';
import { pickFolder, useLib, linkProps, deleteWithUndo, useRoute } from '../state';
import { aiErrorText } from './Radar';

/** Triage item: a link in the inbox, or a bookmark in an unsorted folder */
type Card = { kind: 'inbox'; item: InboxItem } | { kind: 'bm'; item: Bookmark };

async function removeInbox(id: string) {
  await store.update('inbox', l => l.filter(x => x.id !== id));
}

function Triage({ cards, lib, onExit }: { cards: Card[]; lib: Library; onExit: () => void }) {
  const settings = store.useStored('settings');
  const stored = store.useStored('suggestions');
  const { status } = useLib();
  const [i, setI] = useState(0);
  const [done, setDone] = useState(0);
  const [sug, setSug] = useState<{ folder: string; reason: string } | null>(null);
  const [sum, setSum] = useState<string | null>(null);
  const [busy, setBusy] = useState<'' | 'sug' | 'sum'>('');
  const card = cards[i];
  const ai = isConfigured(settings);
  const url = card?.item.url || '';
  const title = card?.item.title || '';

  useEffect(() => {
    const pre = card?.kind === 'bm' ? stored[card.item.id] : undefined;
    setSug(pre ? { folder: pre.folder, reason: pre.reason } : null);
    setSum(null);
  }, [i, card?.item.id]); // eslint-disable-line

  const next = (handled: boolean) => {
    if (handled) setDone(d => d + 1);
    setI(x => x + 1);
  };

  const save = async (folderId?: string | null) => {
    const pid = folderId ?? (await pickFolder(lib, t('存入文件夹…', 'File into…'), sug?.folder));
    if (!pid) return;
    if (card.kind === 'inbox') {
      await chrome.bookmarks.create({ parentId: pid, title, url });
      await removeInbox(card.item.id);
    } else {
      await chrome.bookmarks.move(card.item.id, { parentId: pid });
      await markHandled([card.item.id]);
    }
    next(true);
  };
  const acceptSuggestion = async () => sug && save(await resolveFolderPath(lib, sug.folder));
  const archive = async () => {
    if (card.kind === 'inbox') await removeInbox(card.item.id);
    else {
      await archiveBookmarks(lib, [card.item.id]);
      await markHandled([card.item.id]);
    }
    next(true);
  };
  const keep = async () => {
    if (card.kind !== 'bm') return;
    await markHandled([card.item.id]);
    next(true);
  };
  const del = async () => {
    if (card.kind === 'inbox') {
      const item = card.item;
      await removeInbox(item.id);
      toast(t('已移除', 'Removed'), { action: { label: t('撤销', 'Undo'), run: () => store.update('inbox', l => [item, ...l]) } });
    } else {
      const e = await trashBookmarks(lib, [card.item.id]);
      toast(t('已删除', 'Deleted'), { action: { label: t('撤销', 'Undo'), run: () => restoreEntries(e) } });
    }
    next(true);
  };
  const suggest = async () => {
    setBusy('sug');
    try {
      const [r] = await classifyBookmarks([{ id: card.item.id, title, url }], folderPaths(lib));
      if (r) setSug({ folder: r.folder, reason: r.reason });
    } catch (e) {
      toast(aiErrorText(e), { kind: 'error' });
    } finally {
      setBusy('');
    }
  };
  const summarize = async () => {
    setBusy('sum');
    try {
      setSum(await summarizeUrl(url, title));
    } catch (e) {
      toast(aiErrorText(e), { kind: 'error' });
    } finally {
      setBusy('');
    }
  };

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]') || !card) return;
      const k = e.key.toLowerCase();
      if (k === '1' || k === 's') save();
      else if (k === '2' || k === 'a') archive();
      else if (k === '3' || k === 'd' || k === 'delete') del();
      else if (k === 'arrowright' || k === 'n') next(false);
      else if (k === 'arrowleft') setI(x => Math.max(0, x - 1));
      else if (k === 'o') chrome.tabs.create({ url, active: false });
      else if (k === 'k' && card.kind === 'bm') keep();
      else if (k === 'enter' && sug) acceptSuggestion();
      else if (k === 'escape') onExit();
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  });

  if (!card) {
    return (
      <Empty icon="check" title={t('整理完成！', 'All done!')}>
        <p>{fmt(t('本轮处理了 {n} 条。', 'You handled {n} item(s) this round.'), { n: done })}</p>
        <Btn variant="primary" onClick={onExit}>{t('返回', 'Back')}</Btn>
      </Empty>
    );
  }

  const added = card.kind === 'inbox' ? card.item.addedAt : card.item.dateAdded;
  return (
    <div class="triage">
      <div class="triage-top">
        <Btn small variant="ghost" icon="x" onClick={onExit}>{t('退出整理', 'Exit')}</Btn>
        <div class="progress"><div style={{ width: `${(i / cards.length) * 100}%` }} /></div>
        <span class="muted small">{i + 1} / {cards.length} · {fmt(t('已处理 {n}', '{n} handled'), { n: done })}</span>
      </div>
      <div class="triage-card">
        <div class="triage-head">
          <Favicon url={url} size={32} />
          <div>
            <a class="triage-title" href={url} target="_blank" rel="noreferrer">{title}</a>
            <div class="muted small break">{url}</div>
            <div class="muted small">
              {fmt(t('{t}收藏', 'saved {t}'), { t: relTime(added) })} · {fmtDate(added)}
              {card.kind === 'bm' && <> · <Icon name="folder" size={12} /> {card.item.pathArr.slice(1).join(' / ')}</>}
              {' '}<StatusBadge s={status[url]} />
            </div>
          </div>
        </div>
        {sum && <div class="ai-box"><Markdown text={sum} /></div>}
        {sug && (
          <button type="button" class="suggest" onClick={acceptSuggestion}>
            ✨ {t('建议存入', 'Suggested')}: <b>{sug.folder}</b> <span class="muted">— {sug.reason}</span> <Kbd>Enter</Kbd>
          </button>
        )}
        {ai && !sug && !sum && (
          <div class="triage-ai">
            <Btn small icon="sparkle" onClick={suggest} disabled={!!busy}>{busy === 'sug' ? <Spinner /> : null}{t('建议文件夹', 'Suggest folder')}</Btn>
            <Btn small icon="sparkle" onClick={summarize} disabled={!!busy}>{busy === 'sum' ? <Spinner /> : null}{t('这页讲了什么', 'What is this?')}</Btn>
          </div>
        )}
        <div class="triage-actions">
          <Btn variant="primary" icon="folder" onClick={() => save()}>{t('存入文件夹', 'File it')} <Kbd>1</Kbd></Btn>
          <Btn icon="archive" onClick={archive}>{card.kind === 'inbox' ? t('看完了', 'Done') : t('归档', 'Archive')} <Kbd>2</Kbd></Btn>
          <Btn variant="danger" icon="trash" onClick={del}>{t('删除', 'Delete')} <Kbd>3</Kbd></Btn>
          {card.kind === 'bm' && <Btn variant="ghost" icon="check" onClick={keep}>{t('保留原处', 'Keep here')} <Kbd>K</Kbd></Btn>}
          <Btn variant="ghost" onClick={() => next(false)}>{t('跳过', 'Skip')} <Kbd>→</Kbd></Btn>
          <Btn variant="ghost" icon="ext" onClick={() => chrome.tabs.create({ url, active: false })}>{t('打开', 'Open')} <Kbd>O</Kbd></Btn>
        </div>
      </div>
    </div>
  );
}

/* ---------------- New bookmarks: added since the last review ---------------- */
function NewExtra({ b, lib, sug }: { b: Bookmark; lib: Library; sug?: Suggestion }) {
  const dups = duplicatesOf(lib, b);
  const accept = async () => {
    if (!sug) return;
    await chrome.bookmarks.move(b.id, { parentId: await resolveFolderPath(lib, sug.folder) });
    await markHandled([b.id]);
    toast(fmt(t('已移到 {p}', 'Moved to {p}'), { p: sug.folder }));
  };
  return (
    <div class="new-extra">
      {dups.length > 0 && (
        <div class="new-line warn">
          <Icon name="link" size={13} /> {fmt(t('重复：已收藏在「{p}」', 'Duplicate of a bookmark in “{p}”'), { p: dups[0].pathArr.slice(1).join(' / ') || dups[0].pathArr[0] })}
          <Btn small variant="ghost" onClick={() => deleteWithUndo(lib, [b.id])}>{t('删除这条', 'Delete this one')}</Btn>
        </div>
      )}
      {sug && sug.folder !== b.pathArr.join('/') && (
        <div class="new-line">
          ✨ {t('建议', 'Suggested')}: <b>{sug.folder}</b>{!sug.exists && <span class="badge b-info">{t('新文件夹', 'new folder')}</span>} <span class="muted">— {sug.reason}</span>
          <Btn small onClick={accept}>{t('接受', 'Accept')}</Btn>
        </div>
      )}
      <div class="new-line">
        <Btn small variant="ghost" icon="check" onClick={() => markHandled([b.id])}>{t('保留在当前位置', 'Keep where it is')}</Btn>
      </div>
    </div>
  );
}

function NewPanel({ lib, items, onTriage }: { lib: Library; items: Bookmark[]; onTriage: () => void }) {
  const review = store.useStored('review');
  const sugg = store.useStored('suggestions');
  const autoLog = store.useStored('autoLog');
  const settings = store.useStored('settings');
  const [busy, setBusy] = useState(false);
  const sel = useSelection(items.map(b => b.id));
  const withSug = items.filter(b => sugg[b.id] && sugg[b.id].folder !== b.pathArr.join('/'));
  const acceptTargets = sel.sel.size ? withSug.filter(b => sel.sel.has(b.id)) : withSug;

  const run = async () => {
    setBusy(true);
    try {
      const r = await processNew({ allowChromeAI: true, force: true });
      const parts = [fmt(t('检测 {c} 条链接', 'checked {c} link(s)'), { c: r.checked })];
      if (isConfigured(settings)) parts.push(fmt(t('生成 {s} 条建议', '{s} suggestion(s)'), { s: r.suggested }));
      if (r.moved) parts.push(fmt(t('自动归位 {m} 条', 'auto-filed {m}'), { m: r.moved }));
      toast(parts.join(' · '));
    } catch (e) {
      toast(aiErrorText(e), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const acceptAll = async () => {
    const cache = new Map<string, string>();
    for (const b of acceptTargets) {
      const f = sugg[b.id].folder;
      if (!cache.has(f)) cache.set(f, await resolveFolderPath(lib, f));
      await chrome.bookmarks.move(b.id, { parentId: cache.get(f)! });
    }
    await markHandled(acceptTargets.map(b => b.id));
    toast(fmt(t('已按建议移动 {n} 个书签', 'Moved {n} bookmark(s) as suggested'), { n: acceptTargets.length }));
    sel.clear();
  };
  const reviewedAll = async () => {
    await markAllReviewed();
    toast(t('已全部标记为已整理', 'All marked as reviewed'));
  };
  const modeText = {
    off: t('自动整理已关闭', 'Auto-organize is off'),
    suggest: t('新书签会自动查重、检测链接，并（配置 AI 后）生成归类建议，由你确认', 'New bookmarks are de-duplicated, link-checked and (with AI) get a folder suggestion for you to confirm'),
    auto: t('放在书签栏根目录或 Temp 类文件夹的新书签，会自动移到建议的已有文件夹，可撤销', 'New bookmarks left in a root or Temp-like folder move to the suggested existing folder automatically (undoable)'),
  }[settings.autoOrganize];

  return (
    <>
      <div class="new-head">
        <div>
          <b>{fmt(t('上次整理：{t}', 'Last reviewed: {t}'), { t: relTime(review.since) || '—' })}</b>
          <span class="muted"> · {fmt(t('之后新增 {n} 个书签待整理', '{n} bookmark(s) added since'), { n: items.length })}</span>
          <div class="muted small">{modeText} · <a class="link" href="#/settings/general">{t('更改', 'Change')}</a></div>
        </div>
        <div class="grow" />
        <Btn small icon={busy ? undefined : 'sparkle'} onClick={run} disabled={busy || !items.length}>{busy ? <Spinner /> : null}{isConfigured(settings) ? t('立即分析', 'Analyze now') : t('立即检测', 'Check now')}</Btn>
        {withSug.length > 0 && <Btn small variant="primary" onClick={acceptAll}>{fmt(t('接受 {n} 条建议', 'Accept {n} suggestion(s)'), { n: acceptTargets.length })}</Btn>}
        {items.length > 0 && <Btn small icon="keyboard" onClick={onTriage}>{t('逐条整理', 'Triage')}</Btn>}
        {items.length > 0 && <Btn small variant="ghost" onClick={reviewedAll}>{t('全部标记已整理', 'Mark all reviewed')}</Btn>}
      </div>
      {items.length === 0
        ? <Empty icon="check" title={t('没有新的书签需要整理', 'No new bookmarks to review')}>
            <p>{t('之后新加的书签会自动出现在这里，工具栏图标上的数字就是待整理数量。', 'Bookmarks you add from now on show up here; the toolbar badge shows how many are waiting.')}</p>
          </Empty>
        : <div class="list">{items.map(b => <BookmarkRow key={b.id} it={b} selected={sel.sel.has(b.id)} onToggle={sel.toggle} extra={<NewExtra b={b} lib={lib} sug={sugg[b.id]} />} />)}</div>}
      {autoLog.length > 0 && (
        <details class="autolog">
          <summary>{fmt(t('最近自动归位 {n} 条', '{n} recent automatic move(s)'), { n: autoLog.length })}</summary>
          <div class="toolbar">
            <div class="grow" />
            <Btn small icon="undo" onClick={() => undoAutoMoves(autoLog)}>{t('全部撤销', 'Undo all')}</Btn>
            <Btn small variant="ghost" onClick={() => store.set('autoLog', [])}>{t('清空记录', 'Clear log')}</Btn>
          </div>
          <div class="list">
            {autoLog.slice(0, 50).map(e => (
              <div class="row">
                <div class="row-main">
                  <div class="row-title">{e.title}</div>
                  <div class="row-meta"><span>{e.fromPath}</span> → <b>{e.toPath}</b><span>{relTime(e.at)}</span></div>
                </div>
                <div class="row-acts show"><IconBtn icon="undo" title={t('撤销', 'Undo')} onClick={() => undoAutoMoves([e])} /></div>
              </div>
            ))}
          </div>
        </details>
      )}
      <BulkBar ids={[...sel.sel]} onClear={sel.clear} extra={<Btn small icon="check" onClick={() => markHandled([...sel.sel]).then(sel.clear)}>{t('标记已整理', 'Mark reviewed')}</Btn>} />
    </>
  );
}

function InboxRow({ it }: { it: InboxItem }) {
  const { lib } = useLib();
  return (
    <div class="row">
      <Favicon url={it.url} />
      <div class="row-main">
        <a class="row-title" {...linkProps(it.url)}>{it.title}</a>
        <div class="row-meta"><span class="host">{it.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)}</span><span>{relTime(it.addedAt)}</span></div>
      </div>
      <div class="row-acts">
        {lib && <IconBtn icon="folder" title={t('存为书签', 'File as bookmark')} onClick={async () => {
          const pid = await pickFolder(lib, t('存入文件夹…', 'File into…'));
          if (pid) { await chrome.bookmarks.create({ parentId: pid, title: it.title, url: it.url }); await removeInbox(it.id); }
        }} />}
        <IconBtn icon="trash" title={t('移除', 'Remove')} onClick={() => removeInbox(it.id)} />
      </div>
    </div>
  );
}

export function Inbox() {
  const { lib, hist, status, clicks } = useLib();
  const inbox = store.useStored('inbox');
  const settings = store.useStored('settings');
  const review = store.useStored('review');
  const fresh = useMemo(() => (lib ? newSince(lib, review) : []), [lib, review]);
  const [, sub] = useRoute();
  const [tab, setTab] = useState<string>(sub === 'new' ? 'new' : 'inbox');
  useEffect(() => { if (sub === 'new') setTab('new'); }, [sub]);
  const [autoPicked, setAutoPicked] = useState(false);
  const [triage, setTriage] = useState<Card[] | null>(null);

  const health = useMemo(() => (lib ? computeHealth(lib, status, settings, hist, clicks) : null), [lib, status, settings, hist, clicks]);
  const folders = health?.inboxFolders || [];
  const folderItems = useMemo(
    () => (lib && tab !== 'inbox' && tab !== 'new' ? folderBookmarks(lib, tab, true).sort((a, b) => a.dateAdded - b.dateAdded) : []),
    [lib, tab],
  );
  const sel = useSelection(folderItems.map(b => b.id));
  useEffect(() => {
    if (autoPicked || !lib || sub) return;
    setAutoPicked(true);
    if (!inbox.length) setTab(fresh.length ? 'new' : folders[0]?.id || 'inbox');
  }, [lib, folders.length]); // eslint-disable-line

  if (!lib) return null;
  if (triage) return <Triage cards={triage} lib={lib} onExit={() => setTriage(null)} />;

  const startTriage = () => {
    if (tab === 'inbox') setTriage([...inbox].sort((a, b) => a.addedAt - b.addedAt).map(item => ({ kind: 'inbox' as const, item })));
    else if (tab === 'new') setTriage([...fresh].reverse().map(item => ({ kind: 'bm' as const, item })));
    else setTriage(folderItems.map(item => ({ kind: 'bm' as const, item })));
  };
  const count = tab === 'inbox' ? inbox.length : tab === 'new' ? 0 : folderItems.length;

  return (
    <div class="page">
      <div class="page-head">
        <div>
          <h2>{t('收件箱', 'Inbox')}</h2>
          <p class="muted">{t('先收下，再定期整理。一次只看一条：存入文件夹、归档或删除。', 'Capture first, triage later — one item at a time: file, archive or delete.')}</p>
        </div>
        <div class="grow" />
        {count > 0 && <Btn variant="primary" icon="keyboard" onClick={startTriage}>{t('开始整理', 'Start triage')}</Btn>}
      </div>
      <Tabs value={tab} onChange={setTab} items={[
        { value: 'inbox', label: t('收件箱', 'Inbox'), count: inbox.length },
        { value: 'new', label: <><Icon name="sparkle" size={13} /> {t('新收藏', 'New bookmarks')}</>, count: fresh.length },
        ...folders.map(f => ({ value: f.id, label: <span class="tab-backlog"><Icon name="folder" size={13} /> {f.title}</span>, count: f.total })),
      ]} />
      {tab === 'inbox' && (
        inbox.length === 0
          ? <Empty icon="inbox" title={t('收件箱是空的', 'Inbox zero')}>
              <p>{t('在任意网页点击工具栏上的 Northstar 图标、按 Alt+Shift+S、右键「保存到收件箱」，或在新标签页直接粘贴链接。', 'Click the Northstar toolbar icon on any page, press Alt+Shift+S, use the right-click menu, or paste a URL on the new tab page.')}</p>
            </Empty>
          : <div class="list">{inbox.map(it => <InboxRow it={it} key={it.id} />)}</div>
      )}
      {tab === 'new' && <NewPanel lib={lib} items={fresh} onTriage={startTriage} />}
      {tab !== 'inbox' && tab !== 'new' && (
        <>
          <div class="toolbar">
            <span class="muted small">{fmt(t('这个文件夹里有 {n} 个书签，最早的收藏于 {d}。', '{n} bookmarks here, oldest from {d}.'), { n: folderItems.length, d: fmtDate(folderItems[0]?.dateAdded || 0) })}</span>
            <div class="grow" />
            <Btn small icon="sparkle" onClick={() => aiOrganize(lib, folderItems)}>{t('AI 批量归类', 'AI organize')}</Btn>
          </div>
          <div class="list">
            {folderItems.map(it => <BookmarkRow key={it.id} it={it} selected={sel.sel.has(it.id)} onToggle={sel.toggle} />)}
          </div>
          <BulkBar ids={[...sel.sel]} onClear={sel.clear} />
        </>
      )}
    </div>
  );
}
