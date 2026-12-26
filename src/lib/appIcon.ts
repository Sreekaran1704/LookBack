/**
 * The app icon is the torn-paper logo: on the person's own paper (You → Look) for Butter, Peach, Blush and Sky, and white
 * on black, the main icon, for every other paper. The same by day and by lamplight. Pure, so it is tested in
 * __tests__/appIcon.test.ts. The names match the alternate icons in app.json (`expo-alternate-app-icons`).
 */
const PAPER_ICONS: Record<string, string> = {
  ivory: 'PaperIvory',
  tobacco: 'PaperTobacco',
  oxblood: 'PaperOxblood',
  navy: 'PaperNavy',
};
const BLACK_ICON = 'PaperInk';

/**
 * Icon names nothing switches to any more, all of which a phone may still be on: the cassettes of 2.1.0 and before (six,
 * each whole or breaking as days went unwritten), and the papers and lamplight icons that had their own picture for a
 * while. **Never remove one**: on Android each is a launcher alias, and a phone still on a name that an update drops loses
 * Lettersplus from its home screen (its default alias is switched off).
 */
export const OLD_ICON_NAMES = [
  'ClearDefault', 'Waiting', 'Missed', 'Gone',
  'RetroDefault', 'RetroWaiting', 'RetroMissed', 'RetroGone',
  'BlackDefault', 'BlackWaiting', 'BlackMissed', 'BlackGone',
  'IvoryDefault', 'IvoryWaiting', 'IvoryMissed', 'IvoryGone',
  'BlueDefault', 'BlueWaiting', 'BlueMissed', 'BlueGone',
  'MetalDefault', 'MetalWaiting', 'MetalMissed', 'MetalGone',
  'PaperBottle', 'PaperPlum', 'PaperIvoryNight', 'PaperTobaccoNight', 'PaperOxbloodNight', 'PaperInkNight', 'PaperBottleNight',
  'PaperNavyNight', 'PaperPlumNight',
] as const;

export const PAPER_ICON_NAMES: readonly string[] = [...Object.values(PAPER_ICONS), BLACK_ICON];

/** The icon for a paper's id (its saved name); the black one for a paper without its own. */
export function iconNameFor(paper: string): string {
  return PAPER_ICONS[paper] ?? BLACK_ICON;
}

/** The icon whose picture a name shows: a lamplight name shows its paper's, and the main icon (null) and the rest black. */
export function pictureOf(name: string | null): string {
  const day = name?.replace(/Night$/, '') ?? '';
  return Object.values(PAPER_ICONS).includes(day) ? day : BLACK_ICON;
}

/**
 * The icon to switch to, or null if the one showing already has the right picture, whatever its name: a switch can make a
 * launcher move the icon, so none happens for nothing.
 */
export function iconToSwitchTo(current: string | null, paper: string): string | null {
  const want = iconNameFor(paper);
  return pictureOf(current) === want ? null : want;
}
