import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import * as store from '../../lib/storage';
import type { Bookmark, FeedItem, Folder, Library } from '../../lib/types';
import { stripHtml } from '../../lib/feeds/xml';
import { summarizeUrl } from '../../lib/ai';
import { isArchived } from '../../lib/bookmarks';
import type { HistoryInfo } from '../../lib/bookmarks';
import { fmt, getLocale, relTime, t } from '../../i18n';
import { Favicon, Icon, IconBtn, Markdown, Spinner, modal, Btn } from '../components/ui';
import { isRead, type Story } from '../../lib/feeds/stories';
import { Reports, hideStory, markRead } from '../feed';
import { addToInbox, deleteBookmark, ensureOrigins, linkProps, saveAsBookmark, togglePin, usage, useLib } from '../state';

/** Stable hue derived from the domain, used for the color block when there is no image */
export function hueOf(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 360;
}
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

/* ---------------- Clock ---------------- */
export function Clock({ compact }: { compact?: boolean }) {
  const [now, setNow] = useState(new Date());
  const clockFormat = store.useStored('settings').clockFormat;
  const hourCycle = clockFormat === '24h' ? 'h23' : clockFormat === '12h' ? 'h12' : undefined;
  const locale = getLocale();
  const timeLocale = clockFormat === 'auto' ? navigator.language : locale;
  const resolved = new Intl.DateTimeFormat(timeLocale, { hour: 'numeric', hourCycle }).resolvedOptions().hourCycle;
  const is12h = resolved === 'h11' || resolved === 'h12';
  useEffect(() => {
    const i = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(i);
  }, []);
  const h = now.getHours();
  const greet = h < 6 ? t('夜深了', 'Good night') : h < 12 ? t('早上好', 'Good morning') : h < 18 ? t('下午好', 'Good afternoon') : t('晚上好', 'Good evening');
  return (
    <div class={`clock ${compact ? 'clock-compact' : ''}`}>
      <div class="clock-time">{now.toLocaleTimeString(timeLocale, { hour: is12h ? 'numeric' : '2-digit', minute: '2-digit', hourCycle })}</div>
      <div class="clock-sub">{greet} · {now.toLocaleDateString(locale, { weekday: compact ? 'short' : 'long', month: 'long', day: 'numeric' })}</div>
    </div>
  );
}

