/**
 * "What's inside" and "What's new": the few things worth telling someone, shown once as a little deck of cards. Pure (no React Native imports), tested in
 * __tests__/whatsNew.test.ts. Add a release at the top of RELEASES (its cards alone, or a new `tour` that takes the old one's place: the tours before it are never
 * shown again, so delete them with their pictures). components/WhatsNewPictures.tsx shows each `picture` with the app's own things.
 */

export type WhatsNewPicture = 'names' | 'same-day' | 'recording' | 'capsule' | 'shelf' | 'people' | 'mailbox' | 'papers' | 'keepsake';

export interface WhatsNewCard {
  picture: WhatsNewPicture;
  title: string;
  body: string;
  /** Only for someone who used the app before: it would mean nothing to a new person. */
  returning?: boolean;
}

export interface WhatsNewRelease {
  version: string;
  cards: WhatsNewCard[];
  /** A tour of the whole app (the production launch): shown on its own and in full, never cut to six or mixed. */
  tour?: boolean;
}

/** Newest first. A card says what you can do or what will happen, one thought, and nothing another app could say. The last one leads to today's letter. */
export const RELEASES: WhatsNewRelease[] = [
  // Lettersplus. Anyone who knew the old name sees RenameStory first (lib/rename.ts), then what's inside.
  {
    version: '2.2.0',
    tour: true,
    cards: [
      { picture: 'names', title: 'Same rooms, new names', body: 'Everything you kept is where you left it.', returning: true },
      { picture: 'same-day', title: 'A letter from last year', body: 'Seal a letter today. A year from now, you’ll be the one opening it.' },
      { picture: 'recording', title: 'Write it, snap it, say it', body: 'Speak, and it writes while you talk. Scan a page you wrote by hand, and its words are typed out for you.' },
      { picture: 'capsule', title: 'Or pick the day yourself', body: 'Seal it in Later. Nobody opens it before then, not even you.' },
      { picture: 'shelf', title: 'A book for every year', body: 'They stand in Flashback, before the real sky. Search “a rainy day” to find the one about getting soaked.' },
      { picture: 'people', title: 'Your friends write back', body: 'Find them by @username in Chatter. Hold Send, and your words wait for the day you pick.' },
      { picture: 'mailbox', title: 'Love letters, for just two', body: 'Share your letters with the one you love. Yours goes to them the day you seal it, and theirs waits for you on Home. Begin in You.' },
      { picture: 'papers', title: 'Five papers, day or night', body: 'Pick yours in You → Look. Your home screen icon follows.' },
      { picture: 'keepsake', title: 'A charm made of days', body: 'Every day you write adds a part to this month’s charm. Today’s letter is one of them.' },
    ],
  },
];

/** "1.10.0" > "1.9.2": compares version strings part by part. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

/**
 * The cards to show now. `seen` is the last version whose news was shown (null: never). Someone who hasn't finished the
 * first-run questions has just installed: everything is new to them, so nothing is shown (and `seen` moves on). Someone
 * who used the app before this existed (seen null, onboarded) gets the current release's cards.
 */
export function whatsNewToShow(o: { seen: string | null; current: string; onboarded: boolean; releases?: WhatsNewRelease[] }): WhatsNewCard[] {
  const releases = o.releases ?? RELEASES;
  if (!o.onboarded) return [];
  const upToNow = releases.filter((r) => compareVersions(r.version, o.current) <= 0);
  const tour = latestTour(o.current, releases);
  // Someone new (or from before this existed) gets the tour of the whole app, if there is one.
  if (o.seen === null) return tour ? tour.cards.filter((c) => !c.returning) : upToNow.filter((r) => compareVersions(r.version, o.current) === 0).flatMap((r) => r.cards);
  const seen = o.seen;
  const due = upToNow.filter((r) => compareVersions(r.version, seen) > 0);
  // The tour not seen yet: what came after it, then the whole tour, in full.
  if (tour && compareVersions(tour.version, seen) > 0) {
    return [...due.filter((r) => compareVersions(r.version, tour.version) > 0).flatMap((r) => r.cards), ...tour.cards];
  }
  // Several releases missed: newest first, at most six cards so it stays a glance.
  return due.flatMap((r) => r.cards).slice(0, 6);
}

/** The newest tour of the whole app at or before `current` (shown to new people once they finish the first run). */
export function latestTour(current: string, releases: WhatsNewRelease[] = RELEASES): WhatsNewRelease | null {
  return releases.find((r) => r.tour && compareVersions(r.version, current) <= 0) ?? null;
}

/** Whether these cards include the tour (the deck is then titled "Inside Lettersplus"). */
export function showsTour(cards: readonly WhatsNewCard[], current: string, releases: WhatsNewRelease[] = RELEASES): boolean {
  const tour = latestTour(current, releases);
  return !!tour && tour.cards.some((c) => cards.includes(c));
}
