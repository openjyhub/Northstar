// One quiet, one-time invitation to review Northstar, after it has proved useful.
// The counter stays on this device; nothing is sent anywhere.
import { get, update } from './storage';
import type { RatingState } from './types';

/** Bulk cleanups in the health check before asking */
export const CLEANUPS_BEFORE_ASK = 1;

export const shouldAsk = (r: RatingState) => !r.asked && r.cleanups >= CLEANUPS_BEFORE_ASK;

export async function countCleanup(): Promise<void> {
  if ((await get('rating')).asked) return;
  await update('rating', r => ({ ...r, cleanups: r.cleanups + 1 }));
}

/** Claim the single showing. False if another tab already took it. */
export async function claimAsk(): Promise<boolean> {
  let won = false;
  await update('rating', r => {
    won = shouldAsk(r);
    return won ? { ...r, asked: true } : r;
  });
  return won;
}
