import type { Spot } from './charmCollection';
import { colors, deep } from './charmDesigns';

/**
 * Where the modelled charms belong: the shelf's (0–5) stand on a board, the diary's (6–11) are fitted to its cover. Pure, tested in __tests__/charmWorn.test.ts.
 */

/** Its color for the tint layer: as the enamel looks in the room, between the edition and its shade. */
export const dye = (edition: number) => {
  const [a, b] = [colors[edition]!, deep[edition]!];
  return '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * 0.65 + parseInt(b.slice(i, i + 2), 16) * 0.35).toString(16).padStart(2, '0')).join('');
};

/** How far a shelf charm's foot is above its picture's lower edge, as a share of the picture. */
export const SHELF_FOOT = 0.04;

/** The part of its picture each shelf charm really fills, left to right, over all its forms (so growing never moves its neighbours). The rest is empty air. */
export const SHELF_BOX: Record<number, readonly [number, number]> = { 0: [0.01, 0.99], 1: [0.11, 0.8], 2: [0.18, 0.82], 3: [0.06, 0.94], 4: [0.06, 0.94], 5: [0.09, 0.91] };
export interface ShelfPlace { /** The room it takes on the board. */ width: number; /** How far its picture starts before that room. */ before: number }
/**
 * Shelf charms standing side by side in the room beside a diary: as big as fits, but always lower than the diary (`tallest`), so the year stays the first thing
 * seen. They stand by what is drawn, not by their pictures' squares.
 */
export function shelfPlaces(designs: readonly number[], room: number, gap: number, tallest: number): { size: number; width: number; places: ShelfPlace[] } {
  const boxes = designs.map((d) => SHELF_BOX[d] ?? ([0, 1] as const));
  const filled = boxes.reduce((sum, [l, r]) => sum + r - l, 0);
  const size = filled ? Math.max(0, Math.min(tallest, (room - gap * designs.length) / filled)) : 0;
  return { size, width: size * filled + gap * designs.length, places: boxes.map(([l, r]) => ({ width: (r - l) * size, before: l * size })) };
}
/**
 * How many of them stand beside the diary; the rest go on the empty shelf over it (`above`: its room, 0 when there is none). As many beside it as can still be a
 * good size (`least`); past that, whichever split leaves them biggest. All are drawn to one scale.
 */
export function shelfSplit(designs: readonly number[], beside: number, above: number, gap: number, tallest: number, least: number): { below: number; size: number } {
  const at = (below: number) => {
    const size = shelfPlaces(designs.slice(0, below), beside, gap, tallest).size;
    return { below, size: below < designs.length ? Math.min(size, shelfPlaces(designs.slice(below), above, gap, tallest).size) : size };
  };
  const all = at(designs.length);
  if (!designs.length || !above || all.size >= least) return all;
  const splits = Array.from({ length: designs.length }, (_, i) => at(designs.length - i));
  return splits.find((s) => s.size >= least) ?? splits.reduce((best, s) => (s.size > best.size ? s : best));
}
/** Where a charm stands: which shelf (from the top) and its middle, along the case. */
export interface Stand { row: number; x: number }
type Room = { from: number; to: number };

/**
 * Every shelf charm's place. One with a `spot` (put there by hand) stands there, or as near as there is room; the ones beside it make way. The rest: with none
 * put anywhere, beside this year's diary at the right and what is too many on the shelf over it; otherwise in the widest gap. `held` is the one being set down:
 * it is the one that gives way when a shelf is full.
 */
export function standCharms(charms: readonly { design: number; spot?: Spot }[], rooms: readonly Room[], { home, width, gap, tallest, least }: { home: number; width: number; gap: number; tallest: number; least: number }, held = -1): { size: number; places: Stand[] } {
  const [own, over] = [rooms[home], rooms[home - 1]];
  if (!charms.length || !own) return { size: 0, places: charms.map(() => ({ row: home, x: 0 })) };
  const split = shelfSplit(charms.map((c) => c.design), own.to - own.from, over ? over.to - over.from : 0, gap, tallest, least);
  let size = split.size;
  // The shelves' free parts can be too broken up for charms placed by hand: then all of them are a little smaller.
  for (let i = 0; i < 40; i++, size *= 0.94) {
    const places = standAt(charms, rooms, home, width, gap, size, split.below, held);
    if (places) return { size, places };
  }
  return { size, places: charms.map(() => ({ row: home, x: own.to })) };
}

