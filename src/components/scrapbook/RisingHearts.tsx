import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';

/** One heart's climb (ms), how many are in the air, and how far apart they leave. */
const RISE_MS = 2600;
const COUNT = 5;
const GAP_MS = RISE_MS / COUNT;
const SWAY = 0.06;

/**
 * Little hearts drifting up out of a playing love cassette, one from each reel in turn: they rise, sway, grow and fade.
 * Steady and linear, like the tape itself. `sources` are the reels' x as shares of the width; `size` the hearts.
 */
export function RisingHearts({ width, height, color, playing, sources = [0.29, 0.71], size }: {
  width: number; height: number; color: string; playing: boolean; sources?: readonly number[]; size?: number;
}) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      {Array.from({ length: COUNT }, (_, i) => (
        <Heart key={i} index={i} x={(sources[i % sources.length] ?? 0.5) * width} from={height * 0.5} rise={height * 1.05}
          sway={width * SWAY} size={size ?? Math.max(10, width * 0.07)} color={color} playing={playing} />
      ))}
    </View>
  );
}

function Heart({ index, x, from, rise, sway, size, color, playing }: {
  index: number; x: number; from: number; rise: number; sway: number; size: number; color: string; playing: boolean;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!playing) {
      cancelAnimation(t);
      t.set(withTiming(0, { duration: 300 }));
      return;
    }
    t.set(0);
    t.set(withDelay(index * GAP_MS, withRepeat(withTiming(1, { duration: RISE_MS, easing: Easing.linear }), -1, false)));
    return () => cancelAnimation(t);
  }, [playing, index, t]);
  return <Animated.View style={[{ position: 'absolute', left: x - size / 2, top: from - size / 2 }, useRise(t, rise, sway, index)]}>
    <Ionicons name="heart" size={size} color={color} />
  </Animated.View>;
}

function useRise(t: SharedValue<number>, rise: number, sway: number, index: number) {
  return useAnimatedStyle(() => {
    const p = t.get();
    const side = index % 2 ? 1 : -1;
    return {
      opacity: p <= 0 ? 0 : p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85,
      transform: [
        { translateY: -p * rise },
        { translateX: side * Math.sin(p * Math.PI * 2) * sway },
        { scale: 0.55 + p * 0.6 },
        { rotate: `${side * 12 * p}deg` },
      ],
    };
  });
}
