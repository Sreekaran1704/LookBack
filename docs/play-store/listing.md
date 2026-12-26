# Lettersplus — Google Play listing

Copy each block into Play Console → Grow → Store presence → Main store listing. Character limits are Play's.

## App name (max 30)

```
Lettersplus
```
(11 characters)

## Short description (max 80)

```
Seal one small letter a day. A year from now, you’ll be the one opening it.
```
(75 characters)

## Full description (max 4000)

```
Lettersplus is a diary of letters to yourself. Seal one today, and it comes back to you on the same day next year.

(Lettersplus used to be called LookBack. If you wrote in it, everything is where you left it.)

ONE SMALL LETTER A DAY
A sentence, a photo or a minute of your voice is enough. Speak, and it writes while you talk. Scan a page you wrote by hand, and its words are typed out for you.

A LETTER FROM LAST YEAR
On the same date a year later, your letter arrives in its envelope. Read it, then write back to the person you were.

OR PICK THE DAY YOURSELF
Seal a letter in Later and choose when it opens. Nobody opens it before then, not even you.

A BOOK FOR EVERY YEAR
Each year is a hardcover diary on a shelf, in front of a window with the real sky and weather outside. Search “a rainy day” to find the one about getting soaked. When the year ends, watch its letters fly into place and be bound.

CHARMS MADE OF DAYS
Every day you write adds a part to this month’s charm, and it finds its place on your shelf, your diary or your character.

FRIENDS WHO WRITE BACK
Find your friends by username. Give them one of your letters, send your voice or a song, or wrap a message that can’t be opened until the day you pick.

LOVE LETTERS, FOR JUST TWO
Share your letters with the one you love: yours goes to them the day you seal it, and theirs waits for you. Nothing is shared until you both say yes, and any day can stay yours alone.

FIVE PAPERS, DAY OR NIGHT
Butter, Peach, Blush, Sky or Pearl, in daylight or by lamplight. Your home screen icon follows.

YOURS, AND PRIVATE
Your letters stay on your phone. No ads, no tracking. If you like, back them up to a “Lettersplus” folder in your own Google Drive; the app can only see the files it made there. What you send a friend is sealed so that only their phone can open it. If their phone is off, it waits for them, still sealed, for a week at most.

Lettersplus is made by one person. Write today’s letter, and next year it will find you.
```
(1998 characters)

## Release notes for this version ("What's new", max 500)

```
LookBack is now Lettersplus. Everything you wrote is where you left it.

• A new look on five papers, by day or lamplight.
• Seal a letter in Later and pick the day it opens.
• Speak, and it writes while you talk.
• Your years stand in Flashback, in front of the real sky.
• Answer friends right from Chatter.
• Love letters: share your letters with one person.
• A charm that grows with every day you write.
```
(408 characters)

## Category and contact

- App or game: **App**
- Category: **Lifestyle**
- Tags (pick up to 5 that Play offers): Journal, Diary, Memories, Photo, Personal
- Contact email: **your developer email** (required, shown publicly)
- Website: https://github.com/Sreekaran1704/LookBack
- Privacy policy: https://sreekaran1704.github.io/LookBack/privacy/

---

# App content answers (Policy → App content)

## Privacy policy
https://sreekaran1704.github.io/LookBack/privacy/

## Ads
**No**, the app does not contain ads.

## App access
**All functionality is available without special access** (the diary needs no login; Google sign-in is only for the optional Drive backup and
friends). If Play asks how to test friends, give it a test account.

## Content rating (IARC questionnaire)
- Category: **Reference, News, or Educational**? No — choose **"All Other App Types"**.
- Violence, sexuality, language, controlled substances, gambling: **No** to all.
- Does the app let users interact or exchange content with other users? **Yes** (letters and chat between friends).
  Follow-ups: shared content isn't the main content, no public nudity/violence, **people can block and report: Yes** (since 2.2.0's
  answers: earlier ones said no), interactions **can be limited to invited friends: Yes**.
