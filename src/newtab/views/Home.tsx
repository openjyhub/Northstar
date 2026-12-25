import { useEffect, useMemo, useState } from 'preact/hooks';
import * as store from '../../lib/storage';
import type { Bookmark } from '../../lib/types';
import { sourceOrigins } from '../../lib/feeds/engine';
import { computeHealth } from '../../lib/health';
import { isArchived } from '../../lib/bookmarks';
import { newSince } from '../../lib/organize';
import { fmt, relTime, t } from '../../i18n';
import { Btn, IconBtn, Spinner, toast } from '../components/ui';
import { enableRadar } from '../quickstart';
import { addToInbox, lastUse, useLib } from '../state';
import { SearchBar } from '../home/SearchBar';
import { SecuritySection } from '../home/SecuritySection';
import { isRead } from '../../lib/feeds/stories';
import { CaughtUp, useStories } from '../feed';
import {
  BookmarkCard, Clock, FeedGrid, FolderPanels, LayoutSwitch, SectionHead, Shortcuts, StatCard, hideSection,
} from '../home/widgets';

/* ---------------- Data ---------------- */
function useHomeData(radarLimit: number) {
  const { lib, hist, clicks, status } = useLib();
  const settings = store.useStored('settings');
  const feed = useStories();
  const inbox = store.useStored('inbox');
  const review = store.useStored('review');
  const [seed, setSeed] = useState(() => Math.random());

  const fresh = useMemo(() => (lib ? newSince(lib, review) : []), [lib, review]);
  const health = useMemo(() => (lib ? computeHealth(lib, status, settings, hist, clicks) : null), [lib, status, settings, hist, clicks]);
  const radar = useMemo(() => feed.list.filter(s => !isRead(s, feed.state.read)).slice(0, radarLimit), [feed.list, feed.state, radarLimit]);
  const recent = useMemo(() => (lib ? [...lib.items].filter(b => !isArchived(b)).sort((a, b) => b.dateAdded - a.dateAdded).slice(0, 8) : []), [lib]);
  const rediscover = useMemo(() => {
    if (!lib) return [] as Bookmark[];
    const cut = Date.now() - 90 * 864e5;
    const pool = lib.items.filter(it => !isArchived(it) && status[it.url]?.status !== 'dead' && lastUse(it, hist, clicks) < cut && /^https?:/.test(it.url));
    let s = Math.floor(seed * 233280);
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const out: Bookmark[] = [];
    const used = new Set<number>();
    while (out.length < Math.min(8, pool.length)) {
      const i = Math.floor(rnd() * pool.length);
      if (!used.has(i)) { used.add(i); out.push(pool[i]); }
    }
    return out;
  }, [lib, seed]); // eslint-disable-line
  return { lib, settings, inbox, fresh, health, feed, radar, recent, rediscover, reshuffle: () => setSeed(Math.random()) };
}
type HomeData = ReturnType<typeof useHomeData>;

/* ---------------- Shared sections ---------------- */
function Stats({ d }: { d: HomeData }) {
  const { inbox, fresh, health, lib } = d;
  const pending = inbox.length + fresh.length;
  const issues = health ? health.dead.length + health.dupExtra + health.suspicious.length : 0;
  const backlog = health?.inboxFolders.reduce((n, f) => n + f.total, 0) || 0;
  return (
    <div class="scards">
      <StatCard icon="inbox" title={t('待整理', 'To triage')} value={pending} href={fresh.length && !inbox.length ? '#/inbox/new' : '#/inbox'} tone={pending ? 'warn' : undefined}
        sub={fmt(t('收件箱 {a} · 新收藏 {b}', 'inbox {a} · new {b}'), { a: inbox.length, b: fresh.length })}>
        {backlog > 0 && <div class="scard-foot">{fmt(t('历史积压 {n}', 'backlog {n}'), { n: backlog })}</div>}
      </StatCard>
      <StatCard icon="pulse" title={t('收藏夹体检', 'Library health')} value={health && !health.checked ? '—' : issues} href="#/library/health" tone={health && !health.checked ? undefined : issues ? 'bad' : 'ok'}
        sub={health && !health.checked ? t('还没有检测过链接', 'Links have not been checked') : health ? fmt(t('失效 {a} · 重复 {b} · 推广 {c}', 'dead {a} · dup {b} · affiliate {c}'), { a: health.checked ? health.dead.length : '—', b: health.dupExtra, c: health.suspicious.length }) : ''}>
        {health && <div class="scard-foot">{fmt(t('{n} 个书签 · {s} 个沉睡', '{n} bookmarks · {s} dormant'), { n: lib?.items.length || 0, s: health.stale.length })}</div>}
      </StatCard>
    </div>
  );
}

