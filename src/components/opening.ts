import { useSyncExternalStore } from 'react';

/** A moment after the startup is over (Intro): what nobody can see yet (days further back on the strip, the pages behind the bar) is built from then on, not while the camera moves. */
const AFTER_MS = 700;
let settled = false;
const waiting = new Set<() => void>();

export function startupOver() {
  setTimeout(() => {
    settled = true;
    waiting.forEach((tell) => tell());
  }, AFTER_MS);
}
const subscribe = (tell: () => void) => {
  waiting.add(tell);
  return () => { waiting.delete(tell); };
};
export const useSettled = () => useSyncExternalStore(subscribe, () => settled);
