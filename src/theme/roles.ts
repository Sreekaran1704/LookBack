import { WALNUT_DARK } from './keepsake';

/**
 * What each color is for (2026-12-23, the user's rules: 60-30-10, every color has one job, nothing fights for meaning).
 *
 * - The page is about 60% of a screen, cards and the bar about 30%, the accent about 10%.
 * - `accent`: do this, or this is the chosen one. Nothing else is filled with it.
 *   It is always the warm thing: warm colors come forward and cool ones step back, so the button is warmer than its page and
 *   its text, and feels close enough to press.
 * - Metal (brass, copper, rose gold, silver, platinum: each paper's own): thin rules, and the stamps you earned. Never a control.
 * - Red (`warn`): something is wrong, or this deletes. Green (`done`): it worked.
 * - By lamplight depth comes from light: a card is a little lighter than the page and a sheet lighter again, with soft
 *   light text. Shadows, thin borders and bold are swallowed there, so rank is told by light: page, card, sheet in plain
 *   steps, and quiet text, text, title each clearly brighter. Accents are toned down, so nothing glows.
 *
 * Paper itself (letters, notes, photos, envelopes, the diary) is an object, not a surface: it stays pale at night and
 * keeps the dark inks. `__tests__/roles.test.ts` checks that every pair below can be read.
 * Pure module (no React Native imports).
 */
export interface PaperRoles {
  /** By lamplight: a card, and a sheet above it. */
  card: string;
  raised: string;
  accent: string;
  onAccent: string;
  title: string;
  text: string;
  muted: string;
  /** The Stamps card: the paper's own color, deep, by lamplight and by day. */
  stamps: string;
  stampsDay: string;
  /** This year's diary, where the paper's own deep color isn't it, and its foil by lamplight, where the day's metal goes grey. */
  bound?: string;
  foilNight?: string;
  /**
   * By day (2026-12-23, the user: one wine on every paper was the lazy way): `pop` is the accent, a different color from
   * the page, `titleDay` a deep ink of the paper's own family. They also color what is printed and sealed on paper.
   */
  pop: string;
  /** The wax, when it isn't the accent's color (Pearl: onyx buttons, seals still the logo's wine). */
  seal?: string;
  titleDay: string;
  /** The paper's metal: fine rules by day and by lamplight, then the coins and tooling on the Stamps card. */
  metalDay: string;
  metalNight: string;
  coin: string;
  coinNight: string;
  /** A written day's coin on pale paper: a metal from across the wheel, or it sinks into its own page (brass did on Butter). */
  coinDay: string;
}

const ROLES: Record<string, PaperRoles> = {
  // Butter: a French brasserie. Cognac on butter, bottle-green ink and leather, brass.
  ivory: {
    card: '#322D26', raised: '#413C36', accent: '#DEC088', onAccent: '#21170B',
    title: '#EFE3C6', text: '#D7D3C8', muted: '#ADA89E', stamps: '#2F3A22', stampsDay: '#2C3B1F',
    pop: '#683103', titleDay: '#2B3818', metalDay: '#94742F', metalNight: '#B8A17A', coin: '#E6C67E', coinDay: '#4F5B73', coinNight: '#CDB78C',
  },
  // Peach: apricots and claret. Claret on peach, chestnut ink, copper.
  tobacco: {
    card: '#3A2D23', raised: '#493C31', accent: '#EBBB7C', onAccent: '#21170B',
    title: '#F2DDCF', text: '#D9CFC8', muted: '#B3A9A2', stamps: '#472E1E', stampsDay: '#55301F',
    pop: '#740D3F', titleDay: '#5A2512', metalDay: '#A4603A', metalNight: '#C19C83', coin: '#EDB891', coinDay: '#456178', coinNight: '#D8AE92',
  },
  // Blush: a rose garden at dusk. Raspberry on blush, mulberry ink, gold; by lamplight a quiet plum dusk with ivory words, one soft
  // rose to press and champagne coins (all in red and pink, it strained the eyes: red is the hardest hue to look at in the dark).
  oxblood: {
    card: '#342B35', raised: '#463B45', accent: '#DBB4BA', onAccent: '#21170B',
    title: '#F3E8E1', text: '#DDD5D0', muted: '#B1A7A8', stamps: '#41283A', stampsDay: '#54193A',
    pop: '#801546', titleDay: '#4B1433', metalDay: '#A8655B', metalNight: '#B9A287', coin: '#EFBFB0', coinDay: '#80581A', coinNight: '#DCC79F',
  },
  // Lilac: figs. Claret on lilac, violet ink, pewter.
  plum: {
    card: '#352C44', raised: '#433B54', accent: '#EFB0C8', onAccent: '#21170B',
    title: '#E2DEF4', text: '#D1D0DA', muted: '#ACAAB5', stamps: '#3A314A', stampsDay: '#3E2A63',
    pop: '#771851', titleDay: '#33215A', metalDay: '#7D7197', metalNight: '#A9A1BA', coin: '#D8CDEC', coinDay: '#72601C', coinNight: '#C3BAD4',
  },
  // Sky: airmail. A saddle-leather tag on sky, navy ink, silver.
  navy: {
    card: '#203045', raised: '#2F3F54', accent: '#E4BE7A', onAccent: '#21170B',
    title: '#D9E7F5', text: '#CED6DF', muted: '#A4ACB3', stamps: '#2A3D52', stampsDay: '#1A3260',
    pop: '#633002', titleDay: '#152A52', metalDay: '#5B7692', metalNight: '#9AABBC', coin: '#CBDAEA', coinDay: '#80551A', coinNight: '#B5C5D5',
  },
  // Mint: a glasshouse. Tan leather on mint, pine ink, old brass.
  bottle: {
    card: '#22352C', raised: '#31443B', accent: '#E4BE79', onAccent: '#21170B',
    title: '#D4ECE0', text: '#CED9D3', muted: '#A5B0AA', stamps: '#213F30', stampsDay: '#173F33',
    pop: '#582F02', titleDay: '#143629', metalDay: '#837538', metalNight: '#ACA67F', coin: '#DDCF92', coinDay: '#83505C', coinNight: '#C5BC91',
  },
  // Pearl: the inside of a shell. Onyx buttons and ink (2026-12-24, the user's pick: the wine turned pink on it), wine only as wax, platinum; by lamplight champagne.
  ink: {
    card: '#292C31', raised: '#383B40', accent: '#DEBB8B', onAccent: '#21170B',
    title: '#ECE8E8', text: '#DDD8CE', muted: '#ACA69C', stamps: '#2E3137', stampsDay: '#2B2A38', bound: '#242127', foilNight: '#E2C184',
    pop: '#272633', seal: '#71002B', titleDay: '#24242D', metalDay: '#7A7687', metalNight: '#A4A6AE', coin: '#DDD8E6', coinDay: '#7A5C1E', coinNight: '#C6C6CE',
  },
};

