import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Modal } from './AppColumn';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Animated, {
  Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming,
  Extrapolation,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import type { Charm } from '../lib/charmCollection';
import { charmLandHaptic, gestureStartHaptic, rewardHaptic, thudHaptic } from '../lib/haptics';
import { mixHex, useTheme, withAlpha } from '../theme';
import { ENAMELS, GOLD, GOLD_LIGHT } from '../theme/keepsake';
import { CharmArt } from './CharmArt';
import { HAND_TAIL } from './Screen';
import { PressableScale } from './PressableScale';
import { Confetti } from './scrapbook/Confetti';
import { EASE_OUT } from './transitions';

const CONFETTI = [GOLD_LIGHT, GOLD, ...ENAMELS.slice(0, 3)];
/** The beats, in ms (Duolingo-like: pop, wiggle, burst, then the words bounce up and the bar fills). */
const POP_LAND_MS = 300;
const WIGGLE_AT = 850;
const SWAP_AT = 1300;
const WORDS_AFTER_SWAP = 380;
const BAR_AFTER_WORDS = 260;
/** A bouncy spring: one clear overshoot, settles quickly (celebrations only, per the motion rules). */
const BOUNCE = { damping: 9, stiffness: 170, mass: 0.9 };
const SPARKS = 10;
/** The night the charm shines against: the bar's deep paper taken almost to black, so nothing behind shows. */
const NIGHT = '#0B0805';

/** A charm as it looks at step `i` (0 = first form). */
type At = (item: Charm, i: number) => Charm;

/**
 * After saving a page: this month's charm pops in as it is now, wiggles, bursts into its next form (or, the day a form
 * arrives, from the last form into the new one, with confetti), then "6 DAYS TO GO" bounces up over a chunky bar
 * filling toward the upgrade and "Come back tomorrow", with a big Continue button. In the Duolingo spirit: springy,
 * bright, felt in the hand at each landing. Reduce motion: everything simply fades in, already upgraded.
 */
export function CharmUpgrade({ item, charmAt, onDone }: { item: Charm; charmAt: At; onDone: () => void }) {
  const { colors, typography, spacing, nav } = useTheme();
  const reduce = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * 0.62, height * 0.32, 260);

  const earned = item.milestones[item.stage] === item.progress;
  const nextAt = item.milestones[item.stage + 1];
  const final = !earned && nextAt === undefined;
  // From → to: today's form → the next one; or, the day a form arrives, the last form → the new one.
  const from = earned ? (item.stage > 0 ? charmAt(item, item.stage - 1) : null) : item;
  const to = earned ? item : final ? null : charmAt(item, item.stage + 1);
  const upgrade = !!from && !!to;
  const shown = to ?? from ?? item;
  const left = nextAt === undefined ? 0 : Math.max(1, nextAt - item.progress);
  // The bar: how far through this step's days you are, before and after today's page.
  const start = earned ? (item.milestones[item.stage - 1] ?? 0) : item.milestones[item.stage]!;
  const end = earned ? item.progress : (nextAt ?? item.progress);
  const span = Math.max(1, end - start);
  const before = Math.max(0, (item.progress - 1 - start) / span);
  const after = Math.min(1, (item.progress - start) / span);

  const enter = useSharedValue(reduce ? 1 : 0);
  const wiggle = useSharedValue(0);
  const swap = useSharedValue(reduce || !upgrade ? 1 : 0);
  const words = useSharedValue(reduce ? 1 : 0);
  const fill = useSharedValue(reduce ? after : before);
  const spin = useSharedValue(0);
  const [burst, setBurst] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const wordsAt = upgrade ? SWAP_AT + WORDS_AFTER_SWAP : 650;
    enter.set(withSpring(1, BOUNCE));
    spin.set(withRepeat(withTiming(360, { duration: 14000, easing: Easing.linear }), -1, false));
    if (upgrade) {
      wiggle.set(withDelay(WIGGLE_AT, withSequence(
        withTiming(-9, { duration: 80 }), withTiming(9, { duration: 100 }), withTiming(-7, { duration: 90 }),
        withTiming(5, { duration: 80 }), withTiming(0, { duration: 70 }),
      )));
      swap.set(withDelay(SWAP_AT, withSpring(1, BOUNCE)));
    }
    words.set(withDelay(wordsAt, withSpring(1, BOUNCE)));
    fill.set(withDelay(wordsAt + BAR_AFTER_WORDS, withTiming(after, { duration: 650, easing: EASE_OUT })));
    // Felt at each landing: the pop, the wiggle's first shake, the burst (three rising knocks when a form is earned).
    const timers = [setTimeout(charmLandHaptic, POP_LAND_MS)];
    if (upgrade) {
      timers.push(setTimeout(gestureStartHaptic, WIGGLE_AT + 40));
      timers.push(setTimeout(earned ? rewardHaptic : thudHaptic, SWAP_AT + 60));
      if (earned) timers.push(setTimeout(() => setBurst(1), SWAP_AT + 80));
    } else if (earned) {
      timers.push(setTimeout(() => setBurst(1), POP_LAND_MS));
    }
    return () => timers.forEach(clearTimeout);
  }, [reduce, upgrade, earned, after, enter, wiggle, swap, words, fill, spin]);

  const stage = useAnimatedStyle(() => ({ transform: [{ scale: enter.get() }, { rotate: `${wiggle.get()}deg` }] }));
  const fromStyle = useAnimatedStyle(() => ({
    opacity: interpolate(swap.get(), [0, 0.25], [1, 0], Extrapolation.CLAMP),
    transform: [{ scale: 1 - Math.abs(wiggle.get()) * 0.006 }],
  }));
  const toStyle = useAnimatedStyle(() => ({
    opacity: interpolate(swap.get(), [0.1, 0.35], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(swap.get(), [0, 1], [0.45, 1]) }],
  }));
  const flash = useAnimatedStyle(() => ({
    opacity: interpolate(swap.get(), [0, 0.15, 0.7], [0, 0.85, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(swap.get(), [0, 1], [0.3, 1.7], Extrapolation.CLAMP) }],
  }));
  const rays = useAnimatedStyle(() => ({
    opacity: 0.35 + 0.4 * interpolate(swap.get(), [0, 0.2, 1], [0, 1, 0.4], Extrapolation.CLAMP) * (upgrade ? 1 : 0) + (upgrade ? 0 : 0.2),
    transform: [{ rotate: `${spin.get()}deg` }, { scale: enter.get() }],
  }));
  const wordsStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, words.get() * 1.5), transform: [{ translateY: (1 - words.get()) * 36 }, { scale: 0.85 + 0.15 * words.get() }] }));
  const barStyle = useAnimatedStyle(() => ({ width: `${Math.max(0.06, fill.get()) * 100}%` }));

  const night = mixHex(nav.strip, NIGHT, 0.7);
  const gold = colors.gilt;
  const deep = mixHex(gold, colors.ink, 0.45);
  const white = colors.paperWhite;
  const label = earned ? `You earned ${item.details[item.stage]}` : final ? `Final form, ${item.details[item.stage]}` : `${left} ${left === 1 ? 'day' : 'days'} to go. Come back tomorrow`;

  return (
    <Modal visible transparent animationType={reduce ? 'none' : 'fade'} onRequestClose={onDone}>
      <View accessibilityLabel={label} style={{ flex: 1, backgroundColor: night, alignItems: 'center', justifyContent: 'center', padding: spacing.gutter, gap: spacing.xl }}>
        <View style={{ width: size * 1.7, height: size * 1.25, alignItems: 'center', justifyContent: 'center' }}>
          {/* Sun rays turning slowly behind the charm. */}
          <Animated.View pointerEvents="none" renderToHardwareTextureAndroid style={[{ position: 'absolute', width: size * 1.9, height: size * 1.9 }, rays]}>
            <Rays size={size * 1.9} color={gold} />
          </Animated.View>
          {/* The rays fade into the night towards their tips. */}
          <View pointerEvents="none" style={{ position: 'absolute', width: size * 1.95, height: size * 1.95, backgroundImage: `radial-gradient(closest-side, transparent 15%, ${withAlpha(night, 0.6)} 60%, ${night} 100%)` }} />
          <View pointerEvents="none" style={{ position: 'absolute', width: size * 1.2, height: size * 1.2, borderRadius: size, backgroundImage: `radial-gradient(circle, ${withAlpha(gold, 0.45)} 0%, transparent 70%)` }} />
          <Animated.View style={stage}>
            {from ? (
              <Animated.View style={upgrade ? fromStyle : undefined}>
                <CharmArt item={upgrade ? from : shown} size={size} />
              </Animated.View>
            ) : <CharmArt item={shown} size={size} />}
            {upgrade ? (
              <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, toStyle]}>
                <CharmArt item={to!} size={size} />
              </Animated.View>
            ) : null}
          </Animated.View>
          {/* The burst: a flash of light and sparks flying out. */}
          {upgrade ? (
            <>
              <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundImage: `radial-gradient(circle, ${white} 0%, ${withAlpha(GOLD_LIGHT, 0.6)} 35%, transparent 70%)` }, flash]} />
              {Array.from({ length: SPARKS }, (_, i) => <Spark key={i} i={i} swap={swap} reach={size * 0.85} color={i % 2 ? GOLD_LIGHT : white} />)}
            </>
          ) : null}
        </View>

        <Animated.View style={[{ alignSelf: 'stretch', alignItems: 'center', gap: spacing.md }, wordsStyle]}>
          {earned || final ? (
            <View style={{ alignItems: 'center', gap: 2 }}>
              <Text style={[typography.stamp, { color: gold, alignSelf: 'stretch', textAlign: 'center' }]}>{(earned ? 'YOU EARNED' : 'FINAL FORM') + HAND_TAIL}</Text>
              <Text style={[typography.heading, { color: white, alignSelf: 'stretch', textAlign: 'center' }]}>{item.details[item.stage] + HAND_TAIL}</Text>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Text style={[typography.title, { color: gold, fontSize: 68, lineHeight: 76, fontVariant: ['lining-nums'], paddingRight: 4 }]}>{String(left)}</Text>
              <Text style={[typography.stampLarge, { color: white }]}>{(left === 1 ? 'DAY TO GO' : 'DAYS TO GO') + HAND_TAIL}</Text>
            </View>
          )}
          {!final ? (
            // A chunky bar filling toward the upgrade, a light stripe along its top like a glossy sweet.
            <View style={{ width: '78%', height: 20, borderRadius: 10, backgroundColor: withAlpha(white, 0.14), overflow: 'hidden' }}>
              <Animated.View style={[{ height: '100%', borderRadius: 10, backgroundColor: gold, backgroundImage: `linear-gradient(180deg, ${GOLD_LIGHT} 0%, ${gold} 55%, ${deep} 100%)` }, barStyle]}>
                <View style={{ position: 'absolute', left: 6, right: 6, top: 4, height: 4, borderRadius: 2, backgroundColor: withAlpha(white, 0.55) }} />
              </Animated.View>
            </View>
          ) : null}
          {!earned && !final ? (
            <Text style={[typography.printItalic, { color: withAlpha(white, 0.9), alignSelf: 'stretch', textAlign: 'center' }]}>{`to ${item.details[item.stage + 1] ?? ''} · come back tomorrow` + HAND_TAIL}</Text>
          ) : null}
        </Animated.View>

        <Animated.View style={[{ alignSelf: 'stretch' }, wordsStyle]}>
          <ContinueButton onPress={onDone} />
        </Animated.View>
      </View>
      {burst > 0 ? <Confetti colors={CONFETTI} burstKey={burst} /> : null}
    </Modal>
  );
}

