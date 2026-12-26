import { useMemo, useState } from 'preact/hooks';
import * as store from '../../lib/storage';
import type { AIProvider, SourceConfig } from '../../lib/types';
import { TOPIC_CATALOG, presetToSource, sourcePacks, topicFromDef, topicLabel } from '../../lib/feeds/presets';
import { refreshFeeds, sourceOrigins } from '../../lib/feeds/engine';
import { bookmarkedRepos, suggestInterests } from '../../lib/interests';
import { L, fmt, readsChinese, t } from '../../i18n';
import { Btn, Icon, Spinner } from '../components/ui';
import { ensureOrigins, useLib } from '../state';
import { DEFAULT_TOPICS, ROLES, defaultPacks, defaultTopics, type RoleId } from '../../lib/roles';

export function Onboarding() {
  const { lib, hist } = useLib();
  const [step, setStep] = useState(0);
  const sugg = useMemo(() => (lib ? suggestInterests(lib, hist) : []), [lib, hist]);
  const repos = useMemo(() => (lib ? bookmarkedRepos(lib) : []), [lib]);
  const [roleId, setRoleId] = useState<RoleId | null>(null);
  const [topics, setTopics] = useState<Set<string> | null>(null);
  const [packs, setPacks] = useState<Set<string> | null>(null);
  const [watchRepos, setWatchRepos] = useState(true);
  const [provider, setProvider] = useState<AIProvider>('none');
  const [busy, setBusy] = useState(false);

  // Preselect from the role (optional) and the interests inferred from bookmarks
  const role = ROLES.find(r => r.id === roleId);
  const topicSel = topics ?? defaultTopics(sugg, role);
  const packSel = packs ?? defaultPacks(topicSel, role);
  // A different role starts from its own defaults again
  const pickRole = (id: RoleId) => {
    if (id === roleId) return;
    setRoleId(id);
    setTopics(null);
    setPacks(null);
  };
  const toggle = (set: Set<string>, v: string) => { const n = new Set(set); n.has(v) ? n.delete(v) : n.add(v); return n; };

  const finish = async () => {
    setBusy(true);
    const sources: SourceConfig[] = sourcePacks().filter(p => packSel.has(p.key)).flatMap(p => p.sources.map(presetToSource));
    if (watchRepos && repos.length) {
      sources.push({ id: 'gh-bookmarked', type: 'github-releases', name: t('我收藏的 GitHub 仓库', 'My bookmarked repos'), params: { repos: repos.slice(0, 30).map(r => r.repo).join('\n') }, enabled: true, filter: false });
    }
    const origins = [...new Set(sources.flatMap(sourceOrigins))];
    // Permissions must be requested in the same call stack as the user click
    const granted = await ensureOrigins(origins);
    const existing = await store.get('topics');
    const chosen = TOPIC_CATALOG.filter(d => topicSel.has(d.id)).map(topicFromDef);
    await store.set('topics', [...existing.filter(x => !topicSel.has(x.id)), ...chosen]);
    await store.update('sources', cur => [...cur, ...sources.filter(s => !cur.some(c => c.id === s.id))]);
    await store.patchSettings({ onboarded: true, zhShare: readsChinese() ? 0.35 : 0, ai: { ...(await store.get('settings')).ai, provider } });
    if (granted) refreshFeeds();
    if (provider === 'anthropic' || provider === 'openai') location.hash = '/settings/ai';
    else location.hash = granted ? '/radar' : '/home';
  };

  const steps = [
    <div class="ob-step">
      <div class="ob-icon"><Icon name="sparkle" size={28} /></div>
      <h2>{t('欢迎使用 Northstar', 'Welcome to Northstar')}</h2>
      <p>{t('把新标签页变成你的个人信息工作台：', 'Your new tab becomes a personal information workspace:')}</p>
      <ul class="ob-points">
        <li><b>{t('知识库', 'Library')}</b> — {t('秒搜收藏夹，体检失效、重复与推广链接，归档和回收站让整理没有心理负担', 'instant search, health checks for dead / duplicate / affiliate links, archive and trash so cleanup is safe')}</li>
        <li><b>{t('雷达', 'Radar')}</b> — {t('按你的兴趣，从技术社区、博客和你收藏的 GitHub 项目中挑出一手信息', 'first-hand updates from communities, blogs and the GitHub projects you bookmarked, filtered by your interests')}</li>
        <li><b>{t('收件箱', 'Inbox')}</b> — {t('随手收下，定期一条条整理，告别永远不看的 Temp 文件夹', 'capture now, triage later — no more forever-growing “Temp” folder')}</li>
      </ul>
      {lib && <p class="muted">{fmt(t('我们在你的收藏夹里发现了 {n} 个书签、{f} 个文件夹和 {r} 个 GitHub 仓库。', 'We found {n} bookmarks, {f} folders and {r} GitHub repos in your library.'), { n: lib.items.length, f: lib.folders.length, r: repos.length })}</p>}
      <p class="muted small">🔒 {t('所有数据只保存在你的浏览器中，没有账号、没有服务器。', 'Everything stays in your browser. No account, no server.')}</p>
    </div>,
    <div class="ob-step">
      <h2 id="ob-role">{t('哪个最像你？', 'Which one is most like you?')}</h2>
      <p class="muted">{t('我们会据此预选主题和信息源，后面两步都能修改。不选也可以直接下一步。', 'This preselects topics and sources, and you can change both in the next two steps. You can also continue without choosing.')}</p>
      <div class="radio-cards ob-roles" role="radiogroup" aria-labelledby="ob-role">
        {ROLES.map(r => (
          <label class={`radio-card ${roleId === r.id ? 'on' : ''}`}>
            <input type="radio" name="ob-role" value={r.id} checked={roleId === r.id} onChange={() => pickRole(r.id)} />
            <Icon name={r.icon} size={20} />
            <div><b>{L(r.name)}</b><div class="muted small">{L(r.desc)}</div></div>
          </label>
        ))}
      </div>
    </div>,
    <div class="ob-step">
      <h2>{t('你关注什么？', 'What do you follow?')}</h2>
      <p class="muted">{sugg.length
        ? t('根据你的收藏夹推断（数字为相关书签数），可随时在设置中调整。', 'Inferred from your bookmarks (number = related bookmarks). You can change this anytime.')
        : t('可随时在设置中调整。', 'You can change this anytime in Settings.')}</p>
      <div class="chips big">
        {sugg.map(s => (
          <button type="button" class={`chip-btn ${topicSel.has(s.def.id) ? 'on' : ''}`} onClick={() => setTopics(toggle(topicSel, s.def.id))}>
            {topicSel.has(s.def.id) ? '✓' : '+'} {topicLabel(s.def)} <span class="muted">{s.hits}</span>
          </button>
        ))}
      </div>
      <div class="muted small mt">{t('更多主题', 'More topics')}</div>
      <div class="chips">
        {TOPIC_CATALOG.filter(d => !sugg.some(s => s.def.id === d.id)).map(d => (
          <button type="button" class={`chip-btn ${topicSel.has(d.id) ? 'on' : ''}`} onClick={() => setTopics(toggle(topicSel, d.id))}>{topicSel.has(d.id) ? '✓' : '+'} {topicLabel(d)}</button>
        ))}
      </div>
    </div>,
    <div class="ob-step">
      <h2>{t('从哪里获取信息？', 'Where should news come from?')}</h2>
      <div class="packs">
        {sourcePacks().map(p => (
          <label class={`pack sel ${packSel.has(p.key) ? 'on' : ''}`}>
            <input type="checkbox" checked={packSel.has(p.key)} onChange={() => setPacks(toggle(packSel, p.key))} />
            <div><b>{L(p.name)}</b><div class="muted small">{L(p.desc)}</div></div>
          </label>
        ))}
        {repos.length > 0 && (
          <label class={`pack sel ${watchRepos ? 'on' : ''}`}>
            <input type="checkbox" checked={watchRepos} onChange={() => setWatchRepos(!watchRepos)} />
            <div><b>{t('我收藏的 GitHub 仓库', 'My bookmarked GitHub repos')}</b><div class="muted small">{fmt(t('跟踪最近收藏的 {n} 个仓库的新版本发布', 'Watch releases of your {n} most recently bookmarked repos'), { n: Math.min(30, repos.length) })}</div></div>
          </label>
        )}
      </div>
      <p class="muted small">{t('下一步会请求访问这些网站的权限，仅用于抓取公开内容。', 'Next, Chrome will ask for access to these sites — used only to fetch public content.')}</p>
    </div>,
    <div class="ob-step">
      <h2>{t('要启用 AI 吗？', 'Turn on AI?')}</h2>
      <p class="muted">{t('用于摘要、每日简报和书签自动归类。可以以后再设置。', 'For summaries, a daily briefing and auto-organizing bookmarks. You can set this up later.')}</p>
      <div class="radio-cards">
        {([
          ['none', t('暂不使用', 'Not now'), t('其他功能完全可用', 'Everything else works')],
          ['chrome', t('Chrome 内置 AI', 'Chrome built-in AI'), t('免费、本地运行，需要新版 Chrome 与支持的设备', 'Free and on-device; needs recent Chrome and supported hardware')],
          ['anthropic', t('Anthropic 格式接口', 'Anthropic-format API'), 'Claude / DeepSeek / Kimi / GLM…'],
          ['openai', t('OpenAI 格式接口', 'OpenAI-format API'), 'OpenAI / Gemini / OpenRouter / Ollama…'],
        ] as [AIProvider, string, string][]).map(([v, label, desc]) => (
          <label class={`radio-card ${provider === v ? 'on' : ''}`}>
            <input type="radio" name="ob-ai" checked={provider === v} onChange={() => setProvider(v)} />
            <div><b>{label}</b><div class="muted small">{desc}</div></div>
          </label>
        ))}
      </div>
    </div>,
  ];

  return (
    <div class="onboarding">
      <div class="ob-card">
        <div class="ob-dots">{steps.map((_, i) => <span class={i === step ? 'on' : i < step ? 'done' : ''} />)}</div>
        {steps[step]}
        <div class="ob-actions">
          {step > 0 ? <Btn variant="ghost" onClick={() => setStep(step - 1)}>{t('上一步', 'Back')}</Btn> : <Btn variant="ghost" onClick={async () => {
            // Skipping still leaves useful defaults; Radar turns on from the home page with one click
            if (!(await store.get('topics')).length) await store.set('topics', TOPIC_CATALOG.filter(d => DEFAULT_TOPICS.includes(d.id)).map(topicFromDef));
            await store.patchSettings({ onboarded: true, zhShare: readsChinese() ? 0.35 : 0 });
          }}>{t('跳过设置', 'Skip setup')}</Btn>}
          {step < steps.length - 1
            ? <Btn variant="primary" onClick={() => setStep(step + 1)}>{t('下一步', 'Next')}</Btn>
            : <Btn variant="primary" onClick={finish} disabled={busy}>{busy ? <Spinner /> : null} {t('完成', 'Finish')}</Btn>}
        </div>
      </div>
    </div>
  );
}
