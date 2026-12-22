import { useEffect, useState, useSyncExternalStore } from 'react';
import { settingsRepository } from '../data/settingsRepository';
import { readCouple } from '../data/social/couple';
import { NO_COUPLE, showsCouple, type Couple } from '../lib/couple';

/** Couple mode on this phone (lib/couple.ts), kept current. */
let snapshot: Couple = NO_COUPLE;
const listeners = new Set<() => void>();
let watching: (() => void) | null = null;

function load() {
  void readCouple().then((c) => {
    if (c === snapshot) return;
    snapshot = c;
    listeners.forEach((l) => l());
  }, () => undefined);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!watching) {
    watching = settingsRepository.subscribeCouple(load);
    load();
  }
  return () => {
    listeners.delete(listener);
  };
}

export function useCouple(): Couple {
  return useSyncExternalStore(subscribe, () => snapshot);
}

/** Couple view on this phone (together, and not switched to the normal view): Home's couple parts and the hearts paper. */
export function useCoupleView(): boolean {
  return useSyncExternalStore(subscribe, () => showsCouple(snapshot));
}

/** The time, again every minute while `on` (a countdown). */
export function useMinuteClock(on: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, [on]);
  return now;
}

/**
 * Whose couple-view partner it is, or null: while couple view is on, the people you can chat with, give a page to or
 * mention are only your partner (the user's call, 2026-12-17). The others are hidden, not gone.
 */
export function useCouplePartnerInView(): string | null {
  const couple = useCouple();
  const view = useCoupleView();
  return view && couple.status === 'together' ? couple.partner : null;
}
