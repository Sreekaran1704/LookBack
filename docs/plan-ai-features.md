# LookBack — on-device AI features (plan, 2026-12-14)

Six features, all running **on the phone**: no page, photo or voice ever leaves it for these. The only network use
is downloading a model file the first time a feature is switched on.

| # | Feature | What you see | Engine |
|---|---------|--------------|--------|
| 7 | Reminder at your real time | "You usually write around 10:40 pm. Move your reminder to 10:15?" | plain statistics |
| 8 | Save the streak | an earlier nudge on the days you tend to miss | plain statistics |
| 5 | The look from the photo | a beach photo gets a shell sticker and sea-blue tape | ML Kit image labelling + colour clustering |
| 4 | Scan a paper diary page | photograph a handwritten page → a new entry, the photo kept as a polaroid | ML Kit document scanner + text recognition |
| 1 | Voice memories in words | the words of a voice memory on the back of its polaroid, searchable | Whisper (ExecuTorch) |
| 2 | Search by meaning | "beach day with Anitha" finds the page without those words | text embeddings (ExecuTorch) + photo labels |

## Shape of the code (follows the project's rules)

- **Pure rules in `src/lib/`, tested in `__tests__/`**: `writingTime.ts` (7), `streakRisk.ts` (8), `photoLook.ts` (5),
  `scanText.ts` (4: cleaning OCR text), `semanticSearch.ts` (2: ranking, blending with the word search). No React Native.
- **Models behind one interface in `src/ml/`** (like `src/data/backup/` sits behind `backupRepository`): `labelPhoto`,
  `readPage`, `transcribe`, `embed`. Each says whether it's available, so the UI degrades quietly (no model → no
  suggestion, the app works as today).
- **Data through `src/data/`**: a new `aiIndexRepository`. UI never touches SQLite or the models directly.
- **Schema v18** (append a migration in `db.ts`):
  - `entries.voice_text` — the transcript. It is part of the page (you can correct it), so it **rides in the Drive
    backup** like `text`.
  - table `entry_index` (`entry_id`, `labels` JSON, `embedding` BLOB, `model`, `updated_at`) — **derived data, phone
    only, never backed up**: it can always be rebuilt, and is rebuilt when the model changes.
