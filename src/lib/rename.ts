/**
 * The app's rename, told once to the people who knew it by its old name (components/RenameStory.tsx). Pure, tested in
 * __tests__/rename.test.ts.
 */
import { compareVersions } from './whatsNew';

/** The only place the old name is still written for people to read. */
export const OLD_NAME = 'LookBack';
export const RENAMED_IN = '2.2.0';

/**
 * Whether to tell it: only to someone whose last What's new was from before the rename. A new person (`seen` null) never
 * knew the old name, so it would only confuse them.
 */
export function tellsRename(o: { seen: string | null; current: string }): boolean {
  return o.seen !== null && compareVersions(o.seen, RENAMED_IN) < 0 && compareVersions(o.current, RENAMED_IN) >= 0;
}

/** How many taps break the old cassette. */
export const KNOCKS = 3;
/** The story's beats, in ms from the last tap, which bursts it. One clock runs all of it. */
export const BEATS = {
  /** The pieces hang in the air, and the tape inside comes loose between them. */
  burst: 0,
  /** The same tape draws itself together into the l. */
  gather: 1150,
  /** The paper grows out from that line until it is the new icon. */
  paper: 2380,
  stamp: 3850,
  /** The old name drops away, stamp and all. */
  drop: 4850,
  /** The new one writes itself in the same place. */
  write: 5200,
  line: 6550,
  end: 7000,
} as const;

/** What it says while it waits to be broken, by taps so far. */
export const KNOCK_LINES = ['There’s something in this tape.\nTap to break it open.', 'Again.', 'Once more.'] as const;

/** A point in the icon's own square, 0–1 each way. */
export type Pt = readonly [number, number];
export interface Shard {
  points: Pt[];
  center: Pt;
  /** Which way it flies from the blow (a unit vector) and how it turns (−1 to 1). */
  away: Pt;
  spin: number;
}
export interface Shatter {
  shards: Shard[];
  /** The cracks each knock opens, as lines; they are the very edges the shards part along. */
  cracks: Pt[][][];
}

const TAU = Math.PI * 2;

/** Where a ray from `from` at `angle` leaves the square. */
function toEdge([x, y]: Pt, angle: number): Pt {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const tx = dx > 0 ? (1 - x) / dx : dx < 0 ? -x / dx : Infinity;
  const ty = dy > 0 ? (1 - y) / dy : dy < 0 ? -y / dy : Infinity;
  const t = Math.min(tx, ty);
  return [Math.min(1, Math.max(0, x + dx * t)), Math.min(1, Math.max(0, y + dy * t))];
}

/** How far round the square's edge a point is, clockwise from the top left (0–4). */
function round([x, y]: Pt): number {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  if (near(y, 0)) return x;
  if (near(x, 1)) return 1 + y;
  if (near(y, 1)) return 3 - x;
  return 4 - y;
}

const CORNERS: Pt[] = [[1, 0], [1, 1], [0, 1], [0, 0]];

/** Breaks the square from one blow: cracks run out from it, each with a kink, and a ring joins the kinks. */
export function shatter(blow: Pt = [0.44, 0.47], rays = 9, seed = 41): Shatter {
  let s = seed;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const lines = Array.from({ length: rays }, (_, i) => {
    const angle = ((i + (rnd() - 0.5) * 0.5) / rays) * TAU;
    const out = toEdge(blow, angle);
    const reach = 0.34 + rnd() * 0.22;
    const lean = (rnd() - 0.5) * 0.07;
    const kink: Pt = [
      blow[0] + (out[0] - blow[0]) * reach - Math.sin(angle) * lean,
      blow[1] + (out[1] - blow[1]) * reach + Math.cos(angle) * lean,
    ];
    return { kink, out };
  });
  const shard = (points: Pt[]): Shard => {
    const center: Pt = [points.reduce((n, p) => n + p[0], 0) / points.length, points.reduce((n, p) => n + p[1], 0) / points.length];
    const dx = center[0] - blow[0];
    const dy = center[1] - blow[1];
    const far = Math.hypot(dx, dy) || 1;
    return { points, center, away: [dx / far, dy / far], spin: rnd() * 2 - 1 };
  };
  const shards: Shard[] = [];
  lines.forEach((a, i) => {
    const b = lines[(i + 1) % rays]!;
    const from = round(a.out);
    const to = round(b.out) <= from ? round(b.out) + 4 : round(b.out);
    const corners: Pt[] = [];
    for (let c = 1; c <= 8; c++) if (c > from && c < to) corners.push(CORNERS[(c - 1) % 4]!);
    shards.push(shard([blow, a.kink, b.kink]), shard([a.kink, a.out, ...corners, b.out, b.kink]));
  });
  return {
    shards,
    cracks: [
      lines.filter((_, i) => i % 2 === 0).map((l) => [blow, l.kink]),
      lines.map((l, i) => (i % 2 ? [blow, l.kink, l.out] : [l.kink, l.out])),
      lines.map((l, i) => [l.kink, lines[(i + 1) % rays]!.kink]),
    ],
  };
}

