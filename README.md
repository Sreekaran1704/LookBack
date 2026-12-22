<p align="center">
  <img src="assets/icon.png" width="128" alt="LookBack's bunny" />
</p>

<h1 align="center">LookBack</h1>

<p align="center">
  <b>One small thing a day. It comes back to you on the same day next year.</b><br/>
  A cosy leather-and-gold diary for Android: a few words, a photo or a voice note each day, and a letter from your past self when the date comes round again.
</p>

---

## What it is

Every day you add one small thing to your diary: a line about your day, a quote, a photo or a short voice note. A year later, on the same date, it comes back as a sealed envelope from your past self, and a little bunny lets you know it's arrived.

### Your diary

- **On this day.** Memories from earlier years arrive as envelopes sealed with wax and gold. Tap one and the flap opens and the memory slides out. Several years make a deck you can swipe through.
- **A real scrapbook.** Each memory becomes a polaroid, a torn note, a ticket stub or a taped photo, held on with washi tape, a clip or a pin, with a sticker. You write straight onto it and choose the sticker, the tape and their colours as you go. Long words on a polaroid go on its back; tap it to turn it over.
- **Voice memories.** Record up to a minute on a little cassette deck. Your voice becomes a polaroid with its waveform on it; tap to listen.
- **Your years on a shelf.** Every year is a diary standing in a wooden cupboard, showing its age. Tap one and it flies off the shelf and opens onto that year's pile of memories; "Tidy up" sorts them by month.
- **Charms and streaks.** Every day you write hangs a charm on that month's little leather diary. Your streak shows on Home as a strip of gold-stamped days, and this month's charms are worn on your portrait.
- **Scan a handwritten page.** It becomes the page's photo, and its words are typed out for you to check, spelling fixed.
- **Your voice, in words.** Turn it on and every voice memory is written out on its polaroid.
- **Find anything.** Search your diary by word, friend or month, or by meaning ("a rainy day" finds the page about getting soaked), see each year as a calendar of stamps, and when the year ends, get it back bound as "Your year".
- **Letters to future you.** Write something now and choose when it opens.
- **Pick your paper and cassette.** Cream, peach, rose, lemon, mint, sky or lavender, by day or by lamplight, and one of six cassettes, which also becomes the app icon.
- **Your portrait.** Make yourself as a frame of film: skin, face, eyes, hair (including afro, coils, locs and braids), head coverings, clothes and film stock. Every option is open to everyone.

### Friends

- **Add friends by username.** Pick your @username once, find a friend by theirs, or scan each other's code. Requests wait in one place, and you're friends once you've both said yes.
- **Couple mode.** With someone special: each day's page goes to them, theirs arrives in an envelope on Home (words, a cassette or a photo peeking out), a couple streak counts the days you both wrote to each other, and you can send a Miss you. The paper gets its own little print and the cassette turns into a love tape. Couple view hides everyone else; ending it deletes what you shared, from your Drive too.
- **Give a page.** It goes straight from your phone to theirs, end-to-end encrypted. If their phone can't be reached, it waits sealed so that only their phone can open it, for a week at most.
- **Chat.** As soon as you're friends: messages, voice messages, songs, reactions, and stickers and GIFs straight from your keyboard. Swipe a message right to reply. Each message says Sent, Delivered or Opened as it happens, and your newest chat is at the top. Save a bit of a chat to today's page as a little snapshot.
- **Send it later, or locked.** Pick a time for a message to go, or send it now wrapped as a gift that can't be opened until then.
- **Alerts that look like your friend.** "Sam sent you a message", with their portrait, even when LookBack is closed (the server never sees the words).
- **Who you were with.** Mention friends on a page and send it to them when you seal it.
- **Block, and delete for good.** Block someone quietly and change your mind within 7 days. Deleted messages, and everything two friends shared once both remove each other, leave your Drive backup at once.

### Around the app

- **Gentle reminders.** One notification on days that have a memory from an earlier year, at the time you choose. Never on other days.
- **A cassette that misses you.** The app icon cracks, dents or snaps (depending on your cassette) the longer today's page stays empty.
- **Home-screen widgets.** Today's page in one tap, and "From your person": the latest page from someone you love.
- **Any screen.** From a narrow cover screen to an open foldable or a tablet, the diary keeps its shape.
- **Private by design.** Scanning, voice to text and search by meaning all run on your phone; nothing you write or say leaves it.
- **Smooth.** Runs at 120 Hz on phones that support it.

## Install (Android)

