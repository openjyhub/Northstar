// UI strings are written inline as t(zh, en). Simplified Chinese and English are built in;
// every other locale is a JSON dictionary in public/i18n/<locale>.json keyed by the English text.
// Run `npm run i18n:extract` after adding strings and `npm run i18n:check` to list missing translations.

/** Base language used for the inline strings */
export type Lang = 'zh' | 'en';

export const LOCALES = [
  { code: 'en', name: 'English' },
  { code: 'zh-CN', name: '简体中文' },
  { code: 'zh-TW', name: '繁體中文' },
  { code: 'ja', name: '日本語' },
  { code: 'ko', name: '한국어' },
  { code: 'es', name: 'Español' },
  { code: 'pt-BR', name: 'Português (Brasil)' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
] as const;
export type Locale = (typeof LOCALES)[number]['code'];
export type LangPref = 'auto' | Locale | 'zh';

let lang: Lang = 'en';
let locale: Locale = 'en';
let dict: Record<string, string> | null = null;

/** Map a browser language tag to a supported locale */
export function resolveLocale(tag: string): Locale {
  const x = tag.toLowerCase();
  if (x.startsWith('zh')) return /tw|hk|mo|hant/.test(x) ? 'zh-TW' : 'zh-CN';
  if (x.startsWith('pt')) return 'pt-BR';
  const base = x.split('-')[0];
  return (LOCALES.find(l => l.code === base)?.code ?? 'en') as Locale;
}

/** Locale for a stored preference, without loading anything */
export function localeOf(pref: LangPref | string): Locale {
  if (pref === 'zh') return 'zh-CN';
  return pref === 'auto' ? resolveLocale(chrome.i18n.getUILanguage()) : resolveLocale(pref);
}

export async function setLang(pref: LangPref) {
  locale = localeOf(pref);
  lang = locale === 'zh-CN' ? 'zh' : 'en';
  dict = null;
  if (lang === 'en' && locale !== 'en') {
    try {
      const r = await fetch(`/i18n/${locale}.json`);
      if (r.ok) dict = await r.json();
    } catch {
      dict = null;
    }
  }
  if (typeof document !== 'undefined') document.documentElement.lang = locale;
}

/** 'zh' only for Simplified Chinese; every other locale renders from the English strings */
export const getLang = () => lang;
export const getLocale = () => locale;
/** Reads Chinese comfortably (Simplified or Traditional): used for content defaults such as Chinese sources */
export const readsChinese = () => locale.startsWith('zh');

export const t = (zh: string, en: string) => (lang === 'zh' ? zh : (dict?.[en] ?? en));
/** Same as t() for { zh, en } label objects */
export const L = (x: { zh: string; en: string }) => t(x.zh, x.en);

/** Replace placeholders such as {n} */
export function fmt(s: string, vars: Record<string, string | number>) {
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

export function relTime(ts: number): string {
  if (!ts) return '';
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'narrow' });
  const secs = (ts - Date.now()) / 1000;
  const h = secs / 3600, d = secs / 86400;
  if (h > -1) return t('刚刚', 'just now');
  if (h > -24) return rtf.format(Math.round(h), 'hour');
  if (d > -30) return rtf.format(Math.round(d), 'day');
  if (d > -365) return rtf.format(Math.round(d / 30), 'month');
  return rtf.format(Math.round(d / 365), 'year');
}

export function fmtDate(ts: number): string {
  if (!ts) return '';
  return new Date(ts).toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
}

/** Language name for AI output instructions */
export function languageName(loc: Locale = locale): string {
  return ({ en: 'English', 'zh-CN': 'Simplified Chinese', 'zh-TW': 'Traditional Chinese', ja: 'Japanese', ko: 'Korean', es: 'Spanish', 'pt-BR': 'Brazilian Portuguese', de: 'German', fr: 'French' } as Record<Locale, string>)[loc];
}
