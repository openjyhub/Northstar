import type { ButtonHTMLAttributes, ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../../i18n';
import { faviconUrl } from '../../lib/url';

/* ---------------- Icons (outline, currentColor) ---------------- */
const P: Record<string, string> = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  folder: 'M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z',
  ext: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  chev: 'M9 6l6 6-6 6',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5',
  archive: 'M3 4h18v4H3zM5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4',
  inbox: 'M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 13h5l1 3h6l1-3h5',
  radar: 'M12 12m-9 0a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 12m-5 0a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 12l6-6',
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  library: 'M4 4h4v16H4zM10 4h4v16h-4zM16 5l3.5-1 2.5 15.5-3.5 1z',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  check: 'M5 12l5 5L20 7',
  x: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  bookmark: 'M6 4h12v17l-6-4-6 4z',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  eyeoff: 'M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7c1.8 0 3.4-.5 4.7-1.2',
  comment: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
  arrowUp: 'M12 19V5M6 11l6-6 6 6',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  shuffle: 'M4 7h3c5 0 5 10 10 10h3M17 14l3 3-3 3M4 17h3c1.5 0 2.6-.9 3.5-2M17 4l3 3-3 3M14 9c.9-1.2 1.9-2 3-2h3',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  move: 'M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20',
  pulse: 'M3 12h4l3-8 4 16 3-8h4',
  undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-4',
  focus: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
  shield: 'M12 3l8 3v6c0 4.5-3.2 7.6-8 9-4.8-1.4-8-4.5-8-9V6zM9 12l2 2 4-4',
  book: 'M12 6.5C10 5 7 4.5 3 4.5v13c4 0 7 .5 9 2 2-1.5 5-2 9-2v-13c-4 0-7 .5-9 2zM12 6.5v13',
  keyboard: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10',
};

export function Icon({ name, size = 16, fill = false, class: cls = '' }: { name: keyof typeof P | string; size?: number; fill?: boolean; class?: string }) {
  return (
    <svg class={`ic ${cls}`} width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={P[name] || ''} />
    </svg>
  );
}

export function Favicon({ url, size = 16 }: { url: string; size?: number }) {
  return <img class="fav" src={faviconUrl(url, size * 2)} width={size} height={size} loading="lazy" alt="" />;
}

export function Btn(props: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'default'; icon?: string; small?: boolean }) {
  const { variant = 'default', icon, small, children, class: cls, ...rest } = props;
  return (
    <button type="button" class={`btn btn-${variant} ${small ? 'btn-sm' : ''} ${cls || ''}`} {...rest}>
      {icon && <Icon name={icon} size={small ? 14 : 16} />}
      {children}
    </button>
  );
}

export function IconBtn({ icon, title, onClick, active, fill, act }: { icon: string; title: string; onClick: (e: MouseEvent) => void; active?: boolean; fill?: boolean; act?: string }) {
  return (
    <button type="button" class={`ibtn ${active ? 'on' : ''}`} title={title} aria-label={title} data-act={act} onClick={e => { e.preventDefault(); e.stopPropagation(); onClick(e); }}>
      <Icon name={icon} fill={fill} />
    </button>
  );
}

