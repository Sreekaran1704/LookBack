/**
 * Sizes that work themselves out from the room and the phone's text size, instead of numbers tuned on one phone
 * (CLAUDE.md, "Nothing fixed"). Pure, tested; components read them through `hooks/useFit.ts`.
 *
 * Words that must sit on something drawn (ruled lines, a coin) are sized here and drawn with `allowFontScaling={false}`:
 * the lines are drawn from the same number, so the two can't drift apart when the text grows.
 */

/** The phone's text size, kept to what a drawn page can hold. */
const MIN_TEXT = 0.85;
const MAX_TEXT = 1.6;
export function textScale(fontScale: number): number {
  if (!Number.isFinite(fontScale) || fontScale <= 0) return 1;
  return Math.min(MAX_TEXT, Math.max(MIN_TEXT, fontScale));
}

/** Whole lines that fit in `room`, never fewer than `min`. */
export function linesThatFit(room: number, line: number, min = 1): number {
  return line > 0 && Number.isFinite(room) ? Math.max(min, Math.floor(room / line)) : min;
}

/** Home's open diary, in proportions of a spread this wide (the drawing's own units, not dp). */
const SPREAD_UNITS = 331;
const SPREAD_RATIO = 0.74;
/** Lines the right page always has room for: the opening line, wrapped, and one to spare. */
const SPREAD_MIN_LINES = 5;

export interface DiaryFit {
  /** The spread's height: its own shape, or taller when big text needs it. */
  height: number;
  pageW: number;
  pageH: number;
  cover: number;
  stack: number;
  /** One ruled line, and the hand written on it. */
  gap: number;
  hand: number;
  hello: number;
  date: number;
  dateLine: number;
  foot: number;
  footLine: number;
  /** Where the first rule sits down the page: just under the first written line. */
  firstRule: number;
  lines: number;
}

export function diaryFit(width: number, fontScale: number, pad: number, afterDate: number): DiaryFit {
  const k = width / SPREAD_UNITS;
  const t = k * textScale(fontScale);
  const gap = Math.round(22 * t);
  const cover = 7 * k;
  const stack = 4 * k;
  const dateLine = Math.round(18 * t);
  const footLine = Math.round(20 * t);
  const around = pad * 2 + dateLine + footLine + afterDate * 2;
  const height = Math.max(width * SPREAD_RATIO, cover * 2 + stack + around + gap * SPREAD_MIN_LINES);
  const pageH = height - cover * 2 - stack;
  return {
    height, pageH, pageW: (width - cover * 2) / 2, cover, stack, gap, hand: 19 * t, hello: 21 * t, date: 13 * t, dateLine,
    foot: 15 * t, footLine, firstRule: pad + dateLine + afterDate + gap * 0.86,
    lines: linesThatFit(pageH - around, gap, SPREAD_MIN_LINES),
  };
}

/** A letter's own page (`DiaryPage`), in proportions of a page this wide. */
const PAGE_UNITS = 320;
export const PAGE = { marginAt: 18, left: 30, right: 18, top: 16, bottom: 18, gap: 10 } as const;
const SMALLEST_HAND = 17;

/** A sheet of letter paper: its height as a share of its width. A short letter still lies on a whole one. */
const SHEET_RATIO = 1.1;
export function letterPageFit(width: number, fontScale: number) {
  const k = width / PAGE_UNITS;
  const text = textScale(fontScale);
  const hand = Math.max(SMALLEST_HAND, 23 * k) * text;
  const date = 16 * Math.max(0.8, k) * text;
  const dateLine = date * 1.3;
  const line = Math.round(hand * (28 / 23));
  const frame = (PAGE.top + PAGE.bottom + PAGE.gap) * k + dateLine;
  return {
    k, hand, date, dateLine, line,
    /** The page's height without its words. */
    frame,
    /** The ruled lines of a whole sheet. */
    sheetLines: linesThatFit(width * SHEET_RATIO - frame, line),
  };
}

/** A day's coin, for the width a day gets; its number is stamped to its size. */
export function coinFit(dayWidth: number) {
  const size = Math.round(dayWidth * 0.66);
  return { size, number: size * 0.5, missed: size * 0.43, bar: Math.max(2, size * 0.11), rim: size * 0.1 };
}

/** A diary's spine this tall and the case it stands in: everything on and round it, in shares of the tallest spine. */
export function shelfFit(spineMax: number) {
  return {
    /** Between two diaries, in from the sides, the case's frame, a board's edge, and how far back a diary stands on it. */
    gap: spineMax * 0.016,
    /** A charm at its biggest (its picture), clearly lower than a diary, the size under which one is lost beside it, and the air between two of them. */
    ornament: spineMax * 0.66, ornamentLeast: spineMax * 0.52, ornamentGap: spineMax * 0.035,
    inset: spineMax * 0.105, frame: spineMax * 0.058, board: spineMax * 0.053, stand: spineMax * 0.032,
    /** The room over a spine for what pokes out of it (a ribbon, a photo), and that photo's width. */
    stick: Math.round(spineMax * 0.074), photo: spineMax * 0.142,
  };
}

