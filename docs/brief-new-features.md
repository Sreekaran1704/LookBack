# Build brief: six new features for LookBack

You are going to add six features to an existing React Native app called **LookBack**. You have not seen this code
before, so this brief tells you what the app is, how it is built, the rules the code follows, and exactly what to build.
Read all of it before writing code.

**How to work with me:** build one feature at a time, in the order in section 4. For each feature, first list the files
you will add or change and any questions; then give complete file contents (or exact edits with enough surrounding
code to place them). Don't invent APIs: if you need to see a file I haven't given you, ask for it by path. I will run
`npm run check` (typecheck + lint + tests) and try it on an Android phone, then paste back any errors.

---

## 1. What the app is

LookBack is a private daily diary with one small page per day: a few words, a photo, or a voice note (up to a minute).
**A year later, on the same calendar date, the page comes back** as a sealed letter from your past self (on the home
screen, plus a notification). The core idea: you write down what weighed on you today; a year later you see how it
feels now, and you can **write back to your past self** (the reply is saved in sepia under the original).

Other things already in the app:
- **Years**: each year is a diary standing in a wooden cupboard; opening one shows that year's pages.
- **Friends and sharing**: friends add each other by QR code. A page can be *given* to a friend phone-to-phone
  (encrypted). The friend receives it as a "received letter" and it shows in a chat thread with that person.
- **Google Drive backup** (private, two-way merge), an Android home-screen widget, a "What's new" deck after updates.

**Look and feel (important, keep it consistent):** a premium **leather diary**: bottle-green leather (other leather
colors selectable), gold tooling, aged cream ruled pages. Fonts: Cormorant Garamond for gilt titles and buttons, IM Fell
English for dates and quiet notes, Caveat (handwriting) for the person's own words in blue-black ink, replies in sepia.
Voice notes are cassette tapes. Copy is warm, short and personal ("One year ago today", "Nothing came back today").
No gray boxes, no generic Material UI, no system Alerts for questions.

## 2. Tech stack (versions matter)

- Expo SDK 58, React Native 0.88, React 19.3, TypeScript (strict), expo-router (file-based routes in `src/app/`).
- react-native-reanimated 4.7 (use `sharedValue.get()` / `.set()`, not `.value`, because of the React Compiler lint),
  react-native-gesture-handler 3.3, @shopify/react-native-skia 2.14, react-native-svg.
- expo-sqlite, expo-file-system, expo-notifications, expo-sharing, expo-image, expo-audio.
- Tests: Jest (`jest-expo`) in `__tests__/`. `npm run check` = `tsc --noEmit` + `expo lint` + `jest`.
- **Android first** (tested on a OnePlus Nord 5, 120 Hz). It must also stay iOS-compatible.
- Expo changes APIs every SDK. Don't rely on memory for Expo APIs: if unsure, say which SDK 58 doc you're assuming.
- Add packages only with `npx expo install <pkg>`, and only if really needed. Never edit `android/` or `ios/` by hand.

## 3. Rules the code follows

### Architecture
- **Routes** live in `src/app/` (expo-router). Bottom-bar tabs are `src/app/(tabs)/`: `index.tsx` (Home),
  `years.tsx`, `shared.tsx` (Chat), `you.tsx`. Other pages are pushed on the root stack, declared in
  `src/app/_layout.tsx` like:
  `<Stack.Screen name="memory/[id]" options={{ presentation: 'transparentModal', animation: 'slide_from_right' }} />`.
  Never use `animation: 'ios_from_right'` (very slow on Android).
- **All data access goes through `src/data/`** (`entriesRepository`, `settingsRepository`, `sharingRepository`).
  UI code never imports `expo-sqlite` or `expo-file-system`.
- **Pure logic lives in `src/lib/*.ts`** with no React Native imports, and is covered by Jest tests in
  `__tests__/<name>.test.ts`. Every feature below has a pure module; write its tests.
