/**
 * "What's new": the few things worth telling someone after an update, shown once as a little deck of cards. Pure (no
 * React Native imports), tested in __tests__/whatsNew.test.ts. Add a release at the top of RELEASES; its cards are
 * drawn by components/WhatsNewSheet.tsx, keyed by `picture`.
 */

/** Which drawing a card shows (WhatsNewSheet draws each live from the app's own pieces). */
export type WhatsNewPicture = 'cassettes' | 'recording' | 'mailbox' | 'people' | 'widgets' | 'portrait' | 'lookback' | 'search' | 'calendar' | 'capsule' | 'review' | 'same-day' | 'song' | 'charms' | 'keepsake' | 'scan' | 'voice-words' | 'meaning';

export interface WhatsNewCard {
  picture: WhatsNewPicture;
  title: string;
  body: string;
}

export interface WhatsNewRelease {
  version: string;
  cards: WhatsNewCard[];
  /** A tour of the whole app (the production launch): shown on its own and in full, never cut to six or mixed. */
  tour?: boolean;
}

/** Newest first. */
export const RELEASES: WhatsNewRelease[] = [
  // Still a new app: every release for now opens with the whole tour (the user's call, 2026-12-11; again for 1.7.0,
  // 1.8.0, 1.9.0, 2.0.0 and 2.1.0), with the release's new features woven in.
  {
    version: '2.1.0',
    tour: true,
    cards: [
      { picture: 'same-day', title: 'A letter from last year', body: 'Write a page today. A year from now, it comes back as a sealed letter from you.' },
      { picture: 'recording', title: 'Write it, snap it, say it', body: 'Keep a few words, a photo, or a minute of your voice on tape.' },
      { picture: 'scan', title: 'Scan a handwritten page', body: 'Tap Scan when you write. Your page becomes the photo, and its words are typed out for you to check.' },
      { picture: 'voice-words', title: 'Your voice, in words', body: 'Turn on “Turn voice into text” in You. Each voice memory is written out on its polaroid, all on your phone.' },
      { picture: 'meaning', title: 'Search by meaning', body: 'Find a page by what it was about, even without its exact words. Search “a rainy day” and the page about getting soaked turns up.' },
      { picture: 'portrait', title: 'Find friends by username', body: 'Pick your @username in You. Find a friend by theirs in Chat → Add friend, and answer requests in one place.' },
      { picture: 'mailbox', title: 'Couple mode', body: 'Turn it on in You. Their page arrives in an envelope on Home, a streak counts the days you both write, and your paper gets its own print.' },
      { picture: 'people', title: 'Chat with your friends', body: 'Swipe a message right to reply. Send stickers and GIFs from your keyboard, and see Sent, Delivered and Opened as it happens.' },
      { picture: 'capsule', title: 'Send it later, or locked', body: 'Hold Send to pick a time. Or send it now, wrapped, so it can’t be opened until then.' },
      { picture: 'calendar', title: 'Reminders that know you', body: 'Your write reminder offers to move to when you really write, and nudges a little earlier on days you tend to miss.' },
      { picture: 'keepsake', title: 'A mystery charm each month', body: 'Each day you write adds detail. After every page, see how many days to its next stage. Find it in You → Charms.' },
      { picture: 'lookback', title: 'Feel every page', body: 'Open a diary, turn a card, tear a page out. Each one has its own touch, in time with what you see.' },
      { picture: 'capsule', title: 'Dear future me', body: 'Choose a date and seal your letter. It waits for you until that day.' },
      { picture: 'portrait', title: 'Your own stamp', body: 'Make your portrait, from hair to earrings. Add your birthday, and your stamp counts your friends.' },
      { picture: 'mailbox', title: 'Private, and yours', body: 'Your diary lives on your phone, with a private Drive backup. Deleted messages leave it at once, and you can block anyone.' },
      { picture: 'cassettes', title: 'Day or night', body: 'Pick your paper, Day or Night, and one of six cassettes in You → Look.' },
      { picture: 'widgets', title: 'On your home screen', body: 'Add a widget for today’s memory or the latest page from someone you love.' },
    ],
  },
  {
    version: '2.0.0',
    tour: true,
    cards: [
      { picture: 'same-day', title: 'A letter from last year', body: 'Write a page today. A year from now, it comes back as a sealed letter from you.' },
      { picture: 'recording', title: 'Write it, snap it, say it', body: 'Keep a few words, a photo, or a minute of your voice on tape.' },
      { picture: 'scan', title: 'Scan a handwritten page', body: 'Tap Scan when you write. Your page becomes the photo, and its words are typed out for you to check.' },
      { picture: 'voice-words', title: 'Your voice, in words', body: 'Turn on “Turn voice into text” in You. Each voice memory is written out on its polaroid, all on your phone.' },
      { picture: 'meaning', title: 'Search by meaning', body: 'Find a page by what it was about, even without its exact words. Search “a rainy day” and the page about getting soaked turns up.' },
      { picture: 'people', title: 'Chat with your friends', body: 'Swipe a message right to reply. Send stickers and GIFs from your keyboard, and see Sent, Delivered and Opened as it happens.' },
      { picture: 'capsule', title: 'Send it later, or locked', body: 'Hold Send to pick a time. Or send it now, wrapped, so it can’t be opened until then.' },
      { picture: 'calendar', title: 'Reminders that know you', body: 'Your write reminder offers to move to when you really write, and nudges a little earlier on days you tend to miss.' },
      { picture: 'keepsake', title: 'A mystery charm each month', body: 'Each day you write adds detail. After every page, see how many days to its next stage. Find it in You → Charms.' },
      { picture: 'lookback', title: 'Feel every page', body: 'Open a diary, turn a card, tear a page out. Each one has its own touch, in time with what you see.' },
      { picture: 'capsule', title: 'Dear future me', body: 'Choose a date and seal your letter. It waits for you until that day.' },

      { picture: 'portrait', title: 'Your own stamp', body: 'Make your portrait, from hair to earrings. Add your birthday, and your stamp counts your friends.' },
      { picture: 'mailbox', title: 'Private, and yours', body: 'Your diary lives on your phone. A private backup in Google Drive, birthday included, brings it to a new one.' },
      { picture: 'cassettes', title: 'Day or night', body: 'Pick your paper, Day or Night, and one of six cassettes in You → Look.' },
      { picture: 'widgets', title: 'On your home screen', body: 'Add a widget for today’s memory or the latest page from someone you love.' },
    ],
  },
  {
    version: '1.9.0',
    tour: true,
    cards: [
      { picture: 'same-day', title: 'A letter from last year', body: 'Write a page today. A year from now, it comes back as a sealed letter from you.' },
      { picture: 'recording', title: 'Write it, snap it, say it', body: 'Keep a few words, a photo, or a minute of your voice on tape.' },
      { picture: 'calendar', title: 'Reminders that know you', body: 'Your write reminder offers to move to when you really write, and nudges a little earlier on days you tend to miss.' },
      { picture: 'keepsake', title: 'A mystery charm each month', body: 'Each day you write adds detail. After every page, see how many days to its next stage. Find it in You → Charms.' },
      { picture: 'lookback', title: 'Feel every page', body: 'Open a diary, turn a card, tear a page out. Each one has its own touch, in time with what you see.' },
      { picture: 'capsule', title: 'Dear future me', body: 'Choose a date and seal your letter. It waits for you until that day.' },
      { picture: 'people', title: 'A page for a friend', body: 'Scan a friend’s code to share a page. Send voice notes, reactions and songs in chat, and search your friends right there.' },
      { picture: 'portrait', title: 'Your own stamp', body: 'Make your portrait, from hair to earrings. Add your birthday, and your stamp counts your friends.' },
      { picture: 'mailbox', title: 'Private, and yours', body: 'Your diary lives on your phone. A private backup in Google Drive, birthday included, brings it to a new one.' },
      { picture: 'cassettes', title: 'Day or night', body: 'Pick your paper, Day or Night, and one of six cassettes in You → Look.' },
      { picture: 'widgets', title: 'On your home screen', body: 'Add a widget for today’s memory or the latest page from someone you love.' },
      { picture: 'search', title: 'Find any moment', body: 'Find a page by word, friend or month. Or turn through a whole year, one page at a time.' },
    ],
  },
  {
    version: '1.8.0',
    tour: true,
    cards: [
      { picture: 'same-day', title: 'A letter from last year', body: 'Write a page today. A year from now, it comes back as a sealed letter from you.' },
      { picture: 'recording', title: 'Write it, snap it, say it', body: 'Keep a few words, a photo, or a minute of your voice on tape.' },
      { picture: 'keepsake', title: 'A mystery charm each month', body: 'Each day you write adds detail. After every page, see how many days to its next stage. Find it in You → Charms.' },
      { picture: 'lookback', title: 'Feel every page', body: 'Open a diary, turn a card, tear a page out. Each one has its own touch, in time with what you see.' },
      { picture: 'calendar', title: 'Your days in gold', body: 'Every day you write earns a gold stamp. See your streaks on the calendar.' },
      { picture: 'capsule', title: 'Dear future me', body: 'Choose a date and seal your letter. It waits for you until that day.' },
      { picture: 'people', title: 'A page for a friend', body: 'Scan a friend’s code to share a page. Send voice notes, reactions and songs in chat, and search your friends right there.' },
      { picture: 'portrait', title: 'Your own stamp', body: 'Make your portrait, from hair to earrings. Add your birthday, and your stamp counts your friends.' },
      { picture: 'mailbox', title: 'Private, and yours', body: 'Your diary lives on your phone. A private backup in Google Drive, birthday included, brings it to a new one.' },
      { picture: 'cassettes', title: 'Day or night', body: 'Pick your paper, Day or Night, and one of six cassettes in You → Look.' },
      { picture: 'widgets', title: 'On your home screen', body: 'Add a widget for today’s memory or the latest page from someone you love.' },
      { picture: 'search', title: 'Find any moment', body: 'Find a page by word, friend or month. Or turn through a whole year, one page at a time.' },
    ],
  },
  {
    version: '1.7.0',
    tour: true,
    cards: [
      { picture: 'same-day', title: 'A letter from last year', body: 'Write a page today. A year from now, it comes back as a sealed letter from you.' },
      { picture: 'recording', title: 'Write it, snap it, say it', body: 'Keep a few words, a photo, or a minute of your voice on tape.' },
      { picture: 'keepsake', title: 'A mystery charm each month', body: 'Your first page reveals a charm. Each day you write adds detail. Find it in You → Charms and try it on anytime.' },
      { picture: 'calendar', title: 'Your days in gold', body: 'Every day you write earns a gold stamp. See your streaks on the calendar.' },
      { picture: 'capsule', title: 'Dear future me', body: 'Choose a date and seal your letter. It waits for you until that day.' },
      { picture: 'people', title: 'A page for a friend', body: 'Scan a friend’s code to share a page. Send voice notes, reactions and songs in chat, and search your friends right there.' },
      { picture: 'portrait', title: 'Your own stamp', body: 'Make your portrait, from hair to earrings. Add your birthday, and your stamp counts your friends.' },
      { picture: 'mailbox', title: 'Private, and yours', body: 'Your diary lives on your phone. A private backup in Google Drive, birthday included, brings it to a new one.' },
      { picture: 'cassettes', title: 'Day or night', body: 'Pick your paper, Day or Night, and one of six cassettes in You → Look. Switching is quick and smooth now.' },
      { picture: 'widgets', title: 'On your home screen', body: 'Add a widget for today’s memory or the latest page from someone you love.' },
      { picture: 'search', title: 'Find any moment', body: 'Find a page by word, friend or month. Or turn through a whole year, one page at a time.' },
    ],
  },
  {
    version: '1.6.1',
    tour: true,
    cards: [
      { picture: 'same-day', title: 'A letter from last year', body: 'Write a page today. A year from now, it comes back as a sealed letter from you.' },
      { picture: 'recording', title: 'Write it, snap it, say it', body: 'Keep a few words, a photo, or a minute of your voice on tape.' },
      { picture: 'keepsake', title: 'A mystery charm each month', body: 'Your first page reveals a charm. Each day you write adds detail. Find it in You → Charms and try it on anytime.' },
      { picture: 'calendar', title: 'Your days in gold', body: 'Every day you write earns a gold stamp. See your streaks on the calendar.' },
      { picture: 'capsule', title: 'Dear future me', body: 'Choose a date and seal your letter. It waits for you until that day.' },
      { picture: 'people', title: 'A page for a friend', body: 'Scan a friend’s code to share a page. Send voice notes, reactions and songs in chat.' },
      { picture: 'portrait', title: 'Your little portrait', body: 'Choose everything from your hair to your earrings. Your portrait travels with every page you share.' },
      { picture: 'mailbox', title: 'Private, and yours', body: 'Your diary lives on your phone. A private backup in Google Drive lets you bring it to a new one.' },
      { picture: 'cassettes', title: 'Pick your tape', body: 'Choose one of six cassettes in You → Look. Your app icon changes when today’s page is empty.' },
      { picture: 'widgets', title: 'On your home screen', body: 'Add a widget for today’s memory or the latest page from someone you love.' },
      { picture: 'search', title: 'Find any moment', body: 'Find a page by word, friend or month. Or turn through a whole year, one page at a time.' },
    ],
  },
  {
    version: '1.5.3',
    tour: true,
    cards: [
      { picture: 'same-day', title: 'A letter from last year', body: 'Write one small page a day. On the same day next year it comes back to you as a sealed letter from your past self.' },
      { picture: 'recording', title: 'Write it, snap it, say it', body: 'Keep a few words, a photo that turns into a polaroid, or up to a minute of your voice on tape.' },
      { picture: 'keepsake', title: 'A mystery charm each month', body: 'Your first page reveals a charm. Each day you write adds detail. Find it in You → Charms and try it on anytime.' },
      { picture: 'calendar', title: 'Your days in gold', body: 'Every day you wrote, gold-stamped on a calendar, with runs chained together. Your years stand in a cupboard, one diary each.' },
      { picture: 'capsule', title: 'Dear future me', body: 'Write a letter, pick a day, and seal it. It waits quietly until the day you chose.' },
      { picture: 'people', title: 'Friends, pages and chat', body: 'Scan a friend\u2019s code, give them a page straight from your phone to theirs, and chat with voice notes, reactions and songs.' },
      { picture: 'portrait', title: 'Make yourself', body: 'Draw a little portrait of you, from hair to earrings. It goes with every page you give, and it\u2019s kept safe in your Drive.' },
      { picture: 'mailbox', title: 'Private, and yours', body: 'Your diary lives on your phone and in a private folder in your own Google Drive. A new phone gets everything back.' },
      { picture: 'cassettes', title: 'Pick your tape', body: 'Six cassettes in You \u2192 Look. Yours is the app icon, and it changes through the day when today\u2019s page is still empty.' },
      { picture: 'widgets', title: 'Widgets, newly made', body: 'Today and From your person, in your diary\u2019s leather and paper: today\u2019s photo, words or tape at a glance, and the latest page from someone you love.' },
      { picture: 'search', title: 'Find any moment', body: 'Search your diary for a word, a friend or a month, and turn through a whole year of pages, bound.' },
    ],
  },
  {
    version: '1.5.1',
    cards: [
      { picture: 'cassettes', title: 'Finer tapes', body: 'Every cassette is made with more care: wound tape, real hubs, tiny screws, and its words engraved into the shell. Your app icon too.' },
      { picture: 'lookback', title: 'A new way in', body: 'Opening the app, the tape winds on and draws out onto today\u2019s page. Home now scrolls straight up and down, too.' },
    ],
  },
  {
    version: '1.5.0',
    cards: [
      { picture: 'keepsake', title: 'A mystery charm each month', body: 'Your first page reveals a charm. Each day you write adds detail. Find it in You → Charms and try it on anytime.' },
      { picture: 'people', title: 'Memories, with a snap', body: 'In a chat, tap Memories: your words drift away like dust and the pages you\u2019ve shared fall into place.' },
      { picture: 'portrait', title: 'Dress your portrait', body: 'Every choice is now a little picture of you. New glasses, earrings and tops, from cat-eyes to jhumkas.' },
      { picture: 'calendar', title: 'A calendar bound in gold', body: 'Every day you wrote, gold-stamped, with runs chained together. Tap a month to fold it away.' },
      { picture: 'lookback', title: 'Swipe back', body: 'Swipe right on any page to step back, the way chats do. Opening a diary is slower now, so you can watch it.' },
    ],
  },
  {
    version: '1.4.0',
    cards: [
      { picture: 'charms', title: 'A mystery charm each month', body: 'Your first page reveals a charm. Each day you write adds detail. Find it in You → Charms and try it on anytime.' },
      { picture: 'lookback', title: 'A little sooner', body: 'A page can come back after six months. And every so often, your very first page comes back to say hello.' },
      { picture: 'search', title: 'Find that little moment', body: 'Search your diary for a word, a friend, or a month. Even the labels on your tapes can lead you back.' },
      { picture: 'capsule', title: 'Dear future me', body: 'Write a letter, pick a day, and seal it. It waits quietly until the day you chose.' },
      { picture: 'review', title: 'Your year, bound', body: 'Turn through a year of pages, runs, and little moments. Share a card if you like.' },
      { picture: 'song', title: 'Send a song', body: 'In a chat, search any song, choose 5 to 30 seconds that say it, add a line, and send. It plays right in their chat.' },
    ],
  },
  {
    version: '1.3.3',
    cards: [
      { picture: 'people', title: 'Friends, and a chat', body: 'Scan each other\'s code to be friends. Once a page has passed between you, chat, send voice notes, react ❤️ and save bits to your memory.' },
      { picture: 'mailbox', title: 'Kept in your own Drive', body: 'Pages you give and get back up to your own Google Drive. A sealed page waits on our server a week at most, and only until they have it.' },
      { picture: 'cassettes', title: 'Metal, the new tape', body: 'The metal cassette is the new default. Fancy another? Pick yours in You → Look.' },
      { picture: 'portrait', title: 'A portrait that reacts', body: 'Making your portrait is shorter now, in four tabs. Scroll down and the little you hops out to watch, pulling a face at each change.' },
    ],
  },
  {
    version: '1.3.2',
    cards: [
      { picture: 'cassettes', title: 'Pick your cassette', body: 'Six tapes to choose from in You → Look. Yours becomes the app icon and every tape in your diary.' },
      { picture: 'recording', title: 'Recording, on tape', body: 'Your voice now records like a real deck: reels turning, the REC lamp on, your waveform underneath.' },
      { picture: 'mailbox', title: 'Pages that find them anywhere', body: "Give a page to someone far away, even when their phone is off. It waits sealed for them, and only their phone can open it." },
      { picture: 'people', title: 'Shared, person by person', body: 'Everything someone gave you now sits together. Tap a person to read all their pages.' },
      { picture: 'widgets', title: 'Two new widgets', body: "Today shows what you kept (a photo, your words or a tape), and From your person shows the latest page from someone you love." },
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
  if (o.seen === null) return tour ? tour.cards : upToNow.filter((r) => compareVersions(r.version, o.current) === 0).flatMap((r) => r.cards);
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

/** Whether these cards include the tour (the deck is then titled "Inside LookBack"). */
export function showsTour(cards: readonly WhatsNewCard[], current: string, releases: WhatsNewRelease[] = RELEASES): boolean {
  const tour = latestTour(current, releases);
  return !!tour && tour.cards.some((c) => cards.includes(c));
}