/** The letter You opens with, a share of its width: the stamp with the same margin on its three sides, and the name, its stroke and the username level with its middle. */
export function addressFit(width: number, fontScale: number) {
  const k = width / 320;
  const t = k * Math.min(ENVELOPE_TEXT, textScale(fontScale));
  const [side, stamp] = [20 * k, 136 * k];
  return {
    /** The fine rule round the paper, that far in, and the pen's stroke under the name. */
    rule: 6.4 * k, stroke: 15 * t,
    side, stamp, height: stamp + side * 2, name: 38 * t, nameLine: 46 * t, handle: 16 * t, handleLine: 25 * t,
    /** The lines end short of the stamp (it is 64 wide for 72 tall). */
    address: width - side * 3 - (stamp * 64) / 72,
  };
}

/**
 * How big a name can be written to end on its line. Android measures Caveat too short and cuts the last letter off, so its real width is reckoned here:
 * up to 0.42 of its size a letter, 0.62 for a capital or a wide one, and a little for the last one's tail.
 */
export function nameOnLine(name: string, size: number, room: number): number {
  const ems = [...name].reduce((sum, c) => sum + (/[a-zà-ÿ .'’-]/.test(c) && !/[mw]/.test(c) ? 0.42 : c.charCodeAt(0) > 0x24f ? 1 : 0.62), 0.4);
  return Math.min(size, room / ems);
}

/** How long the pen's stroke under a name is: about as long as the name as it is really written (narrower than `nameOnLine` reckons), never a stub. */
export function strokeUnder(name: string, size: number, room: number): number {
  const ems = [...name].reduce((sum, c) => sum + (/[a-zà-ÿ .'’-]/.test(c) && !/[mw]/.test(c) ? 0.36 : c.charCodeAt(0) > 0x24f ? 1 : 0.56), 0.1);
  return Math.min(room, Math.max(room * 0.45, size * ems));
}

/** A pen's stroke w × h: out to the right, thick in its middle, and a short way back under itself. */
export function penStroke(w: number, h: number): string {
  const p = (x: number, y: number) => `${Math.round(x * w * 100) / 100} ${Math.round(y * h * 100) / 100}`;
  return `M${p(0, 0.44)}C${p(0.3, 0.12)} ${p(0.75, 0.03)} ${p(1, 0.26)}C${p(0.8, 0.3)} ${p(0.46, 0.44)} ${p(0.34, 0.68)}C${p(0.46, 0.57)} ${p(0.6, 0.53)} ${p(0.72, 0.62)}C${p(0.58, 0.63)} ${p(0.42, 0.74)} ${p(0.27, 0.93)}C${p(0.21, 0.9)} ${p(0.25, 0.6)} ${p(0.46, 0.38)}C${p(0.32, 0.33)} ${p(0.14, 0.38)} ${p(0, 0.44)}Z`;
}

/** Look's letter with the cassette on it: all of it shares of its width, the two written lines clear of the cassette. */
export function lookFit(width: number) {
  const k = width / 331;
  const [margin, top, line, cassette] = [18 * k, 8 * k, 32 * k, 160 * k];
  const height = top + line * 2 + 10 * k + cassette * 0.63 + margin;
  return { margin, top, line, cassette, height, hand: 23 * k, lines: Math.floor((height - top - margin * 0.6) / line) };
}

/** A row of small sealed envelopes sharing a width: how big each is, where its flap ends, and its seal and rule. */
export function paperEnvelopeFit(width: number, count: number) {
  const gap = width * 0.036;
  const each = Math.max(0, (width - gap * (count - 1)) / count);
  const height = each * 0.7;
  return { width: each, height, tip: height * 0.6, seal: each * 0.34, foil: each * 0.055, corner: each * 0.05 };
}

/**
 * What's inside, a card in the deck: the room over it for the thing standing in it, in what the page has left (`room`) once the card's words have theirs, and how
 * much of each card behind shows under the one above. With no room left the thing stays big enough to know, and the page scrolls.
 */
export function insideFit(width: number, room: number, words: number) {
  const lie = width * 0.03;
  return { lie, stage: Math.round(Math.min(width * 0.86, Math.max(width * 0.48, room - words - lie * 3))) };
}

/** The width an envelope's drawing was proportioned at. */
const ENVELOPE_UNITS = 265;
/** An envelope can take a larger hand, but only as far as its address still fits beside the stamp. */
const ENVELOPE_TEXT = 1.25;
/** A sealed envelope from your past self, every part a share of its width; its writing also follows the phone's text size. */
export function envelopeFit(width: number, fontScale: number) {
  const k = width / ENVELOPE_UNITS;
  const t = k * Math.min(ENVELOPE_TEXT, textScale(fontScale));
  return {
    k, corner: 4 * k, foil: 7 * k, foilInner: 10 * k, tuck: 14 * k, seal: width * 0.135,
    stamp: 46 * k, stampHeight: 53 * k, stampSide: 12 * k, stampEdge: 3 * k, postmark: 44 * k,
    left: 28 * k, foot: 11 * k, name: 22 * t, nameLine: 24 * t, day: 15 * t, dayLine: 18 * t, year: 15 * k, mark: 8.5 * k,
  };
}

/**
 * Chatter's comic: the two of you at the foot of one scene, facing each other, what they said over them the whole width, your balloon between you. `column` is where the friend
 * rows' names start, which the people are sized from; a few words are lettered larger than many; the panel is as tall as what it holds.
 */
/**
 * The two people leaning over the friends' card on Chatter, on a column this wide. `head`: how far one stands up over the edge; `eyes`: what shows of the one who has
 * ducked, down to their eyes; the balloon stands clear of those (`over`) and beside whoever speaks (`beside`). `stage` holds the longest one, `lines` high.
 */
export function peekFit(width: number, fontScale: number) {
  const k = Math.floor(width) / 331;
  const t = k * Math.min(ENVELOPE_TEXT, textScale(fontScale));
  const [head, tail, pad, lines] = [68 * k, 12 * k, 12 * k, 3];
  const [hand, line, eyes] = [21 * t, Math.round(21 * t * 1.18), head * 0.55];
  const over = eyes + 4 * k;
  return {
    head, eyes, over, tail, pad, round: 13 * k, lines, hand, line, in: 16 * k, finger: 6.5 * k,
    beside: 16 * k + head + tail * 0.75,
    /** Something held up: how tall, and how far it stands out of its balloon. */
    thing: 46 * k, out: 14 * k,
    stage: Math.ceil(over + pad * 0.9 + 20 * t + line * lines + 6 * k),
  };
}

/**
 * The same scene on the home screen, where the person chose its size: the two of you take under half its height, the words get what's left. `thing`: something stands out over its top edge.
 */
export function widgetComicFit(width: number, height: number, fontScale: number, thing: boolean, letters = 0) {
  const k = Math.min(1.35, Math.max(0.72, width / 331));
  const t = Math.min(ENVELOPE_TEXT, textScale(fontScale));
  const them = Math.round(Math.min(width * 0.29, height * 0.38, 120));
  const [side, tail, pad] = [14 * k, 12 * k, 11 * k];
  const [rise, head] = [thing ? Math.min(14 * k, height * 0.07) : 0, 27 * t];
  /** The room over the two of you. */
  const tall = height - rise - them - 4;
  const room = tall - head - 8 * k - pad - tail * 0.8;
  const holds = (size: number) => Math.max(1, Math.min(6, Math.floor(room / (size * 1.2 * t))));
  // The largest lettering their words fit in, so a short line fills a tall card and a long one still reads.
  const hand = [32, 27, 23].find((size) => size * 1.2 * t <= room && holds(size) >= Math.ceil((letters * size * t * 0.42) / (width * 0.7))) ?? 20;
  return {
    k, them, you: Math.round(them * 0.8), side, tail, pad, round: 13 * k, rise, tall, head,
    // As big as the room over them allows, and never past what leaves its words a place beside it.
    thing: Math.min(width * 0.27, (tall + rise - 6) / 1.62),
    hand, lines: holds(hand),
    mineLines: them >= 78 * t ? 2 : 1,
  };
}

export function comicFit(width: number, column: number, fontScale: number, letters: number) {
  const k = Math.floor(width) / 331;
  const t = k * Math.min(ENVELOPE_TEXT, textScale(fontScale));
  // You stand a little further off: your side is not what the panel is for.
  const [them, you] = [column * 1.16, column * 0.92];
  const hand = (letters <= 18 ? 28 : letters <= 60 ? 22 : 19) * t;
  const [side, tail] = [14 * k, 13 * k];
  return {
    them, you, side, tail, foot: 10 * k, round: 13 * k, pad: 12 * k, hand, line: Math.round(hand * 1.2), lines: 3,
    mine: 19 * t, mineLine: Math.round(19 * t * 1.2),
    /** The room for your balloon, between the two of you. */
    between: Math.floor(width) - them - you - tail * 1.4,
    /** How far something handed over the panel's edge stands out of it, and how tall such things are. */
    rise: 15 * k, thing: 62 * k,
    /** How much of the talk is in sight at once, and the most of it for something long: it scrolls back from there. */
    talk: 124 * k, talkMost: 210 * k,
  };
}
