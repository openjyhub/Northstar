import * as store from '../storage';
import type { Settings } from '../types';
import { originPattern } from '../url';
import { languageName, localeOf } from '../../i18n';
import { isOfficialAnthropic } from './services';

export class AIError extends Error {
  constructor(public code: 'not-configured' | 'unavailable' | 'auth' | 'rate' | 'refusal' | 'permission' | 'other', message: string) {
    super(message);
  }
}

interface ChromeLM {
  availability(opts?: unknown): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>;
  create(opts?: unknown): Promise<{ prompt(input: string): Promise<string>; destroy(): void }>;
}
const chromeLM = (): ChromeLM | undefined => (globalThis as unknown as { LanguageModel?: ChromeLM }).LanguageModel;

export async function chromeAIStatus(): Promise<string> {
  const lm = chromeLM();
  if (!lm) return 'unsupported';
  try {
    return await lm.availability();
  } catch {
    return 'unavailable';
  }
}

const isLocalBase = (u: string) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//i.test(u);

/** Fill {lang} / {topics} in a prompt template */
const fill = (tpl: string, vars: Record<string, string>) => tpl.replace(/\{(lang|topics)\}/g, (_, k) => vars[k] ?? '');

export const DEFAULT_PROMPTS = {
  summary: 'You summarize web pages for a busy software engineer. Write in {lang}. Output: one-sentence TL;DR, then 3-5 short bullet points with the concrete facts, numbers or takeaways. Plain markdown, no preamble.',
  digest: 'You are a tech news editor writing a daily briefing for a senior software engineer whose interests are: {topics}. Write in {lang}. Group the most important stories into 3-5 themed sections with a short heading each. For each story give one line explaining why it matters, and cite it as a markdown link [title](url). Skip low-value or duplicate stories. Start directly with the first heading, no greeting.',
  classify: '',
};

export function isConfigured(s: Settings): boolean {
  const a = s.ai;
  if (a.provider === 'anthropic') return !!a.anthropicKey;
  // Local servers (Ollama, LM Studio) need no key
  if (a.provider === 'openai') return !!a.openaiModel && (!!a.openaiKey || isLocalBase(a.openaiBase));
  return a.provider === 'chrome';
}

/** Claude 5 models support effort and server-side refusal fallback; other custom models do not get these params */
const isClaude5 = (m: string) => /^claude-(opus|sonnet|haiku|fable)-5/.test(m);
const supportsFallback = (m: string) => /^claude-(opus-5-5|opus-5|sonnet-5-5|fable-5)/.test(m);

type SdkModule = typeof import('@anthropic-ai/sdk');
// Pages load the SDK lazily so the new tab renders fast; service workers cannot use import(), so the background injects a statically imported module
let loadSdk: () => Promise<SdkModule> = () => import('@anthropic-ai/sdk');
export function setAnthropicSdk(mod: SdkModule) {
  loadSdk = async () => mod;
}

