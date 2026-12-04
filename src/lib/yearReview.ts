import type { Entry } from '../data/types';
import { yearStats } from './calendar';
import { formatDisplayDate, formatLocalDate, isLeapYear, parseLocalDate, romanYear, type LocalDate } from './dates';
import { hashString } from './seeded';
import { groupByMonth, monthName } from './yearSpread';

export interface YearReview {
  year: number;
  pages: number;
  daysInYear: number;
  words: number;
  photos: number;
  voices: number;
  replies: number;
  longestStreak: number;
  busiestMonth: { month: number; pages: number } | null;
  firstPage: string | null;
  lastPage: string | null;
  picks: string[];
}

const hasMedia = (page: Entry) => Number(!!(page.photoPath || page.voicePath));

export function buildYearReview(entries: readonly Entry[], year: number): YearReview {
  const pages = entries.filter((entry) => parseLocalDate(entry.localDate).year === year)
    .sort((a, b) => a.localDate.localeCompare(b.localDate));
  const months = groupByMonth(pages).sort((a, b) => a.month - b.month);
  let busiestMonth: YearReview['busiestMonth'] = null;
  for (const { month, entries: inMonth } of months) {
    if (!busiestMonth || inMonth.length > busiestMonth.pages) busiestMonth = { month, pages: inMonth.length };
  }
  const pickCount = Math.min(6, months.length);
  const rank = (page: Entry) => hashString(`${year}:${page.id}`);
  const picks = Array.from({ length: pickCount }, (_, index) => {
    const start = Math.floor(index * months.length / pickCount);
    const end = Math.floor((index + 1) * months.length / pickCount);
    const candidates = months.slice(start, end).flatMap((month) => month.entries);
    candidates.sort((a, b) => hasMedia(b) - hasMedia(a) || rank(a) - rank(b) || a.id.localeCompare(b.id));
    return candidates[0]!.id;
  });
  return {
    year,
    pages: pages.length,
    daysInYear: isLeapYear(year) ? 366 : 365,
    words: pages.reduce((sum, page) => sum + (page.text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)?.length ?? 0), 0),
    photos: pages.filter((page) => page.photoPath).length,
    voices: pages.filter((page) => page.voicePath).length,
    replies: pages.filter((page) => page.reply?.trim()).length,
    longestStreak: yearStats(pages.map((page) => page.localDate), year).longestStreak,
    busiestMonth,
    firstPage: pages[0]?.id ?? null,
    lastPage: pages.at(-1)?.id ?? null,
    picks,
  };
}

export function reviewAvailable(year: number, today: LocalDate): boolean {
  const first = formatLocalDate({ year, month: 12, day: 26 });
  const last = formatLocalDate({ year: year + 1, month: 1, day: 31 });
  return first <= today && today <= last;
}

export interface ReviewCard {
  key: string;
  title: string;
  detail?: string;
  entry?: Entry;
}

export function reviewCards(entries: readonly Entry[], year: number): ReviewCard[] {
  const review = buildYearReview(entries, year);
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const shown = review.picks.length <= 3 ? review.picks
    : [review.picks[0]!, review.picks[Math.floor(review.picks.length / 2)]!, review.picks.at(-1)!];
  return [
    { key: 'cover', title: `${year}, bound`, detail: romanYear(year) },
    { key: 'pages', title: `You kept ${review.pages} ${review.pages === 1 ? 'page' : 'pages'}`, detail: `of ${review.daysInYear} days` },
    { key: 'streak', title: review.longestStreak === 1 ? 'One day at a time' : `Your longest run was ${review.longestStreak} days`, detail: 'One little page at a time' },
    ...(review.busiestMonth ? [{
      key: 'month', title: `${monthName(review.busiestMonth.month)} was your fullest month`,
      detail: `${review.busiestMonth.pages} ${review.busiestMonth.pages === 1 ? 'page' : 'pages'}`,
    }] : []),
    ...shown.flatMap((id) => {
      const entry = byId.get(id);
      return entry ? [{ key: id, title: formatDisplayDate(entry.localDate), entry }] : [];
    }),
    {
      key: 'close',
      title: review.replies === 0 ? 'Your last page is bound' : `You wrote back to yourself ${review.replies} ${review.replies === 1 ? 'time' : 'times'}`,
      detail: `See you in ${year + 1}`,
    },
  ];
}

/** Pages in each month, January first (12 numbers): the bars that grow on the "pages" slide. */
export function monthCounts(entries: readonly Pick<Entry, 'localDate'>[], year: number): number[] {
  const counts = Array.from({ length: 12 }, () => 0);
  for (const e of entries) {
    const { year: y, month } = parseLocalDate(e.localDate);
    if (y === year) counts[month - 1]! += 1;
  }
  return counts;
}

/** One slide of the Wrapped-style story, in order. */
export type WrappedSlide =
  | { kind: 'intro'; year: number }
  | { kind: 'pages'; pages: number; daysInYear: number; months: number[] }
  | { kind: 'streak'; longest: number }
  | { kind: 'month'; month: number; pages: number }
  | { kind: 'words'; words: number; photos: number; voices: number }
  | { kind: 'moment'; entryId: string; index: number }
  | { kind: 'replies'; replies: number }
  | { kind: 'outro'; year: number; pages: number };

/** Most moments a story shows (the picks are spread across the year). */
export const WRAPPED_MOMENTS = 3;

/**
 * The year's story, slide by slide: the year, how many pages (bars per month), the longest run, the fullest month, the
 * words / photos / voice notes, up to three moments, how often you wrote back (only if you did), and goodbye.
 * Slides with nothing to say are left out (no "0 photos"). An empty year is just the intro and the goodbye.
 */
export function wrappedSlides(entries: readonly Entry[], year: number): WrappedSlide[] {
  const r = buildYearReview(entries, year);
  const slides: WrappedSlide[] = [{ kind: 'intro', year }];
  if (r.pages > 0) {
    slides.push({ kind: 'pages', pages: r.pages, daysInYear: r.daysInYear, months: monthCounts(entries, year) });
    if (r.longestStreak > 1) slides.push({ kind: 'streak', longest: r.longestStreak });
    if (r.busiestMonth) slides.push({ kind: 'month', month: r.busiestMonth.month, pages: r.busiestMonth.pages });
    if (r.words > 0 || r.photos > 0 || r.voices > 0) slides.push({ kind: 'words', words: r.words, photos: r.photos, voices: r.voices });
    const picks = r.picks.length <= WRAPPED_MOMENTS ? r.picks
      : [r.picks[0]!, r.picks[Math.floor(r.picks.length / 2)]!, r.picks.at(-1)!];
    picks.forEach((entryId, index) => slides.push({ kind: 'moment', entryId, index }));
    if (r.replies > 0) slides.push({ kind: 'replies', replies: r.replies });
  }
  slides.push({ kind: 'outro', year, pages: r.pages });
  return slides;
}
