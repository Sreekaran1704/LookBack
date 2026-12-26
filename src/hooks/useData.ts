import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { entriesRepository, settingsRepository, type Entry, type Profile, type ReminderSettings } from '../data';
import { toLocalDate } from '../lib/dates';

/** Runs `load` now and whenever `subscribe` reports a change. */
function useLiveQuery<T>(
  load: () => Promise<T>,
  subscribe: (listener: () => void) => () => void,
  /** What was loaded last time, so a screen opening again draws in its first frame. */
  initial?: T,
): { data: T | undefined; error: unknown; reload: () => void } {
  const [data, setData] = useState<T | undefined>(initial);
  const [error, setError] = useState<unknown>();

  const reload = useCallback(() => {
    load().then(
      (value) => {
        setData(value);
        setError(undefined);
      },
      (e: unknown) => setError(e),
    );
  }, [load]);

  useEffect(() => {
    reload();
    return subscribe(reload);
  }, [reload, subscribe]);

  return { data, error, reload };
}

/*
 * Every entry, kept in memory and shared by all screens. It is loaded once (during the intro, see
 * preloadEntries) and refreshed whenever the repository reports a change, so opening a screen shows
 * its memories in the first frame instead of waiting on SQLite.
 */
let entriesSnapshot: Entry[] | undefined;
let loadSeq = 0;
let inflight: Promise<Entry[]> | null = null;
let wired = false;
const entryListeners = new Set<() => void>();

function refreshEntries(): Promise<Entry[]> {
  const seq = ++loadSeq;
  const load = entriesRepository.getAll().then((entries) => {
    // A slower, older load must not overwrite a newer one.
    if (seq === loadSeq) {
      entriesSnapshot = entries;
      entryListeners.forEach((listener) => listener());
    }
    return entries;
  });
  inflight = load;
  load.then(
    () => {
      if (inflight === load) inflight = null;
    },
    (error: unknown) => {
      if (inflight === load) inflight = null;
      console.warn('[entries] load failed', error);
    },
  );
  return load;
}

function ensureEntries(): Promise<Entry[]> {
  if (!wired) {
    wired = true;
    entriesRepository.subscribe(() => {
      refreshEntries();
    });
  }
  if (entriesSnapshot) return Promise.resolve(entriesSnapshot);
  return inflight ?? refreshEntries();
}

/** Starts loading every entry into memory. Await it before showing the first screen. */
export function preloadEntries(): Promise<Entry[]> {
  return ensureEntries();
}

function subscribeEntries(listener: () => void): () => void {
  entryListeners.add(listener);
  ensureEntries().catch(() => undefined);
  return () => {
    entryListeners.delete(listener);
  };
}

const getEntriesSnapshot = () => entriesSnapshot;

/** All entries, newest first. `undefined` only until the first load finishes. */
export function useAllEntries(): { data: Entry[] | undefined } {
  return { data: useSyncExternalStore(subscribeEntries, getEntriesSnapshot) };
}

/** One year's entries, newest first, from the shared in-memory list. */
export function useYearEntries(year: number): { data: Entry[] | undefined } {
  const { data } = useAllEntries();
  return { data: useMemo(() => data?.filter((e) => e.localDate.startsWith(`${year}-`)), [data, year]) };
}

/** One entry: `undefined` while loading, `null` if it doesn't exist. */
export function useEntry(id: string): { data: Entry | null | undefined } {
  const { data } = useAllEntries();
  return { data: useMemo(() => (data ? (data.find((e) => e.id === id) ?? null) : undefined), [data, id]) };
}

export function useReminderSettings() {
  return useLiveQuery<ReminderSettings>(settingsRepository.getReminder, settingsRepository.subscribe);
}

export function useWritingReminderSettings() {
  return useLiveQuery(settingsRepository.getWritingReminder, settingsRepository.subscribeWritingReminder);
}

/**
 * Whether finished keepsakes are on display (the shelves, the diaries' spines, your portrait). Kept in memory and read
 * during the splash (`preloadShowKeepsakes`), so the shelves are right in the first frame.
 */
let showKeepsakes = true;
let showKeepsakesWired = false;
const showKeepsakesListeners = new Set<() => void>();

export async function preloadShowKeepsakes(): Promise<boolean> {
  if (!showKeepsakesWired) {
    showKeepsakesWired = true;
    settingsRepository.subscribe(() => void preloadShowKeepsakes().catch(() => undefined));
  }
  const next = await settingsRepository.getShowKeepsakes();
  if (next !== showKeepsakes) {
    showKeepsakes = next;
    showKeepsakesListeners.forEach((listener) => listener());
  }
  return next;
}

function subscribeShowKeepsakes(listener: () => void) {
  showKeepsakesListeners.add(listener);
  return () => {
    showKeepsakesListeners.delete(listener);
  };
}

export function useShowKeepsakes(): boolean {
  return useSyncExternalStore(subscribeShowKeepsakes, () => showKeepsakes);
}

/** What the bunny calls you. */
/** Your profile as last read: pages that open on it (the portrait page) have it in their first frame. */
let profileSnapshot: Profile | undefined;
/** Also read while the launch picture stands: your own character and name are in Home's first draw. */
export function loadProfile(): Promise<Profile> {
  return settingsRepository.getProfile().then((profile) => (profileSnapshot = profile));
}

export function useProfile() {
  return useLiveQuery<Profile>(loadProfile, settingsRepository.subscribe, profileSnapshot);
}

/** Today's local date; updates when the app comes back to the foreground on a new day. */
export function useToday(): string {
  const [today, setToday] = useState(toLocalDate);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setToday(toLocalDate());
    });
    return () => sub.remove();
  }, []);
  return today;
}
