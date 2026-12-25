import { useEffect, useMemo, useState } from 'preact/hooks';
import * as store from '../../lib/storage';
import { REPO_URL } from '../../lib/config';
import type { AIProvider, Settings as S, SourceConfig, SourceType, Topic } from '../../lib/types';
import { ADAPTERS } from '../../lib/feeds/adapters';
import { TOPIC_CATALOG, hiddenKeywords, presetLabel, presetToSource, sourcePacks, topicFromDef, topicLabel, visibleKeywords } from '../../lib/feeds/presets';
import { rescoreAll, sourceOrigins } from '../../lib/feeds/engine';
import { bookmarkedRepos, suggestInterests } from '../../lib/interests';
import { DEFAULT_PROMPTS, chromeAIStatus, complete } from '../../lib/ai';
import { AI_SERVICES, ANTHROPIC_BASE, baseOrigin, serviceFor } from '../../lib/ai/services';
import { download, snapshotTree, toNetscapeHtml } from '../../lib/bookmarks';
import { isWebUrl, uid } from '../../lib/url';
import { L, LOCALES, fmt, relTime, t } from '../../i18n';
import { Btn, Icon, IconBtn, Spinner, Tabs, confirmDialog, formDialog, modal, toast } from '../components/ui';
import { ensureOrigins, go, useLib } from '../state';
import { ENGINES, suggestOrigin } from '../../lib/search';
import { grantSourcePermissions } from './Radar';
import { Help } from './Help';
import { DEFAULT_KEYS, LIST_ACTIONS, actionLabel, type ListAction } from '../keyboard';
import { fromOpml, toOpml } from '../../lib/feeds/opml';
import { enableSync, pushSync } from '../../lib/sync';

type Sec = 'general' | 'topics' | 'sources' | 'ai' | 'data' | 'advanced' | 'about';


function Row({ label, hint, children }: { label: string; hint?: string; children: preact.ComponentChildren }) {
  return (
    <div class="set-row">
      <div class="set-label">{label}{hint && <div class="muted small">{hint}</div>}</div>
      <div class="set-ctl">{children}</div>
    </div>
  );
}

/* ---------------- General ---------------- */
function General() {
  const s = store.useStored('settings');
  const patch = (p: Partial<S>) => store.patchSettings(p);
  return (
    <div class="set-sec">
      <Row label={t('界面语言', 'Language')}>
        <select class="input" value={s.lang === 'zh' ? 'zh-CN' : s.lang} onChange={e => { const v = (e.target as HTMLSelectElement).value as S['lang']; patch({ lang: v }).then(() => location.reload()); }}>
          <option value="auto">{t('跟随浏览器', 'Browser default')}</option>
          {LOCALES.map(l => <option value={l.code}>{l.name}</option>)}
        </select>
      </Row>
      <Row label={t('外观', 'Theme')}>
        <select class="input" value={s.theme} onChange={e => patch({ theme: (e.target as HTMLSelectElement).value as S['theme'] })}>
          <option value="auto">{t('跟随系统', 'System')}</option>
          <option value="light">{t('浅色', 'Light')}</option>
          <option value="dark">{t('深色', 'Dark')}</option>
        </select>
      </Row>
      <Row label={t('时钟', 'Clock')}>
        <select class="input" value={s.clockFormat} onChange={e => patch({ clockFormat: (e.target as HTMLSelectElement).value as S['clockFormat'] })}>
          <option value="auto">{t('跟随地区', 'Follow region')}</option>
          <option value="24h">{t('24 小时制', '24-hour')}</option>
          <option value="12h">{t('12 小时制', '12-hour')}</option>
        </select>
      </Row>
      <Row label={t('首页布局', 'Home layout')} hint={t('也可以在首页右上角直接切换', 'You can also switch on the home page (top right)')}>
        <select class="input" value={s.homeLayout} onChange={e => patch({ homeLayout: (e.target as HTMLSelectElement).value as S['homeLayout'] })}>
          <option value="standard">{t('标准：雷达卡片 + 状态 + 收藏夹', 'Standard: radar cards, status, folders')}</option>
          <option value="full">{t('全屏：铺满屏幕，信息最多', 'Full: edge to edge, most content')}</option>
          <option value="minimal">{t('简洁：只有时间、搜索和快捷方式', 'Minimal: clock, search and shortcuts')}</option>
        </select>
      </Row>
      <Row label={t('链接打开方式', 'Open links in')}>
        <select class="input" value={s.openIn} onChange={e => patch({ openIn: (e.target as HTMLSelectElement).value as S['openIn'] })}>
          <option value="new">{t('新标签页（保留本页）', 'New tab (keep this page)')}</option>
          <option value="current">{t('当前标签页', 'Current tab')}</option>
        </select>
      </Row>
      <Row label={t('网页搜索引擎', 'Web search engine')} hint={t('首页搜索框按回车时使用', 'Used when you press Enter in the home search box')}>
        <select class="input" value={s.searchEngine} onChange={e => patch({ searchEngine: (e.target as HTMLSelectElement).value as S['searchEngine'] })}>
          <option value="default">{t('浏览器默认搜索引擎', 'Browser default')}</option>
          {Object.entries(ENGINES).map(([k, v]) => <option value={k}>{v.name}</option>)}
        </select>
      </Row>
      <Row label={t('搜索联想', 'Search suggestions')} hint={t('输入时向搜索引擎请求联想词（和在搜索引擎首页输入一样）', 'Ask the engine for suggestions as you type, like its own home page')}>
        <label class="chk">
          <input type="checkbox" checked={s.searchSuggest} disabled={!suggestOrigin(s.searchEngine)} onChange={async e => {
            const on = (e.target as HTMLInputElement).checked;
            const o = suggestOrigin(s.searchEngine);
            if (on && o && !(await ensureOrigins([o]))) return;
            patch({ searchSuggest: on });
          }} /> {suggestOrigin(s.searchEngine) ? t('启用', 'Enabled') : t('当前引擎不支持', 'Not available for this engine')}
        </label>
      </Row>
      <Row label={t('背景', 'Background')}>
        <select class="input" value={s.background} onChange={e => patch({ background: (e.target as HTMLSelectElement).value as S['background'] })}>
          <option value="soft">{t('柔和渐变 + 淡点阵', 'Soft gradient + faint dots')}</option>
          <option value="gradient">{t('仅柔和渐变', 'Soft gradient only')}</option>
          <option value="none">{t('纯色', 'Plain')}</option>
        </select>
      </Row>
      {s.homeHidden.length > 0 && (
        <Row label={t('首页已隐藏的卡片', 'Hidden home cards')}>
          <div class="btn-row">
            {s.homeHidden.map(k => <Btn small icon="eye" onClick={() => patch({ homeHidden: s.homeHidden.filter(x => x !== k) })}>{({ radar: t('今日雷达', "Today's radar"), inbox: t('收件箱', 'Inbox'), health: t('收藏夹体检', 'Library health'), rediscover: t('重温一下', 'Rediscover'), recent: t('最近收藏', 'Recently added'), folders: t('我的收藏夹', 'My bookmarks'), security: t('安全动态', 'Security news') } as Record<string, string>)[k] || k}</Btn>)}
          </div>
        </Row>
      )}
      {s.dismissedTips.length > 0 && (
        <Row label={t('使用提示', 'Tips')}>
          <Btn small variant="ghost" onClick={() => patch({ dismissedTips: [] })}>{t('重新显示所有提示', 'Show all tips again')}</Btn>
        </Row>
      )}
      <h4>{t('设为浏览器首页', 'Use as your browser home page')}</h4>
      <HomepageGuide />
      <h4>{t('雷达', 'Radar')}</h4>
      <Row label={t('后台刷新间隔（分钟）', 'Background refresh (minutes)')} hint={t('0 = 只在打开雷达时刷新', '0 = refresh only when opening Radar')}>
        <input class="input sm" type="number" min={0} value={s.feedRefreshMin} onChange={e => patch({ feedRefreshMin: Number((e.target as HTMLInputElement).value) })} />
      </Row>
      <Row label={t('保留天数', 'Keep items for (days)')}>
        <input class="input sm" type="number" min={1} max={90} value={s.feedRetentionDays} onChange={e => patch({ feedRetentionDays: Number((e.target as HTMLInputElement).value) })} />
      </Row>
      <Row label={t('「为你推荐」每日上限', 'Daily limit for “For you”')} hint={t('每天只挑出最值得看的几条，看完即止；其余内容在「全部」中', 'Picks only the top stories each day, so you can finish the feed. The rest stays under All.')}>
        <select class="input" value={String(s.dailyLimit)} onChange={e => patch({ dailyLimit: Number((e.target as HTMLSelectElement).value) })}>
          <option value="0">{t('不限制', 'No limit')}</option>
          {[10, 20, 30, 50].map(n => <option value={String(n)}>{fmt(t('每天 {n} 条', '{n} a day'), { n })}</option>)}
        </select>
      </Row>
      <h4>{t('收藏夹', 'Library')}</h4>
      <Row label={t('新收藏自动整理', 'Organize new bookmarks')} hint={t('只处理「上次整理」之后新加的书签', 'Only bookmarks added since your last review')}>
        <select class="input" value={s.autoOrganize} onChange={e => patch({ autoOrganize: (e.target as HTMLSelectElement).value as S['autoOrganize'] })}>
          <option value="suggest">{t('只给建议（推荐）：查重、检测链接、AI 建议文件夹，由我确认', 'Suggest (recommended): de-dupe, check link, AI folder suggestion; I confirm')}</option>
          <option value="auto">{t('自动归位：未选文件夹的新书签自动移到建议的已有文件夹，可撤销', 'Auto-file: bookmarks left unsorted move to the suggested existing folder (undoable)')}</option>
          <option value="off">{t('关闭', 'Off')}</option>
        </select>
      </Row>
      <Row label={t('「沉睡」阈值（天）', 'Dormant after (days)')}>
        <input class="input sm" type="number" min={30} value={s.staleDays} onChange={e => patch({ staleDays: Number((e.target as HTMLInputElement).value) })} />
      </Row>
      <p class="muted small">{t('更多选项（快捷键、外观、正则规则）在「高级」中。', 'More options (shortcuts, appearance, regex rules) are under Advanced.')} <a class="link" href="#/settings/advanced">{t('高级', 'Advanced')} →</a></p>
    </div>
  );
}