export function Empty({ icon = 'inbox', title, children }: { icon?: string; title: string; children?: ComponentChildren }) {
  return (
    <div class="empty">
      <Icon name={icon} size={28} />
      <div class="empty-title">{title}</div>
      {children && <div class="empty-body">{children}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: ComponentChildren; count?: number }[] }) {
  return (
    <div class="tabs" role="tablist">
      {items.map(it => (
        <button type="button" role="tab" aria-selected={value === it.value} class={value === it.value ? 'on' : ''} onClick={() => onChange(it.value)}>
          {it.label}
          {it.count !== undefined && <span class="count">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Toast ---------------- */
interface ToastItem { id: number; text: string; action?: { label: string; run: () => void }; kind?: 'error' | 'ok' }
let pushToast: ((t: ToastItem) => void) | null = null;
let tid = 0;
export function toast(text: string, opts: { action?: ToastItem['action']; kind?: ToastItem['kind'] } = {}) {
  pushToast?.({ id: ++tid, text, ...opts });
}
export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    pushToast = it => {
      setItems(x => [...x.slice(-2), it]);
      setTimeout(() => setItems(x => x.filter(y => y.id !== it.id)), it.action ? 8000 : 3500);
    };
    return () => { pushToast = null; };
  }, []);
  return (
    <div class="toasts" role="status" aria-live="polite">
      {items.map(it => (
        <div class={`toast ${it.kind || ''}`} key={it.id}>
          <span>{it.text}</span>
          {it.action && <button type="button" onClick={() => { it.action!.run(); setItems(x => x.filter(y => y.id !== it.id)); }}>{it.action.label}</button>}
        </div>
      ))}
    </div>
  );
}

/* ---------------- Modal (promise-based) ---------------- */
type ModalRender = (close: (v: unknown) => void) => ComponentChildren;
let openModal: ((r: ModalRender, resolve: (v: unknown) => void) => void) | null = null;

export function modal<T>(render: (close: (v: T | null) => void) => ComponentChildren): Promise<T | null> {
  return new Promise(resolve => openModal?.(render as ModalRender, resolve as (v: unknown) => void));
}

export function ModalHost() {
  const [stack, setStack] = useState<{ render: ModalRender; resolve: (v: unknown) => void }[]>([]);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    openModal = (render, resolve) => setStack(s => [...s, { render, resolve }]);
    return () => { openModal = null; };
  }, []);
  const top = stack[stack.length - 1];
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (top && !d.open) d.showModal();
    if (!top && d.open) d.close();
  }, [top]);
  const close = (v: unknown) => {
    if (!top) return;
    top.resolve(v);
    setStack(s => s.slice(0, -1));
  };
  return (
    <dialog ref={ref} class="modal" onCancel={e => { e.preventDefault(); close(null); }} onClick={e => { if (e.target === ref.current) close(null); }}>
      {top && <div class="modal-body">{top.render(close)}</div>}
    </dialog>
  );
}

export function confirmDialog(title: string, message: ComponentChildren, okLabel = t('确定', 'OK'), danger = false): Promise<boolean> {
  return modal<boolean>(close => (
    <form method="dialog" onSubmit={e => { e.preventDefault(); close(true); }}>
      <h3>{title}</h3>
      <div class="modal-msg">{message}</div>
      <div class="modal-actions">
        <Btn onClick={() => close(false)}>{t('取消', 'Cancel')}</Btn>
        <button type="submit" class={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} autoFocus>{okLabel}</button>
      </div>
    </form>
  )).then(v => !!v);
}

export interface Field { name: string; label: string; value?: string; placeholder?: string; multiline?: boolean; required?: boolean; type?: 'text' | 'number' }
export function formDialog(title: string, fields: Field[], okLabel = t('保存', 'Save'), note?: ComponentChildren): Promise<Record<string, string> | null> {
  return modal<Record<string, string>>(close => (
    <form onSubmit={e => {
      e.preventDefault();
      close(Object.fromEntries(new FormData(e.currentTarget as HTMLFormElement)) as Record<string, string>);
    }}>
      <h3>{title}</h3>
      {note && <div class="modal-msg">{note}</div>}
      {fields.map((f, i) => (
        <label class="field">
          <span>{f.label}</span>
          {f.multiline
            ? <textarea name={f.name} rows={6} placeholder={f.placeholder} required={f.required} autoFocus={i === 0}>{f.value}</textarea>
            : f.type === 'number'
              ? <input name={f.name} type="number" value={f.value} placeholder={f.placeholder} required={f.required} autoFocus={i === 0} />
              : <input name={f.name} type="text" value={f.value} placeholder={f.placeholder} required={f.required} autoFocus={i === 0} />}
        </label>
      ))}
      <div class="modal-actions">
        <Btn onClick={() => close(null)}>{t('取消', 'Cancel')}</Btn>
        <button type="submit" class="btn btn-primary">{okLabel}</button>
      </div>
    </form>
  ));
}

