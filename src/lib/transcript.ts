/**
 * Cleaning up what Whisper wrote (feature 1). Pure, tested in __tests__/transcript.test.ts.
 *
 * Whisper is known to "hallucinate" on short or quiet audio: it gets stuck repeating a word or phrase ("hello, hello,
 * hello, …" sixty times for a three-second hello), or writes a stock line it learned from video subtitles ("Thanks for
 * watching!") over silence. So:
 *  1. stock lines and sound tags ([BLANK_AUDIO], (music), ♪) are dropped;
 *  2. a word or phrase (up to 8 words) said more than twice in a row is kept twice;
 *  3. what's left can't be longer than anyone could say in that time (about 4.5 words a second); past that it's cut.
 */

/** Lines Whisper writes over silence or music (compared without punctuation or case). */
const STOCK_LINES = [
  'thanks for watching',
  'thank you for watching',
  'thank you so much for watching',
  'please subscribe',
  'like and subscribe',
  'subtitles by the amara org community',
  'you',
];

/** Repeats of a word or phrase kept in a row. */
const KEEP_REPEATS = 2;
/** The longest phrase looked for when collapsing repeats. */
const MAX_PHRASE = 8;
/** Faster than anyone speaks: words a second, plus a few for a short clip. */
const WORDS_PER_SECOND = 4.5;
const SPARE_WORDS = 4;

const bare = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');

/** Keeps at most KEEP_REPEATS of a word or phrase repeated in a row (longer phrases first). */
export function collapseRepeats(words: readonly string[]): string[] {
  let out = [...words];
  for (let n = MAX_PHRASE; n >= 1; n--) {
    const next: string[] = [];
    let i = 0;
    while (i < out.length) {
      const phrase = out.slice(i, i + n).map(bare).join(' ');
      let times = 1;
      while (i + (times + 1) * n <= out.length && out.slice(i + times * n, i + (times + 1) * n).map(bare).join(' ') === phrase) times++;
      if (times > KEEP_REPEATS && phrase.trim()) {
        next.push(...out.slice(i, i + KEEP_REPEATS * n));
        i += times * n;
      } else {
        next.push(out[i]!);
        i++;
      }
    }
    out = next;
  }
  return out;
}

/** The transcript as it should be kept ('' when nothing real was said). `ms` is the recording's length, if known. */
export function cleanTranscript(text: string, ms?: number | null): string {
  let words = text
    .replace(/\[[^\]]*\]|\([^)]*\)|♪+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  words = collapseRepeats(words);
  let out = words.join(' ').trim();
  if (STOCK_LINES.includes(out.toLowerCase().replace(/[^\p{L}\s]/gu, '').replace(/\s+/g, ' ').trim())) return '';
  if (ms && ms > 0) {
    const most = Math.ceil((ms / 1000) * WORDS_PER_SECOND) + SPARE_WORDS;
    const all = out.split(' ');
    if (all.length > most) out = all.slice(0, most).join(' ').replace(/[,;:]$/, '') + '…';
  }
  // A trailing comma left by a collapsed run reads better as a full stop.
  return out.replace(/,$/, '.');
}

/** How long after a recording its words can be corrected (the user's call, 2026-12-14). */
export const EDIT_WORDS_MS = 24 * 60 * 60 * 1000;

/**
 * Whether what was said on a page's tape can still be corrected: for 24 hours after it was recorded. The page doesn't
 * store when its voice was recorded, so `fileTime` is the recording file's time; a voice is only ever recorded on the
 * page's own day, so the time is capped at that day's end (a file restored from Drive later carries its download time).
 * Without a file time, the end of the page's day counts.
 */
export function canEditWords(localDate: string, fileTime: number | null, now: number): boolean {
  const [y, m, d] = localDate.split('-').map(Number);
  if (!y || !m || !d) return false;
  const dayEnd = new Date(y, m - 1, d + 1).getTime();
  const recorded = fileTime == null ? dayEnd : Math.min(fileTime, dayEnd);
  return now < recorded + EDIT_WORDS_MS;
}

/** Spoken words go on after whatever is written: a space on the same line, none after a line of their own. */
export function addSpokenWords(now: string, words: string): string {
  if (!now.trim()) return words;
  return /\n\s*$/.test(now) ? now.replace(/[ \t]+$/, '') + words : `${now.trimEnd()} ${words}`;
}
