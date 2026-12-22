/**
 * One ink, many papers: the theme a person picks is the paper, by day and by lamplight, and the lettering on it is
 * always the same wine. By day the page is a pale sheet of the color; by lamplight a deep shade of it, lettered in the
 * paper's strong shade (`tile`). Gold is only for thin rules, stitching and tooling, never for text on a day page (its
 * contrast there is about 3.4). `dots` is the paper's own muted accent (dot grid, tape, widget glow).
 * Pure module (no React Native imports).
 */
import { DEFAULT_CASSETTE, isCassetteStyleId, type CassetteStyleId } from './cassettes';
import { mixHex, withAlpha } from './yearColors';

export type PaperTone = 'light' | 'dark';

export interface Paper {
  name: string;
  label: string;
  /** The strong shade: behind the logo and on small cards. Full pages use `light`, much paler, so long text reads easily. */
  tile: string;
  /** The page in the light tone, and a slightly deeper shade of it. */
  light: string;
  lightDeep: string;
  /** The same paper in the dark tone. */
  dark: string;
  darkDeep: string;
  /** The dot grid printed on the page (light tone; the dark tone uses pale dots). Also the paper's main accent. */
  dots: string;
  /** The partner accent next to `dots` (the bar's second tape, the write button by day): the wine ink. */
  accent2: string;
  /** Tooling by day (rules, outlines, washes) and the ink titles are lettered in. */
  giltDay: string;
  titleDay: string;
  /** Tooling by lamplight, and the shade titles are lettered in (the paper's own `tile`). */
  giltNight: string;
  titleNight: string;
}

/** The one ink of the app by day, on every paper. */
export const WINE = '#6A1030';

/** What every paper shares: wine lettering by day, and one antique gold for thin rules, stitching and tooling. */
const shared = { titleDay: WINE, accent2: WINE, giltDay: '#9C7A3C', giltNight: '#C3A060' };

/** By lamplight ink and paper swap: titles are lettered in the paper's own strong shade. */
const paper = (p: Omit<Paper, 'titleNight' | keyof typeof shared>): Paper => ({ ...p, ...shared, titleNight: p.tile });

/**
 * In the order the picker shows them (Butter first: `paperByName` falls back to it). The names are saved in each person's
 * settings, so they never change; only the labels and colors do.
 */
export const PAPERS: readonly Paper[] = [
  paper({ name: 'ivory', label: 'Butter', tile: '#FFDD8A', light: '#FBF0D2', lightDeep: '#FDE8B5', dark: '#1F1A14', darkDeep: '#15110C', dots: '#B08A35' }),
  paper({ name: 'tobacco', label: 'Peach', tile: '#FFC49A', light: '#FBE5D5', lightDeep: '#FDD8BD', dark: '#26190F', darkDeep: '#1A110A', dots: '#B8703F' }),
  paper({ name: 'oxblood', label: 'Blush', tile: '#FFC2CD', light: '#FBE4E8', lightDeep: '#FDD6DD', dark: '#2B1418', darkDeep: '#1D0D10', dots: '#B5566C' }),
  paper({ name: 'plum', label: 'Lilac', tile: '#CFC4FF', light: '#EBE6FA', lightDeep: '#E0D8FC', dark: '#211830', darkDeep: '#160F21', dots: '#8468AE' }),
  paper({ name: 'navy', label: 'Sky', tile: '#B5D6F5', light: '#E0ECF8', lightDeep: '#CFE3F7', dark: '#122337', darkDeep: '#0B1726', dots: '#4A7DB5' }),
  paper({ name: 'bottle', label: 'Mint', tile: '#BFE6D2', light: '#E0F1E7', lightDeep: '#D3EDDF', dark: '#10241B', darkDeep: '#0A1812', dots: '#4E8A6C' }),
  paper({ name: 'ink', label: 'Pearl', tile: '#D9D5D6', light: '#EFECEC', lightDeep: '#E6E3E3', dark: '#16191E', darkDeep: '#0E1014', dots: '#7C7580' }),
];

