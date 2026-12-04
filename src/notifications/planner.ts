import { capsuleDate, type Capsule } from '../lib/capsule';
import {
  addDays,
  atLocalTime,
  parseLocalDate,
  yearsAgoLabel,
  yearsBetween,
  type LocalDate,
} from '../lib/dates';
import { lookbackFor, type LookbackDay } from '../lib/lookback';

/** iOS caps pending local notifications at 64; 30 leaves plenty of headroom. */
export const REMINDER_WINDOW_DAYS = 30;
export const MAX_FIRST_LINE = 80;

export interface PlannableEntry {
  localDate: LocalDate;
  text: string;
  photoPath: string | null;
  /** Optional so older callers and tests still fit. */
  voicePath?: string | null;
}

export interface PlannedNotification {
  identifier: string;
  fireAt: Date;
  localDate: LocalDate;
  title: string;
  body: string;
  /** Year of the newest memory (its color tints the notification). */
  year: number;
  /** The newest memory's photo, if it has one (shown in the notification where the platform allows). */
  photoPath: string | null;
}

export function firstLine(text: string, max = MAX_FIRST_LINE): string {
  const line = text.trim().split(/\r?\n/)[0]?.trim() ?? '';
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

type NotificationCopy = Pick<PlannedNotification, 'title' | 'body' | 'year' | 'photoPath'>;

function describeEntry(entry: PlannableEntry, title: string, lead: string): NotificationCopy {
  const line = firstLine(entry.text) || (entry.photoPath ? 'a photo you saved 📷' : entry.voicePath ? 'a voice note you saved 🎙' : 'a moment you saved');
  return {
    title,
    body: `${lead}: ${line}`,
    year: parseLocalDate(entry.localDate).year,
    photoPath: entry.photoPath,
  };
}

/**
 * Notification text for a day with at least one matching memory, written as a little letter from
 * your past self:
 *   "💌 A little letter from 2025" / "One year ago today: Coffee with Sam"
 *   "💌 3 little letters from your past self" / "One year ago today: Coffee with Sam · and 2 more 🐰"
 */
export function describeMemories(
  matches: readonly PlannableEntry[],
  day: LocalDate,
): NotificationCopy {
  const newest = matches[0];
  if (!newest) throw new Error('describeMemories needs at least one entry');
  const year = parseLocalDate(newest.localDate).year;
  const lead = yearsAgoLabel(yearsBetween(newest.localDate, day));
  const more = matches.length - 1;
  const title = more > 0 ? `💌 ${matches.length} little letters from your past self` : `💌 A little letter from ${year}`;
  const copy = describeEntry(newest, title, lead);
  if (more > 0) copy.body += ` · and ${more} more 🐰`;
  return copy;
}

function describeLookback({ years, halfYear, firstPage }: LookbackDay<PlannableEntry>, day: LocalDate): NotificationCopy | null {
  if (years.length) return describeMemories(years, day);
  if (halfYear) return describeEntry(halfYear, '💌 A letter from half a year ago', 'Six months ago today');
  if (firstPage) return describeEntry(firstPage.entry, `💌 ${firstPage.days} days since your first page`, 'You wrote');
  return null;
}

/**
 * Plans one notification per day in the window that has a returning page.
 * Pure: give it entries, today, the current instant and the reminder time.
 */
export function planReminders(
  entries: readonly PlannableEntry[],
  options: { today: LocalDate; now: Date; hour: number; minute: number; days?: number; capsules?: readonly Pick<Capsule, 'opensOn' | 'writtenOn' | 'openedAt'>[] },
): PlannedNotification[] {
  const { today, now, hour, minute, days = REMINDER_WINDOW_DAYS, capsules = [] } = options;
  const plan: PlannedNotification[] = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(today, i);
    const fireAt = atLocalTime(day, hour, minute);
    if (fireAt.getTime() <= now.getTime()) continue;
    const capsule = capsules.find((letter) => letter.opensOn === day && !letter.openedAt);
    const copy = capsule ? {
      title: `💌 A letter you sealed in ${parseLocalDate(capsule.writtenOn).year} is open`,
      body: `You wrote this on ${capsuleDate(capsule.writtenOn)}`,
      year: parseLocalDate(capsule.writtenOn).year,
      photoPath: null,
    } : describeLookback(lookbackFor(entries, day), day);
    if (!copy) continue;
    plan.push({ identifier: `memory-${day}`, fireAt, localDate: day, ...copy });
  }
  return plan;
}