- **Dates:** a day is a local calendar string `'YYYY-MM-DD'` (`LocalDate`). Use the helpers in `src/lib/dates.ts`
  (`toLocalDate`, `parseLocalDate`, `formatLocalDate`, `addDays`, `daysInMonth`, `isLeapYear`, `onThisDay`,
  `matchesOnThisDay`, `yearsBetween`, `shiftYears`, `formatMonthDay`, `formatDisplayDate`, `groupByYear`, `resurfaceDate`).
  **Never** use `toISOString().slice(0, 10)` (that's a UTC date and is wrong near midnight).
- **Database migrations**: `src/data/db.ts` has an array `MIGRATIONS`; index *i* upgrades `PRAGMA user_version` *i* → *i+1*.
  It is currently at **v14**. To change the schema, **append** a new SQL string; never edit an existing one.
- Entries are held in an in-memory store (`src/hooks/useData.ts`): `useAllEntries()`, `useYearEntries(year)`,
  `useEntry(id)`, `useToday()`, `useProfile()`. Screens read from these, so they have data on their first frame.
- Files (photos, voice) are stored **relative to the document directory** (`photos/<uuid>.jpg`, `voices/<uuid>.m4a`)
  and resolved at render time with `resolvePhotoUri()` / `resolveVoiceUri()`.

### The Entry type (`src/data/types.ts`)
```ts
interface Entry {
  id: string;                  // UUID
  localDate: LocalDate;        // 'YYYY-MM-DD', one entry per day
  text: string;
  photoPath: string | null;    // relative path
  createdAt: string; updatedAt: string;   // ISO instants
  objectType: string | null; tapePattern: string | null; sticker: string | null;
  stickerColor: string | null; tapeColor: string | null;
  voicePath: string | null; voiceWave: number[] | null; voiceMs: number | null; voiceTitle?: string | null;
  reply: string | null;        // what you wrote back to your past self
  repliedAt: string | null;
}
```
`entriesRepository` has: `getAll, getById, getByDate, getByYear, count, listDates, saveForDate, writeBack, labelVoice,
insertRaw, remove, listDeleted, recordDeleted, subscribe`.

A page someone gave you (`sharingRepository.letters(): Promise<ReceivedLetter[]>`):
```ts
interface ReceivedLetter {
  id: string; senderId: string; senderName: string; senderPortrait: string | null;
  memoryDate: string;          // the giver's diary date 'YYYY-MM-DD'
  body: string; voiceTitle: string | null; voiceMs: number | null;
  photoPath: string | null; voicePath: string | null;
  receivedAt: string; openedAt: string | null;
}
```
`sharingRepository` also has people (`Person { id, name, portrait, friends, best, … }`) and a `given` table (pages you
gave, with `entry_id`, `person_id`, `memory_date`).

### UI rules
- Every color, spacing, radius, font and motion value comes from the theme: `const theme = useTheme()` (from
  `src/theme`), e.g. `theme.colors.ink`, `theme.colors.gilt`, `theme.spacing.lg`, `theme.year(2025).primary`
  (each year has its own color palette). **No inline hex colors in screens.**
- **Every page has the same skeleton** (`src/components/Screen.tsx`):
  ```tsx
  <View style={{ flex: 1 }}>
    <PaperBackground variant="dots" desk />
    <ScrollView style={{ flex: 1 }} contentContainerStyle={usePageContentStyle({ thumbBar: true })}>
      <PageHeader title="…" subtitle="…" />          {/* optional left/right buttons, count */}
      …content, SectionHeader({ title, detail }) between sections…
      <PageFooter label="…" />
    </ScrollView>
    <ActionBar actions={actions} withNavBar={false} />
  </View>
  ```
  A pushed page's buttons go in the `ActionBar` at the **bottom** (one-handed use), never at the top:
  `BarAction = { key, icon /* Ionicons name */, label /* ≤ 6 letters */, onPress, primary?, tint?, active?, disabled?, accessibilityLabel? }`.
  Example (the memory page): Back · Turn · Reply · Give · Delete.
- Questions use the app's `ConfirmSheet`, never `Alert.alert` (alerts are only for errors).
- Fonts: Android under-measures Caveat. Give handwritten labels the full row width (`flex: 1` + `textAlign`), don't
  shrink-wrap them, or the last letter gets cut off.
- **Performance matters** (the phone runs at 120 Hz, so a frame is 8 ms). Still objects with blurred shadows are wrapped
  in `Raster` (draws them once as a GPU texture). Build heavy content after a pushed page's slide-in finishes
  (`useAfterTransition(fallbackMs)` returns true once it has). Don't render hundreds of SVG objects at once: build what's on screen and more as you scroll.
  Big gradients are `View`s with `backgroundImage: 'linear-gradient(…)'`, not SVG.
- Respect `useReducedMotion()` (fades instead of movement). Animations: Reanimated, ease out on arrival, no bounce.
- Every interactive element needs an `accessibilityLabel`.

### Notifications (`src/notifications/`)
`planner.ts` is pure: `planReminders(entries, { today, now, hour, minute, days })` returns one notification per upcoming
day (30-day rolling window) that has an "on this day" match. `scheduler.ts` schedules them and **only cancels
notifications whose `data.kind === 'memory'`**. Copy style: title `💌 A little letter from 2025`, body
`One year ago today: <first line>`; photo-only → "a photo you saved 📷". Keep at most **one notification per day**.

### Backup (`src/lib/backup.ts`, pure)
Drive backup is one JSON manifest `{ version, exportedAt, entries: BackupEntry[], deleted: Tombstone[] }` plus files.
New fields must be **optional and additive** (older app versions must still read the file; missing = null/[]).

---

## 4. The features, in build order

### Feature 1: More than one year back ("half a year ago" and "your first page")
**Why:** new users wait a full year before anything comes back. Give them something sooner.

**Pure module `src/lib/lookback.ts`:**
```ts
export const FIRST_PAGE_MILESTONES = [7, 30, 100, 200, 300] as const; // days after the first page
export interface LookbackDay<T> {
  years: T[];                                   // existing onThisDay(entries, today), newest first
  halfYear: T | null;                           // the page from 6 months ago, if any
  firstPage: { entry: T; days: number } | null; // today is N days after the very first page, N in milestones
}
export function halfYearAgo(today: LocalDate): LocalDate;
export function lookbackFor<T extends { localDate: LocalDate }>(entries: readonly T[], today: LocalDate): LookbackDay<T>;
```
- `halfYearAgo`: same day number, 6 months earlier. If that month is shorter (today Aug 31 → Feb 31), use the last day
  of that month. On the last day of a month, also match the longer month's extra days so none is skipped (e.g. on
  Feb 28 in a non-leap year, the half-year pages of Aug 28, 29, 30 and 31 should all surface; pick the newest one,
  or return a list if you prefer, but be consistent and test it).
