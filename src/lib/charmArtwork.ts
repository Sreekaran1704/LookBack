import { colors, deep } from './charmDesigns';
const gold = 'url(#gold)',
  wood = 'url(#wood)',
  iv = '#ffedc1',
  nav = '#132435',
  br = '#b88542',
  ruby = '#b44237',
  dark = '#38201b';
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
const T = (x: number, y: number, t: string | number, z = 15, c = iv) =>
  `<text x="${x}" y="${y}" font-size="${z}" text-anchor="middle" font-family="serif" fill="${c}">${t}</text>`;
const star = (x: number, y: number, z = 1, c = iv) => g(x, y, P('M0 -10 Q1 -1 8 0Q1 1 0 10Q-1 1 -8 0Q-1 -1 0 -10', c), z);
const spin = (b: string, seconds: number) => `<g motion="turn" seconds="${seconds}">${b}</g>`;
const wheel = (x: number, y: number, n: number, r: number, c: string, s: number) =>
  many(n, (i) => g(x, y, C(0, -r, s, c), 1, (i * 360) / n));
const grad = (id: string, cs: string[]) =>
  `<linearGradient id="${id}" x2=".75" y2="1">${cs.map((c, i) => `<stop offset="${i / (cs.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const defs = `<defs>${grad('gold', ['#996028', '#ffe4a2', '#bd8034', '#ffedaf', '#a36424']) + grad('wood', ['#361f1c', '#985635', '#592d23', '#82432a', '#361d1a']) + grad('sky', ['#102133', '#29445a', '#142837']) + grad('prism', ['#d0ffef', '#ebadd4', '#fff5ad', '#90cdf2', '#ecd0f7'])}<radialGradient id="light"><stop stop-color="#ffce65" stop-opacity=".58"/><stop offset="1" stop-color="#fec359" stop-opacity="0"/></radialGradient></defs>`;
/** Where a worn necklace hangs (see the necklace below). */
export type NecklaceShape = { cx: number; w: number; y0: number; h: number; line: number; bead: number };

