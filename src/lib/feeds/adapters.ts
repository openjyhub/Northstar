import type { SourceType } from '../types';
import { originPattern } from '../url';
import type { Adapter, RawItem } from './types';
import { parseFeed, stripHtml } from './xml';

async function getText(url: string, timeout = 20000): Promise<string> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch(url, { signal: ctrl.signal, credentials: 'omit' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}
const getJson = async <T>(url: string): Promise<T> => JSON.parse(await getText(url)) as T;
const lines = (s = '') => s.split(/[\n,]/).map(x => x.trim()).filter(Boolean);
const origin = (u: string) => [originPattern(u)].filter(Boolean) as string[];

const rss: Adapter = {
  type: 'rss',
  label: { zh: 'RSS / Atom 订阅', en: 'RSS / Atom feed' },
  params: [{ key: 'url', label: { zh: '订阅地址', en: 'Feed URL' }, placeholder: 'https://example.com/feed.xml' }],
  origins: p => origin(p.url),
  fetch: async p => parseFeed(await getText(p.url), p.url),
};

interface HNHit { objectID: string; title: string; url?: string; points: number; num_comments: number; created_at_i: number; author: string; story_text?: string }
const hn: Adapter = {
  type: 'hn',
  label: { zh: 'Hacker News', en: 'Hacker News' },
  params: [
    { key: 'query', label: { zh: '关键词（留空=首页）', en: 'Keywords (empty = front page)' }, placeholder: 'LLM agent' },
    { key: 'minPoints', label: { zh: '最低分数', en: 'Min points' }, default: '50' },
  ],
  origins: () => ['https://hn.algolia.com/*'],
  async fetch(p) {
    const q = (p.query || '').trim();
    const min = Number(p.minPoints || 0);
    const url = q
      ? `https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=50&query=${encodeURIComponent(q)}&numericFilters=points>=${min}`
      : `https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=50`;
    const d = await getJson<{ hits: HNHit[] }>(url);
    return d.hits.filter(h => h.title && (q || h.points >= min)).map(h => ({
      url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
      title: h.title,
      summary: h.story_text ? stripHtml(h.story_text).slice(0, 400) : undefined,
      author: h.author,
      publishedAt: h.created_at_i * 1000,
      points: h.points,
      comments: h.num_comments,
      commentsUrl: `https://news.ycombinator.com/item?id=${h.objectID}`,
    }));
  },
};

interface RedditPost { data: { title: string; url: string; permalink: string; score: number; num_comments: number; created_utc: number; author: string; selftext?: string; is_self: boolean; thumbnail?: string; preview?: { images?: { source?: { url: string } }[] } } }
const reddit: Adapter = {
  type: 'reddit',
  label: { zh: 'Reddit 版块', en: 'Reddit subreddit' },
  params: [
    { key: 'sub', label: { zh: '版块名（可用 + 连接多个）', en: 'Subreddit (join with +)' }, placeholder: 'LocalLLaMA+MachineLearning' },
    { key: 'sort', label: { zh: '排序 hot / top', en: 'Sort: hot / top' }, default: 'top' },
  ],
  origins: () => ['https://www.reddit.com/*'],
  async fetch(p) {
    const sort = p.sort === 'hot' ? 'hot' : 'top';
    const base = `https://www.reddit.com/r/${encodeURIComponent(p.sub).replace(/%2B/g, '+')}/${sort}`;
    try {
      const d = await getJson<{ data: { children: RedditPost[] } }>(`${base}.json?limit=40&t=day`);
      return d.data.children.map(({ data: x }) => ({
        url: x.is_self ? `https://www.reddit.com${x.permalink}` : x.url,
        title: x.title,
        summary: x.selftext?.slice(0, 400),
        author: x.author,
        publishedAt: x.created_utc * 1000,
        points: x.score,
        comments: x.num_comments,
        commentsUrl: `https://www.reddit.com${x.permalink}`,
        image: x.preview?.images?.[0]?.source?.url?.replace(/&amp;/g, '&') || (x.thumbnail?.startsWith('https://') ? x.thumbnail : undefined),
      }));
    } catch {
      // The JSON API is often rate limited; fall back to RSS
      return parseFeed(await getText(`${base}/.rss?t=day`), base);
    }
  },
};

const githubReleases: Adapter = {
  type: 'github-releases',
  label: { zh: 'GitHub 仓库发布', en: 'GitHub releases' },
  params: [{ key: 'repos', label: { zh: '仓库列表（每行一个 owner/repo）', en: 'Repos (one owner/repo per line)' }, multiline: true }],
  origins: () => ['https://github.com/*'],
  async fetch(p) {
    const repos = lines(p.repos).slice(0, 200);
    const out: RawItem[] = [];
    // Limit concurrency to avoid GitHub rate limits
    for (let i = 0; i < repos.length; i += 6) {
      const batch = repos.slice(i, i + 6);
      const res = await Promise.allSettled(batch.map(async r => {
        const items = parseFeed(await getText(`https://github.com/${r}/releases.atom`), 'https://github.com');
        return items.slice(0, 3).map(x => ({ ...x, title: `${r} · ${x.title}`, author: r, image: `https://opengraph.githubassets.com/1/${r}` }));
      }));
      for (const x of res) if (x.status === 'fulfilled') out.push(...x.value);
    }
    return out;
  },
};

interface GhRepo { html_url: string; full_name: string; description: string | null; stargazers_count: number; created_at: string; pushed_at: string; language: string | null }
const githubSearch: Adapter = {
  type: 'github-search',
  label: { zh: 'GitHub 新晋热门仓库', en: 'GitHub rising repos' },
  params: [
    { key: 'query', label: { zh: '搜索条件', en: 'Search query' }, placeholder: 'topic:ai-agent  或  llm agent language:python' },
    { key: 'days', label: { zh: '最近几天创建', en: 'Created within days' }, default: '14' },
  ],
  origins: () => ['https://api.github.com/*'],
  async fetch(p) {
    const since = new Date(Date.now() - Number(p.days || 14) * 864e5).toISOString().slice(0, 10);
    const q = `${p.query || ''} created:>${since}`.trim();
    const d = await getJson<{ items: GhRepo[] }>(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=25`);
    return d.items.map(r => ({
      url: r.html_url,
      title: `${r.full_name}${r.language ? ` [${r.language}]` : ''}`,
      summary: r.description || undefined,
      publishedAt: Date.parse(r.created_at),
      points: r.stargazers_count,
      author: r.full_name.split('/')[0],
      image: `https://opengraph.githubassets.com/1/${r.full_name}`,
    }));
  },
};

