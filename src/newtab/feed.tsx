import { useEffect, useMemo, useState } from 'preact/hooks';
import * as store from '../lib/storage';
import type { FeedItem, FeedState } from '../lib/types';
import { dailyStories, localDay, pickDaily } from '../lib/feeds/daily';
import { buildStories, forYou, isRead, members, type Story } from '../lib/feeds/stories';
import { fmt, relTime, t } from '../i18n';
import { linkProps } from './state';

// The navigation bar and the page use the same stories: keep the last result. Compared by content, because
// every storage read returns new objects
let last: { key: string; stories: Story[] } | null = null;
function cachedStories(items: FeedItem[], hidden: FeedState['hidden']): Story[] {
  const key = items.map(x => `${x.id} ${x.baseScore} ${x.comments} ${x.matched}`).join('\n') + '\n\n' + Object.keys(hidden).join('\n');
  if (last?.key !== key) last = { key, stories: buildStories(items, hidden) };
  return last.stories;
}

/** Stories for Radar, the home page and the badge. `list` is "For you", cut to today's picks when a daily limit is set */
export function useStories() {
  const items = store.useStored('feedItems');
  const state = store.useStored('feedState');
  const { zhShare, dailyLimit: limit } = store.useStored('settings');
  const picks = store.useStored('daily');
  const stories = useMemo(() => cachedStories(items, state.hidden), [items, state.hidden]);
  const ranked = useMemo(() => forYou(stories, zhShare), [stories, zhShare]);
  const day = localDay();
  const next = useMemo(() => (limit > 0 ? pickDaily(picks, ranked, state, limit, day) : null), [picks, ranked, state, limit, day]);
  useEffect(() => {
    // Recomputed under the lock, so two open tabs agree on the same picks
    if (next && next !== picks) store.update('daily', prev => pickDaily(prev, ranked, state, limit, day));
  }, [next]); // eslint-disable-line
  const list = useMemo(() => (next ? dailyStories(next, ranked, limit) : ranked), [next, ranked, limit]);
  const hasMore = useMemo(() => !!next && ranked.some(s => !list.includes(s) && !isRead(s, state.read)), [next, ranked, list, state]);
  const read = next ? list.filter(s => isRead(s, state.read)).length : 0;
  return {
    stories, ranked, list, state, limit, read, hasMore,
    /** Daily limit on and every pick read or hidden */
    done: !!next && next.ids.length > 0 && read === list.length,
    more: () => store.update('daily', d => (d ? { ...d, extra: d.extra + limit } : d)),
  };
}

const mark = (key: 'read' | 'hidden', stories: Story[]) => {
  const now = Date.now();
  const ids = Object.fromEntries(stories.flatMap(members).map(x => [x.id, now]));
  return store.update('feedState', s => ({ ...s, [key]: { ...s[key], ...ids } }));
};
export const markRead = (...stories: Story[]) => mark('read', stories);
export const hideStory = (s: Story) => mark('hidden', [s]);

/** "+3 more reports": expands to the other reports of a story */
export function Reports({ dups, onRead }: { dups: FeedItem[]; onRead: (it: FeedItem) => void }) {
  const [open, setOpen] = useState(false);
  if (!dups.length) return null;
  return (
    <>
      <button type="button" class="sec-dups" aria-expanded={open} onClick={() => setOpen(!open)}>
        {dups.length === 1 ? t('另有 1 篇报道', '+1 more report') : fmt(t('另有 {n} 篇报道', '+{n} more reports'), { n: dups.length })} {open ? '▴' : '▾'}
      </button>
      {open && (
        <div class="sec-duplist">
          {dups.map(d => <a key={d.id} title={d.title} {...linkProps(d.url, undefined, () => onRead(d))}>{d.title}<span class="muted"> · {d.sourceNames[0]} · {relTime(d.publishedAt)}</span></a>)}
        </div>
      )}
    </>
  );
}

/** Shown when today's picks are finished */
export function CaughtUp({ more, limit }: { more?: () => void; limit: number }) {
  return (
    <div class="hint-bar caught-up">
      {t('今天的推荐已看完。', "You're all caught up for today.")}
      {more && <button type="button" class="link as-btn" onClick={more}>{fmt(t('再显示 {n} 条', 'Show {n} more'), { n: limit })}</button>}
    </div>
  );
}
