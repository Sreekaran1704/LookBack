import { addDays, atLocalTime, type LocalDate } from '../lib/dates';
import { nudgeCopy, nudgeDays } from '../lib/streakRisk';
import { dear, REMINDER_LINES } from '../lib/letterWords';
import type { PortraitExpression } from '../lib/portrait';

export const WRITING_KIND = 'writing-reminder';
export const WRITING_EXPRESSIONS = ['blink', 'wink', 'joy'] as const satisfies readonly PortraitExpression[];
export type WritingExpression = typeof WRITING_EXPRESSIONS[number];

// Keep room under iOS's 64 pending notifications alongside the existing 30-day memory window.
const WRITING_WINDOW_DAYS = 30;

function invitationFor(date: Date) {
  const i = date.getDate() % REMINDER_LINES.length;
  return { body: REMINDER_LINES[i] ?? REMINDER_LINES[0], expression: WRITING_EXPRESSIONS[i] ?? 'blink' };
}

export function writingReminderPreview(name: string, now = new Date()) {
  return { title: dear(name), ...invitationFor(now) };
}

/** A nudge comes this long before the write reminder, but not before noon. */
const NUDGE_LEAD_MINUTES = 120;
const NUDGE_EARLIEST = 12 * 60;

export function planWritingReminders(
  dates: readonly LocalDate[],
  { today, now, hour, minute, name, saveStreak = false }:
    { today: LocalDate; now: Date; hour: number; minute: number; name: string; saveStreak?: boolean },
) {
  const written = new Set(dates);
  const latest = dates.reduce<LocalDate | undefined>((last, day) =>
    day < today && (!last || day > last) ? day : last, undefined);
  let run = 0;
  while (written.has(addDays(today, -1 - run))) run++;

  const reminders = Array.from({ length: WRITING_WINDOW_DAYS }, (_, i) => addDays(today, i)).flatMap((day) => {
    const fireAt = atLocalTime(day, hour, minute);
    if (written.has(day) || fireAt <= now) return [];
    const invitation = invitationFor(fireAt);
    // Future requests also cover a missed day while Lettersplus stays closed. A save
    // changes this snapshot and replaces the affected reminder.
    const returning = day === today ? latest && run === 0
      : !written.has(addDays(day, -1)) && written.has(addDays(day, -2));
    const copy = day === today && run >= 2
      ? { body: `${run} days in a row, and today is still blank.`, expression: 'wink' as const }
      : returning
        ? { body: 'where were we? One line picks it up again.', expression: 'joy' as const }
        : invitation;
    return [{ identifier: `writing-${day}`, day, fireAt, title: dear(name), ...copy }];
  });

  if (!saveStreak) return reminders;
  // Save the streak (feature 8): one earlier nudge on the coming days you tend to miss, while a streak runs.
  const at = Math.max(NUDGE_EARLIEST, hour * 60 + minute - NUDGE_LEAD_MINUTES);
  const nudges = nudgeDays(dates, today).flatMap((day) => {
    const fireAt = atLocalTime(day, Math.floor(at / 60), at % 60);
    if (fireAt <= now || at >= hour * 60 + minute) return [];
    const copy = nudgeCopy(day);
    return [{ identifier: `writing-nudge-${day}`, day, fireAt, ...copy, expression: 'wink' as const }];
  });
  return [...reminders, ...nudges];
}
