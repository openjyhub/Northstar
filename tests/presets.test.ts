import { afterEach, describe, expect, it } from 'vitest';
import { setLang } from '../src/i18n';
import { SOURCE_PACKS, TOPIC_CATALOG, hiddenKeywords, presetLabel, presetToSource, sourcePacks, visibleKeywords } from '../src/lib/feeds/presets';

const NON_LATIN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const keys = (packs: typeof SOURCE_PACKS) => packs.flatMap(p => p.sources.map(s => s.key)).sort();

describe('presets by UI language', () => {
  afterEach(() => setLang('en'));

  it('shows readable names and lists Chinese packs last in English', async () => {
    await setLang('en');
    const packs = sourcePacks();
    for (const s of packs.flatMap(p => p.sources)) expect(presetLabel(s)).not.toMatch(NON_LATIN);
    expect(packs.slice(-3).map(p => p.key)).toEqual(['cn', 'cn-ai', 'cn-sec']);
    expect(packs.slice(0, -3).flatMap(p => p.sources).some(s => presetLabel(s).includes('(Chinese)'))).toBe(false);
    expect(keys(packs)).toEqual(keys(SOURCE_PACKS));
    const sspai = packs.flatMap(p => p.sources).find(s => s.key === 'sspai')!;
    expect(presetToSource(sspai)).toMatchObject({ id: 'sspai', name: 'sspai (Chinese)' });
  });

  it('keeps original names and order in Chinese', async () => {
    await setLang('zh-CN');
    expect(sourcePacks()).toBe(SOURCE_PACKS);
    for (const s of SOURCE_PACKS.flatMap(p => p.sources).filter(x => x.key === 'sspai')) expect(presetLabel(s)).toBe('少数派');
  });

  it('hides built-in Chinese keywords only outside Chinese, and never custom ones', async () => {
    await setLang('en');
    for (const d of TOPIC_CATALOG) {
      expect(visibleKeywords(d).join()).not.toMatch(NON_LATIN);
      expect(visibleKeywords(d).length).toBeGreaterThan(0);
      expect([...visibleKeywords(d), ...hiddenKeywords(d)].sort()).toEqual([...d.keywords].sort());
    }
    expect(visibleKeywords({ id: 'frontend', keywords: ['css', '前端', '東京'] })).toEqual(['css', '東京']);
    await setLang('zh-CN');
    expect(hiddenKeywords(TOPIC_CATALOG[0])).toEqual([]);
  });
});
