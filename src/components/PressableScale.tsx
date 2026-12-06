import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { pressHaptic, releaseHaptic } from '../lib/haptics';
import { useTheme } from '../theme';
import { EASE_OUT } from './transitions';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const PRESS_DELAY_MS = 40;

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  haptic?: boolean;
}

/**
 * A button's press: it dips a little under the finger right away and eases back without a bounce, with a
 * light haptic tap (the same feel on every button in the app).
 * The style goes on the pressable itself, so layout styles (absoluteFill, width…) size the touch area too.
 */
export function PressableScale({ style, children, haptic = true, onPressIn, onPressOut, disabled, ...rest }: Props) {
  const { motion, opacity } = useTheme();
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => reduced
    ? { opacity: scale.get() < 1 ? 0.82 : 1 }
    : { transform: [{ scale: scale.get() }] });

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      style={[style, animatedStyle, disabled ? { opacity: opacity.disabled } : null]}
      // A short delay before "pressed", so a finger that starts scrolling over a button never clicks it.
      unstable_pressDelay={PRESS_DELAY_MS}
      onPressIn={(event) => {
        if (haptic && !disabled) pressHaptic();
        scale.set(reduced ? motion.buttonPressScale : withTiming(motion.buttonPressScale, { duration: motion.buttonPressInMs, easing: EASE_OUT }));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        if (haptic && !disabled) releaseHaptic();
        scale.set(reduced ? 1 : withSpring(1, motion.buttonRelease));
        onPressOut?.(event);
      }}
    >
      {children}
    </AnimatedPressable>
  );
}
