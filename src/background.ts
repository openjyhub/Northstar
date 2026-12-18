import Anthropic from '@anthropic-ai/sdk';
import * as store from './lib/storage';
import { refreshFeeds } from './lib/feeds/engine';
import { normUrl, uid, isWebUrl } from './lib/url';
import { setAnthropicSdk } from './lib/ai';
import { ensureReviewStart, markHandled, newSince, processNew } from './lib/organize';
import { loadLibrary } from './lib/bookmarks';
import { pullSync, pushSync } from './lib/sync';
import { UNINSTALL_SURVEY_URLS } from './lib/config';

// Service workers cannot use dynamic import(); inject the SDK statically here
setAnthropicSdk({ default: Anthropic } as unknown as typeof import('@anthropic-ai/sdk'));

const ORGANIZE = 'organize-new';
let badgeText = '';

/** Toolbar badge: number of new bookmarks waiting to be organized */
async function updateBadge() {
  const lib = await loadLibrary();
  const n = newSince(lib, await store.get('review')).length;
  badgeText = n ? (n > 99 ? '99+' : String(n)) : '';
  await chrome.action.setBadgeBackgroundColor({ color: '#2f6bff' });
  await chrome.action.setBadgeText({ text: badgeText });
}

/** Wait 1 minute after a new bookmark: the user may still be picking a folder in the star bubble, or a bulk import may be running */
function scheduleOrganize() {
  chrome.alarms.create(ORGANIZE, { delayInMinutes: 1 });
}

const ALARM = 'feeds';

async function scheduleAlarm() {
  const s = await store.get('settings');
  await chrome.alarms.clear(ALARM);
  if (s.feedRefreshMin > 0) chrome.alarms.create(ALARM, { periodInMinutes: Math.max(15, s.feedRefreshMin), delayInMinutes: 1 });
}

async function saveToInbox(url: string, title: string, source: 'page' | 'link', tabId?: number) {
  if (!isWebUrl(url)) return;
  const n = normUrl(url);
  await store.update('inbox', list => (list.some(x => normUrl(x.url) === n) ? list : [{ id: uid(), url, title: title || url, addedAt: Date.now(), source }, ...list]));
  if (tabId !== undefined) {
    await chrome.action.setBadgeBackgroundColor({ color: '#16a34a', tabId });
    await chrome.action.setBadgeText({ text: '✓', tabId });
    setTimeout(() => chrome.action.setBadgeText({ text: badgeText, tabId }).catch(() => {}), 2500);
  }
}

/** Open a short survey when the extension is removed: only version and UI language are passed */
function setUninstallSurvey() {
  const lang = chrome.i18n.getUILanguage();
  const url = UNINSTALL_SURVEY_URLS[lang.split('-')[0].toLowerCase()] ?? UNINSTALL_SURVEY_URLS.default;
  if (!url) return;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return;
    u.searchParams.set('v', chrome.runtime.getManifest().version);
    u.searchParams.set('lang', lang);
    chrome.runtime.setUninstallURL(u.toString());
  } catch (e) {
    console.warn('uninstall survey URL rejected', e);
  }
}
setUninstallSurvey();

chrome.runtime.onInstalled.addListener(async () => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'save-page', title: chrome.i18n.getMessage('ctxSavePage'), contexts: ['page'] });
    chrome.contextMenus.create({ id: 'save-link', title: chrome.i18n.getMessage('ctxSaveLink'), contexts: ['link'] });
  });
  await scheduleAlarm();
  await ensureReviewStart();
  await updateBadge();
});

chrome.runtime.onStartup.addListener(async () => {
  await scheduleAlarm();
  await updateBadge();
  scheduleOrganize(); // handle bookmarks added while the browser was closed (e.g. synced from another device)
});

chrome.alarms.onAlarm.addListener(a => {
  if (a.name === ALARM) refreshFeeds().catch(e => console.warn('feed refresh failed', e));
  if (a.name === ORGANIZE) processNew().then(updateBadge).catch(e => console.warn('organize failed', e));
});

/* ---------------- New bookmark listeners ---------------- */
chrome.bookmarks.onCreated.addListener((_id, node) => {
  if (node.url) {
    scheduleOrganize();
    updateBadge();
  }
});
chrome.bookmarks.onRemoved.addListener(() => updateBadge());

// User moved a new bookmark into a real folder → treat as organized (moving back to the root/Temp does not count, so undoing an auto-move is not misread)
chrome.bookmarks.onMoved.addListener(async (id, info) => {
  const [[node], [parent]] = await Promise.all([chrome.bookmarks.get(id), chrome.bookmarks.get(info.parentId)]);
  if (!node?.url) return;
  const [review, settings] = await Promise.all([store.get('review'), store.get('settings')]);
  if (!review.since || (node.dateAdded || 0) <= review.since) return;
  let inboxRe: RegExp;
  try { inboxRe = new RegExp(settings.inboxFolderPattern, 'i'); } catch { inboxRe = /^$/; }
  const unsorted = parent.parentId === '0' || inboxRe.test((parent.title || '').trim());
  if (!unsorted) await markHandled([id]);
  updateBadge();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'save-link' && info.linkUrl) saveToInbox(info.linkUrl, info.selectionText || info.linkUrl, 'link', tab?.id);
  if (info.menuItemId === 'save-page' && tab?.url) saveToInbox(tab.url, tab.title || tab.url, 'page', tab.id);
});

// Toolbar button: save the current page to the inbox in one click
chrome.action.onClicked.addListener(tab => {
  if (tab.url) saveToInbox(tab.url, tab.title || tab.url, 'page', tab.id);
});

chrome.commands.onCommand.addListener(async cmd => {
  if (cmd !== 'save-to-inbox') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.url) saveToInbox(tab.url, tab.title || tab.url, 'page', tab.id);
});

/* ---------------- Cross-device sync (opt-in) ---------------- */
let syncTimer: ReturnType<typeof setTimeout> | undefined;
/** Debounced: chrome.storage.sync allows ~120 writes a minute */
function schedulePush() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => pushSync().catch(e => console.warn('sync push failed', e)), 4000);
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.settings || changes.topics || changes.sources)) schedulePush();
  if (area === 'sync' && Object.keys(changes).some(k => k.startsWith('tm_sync_'))) pullSync().catch(e => console.warn('sync pull failed', e));
});
chrome.runtime.onStartup.addListener(() => { pullSync().catch(() => {}); });

// Reschedule when settings (refresh interval) change
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.review) updateBadge();
  if (area === 'local' && changes.settings) {
    type S = { feedRefreshMin?: number } | undefined;
    const o = (changes.settings.oldValue as S)?.feedRefreshMin, n = (changes.settings.newValue as S)?.feedRefreshMin;
    if (o !== n) scheduleAlarm();
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type === 'organize-new') {
    processNew({ force: true }).then(r => { updateBadge(); reply(r); }, e => reply({ error: String(e) }));
    return true;
  }
  if (msg?.type === 'refresh-feeds') {
    refreshFeeds({ onlyIds: msg.onlyIds }).then(reply, e => reply({ error: String(e) }));
    return true;
  }
  return false;
});
