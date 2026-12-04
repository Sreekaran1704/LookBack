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
  return [...presets, { label: 'On my birthday', date: next > today ? next : inYear(year + 1) }];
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
