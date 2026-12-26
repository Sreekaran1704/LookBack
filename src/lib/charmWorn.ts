import { colors, deep } from './charmDesigns';
import { coversHair, PORTRAIT_OPTIONS, type Portrait } from './portrait';

/**
 * The charms a character wears, drawn as part of the character: in its own ink, and fitted to that very person. Units are the portrait's (64 × 64, eyes at
 * 26.8 and 37.2 across, 30.2 down). What sits on the head (glasses, hairpin) goes through the head's own transform, what sits on the neck (necklace, scarf)
 * follows the build, and nothing leaves the picture. Pure, tested in __tests__/charmWorn.test.ts.
 */
export const WORN = { necklace: 12, watch: 13, hairpin: 14, scarf: 15, glasses: 16, companion: 17 } as const;
type Worn = { design: number; progress: number; edition: number; stage: number };
/** Colors of the person that a charm shows: their skin and sleeve. */
export type Dyes = { skin: string; sleeve: string };

const INK = '#2A211C';
const HAIR = 0.55;
const gold = 'url(#gold)', goldR = 'url(#goldR)', goldV = 'url(#goldV)';
const pale = ['#86cfba', '#f0a199', '#9cc3ee', '#f8cd8a', '#d2b0e2'];
const many = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');
const n2 = (v: number) => String(Math.round(v * 100) / 100);
const P = (d: string, f: string, s = INK, w = HAIR) => `<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const L = (d: string, s: string, w: number) => P(d, 'none', s, w);
const C = (x: number, y: number, r: number, f: string, s = 'none', w = HAIR) => `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
const at = (x: number, y: number, b: string, k = 1, a = 0) => `<g transform="translate(${n2(x)} ${n2(y)}) rotate(${n2(a)}) scale(${k})">${b}</g>`;
const pearl = (x: number, y: number, r: number) => C(x, y, r, 'url(#pearl)', '#8a7350', 0.22) + C(x - r * 0.3, y - r * 0.35, r * 0.26, '#fff');
/** A stone in its setting, with one bright facet and a glint. */
const stone = (x: number, y: number, r: number, e: number) =>
  C(x, y, r, goldR, INK, 0.36) + C(x, y, r * 0.72, colors[e]!, deep[e]!, 0.24) + P(`M${n2(x - r * 0.56)} ${n2(y)}A${n2(r * 0.56)} ${n2(r * 0.56)} 0 0 1 ${n2(x)} ${n2(y - r * 0.56)}L${n2(x)} ${n2(y - r * 0.18)}L${n2(x - r * 0.18)} ${n2(y)}Z`, pale[e]!, 'none', 0) + C(x - r * 0.26, y - r * 0.28, r * 0.13, '#fff');

const option = <K extends keyof typeof PORTRAIT_OPTIONS>(p: Portrait, k: K) => PORTRAIT_OPTIONS[k][p[k]] as string;
export const neckWidth = (p: Portrait) => ({ slim: 7, medium: 8.5, broad: 10.5 })[option(p, 'build')] ?? 8.5;
const shoulder = (p: Portrait) => ({ slim: 48, medium: 51, broad: 55 })[option(p, 'build')] ?? 51;
/** How the head is set: tall hair and covers make room above it (FilmPortrait uses this very transform). */
export const TALL = ['bun', 'top knot', 'afro', 'coils', 'twist-out', 'space buns', 'puffs', 'high pony'];
export const headTransform = (p: Portrait) =>
  option(p, 'cover') !== 'none' || TALL.includes(option(p, 'hair')) ? 'translate(-3.84 3.6) scale(1.12 0.92)' : 'translate(-6.4 -3.8) scale(1.2 1.08)';

/** A charm's days: a small bright bead for each one, along a line. */
const days = (d: number, f: (t: number) => readonly [number, number], c = '#fff3cf', r = 0.2) => many(d, (j) => { const [x, y] = f(j / 30); return C(x, y, r, c); });

