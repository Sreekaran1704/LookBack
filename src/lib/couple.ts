/**
 * Couple mode (2026-12-17, the user's model): two friends who are together. Pure (no React Native imports), tested in
 * __tests__/couple.test.ts.
 *
 * - You → Couple mode asks "Who is with you in this?", and you pick a friend. Their Chat shows a request card (only while
 *   one waits) with Not now · Activate. A request no one answers goes after `ASK_DAYS`. If they're already in couple
 *   mode, you're told so at once.
 * - Together: Home shows both portraits (couple view), your days written together, and your partner's page of the day;
 *   your partner is pinned at the top of Chat and has a Miss you button. Each person can switch their own screen to
 *   the normal view (in public) and back; you stay a couple either way.
 * - Ending: whoever presses End starts `ENDING_DAYS` of grace. The other is told ("… is breaking up with you"). Only the
 *   one who ended it can come back (then nothing changes); if the other presses End too, it ends then; otherwise it ends
 *   when the grace runs out. Ending deletes everything the two shared (chats, pages given), on both phones and Drives.
 *
 * Signals travel as a hidden chat message (`kind: 'couple'`, sealed like any message). Each phone keeps its own
 * `Couple` record and applies what it hears with `hear`; both work out the same end from the same messages.
 */

import { addDays, isLeapYear, parseLocalDate, type LocalDate } from './dates';

/** What one phone tells the other. */
export type CoupleAct = 'ask' | 'cancel' | 'yes' | 'no' | 'taken' | 'end' | 'back' | 'miss';
export const COUPLE_ACTS: readonly CoupleAct[] = ['ask', 'cancel', 'yes', 'no', 'taken', 'end', 'back', 'miss'];

/** A request waits this long for an answer. */
export const ASK_DAYS = 7;
/** After one of you presses End, this long before it ends (unless they come back). */
export const ENDING_DAYS = 3;
/** Miss you at most once in this long. */
export const MISS_GAP_MS = 10 * 60_000;
const DAY_MS = 86_400_000;

export type CoupleView = 'couple' | 'normal';

export interface CoupleAsk {
  from: string;
  at: string;
}

export interface Couple {
  status: 'none' | 'asking' | 'together';
  /** The person asked (asking) or your partner (together). */
  partner: string | null;
  /** When you asked (asking), or when you became a couple (together). ISO. */
  since: string | null;
  /** One of you pressed End: who, and when (ISO). Null while all is well. */
  ending: { by: 'me' | 'them'; at: string } | null;
  /** Requests waiting for your answer (newest last). */
  asks: CoupleAsk[];
  /** The person you asked is already in couple mode (shown once on You, then cleared). */
  taken: { id: string; at: string } | null;
  /** What your own screen shows while together. */
  view: CoupleView;
  /** Your last Miss you (ISO). */
  lastMiss: string | null;
  /** Days whose page stays just for you (not given to your partner). */
  privateDays: LocalDate[];
  /** When this phone last changed it (ISO; null: never), so the Drive copy knows which is newer. */
  updatedAt: string | null;
}

export const NO_COUPLE: Couple = { status: 'none', partner: null, since: null, ending: null, asks: [], taken: null, view: 'couple', lastMiss: null, privateDays: [], updatedAt: null };

