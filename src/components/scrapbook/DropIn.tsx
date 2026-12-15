import { useEffect, useState, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  withSpring
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '../../theme';

const SETTLE_EXTRA_DEG = 8;
/** Waiting to drop, it is still drawn (just not visibly): a view at opacity 0 isn't drawn, so its first draw would land
 * in the drop's first frame. */
const PREDRAWN = 0.002;

/**
 * Objects drop onto the page one by one: fall from above, rotation settles, tiny bounce.
 * Only the first `dropMaxAnimated` items animate (caps simultaneous animations); with
 * "reduce motion" on, items simply fade in.
 */
export function DropIn({ index, children, style, ready = true, onLand }: { index: number; children: ReactNode; style?: StyleProp<ViewStyle>; ready?: boolean; /** Called the moment it first touches down (for its touch). */ onLand?: () => void }) {
  const { motion } = useTheme();
  const reduceMotion = useReducedMotion();
  const animate = index < motion.dropMaxAnimated;
  const progress = useSharedValue(animate ? 0 : 1);
  // While it falls it is one GPU picture, moved and turned as a whole: turning it redrew everything inside at every step
  // of the tilt (a texture the size of the card re-uploaded each frame, the GPU at ~100%).
  const [moving, setMoving] = useState(animate);

  useEffect(() => {
    if (!animate || !ready) return;
    const delay = index * motion.dropStaggerMs;
    progress.set(
      withDelay(delay, reduceMotion
        ? withTiming(1, { duration: motion.imageFadeMs }, () => scheduleOnRN(setMoving, false))
        : withSpring(1, motion.drop, () => scheduleOnRN(setMoving, false))),
    );
  }, [animate, ready, index, motion.drop, motion.dropStaggerMs, motion.imageFadeMs, progress, reduceMotion]);

  // The moment it first touches the page (the spring then only settles): that's when its touch is felt.
  const land = onLand ?? null;
  useAnimatedReaction(
    () => progress.get() >= 0.97,
    (down, was) => {
      if (down && was === false && land) scheduleOnRN(land);
    },
  );

  const animatedStyle = useAnimatedStyle(() => {
    const p = progress.get();
    if (reduceMotion) return { opacity: Math.max(PREDRAWN, p) };
    return {
      opacity: Math.max(PREDRAWN, Math.min(1, p * 2)),
      transform: [{ translateY: (1 - p) * motion.dropFromY }, { rotate: `${(1 - p) * SETTLE_EXTRA_DEG}deg` }],
    };
  });

  return <Animated.View renderToHardwareTextureAndroid={moving} style={[style, animatedStyle]}>{children}</Animated.View>;
}
