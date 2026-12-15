/**
 * Voice memories in words (feature 1): Whisper small, run on the phone through ExecuTorch (free, MIT; ~510 MB,
 * downloaded once when the person turns it on). The recording is decoded to 16 kHz mono by our own native module
 * (modules/lookback-audio) and written out in English. Nothing leaves the phone.
 */
import { File, Paths } from 'expo-file-system';
import { createWhisperSpeechToText } from 'react-native-executorch';
import { decodeTo16kMono } from '../../modules/lookback-audio';
import { resolveVoiceUri } from '../data/voiceStore';
import { fetchModel, VOICE_MODEL } from './models';

export interface Transcriber {
  /** The words of a voice memory ('voices/<name>.m4a'). */
  transcribe(voicePath: string): Promise<string>;
  /** The words of any recording on the phone (a full file URI), e.g. a chat dictation. */
  transcribeUri(uri: string): Promise<string>;
  dispose(): void;
}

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
  return {
    transcribe: (voicePath) => transcribeUri(resolveVoiceUri(voicePath)),
    transcribeUri,
    dispose: () => model.dispose(),
  };
}
