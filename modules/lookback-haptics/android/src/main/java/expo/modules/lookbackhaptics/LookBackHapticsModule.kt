package expo.modules.lookbackhaptics

import android.content.Context
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import io.github.expo.modules.v2.react.androidContext

/**
 * Strong, exact touches for moments that need to be felt (a page being torn out). The system's haptic feedback and
 * expo-haptics' impacts are soft on many phones (expo's "heavy" is a 60 ms buzz at about a quarter strength, sent from a
 * background thread). This plays a pattern of short pulses with their own strengths (0–255) straight away, on the
 * calling thread, as a touch (so it follows the phone's touch-vibration setting).
 */
@ExpoModule("LookBackHaptics")
class LookBackHapticsModule : Module() {
  private val vibrator: Vibrator? by lazy {
    if (Build.VERSION.SDK_INT >= 31) {
      (androidContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
    } else {
      @Suppress("DEPRECATION")
      androidContext.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    }
  }

  /** The vibrator can set how strong a pulse is (otherwise every pulse is full strength). */
  @JS
  fun hasStrength(): Boolean = vibrator?.hasAmplitudeControl() == true

  /**
   * Plays pulses: `timings` alternate on and off times in ms, starting with on; `strengths` are 0–255, one per timing
   * (0 for the gaps).
   */
  @JS
  fun play(timings: List<Double>, strengths: List<Double>) {
    val v = vibrator ?: return
    if (!v.hasVibrator() || timings.isEmpty()) return
    val t = LongArray(timings.size + 1) { i -> if (i == 0) 0L else timings[i - 1].toLong().coerceIn(0L, 1000L) }
    val a = IntArray(timings.size + 1) { i -> if (i == 0) 0 else strengths.getOrElse(i - 1) { 0.0 }.toInt().coerceIn(0, 255) }
    val effect = VibrationEffect.createWaveform(t, a, -1)
    if (Build.VERSION.SDK_INT >= 33) {
      v.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_TOUCH))
    } else {
      @Suppress("DEPRECATION")
      v.vibrate(effect)
    }
  }
}
