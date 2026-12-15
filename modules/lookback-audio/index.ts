import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

interface LookBackAudioModule {
  decodeTo16kMono(input: string, output: string): Promise<number>;
}

const native = Platform.OS === 'android' ? requireOptionalNativeModule<LookBackAudioModule>('LookBackAudio') : null;

/** Decodes a recording to 16 kHz mono float32 (raw, little-endian) at `output`; resolves to the sample count. */
export async function decodeTo16kMono(input: string, output: string): Promise<number> {
  if (!native) throw new Error('Audio decoding needs the Android build.');
  return native.decodeTo16kMono(input, output);
}