1. On your phone, open the [latest release](https://github.com/Sreekaran1704/LookBack/releases/latest) and download `LookBack-<version>.apk`.
2. Open it. If Android asks, allow your browser to install unknown apps.
3. Open LookBack. The bunny asks a few things (your name, your portrait, your paper, reminders, backup) and you're set.

Needs Android 7 or newer on a 64-bit (arm64) phone, which is almost every phone from the last several years. New versions install over the old one and keep your memories.

To check the download, compare its SHA-256 with the one in the release notes:

```bash
shasum -a 256 LookBack-1.4.0.apk
```

## Your memories are yours

- Your diary is stored **on your phone**. No ads, no analytics, and nobody but you can read your memories or messages.
- **Backup is optional** and goes to **your own Google Drive**, into a visible "LookBack" folder. The app can only see files it created itself (the `drive.file` permission), nothing else in your Drive. Connect the same account on a new phone to bring everything back, including pages from friends and your chats.
- If you never connect Drive, there is no copy anywhere else, so uninstalling the app deletes your memories.
- **Friends are optional.** To introduce two phones, LookBack runs a small service (Supabase) that keeps your sharing account (your Google email and an id) and a push address for alerts. Pages and messages are sealed on your phone with your friend's phone key before they leave; when a page has to wait for them, the service only holds bytes it can't open, and deletes them once they're picked up. Delete your sharing account from the You page at any time.

Full details are in the [privacy policy](docs/privacy/index.html).

> Google Drive backup and friends are still in Google's testing mode, so for now they only work for accounts that have been added as testers. Everything else works for everyone.

## Build it yourself

Expo SDK 58 · React Native 0.88 · TypeScript · expo-router · expo-sqlite · Reanimated · Skia · react-native-svg · expo-audio · react-native-webrtc · Supabase

```bash
npm install
```

```bash
npm run check
```

That runs the type check, lint and tests. To run it on an Android phone connected over USB (with USB debugging on):

```bash
npx expo run:android --variant release
```

The first build takes about ten minutes; later ones are quick.

Copy `.env.example` to `.env` to switch on the optional parts. Without them the app still works, and it says the feature isn't switched on in this build.

- **Drive backup:** a Google OAuth *Web application* client id, plus an *Android* OAuth client in the same Google Cloud project for the package `com.yearbook.app` and your signing key's SHA-1.
- **Friends and chat:** a Supabase project URL and its publishable key (never a service-role key). Set the project up by running the SQL files in `supabase/migrations/` in order and deploying `supabase/functions/`.

After changing an `EXPO_PUBLIC_*` value, clear Metro's cache (`rm -rf $TMPDIR/metro-*`) so the old value doesn't stay in the bundle.

### Signed release

Release builds are signed with a private key that never goes in the repo. Its path and passwords live in `~/.gradle/gradle.properties` (`LOOKBACK_UPLOAD_STORE_FILE`, `LOOKBACK_UPLOAD_KEY_ALIAS`, `LOOKBACK_UPLOAD_STORE_PASSWORD`, `LOOKBACK_UPLOAD_KEY_PASSWORD`). Raise `version` and `android.versionCode` in `app.json`, then:

```bash
npx expo prebuild --platform android
```

```bash
cd android && ./gradlew assembleRelease -PlookbackRelease=true -PreactNativeArchitectures=arm64-v8a
```

Without those properties the build is signed with the debug key instead.

### Where things are

```
src/app/(tabs)/       Home, Years, Chat and You (the pages the bar swipes between)
src/app/              writing page, a memory, a year's diary, calendar, your year, charms,
                      letters to future you, a friend's chat and profile, portrait maker, first run
src/components/       the bar, sheets, page chrome, chat, the cupboard, search, songs
src/components/scrapbook/   paper, polaroids, notes, tape, stickers, envelopes, diaries, portraits, the bunny
src/data/             SQLite, photos, voice, Google Drive backup and sharing, behind small repositories
src/data/social/      phone keys, the postman (direct WebRTC pages) and the sealed mailbox
src/lib/              pure, tested logic: dates, on-this-day, polaroids, charms, chat, backup merging, encryption
src/notifications/    which days get a reminder, and scheduling them
src/widget/           the home-screen widgets
supabase/             the introduction service: migrations, edge functions, tests
plugins/              config plugins: 120 Hz, release signing
scripts/make-icons.mjs  draws the icons, cassettes, the bunny's poses, the splash and the widget previews
```

The bunny, the icons, the cassettes and the paper textures are all drawn in code; there are no image assets to license.

## License

MIT
