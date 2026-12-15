/**
 * When you actually write (feature 7, docs/plan-ai-features.md): the usual time of day your pages are first saved,
 * and whether the write reminder should offer to move there. Pure: no React Native, tested in __tests__/writingTime.test.ts.
 *
 * Times wrap at midnight (11:50 pm and 12:10 am are 20 minutes apart, not 23 hours), so the usual time is a circular
 * mean: each page is a point on a 24-hour clock face, the points are averaged, and the angle of the average is the
 * usual time. How tightly they cluster (the mean's length) says whether there is a habit at all.
 */
import { addDays, type LocalDate } from './dates';

export interface WrittenPage {
  localDate: LocalDate;
  /** When the page was first saved (ISO). */
  createdAt: string;
}

export interface UsualTime {
  /** Minute of the day, 0–1439. */
  minute: number;
  /** How far pages usually stray from it, in minutes (circular standard deviation). */
  spread: number;
  /** Pages it was worked out from. */
  pages: number;
}

const DAY_MINUTES = 24 * 60;
/** Look back this many days. */
export const LOOK_BACK_DAYS = 28;
/** Fewer pages than this in the window say nothing. */
export const MIN_PAGES = 14;
/** Recent pages count more: a page this many days old counts half. */
const HALF_LIFE_DAYS = 14;
/** A habit scattered wider than this is no habit. */
export const MAX_SPREAD = 90;
/** Only speak up when the reminder is at least this far from the usual time. */
export const MIN_GAP = 45;
/** Suggest the reminder this long before the usual time, so it comes as you're about to write. */
export const LEAD = 20;
/** After "Keep it", stay quiet this long. */
export const QUIET_DAYS = 30;

const daysBetween = (from: LocalDate, to: LocalDate) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Minute of the day the instant falls on, in the phone's local time. */
function localMinute(iso: string): number | null {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  return at.getHours() * 60 + at.getMinutes();
}

/** The local date an instant falls on. */
function localDay(iso: string): LocalDate | null {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}

/**
 * Your usual writing time over the last four weeks, or null when there's no clear habit (too few pages, or times all
 * over the day). Only pages saved on their own day count: one written for an earlier day, or brought back from a
 * backup, says nothing about when you write.
 */
export function usualWritingTime(pages: readonly WrittenPage[], today: LocalDate): UsualTime | null {
  const from = addDays(today, -LOOK_BACK_DAYS);
  let x = 0;
  let y = 0;
  let weight = 0;
  let count = 0;
  for (const page of pages) {
    if (page.localDate <= from || page.localDate > today) continue;
    if (localDay(page.createdAt) !== page.localDate) continue;
    const minute = localMinute(page.createdAt);
    if (minute === null) continue;
    const angle = (minute / DAY_MINUTES) * 2 * Math.PI;
    const w = 0.5 ** (daysBetween(page.localDate, today) / HALF_LIFE_DAYS);
    x += w * Math.cos(angle);
    y += w * Math.sin(angle);
    weight += w;
    count++;
  }
  if (count < MIN_PAGES || weight === 0) return null;
  const length = Math.hypot(x, y) / weight;
  if (length <= 0) return null;
  const spread = (Math.sqrt(-2 * Math.log(Math.min(1, length))) / (2 * Math.PI)) * DAY_MINUTES;
  if (spread > MAX_SPREAD) return null;
  const angle = Math.atan2(y, x);
  const minute = Math.round(((angle / (2 * Math.PI)) * DAY_MINUTES + DAY_MINUTES) % DAY_MINUTES) % DAY_MINUTES;
  return { minute, spread: Math.round(spread), pages: count };
}

/** Minutes between two times of day, the short way round the clock (0–720). */
export function clockGap(a: number, b: number): number {
  const d = Math.abs(a - b) % DAY_MINUTES;
  return Math.min(d, DAY_MINUTES - d);
}

/**
 * A better reminder time, or null. Offered when your usual time is clearly away from the reminder and you haven't said
 * "Keep it" in the last month. The suggestion is a little before your usual time, on a 5-minute mark.
 */
export function suggestReminderTime(
  usual: UsualTime | null,
  reminder: { hour: number; minute: number },
  options: { today: LocalDate; keptOn?: LocalDate | null },
): { hour: number; minute: number; usual: number } | null {
  if (!usual) return null;
  if (options.keptOn && daysBetween(options.keptOn, options.today) < QUIET_DAYS) return null;
  const current = reminder.hour * 60 + reminder.minute;
  if (clockGap(usual.minute, current) < MIN_GAP) return null;
  const at = (((Math.round((usual.minute - LEAD) / 5) * 5) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  if (clockGap(at, current) < 5) return null;
  return { hour: Math.floor(at / 60), minute: at % 60, usual: usual.minute };
}
