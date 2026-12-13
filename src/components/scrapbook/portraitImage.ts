import { Skia } from '@shopify/react-native-skia';
import { Fragment, isValidElement, type ReactNode } from 'react';
import { Circle, ClipPath, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { encodePortrait, type Portrait, type PortraitExpression, type PortraitZoom } from '../../lib/portrait';
import { artTree, PICTURE_BG, ZOOM_BOX } from './FilmPortrait';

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

/** Paints `artTree` through `viewBox` into a `px` square PNG (a data URI), with a background colour or transparent. */
function paint(key: string, portrait: Portrait, face: PortraitExpression | null, viewBox: string, px: number, bg: string | null): string | null {
  const known = cache.get(key);
  if (known !== undefined) return known;
  let uri: string | null = null;
  try {
    const body = svgMarkup(artTree({ p: portrait, face, uid: 'p' })).join('');
    const back = bg ? `<rect x="-10" y="-10" width="84" height="84" fill="${bg}"/>` : '';
    const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${px}" height="${px}">${back}${body}</svg>`;
    const svg = Skia.SVG.MakeFromString(xml);
    const surface = svg ? Skia.Surface.Make(px, px) : null;
    if (svg && surface) {
      surface.getCanvas().drawSvg(svg, px, px);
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
  return paint(`${encodePortrait(portrait)}|${zoom}|${px}`, portrait, null, ZOOM_BOX[zoom], px, PICTURE_BG[portrait.film] ?? PICTURE_BG[2]!);
}

/** The portrait alone (transparent around it) through `viewBox`, with a passing face: the stamp's picture. */
export function portraitArtUri(portrait: Portrait, face: PortraitExpression | null, viewBox: string, px: number): string | null {
  return paint(`art|${encodePortrait(portrait)}|${face ?? ''}|${viewBox}|${px}`, portrait, face, viewBox, px, null);
}
