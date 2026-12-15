import { getDb } from './db';
import type { EntryDraft } from '../lib/entryDraft';

export type { EntryDraft };

const key = (day: string) => `editor-draft:${day}`;
let queue: Promise<unknown> = Promise.resolve();

/**
 * The draft as last written, per day, for anything showing it live (Home's open diary, `useEntryDraft`): told of every
 * change, a moment after it (typing writes on each key; the diary under the writing page needn't redraw that often).
 */
const known = new Map<string, EntryDraft | null>();
const listeners = new Set<() => void>();
let telling: ReturnType<typeof setTimeout> | null = null;
function changed(day: string, draft: EntryDraft | null) {
  known.set(day, draft);
  if (telling) return;
  telling = setTimeout(() => {
    telling = null;
    listeners.forEach((l) => l());
  }, 250);
}

export function subscribeEntryDraft(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The draft for `day` as last known; undefined until it has been read once (`readEntryDraft` reads it). */
export function knownEntryDraft(day: string): EntryDraft | null | undefined {
  return known.get(day);
}

export async function readEntryDraft(day: string): Promise<EntryDraft | null> {
  await queue;
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key(day));
  let draft: EntryDraft | null = null;
  try {
    draft = row ? JSON.parse(row.value) as EntryDraft : null;
  } catch {
    draft = null;
  }
  if (!known.has(day)) changed(day, draft);
  return draft;
}

export function storeEntryDraft(day: string, draft: EntryDraft) {
  changed(day, draft);
  const operation = queue.then(async () => {
    const db = await getDb();
    await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key(day), JSON.stringify(draft));
  });
  queue = operation.catch(() => undefined);
  return operation;
}

export function clearEntryDraft(day: string) {
  changed(day, null);
  const operation = queue.then(async () => {
    const db = await getDb();
    await db.runAsync('DELETE FROM settings WHERE key = ?', key(day));
  });
  queue = operation.catch(() => undefined);
  return operation;
}
