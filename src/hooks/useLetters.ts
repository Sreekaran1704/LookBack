import { useMemo, useSyncExternalStore } from 'react';
import type { Entry } from '../data';
import { sharingRepository, type GivenPage, type ReceivedLetter } from '../data/sharingRepository';
import { lettersBetween } from '../lib/loveLetters';
import { useCouplePartnerInView } from './useCouple';
import { useAllEntries } from './useData';

/** What went back and forth, read once and kept, so a page in Love view has it in its first frame. */
let shared: { given: GivenPage[]; letters: ReceivedLetter[] } | undefined;
let watching = false;
const listeners = new Set<() => void>();
function load() {
  void Promise.all([sharingRepository.given(), sharingRepository.letters()]).then(([given, letters]) => {
    shared = { given, letters };
    listeners.forEach((l) => l());
  }, () => undefined);
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!watching) {
    watching = true;
    sharingRepository.subscribe(load);
    load();
  }
  return () => void listeners.delete(listener);
}

/**
 * The letters a page may show: all of yours, or in Love view only the ones between the two of you (`lib/loveLetters.ts`). Every page that
 * lists letters reads them here, never `useAllEntries`. `undefined` until they are read.
 */
export function useShownLetters(): { data: Entry[] | undefined; love: boolean } {
  const { data } = useAllEntries();
  const partner = useCouplePartnerInView();
  const sent = useSyncExternalStore(subscribe, () => shared);
  const between = useMemo(() => (partner && data && sent ? lettersBetween(data, sent.given, sent.letters, partner) : undefined), [partner, data, sent]);
  return { data: partner ? between : data, love: !!partner };
}

/** One year of them. */
export function useShownYear(year: number): { data: Entry[] | undefined; love: boolean } {
  const { data, love } = useShownLetters();
  return { data: useMemo(() => data?.filter((e) => e.localDate.startsWith(`${year}-`)), [data, year]), love };
}
