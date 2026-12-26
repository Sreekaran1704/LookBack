/**
 * How a conversation is laid out: in days, and in turns. A turn is one person talking without a pause: its messages stand close together and the time is said once,
 * under the last, because five times 5:41 pm tells nobody anything. A letter is never part of a turn, it stands on its own. (Pure, tested.)
 */
import { parseLocalDate, toLocalDate } from './dates';

/** A pause this long starts a new turn. */
export const TURN_GAP_MS = 5 * 60_000;

export interface TalkItem { key: string; mine: boolean; at: string; /** A letter, or a message still waiting to be sent: neither belongs to a turn. */ alone: boolean }
export interface TalkPlace {
  /** The day it opens ("Today"), or null inside one. */
  day: string | null;
  /** First and last of its turn: the last carries the corner that points at who's talking, and the time. */
  first: boolean;
  last: boolean;
}

/** A day of the conversation, said the way you'd say it. */
export function dayWords(at: string, now: Date): string {
  const [day, today] = [parseLocalDate(toLocalDate(new Date(at))), parseLocalDate(toLocalDate(now))];
  const days = Math.round((Date.UTC(today.year, today.month - 1, today.day) - Date.UTC(day.year, day.month - 1, day.day)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days === -1) return 'Tomorrow';
  const then = new Date(day.year, day.month - 1, day.day);
  if (days > 1 && days < 7) return then.toLocaleDateString('en-US', { weekday: 'long' });
  return then.toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...(day.year === today.year ? {} : { year: 'numeric' }) });
}

/** Where each one stands. `items` are in the order they happened. */
export function layTalk(items: readonly TalkItem[], now: Date): TalkPlace[] {
  const days = items.map((it) => toLocalDate(new Date(it.at)));
  const together = (i: number) => {
    const [a, b] = [items[i - 1], items[i]];
    return !!a && !!b && !a.alone && !b.alone && a.mine === b.mine && days[i - 1] === days[i] && Date.parse(b.at) - Date.parse(a.at) < TURN_GAP_MS;
  };
  return items.map((it, i) => ({ day: days[i] === days[i - 1] ? null : dayWords(it.at, now), first: !together(i), last: !together(i + 1) }));
}

/** The first of what's new, if it's worth marking: one new message is simply the last one, and needs no line over it. */
export function firstNew(items: readonly { key: string; fresh: boolean }[]): string | null {
  const fresh = items.filter((it) => it.fresh);
  return fresh.length > 1 && fresh.length < items.length ? fresh[0]!.key : null;
}
