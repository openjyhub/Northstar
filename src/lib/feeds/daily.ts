import type { DailyPicks, FeedState } from '../types';
import { isRead, members, type Story } from './stories';

/** Local calendar day, e.g. 2026-12-25 */
export function localDay(now = new Date()): string {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}

/**
 * Today's fixed selection for the daily limit. Picks stay for the day, so the list can be finished; free
 * places are filled with the best unread stories. Returns `prev` itself when nothing changes.
 * @param ranked "For you" stories, best first
 */
export function pickDaily(prev: DailyPicks | null, ranked: Story[], state: FeedState, limit: number, day: string): DailyPicks {
  const today = prev?.date === day ? prev : { date: day, ids: [], extra: 0 };
  const available = new Set(ranked.flatMap(s => members(s).map(x => x.id)));
  // Drop unread picks that no longer exist or match (topics changed, cache cleared); read and hidden ones count as done
  const ids = today.ids.filter(id => available.has(id) || state.read[id] || state.hidden[id]);
  const picked = new Set(ids);
  for (const s of ranked) {
    if (ids.length >= limit + today.extra) break;
    if (isRead(s, state.read) || members(s).some(x => picked.has(x.id))) continue;
    ids.push(s.it.id);
  }
  return ids.length === today.ids.length && ids.every((id, i) => id === today.ids[i]) ? today : { ...today, ids };
}

/** The picked stories in pick order */
export function dailyStories(picks: DailyPicks, ranked: Story[], limit: number): Story[] {
  const byId = new Map(ranked.flatMap(s => members(s).map(x => [x.id, s] as const)));
  return [...new Set(picks.ids.slice(0, limit + picks.extra).map(id => byId.get(id)).filter((s): s is Story => !!s))];
}
