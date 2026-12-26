import type { SpineLight } from '../lib/windowLight';
import { mixHex, withAlpha, yearPaletteIndex } from './yearColors';

/**
 * How a year's diary is bound (2026-12-24, the user: a hardcover diary, not cloth: smooth stiff boards with the year stamped into them in foil; no leather, no stripe, no label). This year's is the diary lying open on Home, so it is the theme's own color; a past year keeps its own, as a seventies color
 * with a little of the theme's in it, so the shelf is one series. Pure, tested in __tests__/roles.test.ts.
 */
/** In the order of the year colors: coral → brick, teal → petrol, amber → tobacco, violet → plum, lime → olive. */
const YEAR_COVERS = ['#86291F', '#0F5359', '#83490C', '#53306F', '#44541A'] as const;
const THEME_SHARE = 0.06;
/** What is inside: the endpaper and the stained edges of the pages, in the year's color grown lighter. Seen only as the book opens. */
const YEAR_INSIDES = ['#DB8474', '#6FB0AA', '#DBA85A', '#A893D0', '#A7B868'] as const;

export function volumeColor(year: number, age: number, themeColor: string): string {
  if (age <= 0) return themeColor;
  return mixHex(YEAR_COVERS[yearPaletteIndex(year)] ?? YEAR_COVERS[0], themeColor, THEME_SHARE);
}

/** The endpaper (and page edges) of a year; `room` is the page's own dark by lamplight, which lies on it too. */
export const endpaper = (year: number, room?: string, metal?: string) => {
  // This year's diary still wears the app's paper, so inside it is that paper's own metal grown pale (`metal`), not a year's color.
  const inside = metal ? mixHex(metal, '#FFFFFF', 0.3) : YEAR_INSIDES[yearPaletteIndex(year)] ?? YEAR_INSIDES[0];
  return room ? mixHex(inside, room, 0.09) : inside;
};

/** The year's foil: the theme's metal, paler on a past year's cover, which wasn't chosen with it. */
export const yearFoil = (age: number, metal: string) => (age <= 0 ? metal : mixHex(metal, '#F3EBDD', 0.45));

/**
 * How round a diary's corners are, everywhere one shows (2026-12-23, the user: no sharp edges), from the width of its closed cover: the boards', and the pages'
 * just inside them, a little less. `spineCorner` is the bound edge's, from the spine's own width.
 */
export const bookCorners = (width: number) => ({ board: Math.round(width * 0.1), leaf: Math.round(width * 0.075) });
export const spineCorner = (width: number) => Math.round(width * 0.16);

export type Face = 'spine' | 'cover';
/** One numeral's box in the pressed pictures (dp as modelled, `scripts/blender/digit-shapes.py`), the type's size there, and the face it was made for. */
export const YEAR_SHEET = {
  spine: { width: 38, height: 30, type: 42, across: 57, down: 156 },
  cover: { width: 42, height: 56, type: 62, across: 150, down: 188 },
} as const;
/** How wide each numeral is, 0 to 9, as a share of the type's size. */
const WIDTHS = [0.501, 0.391, 0.443, 0.435, 0.474, 0.45, 0.495, 0.429, 0.495, 0.489] as const;
/** The room between numerals (a share of the type's size), how large the year is set, and its middle on the face (shares). */
const APART = 0.03;
const SET = { spine: { size: 0.64, x: 0.5, y: 0.45 } } as const;
/** The front (2026-12-24, the user: not boring, and no decoration): the year is the design, two numerals over two and large; the century pressed blank, the year in foil. */
const FRONT = { size: 1.52, x: 0.545, rows: [0.31, 0.67] } as const;

export interface Pressed { digit: number; x: number; y: number; scale: number; /** Pressed without foil. */ blank?: boolean }
/** How many pages, across the foot of the spine: the cover's upright numerals, small (type size as a share of the spine's width), middle at `y`. */
const COUNT = { size: 0.29, widest: 0.72, y: 0.86 } as const;

