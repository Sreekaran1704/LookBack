/**
 * The case's back as a real window (`components/scrapbook/WindowCase.tsx`): the sky behind it worked out from where the sun and the
 * moon are (`sky.ts`), and all the light in the case coming from it. Pure; tested in __tests__/windowLight.test.ts.
 *
 * The physics, in the order light meets it:
 * - air: sunlight scattered once on its way (Rayleigh by air, Mie by haze, ozone's blue), so noon is blue and a low sun is red by itself;
 * - glass: Fresnel at both faces for how much passes, Snell for the bend; inside, the same Fresnel mirrors the lamps in it at night;
 * - the case: Lambert's cosine and the inverse square, with real shadows of the boards, the bars and the diaries, and the window mirrored
 *   in the boards by Fresnel. One bounce off the inside stands for the rest.
 * Three small passes: the air (`AIR`), the whole sky as the shelves see it (`FAR_SKY`), then the case itself (`WINDOW_CASE`).
 * It is drawn once into a picture and again only when the light has changed, so it costs nothing while you look.
 */
import type { Sky } from './sky';

/** What the window faces: the side of the sky the sun crosses, east on the left, west on the right (mirrored south of the equator). */
export interface View {
  /** Across the window (0 left - 1 right) and up it (0 the horizon - 1 its top); outside those it is out of sight. */
  x: number;
  y: number;
}
/** The window takes in this much of the sky either side of its middle, and up. */
const SIDE = 118;
const UP = 78;

export function viewOf(at: { alt: number; az: number }, lat: number): View {
  const middle = lat >= 0 ? 180 : 0;
  const off = ((at.az - middle + 540) % 360) - 180;
  return { x: 0.5 + (off / SIDE) * 0.5, y: at.alt / UP };
}

