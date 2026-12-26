import type { LangPref } from '../i18n';
export interface Bookmark {
  kind: 'bm';
  id: string;
  parentId: string;
  index: number;
  title: string;
  url: string;
  pathArr: string[];
  path: string;
  dateAdded: number;
  dateLastUsed: number;
  norm: string;
  host: string;
}

export interface Folder {
  kind: 'folder';
  id: string;
  parentId: string;
  index: number;
  title: string;
  pathArr: string[];
  path: string;
  depth: number;
  dateAdded: number;
  childFolderIds: string[];
  bmIds: string[];
  /** Total bookmarks including subfolders */
  total: number;
  isRoot: boolean;
}

export interface Library {
  items: Bookmark[];
  folders: Folder[];
  byId: Map<string, Bookmark | Folder>;
  byNorm: Map<string, Bookmark[]>;
  rootFolders: Folder[];
}

export type LinkState = 'ok' | 'redirect' | 'dead' | 'auth' | 'uncertain' | 'intranet' | 'skip';

export interface LinkStatus {
  status: LinkState;
  code?: number;
  finalUrl?: string;
  note?: string;
  /** Only an http → https redirect; safe to upgrade */
  upgrade?: boolean;
  checkedAt: number;
}

export interface InboxItem {
  id: string;
  url: string;
  title: string;
  addedAt: number;
  source: 'page' | 'link' | 'feed' | 'manual';
  note?: string;
}

export interface TrashEntry {
  title: string;
  url: string;
  pathArr: string[];
  dateAdded: number;
  deletedAt: number;
}

export type SourceType =
  | 'rss'
  | 'hn'
  | 'reddit'
  | 'github-releases'
  | 'github-search'
  | 'v2ex'
  | 'devto';

export interface SourceConfig {
  id: string;
  type: SourceType;
  name: string;
  enabled: boolean;
  params: Record<string, string>;
  /** true: keep only items matching followed topics (for noisy sources) */
  filter: boolean;
  /** Advanced per-source rules (regexes are case-insensitive, matched against title + summary) */
  rules?: { include?: string; exclude?: string; minPoints?: number };
}

export interface Topic {
  id: string;
  name: string;
  keywords: string[];
  enabled: boolean;
}

export interface FeedItem {
  id: string;
  url: string;
  title: string;
  summary?: string;
  author?: string;
  publishedAt: number;
  fetchedAt: number;
  points?: number;
  comments?: number;
  commentsUrl?: string;
  /** Cover image (RSS media, Reddit preview, GitHub social card, etc.) */
  image?: string;
  sourceIds: string[];
  sourceNames: string[];
  /** Names of matched topics */
  matched: string[];
  /** Base score (without time decay) */
  baseScore: number;
}

export interface FeedMeta {
  lastRefresh: number;
  errors: Record<string, { message: string; at: number; /** consecutive failures */ count?: number }>;
  running?: boolean;
}

export interface FeedState {
  read: Record<string, number>;
  hidden: Record<string, number>;
}

/** Daily limit: the stories picked for "For you" on one day */
export interface DailyPicks {
  /** Local date, YYYY-MM-DD */
  date: string;
  ids: string[];
  /** Places added with "Show more" */
  extra: number;
}

/** One-time review invitation (see lib/rating.ts) */
export interface RatingState {
  /** Bulk cleanups done in the health check */
  cleanups: number;
  asked: boolean;
}

export interface Digest {
  date: string;
  text: string;
  itemIds: string[];
  provider: string;
  createdAt: number;
}

export type AIProvider = 'none' | 'chrome' | 'anthropic' | 'openai';

export interface Settings {
  /** 'auto', a locale code, or legacy 'zh' (= zh-CN) */
  lang: LangPref;
  theme: 'auto' | 'light' | 'dark';
  /** Page background: soft = gentle gradient + faint dots / gradient = gradient only / none = solid */
  background: 'soft' | 'gradient' | 'none';
  /** Home layout: minimal / standard / full */
  homeLayout: 'minimal' | 'standard' | 'full';
  /** How links open */
  openIn: 'new' | 'current';
  /** Web search engine on the home page */
  searchEngine: 'google' | 'bing' | 'baidu' | 'duckduckgo' | 'default';
  /** Search suggestions (needs permission for the engine suggestion endpoint) */
  searchSuggest: boolean;
  /** Cards hidden on the home page */
  homeHidden: string[];
  /** Dismissed one-time tips */
  dismissedTips: string[];
  onboarded: boolean;
  // Library
  checkConcurrency: number;
  checkTimeout: number;
  suspiciousDomains: string[];
  inboxFolderPattern: string;
  staleDays: number;
  /** Organizing new bookmarks: off = nothing / suggest = suggestions only / auto = move when confident */
  autoOrganize: 'off' | 'suggest' | 'auto';
  // Feeds
  feedRefreshMin: number;
  feedRetentionDays: number;
  muteWords: string[];
  /** Target share of Chinese items in Radar (0 = no adjustment, sort by score) */
  zhShare: number;
  /** Stories a day in "For you"; 0 = no limit */
  dailyLimit: number;
  /** Focus mode: hide Radar and security news on the home page, and the Radar badge */
  focus: boolean;
  /** Clock: auto = follow the browser locale */
  clockFormat: 'auto' | '24h' | '12h';
  // Advanced
  /** Accent color (#rrggbb); empty = default blue */
  accent: string;
  density: 'comfortable' | 'compact';
  /** Extra CSS applied to every Northstar page */
  customCss: string;
  /** List shortcut overrides: action → key */
  keymap: Record<string, string>;
  /** Sync settings, topics and sources through the Chrome account */
  syncEnabled: boolean;
  // AI
  ai: {
    provider: AIProvider;
    anthropicKey: string;
    /** Anthropic-format endpoint; empty or api.anthropic.com = official API */
    anthropicBase: string;
    anthropicModel: string;
    openaiBase: string;
    openaiKey: string;
    openaiModel: string;
    /** AI output language; empty = follow the UI */
    outputLang: string;
    /** Custom prompts; empty = built-in. Placeholders: {lang}, {topics} */
    prompts: { summary: string; digest: string; classify: string };
  };
}

export interface Clicks {
  [bookmarkId: string]: { count: number; last: number };
}

/** Review progress for new bookmarks: unhandled bookmarks added after `since` count as new */
export interface ReviewState {
  since: number;
  handled: Record<string, number>;
}

export interface Suggestion {
  folder: string;
  reason: string;
  at: number;
  /** The suggestion is an existing folder (auto mode only moves into existing folders) */
  exists: boolean;
}

export interface AutoMove {
  id: string;
  title: string;
  fromId: string;
  fromPath: string;
  toPath: string;
  at: number;
}
