import { formatLocalDate, parseLocalDate } from './dates';
import { keepsake, keepsakeMonths, type PieceState } from './keepsake';

/**
 * A month's keepsake: one object built a part a day (lib/keepsake.ts decides which days are written). The kind turns
 * with the months: a gilt diary, a mantel clock, a portrait frame. When the month ends it is placed where it belongs,
 * finished or as far as it got: the diary on that year's spine, the clock on top of the cupboard, the frame around your
 * portrait. Pure; tested in __tests__/memoryKeepsakes.test.ts.
 */
export type KeepsakeKind = 'diary' | 'cupboard' | 'portrait';

const KINDS: readonly KeepsakeKind[] = ['diary', 'cupboard', 'portrait'];
const TITLES: Record<KeepsakeKind, string> = { diary: 'Gilt diary', cupboard: 'Mantel clock', portrait: 'Portrait frame' };
/** What one part is, for each kind (the reveal says "the 5th hour mark"). */
const PART: Record<KeepsakeKind, string> = { diary: 'gilt stud', cupboard: 'hour mark', portrait: 'pearl' };
/** Where a placed keepsake lives. */
const HOME: Record<KeepsakeKind, string> = { diary: 'on its diary’s spine', cupboard: 'on top of the cupboard', portrait: 'around your character' };

/** The kind a month builds: they take turns, January a diary. */
export function keepsakeKind(month: number): KeepsakeKind {
  return KINDS[(((month - 1) % 3) + 3) % 3] ?? 'diary';
}

export function monthlyKeepsake(dates: readonly string[], year: number, month: number, today: string) {
  const k = keepsake(dates, year, month, today);
  const kind = keepsakeKind(month);
  const now = parseLocalDate(today);
  const ended = year < now.year || (year === now.year && month < now.month);
  return {
    year,
    month,
    kind,
    title: TITLES[kind],
    part: PART[kind],
    /** One state per day of the month: got (written), missed, today, ahead. */
    parts: k.pieces as readonly PieceState[],
    progress: k.got,
    goal: k.pieces.length,
    earned: k.complete,
    ended,
    /** Out of the making: set in its place, finished or as far as it got. */
    placed: k.got > 0 && (ended || k.complete),
  };
}

export type MonthlyKeepsake = ReturnType<typeof monthlyKeepsake>;

/** Where it lives once placed ("on top of the cupboard"). */
export function keepsakeHome(item: Pick<MonthlyKeepsake, 'kind'>): string {
  return HOME[item.kind];
}

/** "1st", "2nd", "23rd". */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

/** The line under a keepsake: how far it got and what that means. */
export function keepsakeLine(item: MonthlyKeepsake): string {
  if (item.earned) return `Complete · ${keepsakeHome(item)}`;
  if (item.placed) return `${item.progress} of ${item.goal} · placed ${keepsakeHome(item)}`;
  const left = item.parts.filter((p) => p === 'today' || p === 'ahead').length;
  const missed = item.parts.filter((p) => p === 'missed').length;
  if (missed === 0) return `${item.progress} of ${item.goal} · a ${item.part} for every day you write`;
  return `${item.progress} of ${item.goal} · ${left} ${left === 1 ? 'day' : 'days'} left to add to it`;
}

/** This month's and every month you wrote in, newest first. */
export function monthlyKeepsakes(dates: readonly string[], today: string): MonthlyKeepsake[] {
  const writtenMonths = new Set(dates.map((date) => date.slice(0, 7)));
  const current = today.slice(0, 7);
  return keepsakeMonths(dates, today)
    .filter(({ year, month }) => {
      const key = formatLocalDate({ year, month, day: 1 }).slice(0, 7);
      return key === current || writtenMonths.has(key);
    })
    .map(({ year, month }) => monthlyKeepsake(dates, year, month, today));
}