async function completeAnthropic(s: Settings, system: string, user: string, maxTokens: number): Promise<string> {
  const { default: Anthropic } = await loadSdk();
  const official = isOfficialAnthropic(s.ai.anthropicBase);
  const client = new Anthropic({
    apiKey: s.ai.anthropicKey,
    dangerouslyAllowBrowser: true,
    // Compatible endpoints vary in which auth header they read: send the Anthropic-style x-api-key as well
    ...(official ? {} : { baseURL: s.ai.anthropicBase.trim().replace(/\/+$/, ''), defaultHeaders: { 'x-api-key': s.ai.anthropicKey } }),
  });
  const model = s.ai.anthropicModel || 'claude-sonnet-5-5';
  // Claude-only parameters are sent to the official API only; compatible endpoints get a plain request
  const claude = official && isClaude5(model);
  const base = {
    model,
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user' as const, content: user }],
    ...(claude ? { output_config: { effort: 'low' as const } } : {}),
  };
  try {
    const res = claude && supportsFallback(model)
      ? await client.beta.messages.create({ ...base, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
      : await client.messages.create(base);
    if (res.stop_reason === 'refusal') throw new AIError('refusal', 'The model declined this request.');
    return res.content.map(b => (b.type === 'text' ? b.text : '')).join('').trim();
  } catch (e) {
    if (e instanceof AIError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new AIError('auth', 'Invalid API key');
    if (e instanceof Anthropic.RateLimitError) throw new AIError('rate', 'Rate limited, try again later');
    if (e instanceof Anthropic.APIError) throw new AIError('other', `API ${e.status ?? ''}: ${e.message}`);
    throw new AIError('other', (e as Error).message);
  }
}

async function completeOpenAI(s: Settings, system: string, user: string, maxTokens: number): Promise<string> {
  const base = s.ai.openaiBase.replace(/\/+$/, '');
  const r = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(s.ai.openaiKey ? { Authorization: `Bearer ${s.ai.openaiKey}` } : {}) },
    body: JSON.stringify({
      model: s.ai.openaiModel,
      max_tokens: maxTokens,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    }),
  });
  if (r.status === 401) throw new AIError('auth', 'Invalid API key');
  if (r.status === 429) throw new AIError('rate', 'Rate limited');
  if (!r.ok) throw new AIError('other', `HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const d = await r.json();
  return String(d.choices?.[0]?.message?.content ?? '').trim();
}

async function completeChrome(system: string, user: string): Promise<string> {
  const lm = chromeLM();
  if (!lm) throw new AIError('unavailable', 'Chrome built-in AI is not supported in this browser');
  const st = await lm.availability();
  if (st === 'unavailable') throw new AIError('unavailable', 'Chrome built-in AI is unavailable on this device');
  const session = await lm.create({ initialPrompts: [{ role: 'system', content: system }] });
  try {
    // The on-device model has a small context window; truncate input
    return (await session.prompt(user.slice(0, 6000))).trim();
  } finally {
    session.destroy();
  }
}

export async function complete(system: string, user: string, maxTokens = 4000): Promise<string> {
  const s = await store.get('settings');
  switch (s.ai.provider) {
    case 'anthropic':
      if (!s.ai.anthropicKey) throw new AIError('not-configured', 'API key missing');
      return completeAnthropic(s, system, user, maxTokens);
    case 'openai':
      if (!isConfigured(s)) throw new AIError('not-configured', 'API key or model missing');
      return completeOpenAI(s, system, user, maxTokens);
    case 'chrome':
      return completeChrome(system, user);
    default:
      throw new AIError('not-configured', 'AI is not configured');
  }
}

export async function outputLanguage(): Promise<string> {
  const s = await store.get('settings');
  if (s.ai.outputLang) return s.ai.outputLang;
  return languageName(localeOf(s.lang));
}

/** Fetch page text (page context only: relies on DOMParser) */
export async function fetchPageText(url: string): Promise<{ title: string; text: string }> {
  const origin = originPattern(url);
  if (origin && !(await chrome.permissions.contains({ origins: [origin] }))) {
    throw new AIError('permission', origin);
  }
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    // No cookies: the text goes to a third-party model, so private content from signed-in pages must not leak
    const r = await fetch(url, { signal: ctrl.signal, credentials: 'omit' });
    const html = await r.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,style,noscript,svg,nav,footer,header,aside,form,iframe').forEach(n => n.remove());
    const main = doc.querySelector('article') || doc.querySelector('main') || doc.body;
    const text = (main?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 20000);
    return { title: doc.title, text };
  } finally {
    clearTimeout(t);
  }
}

export async function summarizeUrl(url: string, title: string, fallbackText = ''): Promise<string> {
  const cache = await store.get('aiCache');
  if (cache[url]) return cache[url].text;
  let text = fallbackText;
  try {
    const page = await fetchPageText(url);
    if (page.text.length > 200) text = page.text;
  } catch (e) {
    if (!fallbackText) throw e;
  }
  const lang = await outputLanguage();
  const { ai } = await store.get('settings');
  const out = await complete(
    fill(ai.prompts.summary || DEFAULT_PROMPTS.summary, { lang }),
    `Title: ${title}\nURL: ${url}\n\nContent:\n${text}`,
    1500,
  );
  await store.update('aiCache', c => {
    const entries = Object.entries({ ...c, [url]: { text: out, at: Date.now() } }).sort((a, b) => b[1].at - a[1].at).slice(0, 500);
    return Object.fromEntries(entries);
  });
  return out;
}

export interface DigestInput {
  id: string;
  title: string;
  url: string;
  source: string;
  summary?: string;
  points?: number;
}

export async function makeDigest(items: DigestInput[], topics: string[]): Promise<string> {
  const lang = await outputLanguage();
  const { ai } = await store.get('settings');
  const list = items.map((x, i) => `[${i + 1}] ${x.title} (${x.source}${x.points ? `, ${x.points} pts` : ''})\n${x.url}\n${(x.summary || '').slice(0, 300)}`).join('\n\n');
  return complete(
    fill(ai.prompts.digest || DEFAULT_PROMPTS.digest, { lang, topics: topics.join(', ') }),
    list,
    4000,
  );
}

export interface ClassifyResult {
  id: string;
  folder: string;
  reason: string;
}

export async function classifyBookmarks(bms: { id: string; title: string; url: string }[], folderPaths: string[]): Promise<ClassifyResult[]> {
  const lang = await outputLanguage();
  const { ai } = await store.get('settings');
  // The JSON contract stays fixed; a custom prompt only adds instructions (e.g. "prefer folders by project")
  const extra = ai.prompts.classify.trim() ? `\n\nAdditional instructions from the user:\n${fill(ai.prompts.classify, { lang })}` : '';
  const out = await complete(
    `You organize browser bookmarks. Given existing folder paths and a list of bookmarks, choose the single best existing folder for each bookmark. Only propose a new folder path when nothing fits; keep new paths short and reuse existing parents. Reply with JSON only: an array of {"id": string, "folder": string, "reason": string}. "reason" is at most 12 words in ${lang}.${extra}`,
    `Existing folders:\n${folderPaths.join('\n')}\n\nBookmarks:\n${bms.map(b => `${b.id}\t${b.title}\t${b.url}`).join('\n')}`,
    8000,
  );
  const m = /\[[\s\S]*\]/.exec(out);
  if (!m) throw new AIError('other', 'Could not parse AI response');
  return (JSON.parse(m[0]) as ClassifyResult[]).filter(x => x && x.id && x.folder);
}