- `firstPage`: only when the person has written at least 2 pages, and never on the same day as a yearly match.
- Tests: month ends, leap years (Feb 29), new year boundary, no entries, a half-year page that is also today.

**UI (Home, `src/app/(tabs)/index.tsx`):** under the existing "From your past self" section, add a smaller card for
the half-year page ("Half a year ago · March 3") and for the first-page milestone ("100 days ago you wrote your first
page"). Tapping opens `/memory/<id>`. Use the same leather/paper language as the existing letters; it should look
smaller and quieter than a yearly letter, which stays the hero. When there's no yearly letter but there is one of
these, show it in place of the "Nothing came back today" note.

**Notifications:** extend `planReminders` so a day with no yearly match but a half-year or milestone match gets one
notification (same `data.kind: 'memory'`, same identifier scheme). Yearly letters win when both match. Copy:
title "💌 A letter from half a year ago" / body "Six months ago today: <first line>"; milestone: title
"💌 100 days since your first page" / body "You wrote: <first line>". Update `__tests__/planner.test.ts`.

### Feature 2: Search
**What:** find a page by a word, by a friend's name, or by a month/year.

**Pure module `src/lib/search.ts`:**
- `normalize(s)`: lowercase, strip accents (`NFD` + remove combining marks), collapse spaces.
- `searchPages(query, { entries, letters, people }) → SearchResult[]`, where a result is either one of your entries
  or a received letter, with `{ kind: 'entry' | 'letter', id, localDate, snippet, ranges: [start, end][] }`
  (`ranges` = where the match is in `snippet`, for highlighting).
- Matches in: entry `text`, `reply`, `voiceTitle`; letter `body`, `voiceTitle`, `senderName`. A query equal to a
  friend's name also returns pages you **gave** that person (from the `given` table; add a repository method if
  needed, e.g. `sharingRepository.givenTo(personId)`).
