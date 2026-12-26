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
import { cassetteStyle, LOVE_CASSETTE, LOVE_CASSETTE_PEARL, type CassetteStyle } from './cassettes';
import { cardColors, diaryColors, type DiaryColors, DAY_CARD_LIFT, DEFAULT_LOOK, navColors, isHueless, lovePaper, paperByName, type CardColors, type Look, type NavColors, type Paper, shelfColors, type ShelfColors } from './papers';
import { coinColors, nightFill, rolesFor, dayInks, stateScale, switchOn, type CoinColors, type StateScale } from './roles';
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
  /** This year's diary, wherever it shows: the shelf, its flight, the one open on Home. */
  diary: DiaryColors;
  /** The coin a written day is struck as (Stamps, the calendar): pale metal on leather, deep metal on pale paper. */
  coin: CoinColors;
  /** The case the year diaries stand in (`Cupboard`). */
  shelf: ShelfColors;
  /** The cassette the person picked: the app icon and every cassette drawn in the app. */
  cassette: CassetteStyle;
  colors: ColorTokens;
  /** The accent's and the red's own states: at rest, pressed, chosen, working, off (`stateScale`). Every control draws from these. */
  states: { accent: StateScale; danger: StateScale; /** A switch that is on (`switchOn`). */ on: { track: string; knob: string } };
  /** Couple view only (`makeTheme(…, couple)`): the pieces the couple look colours on their own. */
  couple?: CouplePalette;
  /** The gaps, scaled to the window's width (`layoutScale`): the same layout breathes the same on every phone. */
  spacing: Spacing;
  /** One size and make for every control (bar, buttons, slips, switches). */
  control: typeof control;
  radii: typeof radii;
  sizes: Omit<typeof sizes, 'spineMax'> & { spineMax: number };
  typography: typeof typography;
  motion: typeof motion;
  scrap: typeof scrap;
  opacity: typeof opacity;
  year: (year: number) => YearPalette;
  /** Tinted paper shadow (boxShadow string); defaults to a warm brown. In dark mode it becomes a deeper shadow. */
  shadow: (tint?: string, lift?: number) => string | undefined;
  /** The light on anything filled with a main button's color, laid over the fill: soft from the top left, a thin lit edge, and its shadow (`lift`). */
  lit: (lift?: number) => { backgroundImage: string; boxShadow: string };
}

const base = { spacing, control, radii, sizes, typography, motion, scrap, opacity, year: yearPalette };

const cache = new Map<string, Theme>();

const STITCH_ALPHA = 0.5;

/** By lamplight a big sheet keeps only part of its color: a page of full pink in the dark tires the eye. */
const NIGHT_PAPER = '#EDE8E3';

/**
 * What the diary is written on (2026-12-23, the user: every paper in the diary matches the theme; it was one cream on all of them): the
 * chosen paper, a brighter sheet than the cards by day, and by lamplight the same sheet with the dark of its own page over it, so it
 * never glares. Rules and margin are that paper's title ink. The person's handwriting stays blue-black on all of them.
 */
function diaryPaper(paper: Paper, dark: boolean) {
  const inks = dayInks(paper.name);
  const mixed = (white: number, shade: number) => (dark ? mixHex(mixHex(paper.light, NIGHT_PAPER, 0.35), paper.dark, shade) : mixHex(paper.light, '#FFFFFF', white));
  // Pearl is written on plain white: the least trace of pink or cream there reads as a tint left behind (2026-12-24, the user).
  const lit = (white: number, shade: number) => (isHueless(paper) ? plain(mixed(white, shade)) : mixed(white, shade));
  return {
    paper: lit(0.55, 0.17),
    paperWhite: lit(0.78, 0.13),
    sheet: lit(DAY_CARD_LIFT, 0.17),
    ink: inks.text,
    inkMuted: dark ? mixHex(inks.muted, inks.text, 0.5) : inks.muted,
    ruleLine: withAlpha(paper.titleDay, 0.24),
    marginLine: withAlpha(paper.titleDay, 0.42),
  };
}

