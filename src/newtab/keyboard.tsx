import { useEffect } from 'preact/hooks';
import { t } from '../i18n';
import * as store from '../lib/storage';
import { Kbd, modal, Btn } from './components/ui';
import { go, type View } from './state';

const VIEWS: View[] = ['home', 'radar', 'inbox', 'library', 'settings'];

/** Rebindable list actions and their default keys */
export const LIST_ACTIONS = ['next', 'prev', 'select', 'pin', 'edit', 'move', 'archive', 'inbox', 'delete'] as const;
export type ListAction = (typeof LIST_ACTIONS)[number];
export const DEFAULT_KEYS: Record<ListAction, string> = { next: 'j', prev: 'k', select: 'x', pin: 'p', edit: 'e', move: 'm', archive: 'a', inbox: 'i', delete: '#' };
export function actionLabel(a: ListAction): string {
  return {
    next: t('下一条', 'Next item'), prev: t('上一条', 'Previous item'), select: t('选中 / 取消选中', 'Select / unselect'),
    pin: t('置顶书签；雷达里为存为书签', 'Pin bookmark; in Radar: bookmark it'), edit: t('编辑', 'Edit'), move: t('移动', 'Move'),
    archive: t('归档；雷达里为 AI 摘要', 'Archive; in Radar: AI summary'), inbox: t('雷达：稍后读', 'Radar: read later'),
    delete: t('删除；雷达里为不感兴趣', 'Delete; in Radar: hide'),
  }[a];
}
/** Current key for each action, user overrides applied */
export function keymap(): Record<ListAction, string> {
  const o = store.peek('settings').keymap || {};
  return Object.fromEntries(LIST_ACTIONS.map(a => [a, (o[a] || DEFAULT_KEYS[a]).slice(0, 1)])) as Record<ListAction, string>;
}

function typing() {
  const el = document.activeElement as HTMLElement | null;
  const tag = (el?.tagName || '').toLowerCase();
  if (tag === 'input' && /^(checkbox|radio|button)$/.test((el as HTMLInputElement).type)) return false;
  return tag === 'input' || tag === 'textarea' || tag === 'select' || !!el?.isContentEditable;
}

function rows(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-krow]')].filter(el => el.offsetParent !== null);
}

function current(): HTMLElement | null {
  return (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-krow]') || null;
}

function focusRow(el: HTMLElement | undefined) {
  if (!el) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest' });
}

export function showShortcuts() {
  const R = ({ k, d }: { k: string[]; d: string }) => <tr><td>{k.map(x => <Kbd>{x}</Kbd>)}</td><td>{d}</td></tr>;
  const km = keymap();
  return modal<null>(close => (
    <div>
      <h3>{t('键盘快捷键', 'Keyboard shortcuts')}</h3>
      <table class="kbd-table">
        <tbody>
          <tr><th colSpan={2}>{t('全局', 'Global')}</th></tr>
          <R k={['Alt', '1…5']} d={t('切换到 首页 / 雷达 / 收件箱 / 知识库 / 设置', 'Go to Home / Radar / Inbox / Library / Settings')} />
          <R k={['/']} d={t('首页：聚焦搜索（直接打字也可以）', 'Home: focus search (or just start typing)')} />
          <R k={['?']} d={t('显示此帮助', 'Show this help')} />
          <R k={['Alt', 'Shift', 'S']} d={t('在任意网页：存入收件箱', 'On any page: save to inbox')} />
          <tr><th colSpan={2}>{t('列表', 'Lists')}</th></tr>
          <R k={[km.next, km.prev]} d={t('下一条 / 上一条', 'Next / previous item')} />
          <R k={['Enter']} d={t('打开（Shift+Enter 新标签页）', 'Open (Shift+Enter: new tab)')} />
          {(['select', 'pin', 'edit', 'move', 'archive', 'inbox', 'delete'] as const).map(a => <R k={[km[a]]} d={actionLabel(a)} />)}
          <tr><th colSpan={2}>{t('整理模式', 'Triage')}</th></tr>
          <R k={['1', '2', '3']} d={t('存入文件夹 / 归档 / 删除', 'File / archive / delete')} />
          <R k={['K']} d={t('保留原处', 'Keep where it is')} />
          <R k={['→', 'O']} d={t('跳过 / 打开', 'Skip / open')} />
        </tbody>
      </table>
      <div class="modal-actions"><Btn variant="primary" onClick={() => close(null)}>{t('知道了', 'Got it')}</Btn></div>
    </div>
  ));
}

export function useKeyboard() {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      // Alt+digit: switch view
      if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-5]$/.test(e.key)) {
        e.preventDefault();
        go(VIEWS[Number(e.key) - 1]);
        return;
      }
      if (typing() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '?') {
        e.preventDefault();
        showShortcuts();
        return;
      }
      // Home uses type-to-search and triage mode has its own keys
      if (location.hash === '' || location.hash.startsWith('#/home') || document.querySelector('.triage')) return;

      const list = rows();
      const cur = current();
      const idx = cur ? list.indexOf(cur) : -1;
      const click = (sel: string) => (cur?.querySelector<HTMLElement>(sel))?.click();
      const km = keymap();
      const action = e.key === 'Delete' ? 'delete' : e.key === 'Enter' ? 'open' : LIST_ACTIONS.find(a => km[a] === e.key);
      switch (action) {
        case 'next': focusRow(list[Math.min(idx + 1, list.length - 1)]); break;
        case 'prev': focusRow(list[Math.max(idx - 1, 0)]); break;
        case 'open': {
          const a = cur?.querySelector<HTMLAnchorElement>('a.row-title');
          if (!a) return;
          if (e.shiftKey) chrome.tabs.create({ url: a.href, active: false });
          else a.click();
          break;
        }
        case 'select': click('input.ck'); break;
        case 'pin': click('[data-act="pin"]'); break;
        case 'edit': click('[data-act="edit"]'); break;
        case 'move': click('[data-act="move"]'); break;
        case 'archive': click(cur?.matches('.feed-row') ? '[data-act="ai"]' : '[data-act="archive"]'); break;
        case 'inbox': click('[data-act="inbox"]'); break;
        case 'delete': {
          const next = list[idx + 1] || list[idx - 1];
          click('[data-act="del"]');
          setTimeout(() => focusRow(next), 50);
          break;
        }
        default: return;
      }
      e.preventDefault();
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
}
