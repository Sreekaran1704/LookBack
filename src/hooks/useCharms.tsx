import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Entry } from '../data';
import { charmRepository } from '../data/charmRepository';
import { toLocalDate } from '../lib/dates';
import { describe, type Charm, type Spot } from '../lib/charmCollection';
import { useToday, useAllEntries, useProfile, useShowKeepsakes } from './useData';
import { portraitFor, type Portrait } from '../lib/portrait';
import { isSampleId } from '../lib/sampleIds';
interface Inventory {
  items: Charm[];
  placed: Charm[];
  portrait: Portrait;
  toggle: (key: string) => void;
  /** Shelf charms put somewhere by hand, by month. */
  place: (spots: Record<string, Spot>) => void;
  error: boolean;
  ready: boolean;
}
const Context = createContext<Inventory>({
  items: [],
  placed: [],
  portrait: portraitFor(null, 'you'),
  toggle: () => {},
  place: () => {},
  error: false,
  ready: false,
});
export const useCharms = () => useContext(Context);

/** Developer panel: whole sets of finished charms put in their places to look at, never saved. Each call shows the next set, then none. */
const SETS = [[0, 1, 2, 6, 7, 9, 13, 14, 19, 20], [3, 4, 5, 8, 10, 11, 12, 15, 16, 18, 21], [2, 6, 7, 8, 9, 10, 11, 17, 22, 23]];
let trying = -1;
const watchers = new Set<() => void>();
export function tryCharms(): string {
  trying = trying + 1 < SETS.length ? trying + 1 : -1;
  watchers.forEach((tell) => tell());
  return trying < 0 ? 'Your own charms are back' : `Charm set ${trying + 1} of ${SETS.length} is in place`;
}
const watchTrying = (tell: () => void) => { watchers.add(tell); return () => { watchers.delete(tell); }; };
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const setOf = (n: number) => SETS[n]?.map((design, i) => describe({ key: `2025-${String((i % 12) + 1).padStart(2, '0')}`, design, edition: (design + n) % 5, days: DAYS, equipped: true }));
const written = (entries: readonly Entry[]) => entries.filter((e) => !isSampleId(e.id)).map((e) => e.localDate);
/** Read while the launch picture stands: this month's charm is on Home's first draw, not a second heavy one after it. */
export const preloadCharms = (entries: readonly Entry[]) => charmRepository.refresh(written(entries), toLocalDate(new Date()));
export function CharmProvider({ children }: { children: ReactNode }) {
  const { collection, error } = useSyncExternalStore(charmRepository.subscribe, charmRepository.snapshot);
  const { data: entries } = useAllEntries();
  const { data: profile } = useProfile();
  const today = useToday();
  const visible = useShowKeepsakes();
  useEffect(() => {
    if (entries)
      void charmRepository.refresh(written(entries), today);
  }, [entries, today]);
  const shown = useSyncExternalStore(watchTrying, () => trying);
  // Pretend charms can be moved too, but nothing about them is kept.
  const [trySpots, setTrySpots] = useState<Record<string, Spot>>({});
  const tried = useMemo(() => setOf(shown)?.map((a) => (trySpots[`${shown}-${a.key}`] ? { ...a, spot: trySpots[`${shown}-${a.key}`] } : a)), [shown, trySpots]);
  const items = useMemo(() => collection?.awards.map(describe).sort((a, b) => b.key.localeCompare(a.key)) ?? [], [collection]);
  const value = useMemo(
    () => ({
      items,
      placed: tried ?? (visible ? items.filter((a) => a.equipped) : []),
      portrait: portraitFor(profile?.portrait, profile?.name || 'you'),
      error,
      ready: !!collection,
      toggle: (key: string) => {
        void charmRepository.toggle(key);
      },
      place: (spots: Record<string, Spot>) => {
        if (shown < 0) void charmRepository.place(spots);
        else setTrySpots((was) => ({ ...was, ...Object.fromEntries(Object.entries(spots).map(([key, spot]) => [`${shown}-${key}`, spot])) }));
      },
    }),
    [items, tried, shown, visible, profile, error, collection],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useHasCharmDay(date: string) {
  return useCharms().items.some((a) => a.key === date.slice(0, 7) && a.days.includes(Number(date.slice(8))));
}
