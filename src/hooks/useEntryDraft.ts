import { useEffect, useSyncExternalStore } from 'react';
import { knownEntryDraft, readEntryDraft, subscribeEntryDraft, type EntryDraft } from '../data/entryDraft';

/** Today's unsaved draft (shared by both editors), live: Home's open diary shows it as it is being written. */
export function useEntryDraft(day: string): EntryDraft | null {
  const draft = useSyncExternalStore(subscribeEntryDraft, () => knownEntryDraft(day));
  useEffect(() => {
    if (knownEntryDraft(day) === undefined) void readEntryDraft(day).catch(() => undefined);
  }, [day]);
  return draft ?? null;
}