/* ---------------- Layout switcher ---------------- */
export function LayoutSwitch() {
  const s = store.useStored('settings');
  const opts: { v: typeof s.homeLayout; icon: string; label: string }[] = [
    { v: 'minimal', icon: 'search', label: t('简洁', 'Minimal') },
    { v: 'standard', icon: 'home', label: t('标准', 'Standard') },
    { v: 'full', icon: 'library', label: t('全屏', 'Full') },
  ];
  return (
    <div class="layout-switch" role="radiogroup" aria-label={t('首页布局', 'Home layout')}>
      {opts.map(o => (
        <button type="button" role="radio" aria-checked={s.homeLayout === o.v} class={s.homeLayout === o.v ? 'on' : ''}
          title={fmt(t('{x}模式（设为默认）', '{x} layout (sets default)'), { x: o.label })} onClick={() => store.patchSettings({ homeLayout: o.v })}>
          <Icon name={o.icon} size={14} /><span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------------- Section header ---------------- */
export function SectionHead({ icon, title, sub, children, onHide }: { icon: string; title: string; sub?: string; children?: ComponentChildren; onHide?: () => void }) {
  return (
    <div class="sec-head">
      <h3><Icon name={icon} /> {title}</h3>
      {sub && <span class="muted small">{sub}</span>}
      <div class="grow" />
      {children}
      {onHide && <IconBtn icon="eyeoff" title={t('在首页隐藏（可在设置中恢复）', 'Hide from home (restore in Settings)')} onClick={onHide} />}
    </div>
  );
}

export const hideSection = (key: string) => store.update('settings', st => ({ ...st, homeHidden: [...new Set([...st.homeHidden, key])] }));

/* ---------------- Shortcut tiles ---------------- */
export function Tile({ it, pinned }: { it: Bookmark; pinned?: boolean }) {
  return (
    <a class="tile" title={`${it.title}\n${it.url}`} {...linkProps(it.url, it.id)}>
      <span class="tile-icon tint" style={{ '--h': hueOf(it.host) } as Record<string, number>}><Favicon url={it.url} size={24} /></span>
      <span class="tile-title">{it.title}</span>
      {pinned && <button type="button" class="tile-x" title={t('取消置顶', 'Unpin')} onClick={e => { e.preventDefault(); e.stopPropagation(); togglePin(it.id); }}><Icon name="x" size={12} /></button>}
    </a>
  );
}

export function useShortcuts(max: number) {
  const { lib, hist, pins, clicks } = useLib();
  return useMemo(() => {
    if (!lib) return { pinned: [] as Bookmark[], frequent: [] as Bookmark[] };
    const pinned = pins.map(id => lib.byId.get(id)).filter((x): x is Bookmark => x?.kind === 'bm');
    const pinSet = new Set(pins);
    const frequent = lib.items.filter(it => !pinSet.has(it.id))
      .map(it => [it, usage(it, hist, clicks)] as const).filter(([, u]) => u > 0)
      .sort((a, b) => b[1] - a[1]).slice(0, Math.max(0, max - pinned.length)).map(([it]) => it);
    return { pinned, frequent };
  }, [lib, hist, pins, clicks, max]);
}

export function Shortcuts({ max }: { max: number }) {
  const { pinned, frequent } = useShortcuts(max);
  if (!pinned.length && !frequent.length) return null;
  return (
    <div class="tiles">
      {pinned.map(it => <Tile it={it} pinned />)}
      {frequent.map(it => <Tile it={it} />)}
    </div>
  );
}

/* ---------------- Radar cards ---------------- */
export function showSummary(it: FeedItem, onRead: () => void) {
  return modal<null>(close => <SummaryPanel it={it} onRead={onRead} close={() => close(null)} />);
}
function SummaryPanel({ it, onRead, close }: { it: FeedItem; onRead: () => void; close: () => void }) {
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    summarizeUrl(it.url, it.title, it.summary).then(setText).catch(async e => {
      if (e?.code === 'permission' && (await ensureOrigins([e.message]))) {
        summarizeUrl(it.url, it.title, it.summary).then(setText).catch(x => setErr(String(x?.message || x)));
      } else setErr(e?.code === 'not-configured' ? t('请先在设置中配置 AI', 'Configure AI in Settings first') : String(e?.message || e));
    });
  }, [it.url]);
  return (
    <div>
      <h3>{it.title}</h3>
      <div class="muted small">{it.sourceNames.join(' · ')} · {relTime(it.publishedAt)}</div>
      <div class="ai-box">{text ? <Markdown text={text} /> : err ? <span class="c-bad">{err}</span> : <><Spinner /> {t('正在阅读并总结…', 'Reading and summarizing…')}</>}</div>
      <div class="modal-actions">
        <Btn onClick={close}>{t('关闭', 'Close')}</Btn>
        <a class="btn btn-primary" {...linkProps(it.url, undefined, () => { onRead(); close(); })}>{t('打开原文', 'Open article')}</a>
      </div>
    </div>
  );
}

export function FeedCard({ story, featured, read }: { story: Story; featured?: boolean; read?: boolean }) {
  const { lib } = useLib();
  const { it, dups } = story;
  const onRead = () => markRead(story);
  const [imgOk, setImgOk] = useState(true);
  const host = hostOf(it.url);
  const summary = it.summary ? (/[<&]/.test(it.summary) ? stripHtml(it.summary) : it.summary) : '';
  const open = linkProps(it.url, undefined, onRead);
  return (
    <article class={`fcard ${featured ? 'featured' : ''} ${read ? 'read' : ''} ${it.image && imgOk ? '' : 'noimg'}`} style={{ '--h': hueOf(host) } as Record<string, number>} tabIndex={-1} data-krow>
      {it.image && imgOk
        ? <a class="fcard-img" {...open} tabIndex={-1}><img src={it.image} alt="" loading="lazy" referrerpolicy="no-referrer" onError={() => setImgOk(false)} /></a>
        : featured ? <a class="fcard-cover tint" style={{ '--h': hueOf(host) } as Record<string, number>} {...open} tabIndex={-1}><Favicon url={it.url} size={32} /><span>{host}</span></a> : null}
      <div class="fcard-body">
        <div class="fcard-src"><Favicon url={it.url} size={14} /><span>{it.sourceNames[0]}</span><span class="muted">· {relTime(it.publishedAt)}</span></div>
        <a class="fcard-title row-title" {...open}>{it.title}</a>
        {summary && <p class="fcard-sum">{summary}</p>}
        <div class="fcard-meta">
          {it.points ? <span><Icon name="arrowUp" size={12} /> {it.points}</span> : null}
          {it.commentsUrl ? <a {...linkProps(it.commentsUrl, undefined, onRead)}><Icon name="comment" size={12} /> {it.comments ?? ''}</a> : null}
          {it.matched.slice(0, 2).map(m => <span class="chip">{m}</span>)}
          <Reports dups={dups} onRead={onRead} />
        </div>
      </div>
      <div class="fcard-acts">
        <IconBtn icon="sparkle" title={t('AI 摘要', 'AI summary')} onClick={() => showSummary(it, onRead)} act="ai" />
        <IconBtn icon="inbox" title={t('稍后读', 'Read later')} onClick={() => addToInbox(it.url, it.title, 'feed')} act="inbox" />
        {lib && <IconBtn icon="bookmark" title={t('存为书签', 'Bookmark')} onClick={() => saveAsBookmark(lib, it.url, it.title)} act="pin" />}
        <IconBtn icon="eyeoff" title={t('不感兴趣', 'Hide')} onClick={() => hideStory(story)} act="del" />
      </div>
    </article>
  );
}

export function FeedGrid({ items, featuredFirst = true, dense }: { items: Story[]; featuredFirst?: boolean; dense?: boolean }) {
  const st = store.useStored('feedState');
  // Put an item with an image in the featured slot
  const first = featuredFirst ? items.findIndex(x => x.it.image) : -1;
  const ordered = first > 0 ? [items[first], ...items.filter((_, i) => i !== first)] : items;
  const ref = useRef<HTMLDivElement>(null);
  // Masonry: set each card's row span from its real height (2px grid rows), packed with dense
  useLayoutEffect(() => {
    const grid = ref.current;
    if (!grid) return;
    const layout = () => {
      for (const el of Array.from(grid.children) as HTMLElement[]) {
        el.style.gridRowEnd = 'auto';
        const h = el.getBoundingClientRect().height;
        el.style.gridRowEnd = `span ${Math.ceil((h + 14) / 2)}`;
      }
    };
    layout();
    const ro = new ResizeObserver(() => requestAnimationFrame(layout));
    ro.observe(grid);
    for (const el of Array.from(grid.children)) ro.observe(el); // a card grows when its reports are expanded
    const imgs = Array.from(grid.querySelectorAll('img'));
    imgs.forEach(img => img.addEventListener('load', layout));
    return () => { ro.disconnect(); imgs.forEach(img => img.removeEventListener('load', layout)); };
  }, [ordered.map(x => x.it.id).join('|'), st.read]);
  return (
    <div class={`fgrid ${dense ? 'dense' : ''}`} ref={ref}>
      {ordered.map((it, i) => <FeedCard key={it.it.id} story={it} featured={featuredFirst && i === 0} read={isRead(it, st.read)} />)}
    </div>
  );
}

/** Delete button shown on hover (goes to trash, undoable) */
function DelBtn({ id }: { id: string }) {
  return (
    <button type="button" class="del-x" title={t('删除书签（可撤销）', 'Delete bookmark (undoable)')} aria-label={t('删除', 'Delete')}
      onClick={e => { e.preventDefault(); e.stopPropagation(); deleteBookmark(id); }}>
      <Icon name="trash" size={12} />
    </button>
  );
}

/* ---------------- Bookmark cards (rediscover / recently added) ---------------- */
export function BookmarkCard({ it, meta }: { it: Bookmark; meta?: string }) {
  return (
    <a class="bcard" title={it.url} {...linkProps(it.url, it.id)} data-krow tabIndex={-1}>
      <span class="bcard-icon tint" style={{ '--h': hueOf(it.host) } as Record<string, number>}><Favicon url={it.url} size={20} /></span>
      <span class="bcard-title">{it.title}</span>
      <span class="bcard-meta">{meta ?? (it.pathArr.slice(1).join(' / ') || it.host)}</span>
      <DelBtn id={it.id} />
    </a>
  );
}

/* ---------------- Folder panels: the main contents of the library at a glance ---------------- */
export function useTopFolders(lib: Library | null, hist: Map<string, HistoryInfo>, clicks: store.Schema['clicks'], limit: number) {
  return useMemo(() => {
    if (!lib) return [] as { f: Folder; items: Bookmark[]; score: number }[];
    const all = (f: Folder): Bookmark[] => [...f.bmIds.map(id => lib.byId.get(id) as Bookmark), ...f.childFolderIds.flatMap(id => all(lib.byId.get(id) as Folder))];
    // Use top-level folders of Bookmarks bar/Other bookmarks; loose root bookmarks form one panel
    const cands: { f: Folder; items: Bookmark[] }[] = [];
    for (const r of lib.rootFolders) {
      for (const id of r.childFolderIds) {
        const f = lib.byId.get(id) as Folder;
        if (isArchived(f) || f.total === 0) continue;
        cands.push({ f, items: all(f) });
      }
      if (r.bmIds.length) cands.push({ f: r, items: r.bmIds.map(id => lib.byId.get(id) as Bookmark) });
    }
    const now = Date.now();
    return cands.map(c => {
      const ranked = c.items.map(b => [b, usage(b, hist, clicks) * 3 + Math.max(0, 5 - (now - b.dateAdded) / (180 * 864e5))] as const)
        .sort((a, b) => b[1] - a[1]);
      return { f: c.f, items: ranked.map(x => x[0]), score: ranked.slice(0, 10).reduce((s, x) => s + x[1], 0) + Math.log2(c.items.length + 1) };
    }).sort((a, b) => b.score - a.score).slice(0, limit);
  }, [lib, hist, clicks, limit]);
}

export function FolderPanels({ limit, perPanel }: { limit: number; perPanel: number }) {
  const { lib, hist, clicks } = useLib();
  const panels = useTopFolders(lib, hist, clicks, limit);
  return (
    <div class="fpanels">
      {panels.map(({ f, items }) => (
        <div class="fpanel">
          <div class="fpanel-head">
            <a href={`#/library/browse:${f.id}`} class="fpanel-title"><Icon name="folder" size={14} /> {f.title}</a>
            <span class="muted small">{items.length}</span>
          </div>
          <div class="chips-grid">
            {items.slice(0, perPanel).map(b => (
              <a class="bchip" title={`${b.title}\n${b.url}`} {...linkProps(b.url, b.id)}>
                <Favicon url={b.url} size={14} /><span>{b.title}</span>
                <DelBtn id={b.id} />
              </a>
            ))}
          </div>
          {items.length > perPanel && <a class="fpanel-more" href={`#/library/browse:${f.id}`}>{fmt(t('还有 {n} 个 →', '{n} more →'), { n: items.length - perPanel })}</a>}
        </div>
      ))}
    </div>
  );
}

/* ---------------- Status cards ---------------- */
export function StatCard({ icon, title, value, sub, href, tone, children }: { icon: string; title: string; value: ComponentChildren; sub?: ComponentChildren; href: string; tone?: 'warn' | 'bad' | 'ok'; children?: ComponentChildren }) {
  return (
    <a class={`scard ${tone ? 'tone-' + tone : ''}`} href={href}>
      <div class="scard-head"><Icon name={icon} size={15} /> {title}<span class="grow" /><Icon name="chev" size={12} /></div>
      <div class="scard-value">{value}</div>
      {sub && <div class="scard-sub">{sub}</div>}
      {children}
    </a>
  );
}

