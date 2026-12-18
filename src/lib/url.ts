const TRACKING_PARAMS = /^(utm_\w+|spm|fbclid|gclid|mc_cid|mc_eid|share_source|share_medium|share_from|scene|srcid|vd_source|ref_src|ref)$/i;

/** Normalize a URL: used for dedupe, matching history, and as feed item ids */
export function normUrl(url: string): string {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return url;
    u.hash = '';
    for (const k of [...u.searchParams.keys()]) if (TRACKING_PARAMS.test(k)) u.searchParams.delete(k);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const path = u.pathname.replace(/\/+$/, '');
    const q = u.searchParams.toString();
    return host + path + (q ? '?' + q : '');
  } catch {
    return url;
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function originPattern(url: string): string | null {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return null;
    return `${u.protocol}//${u.hostname}/*`;
  } catch {
    return null;
  }
}

export const isWebUrl = (url: string) => /^https?:\/\//i.test(url);

/** Allow only http(s) links: drop javascript:, data: etc. from external data (feeds, imported files) */
export const safeUrl = (url: unknown): string | undefined => (typeof url === 'string' && isWebUrl(url) ? url : undefined);

export function faviconUrl(pageUrl: string, size = 32): string {
  return `/_favicon/?pageUrl=${encodeURIComponent(pageUrl)}&size=${size}`;
}

/** Extract owner/repo from a GitHub URL */
export function githubRepo(url: string): string | null {
  const m = /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)(?:[/?#]|$)/i.exec(url);
  if (!m) return null;
  const owner = m[1], repo = m[2].replace(/\.git$/, '');
  const reserved = /^(orgs|topics|trending|settings|marketplace|features|explore|about|pricing|sponsors|collections|login|join|search|notifications|apps|site|security|customer-stories|enterprise|readme|events)$/i;
  if (reserved.test(owner)) return null;
  return `${owner}/${repo}`;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
