import { createContext, useContext } from 'react';
import {
  control,
  darkColors,
  lightColors,
  motion,
  opacity,
  paperShadow,
  radii,
  scrap,
  sizes,
  spacing,
  typography,
  type ColorTokens,
} from './tokens';
import { cassetteStyle, LOVE_CASSETTE, type CassetteStyle } from './cassettes';
import { cardColors, DAY_CARD_LIFT, DEFAULT_LOOK, navColors, paperByName, WINE, type CardColors, type Look, type NavColors, type Paper } from './papers';
import { mixHex, withAlpha, yearPalette, type YearPalette } from './yearColors';
import { scaledSpacing, type Spacing } from './layout';

export interface Theme {
  scheme: 'light' | 'dark';
  dark: boolean;
  /** Cheap drawing for crowds of small objects (the year pile): no blurred shadows or shape filters. */
  lite: boolean;
  /** The page color the person picked (the desk in light and dark tones). */
  paper: Paper;
  /** The bottom bar's colors, matched to the paper and tone. */
  nav: NavColors;
  /** The partner leather the cards on Home and Chat are bound in, and its lettering (`DeskCard`). */
  card: CardColors;
  /** The cassette the person picked: the app icon and every cassette drawn in the app. */
  cassette: CassetteStyle;
  colors: ColorTokens;
  /** Couple view only (`makeTheme(…, couple)`): the pieces the couple look colours on their own. */
  couple?: CouplePalette;
  /** The gaps, scaled to the window's width (`layoutScale`): the same layout breathes the same on every phone. */
  spacing: Spacing;
  /** One size and make for every control (bar, buttons, slips, switches). */
  control: typeof control;
  radii: typeof radii;
  sizes: typeof sizes;
  typography: typeof typography;
  motion: typeof motion;
  scrap: typeof scrap;
  opacity: typeof opacity;
  year: (year: number) => YearPalette;
  /** Tinted paper shadow (boxShadow string); defaults to a warm brown. In dark mode it becomes a deeper shadow. */
  shadow: (tint?: string, lift?: number) => string | undefined;
}

const base = { spacing, control, radii, sizes, typography, motion, scrap, opacity, year: yearPalette };

const cache = new Map<string, Theme>();

const STITCH_ALPHA = 0.5;
/** By lamplight the cards are the paper's day shade, dimmed a little (paper stays light at night). */
const CARD_DIM_NIGHT = 0.06;

/**
 * Couple view (the user's prototype `prototypes/washi-themes.html`, 2026-12-18; replaced a single pink look): the page
 * stays the chosen paper by day or lamplight, printed with that paper's washi doodles (`washiPrint.ts`), and the couple
 * pieces take their colours from the paper the same way the prototype does: a dye (its dots, deepened), the envelope's
 * back (a deep shade of its own / its deepest shade), a cream sheet, and a slip like the bar. Only the heading is the
 * app's wine: mixed into the dyes it turned Mint grey and Sky purple.
 */
function couplePalette(paper: Paper, lamplit: boolean): CouplePalette {
  const deep = mixHex(paper.dark, paper.dots, COUPLE_DEEP);
  const dye = lamplit ? mixHex(paper.dots, paper.dark, 0.51) : mixHex(paper.dots, deep, 0.35);
  const sheet = mixHex(paper.light, '#FFFFFF', 0.41);
  const slip = lamplit ? mixHex(paper.dark, '#493F34', 0.28) : mixHex(paper.light, '#FFFFFF', 0.3);
  const slipInk = lamplit ? COUPLE_NIGHT_INK : deep;
  return {
    paper: paper.name,
    cover: dye,
    dye,
    back: lamplit ? paper.darkDeep : deep,
    sheet,
    accent: dye,
    onAccent: sheet,
    soft: slip,
    slip,
    slipInk,
    title: lamplit ? paper.titleNight : paper.titleDay,
    gilt: lamplit ? paper.giltNight : paper.giltDay,
    heart: COUPLE_HEART,
    print: lamplit ? paper.titleNight : deep,
    printOpacity: lamplit ? 0.13 : 0.2,
    bar: null,
  };
}

/** Light lettering on the night slip, and the red wax heart every couple piece shares. */
const COUPLE_NIGHT_INK = '#F0E4CC';
/** How much of the dots' colour lifts the paper's night shade into its deep day shade. */
const COUPLE_DEEP = 0.25;
const COUPLE_HEART = '#BB483E';