/** Which way its light comes from: right, up, and into the picture (the window is behind the shelves). A unit vector. */
export function comingFrom(at: { alt: number; az: number }, lat: number): [number, number, number] {
  const { x } = viewOf(at, lat);
  // Across the window, not across the ground: a sun seen at its left edge shines in from the left.
  const side = Math.max(-1, Math.min(1, (x - 0.5) * 2)) * 62 * (Math.PI / 180);
  const alt = Math.max(0, at.alt) * (Math.PI / 180);
  return [Math.sin(side) * Math.cos(alt), Math.sin(alt), Math.cos(side) * Math.cos(alt)];
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Each 0 (none) - 1 (as much as there is): the sky covered, pouring, snowing, blowing. */
export interface Weather { cloud: number; rain: number; snow: number; wind: number }
export const CLEAR: Weather = { cloud: 0, rain: 0, snow: 0, wind: 0 };

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
const YEAR: readonly Season[] = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
/** The season outside: by the month, the other way round south of the equator, and always green close to it. */
export function seasonOf(at: Date, lat: number): Season {
  if (Math.abs(lat) < 10) return 'summer';
  return YEAR[(at.getMonth() + (lat < 0 ? 6 : 0)) % 12] ?? 'summer';
}
/** What the hills wear (a share of the light they send back: red, green, blue). */
const GROUND: Record<Season, [number, number, number]> = { spring: [0.92, 1.16, 0.74], summer: [0.78, 1.06, 0.66], autumn: [1.3, 0.96, 0.6], winter: [1.04, 0.98, 0.92] };
export const groundOf = (season: Season, snow: number) => GROUND[season].map((v, i) => mix(v, [2.5, 2.6, 2.75][i] ?? 1, snow)) as [number, number, number];
/** What comes down from the tree by itself: petals, leaves, or nothing. */
export const FALLS: Record<Season, number> = { spring: 1, summer: 0, autumn: 2, winter: 0 };

export interface WindowState {
  sun: [number, number, number];
  moon: [number, number, number];
  sunAt: View;
  moonAt: View;
  sunAlt: number;
  moonLit: number;
  /** The way the moon's bright side faces, in radians clockwise from up. */
  moonBright: number;
  /** How far on the shelf lamps are (0-1): only once the window no longer lights the shelves. */
  lamps: number;
  /** The moon's own turn: its north (radians clockwise from up), the middle of its face (east, north, radians), its size, its light through the air. */
  moonFace: [number, number, number];
  moonSize: number;
  moonLight: [number, number, number];
  /** Stars in the window: across, up, strength, warmth. */
  stars: [number, number, number, number][];
  weather: Weather;
  season: Season;
  /** Sunlight as it gets here through the air, and as it lights the clouds from below. */
  sunLight: [number, number, number];
  /** How wide the eye is open: more in the dark. */
  exposure: number;
  sunWarm: [number, number, number];
}

const EARTH = 6371;
const AIR_TOP = 6471;
const RAYLEIGH = [0.0058, 0.0135, 0.0331] as const;
const OZONE = [0.00065, 0.00188, 0.000085] as const;
const HAZE = 0.0042 * 1.1;
/** What is left of sunlight (red, green, blue) after its way through the air, seen from `up` km at a sun `alt` degrees high. */
export function throughAir(alt: number, up = 0.2): [number, number, number] {
  const a = (Math.max(alt, -0.3) * Math.PI) / 180;
  const y = EARTH + up;
  const b = y * Math.sin(a);
  const way = -b + Math.sqrt(b * b - y * y + AIR_TOP * AIR_TOP);
  const n = 200;
  let air = 0; let haze = 0; let ozone = 0;
  for (let i = 0; i < n; i++) {
    const s = ((i + 0.5) / n) ** 2 * way;
    const step = (((i + 1) / n) ** 2 - (i / n) ** 2) * way;
    const h = Math.max(0, Math.hypot(s * Math.cos(a), y + s * Math.sin(a)) - EARTH);
    air += Math.exp(-h / 8) * step; haze += Math.exp(-h / 1.2) * step; ozone += Math.max(0, 1 - Math.abs(h - 25) / 15) * step;
  }
  return [0, 1, 2].map((i) => Math.exp(-((RAYLEIGH[i] ?? 0) * air + HAZE * haze + (OZONE[i] ?? 0) * ozone))) as [number, number, number];
}

export function windowState(sky: Sky, lat: number, weather: Weather = CLEAR, season: Season = 'summer'): WindowState {
  // Overcast takes about two thirds of the light away, so the lamps come on earlier under it.
  const gloom = weather.cloud * 4;
  return {
    sun: comingFrom(sky.sun, lat), moon: comingFrom(sky.moon, lat),
    sunAt: viewOf(sky.sun, lat), moonAt: viewOf(sky.moon, lat),
    sunAlt: sky.sun.alt, moonLit: sky.moon.lit, moonBright: (sky.moon.bright * Math.PI) / 180,
    lamps: 1 - smooth(-5 + gloom, -1 + gloom, sky.sun.alt), weather, season,
    moonFace: [sky.moon.north, ...sky.moon.middle].map((v) => (v * Math.PI) / 180) as [number, number, number], moonSize: sky.moon.size, moonLight: throughAir(sky.moon.alt),
    stars: sky.stars.map((s): [number, number, number, number] => { const v = viewOf(s, lat); return [v.x, v.y, Math.min(1.6, 10 ** (-0.16 * (s.magnitude - 0.2)))* smooth(0, 14, s.alt), s.warmth]; })
      .filter(([x, y]) => x > 0 && x < 1 && y < 1).slice(0, MAX_STARS),
    exposure: mix(mix(1.5, 0.95, smooth(2, 25, sky.sun.alt)), 5, 1 - smooth(-12, 3, sky.sun.alt)) * (1 + 0.15 * weather.cloud),
    sunLight: throughAir(sky.sun.alt), sunWarm: throughAir(sky.sun.alt, 3).map((v) => v * smooth(-3, 4, sky.sun.alt)) as [number, number, number],
  };
}

/** Diaries standing in the case, for their shadows: left, right and top edge (dp in the case's inside) and their shelf. */
export interface Standing { left: number; right: number; height: number; shelf: number }
export const MAX_DIARIES = 10;
export const MAX_SHELVES = 5;
export const MAX_STARS = 40;

/** How far in the back looks (the same as `Cupboard`'s compartments) and the window's own bars, as in the shaders below. */
const WALL = 15;
const CEILING = 13;
const FLOOR = 19;
const SASH = 6;
const RAIL = 9;
const BAR = 3;
/** The glazing bar across, this far up. */
const ACROSS = 0.7;
/** The panes of glass, as drawn: [x, y, width, height], two rows of three to a shelf. */
export function paneRects(width: number, shelves: readonly (readonly [number, number])[]): [number, number, number, number][] {
  const across = (width - WALL * 2) / width;
  return shelves.flatMap(([top, front]) => {
    const h = front - top;
    const down = (h - CEILING - FLOOR) / h;
    const rows = [[h * ACROSS + BAR, h - SASH], [RAIL, h * ACROSS - BAR]] as const;
    return rows.flatMap(([low, high]) => [0, 1, 2].map((i): [number, number, number, number] => {
      const from = (i * width) / 3 + (i === 0 ? SASH : BAR);
      const to = ((i + 1) * width) / 3 - (i === 2 ? SASH : BAR);
      return [WALL + from * across, top + CEILING + (h - high) * down, (to - from) * across, (high - low) * down];
    }));
  });
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export interface CaseLook { timber: string; bars: string; metal: string }
/** Everything `FAR_SKY` and `WINDOW_CASE` are told, in the order they ask for it (`SKY`). */
export function caseUniforms(o: {
  width: number; height: number; scale: number; shelves: readonly (readonly [number, number])[]; diaries: readonly Standing[]; light: WindowState; look: CaseLook;
  tree: readonly [number, number]; moon: readonly [number, number];
}): number[] {
  const { light } = o;
  const fill = (n: number, wide: number, of: (i: number) => readonly number[] | undefined) => Array.from({ length: n }, (_, i) => of(i) ?? Array.from({ length: wide }, () => 0)).flat();
  return [o.width, o.height, o.scale, Math.min(o.shelves.length, MAX_SHELVES), ...fill(MAX_SHELVES, 2, (i) => o.shelves[i]),
    ...fill(MAX_DIARIES, 4, (i) => { const b = o.diaries[i]; return b && [b.left, b.right, b.height, b.shelf]; }),
    ...light.sun, ...light.moon, light.sunAt.x, light.sunAt.y, light.moonAt.x, light.moonAt.y, light.sunAlt, light.exposure, ...light.sunLight, ...light.sunWarm,
    light.moonLit, light.moonBright, light.lamps, light.weather.cloud, light.weather.rain, ...rgb(o.look.timber), ...rgb(o.look.bars), ...rgb(o.look.metal),
    ...groundOf(light.season, light.weather.snow), ...o.tree, ...light.moonFace, light.moonSize, ...light.moonLight, ...o.moon, ...fill(MAX_STARS, 4, (i) => light.stars[i])];
}

/** Snow lying on the bars outside: banked in the corners, blown up on the side the wind goes to. An SVG path over the foot of every pane. */
export function lyingSnow(panes: readonly (readonly [number, number, number, number])[], wind: number): string {
  return panes.map(([x, y, w, h], i) => {
    const foot = y + h + 0.6;
    const top = Array.from({ length: 13 }, (_, k) => {
      const u = k / 12;
      const bank = 2.6 * (1 + wind * 0.6) * u ** 6 + 2.6 * (1 - wind * 0.6) * (1 - u) ** 6;
      const lump = Math.sin(u * 7 + i * 2.1) * 0.7 + Math.sin(u * 17 + i * 4.3) * 0.35;
      return [x + u * w, foot - (4 + bank + lump)] as const;
    });
    const curve = top.slice(1).map(([px, py], k) => { const [ax, ay] = top[k] ?? [px, py]; return `Q ${ax.toFixed(2)} ${ay.toFixed(2)} ${((ax + px) / 2).toFixed(2)} ${((ay + py) / 2).toFixed(2)}`; }).join(' ');
    const end = top[12] ?? [x + w, foot];
    return `M ${x} ${foot} L ${x} ${(top[0]?.[1] ?? foot).toFixed(2)} ${curve} L ${end[0].toFixed(2)} ${end[1].toFixed(2)} L ${x + w} ${foot} Z`;
  }).join(' ');
}
/** Its color in this light, at the top and in its own shade below. */
export function snowColors(state: WindowState): [string, string] {
  const day = smooth(-9, 6, state.sunAlt) * (1 - 0.14 * state.weather.cloud);
  const lit = [mix(0.27 + 0.12 * state.moonLit, 0.95, day), mix(0.31 + 0.13 * state.moonLit, 0.965, day), mix(0.42 + 0.14 * state.moonLit, 0.99, day)];
  const hex = (k: number, blue: number) => `#${lit.map((v, i) => Math.round(Math.min(1, v * (i === 2 ? blue : k)) * 255).toString(16).padStart(2, '0')).join('')}`;
  return [hex(1, 1), hex(0.76, 0.88)];
}

/** What the window and the lamps do to a diary's spine, which faces you: the window is behind it, so by day it is in soft shade with a lit edge. */
export interface SpineLight { /** The light on it, against plain daylight (red, green, blue); none until the sky has been painted. */ by?: [number, number, number]; /** -1 the light grazes its left edge, 1 its right. */ side: number; edge: number; color: string; lamp: number }
const LAMPLIGHT = [1, 0.72, 0.42] as const;
const LUMA = [0.3, 0.5, 0.2] as const;
/** The film curve the shaders end in (`tone`). */
const film = (c: number) => Math.min(1, (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14)) ** (1 / 2.2);
/** Mid-grey cloth, and how it looks in plain daylight. */
const CLOTH = 0.2;
/** The most the case may darken or brighten a diary: its year always reads. */
const LEAST = 0.64;
const MOST = 1.12;
/** What the sky's middle (linear light, `FAR_SKY`) and the lamps leave on a diary's back, as the case itself is lit: by the room and the sun in it, a little past its edges, by the lamp. */
export function lightOn(state: WindowState, sky: readonly number[]): [number, number, number] {
  const grey = sky.reduce((sum, v, i) => sum + v * (LUMA[i] ?? 0), 0);
  const sun = smooth(-0.8, 3, state.sunAlt) * (1 - state.weather.cloud);
  const seen = [0, 1, 2].map((i) => film(CLOTH * state.exposure * (grey * 1.24 * ([1.03, 1, 0.96][i] ?? 1) + (sky[i] ?? 0) * 0.2 + (state.sunLight[i] ?? 0) * sun * 0.34 + (LAMPLIGHT[i] ?? 0) * state.lamps * 0.3 + 0.002)) / CLOTH ** (1 / 2.2));
  const level = seen.reduce((sum, v, i) => sum + v * (LUMA[i] ?? 0), 0);
  // The eye gets used to most of a light's color.
  return seen.map((v) => Math.max(LEAST, Math.min(MOST, level)) * mix(1, v / Math.max(level, 0.001), 0.3)) as [number, number, number];
}
/** A color in that light. */
export const litBy = (hex: string, by: readonly number[]) => `#${rgb(hex).map((v, i) => Math.round(Math.min(1, v * (by[i] ?? 1)) * 255).toString(16).padStart(2, '0')).join('')}`;
/** The small picture's kept light, back to linear (`back_`). */
export const unkeep = (bytes: ArrayLike<number>): [number, number, number] => [0, 1, 2].map((i) => ((bytes[i] ?? 0) / 255) ** 2 * Number(HOLDS)) as [number, number, number];

export function spineLight(state: WindowState, sky: readonly number[] | null): SpineLight {
  const hex = (c: readonly number[]) => { const top = Math.max(...c, 0.001); return `#${c.map((v) => Math.round((0.35 + 0.65 * (v / top)) * 255).toString(16).padStart(2, '0')).join('')}`; };
  const bySun = state.sunAlt > -1;
  const clear = 1 - state.weather.cloud;
  return {
    by: sky ? lightOn(state, sky) : undefined, side: clear * Math.max(-1, Math.min(1, (bySun ? state.sun[0] : state.moon[0]) * 1.4)),
    edge: bySun ? (0.5 * clear + 0.24 * state.weather.cloud) * smooth(-3, 3, state.sunAlt) + 0.04 : 0.16 * state.moonLit * clear,
    color: bySun ? (state.weather.cloud > 0.5 && sky ? hex(sky) : hex(state.sunLight)) : '#C9D6FF', lamp: state.lamps,
  };
}

/** The brightest light the two small pictures hold, and their sizes. */
const HOLDS = '24.0';
export const AIR_SIZE = [48, 96] as const;
export const FAR_SIZE = [36, 48] as const;

const SHARED = `
const float PI = 3.14159265;
// Light is brighter than a picture can hold, so it is kept as the square root of its share of HOLDS.
const float HOLDS = ${HOLDS};
float3 keep(float3 c) { return sqrt(clamp(c / HOLDS, 0.0, 1.0)); }
float3 back_(float3 c) { return c * c * HOLDS; }
float hash(float2 p) { p = fract(p * float2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(float2 p) { float2 i = floor(p); float2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + float2(1, 0)), f.x), mix(hash(i + float2(0, 1)), hash(i + float2(1, 1)), f.x), f.y); }
float cloudy(float2 p) { float a = 0.0; float w = 0.5; for (int i = 0; i < 5; i++) { a += w * noise(p); p = p * 2.03 + 17.0; w *= 0.5; } return a; }

// The direction seen at a place on the window (x across 0-1, y up from the horizon 0-1): the same sides as sunDir.
float3 seenAt(float2 w) { float s = (w.x - 0.5) * 2.0 * 62.0 * PI / 180.0; float a = max(0.0, w.y) * ${UP}.0 * PI / 180.0; return float3(sin(s) * cos(a), sin(a), cos(s) * cos(a)); }
float3 trueSun() { float a = sunAlt * PI / 180.0; float3 f = normalize(float3(sunDir.x, 0.0, sunDir.z) + float3(0, 0, 1e-4)); return float3(f.x * cos(a), sin(a), f.z * cos(a)); }

`;

const AIR_CODE = `// ---- the air -----------------------------------------------------------------------------------------------------------------
const float R0 = 6371.0;
const float R1 = 6471.0;
float out_(float3 o, float3 d, float r) { float b = dot(o, d); float c = dot(o, o) - r * r; float h = b * b - c; return h < 0.0 ? -1.0 : -b + sqrt(h); }
float in_(float3 o, float3 d, float r) { float b = dot(o, d); float c = dot(o, o) - r * r; float h = b * b - c; return h < 0.0 ? -1.0 : -b - sqrt(h); }
const float3 RAY = float3(0.0058, 0.0135, 0.0331);
const float3 OZ = float3(0.00065, 0.00188, 0.000085);
const float MIE = 0.0042;
float3 thick(float h) { return float3(exp(-h / 8.0), exp(-h / 1.2), max(0.0, 1.0 - abs(h - 25.0) / 15.0)); }
float3 through(float3 o, float3 d) {
  if (in_(o, d, R0) > 0.0) { return float3(0.0); }
  float l = out_(o, d, R1) / 8.0; float3 s = float3(0.0);
  for (int i = 0; i < 8; i++) { s += thick(length(o + d * (float(i) + 0.5) * l) - R0) * l; }
  return exp(-(RAY * s.x + MIE * 1.1 * s.y + OZ * s.z));
}
float3 air(float3 d, float3 sun) {
  float3 o = float3(0.0, R0 + 0.2, 0.0);
  float l = out_(o, d, R1); float seg = l / 20.0;
  float3 sum = float3(0.0); float3 s = float3(0.0);
  float mu = dot(d, sun);
  float pr = 3.0 / (16.0 * PI) * (1.0 + mu * mu);
  float g = 0.76; float pm = 3.0 / (8.0 * PI) * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  for (int i = 0; i < 20; i++) {
    float3 p = o + d * (float(i) + 0.5) * seg; float3 t = thick(length(p) - R0) * seg; s += t;
    float3 a = exp(-(RAY * s.x + MIE * 1.1 * s.y + OZ * s.z));
    sum += through(p, sun) * a * (RAY * t.x * (pr + 0.035) + MIE * t.y * pm);
  }
  return sum * 20.0;
}`;

/** Pass 1: only the air, over the whole window. */
export const AIR = `
uniform float2 size;
uniform float3 sunDir;
uniform float sunAlt;
${SHARED}
${AIR_CODE}
half4 main(float2 p) { return half4(half3(keep(air(seenAt(float2(p.x / size.x, max(0.004, 1.0 - p.y / size.y))), trueSun()))), 1.0); }
`;

const SKY = `
uniform shader airMap;
uniform shader moonMap;
uniform float2 size;
uniform float scale;
uniform float shelves;
uniform float2 shelf[${MAX_SHELVES}];
uniform float4 diary[${MAX_DIARIES}];
uniform float3 sunDir;
uniform float3 moonDir;
uniform float2 sunAt;
uniform float2 moonAt;
uniform float sunAlt;
uniform float ev;
uniform float3 sunLight;
uniform float3 sunWarm;
uniform float moonLit;
uniform float moonBright;
uniform float lamps;
uniform float cloud;
uniform float rain;
uniform float3 lining;
uniform float3 bars;
uniform float3 metal;
uniform float3 ground;
uniform float2 treeSize;
uniform float3 moonFace;
uniform float moonSize;
uniform float3 moonLight;
uniform float2 moonMapSize;
uniform float4 star[${MAX_STARS}];
const float WALL = 15.0;
const float CEILING = 13.0;
const float FLOOR = 19.0;
const float DEEP = 92.0;   // how deep the case is (dp)
const float BAR = 3.0;     // half a glazing bar
const float SASH = 6.0;    // the window's own frame
const float RAIL = 9.0;    // its foot, thicker
const float ACROSS = 0.7;  // how far up the bar across is
const float BOOK = 60.0;   // a diary reaches from 8 behind the front to here

${SHARED}
${AIR_CODE}
float3 airAt(float2 w) { return back_(airMap.eval(float2(clamp(w.x, 0.02, 0.98) * ${AIR_SIZE[0]}.0, clamp(1.0 - w.y, 0.01, 0.99) * ${AIR_SIZE[1]}.0)).rgb); }
// Heaped cloud: rolled over itself, so it billows.
float puff(float2 p) { return cloudy(p * 1.15 + 0.75 * float2(cloudy(p * 1.3 + 3.1), cloudy(p * 1.3 + 9.7))); }
// Everything outside, in linear light. "far" = 1 for what lights the shelves (no sharp sun or stars).
float3 sky(float2 w, float far) {
  float3 d = seenAt(float2(w.x, max(w.y, 0.004)));
  // The view itself is worked out point by point (a small picture would show its steps); the shelves' light can be coarse.
  float3 c = far < 0.5 ? air(d, trueSun()) : airAt(w);
  // Night: airglow, and the moon's own light on the air.
  c += float3(0.0021, 0.0038, 0.0088) * (1.0 + 1.8 * exp(-w.y * 4.0));
  if (moonDir.y > 0.0) { c += float3(0.007, 0.010, 0.016) * moonLit * (0.30 + 0.8 * pow(max(0.0, dot(d, moonDir)), 24.0)); }
  float3 clean = c;
  float night = smoothstep(-5.0, -14.0, sunAlt);
  if (far < 0.5) {
    if (night > 0.0) {
      float2 q = w * float2(size.x, size.x) / 6.5; float2 cell = floor(q); float r = hash(cell + 3.0);
      if (r > 0.90) { float2 at = float2(hash(cell + 11.0), hash(cell + 23.0)) * 0.7 + 0.15; float m = pow(hash(cell + 41.0), 6.0);
        c += float3(0.95, 0.97, 1.0) * (0.03 + 0.24 * m) * night * smoothstep(0.075 + 0.085 * m, 0.0, length(fract(q) - at)) * smoothstep(0.02, 0.25, w.y); }
      // The stars you'd know, in their places tonight, and the planets.
      for (int i = 0; i < ${MAX_STARS}; i++) {
        float4 s = star[i]; if (s.z <= 0.0) { break; }
        float r = length((w - s.xy) * size); if (r > 9.0) { continue; }
        float R = 0.42 + 0.52 * s.z; float3 dye = s.w < 0.0 ? mix(float3(1.0), float3(0.70, 0.82, 1.0), -s.w) : mix(float3(1.0), float3(1.0, 0.66, 0.38), s.w);
        c += dye * night * s.z * (1.25 * smoothstep(R, R * 0.35, r) + 0.055 * exp(-r / 1.3));
      }
    }
    // The sun's own disc, reddened by the air it comes through.
    float2 e = (w - sunAt) * size;
    float r = length(e);
    float up = smoothstep(-0.9, 0.5, sunAlt) * pow(1.0 - cloud, 2.0);
    c += sunLight * up * (14.0 * smoothstep(9.5, 8.3, r) + 0.7 * exp(-r / 13.0) + 0.16 * exp(-r / 55.0));
  }
  // Hills on the horizon, in the air's own color: further ones paler. Each has its own long back, with trees along the nearer ones.
  float land = 0.0;
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float line = 0.105 - 0.024 * k + (0.050 - 0.007 * k) * (cloudy(float2(w.x * (1.5 + 0.8 * k) + 9.0 * k + 2.0, k * 3.0)) - 0.5) * 2.0;
    line += 0.0016 * k * (noise(float2(w.x * (90.0 + 40.0 * k), k)) + 0.6 * noise(float2(w.x * (210.0 + 60.0 * k), k + 4.0)));
    float a = smoothstep(line + 0.002, line - 0.002, w.y);
    float3 haze = airAt(float2(w.x, 0.05)); haze = mix(haze, float3(dot(haze, float3(0.25, 0.5, 0.25))) * float3(0.86, 0.98, 1.10), 0.6) + float3(0.0018, 0.0034, 0.0072);
    // Under cloud the land loses its sun, and most of its color.
    haze = mix(haze, float3(dot(haze, float3(0.25, 0.5, 0.25))) * float3(0.56, 0.60, 0.62), 0.85 * cloud);
    // Mist lies in the valleys; folds of the land catch or lose the light.
    float fold = 0.82 + 0.36 * cloudy(float2(w.x * (9.0 + 5.0 * k) + k * 5.0, (line - w.y) * 60.0 + w.x * 5.0));
    float mist = smoothstep(0.0, 0.05, line - w.y) * 0.22;
    float3 body = haze * (0.60 - 0.135 * k) * mix(float3(1.0), ground, (0.22 + 0.24 * k) * (1.0 - 0.45 * cloud)) * fold;
    c = mix(c, mix(body, haze * 0.62, mist) + float3(0.0004, 0.0006, 0.0008), a); land = max(land, a);
  }
  // Clouds, two layers: high thin streaks, and heaps lit on the side the sun is, shaded on the other; all over in rain and snow.
  float3 lit = airAt(float2(0.5 + (w.x - 0.5) * 0.3, 0.42)) * 1.5 + float3(0.004, 0.006, 0.010);
  float grey = dot(lit, float3(0.3, 0.5, 0.2)) + 0.0045;
  float3 warm = sunWarm * 0.42 * (1.0 - cloud);
  float thin = smoothstep(0.50, 0.86, cloudy(float2(w.x * 1.5 + w.y * 1.4, w.y * 11.0 - w.x * 1.2) + 40.0)) * 0.42 * (1.0 - land) * smoothstep(0.12, 0.4, w.y) * (1.0 - cloud);
  c = mix(c, lit * 0.95 + warm * 1.15, thin);
  float2 cp = float2(w.x * 2.7 + 3.4, w.y * 6.2 / (0.62 + 0.55 * w.y) + 1.7);
  float n = puff(cp);
  float2 to = normalize(sunAt - w + float2(0.001, 0.002)) * float2(0.13, 0.20);
  float side = clamp(0.5 + (n - puff(cp + to)) * 3.4, 0.0, 1.0);
  float some = smoothstep(mix(0.555, 0.02, cloud), mix(0.68, 0.24, cloud), n) * (1.0 - land) * mix(0.92, 1.0, cloud) * smoothstep(0.05, 0.16, w.y + cloud);
  float3 heap = mix(lit * float3(0.52, 0.55, 0.62), lit * 1.12 + warm * 1.35, side);
  float3 pall = float3(grey) * mix(float3(0.72, 0.95, 1.45), float3(0.92, 0.97, 1.03), smoothstep(-8.0, 2.0, sunAlt)) * (0.34 + 0.52 * side + 0.35 * n);
  c = mix(c, mix(heap, pall, cloud), some);
  c = mix(c, float3(grey) * float3(0.56, 0.60, 0.65) * (0.66 + 0.6 * n), cloud * 0.42 * (1.0 - 0.6 * land));
  // Rain and snow clouds are thick: less gets through them, and all that is lit by the sky darkens with them.
  c *= 1.0 - 0.34 * rain;
  // The moon: a sphere lit by the sun, its dark side faintly lit by the earth, its seas darker.
  if (far < 0.5 && moonDir.y > -0.02) {
    float2 e = (w - moonAt) * size; float R = 13.0 * moonSize;
    // Low down, air lifts its foot more than its head, and it is flattened.
    e.y /= mix(0.84, 1.0, smoothstep(0.0, 0.16, moonDir.y)); float r = length(e) / R;
    float show = smoothstep(-0.02, 0.03, moonDir.y) * (1.0 - cloud) * (1.0 - land);
    float3 glowOf = moonLight / max(0.02, max(moonLight.r, max(moonLight.g, moonLight.b)));
    c += mix(float3(0.5, 0.56, 0.7), glowOf * 0.62, smoothstep(0.35, 0.05, moonDir.y)) * 0.045 * moonLit * exp(-max(0.0, r - 1.0) * 0.9) * show * smoothstep(3.0, -6.0, sunAlt);
    if (r < 1.0) {
      float3 nrm = float3(e / R, sqrt(1.0 - r * r));
      float ph = acos(clamp(2.0 * moonLit - 1.0, -1.0, 1.0));
      float3 l = float3(sin(moonBright) * sin(ph), cos(moonBright) * sin(ph), cos(ph));
      // The point of the real moon seen here: its own north, nod and sway, then its map (brightness, and the lean of the ground).
      float2 m = e / R; float2 up2 = float2(sin(moonFace.x), cos(moonFace.x)); float2 right2 = float2(up2.y, -up2.x);
      float3 v = float3(dot(m, right2), dot(m, up2), nrm.z);
      float la = asin(clamp(v.z * sin(moonFace.z) + v.y * cos(moonFace.z), -1.0, 1.0)); float lo = atan(v.x, v.z * cos(moonFace.z) - v.y * sin(moonFace.z)) + moonFace.y;
      float2 on = float2(sin(lo) * cos(la), sin(la)) * 0.985;
      float3 map = moonMap.eval(float2(0.5 + 0.5 * on.x, 0.5 - 0.5 * on.y) * moonMapSize).rgb;
      float2 lean = (map.gb - 0.5) * 0.8; nrm = normalize(nrm + float3(right2 * lean.x + up2 * lean.y, 0.0));
      float face = pow(map.r, 1.7) * 1.3;
      // The moon's dust sends light straight back, so its edge isn't darker (Lommel-Seeliger).
      float s1 = max(0.0, dot(nrm, l)); float ls = s1 / max(0.05, s1 + max(0.05, nrm.z)) * 2.0 * smoothstep(0.0, 0.10, s1);
      float3 body = float3(1.0, 0.965, 0.90) * mix(float3(1.0), glowOf, 0.85 * smoothstep(0.42, 0.04, moonDir.y)) * face * (ls * 0.95 + 0.010);
      float edge = smoothstep(1.0, 0.93, r);
      // No stars before it, and the air's own light in front: its dark side is the sky.
      c = mix(c, clean + body * mix(0.135, 0.40, smoothstep(-6.0, 10.0, sunAlt)), edge * show);
    }
  }
  return c;
}

`;

/** Pass 2: everything outside, without its sharp parts: what lights the shelves. */
export const FAR_SKY = `${SKY}
half4 main(float2 p) { return half4(half3(keep(sky(float2(p.x / ${FAR_SIZE[0]}.0, 1.0 - p.y / ${FAR_SIZE[1]}.0), 1.0))), 1.0); }
`;

/** Where the tree stands: to the right, leaning in, as large as the window lets it be. A place (dp) → a place in its picture (0-1). */
const TREE = `
float2 inTree(float2 p) {
  float th = clamp(size.y * 1.04, size.x * 1.1, size.x * 1.75); float tw = th * treeSize.x / treeSize.y;
  return float2((p.x - size.x + tw * 0.80) / tw, (p.y - (size.y - th) * 0.5) / th);
}
float4 treeAt(float2 u) { if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) { return float4(0.0); } return float4(treeMap.eval(u * treeSize)); }
`;

/** Pass 3: the case. */
export const WINDOW_CASE = `
uniform shader farMap;
uniform shader treeMap;
${SKY}
${TREE}
float3 farAt(float2 w) { return back_(farMap.eval(float2(clamp(w.x, 0.02, 0.98) * ${FAR_SIZE[0]}.0, clamp(1.0 - w.y, 0.02, 0.98) * ${FAR_SIZE[1]}.0)).rgb); }
// ---- glass and the case --------------------------------------------------------------------------------------------------------
float fresnel(float c) { float s = sqrt(max(0.0, 1.0 - c * c)) / 1.52; float t = sqrt(1.0 - s * s);
  float a = (c - 1.52 * t) / (c + 1.52 * t); float b = (t - 1.52 * c) / (t + 1.52 * c); return clamp((a * a + b * b) * 0.5, 0.0, 1.0); }
float pane(float c) { float r = fresnel(c); return (1.0 - r) / (1.0 + r); } // both faces, and what goes to and fro between them

float2 room(float r) { int k = int(r + 0.5); float2 o = float2(0.0); for (int i = 0; i < ${MAX_SHELVES}; i++) { if (i == k) { o = shelf[i]; } } return o; }
// Is there glass at (x across, y up from this shelf's board) of a compartment w wide, h high? The frame stands round it, the bars cross it.
float open(float2 p, float w, float h) {
  float edge = min(min(p.x, w - p.x), h - p.y) - SASH; edge = min(edge, p.y - RAIL);
  float third = w / 3.0;
  float bx = min(min(abs(p.x - third), abs(p.x - 2.0 * third)), abs(p.y - ACROSS * h)) - BAR;
  return smoothstep(-0.4, 0.6, min(edge, bx));
}
// How much of the sun gets between the branches there: leaves dapple the shelves.
float dapple(float2 q, float w, float r) { float2 rm = room(r); return 1.0 - 0.75 * treeAt(inTree(float2(q.x / w * size.x, rm.y - FLOOR - q.y))).a; }
// Does a line from p towards l meet a diary on this shelf before it is t long?
float behind(float3 p, float3 l, float t, float r) {
  float free = 1.0;
  for (int i = 0; i < ${MAX_DIARIES}; i++) {
    float4 b = diary[i]; if (b.z <= 0.0 || abs(b.w - r) > 0.5) { continue; }
    float3 lo = (float3(b.x, 0.0, 8.0) - p) / l; float3 hi = (float3(b.y, b.z, BOOK) - p) / l;
    float3 n = min(lo, hi); float3 f = max(lo, hi); float a = max(max(n.x, n.y), n.z); float z = min(min(f.x, f.y), f.z);
    if (z > max(a, 0.05) && a < t) { free = 0.0; }
  }
  return free;
}
const float3 LAMP = float3(1.0, 0.72, 0.42);

// The light falling on p (x across, y up, z back from the front) of a surface facing n.
float3 fallsOn(float3 p, float3 n, float w, float h, float r, float seed) {
  float2 rm = room(r);
  float3 e = float3(0.0);
  // Straight from the sun or the moon, through the glass. A few points of the disc, so shadows soften with distance.
  for (int s = 0; s < 2; s++) {
    float3 l0 = s == 0 ? sunDir : moonDir;
    float3 power = float3(0.0);
    if (s == 0) { power = mix(float3(dot(sunLight, float3(0.34))), sunLight, 0.8) * 1.15 * smoothstep(-0.8, 1.5, sunAlt) * (1.0 - cloud); }
    else { power = float3(0.62, 0.74, 1.0) * 0.055 * moonLit * smoothstep(0.0, 0.08, moonDir.y) * smoothstep(-2.0, -8.0, sunAlt) * (1.0 - cloud); }
    if (power.x + power.y + power.z < 0.001) { continue; }
    float got = 0.0;
    for (int i = 0; i < 6; i++) {
      float a = (float(i) + seed) * 2.399; float3 l = normalize(l0 + 0.022 * sqrt((float(i) + 0.5) / 6.0) * float3(cos(a), sin(a), 0.0));
      float c = dot(n, l); if (c <= 0.0 || l.z < 0.02) { continue; }
      float t = (DEEP - p.z) / l.z; float3 q = p + l * t;
      float o = open(q.xy, w, h); if (o <= 0.0) { continue; }
      got += c * o * pane(l.z) * behind(p, l, t, r) * dapple(q.xy, w, r);
    }
    e += power * got / 6.0;
  }
  // From all over the sky seen through the window.
  float3 glow = float3(0.0);
  for (int i = 0; i < 4; i++) { for (int j = 0; j < 4; j++) {
    float2 q = float2((float(i) + hash(p.xy + float2(seed, float(j)))) / 4.0 * w, (float(j) + hash(p.zx + float2(float(i), seed))) / 4.0 * h);
    float3 v = float3(q, DEEP) - p; float d2 = dot(v, v) + 700.0; float3 l = v / sqrt(d2);
    float c = dot(n, l); if (c <= 0.0) { continue; }
    float2 sw = float2(q.x / w, (size.y - (rm.y - FLOOR) - 0.0 + q.y) / size.y);
    glow += farAt(sw) * c * l.z / d2 * open(q, w, h) * pane(l.z) * behind(p, l, 1.0, r);
  } }
  // The eye takes a blue sky's light for white, most of the way.
  glow = mix(glow, float3(dot(glow, float3(0.3, 0.5, 0.2))), 0.5);
  e += glow * (w * h / 16.0) / PI * 1.5;
  // The lamp: a short warm strip under the front of the board above.
  if (lamps > 0.0) {
    float got = 0.0;
    for (int i = 0; i < 5; i++) {
      float3 v = float3(w * (0.40 + 0.05 * (float(i) + seed)), h - 2.0, 16.0) - p; float d2 = dot(v, v) + 30.0; float3 l = v / sqrt(d2);
      got += max(0.0, dot(n, l)) * max(0.0, l.y) / d2 * behind(p, l, 1.0, r);
    }
    e += LAMP * lamps * got / 5.0 * 3200.0;
  }
  return e;
}
float3 tone(float3 c) { c = max(c, float3(0.0)); c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), float3(1.0 / 2.2)); }
float3 lin(float3 c) { return pow(c, float3(2.2)); }
// The room in front of the case: the same daylight, come round through the house and lost its blue.
float3 fromRoom() { return float3(1.03, 1.0, 0.96) * dot(farAt(float2(0.5, 0.5)), float3(0.3, 0.5, 0.2)); }

half4 main(float2 px) {
  float2 p = px / scale;
  float r = -1.0; float2 rm = float2(0.0);
  for (int i = 0; i < ${MAX_SHELVES}; i++) { if (float(i) < shelves && p.y >= shelf[i].x && p.y < shelf[i].y) { r = float(i); rm = shelf[i]; } }
  if (r < 0.0) { return half4(0.0); }
  float W = size.x; float H = rm.y - rm.x; float y = p.y - rm.x; float w = W; float h = H;
  float seed = hash(p * 3.17);
  float3 wood = lin(lining); float3 c;
  // Which side of the box is here, and where on it (the same drawing of its corners as before: each wall a trapezium).
  float left = p.x / WALL; float right = (W - p.x) / WALL; float top = y / CEILING; float foot = (H - y) / FLOOR;
  float m = min(min(left, right), min(top, foot));
  if (m >= 1.0) {
    float2 q = float2((p.x - WALL) / (W - 2.0 * WALL) * w, (1.0 - (y - CEILING) / (H - CEILING - FLOOR)) * h);
    float2 sw = float2(p.x / size.x, 1.0 - p.y / size.y);
    float g = open(q, w, h);
    float third = w / 3.0;
    // Which pane, and how far in from its edge.
    float col = floor(q.x / third); float row = q.y > ACROSS * h ? 1.0 : 0.0; float own = hash(float2(col + 3.0 * row, r) + 5.0);
    float2 lo = float2(col * third + (col < 0.5 ? SASH : BAR), row > 0.5 ? ACROSS * h + BAR : RAIL);
    float2 hi = float2((col + 1.0) * third - (col > 1.5 ? SASH : BAR), row > 0.5 ? h - SASH : ACROSS * h - BAR);
    float4 d4 = float4(q - lo, hi - q); float in1 = min(min(d4.x, d4.y), min(d4.z, d4.w));
    // Hand-drawn glass isn't quite flat: each pane bends the view its own way, by a hair.
    float2 wave = (float2(noise(q * 0.045 + own * 40.0), noise(q * 0.045 + own * 40.0 + 9.0)) - 0.5) * 0.0026;
    c = sky(sw + wave, 0.0) * pane(1.0);
    // Its thickness at the edges: a line of the glass's own green, a bright one where the cut edge catches the sky, and the putty's shade.
    c *= mix(float3(0.62, 0.74, 0.70), float3(1.0), smoothstep(0.0, 1.5, in1)) * (1.0 - 0.22 * exp(-max(in1, 0.0) / 3.0));
    c += farAt(sw) * 0.14 * smoothstep(0.55, 0.0, abs(in1 - 1.5)) * (d4.y == in1 || d4.x == in1 ? 1.0 : 0.35);
    // The room in it, faintly: a soft slant of light, in each pane a little elsewhere.
    float2 f2 = (q - lo) / (hi - lo); float slant = f2.x * 0.8 + f2.y * 0.55 + own * 0.35;
    float sheen = smoothstep(0.62, 0.72, slant) * smoothstep(0.98, 0.86, slant) + 0.5 * smoothstep(1.04, 1.07, slant) * smoothstep(1.16, 1.12, slant);
    c += farAt(float2(0.5, 0.6)) * 0.045 * sheen;
    // By night the lit shelf shows in the glass.
    c += LAMP * lamps * fresnel(0.94) * 0.7 * (0.02 + 0.10 * exp(-length((q - float2(w * 0.5, h * 0.80)) / float2(w * 0.13, h * 0.045))) + 0.012 * q.y / h);
    if (g < 1.0) {
      // The joinery, in section: a rounded bead down the middle of a bar, a quirk either side, then the bevel down to the glass.
      float sv = abs(q.x - third) < abs(q.x - 2.0 * third) ? q.x - third : q.x - 2.0 * third; float sh = q.y - ACROSS * h;
      float4 rim = float4(q.x, w - q.x, (q.y) * SASH / RAIL, h - q.y); float near = min(min(rim.x, rim.y), min(rim.z, rim.w));
      float2 way; float lean; float quirk; float along; float us;
      if (near < SASH + 0.6) {
        way = near == rim.x ? float2(1, 0) : near == rim.y ? float2(-1, 0) : near == rim.z ? float2(0, 1) : float2(0, -1);
        us = near / SASH; lean = us > 0.62 ? 0.86 : us > 0.5 ? -0.5 : us < 0.12 ? 0.6 : 0.04; quirk = smoothstep(0.10, 0.0, abs(us - 0.56)) + 0.7 * smoothstep(0.14, 0.0, us);
        along = way.x != 0.0 ? q.y : q.x;
      } else {
        // Where they cross, the upright runs through.
        bool upright = abs(sv) <= BAR + 0.6; us = (upright ? sv : sh) / BAR; way = upright ? float2(1, 0) : float2(0, 1); along = upright ? q.y : q.x;
        float au = abs(us); lean = au < 0.36 ? us * 1.5 : sign(us) * 0.86; quirk = smoothstep(0.12, 0.0, abs(au - 0.42));
        if (!upright) { quirk = max(quirk, 0.8 * smoothstep(1.6, 0.0, abs(sv) - BAR)); }
      }
      float3 nb = normalize(float3(way * lean, -sqrt(max(0.05, 1.0 - lean * lean))));
      float brushed = 0.95 + 0.10 * noise(float2(along * 0.12, us * 5.0 + 20.0)) + 0.05 * (noise(float2(along * 0.5, us * 14.0)) - 0.5);
      float2 from = sunAlt > -2.0 ? float2(sunDir.x, max(0.25, sunDir.y)) : float2(moonDir.x, max(0.25, moonDir.y));
      float3 sky1 = farAt(float2(0.5, 0.5));
      float3 bar = lin(bars) * brushed * (fallsOn(float3(q, DEEP - 6.0) , nb, w, h, r, seed) + fromRoom() * (0.40 + 0.16 * -nb.z) + sky1 * (0.05 + 0.26 * max(0.0, dot(nb.xy, normalize(from)))) + LAMP * lamps * 0.005);
      bar *= 1.0 - 0.55 * clamp(quirk, 0.0, 1.0);
      // Light bends round a thin edge into the eye: it glows against a bright sky.
      bar += farAt(sw) * 0.07 * smoothstep(0.75, 1.0, abs(us)) * (near < SASH + 0.6 ? 0.6 : 1.0);
      c = mix(bar, c, g);
    }
    // A latch on the right-hand upright, and the frame's two hinges: turned metal, bright along its back.
    float2 at = float2(q.x - 2.0 * third, q.y - 0.40 * h);
    float plate = length(float2(at.x, max(abs(at.y) - 5.5, 0.0))) - 2.1;
    float2 k2 = at - float2(0.0, 1.0); float lever = length(k2 - float2(clamp(k2.x, 0.0, 13.0), -0.10 * clamp(k2.x, 0.0, 13.0))) - 1.35;
    float knob = length(k2 - float2(13.5, -1.4)) - 2.2;
    float hy = min(abs(q.y - 0.20 * h), abs(q.y - 0.86 * h)); float hinge = max(abs(q.x - SASH * 0.55) - 1.5, hy - 5.0);
    float dm = min(min(plate, hinge), min(lever, knob));
    // Its shadow on what is behind it.
    c *= 1.0 - 0.35 * smoothstep(2.2, 0.0, dm) * step(0.0, dm);
    if (dm < 0.4) {
      float round_ = clamp(-dm / 1.6, 0.0, 1.0); float hi1 = knob <= dm + 0.01 ? exp(-dot(k2 - float2(13.0, -0.7), k2 - float2(13.0, -0.7)) * 1.1) : hinge <= dm + 0.01 ? exp(-pow(q.x - SASH * 0.55 + 0.5, 2.0) * 3.0) : lever <= dm + 0.01 ? exp(-pow(k2.y + 0.10 * k2.x - 0.45, 2.0) * 6.0) : exp(-pow(at.x + 0.7, 2.0) * 2.4);
      float3 shine = farAt(float2(0.5, 0.75)) * 0.55 + LAMP * lamps * 0.12;
      float3 mt = lin(metal) * (fromRoom() * (0.22 + 0.34 * round_) + LAMP * lamps * 0.05 + fallsOn(float3(q, DEEP - 9.0), float3(0, 0.3, -0.95), w, h, r, seed)) + lin(metal) * shine * hi1;
      if (hinge <= dm + 0.01) { mt *= 1.0 - 0.6 * smoothstep(0.35, 0.0, abs(hy - 1.7)); }
      c = mix(c, mt, smoothstep(0.4, -0.3, dm));
    }
  } else {
    float z = clamp(m, 0.0, 1.0) * DEEP; float t = clamp(m, 0.0, 1.0);
    float x = (p.x - WALL * t) / (W - 2.0 * WALL * t) * w; float up = (1.0 - (y - CEILING * t) / (H - (CEILING + FLOOR) * t)) * h;
    float3 at; float3 n;
    if (m == left) { at = float3(0.0, up, z); n = float3(1, 0, 0); }
    else if (m == right) { at = float3(w, up, z); n = float3(-1, 0, 0); }
    else if (m == top) { at = float3(x, h, z); n = float3(0, -1, 0); }
    else { at = float3(x, 0.0, z); n = float3(0, 1, 0); }
    at += n * 0.4; at.z = min(at.z, DEEP - 5.0);
    // Timber: long rings drawn out along the plank, wandering round a knot, with fine open pores.
    float2 pl = m == foot || m == top ? float2(x, z) : float2(up, z); pl += float2(37.0 * r, m == top ? 60.0 : 0.0);
    float rings = cloudy(float2(pl.x * 0.011, pl.y * 0.075 + 0.9 * noise(float2(pl.x * 0.02, 3.0 + r)))) * 11.0; float ring = fract(rings);
    float grain = 0.90 + 0.13 * smoothstep(0.0, 0.75, ring) * smoothstep(1.0, 0.86, ring) + 0.07 * (noise(float2(pl.x * 0.09, pl.y * 3.2)) - 0.5);
    float3 e = float3(0.0); for (int k = 0; k < 3; k++) { e += fallsOn(at, n, w, h, r, fract(seed + float(k) * 0.381)); } e /= 3.0;
    // What comes back off the other sides, and from the room in front.
    float3 back = farAt(float2(0.5, 0.5)) * 0.07 + fromRoom() * (0.44 - 0.16 * t) + LAMP * lamps * 0.016 + float3(0.0006);
    c = wood * grain * (e + back);
    // Varnish: the window (or the lamp) mirrored in the board, more the flatter you look at it.
    if (m == foot) {
      float f = fresnel(0.42);
      float tt = (DEEP - z); float2 q = float2(x, 0.42 * tt + noise(float2(x * 0.5, z)) * 1.5);
      float cut = 1.0; for (int i = 0; i < ${MAX_DIARIES}; i++) { float4 b = diary[i]; if (b.z > 0.0 && abs(b.w - r) < 0.5 && x > b.x && x < b.y && z < BOOK) { cut = 0.0; } }
      // Satin, not a mirror: what it shows blurs with its distance, so the bars are soft bands and never look like shadows.
      float glass = 0.0; for (int k = 0; k < 7; k++) { float a = (float(k) + seed) * 2.399; float R = (3.0 + 0.20 * tt) * sqrt((float(k) + 0.5) / 7.0); glass += open(q + R * float2(cos(a), 0.6 * sin(a)), w, h); }
      c += farAt(float2(p.x / size.x, 1.0 - (rm.y - FLOOR - q.y * 2.0) / size.y)) * glass / 7.0 * f * cut * 1.4;
    }
  }
  // The lamp itself: a slim lit strip, and the small shine round it.
  float2 l = float2(p.x - W * 0.5, y - 2.5); float len = W * 0.115;
  float dl = length(float2(max(abs(l.x) - len, 0.0), l.y));
  c += LAMP * lamps * (0.9 * smoothstep(2.0, 1.0, dl) + 0.018 * exp(-dl / 9.0));
  return half4(half3(tone(c * ev)) + half((hash(p * 7.7) - 0.5) / 255.0), 1.0);
}
`;

/**
 * What moves outside, over the painted view (only through the panes): the tree in the wind, and what comes down past it. Petals, leaves and
 * flakes sway as they fall, larger and faster the nearer they are; rain falls in streaks. All of it leans with the wind.
 */
export const OUTSIDE = `
uniform shader farMap;
uniform shader treeMap;
uniform float2 size;
uniform float2 treeSize;
uniform float scale;
uniform float time;
uniform float ev;
uniform float3 sunLight;
uniform float3 sunDir;
uniform float sunAlt;
uniform float moonLit;
uniform float cloud;
uniform float rain;
uniform float snow;
uniform float wind;
uniform float falls;
${SHARED}
${TREE}
float3 farAt(float2 w) { return back_(farMap.eval(float2(clamp(w.x, 0.02, 0.98) * ${FAR_SIZE[0]}.0, clamp(1.0 - w.y, 0.02, 0.98) * ${FAR_SIZE[1]}.0)).rgb); }
float3 tone(float3 c) { c = max(c, float3(0.0)); c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), float3(1.0 / 2.2)); }
half4 main(float2 px) {
  float2 p = px / scale;
  float3 day = farAt(float2(0.5, 0.55));
  float3 sun = sunLight * smoothstep(-0.8, 2.0, sunAlt) * (1.0 - cloud);
  float3 light = day * 0.62 + sun * 0.55 + float3(0.0030, 0.0042, 0.0075) * (0.5 + moonLit);
  // Gusts come and go; twigs give more than the bough, leaves shiver by themselves.
  float2 u = inTree(p); float gust = 0.6 + 0.4 * sin(time * 0.55 + 1.3 * sin(time * 0.23));
  float far_ = clamp(1.15 - u.x, 0.0, 1.0) * clamp(1.05 - u.y * 0.7, 0.0, 1.0); float blow = 0.12 + wind;
  u.x += far_ * blow * (0.012 * wind * gust + 0.010 * sin(time * (0.9 + 0.7 * wind) + u.y * 3.0 + u.x * 2.0) * gust);
  u.y += far_ * blow * 0.006 * sin(time * (1.1 + wind) + u.x * 5.0);
  u += blow * 0.0022 * float2(sin(time * 3.1 + noise(u * 34.0) * 18.0), cos(time * 2.7 + noise(u * 31.0 + 7.0) * 18.0));
  float4 t = treeAt(u);
  float3 c = t.a > 0.0 ? pow(t.rgb / t.a, float3(2.2)) : float3(0.0); float a = t.a;
  // In the dark the eye loses color first.
  c = mix(c, float3(dot(c, float3(0.25, 0.55, 0.2))), 0.62 * smoothstep(0.0, -9.0, sunAlt)) * light * 1.9;
  // Under cloud colors are quieter, and rain or snow in the air veils what stands in it.
  c = mix(c, float3(dot(c, float3(0.25, 0.55, 0.2))), 0.26 * cloud);
  c = mix(c, day * 0.62, 0.12 * rain + 0.16 * snow);
  // What falls. Nearer layers are larger, faster and fewer.
  float kind = snow > 0.0 ? 3.0 : falls; float many = snow > 0.0 ? 0.35 + 0.6 * snow : kind > 0.0 ? 0.13 + 0.42 * wind : 0.0;
  if (many > 0.0) {
    for (int i = 0; i < 5; i++) {
      float k = float(i); if (kind < 2.5 && k > 2.5) { continue; }
      float big = kind > 2.5 ? 0.55 + 0.42 * k : 1.5 + 0.55 * k; float g = kind > 2.5 ? 13.0 + 8.0 * k : 44.0 + 16.0 * k;
      float down = (kind > 2.5 ? 15.0 + 9.0 * k : 17.0 + 7.0 * k); float drift = wind * (kind > 2.5 ? 26.0 + 14.0 * k : 40.0 + 14.0 * k) + 3.0;
      // Seen from the falling air: the grid moves down and away from the tree.
      float2 q = float2(p.x + time * drift, p.y - time * down); float2 cell = floor(q / g + k * 17.3);
      float h = hash(cell + 7.0 * k); if (h > many) { continue; }
      float s = h / many; float turn = time * (0.6 + 1.6 * s) + s * 40.0;
      float2 at = (fract(q / g + k * 17.3) - 0.5 - 0.26 * float2(hash(cell + 3.0) - 0.5 + 0.55 * sin(turn), hash(cell + 9.0) - 0.5)) * g;
      if (kind > 2.5) { float v = smoothstep(big, big * 0.25, length(at)) * (0.62 + 0.08 * k); c = mix(c * a, day * 1.25 + light * 0.35, v) / max(0.001, a + v - a * v) ; a = a + v - a * v; continue; }
      // A petal or a leaf, tumbling: turned in the picture and edge-on by turns.
      float ca = cos(turn * 0.8 + s * 6.0); float sa = sin(turn * 0.8 + s * 6.0); at = float2(at.x * ca + at.y * sa, at.y * ca - at.x * sa); at.y /= 0.30 + 0.70 * abs(sin(turn * 1.3));
      float2 e = at / big; float shape = kind < 1.5 ? length(e * float2(1.0, 1.35)) - 1.0 : length(float2(abs(e.y) + 0.55, e.x * 0.72)) - 1.28;
      float v = smoothstep(0.22, -0.12, shape); if (v <= 0.0) { continue; }
      float3 dye = kind < 1.5 ? mix(float3(0.92, 0.50, 0.60), float3(0.97, 0.80, 0.84), s) : mix(float3(0.62, 0.17, 0.03), float3(0.84, 0.46, 0.07), s) * (1.0 - 0.35 * smoothstep(0.10, 0.0, abs(e.y)));
      c = mix(c, dye * light * 1.7, v); a = max(a, v);
    }
  }
  if (rain > 0.0) {
    for (int i = 0; i < 3; i++) {
      float k = float(i); float g = 6.0 + 4.0 * k; float len = 56.0 + 34.0 * k; float x = p.x + p.y * (0.05 + 0.34 * wind);
      float cx = floor(x / g + k * 5.1); float h = hash(float2(cx, 4.0 + k)); float yy = p.y / len - time * (6.5 + 1.5 * k) * (0.9 + 0.2 * h) + h * 11.0;
      if (hash(float2(cx, floor(yy)) + k) > 0.55 * rain) { continue; }
      float fy = fract(yy); float v = smoothstep(0.55, 0.0, abs(fract(x / g + k * 5.1) - 0.5) * g) * smoothstep(0.35, 0.9, fy) * smoothstep(1.0, 0.96, fy) * (0.16 + 0.07 * k);
      c = mix(c, farAt(float2(p.x / size.x, 0.8)) * 1.35, v); a = a + v - a * v;
    }
  }
  if (a <= 0.0) { return half4(0.0); }
  return half4(half3(tone(c * ev)) * half(a), half(a));
}
`;

/** How often the rain on the glass moves on (s for its slowest drops to cross), and the sizes of its drops (dp). */
export const RAIN = `
uniform shader farMap;
uniform float2 size;
uniform float scale;
uniform float time;
uniform float ev;
uniform float lamps;
uniform float rain;
uniform float3 sunDir;
uniform float sunAlt;
${SHARED}
float3 farAt(float2 w) { return back_(farMap.eval(float2(clamp(w.x, 0.02, 0.98) * ${FAR_SIZE[0]}.0, clamp(1.0 - w.y, 0.02, 0.98) * ${FAR_SIZE[1]}.0)).rgb); }
float3 tone(float3 c) { c = max(c, float3(0.0)); c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), float3(1.0 / 2.2)); }
// One drop: how far inside it (0-1) and the lean of its face.
float3 drop(float2 p, float2 at, float2 r) { float2 e = (p - at) / r; float d = dot(e, e); return d >= 1.0 ? float3(0.0) : float3(e * sqrt(d), 1.0 - d); }
float3 most(float3 a, float3 b) { return b.z > a.z ? b : a; }
half4 main(float2 px) {
  float2 p = px / scale;
  float3 d = float3(0.0);
  // Beads that hold on by surface tension, each in its time: they come, stay and dry or are swept up.
  for (int i = 0; i < 2; i++) {
    float g = i == 0 ? 9.0 : 5.0; float2 q = p / g + float(i) * 31.7; float2 c = floor(q);
    float h = hash(c); float life = fract(time * 0.035 + h * 7.0);
    if (h > 1.0 - 0.34 * rain) {
      float r = (0.055 + 0.25 * pow(hash(c + 5.0), 3.0)) * smoothstep(0.0, 0.06, life) * smoothstep(1.0, 0.8, life);
      d = most(d, drop(fract(q), float2(0.4 + 0.2 * hash(c + 9.0), 0.4 + 0.2 * hash(c + 13.0)), float2(r, r * 1.12)));
    }
  }
  // Drops grown too heavy to hold on: they run, stop, and run again, and leave small ones behind.
  for (int i = 0; i < 2; i++) {
    float w = i == 0 ? 26.0 : 17.0; float len = i == 0 ? 150.0 : 104.0; float2 q = float2(p.x / w + float(i) * 5.3, p.y / len);
    float col = floor(q.x); float h = hash(float2(col, 3.0 + float(i)));
    float way = time * (0.05 + 0.05 * h) + h * 9.0; q.y -= way + 0.055 * sin(way * 18.0) ;
    float row = floor(q.y); float2 f = float2(fract(q.x), fract(q.y)); float k = hash(float2(col, row) + 21.0);
    if (k < 0.35 + 0.5 * rain) {
      float x = 0.32 + 0.36 * hash(float2(col, row) + 2.0) + 0.06 * sin(p.y * 0.07 + k * 20.0) + 0.03 * sin(p.y * 0.19);
      float2 at = float2(x * w, 0.86 * len); float2 here = float2(f.x * w, f.y * len); float R = 2.1 + 1.5 * k;
      d = most(d, drop(here, at, float2(R, R * (here.y < at.y ? 1.75 : 1.05))));
      // Its wake: a clear track, beading up again the older it is.
      float past = at.y - here.y;
      if (past > 0.0) {
        float bead = 7.0; float n = floor(here.y / bead); float br = (0.55 + 0.75 * hash(float2(n, col * 7.0 + row))) * smoothstep(0.80 * len, 0.2 * len, past);
        d = most(d, drop(float2(here.x, fract(here.y / bead) * bead), float2(at.x + (hash(float2(n, col)) - 0.5) * 1.6, bead * 0.5), float2(max(br, 0.01), max(br * 1.2, 0.01))));
      }
    }
  }
  float2 w = float2(p.x / size.x, 1.0 - p.y / size.y);
  if (d.z <= 0.0) { return half4(0.0); }
  // A drop is a strong lens: through it the whole view stands on its head (Snell), its rim turns the light away (Fresnel), and it
  // catches a point of the brightest sky.
  float2 lean = d.xy; float r2 = clamp(1.0 - d.z, 0.0, 1.0);
  float3 c = farAt(float2(w.x - lean.x * 0.34, clamp(0.40 + lean.y * 0.52, 0.03, 0.97))) * 1.06;
  float cosine = sqrt(max(0.0, 1.0 - r2)); float f = 0.02 + 0.98 * pow(1.0 - cosine, 5.0);
  c = c * (1.0 - f) * mix(1.0, 0.42, smoothstep(0.55, 1.0, r2));
  c += farAt(float2(0.5, 0.9)) * 1.5 * smoothstep(0.30, 0.0, length(lean - float2(-0.18, -0.24)));
  // By night the lamp over the shelf glints in its top.
  c += float3(1.0, 0.72, 0.42) * lamps * (0.10 * smoothstep(0.26, 0.0, length(lean - float2(0.0, -0.42))) + 0.006 * r2);
  // A small one is mostly clear: what is behind it shows.
  float a = smoothstep(0.0, 0.16, d.z) * 0.52;
  return half4(half3(tone(c * ev)) * half(a), half(a));
}
`;