/** A color with its hue taken out, as bright as it was. */
function plain(hex: string): string {
  const sum = [1, 3, 5].reduce((all, i) => all + parseInt(hex.slice(i, i + 2), 16), 0);
  const grey = Math.round(sum / 3).toString(16).padStart(2, '0').toUpperCase();
  return `#${grey}${grey}${grey}`;
}

/**
 * What only Love view has, besides its paper (`lovePaper`): the doodles pressed into the page without ink, so words read over them, the
 * partner's envelope with those doodles printed on its lining, and the wax heart.
 */
function couplePalette(paper: Paper, love: Paper, lamplit: boolean): CouplePalette {
  const roles = rolesFor(love.name);
  // Pearl's envelope is pearl too, closed with wine (`isHueless`).
  const plain = isHueless(paper);
  const stationery = plain ? mixHex(love.light, '#FFFFFF', 0.45) : mixHex(love.light, '#F2AFC0', 0.4);
  const heart = plain ? (lamplit ? PEARL_HEART_NIGHT : PEARL_HEART) : lamplit ? COUPLE_HEART_NIGHT : COUPLE_HEART;
  return {
    paper: paper.name,
    pressed: lamplit ? { lit: withAlpha('#FFFFFF', 0.13), shade: withAlpha('#000000', 0.42) } : { lit: withAlpha('#FFFFFF', 0.8), shade: withAlpha(roles.titleDay, 0.2) },
    // An object, like every letter: pale by lamplight too, with the dark of the room on it.
    envelope: lamplit ? mixHex(stationery, love.dark, 0.2) : stationery,
    lining: roles.stampsDay,
    foil: roles.coin,
    wax: plain ? PEARL_HEART : COUPLE_HEART,
    heart,
  };
}

/** The heart: rose, on paper by day and on a dark card (red is only ever a warning). */
const COUPLE_HEART = '#A93B65';
const COUPLE_HEART_NIGHT = '#E99BC4';
/** On Pearl it is a garnet, deep enough not to be pink; on a dark card no red can be both seen and calm, so there it is ivory. */
const PEARL_HEART = '#86194A';
const PEARL_HEART_NIGHT = '#DDD8CE';

/** One soft lamp from the top left. A pale fill takes more of it than a deep one, which would turn milky. */
function litFill(shadow: string, lift: number, dark: boolean) {
  const [glow, shade, edge] = dark ? [0.4, 0.13, 0.7] : [0.12, 0.16, 0.26];
  return {
    backgroundImage: `linear-gradient(150deg, ${withAlpha('#FFFFFF', glow)} 0%, ${withAlpha('#FFFFFF', 0)} 55%, ${withAlpha(shadow, shade)} 100%)`,
    boxShadow: [
      `inset 0.7px 1px 0.6px ${withAlpha('#FFFFFF', edge)}`,
      `inset -0.7px -1px 0.6px ${withAlpha(shadow, 0.16)}`,
      lift ? paperShadow(shadow, lift, dark) : '',
    ].filter(Boolean).join(', '),
  };
}