/* ---------------- Advanced ---------------- */
function Advanced() {
  const s = store.useStored('settings');
  const patch = (p: Partial<S>) => store.patchSettings(p);
  const km = { ...DEFAULT_KEYS, ...s.keymap };
  const setKey = (a: ListAction, v: string) => {
    const k = v.slice(-1);
    const next = { ...s.keymap };
    if (!k || k === DEFAULT_KEYS[a]) delete next[a];
    else next[a] = k;
    patch({ keymap: next });
  };
  const clash = (a: ListAction) => LIST_ACTIONS.some(b => b !== a && km[b] === km[a]);
  return (
    <div class="set-sec">
      <h4>{t('外观', 'Appearance')}</h4>
      <Row label={t('主题色', 'Accent color')}>
        <div class="btn-row">
          <input type="color" value={s.accent || '#2f6bff'} onInput={e => patch({ accent: (e.target as HTMLInputElement).value })} />
          {s.accent && <Btn small variant="ghost" onClick={() => patch({ accent: '' })}>{t('恢复默认', 'Reset')}</Btn>}
        </div>
      </Row>
      <Row label={t('列表密度', 'List density')}>
        <select class="input" value={s.density} onChange={e => patch({ density: (e.target as HTMLSelectElement).value as S['density'] })}>
          <option value="comfortable">{t('舒适', 'Comfortable')}</option>
          <option value="compact">{t('紧凑：一屏显示更多', 'Compact: more per screen')}</option>
        </select>
      </Row>
      <Row label={t('自定义 CSS', 'Custom CSS')} hint={t('应用到所有 Northstar 页面；导入的配置文件不会覆盖它', 'Applied to every Northstar page; never overwritten by imported config files')}>
        <textarea class="input mono" rows={5} spellcheck={false} placeholder={'.clock-time { font-weight: 600; }\n:root { --radius: 4px; }'} value={s.customCss} onChange={e => patch({ customCss: (e.target as HTMLTextAreaElement).value })} />
      </Row>
      <h4>{t('键盘快捷键', 'Keyboard shortcuts')}</h4>
      <p class="muted small">{t('列表中的单键操作，可改成你习惯的按键（例如 Vim 或 Gmail 风格）。', 'Single-key list actions; remap them to match your habits (Vim, Gmail…).')}</p>
      <div class="keymap">
        {LIST_ACTIONS.map(a => (
          <label class={`keymap-row ${clash(a) ? 'clash' : ''}`}>
            <span>{actionLabel(a)}</span>
            <input class="input xs mono" value={km[a]} maxLength={2} onInput={e => setKey(a, (e.target as HTMLInputElement).value)} title={clash(a) ? t('与其他操作冲突', 'Conflicts with another action') : ''} />
          </label>
        ))}
      </div>
      {Object.keys(s.keymap).length > 0 && <Btn small variant="ghost" onClick={() => patch({ keymap: {} })}>{t('恢复默认快捷键', 'Reset shortcuts')}</Btn>}
      <h4>{t('收藏夹规则', 'Library rules')}</h4>
      <Row label={t('待整理文件夹名（正则）', 'Inbox-like folder names (regex)')} hint={t('匹配到的文件夹会出现在收件箱里', 'Matching folders show up in Inbox')}>
        <input class="input mono" value={s.inboxFolderPattern} onChange={e => patch({ inboxFolderPattern: (e.target as HTMLInputElement).value })} />
      </Row>
      <Row label={t('推广/可疑域名', 'Affiliate / suspicious domains')} hint={t('每行一个', 'One per line')}>
        <textarea class="input" rows={4} value={s.suspiciousDomains.join('\n')} onChange={e => patch({ suspiciousDomains: (e.target as HTMLTextAreaElement).value.split('\n').map(x => x.trim()).filter(Boolean) })} />
      </Row>
      <Row label={t('链接检测并发数', 'Link check concurrency')}>
        <input class="input sm" type="number" min={1} max={32} value={s.checkConcurrency} onChange={e => patch({ checkConcurrency: Number((e.target as HTMLInputElement).value) })} />
      </Row>
      <Row label={t('链接检测超时（秒）', 'Link check timeout (seconds)')}>
        <input class="input sm" type="number" min={3} max={60} value={Math.round(s.checkTimeout / 1000)} onChange={e => patch({ checkTimeout: Number((e.target as HTMLInputElement).value) * 1000 })} />
      </Row>
    </div>
  );
}

