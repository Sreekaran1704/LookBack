/**
 * Today's draft: what the writing page (`/entry`) holds that isn't saved yet, shown live on Home's open diary (`TodaySpread`).
 * One draft per day holds it all (the words, the friends, a new or removed photo, a new or removed voice note)
 * against the version of the saved page it started from (`base`, its `updatedAt`). Pure, tested in __tests__/entryDraft.test.ts.
 */
import type { PhotoChange, VoiceChange } from '../data/types';
import type { Mention } from './mentions';

export interface EntryDraft {
  base: string | null;
  text: string;
  photo: PhotoChange;
  voice: VoiceChange;
  mentions: Mention[];
}

/** The saved page a draft is measured against (null when nothing is saved today). */
export interface SavedPage {
  text: string;
  updatedAt: string;
  mentions?: Mention[];
  photoPath?: string | null;
  voicePath?: string | null;
}

/** The draft, if it was made on the page as it is now saved (a page saved since makes it stale). */
export function liveDraft(draft: EntryDraft | null, saved: SavedPage | null): EntryDraft | null {
  return draft && draft.base === (saved?.updatedAt ?? null) ? draft : null;
}
