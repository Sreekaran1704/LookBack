import { cassetteFace, CASSETTE_HUB_X, CASSETTE_HUB_Y, cassetteWindowPanels } from '../theme/cassetteFaces';
import type { CassetteStyleId } from '../theme/cassettes';
import { artwork } from './charmArtwork';
import { colors, deep } from './charmDesigns';

/**
 * The charms on a cassette, made to that very cassette: hubs that fit its window, a shell and trim that follow its own corners, a label where its label is (the
 * tape's title is written on it). Units are the cassette's (100 × 63). Pure, tested in __tests__/charmWorn.test.ts.
 */
export const TAPE = { reels: 18, shell: 19, label: 20, trim: 21, sticker: 22, box: 23 } as const;
type OnTape = { design: number; progress: number; edition: number; stage: number };

const gold = 'url(#gold)', goldV = 'url(#goldV)', goldR = 'url(#goldR)';
const SHADE = '#5d3813', LIT = '#fff0c2';
const pale = ['#86cfba', '#f0a199', '#9cc3ee', '#f8cd8a', '#d2b0e2'];
const many = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');
const v = (x: number) => String(Math.round(x * 100) / 100);
const R = (x: number, y: number, w: number, h: number, r: number, f: string, s = 'none', l = 0.3) => `<rect x="${v(x)}" y="${v(y)}" width="${v(w)}" height="${v(h)}" rx="${v(r)}" fill="${f}" stroke="${s}" stroke-width="${l}"/>`;
const C = (x: number, y: number, r: number, f: string, s = 'none', l = 0.3) => `<circle cx="${v(x)}" cy="${v(y)}" r="${v(r)}" fill="${f}" stroke="${s}" stroke-width="${l}"/>`;
const P = (d: string, f: string, s = 'none', l = 0.3) => `<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${l}" stroke-linecap="round" stroke-linejoin="round"/>`;
const at = (x: number, y: number, b: string, k: number | string = 1, a = 0) => `<g transform="translate(${v(x)} ${v(y)}) rotate(${a}) scale(${k})">${b}</g>`;
const star = (x: number, y: number, k: number, c: string) => at(x, y, P('M0 -1Q.12 -.12 1 0Q.12 .12 0 1Q-.12 .12 -1 0Q-.12 -.12 0 -1Z', c), k);
/** The shell's own edge. */
const [X0, Y0, W, H] = [0.7, 0.7, 98.6, 61.6];
const stud = (x: number, y: number, r: number) => C(x + r * 0.15, y + r * 0.3, r, '#00000059') + C(x, y, r, goldR, SHADE, r * 0.12);
const screw = (x: number, y: number, r: number, a: number) => stud(x, y, r) + at(x, y, P(`M${-r * 0.55} 0H${r * 0.55}`, 'none', SHADE, r * 0.26), 1, a);
/** All four corners, each lit from the same side: the piece is turned, its light is not. */
const corners = (f: (sx: 1 | -1, sy: 1 | -1) => string) => ([[1, 1], [-1, 1], [1, -1], [-1, -1]] as const).map(([sx, sy]) => at(sx > 0 ? X0 : X0 + W, sy > 0 ? Y0 : Y0 + H, f(sx, sy), `${sx} ${sy}`)).join('');
const gem = (x: number, y: number, r: number, e: number) =>
  C(x + r * 0.1, y + r * 0.25, r, '#00000059') + C(x, y, r, goldR, SHADE, 0.12) + C(x, y, r * 0.74, `url(#stone${e})`, deep[e]!, 0.12) +
  P(`M${v(x - r * 0.5)} ${v(y)}L${v(x - r * 0.24)} ${v(y - r * 0.44)}H${v(x + r * 0.24)}L${v(x + r * 0.5)} ${v(y)}L${v(x + r * 0.24)} ${v(y + r * 0.44)}H${v(x - r * 0.24)}Z`, colors[e]!, pale[e]! + 'aa', 0.1) + C(x - r * 0.26, y - r * 0.3, r * 0.14, '#fff');

