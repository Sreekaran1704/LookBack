import { BlendMode, createPicture, FilterMode, interpolateColors, MipmapMode, PaintStyle, Skia, StrokeCap, TileMode, VertexMode, type SkCanvas, type SkImage, type SkPicture } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { BEATS, FLIGHT, FLIGHT_STEP, LETTER_WIDTH, tape, type Shatter } from '../lib/rename';

/**
 * What moves in the rename (RenameStory), recorded as one picture a frame. It is made only of what the GPU draws by
 * itself: triangles, circles, straight lines, whole images. Moving outlines (a path per shard, one path of sparks, a fat
 * stroke) are worked out on the CPU again for every frame, and took 48 ms each.
 */

/** An icon's corner, as a share of its side. */
export const CORNER = 0.22;
export const LOOSEN_MS = 620;
export const GATHER_MS = 820;
export const PAPER_MS = 720;
/** How much later the tape's tail moves than its head. */
export const TAIL_MS = 340;
const POINTS = 96;
export const RIBBON = tape(POINTS);

/** The tape: its brown, the light along it, and how wide it is on the reels (a share of the icon). */
const TAPE = '#8A583C';
const TAPE_LIGHT = '#E8BE92';
const TAPE_WIDTH = 0.022;
const LIT_EDGE = '#FFF9EC';
/** The light inside the tape, showing through the cracks: wide and faint to thin and bright. */
const INNER_LIGHT = '#FFD9A0';
const CRACK_GLOW = [[0.085, 0.13], [0.05, 0.18], [0.026, 0.3], [0.01, 1], [0.004, 1]] as const;
/** The torn white rim that runs ahead of the paper as it grows. */
const RIM = '#F3EEE4';
const RIM_WIDTH = 0.035;
/** Far enough round the l to cover the whole icon. */
const PAPER_REACH = 0.66;

/** Specks of light: which way each flies, how far, how big, and where on the l it settles before it goes. */
const SPARK_COLORS = { lamplit: ['#FFE3B0', '#FFC2CD', '#B5D6F5'], day: ['#E0962F', '#E0647F', '#4C93CC'] };
const SPARKS = Array.from({ length: 66 }, (_, i) => {
  const r = (n: number) => { const x = Math.sin((i + 1) * n) * 43758.5453; return x - Math.floor(x); };
  const a = r(12.9898) * Math.PI * 2;
  return { x: Math.cos(a), y: Math.sin(a), far: 0.35 + r(78.233) * 1.1, big: 0.5 + r(37.719) ** 3 * 2.2, to: Math.floor(r(4.1414) * (POINTS - 1)), sway: r(9.17) * 6 };
});
/** How ragged the rim is, point by point along the l. */
const RAGGED = Array.from({ length: POINTS }, (_, i) => 0.6 + 0.4 * Math.sin(i * 2.4) + 0.3 * Math.sin(i * 5.3));

export function clamp01(x: number): number {
  'worklet';
  return Math.min(1, Math.max(0, x));
}
/** Leaves gently, lands gently. */
export function smooth(x: number): number {
  'worklet';
  const k = clamp01(x);
  return k * k * k * (k * (k * 6 - 15) + 10);
}
export function out(x: number): number {
  'worklet';
  return 1 - (1 - clamp01(x)) ** 3;
}
function flown(ms: number): number {
  'worklet';
  const at = Math.max(0, ms / FLIGHT_STEP);
  const i = Math.min(FLIGHT.length - 2, Math.floor(at));
  return FLIGHT[i]! + (FLIGHT[i + 1]! - FLIGHT[i]!) * Math.min(1, at - i);
}

const EMPTY = createPicture(() => undefined, { width: 1, height: 1 });