export function artwork(i: number, d: number, e: number, s: number, face: string, shape?: NecklaceShape) {
  const a = colors[e]!,
    b = deep[e]!,
    sil = '#cee0ec',
    sun = '#efa550',
    rose = '#feaa95';
  const add = (q: number, z: string) => (s >= q ? z : '');
  const gem = (x: number, y: number, r: number) =>
    C(x, y, r, gold) +
    C(x, y, r * 0.78, a, b) +
    C(x, y, r * 0.74, shine) +
    C(x + r * 0.21, y + r * 0.2, r * 0.36, b) +
    star(x - r * 0.23, y - r * 0.22, r * 0.055);
  const bloom = (x: number, y: number, r: number, c: string) =>
    g(
      x,
      y,
      many(5, (h) =>
        g(
          0,
          0,
          E(0, -r * 0.52, r * 0.4, r * 0.55, c) +
            E(-r * 0.1, -r * 0.65, r * 0.16, r * 0.24, '#ffffff55') +
            L('M0 0v-' + r * 0.67, '#68342b55', 0.6),
          1,
          h * 72,
        ),
      ) + C(0, 0, r * 0.3, 'url(#bell)'),
    );
  const daily = (x: number, y: number, w: number, c = iv) => many(d, (j) => C(x + (w * j) / 30, y, 1.1, c));
  const band = (x: number, y: number, w: number) => R(x, y, w, 6, gold, 2) + daily(x + 3, y + 3, w - 6, nav);
  const dial = (r: number) =>
    C(0, 0, r, gold) +
    C(0, 0, r - 4, iv, nav) +
    wheel(0, 0, 12, r - 8, b, 1.4) +
    L(`M${-0.33 * r} ${-0.28 * r}L0 0L${0.54 * r} ${-0.36 * r}`, nav, 2.6) +
    add(4, spin(L(`M0 4V${9 - r}`, ruby, 1.5), 12)) +
    C(0, 0, 2.4, br);
  const leaf = (x: number, y: number, r: number, ang: number, c: string) =>
    g(x, y, P('M0 0Q-16 -11 -3 -29Q13 -15 0 0', c) + L('M0 0L-3 -21', iv, 1), r, ang);
  let o = '';
  if (i === 0) o = bonsai(d, s, e);
  if (i === 1) {
    o =
      C(0, -42, 118, 'url(#light)') +
      R(-43, 21, 86, 13, wood, 6, gold) +
      add(1, R(-50, 10, 100, 12, gold, 6) + R(-29, -3, 58, 14, a, 5) + L('M-32 12Q-72 -10 -39 -22Q-24 -22 -23 -6', gold, 6)) +
      add(2, R(-50, -110, 100, 120, '#fcc45544', 8, gold, 5)) +
      R(-21, -46, 42, 57, iv, 4) +
      P('M0 -44Q-24 -55 3 -85Q2 -68 9 -59Q13 -49 0 -44', '#ffbf44') +
      P('M0 -45Q-10 -50 2 -68Q13 -50 0 -45', iv) +
      daily(-32, 27, 64);
    o +=
      add(
        3,
        C(0, -136, 18, 'none', gold, 5) +
          P('M-60 -104L-15 -136H15L60 -104Z', b, gold, 3) +
          L('M-48 -100L48 8M48 -100L-48 8') +
          band(-38, -113, 76),
      ) +
      add(
        4,
        many(12, (j) => star((j % 2 ? 1 : -1) * (70 + j * 4), -147 + j * 13, 1 + (j % 3) * 0.3, gold)),
      );
  }
  if (i === 2)
    o =
      R(-76, 18, 152, 16, wood, 5, gold) +
      R(-57, s ? -101 : -50, 114, s ? 120 : 70, wood, 7, gold, 2) +
      add(1, R(-44, -55, 88, 71, b, 5, br)) +
      add(2, L('M0 -65V-8', gold, 4) + C(0, -8, 17, gold) + gem(0, -8, 14)) +
      g(0, s ? -99 : -43, C(0, 0, 61, wood, gold, 3) + dial(53)) +
      band(-66, 22, 132) +
      add(3, C(0, -78, 12, nav) + C(0, -78, 8, gold) + C(4, -81, 7, nav)) +
      add(
        4,
        many(2, (j) => g(j ? 56 : -56, -148, P('M-25 4Q-24 -20 0 -20T25 4Z', gold) + C(0, -21, 4, iv), 1, j ? 32 : -32)),
      );
  if (i === 3) o = aquarium(d, s, e);
  if (i === 4) {
    let land = P(
      'M-64 -33L-42 -57 -12 -44 -20 -25 -37 -11 -25 9 -49 0ZM-23 4L6 12 -9 51 -22 60 -31 31ZM7 -26L33 -52 63 -22 48 -1 37 -7 26 32 7 8Z',
      a,
      br,
    );
    o =
      R(-52, 22, 104, 12, gold, 6) +
      L('M0 26V0', gold, 10) +
      C(0, -66, 77, b, gold, 2) +
      C(0, -66, 76, shine) +
      g(
        0,
        -66,
        land +
          wheel(0, 0, d, 69, iv, 1.7) +
          add(
            1,
            many(4, (j) => `<ellipse rx="${15 + j * 18}" ry="76" fill="none" stroke="#ffedc185"/>`),
          ) +
          add(2, C(0, 0, 88, 'none', gold, 5) + L('M-33 -85L33 85', gold, 4)) +
          add(3, g(0, 0, '<ellipse rx="123" ry="24" fill="none" stroke="url(#gold)" stroke-width="4"/>', 1, -18)) +
          add(4, spin(C(100, 0, 14, iv, gold, 2) + C(105, -4, 4, br), 11)),
      );
  }
  if (i === 5)
    o =
      add(
        2,
        R(-88, -143, 176, 105, wood, 13, gold, 3) +
          R(-77, -131, 154, 80, b, 9, gold) +
          wheel(0, -93, d, 31, iv, 1.6) +
          T(62, -95, '♫', 23),
      ) +
      R(-95, -44, 190, 75, wood, 8, gold, 3) +
      R(-87, -35, 174, 55, s ? b : wood, 6, gold) +
      band(-75, -10, 150) +
      gem(0, -11, 14) +
      add(
        1,
        many(2, (j) => bloom(j ? 58 : -58, -10, 16, iv)),
      ) +
      add(3, L('M0 -45V-79', gold, 4) + g(0, -89, spin(star(0, 0, 2.7, gold), 12))) +
      add(
        4,
        g(
          0,
          -89,
          C(0, -29, 8, iv) +
            L('M0 -21V0M0 -8L-19 -28M0 -8L26 -20M0 4L-10 41M0 4L27 20', iv, 4) +
            P('M-6 -15H6L8 0L32 11Q0 24 -32 11L-8 0Z', ruby, gold),
        ),
      );
  if (i < 6) return g(260, 231, o);
  if (i === 6)
    return g(
      323,
      45,
      P('M0 0H28V221L14 208L0 221Z', b, s ? gold : dark, 2) +
        many(d, (j) => C(4, 6 + j * 6.6, 1.4, iv)) +
        add(1, L('M23 5V209')) +
        add(
          2,
          many(9, (j) => leaf(14, 24 + j * 21, 0.55, j % 2 ? 27 : -27, gold)),
        ) +
        add(
          3,
          many(7, (j) => L(`M14 212l${j * 5 - 15} 41`, j % 2 ? gold : a, 3)),
        ) +
        add(4, gem(14, 226, 17)),
    );
  if (i === 7)
    return (
      R(294, 140, 81, 55, b, 9, s ? gold : dark, 3) +
      daily(301, 147, 66) +
      C(321, 167, 20, s ? gold : a) +
      add(2, C(321, 163, 6, nav) + P('M319 166L316 179H326L323 166', nav)) +
      add(3, wheel(321, 167, 12, 27, gold, 5) + gem(356, 168, 10)) +
      add(4, g(355, 186, C(0, 10, 12, 'none', gold, 5) + L('M0 22V66H11V58H3M0 48H9', gold, 6), 1, -18))
    );
  if (i === 8)
    return many(4, (j) =>
      g(
        [162, 357, 357, 162][j]!,
        [44, 44, 290, 290][j]!,
        P('M0 0H57L0 57Z', s ? gold : wood) +
          add(2, P('M5 5H45L5 45Z', b)) +
          add(3, L('M8 34Q25 18 11 9Q29 20 37 9')) +
          many(d, (z) => C(3 + 1.5 * z, 2, 0.72, nav)) +
          add(4, gem(15, 15, 11)),
        1,
        j * 90,
      ),
    );
  if (i === 9) return seal(d, s, e, face);
  if (i === 10)
    return g(
      390,
      152,
      R(-10, -100, 20, 202, b, 10, gold, 2) +
        R(-10, -100, 20, 202, shine, 10) +
        R(-13, -104, 26, 85, a, 7, gold, 3) +
        R(-12, -103, 24, 83, shine, 7) +
        add(1, R(-5, -95, 5, 60, gold, 2)) +
        P('M-10 98L0 133L10 98Z', s >= 2 ? gold : sil) +
        L('M0 110V128', nav, 1) +
        many(d, (j) => C(-6, 1 + j * 3, 1.2, iv)) +
        add(2, C(0, 108, 2, nav) + R(-11, 75, 22, 15, gold)) +
        add(
          3,
          many(5, (j) => R(-10, -14 + j * 9, 20, 4, gold)),
        ) +
        add(4, leaf(3, 74, 1.25, 8, gold)),
      1,
      9,
    );
  if (i === 11)
    return (
      R(142, 38, 37, 258, b, 6, s ? gold : dark, 2) +
      add(
        1,
        many(5, (j) => R(141, 58 + j * 53, 39, 8, gold, 3)),
      ) +
      many(d, (j) => C(147, 51 + j * 7.7, 1.1, iv)) +
      add(2, g(155, 141, T(0, 0, '2026', 17), 1, 90)) +
      add(
        3,
        many(6, (j) => leaf(162, j < 3 ? 81 + j * 15 : 190 + j * 13, 0.58, j % 2 ? 37 : -29, gold)),
      ) +
      add(4, R(140, 36, 41, 23, gold, 4) + R(140, 276, 41, 23, gold, 4))
    );
  if (i === 12) {
    // The chain hangs from (cx ± w, y0) and dips h at its middle. The close-up lies flat (the default); worn, it
    // starts at the sides of the neck and hangs onto the chest (CharmArt's necklaceOn), with `line` and `bead`
    // scaling its strokes and stones so it still reads on a small portrait.
    const { cx, w, y0, h, line, bead } = shape ?? { cx: 260, w: 39, y0: 211, h: 19.5, line: 1, bead: 1 };
    const at = (t: number, dip = h) => [cx + w * (2 * t - 1), y0 + 4 * dip * t * (1 - t)] as const;
    const chain = (dip: number) => {
      const d = 'M' + (cx - w) + ' ' + y0 + 'Q' + cx + ' ' + (y0 + 2 * dip) + ' ' + (cx + w) + ' ' + y0;
      // A deeper gold under the chain, and an edge on each day's pearl, so both read on cream paper too.
      return L(d, br, 4.4 * line) + L(d, gold, 3 * line);
    };
    const pendant = at(0.5);
    return (
      chain(h) +
      many(d, (j) => {
        const [x, y] = at(j / 30);
        return C(x, y + 3 * bead * (w / 39), 1.4 * bead, iv, br, 0.6 * line);
      }) +
      add(
        1,
        many(13, (j) => {
          const [x, y] = at(j / 12);
          return C(x, y, 3.5 * bead, iv, br, line);
        }),
      ) +
      add(
        2,
        many(5, (j) => {
          const [x, y] = at((15 + 12 * j) / 78);
          return gem(x, y + 0.5 * bead, 6 * bead);
        }),
      ) +
      add(3, gem(pendant[0], pendant[1] + 12.5 * bead, 12 * bead)) +
      add(4, chain(h * 1.67) + star(pendant[0], pendant[1] + 12.5 * bead, 0.8 * bead))
    );
  }
  if (i === 13) {
    let wrist =
      P(
        'M-21 50L-17 -2Q-29 -9 -26 -28Q-24 -38 -18 -25L-14 -22V-47Q-14 -55 -7 -52L-5 -48L-3 -60Q0 -65 5 -60L6 -50Q13 -61 16 -52V-42Q24 -47 25 -39L23 -16Q22 -5 15 -1L18 49Z',
        '#c6895e',
        '#442c28',
        1.8,
      ) + L('M-5 -48V-32M6 -50V-33M16 -42L15 -32M-14 -22Q-3 -19 -2 -10', '#94563b', 1.5);
    let band =
      R(-20, 1, 39, 25, b, 4, gold, 1.5) +
      add(1, R(-11, 2, 21, 22, 'none', 4, gold, 3)) +
      add(
        3,
        many(7, (j) => R(j * 6 - 21, 0, 5, 27, gold, 2)),
      ) +
      add(2, g(0, 13, C(0, 0, 22, nav, gold, 3) + dial(20))) +
      wheel(0, 13, d, 18, iv, 0.68);
    return g(196, 228, wrist + P('M-20 31H18L25 49H-30Z', deep[0]!, nav, 1.5) + L('M-19 35H19', '#fff1cd', 2) + band, 0.83, -25);
  }
  if (i === 14)
    return g(
      321,
      108,
      L('M-40 0H27', gold, 5) +
        gem(-30, 0, 6) +
        many(d, (j) => C(-36 + 2 * j, 0, 1, iv)) +
        add(1, leaf(0, 0, 1, -58, a) + leaf(0, 0, 1, 54, a)) +
        add(2, bloom(0, 0, 21, ruby)) +
        add(3, bloom(-25, 1, 13, rose) + bloom(23, 1, 14, iv)) +
        add(
          4,
          many(3, (j) => L(`M${12 * j} 0v${43 - 6 * j}`) + C(12 * j, 43 - 6 * j, 4, iv)),
        ),
      1,
      20,
    );
  if (i === 15)
    return g(
      260,
      204,
      P('M-49 -3Q0 24 49 -3L54 14Q0 46 -54 14Z', b, gold, 2) +
        many(d, (j) => C(j * 3 - 45, 25 - (j - 15) ** 2 * 0.05, 1, iv)) +
        add(1, P('M23 11H46L60 62H36Z', a, gold)) +
        add(2, L('M-49 5Q0 33 49 5M34 46H55M36 54H58', iv, 3)) +
        add(
          3,
          many(6, (j) => L(`M${36 + 5 * j} 62l4 12`)),
        ) +
        add(4, bloom(34, 14, 13, iv) + gem(34, 14, 6)),
    );
  if (i === 16)
    return g(
      0,
      12,
      L('M198 148L215 154M256 154Q260 150 264 154M305 154L323 148', s ? gold : nav, 3) +
        many(2, (j) =>
          g(
            236 + j * 48,
            150,
            C(0, 0, 21, s >= 3 ? a + '50' : '#ffffff22', s >= 2 ? b : s ? gold : nav, s >= 2 ? 4 : 2) +
              wheel(0, 0, d, 21, iv, 0.9) +
              L('M-12 -1l8 -9', iv, 2) +
              add(4, L('M-21 0Q-19 -29 19 -13', gold, 5) + gem(j ? 21 : -21, -7, 6)),
          ),
        ),
    );
  if (i === 17) return kitten(d, s, e);
  if (i === 18)
    return [168, 352]
      .map((x) => {
        let h =
          C(0, 0, 39, b, s >= 2 ? gold : nav, 4) +
          wheel(0, 0, 6, 24, s ? sil : a, 9) +
          wheel(0, 0, d, 34, iv, 1) +
          add(2, C(0, 0, 17, 'none', gold, 4)) +
          add(3, wheel(0, 0, 24, 39, gold, 2.5)) +
          C(0, 0, 12, nav, s ? gold : a, 3);
        return g(x, 155, s === 4 ? spin(h + star(22, 0, 1.2) + star(-22, 0, 1.2), 8) : h);
      })
      .join('');
  const corners = (f: string) =>
    many(4, (j) => g([63, 456, 456, 63][j]!, [52, 52, 285, 285][j]!, P('M0 0H53L0 53Z', f, gold) + C(12, 12, 5, nav), 1, j * 90));
  if (i === 19)
    return (
      R(62, 51, 396, 235, s ? a + '66' : '#ffffff1a', 19, sil, 3) +
      daily(90, 61, 300) +
      add(2, corners('#dbffff88')) +
      add(3, P('M68 221L207 56H282L104 251H68ZM383 57H420L257 251H220Z', '#ffffff44')) +
      add(
        4,
        many(9, (j) => star(85 + j * 43, 71 + ((j * 73) % 191), 1.5, 'url(#prism)')),
      )
    );
  if (i === 20)
    return (
      R(94, 75, 332, 43, s >= 4 ? nav : s >= 2 ? rose : iv, 4, gold) +
      add(1, L('M100 110H420M100 81H420', br, 1)) +
      add(2, C(158, 96, 17, sun)) +
      add(3, P('M95 116L137 84L152 103L180 89L219 116ZM325 116L369 87L401 105L425 83V116Z', b)) +
      T(266, 102, 'Songs I kept', 19, s === 4 ? iv : nav) +
      daily(105, 113, 302, s < 2 ? br : iv) +
      add(
        4,
        many(9, (j) => star(106 + j * 38, 82 + (j % 2) * 6, 0.45)),
      )
    );
  if (i === 21)
    return (
      R(61, 51, 398, 235, 'none', 17, gold, 5) +
      add(1, corners(gold)) +
      add(2, R(70, 60, 380, 217, 'none', 12, gold, 3)) +
      daily(101, 54, 300) +
      add(
        3,
        many(10, (j) => C(85 + j * 39, 282, 5, gold)),
      ) +
      add(4, band(109, 53, 302) + band(109, 277, 302))
    );
  if (i === 22) return sticker(d, s, e, face);
  return (
    R(39, 28, 442, 281, 'none', 25, wood, 33) +
    add(1, R(49, 38, 422, 261, 'none', 16, a, 8)) +
    daily(100, 25, 300) +
    add(2, R(108, 16, 64, 23, gold, 5) + R(348, 16, 64, 23, gold, 5)) +
    add(3, R(219, 291, 82, 25, b, 5, gold, 2) + gem(260, 303, 11)) +
    add(4, corners(wood) + band(103, 298, 314))
  );
}
const radial = (id: string, v: string[]) =>
  grad(id, v).replaceAll('linearGradient', 'radialGradient').replace('x2=".75" y2="1"', 'cx=".34" cy=".26" r=".77"');
