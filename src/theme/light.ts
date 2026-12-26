/**
 * One soft lamp lights the diaries and their case (2026-12-23, the user: natural, following the laws of reflection and refraction, and never
 * harsh). Every shade is worked out from where the lamp is and which way a surface faces, not placed by eye:
 * - Everything here is matte (covers, paper, the case), so it follows Lambert's cosine law. Matte things have no gleam.
 * - The room is bright, so most light reaches everywhere and shade is gentle. A surface in shade keeps its own color, only less of it.
 * - Clear gloss (a photo's face) mirrors what Fresnel's equations say, and what goes in is bent by Snell's law.
 * - Shadows fall away from the lamp, softer the further they fall.
 * Pure, tested in __tests__/light.test.ts. x runs right, y down, z towards you. No worklets: a moving part reads `TURNED`, made once.
 */
type V3 = readonly [number, number, number];
const unit = ([x, y, z]: V3): V3 => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Towards the lamp: up to the left, well in front of the page. */
export const LAMP: V3 = unit([-0.4, -0.55, 0.9]);
/** The room's own light, which reaches everywhere. */
const ROOM = 0.7;
const GAMMA = 2.2;
const AIR = 1;
/** A photo's gloss. */
export const GLOSS = 1.5;

/** Share of light mirrored where it meets a clear surface at `cos` to its normal (unpolarised); the rest is refracted into it. */
export function fresnel(cos: number, from: number = AIR, into: number = GLOSS): number {
  const sinOut = (from / into) * Math.sqrt(Math.max(0, 1 - cos * cos)); // Snell
  if (sinOut >= 1) return 1;
  const cosOut = Math.sqrt(1 - sinOut * sinOut);
  const s = (from * cos - into * cosOut) / (from * cos + into * cosOut);
  const p = (from * cosOut - into * cos) / (from * cosOut + into * cos);
  return (s * s + p * p) / 2;
}

/** Light arriving on a matte surface facing `n`, where 1 is a surface facing you. */
export function matte(n: V3): number {
  return ROOM + (1 - ROOM) * (Math.max(0, dot(n, LAMP)) / LAMP[2]);
}

/** Black over a color, as strong as taking its light down to `k`. */
export function darkness(k: number): number {
  return k >= 1 ? 0 : 1 - Math.max(0, k) ** (1 / GAMMA);
}

const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
/** A color in `k` times the light. */
export function inLight(hex: string, k: number): string {
  return `#${[0, 1, 2].map((i) => Math.round(Math.min(1, (channel(hex, i) ** GAMMA * k) ** (1 / GAMMA)) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** Light over the gently rounded back of a spine, left to right. */
const STEPS = 12;
const ROUND = (62 * Math.PI) / 180;
export const SPINE_LIGHT = `linear-gradient(90deg, ${Array.from({ length: STEPS + 1 }, (_, i) => {
  const t = i / STEPS;
  const a = Math.asin((t * 2 - 1) * Math.sin(ROUND));
  const k = matte([Math.sin(a), 0, Math.cos(a)]);
  const tone = k > 1 ? `rgba(255,255,255,${((k - 1) * 0.6).toFixed(3)})` : `rgba(0,0,0,${(darkness(k) * 1.6).toFixed(3)})`;
  return `${tone} ${(t * 100).toFixed(1)}%`;
}).join(', ')})`;

/** How dark a face is as it turns about an upright hinge (0 = facing you, right is positive): `interpolate(deg, TURNED.deg, TURNED.dark)`. */
const DEGREES = Array.from({ length: 25 }, (_, i) => -180 + i * 15);
export const TURNED = { deg: DEGREES, dark: DEGREES.map((d) => { const a = (d * Math.PI) / 180; return darkness(matte([Math.sin(a), 0, Math.cos(a)])); }) };

/** A shadow thrown by something standing `high` dp off the surface: away from the lamp, softer the further it falls. */
export function thrown(high: number, strength: number): string {
  const [x, y] = [(-LAMP[0] / LAMP[2]) * high, (-LAMP[1] / LAMP[2]) * high];
  return `${x.toFixed(1)}px ${y.toFixed(1)}px ${(high * 1.6 + 1).toFixed(1)}px rgba(0,0,0,${strength})`;
}

/** The clear gloss of a photo: what it mirrors of the room, and how much it dims what is seen through it. */
export const PHOTO_GLOSS = (() => {
  const mirrored = fresnel(LAMP[2]);
  return { over: `linear-gradient(135deg, rgba(255,255,255,${(mirrored + 0.2).toFixed(3)}) 0%, rgba(255,255,255,${mirrored.toFixed(3)}) 55%)`, through: darkness((1 - mirrored) * (1 - fresnel(1))) };
})();
