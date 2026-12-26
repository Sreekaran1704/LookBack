import type { LoveMoment } from '../lib/couple';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { addBackRequests, gonePeople, myChatsPhone, peopleOnOldPhones, phoneNotes, incomingGifts, outgoingHeard, outgoingProblem, outgoingProgress, outgoingState, subscribePostman, type GiftProblem, type GiftState, type IncomingGift } from '../data/social/postman';
import { sharingRepository, type BlockedPerson, type ChatRow, type GivenPage, type OutboxItem, type Person, type Reaction, type ReceivedLetter } from '../data/sharingRepository';

/** Reads something from the sharing tables, again whenever they change. */
function useShared<T>(read: () => Promise<T>, initial: T): T {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    let live = true;
    const load = () =>
      void read().then(
        (v) => live && setValue(v),
        () => undefined,
      );
    load();
    const unsubscribe = sharingRepository.subscribe(load);
    return () => {
      live = false;
      unsubscribe();
    };
    // `read` is a stable repository method.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return value;
}
const EMPTY: never[] = [];
export const usePeople = (): Person[] => useShared(readPeople, peopleRead ?? EMPTY);
/** As last read, so a page opened straight from a notification has their name in its first frame ("Someone" stood there for most of a second). */
let peopleRead: Person[] | null = null;
const readPeople = () => sharingRepository.people().then((v) => (peopleRead = v));
/** Read while the launch picture stands: your stamp and your partner's are right on Home's first draw, not drawn again as the camera moves. */
export const preloadPeople = () => readPeople();
/** You → Blocked, newest first. */
export const useBlockedPeople = (): BlockedPerson[] => useShared(() => sharingRepository.blockedPeople(), EMPTY);

/** The number on your own stamp: how many friends you have (people who added each other), two digits ("03"). */
export function useFriendNumber(): string {
  return String(usePeople().filter((p) => p.friends).length).padStart(2, '0');
}
export const useAllGivenPages = (): GivenPage[] => useShared(() => sharingRepository.given(), EMPTY);
export const useReceivedLetters = (): ReceivedLetter[] => useShared(() => sharingRepository.letters(), EMPTY);
export const useOutbox = (): OutboxItem[] => useShared(() => sharingRepository.outbox(), EMPTY);
/** Every reaction (yours and your people's), latest per person and thing. */
export const useReactions = (): Reaction[] => useShared(() => sharingRepository.reactions(), EMPTY);
/** Unread messages per person. */
export const useUnreadMessages = (): Map<string, number> => useShared(() => sharingRepository.unreadMessages(), NO_UNREAD);
const NO_UNREAD = new Map<string, number>();
/** Each friend's newest message (the Chat list's order, and its line under their name). */
export const useLatestMessages = (): Map<string, ChatRow> => useShared(() => sharingRepository.latestMessages(), NO_LATEST);
const NO_LATEST = new Map<string, ChatRow>();
/**
 * Each person's thread as last read, so a chat opens with its messages in the very first frame (it slides in whole,
 * nothing pops in after). `warmThreads` fills it ahead, from the Chat page.
 */
const messageCache = new Map<string, ChatRow[]>();
const loveCache = new Map<string, LoveMoment[]>();
const givenCache = new Map<string, GivenPage[]>();
const SHOWN = new Set<ChatRow['kind']>(['text', 'voice', 'song', 'sticker', 'gif', 'image']);
const shownMessages = (rows: ChatRow[]) => rows.filter((m) => SHOWN.has(m.kind));
const readMessages = (personId: string) => sharingRepository.messages(personId).then((v) => {
  const rows = shownMessages(v);
  messageCache.set(personId, rows);
  loveCache.set(personId, v.filter((m) => m.kind === 'couple').map((m) => ({ id: m.id, act: m.body, mine: m.mine, at: m.at })));
  return rows;
});
const readGiven = (personId: string) => sharingRepository.given(personId).then((v) => {
  givenCache.set(personId, v);
  return v;
});
/** Reads these people's threads into the cache (quietly; errors are ignored). */
export function warmThreads(personIds: readonly string[]) {
  for (const id of personIds) {
    if (!messageCache.has(id)) readMessages(id).catch(() => undefined);
    if (!givenCache.has(id)) readGiven(id).catch(() => undefined);
  }
}
/** Whether this person's thread has been read at least once (the chat waits for it before sliding in). */
export function threadLoaded(personId: string): boolean {
  return !!peopleRead && messageCache.has(personId) && givenCache.has(personId);
}
/** The chat with one person, oldest first (reactions in flight aren't shown as messages). */
export function useMessages(personId: string): ChatRow[] {
  const [value, setValue] = useState<ChatRow[]>(() => messageCache.get(personId) ?? EMPTY);
  useEffect(() => {
    let live = true;
    const load = () => void readMessages(personId).then((v) => live && setValue(v), () => undefined);
    load();
    const unsubscribe = sharingRepository.subscribe(load);
    return () => {
      live = false;
      unsubscribe();
    };
  }, [personId]);
  return value;
}
/** What happened between you about Love letters, oldest first, for the conversation to say. Read along with its messages. */
export function useLoveMoments(personId: string): LoveMoment[] {
  const [value, setValue] = useState<LoveMoment[]>(() => loveCache.get(personId) ?? NO_MOMENTS);
  useEffect(() => {
    let live = true;
    const load = () => void readMessages(personId).then(() => live && setValue(loveCache.get(personId) ?? NO_MOMENTS), () => undefined);
    load();
    const unsubscribe = sharingRepository.subscribe(load);
    return () => {
      live = false;
      unsubscribe();
    };
  }, [personId]);
  return value;
}
const NO_MOMENTS: LoveMoment[] = [];
/**
 * Every text message with these people, for the chat search: read only while `on` (the search is open), again when
 * anything changes. Voice messages and songs have no words to find.
 */