- **Indexing runs in the background on calm frames**, never during a motion (the app's smoothness rules), a page at a
  time, after save and for old pages once after the update.
- **Settings → "Smart features"** (`ListGroup` on paper): one switch per heavy feature, showing the download size;
  the heavy models download only when switched on. Off by default for Whisper and meaning search; 5, 7 and 8 on.
- **iPhone**: every library chosen works on iOS too; iOS testing waits for the Apple account, like the rest.

---

## Phase 0 — spike (before writing features)

The two libraries must work with Expo 58 / RN 0.88 / the new architecture, and be fast enough on the Nord 5.

1. Add `@infinitered/react-native-mlkit-image-labeling` and `…-text-recognition` (+ the document scanner) with
   `npx expo install`, prebuild, release build.
2. Add `react-native-executorch`; download Whisper tiny (English) and a small embedding model (all-MiniLM-L6-v2 size).
3. Measure on the phone: time per photo label, per page scan, per 60 s transcript, per embedding; memory; APK size
   change. Try **real handwriting** (see the risk under 4).
4. If either library doesn't build on this stack: fall back to `whisper.rn` (whisper.cpp) for 1 and a small ONNX
   embedding model for 2.

**Done when:** a dev-panel button runs each model once on the phone and prints timings.

---

## Phase 1 — 7 · Reminder at your real time (small)

- **Data:** `created_at` of each page (first save; edits don't count), local time.
- **Rule (`writingTime.ts`):** usual time = circular mean of the minute-of-day over the last 30 pages, recent weeks
  weighted more (times wrap at midnight: 11:50 pm and 12:10 am are 20 min apart, not 23 h). Also its spread, so a
  scattered habit says nothing.
- **When it speaks:** ≥ 14 pages in the last 4 weeks, spread small, usual time ≥ 45 min from the reminder, and not
  in the 30 days after a "Keep it". Suggests a time ~20 min before the usual one, rounded to 5 min.
- **UI:** one card, in You → Reminders and once on Home: "You usually write around 10:40 pm. Move your reminder to
  10:15?" · **Move it** / **Keep it** (`ConfirmSheet` style). Never changes the reminder by itself.
- **Tests:** midnight wrap, too few pages, scattered times, the 30-day quiet.

## Phase 2 — 8 · Save the streak (small–medium)

- **Rule (`streakRisk.ts`):** for each weekday, miss chance = Beta-smoothed share of missed days (a prior of ~1 miss
  in 5, so one bad Sunday doesn't mark every Sunday). On risky weekdays also the latest time you still usually write.
- **When it nudges:** history ≥ 4 weeks, current streak ≥ 3, today's miss chance ≥ 40% and today still empty.
- **How:** in the 30-day schedule (`planner.ts`, pure), one extra notification on risky days, ~2 h before the
  usual latest time: `data.kind === 'nudge'`, its own copy ("Sundays get away from you. One line before dinner? 🐰").
  At most one a day; cancelled if the page is written first. The "only cancel `memory`" rule gains `nudge`, nothing
  else.
- **Also:** the bunny's line on Home can say it on those days.
- **Settings:** a "Save my streak" switch under Reminders.
- **Tests:** smoothing, the thresholds, planner output with both kinds, the cancel rule.

## Phase 3 — 5 · The look from the photo (small–medium)

- **Labels:** ML Kit's built-in labeller (~400 everyday labels, offline, a few MB) on the imported 1600 px photo.
- **Colour:** k-means (k = 4) on a 48 px copy of the photo, then the main colour that isn't near-white/black,
  matched to the nearest `STYLE_PALETTES` tape colour (in a perceptual colour space, not RGB).
- **Stickers:** today there are only five (star, heart, sun, moon, smiley). Add ~10 drawn the same way in `Sticker`:
  shell, flower, leaf, paw, cake, balloon, cup, plane, music note, snowflake — then a label → sticker table
  (`photoLook.ts`): beach/sea → shell, dog/cat → paw, cake/party → balloon, coffee → cup, …; no match → the seeded one.
- **Rule:** applied when a photo is added, only to parts you haven't picked yourself (stored style fields win, as now).
  "Surprise me" keeps working. The labels are saved to `entry_index` (search uses them in phase 6).
- **Tests:** the table, colour matching, "your pick wins".

## Phase 4 — 4 · Scan a paper diary page (medium)

- **Flow:** writing page → Photo → a new **Scan a page** choice. ML Kit's document scanner (crops and flattens the
  page) → text recognition → the words go into the page for you to correct, the scan is kept as its photo (a
  polaroid, words on the back if long), and you choose the date (an old diary page belongs to its own day).
- **Clean-up (`scanText.ts`):** join broken lines, drop page numbers and margin noise, keep paragraphs.
- **Risk — handwriting:** ML Kit reads printed text well and **neat handwriting only roughly**. The spike measures it
  on real pages. If it's poor, the feature still keeps the scanned page as the photo and the words are yours to type
  or fix; we say "Check the words" rather than pretend.
- **Tests:** the clean-up rules.

## Phase 5 — 1 · Voice memories in words (medium–large)

- **Model:** Whisper via ExecuTorch, downloaded on first use (tiny ≈ 75–150 MB depending on the build; base for
  better words if the phone is fast enough — decided in the spike). English first; other languages with the
  multilingual model if wanted.
- **When:** after a voice memory is saved, in the background (a one-minute clip should take seconds — measured in the
  spike). Old voice memories are transcribed once, oldest last, only while the app is open and calm.
- **Where it shows:** on the back of the polaroid under the words (`planPolaroidWords` gains the transcript), and on
  the memory page. Tap to correct. Chat voice messages: later, not in this plan.
- **Backup:** `voice_text` rides in `yearbook.json` (merge as `text`).
- **Search:** the existing word search reads `voice_text` too (`search.ts` sources).
- **Settings:** "Write out my voice memories" switch + the model size + Remove model.

## Phase 6 — 2 · Search by meaning (medium–large)

- **What's embedded per page:** its words + the transcript + the photo labels + the mentioned names, one vector
  (small sentence model, ~25–90 MB, downloaded on first use).
- **Search:** the query is embedded, compared by cosine similarity with every page (a few thousand vectors is
  instant in memory; no vector database needed). Results blend with today's word search (`semanticSearch.ts`): exact
  word hits first, then meaning hits above a threshold, labelled softly ("feels like").
- **Bonus:** the same vectors give "On this day" a **related memory** on days with no past-year match (the closest
  page from the same season) — a small follow-up once this exists.
- **Tests:** ranking and blending with fixed vectors.

---

## Order and releases

1. **Phase 0** spike — decides the libraries.
2. **1.9.0:** 7, 8, 5 (no big downloads; one small ML Kit library).
3. **2.0.0:** 4, 1, 2 (the models; 2 benefits from 1 and 5 already filling the index).

Each phase: `npm run check`, then on the Nord 5 in Day and Night, timings measured (nothing may stall a motion), and a
What's new card per release.

## Privacy and the Play listing

- Nothing a person writes, records or photographs leaves the phone for these features.
- Model downloads are plain file downloads (no user data sent). The privacy policy gains a line saying so.
- Licences (Whisper MIT, ExecuTorch BSD, ML Kit Google's terms, the embedding model's licence) listed in Settings → About.

---

## Trial results (2026-12-14, OnePlus Nord 5, release build)

Rule from the user: every model must be **free to use** and run on the phone (open source not required).
ExecuTorch's download analytics are switched off (`setTelemetryEnabled(false)`).

| Job | Candidate | Download | Speed on the phone | Quality on real pages | Verdict |
|-----|-----------|----------|--------------------|-----------------------|---------|
| Photo tags (5) | **Google ML Kit** | 0 (built in) | 83–290 ms / photo | specific ("Musical instrument, Computer, Mobile phone") | **chosen** |
| | CLIP ViT-B/32 | 152 MB | 80–130 ms + 1 s load | top scores tied (0.24 / 0.24): can't tell photos apart | no |
| Voice → words (1), 34 s memory | **Whisper small** | 510 MB | 8.9 s (3.8× real time), ~3 s load | "Not much of a great day but I started off mostly productive" (right) | **chosen** |
| | Qwen3-ASR 0.6B | 674 MB | 4.8 s (7×) | "Not much of a career, but…" (misheard) | no |
| | Whisper base | 254 MB | 2.6 s (13×) | "…but I should have mostly productive" (misheard) | fallback for small phones |
| Search by meaning (2), 13 pages | **multi-qa-mpnet-base** | 104 MB | 43 ms / page, ~27 ms / query | "feeling tired or low" → the lazy day first | **chosen** |
| | all-mpnet-base-v2 | 104 MB | 104 ms / page | similar, slower | no |
| | LFM2.5-Embedding-350M | 548 MB | 61 ms / page | weakest scores, noisy order; not an open licence | no |
| Scan a page (4), handwritten notes | **PP-OCRv6 small** | 22 MB | 1.2 s read + 1.2 s load | 16 lines, mostly readable ("we can dso do this roilh tineat regressnon" = "we can also do this with linear regression") | **chosen**, words shown to check |
| | Google ML Kit text | 0 (built in) | 1.8 s | 6 lines, most garbled ("Ne can do do this oi fh oneot rqrsTS"), half the page missed | no |

Notes:
- Only one voice memory and 13 pages (mostly about work) were available, so the voice and search verdicts are early;
  re-check with more pages before shipping.
- The APK grew 91 → 152 MB with the libraries. ML Kit text recognition loses to PP-OCRv6, so it (and its five
  bundled scripts) can be dropped; Google's document scanner (crop + flatten) stays. The big models stay downloads, never in the APK.
- Found on the way: the 20 Nov page's photo file is missing on the phone (its record points to a file that isn't there).

## Update 2026-12-14
- Feature 5 (look from the photo) is **dropped from 1.9.0**: after the UI rehaul a page has no sticker or tape (`ScrapObject`
  draws a diary page), so it had no visible effect on the phone. 1.9.0 = features 7 and 8.
- Lesson: check each feature against the current screens on the phone before building it.
- Checked against the current screens (2026-12-14), 2.0.0 still fits, with these corrections:
  - **4 Scan:** a third choice "Scan" in the writing page's Photo sheet (Library · Camera · Scan); Google's document
    scanner + PP-OCRv6 (trial winner), words into the page to correct.
  - **1 Voice → words:** Whisper small; the words show on the memory page under its tape deck (there is no polaroid
    back any more), and `PageSearch` reads them.
  - **2 Search by meaning:** multi-qa-mpnet in `PageSearch`; a page's vector = its words + voice words + mentioned
    names (no photo labels: feature 5 is gone).