function necklace({ progress: d, stage: s, edition: e }: Worn, p: Portrait, scarf: boolean) {
  // From behind the neck, over the collar, onto the chest.
  const w = neckWidth(p) / 2 + 1.7, top = 46.4 + (scarf ? 4 : 0);
  const hang = (deep_: number, wide = w) => (t: number) => [32 + wide * (2 * t - 1), top + 4 * deep_ * t * (1 - t)] as const;
  const chain = (deep_: number, wide = w) => { const q = `M${n2(32 - wide)} ${top}Q32 ${n2(top + 2 * deep_)} ${n2(32 + wide)} ${top}`; return L(q, '#6b3f17', 1) + L(q, '#e7b75f', 0.62) + `<path d="${q}" fill="none" stroke="#fff2c8" stroke-width=".34" stroke-dasharray=".5 .5"/>`; };
  const one = hang(4.7), mid = one(0.5);
  let o = s >= 4 ? chain(8.2, w + 0.9) + chain(4.7) : chain(4.7);
  if (s >= 1) o += many(11, (j) => { const [x, y] = one((j + 0.5) / 11); return pearl(x, y, 0.78); });
  o += days(d, (t) => { const [x, y] = one(t); return [x, y + (s >= 1 ? 1.05 : 0.7)]; }, '#f3cf82', 0.17);
  if (s >= 2) o += many(5, (j) => { const [x, y] = one([0.14, 0.32, 0.5, 0.68, 0.86][j]!); return stone(x, y, 1.15, e); });
  if (s >= 3) o += many(10, (j) => pearl(mid[0] + Math.sin(j * Math.PI / 5) * 2.35, mid[1] + 3.1 - Math.cos(j * Math.PI / 5) * 2.35, 0.42)) + stone(mid[0], mid[1] + 3.1, 2.05, e);
  return o;
}

function scarf({ progress: d, stage: s, edition: e }: Worn, p: Portrait) {
  const c = colors[e]!, b = deep[e]!, w = neckWidth(p) / 2;
  const [l, r] = [32 - w - 5.2, 32 + w + 5.2];
  // Two soft rolls round the neck, tucked close under the jaw, wide enough to rest on the shoulders.
  const roll = `M${l} 45.4C${l - 1.2} 47 ${l - 0.8} 50.4 ${l + 1.4} 51.8Q32 57.4 ${r - 1.4} 51.8C${r + 0.8} 50.4 ${r + 1.2} 47 ${r} 45.4Q${r - 0.6} 44 ${r - 1.8} 44.3Q32 50.2 ${l + 1.8} 44.3Q${l + 0.6} 44 ${l} 45.4Z`;
  let o = '';
  const k = r - 4.4;
  if (s >= 1) {
    const tail = `M${k - 2.2} 52.4Q${k - 1.2} 58 ${k - 2.4} 65.4L${k + 3.6} 66Q${k + 4.4} 58 ${k + 2.6} 51.6Z`;
    o += P(tail, c) + L(`M${k + 0.2} 54Q${k + 1} 59 ${k + 0.2} 65`, b, 0.5) + L(`M${k - 1} 54Q${k - 0.2} 59 ${k - 1.1} 64.6`, pale[e]!, 0.6);
    if (s >= 2) o += L(`M${k - 1.7} 59.2L${k + 3.3} 59.6M${k - 1.8} 61.2L${k + 3.5} 61.6`, '#fff3dc', 0.85);
    if (s >= 3) o += many(6, (j) => L(`M${n2(k - 2 + j * 1.05)} 65.2v2.6`, j % 2 ? '#fff3dc' : INK, 0.6));
  }
  o += P(roll, c);
  o += L(`M${l + 0.6} 48.4Q32 54.4 ${r - 0.6} 48.4`, b, 0.6) + L(`M${l + 1.2} 46.4Q32 52 ${r - 1.2} 46.4`, pale[e]!, 0.75) + L(`M${l + 3.6} 52.2Q${l + 2.6} 50.6 ${l + 3.4} 49.4M${l + 7} 53.4Q${l + 6} 52 ${l + 6.8} 50.8`, b, 0.45);
  if (s >= 2) o += L(`M${l + 0.4} 49.9Q32 55.9 ${r - 0.4} 49.9`, '#fff3dc', 0.85);
  o += days(d, (t) => [l + 1.8 + (r - l - 3.6) * t, 47.5 + 4 * 2.95 * t * (1 - t) * 0.98], '#fff3dc', 0.17);
  if (s >= 1) o += P(`M${k - 2.6} 49.6Q${k} 47.4 ${k + 2.9} 49Q${k + 4.2} 51.4 ${k + 2.8} 53.6Q${k} 55.6 ${k - 2.4} 53.8Q${k - 3.6} 51.6 ${k - 2.6} 49.6Z`, c) + L(`M${k - 1.4} 50.6Q${k} 49.4 ${k + 1.8} 50.2`, pale[e]!, 0.6) + L(`M${k - 1.2} 53Q${k + 0.4} 53.8 ${k + 1.9} 52.8`, b, 0.45);
  if (s >= 4) o += C(k + 0.1, 51.6, 2.5, goldR, INK, 0.5) + C(k + 0.1, 51.6, 1.8, b, 'none') + many(6, (j) => at(k + 0.1, 51.6, L('M0 0V-1.45M0 -.95L-.42 -1.35M0 -.95L.42 -1.35', '#fff3cf', 0.3), 1, j * 60));
  return o;
}

