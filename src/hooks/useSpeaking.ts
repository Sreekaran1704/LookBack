import { phoneListener } from '../../modules/lookback-audio';
import { useAudioStream, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { tellProblem } from '../components/Notice';
import { createMeter, METER_MS, type VoiceRecording } from '../components/VoiceRecorder';
import { overOurApp } from '../device/away';
import { toggleHaptic } from '../lib/haptics';
import { HEARD_RATE, peakDb, toHeardRate } from '../lib/liveWords';
import { cleanTranscript } from '../lib/transcript';
import { addLevel, levelFromDb } from '../lib/voice';
import { openTranscriber, type LiveReading, type Transcriber } from '../ml/transcribe';

/** Long enough for a whole letter; a voice note's minute cut people off mid-thought. */
const SPEAK_MAX_MS = 5 * 60_000;
/** Android's reader settles the last words well within this. */
const SETTLE_MS = 4000;

/**
 * Speak to type: the microphone goes straight to the reader (Android's own, or Whisper where there is none), so words come out while you're still talking (nothing is recorded to a file). `onWords` gets everything said so far, over and over;
 * `onEnd` gets the promise of all of it read once more. It looks like a recording to whatever shows one (`VoiceRecording`).
 */
export function useSpeaking({ onWords, onEnd }: { onWords: (said: string) => void; onEnd: (said: Promise<string>) => void }): Omit<VoiceRecording, 'start'> & { start: (language: string | null, names?: string[]) => Promise<void> } {
  const [meter] = useState(createMeter);
  const [recording, setRecording] = useState(false);
  const live = useRef(false);
  /** This time's reader; sound heard while it loads waits in `early`. */
  const now = useRef<{ reading: LiveReading | null; reader: Promise<Transcriber>; early: Float32Array[]; heard: number } | null>(null);
  /** Listening with Android's own reader. */
  const phone = useRef(false);
  /** How loud it was last. */
  const loud = useRef(0);
  const begun = useRef(0);
  const words = useRef(onWords);
  const end = useRef(onEnd);
  useEffect(() => { words.current = onWords; end.current = onEnd; });

  const { stream } = useAudioStream({
    sampleRate: HEARD_RATE, channels: 1, encoding: 'float32',
    onBuffer: ({ data, sampleRate }) => {
      const it = now.current;
      if (!live.current || !it) return;
      const sound = toHeardRate(new Float32Array(data.slice(0)), sampleRate);
      it.heard += sound.length;
      if (it.reading) it.reading.hear(sound); else it.early.push(sound);
      loud.current = levelFromDb(peakDb(sound));
    },
  });

  // The clock and the waveform run by the time, never by what the reader hands over: they mustn't stop while it's busy.
  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => {
      if (!begun.current) return;
      const elapsed = Date.now() - begun.current;
      meter.set({ elapsed, levels: addLevel(meter.get().levels, elapsed, loud.current, METER_MS) });
      if (elapsed >= SPEAK_MAX_MS) void letGo.current(true);
    }, METER_MS);
    return () => clearInterval(timer);
  }, [recording, meter]);

  useEffect(() => {
    if (!phoneListener) return;
    const subs = [
      phoneListener.addListener('onLevel', ({ db }) => { loud.current = levelFromDb(db); }),
      phoneListener.addListener('onWords', ({ said }) => { if (phone.current && live.current) words.current(said); }),
      phoneListener.addListener('onEnd', ({ said, error }) => {
        if (!phone.current) return;
        // It gave up by itself: what it heard is kept, like a tap on Done.
        if (live.current) { hush(); if (error !== null) tellProblem('recording'); end.current(Promise.resolve(said)); return; }
        settle.current?.(said);
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);
  const settle = useRef<((said: string) => void) | null>(null);

  function hush() {
    live.current = false;
    setRecording(false);
    toggleHaptic(false);
  }

  /** `language`: listen with Android's own reader in it; null, with Whisper. */
  async function start(language: string | null, names: string[] = []) {
    if (live.current) return;
    Keyboard.dismiss();
    const permission = await overOurApp(requestRecordingPermissionsAsync);
    if (!permission.granted) { tellProblem('micOff'); return; }
    live.current = true;
    begun.current = 0;
    loud.current = 0;
    phone.current = language !== null;
    meter.set({ elapsed: 0, levels: [] });
    setRecording(true);
    toggleHaptic(true);
    if (language !== null) {
      try {
        await phoneListener!.startListening(language, names);
        begun.current = Date.now();
      } catch {
        hush();
        tellProblem('recording');
      }
      return;
    }
    const it = { reading: null as LiveReading | null, reader: openTranscriber(), early: [] as Float32Array[], heard: 0 };
    now.current = it;
    it.reader.then((reader) => {
      console.log('SPEAK', JSON.stringify({ openAfter: Math.round((it.heard / HEARD_RATE) * 1000) }));
      if (now.current !== it) return;
      it.reading = reader.live((said) => { if (now.current === it) words.current(cleanTranscript(said, meter.get().elapsed)); });
      it.early.forEach(it.reading.hear);
      it.early = [];
    }).catch(() => undefined);
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      if (live.current) { await stream.start(); begun.current = Date.now(); }
    } catch {
      void finish(false);
      tellProblem('recording');
    }
  }

  async function finish(keep: boolean) {
    if (!live.current) return;
    const { elapsed } = meter.get();
    hush();
    if (phone.current) {
      if (!keep) { void phoneListener!.cancelListening().catch(() => undefined); return; }
      // The last words are settled in a moment; if it never says so, what's on the page stands.
      end.current(new Promise<string>((done) => {
        settle.current = done;
        setTimeout(() => done(''), SETTLE_MS);
        phoneListener!.stopListening().catch(() => done(''));
      }));
      return;
    }
    const it = now.current;
    if (!it) return;
    try { stream.stop(); } catch { /* It never started. */ }
    setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
    const all = (async () => {
      const reader = await it.reader;
      try {
        // Stopped before the reader was even open: what was heard is all still waiting.
        const reading = it.reading ?? reader.live(() => undefined);
        if (!keep) { await reading.cancel(); return ''; }
        const started = Date.now();
        const said = cleanTranscript(await reading.finish(), elapsed);
        console.log('SPEAK', JSON.stringify({ last: Date.now() - started, heard: elapsed }));
        return said;
      } finally {
        now.current = now.current === it ? null : now.current;
        reader.dispose();
      }
    })();
    if (keep && elapsed >= 500) end.current(all);
    else all.catch(() => undefined);
  }
  // Leaving mid-sentence lets the microphone and the reader go.
  const letGo = useRef(finish);
  useEffect(() => { letGo.current = finish; });
  useEffect(() => () => { void letGo.current(false); }, []);

  return { recording, meter, limit: SPEAK_MAX_MS, start, stop: () => finish(true), cancel: () => finish(false) };
}
