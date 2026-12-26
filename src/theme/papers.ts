/**
 * Every paper is a world of its own: its page, title ink, accent, leather and metal are chosen together (`roles.ts`, which
 * also says what every color is for). By day the page is a pale sheet of the color; by lamplight a deep shade of it,
 * lettered in a pale one. The metal is only for thin rules, stitching and tooling, never for text on a day page (its
 * contrast there is about 3.5). `dots` is the paper's own muted accent (dot grid, tape, widget glow).
 * Pure module (no React Native imports).
 */
import { inLight, matte } from './light';
import { DEFAULT_CASSETTE, isCassetteStyleId, type CassetteStyleId } from './cassettes';
import { LOVE, rolesFor, dayInks } from './roles';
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
  /** The partner accent next to `dots` (the bar's second tape, the write button by day): the paper's day accent. */
  accent2: string;
  /** Tooling by day (rules, outlines, washes) and the ink titles are lettered in. */
  giltDay: string;
  titleDay: string;
  /** Tooling by lamplight, and the pale shade titles are lettered in. */
  giltNight: string;
  titleNight: string;
}

/** The brand's wine: the logo's ink on the splash and intro. In the app each paper has its own accent. */
export const WINE = '#6A1030';

type Themed = 'titleNight' | 'titleDay' | 'accent2' | 'giltDay' | 'giltNight';

/** The page's shades, joined by the inks and the metal that belong to it (`rolesFor`). */
const paper = (p: Omit<Paper, Themed>): Paper => {
  const r = rolesFor(p.name);
  return { ...p, titleDay: r.titleDay, accent2: r.pop, giltDay: r.metalDay, giltNight: r.metalNight, titleNight: r.title };
};

/**
 * Every paper there is (`PAPER_CHOICES` are the ones offered); Butter first, `paperByName` falls back to it. The names are saved in each person's
 * settings, so they never change; only the labels and colors do.
 */
export const PAPERS: readonly Paper[] = [
  paper({ name: 'ivory', label: 'Butter', tile: '#FFDD8A', light: '#FBF0D2', lightDeep: '#FDE8B5', dark: '#1F1A14', darkDeep: '#15110C', dots: '#B08A35' }),
  paper({ name: 'tobacco', label: 'Peach', tile: '#FFC49A', light: '#FBE5D5', lightDeep: '#FDD8BD', dark: '#26190F', darkDeep: '#1A110A', dots: '#B8703F' }),
  paper({ name: 'oxblood', label: 'Blush', tile: '#FFC2CD', light: '#FBE4E8', lightDeep: '#FDD6DD', dark: '#20171E', darkDeep: '#161015', dots: '#B5566C' }),
  paper({ name: 'plum', label: 'Lilac', tile: '#CFC4FF', light: '#EBE6FA', lightDeep: '#E0D8FC', dark: '#211830', darkDeep: '#160F21', dots: '#8468AE' }),
  paper({ name: 'navy', label: 'Sky', tile: '#B5D6F5', light: '#E0ECF8', lightDeep: '#CFE3F7', dark: '#0D1D30', darkDeep: '#0B1726', dots: '#4A7DB5' }),
  paper({ name: 'bottle', label: 'Mint', tile: '#BFE6D2', light: '#E0F1E7', lightDeep: '#D3EDDF', dark: '#0F2219', darkDeep: '#0A1812', dots: '#4E8A6C' }),
  paper({ name: 'ink', label: 'Pearl', tile: '#D9D5D6', light: '#EFECEC', lightDeep: '#E6E3E3', dark: '#16191E', darkDeep: '#0E1014', dots: '#7C7580' }),
];

/**
 * The papers offered (the five with their own logo), in the user's order (2026-12-24): Pearl, which new people start on, Sky, Blush, Peach, Butter. The others stay in
 * `PAPERS`: someone already on one has it saved, and keeps it until they pick another.
 */
const OFFERED: readonly string[] = ['ink', 'navy', 'oxblood', 'tobacco', 'ivory'];

/** The papers a person can pick, in the picker's order. */
export const PAPER_CHOICES: readonly Paper[] = OFFERED.map((name) => PAPERS.find((p) => p.name === name)!);

