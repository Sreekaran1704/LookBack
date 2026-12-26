/**
 * A person's portrait (the little postage stamp of them on the You and Shared pages): the choices they made in the
 * portrait maker, a short code that carries them to the people they give pages to, and a default for anyone who hasn't
 * made one. Every option is open to everyone; nothing is grouped by gender. Pure module (no React Native imports).
 *
 * The code is `p` + one base-36 digit per part, in PART_KEYS order. Parts are only ever appended (an older code just
 * lacks the newer parts, which read as 0), and options are only ever appended to a part, so a code never changes
 * meaning between app versions.
 */

export const PORTRAIT_OPTIONS = {
  face: ['oval', 'round', 'square', 'long', 'heart', 'diamond', 'strong jaw'],
  build: ['slim', 'medium', 'broad'],
  /** 12 skin tones, very fair to very deep (the colors live with the drawing). */
  skin: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
  eyes: ['round', 'almond', 'monolid', 'hooded', 'wide', 'upturned', 'downturned', 'sleepy'],
  eyeColor: ['dark brown', 'brown', 'hazel', 'green', 'blue', 'grey', 'amber', 'ice blue'],
  lashes: ['none', 'lashes', 'full', 'winged'],
  brows: ['thin', 'straight', 'arched', 'thick', 'soft', 'angled', 'bushy', 'slit'],
  nose: ['small', 'button', 'broad', 'long', 'snub', 'straight', 'rounded', 'aquiline'],
  mouth: ['smile', 'grin', 'neutral', 'smirk', 'laugh', 'soft smile', 'full lips', 'pout', 'toothy', 'tongue out'],
  blush: ['none', 'blush', 'rosy', 'sun-kissed'],
  freckles: ['off', 'on', 'scattered', 'beauty mark', 'vitiligo'],
  hair: [
    'bald', 'buzz', 'crop', 'side part', 'quiff', 'fade', 'mullet', 'bob', 'waves', 'long', 'long curly', 'ponytail',
    'bun', 'top knot', 'afro', 'coils', 'twist-out', 'locs', 'box braids', 'cornrows',
    'pixie', 'curtain bangs', 'straight fringe', 'space buns', 'two braids', 'high pony', 'side braid', 'slick back', 'curly top',
    'undercut', 'shag', 'finger waves', 'puffs', 'low bun',
  ],
  hairColor: ['black', 'dark brown', 'brown', 'chestnut', 'light brown', 'honey', 'blonde', 'auburn', 'grey', 'white', 'pink', 'blue', 'platinum', 'copper', 'burgundy', 'lavender'],
  beard: ['none', 'stubble', 'moustache', 'goatee', 'short beard', 'full beard', 'handlebar', 'long beard', 'soul patch', 'sideburns'],
  cover: ['none', 'hijab', 'turban', 'headwrap', 'kippah', 'beret', 'flat cap', 'beanie', 'cap', 'bucket hat', 'headband', 'bandana', 'sun hat', 'dupatta', 'flower crown'],
  top: [
    'tee', 'hoodie', 'shirt', 'blazer', 'polo', 'turtleneck', 'v-neck', 'tank', 'denim jacket', 'kurta', 'cardigan',
    'striped tee', 'overalls', 'scarf', 'sweater',
    'suit', 'leather jacket', 'varsity', 'trench coat', 'puffer', 'saree', 'sherwani', 'kimono', 'off shoulder',
  ],
  topColor: ['oxblood', 'bottle', 'navy', 'plum', 'tobacco', 'charcoal', 'mustard', 'rose', 'sky', 'cream', 'sage', 'black', 'terracotta', 'emerald', 'lavender', 'white'],
  accessory: ['none', 'glasses', 'round specs', 'pearls', 'earrings', 'stud', 'nose ring', 'bindi', 'flower', 'bow', 'choker', 'headphones', 'clips', 'locket', 'maang tikka', 'nose stud'],
  film: ['Sepia', 'Silver', 'Kodachrome', 'Lamplight'],
  glasses: ['none', 'square', 'round', 'cat-eye', 'aviator', 'sunglasses', 'browline', 'big round', 'rimless', 'hexagon', 'heart shades', 'oval', 'half rim', 'tinted'],
  earrings: ['none', 'studs', 'pearl studs', 'hoops', 'big hoops', 'drops', 'pearl drops', 'jhumkas', 'dangles', 'ear cuff', 'stars', 'hearts', 'tassels', 'climbers'],
  /** What the stamp is printed on. The first is the film's own colour, as before there was a choice. */
  backdrop: ['classic', 'dusk', 'rose garden', 'sky', 'meadow', 'night', 'marigold', 'lilac'],
} as const;

