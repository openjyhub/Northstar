import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Bookmark, LinkStatus } from '../../lib/types';
import { fmt, fmtDate, relTime, t } from '../../i18n';
import { Favicon, IconBtn, Btn, Icon } from './ui';
import { deleteWithUndo, editBookmark, linkProps, togglePin, useLib, lastUse, archiveWithToast, moveWithPicker } from '../state';

export function statusLabel(s: LinkStatus): { text: string; cls: string; tip: string } {
  const notes: Record<string, string> = {
    timeout: t('请求超时', 'Timed out'),
    network: t('无法连接（域名失效/拒绝连接/证书错误）', 'Cannot connect (DNS / refused / TLS)'),
    home: t('跳回首页，原页面可能已删除', 'Redirects to homepage — page likely removed'),
    login: t('跳转到登录页', 'Redirects to a login page'),
    unreachable: t('内网地址，当前网络不可达', 'Intranet address, unreachable from here'),
    '404': t('页面不存在 (404)', 'Not found (404)'),
    '410': t('页面已删除 (410)', 'Gone (410)'),
    'bad-url': t('URL 格式错误', 'Malformed URL'),
  };
  const tip = (s.note && (notes[s.note] || `HTTP ${s.note}`)) || (s.finalUrl ? `→ ${s.finalUrl}` : '');
  const map: Record<string, [string, string]> = {
    ok: [s.upgrade ? t('可升级 HTTPS', 'HTTPS available') : t('正常', 'OK'), s.upgrade ? 'warn' : 'ok'],
    redirect: [t('已跳转', 'Moved'), 'warn'],
    dead: [t('失效', 'Dead'), 'bad'],
    auth: [t('需登录', 'Login'), 'info'],
    uncertain: [t('不确定', 'Unsure'), 'info'],
    intranet: [t('内网', 'Intranet'), 'info'],
    skip: [t('非网页', 'Not web'), 'muted'],
  };
  const [text, cls] = map[s.status] || [s.status, 'muted'];
  return { text, cls, tip };
}

export function StatusBadge({ s }: { s?: LinkStatus }) {
  if (!s) return null;
  const l = statusLabel(s);
  return <span class={`badge b-${l.cls}`} title={l.tip}>{l.text}</span>;
}

interface RowProps {
  it: Bookmark;
  selected?: boolean;
  onToggle?: (id: string, shift: boolean) => void;
  showPath?: boolean;
  extra?: ComponentChildren;
  highlight?: string[];
  compact?: boolean;
}

function hl(text: string, words?: string[]): ComponentChildren {
  if (!words?.length) return text;
  const re = new RegExp(`(${words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'ig');
  return text.split(re).map((p, i) => (i % 2 ? <mark>{p}</mark> : p));
}

export function BookmarkRow({ it, selected, onToggle, showPath = true, extra, highlight, compact }: RowProps) {
  const { lib, hist, pins, status: allStatus, clicks } = useLib();
  const status = allStatus[it.url];
  const pinned = pins.includes(it.id);
  const h = hist.get(it.norm);
  const used = lastUse(it, hist, clicks);
  return (
    <div class={`row ${selected ? 'sel' : ''} ${compact ? 'compact' : ''}`} tabIndex={-1} data-krow>
      {onToggle && (
        <input type="checkbox" class="ck" checked={selected} aria-label={t('选择', 'Select')}
          onClick={e => onToggle(it.id, (e as MouseEvent).shiftKey)} />
      )}
      <Favicon url={it.url} />
      <div class="row-main">
        <a class="row-title" title={it.url} {...linkProps(it.url, it.id)}>{hl(it.title, highlight)}</a>
        <div class="row-meta">
          <span class="host">{hl(it.host || it.url.slice(0, 40), highlight)}</span>
          {showPath && <span class="path"><Icon name="folder" size={12} /> {it.pathArr.slice(1).join(' / ') || it.pathArr[0]}</span>}
          {!compact && <span title={t('添加时间', 'Added')}>{fmtDate(it.dateAdded)}</span>}
          {!compact && (h?.visitCount ? <span>{fmt(t('近 90 天访问 {n} 次', '{n} visits / 90d'), { n: h.visitCount })}</span> : used ? <span>{relTime(used)}</span> : null)}
          <StatusBadge s={status} />
        </div>
        {extra}
      </div>
      <div class="row-acts">
        <IconBtn icon="star" fill={pinned} active={pinned} title={pinned ? t('取消置顶', 'Unpin') : t('置顶到首页', 'Pin to home')} onClick={() => togglePin(it.id)} act="pin" />
        <IconBtn icon="edit" title={t('编辑', 'Edit')} onClick={() => editBookmark(it)} act="edit" />
        {lib && <IconBtn icon="move" title={t('移动', 'Move')} onClick={() => moveWithPicker(lib, [it.id])} act="move" />}
        {lib && <IconBtn icon="archive" title={t('归档', 'Archive')} onClick={() => archiveWithToast(lib, [it.id])} act="archive" />}
        {lib && <IconBtn icon="trash" title={t('删除', 'Delete')} onClick={() => deleteWithUndo(lib, [it.id])} act="del" />}
      </div>
    </div>
  );
}

/** List multi-select with Shift range selection */
export function useSelection(order: string[]) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  const toggle = (id: string, shift: boolean) => {
    setSel(prev => {
      const next = new Set(prev);
      if (shift && anchor) {
        const a = order.indexOf(anchor), b = order.indexOf(id);
        if (a >= 0 && b >= 0) {
          const [lo, hi] = a < b ? [a, b] : [b, a];
          for (let i = lo; i <= hi; i++) next.add(order[i]);
          return next;
        }
      }
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
    setAnchor(id);
  };
  const clear = () => setSel(new Set());
  const all = () => setSel(new Set(order));
  // Drop ids that no longer exist when the list changes
  const valid = new Set([...sel].filter(id => order.includes(id)));
  return { sel: valid, toggle, clear, all, set: setSel };
}

export function BulkBar({ ids, onClear, onCleaned, extra }: { ids: string[]; onClear: () => void; /** After a bulk archive or delete */ onCleaned?: () => void; extra?: ComponentChildren }) {
  const { lib } = useLib();
  if (!ids.length || !lib) return null;
  const openAll = () => ids.forEach(id => {
    const b = lib.byId.get(id);
    if (b?.kind === 'bm') chrome.tabs.create({ url: b.url, active: false });
  });
  return (
    <div class="bulkbar" role="toolbar">
      <span class="bulk-count">{fmt(t('已选 {n} 项', '{n} selected'), { n: ids.length })}</span>
      {extra}
      <Btn small icon="move" onClick={() => moveWithPicker(lib, ids).then(onClear)}>{t('移动', 'Move')}</Btn>
      <Btn small icon="archive" onClick={() => archiveWithToast(lib, ids).then(() => { onClear(); onCleaned?.(); })}>{t('归档', 'Archive')}</Btn>
      <Btn small icon="ext" onClick={openAll}>{t('全部打开', 'Open all')}</Btn>
      <Btn small icon="trash" variant="danger" onClick={() => deleteWithUndo(lib, ids).then(ok => { if (ok) { onClear(); onCleaned?.(); } })}>{t('删除', 'Delete')}</Btn>
      <Btn small variant="ghost" onClick={onClear}>{t('取消选择', 'Clear')}</Btn>
    </div>
  );
}
