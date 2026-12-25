// Sensible out-of-the-box choices, shared by onboarding and the "Turn on Radar" shortcut
import * as store from '../lib/storage';
import { SOURCE_PACKS, TOPIC_CATALOG, presetToSource, sourcePacks, topicFromDef } from '../lib/feeds/presets';
import { refreshFeeds, sourceOrigins } from '../lib/feeds/engine';
import { getLocale, readsChinese } from '../i18n';
import { ensureOrigins } from './state';

/** Popular topics preselected when bookmarks give too few hints */
export const DEFAULT_TOPICS = ['ai-general', 'llm', 'ai-coding', 'security', 'frontend'];

/** Packs to preselect: global ones, the user's region, and packs matching chosen topics */
export function defaultPacks(topicIds: Set<string>): Set<string> {
  const loc = getLocale();
  const s = new Set(['global', 'ai']);
  for (const p of SOURCE_PACKS) if (p.locales?.some(l => loc === l || loc.startsWith(l + '-'))) s.add(p.key);
  if (readsChinese()) s.add('cn');
  if (topicIds.has('dotnet')) s.add('dotnet');
  if (topicIds.has('python')) s.add('python');
  if (topicIds.has('k8s') || topicIds.has('cloud')) s.add('devops');
  if (topicIds.has('security') || topicIds.has('identity')) s.add('security');
  return s;
}

/**
 * One click from an empty home page to a working Radar: adds default topics and sources if there are none,
 * asks for site access (must run inside the click handler) and fetches.
 */
export async function enableRadar(): Promise<boolean> {
  let topics = await store.get('topics');
  if (!topics.length) {
    topics = TOPIC_CATALOG.filter(d => DEFAULT_TOPICS.includes(d.id)).map(topicFromDef);
    await store.set('topics', topics);
  }
  let sources = await store.get('sources');
  if (!sources.length) {
    const packs = defaultPacks(new Set(topics.map(x => x.id)));
    sources = sourcePacks().filter(p => packs.has(p.key)).flatMap(p => p.sources.map(presetToSource));
    await store.set('sources', sources);
  }
  const origins = [...new Set(sources.filter(x => x.enabled).flatMap(sourceOrigins))];
  const granted = await ensureOrigins(origins);
  if (granted) await refreshFeeds();
  return granted;
}
