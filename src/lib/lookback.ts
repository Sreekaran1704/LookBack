import { addDays, daysInMonth, formatLocalDate, onThisDay, parseLocalDate, type Dated, type LocalDate } from './dates';

export const FIRST_PAGE_MILESTONES = [7, 30, 100, 200, 300] as const;

export interface LookbackDay<T> {
  years: T[];
  halfYear: T | null;
  firstPage: { entry: T; days: number } | null;
}

export function halfYearAgo(today: LocalDate): LocalDate {
  const { year, month, day } = parseLocalDate(today);
  const targetYear = month <= 6 ? year - 1 : year;
  const targetMonth = month <= 6 ? month + 6 : month - 6;
  return formatLocalDate({ year: targetYear, month: targetMonth, day: Math.min(day, daysInMonth(targetYear, targetMonth)) });
}

export function lookbackFor<T extends Dated>(entries: readonly T[], today: LocalDate): LookbackDay<T> {
  const years = onThisDay(entries, today);
  const halfYearStart = halfYearAgo(today);
  const current = parseLocalDate(today);
  const target = parseLocalDate(halfYearStart);
  // At month end, consider the remaining days of the earlier month too.
  const halfYearEnd = current.day === daysInMonth(current.year, current.month)
    ? formatLocalDate({ ...target, day: daysInMonth(target.year, target.month) })
    : halfYearStart;

  let halfYear: T | null = null;
  let earliest: T | null = null;
  let pageCount = 0;
  for (const entry of entries) {
    const day = entry.localDate;
    if (day > today) continue;
    pageCount++;
    if (!earliest || day < earliest.localDate) earliest = entry;
    if (day >= halfYearStart && day <= halfYearEnd && (!halfYear || day > halfYear.localDate)) {
      halfYear = entry;
    }
  }

  let firstPage: LookbackDay<T>['firstPage'] = null;
  if (years.length === 0 && pageCount >= 2 && earliest) {
    const entry = earliest;
    const days = FIRST_PAGE_MILESTONES.find((milestone) => addDays(entry.localDate, milestone) === today);
    if (days !== undefined) firstPage = { entry, days };
  }
  return { years, halfYear, firstPage };
}
