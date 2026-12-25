// OPML: the standard feed list format used by every RSS reader (Feedly, Inoreader, NetNewsWire, Miniflux…)
import type { SourceConfig } from '../types';
import { isWebUrl, uid } from '../url';
import { decodeEntities } from './xml';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** RSS/Atom sources as OPML. Other source types (HN, Reddit, GitHub…) have no feed URL and are left out */
export function toOpml(sources: SourceConfig[]): { xml: string; count: number } {
  const feeds = sources.filter(s => s.type === 'rss' && isWebUrl(s.params.url || ''));
  const body = feeds.map(s => `    <outline type="rss" text="${esc(s.name)}" title="${esc(s.name)}" xmlUrl="${esc(s.params.url)}"/>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head><title>Northstar sources</title><dateCreated>${new Date().toUTCString()}</dateCreated></head>
  <body>
  <outline text="Northstar">
${body}
  </outline>
  </body>
</opml>
`;
  return { xml, count: feeds.length };
}

/** Attributes of one start tag: names lowercased, values entity-decoded */
function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3]);
  return out;
}

/** Drop XML comments; an unclosed one runs to the end. Joined with a space so the remaining pieces cannot form a new comment */
const dropComments = (text: string) => text.split('<!--').map((part, i) => {
  if (!i) return part;
  const end = part.indexOf('-->');
  return end < 0 ? '' : part.slice(end + 3);
}).join(' ');

/** Parse OPML as plain text (no DOM). Nested folders are flattened; only http(s) feed URLs are kept */
export function fromOpml(text: string): SourceConfig[] {
  if (!/<opml[\s>]/i.test(text)) throw new Error('Not a valid OPML file');
  const seen = new Set<string>();
  const out: SourceConfig[] = [];
  for (const m of dropComments(text).matchAll(/<outline\b([^>]*)>/gi)) {
    const a = attrs(m[1]);
    const url = (a.xmlurl || '').trim();
    if (!isWebUrl(url) || seen.has(url)) continue;
    seen.add(url);
    const name = (a.title || a.text || new URL(url).hostname).trim().slice(0, 120);
    out.push({ id: uid(), type: 'rss', name, params: { url }, enabled: true, filter: false });
  }
  return out;
}