const foil = 'url(#foil)',
  shine = 'url(#glaze)',
  ice = '#213351',
  cream = '#fff1d3';
// Local shelf coordinates. The foot of both objects rests on y=34.
function bonsai(days: number, stage: number, edition: number) {
  const glaze = 'url(#ceramic' + edition + ')';
  const ink = '#382722',
    bark = '#98613b',
    copper = '#efae65';
  const cloud = (x: number, y: number, scale: number, angle: number) =>
    g(
      x,
      y,
      P(
        'M-43 1Q-46 -5 -35 -8Q-36 -15 -24 -14Q-19 -23 -8 -19Q1 -29 13 -21Q22 -24 27 -16Q39 -17 38 -8Q52 -2 40 3Q35 9 25 6Q19 14 10 9Q-1 15 -12 9Q-22 14 -29 7Q-40 9 -43 1Z',
        '#103c36',
        '#132e29',
        1.6,
      ) +
        P(
          'M-43 0Q-44 -6 -33 -8Q-34 -16 -24 -13Q-17 -23 -8 -18Q3 -29 12 -20Q23 -23 26 -15Q35 -17 36 -8Q45 -7 43 0L36 -2Q30 4 23 0Q17 5 9 1Q4 7 -3 2Q-12 6 -16 0Q-22 4 -26 -1Q-32 4 -35 0Z',
          'url(#needles)',
        ) +
        P(
          'M-37 -7Q-32 -14 -25 -12Q-20 -20 -10 -17Q0 -27 13 -19Q21 -21 26 -14Q14 -17 9 -12Q-3 -17 -9 -11Q-15 -14 -20 -9Q-28 -10 -37 -7Z',
          '#a4c970',
        ) +
        L('M-35 -4l5 -2m5 -2l4 -3m3 5l4 -2m2 -6l4 -1m3 8l4 -3m2 -8l5 -1m3 9l3 -3m8 3l4 1m1 5l4 -1', '#cee08d', 1.6) +
        L('M-30 3l5 -1m14 3l6 -2m17 2l5 -2m11 1l4 -2', '#528856', 2),
      scale,
      angle,
    );
  // Forks emerge from the bends of the trunk, behind the canopy.
  let tree =
    L(
      'M-21 -37Q-36 -46 -58 -45L-80 -62M-50 -45L-57 -63M-4 -66Q23 -56 53 -77L62 -91M37 -68L64 -65M10 -94Q-26 -89 -43 -117M-25 -99L-54 -99M-3 -114Q2 -141 22 -144',
      ink,
      7,
    ) + L('M-22 -39Q-32 -47 -57 -47L-77 -61M-4 -68Q21 -58 52 -78M8 -96Q-27 -91 -44 -116M-3 -114Q1 -139 20 -144', '#c78a52', 2.4);
  if (stage >= 1) tree += L('M-44 -98Q-63 -91 -75 -103M9 -98L43 -113L58 -111M34 -108L36 -122', ink, 5);
  if (stage >= 2)
    tree +=
      L('M-10 -36Q12 -29 42 -45L76 -48M44 -45L48 -55M55 -76L83 -86', ink, 6) + cloud(52, -50, 0.91, -3) + cloud(84, -88, 0.65, 8);
  tree +=
    P(
      'M-42 -9C-2 -12 -52 -45 -7 -66C40 -88 -30 -100 3 -136L13 -146Q-3 -121 14 -104C45 -74 -4 -61 -7 -49Q-12 -38 6 -25L34 -12L10 -13L19 -6L-4 -10L-18 -5L-19 -11Z',
      'url(#bark)',
      ink,
      2.6,
    ) +
    L('M-24 -12C-6 -18 -41 -41 -5 -63C30 -81 4 -92 2 -105M-6 -23C-33 -51 1 -59 12 -70M8 -132Q-7 -113 13 -96', bark, 3.6) +
    L('M-33 -11C-8 -18 -43 -41 -6 -64Q17 -77 7 -93M-11 -45Q-11 -30 9 -19M-1 -110L0 -119', '#efba79', 1.8) +
    L('M-17 -33Q-26 -44 -13 -51Q-7 -52 -13 -46Q-18 -42 -17 -38M7 -68Q30 -83 10 -99', ink, 2);
  if (stage >= 1) {
    const wire =
      'M-22 -20L0 -29M-27 -31L-9 -38M-27 -44L-8 -47M-22 -56L-3 -54M-11 -65L6 -61M1 -73L17 -70M7 -85L22 -79M4 -96L18 -92';
    tree += L(wire, '#53271c', 4) + L(wire, copper, 2);
  }
  tree += cloud(-74, -62, 0.93, -7) + cloud(47, -80, 1, 7) + cloud(-36, -114, 0.98, -9) + cloud(16, -143, 1.05, 4);
  if (stage >= 1) tree += cloud(-79, -99, 0.76, -7) + cloud(59, -116, 0.86, 10);
  if (stage >= 2) tree += cloud(-33, -146, 0.78, -15) + cloud(-44, -67, 0.66, 6) + cloud(7, -108, 0.61, -4);
  const flower =
    P(
      'M0 -2Q-6 -11 0 -10Q6 -11 2 -3Q11 -8 10 -2Q10 3 3 2Q10 9 4 9Q0 10 0 4Q-3 11 -7 8Q-11 5 -4 1Q-12 3 -10 -3Q-9 -8 0 -2Z',
      'url(#sakura)',
      '#af4754',
      0.8,
    ) +
    C(0, 0, 2.7, '#ffc05e') +
    C(-1, -1, 1, iv);
  const branches = [
    [-72, -67],
    [49, -85],
    [-37, -120],
    [14, -151],
    [-78, -103],
    [59, -122],
    [51, -55],
    [-35, -151],
    [83, -92],
  ] as const;
  tree += many(days, (j) => {
    const [x, y] = branches[j % (stage === 0 ? 4 : stage === 1 ? 6 : 9)]!;
    const k = Math.floor(j / 9);
    return g(
      x + [-13, 2, 14, -1][k]!,
      y + [0, -6, 3, 6][k]!,
      stage >= 3 ? flower : P('M0 1Q-9 -1 -9 -7Q-2 -7 0 1Q0 -8 8 -9Q9 -3 0 1', '#d5e98b'),
      [0.73, 0.55, 0.85, 0.48][k]!,
      j * 37,
    );
  });
  if (stage === 4)
    tree += g(
      47,
      -141,
      L('M-5 -1L-7 10M3 -1L6 8', '#edb15b', 2) +
        P('M-13 -12L-39 -21L-25 -6L-35 -8L-12 0Z', '#304868', ink, 1.5) +
        P('M-24 -14Q-7 -15 -4 -23C6 -42 28 -28 17 -14Q12 11 -12 -1Z', 'url(#bird)', ink, 1.6) +
        P('M-23 -14Q-5 -25 3 -13Q-5 -2 -23 -14', '#26435a') +
        L('M-17 -14L-4 -12M-11 -17L-4 -15', '#91d2cc', 1.5) +
        P('M17 -24L28 -20L17 -17Z', gold) +
        C(11, -23, 3, ink, iv, 1) +
        C(12, -24, 1, 'white'),
    );
  return (
    E(0, 30, 76, 5, '#09151c55') +
    R(-51, 23, 19, 10, wood, 3, gold) +
    R(32, 23, 19, 10, wood, 3, gold) +
    P('M-69 -7L-54 24Q-51 28 -42 28H42Q51 28 54 24L69 -7Z', glaze, ink, 2) +
    L('M-62 1L-50 22H50L62 1M-57 4H57', gold, 1.5) +
    many(2, (j) => g(j ? 29 : -29, 13, L('M-17 1Q-10 -7 0 0T16 -1M-12 3Q-6 0 -3 4M8 -3L14 -4', iv, 1.2))) +
    P('M-9 13L0 6L9 13L0 20Z', gold) +
    C(0, 13, 3, deep[edition]!) +
    E(0, -8, 72, 10, glaze, gold, 2) +
    E(0, -9, 64, 7, '#483727') +
    P('M-59 -7Q-55 -21 -40 -15Q-32 -26 -16 -18Q4 -23 17 -15Q48 -26 58 -7Z', 'url(#needles)') +
    tree +
    P('M-73 -9Q0 0 73 -9L70 -1Q0 8 -70 -1Z', glaze, gold, 1.6) +
    L('M-62 -6Q-29 -2 -11 -3', iv, 1.5)
  );
}
function aquarium(days: number, stage: number, edition: number) {
  const bowl = stage < 2;
  const shell = bowl
    ? 'M-55 -110C-108 -59 -88 2 -51 20Q0 29 51 20C88 2 108 -59 55 -110Z'
    : 'M-99 -135H99Q110 -135 110 -124V13Q110 23 99 23H-99Q-110 23 -110 13V-124Q-110 -135 -99 -135Z';
  const trim = 'url(#ceramic' + edition + ')';
  const fish = (x: number, y: number, k: number, angle: number, reverse = false) =>
    g(
      x,
      y,
      '<g transform="scale(' +
        (reverse ? -1 : 1) +
        ' 1)">' +
        P(
          'M-12 -2Q-22 -18 -38 -13Q-27 -9 -30 0Q-34 10 -39 14Q-22 18 -12 2M-13 -7Q-5 -23 9 -14L14 -5M-10 5Q-15 21 5 9',
          'url(#fin)',
          '#ffce75',
          1.3,
        ) +
        L('M-30 -10L-17 -2M-29 10L-16 2M-24 4L-18 1M-6 -11L1 -15', '#ffe194', 1) +
        P('M-18 0C-4 -19 19 -15 23 -1Q26 4 20 6Q1 20 -18 0Z', 'url(#fish)', '#813326', 1.2) +
        P('M-10 -8Q-4 -2 -9 7L-4 10Q2 -1 -4 -11ZM5 -12Q1 -2 7 11L13 9Q7 1 11 -10Z', '#fff1cd', '#773e32', 0.85) +
        P('M4 1Q-8 2 -4 11Q4 7 4 1', '#f57d30', '#a74a2e') +
        C(16, -3, 4.4, nav, iv, 1.4) +
        C(17, -4, 1.45, 'white') +
        L('M18 4Q20 5 22 3M-2 -8L3 -9', iv, 1.3) +
        '</g>',
      k,
      angle,
    );
  const grass = (x: number, y: number, k: number, angle: number) =>
    g(
      x,
      y,
      P(
        'M0 0Q-23 -21 -25 -48Q-12 -44 -5 -24Q-15 -50 4 -78Q-1 -52 6 -32Q11 -52 24 -55Q22 -38 14 -25Q27 -38 30 -30Q17 -22 7 0Z',
        'url(#kelp)',
        '#114e56',
        1.2,
      ) + L('M0 -4Q4 -19 -3 -37L1 -64M-4 -12L-21 -41M8 -16L19 -45', '#a9ecaf', 1.3),
      k,
      angle,
    );
  const reef =
    'M-67 10Q-64 -8 -73 -24L-73 -49M-72 -29Q-93 -30 -91 -48M-89 -39L-97 -45M-73 -38Q-60 -44 -62 -58M-66 -5Q-43 -14 -49 -34M-49 -23L-37 -32M-70 -10L-89 -19';
  let water =
    P(shell, 'url(#lagoon)', '#c4efff', 3) +
    P(
      bowl
        ? 'M-60 -99L-11 9H12L-22 -99ZM-15 -99L24 0L36 0L-1 -99Z'
        : 'M-84 -120L-18 12H19L-37 -120ZM-24 -120L25 -9L45 -9L-6 -120ZM61 -120L74 -56L95 -120Z',
      '#b3fff222',
    ) +
    (bowl
      ? E(0, -98, 64, 7, '#7ce5df88', '#defbff', 1.6) + L('M-54 -99Q-35 -104 2 -101', iv, 2)
      : P('M-106 -124Q-72 -116 -39 -123T22 -121T106 -123V-132H-106Z', '#91efea99') +
        L('M-105 -124Q-72 -116 -39 -123T22 -121T106 -123', '#c4ffff', 1.5) +
        L('M-89 -117L-55 -117M-25 -116L-8 -118M42 -117L76 -116', '#ffffff99', 2));
  if (stage > 0)
    water +=
      grass(bowl ? -44 : -74, 5, bowl ? 0.86 : 1.15, 4) +
      grass(bowl ? 40 : 74, 7, bowl ? 0.75 : 1.05, -6) +
      grass(bowl ? 22 : 68, 9, 0.73, -14);
  water +=
    P(bowl ? 'M-64 3Q-48 -12 -8 2T64 3L50 19Q0 29 -50 19Z' : 'M-106 -5Q-70 -16 -10 0Q40 9 106 -11V18H-106Z', 'url(#sand)') +
    many(18, (j) =>
      E(
        (bowl ? -48 : -92) + j * (bowl ? 5.6 : 10.8),
        6 + ((j * 7) % 11),
        2 + (j % 4),
        1 + (j % 3),
        ['#b57755', '#fde6ae', '#825a55', '#ce9771'][j % 4]!,
      ),
    ) +
    P('M-45 6L-39 -11L-24 -17L-6 6Z', '#374e63') +
    P('M-45 6L-39 -11L-24 -17L-32 -4Z', '#849fa5') +
    grass(-22, 9, 0.38, 18);
  if (stage > 2)
    water +=
      L(reef, '#8e3946', 8) +
      L(reef, '#f77469', 6) +
      L('M-74 -48L-74 -33M-92 -45L-90 -38M-63 -56L-64 -50M-50 -31L-50 -23M-40 -31L-45 -27', '#ffd39a', 2) +
      g(
        61,
        6,
        P('M-22 0Q-27 -5 -23 -19L-14 -19L-12 -10L-11 -33L0 -33L1 -16L7 -25H18L12 0Z', 'url(#anemone)') +
          E(-5, -33, 6, 3, '#702d65', '#ffb3c4') +
          E(12, -25, 6, 3, '#702d65', '#ffb3c4') +
          E(-19, -19, 5, 2, '#702d65', '#ffb3c4'),
      );
  water += many(days, (j) => {
    const x = [23, -50, 81, -86, 0][j % 5]! * (bowl ? 0.65 : 1) + Math.sin(j * 4) * 6;
    const y = -13 - ((j * 39 + 51) % (bowl ? 76 : 99));
    return C(x, y, 1.5 + (j % 4), '#c5ffff22', '#bbf7ff99', 0.85) + C(x - 1, y - 1, 0.85, 'white');
  });
  water += bowl
    ? fish(3, -54, 1.24, -8)
    : fish(-35, -77, 1.04, -7) + fish(-66, -101, 0.49, 3) + fish(6, -40, 0.66, 8, true) + fish(25, -97, 0.43, -9);
  if (stage === 3) water += fish(64, -69, 0.87, 3, true);
  if (stage === 4)
    water += g(
      60,
      -79,
      '<g motion="glint" seconds="4">' +
        C(0, 0, 49, 'url(#aura)') +
        '</g>' +
        many(6, (j) =>
          L('M' + (j * 7 - 18) + ' 1q-9 10 0 19t-2 ' + (12 + (j % 3) * 6), j % 2 ? '#ffd0f8' : '#ccafff', j % 2 ? 1.5 : 3),
        ) +
        P('M-26 2C-26 -36 24 -41 27 1Q19 8 12 3Q6 10 0 4Q-6 9 -13 3Q-22 7 -26 2Z', 'url(#jelly)', '#ffe3fb', 1.8) +
        L('M-19 -6Q-16 -18 -7 -21M-10 0Q-9 -16 0 -25Q10 -14 11 0M-23 0Q0 -8 23 0', '#fff3feaa', 1.5) +
        E(-12, -16, 3, 2, 'white') +
        E(-17, -10, 1.5, 2, iv),
      1,
      -9,
    );
  const w = bowl ? 62 : 114;
  return (
    water +
    (bowl
      ? E(0, -111, 60, 7, '#577e91', '#d1faff', 3) +
        E(0, -111, 52, 4, '#173d54', '#85d8e5') +
        L('M-47 -105Q0 -96 47 -105', '#d4ffff', 2) +
        L('M-62 -86Q-82 -52 -70 -27M68 -69Q79 -45 68 -21', '#ffffff77', 5) +
        L('M-58 -84Q-64 -75 -65 -68', '#fff', 3)
      : L('M-101 -123V10M101 -123V10', '#ddfbffaa', 2) +
        P('M-97 -119H-90L-96 -31ZM92 -119H97V-70Z', '#ffffff60') +
        R(-114, -141, 228, 13, trim, 4, gold, 2) +
        R(-99, -130, 198, 2, '#f8ffcf', 1) +
        L('M-108 -125V16M108 -125V16', gold, 3) +
        many(2, (j) => R(j ? 103 : -113, -136, 10, 21, gold, 2) + R(j ? 103 : -113, 2, 10, 19, gold, 2))) +
    R(-w + 9, 22, 18, 12, wood, 3, gold) +
    R(w - 27, 22, 18, 12, wood, 3, gold) +
    R(-w, 17, 2 * w, 13, trim, 4, gold, 2) +
    L('M' + (-w + 5) + ' 21H' + (w - 5), '#fff7cc77', 1.4) +
    R(-19, 18, 38, 11, gold, 3) +
    C(0, 23.5, 4, deep[edition]!, iv)
  );
}