/** Looks saved by earlier versions (the pastel papers, and before them the leathers) become the nearest paper. */
const OLD_NAMES: Record<string, string> = {
  cream: 'ivory', peach: 'tobacco', rose: 'oxblood', lemon: 'ivory', mint: 'bottle', sky: 'navy', lavender: 'plum',
  green: 'bottle', chestnut: 'tobacco', black: 'ink',
};

/** What a look saved without a paper means (it always has: people from before never see their page change). */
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

/** What someone new starts on: a paper that is still offered. */
export const FIRST_LOOK: Look = { ...DEFAULT_LOOK, paper: 'ink' };

/**
 * A paper with no hue of its own (Pearl). Pink poured over one doesn't tint it, it replaces it: it takes the page, the cards and the accent
 * at once, and Pearl became Blush (2026-12-24, the user: pink is wrong on Pearl). So it keeps its page, cards, accent and metal in Love
 * view, and only the leather, the wax and the heart say love.
 */
const HUELESS = 12;
export function isHueless(p: Paper): boolean {
  const c = [1, 3, 5].map((i) => parseInt(p.light.slice(i, i + 2), 16));
  return Math.max(...c) - Math.min(...c) < HUELESS;
}

/** The same paper in Love view: blushing by day, with a trace of rose by lamplight (its inks, accent and leather: `loveRoles`). */
export function lovePaper(p: Paper): Paper {
  if (isHueless(p)) return paper({ name: `${LOVE}${p.name}`, label: p.label, tile: p.tile, light: p.light, lightDeep: p.lightDeep, dark: p.dark, darkDeep: p.darkDeep, dots: p.dots });
  const blush = (hex: string) => mixHex(hex, '#F6C3CF', 0.38);
  const dusk = (hex: string) => mixHex(hex, '#3B1A2C', 0.36);
  return paper({
    name: `${LOVE}${p.name}`, label: p.label, tile: blush(p.tile), light: blush(p.light), lightDeep: mixHex(p.lightDeep, '#F3AFC0', 0.42),
    dark: dusk(p.dark), darkDeep: mixHex(p.darkDeep, '#2A101E', 0.36), dots: mixHex(p.dots, '#B02B5B', 0.45),
  });
}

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

/** The dark ink words are set in on day paper (titles have the paper's own deep ink). */
export const ENGRAVED_DAY = '#2A2118';
const LED = '#F0A23C';
const OAK = '#4E2F18';
const WALNUT = '#2C1A0D';
const BRASS = '#C9A04A';
const BRASS_DARK = '#7E5F22';
const BLACK = '#000000';
/** How much brighter than the page a card (and the bar) is by day. */
export const DAY_CARD_LIFT = 0.3;
const WHITE = '#FFFFFF';

/** The underside of a board is also hidden from most of the room's light. */
const UNDER_BOARD = 0.82;

/** The case the year diaries stand in: the theme's own card, lining and metal (`Cupboard`). */
export interface ShelfColors { frame: string; rule: string; lining: string; wallShade: string; wallLit: string; ceiling: string; floor: string; glow: string; shade: string; clear: string; board: string; lit: string; under: string;
  /** What the case is made of where the window lights it (`WindowCase`): by lamplight timber of the paper's own metal, or the lamp would have nothing to light. */
  timber: string; bars: string; /** The window's latch and hinges. */ metal: string }

/**
 * By day a pale case a shade deeper inside than the page, so the dark leather diaries are what you see; by lamplight a lining darker than the
 * page, so they stand out by being lighter than it.
 */