export function useAllMessages(personIds: readonly string[], on: boolean): ChatRow[] {
  const [value, setValue] = useState<ChatRow[]>(EMPTY);
  const key = personIds.join(',');
  useEffect(() => {
    if (!on || !key) return undefined;
    let live = true;
    const load = () => void Promise.all(key.split(',').map((id) => readMessages(id).catch(() => EMPTY)))
      .then((all) => live && setValue(all.flat().filter((m) => m.kind === 'text')), () => undefined);
    load();
    const unsubscribe = sharingRepository.subscribe(load);
    return () => {
      live = false;
      unsubscribe();
    };
  }, [key, on]);
  return on ? value : EMPTY;
}
/** The pages you gave one person, newest first, again whenever anything changes. */
export function useGivenPages(personId: string): GivenPage[] {
  const [value, setValue] = useState<GivenPage[]>(() => givenCache.get(personId) ?? EMPTY);
  useEffect(() => {
    let live = true;
    const load = () => void readGiven(personId).then((v) => live && setValue(v), () => undefined);
    load();
    const unsubscribe = sharingRepository.subscribe(load);
    return () => {
      live = false;
      unsubscribe();
    };
  }, [personId]);
  return value;
}
export function useReceivedLetter(id: string): ReceivedLetter | null | undefined {
  const [value, setValue] = useState<ReceivedLetter | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const load = () => void sharingRepository.letter(id).then((v) => live && setValue(v), () => live && setValue(null));
    load();
    const unsubscribe = sharingRepository.subscribe(load);
    return () => {
      live = false;
      unsubscribe();
    };
  }, [id]);
  return value;
}

let snapshot: IncomingGift[] = incomingGifts();
const subscribeIncoming = (onChange: () => void) =>
  subscribePostman(() => {
    snapshot = incomingGifts();
    onChange();
  });
/** Memories people are giving you right now (waiting for your answer, arriving, or just kept). */
export function useIncomingGifts(): IncomingGift[] {
  return useSyncExternalStore(subscribeIncoming, () => snapshot);
}
/** How a gift you're giving is going (null once it's settled and forgotten). */
export function useGiftState(giftId: string | null): GiftState | null {
  return useSyncExternalStore(subscribePostman, () => (giftId ? outgoingState(giftId) : null));
}
/** Account ids of your people whose sharing account no longer exists (they need adding again). */
export function useGonePeople(): ReadonlySet<string> {
  return useSyncExternalStore(subscribePostman, gonePeople);
}
/** People writing from a phone they had left: nothing goes either way there until you say it's them (`itsThem`). */
export function useOldPhones(): ReadonlyMap<string, string> {
  return useSyncExternalStore(subscribePostman, peopleOnOldPhones);
}
/** When a friend moved to a new phone, or null. */
export function useMovedAt(personId: string): string | null {
  return useSyncExternalStore(subscribePostman, () => phoneNotes()[personId]?.at ?? null);
}
/** Where your own chats live: here, here but just taken over from another phone, or on another phone. */
export function useMyChatsPhone() {
  return useSyncExternalStore(subscribePostman, myChatsPhone);
}
/** Why a gift you're giving is stuck (no Wi-Fi, can't reach them, their phone changed), or null. */
export function useGiftProblem(giftId: string | null): GiftProblem | null {
  return useSyncExternalStore(subscribePostman, () => (giftId ? outgoingProblem(giftId) : null));
}
/** How much of a gift you're giving has gone across, 0–1. */
export function useGiftProgress(giftId: string | null): number {
  return useSyncExternalStore(subscribePostman, () => (giftId ? outgoingProgress(giftId) : 0));
}
/** Their phone heard the knock and is asking them (the giver waits for their Accept). */
export function useGiftHeard(giftId: string | null): boolean {
  return useSyncExternalStore(subscribePostman, () => (giftId ? outgoingHeard(giftId) : false));
}

let addBackSnapshot = addBackRequests();
/** The same array as long as the same people are asking, so useSyncExternalStore sees no change. */
function readAddBack() {
  const next = addBackRequests();
  if (next.length !== addBackSnapshot.length || next.some((r, i) => r.id !== addBackSnapshot[i]?.id)) addBackSnapshot = next;
  return addBackSnapshot;
}
/** People who added you but aren't among your people yet ("Asha added you · Add back"). */
export function useAddBackRequests(): ReturnType<typeof addBackRequests> {
  return useSyncExternalStore(subscribePostman, readAddBack);
}
