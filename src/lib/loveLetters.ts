import type { Entry } from '../data/types';

/**
 * What Love view shows wherever letters are kept (Flashback, a year, its days, search): only what the two of you wrote to each other
 * (2026-12-23, the user). Yours are the ones you gave your partner; theirs are the ones that came. Everything else is hidden, not gone. Pure.
 */
interface Given { entryId: string; personId: string; state: string }
interface Received {
  id: string; senderId: string; senderName: string; memoryDate: string; body: string; receivedAt: string;
  photoPath: string | null; voicePath: string | null; voiceTitle: string | null; voiceMs: number | null;
}

/** Their letter as a page, so it lies in the same pile and calendar as yours; `from` says whose it is. */
function asPage(l: Received): Entry {
  return {
    id: l.id, from: l.senderName, localDate: l.memoryDate, text: l.body, photoPath: l.photoPath,
    createdAt: l.receivedAt, updatedAt: l.receivedAt, objectType: null, tapePattern: null, sticker: null, stickerColor: null, tapeColor: null,
    voicePath: l.voicePath, voiceWave: null, voiceMs: l.voiceMs, voiceTitle: l.voiceTitle, reply: null, repliedAt: null,
  };
}

/** The two of you's letters, newest day first; on a day you both wrote, theirs before yours. */
export function lettersBetween(entries: readonly Entry[], given: readonly Given[], received: readonly Received[], partner: string): Entry[] {
  // One that came back or was turned away never reached them, so it isn't between you.
  const sent = new Set(given.filter((g) => g.personId === partner && g.state !== 'returned' && g.state !== 'declined').map((g) => g.entryId));
  return [...received.filter((l) => l.senderId === partner).map(asPage), ...entries.filter((e) => sent.has(e.id))]
    .sort((a, b) => b.localDate.localeCompare(a.localDate));
}

/** Where a page opens: yours as a memory, theirs as their letter. */
export const pageRoute = (page: Pick<Entry, 'id' | 'from'>) => (page.from ? '/letter/[id]' as const : '/memory/[id]' as const);