function watch({ progress: d, stage: s, edition: e }: Worn, p: Portrait, dye: Dyes) {
  // A wave: the arm comes up out of the picture's foot in the sleeve of the top they're wearing. Ink first, then skin, so it is one hand.
  const bones: readonly (readonly [string, number])[] = [
    ['M0 11V-1.4', 4.5], ['M-.9 -3.2V-5.8M.9 -3.2V-5.8', 4.9], ['M-2.3 -6.6L-3.7 -11.6', 2.05], ['M-.75 -7.4L-1.25 -13.3', 2.1], ['M.95 -7.3L1.3 -13', 2.1], ['M2.45 -6.4L3.7 -11', 1.9], ['M-2.2 -3.2Q-4.6 -4.4 -6.1 -7.4', 2.1],
  ];
  const drawn = (c: string, more: number) => bones.map(([q, w]) => L(q, c, w + more)).join('');
  const hand = drawn(INK, 1.05) + drawn(dye.skin, 0) + L('M-1.7 -6.9V-8M.1 -7.3V-8.6M1.75 -7V-8M-2.3 -2.6Q-.8 -3.2 -.6 -5.2', '#00000038', 0.42) + C(0.4, -3.6, 1.5, '#ffffff14');
  const c = colors[e]!;
  let on = '';
  if (s === 3 || s === 4) on = many(3, (j) => P(`M-3 ${-0.7 + j * 1.5}H3V${0.8 + j * 1.5}H-3Z`, j % 2 ? '#dfe5ea' : goldV, INK, 0.4)) + L('M-1.1 -.6V3.7M1.1 -.6V3.7', '#6b3f1799', 0.3);
  else on = P('M-2.95 -.5Q0 .3 2.95 -.5V3.3Q0 4.1 -2.95 3.3Z', c) + L('M-2.3 .3Q0 .9 2.3 .3', pale[e]!, 0.4) + `<path d="M-2.5 2.7Q0 3.4 2.5 2.7" fill="none" stroke="#fff3dc" stroke-width=".28" stroke-dasharray=".5 .4"/>` + (s === 1 ? P('M-1.5 -.7H1.5V3.7H-1.5Z', 'none', INK, 1.05) + P('M-1.5 -.7H1.5V3.7H-1.5Z', 'none', '#e7b75f', 0.6) + L('M-1.4 1.5H.5', '#e7b75f', 0.5) : '');
  if (s >= 2)
    on += P('M2.8 .7H3.9V2.3H2.8Z', gold, INK, 0.35) + C(0, 1.5, 3.5, goldR, INK, 0.5) + C(0, 1.5, 2.65, 'url(#face)', '#7d4a1e', 0.25) + many(12, (j) => at(0, 1.5, L('M0 -2.3v.35', INK, j % 3 ? 0.18 : 0.36), 1, j * 30)) + L('M0 1.5L-1.1 .3M0 1.5L1 -.2', '#20456b', 0.42) +
      (s >= 4 ? `<g transform="translate(0 1.5)"><g motion="turn" seconds="12">${L('M0 .5V-2.05', '#b44237', 0.24)}</g></g>` : '') + C(0, 1.5, 0.3, '#6b3f17');
  on += days(d, (t) => (s >= 2 ? [Math.sin(t * 6.283) * 3.05, 1.5 - Math.cos(t * 6.283) * 3.05] : [-2.4 + 4.8 * t, 1.6]), s >= 2 ? '#6b3f17' : '#fff3dc', 0.15);
  const cuff = P('M-4 6.6Q0 7.9 4 6.6L5 17H-5Z', dye.sleeve) + P('M-4.2 5.8Q0 7.1 4.2 5.8L4.4 8Q0 9.4 -4.4 8Z', dye.sleeve) + L('M-3.6 8.4L-4 15', '#ffffff30', 0.7) + L('M2.6 8.8L3.3 15.6', '#00000030', 0.7);
  return at(Math.min(54.6, shoulder(p) + 3.4), 50.6, hand + on + cuff, 0.92, 9);
}

