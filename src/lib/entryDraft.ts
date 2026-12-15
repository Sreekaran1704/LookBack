/**
 * Today's draft, shared by both editors: the full writing page (`/entry`) and Home's open diary (`TodayWriter`).
 * One draft per day holds everything not yet saved (the words, the friends, a new or removed photo, a new or removed
 * voice note) against the version of the saved page it started from (`base`, its `updatedAt`). Each editor opens on it,
 * keeps it as you write, and passes it on whole, so neither can drop what the other added (a review found Home's
 * Expand wiping a draft written on the full page). Pure, tested in __tests__/entryDraft.test.ts.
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

const sameMentions = (a: readonly Mention[], b: readonly Mention[]) =>
  a.length === b.length && a.every((m) => b.some((n) => n.id === m.id));

/**
 * The draft to keep after new words and friends, carrying whatever photo or voice change it already held; null when it
 * holds nothing the saved page doesn't (the draft is cleared then).
 */
export function draftWithWords(current: EntryDraft | null, saved: SavedPage | null, text: string, mentions: Mention[]): EntryDraft | null {
  const live = liveDraft(current, saved);
  const photo = live?.photo ?? { kind: 'keep' };
  const voice = live?.voice ?? { kind: 'keep' };
  const changed = text !== (saved?.text ?? '') || !sameMentions(mentions, saved?.mentions ?? [])
    || photo.kind !== 'keep' || voice.kind !== 'keep';
  return changed ? { base: saved?.updatedAt ?? null, text, mentions, photo, voice } : null;
}

/** Whether the page will have a photo and a voice note once the draft is saved. */
export function attachmentsWith(saved: SavedPage | null, draft: EntryDraft | null): { photo: boolean; voice: boolean } {
  const live = liveDraft(draft, saved);
  const has = (change: PhotoChange | VoiceChange | undefined, now: boolean) =>
    change?.kind === 'set' ? true : change?.kind === 'remove' ? false : now;
  return { photo: has(live?.photo, !!saved?.photoPath), voice: has(live?.voice, !!saved?.voicePath) };
}
