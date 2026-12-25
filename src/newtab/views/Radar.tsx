import { useEffect, useMemo, useState } from 'preact/hooks';
import * as store from '../../lib/storage';
import type { FeedItem } from '../../lib/types';
import { refreshFeeds, sourceOrigins } from '../../lib/feeds/engine';
import { localDay } from '../../lib/feeds/daily';
import { isRead, members, type Story } from '../../lib/feeds/stories';
import { AIError, isConfigured, makeDigest, summarizeUrl } from '../../lib/ai';
import { fmt, relTime, t } from '../../i18n';
import { stripHtml } from '../../lib/feeds/xml';
import { FeedGrid } from '../home/widgets';
import { Btn, Empty, Favicon, Icon, IconBtn, Markdown, Spinner, Tabs, toast } from '../components/ui';
import { CaughtUp, Reports, hideStory, markRead, useStories } from '../feed';
import { addToInbox, ensureOrigins, saveAsBookmark, useLib } from '../state';

type Mode = 'foryou' | 'all' | 'unread';

export async function grantSourcePermissions(): Promise<boolean> {
  const sources = await store.get('sources');
  const origins = [...new Set(sources.filter(s => s.enabled).flatMap(sourceOrigins))];
  return ensureOrigins(origins);
}

export function aiErrorText(e: unknown): string {
  if (e instanceof AIError) {
    if (e.code === 'not-configured') return t('请先在设置中配置 AI', 'Configure AI in Settings first');
    if (e.code === 'permission') return t('需要授权访问该网站才能读取正文', 'Grant site access to read the page');
    return e.message;
  }
  return (e as Error)?.message || String(e);
}

