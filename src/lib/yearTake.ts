import { monthGrid } from './calendar';
import { daysInMonth, formatLocalDate, type LocalDate } from './dates';
import { seededRng } from './seeded';
import { dayOfYear, type YearScene } from './yearReview';

/**
 * Where every piece of paper lies in the year's take (components/YearTake.tsx): one slip for each day the year has had, one letter for each day written. A place is
 * [middle x, middle y, width, turn], all laid out for this screen; the take only carries the pieces from one place to the next. (Pure, tested.)
 */
export interface Box { x: number; y: number; width: number; height: number }
/** x, y, width and turn (radians), one piece after another. */
type Places = number[];

export interface YearTake {
  /** By scene, with one more in front: where they come in from. */
  slips: Places[];
  letters: Places[];
  /** When each sets off, 0 (first) to 1. */
  slipTurn: number[];
  letterTurn: number[];
  months: { label: number; x: number; y: number }[];
  /** The fullest month's days that weren't written: only their numbers. */
  dates: { day: number; x: number; y: number }[];
  threads: Box[];
  /** The room an opened letter has. */
  card: Box;
  book: Box;
}

/** An envelope's and a slip's height, as shares of their width. */
export const LETTER_TALL = 0.68;
export const SLIP_TALL = 1.24;
/** The diary's cover: how tall for its width. */
const BOOK_TALL = 1.253;
const WEEK = 7;

/** `count` points spread evenly inside a shape (`inside`, in a `width` × `height` box), top to bottom, and how far apart they lie. */
export function fillPoints(inside: (x: number, y: number) => boolean, width: number, height: number, count: number): { points: [number, number][]; pitch: number } {
  const at = (pitch: number) => {
    const points: [number, number][] = [];
    for (let y = pitch / 2; y < height; y += pitch) for (let x = pitch / 2; x < width; x += pitch) if (inside(x, y)) points.push([x, y]);
    return points;
  };
  let [small, large] = [Math.max(width, height) / 400, Math.max(width, height) / 2];
  for (let i = 0; i < 14; i += 1) {
    const middle = (small + large) / 2;
    if (at(middle).length >= count) small = middle; else large = middle;
  }
  const all = at(small);
  if (!all.length) return { points: Array.from({ length: count }, () => [width / 2, height / 2]), pitch: small };
  return { points: Array.from({ length: count }, (_, i) => all[Math.floor((i * all.length) / count)]!), pitch: small };
}