export function useScenePicture(o: {
  t: SharedValue<number>; knocks: SharedValue<number>; shake: SharedValue<number>; breath: SharedValue<number>; flash: SharedValue<number>;
  broken: Shatter; oldIcon: SkImage | null; newIcon: SkImage | null; size: number; screenH: number; ink: string; dark: boolean;
}): SharedValue<SkPicture> {
  const { t, knocks, shake, breath, flash, broken, oldIcon, newIcon, size, screenH, ink, dark } = o;
  // Everything the frames share is made once here; a frame only places it.
  const kit = useMemo(() => {
    if (!oldIcon || !newIcon) return null;
    const fill = (image: SkImage) => {
      const paint = Skia.Paint();
      paint.setAntiAlias(true);
      const m = Skia.Matrix();
      m.scale(size / image.width(), size / image.height());
      paint.setShader(image.makeShaderOptions(TileMode.Clamp, TileMode.Clamp, FilterMode.Linear, MipmapMode.None, m));
      return paint;
    };
    const color = (hex: string, alpha = 1) => {
      const paint = Skia.Paint();
      paint.setAntiAlias(true);
      paint.setColor(Skia.Color(hex));
      paint.setAlphaf(alpha);
      return paint;
    };
    const line = (hex: string, alpha = 1, width = 1) => {
      const paint = color(hex, alpha);
      paint.setStyle(PaintStyle.Stroke);
      paint.setStrokeCap(StrokeCap.Butt);
      paint.setStrokeWidth(width);
      return paint;
    };
    const whole = Skia.XYWHRect(0, 0, size, size);
    const onEdge = (v: number) => v < 1e-6 || v > 1 - 1e-6;
    return {
      whole,
      corner: Skia.RRectXY(whole, size * CORNER, size * CORNER),
      oldSrc: Skia.XYWHRect(0, 0, oldIcon.width(), oldIcon.height()),
      newSrc: Skia.XYWHRect(0, 0, newIcon.width(), newIcon.height()),
      plain: color('#FFFFFF'),
      oldFill: fill(oldIcon),
      newFill: fill(newIcon),
      rim: color(RIM),
      tape: line(TAPE),
      tapeDot: color(TAPE),
      sheen: line(TAPE_LIGHT),
      edge: line(LIT_EDGE, 0.3, 0.8),
      sparks: SPARK_COLORS[dark ? 'lamplit' : 'day'].map((c) => [color(c, 0.1), color(c, 0.22), color(c, 1)]),
      glow: CRACK_GLOW.map(([w, a], i) => line(i === CRACK_GLOW.length - 1 ? LIT_EDGE : INNER_LIGHT, a, w * size)),
      cracks: broken.cracks.map((lines) => lines.flatMap((l) => l.slice(1).map((p, i) => [l[i]![0] * size, l[i]![1] * size, p[0] * size, p[1] * size]))),
      shards: broken.shards.map((s) => {
        const [cx, cy] = s.center;
        const n = s.points.length;
        const at = [{ x: cx * size, y: cy * size }, ...s.points.map(([x, y]) => ({ x: x * size, y: y * size }))];
        const fan = s.points.flatMap((_, i) => [0, i + 1, ((i + 1) % n) + 1]);
        // Its broken edges catch the light; the icon's own outside edge doesn't.
        const edges = s.points.flatMap((p, i) => {
          const q = s.points[(i + 1) % n]!;
          return (onEdge(p[0]) || onEdge(p[1])) && (onEdge(q[0]) || onEdge(q[1])) ? [] : [[p[0] * size, p[1] * size, q[0] * size, q[1] * size]];
        });
        return { mesh: Skia.MakeVertices(VertexMode.Triangles, at, at, undefined, fan), edges, cx: cx * size, cy: cy * size, ax: s.away[0], ay: s.away[1], spin: s.spin };
      }),
    };
  }, [oldIcon, newIcon, broken, size, dark]);

  return useDerivedValue(() => {
    const now = t.get();
    const tapped = knocks.get();
    if (!kit || !oldIcon || !newIcon) return EMPTY;
    const draw = (c: SkCanvas) => {
      'worklet';
      // Waiting: the old icon, breathing, with its cracks.
      if (now < 0) {
        const k = shake.get();
        const s = 1 + breath.get() * 0.015 + flash.get() * 0.03;
        c.save();
        c.translate(size / 2 + k * size * 0.03, size / 2);
        c.rotate(k * 2.6, 0, 0);
        c.scale(s, s);
        c.translate(-size / 2, -size / 2);
        c.drawImageRectOptions(oldIcon, kit.oldSrc, kit.whole, FilterMode.Linear, MipmapMode.None, kit.plain);
        if (tapped > 0) {
          c.clipRRect(kit.corner, 1, true);
          for (const paint of kit.glow) for (let i = 0; i < tapped && i < kit.cracks.length; i++) for (const l of kit.cracks[i]!) c.drawLine(l[0]!, l[1]!, l[2]!, l[3]!, paint);
        }
        c.restore();
        return;
      }

      const { wound, loose, letter } = RIBBON;
      // The paper, out from the l.
      const grown = now - BEATS.paper;
      if (grown >= PAPER_MS) {
        c.save();
        c.clipRRect(kit.corner, 1, true);
        c.drawImageRectOptions(newIcon, kit.newSrc, kit.whole, FilterMode.Linear, MipmapMode.None, kit.plain);
        c.restore();
      } else if (grown > 0) {
        const r = size * (LETTER_WIDTH / 2 + (PAPER_REACH - LETTER_WIDTH / 2) * smooth(grown / PAPER_MS));
        const rim = size * RIM_WIDTH * clamp01(grown / 160);
        c.save();
        c.clipRRect(kit.corner, 1, true);
        for (let i = 0; i < POINTS; i++) c.drawCircle(letter[i]![0] * size, letter[i]![1] * size, r + rim * RAGGED[i]!, kit.rim);
        for (let i = 0; i < POINTS; i++) c.drawCircle(letter[i]![0] * size, letter[i]![1] * size, r, kit.newFill);
        c.restore();
      }

      // The sparks: out with the burst, home to the l, out again with the paper.
      if (now < BEATS.paper + 1600) {
        const s = flown(Math.min(now, 1500));
        const b = smooth((now - BEATS.gather + 120) / GATHER_MS);
        const go = out(grown / 1600);
        for (let i = 0; i < SPARKS.length; i++) {
          const k = SPARKS[i]!;
          const to = letter[k.to]!;
          const sx = 0.5 + k.x * k.far * s * 2.6 + Math.sin(now / 500 + k.sway) * 0.02;
          const sy = 0.5 + k.y * k.far * s * 2.6 + Math.cos(now / 600 + k.sway) * 0.02;
          const x = (sx + (to[0] - sx) * b + k.x * go * k.far * 1.5) * size;
          const y = (sy + (to[1] - sy) * b + k.y * go * k.far * 1.5 + go * go * 0.25) * size;
          const r = size * 0.009 * k.big * (1 - go) * (0.75 + 0.25 * Math.sin(now / 140 + k.sway * 3));
          if (r < 0.15) continue;
          const paints = kit.sparks[i % 3]!;
          c.drawCircle(x, y, r * 4, paints[0]!);
          c.drawCircle(x, y, r * 2.2, paints[1]!);
          c.drawCircle(x, y, r, paints[2]!);
        }
      }

      // The tape: off the reels, loose in the air, then the l.
      if (grown < 240) {
        const w = size * (TAPE_WIDTH + (LETTER_WIDTH - TAPE_WIDTH) * smooth((now - BEATS.gather - 200) / GATHER_MS));
        const tint = interpolateColors(now, [BEATS.paper - 160, BEATS.paper + 60], [TAPE, ink]);
        const on = 1 - clamp01((grown - 120) / 120);
        const col = Float32Array.of(tint[0]!, tint[1]!, tint[2]!, on);
        kit.tape.setColor(col);
        kit.tape.setStrokeWidth(w);
        kit.tapeDot.setColor(col);
        const sheen = 0.9 * (1 - smooth((now - BEATS.gather - 420) / 600));
        kit.sheen.setAlphaf(sheen);
        kit.sheen.setStrokeWidth(w * 0.24);
        const xs: number[] = [];
        const ys: number[] = [];
        for (let i = 0; i < POINTS; i++) {
          const u = i / (POINTS - 1);
          const a = out((now - Math.abs(u - 0.5) * 160) / LOOSEN_MS);
          const b = smooth((now - BEATS.gather - u * TAIL_MS) / GATHER_MS);
          const drift = a * (1 - b) * 0.022;
          const lx = wound[i]![0] + (loose[i]![0] - wound[i]![0]) * a + Math.sin(now / 330 + u * 9) * drift;
          const ly = wound[i]![1] + (loose[i]![1] - wound[i]![1]) * a + Math.cos(now / 410 + u * 7) * drift;
          xs.push((lx + (letter[i]![0] - lx) * b) * size);
          ys.push((ly + (letter[i]![1] - ly) * b) * size);
        }
        for (let i = 0; i < POINTS; i++) {
          c.drawCircle(xs[i]!, ys[i]!, w / 2, kit.tapeDot);
          if (i > 0) c.drawLine(xs[i - 1]!, ys[i - 1]!, xs[i]!, ys[i]!, kit.tape);
        }
        if (sheen > 0.02) for (let i = 1; i < POINTS; i++) c.drawLine(xs[i - 1]!, ys[i - 1]!, xs[i]!, ys[i]!, kit.sheen);
      }

      // The pieces: thrown out, turning over in the air, then dropping off the page.
      if (now < 1900) {
        const s = flown(now);
        const f = Math.max(0, now - 780) / 1000;
        const drop = 0.5 * screenH * 4.4 * f * f;
        for (const p of kit.shards) {
          const reach = size * (1.35 + 0.5 * Math.abs(p.spin)) * s;
          c.save();
          c.translate(p.cx + p.ax * reach, p.cy + p.ay * reach + drop);
          c.rotate(p.spin * s * 149, 0, 0);
          // It narrows as it goes edge-on.
          c.scale(Math.cos(p.spin * s * 2.2) * (1 + s * 0.25), 1 + s * 0.25);
          c.translate(-p.cx, -p.cy);
          c.drawVertices(p.mesh, BlendMode.SrcOver, kit.oldFill);
          for (const e of p.edges) c.drawLine(e[0]!, e[1]!, e[2]!, e[3]!, kit.edge);
          c.restore();
        }
      }
    };
    return createPicture(draw, Skia.XYWHRect(-size * 2, -size * 3, size * 6, size * 10));
  });
}
