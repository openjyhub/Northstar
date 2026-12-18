import { describe, expect, it } from 'vitest';
import { buildSecurityFeed } from '../src/lib/feeds/security';
import type { FeedItem, Topic } from '../src/lib/types';

const NOW = Date.parse('2026-12-20T12:00:00Z');
let n = 0;
const item = (title: string, sourceId = 'bleeping', hoursAgo = 1, extra: Partial<FeedItem> = {}): FeedItem => ({
  id: `i${++n}`, url: `https://news.example/${n}`, title, publishedAt: NOW - hoursAgo * 36e5, fetchedAt: NOW,
  sourceIds: [sourceId], sourceNames: [sourceId], matched: [], baseScore: 0, ...extra,
});
const topics: Topic[] = [{ id: 'security', name: 'Security', keywords: ['security'], enabled: true }];

describe('buildSecurityFeed', () => {
  it('classifies by category and extracts CVE ids', () => {
    const { rows, counts } = buildSecurityFeed([
      item('Critical RCE vulnerability in ExampleCMS (CVE-2026-12345)'),
      item('Ransomware gang hits logistics firm'),
    ], topics, {}, 72, NOW);
    expect(rows).toHaveLength(2);
    const vuln = rows.find(r => r.cats.includes('vuln'))!;
    expect(vuln.cves).toEqual(['CVE-2026-12345']);
    expect(counts.ransom).toBe(1);
  });

  it('merges reports of the same CVE into one row', () => {
    const { rows } = buildSecurityFeed([
      item('Vendor patches CVE-2026-11111 in VPN gateway', 'bleeping', 2),
      item('Attackers exploit CVE-2026-11111 in the wild', 'krebs', 1),
    ], topics, {}, 72, NOW);
    expect(rows).toHaveLength(1);
    expect(rows[0].dups).toHaveLength(1);
  });

  it('drops old, hidden and non-security items', () => {
    const old = item('Zero-day in browser', 'bleeping', 100);
    const hidden = item('Malware campaign targets devs');
    const offTopic = item('New phone launched', 'hn', 1);
    const { rows } = buildSecurityFeed([old, hidden, offTopic], topics, { [hidden.id]: NOW }, 72, NOW);
    expect(rows).toHaveLength(0);
  });

  it('accepts general sources only with a strong security term and the Security topic', () => {
    const strong = item('Hackers breach a major retailer', 'hn', 1, { matched: ['Security'] });
    const weak = item('How to exploit caching for speed', 'hn', 1, { matched: ['Security'] });
    const { rows } = buildSecurityFeed([strong, weak], topics, {}, 72, NOW);
    expect(rows.map(r => r.it.id)).toEqual([strong.id]);
  });

  it('summarizes ransomware.live victims separately', () => {
    const { rows, victims } = buildSecurityFeed([
      item('🏴‍☠️ lockbit has just published a new victim : Acme Corp', 'ransomware-live'),
    ], topics, {}, 72, NOW);
    expect(rows).toHaveLength(0);
    expect(victims).toEqual([expect.objectContaining({ group: 'lockbit', victim: 'Acme Corp' })]);
  });
});
