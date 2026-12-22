import { AppState } from 'react-native';
import {
  accept, ask, canMiss, cancelAsk, comeBack, coupleNotice, decline, end, endsAt, askExpires, hear, mergeCouple, settle, NO_COUPLE,
  type Couple, type CoupleAct, type CoupleStep, type CoupleView,
} from '../../lib/couple';
import { toLocalDate } from '../../lib/dates';
import { isSampleId } from '../../lib/sampleIds';
import { notifyCouple } from '../../notifications/live';
import { backupRepository } from '../backupRepository';
import { entriesRepository } from '../entriesRepository';
import { settingsRepository } from '../settingsRepository';
import { sharingRepository } from '../sharingRepository';
import { giveMemory, sendChat } from './postman';

/**
 * Couple mode on this phone (rules in lib/couple.ts): keeps the record, sends and hears the signals (a hidden chat
 * message, so they're sealed, retried and left in the mailbox like any message), tells you what happened, gives your
 * partner each day's page, and when it ends deletes what the two of you shared (`purgeHistory`, every item remembered
 * as removed; then an owed backup clears Drive at once) and takes them off your pages' "with …".
 */

let cached: Couple | null = null;
/** One change at a time: a signal can arrive while you're pressing a button. */
let queue: Promise<unknown> = Promise.resolve();

export function readCouple(): Promise<Couple> {
  if (cached) return Promise.resolve(cached);
  return settingsRepository.getCouple().then((c) => (cached = c));
}
settingsRepository.subscribeCouple(() => {
  cached = null;
});

function serial<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => undefined);
  return run;
}

async function save(next: Couple): Promise<void> {
  // Kept in a local: writing it fires our own listener, which clears `cached`.
  const saved = { ...next, updatedAt: new Date().toISOString() };
  cached = saved;
  await settingsRepository.setCouple(saved);
  armClock(saved);
}

/** Applies a step: saves it, sends what it says, and finishes an end. */
async function apply(step: CoupleStep | null): Promise<void> {
  if (!step) return;
  await save(step.next);
  if (step.send) await sendChat(step.send.to, { kind: 'couple', act: step.send.act }).catch(() => undefined);
  if (step.ended) await finish(step.ended.partner, step.ended.at);
}

/** Everything the two of you shared up to `at` goes, on this phone and (at the next backup) in your Drive. */
async function finish(partner: string, at: string): Promise<void> {
  // Everything up to the end, each item remembered as removed so no Drive copy brings it back. (Not counted as
  // removing each other: you stay friends, and a later removal by one of you alone deletes nothing.)
  await sharingRepository.purgeHistory(partner, at);
  await entriesRepository.dropMention(partner);
  // Your Drive too, straight away (not at the next daily backup); retried each time LookBack opens until it's done.
  backupRepository.syncUrgently();
}

async function notice(kind: NonNullable<CoupleStep['notice']>, from: string): Promise<void> {
  const person = await sharingRepository.person(from);
  const name = person?.name ?? 'Someone';
  const { title, body } = coupleNotice(kind, name);
  const url = kind === 'ask' ? 'yearbook:///shared' : kind === 'miss' ? `yearbook:///person/${encodeURIComponent(from)}` : 'yearbook:///';
  await notifyCouple({ personId: from, name, portrait: person?.portrait ?? null, title, text: body, url }).catch(() => undefined);
}

// ---- what you do

/** Couple mode → you pick a friend. */
export function askToBeCouple(personId: string): Promise<void> {
  return serial(async () => {
    for (const step of ask(await readCouple(), personId, new Date())) await apply(step);
  });
}

export function cancelCoupleAsk(): Promise<void> {
  return serial(async () => apply(cancelAsk(await readCouple())));
}

/** Activate, on their request in Chat. */
export function acceptCouple(from: string): Promise<void> {
  return serial(async () => apply(accept(await readCouple(), from, new Date())));
}

/** Not now. */
export function declineCouple(from: string): Promise<void> {
  return serial(async () => apply(decline(await readCouple(), from)));
}

/** End couple mode (they're told; it ends in 3 days unless you come back, or now if they ended it too). */
export function endCouple(): Promise<void> {
  return serial(async () => apply(end(await readCouple(), new Date())));
}

export function comeBackToCouple(): Promise<void> {
  return serial(async () => apply(comeBack(await readCouple())));
}

/**
 * You're removing or blocking this person: couple mode with them ends (they're told, and the usual 3 days start; this
 * runs before they're gone so the message can still reach them), and a request between you is taken back or answered.
 */
export function leaveCoupleWith(personId: string): Promise<void> {
  const id = personId.toLowerCase();
  return serial(async () => {
    const c = await readCouple();
    if (c.partner === id && c.status === 'together' && c.ending?.by !== 'me') await apply(end(c, new Date()));
    else if (c.partner === id && c.status === 'asking') await apply(cancelAsk(c));
    if ((await readCouple()).asks.some((a) => a.from === id)) await apply(decline(await readCouple(), id));
  });
}

