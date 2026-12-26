import { describe, expect, it } from 'vitest';
import { cleanSummary, decodeEntities, parseFeed, stripHtml } from '../src/lib/feeds/xml';

const RSS = `<?xml version="1.0"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>Blog</title>
<item><title><![CDATA[Hello & <b>world</b>]]></title><link>https://example.com/posts/1?utm_source=rss</link>
<pubDate>Tue, 15 Dec 2026 10:00:00 GMT</pubDate><description>&lt;p&gt;First &amp;amp; best&lt;/p&gt;</description>
<media:thumbnail url="https://cdn.example.com/1.jpg"/><comments>https://example.com/posts/1#comments</comments></item>
<item><title>Relative link</title><link>/posts/2</link></item>
<item><title></title><link>https://example.com/no-title</link></item>
</channel></rss>`;

const ATOM = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Atom</title>
<entry><title type="html">Tom &amp;amp; Jerry &amp;lt;b&amp;gt;2&amp;lt;/b&amp;gt;</title><link rel="self" href="https://example.org/self"/>
<link rel="alternate" href="https://example.org/release/2"/><updated>2026-12-10T08:00:00Z</updated>
<summary>arXiv:2612.00001v1 Announce Type: new Abstract: A study of things.</summary><author><name>Ada</name></author></entry>
</feed>`;

describe('parseFeed (RSS)', () => {
  const items = parseFeed(RSS, 'https://example.com/feed.xml');
  it('parses items, skipping entries without a title', () => {
    expect(items.map(i => i.title)).toEqual(['Hello & world', 'Relative link']);
  });
  it('resolves relative links against the feed URL', () => {
    expect(items[1].url).toBe('https://example.com/posts/2');
  });
  it('reads date, double-encoded summary, image and comments', () => {
    const it0 = items[0];
    expect(it0.publishedAt).toBe(Date.parse('2026-12-15T10:00:00Z'));
    expect(it0.summary).toBe('First & best');
    expect(it0.image).toBe('https://cdn.example.com/1.jpg');
    expect(it0.commentsUrl).toBe('https://example.com/posts/1#comments');
  });
});

describe('parseFeed (RSS 1.0)', () => {
  it('reads ISO dates broken over several lines', () => {
    const [it0] = parseFeed('<rdf:RDF><item rdf:about="x"><title>News</title><link>https://example.com/n</link><dc:date>2026-12-24\nT02:00:00\nZ</dc:date></item></rdf:RDF>');
    expect(it0.publishedAt).toBe(Date.parse('2026-12-24T02:00:00Z'));
  });
});

describe('parseFeed (Atom)', () => {
  const [entry] = parseFeed(ATOM);
  it('prefers the alternate link and decodes the title', () => {
    expect(entry.url).toBe('https://example.org/release/2');
    expect(entry.title).toBe('Tom & Jerry 2');
  });
  it('cleans arXiv boilerplate and reads the author', () => {
    expect(entry.summary).toBe('A study of things.');
    expect(entry.author).toBe('Ada');
  });
});

describe('text helpers', () => {
  it('decodes named and numeric entities', () => {
    expect(decodeEntities('&lt;a&gt; &#39;x&#x27; &unknown;')).toBe(`<a> 'x' &unknown;`);
  });
  it('strips tags, scripts and styles', () => {
    expect(stripHtml('<p>Hi<script>evil()</script> <style>p{}</style><b>there</b></p>')).toBe('Hi there');
  });
  it('keeps single-encoded text such as AT&T intact', () => {
    expect(stripHtml('AT&amp;T &amp; friends')).toBe('AT&T & friends');
  });
  it('leaves normal summaries alone', () => {
    expect(cleanSummary('  Plain text ')).toBe('Plain text');
  });
});
