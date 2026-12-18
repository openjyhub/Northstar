import { useMemo, useState } from 'preact/hooks';
import * as store from '../../lib/storage';
import { buildSecurityFeed, type SecCat } from '../../lib/feeds/security';
import { fmt, relTime, t } from '../../i18n';
import { Favicon } from '../components/ui';
import { linkProps } from '../state';
import { SectionHead, hideSection } from './widgets';

const CAT_LABEL = (): Record<SecCat, string> => ({
  vuln: t('漏洞', 'Vuln'),
  ransom: t('勒索', 'Ransomware'),
  breach: t('入侵/泄露', 'Breach'),
  threat: t('威胁情报', 'Threat intel'),
});

async function markRead(id: string) {
  await store.update('feedState', s => ({ ...s, read: { ...s.read, [id]: Date.now() } }));
}

/** Home "Security" section: security sources plus items matching the Security topic, newest first; ransomware victims summarized in one row */
export function SecuritySection({ limit = 8 }: { limit?: number }) {
  const s = store.useStored('settings');
  const items = store.useStored('feedItems');
  const state = store.useStored('feedState');
  const topics = store.useStored('topics');
  const [cat, setCat] = useState<SecCat | 'all'>('all');
  const [more, setMore] = useState(false);
  const [showVictims, setShowVictims] = useState(false);
  const [openDups, setOpenDups] = useState<string | null>(null);
  const { rows, victims, counts } = useMemo(() => buildSecurityFeed(items, topics, state.hidden), [items, topics, state.hidden]);
  if (s.homeHidden.includes('security') || (!rows.length && !victims.length)) return null;

  const labels = CAT_LABEL();
  const shown = cat === 'all' ? rows : rows.filter(r => r.cats.includes(cat));
  const list = shown.slice(0, more ? 40 : limit);
  const v24 = victims.filter(v => Date.now() - v.at < 24 * 36e5);
  const groups = [...v24.reduce((m, v) => m.set(v.group, (m.get(v.group) || 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);

  return (
    <section class="hsec sec-sec">
      <SectionHead icon="pulse" title={t('安全动态', 'Security news')} sub={t('近 3 天 · 最新在前', 'last 3 days · newest first')} onHide={() => hideSection('security')}>
        <a class="link" href="#/radar">{t('雷达', 'Radar')} →</a>
      </SectionHead>
      <div class="sec-chips">
        <button type="button" class={`sec-chip ${cat === 'all' ? 'on' : ''}`} onClick={() => { setCat('all'); setMore(false); }}>{t('全部', 'All')}<b>{rows.length}</b></button>
        {(Object.keys(labels) as SecCat[]).map(c => (
          <button type="button" class={`sec-chip c-${c} ${cat === c ? 'on' : ''}`} onClick={() => { setCat(cat === c ? 'all' : c); setMore(false); }}>
            {labels[c]}<b>{counts[c]}</b>
          </button>
        ))}
      </div>
      <div class="sec-list">
        {v24.length > 0 && (cat === 'all' || cat === 'ransom') && (
          <div class="sec-row sec-victims">
            <span class="sec-tag c-ransom">{labels.ransom}</span>
            <div class="sec-main">
              <button type="button" class="sec-title linklike" onClick={() => setShowVictims(!showVictims)}>
                {fmt(t('24 小时内勒索团伙新公布 {n} 个受害者', '{n} new victims posted by ransomware gangs in 24h'), { n: v24.length })}
                <span class="muted"> {showVictims ? '▴' : '▾'}</span>
              </button>
              <div class="sec-meta">{groups.slice(0, 5).map(([g, n]) => `${g} ${n}`).join(' · ')} · ransomware.live</div>
              {showVictims && (
                <div class="victims">
                  {v24.slice(0, 60).map(v => <a class="victim" title={`${v.group} · ${relTime(v.at)}`} {...linkProps(v.url)}>{v.victim}<span class="muted"> · {v.group}</span></a>)}
                </div>
              )}
            </div>
          </div>
        )}
        {list.map(({ it, cats, cves, dups }) => (
          <div class={`sec-row ${state.read[it.id] ? 'read' : ''}`} data-krow tabIndex={-1}>
            <span class={`sec-tag c-${cats[0] || 'other'}`}>{cats[0] ? labels[cats[0]] : t('资讯', 'News')}</span>
            <div class="sec-main">
              <a class="sec-title" title={it.summary || it.title} {...linkProps(it.url, undefined, () => markRead(it.id))}>{it.title}</a>
              <div class="sec-meta">
                <Favicon url={it.url} size={12} /> {it.sourceNames[0]} · {relTime(it.publishedAt)}
                {cats.slice(1).map(c => <span class={`sec-mini c-${c}`}>{labels[c]}</span>)}
                {cves.map(c => <a class="sec-cve" title={t('在 NVD 查看', 'View on NVD')} {...linkProps(`https://nvd.nist.gov/vuln/detail/${c}`)}>{c}</a>)}
                {dups.length > 0 && (
                  <button type="button" class="sec-dups" aria-expanded={openDups === it.id} onClick={() => setOpenDups(openDups === it.id ? null : it.id)}>
                    {fmt(t('另有 {n} 篇报道', '+{n} more reports'), { n: dups.length })} {openDups === it.id ? '▴' : '▾'}
                  </button>
                )}
              </div>
              {openDups === it.id && (
                <div class="sec-duplist">
                  {dups.map(d => <a {...linkProps(d.url, undefined, () => markRead(d.id))}>{d.title}<span class="muted"> · {d.sourceNames[0]} · {relTime(d.publishedAt)}</span></a>)}
                </div>
              )}
            </div>
          </div>
        ))}
        {!list.length && !(v24.length && (cat === 'all' || cat === 'ransom')) && <div class="card-empty sec-empty">{t('这个类别近 3 天没有内容。', 'Nothing in this category in the last 3 days.')}</div>}
      </div>
      {shown.length > list.length && (
        <button type="button" class="link sec-more" onClick={() => setMore(true)}>{fmt(t('再显示 {n} 条', 'Show {n} more'), { n: Math.min(40, shown.length) - list.length })}</button>
      )}
    </section>
  );
}