export function shelfColors(paper: Paper, dark: boolean): ShelfColors {
  const { card } = rolesFor(paper.name);
  const frame = dark ? card : mixHex(paper.light, WHITE, DAY_CARD_LIFT);
  const metal = dark ? paper.giltNight : paper.giltDay;
  const ink = dark ? BLACK : paper.titleDay;
  const lining = dark ? mixHex(paper.darkDeep, paper.dark, 0.55) : mixHex(paper.lightDeep, paper.giltDay, 0.14);
  return {
    frame,
    rule: withAlpha(metal, 0.5),
    lining,
    // Its insides, each in the light the lamp gives a surface facing that way (theme/light.ts, `Compartment`).
    wallShade: inLight(lining, matte([1, 0, 0])),
    wallLit: inLight(lining, matte([-1, 0, 0])),
    ceiling: inLight(lining, matte([0, 1, 0]) * UNDER_BOARD),
    // The boards are the case's own lining coming into the light, never brighter than the frame: only the diaries stand out.
    floor: dark ? mixHex(lining, card, 0.7) : mixHex(lining, frame, 0.3),
    glow: withAlpha(dark ? card : WHITE, dark ? 0.55 : 0.2),
    shade: withAlpha(inLight(lining, 0.3), dark ? 0.6 : 0.42),
    clear: withAlpha(inLight(lining, 0.3), 0),
    board: dark ? mixHex(lining, card, 0.95) : mixHex(lining, frame, 0.5),
    lit: withAlpha(WHITE, dark ? 0.07 : 0.4),
    under: withAlpha(ink, dark ? 0.45 : 0.22),
    timber: dark ? mixHex(paper.darkDeep, paper.giltNight, 0.72) : lining,
    metal,
    bars: dark ? mixHex(paper.darkDeep, paper.giltNight, 0.5) : frame,
  };
}

/** The desk is the same wood on every paper; the keys take a whisper of the paper's accent. */
export function navColors(paper: Paper, tone: PaperTone): NavColors {
  const day = tone === 'light';
  const roles = rolesFor(paper.name);
  // By day the keys are a brighter sheet of the chosen paper (the same as the cards), so the bar matches the page.
  const key = day ? mixHex(paper.light, WHITE, DAY_CARD_LIFT) : roles.card;
  const wood = day ? OAK : WALNUT;
  return {
    strip: key,
    edge: day ? withAlpha(BLACK, 0.2) : withAlpha(WHITE, 0.08),
    stitch: day ? withAlpha(BLACK, 0.12) : withAlpha(WHITE, 0.08),
    shadow: withAlpha(BLACK, day ? 0.3 : 0.6),
    ink: day ? dayInks(paper.name).text : roles.text,
    inkMuted: day ? dayInks(paper.name).muted : roles.muted,
    active: LED,
    tape: paper.dots,
    tape2: paper.accent2,
    // The day accent would vanish on the dark night key, so by lamplight it is the paper's pale one.
    plus: day ? paper.accent2 : roles.accent,
    rim: day ? mixHex(key, WHITE, 0.45) : mixHex(key, WHITE, 0.08),
    wood,
    woodDark: mixHex(wood, BLACK, day ? 0.35 : 0.45),
    woodLight: mixHex(wood, WHITE, day ? 0.3 : 0.15),
    brass: BRASS,
    brassDark: BRASS_DARK,
  };
}

const CARD_CREAM = '#F5EAD6';

/** The Stamps card's leather, in the paper's own color (`rolesFor`): a partner color from across the wheel fought the page. */
export interface CardColors {
  /** The leather. */
  face: string;
  /** Lettering on it, a quieter line, and the paper's metal. */
  ink: string;
  inkMuted: string;
  gilt: string;
}

/**
 * This year's diary: its cover and the foil stamped into it. A thing keeps its color after dark (2026-12-24, the user: it looked dull in the window), so it is the
 * paper's deep color by lamplight too, never a night card's grey; only the light on it changes.
 */
export interface DiaryColors { cover: string; foil: string }
export function diaryColors(paper: Paper, tone: PaperTone): DiaryColors {
  const roles = rolesFor(paper.name);
  return { cover: roles.bound ?? roles.stampsDay, foil: (tone === 'dark' && roles.foilNight) || roles.coin };
}

export function cardColors(paper: Paper, tone: PaperTone): CardColors {
  const roles = rolesFor(paper.name);
  const night = tone === 'dark';
  const face = night ? roles.stamps : roles.stampsDay;
  const ink = night ? roles.title : CARD_CREAM;
  return { face, ink, inkMuted: night ? roles.muted : mixHex(CARD_CREAM, face, 0.25), gilt: night ? roles.coinNight : roles.coin };
}
