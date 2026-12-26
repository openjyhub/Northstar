import { beforeEach, describe, expect, it, vi } from 'vitest';

const data: Record<string, unknown> = {};
beforeEach(() => {
  for (const k of Object.keys(data)) delete data[k];
  vi.stubGlobal('chrome', { storage: { local: {
    get: async (k: string) => ({ [k]: data[k] }),
    set: async (o: object) => { Object.assign(data, o); },
  } } });
  // Runs callbacks one after another, like Web Locks
  let tail: Promise<unknown> = Promise.resolve();
  vi.stubGlobal('navigator', { locks: { request: (_: string, fn: () => Promise<unknown>) => (tail = tail.then(fn)) } });
});

const { CLEANUPS_BEFORE_ASK, claimAsk, countCleanup, shouldAsk } = await import('../src/lib/rating');
const { get } = await import('../src/lib/storage');

describe('review invitation', () => {
  it('waits for the first cleanup', async () => {
    expect(CLEANUPS_BEFORE_ASK).toBe(1);
    expect(shouldAsk(await get('rating'))).toBe(false);
    expect(await claimAsk()).toBe(false);
    await countCleanup();
    expect(shouldAsk(await get('rating'))).toBe(true);
  });

  it('is shown once, even with two tabs open and more cleanups later', async () => {
    for (let i = 0; i < CLEANUPS_BEFORE_ASK; i++) await countCleanup();
    expect((await Promise.all([claimAsk(), claimAsk()])).filter(Boolean)).toHaveLength(1);
    for (let i = 0; i < 5; i++) await countCleanup();
    expect(await claimAsk()).toBe(false);
    expect(shouldAsk(await get('rating'))).toBe(false);
  });
});