const ID = /^[0-9a-z-]{8,64}$/i;
const isIso = (v: unknown): v is string => typeof v === 'string' && v.length <= 40 && !Number.isNaN(new Date(v).getTime());
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Reads a stored couple record; anything malformed falls back to "not a couple". */
export function parseCouple(json: string | null | undefined): Couple {
  if (!json) return NO_COUPLE;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(json) as Record<string, unknown>;
  } catch {
    return NO_COUPLE;
  }
  if (!raw || typeof raw !== 'object') return NO_COUPLE;
  const status = (['none', 'asking', 'together'] as const).find((s) => s === raw.status) ?? 'none';
  const partner = typeof raw.partner === 'string' && ID.test(raw.partner) ? raw.partner.toLowerCase() : null;
  const since = isIso(raw.since) ? raw.since : null;
  const e = raw.ending as { by?: unknown; at?: unknown } | null | undefined;
  const by: 'me' | 'them' | null = e?.by === 'me' ? 'me' : e?.by === 'them' ? 'them' : null;
  const ending = by && e && isIso(e.at) ? { by, at: e.at } : null;
  const asks = Array.isArray(raw.asks)
    ? (raw.asks as unknown[]).flatMap((a) => {
      const x = a as { from?: unknown; at?: unknown } | null;
      return x && typeof x.from === 'string' && ID.test(x.from) && isIso(x.at) ? [{ from: x.from.toLowerCase(), at: x.at }] : [];
    }).slice(-20)
    : [];
  const t = raw.taken as { id?: unknown; at?: unknown } | null | undefined;
  const taken = t && typeof t.id === 'string' && ID.test(t.id) && isIso(t.at) ? { id: t.id.toLowerCase(), at: t.at } : null;
  const view: CoupleView = raw.view === 'normal' ? 'normal' : 'couple';
  const lastMiss = isIso(raw.lastMiss) ? raw.lastMiss : null;
  const privateDays = Array.isArray(raw.privateDays) ? (raw.privateDays as unknown[]).filter((d): d is string => typeof d === 'string' && DATE.test(d)).slice(-60) : [];
  const updatedAt = isIso(raw.updatedAt) ? raw.updatedAt : null;
  const base: Couple = { ...NO_COUPLE, asks, taken, view, lastMiss, privateDays, updatedAt };
  if (status === 'none' || !partner || !since) return base;
  return { ...base, status, partner, since, ending: status === 'together' ? ending : null };
}

/** What a change asks the phone to do next. */
export interface CoupleStep {
  next: Couple;
  /** Tell this person this. */
  send?: { to: string; act: CoupleAct };
  /** It ended at this moment (ISO): delete what the two of you shared up to then. */
  ended?: { partner: string; at: string };
  /** Worth a notification on this phone. */
  notice?: 'ask' | 'yes' | 'end' | 'back' | 'miss';
}

const without = (c: Couple, from: string): CoupleAsk[] => c.asks.filter((a) => a.from !== from);
/** Back to "not a couple", keeping only your own choices (the view, what's private) and the other requests. */
const single = (c: Couple, asks = c.asks): Couple => ({ ...NO_COUPLE, asks, view: c.view, privateDays: c.privateDays, updatedAt: c.updatedAt });

/** You ask a friend. Only when you're not a couple; a request to someone else is taken back first. */
export function ask(c: Couple, personId: string, now: Date): CoupleStep[] {
  if (c.status === 'together') return [];
  const id = personId.toLowerCase();
  const steps: CoupleStep[] = [];
  if (c.status === 'asking' && c.partner && c.partner !== id) steps.push({ next: c, send: { to: c.partner, act: 'cancel' } });
  // They asked you already: then it's simply yes.
  if (c.asks.some((a) => a.from === id)) return [...steps, accept(c, id, now)].filter((s): s is CoupleStep => !!s);
  steps.push({ next: { ...c, status: 'asking', partner: id, since: now.toISOString(), ending: null, taken: null }, send: { to: id, act: 'ask' } });
  return steps;
}

/** You take your request back. */
export function cancelAsk(c: Couple): CoupleStep | null {
  if (c.status !== 'asking' || !c.partner) return null;
  return { next: single(c), send: { to: c.partner, act: 'cancel' } };
}

/** You press Activate on someone's request. */
export function accept(c: Couple, from: string, now: Date): CoupleStep | null {
  const id = from.toLowerCase();
  if (c.status === 'together' || !c.asks.some((a) => a.from === id)) return null;
  return { next: { ...c, status: 'together', partner: id, since: now.toISOString(), ending: null, asks: [], taken: null, view: 'couple' }, send: { to: id, act: 'yes' } };
}

/** You press Not now. They aren't told in words (their switch just goes back to off). */
export function decline(c: Couple, from: string): CoupleStep | null {
  const id = from.toLowerCase();
  if (!c.asks.some((a) => a.from === id)) return null;
  return { next: { ...c, asks: without(c, id) }, send: { to: id, act: 'no' } };
}

/** You press End couple mode. If your partner already did, it ends now. */
export function end(c: Couple, now: Date): CoupleStep | null {
  if (c.status !== 'together' || !c.partner) return null;
  const at = now.toISOString();
  if (c.ending?.by === 'them') return { next: single(c), send: { to: c.partner, act: 'end' }, ended: { partner: c.partner, at } };
  if (c.ending?.by === 'me') return null;
  return { next: { ...c, ending: { by: 'me', at } }, send: { to: c.partner, act: 'end' } };
}

