import { tellProblem } from './Notice';
import { NOT_SAVED, takeOutWords, tearOutWords } from '../lib/letterWords';
import type { Entry } from '../data';
import { useToday } from '../hooks/useData';
import { useAllGivenPages, usePeople } from '../hooks/useSharing';
import { ConfirmSheet } from './ConfirmSheet';

/** The letter's unhappy moments, the same wherever a letter is written or read (words: `lib/letterWords.ts`). */

/** It didn't save. Nothing is lost: the words stay on the page behind, and the button tries again. */
export function LetterNotSaved({ onRetry, onClose }: { onRetry: () => void; onClose: () => void }) {
  return <ConfirmSheet visible title={NOT_SAVED.title} message={NOT_SAVED.message}
    cancelLabel={NOT_SAVED.cancel} confirmLabel={NOT_SAVED.confirm} confirmIcon="refresh" onCancel={onClose} onConfirm={onRetry} />;
}

/** Asked before a letter is torn out (then `ShredAway` plays). */
export function TearOutSheet({ entry, visible, onConfirm, onCancel }: { entry: Entry; visible: boolean; onConfirm: () => void; onCancel: () => void }) {
  const people = usePeople();
  // Only copies that reached them (or wait sealed in their box); one still on its way stops when the letter goes.
  const had = new Set(useAllGivenPages().filter((g) => g.entryId === entry.id && (g.state === 'kept' || g.state === 'sealed')).map((g) => g.personId));
  const words = tearOutWords(entry, useToday(), people.filter((p) => had.has(p.id)).map((p) => p.name));
  return <ConfirmSheet visible={visible} title={words.title} message={words.message} danger confirmLabel={words.confirm}
    confirmIcon="trash-outline" onConfirm={onConfirm} onCancel={onCancel} />;
}

/** Asked before a photo or a voice note is taken off a letter being written. */
export function TakeOutSheet({ what, stays, sealed, onConfirm, onCancel }: { what: 'voice' | 'photo' | null; stays: { words: boolean; other: boolean }; sealed: boolean; onConfirm: () => void; onCancel: () => void }) {
  const words = takeOutWords(what ?? 'voice', stays, sealed);
  return <ConfirmSheet visible={what !== null} title={words.title} message={words.message} danger confirmLabel={words.confirm}
    confirmIcon={what === 'photo' ? 'image-outline' : 'mic-off-outline'} onConfirm={onConfirm} onCancel={onCancel} />;
}

/** It couldn't be deleted, so it's put back on the page. */
export function letterNotDeleted() {
  tellProblem('notDeleted');
}
