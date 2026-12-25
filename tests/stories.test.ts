import { describe, expect, it } from 'vitest';
import { dailyStories, localDay, pickDaily } from '../src/lib/feeds/daily';
import { buildStories, forYou, isRead, members, type Story } from '../src/lib/feeds/stories';
import type { DailyPicks, FeedItem } from '../src/lib/types';

const NOW = Date.UTC(2026, 11, 25, 12);
let n = 0;
const item = (title: string, source: string, over: Partial<FeedItem> = {}): FeedItem => ({
  id: `i${++n}`, url: `https://example.com/${n}`, title, publishedAt: NOW - 36e5, fetchedAt: NOW,
  sourceIds: [source], sourceNames: [source], matched: ['AI'], baseScore: 12, ...over,
});
const groups = (...items: FeedItem[]) => buildStories(items, {}, NOW).map(s => members(s).length).sort();

describe('grouping reports of the same story', () => {
  it('merges reworded headlines from different sources and leads with the best one', () => {
    const a = item('OpenAI launches GPT-6 with longer memory and lower prices', 'a');
    const b = item('GPT-6 is here: OpenAI’s new model has longer memory', 'b', { baseScore: 30 });
    const [s] = buildStories([a, b], {}, NOW);
    expect(s.it).toBe(b);
    expect(s.dups).toEqual([a]);
  });
  it('merges Chinese headlines', () => {
    expect(groups(item('腾讯开源混元大模型新版本，支持多模态', 'a'), item('腾讯混元大模型新版本开源：支持多模态输入', 'b'))).toEqual([2]);
  });
  it('merges reports that share a CVE', () => {
    expect(groups(item('Critical ExampleCMS bug CVE-2026-90001 under attack', 'a'), item('Patch now: CVE-2026-90001', 'b'))).toEqual([2]);
  });
  it('keeps different versions, different stories, old news and one source’s own items apart', () => {
    expect(groups(item('Acme Database Server 1.4 released', 'a'), item('Acme Database Server 1.5 released', 'b'))).toEqual([1, 1]);
    expect(groups(item('Jensen Huang says Nvidia will be a model company', 'a'), item('Nvidia: Jensen Huang names no successor yet', 'b'))).toEqual([1, 1]);
    expect(groups(item('Browser engine rewrite finished in Rust', 'a'), item('Browser engine rewrite finished in Rust', 'b', { publishedAt: NOW - 4 * 864e5 }))).toEqual([1, 1]);
    expect(groups(item('This week in compiler research', 'a'), item('This week in compiler research', 'a'))).toEqual([1, 1]);
  });
  it('hides and reads a story as a whole', () => {
    const a = item('Browser engine rewrite finished in Rust', 'a'), b = item('Browser engine rewrite in Rust is finished', 'b');
    expect(buildStories([a, b], { [b.id]: NOW }, NOW)).toEqual([]);
    expect(isRead(buildStories([a, b], {}, NOW)[0], { [b.id]: NOW })).toBe(true);
  });
  it('leaves items without a topic out of "For you"', () => {
    expect(forYou(buildStories([item('Alpha', 'a'), item('Beta', 'b', { matched: [] })], {}, NOW), 0)).toHaveLength(1);
  });
});

describe('daily limit', () => {
  const stories = (count: number): Story[] => Array.from({ length: count }, (_, i) => ({ it: item(`Story ${i}`, 'a'), dups: [] }));
  const none = { read: {}, hidden: {} };
  const ids = (l: Story[]) => l.map(s => s.it.id);

  it('picks the best unread stories and keeps them all day', () => {
    const l = stories(5);
    const p = pickDaily(null, l, { read: { [l[0].it.id]: 1 }, hidden: {} }, 2, 'd1');
    expect(p.ids).toEqual(ids([l[1], l[2]]));
    // Better stories arrive and a pick is read: still the same list, same object (nothing to store)
    expect(pickDaily(p, [...stories(3), ...l], { read: { [p.ids[0]]: 1 }, hidden: {} }, 2, 'd1')).toBe(p);
  });
  it('starts over on the next day', () => {
    const l = stories(4);
    const p = pickDaily(null, l, none, 2, 'd1');
    expect(pickDaily(p, l, { read: Object.fromEntries(p.ids.map(id => [id, 1])), hidden: {} }, 2, 'd2').ids).toEqual(ids([l[2], l[3]]));
  });
  it('fills up later, does not replace hidden picks, and replaces picks that no longer match', () => {
    const l = stories(4);
    const p = pickDaily(null, l.slice(0, 1), none, 2, 'd1');
    expect(p.ids).toHaveLength(1);
    const full = pickDaily(p, l, none, 2, 'd1');
    expect(full.ids).toEqual(ids([l[0], l[1]]));
    expect(pickDaily(full, l.slice(1), { read: {}, hidden: { [l[0].it.id]: 1 } }, 2, 'd1')).toBe(full);
    expect(pickDaily(full, l.slice(1), none, 2, 'd1').ids).toEqual(ids([l[1], l[2]]));
  });
  it('"show more" adds places and a lower limit shortens the list', () => {
    const l = stories(6);
    const p: DailyPicks = { ...pickDaily(null, l, none, 2, 'd1'), extra: 2 };
    const more = pickDaily(p, l, none, 2, 'd1');
    expect(dailyStories(more, l, 2)).toEqual(l.slice(0, 4));
    expect(dailyStories({ ...more, extra: 0 }, l, 1)).toEqual(l.slice(0, 1));
  });
  it('uses the local calendar day', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});
