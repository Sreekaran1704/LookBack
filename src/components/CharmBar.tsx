import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { charmProgress, type Charm } from '../lib/charmCollection';
import { useTheme, withAlpha } from '../theme';
import { EASE_OUT } from './transitions';

/**
 * How far this month's charm has come: the days written, with a notch at each form they bring (filled once it is here). No words of its own.
 * `after`: today's letter has just been added, and its share fills in that many ms after the bar shows.
 */
export function CharmBar({ item, today, ground, after }: { item: Charm; today: string; /** What it lies on (a notch still to come shows it). */ ground: string; after?: number }) {
  const { spacing, colors } = useTheme();
  const reduce = useReducedMotion();
  const p = charmProgress(item, today);
  const [now, before] = [p.written / p.goal, Math.max(0, p.written - 1) / p.goal];
  const grows = after !== undefined && !reduce;
  const fill = useSharedValue(grows ? before : now);
  useEffect(() => {
    if (grows) fill.set(withDelay(after, withTiming(now, { duration: 420, easing: EASE_OUT })));
    else fill.set(now);
  }, [grows, after, now, fill]);
  const filled = useAnimatedStyle(() => ({ width: `${fill.get() * 100}%` }));
  const [notch, track] = [spacing.md, spacing.xs];
  const next = p.next === null ? 'every form is here' : p.reachable ? `next form in ${p.toNext}` : `next form needs ${p.toNext}, ${p.daysLeft} days left`;
  return (
    // The last notch stands at the very end, so the bar keeps half of one free there.
    <View accessible accessibilityLabel={`${p.written} of ${p.goal} days written, ${next}`} style={{ alignSelf: 'stretch', height: notch, justifyContent: 'center', marginRight: notch / 2 }}>
      <View style={{ height: track, borderRadius: track / 2, backgroundColor: withAlpha(colors.gilt, 0.24), overflow: 'hidden' }}>
        <Animated.View style={[{ height: track, backgroundColor: colors.gilt }, filled]} />
      </View>
      {item.milestones.map((m) => (
        <View key={m} style={{ position: 'absolute', left: `${(m / p.goal) * 100}%`, marginLeft: -notch / 2, width: notch, height: notch, borderRadius: notch / 2, borderWidth: 1.5,
          backgroundColor: p.written >= m ? colors.gilt : ground, borderColor: p.written >= m ? colors.gilt : withAlpha(colors.gilt, 0.6) }} />
      ))}
    </View>
  );
}