/** The middle of the l torn into the new icon: four curves and a straight, in the icon's 360 units. */
const LETTER_UNITS = 360;
const LETTER: readonly (readonly [number, number, number, number, number, number, number, number])[] = [
  [98, 220, 100, 244, 120, 252, 154, 246],
  [154, 246, 194, 236, 234, 202, 256, 152],
  [256, 152, 276, 106, 264, 70, 230, 70],
  [230, 70, 196, 70, 180, 112, 172, 160],
  [172, 160, 167, 187, 163, 213, 158, 240],
  [158, 240, 150, 280, 160, 300, 184, 296],
  [184, 296, 210, 292, 226, 276, 242, 268],
];
/** Where that l sits in the icon. */
export const LETTER_BOX = { left: 83 / LETTER_UNITS, right: 257 / LETTER_UNITS, top: 55 / LETTER_UNITS, bottom: 311 / LETTER_UNITS, units: LETTER_UNITS } as const;
/** How wide that l is, as a share of the icon. */
export const LETTER_WIDTH = 30 / LETTER_UNITS;

/** `count` points evenly along a line, so the tape neither bunches nor stretches as it moves. */
function even(line: Pt[], count: number): Pt[] {
  const far = [0];
  for (let i = 1; i < line.length; i++) far.push(far[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]));
  const all = far[far.length - 1]!;
  let at = 1;
  return Array.from({ length: count }, (_, i) => {
    const want = (all * i) / (count - 1);
    while (at < far.length - 1 && far[at]! < want) at++;
    const k = (want - far[at - 1]!) / (far[at]! - far[at - 1]! || 1);
    const [a, b] = [line[at - 1]!, line[at]!];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  });
}

export interface Tape {
  /** Wound on the old cassette's two reels. */
  wound: Pt[];
  /** Loose in the air. */
  loose: Pt[];
  /** Laid down as the l. */
  letter: Pt[];
}

/** The one ribbon of tape in its three states, point for point: what was recorded is what the new name is drawn with. */
export function tape(count = 96): Tape {
  const fine = 600;
  const steps = Array.from({ length: fine }, (_, i) => i / (fine - 1));
  const reel = (cx: number, u: number, out: boolean): Pt => {
    const r = out ? 0.05 + 0.06 * u : 0.11 - 0.06 * u;
    const a = Math.PI / 2 + u * TAU * 3 * (out ? 1 : -1);
    return [cx + Math.cos(a) * r, 0.512 + Math.sin(a) * r];
  };
  const wound = [...steps.map((u) => reel(0.327, u, true)), ...steps.map((u) => reel(0.672, u, false))];
  const loose = steps.map((u): Pt => [
    0.5 + (u - 0.5) * 1.15 + 0.17 * Math.sin(u * TAU * 3),
    0.5 + 0.3 * Math.cos(u * TAU * 3 + 0.5) * (0.55 + 0.45 * Math.sin(u * Math.PI)) + 0.1 * Math.sin(u * TAU),
  ]);
  const letter = LETTER.flatMap((c) => Array.from({ length: 60 }, (_, i): Pt => {
    const v = i / 59;
    const w = 1 - v;
    const on = (a: number, b: number, d: number, e: number) => (w * w * w * a + 3 * w * w * v * b + 3 * w * v * v * d + v * v * v * e) / LETTER_UNITS;
    return [on(c[0], c[2], c[4], c[6]), on(c[1], c[3], c[5], c[7])];
  }));
  return { wound: even(wound, count), loose: even(loose, count), letter: even(letter, count) };
}

/**
 * How far the pieces have flown, by ms since the burst: out fast, then almost still in the air while the tape comes
 * loose, then on again. A table (a step every `FLIGHT_STEP` ms), since the speed changes along the way.
 */
export const FLIGHT_STEP = 16;
export const FLIGHT: readonly number[] = (() => {
  const ease = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
  const speed = (ms: number) => 1 - 0.86 * ease((ms - 90) / 200) + 1.2 * ease((ms - 760) / 400);
  const out = [0];
  for (let i = 1; i <= 120; i++) out.push(out[i - 1]! + (speed(i * FLIGHT_STEP) * FLIGHT_STEP) / 1000);
  return out;
})();
