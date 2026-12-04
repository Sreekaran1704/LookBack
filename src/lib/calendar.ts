import { addDays, atLocalTime, daysInMonth, formatLocalDate, parseLocalDate, toLocalDate, type LocalDate } from './dates';

export interface CalendarDay { date: LocalDate; day: number; inMonth: boolean }

export function monthGrid(year: number, month: number, weekStartsOn: 0 | 1): CalendarDay[][] {
  const first = formatLocalDate({ year, month, day: 1 });
  const lead = (atLocalTime(first, 12).getDay() - weekStartsOn + 7) % 7;
  const size = Math.ceil((lead + daysInMonth(year, month)) / 7);
  return Array.from({ length: size }, (_, week) => Array.from({ length: 7 }, (_, column) => {
    const date = addDays(first, week * 7 + column - lead);
    const parts = parseLocalDate(date);
    return { date, day: parts.day, inMonth: parts.month === month };
  }));
}

export function yearStats(dates: readonly LocalDate[], year: number, today = toLocalDate()) {
  const days = [...new Set(dates.filter((date) => Number(date.slice(0, 4)) === year))].sort();
  let longestStreak = 0;
  let currentStreak = 0;
  let run = 0;
  let previous: LocalDate | undefined;
  const yesterday = addDays(today, -1);

  for (const day of days) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    if (day === today || day === yesterday) currentStreak = run;
    previous = day;
  }

  return { written: days.length, longestStreak, currentStreak };
}

/**
 * Runs across every year (for Home's streak strip). The current run is alive while today or yesterday has a page, so it
 * doesn't read 0 in the morning before today's page is written.
 */
export function streaks(dates: readonly LocalDate[], today: LocalDate): { current: number; longest: number } {
  const days = new Set(dates.filter((date) => date <= today));
  let current = 0;
  let day = days.has(today) ? today : addDays(today, -1);
  while (days.has(day)) {
    current++;
    day = addDays(day, -1);
  }
  let longest = 0;
  let run = 0;
  let previous: LocalDate | undefined;
  for (const date of [...days].sort()) {
    run = previous && addDays(previous, 1) === date ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }
  return { current, longest };
}

export interface StripDay { date: LocalDate; written: boolean; today: boolean }

/** The last `count` days ending today, oldest first: Home's strip of days. */
export function recentDays(dates: readonly LocalDate[], today: LocalDate, count = 7): StripDay[] {
  const days = new Set(dates);
  return Array.from({ length: count }, (_, i) => {
    const date = addDays(today, i - count + 1);
    return { date, written: days.has(date), today: date === today };
  });
}
