import { mixHex } from './yearColors';

/** Print ink: a comic's outlines are the same black by day and by lamplight. */
export const COMIC_INK = '#16130F';
/** Lettering on that ink. */
export const COMIC_ON_INK = '#FBF6E9';
/** The warm, slightly aged paper comic books were printed on. */
const NEWSPRINT = '#F0E1BC';

/** The panel's few colors: ink, plain comic paper and a pale bubble on it. By lamplight the paper sinks a little toward the page (more turned it khaki), so the bubble, which holds the message, stays the brightest. */
export function comicColors(page: string, dark: boolean) {
  const paper = dark ? mixHex(NEWSPRINT, page, 0.1) : NEWSPRINT;
  return { ink: COMIC_INK, /** Ink for what steps back: the time, what a reply answers. */ quiet: mixHex(COMIC_INK, paper, 0.32), /** A line only sketched in. */ pencil: mixHex(COMIC_INK, paper, 0.5), paper, bubble: mixHex(paper, '#FFFFFF', dark ? 0.72 : 0.82), /** Your own bubble, between the two: theirs leads. */ yours: mixHex(paper, '#FFFFFF', 0.34) };
}

/** How far a puff swells past the line its two ends stand on, as a share of that line. */
const SWELL = 0.31;
/** The arc that swells so far. */
const ARC = (0.25 + SWELL ** 2) / (2 * SWELL);
/** How squarish the cloud's oval is (1 is a plain oval), and how far along each side its corner then stands. */
const SQUARE = 0.62;
const CORNER = Math.SQRT1_2 ** SQUARE;

/**
 * A thought cloud round something `w` by `h`: everything about it follows from that and the pen, so nothing in it is ever cut off. Its oval passes just outside the thing's
 * corners, the puffs stand on it, and the picture is as big as the puffs' own edges. `left`, `top`: where the thing stands in it. `bubbles`: the trail down to a head at `head` (from the
 * picture's left), in the room `trail` under the cloud; `height` counts both.
 */
export function thoughtCloud(w: number, h: number, pen: number, head: number) {
  const small = Math.min(w, h);
  const [a, b] = [(w / 2) / CORNER + pen, (h / 2) / CORNER + pen];
  const point = (t: number) => {
    const [cos, sin] = [Math.cos(t), Math.sin(t)];
    return [a * Math.sign(cos) * Math.abs(cos) ** SQUARE, b * Math.sign(sin) * Math.abs(sin) ** SQUARE] as const;
  };
  // Walked in small steps, so the puffs can be shared out evenly along it.
  const steps = Array.from({ length: 361 }, (_, i) => point((i / 180) * Math.PI));
  const along = [0];
  for (let i = 1; i < steps.length; i++) along.push(along[i - 1]! + Math.hypot(steps[i]![0] - steps[i - 1]![0], steps[i]![1] - steps[i - 1]![1]));
  const round = along.at(-1)!;
  const n = Math.max(7, Math.round(round / (small * 0.52)));
  const feet = Array.from({ length: n }, (_, k) => steps[along.findIndex((l) => l >= ((k + 0.5) / n) * round)]!);
  const chords = feet.map((p, k) => { const q = feet[(k + 1) % n]!; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
  const out = Math.max(...chords) * SWELL + pen;
  const [cx, cy] = [a + out, b + out];
  const at = (p: readonly [number, number]) => `${(p[0] + cx).toFixed(1)} ${(p[1] + cy).toFixed(1)}`;
  const path = `M${at(feet[0]!)}${feet.map((_, k) => { const r = (chords[k]! * ARC).toFixed(1); return `A${r} ${r} 0 0 1 ${at(feet[(k + 1) % n]!)}`; }).join('')}Z`;
  const cloud = cy * 2;
  const trail = small * 0.42;
  const bubbles = [{ d: trail * 0.46, y: 0.26 }, { d: trail * 0.3, y: 0.8 }].map(({ d, y }, i) => ({ d, x: cx + (head - cx) * (i ? 0.75 : 0.35), y: cloud + trail * y }));
  return { path, width: cx * 2, cloud, trail, height: cloud + trail, left: cx - w / 2, top: cy - h / 2, bubbles };
}

/** A recording's loudness as `count` bars, each 0 to 1, the loudest reaching the top. Nothing measured: a quiet even line. */
export function waveBars(wave: readonly number[], count: number): number[] {
  if (!wave.length) return Array.from({ length: count }, () => 0.12);
  const bars = Array.from({ length: count }, (_, i) => {
    const [a, b] = [Math.floor((i * wave.length) / count), Math.max(Math.floor((i * wave.length) / count) + 1, Math.floor(((i + 1) * wave.length) / count))];
    return Math.max(...wave.slice(a, b), 0);
  });
  const top = Math.max(...bars, 0.01);
  return bars.map((b) => Math.max(0.1, b / top));
}

export type ComicInk = ReturnType<typeof comicColors>;