/* ---------------- Minimal Markdown (for AI output) ---------------- */
function inline(s: string): ComponentChildren[] {
  const out: ComponentChildren[] = [];
  const re = /\[([^\]]+)\]\((https?:[^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`/g;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    if (m[1]) out.push(<a href={m[2]} target="_blank" rel="noreferrer">{m[1]}</a>);
    else if (m[3]) out.push(<strong>{m[3]}</strong>);
    else if (m[4]) out.push(<code>{m[4]}</code>);
    last = re.lastIndex;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const blocks: ComponentChildren[] = [];
  let list: ComponentChildren[] = [];
  const flush = () => {
    if (list.length) blocks.push(<ul>{list}</ul>);
    list = [];
  };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    const li = /^\s*(?:[-*•]|\d+\.)\s+(.*)$/.exec(line);
    if (h) { flush(); blocks.push(<h4>{inline(h[2])}</h4>); }
    else if (li) list.push(<li>{inline(li[1])}</li>);
    else if (!line.trim()) flush();
    else { flush(); blocks.push(<p>{inline(line)}</p>); }
  }
  flush();
  return <div class="md">{blocks}</div>;
}

export function Spinner() {
  return <span class="spinner" aria-label="loading" />;
}

export function Kbd({ children }: { children: ComponentChildren }) {
  return <kbd>{children}</kbd>;
}

/** One-time tip: never shown again once dismissed */
export function Tip({ id, children }: { id: string; children: ComponentChildren }) {
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    import('../../lib/storage').then(store => store.get('settings').then(s => setHidden(s.dismissedTips.includes(id))));
  }, [id]);
  if (hidden) return null;
  const close = async () => {
    setHidden(true);
    const store = await import('../../lib/storage');
    await store.update('settings', s => ({ ...s, dismissedTips: [...new Set([...s.dismissedTips, id])] }));
  };
  return (
    <div class="tip" role="note">
      <Icon name="sparkle" size={14} />
      <div class="grow">{children}</div>
      <button type="button" class="ibtn" title={t('知道了', 'Got it')} aria-label={t('知道了', 'Got it')} onClick={close}><Icon name="x" /></button>
    </div>
  );
}

/* ---------------- Context menu ---------------- */
export interface MenuItem { label: string; icon?: string; danger?: boolean; run: () => void }
let showMenu: ((m: { x: number; y: number; items: MenuItem[] } | null) => void) | null = null;

export function contextMenu(e: MouseEvent, items: MenuItem[]) {
  e.preventDefault();
  e.stopPropagation();
  showMenu?.({ x: e.clientX, y: e.clientY, items });
}

export function MenuHost() {
  const [m, setM] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  useEffect(() => {
    showMenu = setM;
    return () => { showMenu = null; };
  }, []);
  useEffect(() => {
    if (!m) return;
    const el = ref.current;
    const w = el?.offsetWidth || 180, h = el?.offsetHeight || 200;
    setPos({ x: Math.min(m.x, innerWidth - w - 8), y: Math.min(m.y, innerHeight - h - 8) });
    el?.querySelector<HTMLButtonElement>('button')?.focus();
    const close = () => setM(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    addEventListener('mousedown', onDown, true);
    addEventListener('keydown', onKey);
    addEventListener('blur', close);
    addEventListener('scroll', close, true);
    return () => {
      removeEventListener('mousedown', onDown, true);
      removeEventListener('keydown', onKey);
      removeEventListener('blur', close);
      removeEventListener('scroll', close, true);
    };
  }, [m]);
  if (!m) return null;
  return (
    <div ref={ref} class="ctx-menu" role="menu" style={{ left: `${pos.x || m.x}px`, top: `${pos.y || m.y}px` }} onContextMenu={e => e.preventDefault()}>
      {m.items.map(it => (
        <button type="button" role="menuitem" class={it.danger ? 'danger' : ''} onClick={() => { setM(null); it.run(); }}>
          {it.icon && <Icon name={it.icon} size={14} />}{it.label}
        </button>
      ))}
    </div>
  );
}