/** You come back after pressing End: all as it was. Only the one who ended it can. */
export function comeBack(c: Couple): CoupleStep | null {
  if (c.status !== 'together' || !c.partner || c.ending?.by !== 'me') return null;
  return { next: { ...c, ending: null }, send: { to: c.partner, act: 'back' } };
}

/** When a pending end happens (ISO). */
export function endsAt(ending: { at: string }): string {
  return new Date(new Date(ending.at).getTime() + ENDING_DAYS * DAY_MS).toISOString();
}

/** When an ask runs out (ISO). */
export function askExpires(at: string): string {
  return new Date(new Date(at).getTime() + ASK_DAYS * DAY_MS).toISOString();
}

/** What the other phone said (`at`: when they said it). */
export function hear(c: Couple, from: string, act: CoupleAct, at: string, now: Date): CoupleStep | null {
  const id = from.toLowerCase();
  const isPartner = c.partner === id;
  switch (act) {
    case 'ask': {
      if (c.status === 'together') return isPartner ? null : { next: c, send: { to: id, act: 'taken' } };
      // You asked each other: together.
      if (c.status === 'asking' && isPartner) {
        return { next: { ...c, status: 'together', since: now.toISOString(), ending: null, asks: [], taken: null, view: 'couple' }, send: { to: id, act: 'yes' }, notice: 'yes' };
      }
      if (new Date(askExpires(at)).getTime() <= now.getTime()) return null;
      return { next: { ...c, asks: [...without(c, id), { from: id, at }] }, notice: 'ask' };
    }
    case 'cancel':
      return c.asks.some((a) => a.from === id) ? { next: { ...c, asks: without(c, id) } } : null;
    case 'yes':
      if (c.status !== 'asking' || !isPartner) return null;
      return { next: { ...c, status: 'together', since: at, ending: null, asks: without(c, id), taken: null, view: 'couple' }, notice: 'yes' };
    case 'no':
      return c.status === 'asking' && isPartner ? { next: single(c) } : null;
    case 'taken':
      return c.status === 'asking' && isPartner ? { next: { ...single(c), taken: { id, at } } } : null;
    case 'end': {
      if (c.status !== 'together' || !isPartner) return null;
      // You had pressed End too: it ends now (the later of the two).
      if (c.ending?.by === 'me') {
        const when = at > c.ending.at ? at : c.ending.at;
        return { next: single(c), ended: { partner: id, at: when } };
      }
      if (c.ending?.by === 'them') return null;
      return { next: { ...c, ending: { by: 'them', at } }, notice: 'end' };
    }
    case 'back':
      if (c.status !== 'together' || !isPartner || c.ending?.by !== 'them') return null;
      // Only if it came before the end was due (a late "back" can't undo what has gone).
      if (at >= endsAt(c.ending)) return null;
      return { next: { ...c, ending: null }, notice: 'back' };
    case 'miss':
      return c.status === 'together' && isPartner ? { next: c, notice: 'miss' } : null;
  }
}

/** Time passing: requests run out, and a pending end happens. Null if nothing changes. */
export function settle(c: Couple, now: Date): CoupleStep | null {
  const t = now.getTime();
  const asks = c.asks.filter((a) => new Date(askExpires(a.at)).getTime() > t);
  let next: Couple = asks.length === c.asks.length ? c : { ...c, asks };
  if (next.status === 'asking' && next.since && new Date(askExpires(next.since)).getTime() <= t) next = single(next);
  if (next.status === 'together' && next.partner && next.ending) {
    const due = endsAt(next.ending);
    if (new Date(due).getTime() <= t) return { next: single(next), ended: { partner: next.partner, at: due } };
  }
  return next === c ? null : { next };
}

/**
 * The phone's record and the one in Drive (`shared.json`): the one changed later wins, so a reinstalled phone (never
 * changed) takes Drive's and an end on this phone isn't undone by an older copy.
 */
export function mergeCouple(local: Couple, remote: Couple | null): Couple {
  if (!remote) return local;
  return (remote.updatedAt ?? '') > (local.updatedAt ?? '') ? remote : local;
}

