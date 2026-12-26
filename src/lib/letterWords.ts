import { formatDisplayDate, type LocalDate } from './dates';
import { namesTogether } from './mentions';

/**
 * What the app says about a letter, in one place, because a letter turns up in many: Home's open diary, the quick
 * writer, the writing page, the memory page, the reminders. Change a line here and it changes in all of them; don't
 * write a letter's words in a screen. The words follow CLAUDE.md, "Copy". (Pure, tested.)
 */

/** How an unwritten letter starts: written to the you of next year, which only a letter to yourself can say. */
export const OPENING = { hello: 'Dear me,', line: 'you’ll forget today, so here it is…' } as const;
export const OPENING_LINE = `${OPENING.hello} ${OPENING.line}`;

/** Closing a letter is one act wherever it's done: Seal, or Reseal for one that was sealed before. */
export function sealWord(sealedBefore: boolean): 'Seal' | 'Reseal' {
  return sealedBefore ? 'Reseal' : 'Seal';
}

export const NOT_SAVED = {
  title: 'This letter didn’t save',
  message: 'Your words are still here. Seal it again before you go.',
  cancel: 'Not yet',
  confirm: 'Seal it again',
} as const;

type Kept = { localDate: LocalDate; photoPath?: string | null; voicePath?: string | null };

/** The question before a letter is torn out: names what goes, that it's gone from the backup too, and last whoever still has a copy. */
export function tearOutWords(entry: Kept, today: LocalDate, holders: readonly string[] = []) {
  const isToday = entry.localDate === today;
  const what = isToday ? 'Today’s letter' : `The page from ${formatDisplayDate(entry.localDate)}`;
  const withIt = entry.photoPath ? ', photo and all,' : entry.voicePath ? ', voice and all,' : '';
  return {
    title: isToday ? 'Tear out today’s letter?' : 'Tear out this page?',
    message: `${what}${withIt} is gone for good, here and in your backup.${holders.length ? `\n${namesTogether(holders)} still ${holders.length > 1 ? 'have' : 'has'} the copy you gave.` : ''}`,
    confirm: isToday ? 'Delete letter' : 'Delete page',
  };
}

/** Before a photo or a voice note is taken off a letter being written: what goes, what stays, and when it can't come back. */
export function takeOutWords(what: 'voice' | 'photo', stays: { words: boolean; other: boolean }, sealed: boolean) {
  const rest = [...(stays.words ? ['your words'] : []), ...(stays.other ? [what === 'voice' ? 'the photo' : 'the voice note'] : [])];
  const left = rest.length ? `${rest.join(' and ')} stay${rest.length === 1 && !stays.words ? 's' : ''} on the page.` : 'the page is empty without it.';
  return {
    title: what === 'voice' ? 'Remove the voice note?' : 'Remove the photo?',
    message: `${left[0]!.toUpperCase()}${left.slice(1)}${sealed ? '\nOnce you reseal the letter, it can’t come back.' : ''}`,
    confirm: what === 'voice' ? 'Remove audio' : 'Remove photo',
  };
}

/** Giving a letter to a friend. The line is the part people wonder about, and it is why tearing yours out later says who still has one. */
export const GIVE = {
  title: 'Who gets a copy of this letter?',
  line: 'It’s theirs to keep, even if you tear yours out.',
  noFriends: { title: 'There’s nobody to give it to yet', line: 'Add a friend by username or code, and this letter can be theirs too.', confirm: 'Add a friend' },
  signedOut: { title: 'Sign in to give this away', line: 'That’s how it finds the right phone. It goes straight there, and nobody else can read it.', confirm: 'Sign in' },
} as const;

/** Send, naming who gets it while the name fits its half of the sheet. */
export function giveWord(names: readonly string[]): string {
  if (names.length > 1) return `Send to ${names.length}`;
  const first = names[0]?.trim().split(/\s+/)[0] ?? '';
  return first && first.length <= 8 ? `Send to ${first}` : 'Send';
}

export const NOT_DELETED = { title: 'It’s still here', message: 'That one didn’t tear out. Try once more.' } as const;

/** A reminder is the same unwritten letter, already addressed: "Dear Sree," and its first line. */
export const REMINDER_LINES = [
  OPENING.line,
  'what would you hate to have forgotten a year from now?',
  'one line about today. You’ll want it back.',
] as const;

export function dear(name: string): string {
  const first = Array.from(name.trim().split(/\s+/)[0] ?? '').slice(0, 24).join('');
  return first ? `Dear ${first},` : OPENING.hello;
}

/** After a scan (`ScanReview`): what is happening to the page, said once, in its title. */
export const SCAN = {
  reading: 'Reading your page…',
  read: 'Did it read you right?',
  fix: 'Tap a word to put it right.',
  look: 'See your page',
  nothing: 'No words on this one',
  justPhoto: 'It goes on your letter as a photo.',
  swaps: 'A letter holds one photo, so the scan takes the place of yours.',
  getting: (share: number) => `The page reader is on its way, ${Math.round(share * 100)}%. It only comes once.`,
} as const;

/** Writing back to an old letter: said to who you were that day. */
export const REPLY = {
  greeting: (day: string) => `Dear me, back on ${day},`,
  placeholder: 'here’s what you couldn’t know yet…',
} as const;