/** The whole theme for a look: the chosen leather as the desk (the cover every page sits on), by day or lamplight. */
export function makeTheme(look: Look, scale = 1, couple = false): Theme {
  const key = `${look.paper}:${look.tone}:${look.cassette}:${scale}:${couple ? 'couple' : ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const chosen = paperByName(look.paper);
  const paper = couple ? lovePaper(chosen) : chosen;
  const lamplit = look.tone === 'dark';
  const dark = lamplit;
  const roles = rolesFor(paper.name);
  const inks = dayInks(paper.name);
  // Everything follows the chosen paper: its page, title ink, accent and metal (roles.ts). What is printed or sealed on
  // paper objects keeps the day inks in both tones, because the paper itself stays pale.
  const printed = { wax: roles.seal ?? roles.pop, sepia: roles.titleDay, ...diaryPaper(paper, dark) };
  const colors: ColorTokens = dark
    ? {
        ...darkColors,
        ...printed,
        desk: paper.dark,
        deskDeep: paper.darkDeep,
        gilt: paper.giltNight,
        giltBright: paper.titleNight,
        stitch: withAlpha(paper.giltNight, STITCH_ALPHA),
        primary: roles.accent,
        onPrimary: roles.onAccent,
        fill: nightFill(paper.name),
        onFill: roles.onAccent,
        onDesk: roles.text,
        onDeskMuted: roles.muted,
        onDeskFaint: withAlpha(roles.muted, 0.6),
        panel: roles.card,
        raised: roles.raised,
        control: roles.card,
        cardInk: roles.text,
        cardMuted: roles.muted,
        cardHand: roles.title,
        cardLine: withAlpha(roles.text, 0.14),
        hairline: withAlpha(roles.text, 0.16),
      }
    : {
        ...lightColors,
        ...printed,
        desk: paper.light,
        cardInk: inks.text,
        cardMuted: inks.muted,
        cardLine: withAlpha(inks.text, 0.16),
        onDesk: inks.text,
        onDeskMuted: inks.muted,
        onDeskFaint: withAlpha(inks.muted, 0.6),
        deskDeep: paper.lightDeep,
        gilt: paper.giltDay,
        giltBright: paper.titleDay,
        stitch: withAlpha(paper.giltDay, STITCH_ALPHA),
        primary: roles.pop,
        onPrimary: paper.light,
        fill: roles.pop,
        onFill: paper.light,
        panel: mixHex(paper.light, '#FFFFFF', DAY_CARD_LIFT),
        raised: mixHex(paper.light, '#FFFFFF', DAY_CARD_LIFT),
        control: mixHex(paper.light, '#FFFFFF', DAY_CARD_LIFT),
      };
  const love = couple ? couplePalette(chosen, paper, lamplit) : undefined;
  const surface = { card: colors.panel, ink: colors.cardInk, muted: colors.cardMuted };
  const theme: Theme = {
    scheme: dark ? 'dark' : 'light',
    dark,
    lite: false,
    paper,
    nav: navColors(paper, look.tone),
    card: cardColors(paper, look.tone),
    diary: diaryColors(paper, look.tone),
    coin: coinColors(paper.name, dark),
    shelf: shelfColors(paper, dark),
    // Couple view plays its own cassette, whatever is picked.
    cassette: couple ? (isHueless(chosen) ? LOVE_CASSETTE_PEARL : LOVE_CASSETTE) : cassetteStyle(look.cassette),
    colors,
    states: {
      accent: stateScale(colors.fill, colors.onFill, surface, dark, colors.primary),
      on: switchOn(paper.name, paper.tile, paper.darkDeep, paper.light, dark),
      danger: stateScale(colors.warn, colors.onWarn, surface, dark),
    },
    couple: love,
    ...base,
    spacing: scale === 1 ? spacing : scaledSpacing(scale),
    sizes: scale === 1 ? sizes : { ...sizes, spineMax: Math.round(sizes.spineMax * scale) },
    // Soft warm shadows on the pale day cover; deep ones at night.
    shadow: (_tint, lift = 1) => paperShadow(colors.shadowBase, lift, dark),
    lit: (lift = 0) => litFill(colors.shadowBase, lift, dark),
  };
  cache.set(key, theme);
  return theme;
}

export const lightTheme: Theme = makeTheme(DEFAULT_LOOK);

/** What only Love view has (`couplePalette`). */
export interface CouplePalette {
  /** The chosen paper's name (which doodles it has). */
  paper: string;
  /** The doodles pressed into the page: the edge that catches the light, and the one in shade. */
  pressed: { lit: string; shade: string };
  /** Your partner's envelope, its lining and the foil printed on that. */
  envelope: string;
  lining: string;
  foil: string;
  /** The wax seal, and a heart drawn on a card. */
  wax: string;
  heart: string;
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
export * from './roles';
export * from './cassettes';
export * from './layout';