/* ---------------- Set as homepage ---------------- */
function HomepageGuide() {
  const url = chrome.runtime.getURL('newtab.html');
  const open = (u: string) => chrome.tabs.create({ url: u });
  return (
    <div class="set-row">
      <div class="set-label">{t('启动页和主页按钮', 'Startup page & Home button')}
        <div class="muted small">{t('新标签页已经是 Northstar。按下面两步，打开浏览器和点「主页」按钮时也会显示它。', 'New tabs already show Northstar. Two steps make startup and the Home button show it too.')}</div>
      </div>
      <div class="set-ctl">
        <ol class="homepage-steps">
          <li>{t('启动时：选择「打开新标签页」', 'On startup: choose “Open the New Tab page”')} <Btn small onClick={() => open('chrome://settings/onStartup')}>{t('打开设置', 'Open settings')}</Btn></li>
          <li>{t('外观 → 显示「主页」按钮 → 选择「新标签页」', 'Appearance → Show home button → “New Tab page”')} <Btn small onClick={() => open('chrome://settings/appearance')}>{t('打开设置', 'Open settings')}</Btn></li>
        </ol>
        <div class="muted small">{t('如果你想用「打开特定网页」，可以填这个地址：', 'If you prefer “Open a specific page”, use this address:')}</div>
        <div class="url-copy"><code>{url}</code><Btn small onClick={() => navigator.clipboard.writeText(url).then(() => toast(t('已复制', 'Copied')))}>{t('复制', 'Copy')}</Btn></div>
      </div>
    </div>
  );
}

