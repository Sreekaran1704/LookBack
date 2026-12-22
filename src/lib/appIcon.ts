/**
 * The app icon is the logo on the person's paper (You → Look), the same by day and by lamplight. Pure, so it is tested
 * in __tests__/appIcon.test.ts. The names match the alternate icons in app.json (`expo-alternate-app-icons`).
 */
const PAPER_ICONS: Record<string, string> = {
  ivory: 'PaperIvory',
  tobacco: 'PaperTobacco',
  oxblood: 'PaperOxblood',
  plum: 'PaperPlum',
  navy: 'PaperNavy',
  bottle: 'PaperBottle',
  ink: 'PaperInk',
};

/**
 * The cassette icons of 2.1.0 and before (six cassettes, each whole or breaking as days went unwritten). They all show
 * the logo on Butter now. **Never remove one**: on Android each is a launcher alias, and a phone still on a name that an
 * update drops loses LookBack from its home screen (its default alias is switched off).
 */
export const OLD_ICON_NAMES = [
  'ClearDefault', 'Waiting', 'Missed', 'Gone',
  'RetroDefault', 'RetroWaiting', 'RetroMissed', 'RetroGone',
  'BlackDefault', 'BlackWaiting', 'BlackMissed', 'BlackGone',
  'IvoryDefault', 'IvoryWaiting', 'IvoryMissed', 'IvoryGone',
  'BlueDefault', 'BlueWaiting', 'BlueMissed', 'BlueGone',
  'MetalDefault', 'MetalWaiting', 'MetalMissed', 'MetalGone',
] as const;

export const PAPER_ICON_NAMES: readonly string[] = Object.values(PAPER_ICONS);

/** The icon for a paper's id (its saved name); Butter for one this version doesn't know, like `paperByName`. */
export function iconNameFor(paper: string): string {
  return PAPER_ICONS[paper] ?? 'PaperIvory';
}

/**
 * The icon to switch to, or null if the one showing is already right. The main icon (`current` null) and every old name
 * already show Butter, so on Butter they stay: a switch can make a launcher move the icon, so none happens for nothing.
 */
export function iconToSwitchTo(current: string | null, paper: string): string | null {
  const want = iconNameFor(paper);
  const showing = current && PAPER_ICON_NAMES.includes(current) ? current : iconNameFor('ivory');
  return showing === want ? null : want;
}
