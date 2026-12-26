import { colors, deep } from './charmDesigns';

/**
 * Every charm, drawn as one small made thing: a thin ink edge, one light from the top left, and real materials. Metal is cast
 * (`gold` where it lies flat, `goldV` / `goldH` where a bar or a tube turns away from the light, `goldR` where it is domed), stones are
 * cut (`gem`), lacquer and cloth deepen away from the light. Never a flat fill or a stripy gradient.
 */
const gold = 'url(#gold)',
  goldV = 'url(#goldV)',
  goldH = 'url(#goldH)',
  goldR = 'url(#goldR)',
  iv = '#ffedc1',
  nav = '#132435',
  line = '#3b2317',
  lit = '#fff3cf',
  worn = '#7d4a1e';
/** The edition's colour where the light falls on it. */
const light = ['#86cfba', '#f0a199', '#9cc3ee', '#f8cd8a', '#d2b0e2'];
const many = (n: number, fn: (i: number) => string) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const g = (x: number, y: number, b: string, k = 1, a = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${a}) scale(${k})">${b}</g>`;
const R = (x: number, y: number, w: number, h: number, f: string, r = 0, s = 'none', l = 1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" stroke="${s}" stroke-width="${l}"/>`;
const C = (x: number, y: number, r: number, f: string, s = 'none', l = 1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="${l}"/>`;
const E = (x: number, y: number, w: number, h: number, f: string, stroke = 'none', line = 1) =>
  `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${f}" stroke="${stroke}" stroke-width="${line}"/>`;
const P = (d: string, f: string, s = 'none', w = 1) =>
  `<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const L = (d: string, s = gold, w = 2) => P(d, 'none', s === gold ? '#edbd6e' : s, w);
const star = (x: number, y: number, z = 1, c = iv) => g(x, y, P('M0 -10 Q1 -1 8 0Q1 1 0 10Q-1 1 -8 0Q-1 -1 0 -10', c), z);
const spin = (b: string, seconds: number) => `<g motion="turn" seconds="${seconds}">${b}</g>`;
const wheel = (x: number, y: number, n: number, r: number, c: string, s: number) =>
  many(n, (i) => g(x, y, C(0, -r, s, c), 1, (i * 360) / n));
const stud = (x: number, y: number, r: number) => C(x, y, r, goldR, worn, Math.max(0.4, r * 0.14));
const screw = (x: number, y: number, r: number, turn = 30) => stud(x, y, r) + g(x, y, L(`M${-r * 0.55} 0H${r * 0.55}`, worn, r * 0.28), 1, turn);
const corner = (n: number, r: number, i: number) => {
  const t = (Math.PI * 2 * (i + 0.5)) / n;
  return `${(r * Math.cos(t)).toFixed(2)} ${(r * Math.sin(t)).toFixed(2)}`;
};
const cut = (n: number, r: number) => 'M' + Array.from({ length: n }, (_, i) => corner(n, r, i)).join('L') + 'Z';
// How see-through a stop is goes in its own attribute: react-native-svg drops it from the color, and a glint was painted solid white.
const stop = (c: string, at: number) => `<stop offset="${at}" stop-color="${c.slice(0, 7)}"${c.length > 7 ? ` stop-opacity="${(parseInt(c.slice(7), 16) / 255).toFixed(3)}"` : ''}/>`;
const grad = (id: string, cs: string[]) => `<linearGradient id="${id}" x2=".75" y2="1">${cs.map((c, i) => stop(c, i / (cs.length - 1))).join('')}</linearGradient>`;
/** Down a thing that lies across, and across a thing that stands. */
const gradV = (id: string, cs: string[]) => grad(id, cs).replace('x2=".75"', 'x2="0"');
const gradH = (id: string, cs: string[]) => grad(id, cs).replace('x2=".75" y2="1"', 'x2="1" y2="0"');
const defs = `<defs>${
  grad('gold', ['#f3cf82', '#ffeebd', '#dba650', '#b27a33', '#8f5a24']) +
  gradV('goldV', ['#f0c877', '#fff2c8', '#dba650', '#a56c2a', '#7d4a1e', '#c48f42']) +
  gradV('goldD', ['#b57d36', '#8f5a24', '#6f4119', '#a06a2c']) +
  gradH('goldH', ['#a56c2a', '#f0c877', '#fff2c8', '#d29c48', '#8f5a24', '#6f4119']) +
  gradV('wood', ['#a9694a', '#8a4d34', '#6b3527', '#4c241c']) +
  grad('sky', ['#102133', '#29445a', '#142837']) +
  grad('prism', ['#d0ffef', '#ebadd4', '#fff5ad', '#90cdf2', '#ecd0f7'])
}<radialGradient id="light"><stop stop-color="#ffce65" stop-opacity=".58"/><stop offset="1" stop-color="#fec359" stop-opacity="0"/></radialGradient></defs>`;
/**
 * The charms still drawn as one piece: 9 the portrait pressed into the wax seal, 17 the companion, 18 one reel hub (round 0,0), 22 the sticker, 23 the case.
 * The shelf's and the diary's are modelled (scripts/blender/charms.py), the character's and the cassette's are made to fit (charmWorn, charmTape).
 */
export function artwork(i: number, d: number, e: number, s: number, face: string) {
  const a = colors[e]!,
    b = deep[e]!,
    hi = light[e]!,
    lacquer = `url(#lacquer${e})`;
  const add = (q: number, z: string) => (s >= q ? z : '');
  /** A cut stone in a gold setting. Small ones are only a bright bead: facets would be specks. */
  const gem = (x: number, y: number, r: number) =>
    r < 7.5
      ? C(x, y, r, goldR, worn, 0.6) + C(x, y, r * 0.72, `url(#stone${e})`, b, 0.6) + E(x - r * 0.2, y - r * 0.28, r * 0.24, r * 0.15, '#fffc')
      : g(
          x,
          y,
          C(0, 0, r, goldR, line, 0.9) +
            many(8, (j) => g(0, 0, C(0, -r * 0.9, r * 0.1, lit, worn, 0.4), 1, j * 45 + 22.5)) +
            P(cut(8, r * 0.8), b) +
            many(8, (j) =>
              P(
                `M${corner(8, r * 0.78, j)}L${corner(8, r * 0.78, j + 1)}L${corner(8, r * 0.42, j + 1)}L${corner(8, r * 0.42, j)}Z`,
                // Lit from the top left: those facets are the pale ones.
                [b, b, a, a, hi, hi, a, a][j]!,
                b,
                0.35,
              ),
            ) +
            P(cut(8, r * 0.42), a, hi, 0.5) +
            P(`M${corner(8, r * 0.42, 3)}L${corner(8, r * 0.42, 4)}L${corner(8, r * 0.42, 5)}Z`, hi) +
            star(-r * 0.3, -r * 0.34, r * 0.045, '#fff'),
        );
  const daily = (x: number, y: number, w: number, c = iv) => many(d, (j) => C(x + (w * j) / 30, y, 1.1, c));
  /** A gold strip with a mark for every day written. */
  const band = (x: number, y: number, w: number) => R(x, y, w, 6, goldV, 2, line, 0.7) + daily(x + 3, y + 3, w - 6, nav);
  if (i === 9) return pressed(e, face);
  if (i === 17) return kitten(d, s, e);
  if (i === 18)
    return (() => {
        const hub =
          C(0, 0, 39, s >= 2 ? goldR : b, line, 1.4) +
          add(3, many(24, (j) => g(0, 0, P('M-1.9 -36L-1.3 -42H1.3L1.9 -36Z', goldV, line, 0.5), 1, j * 15))) +
          C(0, 0, 36, lacquer, line, 1) +
          L('M-30 -13A33 33 0 0 1 -6 -32', '#ffffff66', 2) +
          // Six windows cut through, a spoke between each.
          many(6, (j) => g(0, 0, P('M-7 -29Q0 -32 7 -29L4.4 -17Q0 -18.6 -4.4 -17Z', nav, s ? 'url(#steel)' : a, 1.6) + (s ? L('M-9.6 -27L-5.6 -15', '#eef4f8', 1.6) : ''), 1, j * 60)) +
          wheel(0, 0, d, 33.6, iv, 0.95) +
          add(2, C(0, 0, 15.6, 'none', line, 4.6) + C(0, 0, 15.6, 'none', '#dba650', 3.2) + P('M-14 -7A15.6 15.6 0 0 1 2 -15.5', 'none', '#fff2c8', 1.2)) +
          C(0, 0, 11.6, s ? 'url(#steel)' : a, line, 1) +
          C(0, 0, 8, nav, line, 0.6) +
          many(6, (j) => g(0, 0, P('M-1.3 -8.4H1.3V-4.6H-1.3Z', s ? '#dfe6ec' : hi), 1, j * 60 + 30));
        return s === 4 ? spin(hub + star(22, 0, 0.8, '#fff') + star(-22, 0, 0.8, '#fff'), 8) : hub;
      })();
  if (i === 22) return sticker(d, s, e, face);
  const placed = [
    [63, 52, 0],
    [456, 52, 90],
    [456, 285, 180],
    [63, 285, 270],
  ] as const;
  /** A corner guard: pierced brass with its inner edge in a scroll (leather while it is young). */
  const guard = (metal: boolean) =>
    P('M0 0H56C46 4 44 13 36 15C27 16 27 23 23 23S16 27 15 36C13 44 4 46 0 56Z', metal ? gold : 'url(#cloth)', line, 1.2) +
    L('M2.4 48V2.4H48', metal ? '#fff2c8' : '#c98573', 1.4) +
    L('M50 2.4C43 6 41 11 34 12.4C26 13 25 20 21 21S13 26 12.4 34C11 41 6 43 2.4 50', metal ? worn : '#f3dfb5aa', 0.8);
  return (
    // Four lengths of walnut, mitred at the corners.
    R(22.5, 11.5, 475, 314, 'none', 40, line, 1.6) +
    R(39, 28, 442, 281, 'none', 25, '#6b3527', 33) +
    L('M62 15.6H458', '#c98a66', 3) +
    L('M27 60V278', '#a9694a', 2.4) +
    L('M60 24Q180 20 260 24T460 23M70 34Q200 31 300 35T452 33M58 304Q190 300 280 304T462 303M66 315Q200 311 300 316T450 314M34 74Q30 150 34 262M44 70Q41 160 45 268M476 74Q480 150 476 262M487 80Q484 160 488 258', '#3a1a1280', 1.1) +
    L('M31 20L54 43M489 20L466 43M31 317L54 294M489 317L466 294', '#2a120c', 1.2) +
    R(55, 44, 410, 249, 'none', 11, line, 1.6) +
    add(1, R(49, 38, 422, 261, 'none', 16, b, 9) + R(52, 41, 416, 255, 'none', 13, a, 3) + R(45, 34, 430, 269, 'none', 19, '#e0ac55', 1.2)) +
    daily(110, 27, 300) +
    add(2, many(2, (j) => g(j ? 380 : 140, 27.5, R(-32, -11.5, 64, 23, goldV, 5, line, 1.2) + L('M-32 0H32', worn, 1.4) + R(-8, -13, 16, 26, goldH, 3, line, 0.9) + many(4, (k) => screw([-23, -23, 23, 23][k]!, [-6, 6, -6, 6][k]!, 2.6, k * 40))))) +
    add(4, placed.map(([x, y, turn]) => g(x - (x > 200 ? -27 : 27), y - (y > 200 ? -21 : 21), guard(true) + P('M6 6H31C27 9 25 11 21 12C17 13 13 17 12 21C11 25 9 27 6 31Z', lacquer, worn, 0.9) + screw(11, 11, 3.6), 1, turn)).join('') + band(103, 301, 314)) +
    add(3, R(222, 288, 76, 31, goldV, 7, line, 1.4) + R(227, 292.6, 66, 22, 'none', 4, worn, 0.8) + gem(260, 303.6, 11) + screw(235, 303.6, 3) + screw(285, 303.6, 3, -30))
  );
}
const radial = (id: string, v: string[]) =>
  grad(id, v).replaceAll('linearGradient', 'radialGradient').replace('x2=".75" y2="1"', 'cx=".34" cy=".26" r=".77"');
const foil = 'url(#foil)',
  shine = 'url(#glaze)',
  ice = '#213351',
  cream = '#fff1d3';
// Local shelf coordinates. The foot of both objects rests on y=34.
const craftDefs =
  gradH('tallow', ['#d9b67c', '#fff8e3', '#f8e8c4', '#c99f64']) +
  gradH('steel', ['#8693a0', '#eef4f8', '#ffffff', '#b3bfca', '#6f7d8a']) +
  gradV('mirror', ['#dcebf0', '#a9c4cf', '#7d9eac']) +
  gradV('night', ['#16243f', '#24385c', '#4a6290']) +
  gradV('dusk', ['#f3b48b', '#f8cf9c', '#fbe6bd']) +
  grad('shore', ['#fff0c8', '#e7c98c', '#c99f5c']) +
  radial('goldR', ['#fff6d2', '#f0c877', '#c48f42', '#7d4a1e']) +
  radial('pearl', ['#ffffff', '#fbf1de', '#dcc7a4']) +
  radial('face', ['#fffdf4', '#fbf0d6', '#e9d3a6']) +
  radial('moon', ['#fffbe9', '#ecdcb8', '#a8946c']) +
  // The dark side of a ball: nothing where the light falls, ink where it can't reach.
  radial('ball', ['#ffffff26', '#ffffff00', '#0a142000', '#0a142073']) +
  radial('petalRuby', ['#e77a6c', '#c24439', '#7a201d']) +
  radial('petalRose', ['#ffe3d8', '#f8b09f', '#d9796a']) +
  radial('petalIvory', ['#fffdf2', '#fbeccb', '#e2c48f']) +
  colors
    .map(
      (c, i) =>
        gradV('lacquer' + i, [light[i]!, c, c, deep[i]!]) +
        gradH('tube' + i, [deep[i]!, c, light[i]!, c, deep[i]!, deep[i]!]) +
        radial('velvet' + i, [c, deep[i]!, deep[i]!]) +
        radial('stone' + i, [light[i]!, c, deep[i]!]) +
        radial('ocean' + i, [light[i]!, c, deep[i]!]) +
        grad('smoke' + i, [light[i]! + '66', c + '55', deep[i]! + '77']) +
        gradV('tint' + i, [c + 'b0', light[i]! + '66']),
    )
    .join('') +
  grad('needles', ['#9dbc55', '#508a49', '#1a6350', '#143f37']) +
  grad('bark', ['#693a24', '#c5814b', '#643726', '#2e2223']) +
  grad('sakura', ['#fff6d8', '#ffb5a2', '#ed717d']) +
  grad('bird', ['#d84924', '#ff8826', '#ffedb5']) +
  grad('fin', ['#ffd565', '#f7902d', '#ba3328']) +
  grad('fish', ['#ffce48', '#ff712d', '#ce3323']) +
  grad('lagoon', ['#42d9d9', '#117fa2', '#164170', '#12294f']).replace('x2=".75"', 'x2="0"') +
  grad('kelp', ['#cee968', '#39c894', '#087979', '#113a4c']) +
  grad('sand', ['#e5b477', '#ffdfa2', '#995349']) +
  grad('anemone', ['#ffb99d', '#bd527e', '#5a3271']) +
  radial('jelly', ['#fffbfe', '#fdaae7', '#bd72e9', '#6854bb']) +
  radial('aura', ['#ff8efcab', '#b5b1ff55', '#be84ff00']).replace('cx=".34" cy=".26" r=".77"', 'cx=".5" cy=".5" r=".5"') +
  colors.map((c, i) => grad('ceramic' + i, [deep[i]!, c, '#a7e3d9', c, deep[i]!, c])).join('') +
  grad('foil', ['#8b8bd0', '#a0f6e4', '#fffcce', '#ffb6d4', '#b4befd', '#89e8ed', '#fcf9cc', '#d292c4']) +
  grad('glaze', ['#ffffff02', '#ffffff03', '#ffffff82', '#ffffff09', '#ffffff05']) +
  radial('eye', ['#644330', '#271e23', '#120f1e', '#896046']) +
  radial('fur', ['#fff9df', '#ffeece', '#e7bf92']) +
  radial('bell', ['#fff9cd', '#ffce6a', '#9c5216', '#efb951']) +
  grad('silk', ['#f3dfb5', '#a44638', '#722e2a']) +
  grad('cloth', ['#a44838', '#772f29', '#441821']) +
  grad('satin', ['#233f4a', '#122c38', '#0c1d27']) +
  grad('brass', ['#986039', '#f0cb81', '#fffbd3', '#b7803b', '#f5d89b']) +
  grad('edge', ['#ced2ff', '#ffffff', '#83a1a5', '#dbd4ff']) +
  '<clipPath id="cameo"><circle r="24"/></clipPath>' +
  colors
    .map(
      (c, i) =>
        grad('rim' + i, [c, '#fff4c8', c, deep[i]!, '#301521', c]) +
        radial('wax' + i, [c, c, deep[i]!, '#36131c']) +
        grad('fur' + i, [
          ['#ffca76', '#c56232', '#788798', '#edb264', '#b5a0bc'][i]!,
          ['#d87831', '#863f2c', '#35465c', '#a85e1f', '#756386'][i]!,
        ]),
    )
    .join('');
/** The portrait on the sticker: printed in silver inks, in its own colors once it is prismatic. */
function printed(s: number, face: string) {
  const art = face.replace(/#[\dA-F]{6}/gi, (color) => {
    if (s === 4) return color;
    if (s === 0 && ['#FFFFFF', '#FBF6EE'].includes(color)) return '#fff8e4';
    if (s === 0) return ['#1E1712', '#2A2118', '#2E4A3A', '#3B2A1E', '#6A2A2A'].includes(color) ? ice : '#d4f5f8';
    if (['#FFFFFF', '#FBF6EE', '#A1AEA6'].includes(color)) return cream;
    if (color === '#C68E66') return 'url(#foil)';
    if (['#504A46', '#9E7252'].includes(color)) return '#7196b0';
    return color === '#1E1712' ? ice : '#385074';
  });
  return '<g clip-path="url(#cameo)">' + g(-26.24, -25, art, 0.82) + '</g>';
}
/** Between two of the wax's shades. */
const between = (from: string, to: string, t: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(from.slice(i, i + 2), 16) * (1 - t) + parseInt(to.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
/** Your portrait pressed into the wax, for the seal's flat middle (radius 24 round 0,0): one wax throughout, its raised parts pale and its hollows deep. */
function pressed(e: number, face: string) {
  const luma = (c: string) => (parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11) / 255;
  const wax = (c: string) => { const l = luma(c); return l < 0.5 ? between(deep[e]!, colors[e]!, l * 1.7) : between(colors[e]!, light[e]!, (l - 0.5) * 1.5); };
  const art = face.replace(/#[\dA-F]{6}/gi, wax);
  return '<g clip-path="url(#cameo)">' + g(-26.24, -25, art, 0.82) + '</g>' + C(0, 0, 24, 'none', deep[e]!, 0.9) + P('M-17 -16.4A23.6 23.6 0 0 1 9 -21.8', 'none', light[e]! + '99', 0.8);
}
function sticker(d: number, s: number, e: number, face: string) {
  let out = C(0, 2, 41, '#19233266') + C(0, 0, 40, s > 0 ? foil : '#f8eacd', 'url(#edge)', 2) + C(0, 0, 37.6, 'none', ice, 0.5);
  if (s > 1)
    out += many(36, (j) => g(0, 0, P('M-1 -27Q-7 -36 0 -37Q6 -36 1 -27', 'none', j % 2 ? ice : '#ffffff', 0.45), 1, j * 10));
  out +=
    C(0, 0, 26, s > 1 ? ice : colors[e]!, ice, 0.7) +
    C(0, 0, 24.5, s === 4 ? foil : cream) +
    printed(s, face) +
    C(0, 0, 24, 'none', foil, 1.3);
  out += many(d, (j) => g(0, 0, C(0, -35, 1, ice), 1, (j * 360) / 31));
  if (s >= 3) out += many(4, (j) => g(0, 0, C(0, -31, 5, ice) + star(0, -31, 0.55, foil), 1, 90 * j));
  if (s === 4)
    out +=
      '<g motion="glint" seconds="3">' +
      C(0, 0, 39, shine) +
      star(27, -20, 1.05, 'white') +
      star(-22, 22, 0.63, 'white') +
      '</g>';
  return g(394, 101, out, 1, -11);
}
function kitten(d: number, s: number, e: number) {
  const coat = 'url(#fur' + e + ')',
    fur = 'url(#fur)',
    ink = '#422b2a',
    stripe = '#55231f66',
    scarf = deep[e]!;
  const mirror = (f: (j: number) => string) => many(2, (j) => '<g transform="scale(' + (j ? -1 : 1) + ' 1)">' + f(j) + '</g>');
  let body =
    E(9, 64, 64, 7, '#0a141f55') +
    P('M-34 2Q-43 20 -40 50Q-39 67 -15 64H39Q65 64 56 34Q49 9 32 -3Z', coat, ink, 2.2) +
    P('M-30 4Q-39 27 -27 54L-6 58Q24 22 10 10', fur) +
    L('M35 33Q23 32 23 55', stripe, 2.5) +
    P('M47 19Q28 18 31 21L51 28M54 32Q33 28 35 33L56 42', stripe);
  body +=
    P('M49 57C97 67 89 -5 66 1Q53 5 66 22Q84 49 36 44C-11 38 -2 63 13 64Q35 66 49 57', coat, ink, 2) +
    P('M69 25Q48 2 70 1Q84 1 84 25Q77 16 69 25M25 45Q10 54 21 64Q1 66 2 54Q3 43 25 45', fur) +
    P('M64 41Q71 30 84 36L82 43Q73 38 64 41M56 45Q68 47 68 55L60 58Q59 49 56 45M39 44Q50 51 47 59L39 62Q44 55 39 44', stripe);
  body += many(2, (j) =>
    g(
      -31 + j * 23,
      55,
      P('M-12 1Q-10 -13 2 -10Q11 -10 12 2Q14 10 -1 10Q-15 10 -12 1', fur, ink, 1.8) + L('M-5 8V4M2 9V5', '#9c7057', 1.2),
    ),
  );
  if (s >= 2)
    body +=
      P('M-38 6Q-6 22 28 4L-6 40Z', scarf, ink, 1.6) +
      L('M-30 14L-6 36L19 13', iv, 1.3) +
      P('M17 13Q39 2 53 9Q47 24 17 17Q45 20 45 36Q26 37 17 13', colors[e]!, ink, 1.6);
  body += many(d, (j) => C(-37 + 2 * j, 14 + 8 * Math.sin((j * Math.PI) / 30), 1.15, s >= 2 ? iv : stripe));
  if (s >= 3)
    body += g(
      -6,
      29,
      C(0, 0, 10, 'url(#bell)', ink, 1.3) + C(0, 4, 2.6, ink) + L('M0 4V10M-9 0Q0 3 9 0', ink, 1.2) + C(-3, -4, 2, iv),
    );
  let head = P(
    'M-47 -33Q-54 -76 -43 -75Q-32 -75 -16 -57Q-1 -61 14 -58Q39 -79 45 -73Q50 -69 46 -36Q56 -22 51 -8L55 -7L48 -1Q41 16 3 17Q-35 18 -48 -1L-54 -5L-50 -7Q-55 -21 -47 -33Z',
    fur,
    ink,
    2.3,
  );
  head += P(
    'M-46 -32Q-52 -74 -43 -74Q-34 -74 -16 -56Q-7 -59 4 -57Q-12 -41 -14 -23Q-22 -7 -49 -9Q-54 -16 -46 -32M10 -56L15 -56Q40 -78 44 -72Q50 -67 45 -36Q52 -27 51 -14Q33 -6 22 -22Z',
    coat,
  );
  head += mirror(
    () =>
      P('M25 -53Q37 -67 41 -65L40 -42Q33 -49 25 -53', '#e79982') +
      L('M29 -51L34 -56M32 -47L38 -51', iv, 1.4) +
      P('M43 -38L31 -33L45 -33M46 -31L37 -27L49 -26', stripe) +
      E(33, -8, 8, 3.5, '#ec997a80') +
      L('M32 -5Q47 -8 61 -5M31 -2Q48 -1 58 5', '#63443a', 1.2),
  );
  head += P('M-9 -56L-12 -42L-16 -55M-19 -54L-21 -43L-26 -54', stripe);
  head += mirror(() =>
    g(
      22,
      -18,
      (s
        ? E(0, 0, 8, 10, 'url(#eye)') + C(-2, -4, 2.8, '#fff') + C(3, 2, 1.3, iv) + L('M-7 -6Q1 -13 7 -6', ink, 1.5)
        : L('M-8 0Q0 7 8 -1', ink, 2.7)) + L('M-6 -15Q-1 -18 4 -16', stripe, 2),
    ),
  );
  head +=
    E(0, -2, 15, 8, '#fff7df') +
    P('M-4 -8Q0 -10 4 -8Q5 -6 0 -3Q-5 -6 -4 -8', '#af6255', ink, 1.1) +
    L('M0 -3Q-4 4 -9 -1M0 -3Q4 4 9 -1', ink, 1.65);
  let friend =
    s === 4
      ? g(
          -4,
          -62,
          '<g motion="flutter" seconds="1.6">' +
            mirror(
              () =>
                P('M0 0Q-17 -24 -19 -14Q-22 -3 -10 0Q-15 7 -6 7Q-2 6 0 0', '#e9a640', ink, 1.3) +
                P('M-17 -13L-5 -3L-16 -7', '#fff2a7') +
                C(-8, 2, 2, '#a64231') +
                L('M0 -4Q-2 -12 -6 -12', ink, 1),
            ) +
            L('M0 -6V5', ink, 2.8) +
            '</g>',
          1,
          -11,
        )
      : '';
  return g(366, 252, body + g(-9, -5, head + friend, 1, s === 4 ? -9 : s === 0 ? 9 : -4), 0.95);
}

export const allDefs = defs.replace('</defs>', craftDefs + '</defs>');
