import { Skia } from '@shopify/react-native-skia';
import { createElement, Fragment, isValidElement, type ReactNode } from 'react';
import { Circle, ClipPath, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { encodePortrait, type Portrait, type PortraitExpression, type PortraitZoom } from '../../lib/portrait';
import { artTree, ZOOM_BOX } from './FilmPortrait';
import { pairStamp, PAIR, type PairInks } from '../../lib/pairStamp';
import { backdrop } from './portraitMore';

/**
 * The portrait maker's option pictures as small images. Drawn by react-native-svg, each was ~200 shapes painted on the
 * CPU every time it was drawn (~40 ms each, ~30 on a tab: the page froze for over a second). Here the same shapes
 * (`artTree`) are written out once as an SVG document, Skia paints it into a bitmap off the screen's thread (a few ms),
 * and the picture is a PNG the image view shows for free and keeps while you scroll. Kept by portrait + zoom + size.
 */
const TAGS = new Map<unknown, string>([
  [G, 'g'], [Path, 'path'], [Circle, 'circle'], [Ellipse, 'ellipse'], [Rect, 'rect'],
  [ClipPath, 'clipPath'], [Defs, 'defs'], [RadialGradient, 'radialGradient'], [Stop, 'stop'],
]);
const ATTRS: Record<string, string> = {
  strokeWidth: 'stroke-width', strokeLinecap: 'stroke-linecap', strokeLinejoin: 'stroke-linejoin',
  fillOpacity: 'fill-opacity', strokeOpacity: 'stroke-opacity', strokeDasharray: 'stroke-dasharray',
  clipPath: 'clip-path', fillRule: 'fill-rule', clipRule: 'clip-rule', stopColor: 'stop-color', stopOpacity: 'stop-opacity',
};

function esc(value: unknown): string {
  return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** react-native-svg elements → SVG markup (only what the portrait uses). */
export function svgMarkup(node: ReactNode, out: string[] = []): string[] {
  if (node == null || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') return out;
  if (Array.isArray(node)) {
    for (const child of node) svgMarkup(child as ReactNode, out);
    return out;
  }
  if (!isValidElement(node)) return out;
  const props = node.props as Record<string, unknown> & { children?: ReactNode };
  if (node.type === Fragment) return svgMarkup(props.children, out);
  const tag = TAGS.get(node.type);
  if (!tag) return out;
  let open = `<${tag}`;
  let transform = typeof props.transform === 'string' ? props.transform : '';
  if (typeof props.rotation === 'number') transform = `${transform} rotate(${props.rotation})`.trim();
  for (const [key, value] of Object.entries(props)) {
    if (key === 'children' || key === 'transform' || key === 'rotation' || value == null || value === false) continue;
    if (typeof value !== 'string' && typeof value !== 'number') continue;
    open += ` ${ATTRS[key] ?? key}="${esc(value)}"`;
  }
  if (transform) open += ` transform="${esc(transform)}"`;
  out.push(open, '>');
  svgMarkup(props.children, out);
  out.push(`</${tag}>`);
  return out;
}

const cache = new Map<string, string | null>();
const CACHE_MAX = 400;

/** Paints `artTree` through `viewBox` into a `px` square PNG (a data URI), before its backdrop or transparent. */
function paint(key: string, portrait: Portrait, face: PortraitExpression | null, viewBox: string, px: number, standing: boolean | ReactNode): string | null {
  return paintDocument(key, px, px, () => {
    const body = svgMarkup(artTree({ p: portrait, face, uid: 'p' })).join('');
    const [x, y, w, h] = viewBox.split(' ').map(Number) as [number, number, number, number];
    const back = standing === true ? svgMarkup(backdrop(portrait, x, y, w, h)).join('') : standing ? svgMarkup(standing).join('') : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${px}" height="${px}">${back}${body}</svg>`;
  });
}

/** An SVG document as a PNG (a data URI), painted once and kept by `key`. */
function paintDocument(key: string, width: number, height: number, document: () => string): string | null {
  const known = cache.get(key);
  if (known !== undefined) return known;
  let uri: string | null = null;
  try {
    const svg = Skia.SVG.MakeFromString(document());
    const surface = svg ? Skia.Surface.Make(width, height) : null;
    if (svg && surface) {
      surface.getCanvas().drawSvg(svg, width, height);
      surface.flush();
      uri = `data:image/png;base64,${surface.makeImageSnapshot().encodeToBase64()}`;
    }
  } catch {
    uri = null;
  }
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
  cache.set(key, uri);
  return uri;
}

/** The picture if it's been painted already (no painting here). */
export function cachedPortraitPartUri(portrait: Portrait, zoom: PortraitZoom, px: number): string | null | undefined {
  return cache.get(`${encodePortrait(portrait)}|${zoom}|${px}`);
}

/** A data URI of the portrait at `zoom`, `px` pixels square, on its film's background; null if Skia couldn't paint it. */
export function portraitPartUri(portrait: Portrait, zoom: PortraitZoom, px: number): string | null {
  return paint(`${encodePortrait(portrait)}|${zoom}|${px}`, portrait, null, ZOOM_BOX[zoom], px, true);
}

/** Where the film's picture (54 a side from 5, 5) lies in the portrait's own units: its group is translate(1.6 4.5) scale(0.95). */
const FILM = { x: (5 - 1.6) / 0.95, y: (5 - 4.5) / 0.95, side: 54 / 0.95 };
/** A window on the portrait as it stands on its stamp, without the stamp: drawn whole and cut to the window, its print and edge alone took 100 ms as Home opened. */
export function portraitWindowUri(portrait: Portrait, [x, y, side]: readonly [number, number, number], px: number): string | null {
  const behind = [backdrop(portrait, FILM.x, FILM.y, FILM.side, FILM.side), createElement(Circle, { key: 'glow', cx: (32 - 1.6) / 0.95, cy: (34 - 4.5) / 0.95, r: 22 / 0.95, fill: '#FFFFFF', opacity: 0.23 })];
  return paint(`window|${encodePortrait(portrait)}|${x},${y},${side}|${px}`, portrait, null, `${x} ${y} ${side} ${side}`, px, behind);
}

/** The portrait alone (transparent around it) through `viewBox`, with a passing face: the stamp's picture. */
export function portraitArtUri(portrait: Portrait, face: PortraitExpression | null, viewBox: string, px: number): string | null {
  return paint(`art|${encodePortrait(portrait)}|${face ?? ''}|${viewBox}|${px}`, portrait, face, viewBox, px, false);
}

/** What someone wears over their portrait, in its own units, with the gradients it is drawn with (`wornBy` in CharmArt). */
export type Worn = { art: string; defs: string };
const BARE: Worn = { art: '', defs: '' };

/** The two of you on one stamp (`pairStamp`), `px` pixels wide, painted as a single picture. */
export function pairUri(them: Portrait, you: Portrait, inks: PairInks, px: number, worn: Worn = BARE): string | null {
  const key = `pair|${encodePortrait(them)}|${encodePortrait(you)}|${Object.values(inks).join()}|${px}|${worn.art}`;
  const person = (p: Portrait, uid: string, over = '') => ({ portrait: p, art: svgMarkup(artTree({ p, uid })).join('') + over });
  return paintDocument(key, px, Math.round((px * PAIR.box.h) / PAIR.box.w), () => pairStamp(person(them, 'them'), person(you, 'you', worn.art), inks, px, worn.defs));
}
