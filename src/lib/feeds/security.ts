import type { FeedItem, Topic } from '../types';
import { RANSOM_LIVE, SECURITY_SOURCE_KEYS } from './presets';

/** Home "Security" section: classify security items by category, newest first */
export type SecCat = 'vuln' | 'ransom' | 'breach' | 'threat';

const CATS: [SecCat, RegExp][] = [
  ['ransom', /ransom|extortion|勒索/i],
  ['vuln', /cve-\d{4}-\d+|vulnerab|zero[- ]?day|0day|\bflaw|\brce\b|exploit|\bpatch|漏洞|补丁|在野利用|提权|远程代码执行/i],
  ['breach', /breach|leak|hacked|hackers? (?:stole|breach|hit)|cyber ?attack|compromis|stolen|outage after|泄露|入侵|被黑|网络攻击|遭攻击/i],
  ['threat', /\bapt\d*\b|threat actor|malware|backdoor|botnet|phishing|infostealer|stealer|trojan|spyware|campaign|木马|后门|钓鱼|僵尸网络|APT|威胁/i],
];

/** Items from non-security sources need a clear security term in the title (exploit/attack in summaries cause too many false positives) */
const STRONG = /cve-\d{4}-\d+|vulnerab|zero[- ]?day|0day|ransom|breach|hacked|hackers?|cyber ?attack|malware|phishing|backdoor|botnet|infostealer|spyware|data leak|漏洞|勒索|数据泄露|黑客|网络攻击|木马|后门|钓鱼|在野利用|APT/i;

export interface SecRow {
  it: FeedItem;
  cats: SecCat[];
  cves: string[];
  /** Other reports of the same event */
  dups: FeedItem[];
}

export interface RansomVictim { group: string; victim: string; url: string; at: number }

const RANSOM_RE = /^\W*(.+?) has just published a new victim\s*:\s*(.+)$/i;

export const onlyRansomLive = (x: FeedItem) => x.sourceIds.length === 1 && x.sourceIds[0] === RANSOM_LIVE;

export function buildSecurityFeed(items: FeedItem[], topics: Topic[], hidden: Record<string, number>, hours = 72, now = Date.now()) {
  const secTopic = topics.find(t => t.id === 'security')?.name;
  const rows: SecRow[] = [];
  const victims: RansomVictim[] = [];
  for (const it of items) {
    if (hidden[it.id] || now - it.publishedAt > hours * 36e5) continue;
    if (onlyRansomLive(it)) {
      const m = it.title.match(RANSOM_RE);
      victims.push({ group: m?.[1].trim() || '?', victim: (m?.[2] || it.title).trim(), url: it.url, at: it.publishedAt });
      continue;
    }
    const fromSec = it.sourceIds.some(id => SECURITY_SOURCE_KEYS.has(id));
    if (!fromSec && !(secTopic && it.matched.includes(secTopic) && STRONG.test(it.title))) continue;
    const text = `${it.title} ${it.summary || ''}`;
    // Classify by title; if the title is unclear, security sources also use the summary
    let cats = CATS.filter(([, re]) => re.test(it.title)).map(([c]) => c);
    if (!cats.length && fromSec) cats = CATS.filter(([, re]) => re.test(text)).map(([c]) => c);
    const cves = [...new Set((text.match(/CVE-\d{4}-\d{4,}/gi) || []).map(x => x.toUpperCase()))].slice(0, 3);
    rows.push({ it, cats, cves, dups: [] });
  }
  rows.sort((a, b) => b.it.publishedAt - a.it.publishedAt);
  const merged = clusterRows(rows);
  victims.sort((a, b) => b.at - a.at);
  const counts: Record<SecCat, number> = { vuln: 0, ransom: 0, breach: 0, threat: 0 };
  for (const r of merged) for (const c of r.cats) counts[c]++;
  return { rows: merged, victims, counts };
}

const STOP = new Set(('the and for with from that this into over after have has are was were will its new says said how why what your their more than amid about against '
  + 'hackers hacker attack attacks attackers security data breach breaches leak leaked stolen steal users user people million customers flaw flaws bug bugs '
  + 'vulnerability vulnerabilities critical exploit exploited exploits malware ransomware cyberattack cyber threat threats actors campaign report warns patch patches '
  + 'update updates fixes fixed zero-day zero-days researchers research found used uses using affecting affects impacts exposed via could allow allows '
  + 'puts risk many major first second takes take make makes gets just still now amid hits hit warning').split(' '));
/** Vendor names too common to count as a shared keyword between two reports */
const VENDORS = new Set('microsoft windows google chrome android apple iphone amazon cisco oracle linux github openai anthropic meta facebook'.split(' '));
const words = (t: string) => new Set((t.toLowerCase().match(/[a-z0-9][a-z0-9-]{3,}|[\u4e00-\u9fff]{2,}/g) || []).filter(w => !STOP.has(w)));

/** Merge reports of the same event into one row: shared CVE or high title keyword overlap */
function clusterRows(rows: SecRow[]): SecRow[] {
  const out: (SecRow & { _w: Set<string> })[] = [];
  for (const r of rows) {
    const w = words(r.it.title);
    const head = out.find(h => {
      if (Math.abs(h.it.publishedAt - r.it.publishedAt) > 48 * 36e5) return false;
      if (r.cves.some(c => h.cves.includes(c))) return true;
      const shared = [...w].filter(x => h._w.has(x));
      // One alphanumeric proper name (e.g. java4shell, cl0p) is enough; otherwise need at least two keywords with a decent overlap ratio
      if (shared.some(x => x.length >= 5 && /\d/.test(x) && /[a-z]/.test(x))) return true;
      // Sharing one ordinary word (title case hides proper names) merges wrongly too often; better not to merge
      return shared.filter(x => !VENDORS.has(x)).length >= 2 && shared.length / Math.min(w.size, h._w.size) >= 0.25;
    });
    if (head) {
      head.dups.push(r.it);
      for (const c of r.cats) if (!head.cats.includes(c)) head.cats.push(c);
      for (const c of r.cves) if (!head.cves.includes(c) && head.cves.length < 3) head.cves.push(c);

    } else out.push({ ...r, _w: w });
  }
  return out.map(({ _w, ...r }) => r);
}
