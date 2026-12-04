import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '../theme';
import { withAlpha } from '../theme/yearColors';
import { Stitches } from './PaperTabs';
import { PressableScale } from './PressableScale';
import { Raster } from './scrapbook/Raster';
import { Texture } from './scrapbook/Texture';
import { BarButton, useInkCard } from './Screen';

/** Opens fast and settles dead still; closes a little quicker. */
const OPEN = { duration: 300, easing: Easing.bezier(0.16, 1, 0.3, 1) };
const CLOSE = { duration: 200, easing: Easing.bezier(0.4, 0, 1, 1) };
/** Each choice leaves the button a moment after the one before it. */
const STAGGER_MS = 45;

interface Choice {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}

/**
 * Chat's "Add friend": a round stitched button (a person with a +) at the bottom right, under the thumb, like search on
 * the other pages. Tap it and its choices (Scan, My code) rise out of it one after another, each sliding up from behind
 * the button and growing to full size, while the page dims a little; the button turns into a ×. Tap a choice, the ×, the page, or back, and they tuck back in.
 */
export function AddFriendDial({ bottom, choices }: { bottom: number; choices: readonly Choice[] }) {
  const theme = useTheme();
  const bar = useInkCard();
  const { colors, typography, spacing, sizes, control } = theme;
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const t = useSharedValue(0);
  // The same size as the round search button on the other pages.
  const h = Math.round((control.height + control.stitchInset * 2) * 0.8);

  useEffect(() => {
    t.set(reduce ? (open ? 1 : 0) : withTiming(open ? 1 : 0, open ? OPEN : CLOSE));
    if (!open) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen(false);
      return true;
    });
    return () => back.remove();
  }, [open, reduce, t]);

  const veil = useAnimatedStyle(() => ({ opacity: t.get() }));
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${t.get() * 90}deg` }] }));
  const pick = (c: Choice) => {
    setOpen(false);
    c.onPress();
  };

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {/* The page dims a little behind the choices; a tap on it closes them. */}
      <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(colors.desk, 0.6) }, veil]}>
        <Pressable accessibilityLabel="Close" onPress={() => setOpen(false)} style={StyleSheet.absoluteFill} />
      </Animated.View>

      <View pointerEvents="box-none" style={{ position: 'absolute', right: spacing.gutter, bottom, alignItems: 'flex-end', gap: spacing.sm }}>
        {choices.map((c, i) => (
          <Spread key={c.key} t={t} index={choices.length - 1 - i} step={h + spacing.sm} open={open} delay={(choices.length - 1 - i) * STAGGER_MS}>
            <PressableScale accessibilityRole="button" accessibilityLabel={c.label} onPress={() => pick(c)} disabled={!open}>
              <Pill height={h}>
                <Ionicons name={c.icon} size={sizes.icon} color={bar.ink} />
                <Text style={[typography.label, { color: bar.ink }]}>{`${c.label} `}</Text>
              </Pill>
            </PressableScale>
          </Spread>
        ))}
        <PressableScale accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={open ? 'Close' : 'Add friend'}
          onPress={() => setOpen((o) => !o)}>
          {/* A round button: a person with a +, turning into a × while the choices are out. */}
          <Raster enabled={!open}>
            <BarButton size={h}>
              <Animated.View style={turn}>
                <Ionicons name={open ? 'close' : 'person-add'} size={sizes.icon - 2} color={bar.ink} />
              </Animated.View>
            </BarButton>
          </Raster>
        </PressableScale>
      </View>
    </View>
  );
}

function Pill({ height, children }: { height: number; children: React.ReactNode }) {
  const theme = useTheme();
  const bar = useInkCard();
  const { spacing } = theme;
  // Made like the bottom bar: its paper, grain and gilt rule.
  return (
    <View style={{
      height, borderRadius: height / 2, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.lg + 2,
      backgroundColor: bar.bg, boxShadow: theme.shadow(undefined, 1.6), overflow: 'hidden',
    }}>
      <Texture kind="paper" opacity={bar.texture} radius={height / 2} />
      <Stitches radius={height / 2} />
      {children}
    </View>
  );
}

/** One choice: rises from behind the button to its place in the column, growing from small, a beat after the one below. */
function Spread({ t, index, step, open, delay, children }: { t: SharedValue<number>; index: number; step: number; open: boolean; delay: number; children: React.ReactNode }) {
  const own = useSharedValue(0);
  useEffect(() => {
    // Opening, the nearest leaves first; closing, all tuck back at once.
    own.set(open ? withDelay(delay, withTiming(1, OPEN)) : withTiming(0, CLOSE));
  }, [open, delay, own]);
  const style = useAnimatedStyle(() => {
    const k = Math.min(own.get(), t.get() > 0 ? 1 : 0);
    return {
      opacity: interpolate(k, [0, 0.5, 1], [0, 1, 1]),
      transform: [{ translateY: (1 - k) * step * (index + 1) }, { scale: interpolate(k, [0, 1], [0.6, 1]) }],
    };
  });
  return <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[{ transformOrigin: 'right bottom' }, style]}>{children}</Animated.View>;
}