const petals = (r: number, c: string, dark: string, light: string) =>
  many(5, (j) => at(0, 0, P(`M0 0C${n2(-r * 0.7)} ${n2(-r * 0.3)} ${n2(-r * 0.56)} ${n2(-r)} 0 ${n2(-r * 0.95)}C${n2(r * 0.56)} ${n2(-r)} ${n2(r * 0.7)} ${n2(-r * 0.3)} 0 0Z`, c, INK, 0.4) + L(`M0 ${n2(-r * 0.3)}V${n2(-r * 0.62)}`, dark, 0.3) + L(`M${n2(-r * 0.34)} ${n2(-r * 0.56)}Q${n2(-r * 0.26)} ${n2(-r * 0.8)} ${n2(-r * 0.06)} ${n2(-r * 0.82)}`, light, 0.35), 1, j * 72)) +
  C(0, 0, r * 0.28, goldR, INK, 0.3) + many(5, (j) => C(Math.sin(j * 1.257) * r * 0.16, -Math.cos(j * 1.257) * r * 0.16, r * 0.06, '#fff3cf'));

function hairpin({ progress: d, stage: s, edition: e }: Worn, p: Portrait) {
  const c = colors[e]!, leaf = (x: number, y: number, a: number, k = 1) => at(x, y, P('M0 0Q-1.9 -1.6 0 -4.8Q1.9 -1.6 0 0Z', c, INK, 0.4) + L('M0 -.6V-3.4M0 -1.6L-.6 -2.3M0 -1.6L.6 -2.3', pale[e]!, 0.28), k, a);
  let o = L('M-6.2 0H4.4', INK, 1.5) + L('M-6.2 0H4.4', '#e7b75f', 0.85) + L('M-6 -.2H4', '#fff2c8', 0.25) + stone(-6.2, 0, 1.15, e);
  o += days(d, (t) => [-5 + 9 * t, 0], '#7d4a1e', 0.14);
  if (s >= 4) o += many(3, (j) => { const [x, y] = [-1.4 + j * 2, 6.4 + (j === 1 ? 1.5 : 0) + j * 0.3]; return `<path d="M${x} 1V${y}" fill="none" stroke="#c48f42" stroke-width=".42" stroke-dasharray=".6 .4"/>` + pearl(x, y + 0.7, 0.85); });
  if (s >= 1) o += leaf(1.6, 0.4, 64) + leaf(0.4, -0.8, 18, 0.9) + leaf(-1.4, 0.4, -58, 0.95) + leaf(-0.4, 1, 148, 0.8);
  if (s >= 3) o += at(-3.6, 1, petals(2.5, '#f8b8a8', '#c06656', '#fff0ea')) + at(3.6, 1.4, petals(2.5, '#fbeccb', '#c09a5c', '#ffffff'));
  if (s >= 2) o += petals(3.7, '#c94b40', '#7a201d', '#f2a093');
  // Over the ear, where the hair is swept to; on a cover it is pinned to the cloth.
  return `<g transform="${headTransform(p)}">` + at(coversHair(p) ? 43.6 : 44.6, coversHair(p) ? 17.4 : 18.4, o, 0.92, 26) + '</g>';
}

function glasses({ progress: d, stage: s, edition: e }: Worn, p: Portrait) {
  const c = colors[e]!, b = deep[e]!, eyes = [26.8, 37.2], y = 30.3, r = 4.35;
  const wire = s ? '#e7b75f' : '#59545c';
  const [frame, inside] = s >= 2 ? [c, 0.9] : [wire, 0.55];
  let o = '';
  // Round to the ears, behind the front of the frame.
  o += many(2, (k) => { const z = option(p, 'cover') === 'hijab' ? [21, 43] : [18.8, 45.2], a = k ? 41.4 : 22.6; return L(`M${a} ${y - 1.2}L${z[k]} ${y - 1.6}`, INK, 1.35) + L(`M${a} ${y - 1.2}L${z[k]} ${y - 1.6}`, wire, 0.7); });
  o += eyes.map((x) => (s >= 3 ? C(x, y, r - 0.3, c + '40') : '') + P(`M${x - 2.7} ${y + 0.9}L${x + 0.5} ${y - 3.2}L${x + 1.7} ${y - 2.9}L${x - 1.9} ${y + 2}Z`, '#ffffff38', 'none', 0) + C(x, y, r, 'none', INK, inside + 0.7) + C(x, y, r, 'none', frame, inside) + (s >= 2 ? L(`M${x - 3.6} ${y - 2.4}A4.35 4.35 0 0 1 ${x + 0.4} ${y - 4.33}`, pale[e]!, 0.4) : '')).join('');
  o += L(`M30.9 ${y - 0.9}Q32 ${y - 2.1} 33.1 ${y - 0.9}`, INK, 1.35) + L(`M30.9 ${y - 0.9}Q32 ${y - 2.1} 33.1 ${y - 0.9}`, wire, 0.75);
  if (s >= 4) o += many(2, (k) => `<g transform="translate(${eyes[k]} ${y}) scale(${k ? 1 : -1} 1)">` + P('M-3.5 -3Q0 -6.2 4 -4.6L5.9 -5.6L5.2 -2.2Q2.6 -5 -3.5 -3Z', goldV, INK, 0.42) + many(3, (j) => C(-0.6 + j * 1.4, -4.55 + j * 0.06, 0.3, c, b, 0.12)) + C(4.7, -4.1, 0.62, c, b, 0.2) + C(4.5, -4.3, 0.18, '#fff') + '</g>');
  o += days(d, (t) => { const q = t * 12.566, k = q >= 6.283 ? 1 : 0; return [eyes[k]! + Math.sin(q) * r, y - Math.cos(q) * r]; }, s >= 2 ? '#fff3dc' : '#fff', 0.14);
  return `<g transform="${headTransform(p)}">${o}</g>`;
}