/** Where each numeral of the year goes: up the spine from its foot, or in two rows on the cover. */
export function yearPressed(face: Face, year: number, width: number, height: number): Pressed[] {
  const sheet = YEAR_SHEET[face];
  if (face === 'cover') {
    const scale = Math.min(width / sheet.across, height / sheet.down) * FRONT.size;
    return FRONT.rows.flatMap((y, row) => setNumerals('cover', `${year}`.slice(row * 2, row * 2 + 2), scale, width * FRONT.x, height * y).map((d) => ({ ...d, blank: row === 0 })));
  }
  const at = SET[face];
  return setNumerals(face, year, Math.min(width / sheet.across, height / sheet.down) * at.size, width * at.x, height * at.y);
}
/** The count, pressed with the same die as the year; a long one is set smaller to stay on the spine. */
export function countPressed(count: number, width: number, height: number): Pressed[] {
  const { type } = YEAR_SHEET.cover;
  const wide = [...`${count}`].reduce((sum, d) => sum + (WIDTHS[Number(d)] ?? 0.5) + APART, 0);
  return setNumerals('cover', count, (width * Math.min(COUNT.size, COUNT.widest / wide)) / type, width / 2, height * COUNT.y);
}
function setNumerals(face: Face, number: number | string, scale: number, cx: number, cy: number): Pressed[] {
  const sheet = YEAR_SHEET[face];
  const digits = [...`${number}`].map(Number);
  const wide = digits.map((d) => (WIDTHS[d] ?? 0.5) * sheet.type * scale);
  const gap = APART * sheet.type * scale;
  let run = -(wide.reduce((sum, w) => sum + w, 0) + gap * (digits.length - 1)) / 2;
  return digits.map((digit, i) => {
    const middle = run + (wide[i] ?? 0) / 2;
    run += (wide[i] ?? 0) + gap;
    return { digit, scale, x: cx + (face === 'cover' ? middle : 0), y: cy - (face === 'spine' ? middle : 0) };
  });
}

/** The lamp over a shelf: how much of its warm white lies on the head of a diary under it, and in the foil nearest it. */
export const LAMP_WHITE = '#FFEFD8';
export const LAMP_POOL = 0.2;
const FOIL_CATCH = 0.75;
/** The foil at `y` down a spine `height` tall: the numeral nearest the lamp catches most of it. */
export const foilAt = (foil: string, y: number, height: number, lamp = 0) => mixHex(foil, '#FFF6E2', FOIL_CATCH * lamp * Math.max(0, 1 - y / (height * 0.62)));

/**
 * The light on a spine standing in the case (2026-12-24, the user: flat and dull before). Smooth covers over a rounded back: the lamp pools on its head, a soft
 * band of light runs down where the back turns to it, both edges and the foot turn away into shade, and the window behind grazes the edge nearest its light.
 */
export function inTheCase({ side, edge, color, lamp }: SpineLight): string {
  const [left, right] = [edge * (0.5 - side * 0.5), edge * (0.5 + side * 0.5)];
  const lit = mixHex(color, LAMP_WHITE, lamp);
  const [shade, band, pool] = [0.3 + 0.24 * lamp, 0.09 + 0.06 * lamp, LAMP_POOL * lamp + 0.1 * (1 - lamp)];
  const dark = (a: number) => withAlpha('#000000', a);
  // The band stands towards the sun or the moon, a little left of the middle by lamplight.
  const at = 42 + side * 14 * (1 - lamp) - 4 * lamp;
  return [
    `linear-gradient(90deg, ${withAlpha(color, left)} 0%, ${withAlpha(color, left * 0.3)} 5%, ${withAlpha(color, 0)} 14%, ${withAlpha(color, 0)} 86%, ${withAlpha(color, right * 0.3)} 95%, ${withAlpha(color, right)} 100%)`,
    `linear-gradient(90deg, ${withAlpha(lit, 0)} ${at - 16}%, ${withAlpha(lit, band)} ${at}%, ${withAlpha(lit, band / 3)} ${at + 9}%, ${withAlpha(lit, 0)} ${at + 21}%)`,
    // Straight down, not an oval: the phone puts a sized oval in the middle of the spine.
    `linear-gradient(180deg, ${withAlpha(lit, pool)} 0%, ${withAlpha(lit, pool * 0.42)} 20%, ${withAlpha(lit, pool * 0.12)} 42%, ${withAlpha(lit, 0)} 62%)`,
    `linear-gradient(90deg, ${dark(shade * 0.9)} 0%, ${dark(shade * 0.22)} 14%, ${dark(0)} 30%, ${dark(0)} 62%, ${dark(shade * 0.36)} 88%, ${dark(shade)} 100%)`,
    `linear-gradient(180deg, ${dark(0)} 45%, ${dark(shade * 0.6)} 100%)`,
  ].join(', ');
}