/** Twelve soft rays fanning out from the centre (drawn once; only the view turns). */
function Rays({ size, color }: { size: number; color: string }) {
  const c = size / 2;
  const rays = 12;
  const d = Array.from({ length: rays }, (_, i) => {
    const a = (i / rays) * Math.PI * 2;
    const w = Math.PI / rays / 2.2;
    const p = (t: number) => `${c + Math.cos(t) * c} ${c + Math.sin(t) * c}`;
    return `M${c} ${c} L${p(a - w)} L${p(a + w)} Z`;
  }).join(' ');
  return (
    <Svg width={size} height={size}>
      <Path d={d} fill={color} opacity={0.22} />
    </Svg>
  );
}

function Spark({ i, swap, reach, color }: { i: number; swap: { get: () => number }; reach: number; color: string }) {
  const a = (i / SPARKS) * Math.PI * 2 + (i % 2) * 0.3;
  const far = reach * (i % 3 === 0 ? 1 : 0.75);
  const style = useAnimatedStyle(() => {
    const p = interpolate(swap.get(), [0.05, 0.9], [0, 1], Extrapolation.CLAMP);
    return {
      opacity: p <= 0 || p >= 1 ? 0 : 1 - p,
      transform: [{ translateX: Math.cos(a) * far * p }, { translateY: Math.sin(a) * far * p }, { scale: 0.6 + (1 - p) * 0.8 }, { rotate: `${p * 180}deg` }],
    };
  });
  return <Animated.Text pointerEvents="none" style={[{ position: 'absolute', fontSize: 22, color }, style]}>✦</Animated.Text>;
}

/**
 * Continue as a book's colophon, the user's pick (2026-12-14): an italic gold "Continue" between two gilt rules that
 * fade out to either side, no box. The whole row is the tap target; it dips like every button.
 */
function ContinueButton({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  const rule = (to: 'left' | 'right') => ({ flex: 1, height: 1, backgroundImage: `linear-gradient(to ${to}, ${withAlpha(GOLD, 0.9)}, transparent)` });
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel="Continue" onPress={onPress} style={{ marginHorizontal: theme.spacing.lg }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <View style={rule('left')} />
        <Text style={[theme.typography.title, { color: GOLD_LIGHT, fontSize: 28, lineHeight: 36, paddingRight: 4 }]}>Continue</Text>
        <View style={rule('right')} />
      </View>
    </PressableScale>
  );
}
