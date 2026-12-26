/** The app's cassette for a widget, with nothing written on it: letters inside a widget's drawing can't have the app's typefaces, and the widget's own words already say what it is. */
import { cassetteStyle, type CassetteStyle } from '../theme/cassettes';
import { CASSETTE_DATA } from '../theme/cassetteData';
import { CASSETTE_HUB_X, CASSETTE_HUB_Y, CASSETTE_PACK_BOX, reelRadii } from '../theme/cassetteFaces';

export interface CassetteSvgOptions {
  /** By lamplight, as in the app. */
  night?: boolean;
  /** How much tape has wound onto the right reel (0–1): the year so far. */
  played: number;
  /** The person's cassette (You → Look); the classic black one if left out. */
  style?: CassetteStyle;
}

/** The app's own cassette (the same pictures, smaller, carried inside the drawing: a widget can't load files), from the back: the well, the tape, the hubs, the shell. */
function cassetteArt(style: CassetteStyle, played: number, night: boolean) {
  const data = CASSETTE_DATA[style.id];
  const box = CASSETTE_PACK_BOX;
  const packs = reelRadii(played);
  const image = (href: string, x: number, y: number, w: number, h: number) => `<image xlink:href="${href}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none"/>`;
  return `<defs>${CASSETTE_HUB_X.map((x, i) => `<clipPath id="pack${i}"><circle cx="${x}" cy="${CASSETTE_HUB_Y}" r="${(packs[i] ?? 9).toFixed(2)}"/></clipPath>`).join('')}</defs>`
    + (style.id === 'clear' ? image(CASSETTE_DATA.inside, 0, 0, 100, 63) : '<rect x="8" y="21" width="84" height="25" fill="#151214"/>')
    + CASSETTE_HUB_X.map((x, i) => `<g clip-path="url(#pack${i})">${image(CASSETTE_DATA.pack, x - box / 2, CASSETTE_HUB_Y - box / 2, box, box)}</g>` + image(data.hub, x - 7, CASSETTE_HUB_Y - 7, 14, 14)).join('')
    + image(night ? data.night : data.shell, 0, 0, 100, 63);
}

export function cassetteSvg(o: CassetteSvgOptions): string {
  const art = cassetteArt(o.style ?? cassetteStyle('black'), o.played, !!o.night);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 100 63" width="400" height="252">${art}</svg>`;
}