/** Whether Miss you can be sent now. */
export function canMiss(c: Couple, now: Date): boolean {
  if (c.status !== 'together') return false;
  return !c.lastMiss || now.getTime() - new Date(c.lastMiss).getTime() >= MISS_GAP_MS;
}

/** Couple view: together, and your own screen set to it (Home's couple parts, the pink hearts paper). */
export function showsCouple(c: Couple): boolean {
  return c.status === 'together' && c.view === 'couple';
}

/**
 * Days in a row you both wrote, up to today (or yesterday, while today is still open for either of you), counted
 * from when you became a couple.
 */
export function togetherStreak(mine: readonly LocalDate[], theirs: readonly LocalDate[], since: LocalDate, today: LocalDate): number {
  const a = new Set(mine);
  const b = new Set(theirs);
  const both = (d: LocalDate) => a.has(d) && b.has(d);
  let day = both(today) ? today : addDays(today, -1);
  let n = 0;
  while (day >= since && both(day)) {
    n += 1;
    day = addDays(day, -1);
  }
  return n;
}

/**
 * The couple writing streak (the user's rule, 2026-12-18): a day counts only when you both wrote to each other, your
 * page of that day sent to them and theirs of that day come to you. A page they sent back unread (`returned`) or
 * turned away (`declined`) wasn't a letter that arrived, so it doesn't count. Same counting as `togetherStreak`.
 */
export function sentDays(given: readonly { memoryDate: string | null; state: string }[]): LocalDate[] {
  return given.filter((g) => g.memoryDate && g.state !== 'returned' && g.state !== 'declined').map((g) => g.memoryDate!);
}

export type LetterDay = 'both' | 'mine' | 'theirs' | 'none';

/** How a day stands: both letters, only yours, only theirs, or none. */
export function letterDay(sent: readonly LocalDate[], got: readonly LocalDate[], day: LocalDate): LetterDay {
  const mine = sent.includes(day);
  const theirs = got.includes(day);
  return mine && theirs ? 'both' : mine ? 'mine' : theirs ? 'theirs' : 'none';
}

/** The last `count` days up to today, oldest first, each with how it stands (days before you were a couple: null). */
export function letterWeek(sent: readonly LocalDate[], got: readonly LocalDate[], since: LocalDate, today: LocalDate, count = 7): { day: LocalDate; state: LetterDay | null }[] {
  return Array.from({ length: count }, (_, i) => {
    const day = addDays(today, i - count + 1);
    return { day, state: day < since ? null : letterDay(sent, got, day) };
  });
}

/** Whole years together if today is your anniversary (Feb 29 shows on Feb 28 in other years), else 0. */
export function anniversaryYears(since: LocalDate, today: LocalDate): number {
  const s = parseLocalDate(since);
  const t = parseLocalDate(today);
  const years = t.year - s.year;
  if (years < 1 || s.month !== t.month) return 0;
  if (s.day === t.day) return years;
  return s.month === 2 && s.day === 29 && t.day === 28 && !isLeapYear(t.year) ? years : 0;
}

/** What a couple notification says, by what happened. `name`: the other person's. */
export function coupleNotice(kind: NonNullable<CoupleStep['notice']> | 'ended', name: string): { title: string; body: string } {
  switch (kind) {
    case 'ask':
      return { title: `💞 ${name} asked you to be in couple mode`, body: 'Open Chat to answer' };
    case 'yes':
      return { title: `💞 You and ${name} are a couple`, body: 'Your portraits are together on Home' };
    case 'end':
      return { title: `💔 ${name} is breaking up with you`, body: `Couple mode ends in ${ENDING_DAYS} days unless they come back` };
    case 'back':
      return { title: `💞 ${name} came back`, body: 'You’re still a couple' };
    case 'miss':
      return { title: `💞 ${name} is missing you`, body: 'Show them some love' };
    case 'ended':
      return { title: `💔 Couple mode with ${name} has ended`, body: 'What you shared has been deleted' };
  }
}

/** "2 days 4 h" / "5 h" / "40 min" left until `until`. */
export function timeLeft(until: string, now: Date): string {
  const ms = Math.max(0, new Date(until).getTime() - now.getTime());
  const min = Math.ceil(ms / 60_000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h`;
  const d = Math.floor(h / 24);
  return `${d} ${d === 1 ? 'day' : 'days'}${h % 24 ? ` ${h % 24} h` : ''}`;
}
