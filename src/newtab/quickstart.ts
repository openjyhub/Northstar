// The "Turn on Radar" shortcut: sensible out-of-the-box choices without going through setup
import * as store from '../lib/storage';
import { TOPIC_CATALOG, presetToSource, sourcePacks, topicFromDef } from '../lib/feeds/presets';
import { refreshFeeds, sourceOrigins } from '../lib/feeds/engine';
import { DEFAULT_TOPICS, defaultPacks } from '../lib/roles';
import { ensureOrigins } from './state';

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
