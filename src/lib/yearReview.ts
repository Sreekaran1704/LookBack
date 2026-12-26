import type { Entry } from '../data/types';
import { yearStats } from './calendar';
import { addDays, daysInMonth, formatLocalDate, formatMonthDay, isLeapYear, parseLocalDate, type LocalDate } from './dates';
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

/** Which of the letters it stops at: the first, one with a picture or a voice from between, the newest. */
type Stop = 'first' | 'kept' | 'last';
/** One place the year's take comes to rest at. Between two of them the same slips and letters move on; nothing is swapped. */
export type YearScene =
  | { kind: 'year'; days: number; letters: number }
  | { kind: 'days'; letters: number; /** Not one day without. */ every: boolean }
  | { kind: 'run'; dates: LocalDate[] }
  | { kind: 'month'; month: number; letters: number; /** Another month has as many. */ shared: boolean }
  | { kind: 'letter'; entryId: string; date: LocalDate; stop: Stop }
  | { kind: 'bound'; letters: number; words: number; photos: number; voices: number; replies: number };

/** The days of the longest run, the newest one when two are as long. */
export function longestRun(dates: readonly LocalDate[]): LocalDate[] {
  let best: LocalDate[] = [];
  let run: LocalDate[] = [];
  for (const date of [...new Set(dates)].sort()) {
    run = run.length && addDays(run.at(-1)!, 1) === date ? [...run, date] : [date];
    if (run.length >= best.length) best = run;
  }
  return best;
}

/**
 * The year, told by its own letters: every day of it as a slip of paper, the days you wrote, the longest run on one thread, the fullest month, up to three
 * letters opened, and all of them bound. What there is nothing to say about is left out, and nothing missed is ever counted. No letters, no story.
 */
export function yearScenes(entries: readonly Entry[], year: number, today: LocalDate): YearScene[] {
  const r = buildYearReview(entries, year);
  if (!r.pages) return [];
  const byId = new Map(entries.map((e) => [e.id, e]));
  const own = entries.filter((e) => parseLocalDate(e.localDate).year === year);
  const dates = [...new Set(own.map((e) => e.localDate))];
  const run = longestRun(dates);
  const days = daysSoFar(year, today);
  const every = dates.length >= days;
  const months = groupByMonth(own).map((m) => new Set(m.entries.map((e) => e.localDate)).size);
  const most = Math.max(...months);
  const between = r.picks.map((id) => byId.get(id)!).find((e) => hasMedia(e) && e.id !== r.firstPage && e.id !== r.lastPage);
  const stops: [Stop, string | null | undefined][] = [['first', r.firstPage], ['kept', between?.id], ['last', r.lastPage === r.firstPage ? null : r.lastPage]];
  return [
    { kind: 'year', days, letters: dates.length },
    { kind: 'days', letters: dates.length, every },
    ...(run.length > 1 ? [{ kind: 'run' as const, dates: run }] : []),
    // One month that was written in is the whole year again: nothing to compare.
    ...(r.busiestMonth && !every && most > 1 && months.length > 1 ? [{ kind: 'month' as const, month: r.busiestMonth.month, letters: most, shared: months.filter((n) => n === most).length > 1 }] : []),
    ...stops.flatMap(([stop, id]) => (id ? [{ kind: 'letter' as const, entryId: id, date: byId.get(id)!.localDate, stop }] : [])),
    { kind: 'bound', letters: dates.length, words: r.words, photos: r.photos, voices: r.voices, replies: r.replies },
  ];
}

/** The days a year has had: all of them once it is over. */
export function daysSoFar(year: number, today: LocalDate): number {
  const at = parseLocalDate(today);
  if (at.year !== year) return isLeapYear(year) ? 366 : 365;
  return dayOfYear(today);
}
export function dayOfYear(date: LocalDate): number {
  const { year, month, day } = parseLocalDate(date);
  let n = day;
  for (let m = 1; m < month; m += 1) n += daysInMonth(year, m);
  return n;
}

const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
/** What each place says: the title, then one thought under it. An opened letter has its own date on it, so nothing repeats it. */
export function sceneWords(scene: YearScene, year: number, over: boolean): { title: string; line: string } {
  switch (scene.kind) {
    case 'year': return { title: `${scene.days} days went by`, line: scene.letters >= scene.days ? 'You kept every one.' : scene.letters === 1 ? 'You kept one of them.' : 'You kept some of them.' };
    case 'days': return scene.letters === 1 ? { title: 'One letter', line: `The other days are only dates. This one comes back to you in ${year + 1}.` }
      : scene.every ? { title: `${scene.letters} letters`, line: `Not one day is only a date. They come back to you in ${year + 1}.` }
      : { title: `${scene.letters} letters`, line: `The other days are only dates. These come back to you in ${year + 1}.` };
    case 'run': return { title: `${scene.dates.length} days in a row`, line: `${formatMonthDay(scene.dates[0]!)} to ${formatMonthDay(scene.dates.at(-1)!)}, without dropping the thread.` };
    case 'month': return { title: `${monthName(scene.month)} was full`, line: scene.shared ? `${scene.letters} letters. No month got more.` : `${scene.letters} letters. No other month got as many.` };
    case 'letter': return { title: scene.stop === 'first' ? 'It began here' : scene.stop === 'kept' ? 'You kept this too' : over ? 'The last word' : 'The last word so far', line: '' };
    case 'bound': return {
      title: `${year}, bound`,
      line: [many(scene.letters, 'letter'), scene.words ? many(scene.words, 'word') : '', scene.photos ? many(scene.photos, 'photo') : '', scene.voices ? many(scene.voices, 'recording') : '',
        scene.replies ? `${scene.replies.toLocaleString('en-US')} written back` : ''].filter(Boolean).join(' · '),
    };
  }
}
