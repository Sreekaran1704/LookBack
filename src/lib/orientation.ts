import * as ScreenOrientation from 'expo-screen-orientation';
import { Dimensions } from 'react-native';

/** Screens whose short side is at least this wide (dp) are tablets or open foldables: they may turn. */
const LARGE_SCREEN_DP = 600;

/**
 * Lettersplus is laid out for an upright phone, so phones stay portrait, set from code rather than in the manifest:
 * Play flags a manifest lock, and from Android 16 large screens ignore it anyway. Tablets and open foldables turn
 * freely.
 */
export function lockPhonePortrait(): void {
  const { width, height } = Dimensions.get('screen');
  if (Math.min(width, height) >= LARGE_SCREEN_DP) return;
  void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => undefined);
}
