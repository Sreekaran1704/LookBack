import { useSyncExternalStore } from 'react';

/** Pretends you have never used Love letters, to look at how they introduce themselves on You. Nothing about your own is changed or sent, and a restart forgets it. */
export interface LoveFirst { say: string; signedIn: boolean; friends: readonly { id: string; name: string; portrait: string | null }[] }
const STATES: readonly (LoveFirst | null)[] = [
  null,
  { say: 'Pretending: signed out. See You', signedIn: false, friends: [] },
  { say: 'Pretending: no friends yet. See You', signedIn: true, friends: [] },
  { say: 'Pretending: two friends to ask. See You', signedIn: true, friends: [{ id: 'pretend-noor', name: 'Noor', portrait: null }, { id: 'pretend-ivo', name: 'Ivo', portrait: null }] },
];

let at = 0;
const listeners = new Set<() => void>();
export function nextLoveFirst(): string {
  at = (at + 1) % STATES.length;
  listeners.forEach((tell) => tell());
  return STATES[at]?.say ?? 'Love letters are your own again';
}
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => { listeners.delete(tell); };
};
export const useLoveFirst = () => useSyncExternalStore(subscribe, () => STATES[at]!);
