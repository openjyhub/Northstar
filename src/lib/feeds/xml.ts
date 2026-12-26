// Lightweight RSS/Atom parser: service workers have no DOMParser, so this uses regexes
import type { RawItem } from './types';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

export function stripHtml(s: string): string {
  // HTML-typed titles and summaries arrive entity-encoded twice (&amp;amp;, &amp;lt;p&amp;gt;): unwrap one level first
  s = s.replace(/&amp;(#x[0-9a-f]+|#\d+|[a-z]+);/gi, '&$1;');
  // Some feeds entity-encode their HTML (&lt;p&gt;); decode first, then strip tags
  if (/&lt;\/?[a-z!]/i.test(s)) s = decodeEntities(s);
  return decodeEntities(
    s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '),
  ).replace(/\s+/g, ' ').trim();
}

function unCdata(s: string): string {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

function tag(block: string, names: string[]): string | undefined {
  for (const n of names) {
    const re = new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${n}>`, 'i');
    const m = re.exec(block);
    if (m) return unCdata(m[1]).trim();
  }
  return undefined;
}

function atomLink(block: string): string | undefined {
  const links = [...block.matchAll(/<link\b([^>]*)\/?>/gi)].map(m => m[1]);
  const pick = links.find(a => /rel=["']alternate["']/i.test(a)) || links.find(a => !/rel=/i.test(a)) || links[0];
  return pick ? /href=["']([^"']+)["']/i.exec(pick)?.[1] : undefined;
}

function attr(tagSrc: string, name: string): string | undefined {
  return new RegExp(`${name}=["']([^"']+)["']`, 'i').exec(tagSrc)?.[1];
}

/** Find a usable cover image in an entry */
function findImage(block: string, html: string): string | undefined {
  const tags = [...block.matchAll(/<(media:thumbnail|media:content|enclosure|itunes:image)\b[^>]*>/gi)].map(m => m[0]);
  for (const tg of tags) {
    const url = attr(tg, 'url') || attr(tg, 'href');
    const type = attr(tg, 'type') || attr(tg, 'medium') || '';
    if (url && (/image/i.test(type) || /^<media:thumbnail|^<itunes:image/i.test(tg) || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url))) return url;
  }
  const decoded = /&lt;img/i.test(html) ? decodeEntities(html) : html;
  const img = /<img[^>]+src=["']([^"']+)["']/i.exec(decoded)?.[1];
  if (img && !/(pixel|tracker|feedburner|1x1|spacer)/i.test(img)) return decodeEntities(img);
  return undefined;
}

/** Some feeds (science.org) break ISO dates over several lines: "2026-12-24\nT02:00:00\nZ" */
function parseDate(s: string): number | undefined {
  return Date.parse(s) || Date.parse(s.replace(/\s+/g, '')) || undefined;
}

export function parseFeed(xml: string, base?: string): RawItem[] {
  const isAtom = /<feed[\s>]/i.test(xml) && !/<rss[\s>]/i.test(xml);
  const blocks = [...xml.matchAll(isAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi)].map(m => m[0]);
  const out: RawItem[] = [];
  for (const b of blocks) {
    const title = stripHtml(tag(b, ['title']) || '');
    let link = isAtom ? atomLink(b) : tag(b, ['link']) || tag(b, ['guid']);
    if (!link) link = atomLink(b);
    if (!link || !title) continue;
    link = decodeEntities(link.trim());
    try {
      link = new URL(link, base).href;
    } catch {
      continue;
    }
    const date = tag(b, ['pubDate', 'published', 'updated', 'dc:date']);
    const summaryRaw = tag(b, ['description', 'summary', 'content', 'content:encoded']) || '';
    const author = stripHtml(tag(b, ['author', 'dc:creator']) || '').replace(/^(.{0,60}).*$/, '$1');
    const commentsUrl = tag(b, ['comments']);
    let image = findImage(b, tag(b, ['content:encoded', 'content', 'description', 'summary']) || '');
    if (image) {
      try { image = new URL(image, link).href; } catch { image = undefined; }
      if (image && !/^https:/.test(image)) image = undefined;
    }
    out.push({
      url: link,
      title,
      summary: cleanSummary(stripHtml(summaryRaw)).slice(0, 500),
      author: author || undefined,
      publishedAt: date ? parseDate(date) : undefined,
      commentsUrl: commentsUrl && /^https?:/.test(commentsUrl) ? commentsUrl : undefined,
      image,
    });
  }
  return out;
}

/** Drop boilerplate some feeds put before the real summary (arXiv: "arXiv:2612.27331v1 Announce Type: new Abstract: ...") */
export function cleanSummary(s: string): string {
  return s.replace(/^\s*arXiv:\S+\s+Announce Type:\s*\S+\s*(Abstract:\s*)?/i, '').trim();
}