export type PortraitPart = keyof typeof PORTRAIT_OPTIONS;
export type Portrait = Record<PortraitPart, number>;

/** The order parts are written in a code. Append only. */
export const PART_KEYS: readonly PortraitPart[] = [
  'face', 'build', 'skin', 'eyes', 'eyeColor', 'lashes', 'brows', 'nose', 'mouth', 'blush', 'hair', 'hairColor', 'beard',
  'cover', 'top', 'topColor', 'accessory', 'film', 'glasses', 'earrings', 'freckles', 'backdrop',
];

/**
 * Accessory options that became parts of their own (glasses, earrings) and aren't offered as accessories any more. A
 * code that still has one reads as the new part instead (`parsePortrait`).
 */
const MOVED_ACCESSORY: Record<string, { part: 'glasses' | 'earrings'; to: string }> = {
  glasses: { part: 'glasses', to: 'square' },
  'round specs': { part: 'glasses', to: 'round' },
  earrings: { part: 'earrings', to: 'hoops' },
  stud: { part: 'earrings', to: 'studs' },
};

/** The options the maker offers for a part, as indexes into PORTRAIT_OPTIONS (moved accessories left out). */
export function offeredOptions(part: PortraitPart): number[] {
  return PORTRAIT_OPTIONS[part].map((_, i) => i).filter((i) => part !== 'accessory' || !MOVED_ACCESSORY[PORTRAIT_OPTIONS.accessory[i]!]);
}

/**
 * Where a choice's little picture looks: the whole head and shoulders, the face, the eyes and brows, the nose and mouth,
 * the lower face (facial hair), or the top half of the head (hair and coverings).
 */
export type PortraitZoom = 'whole' | 'face' | 'eyes' | 'mouth' | 'chin' | 'head' | 'ears' | 'round';

/**
 * The maker's sections, in the order they're shown, with their headings. Each option is shown as a little picture of
 * your own portrait with just that part changed (`zoom` says where it looks); colours are swatches.
 */
export const PORTRAIT_SECTIONS: readonly { part: PortraitPart; label: string; zoom: PortraitZoom; swatch?: boolean }[] = [
  { part: 'skin', label: 'Skin', zoom: 'whole', swatch: true },
  { part: 'face', label: 'Shape', zoom: 'face' },
  { part: 'nose', label: 'Nose', zoom: 'mouth' },
  { part: 'mouth', label: 'Mouth', zoom: 'mouth' },
  { part: 'freckles', label: 'Marks', zoom: 'face' },
  { part: 'blush', label: 'Blush', zoom: 'face' },
  { part: 'eyes', label: 'Eyes', zoom: 'eyes' },
  { part: 'eyeColor', label: 'Eye colour', zoom: 'eyes', swatch: true },
  { part: 'brows', label: 'Brows', zoom: 'eyes' },
  { part: 'lashes', label: 'Lashes', zoom: 'eyes' },
  { part: 'hair', label: 'Style', zoom: 'whole' },
  { part: 'hairColor', label: 'Hair colour', zoom: 'head', swatch: true },
  { part: 'beard', label: 'Facial hair', zoom: 'chin' },
  { part: 'cover', label: 'Headwear', zoom: 'head' },
  { part: 'build', label: 'Build', zoom: 'whole' },
  { part: 'top', label: 'Top', zoom: 'whole' },
  { part: 'topColor', label: 'Top colour', zoom: 'whole', swatch: true },
  { part: 'glasses', label: 'Glasses', zoom: 'eyes' },
  { part: 'earrings', label: 'Earrings', zoom: 'ears' },
  { part: 'accessory', label: 'Jewelry and more', zoom: 'whole' },
  { part: 'film', label: 'Film', zoom: 'whole' },
  { part: 'backdrop', label: 'Backdrop', zoom: 'whole' },
];

/** The maker's five areas and their parts, one part open at a time; a part's colours come with it (`PORTRAIT_COLOR_OF`). */
export const PORTRAIT_TABS: readonly { label: string; parts: readonly PortraitPart[] }[] = [
  { label: 'Hair', parts: ['hair', 'cover', 'beard'] },
  { label: 'Face', parts: ['face', 'nose', 'mouth', 'blush', 'freckles'] },
  { label: 'Eyes', parts: ['eyes', 'brows', 'lashes'] },
  { label: 'Outfit', parts: ['top', 'build'] },
  { label: 'Extras', parts: ['glasses', 'earrings', 'accessory', 'backdrop', 'film'] },
];

