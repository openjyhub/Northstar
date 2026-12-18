import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkUrl, runChecks } from '../src/lib/checker';

type Reply = { status: number; url?: string; redirected?: boolean } | Error;

/** Stub fetch: each call takes the next reply (the last one repeats) */
function stubFetch(...replies: Reply[]) {
  const calls: { url: string; method: string }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, method: String(init.method) });
    const r = replies[Math.min(calls.length - 1, replies.length - 1)];
    if (r instanceof Error) throw r;
    return { status: r.status, url: r.url ?? url, redirected: !!r.redirected };
  }));
  return calls;
}
const abort = () => Object.assign(new Error('aborted'), { name: 'AbortError' });

afterEach(() => vi.unstubAllGlobals());

describe('checkUrl', () => {
  it('reports a working link from a HEAD request', async () => {
    const calls = stubFetch({ status: 200 });
    expect(await checkUrl('https://example.com/a')).toMatchObject({ status: 'ok', code: 200 });
    expect(calls.map(c => c.method)).toEqual(['HEAD']);
  });

  it('confirms with GET when HEAD is rejected', async () => {
    const calls = stubFetch({ status: 405 }, { status: 200 });
    expect((await checkUrl('https://example.com/a')).status).toBe('ok');
    expect(calls.map(c => c.method)).toEqual(['HEAD', 'GET']);
  });

  it('marks 404 and 410 as dead, 401/403 as needing login', async () => {
    stubFetch({ status: 404 });
    expect(await checkUrl('https://example.com/gone')).toMatchObject({ status: 'dead', note: '404' });
    stubFetch({ status: 403 });
    expect((await checkUrl('https://example.com/private')).status).toBe('auth');
  });

  it('classifies redirects', async () => {
    stubFetch({ status: 200, redirected: true, url: 'https://example.com/login?next=/x' });
    expect((await checkUrl('https://example.com/x')).status).toBe('auth');
    stubFetch({ status: 200, redirected: true, url: 'https://example.com/' });
    expect(await checkUrl('https://example.com/old-page')).toMatchObject({ status: 'dead', note: 'home' });
    stubFetch({ status: 200, redirected: true, url: 'https://new.example.com/page' });
    expect(await checkUrl('https://example.com/page')).toMatchObject({ status: 'redirect', finalUrl: 'https://new.example.com/page' });
    stubFetch({ status: 200, redirected: true, url: 'https://example.com/page' });
    expect(await checkUrl('http://example.com/page')).toMatchObject({ status: 'ok', upgrade: true });
  });

  it('handles network failures', async () => {
    stubFetch(abort());
    expect(await checkUrl('https://slow.example.com/')).toMatchObject({ status: 'uncertain', note: 'timeout' });
    stubFetch(new TypeError('Failed to fetch'));
    expect(await checkUrl('https://down.example.com/')).toMatchObject({ status: 'dead', note: 'network' });
    stubFetch(new TypeError('Failed to fetch'));
    expect((await checkUrl('http://192.168.1.10/admin')).status).toBe('intranet');
  });

  it('never requests sign-out links or non-web URLs', async () => {
    const calls = stubFetch({ status: 200 });
    expect((await checkUrl('https://example.com/logout')).status).toBe('skip');
    expect((await checkUrl('chrome://settings')).status).toBe('skip');
    expect(calls).toHaveLength(0);
  });
});

describe('runChecks', () => {
  it('checks every URL and reports progress', async () => {
    stubFetch({ status: 200 });
    const urls = ['https://a.test/', 'https://b.test/', 'https://c.test/'];
    const seen: number[] = [];
    await new Promise<void>(done => runChecks(urls, {
      concurrency: 2, timeout: 1000,
      onResult: (_u, _r, d) => seen.push(d),
      onDone: stopped => { expect(stopped).toBe(false); done(); },
    }));
    expect(seen).toEqual([1, 2, 3]);
  });
});