function standAt(charms: readonly { design: number; spot?: Spot }[], rooms: readonly Room[], home: number, width: number, gap: number, size: number, below: number, held: number): Stand[] | null {
  const wide = charms.map(({ design }) => { const [l, r] = SHELF_BOX[design] ?? [0, 1]; return (r - l) * size; });
  const shelves: { i: number; x: number }[][] = rooms.map(() => []);
  const free = rooms.map((r) => r.to - r.from);
  const add = (i: number, row: number, x: number) => {
    if (free[row]! < wide[i]! - 0.01) return false;
    shelves[row]!.push({ i, x });
    free[row]! -= wide[i]! + gap;
    return true;
  };
  const nearest = (row: number) => rooms.map((_, r) => r).sort((a, b) => Math.abs(a - row) - Math.abs(b - row));
  const order = charms.map((_, i) => i).filter((i) => i !== held).concat(held >= 0 ? [held] : []);
  for (const i of order) {
    const spot = charms[i]!.spot;
    if (spot && !nearest(home + spot.shelf).some((row) => add(i, row, spot.x * width))) return null;
  }
  const loose = order.filter((i) => !charms[i]!.spot);
  if (loose.length === charms.length) {
    let right = rooms[home]!.to;
    for (let i = below - 1; i >= 0; i--) { if (!add(i, home, right - wide[i]! / 2)) return null; right -= wide[i]! + gap; }
    let left = rooms[home - 1]?.from ?? 0;
    for (let i = below; i < charms.length; i++) { if (!add(i, home - 1, left + wide[i]! / 2)) return null; left += wide[i]! + gap; }
  } else for (const i of loose) if (!nearest(home).some((row) => add(i, row, widestGap(rooms[row]!, shelves[row]!.map((s) => ({ from: s.x - wide[s.i]! / 2, to: s.x + wide[s.i]! / 2 })))))) return null;

  const places: Stand[] = charms.map(() => ({ row: home, x: 0 }));
  shelves.forEach((shelf, row) => {
    const room = rooms[row]!;
    shelf.sort((a, b) => a.x - b.x);
    // Left to right, each clear of the one before; then back from the right end, so the last ones stay on the board.
    let edge = room.from;
    for (const s of shelf) { s.x = Math.max(s.x, edge + wide[s.i]! / 2); edge = s.x + wide[s.i]! / 2 + gap; }
    edge = room.to;
    for (const s of [...shelf].reverse()) { s.x = Math.min(s.x, edge - wide[s.i]! / 2); edge = s.x - wide[s.i]! / 2 - gap; places[s.i] = { row, x: s.x }; }
  });
  return places;
}

function widestGap(room: Room, taken: Room[]): number {
  let [best, middle, edge] = [-1, (room.from + room.to) / 2, room.from];
  for (const t of [...taken.sort((a, b) => a.from - b.from), { from: room.to, to: room.to }]) {
    if (t.from - edge > best) { best = t.from - edge; middle = (t.from + edge) / 2; }
    edge = Math.max(edge, t.to);
  }
  return middle;
}

/** The board something let go of here comes down on: the nearest one, and from the very middle the lower. */
export function boardUnder(rooms: readonly { foot: number; height: number }[], foot: number): number {
  const row = rooms.findIndex((r) => r.foot >= foot - r.height * 0.45);
  return row < 0 ? rooms.length - 1 : row;
}

