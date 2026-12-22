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
  marks?: readonly Mark[];
  windowSplit?: boolean;
}

const faces: Record<CassetteStyleId, CassetteFace> = {
  clear: {
    label: { x: 8, y: 5.5, width: 84, height: 14.8, radius: 1 },
    window: { x: 6.5, y: 21, width: 87, height: 27, radius: 6 },
    corner: 4.5, handwriting: true, hub: '#F7EAD1', hubEdge: '#AE9884',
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
      { d: 'M9 47H88', color: '#7A4B26', opacity: 0.32, stroke: 0.28 },
      { d: 'M8 24H22L40 15.5H56', color: '#B6753D', opacity: 0.36, stroke: 0.42 },
      { d: 'M8 50H39 M61 50H92', color: '#E2B283', opacity: 0.33, stroke: 0.42 },
      { d: 'M12 53V58 M14.5 53V58 M85.5 53V58 M88 53V58', color: '#1B1110', opacity: 0.59, stroke: 0.85 },
    ],
  },
  black: {
    label: { x: 6.5, y: 5.5, width: 87, height: 41, radius: 2 },
    window: { x: 17, y: 24, width: 66, height: 18, radius: 3.8 },
    corner: 3.2, handwriting: false, hub: '#FFE1A0', hubEdge: '#996333',
  },
  ivory: {
    label: { x: 6.5, y: 5.5, width: 87, height: 42, radius: 3 },
    window: { x: 16, y: 23.5, width: 68, height: 19, radius: 4.5 },
    corner: 5.2, handwriting: true, hub: '#EBD6A9', hubEdge: '#AA8958',
    marks: [
      { d: 'M9 20.5H91 M10 45.5H90', color: '#834417', stroke: 0.65, opacity: 0.56 },
      { d: 'M72 6V20.5 M74 10H89 M74 15H89', color: '#7C421E', stroke: 0.45, opacity: 0.46 },
      { d: 'M9 22.6H13V43.5H9Z M87 22.6H91V43.5H87Z', color: '#A65626', opacity: 0.68 },
      { d: 'M7.5 7H92.5V46.5H7.5Z', color: '#FAE0A2', opacity: 0.65, stroke: 0.38 },
      { d: 'M11 15.7H69 M11 18.3H69 M76 8.2V18.5 M85 8.2V18.5', color: '#5F381D', opacity: 0.41, stroke: 0.35 },
      { d: 'M7 49H36 M64 49H93', color: '#96764D', opacity: 0.61, stroke: 0.45 },
      { d: 'M10 52H16V58H10Z M84 52H90V58H84Z', color: '#B39A73', opacity: 0.53, stroke: 0.45 },
    ],
  },
  blue: {
    label: { x: 6.5, y: 5.5, width: 87, height: 41, radius: 2.5 },
    window: { x: 16, y: 25, width: 68, height: 16, radius: 8 },
    corner: 4.2, handwriting: true, hub: '#EFFAFF', hubEdge: '#88A6CA',
  },
  love: {
    label: { x: 6.5, y: 5.5, width: 87, height: 42, radius: 3 },
    window: { x: 16, y: 23.5, width: 68, height: 19, radius: 9.5 },
    corner: 5.6, handwriting: true, hub: '#FFE6EC', hubEdge: '#C2647E',
    marks: [
      { d: 'M9 20.5H91 M10 45.5H90', color: '#B8476A', stroke: 0.6, opacity: 0.6 },
      { d: heart(11, 27, 2.4) + heart(89, 27, 2.4) + heart(11.6, 34.5, 1.9) + heart(88.4, 34.5, 1.9) + heart(11, 41.2, 2.4) + heart(89, 41.2, 2.4), color: '#E9849D', opacity: 0.9 },
      { d: 'M7.5 7H92.5V46.5H7.5Z', color: '#F6B9C8', opacity: 0.7, stroke: 0.4 },
      { d: 'M7 49H36 M64 49H93', color: '#FBE3E9', opacity: 0.7, stroke: 0.45 },
      { d: heart(13, 55, 2.6) + heart(87, 55, 2.6), color: '#FCE7EC', opacity: 0.85 },
    ],
  },
  metal: {
    label: { x: 9, y: 6, width: 82, height: 14, radius: 1 },
    window: { x: 19.5, y: 23.5, width: 61, height: 19, radius: 9.5 },
    corner: 2.4, handwriting: false, hub: '#FAEBD3', hubEdge: '#867565',
    windowSplit: true,
  },
};

/** A heart centred on (cx, cy), `s` across, as one closed path. */
export function heart(cx: number, cy: number, s: number): string {
  const r = (v: number) => Math.round(v * 100) / 100;
  return `M${r(cx)} ${r(cy + s * 0.42)}C${r(cx - s * 0.95)} ${r(cy - s * 0.18)} ${r(cx - s * 0.5)} ${r(cy - s * 0.82)} ${r(cx)} ${r(cy - s * 0.32)}`
    + `C${r(cx + s * 0.5)} ${r(cy - s * 0.82)} ${r(cx + s * 0.95)} ${r(cy - s * 0.18)} ${r(cx)} ${r(cy + s * 0.42)}Z `;
}

export function cassetteFace(id: CassetteStyleId): CassetteFace {
  return faces[id];
}

// Keep the original diary script on the two paper editions.
export function cassetteBrand(id: CassetteStyleId) {
  const handwriting = id === 'ivory' || id === 'retro' || id === 'love';
  return { handwriting, size: handwriting ? 10 : 8.8 };
}

export function cassetteWindowPanels(face: CassetteFace): Panel[] {
  const window = face.window;
  if (!face.windowSplit) return [window];
  const width = window.height;
  return [
    { ...window, width },
    { ...window, x: window.x + window.width - width, width },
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