/* ---------------- Topics ---------------- */
function Topics() {
  const topics = store.useStored('topics');
  const s = store.useStored('settings');
  const { lib, hist } = useLib();
  const suggestions = useMemo(() => (lib ? suggestInterests(lib, hist) : []), [lib, hist]);
  const save = async (next: Topic[]) => { await store.set('topics', next); await rescoreAll(); };
  const edit = async (tp?: Topic) => {
    const v = await formDialog(tp ? t('编辑主题', 'Edit topic') : t('新建主题', 'New topic'), [
      { name: 'name', label: t('名称', 'Name'), value: tp?.name, required: true },
      { name: 'keywords', label: t('关键词（逗号或换行分隔，不区分大小写）', 'Keywords (comma or newline separated)'), value: tp && visibleKeywords(tp).join(', '), multiline: true, required: true },
    ]);
    if (!v) return;
    const kw = v.keywords.split(/[,\n，]/).map(x => x.trim()).filter(Boolean);
    if (tp) save(topics.map(x => (x.id === tp.id ? { ...x, name: v.name, keywords: [...new Set([...kw, ...hiddenKeywords(tp)])] } : x)));
    else save([...topics, { id: uid(), name: v.name, keywords: kw, enabled: true }]);
  };
  const have = new Set(topics.map(x => x.id));
  return (
    <div class="set-sec">
      <p class="muted">{t('主题决定「为你推荐」里出现什么。标题命中关键词权重更高，多个源同时出现的内容会额外加分。', 'Topics decide what shows up in “For you”. Title matches weigh more; stories seen across several sources get a boost.')}</p>
      <div class="topic-list">
        {topics.map(tp => (
          <div class={`topic ${tp.enabled ? '' : 'off'}`}>
            <label class="chk"><input type="checkbox" checked={tp.enabled} onChange={() => save(topics.map(x => (x.id === tp.id ? { ...x, enabled: !x.enabled } : x)))} /> <b>{tp.name}</b></label>
            <span class="muted small kw">{visibleKeywords(tp).join(', ')}</span>
            <IconBtn icon="edit" title={t('编辑', 'Edit')} onClick={() => edit(tp)} />
            <IconBtn icon="trash" title={t('删除', 'Delete')} onClick={() => save(topics.filter(x => x.id !== tp.id))} />
          </div>
        ))}
        {!topics.length && <div class="muted">{t('还没有主题', 'No topics yet')}</div>}
      </div>
      <Btn icon="plus" onClick={() => edit()}>{t('新建主题', 'New topic')}</Btn>

      {suggestions.some(x => !have.has(x.def.id)) && (
        <>
          <h4>{t('根据你的收藏夹推荐', 'Suggested from your bookmarks')}</h4>
          <div class="chips">
            {suggestions.filter(x => !have.has(x.def.id)).map(x => (
              <button type="button" class="chip-btn" onClick={() => save([...topics, topicFromDef(x.def)])}>
                + {topicLabel(x.def)} <span class="muted">{x.hits}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {TOPIC_CATALOG.some(d => !have.has(d.id) && !suggestions.some(x => x.def.id === d.id)) && (
        <>
          <h4>{t('更多主题', 'More topics')}</h4>
          <div class="chips">
            {TOPIC_CATALOG.filter(d => !have.has(d.id) && !suggestions.some(x => x.def.id === d.id)).map(d => (
              <button type="button" class="chip-btn" title={visibleKeywords(d).join(', ')} onClick={() => save([...topics, topicFromDef(d)])}>+ {topicLabel(d)}</button>
            ))}
          </div>
        </>
      )}
      <h4>{t('屏蔽词', 'Muted words')}</h4>
      <p class="muted small">{t('标题或摘要包含这些词的内容不会出现。', 'Items containing these words are dropped.')}</p>
      <textarea class="input" rows={3} value={s.muteWords.join(', ')} placeholder="crypto, giveaway"
        onChange={e => store.patchSettings({ muteWords: (e.target as HTMLTextAreaElement).value.split(/[,\n，]/).map(x => x.trim()).filter(Boolean) })} />
      <h4>{t('中文内容占比', 'Chinese content share')}</h4>
      <p class="muted small">{t('雷达「为你推荐」和首页雷达中，中文内容大约占多少。中文源不够时用英文补足。', 'Roughly how much of “For you” and the home radar is Chinese. Filled with English when there isn’t enough.')}</p>
      <select class="input" style={{ maxWidth: '220px' }} value={String(s.zhShare)} onChange={e => store.patchSettings({ zhShare: Number((e.target as HTMLSelectElement).value) })}>
        {[0, 0.2, 0.3, 0.35, 0.4, 0.5].map(v => <option value={String(v)}>{v ? `${Math.round(v * 100)}%` : t('不调整（只按相关度）', 'Off (relevance only)')}</option>)}
      </select>
    </div>
  );
}

/* ---------------- Sources ---------------- */
async function editSourceDialog(src?: SourceConfig, type?: SourceType): Promise<SourceConfig | null> {
  const ty = src?.type || type!;
  const ad = ADAPTERS[ty];
  const v = await formDialog(src ? t('编辑信息源', 'Edit source') : fmt(t('添加：{x}', 'Add: {x}'), { x: L(ad.label) }), [
    { name: '__name', label: t('显示名称', 'Display name'), value: src?.name || L(ad.label), required: true },
    ...ad.params.map(p => ({ name: p.key, label: L(p.label), value: src?.params[p.key] ?? p.default ?? '', placeholder: p.placeholder, multiline: p.multiline })),
    { name: '__include', label: t('高级：只保留匹配的内容（正则，可留空）', 'Advanced: keep only matching items (regex, optional)'), value: src?.rules?.include || '', placeholder: 'rust|wasm' },
    { name: '__exclude', label: t('高级：排除匹配的内容（正则，可留空）', 'Advanced: drop matching items (regex, optional)'), value: src?.rules?.exclude || '', placeholder: 'hiring|sponsored' },
    { name: '__minPoints', label: t('高级：最低热度（分数/星标，可留空）', 'Advanced: minimum points / stars (optional)'), value: src?.rules?.minPoints ? String(src.rules.minPoints) : '', type: 'number' },
  ]);
  if (!v) return null;
  const { __name, __include, __exclude, __minPoints, ...params } = v;
  for (const [label, p] of [[t('包含', 'Include'), __include], [t('排除', 'Exclude'), __exclude]]) {
    try { if (p) new RegExp(p, 'i'); } catch { toast(fmt(t('{x} 正则无效，已忽略', 'Invalid {x} regex, ignored'), { x: label }), { kind: 'error' }); }
  }
  const rules = { include: __include?.trim() || undefined, exclude: __exclude?.trim() || undefined, minPoints: Number(__minPoints) || undefined };
  const hasRules = rules.include || rules.exclude || rules.minPoints;
  return { id: src?.id || uid(), type: ty, name: __name, params, enabled: src?.enabled ?? true, filter: src?.filter ?? false, ...(hasRules ? { rules } : {}) };
}

function Sources() {
  const sources = store.useStored('sources');
  const meta = store.useStored('feedMeta');
  const { lib } = useLib();
  const [perm, setPerm] = useState(true);
  useEffect(() => {
    const o = [...new Set(sources.filter(s => s.enabled).flatMap(sourceOrigins))];
    if (o.length) chrome.permissions.contains({ origins: o }).then(setPerm);
  }, [sources]);

  const save = (next: SourceConfig[]) => store.set('sources', next);
  const add = async (srcs: SourceConfig[]) => {
    const ids = new Set(sources.map(s => s.id));
    const fresh = srcs.filter(s => !ids.has(s.id));
    if (!fresh.length) return;
    await save([...sources, ...fresh]);
    await ensureOrigins([...new Set(fresh.flatMap(sourceOrigins))]);
    toast(fmt(t('已添加 {n} 个信息源', 'Added {n} source(s)'), { n: fresh.length }));
  };
  const addCustom = async (type: SourceType) => {
    const s = await editSourceDialog(undefined, type);
    if (s) add([s]);
  };
  const importRepos = async () => {
    if (!lib) return;
    const repos = bookmarkedRepos(lib);
    const picked = await modal<string[]>(close => <RepoPicker repos={repos.map(r => r.repo)} close={close} />);
    if (!picked?.length) return;
    const existing = sources.find(s => s.id === 'gh-bookmarked');
    const src: SourceConfig = { id: 'gh-bookmarked', type: 'github-releases', name: t('我收藏的 GitHub 仓库', 'My bookmarked repos'), params: { repos: picked.join('\n') }, enabled: true, filter: false };
    if (existing) await save(sources.map(s => (s.id === src.id ? src : s)));
    else await save([...sources, src]);
    await ensureOrigins(sourceOrigins(src));
    toast(fmt(t('将跟踪 {n} 个仓库的新版本', 'Watching releases of {n} repos'), { n: picked.length }));
  };
  const have = new Set(sources.map(s => s.id));
  const exportOpml = () => {
    const { xml, count } = toOpml(sources);
    if (!count) return toast(t('没有可导出的 RSS 订阅', 'No RSS feeds to export'));
    download(`northstar-feeds-${new Date().toISOString().slice(0, 10)}.opml`, xml, 'text/x-opml');
  };
  const importOpml = () => pickFile('.opml,.xml,text/xml,text/x-opml', async text => {
    const urls = new Set(sources.map(s => s.params.url).filter(Boolean));
    const list = fromOpml(text).filter(s => !urls.has(s.params.url));
    if (!list.length) return toast(t('没有发现新的订阅', 'No new feeds found'));
    await add(list);
  });

  return (
    <div class="set-sec">
      {!perm && (
        <div class="notice"><Icon name="link" /> {t('部分信息源尚未授权访问。', 'Some sources are not authorized yet.')}
          <Btn small variant="primary" onClick={async () => setPerm(await grantSourcePermissions())}>{t('授权', 'Grant access')}</Btn></div>
      )}
      <h4>{t('已订阅', 'Subscribed')} <span class="muted">({sources.length})</span>
        <span class="grow" />
        <Btn small variant="ghost" icon="download" onClick={importOpml}>{t('导入 OPML', 'Import OPML')}</Btn>
        <Btn small variant="ghost" onClick={exportOpml}>{t('导出 OPML', 'Export OPML')}</Btn>
      </h4>
      {!sources.length && <div class="muted">{t('从下方预设包中添加，或自定义添加。', 'Add from a pack below or add your own.')}</div>}
      <div class="src-list">
        {sources.map(s => (
          <div class={`src ${s.enabled ? '' : 'off'}`}>
            <label class="chk"><input type="checkbox" checked={s.enabled} onChange={() => save(sources.map(x => (x.id === s.id ? { ...x, enabled: !x.enabled } : x)))} /> <b>{s.name}</b></label>
            <span class="muted small">{L(ADAPTERS[s.type].label)}</span>
            {meta.errors[s.id] && <span class="badge b-bad" title={meta.errors[s.id].message}>{meta.errors[s.id].message === 'permission' ? t('未授权', 'No access') : t('出错', 'Error')}</span>}
            <div class="grow" />
            <label class="chk small" title={t('只保留命中你关注主题的内容', 'Keep only items matching your topics')}>
              <input type="checkbox" checked={s.filter} onChange={() => save(sources.map(x => (x.id === s.id ? { ...x, filter: !x.filter } : x)))} /> {t('按主题过滤', 'Topic filter')}
            </label>
            <IconBtn icon="edit" title={t('编辑', 'Edit')} onClick={async () => { const n = await editSourceDialog(s); if (n) save(sources.map(x => (x.id === s.id ? n : x))); }} />
            <IconBtn icon="trash" title={t('删除', 'Delete')} onClick={() => save(sources.filter(x => x.id !== s.id))} />
          </div>
        ))}
      </div>
      <div class="btn-row">
        <Btn icon="bookmark" onClick={importRepos}>{t('从收藏夹导入 GitHub 仓库', 'Watch GitHub repos from bookmarks')}</Btn>
        <select class="input" value="" onChange={e => { const v = (e.target as HTMLSelectElement).value as SourceType; if (v) addCustom(v); (e.target as HTMLSelectElement).value = ''; }}>
          <option value="">+ {t('自定义添加…', 'Add custom…')}</option>
          {Object.values(ADAPTERS).map(a => <option value={a.type}>{L(a.label)}</option>)}
        </select>
      </div>

      <h4>{t('预设包', 'Source packs')}</h4>
      <div class="packs">
        {sourcePacks().map(p => {
          const missing = p.sources.filter(s => !have.has(s.key));
          return (
            <div class="pack">
              <div class="pack-head"><b>{L(p.name)}</b>
                {missing.length ? <Btn small onClick={() => add(missing.map(presetToSource))}>{t('全部添加', 'Add all')}</Btn> : <span class="badge b-ok">{t('已添加', 'Added')}</span>}
              </div>
              <div class="muted small">{L(p.desc)}</div>
              <div class="chips">
                {p.sources.map(s => (
                  <button type="button" class={`chip-btn ${have.has(s.key) ? 'on' : ''}`} disabled={have.has(s.key)} onClick={() => add([presetToSource(s)])}>
                    {have.has(s.key) ? '✓' : '+'} {presetLabel(s)}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <p class="muted small">{t('需要 RSSHub、Newsletter、公众号等其它来源？只要能得到 RSS 地址，都可以用「自定义添加 → RSS」。', 'Need RSSHub, newsletters or anything else? If it has an RSS URL, use “Add custom → RSS”.')}</p>
    </div>
  );
}

function RepoPicker({ repos, close }: { repos: string[]; close: (v: string[] | null) => void }) {
  const [sel, setSel] = useState<Set<string>>(() => new Set(repos.slice(0, 30)));
  const [q, setQ] = useState('');
  const list = repos.filter(r => r.toLowerCase().includes(q.toLowerCase()));
  return (
    <div class="picker">
      <h3>{fmt(t('收藏夹里有 {n} 个 GitHub 仓库', 'Found {n} GitHub repos in your bookmarks'), { n: repos.length })}</h3>
      <p class="muted small">{t('选择要跟踪新版本发布的仓库（默认选中最近收藏的 30 个）。', 'Pick repos to watch for new releases (the 30 most recent are preselected).')}</p>
      <div class="toolbar">
        <input class="input sm" placeholder={t('筛选…', 'Filter…')} value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} />
        <Btn small onClick={() => setSel(new Set(list))}>{t('全选', 'All')}</Btn>
        <Btn small onClick={() => setSel(new Set())}>{t('清空', 'None')}</Btn>
      </div>
      <div class="picker-list">
        {list.map(r => (
          <label class="picker-row"><input type="checkbox" checked={sel.has(r)} onChange={() => setSel(s => { const n = new Set(s); n.has(r) ? n.delete(r) : n.add(r); return n; })} /> {r}</label>
        ))}
      </div>
      <div class="modal-actions">
        <Btn onClick={() => close(null)}>{t('取消', 'Cancel')}</Btn>
        <Btn variant="primary" onClick={() => close([...sel])}>{fmt(t('跟踪 {n} 个', 'Watch {n}'), { n: sel.size })}</Btn>
      </div>
    </div>
  );
}

/* ---------------- AI ---------------- */
function AI() {
  const s = store.useStored('settings');
  const [chromeSt, setChromeSt] = useState('');
  const [testing, setTesting] = useState(false);
  const [showPrompts, setShowPrompts] = useState(false);
  useEffect(() => { chromeAIStatus().then(setChromeSt); }, []);
  const patchAI = (p: Partial<S['ai']>) => store.patchSettings({ ai: { ...s.ai, ...p } });
  const format = s.ai.provider === 'anthropic' || s.ai.provider === 'openai' ? s.ai.provider : null;
  const base = format === 'anthropic' ? (s.ai.anthropicBase || ANTHROPIC_BASE) : s.ai.openaiBase;
  const svc = format ? serviceFor(format, base) : undefined;
  const model = format === 'anthropic' ? s.ai.anthropicModel : s.ai.openaiModel;
  const setBase = (b: string) => patchAI(format === 'anthropic' ? { anthropicBase: b } : { openaiBase: b });
  const setModel = (m: string) => patchAI(format === 'anthropic' ? { anthropicModel: m } : { openaiModel: m });
  const pickService = (id: string) => {
    const x = AI_SERVICES.find(v => v.id === id);
    if (!x) return;
    const keepModel = x.models.length === 0 || x.models.includes(model);
    patchAI(x.format === 'anthropic'
      ? { anthropicBase: x.id === 'anthropic' ? '' : x.base, ...(keepModel ? {} : { anthropicModel: x.models[0] }) }
      : { openaiBase: x.base, ...(keepModel ? {} : { openaiModel: x.models[0] || '' }) });
  };
  const test = async () => {
    setTesting(true);
    try {
      // Third-party endpoints need host access so the extension can reach them (also from the background)
      const o = format ? baseOrigin(format, base) : null;
      if (o && !(await ensureOrigins([o]))) throw new Error(t('需要授权访问该接口地址', 'Access to this endpoint was not granted'));
      const r = await complete('Reply with exactly: OK', 'ping', 20);
      toast(fmt(t('连接成功：{r}', 'Connected: {r}'), { r: r.slice(0, 40) }), { kind: 'ok' });
    } catch (e) {
      toast((e as Error).message, { kind: 'error' });
    } finally {
      setTesting(false);
    }
  };
  const providers: { v: AIProvider; label: string; desc: string }[] = [
    { v: 'none', label: t('不使用 AI', 'Off'), desc: t('所有核心功能照常可用', 'Everything else still works') },
    { v: 'chrome', label: t('Chrome 内置 AI（本地）', 'Chrome built-in AI (on-device)'), desc: t('免费，数据不出本机；需要较新的 Chrome 和支持的硬件', 'Free and private; needs a recent Chrome and capable hardware') + (chromeSt ? ` · ${t('状态', 'status')}: ${chromeSt}` : '') },
    { v: 'anthropic', label: t('Anthropic 格式接口', 'Anthropic-format API'), desc: t('Claude 官方，或 DeepSeek、Kimi、GLM、MiniMax 等兼容接口', 'Claude, or compatible endpoints such as DeepSeek, Kimi, GLM, MiniMax') },
    { v: 'openai', label: t('OpenAI 格式接口', 'OpenAI-format API'), desc: t('OpenAI、Gemini、OpenRouter、Groq、Ollama、LM Studio 等', 'OpenAI, Gemini, OpenRouter, Groq, Ollama, LM Studio, etc.') },
  ];
  const services = AI_SERVICES.filter(x => x.format === format);
  return (
    <div class="set-sec">
      <p class="muted">{t('AI 用于：信息流摘要、每日简报、书签自动归类。请求从你的浏览器直接发往你选择的服务，不经过任何第三方服务器。', 'AI powers summaries, the daily briefing and bookmark organizing. Requests go straight from your browser to the provider you choose — no middleman server.')}</p>
      <div class="radio-cards">
        {providers.map(p => (
          <label class={`radio-card ${s.ai.provider === p.v ? 'on' : ''}`}>
            <input type="radio" name="prov" checked={s.ai.provider === p.v} onChange={() => patchAI({ provider: p.v })} />
            <div><b>{p.label}</b><div class="muted small">{p.desc}</div></div>
          </label>
        ))}
      </div>
      {format && (
        <>
          <Row label={t('服务', 'Service')} hint={t('选择后自动填写接口地址', 'Fills in the endpoint for you')}>
            <select class="input" value={svc?.id || ''} onChange={e => pickService((e.target as HTMLSelectElement).value)}>
              {services.map(x => <option value={x.id}>{x.name}</option>)}
              <option value="">{t('自定义…', 'Custom…')}</option>
            </select>
          </Row>
          <Row label="Base URL" hint={format === 'anthropic' ? fmt(t('请求发往 {base}/v1/messages', 'Requests go to {base}/v1/messages'), { base: base.replace(/\/+$/, '') }) : fmt(t('请求发往 {base}/chat/completions', 'Requests go to {base}/chat/completions'), { base: base.replace(/\/+$/, '') })}>
            <input class="input" value={base} placeholder={format === 'anthropic' ? ANTHROPIC_BASE : 'https://api.example.com/v1'} onChange={e => setBase((e.target as HTMLInputElement).value.trim())} />
          </Row>
          <Row label="API Key" hint={svc?.local ? t('本地服务通常不需要', 'Usually not needed for local servers') : t('只保存在本机浏览器中', 'Stored only in this browser')}>
            <input class="input" type="password" autocomplete="off" value={format === 'anthropic' ? s.ai.anthropicKey : s.ai.openaiKey} placeholder={format === 'anthropic' && !svc?.local ? 'sk-ant-…' : 'sk-…'}
              onChange={e => { const v = (e.target as HTMLInputElement).value.trim(); patchAI(format === 'anthropic' ? { anthropicKey: v } : { openaiKey: v }); }} />
            {svc?.keyUrl && <div class="muted small"><a class="link" href={svc.keyUrl} target="_blank" rel="noreferrer">{t('获取 API Key', 'Get an API key')} →</a></div>}
          </Row>
          <Row label={t('模型', 'Model')} hint={t('可从列表选择，也可以直接输入', 'Pick from the list or type any model id')}>
            <input class="input" list="ai-models" value={model} placeholder={svc?.models[0] || 'model-id'} onChange={e => setModel((e.target as HTMLInputElement).value.trim())} />
            <datalist id="ai-models">{(svc?.models || []).map(m => <option value={m} />)}</datalist>
          </Row>
        </>
      )}
      {s.ai.provider !== 'none' && (
        <>
          <Row label={t('AI 输出语言', 'AI output language')} hint={t('留空 = 跟随界面语言', 'Empty = same as UI')}>
            <input class="input" value={s.ai.outputLang} placeholder={t('例如：简体中文 / English / 日本語', 'e.g. English / 简体中文 / 日本語')} onChange={e => patchAI({ outputLang: (e.target as HTMLInputElement).value })} />
          </Row>
          <Btn variant="primary" onClick={test} disabled={testing}>{testing ? <Spinner /> : null} {t('测试连接', 'Test connection')}</Btn>
          <h4 class="mt">
            <button type="button" class="link-btn" onClick={() => setShowPrompts(!showPrompts)}>{showPrompts ? '▾' : '▸'} {t('高级：自定义提示词', 'Advanced: custom prompts')}</button>
          </h4>
          {showPrompts && (
            <div class="prompts">
              <p class="muted small">{t('留空使用内置提示词。可用占位符：{lang} 输出语言，{topics} 关注的主题。', 'Leave empty to use the built-in prompt. Placeholders: {lang} output language, {topics} followed topics.')}</p>
              {([
                ['summary', t('网页摘要', 'Page summary'), DEFAULT_PROMPTS.summary],
                ['digest', t('每日简报', 'Daily briefing'), DEFAULT_PROMPTS.digest],
                ['classify', t('书签归类（附加要求）', 'Bookmark filing (extra instructions)'), t('例如：按项目而不是按技术分类；不要新建顶层文件夹', 'e.g. File by project rather than by technology; never create new top-level folders')],
              ] as const).map(([k, label, ph]) => (
                <label class="field">
                  <span>{label}</span>
                  <textarea class="input" rows={4} placeholder={ph} value={s.ai.prompts[k]} onChange={e => patchAI({ prompts: { ...s.ai.prompts, [k]: (e.target as HTMLTextAreaElement).value } })} />
                </label>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ---------------- Data ---------------- */
function Data() {
  const exportConfig = async (withKeys: boolean) => {
    const [settings, topics, sources, inbox, pins] = await Promise.all([store.get('settings'), store.get('topics'), store.get('sources'), store.get('inbox'), store.get('pins')]);
    const safe = withKeys ? settings : { ...settings, ai: { ...settings.ai, anthropicKey: '', openaiKey: '' } };
    download(`northstar-config-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'northstar', version: 1, settings: safe, topics, sources, inbox, pins }, null, 2), 'application/json');
  };
  const importConfig = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (d.app !== 'northstar' && d.app !== 'tabmind') throw new Error('not a Northstar file');
        const isPack = d.kind === 'pack';
        const valid = (x: { id?: unknown }) => x && typeof x.id === 'string';
        if (Array.isArray(d.topics)) {
          const inc = d.topics.filter(valid);
          if (isPack) await store.update('topics', cur => [...cur, ...inc.filter((x: { id: string }) => !cur.some(c => c.id === x.id))]);
          else await store.set('topics', inc);
        }
        if (Array.isArray(d.sources)) {
          const inc = d.sources.filter((x: SourceConfig) => valid(x) && ADAPTERS[x.type]);
          if (isPack) {
            await store.update('sources', cur => [...cur, ...inc.filter((x: SourceConfig) => !cur.some(c => c.id === x.id))]);
            await ensureOrigins([...new Set((inc as SourceConfig[]).flatMap(sourceOrigins))]);
          } else await store.set('sources', inc);
        }
        if (Array.isArray(d.inbox)) {
          const incoming = d.inbox.filter((x: { id?: unknown; url?: unknown }) => x && typeof x.id === 'string' && typeof x.url === 'string' && isWebUrl(x.url));
          await store.update('inbox', cur => [...incoming, ...cur.filter(x => !incoming.some((y: { id: string }) => y.id === x.id))]);
        }
        if (d.settings) {
          const cur = await store.get('settings');
          const ai = d.settings.ai || {};
          // Custom CSS from someone else's file could restyle or hide parts of the UI: keep the local value
          d.settings.customCss = cur.customCss;
          // If the file has no key, keep the local key AND the local endpoint, so a shared config cannot send your key to someone else's server
          await store.patchSettings({ ...d.settings, ai: { ...ai, anthropicKey: ai.anthropicKey || cur.ai.anthropicKey, openaiKey: ai.openaiKey || cur.ai.openaiKey, openaiBase: ai.openaiKey ? ai.openaiBase : cur.ai.openaiBase, anthropicBase: ai.anthropicKey ? (ai.anthropicBase ?? '') : cur.ai.anthropicBase } });
        }
        await rescoreAll();
        toast(t('导入成功', 'Imported'), { kind: 'ok' });
      } catch (e) {
        toast((e as Error).message, { kind: 'error' });
      }
    };
    input.click();
  };
  const exportPack = async () => {
    const [topics, sources] = await Promise.all([store.get('topics'), store.get('sources')]);
    download(`northstar-pack-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'northstar', kind: 'pack', version: 1, topics, sources }, null, 2), 'application/json');
  };
  const s = store.useStored('settings');
  const toggleSync = async (on: boolean) => {
    if (!on) return store.patchSettings({ syncEnabled: false });
    try {
      const r = await enableSync();
      toast(r === 'pulled' ? t('已从其他设备同步设置', 'Settings synced from your other devices') : t('已开启同步', 'Sync is on'), { kind: 'ok' });
    } catch (e) {
      toast((e as Error).message, { kind: 'error' });
    }
  };
  const exportBookmarks = async () => {
    const root = await snapshotTree();
    download(`bookmarks-${new Date().toISOString().slice(0, 10)}.html`, toNetscapeHtml(root), 'text/html');
  };
  const clear = async (k: 'status' | 'feedItems' | 'aiCache', label: string) => {
    if (await confirmDialog(t('清除缓存', 'Clear cache'), label, t('清除', 'Clear'), true)) {
      await store.set(k, k === 'feedItems' ? [] : {});
      toast(t('已清除', 'Cleared'));
    }
  };
  return (
    <div class="set-sec">
      <h4>{t('备份收藏夹', 'Back up bookmarks')}</h4>
      <p class="muted small">{t('导出为标准 HTML 书签文件，可导入 Chrome、Edge、Firefox、Safari。大批量整理前建议先备份。', 'Standard HTML bookmark file — importable into Chrome, Edge, Firefox and Safari. Recommended before a big cleanup.')}</p>
      <Btn icon="bookmark" onClick={exportBookmarks}>{t('导出书签 HTML', 'Export bookmarks (HTML)')}</Btn>
      <h4>{t('跨设备同步', 'Sync across devices')}</h4>
      <p class="muted small">{t('通过你登录的 Chrome 账号同步设置、关注主题和信息源。API Key、收件箱和缓存不会同步。', 'Syncs settings, topics and sources through the Chrome account you are signed in with. API keys, inbox and caches are never synced.')}</p>
      <div class="btn-row">
        <label class="chk"><input type="checkbox" checked={s.syncEnabled} onChange={e => toggleSync((e.target as HTMLInputElement).checked)} /> {t('开启同步', 'Turn on sync')}</label>
        {s.syncEnabled && <Btn small variant="ghost" onClick={() => pushSync().then(() => toast(t('已上传', 'Uploaded')))}>{t('立即上传', 'Upload now')}</Btn>}
      </div>
      <h4>{t('分享主题和信息源', 'Share topics & sources')}</h4>
      <p class="muted small">{t('导出一个只包含主题和信息源的小文件，别人导入后会合并到他们现有的配置中。', 'Export a small file with just your topics and sources; importing it merges into the existing setup.')}</p>
      <div class="btn-row">
        <Btn icon="download" onClick={exportPack}>{t('导出主题和信息源', 'Export topics & sources')}</Btn>
        <Btn onClick={importConfig}>{t('导入…', 'Import…')}</Btn>
      </div>
      <h4>{t('Northstar 配置', 'Northstar configuration')}</h4>
      <p class="muted small">{t('主题、信息源、收件箱和设置。可以分享给同事，或迁移到另一台电脑。', 'Topics, sources, inbox and settings — share with teammates or move to another machine.')}</p>
      <div class="btn-row">
        <Btn onClick={() => exportConfig(false)}>{t('导出（不含 API Key）', 'Export (without API keys)')}</Btn>
        <Btn variant="ghost" onClick={() => exportConfig(true)}>{t('导出（含 API Key）', 'Export with API keys')}</Btn>
        <Btn onClick={importConfig}>{t('导入…', 'Import…')}</Btn>
      </div>
      <h4>{t('缓存', 'Caches')}</h4>
      <div class="btn-row">
        <Btn variant="ghost" onClick={() => clear('status', t('清除所有链接检测结果？', 'Clear all link check results?'))}>{t('清除链接检测结果', 'Clear link checks')}</Btn>
        <Btn variant="ghost" onClick={() => clear('feedItems', t('清除已抓取的雷达内容？', 'Clear fetched radar items?'))}>{t('清除雷达缓存', 'Clear radar cache')}</Btn>
        <Btn variant="ghost" onClick={() => clear('aiCache', t('清除 AI 摘要缓存？', 'Clear AI summary cache?'))}>{t('清除 AI 摘要', 'Clear AI summaries')}</Btn>
      </div>
      <h4>{t('重新引导', 'Setup')}</h4>
      <Btn variant="ghost" onClick={() => store.patchSettings({ onboarded: false })}>{t('重新运行初始设置', 'Run setup again')}</Btn>
    </div>
  );
}

function About() {
  const meta = store.useStored('feedMeta');
  return (
    <div class="set-sec prose">
      <Help />
      <h4>{t('隐私', 'Privacy')}</h4>
      <ul>
        <li>{t('本地优先：书签、收件箱、阅读记录、设置都只保存在你的浏览器中，没有账号、没有服务器、没有统计。', 'Local-first: bookmarks, inbox, reading state and settings stay in your browser. No account, no server, no analytics.')}</li>
        <li>{t('网络请求只发生在：你订阅的信息源、你发起的链接检测、你配置的 AI 服务，以及你开启的搜索联想。', 'Network requests happen only for: sources you subscribe to, link checks you start, the AI provider you configure, and search suggestions if you turn them on.')}</li>
        <li>{t('使用 AI 时，网页正文、标题或书签列表会直接发送给你选择的 AI 服务，并受其隐私政策约束。API Key 只保存在本机。', 'When you use AI, page text, titles or bookmark lists are sent directly to the AI provider you chose, under its privacy policy. API keys stay on this device.')}</li>
        <li>{t('开启跨设备同步后，设置、主题和信息源通过你的 Chrome 账号同步；API Key 永不同步。', 'With sync on, settings, topics and sources travel through your Chrome account; API keys are never synced.')}</li>
        <li>{t('浏览历史只在本机用于「常用」排序和「沉睡」判断，从不上传。', 'History is read locally for “Frequent” and “Dormant” — never uploaded.')}</li>
        <li>{t('网站访问权限按需申请，可在 chrome://extensions 随时撤销。', 'Site access is requested on demand and can be revoked anytime at chrome://extensions.')}</li>
      </ul>
      <h4>{t('快捷键', 'Shortcuts')}</h4>
      <ul>
        <li><kbd>/</kbd> {t('或直接打字：搜索', 'or just type: search')}</li>
        <li><kbd>Alt+Shift+S</kbd> {t('在任意网页：存入收件箱', 'on any page: save to inbox')}</li>
        <li>{t('整理模式', 'Triage')}: <kbd>1</kbd> {t('存入', 'file')} · <kbd>2</kbd> {t('归档', 'archive')} · <kbd>3</kbd> {t('删除', 'delete')} · <kbd>→</kbd> {t('跳过', 'skip')} · <kbd>O</kbd> {t('打开', 'open')}</li>
      </ul>
      <h4>{t('项目', 'Project')}</h4>
      <ul>
        <li><a class="link" href={REPO_URL} target="_blank" rel="noreferrer">{t('源代码（GitHub）', 'Source code (GitHub)')}</a></li>
        <li><a class="link" href={`${REPO_URL}/issues/new/choose`} target="_blank" rel="noreferrer">{t('反馈问题或建议', 'Report an issue or idea')}</a></li>
        <li><a class="link" href={`${REPO_URL}/blob/main/PRIVACY.md`} target="_blank" rel="noreferrer">{t('隐私政策', 'Privacy policy')}</a></li>
      </ul>
      <p class="muted small">Northstar v{chrome.runtime.getManifest().version}{meta.lastRefresh ? ` · ${t('雷达更新于', 'radar updated')} ${relTime(meta.lastRefresh)}` : ''}</p>
    </div>
  );
}

export function SettingsView({ sub }: { sub: string }) {
  const sec = (['general', 'topics', 'sources', 'ai', 'data', 'advanced', 'about'].includes(sub) ? sub : 'general') as Sec;
  return (
    <div class="page settings">
      <div class="page-head"><h2>{t('设置', 'Settings')}</h2></div>
      <Tabs<Sec> value={sec} onChange={v => go('settings', v)} items={[
        { value: 'general', label: t('常规', 'General') },
        { value: 'topics', label: t('关注主题', 'Topics') },
        { value: 'sources', label: t('信息源', 'Sources') },
        { value: 'ai', label: 'AI' },
        { value: 'data', label: t('数据', 'Data') },
        { value: 'advanced', label: t('高级', 'Advanced') },
        { value: 'about', label: t('隐私与帮助', 'Privacy & help') },
      ]} />
      {sec === 'general' && <General />}
      {sec === 'topics' && <Topics />}
      {sec === 'sources' && <Sources />}
      {sec === 'ai' && <AI />}
      {sec === 'data' && <Data />}
      {sec === 'advanced' && <Advanced />}
      {sec === 'about' && <About />}
    </div>
  );
}


/** Open a file picker and hand the chosen file's text to a callback (errors become toasts) */
function pickFile(accept: string, onText: (text: string) => Promise<unknown> | void) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.onchange = async () => {
    const f = input.files?.[0];
    if (!f) return;
    try {
      await onText(await f.text());
    } catch (e) {
      toast((e as Error).message, { kind: 'error' });
    }
  };
  input.click();
}