/** The colour that goes with a part, picked beside it. Headwear and tops share theirs, so they always match. */
export const PORTRAIT_COLOR_OF: Partial<Record<PortraitPart, PortraitPart>> = {
  hair: 'hairColor', beard: 'hairColor', cover: 'topColor', face: 'skin', eyes: 'eyeColor', top: 'topColor',
};

/**
 * A passing face the little portrait pulls when you change something: `wow` (round mouth, eyebrows up), `wink`,
 * `joy` (eyes closed in a smile), `blink`. Drawn over the chosen eyes / mouth for a moment, never saved.
 */
export type PortraitExpression = 'wow' | 'wink' | 'joy' | 'blink';

/** Which parts differ between two portraits. */
export function changedParts(a: Portrait, b: Portrait): PortraitPart[] {
  return PART_KEYS.filter((k) => a[k] !== b[k]);
}

/**
 * How the portrait reacts to a change: a new look all at once (Surprise) or new hair / head covering → wow; eyes,
 * lashes, brows → a wink; clothes, accessory, film, skin, face → joy; a new mouth → none (so you see the mouth you
 * picked), anything else → a blink. Null when nothing changed.
 */
export function reactionTo(before: Portrait, after: Portrait): PortraitExpression | null {
  const parts = changedParts(before, after);
  if (parts.length === 0) return null;
  if (parts.length > 2) return 'wow';
  const part = parts[0]!;
  if (part === 'mouth') return null;
  if (part === 'hair' || part === 'hairColor' || part === 'cover') return 'wow';
  if (part === 'eyes' || part === 'eyeColor' || part === 'lashes' || part === 'brows') return 'wink';
  if (part === 'top' || part === 'topColor' || part === 'accessory' || part === 'glasses' || part === 'earrings' || part === 'film' || part === 'backdrop' || part === 'skin' || part === 'face' || part === 'blush') return 'joy';
  return 'blink';
}

/** How many of each there were before more were added: default portraits still draw from these, so a name keeps its face. */
const CLASSIC_COUNT: Partial<Record<PortraitPart, number>> = {
  top: 4, topColor: 6, face: 5, eyes: 4, eyeColor: 6, lashes: 2, brows: 4, nose: 4, mouth: 4, blush: 2, hair: 20, hairColor: 12, beard: 6, cover: 9, accessory: 10,
};

const CODE_PREFIX = 'p';
const RADIX = 36;
const LAUNCH_PARTS = 20;
/** The film a default portrait is shot on (warm colour reads best at list size). */
const DEFAULT_FILM = 2;

export function encodePortrait(p: Portrait): string {
  // The parts added since (freckles, backdrop) are only written once chosen, so everyone else's code stays as it was.
  const digits = PART_KEYS.map((k) => p[k].toString(RADIX)).join('');
  return CODE_PREFIX + digits.slice(0, LAUNCH_PARTS) + digits.slice(LAUNCH_PARTS).replace(/0+$/, '');
}

/** Reads a code (from this phone or another): null when it isn't one, or names an option that doesn't exist. */
export function parsePortrait(code: unknown): Portrait | null {
  if (typeof code !== 'string' || !code.startsWith(CODE_PREFIX)) return null;
  const digits = code.slice(CODE_PREFIX.length);
  if (digits.length === 0 || digits.length > PART_KEYS.length || !/^[0-9a-z]+$/.test(digits)) return null;
  const p = {} as Portrait;
  for (let i = 0; i < PART_KEYS.length; i++) {
    const key = PART_KEYS[i] as PortraitPart;
    const value = i < digits.length ? parseInt(digits[i] as string, RADIX) : 0;
    if (value >= PORTRAIT_OPTIONS[key].length) return null;
    p[key] = value;
  }
  return moveAccessory(p);
}

