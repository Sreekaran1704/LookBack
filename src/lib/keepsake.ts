/**
 * The month's keepsake: each month you build a charm bracelet, a different charm for every day you write. A finished
 * bracelet is hung on that year's diary; this month's charms are worn on your portrait as they come. Pure module (no
 * React Native imports), tested in __tests__/keepsake.test.ts.
 */
import { daysInMonth, formatLocalDate, parseLocalDate, type LocalDate } from './dates';

/** A piece: earned (you wrote that day), missed (the day went by), today (not written yet), ahead (still to come). */
export type PieceState = 'got' | 'missed' | 'today' | 'ahead';

export interface Charm {
  name: string;
  /** An Ionicons glyph name. */
  icon: string;
  /** Which enamel colour (theme/keepsake.ts). */
  enamel: number;
}

export const CHARMS: readonly Charm[] = [
  { name: 'a heart', icon: 'heart', enamel: 0 },
  { name: 'a star', icon: 'star', enamel: 5 },
  { name: 'the moon', icon: 'moon', enamel: 3 },
  { name: 'a little key', icon: 'key', enamel: 5 },
  { name: 'a leaf', icon: 'leaf', enamel: 2 },
  { name: 'a paw print', icon: 'paw', enamel: 4 },
  { name: 'a flower', icon: 'flower', enamel: 0 },
  { name: 'a bell', icon: 'notifications', enamel: 5 },
  { name: 'a music note', icon: 'musical-note', enamel: 1 },
  { name: 'the sun', icon: 'sunny', enamel: 5 },
  { name: 'a cloud', icon: 'cloud', enamel: 1 },
  { name: 'an umbrella', icon: 'umbrella', enamel: 3 },
  { name: 'a diamond', icon: 'diamond', enamel: 1 },
  { name: 'a planet', icon: 'planet', enamel: 3 },
  { name: 'a rose', icon: 'rose', enamel: 4 },
  { name: 'a fish', icon: 'fish', enamel: 1 },
  { name: 'an ice cream', icon: 'ice-cream', enamel: 0 },
  { name: 'a coffee cup', icon: 'cafe', enamel: 4 },
  { name: 'a paper plane', icon: 'airplane', enamel: 1 },
  { name: 'a present', icon: 'gift', enamel: 0 },
  { name: 'a little house', icon: 'home', enamel: 4 },
  { name: 'a book', icon: 'book', enamel: 3 },
  { name: 'a camera', icon: 'camera', enamel: 2 },
  { name: 'a bicycle', icon: 'bicycle', enamel: 2 },
  { name: 'a sailboat', icon: 'boat', enamel: 1 },
  { name: 'a slice of pizza', icon: 'pizza', enamel: 4 },
  { name: 'a snowflake', icon: 'snow', enamel: 1 },
  { name: 'a sparkle', icon: 'sparkles', enamel: 5 },
  { name: 'a flame', icon: 'flame', enamel: 4 },
  { name: 'a balloon', icon: 'balloon', enamel: 0 },
  { name: 'forever', icon: 'infinite', enamel: 3 },
];

/** The name of day `day`'s charm. */
export function pieceName(day: number): string {
  return CHARMS[day - 1]?.name ?? '';
}


export interface Keepsake {
  year: number;
  month: number;
  /** One per day of the month, the 1st first. */
  pieces: PieceState[];
  got: number;
  missed: number;
  complete: boolean;
  /** No day missed yet. */
  open: boolean;
}

/** A month's keepsake as it stands on `today`. */
export function keepsake(dates: readonly LocalDate[], year: number, month: number, today: LocalDate): Keepsake {
  const written = new Set(dates);
  const pieces: PieceState[] = [];
  for (let day = 1; day <= daysInMonth(year, month); day++) {
    const date = formatLocalDate({ year, month, day });
    pieces.push(written.has(date) ? 'got' : date < today ? 'missed' : date === today ? 'today' : 'ahead');
  }
  const got = pieces.filter((p) => p === 'got').length;
  const missed = pieces.filter((p) => p === 'missed').length;
  return { year, month, pieces, got, missed, complete: got === pieces.length, open: missed === 0 };
}

/** The piece a day earns, and a hint at the next one ("tomorrow: the moon…" is too much, so only its first word or two). */
export function pieceForDay(date: LocalDate): { day: number; name: string; next: string | null; days: number } {
  const { year, month, day } = parseLocalDate(date);
  const days = daysInMonth(year, month);
  const nextName = day < days ? pieceName(day + 1) : null;
  return { day, name: pieceName(day), next: nextName ? teaser(nextName) : null, days };
}

/** "a little key" → "a little…", "a paw print" → "a paw…": enough to wonder about. */
export function teaser(name: string): string {
  const words = name.split(' ');
  return words.length <= 2 ? `${words[0]} ${(words[1] ?? '').charAt(0)}…` : `${words.slice(0, 2).join(' ')}…`;
}

/** One line about a keepsake: "Complete", "3 of 31 · 28 days to finish it", "12 of 30". */
export function keepsakeLine(k: Keepsake): string {
  const days = k.pieces.length;
  if (k.complete) return `Complete · every day of the month`;
  const left = k.pieces.filter((p) => p === 'today' || p === 'ahead').length;
  if (k.open && left > 0) return `${k.got} of ${days} · ${left} ${left === 1 ? 'day' : 'days'} to finish it`;
  return `${k.got} of ${days}`;
}

/** Every month from the first one you wrote in up to this one, newest first: the shelf of keepsakes. */
export function keepsakeMonths(dates: readonly LocalDate[], today: LocalDate): { year: number; month: number }[] {
  const now = parseLocalDate(today);
  const first = dates.reduce<LocalDate | null>((min, d) => (!min || d < min ? d : min), null);
  const start = first ? parseLocalDate(first) : now;
  const out: { year: number; month: number }[] = [];
  let { year, month } = now;
  while (year > start.year || (year === start.year && month >= start.month)) {
    out.push({ year, month });
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
  }
  return out;
}

/** The charms one month earned, the 1st first. */
const earned = (dates: readonly LocalDate[], year: number, month: number, today: LocalDate): Charm[] =>
  keepsake(dates, year, month, today).pieces.flatMap((p, i) => (p === 'got' && CHARMS[i] ? [CHARMS[i]] : []));

/**
 * The charms you wear (your portrait's necklace), oldest first: the latest finished month's (they stay on once it is
 * over), then this month's so far. The necklace shows the newest few.
 */
export function wornCharms(dates: readonly LocalDate[], today: LocalDate): Charm[] {
  const { year, month } = parseLocalDate(today);
  const done = finishedMonths(dates, today)[0];
  return [...(done ? earned(dates, done.year, done.month, today) : []), ...earned(dates, year, month, today)];
}

/** The months of `year` whose bracelet was finished (every day written): these hang on that year's diary. */
export function finishedBracelets(dates: readonly LocalDate[], year: number, today: LocalDate): number[] {
  return Array.from({ length: 12 }, (_, i) => i + 1).filter((month) => keepsake(dates, year, month, today).complete);
}

/**
 * The months already over whose bracelet was finished (every day written), newest first. They stay on your portrait's
 * necklace as gold medals after the month ends.
 */
export function finishedMonths(dates: readonly LocalDate[], today: LocalDate): { year: number; month: number }[] {
  return keepsakeMonths(dates, today).slice(1).filter(({ year, month }) => keepsake(dates, year, month, today).complete);
}
