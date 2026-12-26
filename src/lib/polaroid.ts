import { textScale } from '../theme/fit';

/**
 * Where a photo memory's words go: on the polaroid's bottom strip when they fit, or on its back with a
 * "P.T.O" on the front. Pure (no React Native), so it is the same at every size and is unit-tested.
 *
 * The strip's handwriting is sized from the polaroid's width (a fixed number of letters per line), so
 * the same memory fits or doesn't fit whether it is drawn as a small pile thumbnail or full page.
 */

/** Letters per line on the strip, and how many lines it holds. */
export const POLAROID_CHARS_PER_LINE = 20;
export const POLAROID_FRONT_LINES = 2;
/** What the front ends with when the words are on the back. */
export const PTO = 'P.T.O';

export interface PolaroidWords {
  /** Words written on the front strip (all of them), or null. */
  front: string | null;
  /** Words written on the back, or null when there is no back. */
  back: string | null;
  /** When the words are on the back: the start of them, shortened to leave room for "… P.T.O". */
  teaser: string | null;
}

/** Lines the text takes when wrapped word by word at `perLine` letters (a long word is broken across lines). */
export function wrappedLines(text: string, perLine: number): number {
  let total = 0;
  for (const paragraph of text.split('\n')) {
    let lines = 1;
    let used = 0;
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      let w = word.length;
      const need = used === 0 ? w : used + 1 + w;
      if (need <= perLine) {
        used = need;
        continue;
      }
      if (used > 0) {
        lines += 1;
        used = 0;
      }
      // A word longer than a line runs onto the next ones.
      while (w > perLine) {
        lines += 1;
        w -= perLine;
      }
      used = w;
    }
    total += lines;
  }
  return total;
}

/** The start of the text, cut at a word and short enough to sit before "… P.T.O" on the strip. */
function teaserOf(text: string, room: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= room) return flat;
  const cut = flat.slice(0, room);
  const space = cut.lastIndexOf(' ');
  return (space > room * 0.5 ? cut.slice(0, space) : cut).trim();
}

/**
 * `voice`: the polaroid has a voice note, whose waveform takes the strip, so any words go on the back
 * (the front then just says "P.T.O").
 */
export function planPolaroidWords(text: string, perLine = POLAROID_CHARS_PER_LINE, frontLines = POLAROID_FRONT_LINES, voice = false): PolaroidWords {
  const words = text.trim();
  if (!words) return { front: null, back: null, teaser: null };
  if (voice) return { front: null, back: words, teaser: null };
  if (wrappedLines(words, perLine) <= frontLines) return { front: words, back: null, teaser: null };
  // Room on the strip for the teaser: all its letters, less "… P.T.O" and a little slack for wrapping.
  const room = perLine * frontLines - (PTO.length + 4) - 4;
  return { front: null, back: words, teaser: teaserOf(words, room) };
}

/**
 * The memory page's card (`MemoryCard`): its words are handwriting this size on this line, inside this padding. The
 * hand's average letter is about this share of its size (Caveat, measured on the phone: "Today, building the" took
 * 0.33 em a letter; a little more here, so a line never runs out of room).
 */
const CARD_HAND_SIZE = 24;
const CARD_HAND_LINE = 28;
const CARD_PAD = 14;
const CARD_HAND_EM = 0.37;
/** Above a photo's words; under a note's date heading (its 16 margin and caption line). */
const CARD_WORDS_GAP = 10;
const CARD_HEAD_LINE = 22;
const CARD_HEAD_GAP = 16;
/** The foot of the card: "P.T.O. ↪" (a 44 dp touch) or just the date. */
export const CARD_TURN_ROW = 44;
const CARD_DATE_ROW = 20;
/** A note (or voice-only) card is this much taller than wide. */
const NOTE_RATIO = 1.2;

export interface MemoryCardSides {
  /** A page that is only a voice: what was said is its words, on the front. */
  spokenOnly: boolean;
  words: PolaroidWords;
  /** Lines the front has room for. */
  frontLines: number;
  /** What was said is written on the back, under the page's words. */
  saidOnBack: boolean;
  /** The back shows something the front doesn't (the rest of the words, or what was said): worth turning over. */
  hasBack: boolean;
  /** The card's height for this width. */
  height: number;
  /** The hand on it and its line, its padding, the gap over a photo's words and under a heading, and how much its print grows with the phone's text. */
  hand: number;
  line: number;
  pad: number;
  wordsGap: number;
  headGap: number;
  print: number;
}

/**
 * What a memory page's card shows on each side, for a card this wide (the memory page and its card both use this, so
 * the page only offers Turn when the back has something new, and words that don't fit the front always get a P.T.O.).
 * A photo's words get two lines under it (the card is made tall enough for them); a note gets as many as its page holds.
 */
export function memoryCardSides(text: string, voiceText: string | null | undefined, picture: boolean, width: number, fontScale = 1): MemoryCardSides {
  const print = textScale(fontScale);
  const hand = CARD_HAND_SIZE * print;
  const line = Math.round(CARD_HAND_LINE * print);
  const dateRow = CARD_DATE_ROW * print;
  const said = voiceText?.trim() ?? '';
  const spokenOnly = !picture && !text.trim() && !!said;
  const inner = width - CARD_PAD * 2;
  const perLine = Math.max(8, Math.floor(inner / (hand * CARD_HAND_EM)));
  const frontLines = picture
    ? 2
    : Math.max(2, Math.floor((width * NOTE_RATIO - CARD_PAD * 2 - CARD_HEAD_LINE * print - CARD_HEAD_GAP - CARD_TURN_ROW) / line));
  const words = planPolaroidWords(spokenOnly ? said : text, perLine, frontLines);
  const saidOnBack = !!said && !spokenOnly;
  const hasBack = !!words.back || saidOnBack;
  const height = !picture
    ? width * NOTE_RATIO
    : text.trim()
      ? CARD_PAD * 2 + inner + CARD_WORDS_GAP + line * 2 + (hasBack ? CARD_TURN_ROW : dateRow)
      : width * 1.18;
  return { spokenOnly, words, frontLines, saidOnBack, hasBack, height, hand, line, print, pad: CARD_PAD, wordsGap: CARD_WORDS_GAP, headGap: CARD_HEAD_GAP };
}