- Does the app share the user's current physical location with other users? **No.**
- Does the app allow users to purchase digital goods? **No.**
- Result (submitted 23 Nov): **Everyone / PEGI 3 / USK all ages / 3+**, interactive element **Users Interact**.

## Target audience
- Age groups: **18 and over** (simplest; you may add 13–17). Do **not** pick under-13 groups: that brings the Families policy.
- Appeal to children: **No**.

## News app
**No.**

## Health apps / Financial features / Government app
**None / No.**

## Data safety

Answer "Does your app collect or share any of the required user data types?" → **Yes**.

- Is all of the user data collected by your app encrypted in transit? **Yes** (HTTPS / TLS everywhere).
- Do you provide a way for users to request that their data is deleted? **Yes**.
- **Account creation**: users can create an account (the sharing account, via Google sign-in). **Delete account URL**:
  `https://sreekaran1704.github.io/LookBack/privacy/#delete` (in-app: You → Settings → Backup and sign-in → Delete my sharing account).

Data types — mark only these as **Collected** (none as **Shared**):

| Data type | Collected | Shared | Processed ephemerally | Required or optional | Purpose |
|---|---|---|---|---|---|
| Personal info → **Email address** | Yes | No | No | **Optional** (only when you connect Google) | App functionality, Account management |
| Personal info → **User IDs** (the sharing account id) | Yes | No | No | **Optional** | App functionality, Account management |
| Personal info → **Name** | Yes | No | No | **Optional** (once you pick a username or add a friend) | App functionality |
| Personal info → **Other info** (username, character) | Yes | No | No | **Optional** (once you pick a username) | App functionality |
| Messages → **Other in-app messages** | Yes | No | No | **Optional** (only the words of a message someone reports) | App functionality, Fraud prevention, security and compliance |
| Location → **Approximate location** | Yes | see below | Yes | **Optional** (only with “Sky from where I am”) | App functionality |
| Device or other IDs (the push address for alerts) | Yes | No | No | **Optional** | App functionality |
| Photos and videos → **Photos** | Yes | No | No | **Optional** (only with Drive backup) | App functionality (backup) |
| Audio → **Voice or sound recordings** | Yes | No | No | **Optional** (only with Drive backup) | App functionality (backup) |
| App activity → **Other user-generated content** (the written memories) | Yes | No | No | **Optional** (only with Drive backup) | App functionality (backup) |

Why these answers:
- Letters and messages to a friend go **phone to phone, or wait sealed for up to a week, end-to-end encrypted**; the developer can't read them, so they are not
  "collected" (Play's exemption for end-to-end encrypted data), and a transfer the user starts to another user is not
  "sharing".
- The short connection notes (name, a page's date, network addresses) pass through the sharing service and are
  deleted within minutes: that's covered by Name above.
- Supabase (sharing service) and Firebase Cloud Messaging (alerts) are service providers acting for the app, so their
  use isn't "sharing" either. Drive backup goes to the user's own Drive at their request.

**Approximate location** (since 2.2.0; fill this in before the release): **collected: Yes** (optional, app functionality; processed only for the
moment, not kept by us) and sent, rounded to ~10 km and with no id, to Open-Meteo for the weather in the bookcase window. Play counts data sent off
the phone as collected; Open-Meteo is a separate company, so check whether the form also wants it under "shared".

Not collected: precise location, contacts,
financial info, health, files and docs, calendar, analytics, web browsing, crash logs.

## Permissions declarations
- **Microphone (RECORD_AUDIO)**: used only while the user records a voice note or speaks to write. No special declaration form is needed
  for it, but the Data safety answers above cover the recordings.
- **Nearby devices (BLUETOOTH_SCAN)**: still in the app's list, flagged `neverForLocation`; people have not been found by Bluetooth since 1.3.3.
- **Foreground service, media playback**: a song, or a voice message, that keeps playing with the screen off. Declare it as *media playback*.
- **Approximate location (ACCESS_COARSE_LOCATION)**, while in use, asked only when "Sky from where I am" is turned on. No background location.
- No exact-alarm, background-location, SMS/call log, all-files or accessibility permissions are used.
