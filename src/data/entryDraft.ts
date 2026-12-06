import { getDb } from './db';
import type { PhotoChange, VoiceChange } from './types';
import type { Mention } from '../lib/mentions';

interface EntryDraft {
  base: string | null;
  text: string;
  photo: PhotoChange;
  voice: VoiceChange;
  mentions: Mention[];
}

const key = (day: string) => `editor-draft:${day}`;
let queue: Promise<unknown> = Promise.resolve();

export async function readEntryDraft(day: string): Promise<EntryDraft | null> {
  await queue;
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key(day));
  try {
    return row ? JSON.parse(row.value) as EntryDraft : null;
  } catch {
    return null;
  }
}

export function storeEntryDraft(day: string, draft: EntryDraft) {
  const operation = queue.then(async () => {
    const db = await getDb();
    await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key(day), JSON.stringify(draft));
  });
  queue = operation.catch(() => undefined);
  return operation;
}

export function clearEntryDraft(day: string) {
  const operation = queue.then(async () => {
    const db = await getDb();
    await db.runAsync('DELETE FROM settings WHERE key = ?', key(day));
  });
  queue = operation.catch(() => undefined);
  return operation;
}
