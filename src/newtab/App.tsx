import { useEffect } from 'preact/hooks';
import * as store from '../lib/storage';
import { t } from '../i18n';
import { Icon, MenuHost, ModalHost, ToastHost } from './components/ui';
import { LibProvider, useLib, useRoute, type View } from './state';
import { Home } from './views/Home';
import { Radar } from './views/Radar';
import { Inbox } from './views/Inbox';
import { LibraryView } from './views/Library';
import { SettingsView } from './views/Settings';
import { Onboarding } from './views/Onboarding';
import { displayScore } from '../lib/feeds/engine';
import { isRead } from '../lib/feeds/stories';
import { useStories } from './feed';
import { newSince } from '../lib/organize';
import { showShortcuts, useKeyboard } from './keyboard';

function useTheme() {
  const s = store.useStored('settings');
  useEffect(() => {
    if (s.theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = s.theme;
    document.documentElement.dataset.bg = s.background;
    document.documentElement.dataset.density = s.density;
  }, [s.theme, s.background, s.density]);
  // Accent color and custom CSS (advanced settings)
  useEffect(() => {
    const root = document.documentElement.style;
    if (/^#[0-9a-f]{6}$/i.test(s.accent)) {
      root.setProperty('--accent', s.accent);
      root.setProperty('--accent-text', s.accent);
      root.setProperty('--accent-soft', s.accent + '1f');
    } else {
      for (const p of ['--accent', '--accent-text', '--accent-soft']) root.removeProperty(p);
    }
  }, [s.accent]);
  useEffect(() => {
    let el = document.getElementById('tm-custom-css') as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement('style');
      el.id = 'tm-custom-css';
      document.head.appendChild(el);
    }
    el.textContent = s.customCss;
  }, [s.customCss]);
}

function Nav({ view }: { view: View }) {
  const inbox = store.useStored('inbox');
  const review = store.useStored('review');
  const { lib } = useLib();
  const freshCount = lib ? newSince(lib, review).length : 0;
  const { focus } = store.useStored('settings');
  const { list, limit, state } = useStories();
  const now = Date.now();
  const fresh = focus ? 0 : list.filter(s => !isRead(s, state.read) && (limit > 0 || (now - s.it.publishedAt < 24 * 36e5 && displayScore(s.it, now) > 3))).length;
  const items: { v: View; icon: string; label: string; badge?: number }[] = [
    { v: 'home', icon: 'home', label: t('首页', 'Home') },
    { v: 'radar', icon: 'radar', label: t('雷达', 'Radar'), badge: fresh },
    { v: 'inbox', icon: 'inbox', label: t('收件箱', 'Inbox'), badge: inbox.length + freshCount },
    { v: 'library', icon: 'library', label: t('知识库', 'Library') },
    { v: 'settings', icon: 'settings', label: t('设置', 'Settings') },
  ];
  return (
    <header class="top">
      <a class="brand" href="#/home"><img src="/icons/48.png" alt="" width={22} height={22} /> Northstar</a>
      <nav>
        {items.map(it => (
          <a href={`#/${it.v}`} class={view === it.v ? 'on' : ''} aria-current={view === it.v ? 'page' : undefined}>
            <Icon name={it.icon} /> <span>{it.label}</span>
            {it.badge ? <span class="nav-badge">{it.badge > 99 ? '99+' : it.badge}</span> : null}
          </a>
        ))}
      </nav>
      <div class="grow" />
      <button type="button" class={`ibtn focus-btn ${focus ? 'on' : ''}`} aria-pressed={focus} aria-label={t('专注模式', 'Focus mode')}
        title={focus ? t('退出专注模式', 'Exit focus mode') : t('专注模式：隐藏雷达和安全动态', 'Focus mode: hide Radar and security news')}
        onClick={() => store.patchSettings({ focus: !focus })}><Icon name="focus" /></button>
      <button type="button" class="ibtn kbd-help" title={t('键盘快捷键 (?)', 'Keyboard shortcuts (?)')} aria-label={t('键盘快捷键', 'Keyboard shortcuts')} onClick={() => showShortcuts()}><Icon name="keyboard" /></button>
    </header>
  );
}

function Shell() {
  const [view, sub] = useRoute();
  const settings = store.useStored('settings');
  const { lib } = useLib();
  useTheme();
  useKeyboard();
  useEffect(() => {
    const titles: Record<View, string> = { home: t('新标签页', 'New Tab'), radar: t('雷达', 'Radar'), inbox: t('收件箱', 'Inbox'), library: t('知识库', 'Library'), settings: t('设置', 'Settings') };
    document.title = view === 'home' ? titles.home : `${titles[view]} · Northstar`;
  }, [view]);

  if (!settings.onboarded && lib) return <><Onboarding /><ModalHost /><ToastHost /><MenuHost /></>;
  return (
    <>
      <Nav view={view} />
      <main class={`view view-${view}`}>
        {view === 'home' && <Home />}
        {view === 'radar' && <Radar />}
        {view === 'inbox' && <Inbox />}
        {view === 'library' && <LibraryView sub={sub} />}
        {view === 'settings' && <SettingsView sub={sub} />}
      </main>
      <ModalHost />
      <ToastHost />
      <MenuHost />
    </>
  );
}

export function App() {
  return (
    <LibProvider>
      <Shell />
    </LibProvider>
  );
}
