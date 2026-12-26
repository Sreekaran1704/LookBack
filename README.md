<p align="center">
  <img src="assets/icon.png" width="112" alt="The Lettersplus logo: a handwritten l torn out of black writing paper" />
</p>

<h1 align="center">Lettersplus</h1>

<p align="center">
  <b>Seal it today. Open it in a year.</b><br/>
  An Android diary of letters to yourself.
</p>

<p align="center">
  <a href="https://play.google.com/store/apps/details?id=com.yearbook.app"><b>Get it on Google Play</b></a>
  &nbsp;·&nbsp; <a href="https://sreekaran1704.github.io/LookBack/">Website</a>
  &nbsp;·&nbsp; <a href="https://sreekaran1704.github.io/LookBack/privacy/">Privacy policy</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/site/year-night.webp" />
  <img src="docs/site/year-day.webp" alt="Four moments from the year in review: 2026 spelled out in small paper slips, its letters on a calendar, the first letter of the year open above a pile of envelopes, and the year bound as a black hardcover" />
</picture>

<p align="center"><sub>When a year ends, its letters fly into place and are bound. (This year is made up.)</sub></p>

Write a few words, tuck in a photo, or say it out loud. On the same day next year, it comes back to you in its envelope.

Lettersplus used to be called LookBack. If you wrote in it, everything is where you left it.

## What's inside

**A letter from last year.** It arrives sealed, on the same date. Read it, then write back to the person you were.

**Later.** Pick the day a letter opens. Nobody opens it before then, not even you.

**A book for every year.** Each year is a hardcover on a shelf, in front of a window with the real sky, moon and weather outside.

**Your voice.** Record up to a minute on a cassette, or speak and let it write while you talk. Scan a page you wrote by hand, and its words are typed out for you to check.

**Search by meaning.** "A rainy day" finds the letter about getting soaked.

**Glitter.** Every day you write adds a part to this month's charm. It finds its place on your shelf, your diary, your cassette or your character.

**Friends who write back.** Find them by username. Send letters, voices and songs, or a wrapped message that can't be opened until the day you pick.

**Love letters.** Share yours with one person, once you both say yes. Any day can stay yours alone.

**Five papers, day or night.** Pearl, Sky, Blush, Peach and Butter, in daylight or by lamplight.

## Yours, and private

- Your letters stay **on your phone**. No ads, no tracking.
- Reading a scan, writing out your voice and searching by meaning all **run on the phone**. Their models are downloaded; your letters are never uploaded for them.
- **Backup is optional**, to a "Lettersplus" folder in your own Google Drive. The app can only see the files it made there. Without a backup, uninstalling the app deletes your letters.
- What you send a friend is **sealed for their phone alone**. If their phone can't be reached, it waits on the server, still sealed, for a week at most.

The [privacy policy](https://sreekaran1704.github.io/LookBack/privacy/) says exactly what is kept, where, and how to delete it.

## How it's built

Expo SDK 58, React Native 0.88 and TypeScript, with Reanimated and Skia for everything that moves.

- **One take, not screens.** Motion runs on the drawing thread at up to 120 Hz. The year above is one continuous scene that follows your thumb.
- **A true sky.** The sun, moon, bright stars and planets are worked out for your place and time, then light the shelf and the books on it.
- **Phone to phone.** Letters go directly over WebRTC when both phones can meet. Otherwise they wait in a sealed mailbox (X25519, XChaCha20-Poly1305, signed with Ed25519). Supabase only introduces the two phones.
- **Merging, not overwriting.** Backup is a two-way merge, and a deleted letter stays deleted.
- **Rules kept apart from screens.** Dates, letters, chat, backup and light are plain functions in `src/lib/`.

```
src/app/              the screens (expo-router): Home, Flashback, Chatter and You, and what opens from them
src/components/       what they are made of
src/lib/              the rules, as plain functions
src/theme/            papers, colors, type and light
src/data/             letters, photos, voice, Drive backup and sharing, behind small repositories
src/ml/               the models that run on the phone
src/notifications/    which days bring a letter back
src/widget/           the home screen widgets
modules/              small native Android modules: touch, sound, keyboard pictures, notifications, nearby
plugins/, scripts/    build settings; the Blender scenes and scripts behind the cassettes, charms and books
supabase/             the server: tables, functions and checks
```

## Run it yourself

You need Node, the Android SDK, and a phone with USB debugging turned on.

```bash
npm install
```

```bash
npx expo run:android --variant release
```

The diary works without any setup. To turn on Drive backup, friends and chat, copy `.env.example` to `.env` and fill it in:

- **Drive backup:** a Google OAuth *Web application* client id, and an *Android* client in the same project for your package name and signing key.
- **Friends and chat:** a Supabase project URL and its publishable key, never a service-role key. Run `supabase/migrations/` in order and deploy `supabase/functions/`.

`npm run check` runs the type check and lint. The unit tests aren't published here.

## Thanks to

[Open-Meteo](https://open-meteo.com) for the weather, [Noto Emoji](https://github.com/googlefonts/noto-emoji) (CC BY 4.0), and [SymSpell](https://github.com/wolfgarbe/SymSpell)'s word lists (MIT). Lettering: Cormorant Garamond, IM Fell English and Caveat.

## License

[MIT](LICENSE)
