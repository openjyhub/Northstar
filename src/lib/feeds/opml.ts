// OPML: the standard feed list format used by every RSS reader (Feedly, Inoreader, NetNewsWire, Miniflux…)
import type { SourceConfig } from '../types';
import { isWebUrl, uid } from '../url';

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

/** Parse OPML (page context: uses DOMParser). Nested folders are flattened; only http(s) feed URLs are kept */
export function fromOpml(text: string): SourceConfig[] {
  const doc = new DOMParser().parseFromString(text, 'text/xml');
  if (doc.querySelector('parsererror')) throw new Error('Not a valid OPML file');
  const seen = new Set<string>();
  const out: SourceConfig[] = [];
  for (const o of doc.querySelectorAll('outline[xmlUrl], outline[xmlurl]')) {
    const url = (o.getAttribute('xmlUrl') || o.getAttribute('xmlurl') || '').trim();
    if (!isWebUrl(url) || seen.has(url)) continue;
    seen.add(url);
    const name = (o.getAttribute('title') || o.getAttribute('text') || new URL(url).hostname).trim().slice(0, 120);
    out.push({ id: uid(), type: 'rss', name, params: { url }, enabled: true, filter: false });
  }
  return out;
}
