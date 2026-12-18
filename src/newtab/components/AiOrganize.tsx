import { useState } from 'preact/hooks';
import type { Bookmark, Library } from '../../lib/types';
import { classifyBookmarks, isConfigured, type ClassifyResult } from '../../lib/ai';
import { folderPathList, resolveFolderPath } from '../../lib/organize';
import * as store from '../../lib/storage';
import { fmt, t } from '../../i18n';
import { Btn, Favicon, Spinner, modal, toast } from './ui';
import { aiErrorText } from '../views/Radar';

export { resolveFolderPath } from '../../lib/organize';
export const folderPaths = folderPathList;

export async function aiOrganize(lib: Library, items: Bookmark[]) {
  const s = await store.get('settings');
  if (!isConfigured(s)) {
    toast(t('请先在设置中配置 AI', 'Configure AI in Settings first'), { kind: 'error' });
    location.hash = '/settings/ai';
    return;
  }
  await modal<boolean>(close => <OrganizePanel lib={lib} items={items.slice(0, 200)} close={close} />);
}

function OrganizePanel({ lib, items, close }: { lib: Library; items: Bookmark[]; close: (v: boolean | null) => void }) {
  const [res, setRes] = useState<ClassifyResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [accept, setAccept] = useState<Set<string>>(new Set());

  const run = async () => {
    setBusy(true);
    const out: ClassifyResult[] = [];
    try {
      const paths = folderPaths(lib);
      for (let i = 0; i < items.length; i += 40) {
        const chunk = items.slice(i, i + 40);
        out.push(...(await classifyBookmarks(chunk.map(b => ({ id: b.id, title: b.title, url: b.url })), paths)));
        setProgress(Math.min(items.length, i + 40));
      }
      const current = new Map(items.map(b => [b.id, b.pathArr.join('/')]));
      const useful = out.filter(r => current.get(r.id) !== r.folder);
      setRes(useful);
      setAccept(new Set(useful.map(r => r.id)));
    } catch (e) {
      toast(aiErrorText(e), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    if (!res) return;
    setBusy(true);
    const cache = new Map<string, string>();
    let n = 0;
    for (const r of res) {
      if (!accept.has(r.id)) continue;
      let pid = cache.get(r.folder);
      if (!pid) {
        pid = await resolveFolderPath(lib, r.folder);
        cache.set(r.folder, pid);
      }
      await chrome.bookmarks.move(r.id, { parentId: pid }).catch(() => {});
      n++;
    }
    toast(fmt(t('已移动 {n} 个书签', 'Moved {n} bookmark(s)'), { n }));
    close(true);
  };

  const byId = new Map(items.map(b => [b.id, b]));
  return (
    <div class="organize">
      <h3>✨ {t('AI 整理建议', 'AI organize')}</h3>
      {!res && (
        <>
          <p class="modal-msg">{fmt(t('AI 会为这 {n} 个书签在你现有的文件夹中挑选最合适的位置，你确认后才会移动。', 'AI will suggest the best existing folder for these {n} bookmarks. Nothing moves until you confirm.'), { n: items.length })}</p>
          <p class="muted small">{t('发送给 AI 的内容：书签标题、URL、你的文件夹名称。', 'Sent to AI: bookmark titles, URLs and your folder names.')}</p>
          <div class="modal-actions">
            <Btn onClick={() => close(null)}>{t('取消', 'Cancel')}</Btn>
            <Btn variant="primary" onClick={run} disabled={busy}>{busy ? <><Spinner /> {progress}/{items.length}</> : t('开始分析', 'Analyze')}</Btn>
          </div>
        </>
      )}
      {res && (
        <>
          <div class="org-list">
            {res.length === 0 && <p class="muted">{t('当前位置都很合适，无需移动。', 'Everything is already in a good place.')}</p>}
            {res.map(r => {
              const b = byId.get(r.id);
              if (!b) return null;
              return (
                <label class="org-row">
                  <input type="checkbox" checked={accept.has(r.id)} onChange={() => setAccept(s => { const n = new Set(s); n.has(r.id) ? n.delete(r.id) : n.add(r.id); return n; })} />
                  <Favicon url={b.url} />
                  <div class="row-main">
                    <div class="row-title">{b.title}</div>
                    <div class="row-meta"><span class="muted">{b.pathArr.slice(1).join(' / ')}</span> → <b>{r.folder}</b> <span class="muted">· {r.reason}</span></div>
                  </div>
                </label>
              );
            })}
          </div>
          <div class="modal-actions">
            <Btn onClick={() => close(null)}>{t('关闭', 'Close')}</Btn>
            {res.length > 0 && <Btn variant="primary" onClick={apply} disabled={busy || !accept.size}>{fmt(t('移动 {n} 项', 'Move {n}'), { n: accept.size })}</Btn>}
          </div>
        </>
      )}
    </div>
  );
}