/**
 * Love view is a place of its own (2026-12-23, the user), and it is made the way every place in the app is: as a paper. Each paper has a love
 * paper (`lovePaper` in papers.ts), the same sheet blushing, with rose for its accent and leather. Everything that follows the paper then
 * follows into Love view: page, cards, bar, diary, switches, the window's case.
 */
export const LOVE = 'love:';
const PEARL_LEATHER = '#4A0F25';
const PEARL_LEATHER_NIGHT = '#432D35';
/** The love heart's own rose, as the metal of a day's stamp. */
const ROSE_COIN = '#A93B65';
/** The rose all of it is dyed with, by day and by lamplight (only a trace of it on a dark page: red tires the eye there). */
const ROSE = '#B02B5B';
const ROSE_NIGHT = '#3B1A2C';
const ROSE_PALE = '#F0A9BC';
const ROSE_GOLD = '#B0705F';
function loveRoles(r: PaperRoles, name: string): PaperRoles {
  // Pearl has no hue to blush with (`isHueless`): the wine of its own buttons, as leather, and nothing else.
  if (name === 'ink') return { ...r, stamps: PEARL_LEATHER_NIGHT, stampsDay: PEARL_LEATHER, bound: undefined };
  return {
    ...r,
    card: blend(r.card, ROSE_NIGHT, 0.35), raised: blend(r.raised, blend(ROSE_NIGHT, '#FFFFFF', 0.1), 0.35),
    accent: blend(r.accent, ROSE_PALE, 0.65),
    title: blend(r.title, '#F8DFE6', 0.45), text: blend(r.text, '#EBD9DC', 0.4), muted: blend(r.muted, '#BDA9AF', 0.5),
    stamps: blend(r.stamps, ROSE, 0.16), stampsDay: blend(r.stampsDay, ROSE, 0.42),
    pop: blend(r.titleDay, ROSE, 0.62), titleDay: blend(r.titleDay, ROSE, 0.2),
    // Struck in the wax's own rose: gold went olive on a blush page.
    coinDay: ROSE_COIN, coinNight: blend(r.coinNight, '#EFA9C0', 0.45),
    metalDay: blend(r.metalDay, ROSE_GOLD, 0.5), metalNight: blend(r.metalNight, '#C9A297', 0.4),
  };
}

export function rolesFor(paperName: string): PaperRoles {
  if (paperName.startsWith(LOVE)) return loveRoles(rolesFor(paperName.slice(LOVE.length)), paperName.slice(LOVE.length));
  return ROLES[paperName] ?? (ROLES.ivory as PaperRoles);
}

/**
 * Something wrong or a deletion, and something done, with the lettering on it: the same on every paper. Color is a language, so
 * nothing else may look like these: no accent, no metal, not the love heart (rose, `COUPLE_HEART`). By lamplight red is the one
 * strong color, and green is plainly lighter than red, so they differ even to someone who can't tell red from green.
 */
export const STATUS = {
  day: { warn: '#9C2E14', onWarn: '#FFFFFF', done: '#3B6D51', onDone: '#FFFFFF' },
  night: { warn: '#F6927D', onWarn: '#2A1410', done: '#AAE2AB', onDone: '#14231A' },
} as const;