/** Looks saved by earlier versions (the pastel papers, and before them the leathers) become the nearest paper. */
const OLD_NAMES: Record<string, string> = {
  cream: 'ivory', peach: 'tobacco', rose: 'oxblood', lemon: 'ivory', mint: 'bottle', sky: 'navy', lavender: 'plum',
  green: 'bottle', chestnut: 'tobacco', black: 'ink',
};

export const DEFAULT_PAPER = 'ivory';

export interface Look {
  paper: string;
  tone: PaperTone;
  /** The cassette (app icon and every cassette in the app), see cassettes.ts. */
  cassette: CassetteStyleId;
  /** The person picked the cassette themselves in You → Look (so a new default never replaces it). */
  cassetteChosen?: boolean;
}

export const DEFAULT_LOOK: Look = { paper: DEFAULT_PAPER, tone: 'light', cassette: DEFAULT_CASSETTE };

export function paperByName(name: string | null | undefined): Paper {
  return PAPERS.find((p) => p.name === name) ?? (PAPERS[0] as Paper);
}

/** Reads a stored look, tolerating missing or old values (the old setting was just 'system' | 'light' | 'dark'). */
/** Cassettes that were once the default, saved with looks nobody chose them in. */
const OLD_DEFAULT_CASSETTES: readonly CassetteStyleId[] = ['clear', 'metal'];

export function parseLook(raw: string | null | undefined): Look {
  if (!raw) return DEFAULT_LOOK;
  if (raw === 'dark' || raw === 'light') return { paper: DEFAULT_PAPER, tone: raw, cassette: DEFAULT_CASSETTE };
  try {
    const value = JSON.parse(raw) as Partial<Look>;
    const name = typeof value.paper === 'string' ? (OLD_NAMES[value.paper] ?? value.paper) : undefined;
    return {
      paper: PAPERS.some((p) => p.name === name) ? (name as string) : DEFAULT_PAPER,
      tone: value.tone === 'dark' ? 'dark' : 'light',
      // The default was saved with every look, picked or not (clear before 1.3.3, metal until 1.5.3): unless the person
      // picked a cassette themselves, an old default moves to the new one (ivory).
      cassette: isCassetteStyleId(value.cassette) && (value.cassetteChosen === true || !OLD_DEFAULT_CASSETTES.includes(value.cassette)) ? value.cassette : DEFAULT_CASSETTE,
      ...(value.cassetteChosen === true ? { cassetteChosen: true } : {}),
    };
  } catch {
    return DEFAULT_LOOK;
  }
}

/**
 * Colors for the bottom bar and the action bars: the front edge of a walnut writing table at the foot of the screen (lit
 * oak by day, walnut at night) with ivory keys (dark bakelite at night) set in brass, engraved legends and an amber LED.
 */
export interface NavColors {
  /** The key panels (and the action bars): ivory by day, bakelite at night. */
  strip: string;
  edge: string;
  stitch: string;
  shadow: string;
  /** Legends on the keys. */
  ink: string;
  inkMuted: string;
  /** The lit LED under the page you're on. */
  active: string;
  tape: string;
  tape2: string;
  /** The write button's accent, and a key's face. */
  plus: string;
  rim: string;
  /** The desk: its wood, a darker shade for the grain and front, a lighter one for the lit top edge. */
  wood: string;
  woodDark: string;
  woodLight: string;
  /** Brass bezels and plates. */
  brass: string;
  brassDark: string;
}

const BAKELITE = '#2A2420';
/** The dark ink words are set in on day paper (titles are wine). */
export const ENGRAVED_DAY = '#2A2118';
const ENGRAVED_NIGHT = '#F0E4CC';
/** How much of the paper's deep shade the bakelite keys take at night. */
const NIGHT_KEY_TINT = 0.75;
const LED = '#F0A23C';
const OAK = '#4E2F18';
const WALNUT = '#2C1A0D';
const BRASS = '#C9A04A';
const BRASS_DARK = '#7E5F22';
const BLACK = '#000000';
/** How much brighter than the page a card (and the bar) is by day. */
export const DAY_CARD_LIFT = 0.3;
const WHITE = '#FFFFFF';

