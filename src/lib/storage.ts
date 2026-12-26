import { useEffect, useState } from 'preact/hooks';
import type {
  AutoMove, Clicks, DailyPicks, Digest, FeedItem, ReviewState, Suggestion, FeedMeta, FeedState, InboxItem, LinkStatus, RatingState, Settings, SourceConfig, Topic, TrashEntry,
} from './types';

export const DEFAULT_SETTINGS: Settings = {
  lang: 'auto',
  theme: 'auto',
  background: 'soft',
  homeHidden: [],
  homeLayout: 'standard',
  openIn: 'new',
  searchEngine: 'default',
  searchSuggest: false,
  dismissedTips: [],
  onboarded: false,
  checkConcurrency: 8,
  checkTimeout: 15000,
  suspiciousDomains: [
    'showmelinks.com', 'go2cloud.org', 'linksynergy.com', 'awin1.com', 'shareasale.com',
    'tkqlhce.com', 'anrdoezrs.net', 'dpbolvw.net', 'jdoqocy.com', 'kqzyfj.com', 'pjtra.com', 'prf.hn', 'tradedoubler.com',
  ],
  // Unsorted/read-later folder names in the supported UI languages
  inboxFolderPattern: '^(temp|tmp|inbox|on-?going|todo|to ?read|read ?later|unsorted|临时|待整理|待读|稍后读|未分类|稍後讀|未分類|あとで読む|後で読む|未整理|나중에 ?읽기|미분류|später lesen|lesen später|unsortiert|à lire|lire plus tard|leer (después|más tarde)|pendientes?|ler depois|para ler)$',
  staleDays: 365,
  autoOrganize: 'suggest',
  feedRefreshMin: 60,
  feedRetentionDays: 14,
  muteWords: [],
  zhShare: 0,
  dailyLimit: 0,
  focus: false,
  clockFormat: 'auto',
  accent: '',
  density: 'comfortable',
  customCss: '',
  keymap: {},
  syncEnabled: false,
  ai: {
    provider: 'none',
    anthropicKey: '',
    anthropicBase: '',
    // Sonnet: strong enough for summaries and filing, far cheaper than Opus for frequent calls
    anthropicModel: 'claude-sonnet-5-5',
    openaiBase: 'https://api.openai.com/v1',
    openaiKey: '',
    openaiModel: '',
    outputLang: '',
    prompts: { summary: '', digest: '', classify: '' },
  },
};

export interface Schema {
  settings: Settings;
  status: Record<string, LinkStatus>;
  clicks: Clicks;
  pins: string[];
  trash: TrashEntry[];
  inbox: InboxItem[];
  sources: SourceConfig[];
  topics: Topic[];
  feedItems: FeedItem[];
  feedMeta: FeedMeta;
  feedState: FeedState;
  digest: Digest | null;
  daily: DailyPicks | null;
  aiCache: Record<string, { text: string; at: number }>;
  review: ReviewState;
  suggestions: Record<string, Suggestion>;
  autoLog: AutoMove[];
  rating: RatingState;
}

export const DEFAULTS: Schema = {
  settings: DEFAULT_SETTINGS,
  status: {},
  clicks: {},
  pins: [],
  trash: [],
  inbox: [],
  sources: [],
  topics: [],
  feedItems: [],
  feedMeta: { lastRefresh: 0, errors: {} },
  feedState: { read: {}, hidden: {} },
  digest: null,
  daily: null,
  aiCache: {},
  review: { since: 0, handled: {} },
  suggestions: {},
  autoLog: [],
  rating: { cleanups: 0, asked: false },
};

type K = keyof Schema;
const cache: Partial<Schema> = {};

function withDefault<T extends K>(k: T, v: unknown): Schema[T] {
  if (v === undefined || v === null) return DEFAULTS[k];
  if (k === 'settings') {
    const s = v as Partial<Settings>;
    const ai = { ...DEFAULT_SETTINGS.ai, ...(s.ai || {}) };
    ai.prompts = { ...DEFAULT_SETTINGS.ai.prompts, ...(ai.prompts || {}) };
    return { ...DEFAULT_SETTINGS, ...s, ai } as Schema[T];
  }
  return v as Schema[T];
}

/** Preload once at page start so the first render can read synchronously */
export async function preload(): Promise<void> {
  const all = await chrome.storage.local.get(null);
  for (const k of Object.keys(DEFAULTS) as K[]) (cache as Record<K, unknown>)[k] = withDefault(k, all[k]);
}

export function peek<T extends K>(k: T): Schema[T] {
  return (cache[k] as Schema[T]) ?? DEFAULTS[k];
}

export async function get<T extends K>(k: T): Promise<Schema[T]> {
  const r = await chrome.storage.local.get(k);
  const v = withDefault(k, r[k]);
  (cache as Record<K, unknown>)[k] = v;
  return v;
}

export async function set<T extends K>(k: T, v: Schema[T]): Promise<void> {
  (cache as Record<K, unknown>)[k] = v;
  await chrome.storage.local.set({ [k]: v });
}

/** Read-modify-write; Web Locks serialize the same key across pages and the background */
export async function update<T extends K>(k: T, fn: (v: Schema[T]) => Schema[T]): Promise<Schema[T]> {
  return navigator.locks.request(`store:${k}`, async () => {
    const nv = fn(await get(k));
    await set(k, nv);
    return nv;
  });
}

export async function getSettings() {
  return get('settings');
}

export function patchSettings(patch: Partial<Settings>) {
  return update('settings', s => ({ ...s, ...patch, ai: { ...s.ai, ...(patch.ai || {}) } }));
}

/** Preact hook: subscribe to a key, live-synced across pages and the background */
export function useStored<T extends K>(k: T): Schema[T] {
  const [v, setV] = useState<Schema[T]>(() => peek(k));
  useEffect(() => {
    let alive = true;
    get(k).then(x => alive && setV(x));
    const l = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && k in changes) {
        const nv = withDefault(k, changes[k].newValue);
        (cache as Record<K, unknown>)[k] = nv;
        setV(nv);
      }
    };
    chrome.storage.onChanged.addListener(l);
    return () => {
      alive = false;
      chrome.storage.onChanged.removeListener(l);
    };
  }, [k]);
  return v;
}
