import { NAME_MARK } from './logoPaths';
import type { CassetteStyleId } from './cassettes';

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

interface CassetteFace {
  label: Panel;
  window: Panel;
  corner: number;
  /** What a person writes on its label is in their own hand (on a paper label), or cut into it. */
  handwriting: boolean;
  /** Two round ports instead of one window. */
  windowSplit?: boolean;
}

const faces: Record<CassetteStyleId, CassetteFace> = {
  clear: { label: { x: 7, y: 6, width: 86, height: 13.6, radius: 1.4 }, window: { x: 9, y: 22, width: 82, height: 22, radius: 11 }, corner: 5, handwriting: true },
  retro: { label: { x: 6, y: 6, width: 88, height: 42, radius: 1.8 }, window: { x: 15.5, y: 24.5, width: 69, height: 17, radius: 8.5 }, corner: 4.6, handwriting: true },
  black: { label: { x: 6, y: 6, width: 88, height: 41.5, radius: 1.2 }, window: { x: 17, y: 24, width: 66, height: 18, radius: 2.4 }, corner: 3.6, handwriting: false },
  ivory: { label: { x: 6, y: 6, width: 88, height: 41.5, radius: 1.4 }, window: { x: 16.5, y: 23.5, width: 67, height: 19, radius: 9.5 }, corner: 4.6, handwriting: true },
  blue: { label: { x: 6, y: 6, width: 88, height: 41.5, radius: 1.8 }, window: { x: 18.5, y: 24, width: 63, height: 18, radius: 5 }, corner: 5, handwriting: true },
  love: { label: { x: 6, y: 6, width: 88, height: 41.5, radius: 1.8 }, window: { x: 16.5, y: 23.5, width: 67, height: 19, radius: 9.5 }, corner: 5.4, handwriting: true },
  metal: { label: { x: 7, y: 6, width: 86, height: 13.6, radius: 0.8 }, window: { x: 18.5, y: 22.5, width: 63, height: 21, radius: 10.5 }, corner: 2.8, handwriting: false, windowSplit: true },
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

/** The four screws that hold the shell. */
export const CASSETTE_SCREWS = [[4.9, 4.9], [95.1, 4.9], [4.9, 58.1], [95.1, 58.1]] as const;

/** The wound tape's picture is this wide; a pack is a circle cut from its middle. */
export const CASSETTE_PACK_BOX = 36;
/** Where the tape turns the corner, at the two rollers. */
export const CASSETTE_GUIDES = [10.8, 89.2] as const;
const GUIDE_Y = 54;
const GUIDE_R = 3;

/** The stretch of tape from a reel's outer edge down to its corner roller: where it starts, how long it is and how it leans (degrees). It leans more as the reel empties. */
export function tapeStrand(side: 'left' | 'right', radius: number) {
  const hub = CASSETTE_HUB_X[side === 'left' ? 0 : 1] ?? 0;
  const out = side === 'left' ? -1 : 1;
  const [px, py] = [CASSETTE_GUIDES[side === 'left' ? 0 : 1] + out * GUIDE_R, GUIDE_Y];
  const [dx, dy] = [px - hub, py - CASSETTE_HUB_Y];
  const toward = Math.atan2(dy, dx);
  const open = Math.acos(Math.min(1, radius / Math.hypot(dx, dy)));
  // Of the two places a line from the roller touches the reel, the outer, upper one.
  const at = toward - out * open;
  const [x, y] = [hub + radius * Math.cos(at), CASSETTE_HUB_Y + radius * Math.sin(at)];
  return { x, y, length: Math.hypot(px - x, py - y), angle: (Math.atan2(py - y, px - x) * 180) / Math.PI };
}

/** Where "Lettersplus" is cut into a cassette: the name of the opening screen (`NAME_MARK`), as wide as a title may be beside its small print. */
export function cassetteNameBox({ label }: Pick<CassetteFace, 'label'>) {
  const width = Math.min(46, label.width - 24);
  const height = (width * NAME_MARK.height) / NAME_MARK.width;
  return { x: label.x + 3.2, y: label.y + 6.75 - height / 2, width, height };
}
/** Its picture is this much larger on every side, and fades out there into the shell it lies on. */
export const CASSETTE_NAME_ROOM = 1;
