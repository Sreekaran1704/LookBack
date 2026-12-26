/**
 * The startup shot (`components/Intro.tsx`), all its numbers and the paper it is drawn on: the app icon's torn l, the rest
 * of the name torn open beside it, and the camera going in through the l. Pure, tested in __tests__/tornName.test.ts.
 *
 * Everything is measured in units of the name (`NAME_MARK`: its l is 82 tall). `scripts/make-torn-name.mjs` takes the shapes
 * from the icon's own artwork and prints the numbers below.
 */

/** What assets/torn-name.png covers, and how far from an edge (in units) its colors reach. */
export const FIELD = { left: -24, top: -18, width: 460, height: 136, perUnit: 4, range: 8 } as const;
/** Where the name's corner lies on the icon's artwork (1024 px), and the icon pixels to a unit. */
export const ART = { size: 1024, perUnit: 8.8, x: 249.96, y: 170 } as const;
/** The widest part of the l: the camera goes in here. `d` = how far the nearest torn edge is. */
export const WAY_IN = { x: 29.1, y: 32.6, d: 8.1 } as const;
/** The whole name with its torn rims, and the middle of the icon's artwork. */
const NAME = { left: -12, right: 412, middle: 45 } as const;
const ICON_MIDDLE = { x: (ART.size / 2 - ART.x) / ART.perUnit, y: (ART.size / 2 - ART.y) / ART.perUnit } as const;

export interface SheetColors { paper: string; rule: string; inside: string }
/** Each icon's paper, its ruled lines and what shows in its l (measured from the artwork). */
export const SHEETS: Record<string, SheetColors> = {
  PaperInk: { paper: '#0B0B0B', rule: '#343434', inside: '#FDFDFD' },
  PaperIvory: { paper: '#FCDB88', rule: '#CFAE78', inside: '#690F2F' },
  PaperTobacco: { paper: '#FCC298', rule: '#CF9A86', inside: '#690F2F' },
  PaperOxblood: { paper: '#FCC0CB', rule: '#CF98B2', inside: '#690F2F' },
  PaperNavy: { paper: '#B3D4F2', rule: '#93A8D5', inside: '#690F2F' },
};

/** How wide the splash draws the icon's artwork (dp; app.json → expo-splash-screen `imageWidth`). The shot starts there. */
export const SPLASH_DP = 180;
/** The name on the sheet: a share of the width, up to a size in dp (on a tablet it stays a name, not a banner). */
const NAME_SHARE = 0.86;
const NAME_MAX_DP = 460;

/**
 * The sheet's ruling (units): the icon's lines are spaced for a close look (`ICON_ROW`); round a whole name they crowd, so the sheet keeps
 * every fourth of them, as writing paper is ruled, counted from the one the name stands on (`FOOT`, just under the l's foot).
 */
export const ICON_ROW = 13.52;
export const SHEET_ROW = ICON_ROW * 4;
export const FOOT = 84.87;

/** How near the camera is to the paper before anything inside can be seen, and when it is all there (shares of the way). */
export const SEE_FROM = 0.7;
export const SEE_ALL = 0.93;
/** How far Home stands behind the paper, in lengths of the camera's way in. */
const ROOM_BEHIND = 1.5;

export interface Camera {
  /** dp a unit: with the icon as on the splash, with the whole name in view, and the way in (0-1) at which the l has passed the screen's corners. */
  icon: number;
  name: number;
  through: number;
}

/** How close (dp a unit) a hole reaching `d` round the camera covers the screen's corners; held to three quarters of it, as the torn edge is ragged. */
function filledBy(width: number, height: number, d: number): number {
  return Math.hypot(width, height) / 2 / (d * 0.75);
}

export function cameraFor(width: number, height: number): Camera {
  const name = Math.min(width * NAME_SHARE, NAME_MAX_DP) / (NAME.right - NAME.left);
  const filled = filledBy(width, height, WAY_IN.d);
  return { icon: (SPLASH_DP / ART.size) * ART.perUnit, name, through: 1 - name / filled };
}

/** A place on the sheet to look at (the unit in the middle of the screen), and how close (dp a unit). */
export interface View { x: number; y: number; k: number }

/** From one view to another: the scale changes evenly, as it does to the eye. */
export function between(a: View, b: View, grow: number): View {
  'worklet';
  const k = a.k * Math.pow(b.k / a.k, grow);
  const share = a.k === b.k ? grow : (1 / k - 1 / a.k) / (1 / b.k - 1 / a.k);
  return { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share, k };
}

