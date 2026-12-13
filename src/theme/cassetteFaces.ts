import type { CassetteStyle, CassetteStyleId } from './cassettes';

export const CASSETTE_WIDTH = 100;
export const CASSETTE_HEIGHT = 63;
export const CASSETTE_HUB_X = [29, 71];
export const CASSETTE_HUB_Y = 33;
export const CASSETTE_HUB_RADIUS = 5.8;

interface Panel {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

interface Mark {
  d: string;
  color: string;
  stroke?: number;
  opacity?: number;
}

interface CassetteFace {
  label: Panel;
  window: Panel;
  corner: number;
  handwriting: boolean;
  hub: string;
  hubEdge: string;
  marks: readonly Mark[];
  windowSplit?: boolean;
}

const faces: Record<CassetteStyleId, CassetteFace> = {
  clear: {
    label: { x: 8, y: 6, width: 66, height: 14, radius: 0.8 },
    window: { x: 8, y: 22, width: 84, height: 25, radius: 4 },
    corner: 4.5, handwriting: true, hub: '#F4F1E7', hubEdge: '#A5A59B',
    marks: [
      { d: 'M8 21H92 M8 48H92 M12 25V45 M88 25V45', color: '#E9F2F0', stroke: 0.42, opacity: 0.36 },
      { d: 'M77 9H90 M80 11H90 M85 13H90', color: '#EFF5F0', stroke: 0.5, opacity: 0.54 },
    ],
  },
  retro: {
    label: { x: 6.5, y: 5.5, width: 87, height: 43, radius: 2 },
    window: { x: 14, y: 24, width: 72, height: 18, radius: 9 },
    corner: 4.2, handwriting: true, hub: '#F9E8BB', hubEdge: '#AD8D5F',
    marks: [
      { d: 'M6.5 28H23L40 19H93.5V25H41L24 34H6.5Z', color: '#DA9F3F' },
      { d: 'M6.5 34H24L41 25H93.5V31H42L25 40H6.5Z', color: '#CE6934' },
      { d: 'M6.5 40H25L42 31H93.5V36.5H43L26 45.5H6.5Z', color: '#A64330' },
      { d: 'M27 48L44 38H93.5V41L81 48Z', color: '#71312D' },
    ],
  },
  black: {
    label: { x: 8, y: 7, width: 77, height: 14, radius: 1 },
    window: { x: 15, y: 25, width: 70, height: 16, radius: 1.4 },
    corner: 3.2, handwriting: false, hub: '#DDE1DC', hubEdge: '#858F8B',
    marks: [
      { d: 'M8 21H34', color: '#E45049', stroke: 1.5 },
      { d: 'M8 45H92 M8 46.7H92 M8 48.4H92', color: '#090D10', stroke: 0.75, opacity: 0.75 },
      { d: 'M88 11V18M90.5 11V16', color: '#85949D', stroke: 0.55, opacity: 0.64 },
    ],
  },
  ivory: {
    label: { x: 6.5, y: 5.5, width: 87, height: 42, radius: 3 },
    window: { x: 16, y: 23.5, width: 68, height: 19, radius: 4.5 },
    corner: 5.2, handwriting: true, hub: '#EBD6A9', hubEdge: '#AA8958',
    marks: [
      { d: 'M9 20.5H91 M10 45.5H90', color: '#834417', stroke: 0.65, opacity: 0.56 },
      { d: 'M72 6V20.5 M74 10H89 M74 15H89', color: '#7C421E', stroke: 0.45, opacity: 0.46 },
      { d: 'M9 22.6H13V43.5H9Z M87 22.6H91V43.5H87Z', color: '#A65626', opacity: 0.68 },
    ],
  },
  blue: {
    label: { x: 8, y: 6, width: 84, height: 14, radius: 0 },
    window: { x: 8, y: 23, width: 84, height: 20, radius: 2.2 },
    corner: 4.2, handwriting: false, hub: '#CDDBF8', hubEdge: '#6C78AA',
    marks: [
      { d: 'M4 20.5H96 M4 44.5H96', color: '#A8D8FF', stroke: 0.72, opacity: 0.68 },
      { d: 'M10 45V51 M14 45V50 M18 45V49 M82 45V49 M86 45V50 M90 45V51', color: '#72B5F6', stroke: 0.75, opacity: 0.70 },
      { d: 'M8 52L15 45 M85 45L92 52', color: '#B9DDF7', stroke: 0.4, opacity: 0.62 },
      { d: 'M43 47H57 M43 47V49 M46.5 47V48 M50 47V49 M53.5 47V48 M57 47V49', color: '#D2E9FC', stroke: 0.44, opacity: 0.8 },
    ],
  },
  metal: {
    label: { x: 10, y: 6, width: 80, height: 15, radius: 1.4 },
    window: { x: 17, y: 23.5, width: 66, height: 19, radius: 3.2 },
    corner: 2.4, handwriting: false, hub: '#DAD9D2', hubEdge: '#777C80',
    windowSplit: true,
    marks: [
      { d: 'M10 22H90 M10 45H90', color: '#23262B', stroke: 0.65, opacity: 0.62 },
      { d: 'M7 9V17 M93 9V17 M7 40V49 M93 40V49', color: '#FFFFFF', stroke: 0.6, opacity: 0.62 },
      { d: 'M44 45.5H56V47H44Z', color: '#B78A4C' },
    ],
  },
};

export function cassetteFace(id: CassetteStyleId): CassetteFace {
  return faces[id];
}

export function cassetteWindowPanels(face: CassetteFace): Panel[] {
  const window = face.window;
  if (!face.windowSplit) return [window];
  const width = (window.width - 8) / 2;
  return [
    { ...window, width },
    { ...window, x: window.x + width + 8, width },
  ];
}

export function reelRadii(played: number) {
  const p = Math.max(0, Math.min(1, played));
  // Keeping the sum of both annulus areas constant keeps the same amount of tape.
  return [Math.sqrt(17 ** 2 - 208 * p), Math.sqrt(9 ** 2 + 208 * p)];
}

/** At constant tape speed the angular velocity is inversely proportional to pack radius. */
export function reelPeriod(played: number, takeUp: boolean) {
  const radii = reelRadii(played);
  return Math.round(1700 * (radii[takeUp ? 1 : 0] ?? 13) / 13);
}

export function cassetteScrews(style: CassetteStyle) {
  return style.id === 'metal'
    ? [[4.4, 4.3], [95.6, 4.3], [4.4, 58.7], [95.6, 58.7]]
    : [[4, 4], [96, 4], [4, 59], [96, 59], [50, 50]];
}
