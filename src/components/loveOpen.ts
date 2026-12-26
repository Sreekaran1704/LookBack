import { useSyncExternalStore } from 'react';
import { settingsRepository } from '../data/settingsRepository';
import { toLocalDate } from '../lib/dates';

/** What opens Love view (saying yes, or the switch), waiting to be done behind the paper of `LoveOpening`. */
let opening: (() => Promise<unknown>) | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((fn) => fn());

/** A tap is being answered: a second one meanwhile does nothing. */
let asking = false;

/**
 * Opens Love view as a place: out of the page you're on, and in through the l of love. `change` runs once nothing can be seen.
 * That plays the first time each day (2026-12-24, the user); after it, the page simply turns to Love view where you are.
 */
export async function openLoveView(change: () => Promise<unknown>): Promise<void> {
  if (opening || asking) return;
  asking = true;
  try {
    const today = toLocalDate();
    if ((await settingsRepository.getLoveOpenedOn().catch(() => null)) === today) {
      await change().catch(() => undefined);
      return;
    }
    opening = change;
    tell();
    await settingsRepository.setLoveOpenedOn(today).catch(() => undefined);
  } finally {
    asking = false;
  }
}
/** Developer panel: plays it again, whatever the day. */
export function replayLoveOpening(change: () => Promise<unknown>): void {
  if (opening) return;
  opening = change;
  tell();
}
export function closeLoveOpening(): void {
  opening = null;
  tell();
}
export const isLoveOpening = () => opening !== null;
/** Runs `then` once it is over (at once if it isn't playing): work nobody can see yet, that would hold up the paper. */
export function afterLoveOpening(then: () => void): void {
  if (!opening) { then(); return; }
  const over = () => {
    if (opening) return;
    listeners.delete(over);
    then();
  };
  listeners.add(over);
}
export function useLoveOpening(): (() => Promise<unknown>) | null {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, () => opening);
}
