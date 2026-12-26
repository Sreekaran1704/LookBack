/**
 * The cassette the person picks (You → Look): it is every cassette in the app (the recorder, voice letters, the widget). Each one is a modelled object, rendered
 * once from these colors (`scripts/make-cassettes.mjs`: run it after changing one, and give the pictures new names). Pure, tested in __tests__/cassettes.test.ts.
 */
export type CassetteStyleId = 'clear' | 'retro' | 'black' | 'ivory' | 'blue' | 'metal' | 'love';

/**
 * What the shell is made of, which is how it breaks as days go unwritten: clear styrene cracks and shatters like
 * glass; moulded plastic stress-whitens, snaps at a corner, then splits in two; metal scratches, dents, then crumples.
 */
export type CassetteMaterial = 'glass' | 'plastic' | 'metal';

export interface CassetteStyle {
  id: CassetteStyleId;
  material: CassetteMaterial;
  /** Short name under its swatch (≤ 6 letters). */
  name: string;
  /** One line about it, for the picker. */
  note: string;
  /** See-through plastic: the whole reels, the rollers and the back show through the shell. */
  clear: boolean;
  /** The shell's own color (its light and shade are real: `scripts/blender/cassette.py`), and the foot's. */
  shell: string;
  foot: string;
  /** The label's paper, and the ink a title is written in on it. */
  label: string;
  ink: string;
  /** The metal stamped on the label and round the window, and the four screws. */
  foil: string;
  screw: string;
  /** The wax that holds the label down, and the mark pressed in it: the one strong color on a tape. */
  wax: string;
  waxMark: string;
  hub: string;
  /** Behind it, where a cassette stands on a tile. */
  iconBackground: string;
}

export const CASSETTE_STYLES: readonly CassetteStyle[] = [
  {
    id: 'clear', material: 'glass', name: 'Clear', note: 'Crystal, with everything inside to see', clear: true,
    shell: '#D5DDDF', foot: '#C3CDD0', label: '#FBFAF7', ink: '#23262B', foil: '#B9C1C6', screw: '#D9DDE0', wax: '#1B1B20', waxMark: '#D9DDE0', hub: '#F4F4F0', iconBackground: '#0B0B0C',
  },
  {
    id: 'retro', material: 'plastic', name: 'Retro', note: 'Oiled walnut, enamel and brass', clear: false,
    shell: '#5B3520', foot: '#C08E45', label: '#EFDFBF', ink: '#4A1220', foil: '#C9974A', screw: '#D8B673', wax: '#B9691F', waxMark: '#FFE9C6', hub: '#EADBBB', iconBackground: '#EFE2C4',
  },
  {
    id: 'black', material: 'plastic', name: 'Black', note: 'Black lacquer, a gold moon and its dust', clear: false,
    shell: '#17171A', foot: '#141417', label: '#1B1A1D', ink: '#EBC988', foil: '#DDB76C', screw: '#D9B670', wax: '#C49A4C', waxMark: '#2A1A08', hub: '#E6C684', iconBackground: '#1F3D2C',
  },
  {
    id: 'ivory', material: 'plastic', name: 'Ivory', note: 'Bone china, cobalt and gilt', clear: false,
    shell: '#EDE4D3', foot: '#EDE4D3', label: '#F4ECDD', ink: '#1F3F86', foil: '#D8A449', screw: '#CFAE72', wax: '#6E0F2B', waxMark: '#F6D9D2', hub: '#EFE6D4', iconBackground: '#1E2A44',
  },
  {
    id: 'blue', material: 'plastic', name: 'Blue', note: 'Ink blue, with the sea on its label', clear: false,
    shell: '#152C58', foot: '#12264D', label: '#EAF0F5', ink: '#17305A', foil: '#D3DBE3', screw: '#D3D9DF', wax: '#A65F28', waxMark: '#FFE7CC', hub: '#EEF3F7', iconBackground: '#E9EEF4',
  },
  {
    id: 'metal', material: 'metal', name: 'Metal', note: 'Milled titanium, one garnet ring', clear: false,
    shell: '#8B8883', foot: '#8B8883', label: '#6E6B67', ink: '#F3F0EA', foil: '#E8E4DB', screw: '#EDEAE4', wax: '#7A1029', waxMark: '#F7D7D6', hub: '#C9C6C0', iconBackground: '#101012',
  },
];

/**
 * Love letters' own cassette: a rose shell, hearts down its label, a heart in its wax. It stands in for the chosen one while Love view is on (`makeTheme`);
 * it is never picked or stored, so it is not in `CASSETTE_STYLES`.
 */
export const LOVE_CASSETTE: CassetteStyle = {
  id: 'love', material: 'plastic', name: 'Love', note: 'Rose, with hearts on its label', clear: false,
  shell: '#BC7484', foot: '#B26B7B', label: '#FFF6F2', ink: '#7A1F3A', foil: '#E0B09A', screw: '#E6C2B2', wax: '#92183D', waxMark: '#FFE1E2', hub: '#FBE6E8', iconBackground: '#4A1430',
};

/** The same tape on Pearl: mother-of-pearl and garnet, no pink. */
export const LOVE_CASSETTE_PEARL: CassetteStyle = {
  ...LOVE_CASSETTE,
  note: 'Pearl, with hearts on its label',
  shell: '#DDD8D6', foot: '#D4CECC', label: '#FFFDFB', ink: '#5A0F28', foil: '#D2CDCB', screw: '#DEDAD8', wax: '#6B0F2B', waxMark: '#F5E6E4', hub: '#F3EFEC', iconBackground: '#2B2A38',
};

/** The cassette everyone starts with (1.5.4: the ivory one; 1.3.3–1.5.3 metal); anyone can pick another in You → Look. */
export const DEFAULT_CASSETTE: CassetteStyleId = 'ivory';

export function cassetteStyle(id: string | null | undefined): CassetteStyle {
  return CASSETTE_STYLES.find((s) => s.id === id) ?? (CASSETTE_STYLES.find((s) => s.id === DEFAULT_CASSETTE) as CassetteStyle);
}

export function isCassetteStyleId(id: unknown): id is CassetteStyleId {
  return typeof id === 'string' && CASSETTE_STYLES.some((s) => s.id === id);
}