function reels({ progress: d, stage: s, edition: e }: OnTape, id: CassetteStyleId, turning: boolean) {
  const r = hubRadius(id);
  return CASSETTE_HUB_X.map((x) => at(x, CASSETTE_HUB_Y, reelArt(d, e, s, turning), r / 42.5)).join('');
}
/** How large a hub may be on this cassette: inside its window, with the window's edge still showing. */
export const hubRadius = (id: CassetteStyleId) => Math.min(7.6, Math.min(...cassetteWindowPanels(cassetteFace(id)).map((w) => Math.min(CASSETTE_HUB_Y - w.y, w.y + w.height - CASSETTE_HUB_Y))) - 0.7);
/** One hub, drawn round 0,0 with a radius of 42. */
export const reelArt = (d: number, e: number, s: number, turning: boolean) => {
  const both = artwork(18, d, e, s, '');
  return turning ? both : both.replace(/ motion="turn" seconds="8"/g, '');
};

function shell({ progress: d, stage: s, edition: e }: OnTape, id: CassetteStyleId) {
  const r = cassetteFace(id).corner, c = colors[e]!;
  // Clear plastic over the whole tape, thick at its edges: what's under it stays easy to read.
  let o = R(X0, Y0, W, H, r, s >= 1 ? c + '2e' : '#ffffff12') + R(X0 + 1, Y0 + 1, W - 2, H - 2, r - 0.6, 'none', s >= 1 ? c + 'a6' : '#e9f4f8a0', 1.9);
  o += R(X0 + 0.15, Y0 + 0.15, W - 0.3, H - 0.3, r, 'none', '#ffffffc0', 0.34) + R(X0 + 2, Y0 + 2, W - 4, H - 4, Math.max(1, r - 1.6), 'none', '#ffffff80', 0.26);
  o += P(`M${v(X0 + r + 1)} ${Y0 + 0.9}H${v(X0 + W - r - 14)}`, 'none', '#fff', 0.5) + P(`M${v(X0 + r + 6)} ${Y0 + H - 0.9}H${v(X0 + W - r - 1)}`, 'none', '#0000004d', 0.5);
  if (s >= 3) o += P('M20 1.4H29L9 61.6H4V49.4ZM33 1.4H35.4L15.4 61.6H13ZM74 1.4H85L65 61.6H54Z', '#ffffff24');
  if (s >= 2) {
    // The corners cut like a crystal's: three planes each, one of them bright.
    const k = r * 0.3;
    o += corners((sx, sy) => {
      const bright = sx + sy > 0 ? '#ffffffd0' : sx + sy < 0 ? deep[e]! + '90' : '#ffffff78';
      return P(`M${v(k)} ${v(k)}L11.5 .3L7.6 5.6L5.6 7.6L.3 11.5Z`, '#ffffff40') + P(`M${v(k)} ${v(k)}L11.5 .3L7.6 5.6L5.6 7.6Z`, bright) + P(`M11.5 .3L7.6 5.6L5.6 7.6L.3 11.5`, 'none', '#ffffffd9', 0.24) + P(`M${v(k)} ${v(k)}L7.6 5.6M${v(k)} ${v(k)}L5.6 7.6`, 'none', '#ffffffa0', 0.16);
    });
  }
  if (s >= 4) o += '<g motion="glint" seconds="4">' + P('M35.6 1.4H37.2L17.2 61.6H15.6ZM85.4 1.4H86.6L66.6 61.6H65.4Z', 'url(#prism)') + star(12, 12, 2.6, '#fff') + star(88, 14, 1.9, '#fff') + star(83, 52, 2.4, '#fff') + star(50, 21, 1.3, '#fff') + '</g>';
  return o + many(d, (j) => C(20 + j * 2, Y0 + H - 1.05, 0.3, '#fff'));
}