/** The desk is the same wood on every paper; the keys take a whisper of the paper's accent. */
export function navColors(paper: Paper, tone: PaperTone): NavColors {
  const day = tone === 'light';
  // By day the keys are a brighter sheet of the chosen paper (the same as the cards), so the bar matches the page.
  const key = day ? mixHex(paper.light, WHITE, DAY_CARD_LIFT) : mixHex(mixHex(BAKELITE, paper.dark, NIGHT_KEY_TINT), WHITE, 0.05);
  const wood = day ? OAK : WALNUT;
  return {
    strip: key,
    edge: day ? withAlpha(BLACK, 0.2) : withAlpha(WHITE, 0.08),
    stitch: day ? withAlpha(BLACK, 0.12) : withAlpha(WHITE, 0.08),
    shadow: withAlpha(BLACK, day ? 0.3 : 0.6),
    ink: day ? ENGRAVED_DAY : ENGRAVED_NIGHT,
    inkMuted: day ? mixHex(ENGRAVED_DAY, key, 0.3) : mixHex(ENGRAVED_NIGHT, BAKELITE, 0.25),
    active: LED,
    tape: paper.dots,
    tape2: paper.accent2,
    // Wine would vanish on the dark night key (contrast 1.2), so by lamplight the button is the paper's strong shade.
    plus: day ? paper.accent2 : paper.tile,
    rim: day ? mixHex(key, WHITE, 0.45) : mixHex(key, WHITE, 0.08),
    wood,
    woodDark: mixHex(wood, BLACK, day ? 0.35 : 0.45),
    woodLight: mixHex(wood, WHITE, day ? 0.3 : 0.15),
    brass: BRASS,
    brassDark: BRASS_DARK,
  };
}

/**
 * The leather the streak card is bound in: the paper's own colour (its dots) turned to the opposite side of the colour
 * wheel and turned to the nearest real leather (cognac, oxblood, navy, forest, teal), at the depth of the cognac that
 * partners the Sky page (Sky → cognac, Butter → navy, Blush → teal, Mint → oxblood…). Lettered in cream and tooled in gold like the diaries; a little deeper by lamplight.
 */
const LEATHER_SATURATION = 0.4;
/** Real leathers: cognac, oxblood, navy, forest green, teal. A complement is turned to the nearest of these hues. */
const LEATHER_HUES = [24, 352, 214, 150, 182];
const LEATHER_LIGHTNESS = 0.28;
/** Greens and yellows look lighter at the same depth: such a leather is taken down until cream reads on it this well. */
const LEATHER_MAX_LUMINANCE = 0.05;

function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, sat, l];
}

function hslToHex(h: number, sat: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(l, 1 - l);
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return `#${[f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(((n >> 16) & 255) / 255) + 0.7152 * lin(((n >> 8) & 255) / 255) + 0.0722 * lin((n & 255) / 255);
}

/** The streak card's leather for a paper: its complement, at a fixed depth. */
export function leatherFor(paper: Paper): string {
  const [h] = hexToHsl(paper.dots);
  const opposite = (h + 180) % 360;
  const gap = (x: number) => Math.min(Math.abs(x - opposite), 360 - Math.abs(x - opposite));
  const hue = LEATHER_HUES.reduce((best, x) => (gap(x) < gap(best) ? x : best));
  let l = LEATHER_LIGHTNESS;
  while (l > 0.12 && luminance(hslToHex(hue, LEATHER_SATURATION, l)) > LEATHER_MAX_LUMINANCE) l -= 0.01;
  return hslToHex(hue, LEATHER_SATURATION, l);
}
const CARD_CREAM = '#F5EAD6';
const CARD_GOLD = '#E2C27C';

export interface CardColors {
  /** The leather. */
  face: string;
  /** Lettering on it, a quieter line, and the gold tooling. */
  ink: string;
  inkMuted: string;
  gilt: string;
}

export function cardColors(paper: Paper, tone: PaperTone): CardColors {
  const leather = leatherFor(paper);
  return {
    face: tone === 'dark' ? mixHex(leather, BLACK, 0.12) : leather,
    ink: CARD_CREAM,
    inkMuted: mixHex(CARD_CREAM, leather, 0.25),
    gilt: CARD_GOLD,
  };
}
