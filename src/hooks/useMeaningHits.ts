import { useEffect, useRef, useState } from 'react';
import type { MeaningSearch } from '../ml/meaningIndex';
import { monthName } from '../lib/yearSpread';

const MONTHS = new Set(Array.from({ length: 12 }, (_, i) => monthName(i + 1).toLowerCase()));
/** A month or a year is a date filter, not a meaning. */
const onlyDates = (query: string) => query.toLowerCase().split(/\s+/).every((w) => MONTHS.has(w) || /^\d{4}$/.test(w));

/**
 * Search by meaning for an open search: the pages (of `allowed`) that mean what `query` means. The model is loaded on
 * the first real query (not when the search opens, so opening it stays smooth) and let go when the search closes.
 * Nothing when it's off, still loading, or the query is only a date.
 */
export function useMeaningHits(query: string, allowed: ReadonlySet<string>): { id: string }[] {
  const session = useRef<Promise<MeaningSearch | null> | null>(null);
  const [found, setFound] = useState<{ query: string; hits: { id: string }[] } | null>(null);
  useEffect(() => () => void session.current?.then((s) => s?.close()), []);
  useEffect(() => {
    if (query.length < 3 || onlyDates(query)) return;
    let live = true;
    session.current ??= import('../ml/meaningIndex').then((m) => m.openMeaningSearch()).catch(() => null);
    void session.current
      .then((s) => s?.find(query, allowed) ?? [])
      .then((hits) => live && setFound({ query, hits }), () => undefined);
    return () => {
      live = false;
    };
  }, [query, allowed]);
  return found?.query === query ? found.hits : [];
}
