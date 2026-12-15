/**
 * Voice memories in words, the worker (feature 1). Once the person turns it on (You → Voice in words), Whisper is
 * downloaded once, then every voice memory without words is written out, newest first, while the app is open: after a
 * new recording is saved, and the old ones in turn. The words are saved on the page (`entries.voice_text`) and travel
 * to Drive with it. Turning it off keeps the words and removes the model (510 MB).
 */
import { entriesRepository, settingsRepository } from '../data';
import { cleanTranscript } from '../lib/transcript';
import { createModelFeature } from './feature';
import { VOICE_MODEL } from './models';
import { openTranscriber } from './transcribe';

/** Recordings that failed this session (a missing file, say): not tried again until the app restarts. */
const failed = new Set<string>();

export const voiceWords = createModelFeature({
  name: 'voice words',
  model: VOICE_MODEL,
  notice: { what: 'Voice to text', size: '510 MB' },
  isOn: () => settingsRepository.getVoiceWords(),
  setOn: (on) => settingsRepository.setVoiceWords(on),
  async work(left, stopped) {
    // Saved words are never tidied again: the person may have corrected them on the memory page.
    const all = await entriesRepository.getAll();
    const waiting = all
      .filter((e) => e.voicePath && e.voiceText == null && !e.id.startsWith('seed-') && !failed.has(e.id))
      .sort((a, b) => (a.localDate < b.localDate ? 1 : -1));
    if (!waiting.length) return;
    left(waiting.length);
    if (stopped()) return;
    const transcriber = await openTranscriber();
    try {
      for (const [i, entry] of waiting.entries()) {
        if (stopped()) break;
        try {
          const started = Date.now();
          const words = cleanTranscript(await transcriber.transcribe(entry.voicePath!), entry.voiceMs);
          await entriesRepository.setVoiceText(entry.id, entry.voicePath!, words);
          console.log('VOICEWORDS', JSON.stringify({ ms: Date.now() - started, voiceMs: entry.voiceMs, words: words.split(/\s+/).length }));
        } catch (error) {
          failed.add(entry.id);
          console.warn('[voice words] could not write out', entry.localDate, error);
        }
        left(waiting.length - i - 1);
      }
    } finally {
      transcriber.dispose();
    }
  },
});