/** A moved accessory (glasses, earrings) worn as its own part instead. */
function moveAccessory(p: Portrait): Portrait {
  const moved = MOVED_ACCESSORY[PORTRAIT_OPTIONS.accessory[p.accessory]!];
  if (!moved) return p;
  const next = { ...p, accessory: 0 };
  if (next[moved.part] === 0) next[moved.part] = PORTRAIT_OPTIONS[moved.part].indexOf(moved.to as never);
  return next;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A small seeded generator (mulberry32), so a name always makes the same portrait. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A whole portrait from a random source. Every part can be anything; the extras (facial hair, a head covering, an
 * accessory, lashes, blush) are left off more often than not, so a crowd looks like people rather than costumes.
 */
export function randomPortrait(random: () => number = Math.random, classic = false): Portrait {
  // `classic`: drawn exactly as before the newer tops, colours, glasses and earrings, so the face a name gives stays the same.
  const count = (k: PortraitPart) => (classic && CLASSIC_COUNT[k]) || PORTRAIT_OPTIONS[k].length;
  const pick = (k: PortraitPart) => Math.floor(random() * count(k));
  const sometimes = (k: PortraitPart, chance: number) => (random() < chance ? pick(k) : 0);
  const pickFrom = (options: number[]) => options[Math.floor(random() * options.length)] ?? 0;
  const p: Portrait = {
    face: pick('face'),
    build: pick('build'),
    skin: pick('skin'),
    eyes: pick('eyes'),
    eyeColor: pick('eyeColor'),
    lashes: sometimes('lashes', 0.4),
    brows: pick('brows'),
    nose: pick('nose'),
    mouth: pick('mouth'),
    freckles: 0,
    blush: sometimes('blush', 0.4),
    hair: pick('hair'),
    hairColor: pick('hairColor'),
    beard: sometimes('beard', 0.5),
    cover: sometimes('cover', 0.3),
    top: pick('top'),
    topColor: pick('topColor'),
    accessory: classic ? sometimes('accessory', 0.6) : random() < 0.4 ? pickFrom(offeredOptions('accessory')) : 0,
    film: DEFAULT_FILM,
    glasses: classic ? 0 : sometimes('glasses', 0.35),
    earrings: classic ? 0 : sometimes('earrings', 0.35),
    backdrop: classic ? 0 : sometimes('backdrop', 0.6),
  };
  return classic ? moveAccessory(p) : p;
}

/** The portrait someone has until they make their own: always the same one for the same name. */
export function defaultPortrait(name: string): Portrait {
  return randomPortrait(seeded(hash(name.trim().toLowerCase() || 'someone')), true);
}

/** The portrait to draw for someone: theirs if their code reads, otherwise the default for their name. */
export function portraitFor(code: string | null | undefined, name: string): Portrait {
  return parsePortrait(code) ?? defaultPortrait(name);
}

/**
 * The portrait code someone's own phone shows for them: the one they made, or else the face made from their own name.
 * Sent to friends so they see the same face, not one made from whatever name the friend saved them under.
 */
export function shownPortraitCode(code: string | null | undefined, name: string): string | null {
  if (parsePortrait(code)) return code as string;
  return name.trim() ? encodePortrait(defaultPortrait(name)) : null;
}

/** Head coverings that hide the hair (and, for a hijab, the ears and neck). */
export function coversHair(p: Portrait): boolean {
  const cover = PORTRAIT_OPTIONS.cover[p.cover];
  return cover === 'hijab' || cover === 'turban' || cover === 'headwrap';
}

const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
const toHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;

/** Sepia: the colour's lightness laid between a deep brown and a warm cream. */
const SEPIA_DARK = [58, 36, 20];
const SEPIA_LIGHT = [242, 226, 196];
/** Lamplight: everything warmed a little toward lamp gold. */
const LAMP = [201, 164, 92];
const LAMP_MIX = 0.12;

/**
 * How a film stock turns a colour: Sepia and Silver keep only its lightness (brown-toned or grey); Kodachrome keeps the
 * colour; Lamplight warms it toward lamp gold. Applied to every colour in the portrait, so no image filter is needed.
 */
export function filmTone(film: number, hex: string): string {
  const stock = PORTRAIT_OPTIONS.film[film] ?? 'Kodachrome';
  if (!/^#[0-9a-fA-F]{6}$/.test(hex) || stock === 'Kodachrome') return hex;
  const r = channel(hex, 0);
  const g = channel(hex, 1);
  const b = channel(hex, 2);
  const y = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (stock === 'Silver') return toHex(y * 255, y * 255, y * 255);
  if (stock === 'Sepia') {
    const [dr, dg, db] = SEPIA_DARK as [number, number, number];
    const [lr, lg, lb] = SEPIA_LIGHT as [number, number, number];
    return toHex(dr + (lr - dr) * y, dg + (lg - dg) * y, db + (lb - db) * y);
  }
  const [lr, lg, lb] = LAMP as [number, number, number];
  return toHex(r + (lr - r) * LAMP_MIX, g + (lg - g) * LAMP_MIX, b + (lb - b) * LAMP_MIX);
}
