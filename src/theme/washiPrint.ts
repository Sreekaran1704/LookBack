/**
 * Couple view's washi print (the user's prototype, `prototypes/washi-themes.html`, 2026-12-18): each paper has its own
 * little pair of doodles (Butter a bunny and a bow, Peach a bear and a heart, …) with hearts, sparkles and dots,
 * tiled over the page like printed washi paper. Pure: it only writes SVG markup (one 100 × 100 tile), drawn by Skia on
 * the page (`PaperBackground`) and by react-native-svg on the envelope.
 */

const at = (body: string, x: number, y: number, scale = 1, angle = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${body}</g>`;

const heart = '<path d="M0 6C-13-2-4-10 0-4C4-10 13-2 0 6Z"/>';
const sparkle = '<path d="M0-7Q1-1 6 0Q1 1 0 7Q-1 1-6 0Q-1-1 0-7Z"/>';

/** A motif with its pen strokes in `ink` (fills inherit the tile's fill). */
type Motif = (ink: string) => string;

const pen = (ink: string, body: string) =>
  `<g fill="none" stroke="${ink}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
const smile: Motif = (ink) =>
  '<circle cx="-5" cy="0" r="1.5"/><circle cx="5" cy="0" r="1.5"/>' + pen(ink, '<path d="M-2 2Q0 5 2 2"/>')
  + '<g opacity=".65"><ellipse cx="-8" cy="3" rx="2.4" ry="1.3"/><ellipse cx="8" cy="3" rx="2.4" ry="1.3"/></g>';

const bunny: Motif = (ink) => pen(ink, '<path d="M-9-7C-18-25-4-29-3-10H3C5-30 18-24 9-7C20 3 11 12 0 12S-20 4-9-7Z"/>') + smile(ink);
const bear: Motif = (ink) => pen(ink, '<path d="M-12-5C-21-11-10-20-6-11Q0-13 6-11C11-20 21-11 12-5C20 17-20 17-12-5Z"/>') + smile(ink);
const bow: Motif = (ink) => pen(ink, '<path d="M-3-2Q-16-15-14 0T-3 2M3-2Q16-15 14 0T3 2M-2 3Q-4 11-10 13M2 3Q4 11 10 13"/><circle r="3.5"/>');
const letter: Motif = (ink) =>
  pen(ink, '<rect x="-15" y="-10" width="30" height="21" rx="3"/><path d="M-14-8L0 2 14-8M-14 10L-5 0M14 10L5 0"/>') + at(heart, 0, 1, 0.88);
const cat: Motif = (ink) =>
  pen(ink, '<path d="M-13-3L-12-14 -5-9Q0-10 5-9L12-14 13-3C18 16-18 16-13-3ZM-10 2L-17 1M-10 5L-16 7M10 2L17 1M10 5L16 7"/>') + smile(ink);
const frog: Motif = (ink) =>
  pen(ink, '<path d="M-13-3C-16-14-5-17-3-9H3C6-17 16-14 13-3C23 14-23 14-13-3ZM-4 1Q0 6 4 1"/>')
  + '<circle cx="-8" cy="-6" r="2"/><circle cx="8" cy="-6" r="2"/><ellipse cx="-9" cy="1" rx="3" ry="1.5"/><ellipse cx="9" cy="1" rx="3" ry="1.5"/>';
const cloud: Motif = (ink) => pen(ink, '<path d="M-10 9C-22 9-20-6-11-5C-9-18 9-18 11-5C21-6 22 9 10 9Z"/>') + smile(ink);
const moon: Motif = () => '<path d="M6-14A15 15 0 1 0 15 6Q-5 7 6-14Z"/>' + at(sparkle, 11, -6, 0.8);
const flower: Motif = (ink) =>
  pen(ink, '<path d="M-6-9C-5-20 5-20 6-9C17-13 21 0 11 3C18 13 6 19 0 11C-6 19-18 13-11 3C-21 0-17-13-6-9Z"/>') + smile(ink);
const sprout: Motif = (ink) => pen(ink, '<path d="M0 13Q2 0-3-5M0 4Q4-3 8-4"/>') + '<path d="M0 0Q-15 1-15-12Q-1-13 0 0M1 4Q2-8 15-8Q15 4 1 4"/>';
const heartMotif: Motif = () => heart;

/** Each paper's pair, in the prototype's order. */
const PAIRS: Record<string, [Motif, Motif]> = {
  ivory: [bunny, bow],
  tobacco: [bear, heartMotif],
  oxblood: [letter, bow],
  ink: [cat, moon],
  bottle: [frog, sprout],
  navy: [cloud, moon],
  plum: [flower, bunny],
};

/** The tile's drawing (no `<svg>` around it), every line and fill in `color`. */
export function washiTileBody(paper: string, color: string): string {
  const [a, b] = PAIRS[paper] ?? PAIRS.ivory!;
  return `<g fill="${color}">`
    + at(a(color), 23, 26, 0.97, -11) + at(b(color), 74, 76, paper === 'tobacco' ? 1.9 : 0.92, 12)
    + at(heart, 72, 18, 0.9, 14) + at(heart, 18, 76, 0.69, -18) + at(sparkle, 47, 54, 0.85) + at(sparkle, 90, 39, 0.6)
    + '<circle cx="53" cy="10" r="1.8"/><circle cx="8" cy="54" r="1.6"/><circle cx="41" cy="87" r="2"/></g>';
}

/**
 * The tile pressed into a page without ink: a lit edge up and to the left, a shaded one down and to the right, and the paper itself
 * between them, so it is felt more than seen and any word reads over it.
 */
export function washiPressed(paper: string, page: string, lit: string, shade: string): string {
  const edge = (by: number, color: string) => {
    // The colors come as #RRGGBBAA (`withAlpha`); an SVG drawing wants the two apart.
    const a = color.length > 7 ? parseInt(color.slice(7), 16) / 255 : 1;
    const hex = color.slice(0, 7);
    return `<g opacity="${a.toFixed(2)}" transform="translate(${by} ${by})">${washiTileBody(paper, hex)}</g>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">${edge(0.8, shade)}${edge(-0.8, lit)}${washiTileBody(paper, page)}</svg>`;
}

/** One whole 100 × 100 tile as an SVG document, at `opacity` (in the drawing: Skia drops a group's opacity round it). */
export function washiTile(paper: string, color: string, opacity = 1): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><g opacity="${opacity}">${washiTileBody(paper, color)}</g></svg>`;
}

/** A `width` × `height` SVG document with the tile repeated every `tile` points (for small pieces like the envelope). */
export function washiPattern(paper: string, color: string, width: number, height: number, tile: number): string {
  const s = tile / 100;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`
    + `<defs><pattern id="w" width="${tile}" height="${tile}" patternUnits="userSpaceOnUse">`
    + `<g transform="scale(${s})">${washiTileBody(paper, color)}</g></pattern></defs>`
    + `<rect width="${width}" height="${height}" fill="url(#w)"/></svg>`;
}

/** A tile is about this share of the window's width (the prototype's 30 % of the phone). */
export const WASHI_TILE_SHARE = 0.3;
