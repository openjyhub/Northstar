import { afterEach, describe, expect, it } from 'vitest';
import { setLang } from '../src/i18n';
import { SOURCE_PACKS, TOPIC_CATALOG } from '../src/lib/feeds/presets';
import type { InterestSuggestion } from '../src/lib/interests';
import { DEFAULT_TOPICS, ROLES, defaultPacks, defaultTopics } from '../src/lib/roles';

const found = (...ids: string[]): InterestSuggestion[] => ids.map(id => ({ def: TOPIC_CATALOG.find(d => d.id === id)!, score: 1, hits: 2 }));
const role = (id: string) => ROLES.find(r => r.id === id)!;

describe('setup roles', () => {
  afterEach(() => setLang('en'));

  it('only refers to topics and packs that exist', () => {
    for (const r of ROLES) {
      for (const id of r.topics) expect(TOPIC_CATALOG.some(d => d.id === id), id).toBe(true);
      for (const key of [...r.packs, ...(r.zhPacks ?? [])]) expect(SOURCE_PACKS.some(p => p.key === key), key).toBe(true);
    }
    const ids = SOURCE_PACKS.flatMap(p => p.sources.map(s => s.key));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('adds the three strongest interests from bookmarks to the role', () => {
    expect([...defaultTopics(found('rust', 'go', 'cloud', 'saas'), role('security'))]).toEqual(['security', 'identity', 'rust', 'go', 'cloud']);
  });

  it('keeps the previous defaults without a role', async () => {
    await setLang('en');
    expect([...defaultTopics([])]).toEqual(DEFAULT_TOPICS);
    expect([...defaultTopics(found('rust', 'go', 'cloud'))]).toEqual(['rust', 'go', 'cloud']);
    expect([...defaultPacks(new Set(['rust']))].sort()).toEqual(['ai', 'global']);
  });

  it('picks packs by role and language', async () => {
    await setLang('en');
    const sec = role('security');
    expect([...defaultPacks(new Set(sec.topics), sec)].sort()).toEqual(['global', 'sec-news', 'security']);
    const res = role('research');
    expect([...defaultPacks(new Set(res.topics), res)].sort()).toEqual(['ai', 'research']);
    await setLang('zh-CN');
    expect([...defaultPacks(new Set(sec.topics), sec)].sort()).toEqual(['cn', 'cn-sec', 'global', 'sec-news', 'security']);
  });
});
