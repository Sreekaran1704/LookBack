import type { Entry } from '../data/types';
import { atLocalTime, daysInMonth, formatLocalDate, parseLocalDate, shiftYears, type LocalDate } from './dates';

export interface Capsule {
  id: string;
  writtenOn: LocalDate;
  opensOn: LocalDate;
  text: string;
  photoPath: string | null;
  voicePath: string | null;
  voiceWave: number[] | null;
  voiceMs: number | null;
  openedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

type Sealed = Pick<Capsule, 'opensOn'>;

export function isOpen(capsule: Sealed, today: LocalDate): boolean {
  return capsule.opensOn <= today;
}

export function daysUntil(capsule: Sealed, today: LocalDate): number {
  function dayNumber(day: LocalDate) {
    const { year, month, day: date } = parseLocalDate(day);
    return Date.UTC(year, month - 1, date) / 86_400_000;
  }
  return Math.max(0, dayNumber(capsule.opensOn) - dayNumber(today));
}

export function opensOnPresets(today: LocalDate, birthday?: LocalDate): { label: string; date: LocalDate }[] {
  const presets = [
    { label: 'In a year', date: shiftYears(today, 1) },
    { label: 'In 5 years', date: shiftYears(today, 5) },
  ];
  if (!birthday) return presets;
  const { month, day } = parseLocalDate(birthday);
  const { year } = parseLocalDate(today);
  const inYear = (target: number) => formatLocalDate({ year: target, month, day: Math.min(day, daysInMonth(target, month)) });
  const next = inYear(year);
  return [...presets, { label: 'My birthday', date: next > today ? next : inYear(year + 1) }];
}

export function sealedLabel(capsule: Sealed, today: LocalDate): string {
  const days = daysUntil(capsule, today);
  if (days === 0) return 'open it';
  if (days === 1) return 'opens tomorrow';
  return `opens in ${days} days`;
}

export function capsuleDate(date: LocalDate): string {
  return atLocalTime(date, 12).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Adapts a capsule to the diary's paper, photo and cassette components. */
export function capsulePage(capsule: Pick<Capsule, 'id' | 'writtenOn' | 'text' | 'photoPath' | 'voicePath' | 'voiceWave' | 'voiceMs' | 'createdAt' | 'updatedAt'>): Entry {
  return {
    ...capsule, localDate: capsule.writtenOn, objectType: null, tapePattern: null, sticker: null,
    stickerColor: null, tapeColor: null, reply: null, repliedAt: null,
  };
}

/** Later's page: letters that are here and unread (they lead), those still sealed (soonest first), and those already read (newest first). */
export function sortLater<T extends Pick<Capsule, 'writtenOn' | 'opensOn' | 'openedAt' | 'createdAt'>>(capsules: readonly T[], today: LocalDate) {
  const soonest = [...capsules].sort((a, b) => a.opensOn.localeCompare(b.opensOn) || a.createdAt.localeCompare(b.createdAt));
  return {
    arrived: soonest.filter((c) => c.opensOn <= today && !c.openedAt),
    waiting: soonest.filter((c) => c.opensOn > today),
    read: soonest.filter((c) => c.opensOn <= today && c.openedAt).sort((a, b) => b.writtenOn.localeCompare(a.writtenOn)),
  };
}

/** The wait, as a person would say it: days up to three months, then months, then years. */
export function waitWords(capsule: Sealed, today: LocalDate): string {
  const days = daysUntil(capsule, today);
  if (days <= 1) return days ? 'Opens tomorrow' : 'It’s here';
  if (days <= 92) return `${days} days to go`;
  const [from, to] = [parseLocalDate(today), parseLocalDate(capsule.opensOn)];
  const months = (to.year - from.year) * 12 + to.month - from.month - (to.day < from.day ? 1 : 0);
  if (months < 24) return months === 12 ? 'A year to go' : `${months} months to go`;
  return `${Math.floor(months / 12)} years to go`;
}

/** Later's words, in one place (CLAUDE.md, "Copy"). */
export const LATER = {
  greeting: 'Dear future me, what should you still remember by then?',
  promise: 'Pick a day. Nobody opens it before then, not even you.',
  when: 'When should it open?',
  sealUntil: (day: LocalDate) => `Seal until ${capsuleDate(day)}`,
  sealedUntil: (day: LocalDate) => `Sealed until ${capsuleDate(day)}`,
  leave: 'Leave it sealed',
  address: (day?: LocalDate) => (day ? `to open on ${capsuleDate(day)}` : 'to open on a day you pick'),
} as const;

/** How far ahead a letter can be sent. */
export const LATER_YEARS = 50;

/** Asked before a letter for later is deleted. */
export function deleteLaterWords(capsule: Sealed, today: LocalDate) {
  return isOpen(capsule, today)
    ? { title: 'Delete this letter?', message: 'The letter and everything tucked inside is gone for good, here and in your backup.', confirm: 'Delete letter' }
    : { title: 'Delete it unread?', message: `It was meant for ${capsuleDate(capsule.opensOn)}. Delete it now and it never arrives.`, confirm: 'Delete unread' };
}
