import { formatMonthDay, parseLocalDate, type LocalDate } from './dates';

/**
 * What Settings says about your backup. It is quiet while a copy is safe (a word beside its row) and leads the page only when your letters could be lost.
 * (Pure, tested.)
 */
export interface BackupFacts {
  /** Whether this build can sign in to Google at all. */
  available: boolean;
  /** Whether a Drive is connected. */
  drive: boolean;
  /** The local date of the last copy, or null. */
  last: LocalDate | null;
}
export interface BackupWords {
  /** The word beside the row. */
  value?: string;
  /** Beside Settings on You, only while letters could be lost. */
  nudge?: string;
  /** How it stands, as a title. */
  title: string;
  /** What that means for them. */
  message: string;
  /** Letters could be lost: this leads the page, with one button. */
  risk: boolean;
  action: 'connect' | 'copy';
}

/** The copy is daily, so a week without one means something is stopping it. */
export const STALE_DAYS = 7;
const dayNumber = (date: LocalDate) => {
  const { year, month, day } = parseLocalDate(date);
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000);
};

export function backupWords({ available, drive, last }: BackupFacts, today: LocalDate, folder = 'Lettersplus'): BackupWords {
  if (!drive) {
    return {
      value: available ? 'Off' : undefined, nudge: available ? 'Backup is off' : undefined, risk: available, action: 'connect',
      title: 'Only on this phone', message: 'Lose it and your letters go with it. Keep a copy in your own Google Drive.',
    };
  }
  if (!last) {
    return { value: 'Not yet', nudge: 'Backup is late', risk: true, action: 'copy', title: 'No copy has reached your Drive', message: 'Your letters are only on this phone until one does.' };
  }
  const days = Math.max(0, dayNumber(today) - dayNumber(last));
  const when = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : formatMonthDay(last);
  if (days >= STALE_DAYS) {
    return { value: when, nudge: 'Backup is late', risk: true, action: 'copy', title: `Your last copy is ${days} days old`, message: 'Anything you wrote after it is only on this phone.' };
  }
  return {
    value: when, risk: false, action: 'copy',
    title: days < 2 ? `Backed up ${when.toLowerCase()}` : `Backed up ${when}`, message: `A copy goes to “${folder}” in your Google Drive every day.`,
  };
}
