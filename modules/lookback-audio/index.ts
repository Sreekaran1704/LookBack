import { Platform } from 'react-native';
import { requireOptionalNativeModule, type NativeModule } from 'expo';

type ListenEvents = {
  /** Everything said so far, over and over. */
  onWords: (e: { said: string }) => void;
  /** Loudness, in decibels under the loudest there is. */
  onLevel: (e: { db: number }) => void;
  onEnd: (e: { said: string; error: number | null }) => void;
};

declare class LookBackAudioModule extends NativeModule<ListenEvents> {
  canListen(): boolean;
  listenLanguages(): Promise<{ ready: string[]; fetchable: string[] }>;
  fetchLanguage(language: string): Promise<void>;
  startListening(language: string, names: string[]): Promise<void>;
  stopListening(): Promise<void>;
  cancelListening(): Promise<void>;
  decodeTo16kMono(input: string, output: string): Promise<number>;
}

const native = Platform.OS === 'android' ? requireOptionalNativeModule<LookBackAudioModule>('LookBackAudio') : null;

/** Decodes a recording to 16 kHz mono float32 (raw, little-endian) at `output`; resolves to the sample count. */
export async function decodeTo16kMono(input: string, output: string): Promise<number> {
  if (!native) throw new Error('Audio decoding needs the Android build.');
  return native.decodeTo16kMono(input, output);
}

/** Android's own on-phone speech reader (Android 13 and up, where the maker put one in); null without it. */
export const phoneListener = (() => {
  try { return native?.canListen() ? native : null; } catch { return null; }
})();
