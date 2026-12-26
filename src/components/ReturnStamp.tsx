import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { successHaptic } from '../lib/haptics';
import { useTheme, withAlpha } from '../theme';
import { EASE_IN } from './transitions';

/** Only mounted after the write succeeds. The impression and the haptic land together. */
export function ReturnStamp({ until }: { until: string }) {
  const { colors, typography, spacing, radii } = useTheme();
  const reduced = useReducedMotion();
  const pressed = useSharedValue(0);
  useEffect(() => {
    pressed.set(withDelay(reduced ? 0 : 90, withTiming(1, {
      duration: reduced ? 0 : 210, easing: EASE_IN,
    }, (finished) => { if (finished) scheduleOnRN(successHaptic); })));
  }, [pressed, reduced]);
  const style = useAnimatedStyle(() => ({
    opacity: pressed.get(),
    transform: [{ scale: reduced ? 1 : 1.28 - 0.28 * pressed.get() }, { rotate: reduced ? '0deg' : '-4deg' }],
  }));
  return (
    <Animated.View accessible accessibilityLabel={`Saved. Returns on ${until}`} accessibilityLiveRegion="polite"
      style={[{ position: 'absolute', right: spacing.lg, bottom: spacing.lg, borderRadius: radii.panel, padding: spacing.xxs, borderColor: colors.sepia,
        backgroundColor: colors.paperWhite, borderWidth: 1.5 }, style]}>
      <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.xs, alignItems: 'center', borderWidth: 1, borderColor: withAlpha(colors.sepia, 0.55) }}>
        <Text style={[typography.stamp, { color: colors.sepia }]}>BACK ON</Text>
        <Text style={[typography.label, { color: colors.sepia, textAlign: 'center' }]}>{until}</Text>
      </View>
    </Animated.View>
  );
}