const craftDefs =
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
function cameo(holo: boolean, s: number, e: number, face: string) {
  let palette = holo ? [ice, '#385074', '#d4f5f8', cream] : [deep[e]!, '#4b1c22', '#ffc896', '#fff0bd'];
  let art = face.replace(/#[\dA-F]{6}/gi, (color) => {
    if (s === 4 && holo) return color;
    if (s === 0 && ['#FFFFFF', '#FBF6EE'].includes(color)) return '#fff8e4';
    if (s === 0) return ['#1E1712', '#2A2118', '#2E4A3A', '#3B2A1E', '#6A2A2A'].includes(color) ? palette[0]! : palette[2]!;
    if (['#FFFFFF', '#FBF6EE', '#A1AEA6'].includes(color)) return palette[3]!;
    if (['#C68E66'].includes(color)) return holo ? 'url(#foil)' : s > 1 ? 'url(#brass)' : palette[2]!;
    if (['#504A46', '#9E7252'].includes(color)) return holo ? '#7196b0' : '#b86f43';
    if (color === '#1E1712') return palette[0]!;
    return palette[1]!;
  });
  return '<g clip-path="url(#cameo)">' + g(-26.24, -25, art, 0.82) + '</g>';
}
function wreath() {
  return many(
    2,
    (j) =>
      '<g transform="scale(' +
      (j ? 1 : -1) +
      ' 1)">' +
      L('M3 41Q49 37 43 -9', '#93632f', 2) +
      L('M3 40Q49 36 43 -10', iv, 0.7) +
      many(8, (k) => {
        let u = (k / 7) * 1.48 + 0.14;
        return g(
          Math.sin(u) * 42,
          Math.cos(u) * 41,
          P('M0 0Q-8 -3 -6 -11Q1 -7 0 0M1 0Q3 -8 11 -8Q10 -1 1 0', 'url(#brass)', '#7c481c', 0.45),
          0.86,
          -90 + u * 57,
        );
      }) +
      '</g>',
  );
}
function seal(d: number, s: number, e: number, face: string) {
  const outline =
    'M-37 -12C-34 -24 -31 -23 -24 -32S-9 -35 0 -38S13 -40 23 -33S37 -21 37 -10Q44 1 38 12T25 33Q16 35 9 39T-12 38C-23 36 -27 30 -31 25S-43 16 -39 4Q-42 -4 -37 -12Z';
  let rim = 'url(#rim' + e + ')',
    wax = 'url(#wax' + e + ')';
  const ribbon = many(2, (j) =>
    g(
      j ? 7 : -7,
      19,
      P('M-8 0L-9 47L0 40L10 47L8 0Z', 'url(#silk)', '#581f24', 1) + L('M-6 9V40M6 9V40', iv, 0.65),
      1,
      j ? -21 : 21,
    ),
  );
  let body =
    g(0, 3, P(outline, '#270e1399', '#210d1455', 2)) +
    P(outline, wax, rim, 2) +
    P('M-36 -10Q-33 -19 -25 -27M-18 -33Q-7 -34 0 -36M25 30Q34 22 36 11', 'none', '#ffe6ad88', 1.1) +
    C(0, 0, 34, 'none', '#431c22', 1) +
    C(0, 0, 32, wax, rim, 2) +
    C(0, 0, 25.5, s >= 2 ? 'url(#brass)' : colors[e]!, deep[e]!, 1) +
    C(0, 0, 24, s >= 2 ? colors[e]! : deep[e]!) +
    cameo(false, s, e, face) +
    C(0, 0, 24, 'none', s >= 1 ? gold : deep[e]!, 1.3);
  body += many(d, (j) => g(0, 0, C(0, -28.5, 1.15, 'url(#brass)', '#5d271a', 0.2), 1, (j * 360) / 31));
  if (s >= 1) body += C(0, 0, 30.7, 'none', gold, 0.8);
  if (s >= 3) body += wreath();
  if (s === 4)
    body += g(
      0,
      -36,
      P('M-14 3L-19 -13L-8 -7L0 -18L8 -7L19 -13L14 3Q0 0 -14 3', 'url(#brass)', '#7f4322') +
        L('M-13 -1Q0 -4 13 -1', '#9a572a', 1.5) +
        P('M0 -12L4 -8L0 -4L-4 -8Z', deep[e]!) +
        many(3, (j) => C((j - 1) * 18, j === 1 ? -18 : -13, 2, iv)),
    );
  return g(259, 203, (s >= 2 ? ribbon : '') + body, 0.94, -6);
}
function sticker(d: number, s: number, e: number, face: string) {
  let out = C(0, 2, 41, '#19233266') + C(0, 0, 40, s > 0 ? foil : '#f8eacd', 'url(#edge)', 2) + C(0, 0, 37.6, 'none', ice, 0.5);
  if (s > 1)
    out += many(36, (j) => g(0, 0, P('M-1 -27Q-7 -36 0 -37Q6 -36 1 -27', 'none', j % 2 ? ice : '#ffffff', 0.45), 1, j * 10));
  out +=
    C(0, 0, 26, s > 1 ? ice : colors[e]!, ice, 0.7) +
    C(0, 0, 24.5, s === 4 ? foil : cream) +
    cameo(true, s, e, face) +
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
export const crops = [
  '128 24 264 254',
  '124 45 272 230',
  '134 45 252 230',
  '133 73 254 210',
  '111 42 298 243',
  '130 51 260 230',
  '184 24 306 306',
  '244 103 191 166',
  '118 25 284 284',
  '191 139 136 136',
  '298 23 185 276',
  '72 22 180 291',
  '204 184 112 86',
  '125 160 139 131',
  '262 64 118 110',
  '180 170 160 123',
  '183 112 154 100',
  '273 157 190 174',
  '91 75 343 170',
  '48 37 424 264',
  '86 48 346 95',
  '48 37 424 264',
  '343 50 102 102',
  '6 1 508 338',
];