/** From a view in through the paper at `way`: a real move forward, so the paper grows by one over what is left of the way (`through` of it in all). */
export function toward(view: View, way: { x: number; y: number }, through: number, push: number): View {
  'worklet';
  const near = push * through;
  // The l comes to the middle early, before the camera is close, and drifts there in the picture, not on the paper: a place on the paper
  // runs off faster the nearer it is.
  const turn = 1 - Math.pow(1 - Math.min(1, push / 0.8), 3);
  const left = (1 - turn) * (1 - near);
  return { x: way.x + (view.x - way.x) * left, y: way.y + (view.y - way.y) * left, k: view.k / (1 - near) };
}

/** Where the camera looks and how close it is. */
export function lookAt(camera: Camera, grow: number, push: number): View {
  'worklet';
  const view = between({ ...ICON_MIDDLE, k: camera.icon }, { x: (NAME.left + NAME.right) / 2, y: NAME.middle, k: camera.name }, grow);
  return toward(view, WAY_IN, camera.through, push);
}

/**
 * The way in at an even pace to the eye (`time` 0-1): what is near grows ever faster on a straight walk, so the camera
 * slows down by as much. Returns how much of the way is done.
 */
export function walked(camera: { through: number }, time: number): number {
  'worklet';
  if (time >= 1) return 1;
  return (1 - Math.pow(1 - camera.through, time)) / camera.through;
}

/** How large Home stands behind the paper: further off until the camera is through. */
export function homeScale(push: number): number {
  'worklet';
  return ROOM_BEHIND / (ROOM_BEHIND + 1 - push);
}

/** How much of what is inside can be seen. */
export function seen(push: number): number {
  'worklet';
  const t = Math.max(0, Math.min(1, (push - SEE_FROM) / (SEE_ALL - SEE_FROM)));
  return t * t * (3 - 2 * t);
}

/**
 * Love view's opening (`components/LoveOpening.tsx`): the page you were on falls back behind the l of "letters", "+love" tears open beside
 * it, love goes over to the front ("love letters"), and the camera goes in through its l. The shapes are assets/torn-love.png, a cell for
 * each word: from where to where it reaches on the word's own measure.
 */
export const LOVE_FIELD = { top: -18, width: 576, height: 136, perUnit: 4, range: 8 } as const;
const CELLS = { letters: { lo: -20, hi: 276, at: 0 }, plus: { lo: -30, hi: 30, at: 296 }, love: { lo: -20, hi: 200, at: 356 } } as const;
/** The way through a word's l, on the word's own measure. */
export const L_WAY = { x: 29.25, y: 27.25, d: 7.7 } as const;
/** Where the words stand: letters + love, then love letters. */
const PLUS_X = 281;
const LOVE_X = 303;
const LETTERS_X = 201;
/** How high love lifts to pass over letters: its own height and the torn rims. */
const LIFT = 100;
const VIEWS = { letters: { left: -12, right: 266 }, sum: { left: -12, right: 494 }, name: { left: -12, right: 472 } } as const;

