// Optional cross-device sync of preferences through chrome.storage.sync (the user's Chrome sign-in).
// Synced: settings (minus API keys and device-local fields), topics, sources. Never synced: API keys, inbox,
// caches. The payload is chunked because sync allows ~8 KB per item and ~100 KB in total.
import * as store from './storage';
import type { Settings, SourceConfig, Topic } from './types';

interface Payload {
  v: 1;
  settings: Partial<Settings>;
  topics: Topic[];
  sources: SourceConfig[];
}

const CHUNK = 7000;
const PREFIX = 'tm_sync_';
const META = 'tm_sync_meta';
/** Device-local settings that must not travel */
const LOCAL_ONLY: (keyof Settings)[] = ['syncEnabled', 'onboarded', 'dismissedTips', 'focus'];

function strip(s: Settings): Partial<Settings> {
  const out: Partial<Settings> = { ...s, ai: { ...s.ai, anthropicKey: '', openaiKey: '' } };
  for (const k of LOCAL_ONLY) delete out[k];
  return out;
}

/** JSON with sorted object keys, so the same data always serializes the same way on every device */
const stable = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x));

/** Cheap stable fingerprint to skip no-op writes (avoids ping-pong between devices) */
function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + ':' + s.length;
}

async function localPayload(): Promise<Payload> {
  const [settings, topics, sources] = await Promise.all([store.get('settings'), store.get('topics'), store.get('sources')]);
  return { v: 1, settings: strip(settings), topics, sources };
}

/** Upload local preferences if they changed since the last upload */
export async function pushSync(): Promise<void> {
  const settings = await store.get('settings');
  if (!settings.syncEnabled) return;
  const json = stable(await localPayload());
  const h = hash(json);
  const meta = (await chrome.storage.sync.get(META))[META] as { hash: string; n: number } | undefined;
  if (meta?.hash === h) return;
  const parts: Record<string, string> = {};
  for (let i = 0; i * CHUNK < json.length; i++) parts[PREFIX + i] = json.slice(i * CHUNK, (i + 1) * CHUNK);
  const n = Object.keys(parts).length;
  await chrome.storage.sync.set({ ...parts, [META]: { hash: h, n, at: Date.now() } });
  if (meta && meta.n > n) await chrome.storage.sync.remove(Array.from({ length: meta.n - n }, (_, i) => PREFIX + (n + i)));
}

/** Apply preferences from another device, keeping this device's API keys and local-only fields */
export async function pullSync(): Promise<boolean> {
  const local = await store.get('settings');
  if (!local.syncEnabled) return false;
  const meta = (await chrome.storage.sync.get(META))[META] as { hash: string; n: number } | undefined;
  if (!meta) return false;
  const keys = Array.from({ length: meta.n }, (_, i) => PREFIX + i);
  const got = await chrome.storage.sync.get(keys);
  const json = keys.map(k => got[k] || '').join('');
  if (hash(json) !== meta.hash) return false; // partially written; the next change event will retry
  if (hash(stable(await localPayload())) === meta.hash) return false;
  const remote = JSON.parse(json) as Payload;
  const keep: Partial<Settings> = {};
  for (const k of LOCAL_ONLY) (keep as Record<string, unknown>)[k] = local[k];
  await store.set('settings', {
    ...local, ...remote.settings, ...keep,
    ai: { ...local.ai, ...(remote.settings.ai || {}), anthropicKey: local.ai.anthropicKey, openaiKey: local.ai.openaiKey },
  } as Settings);
  if (Array.isArray(remote.topics)) await store.set('topics', remote.topics);
  if (Array.isArray(remote.sources)) await store.set('sources', remote.sources);
  return true;
}

/** Turning sync on: adopt what is already in the cloud if there is something, otherwise upload this device */
export async function enableSync(): Promise<'pulled' | 'pushed'> {
  await store.patchSettings({ syncEnabled: true });
  const meta = (await chrome.storage.sync.get(META))[META];
  if (meta && (await pullSync())) return 'pulled';
  await pushSync();
  return 'pushed';
}
