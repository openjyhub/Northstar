import { describe, expect, it } from 'vitest';
import { fmt, resolveLocale } from '../src/i18n';
import { fromOpml, toOpml } from '../src/lib/feeds/opml';
import { suggestOrigin } from '../src/lib/search';
import type { SourceConfig } from '../src/lib/types';

describe('i18n helpers', () => {
  it('maps browser language tags to supported locales', () => {
    expect(resolveLocale('zh-CN')).toBe('zh-CN');
    expect(resolveLocale('zh-HK')).toBe('zh-TW');
    expect(resolveLocale('pt-PT')).toBe('pt-BR');
    expect(resolveLocale('de-AT')).toBe('de');
    expect(resolveLocale('nl')).toBe('en');
  });
  it('fills placeholders', () => {
    expect(fmt('{n} new, {e} failed', { n: 3, e: 0 })).toBe('3 new, 0 failed');
    expect(fmt('{missing}!', {})).toBe('!');
  });
});

describe('toOpml', () => {
  it('exports only RSS sources and escapes names', () => {
    const src = (type: SourceConfig['type'], name: string, url = ''): SourceConfig => ({ id: name, type, name, enabled: true, filter: false, params: { url } });
    const { xml, count } = toOpml([src('rss', 'A & "B"', 'https://a.test/feed'), src('hn', 'HN'), src('rss', 'Bad', 'javascript:x')]);
    expect(count).toBe(1);
    expect(xml).toContain('text="A &amp; &quot;B&quot;"');
    expect(xml).toContain('xmlUrl="https://a.test/feed"');
    expect(xml).not.toContain('HN');
  });
  it('imports nested outlines, decodes entities and skips non-web or duplicate URLs', () => {
    const opml = `<?xml version="1.0"?><opml version="2.0"><body>
      <!-- <outline xmlUrl="https://commented.test/feed"/> -->
      <outline text="Folder">
        <outline type="rss" text="A &amp; B" xmlUrl="https://a.test/feed"/>
        <outline type='rss' title='Single' XMLURL='https://b.test/rss'></outline>
        <outline text="Dup" xmlUrl="https://a.test/feed"/>
        <outline text="Bad" xmlUrl="javascript:alert(1)"/>
        <outline xmlUrl="https://c.test/atom"/>
      </outline></body></opml>`;
    expect(fromOpml(opml).map(s => [s.name, s.params.url])).toEqual([
      ['A & B', 'https://a.test/feed'], ['Single', 'https://b.test/rss'], ['c.test', 'https://c.test/atom'],
    ]);
  });
  it('ignores nested, spliced and unclosed comments', () => {
    const o = (h: string) => `<outline xmlUrl="https://${h}.test/feed"/>`;
    const opml = `<opml><body>${o('a')}<!-- x <!-- ${o('no1')} -->${o('b')}<!-<!-- x -->- ${o('c')} --><!-- ${o('no2')}`;
    expect(fromOpml(opml).map(s => s.name)).toEqual(['a.test', 'b.test', 'c.test']);
  });
  it('round-trips its own export and rejects non-OPML text', () => {
    const src: SourceConfig = { id: 'x', type: 'rss', name: 'A & "B" <x>', enabled: true, filter: false, params: { url: 'https://a.test/feed?x=1&y=2' } };
    const [back] = fromOpml(toOpml([src]).xml);
    expect([back.name, back.params.url]).toEqual([src.name, src.params.url]);
    expect(() => fromOpml('<html><body>nope</body></html>')).toThrow();
  });
});

describe('search suggestions', () => {
  it('gives the permission origin for engines with suggestions', () => {
    expect(suggestOrigin('google')).toBe('https://suggestqueries.google.com/*');
    expect(suggestOrigin('baidu')).toBeNull();
    expect(suggestOrigin('default')).toBeNull();
  });
});