/** The cover the diary's charms were modelled on, and each picture's box on it (left, top, width, height). 24 is the lower corner. */
export const COVER = { width: 136, height: 188 } as const;
export const LOWER_CORNER = 24;
export const DIARY_BOX: Record<number, readonly [number, number, number, number]> = {
  6: [12, -8, 38, 254], 7: [90, 74, 66, 66], 8: [96, -5, 46, 46], 9: [38, 132, 72, 72], 10: [120, 18, 40, 156], 11: [-5, -6, 40, 200], [LOWER_CORNER]: [96, 147, 46, 46],
};
/** Back to front: the binding, what runs along it, the corners, the seal, then the strap and the pen in its loop. */
const DIARY_ORDER = [11, 6, 8, LOWER_CORNER, 9, 7, 10] as const;
/** What is fixed to the free edge stays on it whatever the cover's proportions; what is bound at the back stays there; the seal keeps to its middle. */
const SIDE: Record<number, 'left' | 'middle' | 'right'> = { 6: 'left', 11: 'left', 9: 'middle', 7: 'right', 8: 'right', 10: 'right', [LOWER_CORNER]: 'right' };

export interface Place { picture: number; design: number; left: number; top: number; width: number; height: number }
/** The diary charms on a cover of this size, never stretched: scaled by its height and held to the edge they belong to. */
export function coverPlaces(designs: readonly number[], width: number, height: number): Place[] {
  const k = height / COVER.height;
  return DIARY_ORDER.flatMap((picture) => {
    const design = picture === LOWER_CORNER ? 8 : picture;
    if (!designs.includes(design)) return [];
    const [x, y, w, h] = DIARY_BOX[picture]!;
    const side = SIDE[picture];
    const left = side === 'left' ? x * k : side === 'right' ? width - (COVER.width - x) * k : width * ((x + w / 2) / COVER.width) - (w / 2) * k;
    return [{ picture, design, left, top: y * k, width: w * k, height: h * k }];
  });
}

/** A small pin for every day written, on a line that is really there (a rim, a rail, a dial), as shares of the picture. */
type Line = { from: readonly [number, number]; to: readonly [number, number]; /** How far its middle hangs below its ends. */ bow?: number; size: number; tone: string };
type Ring = { at: (stage: number) => readonly [number, number, number]; size: number; tone: string };
const [BRASS, INK] = ['#e9bd66', '#5d3813'];
export const PINS: Record<number, Line | Ring> = {
  0: { from: [0.15, 0.795], to: [0.85, 0.795], bow: 0.022, size: 0.0065, tone: BRASS },
  1: { from: [0.27, 0.935], to: [0.67, 0.935], bow: 0.022, size: 0.005, tone: BRASS },
  // Its days are the marks round the dial; the desk clock it starts as sits lower.
  2: { at: (stage) => (stage ? [0.5, 0.463, 0.186] : [0.5, 0.717, 0.182]), size: 0.0046, tone: INK },
  3: { from: [0.22, 0.95], to: [0.78, 0.95], bow: 0.022, size: 0.006, tone: BRASS },
  4: { from: [0.28, 0.952], to: [0.715, 0.952], bow: 0.02, size: 0.005, tone: BRASS },
  5: { from: [0.12, 0.952], to: [0.88, 0.952], size: 0.006, tone: BRASS },
  6: { from: [0.489, 0.11], to: [0.489, 0.7], size: 0.011, tone: BRASS },
  7: { from: [0.2, 0.145], to: [0.56, 0.145], size: 0.0045, tone: BRASS },
  8: { from: [0.3, 0.135], to: [0.7, 0.135], size: 0.0052, tone: INK },
  9: { at: () => [0.501, 0.486, 0.175], size: 0.0052, tone: BRASS },
  10: { from: [0.61, 0.44], to: [0.61, 0.72], size: 0.011, tone: BRASS },
  11: { from: [0.755, 0.09], to: [0.755, 0.91], size: 0.011, tone: BRASS },
};
/** Where the pins of the first `days` days sit (31 fill the line). */
export function pinsAt(design: number, days: number, stage: number): { x: number; y: number }[] {
  const line = PINS[design];
  if (!line) return [];
  return Array.from({ length: days }, (_, i) => {
    if ('at' in line) {
      const [x, y, r] = line.at(stage);
      const a = (i / 31) * 2 * Math.PI;
      return { x: x + Math.sin(a) * r, y: y - Math.cos(a) * r };
    }
    const t = i / 30;
    return { x: line.from[0] + (line.to[0] - line.from[0]) * t, y: line.from[1] + (line.to[1] - line.from[1]) * t + 4 * (line.bow ?? 0) * t * (1 - t) };
  });
}
