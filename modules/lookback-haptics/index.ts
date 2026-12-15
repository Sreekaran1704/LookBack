import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

interface LookBackHapticsModule {
  hasStrength(): boolean;
  play(timings: number[], strengths: number[]): void;
}

const native = Platform.OS === 'android' ? requireOptionalNativeModule<LookBackHapticsModule>('LookBackHaptics') : null;

/** Strong pulses can be played on this phone (Android with the module built in). */
export const pulsesSupported = native !== null;

/**
 * Plays a pattern of pulses at once: `timings` alternate on / off times in ms (starting on), `strengths` 0–255 for
 * each (0 for the gaps). Returns false when it can't (then fall back to the ordinary haptics).
 */
export function playPulses(timings: number[], strengths: number[]): boolean {
  if (!native) return false;
  try {
    native.play(timings, strengths);
    return true;
  } catch {
    return false;
  }
}