/** One charm on this person, in the portrait's units, without the picture's own frame. `kitten`: the companion's drawing, which keeps its fur. */
export function wornCharm(item: Worn, p: Portrait, dye: Dyes, { scarf: under = false, kitten = '' }: { scarf?: boolean; kitten?: string } = {}): string {
  switch (item.design) {
    case WORN.necklace: return necklace(item, p, under);
    case WORN.watch: return watch(item, p, dye);
    case WORN.hairpin: return hairpin(item, p);
    case WORN.scarf: return scarf(item, p);
    case WORN.glasses: return glasses(item, p);
    // It sits in front of them, both paws on the picture's edge.
    default: return `<g transform="translate(${n2(shoulder(p) - 41.4)} 24.6) scale(.108)">${kitten}</g>`;
  }
}

/** Back to front, as they are worn. */
const ORDER = [WORN.necklace, WORN.scarf, WORN.glasses, WORN.hairpin, WORN.companion, WORN.watch];
export const inOrder = <T extends { design: number }>(items: readonly T[]): T[] => ORDER.flatMap((d) => items.filter((a) => a.design === d));

/** Where the portrait's own units sit on the stamp (64 × 72), and the picture's window, which nothing worn may leave. Small stamps show the face larger. */
export const onStamp = (small: boolean) => ({ transform: small ? 'translate(-3.2 3) scale(1.1)' : 'translate(1.6 4.5) scale(0.95)', window: small ? ([5, 5, 54, 61] as const) : ([5, 5, 54, 54] as const) });

/** What a person takes off for it: nobody wears two pairs of glasses. */
export function dressedFor(p: Portrait, items: readonly { design: number }[]): Portrait {
  if (!items.some((a) => a.design === WORN.glasses)) return p;
  const own = ['glasses', 'round specs', 'sunglasses'].includes(option(p, 'accessory'));
  return { ...p, glasses: 0, ...(own ? { accessory: 0 } : null) };
}

/** Its close-up, in the portrait's units. */
export const WORN_CLOSE: Record<number, string> = { 12: '24 43.6 16 16', 13: '43 34.6 23.4 23.4', 14: '39 9 16.4 16.4', 15: '20.6 41.6 25 25', 16: '14.6 14 34.8 34.8', 17: '38.6 40.6 22 22' };

/** What a big stamp's picture shows of the portrait, in the portrait's own units: left, top, right, bottom (`onStamp(false)`). */
export const PRINT = [(5 - 1.6) / 0.95, (5 - 4.5) / 0.95, (59 - 1.6) / 0.95, (59 - 4.5) / 0.95] as const;

/** Where to look to see a charm on the person wearing it: its close-up with some of them around it (at least `around` units), never past the picture's edge. [left, top, side] */
export function wornWindow(design: number, around = 28): [number, number, number] {
  const [x, y, w] = WORN_CLOSE[design]!.split(' ').map(Number) as [number, number, number];
  const side = Math.min(Math.max(w * 1.3, around), PRINT[3] - PRINT[1] - 1);
  const within = (at: number, low: number, high: number) => Math.min(Math.max(at, low + 0.5), high - 0.5 - side);
  return [within(x + w / 2 - side / 2, PRINT[0], PRINT[2]), within(y + w / 2 - side / 2, PRINT[1], PRINT[3]), side];
}
