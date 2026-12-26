import { createContext, useContext, type ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { heartbeatHaptic, pressHaptic, releaseHaptic } from '../lib/haptics';
import { useTheme } from '../theme';
import { EASE_OUT } from './transitions';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const PRESS_DELAY_MS = 40;

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  haptic?: boolean;
  /** A main action: in couple view a press beats like a heart and a little heart floats up out of it. */
  love?: boolean;
  /** Whether being off fades it. A main button that is off loses its accent instead. */
  fadeOff?: boolean;
}

/** How far down the button around you is (0 to 1), for `PressTint`. */
const PressedContext = createContext<SharedValue<number> | null>(null);

/** Laid over a filled button: its pressed shade, coming in as the finger goes down. Put it right after the fill. */
export function PressTint({ color, radius }: { color: string; radius?: number }) {
  const down = useContext(PressedContext);
  const style = useAnimatedStyle(() => ({ opacity: down ? down.get() : 0 }));
  if (!down) return null;
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: radius, backgroundColor: color }, style]} />;
}

const HEART_MS = 900;
const HEART_SIZE = 18;

/**
 * A button's press: it dips a little under the finger right away and eases back without a bounce, with a
 * light haptic tap (the same feel on every button in the app).
 * The style goes on the pressable itself, so layout styles (absoluteFill, width…) size the touch area too.
 */
export function PressableScale({ style, children, haptic = true, love = false, fadeOff = true, onPressIn, onPressOut, onPress, disabled, ...rest }: Props) {
  const { motion, opacity, couple } = useTheme();
  const loving = love && !!couple;
  const floated = useSharedValue(0);
  const heartStyle = useAnimatedStyle(() => {
    const p = floated.get();
    return { opacity: p <= 0 || p >= 1 ? 0 : p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8, transform: [{ translateY: -p * 34 }, { scale: 0.6 + p * 0.7 }] };
  });
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const down = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => reduced
    ? { opacity: scale.get() < 1 ? 0.82 : 1 }
    : { transform: [{ scale: scale.get() }] });

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      style={[style, animatedStyle, disabled && fadeOff ? { opacity: opacity.disabled } : null]}
      // A short delay before "pressed", so a finger that starts scrolling over a button never clicks it.
      unstable_pressDelay={PRESS_DELAY_MS}
      onPress={(event) => {
        if (loving && !disabled && !reduced) {
          floated.set(0);
          floated.set(withTiming(1, { duration: HEART_MS, easing: EASE_OUT }));
        }
        onPress?.(event);
      }}
      onPressIn={(event) => {
        if (haptic && !disabled) (loving ? heartbeatHaptic : pressHaptic)();
        scale.set(reduced ? motion.buttonPressScale : withTiming(motion.buttonPressScale, { duration: motion.buttonPressInMs, easing: EASE_OUT }));
        down.set(withTiming(1, { duration: motion.buttonPressInMs, easing: EASE_OUT }));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        if (haptic && !disabled && !loving) releaseHaptic();
        scale.set(reduced ? 1 : withSpring(1, motion.buttonRelease));
        down.set(withTiming(0, { duration: 160, easing: EASE_OUT }));
        onPressOut?.(event);
      }}
    >
      <PressedContext.Provider value={down}>{children}</PressedContext.Provider>
      {loving ? (
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', alignSelf: 'center', top: -HEART_SIZE * 0.6 }, heartStyle]}>
          <Ionicons name="heart" size={HEART_SIZE} color={couple?.heart} />
        </Animated.View>
      ) : null}
    </AnimatedPressable>
  );
}