/** Couple view or the normal one, on your own screen only (your partner isn't told). */
export function setCoupleView(view: CoupleView): Promise<void> {
  return serial(async () => save({ ...(await readCouple()), view }));
}

/** The note that they're already in couple mode has been read. */
export function clearCoupleTaken(): Promise<void> {
  return serial(async () => {
    const c = await readCouple();
    if (c.taken) await save({ ...c, taken: null });
  });
}

/** Miss you: their phone says "… is missing you". Returns false if it's too soon since the last one. */
export function missYou(): Promise<boolean> {
  return serial(async () => {
    const c = await readCouple();
    if (c.status !== 'together' || !c.partner) return false;
    const now = new Date();
    if (!canMiss(c, now)) return false;
    await save({ ...c, lastMiss: now.toISOString() });
    await sendChat(c.partner, { kind: 'couple', act: 'miss' });
    return true;
  });
}

/** Keeps today's page just for you (not given to your partner), or lets it go to them again. */
export function setPageJustForMe(day: string, justForMe: boolean): Promise<void> {
  return serial(async () => {
    const c = await readCouple();
    const days = c.privateDays.filter((d) => d !== day);
    await save({ ...c, privateDays: justForMe ? [...days, day] : days });
    if (!justForMe) void givePartnerToday();
  });
}

// ---- what you hear, and time passing

/** A signal from their phone (postman's keepChat). */
export function heardCouple(from: string, act: CoupleAct, at: string): Promise<void> {
  return serial(async () => {
    const step = hear(await readCouple(), from, act, at, new Date());
    await apply(step);
    if (step?.notice) await notice(step.notice, from);
    if (step?.notice === 'yes') void givePartnerToday();
  });
}

/** Requests that ran out go, and an end that's due happens. On start, back in front, and by a clock while open. */
export function settleCouple(): Promise<void> {
  return serial(async () => apply(settle(await readCouple(), new Date())));
}

let clock: ReturnType<typeof setTimeout> | null = null;
function armClock(c: Couple) {
  if (clock) clearTimeout(clock);
  clock = null;
  const times = [
    ...(c.status === 'together' && c.ending ? [endsAt(c.ending)] : []),
    ...(c.status === 'asking' && c.since ? [askExpires(c.since)] : []),
    ...c.asks.map((a) => askExpires(a.at)),
  ].map((t) => new Date(t).getTime());
  if (!times.length || AppState.currentState !== 'active') return;
  const wait = Math.min(Math.max(Math.min(...times) - Date.now() + 500, 1000), 2 ** 30);
  clock = setTimeout(() => void settleCouple(), wait);
}

// ---- your page goes to your partner

/** The last page given to the partner, as `date|updatedAt`, so an unchanged page isn't sent twice. */
let lastGiven: string | null = null;
let giveTimer: ReturnType<typeof setTimeout> | null = null;

/** Gives today's page to your partner (unless it's just for you), once per version of it. */
export async function givePartnerToday(): Promise<void> {
  const c = await readCouple();
  if (c.status !== 'together' || !c.partner) return;
  const today = toLocalDate();
  if (c.privateDays.includes(today)) return;
  const entry = await entriesRepository.getByDate(today);
  if (!entry) return;
  const key = `${entry.localDate}|${entry.updatedAt}`;
  if (lastGiven === key) return;
  // Given already in this version (the app was restarted): the newest give to them for today says so.
  const given = (await sharingRepository.given(c.partner)).find((g) => g.memoryDate === today && g.givenAt >= entry.updatedAt);
  lastGiven = key;
  if (given) return;
  await giveMemory(entry.id, c.partner).catch(() => {
    lastGiven = null;
  });
}

/** Starts watching your pages: a saved page goes to your partner a few seconds later (edits coalesce). */
export function startCouple(): () => void {
  const unsubscribe = entriesRepository.subscribe(() => {
    if (giveTimer) clearTimeout(giveTimer);
    giveTimer = setTimeout(() => void givePartnerToday().catch(() => undefined), 4000);
  });
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') void settleCouple();
  });
  void readCouple().then(armClock);
  void settleCouple();
  return () => {
    unsubscribe();
    appState.remove();
    if (giveTimer) clearTimeout(giveTimer);
  };
}

/** Drive's copy (shared.json's `couple`) against this phone's: the later one is kept (a reinstall gets it back). */
export function restoreCouple(remote: Couple | null): Promise<Couple> {
  return serial(async () => {
    const stored = await readCouple();
    // A couple with the Developer panel's sample friend never travels (it once rode Drive onto a fresh install): drop
    // one from Drive, and one here whose sample friend isn't on this phone.
    const strayHere = isSampleId(stored.partner) && !(await sharingRepository.person(stored.partner!));
    const local = strayHere ? NO_COUPLE : stored;
    const next = mergeCouple(local, remote && isSampleId(remote.partner) ? null : remote);
    if (next !== stored) {
      cached = next;
      await settingsRepository.setCouple(next);
      armClock(next);
    }
    return next;
  });
}

export { NO_COUPLE };
