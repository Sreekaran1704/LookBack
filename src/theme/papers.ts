/**
 * The diary's paper: the color a person chooses, by day and by lamplight. Premium means quiet: by day a pale sheet
 * clearly in the color; by lamplight a deep jewel shade of it (as deep as the navy, never a muddy brown). The
 * color stays on surfaces; lettering is deep ink by day and one antique gold by lamplight (navy keeps its steel blue).
 * `dots` is the paper's own muted accent (dot grid, tape, widget glow), `accent2` a partner color.
 * Pure module (no React Native imports).
 */
import { DEFAULT_CASSETTE, isCassetteStyleId, type CassetteStyleId } from './cassettes';
import { mixHex, withAlpha } from './yearColors';

export type PaperTone = 'light' | 'dark';

export interface Paper {
  name: string;
  label: string;
  /** The page in the light tone, and a slightly deeper shade of it. */
  light: string;
  lightDeep: string;
  /** The same paper in the dark tone. */
  dark: string;
  darkDeep: string;
  /** The dot grid printed on the page (light tone; the dark tone uses pale dots). Also the paper's main accent. */
  dots: string;
  /** A partner accent that sits well next to `dots` on this paper (the bar's second tape). */
  accent2: string;
  /** Tooling by day (rules, outlines, washes) and the deep ink titles are lettered in. */
  giltDay: string;
  titleDay: string;
  /** Tooling by lamplight, and the brighter shade titles are lettered in. */
  giltNight: string;
  titleNight: string;
}

/** One antique gold for every paper but navy, so the diary has a single accent whatever its color. */
const GOLD_DAY = '#9C7A3C';
const GOLD_NIGHT = '#C3A060';
const GOLD_TITLE_NIGHT = '#DCC28E';
const gold = { giltDay: GOLD_DAY, giltNight: GOLD_NIGHT, titleNight: GOLD_TITLE_NIGHT };

export const PAPERS: readonly Paper[] = [
  { name: 'ivory', label: 'Ivory', light: '#F3EBDB', lightDeep: '#E6DCC6', dark: '#1F1A14', darkDeep: '#15110C', dots: '#A88B5C', accent2: '#7A2E2E', titleDay: '#2A2118', ...gold },
  { name: 'tobacco', label: 'Tobacco', light: '#EEDDC8', lightDeep: '#E0CCB2', dark: '#26190F', darkDeep: '#1A110A', dots: '#8E6A48', accent2: '#3F5A4A', titleDay: '#3A2414', ...gold },
  { name: 'oxblood', label: 'Oxblood', light: '#F0DCD9', lightDeep: '#E3C9C5', dark: '#2B1418', darkDeep: '#1D0D10', dots: '#8E4450', accent2: '#A8833F', titleDay: '#4A1A22', ...gold },
  { name: 'ink', label: 'Ink', light: '#E2E5E9', lightDeep: '#D2D6DC', dark: '#16191E', darkDeep: '#0E1014', dots: '#6B717B', accent2: '#A8833F', titleDay: '#1C2026', ...gold },
  { name: 'bottle', label: 'Bottle', light: '#DBE7DA', lightDeep: '#C9D9C7', dark: '#10241B', darkDeep: '#0A1812', dots: '#4E7A62', accent2: '#A8833F', titleDay: '#173326', ...gold },
  // The navy by lamplight is the look everything else is measured against: it keeps its own steel-blue lettering.
  { name: 'navy', label: 'Navy', light: '#D9E4F0', lightDeep: '#C6D5E6', dark: '#122337', darkDeep: '#0B1726', dots: '#3D78B3', accent2: '#C2804A', titleDay: '#16263D', giltDay: '#3D6E9E', giltNight: '#5A8CBE', titleNight: '#8BAED1' },
  { name: 'plum', label: 'Plum', light: '#E5DDEE', lightDeep: '#D5CAE2', dark: '#211830', darkDeep: '#160F21', dots: '#76608F', accent2: '#A8833F', titleDay: '#2E2142', ...gold },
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
const ENGRAVED_DAY = '#2A2118';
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
    plus: paper.accent2,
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
 * partners the navy page (navy → cognac, ivory → navy, oxblood → teal, bottle → oxblood…). Lettered in cream and tooled in gold like the diaries; a little deeper by lamplight.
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
