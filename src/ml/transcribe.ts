/**
 * Voice memories in words (feature 1): Whisper small, run on the phone through ExecuTorch (free, MIT; ~510 MB,
 * downloaded once when the person turns it on). The recording is decoded to 16 kHz mono by our own native module
 * (modules/lookback-audio) and written out in English. Nothing leaves the phone.
 */
import { File, Paths } from 'expo-file-system';
import { createWhisperSpeechToText } from 'react-native-executorch';
import { decodeTo16kMono } from '../../modules/lookback-audio';
import { resolveVoiceUri } from '../data/voiceStore';
import { HEARD_RATE, joinSound, turnEnds } from '../lib/liveWords';
import { fetchModel, VOICE_MODEL } from './models';

export interface Transcriber {
  /** The words of a voice memory ('voices/<name>.m4a'). */
  transcribe(voicePath: string): Promise<string>;
  /** The words of any recording on the phone (a full file URI), e.g. a chat dictation. */
  transcribeUri(uri: string): Promise<string>;
  /** Writes out what is being said while it's said. `onWords` gets everything so far, each time it has been read again. */
  live(onWords: (said: string) => void): LiveReading;
  dispose(): void;
}

export interface LiveReading {
  /** More sound, at 16 kHz. */
  hear(samples: Float32Array): void;
  /** Nothing more is coming: what was said since the last pause is read once more, whole. */
  finish(): Promise<string>;
  cancel(): Promise<void>;
}

/** New sound worth another reading. */
const STEP = HEARD_RATE * 0.5;

/** Loads Whisper (a few seconds; keep it for a batch of recordings, then dispose). */
export async function openTranscriber(): Promise<Transcriber> {
  const model = await createWhisperSpeechToText(await fetchModel(VOICE_MODEL));
  const transcribeUri = async (uri: string) => {
    const pcm = new File(Paths.cache, `voice-${Date.now()}.f32`);
    try {
      await decodeTo16kMono(uri, pcm.uri);
      const audio = new Float32Array((await pcm.bytes()).buffer);
      return (await model.transcribe(audio, { language: 'en' })).trim();
    } finally {
      if (pcm.exists) pcm.delete();
    }
  };
  const read = (sound: Float32Array) => model.transcribe(sound, { language: 'en' });
  const live = (onWords: (said: string) => void): LiveReading => {
    const parts: Float32Array[] = [];
    let settled = '';
    let from = 0;
    let readTo = 0;
    let going = true;
    let wake: (() => void) | null = null;
    const loop = (async () => {
      while (going) {
        const all = joinSound(parts);
        if (all.length - readTo < STEP) {
          await new Promise<void>((next) => { wake = next; });
          continue;
        }
        const turn = all.subarray(from);
        const started = Date.now();
        const words = await read(turn.slice());
        console.log('SPEAK', JSON.stringify({ heard: +(turn.length / HEARD_RATE).toFixed(1), ms: Date.now() - started }));
        if (!going) return;
        readTo = all.length;
        const said = [settled, words].filter(Boolean).join(' ');
        if (turnEnds(turn)) { settled = said; from = all.length; }
        onWords(said);
      }
    })();
    const stop = async () => {
      going = false;
      wake?.();
      model.transcribeStop();
      await loop.catch(() => undefined);
    };
    return {
      hear: (samples) => { parts.push(samples); wake?.(); },
      finish: async () => {
        await stop();
        // Settled turns were each read whole at their pause; reading a long talk over again took as long as a fifth of it.
        const rest = joinSound(parts).slice(from);
        return [settled, rest.length ? await read(rest) : ''].filter(Boolean).join(' ');
      },
      cancel: stop,
    };
  };
  return {
    live,
    transcribe: (voicePath) => transcribeUri(resolveVoiceUri(voicePath)),
    transcribeUri,
    dispose: () => model.dispose(),
  };
}