export function yearTake({ width, height, gutter, stage, label, year, scenes, written, numerals, pitch }: {
  width: number; height: number; gutter: number;
  /** Between the words and the buttons. */ stage: { top: number; bottom: number };
  /** The height of a month's name. */ label: number;
  year: number; scenes: readonly YearScene[]; /** Days with a letter, in order. */ written: readonly LocalDate[];
  /** One place for each day in the shape of the year's numerals. */ numerals: readonly (readonly [number, number])[]; pitch: number;
}): YearTake {
  const rng = seededRng(`take:${year}`);
  const either = () => rng.next() * 2 - 1;
  const days = numerals.length;
  const inner = width - gutter * 2;
  const room = stage.bottom - stage.top;
  const middle = stage.top + room / 2;
  const letterOf = new Map(written.map((d, i) => [d, i]));
  const slipOf = written.map((d) => Math.min(days, dayOfYear(d)) - 1);
  const flat = (n: number, place: (i: number) => [number, number, number, number]) => Array.from({ length: n }, (_, i) => place(i)).flat();

  // The year as twelve small months, three across.
  const between = gutter * 0.8;
  const block = room / 4;
  const cell = Math.min((inner - between * 2) / 3 / WEEK, (block - label - between * 0.6) / 6);
  const monthW = cell * WEEK;
  const apart = (inner - monthW * 3) / 2;
  const calendar: [number, number][] = [];
  const months: YearTake['months'] = [];
  for (let m = 1; m <= 12; m += 1) {
    const x = gutter + ((m - 1) % 3) * (monthW + apart);
    const y = stage.top + Math.floor((m - 1) / 3) * block;
    months.push({ label: m, x, y });
    monthGrid(year, m, 0).forEach((week, row) => week.forEach((d, col) => {
      if (d.inMonth) calendar.push([x + (col + 0.5) * cell, y + label + (row + 0.5) * cell]);
    }));
  }
  const inYear = (i: number) => calendar[i] ?? [width / 2, middle];

  // What you've seen waits in a loose pile at the foot, until it is bound.
  const pileW = Math.min(inner * 0.13, room * 0.11);
  const heap = Math.min(3, Math.sqrt(written.length) / 4);
  const pile = written.map((): [number, number, number, number] => {
    const out = (either() + either()) / 2;
    return [width / 2 + out * inner * 0.4, stage.bottom - pileW * (0.4 + rng.next() * heap * (1 - Math.abs(out))), pileW, either() * 0.5];
  });
  const card: Box = { x: gutter, y: stage.top, width: inner, height: room - pileW * (1.1 + heap) };

  const bookW = Math.min(width * 0.6, (room * 0.94) / BOOK_TALL);
  const book: Box = { x: (width - bookW) / 2, y: middle - (bookW * BOOK_TALL) / 2, width: bookW, height: bookW * BOOK_TALL };
  const threads: Box[] = [];
  const dates: YearTake['dates'] = [];

  const lettersAt = (scene: YearScene): Places => {
    switch (scene.kind) {
      case 'year': return flat(written.length, (i) => [...numerals[slipOf[i]!]!, 0, 0] as [number, number, number, number]);
      case 'days': return flat(written.length, (i) => [...inYear(dayOfYear(written[i]!) - 1), cell * 0.86, 0] as [number, number, number, number]);
      case 'run': {
        const n = scene.dates.length;
        // One row while they are large enough to know, then weeks, then as many across as fill the room.
        const across = n <= 5 ? n : n <= 49 ? WEEK : Math.ceil(Math.sqrt((n * inner) / card.height));
        const rows = Math.ceil(n / across);
        const stepX = Math.min(inner / across, inner * 0.36);
        const stepY = Math.min(stepX * 1.05, card.height / rows);
        const w = Math.min(stepX * 0.84, (stepY * 0.86) / LETTER_TALL);
        const top = card.y + (card.height - stepY * rows) / 2;
        const places = new Map<number, [number, number, number, number]>();
        scene.dates.forEach((d, k) => {
          const row = Math.floor(k / across);
          const inRow = Math.min(across, n - row * across);
          const left = (width - stepX * inRow) / 2;
          if (k % across === 0) threads.push({ x: left - gutter * 0.4, y: top + (row + 0.5) * stepY, width: stepX * inRow + gutter * 0.8, height: 0 });
          places.set(letterOf.get(d)!, [left + ((k % across) + 0.5) * stepX, top + (row + 0.5) * stepY, w, either() * 0.09]);
        });
        return flat(written.length, (i) => places.get(i) ?? pile[i]!);
      }
      case 'month': {
        const grid = monthGrid(year, scene.month, 0);
        const across = inner / WEEK;
        const down = Math.min(across * 0.98, card.height / grid.length);
        const top = card.y + (card.height - down * grid.length) / 2;
        const places = new Map<number, [number, number, number, number]>();
        grid.forEach((week, row) => week.forEach((d, col) => {
          if (!d.inMonth) return;
          const x = gutter + (col + 0.5) * across;
          const y = top + (row + 0.5) * down;
          const letter = letterOf.get(d.date);
          if (letter === undefined) dates.push({ day: d.day, x, y });
          else places.set(letter, [x, y, Math.min(across * 0.9, (down * 0.92) / LETTER_TALL), either() * 0.06]);
        }));
        return flat(written.length, (i) => places.get(i) ?? pile[i]!);
      }
      case 'letter': return flat(written.length, (i) => (written[i] === scene.date ? [width / 2, card.y + card.height / 2, inner * 0.46, 0] : pile[i]!));
      case 'bound': return flat(written.length, (i) => {
        const w = book.width * 0.72;
        // In three rows, loosely squared, inside the boards.
        const row = (i % 3) - 1;
        return [width / 2 + either() * book.width * 0.05, middle + row * book.height * 0.24 + either() * book.height * 0.015, w, either() * 0.05];
      });
    }
  };

  const slipW = pitch * 0.76;
  const away = slipOf.length ? new Set(slipOf) : new Set<number>();
  const gone = flat(days, (i) => [...inYear(i), 0, 0] as [number, number, number, number]);
  const start = flat(days, () => [width * (0.5 + either() * 0.9), -height * (0.08 + rng.next() * 0.5), slipW * (1.2 + rng.next()), either() * Math.PI]);
  const letters = scenes.map(lettersAt);
  return {
    slips: [start, ...scenes.map((s): Places => (
      s.kind === 'year' ? flat(days, (i) => [...numerals[i]!, slipW, either() * 0.12] as [number, number, number, number])
        : s.kind === 'days' ? flat(days, (i) => [...inYear(i), away.has(i) ? 0 : cell * 0.3, 0] as [number, number, number, number])
          : gone))],
    letters: [letters[0] ?? [], ...letters],
    slipTurn: Array.from({ length: days }, (_, i) => (i / days) * 0.55 + rng.next() * 0.45),
    letterTurn: written.map((_, i) => (slipOf[i]! / days) * 0.55 + rng.next() * 0.45),
    months, dates, threads, card, book,
  };
}

/** The last part of a move is for the ones that set off late: how much later the last one goes, as a share of the whole. */
const LATE = 0.36;
/** How far a piece swings out of the straight way (share of the way), and how much nearer it comes on it. */
const SWING = 0.16;
const NEARER = 0.4;

/** One piece at `p` (the scene it is at, with a fraction on the way to the next; -1 = not in yet): x, y, width, turn. Read every frame, so it only counts. */
export function pieceAt(places: readonly Places[], turn: readonly number[], i: number, p: number): [number, number, number, number] {
  'worklet';
  const last = places.length - 1;
  const at = Math.min(last, Math.max(0, p + 1));
  const n = Math.min(last - 1, Math.floor(at));
  const from = places[Math.max(0, n)]!;
  const to = places[Math.max(0, n) + 1] ?? from;
  const j = i * 4;
  const raw = Math.min(1, Math.max(0, (at - n - turn[i]! * LATE) / (1 - LATE)));
  const k = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
  const dx = to[j]! - from[j]!;
  const dy = to[j + 1]! - from[j + 1]!;
  const out = Math.sin(Math.PI * k);
  const side = (i % 2 ? 1 : -1) * SWING * out;
  // Only what really travels swings and comes nearer: a piece that stays where it is lies still.
  const far = Math.min(1, (Math.abs(dx) + Math.abs(dy)) / 160);
  return [
    from[j]! + dx * k - dy * side,
    from[j + 1]! + dy * k + dx * side,
    (from[j + 2]! + (to[j + 2]! - from[j + 2]!) * k) * (1 + NEARER * out * far),
    from[j + 3]! + (to[j + 3]! - from[j + 3]!) * k + side * far * 2.4,
  ];
}

/** Days in a year, as dates: the slips. */
export const datesOf = (year: number, count: number): LocalDate[] => Array.from({ length: 12 }, (_, m) => Array.from({ length: daysInMonth(year, m + 1) }, (_d, d) => formatLocalDate({ year, month: m + 1, day: d + 1 }))).flat().slice(0, count);