/** Empty radar: offer the shortest path to content instead of a dead end */
function RadarEmpty() {
  const sources = store.useStored('sources');
  const meta = store.useStored('feedMeta');
  const [busy, setBusy] = useState(false);
  const [needsAccess, setNeedsAccess] = useState(false);
  useEffect(() => {
    const origins = [...new Set(sources.filter(x => x.enabled).flatMap(sourceOrigins))];
    if (!origins.length) { setNeedsAccess(false); return; }
    chrome.permissions.contains({ origins }).then(ok => setNeedsAccess(!ok));
  }, [sources]);
  const turnOn = async () => {
    setBusy(true);
    try {
      if (!(await enableRadar())) toast(t('没有授权访问信息源网站，雷达暂时无法抓取', 'Site access was not granted, so Radar cannot fetch yet'), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };
  if (!sources.length || needsAccess) {
    return (
      <div class="card-empty radar-cta">
        <div>{!sources.length
          ? t('打开雷达，按你关注的主题从技术社区挑出一手资讯。', 'Turn on Radar to get first-hand tech news picked by the topics you follow.')
          : t('雷达需要访问信息源网站才能抓取内容。', 'Radar needs access to your source sites to fetch content.')}</div>
        <Btn variant="primary" onClick={turnOn} disabled={busy}>{busy ? <Spinner /> : null} {!sources.length ? t('一键开启雷达', 'Turn on Radar') : t('授权并刷新', 'Grant access and refresh')}</Btn>
        <a class="link" href="#/settings/sources">{t('自己挑选信息源', 'Choose sources yourself')}</a>
      </div>
    );
  }
  return <div class="card-empty">{meta.running ? t('正在抓取…', 'Fetching…') : t('还没有匹配你兴趣的新内容。', 'Nothing new matching your interests yet.')} <a class="link" href="#/settings/sources">{t('配置信息源', 'Set up sources')}</a></div>;
}

function RadarSection({ d, dense }: { d: HomeData; dense?: boolean }) {
  if (d.settings.focus || d.settings.homeHidden.includes('radar')) return null;
  const { limit, read, list, done, more, hasMore } = d.feed;
  const sub = !list.length ? undefined : limit ? fmt(t('今日已读 {a}/{b}', '{a} of {b} read today'), { a: read, b: list.length }) : fmt(t('{n} 条与你相关', '{n} relevant'), { n: d.radar.length });
  return (
    <section class="hsec">
      <SectionHead icon="radar" title={t('今日雷达', "Today's radar")} sub={sub} onHide={() => hideSection('radar')}>
        <a class="link" href="#/radar">{t('查看全部', 'See all')} →</a>
      </SectionHead>
      {d.radar.length
        ? <FeedGrid items={d.radar} dense={dense} />
        : done ? <CaughtUp more={hasMore ? more : undefined} limit={limit} /> : <RadarEmpty />}
    </section>
  );
}

function CardsSection({ id, icon, title, items, meta, tools }: { id: string; icon: string; title: string; items: Bookmark[]; meta?: (b: Bookmark) => string; tools?: preact.ComponentChildren }) {
  const s = store.useStored('settings');
  if (s.homeHidden.includes(id) || !items.length) return null;
  return (
    <section class="hsec">
      <SectionHead icon={icon} title={title} onHide={() => hideSection(id)}>{tools}</SectionHead>
      <div class="bgrid">{items.map(b => <BookmarkCard it={b} meta={meta?.(b)} />)}</div>
    </section>
  );
}

function FoldersSection({ limit, perPanel }: { limit: number; perPanel: number }) {
  const s = store.useStored('settings');
  if (s.homeHidden.includes('folders')) return null;
  return (
    <section class="hsec">
      <SectionHead icon="folder" title={t('我的收藏夹', 'My bookmarks')} onHide={() => hideSection('folders')}>
        <a class="link" href="#/library/browse">{t('全部', 'All')} →</a>
      </SectionHead>
      <FolderPanels limit={limit} perPanel={perPanel} />
    </section>
  );
}

/* ---------------- Three layouts ---------------- */
function Minimal() {
  return (
    <div class="home layout-minimal">
      <div class="home-switch"><LayoutSwitch /></div>
      <section class="hero hero-minimal">
        <Clock />
        <SearchBar />
        <Shortcuts max={10} />
      </section>
    </div>
  );
}

function Standard() {
  const d = useHomeData(7);
  // Focus mode leaves the main column empty: move the folders there
  const focus = d.settings.focus;
  const folders = <FoldersSection limit={6} perPanel={8} />;
  return (
    <div class="home layout-standard">
      <div class="home-switch"><LayoutSwitch /></div>
      <section class="hero">
        <Clock />
        <SearchBar />
      </section>
      <Shortcuts max={16} />
      <div class="std-grid">
        <div class="std-main"><SecuritySection limit={6} /><RadarSection d={d} />{focus && folders}</div>
        <aside class="std-side">
          <Stats d={d} />
          <CardsSection id="recent" icon="bookmark" title={t('最近收藏', 'Recently added')} items={d.recent.slice(0, 4)} meta={b => relTime(b.dateAdded)} />
          <CardsSection id="rediscover" icon="shuffle" title={t('重温一下', 'Rediscover')} items={d.rediscover.slice(0, 4)}
            tools={<IconBtn icon="refresh" title={t('换一批', 'Shuffle')} onClick={d.reshuffle} />} />
        </aside>
      </div>
      {!focus && folders}
    </div>
  );
}

function Full() {
  const d = useHomeData(13);
  const focus = d.settings.focus;
  const folders = <FoldersSection limit={12} perPanel={12} />;
  return (
    <div class="home layout-full">
      <div class="full-top">
        <Clock compact />
        <SearchBar variant="compact" />
        <LayoutSwitch />
      </div>
      <Shortcuts max={24} />
      <div class="full-grid">
        <div class="full-main"><SecuritySection limit={8} /><RadarSection d={d} dense />{focus && folders}</div>
        <aside class="full-side">
          <Stats d={d} />
          <CardsSection id="recent" icon="bookmark" title={t('最近收藏', 'Recently added')} items={d.recent.slice(0, 6)} meta={b => relTime(b.dateAdded)} />
          <CardsSection id="rediscover" icon="shuffle" title={t('重温一下', 'Rediscover')} items={d.rediscover.slice(0, 6)}
            tools={<IconBtn icon="refresh" title={t('换一批', 'Shuffle')} onClick={d.reshuffle} />} />
        </aside>
      </div>
      {!focus && folders}
    </div>
  );
}

export function Home() {
  const s = store.useStored('settings');
  useEffect(() => {
    // Pasting a URL on the page saves it to the inbox
    const on = (e: ClipboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      const text = e.clipboardData?.getData('text')?.trim() || '';
      if (/^https?:\/\/\S+$/.test(text)) addToInbox(text, text, 'manual');
    };
    addEventListener('paste', on);
    return () => removeEventListener('paste', on);
  }, []);
  useEffect(() => {
    document.querySelector('main.view')?.setAttribute('data-layout', s.homeLayout);
    return () => document.querySelector('main.view')?.removeAttribute('data-layout');
  }, [s.homeLayout]);
  if (s.homeLayout === 'minimal') return <Minimal />;
  if (s.homeLayout === 'full') return <Full />;
  return <Standard />;
}

