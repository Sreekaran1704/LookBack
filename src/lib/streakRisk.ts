/**
 * The days you tend to miss (feature 8, docs/plan-ai-features.md): for each weekday, how likely you are to skip it,
 * and which coming days deserve an earlier nudge to keep a streak going. Pure, tested in __tests__/streakRisk.test.ts.
 *
 * Each weekday's chance is Beta-smoothed: it starts from a prior of about one miss in five (PRIOR_MISSES in
 * PRIOR_DAYS), so one bad Sunday doesn't mark every Sunday risky, and real history takes over as weeks pass.
 */
import { addDays, parseLocalDate, type LocalDate } from './dates';

/** Days of history needed before nudging (about four weeks). */
export const MIN_HISTORY_DAYS = 28;
/** Only a streak at least this long is worth saving. */
export const MIN_RUN = 3;
/** A weekday missed at least this often is risky. */
export const RISKY = 0.4;
const PRIOR_MISSES = 1;
const PRIOR_DAYS = 5;
/** Nudges are planned this many days ahead (iOS keeps at most 64 notifications pending). */
export const NUDGE_WINDOW_DAYS = 7;

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(day: LocalDate): number {
  const { year, month, day: d } = parseLocalDate(day);
  return new Date(Date.UTC(year, month - 1, d)).getUTCDay();
}

/**
 * The chance of missing each weekday (index 0 = Sunday), from your first page up to yesterday. Null until there are
 * MIN_HISTORY_DAYS of history.
 */
export function weekdayMissChances(written: readonly LocalDate[], today: LocalDate): number[] | null {
  const days = new Set(written);
  const first = [...days].filter((d) => d < today).sort()[0];
  if (!first) return null;
  const total = Array<number>(7).fill(0);
  const missed = Array<number>(7).fill(0);
  let count = 0;
  for (let day = first; day < today; day = addDays(day, 1)) {
    const w = weekdayOf(day);
    total[w]!++;
    if (!days.has(day)) missed[w]!++;
    count++;
  }
  if (count < MIN_HISTORY_DAYS) return null;
  return total.map((t, w) => (missed[w]! + PRIOR_MISSES) / (t + PRIOR_DAYS));
}

/** Days in a row up to today (today counts if written, and doesn't break the run if not yet). */
export function currentRun(written: readonly LocalDate[], today: LocalDate): number {
  const days = new Set(written);
  let run = 0;
  for (let day = days.has(today) ? today : addDays(today, -1); days.has(day); day = addDays(day, -1)) run++;
  return run;
}

/**
 * The coming days (today included) that get an earlier nudge: unwritten, a weekday you miss often, while a streak of
 * MIN_RUN or more is running. At most one a day, NUDGE_WINDOW_DAYS ahead.
 */
export function nudgeDays(written: readonly LocalDate[], today: LocalDate): LocalDate[] {
  const chances = weekdayMissChances(written, today);
  if (!chances || currentRun(written, today) < MIN_RUN) return [];
  const days = new Set(written);
  const out: LocalDate[] = [];
  for (let i = 0; i < NUDGE_WINDOW_DAYS; i++) {
    const day = addDays(today, i);
    if (days.has(day)) continue;
    if ((chances[weekdayOf(day)] ?? 0) >= RISKY) out.push(day);
  }
  return out;
}

const WEEKDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'] as const;

/** The nudge's words for a day. */
export function nudgeCopy(day: LocalDate): { title: string; body: string } {
  return {
    title: `${WEEKDAYS[weekdayOf(day)]} get away from you`,
    body: 'One line now keeps your streak going 🐰',
  };
}
