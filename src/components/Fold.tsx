import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '../theme';
import { EASE_OUT } from './transitions';

/** What belongs to the row above it: it folds out from under that row and back in, so what lies below moves aside instead of jumping. Its height is measured, never set. */
export function Fold({ open, children }: { open: boolean; children: ReactNode }) {
  const { motion } = useTheme();
  const reduced = useReducedMotion();
  const shown = useSharedValue(open ? 1 : 0);
  /** Never 'auto' once it is known: on the way open that showed the whole height for a frame before it unfolded. */
  const [full, setFull] = useState(0);
  useEffect(() => { shown.set(reduced ? (open ? 1 : 0) : withTiming(open ? 1 : 0, { duration: motion.sheetInMs, easing: EASE_OUT })); }, [open, reduced, shown, motion.sheetInMs]);
  const style = useAnimatedStyle(() => ({ height: full * shown.get(), opacity: shown.get() }), [full]);
  return (
    <Animated.View style={[{ overflow: 'hidden' }, full ? style : open ? null : { height: 0 }]} pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
      <View onLayout={(e) => { const h = e.nativeEvent.layout.height; if (h > 0) setFull(h); }}>{children}</View>
    </Animated.View>
  );
}