/** Where a tape's paper label lies: its own label's place, above the window. */
export function labelPanel(id: CassetteStyleId) {
  const { label, window } = cassetteFace(id);
  return { x: label.x + 0.8, y: label.y + 0.7, width: label.width - 1.6, height: Math.min(label.height, window.y - label.y) - 1.7, radius: Math.max(0.8, label.radius - 0.4) };
}
function label({ progress: d, stage: s, edition: e }: OnTape, id: CassetteStyleId, dark: boolean) {
  const { x, y, width: w, height: h, radius: r } = labelPanel(id), end = x + w, foot = y + h, c = colors[e]!, b = deep[e]!;
  // Left, where the title is written, it is quiet paper in the tape's own tone; the picture is printed at the right.
  const from = x + w * 0.62;
  let o = R(x + 0.2, y + 0.45, w, h, r, '#00000040') + R(x, y, w, h, r, dark ? '#2b2726' : 'url(#face)', dark ? '#ffffff30' : '#b58e5a90', 0.2) + `<clipPath id="tapeLabel"><rect x="${v(x)}" y="${v(y)}" width="${v(w)}" height="${v(h)}" rx="${v(r)}"/></clipPath>`;
  const rule = dark ? '#ffffff38' : '#b0855155';
  if (s >= 1) o += P(`M${v(x + 2)} ${v(foot - 2.3)}H${v(s >= 2 ? from - 1 : end - 2)}M${v(x + 2)} ${v(foot - 3)}H${v(s >= 2 ? from - 1 : end - 2)}`, 'none', rule, 0.2);
  if (s >= 2) {
    const night = s >= 4;
    const hills = (lift: number, f: string, seed: number) => P(`M${v(from - 6)} ${v(foot)}` + many(9, (j) => `L${v(from - 6 + (j + 0.5) * ((end - from + 7) / 9))} ${v(foot - lift * (0.45 + 0.55 * Math.abs(Math.sin(j * 1.9 + seed))) * Math.min(1, (j + 0.6) / 2.4))}`) + `L${v(end + 1)} ${v(foot)}Z`, f);
    const sun = [end - w * 0.12, y + h * (night ? 0.34 : 0.5)] as const;
    const sky = `M${v(from + 4)} ${v(y)}H${v(end)}V${v(foot)}H${v(from - 4)}Z`;
    o += '<g clip-path="url(#tapeLabel)">' + P(sky, night ? 'url(#night)' : 'url(#dusk)') + P(`M${v(from + 4)} ${v(y)}L${v(from - 4)} ${v(foot)}`, 'none', LIT, 0.34);
    o += night ? C(sun[0], sun[1], h * 0.16, '#fff3cf') + C(sun[0] + h * 0.07, sun[1] - h * 0.05, h * 0.15, '#24385c') + many(8, (j) => star(from + 6 + ((j * 7.3) % (end - from - 8)), y + 1.2 + ((j * 2.7) % (h * 0.45)), 0.35 + (j % 3) * 0.14, '#fff3cf')) : C(sun[0], sun[1], h * 0.34, '#fff6d655') + C(sun[0], sun[1], h * 0.22, '#fff0b8');
    if (s >= 3) o += hills(h * 0.52, night ? '#33507d' : '#d99478', 0.4) + hills(h * 0.36, night ? mix(b, 0.2) : c, 1.7) + hills(h * 0.2, b, 2.9);
    else o += P(`M${v(from - 6)} ${v(foot)}V${v(foot - h * 0.18)}Q${v(from + 10)} ${v(foot - h * 0.32)} ${v(end)} ${v(foot - h * 0.2)}V${v(foot)}Z`, c);
    o += '</g>';
  }
  return o + many(d, (j) => C(x + 2.4 + (w * 0.56 * j) / 30, foot - 1.1, 0.24, dark ? pale[e]! : b));
}
const mix = (hex: string, t: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t) + 90 * t).toString(16).padStart(2, '0')).join('');

