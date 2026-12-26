import { cardColors, ENGRAVED_DAY, type Paper } from '../theme/papers';
import { rolesFor } from '../theme/roles';
import { mixHex } from '../theme/yearColors';

export const TITLE = 'CormorantGaramond_600SemiBold_Italic';
export const LABEL = 'CormorantGaramond_600SemiBold';
export const PRINT = 'IMFellEnglish_400Regular_Italic';
/** Print, upright: IM Fell English under a name of its own. Under the app's name Android takes the widget's copy for the app's bold print too, and falls back to a plain system letter. */
export const PLAIN = 'WidgetPrint';
export const HAND = 'Caveat_600SemiBold';

export type WidgetSize = { width: number; height: number; screenInfo?: { fontScale: number } };

export function widgetColors(paper: Paper, dark: boolean) {
  const leather = cardColors(paper, dark ? 'dark' : 'light');
  const page = dark ? mixHex(paper.lightDeep, '#000000', 0.06) : mixHex(paper.light, '#FFFFFF', 0.38);
  // The person's own words: the app's dark ink, not the wine of titles.
  const pageInk = ENGRAVED_DAY;
  return {
    ...leather,
    highlight: mixHex(leather.face, leather.gilt, 0.03),
    edge: mixHex(leather.face, '#000000', 0.22),
    tooling: mixHex(leather.face, leather.gilt, 0.36),
    page,
    pageInk,
    pageMuted: mixHex(pageInk, page, 0.28),
    rule: mixHex(page, pageInk, 0.18),
    film: mixHex(page, '#FFFFFF', 0.58),
    filmEdge: mixHex(page, pageInk, 0.24),
  };
}

export type WidgetColors = ReturnType<typeof widgetColors>;

export function widgetLayout({ width, height, screenInfo }: WidgetSize) {
  const compact = height < 175 || width < 255;
  const inset = compact ? 10 : 14;
  const scale = Math.max(1, Math.min(screenInfo?.fontScale ?? 1, 2));
  const contentWidth = width - 2 * inset - 2;
  const contentHeight = Math.max(35, height - 2 * inset - 2
    - Math.ceil((compact ? 45 : 50) * scale) - (compact ? 15 : 20));
  return { compact, inset, contentWidth, contentHeight, scale };
}

export type WidgetLayout = ReturnType<typeof widgetLayout>;

export const WAX_SEAL = {
  edge: 'M20 2C25 1 27 5 31 6C35 7 35 12 37 16C40 21 36 24 35 29C34 34 28 34 24 37C20 40 16 36 12 35C7 34 6 29 3 25C1 22 3 17 4 13C5 8 11 8 14 4C16 2 18 2 20 2Z',
  envelope: 'M13 15H27V24H13Z M13 15L20 20L27 15',
  rim: '#F0BD93',
  mark: '#F0CCA5',
};

/** The seal's wax is the paper's own, like every seal in the app (red is only ever a warning); once opened it has dulled. */
export function sealWax(paper: Paper) {
  const { pop, seal } = rolesFor(paper.name);
  const wax = seal ?? pop;
  return { fresh: wax, opened: mixHex(wax, '#000000', 0.4), shadow: mixHex(wax, '#000000', 0.65) };
}

export function envelopeSvg(unread: boolean, paper: Paper) {
  const { edge, envelope, rim, mark } = WAX_SEAL;
  const { fresh, opened, shadow } = sealWax(paper);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">
    <path d="${edge}" fill="${shadow}" transform="translate(0 1)"/>
    <circle cx="20" cy="19" r="16" fill="${unread ? fresh : opened}"/>
    <circle cx="20" cy="19" r="12.5" fill="none" stroke="${rim}" stroke-opacity=".42"/>
    <path d="${envelope}" fill="none" stroke="${mark}" stroke-width="1.2" stroke-linejoin="round"/>
  </svg>`;
}