/** The whole theme for a look: the chosen leather as the desk (the cover every page sits on), by day or lamplight. */
export function makeTheme(look: Look, scale = 1, couple = false): Theme {
  const key = `${look.paper}:${look.tone}:${look.cassette}:${scale}:${couple ? 'couple' : ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const paper = paperByName(look.paper);
  const lamplit = look.tone === 'dark';
  const dark = lamplit;
  // The chosen paper colors the surfaces only (the page, a whisper in the cards). Lettering and tooling come from the
  // one ink: wine titles and buttons by day, the paper's strong shade by lamplight; gold is only thin tooling.
  const colors: ColorTokens = dark
    ? {
        ...darkColors,
        desk: paper.dark,
        deskDeep: paper.darkDeep,
        gilt: paper.giltNight,
        giltBright: paper.titleNight,
        stitch: withAlpha(paper.giltNight, STITCH_ALPHA),
        primary: paper.tile,
        onPrimary: paper.dark,
        wine: WINE,
        onWine: paper.light,
        panel: mixHex(paper.lightDeep, '#000000', CARD_DIM_NIGHT),
        control: mixHex(paper.lightDeep, '#000000', CARD_DIM_NIGHT),
      }
    : {
        ...lightColors,
        desk: paper.light,
        deskDeep: paper.lightDeep,
        gilt: paper.giltDay,
        giltBright: paper.titleDay,
        stitch: withAlpha(paper.giltDay, STITCH_ALPHA),
        primary: WINE,
        onPrimary: paper.light,
        wine: WINE,
        onWine: paper.light,
        panel: mixHex(paper.light, '#FFFFFF', DAY_CARD_LIFT),
        control: mixHex(paper.light, '#FFFFFF', DAY_CARD_LIFT),
      };
  const theme: Theme = {
    scheme: dark ? 'dark' : 'light',
    dark,
    lite: false,
    paper,
    nav: navColors(paper, look.tone),
    card: cardColors(paper, look.tone),
    // Couple view plays its own cassette, whatever is picked.
    cassette: couple ? LOVE_CASSETTE : cassetteStyle(look.cassette),
    colors,
    couple: couple ? couplePalette(paper, lamplit) : undefined,
    ...base,
    spacing: scale === 1 ? spacing : scaledSpacing(scale),
    // Soft warm shadows on the pale day cover; deep ones at night.
    shadow: (_tint, lift = 1) => paperShadow(colors.shadowBase, lift, dark),
  };
  cache.set(key, theme);
  return theme;
}

export const lightTheme: Theme = makeTheme(DEFAULT_LOOK);

/** Couple view's own colours, worked out from the chosen paper (`couplePalette`). */
export interface CouplePalette {
  /** The paper's name (which washi doodles it prints). */
  paper: string;
  /** The open diary's leather cover, switches, the voice pouch: the paper's dye. */
  cover: string;
  /** The envelope's front and the washi tape: the paper's dots, deepened. */
  dye: string;
  /** The envelope's back (a deep shade of the paper; its deepest by lamplight). */
  back: string;
  /** Cream note paper (the letter, the Miss you slip, lettering on the dye). */
  sheet: string;
  /** Filled couple buttons and their lettering. */
  accent: string;
  onAccent: string;
  /** A soft row on the page (the streak row). */
  soft: string;
  /** The "For you, Sam" slip (like the bar) and its ink. */
  slip: string;
  slipInk: string;
  /** "You & Sam" and other headings; the gilt rim on a couple switch. */
  title: string;
  gilt: string;
  /** The red wax heart. */
  heart: string;
  /** The washi print's ink and strength on the page. */
  print: string;
  printOpacity: number;
  /** A bar of its own, or null to keep the bar paper (always null since the washi look). */
  bar: { bg: string; ink: string; muted: string } | null;
}

export interface ThemeContextValue {
  theme: Theme;
  look: Look;
  setLook: (look: Look) => void;
}

export const ThemeContext = createContext<ThemeContextValue>({
  theme: lightTheme,
  look: DEFAULT_LOOK,
  setLook: () => undefined,
});

export function useTheme(): Theme {
  return useContext(ThemeContext).theme;
}

/** The page look (paper color + light/dark tone) and a setter that saves it. */
export function useLook(): Pick<ThemeContextValue, 'look' | 'setLook'> {
  const { look, setLook } = useContext(ThemeContext);
  return { look, setLook };
}

export * from './tokens';
export * from './yearColors';
export * from './papers';
export * from './cassettes';
export * from './layout';