function FeedRow({ story, read }: { story: Story; read: boolean }) {
  const { it, dups } = story;
  const onRead = () => markRead(story);
  const { lib } = useLib();
  const [sum, setSum] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const summarize = async () => {
    if (sum) return setSum(null);
    setBusy(true);
    try {
      setSum(await summarizeUrl(it.url, it.title, it.summary));
    } catch (e) {
      if (e instanceof AIError && e.code === 'permission') {
        if (await ensureOrigins([e.message])) return summarize();
      }
      toast(aiErrorText(e), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <article class={`feed-row ${read ? 'read' : ''}`} tabIndex={-1} data-krow>
      <Favicon url={it.url} />
      <div class="row-main">
        <a class="row-title" href={it.url} target="_blank" rel="noreferrer" onClick={onRead} onAuxClick={onRead}>{it.title}</a>
        {it.summary && !sum && <div class="feed-sum">{(/[<&]/.test(it.summary) ? stripHtml(it.summary) : it.summary).slice(0, 220)}</div>}
        <div class="row-meta">
          <span class="src-name">{it.sourceNames.join(' · ')}</span>
          {it.points ? <span title={t('热度', 'Points')}><Icon name="arrowUp" size={12} /> {it.points}</span> : null}
          {it.commentsUrl ? <a href={it.commentsUrl} target="_blank" rel="noreferrer" onClick={onRead}><Icon name="comment" size={12} /> {it.comments ?? t('讨论', 'discuss')}</a> : null}
          <span>{relTime(it.publishedAt)}</span>
          {it.matched.map(m => <span class="chip">{m}</span>)}
          <Reports dups={dups} onRead={onRead} />
        </div>
        {sum && <div class="ai-box"><Markdown text={sum} /></div>}
      </div>
      <div class="row-acts show">
        <IconBtn icon="sparkle" title={t('AI 摘要', 'AI summary')} active={!!sum} onClick={summarize} act="ai" />
        <IconBtn icon="inbox" title={t('稍后读（存入收件箱）', 'Read later (inbox)')} onClick={() => addToInbox(it.url, it.title, 'feed')} act="inbox" />
        {lib && <IconBtn icon="bookmark" title={t('存为书签', 'Bookmark')} onClick={() => saveAsBookmark(lib, it.url, it.title)} act="pin" />}
        <IconBtn icon="eyeoff" title={t('不感兴趣', 'Hide')} onClick={() => hideStory(story)} act="del" />
        {busy && <Spinner />}
      </div>
    </article>
  );
}

function DigestCard({ candidates }: { candidates: FeedItem[] }) {
  const digest = store.useStored('digest');
  const settings = store.useStored('settings');
  const topics = store.useStored('topics');
  const [busy, setBusy] = useState(false);
  const today = localDay();
  const ai = isConfigured(settings);

  const generate = async () => {
    setBusy(true);
    try {
      const top = candidates.slice(0, 30);
      const text = await makeDigest(
        top.map(x => ({ id: x.id, title: x.title, url: x.url, source: x.sourceNames.join(', '), summary: x.summary, points: x.points })),
        topics.filter(x => x.enabled).map(x => x.name),
      );
      await store.set('digest', { date: today, text, itemIds: top.map(x => x.id), provider: settings.ai.provider, createdAt: Date.now() });
    } catch (e) {
      toast(aiErrorText(e), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  if (!candidates.length) return null;
  // Without AI, do not repeat the top of the list; show a one-line hint instead
  if (!ai) {
    return (
      <div class="hint-bar">
        <Icon name="sparkle" size={14} /> {t('配置 AI 后，每天自动生成一份按主题分组的简报。', 'Set up AI to get a daily briefing grouped by topic.')}
        <a class="link" href="#/settings/ai">{t('去设置', 'Set up')} →</a>
      </div>
    );
  }
  return (
    <div class="card digest">
      <div class="card-head">
        <h3><Icon name="sparkle" /> {t('今日简报', 'Daily briefing')}</h3>
        {ai
          ? <Btn small icon={busy ? undefined : 'refresh'} onClick={generate} disabled={busy}>{busy ? <><Spinner /> {t('生成中…', 'Writing…')}</> : digest?.date === today ? t('重新生成', 'Regenerate') : t('生成', 'Generate')}</Btn>
          : <a class="link" href="#/settings/ai">{t('配置 AI 后可自动生成简报', 'Set up AI to get a written briefing')}</a>}
      </div>
      {digest?.date === today
        ? <Markdown text={digest.text} />
        : <div class="muted small">{fmt(t('从过去 48 小时的 {n} 条相关内容中挑选并分组总结。', 'Summarizes the best of {n} relevant items from the last 48 hours.'), { n: Math.min(30, candidates.length) })}</div>}
    </div>
  );
}

export function Radar() {
  const items = store.useStored('feedItems');
  const { stories, ranked, list: picks, state, limit: dailyLimit, read: readToday, done, more, hasMore } = useStories();
  const meta = store.useStored('feedMeta');
  const sources = store.useStored('sources');
  const topics = store.useStored('topics');
  const [mode, setMode] = useState<Mode>('foryou');
  const [topic, setTopic] = useState<string | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [limit, setLimit] = useState(60);
  const [refreshing, setRefreshing] = useState(false);
  const [missingPerm, setMissingPerm] = useState(false);
  const [allSources, setAllSources] = useState(false);
  const [onlyRelevant, setOnlyRelevant] = useState(false);
  const [viewMode, setViewMode] = useState<'cards' | 'list'>(() => {
    try { return (localStorage.getItem('radarView') as 'cards' | 'list') || 'cards'; } catch { return 'cards'; }
  });
  const switchView = (v: 'cards' | 'list') => { setViewMode(v); try { localStorage.setItem('radarView', v); } catch { /* ignore */ } };

  useEffect(() => {
    const origins = [...new Set(sources.filter(s => s.enabled).flatMap(sourceOrigins))];
    if (origins.length) chrome.permissions.contains({ origins }).then(ok => setMissingPerm(!ok));
  }, [sources]);

  const refresh = async () => {
    if (missingPerm && !(await grantSourcePermissions())) return;
    setMissingPerm(false);
    setRefreshing(true);
    try {
      const r = await refreshFeeds();
      toast(fmt(t('更新完成：新增 {n} 条', 'Updated: {n} new'), { n: r.added }) + (r.errors ? fmt(t('，{e} 个源出错', ', {e} source(s) failed'), { e: r.errors }) : ''));
    } finally {
      setRefreshing(false);
    }
  };

  // Auto-refresh on first visit when data is stale
  useEffect(() => {
    const s = store.peek('settings');
    if (sources.some(x => x.enabled) && Date.now() - meta.lastRefresh > s.feedRefreshMin * 6e4 && !meta.running) {
      chrome.permissions.contains({ origins: [...new Set(sources.filter(x => x.enabled).flatMap(sourceOrigins))] }).then(ok => { if (ok) refresh(); });
    }
  }, []); // eslint-disable-line

  const now = Date.now();
  const visible = useMemo(() => items.filter(x => !state.hidden[x.id]), [items, state.hidden]);
  const list = useMemo(() => {
    // The daily limit applies to the plain "For you" list; picking a topic or source shows everything in it
    let l = mode !== 'foryou' ? stories : topic || source ? ranked : picks;
    if (source) {
      // Lead with this source's own report. Also the only place that lists ransomware.live victims, which stories leave out
      const storyOf = new Map(stories.flatMap(s => members(s).map(x => [x.id, s] as const)));
      const own = visible.filter(x => x.sourceIds.includes(source)).map(it => {
        const s = storyOf.get(it.id);
        return { it, dups: s ? members(s).filter(x => x.id !== it.id) : [] };
      });
      const rank = new Map(l.map((s, i) => [s, i]));
      const pos = (s: Story) => rank.get(storyOf.get(s.it.id)!) ?? l.length;
      l = mode === 'foryou' ? own.filter(s => s.it.matched.length).sort((a, b) => pos(a) - pos(b)) : own;
    }
    if (onlyRelevant) l = l.filter(s => members(s).some(x => x.matched.length));
    if (mode === 'unread') l = l.filter(s => !isRead(s, state.read));
    if (topic) l = l.filter(s => members(s).some(x => x.matched.includes(topic)));
    return mode === 'foryou' ? l : [...l].sort((a, b) => b.it.publishedAt - a.it.publishedAt);
  }, [visible, stories, ranked, picks, mode, topic, source, state.read, onlyRelevant]);
  const limited = mode === 'foryou' && !topic && !source && dailyLimit > 0;

  const digestCandidates = useMemo(
    () => stories.filter(s => s.it.matched.length && now - s.it.publishedAt < 48 * 36e5).map(s => s.it),
    [stories], // eslint-disable-line
  );

  const topicCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of stories) if (!isRead(s, state.read)) for (const tp of new Set(members(s).flatMap(x => x.matched))) m.set(tp, (m.get(tp) || 0) + 1);
    return m;
  }, [stories, state.read]);
  const sourceCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of visible) for (const s of x.sourceIds) m.set(s, (m.get(s) || 0) + 1);
    return m;
  }, [visible]);

  if (!sources.length) {
    return (
      <Empty icon="radar" title={t('还没有订阅任何信息源', 'No sources yet')}>
        <p>{t('雷达会从你选择的社区和博客中，按你的兴趣主题挑出值得看的内容。', 'Radar pulls from communities and blogs you pick and surfaces what matches your interests.')}</p>
        <Btn variant="primary" onClick={() => (location.hash = '/settings/sources')}>{t('添加信息源', 'Add sources')}</Btn>
      </Empty>
    );
  }

  const enabledTopics = topics.filter(x => x.enabled).length;
  const enabledSources = sources.filter(x => x.enabled).length;
  return (
    <>
    <div class="page-title">
      <h2>{t('雷达', 'Radar')}</h2>
      <span class="muted">{fmt(t('按你的 {a} 个主题，从 {b} 个信息源挑选', '{a} topics · {b} sources'), { a: enabledTopics, b: enabledSources })}</span>
    </div>
    <div class="split">
      <aside class="side">
        <div class="side-sec">{t('主题', 'Topics')}</div>
        <button type="button" class={`side-item ${!topic ? 'on' : ''}`} onClick={() => setTopic(null)}>{t('全部主题', 'All topics')}</button>
        {topics.filter(x => x.enabled).map(tp => (
          <button type="button" class={`side-item ${topic === tp.name ? 'on' : ''}`} onClick={() => setTopic(topic === tp.name ? null : tp.name)}>
            <span>{tp.name}</span><span class="count">{topicCounts.get(tp.name) || ''}</span>
          </button>
        ))}
        <a class="side-link" href="#/settings/topics">+ {t('管理主题', 'Manage topics')}</a>
        <div class="side-sec">{t('信息源', 'Sources')}</div>
        {sources.filter(s => s.enabled).sort((a, b) => (sourceCounts.get(b.id) || 0) - (sourceCounts.get(a.id) || 0)).slice(0, allSources ? undefined : 8).map(s => (
          <button type="button" class={`side-item ${source === s.id ? 'on' : ''}`} onClick={() => setSource(source === s.id ? null : s.id)} title={meta.errors[s.id]?.message}>
            <span>{meta.errors[s.id] && <span class="dot-bad" />}{s.name}</span><span class="count">{sourceCounts.get(s.id) || ''}</span>
          </button>
        ))}
        {sources.filter(s => s.enabled).length > 8 && (
          <button type="button" class="side-link as-btn" onClick={() => setAllSources(!allSources)}>
            {allSources ? t('收起', 'Show less') : fmt(t('显示全部 {n} 个', 'Show all {n}'), { n: sources.filter(s => s.enabled).length })}
          </button>
        )}
        <a class="side-link" href="#/settings/sources">+ {t('管理信息源', 'Manage sources')}</a>
      </aside>

      <div class="main-col">
        <div class="toolbar">
          <Tabs<Mode> value={mode} onChange={m => { setMode(m); setLimit(60); }} items={[
            { value: 'foryou', label: t('为你推荐', 'For you') },
            { value: 'unread', label: t('未读', 'Unread') },
            { value: 'all', label: t('全部', 'All') },
          ]} />
          {mode !== 'foryou' && (
            <label class="chk" title={t('只显示命中你关注主题的内容', 'Only items matching your topics')}>
              <input type="checkbox" checked={onlyRelevant} onChange={() => setOnlyRelevant(!onlyRelevant)} /> {t('只看相关', 'Relevant only')}
            </label>
          )}
          <div class="grow" />
          <div class="layout-switch" role="radiogroup" aria-label={t('显示方式', 'View')}>
            <button type="button" role="radio" aria-checked={viewMode === 'cards'} class={viewMode === 'cards' ? 'on' : ''} title={t('卡片', 'Cards')} onClick={() => switchView('cards')}><Icon name="library" size={14} /><span>{t('卡片', 'Cards')}</span></button>
            <button type="button" role="radio" aria-checked={viewMode === 'list'} class={viewMode === 'list' ? 'on' : ''} title={t('列表', 'List')} onClick={() => switchView('list')}><Icon name="keyboard" size={14} /><span>{t('列表', 'List')}</span></button>
          </div>
          <span class="muted small">{meta.lastRefresh ? fmt(t('{t}更新', 'updated {t}'), { t: relTime(meta.lastRefresh) }) : ''}</span>
          <Btn small icon="check" onClick={() => markRead(...list)}>{t('全部已读', 'Mark all read')}</Btn>
          <Btn small variant="primary" icon={refreshing || meta.running ? undefined : 'refresh'} onClick={refresh} disabled={refreshing}>
            {refreshing || meta.running ? <><Spinner /> {t('更新中', 'Updating')}</> : t('刷新', 'Refresh')}
          </Btn>
        </div>
        {missingPerm && (
          <div class="notice">
            <Icon name="link" /> {t('需要授权访问信息源网站后才能抓取内容。', 'Grant access to your source sites to fetch content.')}
            <Btn small variant="primary" onClick={refresh}>{t('授权并刷新', 'Grant & refresh')}</Btn>
          </div>
        )}
        {mode === 'foryou' && !topic && !source && <DigestCard candidates={digestCandidates} />}
        {limited && (done ? <CaughtUp more={hasMore ? more : undefined} limit={dailyLimit} /> : list.length > 0 && <div class="muted small daily-count">{fmt(t('今日已读 {a}/{b}', '{a} of {b} read today'), { a: readToday, b: list.length })}</div>)}
        {list.length === 0
          ? !(limited && done) && <Empty icon="radar" title={items.length ? t('这里没有内容', 'Nothing here') : t('还没有抓取过内容', 'Nothing fetched yet')}>{!items.length && <Btn variant="primary" onClick={refresh}>{t('立即抓取', 'Fetch now')}</Btn>}</Empty>
          : viewMode === 'cards'
            ? <div class="radar-cards"><FeedGrid items={list.slice(0, limit)} featuredFirst={mode === 'foryou'} /></div>
            : <div class="list">{list.slice(0, limit).map(it => <FeedRow key={it.it.id} story={it} read={isRead(it, state.read)} />)}</div>}
        {list.length > limit && <div class="center"><Btn onClick={() => setLimit(l => l + 60)}>{t('加载更多', 'Load more')} ({list.length - limit})</Btn></div>}
      </div>
    </div>
    </>
  );
}
