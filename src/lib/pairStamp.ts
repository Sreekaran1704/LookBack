import { coversHair, PORTRAIT_OPTIONS, type Portrait } from './portrait';

/**
 * The two of you on one stamp (Home's top, in Love view): one picture, never two side by side, and one small heart rising from between your heads.
 * Your heads stand out over its top edge: the one rule it breaks. Units are the stamp's own, 110 across. Pure, tested in __tests__/pairStamp.test.ts.
 */
export const PAIR = {
  /** Everything drawn, heads included. */
  box: { w: 110, h: 80 },
  stamp: { x: 2, y: 16, w: 106, h: 62 },
  /** The paper left round the picture. */
  margin: 4,
  /** How far down from the picture's top a head may pass the sides and the edge before the picture cuts it. */
  free: 12,
  /** A person (64 × 64, their middle at 32, 32): how far that middle stands from the stamp's, how far down, how large, and how far they lean to the other. */
  person: { out: 18.5, y: 41, scale: 1.14, lean: 7 },
  /** Two with full hair make room for each other. */
  full: { out: 21.5, y: 43, scale: 1.02, lean: 5 },
  heart: { y: 0.8, w: 11, h: 10 },
} as const;

/** How large the drawing is, for the height it may take. */
export const pairSize = (height: number) => ({ width: Math.round((height * PAIR.box.w) / PAIR.box.h), height: Math.round(height) });

const n = (v: number) => String(Math.round(v * 100) / 100);

/** A stamp's perforated outline: the holes are cut into it, so the page shows through at every edge. */
export function perforated(x: number, y: number, w: number, h: number, columns: number, rows: number): string {
  const side = (dx: number, dy: number, count: number) => {
    const r = ((Math.abs(dx) + Math.abs(dy)) / count) * 0.23;
    const [rx, ry] = [Math.sign(dx) * r, Math.sign(dy) * r];
    const half = `l${dx / count / 2 - rx} ${dy / count / 2 - ry}`;
    return `${half}a${r} ${r} 0 0 0 ${2 * rx} ${2 * ry}${half}`.repeat(count);
  };
  return `M${x} ${y}${side(w, 0, columns)}${side(0, h, rows)}${side(-w, 0, columns)}${side(0, -h, rows)}Z`;
}

const heart = (x: number, y: number, w: number, h: number) =>
  `M${x} ${n(y + h * 0.27)}C${n(x - w * 0.09)} ${n(y - h * 0.07)} ${n(x - w * 0.5)} ${n(y - h * 0.07)} ${n(x - w * 0.5)} ${n(y + h * 0.33)}C${n(x - w * 0.5)} ${n(y + h * 0.6)} ${n(x - w * 0.18)} ${n(y + h * 0.8)} ${x} ${n(y + h)}C${n(x + w * 0.18)} ${n(y + h * 0.8)} ${n(x + w * 0.5)} ${n(y + h * 0.6)} ${n(x + w * 0.5)} ${n(y + h * 0.33)}C${n(x + w * 0.5)} ${n(y - h * 0.07)} ${n(x + w * 0.09)} ${n(y - h * 0.07)} ${x} ${n(y + h * 0.27)}Z`;

/** Hair and covers that reach past the cheeks: they would lie over the other one's face. */
const FULL = ['long', 'long curly', 'afro', 'coils', 'twist-out', 'locs', 'box braids', 'waves', 'bob', 'shag', 'curtain bangs', 'straight fringe', 'two braids', 'space buns', 'puffs', 'mullet', 'side braid'];
const FULL_COVERS = ['hijab', 'dupatta', 'sun hat', 'bucket hat'];
export const isFull = (p: Portrait) =>
  PORTRAIT_OPTIONS.cover[p.cover] === 'none' || !coversHair(p) ? FULL.includes(PORTRAIT_OPTIONS.hair[p.hair] ?? '') : FULL_COVERS.includes(PORTRAIT_OPTIONS.cover[p.cover] ?? '');

export type PairInks = { stock: string; edge: string; line: string; field: string; heart: string };
/** Someone on the stamp: who they are, and their drawing in the portrait's own units, charms and all. */
export type OnPair = { portrait: Portrait; art: string };

/** The whole stamp as an SVG document: them on the left, you on the right. Whoever has the fuller hair stands behind, so no face is covered. */
export function pairStamp(them: OnPair, you: OnPair, inks: PairInks, width: number, defs = ''): string {
  const { box, stamp: s, margin: m } = PAIR;
  const [left, top, right, foot] = [s.x + m, s.y + m, s.x + s.w - m, s.y + s.h - m];
  const free = top + PAIR.free;
  const edge = perforated(s.x, s.y, s.w, s.h, 14, 8);
  const middle = box.w / 2;
  const youBehind = isFull(you.portrait) && !isFull(them.portrait);
  const at = isFull(you.portrait) && isFull(them.portrait) ? PAIR.full : PAIR.person;
  const standing = (art: string, side: 1 | -1) =>
    `<g transform="translate(${middle + side * at.out} ${at.y}) rotate(${-side * at.lean}) scale(${at.scale}) translate(-32 -32)">${art}</g>`;
  const people = [standing(them.art, -1), standing(you.art, 1)];
  if (youBehind) people.reverse();
  const picture = `M${left} ${top}H${right}V${foot}H${left}Z`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box.w} ${box.h}" width="${width}" height="${(width * box.h) / box.w}">` +
    `<defs><clipPath id="pairPeople"><path d="M0 0H${box.w}V${free}H${right}V${foot}H${left}V${free}H0Z"/></clipPath>${defs}</defs>` +
    `<path d="${edge}" fill="${inks.edge}" opacity="0.3" transform="translate(0 0.8)"/><path d="${edge}" fill="${inks.stock}" stroke="${inks.edge}" stroke-width="0.4"/>` +
    `<path d="${picture}" fill="${inks.field}" stroke="${inks.line}" stroke-width="0.6"/>` +
    `<g clip-path="url(#pairPeople)">${people.join('')}</g>` +
    `<path d="${heart(middle, PAIR.heart.y, PAIR.heart.w, PAIR.heart.h)}" fill="${inks.heart}"/></svg>`
  );
}