const smooth = (t: number) => {
  'worklet';
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
/** Where the words are while love goes to the front (`swap` 0-1): up, over, and down, while letters makes room. */
export function loveWords(swap: number): { letters: { x: number; y: number }; love: { x: number; y: number }; plus: { x: number; y: number } } {
  'worklet';
  const over = smooth((swap - 0.2) / 0.55);
  const up = smooth(swap / 0.25) * (1 - smooth((swap - 0.75) / 0.25));
  return { letters: { x: LETTERS_X * over, y: 0 }, love: { x: LOVE_X * (1 - over), y: -LIFT * up }, plus: { x: PLUS_X, y: 0 } };
}

export interface LoveCamera { letters: View; sum: View; name: View; out: number; through: number }
export function loveCamera(width: number, height: number): LoveCamera {
  const view = (n: { left: number; right: number }) => ({ x: (n.left + n.right) / 2, y: NAME.middle, k: Math.min(width * NAME_SHARE, NAME_MAX_DP) / (n.right - n.left) });
  const [letters, sum, name] = [view(VIEWS.letters), view(VIEWS.sum), view(VIEWS.name)];
  const filled = filledBy(width, height, L_WAY.d);
  return { letters, sum, name, out: 1 - letters.k / filled, through: 1 - sum.k / filled };
}
/** `away` 0-1: out of the l to "letters"; `grow`: back to "letters+love"; `swap`: to "love letters"; `push`: in through love's l, wherever it is. */
export function loveLook(camera: LoveCamera, away: number, grow: number, swap: number, push: number): View {
  'worklet';
  if (away < 1) return toward(camera.letters, L_WAY, camera.out, 1 - away);
  const { love } = loveWords(swap);
  return toward(between(between(camera.letters, camera.sum, grow), camera.name, swap), { x: L_WAY.x + love.x, y: L_WAY.y + love.y }, camera.through, push);
}

/**
 * How finely the paper is worked out, as a share of the screen's own points: its edges are softened over a whole dp anyway, and at full size the
 * graphics chip needed ~14 ms a frame on the way in (8 is on time at 120 Hz). `TornSheet` draws it so.
 */
export const FINENESS = 0.6;

/** The paper, worked out for every point of the screen: its torn edges stay sharp however close the camera comes. */
const tornPaper = (shapes: string) => `
uniform shader field;
uniform shader art;
uniform float2 size;
uniform float2 look;
uniform float k;
uniform float open;
uniform float dusk;
uniform float see;
uniform float rules;
uniform float3 paper;
uniform float3 rule;
uniform float3 inside;

float hash(float2 p) { p = fract(p * float2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(float2 p) {
  float2 i = floor(p); float2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + float2(1, 0)), f.x), mix(hash(i + float2(0, 1)), hash(i + float2(1, 1)), f.x), f.y) - 0.5;
}
${shapes}
half4 main(float2 p) {
  float2 u = (p / ${FINENESS} - size * 0.5) / k + look;
  float px = 1.0 / k;
  float3 d = dist(u);
  float shutBy = shut(u.x);
  // Well inside a hole there is only Home, and far from every edge only the sheet: neither needs the edge's roughness.
  if (see >= 1.0 && max(d.r, d.b - shutBy) > 5.0) { return half4(0.0); }
  // The sheet: ruled like the icon, with a little tooth, and the shade the lifted rim throws on it (light from the top left).
  float3 sheet = paper * (1.0 + noise(u * 2.3) * 0.035 + noise(u * 9.0) * 0.03);
  float row = (fract((u.y - ${FOOT}) / ${SHEET_ROW.toFixed(2)} + 0.5) - 0.5) * ${SHEET_ROW.toFixed(2)};
  float half_ = max(0.17, 0.5 * px);
  // Ruled outwards from under the l while the camera draws back: the launch picture Android shows first can't hold lines.
  float ruled = smoothstep(0.0, 60.0, rules * 620.0 - abs(u.x - 29.0));
  sheet = mix(sheet, rule, (1.0 - smoothstep(half_, half_ + max(0.12, px * 0.6), abs(row))) * ruled * 0.85);
  if (d.g < -7.0 && d.b < -7.0) { return half4(half3(clamp(sheet, 0.0, 1.0)), 1.0); }
  float2 v = own(u);
  float rough = noise(v * 1.1) * 1.1 + noise(v * 3.7) * 0.5;
  float fine = noise(v * 11.0) * 0.22 + noise(v * 31.0) * 0.09;
  float close = smoothstep(6.0, 18.0, k);

  // Holes and torn rims, in units from the edge (more than 0 = inside).
  float holeL = d.r + fine * close;
  float holeR = d.b - shutBy + (rough * 0.45 + fine);
  float hole = max(holeL, holeR);
  float wide = (1.9 + 3.0 * noise(v * 0.23 + 7.0) + 1.7 * noise(v * 0.7)) * (1.0 - shutBy / 7.6);
  float rimR = holeR + max(0.35, wide) + fine * 1.4;
  float rimL = d.g + fine * close;
  float rim = max(rimL, rimR);
  float aHole = smoothstep(-px, px, hole);
  float aRim = smoothstep(-px, px, rim);

  if (see >= 1.0 && hole > 3.5) { return half4(0.0); }

  // Each part is worked out only where it shows: all of it everywhere halved the frame rate on the way in (2026-12-25).
  if (aRim < 1.0) {
    float3 e = dist(u - float2(0.9, 1.3));
    float thrown = max(e.g, e.b - shutBy + 1.8 * (1.0 - shutBy / 7.6));
    sheet *= 1.0 - 0.42 * smoothstep(-2.2, 1.2, thrown) * step(rim, 0.0);
  }

  // The torn rim: the sheet's white heart, in fibres, darker where it turns from the light.
  float3 torn = float3(0.0);
  if (aRim > 0.0 && aHole < 1.0) {
    float2 g = float2(dist(u + float2(0.5, 0)).b - d.b, dist(u + float2(0, 0.5)).b - d.b);
    float facing = clamp(dot(g, float2(0.62, 0.78)) * 1.1, -1.0, 1.0);
    float fibre = noise(v * float2(5.0, 6.5)) * 0.16 + noise(v * 17.0) * 0.12 + noise(v * 47.0) * 0.08 * close;
    torn = float3(0.955, 0.945, 0.925) * (0.93 - 0.09 * facing + fibre);
    torn *= 1.0 - 0.28 * (1.0 - smoothstep(0.0, 0.55, rim));
  }

  // Behind it: what the icon shows there, under the shade of the edge it lies behind, and darker as the camera comes near.
  float under = 0.0;
  float3 deep = float3(0.0);
  float3 dark = mix(inside * 0.05, float3(0.035, 0.03, 0.034), 0.6);
  if (aHole > 0.0) {
    float3 b = dist(u - float2(1.0, 1.5));
    under = max(b.r, b.b - shutBy);
    deep = mix(inside * mix(0.3, 1.0, smoothstep(-0.8, 2.6, under)), dark, dusk);
  }

  // The icon's own artwork round its l, until the camera is closer than it was drawn for.
  float2 a = u * ${ART.perUnit} + float2(${ART.x}, ${ART.y}.0);
  float within = smoothstep(0.0, 60.0, min(min(a.x, a.y), min(${ART.size}.0 - a.x, ${ART.size}.0 - a.y)));
  float mine = smoothstep(-5.6, -1.5, d.g) * within * (1.0 - close) * step(d.b - shutBy, d.g + 1.0);
  if (mine > 0.0) {
    float3 icon = float3(art.eval(clamp(a, float2(0.5), float2(${ART.size - 0.5}))).rgb);
    // Not the icon's own lines: the sheet has its ruling.
    float iconRow = abs(fract((u.y - ${FOOT}) / ${ICON_ROW} + 0.5) - 0.5) * ${ICON_ROW};
    sheet = mix(sheet, icon, mine * smoothstep(0.45, 0.9, iconRow));
    if (rimL > rimR - 0.5 || rimR < 0.0) torn = mix(torn, icon, mine);
    if (holeL > holeR) deep = mix(deep, mix(icon, dark, dusk), mine);
  }

  float3 c = mix(sheet, torn, aRim);
  c = mix(c, deep, aHole);
  // Through the hole there is Home; the paper's edge still throws a soft shade on it.
  float clear = aHole * see * mix(1.0, smoothstep(-0.2, 2.6, under), 0.45 * (1.0 - see) + 0.12);
  return half4(half3(clamp(c, 0.0, 1.0)) * half(1.0 - clear), half(1.0 - clear));
}
`;
/** The startup's sheet: the name tears open from the l on. */
export const TORN_PAPER = tornPaper(`float3 dist(float2 u) {
  float2 q = clamp((u - float2(${FIELD.left}.0, ${FIELD.top}.0)) * ${FIELD.perUnit}.0, float2(0.5), float2(${FIELD.width * FIELD.perUnit - 0.5}, ${FIELD.height * FIELD.perUnit - 0.5}));
  return (float3(field.eval(q).rgb) - 0.498) * ${FIELD.range * 2}.0;
}
// How far each letter has still to open (units): the tear runs along the name from the l.
float shut(float x) {
  float t = clamp(open * 1.9 - 0.9 * clamp((x - 48.0) / 360.0, 0.0, 1.0), 0.0, 1.0); return 7.6 * (1.0 - t) * (1.0 - t);
}
float2 own(float2 u) { return u; }`);

const cell = (c: { lo: number; hi: number; at: number }, v: string) =>
  `(${v}.x < ${c.lo}.0 || ${v}.x > ${c.hi}.0 || ${v}.y < ${LOVE_FIELD.top}.0 || ${v}.y > ${LOVE_FIELD.top + LOVE_FIELD.height}.0 ? -8.0 : (field.eval((${v} - float2(${c.lo - c.at}.0, ${LOVE_FIELD.top}.0)) * ${LOVE_FIELD.perUnit}.0).b - 0.498) * ${LOVE_FIELD.range * 2}.0)`;
/**
 * Love view's: three words that move by themselves, each with its own torn edge (`own`, or the fibres would crawl as it goes). "letters" is
 * open from the start; the plus and love tear open with `open`, and the plus mends as love leaves (`swap`).
 */
export const TORN_LOVE = tornPaper(`uniform float2 atLetters;
uniform float2 atPlus;
uniform float2 atLove;
uniform float swap;
// How far a word has still to open: past its own depth and its torn rim, so nothing shows before.
float closed(float t) { t = clamp(t, 0.0, 1.0); return 14.0 * (1.0 - t) * (1.0 - t); }
float3 words(float2 u) {
  float2 a = u - atLetters; float2 b = u - atPlus; float2 c = u - atLove;
  return float3(${cell(CELLS.letters, 'a')},
    ${cell(CELLS.plus, 'b')} - closed(min(open * 2.6, 1.0 - swap * 5.0)),
    ${cell(CELLS.love, 'c')} - closed(open * 2.1 - 0.3 - 0.8 * clamp(c.x / 180.0, 0.0, 1.0)));
}
float3 dist(float2 u) { float3 w = words(u); return float3(-8.0, -8.0, max(w.x, max(w.y, w.z))); }
float shut(float x) { return 0.0; }
float2 own(float2 u) { float3 w = words(u); return w.x >= max(w.y, w.z) ? u - atLetters : (w.y > w.z ? u - atPlus : u - atLove); }`);