/**
 * The day's reading inks. A grey is never just grey: beside blue a brown one turns orange, beside pink it turns olive
 * (simultaneous contrast). So the ink and the quiet text lean towards the paper's own title ink and read as neutral there.
 */
const blend = (a: string, b: string, t: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
export function dayInks(paperName: string): { text: string; muted: string } {
  const { titleDay } = rolesFor(paperName);
  return { text: blend('#24201D', titleDay, 0.35), muted: blend('#706B68', titleDay, 0.35) };
}

/** A written day's coin: the metal, where the light catches it, its shaded side, its edge and what is stamped in it. */
export interface CoinColors { face: string; light: string; shade: string; edge: string; mark: string }
/**
 * Metal stands out by being unlike what it lies on. On dark leather that is pale metal with a dark number; on pale paper it is
 * a deep metal with a pale number, of a hue the page doesn't have: steel on Butter and Peach, gold on Blush, Lilac and Pearl,
 * copper on Sky, rose bronze on Mint (the paper's own hue, however deep, looked like part of the page).
 */
export function coinColors(paperName: string, dark: boolean): CoinColors {
  const r = rolesFor(paperName);
  if (dark) return { face: r.coinNight, light: blend(r.coinNight, '#FFFFFF', 0.55), shade: blend(r.coinNight, WALNUT_DARK, 0.32), edge: r.coinNight, mark: WALNUT_DARK };
  const face = r.coinDay;
  return { face, light: blend(face, '#FFFFFF', 0.2), shade: blend(face, WALNUT_DARK, 0.4), edge: blend(face, WALNUT_DARK, 0.5), mark: '#FFFFFF' };
}
/**
 * One color as a scale of its own states (2026-12-23): at rest, pressed, chosen, working on it, off. Built from the start, not picked
 * one by one, so each is plainly different and they are still one family. `chosen` is a wash of the paper's ink with the
 * color as its edge (the color itself laid thin went olive on blue); `off` drops the color, since it can't be pressed.
 */
export interface StateScale {
  rest: string; onRest: string;
  pressed: string;
  chosen: string; edge: string;
  working: string;
  off: string; onOff: string;
}
export function stateScale(fill: string, onFill: string, surface: { card: string; ink: string; muted: string }, dark: boolean, edge = fill): StateScale {
  return {
    rest: fill, onRest: onFill,
    // By day it sinks into the page; by lamplight it catches the light, so it can't be taken for one that is working.
    pressed: dark ? blend(fill, '#FFFFFF', 0.42) : blend(fill, '#000000', 0.34),
    chosen: blend(surface.card, surface.ink, STATES.chosenWash), edge,
    working: blend(fill, surface.card, dark ? 0.2 : 0.18),
    off: blend(surface.card, surface.ink, STATES.offFill), onOff: surface.muted,
  };
}

/**
 * A switch that is on. It is a state, not something to press for its own sake, so it doesn't borrow the button's color (2026-12-23, the user: tan
 * shouted from Sky's list): by day the paper's own title ink, by lamplight its own shade, softly lit, with a dark knob. On also shows by the
 * knob's side, never by color alone.
 */
export function switchOn(paperName: string, tile: string, deep: string, light: string, dark: boolean): { track: string; knob: string } {
  const r = rolesFor(paperName);
  return dark ? { track: blend(tile, r.card, 0.34), knob: deep } : { track: r.titleDay, knob: light };
}

/**
 * A main button by lamplight is champagne: the ivory of the words warmed by the paper's own accent (2026-12-24, the user's pick). The accent itself glares over
 * an area, a deep shade of it looks muddy, and a dimmed one dull. Its soft light comes from `theme.lit`; laid on flat it looked like a sticker.
 */
export function nightFill(paperName: string): string {
  const r = rolesFor(paperName);
  return blend(r.text, r.accent, FILL_WARMTH);
}
const FILL_WARMTH = 0.42;

/** How strongly the paper's grain shows on a card: on a dark card the day's strength read as dirt. */
export const grain = (day: number, dark: boolean) => (dark ? Math.min(day, 0.16) : day);

/**
 * The states of a control: pressed dips a little, off stays readable but plainly quiet. A main button that is off loses
 * the accent (its lettering turns to the quiet text) instead of fading: faded, it was dark lettering on a muddy fill.
 * `alarm` is the red wash under red lettering: faint, because a strong one sat too close to its own words.
 */
export const STATES = { pressed: 0.72, off: 0.5, chosenWash: 0.1, press: 0.06, offFill: 0.08, alarm: 0.1 } as const;

/**
 * The two papers of a conversation: theirs is a plain card, yours the same card washed in the page's own ink, enough to tell whose words are whose from across a room.
 * (A wash of the accent turned grey on a blue page, and a fainter one couldn't be seen by lamplight.)
 */
export const bubblePaper = (card: string, ink: string, dark: boolean) => ({ theirs: card, mine: blend(card, ink, dark ? 0.08 : 0.12) });
