import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { charmRepository } from '../data/charmRepository';
import { describe, type Charm } from '../lib/charmCollection';
import { useToday, useAllEntries, useProfile, useShowKeepsakes } from './useData';
import { portraitFor, type Portrait } from '../lib/portrait';
import { isSampleId } from '../lib/sampleIds';
interface Inventory {
  items: Charm[];
  placed: Charm[];
  portrait: Portrait;
  toggle: (key: string) => void;
  error: boolean;
  ready: boolean;
}
const Context = createContext<Inventory>({
  items: [],
  placed: [],
  portrait: portraitFor(null, 'you'),
  toggle: () => {},
  error: false,
  ready: false,
});
export const useCharms = () => useContext(Context);
export function CharmProvider({ children }: { children: ReactNode }) {
  const { collection, error } = useSyncExternalStore(charmRepository.subscribe, charmRepository.snapshot);
  const { data: entries } = useAllEntries();
  const { data: profile } = useProfile();
  const today = useToday();
  const visible = useShowKeepsakes();
  useEffect(() => {
    if (entries)
      void charmRepository.refresh(
        entries.filter((e) => !isSampleId(e.id)).map((e) => e.localDate),
        today,
      );
  }, [entries, today]);
  const items = useMemo(() => collection?.awards.map(describe).sort((a, b) => b.key.localeCompare(a.key)) ?? [], [collection]);
  const value = useMemo(
    () => ({
      items,
      placed: visible ? items.filter((a) => a.equipped) : [],
      portrait: portraitFor(profile?.portrait, profile?.name || 'you'),
      error,
      ready: !!collection,
      toggle: (key: string) => {
        void charmRepository.toggle(key);
      },
    }),
    [items, visible, profile, error, collection],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useHasCharmDay(date: string) {
  return useCharms().items.some((a) => a.key === date.slice(0, 7) && a.days.includes(Number(date.slice(8))));
}