interface V2Topic { title: string; url: string; content: string; replies: number; created: number; member: { username: string }; node?: { title: string } }
const v2ex: Adapter = {
  type: 'v2ex',
  label: { zh: 'V2EX', en: 'V2EX' },
  params: [{ key: 'node', label: { zh: '节点名（留空=最热）', en: 'Node (empty = hot)' }, placeholder: 'programmer' }],
  origins: () => ['https://www.v2ex.com/*'],
  async fetch(p) {
    const url = p.node
      ? `https://www.v2ex.com/api/topics/show.json?node_name=${encodeURIComponent(p.node)}`
      : 'https://www.v2ex.com/api/topics/hot.json';
    const d = await getJson<V2Topic[]>(url);
    return d.map(x => ({
      url: x.url,
      title: x.title,
      summary: x.content?.slice(0, 400),
      author: x.member?.username,
      publishedAt: x.created * 1000,
      comments: x.replies,
      commentsUrl: x.url,
    }));
  },
};

interface DevArticle { title: string; url: string; description: string; positive_reactions_count: number; comments_count: number; published_at: string; user: { name: string }; cover_image?: string | null; social_image?: string | null }
const devto: Adapter = {
  type: 'devto',
  label: { zh: 'DEV Community', en: 'DEV Community' },
  params: [{ key: 'tag', label: { zh: '标签', en: 'Tag' }, placeholder: 'ai' }],
  origins: () => ['https://dev.to/*'],
  async fetch(p) {
    const d = await getJson<DevArticle[]>(`https://dev.to/api/articles?per_page=30&top=3${p.tag ? `&tag=${encodeURIComponent(p.tag)}` : ''}`);
    return d.map(a => ({
      url: a.url,
      title: a.title,
      summary: a.description,
      author: a.user?.name,
      publishedAt: Date.parse(a.published_at),
      points: a.positive_reactions_count,
      comments: a.comments_count,
      commentsUrl: a.url + '#comments',
      image: a.cover_image || a.social_image || undefined,
    }));
  },
};

export const ADAPTERS: Record<SourceType, Adapter> = {
  rss, hn, reddit, 'github-releases': githubReleases, 'github-search': githubSearch, v2ex, devto,
};