function trim({ progress: d, stage: s, edition: e }: OnTape, id: CassetteStyleId) {
  const r = cassetteFace(id).corner;
  const rail = (inset: number, w: number) => R(X0 + inset, Y0 + inset, W - inset * 2, H - inset * 2, Math.max(0.6, r - inset), 'none', SHADE, w + 0.4) + R(X0 + inset, Y0 + inset, W - inset * 2, H - inset * 2, Math.max(0.6, r - inset), 'none', '#c48f42', w) + R(X0 + inset - w * 0.2, Y0 + inset - w * 0.2, W - inset * 2 + w * 0.4, H - inset * 2 + w * 0.4, Math.max(0.6, r - inset), 'none', LIT, w * 0.22);
  let o = R(X0 + 0.5, Y0 + 0.9, W - 1, H - 1, r, 'none', '#00000059', 1.4) + rail(0.35, 1.3);
  if (s >= 2) o += rail(2.7, 0.5);
  o += many(d, (j) => C(20 + 2 * j, Y0 + H - 0.35, 0.24, '#4a2a10'));
  if (s >= 1) {
    // Guards: the shell's round corner outside, an ogee inside.
    const guard = `M${v(r)} -.5H15.5C12.8 .2 12.2 2.9 9.8 3.6C7.2 4 6.9 4.9 6 6S4 7.2 3.6 9.8C2.9 12.2 .2 12.8 -.5 15.5V${v(r)}A${v(r + 0.5)} ${v(r + 0.5)} 0 0 1 ${v(r)} -.5Z`;
    o += corners((sx, sy) => at(sx * 0.2, sy * 0.45, P(guard, '#00000059')) + P(guard, sx + sy > 0 ? gold : sx + sy < 0 ? 'url(#goldD)' : goldV, SHADE, 0.22) + P('M15 -.1C12.4 .5 11.8 3.2 9.5 3.9C6.9 4.4 6.6 5.3 5.7 6.3', 'none', sy > 0 ? LIT : SHADE, 0.26) + (s >= 4 ? P('M4.4 2.9H8.4C6.8 3.5 6 4.6 4.6 4.8C4 6.2 3.4 6.9 2.9 8.3V4.4', 'none', SHADE, 0.22) : ''));
    o += [[4, 4, 20], [96, 4, 70], [4, 59, -30], [96, 59, 45]].map(([x, y, a]) => screw(x!, y!, 1.15, a!)).join('');
  }
  if (s >= 3) o += many(7, (j) => (s >= 4 && j === 3 ? '' : stud(23 + j * 9, Y0 + 0.35, 0.85) + stud(23 + j * 9, Y0 + H - 0.35, 0.85))) + many(3, (j) => stud(X0 + 0.35, 21.5 + j * 10, 0.85) + stud(X0 + W - 0.35, 21.5 + j * 10, 0.85));
  if (s >= 4) o += [Y0 + 0.4, Y0 + H - 0.4].map((y) => at(50, y, P('M-13 0Q-11.6 -.2 -11 -1.7H11Q11.6 -.2 13 0Q11.6 .2 11 1.7H-11Q-11.6 .2 -13 0Z', '#00000059')) + at(50, y - 0.2, P('M-13 0Q-11.6 -.2 -11 -1.7H11Q11.6 -.2 13 0Q11.6 .2 11 1.7H-11Q-11.6 .2 -13 0Z', goldV, SHADE, 0.2) + P('M-10.4 -1H-3M3 -1H10.4M-10.4 1H-3M3 1H10.4', 'none', SHADE, 0.14) + many(2, (k) => at(0, 0, P('M3.4 0C5 -1 6 .9 7.4 0S9.4 -.6 10 0', 'none', SHADE, 0.2), `${k ? -1 : 1} 1`))) + gem(50, y - 0.2, 1.7, e)).join('');
  return o;
}

/** One charm on this cassette. `face`: your portrait, for the sticker. `turning`: let finished reels spin. */
export function tapeCharm(item: OnTape, id: CassetteStyleId, face: string, { dark = false, turning = true } = {}): string {
  const { design, progress: d, edition: e, stage: s } = item;
  switch (design) {
    case TAPE.reels: return reels(item, id, turning);
    case TAPE.shell: return shell(item, id);
    case TAPE.label: return label(item, id, dark);
    case TAPE.trim: return trim(item, id);
    // Low on the right, clear of the window and the corner screw.
    case TAPE.sticker: return `<g transform="translate(86.6 50.9) scale(.186) translate(-394 -101)">${artwork(22, d, e, s, face)}</g>`;
    // The case is a tray round the whole shell: its opening is the shell's size.
    default: return `<g transform="translate(-1.2 -1.2) scale(.2498 .263) translate(-55 -44)">${artwork(23, d, e, s, '')}</g>`;
  }
}

/** Back to front. */
const ORDER = [TAPE.box, TAPE.label, TAPE.reels, TAPE.shell, TAPE.trim, TAPE.sticker];
export const inTapeOrder = <T extends { design: number }>(items: readonly T[]): T[] => ORDER.flatMap((d) => items.filter((a) => a.design === d));
/** Its close-up, in the cassette's units. */
export const TAPE_CLOSE: Record<number, string> = { 18: '19.6 23.6 18.8 18.8', 19: '-2 -19.5 104 104', 20: '4 -31.5 92 92', 21: '-2 -19.5 104 104', 22: '77 41.3 19.2 19.2', 23: '-10.5 -29.4 121 121' };