- Month/year words: "march", "2025", "march 2025" filter by date.
- Several words = all must match (AND). Results newest first. Snippet = ~80 chars around the first match with "…".
- Tests for each of the above, including accents ("café" finds "cafe") and empty query (→ []).
- Entries are already in memory; no database full-text index needed (one page a day = a few thousand rows at most).

**UI:** a new route `src/app/search.tsx` (register it in `_layout.tsx`, `slide_from_right`). Reached from a search
button in the **Years** tab's `PageHeader` (`right` prop). Content: a text field at the top of the page (handwritten
style), results grouped by year with a `SectionHeader` per year, each row = date, a snippet with the match underlined
in gilt, and a small icon for photo / voice / from a friend (with their name). Search as you type (debounce 150 ms).
Empty state: a warm line ("Nothing with that word yet."). ActionBar: Back. Tapping a result opens `/memory/<id>` for
your pages, or the friend's letter (`/letter/<id>`) for received ones.

### Feature 3: Calendar of stamps
**What:** each month as a page of small date stamps; days you wrote are filled in the year's color, empty days are
faint. A quick, satisfying overview of a year.

**Pure module `src/lib/calendar.ts`:**
```ts
export interface CalendarDay { date: LocalDate; day: number; inMonth: boolean; }
export function monthGrid(year: number, month: number, weekStartsOn: 0 | 1): CalendarDay[][]; // weeks × 7
export function yearStats(dates: readonly LocalDate[], year: number): { written: number; longestStreak: number; currentStreak: number };
```
Tests: months starting on each weekday, February in leap / non-leap years, streaks crossing month ends, streak that
includes today.

**UI:** new route `src/app/calendar/[year].tsx`. Reached from a "Calendar" button in the year page's `ActionBar`
(`src/app/year/[year].tsx`) and from a long-press on a year spine in the cupboard (optional). Layout: 12 months
stacked, each with the month name as a `SectionHeader` and its count ("March · 21 pages"). A written day = a small
round postmark/stamp in the year color, with a tiny photo/voice/words mark; today has a gilt ring; future days are
blank. Tap a written day → `/memory/<id>`. The header subtitle shows `written` and `longestStreak`.
Performance: draw stamps as plain `View`s (no SVG, no blur); build months below the screen lazily.

### Feature 4: Letters to your future self (time capsule)
**What:** write a sealed letter that opens on a date you pick ("on my birthday", "in 1 year", "in 5 years", or any date
at least tomorrow). It sits sealed until then; on that day it arrives like the yearly letters and with a notification.

**Data (new migration v15 in `src/data/db.ts`):**
```sql
CREATE TABLE IF NOT EXISTS capsules (
  id TEXT PRIMARY KEY NOT NULL,
  written_on TEXT NOT NULL,     -- LocalDate
  opens_on TEXT NOT NULL,       -- LocalDate
  text TEXT NOT NULL DEFAULT '',
  photo_path TEXT,
  voice_path TEXT, voice_wave TEXT, voice_ms INTEGER,
  opened_at TEXT,               -- ISO instant, set when first read
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_capsules_opens_on ON capsules (opens_on);
```
A capsule is **not** an entry (entries are one per day; capsules can be several per day).
New repository `src/data/capsulesRepository.ts` (same style as `entriesRepository`: interface + SQLite
implementation + `subscribe`): `list()`, `getById`, `create(input)`, `markOpened(id)`, `remove(id)`. Reuse the existing
import helpers (`importPhoto` in `src/data/photoStore.ts`, `importVoice` in `src/data/voiceStore.ts`). Export it from `src/data/index.ts`.
**Sealed means sealed:** no editing after saving, and the UI never shows a sealed capsule's contents before `opens_on`.

