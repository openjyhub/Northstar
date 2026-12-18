import type { LinkStatus } from './types';

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|.*\.(local|lan|internal|corp|intranet)$|[^.]+$)/i;
// Requesting these with cookies has side effects (sign-out, unsubscribe); skip them
const SIDE_EFFECT = /(log-?out|sign-?out|unsubscribe|opt-?out)/i;
const LOGIN_HINT = /(login|signin|sign-in|sign_in|sso|passport|oauth|authorize|cas\/|account\/)/i;

const compareKey = (url: string) => {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '') + u.search;
  } catch {
    return url;
  }
};
const pathOf = (url: string) => {
  try {
    return new URL(url).pathname.replace(/\/+$/, '') || '/';
  } catch {
    return '/';
  }
};

async function request(url: string, method: 'HEAD' | 'GET', timeout: number) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch(url, { method, redirect: 'follow', signal: ctrl.signal, cache: 'no-store', credentials: 'include' });
    return { status: r.status, url: r.url, redirected: r.redirected };
  } finally {
    clearTimeout(timer);
    ctrl.abort(); // headers only, do not download the body
  }
}

export async function checkUrl(url: string, timeout = 15000): Promise<LinkStatus> {
  const now = Date.now();
  if (!/^https?:/i.test(url)) return { status: 'skip', checkedAt: now };
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return { status: 'dead', note: 'bad-url', checkedAt: now };
  }
  const isPrivate = PRIVATE_HOST.test(host);
  if (SIDE_EFFECT.test(url)) return { status: 'skip', checkedAt: now };

  let r: Awaited<ReturnType<typeof request>> | null = null;
  let timedOut = false;
  // Try HEAD first; many sites return 4xx/5xx for HEAD, so confirm with GET; retry GET once on network errors
  for (const method of ['HEAD', 'GET', 'GET'] as const) {
    try {
      r = await request(url, method, timeout);
      if (method === 'HEAD' && r.status >= 400) continue;
      break;
    } catch (e) {
      r = null;
      timedOut = (e as Error)?.name === 'AbortError';
    }
  }
  if (!r) {
    if (isPrivate) return { status: 'intranet', note: 'unreachable', checkedAt: now };
    return { status: timedOut ? 'uncertain' : 'dead', note: timedOut ? 'timeout' : 'network', checkedAt: now };
  }

  const code = r.status;
  const res: LinkStatus = { status: 'ok', code, checkedAt: now };
  if (r.redirected && r.url && r.url !== url) res.finalUrl = r.url;

  if (code >= 200 && code < 300) {
    if (res.finalUrl) {
      const f = new URL(res.finalUrl);
      if (LOGIN_HINT.test(f.pathname + f.search) && !LOGIN_HINT.test(url)) {
        res.status = 'auth';
        res.note = 'login';
      } else if (pathOf(url) !== '/' && pathOf(res.finalUrl) === '/') {
        res.status = 'dead';
        res.note = 'home';
      } else if (compareKey(url) !== compareKey(res.finalUrl)) {
        res.status = 'redirect';
      } else if (url.startsWith('http://') && res.finalUrl.startsWith('https://')) {
        res.upgrade = true;
      }
    }
  } else if (code === 404 || code === 410) {
    res.status = 'dead';
    res.note = String(code);
  } else if (code === 401 || code === 403 || code === 407) {
    res.status = 'auth';
    res.note = String(code);
  } else {
    res.status = 'uncertain';
    res.note = String(code);
  }
  return res;
}

export interface CheckRun {
  stop(): void;
}

export function runChecks(
  urls: string[],
  opts: { concurrency: number; timeout: number; onResult: (url: string, r: LinkStatus, done: number, total: number) => void; onDone: (stopped: boolean) => void },
): CheckRun {
  let i = 0, done = 0, stopped = false;
  const total = urls.length;
  const worker = async () => {
    while (!stopped && i < total) {
      const url = urls[i++];
      const r = await checkUrl(url, opts.timeout).catch(() => ({ status: 'uncertain', checkedAt: Date.now() }) as LinkStatus);
      done++;
      if (!stopped) opts.onResult(url, r, done, total);
    }
  };
  Promise.all(Array.from({ length: Math.max(1, Math.min(opts.concurrency, total)) }, worker)).then(() => opts.onDone(stopped));
  return { stop: () => { stopped = true; } };
}
