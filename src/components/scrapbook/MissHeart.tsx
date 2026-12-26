import Animated, { ZoomIn } from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { useTheme } from '../../theme';
import { EASE_OUT } from '../transitions';

/** What it feels: missing them, told them, a wink when it's too soon to say it again, or they miss you. */
export type HeartMood = 'missing' | 'told' | 'soon' | 'missed';

const HEART = 'M16 28C6.5 21.6 2.4 16.4 2.4 10.4 2.4 6 5.7 3 9.4 3c2.9 0 5.3 1.500 6.600 4 1.300-2.500 3.700-4 6.600-4 3.700 0 7 3 7 7.400 0 6-4.100 11.200-13.600 17.600z';
/** Two short pen strokes on each cheek: a blush without another color. */
const BLUSH = 'M6.300 16.600l1-1.700M8.400 17.200l1-1.700M22.600 17.200l1-1.700M24.700 16.600l1-1.700';
const SHUT = { left: 'M8.700 13.200q2.200-3 4.400 0', right: 'M18.900 13.200q2.200-3 4.400 0' };

/**
 * Miss you, as a small character (2026-12-25, the user wanted it cute): a flat heart with a face in pen, the way people are drawn in the app. The face says
 * how things stand; the words beside it say the same, so it is never the only sign.
 */
export function MissHeart({ mood, size }: { mood: HeartMood; size: number }) {
  const { colors, couple, dark, motion } = useTheme();
  // The heart is pale by lamplight and deep by day, so its pen is the other way round.
  const pen = dark ? colors.ink : colors.paperWhite;
  const heart = couple?.heart ?? colors.primary;
  const eye = (x: number, r: number) => (
    <G key={x}><Circle cx={x} cy={12.4} r={r} fill={pen} /><Circle cx={x + r * 0.35} cy={12.4 - r * 0.4} r={r * 0.36} fill={heart} /></G>
  );
  return (
    <Animated.View key={mood} entering={ZoomIn.duration(motion.tabFadeMs * 1.5).easing(EASE_OUT).withInitialValues({ transform: [{ scale: 0.8 }] })}>
      <Svg width={size} height={size} viewBox="0 0 32 31">
        <Path d={HEART} fill={heart} stroke={heart} strokeWidth={2} strokeLinejoin="round" />
        <G stroke={pen} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill="none">
          {mood === 'missing' ? <Path d="M8.200 9.300q1.300-1.700 3.500-1.800M23.800 9.300q-1.300-1.700-3.500-1.800M14.200 18.600q1.800-1.700 3.600 0" /> : null}
          {mood === 'told' ? <Path d={`${SHUT.left}${SHUT.right}M13.200 16.600q2.800 3.200 5.600 0`} /> : null}
          {mood === 'soon' ? <Path d={`${SHUT.right}M13.200 16.600q2.800 2.600 5.600 0`} /> : null}
          {mood === 'missed' ? <Path d="M12.800 16.400q3.200 0.800 6.400 0q-0.500 4.300-3.200 4.300t-3.200-4.300z" fill={pen} /> : null}
          {mood === 'missing' ? null : <Path d={BLUSH} strokeWidth={1.1} />}
        </G>
        {mood === 'missing' ? [eye(11, 1.9), eye(21, 1.9)] : mood === 'soon' ? eye(11, 1.9) : mood === 'missed' ? [eye(11, 2.5), eye(21, 2.5)] : null}
      </Svg>
    </Animated.View>
  );
}