**Pure module `src/lib/capsule.ts`:** `isOpen(capsule, today)`, `daysUntil(capsule, today)`,
`opensOnPresets(today, birthday?)` → `[{ label: 'In a year', date }, { label: 'In 5 years', date }, { label: 'On my birthday', date }]`
(use `shiftYears`; Feb 29 rules), `sealedLabel(capsule, today)` → "opens in 214 days" / "opens tomorrow" / "open it".
Tests for all.

**UI:**
- Writing: a new route `src/app/capsule/new.tsx`. The same writing feel as the diary page (words, optional photo or
  voice), then a "When should it open?" step with the presets plus a date picker
  (`@react-native-community/datetimepicker` is already installed), then "Seal it": a wax seal pressed on an envelope,
  short and satisfying. ActionBar: Close · Photo · Voice · Seal.
  Reach it from the You tab (a card "Letters to your future self", which lists sealed capsules with "opens in N days"
  and a "Write one" button).
- Opening: on `opens_on`, Home shows it at the top of "From your past self" as a letter with a wax seal ("A letter you
  sealed on 3 Dec 2026"). Tap to break the seal → `src/app/capsule/[id].tsx` reads it (sets `opened_at`).
  Opened capsules stay readable from the You card.
- Notifications: the capsule's opening day gets the day's notification, **capsule first** (title
  "💌 A letter you sealed in 2026 is open", body: "You wrote this on 3 Dec 2026"; don't show the contents in the
  notification). Add capsules as an input to `planReminders` (a new optional field so old tests still compile).
  The root layout already rebuilds notifications when repositories change; subscribe to `capsulesRepository` too.
- Backup: add optional `capsules: BackupCapsule[]` (+ their photo/voice files, + tombstones for deleted ones) to the
  manifest in `src/lib/backup.ts`, merged like entries (same id → latest `updatedAt` wins). Update
  `__tests__/backup.test.ts`, including "an old manifest without `capsules` still parses".

*Stretch, only after everything else works:* sending a capsule to a friend. It would ride the existing gift protocol
(`src/lib/giftProtocol.ts`) with an `opensOn` field, and the receiver keeps it sealed until then. Ask me for those files
first; older app versions must not open it early, so this needs a design discussion before code.

### Feature 5: Your year, bound (year in review)
**What:** at the end of the year, the year's diary "closes" with a short flip-through of what that year held, and you can
share it as story images.

**Pure module `src/lib/yearReview.ts`:**
```ts
export interface YearReview {
  year: number;
  pages: number; daysInYear: number;
  words: number; photos: number; voices: number; replies: number;
  longestStreak: number;                        // reuse calendar.yearStats
  busiestMonth: { month: number; pages: number } | null;
  firstPage: string | null; lastPage: string | null;   // entry ids
  picks: string[];                              // up to 6 entry ids, spread across the year, stable for a given year
}
export function buildYearReview(entries: readonly Entry[], year: number): YearReview;
export function reviewAvailable(year: number, today: LocalDate): boolean; // from Dec 26 of that year to Jan 31 after
```
`picks` must be **deterministic** (seeded by the year, e.g. a simple hash; no `Math.random`) and prefer pages with
photos/voices, at most one per month. Tests for each number, an empty year, a leap year.

**UI:** route `src/app/review/[year].tsx`, full screen, a deck of ~7 cards you tap/swipe through (like the "What's new"
deck in `src/components/WhatsNewSheet.tsx`; reuse its gesture/animation approach):
1. "2026, bound" cover (the diary in the year color).
2. "You kept 214 pages" (+ "of 365 days").
3. "Your longest run: 23 days in a row".
4. "March was your fullest month".
5–6. Two or three picked pages, drawn the way the memory page draws them.
7. "You wrote back to yourself 12 times", then "See you in 2027".
Each card has a share button: render the card off-screen at 1080×1920 with Skia `makeImageFromView` (the chat already does this in `src/components/Chat.tsx`), save it as a PNG in
the cache, share with `expo-sharing`. Images only (no video in this version).
How people get there: during `reviewAvailable`, Home shows a gilt-edged card "Your 2026 is bound · open it" above the
letters, and the year page (`/year/[year]`) has a "Review" button in its ActionBar for any past year with pages.
Photos in shared images: ask before including them ("Include photos?"), since the diary is private.

### Feature 6: "Same day, both of us"
**What:** when a friend gave you a page from the **same date** as one of yours (same `localDate` / `memoryDate`), show
the two side by side: "On this day, you and Asha both wrote".

**Pure module `src/lib/sameDay.ts`:** `sameDayPairs(entries, letters) → Map<LocalDate, ReceivedLetter[]>` and
`lettersForDate(date, letters)`. Several friends on one date = all of them. Tests.

**UI:**
- Memory page (`src/app/memory/[id].tsx`): under your page, a section "On this day, Asha wrote too" with their page
  (smaller, slightly overlapping, with their portrait seal; the app has `PersonSeal` for portraits). Tap → their letter.
- Home's yearly letters: if a returning memory has a same-day page from a friend, the letter mentions it
  ("…and Asha wrote that day too").
- Optional: in a friend's chat thread (`src/app/person/[id].tsx`), a small "same day" marker on page pairs.
Build their page only after the memory page's slide-in (`useAfterTransition`).

---

## 5. Things every feature must also do
- Append any schema change as a new migration; never edit old ones. If two features need migrations, each gets its own.
- Keep all new pure logic in `src/lib/` with tests in `__tests__/`; no React Native imports there.
- Use theme tokens only; handwriting for the person's own words; warm, short copy; ActionBar at the bottom.
- Work in light **and** lamplight (dark) tone: read colors from `useTheme()`, never assume a background.
- No new heavy dependencies. If you think one is needed, ask first and explain why.
- Add a "What's new" release at the top of `RELEASES` in `src/lib/whatsNew.ts` for version **1.4.0**, one card per
  feature, short and warm. Card pictures are a union type `WhatsNewPicture`; add new picture keys and draw them in
  `src/components/WhatsNewSheet.tsx` (ask for that file).
- Don't touch git, `android/`, `ios/`, the package id (`com.yearbook.app`) or the app scheme (`yearbook`).

## 6. Files to ask me for (I'll paste them as you need them)
`src/lib/dates.ts`, `src/notifications/planner.ts`, `src/notifications/scheduler.ts`, `src/data/db.ts`,
`src/data/entriesRepository.ts`, `src/data/sharingRepository.ts`, `src/data/index.ts`, `src/data/photoStore.ts`,
`src/data/voiceStore.ts`, `src/hooks/useData.ts`, `src/lib/backup.ts`, `src/lib/whatsNew.ts`,
`src/components/Screen.tsx`, `src/components/ConfirmSheet.tsx`, `src/components/WhatsNewSheet.tsx`,
`src/components/scrapbook/MemoryLetters.tsx`, `src/app/_layout.tsx`, `src/app/(tabs)/index.tsx`,
`src/app/(tabs)/years.tsx`, `src/app/(tabs)/you.tsx`, `src/app/year/[year].tsx`, `src/app/memory/[id].tsx`,
`src/theme/tokens.ts`, and the matching tests in `__tests__/` (e.g. `planner.test.ts`, `dates.test.ts`, `backup.test.ts`).

## 7. Definition of done (per feature)
1. `npm run check` passes (typecheck, lint, all tests, including the new ones).
2. It works on the phone in light and dark tone, with no stutter when opening or scrolling the new screens.
3. Existing behavior is unchanged: yearly letters, notifications, backup, sharing all still work.
4. Tell me what you could not verify (you can't run the phone), so I know what to check by hand.

Start with Feature 1. First reply: the list of files you need from me and your plan for `src/lib/lookback.ts`.
