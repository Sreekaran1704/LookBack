import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Dimensions, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { charmNews, describe, type Charm } from '../lib/charmCollection';
import { charmLandHaptic, liftHaptic, rewardHaptic, setDownHaptic } from '../lib/haptics';
import { monthName } from '../lib/yearSpread';
import { useTheme, withAlpha } from '../theme';
import { Modal } from './AppColumn';
import { CharmBar } from './CharmBar';
import { CharmInRow, WITH_FACE } from './KeepsakeReveal';
import { afterCalmFrames } from './calmFrames';
import { charmAway, charmSpot } from './keepsakeTargets';
import { PressableScale } from './PressableScale';
import { HAND_TAIL } from './Screen';
import { EASE_IN_OUT, EASE_OUT } from './transitions';

/** Today's part is set once the charm has landed; its words and the bar follow while it settles. */
const SET_MS = 320;
const WORDS_MS = 260;
/** The longest the lift waits for the charm's first draw to land. */
const CALM_MAX_MS = 240;

/**
 * The last step of sealing a letter (2026-12-24): the letter is back in the diary, and this month's charm lifts out of its own place on Home's Stamps card, as
 * it was yesterday. Today's part is set into it where you can see it (on the day a form arrives, the new form takes the old one's place), one line says what
 * comes next, and it goes back to where it lives. No rays, no bounce: it only ever comes from its place and returns to it (CLAUDE.md, "Motion as spatial
 * logic"). Where that place isn't in sight it simply appears. Reduce motion: it fades in, already as it is today.
 */
export function CharmUpgrade({ item, today, onDone }: { item: Charm; today: string; onDone: () => void }) {
  const { colors, typography, spacing, motion } = useTheme();
  const reduce = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const size = Math.min(width - spacing.gutter * 4, height * 0.36);
  const before = item.progress > 1 ? describe({ ...item, days: item.days.slice(0, -1) }) : null;
  const arrives = !before || before.stage !== item.stage;
  const news = charmNews(item, today);

  const rest = useRef<ComponentRef<typeof View>>(null);
  const started = useRef(false);
  const leaving = useRef(false);
  const cancel = useRef<(() => void) | null>(null);
  const [landed, setLanded] = useState(reduce);
  const from = useSharedValue({ x: 0, y: 0, scale: 0.94, placed: false });
  const up = useSharedValue(0);
  const set = useSharedValue(reduce || !before ? 1 : 0);
  const words = useSharedValue(0);
  const upMs = reduce ? motion.imageFadeMs : motion.charmLift.upMs;

  useEffect(() => () => {
    cancel.current?.();
    charmAway.set(0);
  }, []);

  const land = () => {
    setLanded(true);
    (arrives ? rewardHaptic : charmLandHaptic)();
  };
  const start = () => {
    if (started.current) return;
    started.current = true;
    const go = () => {
      cancel.current = afterCalmFrames(() => {
        if (leaving.current) return;
        if (from.get().placed) charmAway.set(1);
        liftHaptic();
        up.set(withTiming(1, { duration: upMs, easing: EASE_OUT }));
        // Felt as it is set in, a moment before the picture has fully changed.
        set.set(withDelay(upMs, withTiming(1, { duration: reduce ? 1 : SET_MS, easing: EASE_OUT })));
        words.set(withDelay(upMs, withTiming(1, { duration: WORDS_MS, easing: EASE_OUT }, (done) => { if (done) scheduleOnRN(land); })));
      }, CALM_MAX_MS);
    };
    const [spot, own] = [charmSpot.current, rest.current];
    if (!spot || !own || reduce) return go();
    spot.measureInWindow((x, y, w, h) => {
      const seen = w > 0 && y >= 0 && y + h <= Dimensions.get('window').height;
      if (!seen) return go();
      own.measureInWindow((ox, oy, ow, oh) => {
        from.set({ x: x + w / 2 - (ox + ow / 2), y: y + h / 2 - (oy + oh / 2), scale: w / Math.max(1, ow), placed: true });
        go();
      });
    });
  };
  const leave = () => {
    if (leaving.current) return;
    leaving.current = true;
    const home = () => {
      if (from.get().placed) setDownHaptic();
      charmAway.set(0);
      onDone();
    };
    words.set(withTiming(0, { duration: 120 }));
    up.set(withTiming(0, { duration: reduce ? motion.imageFadeMs : motion.charmLift.downMs, easing: EASE_IN_OUT }, (done) => { if (done) scheduleOnRN(home); }));
  };

  const deskStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, up.get() * 1.6) }));
  const arc = spacing.xxl;
  const charmStyle = useAnimatedStyle(() => {
    const [t, f] = [up.get(), from.get()];
    return {
      opacity: f.placed ? 1 : t,
      transform: [{ translateX: f.x * (1 - t) }, { translateY: f.y * (1 - t) - (f.placed ? Math.sin(Math.PI * t) * arc : 0) }, { scale: f.scale + (1 - f.scale) * t }],
    };
  });
  // The picture before gives way only once the new one is nearly there, so what stays the same never dims.
  const wasStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, (1 - set.get()) * 3) }));
  const isStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, set.get() * 1.5) }));
  const wordsStyle = useAnimatedStyle(() => ({ opacity: words.get(), transform: [{ translateY: (1 - words.get()) * spacing.sm }] }));
  const centred = { alignSelf: 'stretch', textAlign: 'center' } as const;

  return (
    <Modal visible transparent animationType="none" onRequestClose={leave}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.desk }, deskStyle]} />
      <Pressable accessible={false} onPress={() => landed && leave()} style={{ flex: 1, justifyContent: 'center', paddingTop: insets.top, paddingBottom: insets.bottom + spacing.xxl, paddingHorizontal: spacing.gutter * 2, gap: spacing.xl }}>
        <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
          <View ref={rest} collapsable={false} onLayout={start} style={{ width: size, height: size }}>
            <Animated.View renderToHardwareTextureAndroid style={[{ width: size, height: size }, charmStyle]}>
              {before ? <Animated.View style={[StyleSheet.absoluteFill, wasStyle]}><CharmInRow item={before} size={size} around={WITH_FACE} /></Animated.View> : null}
              <Animated.View style={[StyleSheet.absoluteFill, isStyle]}><CharmInRow item={item} size={size} around={WITH_FACE} /></Animated.View>
            </Animated.View>
          </View>
        </View>
        <Animated.View accessibilityLiveRegion="polite" style={[{ flex: 1, justifyContent: 'space-between', gap: spacing.xl }, wordsStyle]}>
          <View style={{ gap: spacing.md }}>
            <Text style={[typography.stamp, centred, { color: colors.onDeskMuted }]}>{`${monthName(item.month)}’s ${item.title}`.toUpperCase() + HAND_TAIL}</Text>
            <Text style={[typography.title, centred, { color: colors.giltBright }]}>{news.main.replace(/ (in) (\d+) /, ' $1\u00a0$2\u00a0') + HAND_TAIL}</Text>
            {news.note ? <Text style={[typography.print, centred, { color: colors.onDesk }]}>{news.note}</Text> : null}
            <View style={{ marginTop: spacing.sm }}><CharmBar item={item} today={today} ground={colors.desk} after={upMs + WORDS_MS} /></View>
          </View>
          <Colophon label="Put it back" onPress={leave} />
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

/** A book's colophon as a button, the user's pick (2026-12-14): italic between two fine rules that fade out to either side, no box. The whole row is the button. */
function Colophon({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors, spacing, typography } = useTheme();
  const rule = (to: 'left' | 'right') => <View style={{ flex: 1, height: 1, backgroundImage: `linear-gradient(to ${to}, ${colors.gilt}, ${withAlpha(colors.gilt, 0)})` }} />;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md }}>
        {rule('left')}
        <Text style={[typography.heading, { color: colors.giltBright }]}>{label + HAND_TAIL}</Text>
        {rule('right')}
      </View>
    </PressableScale>
  );
}
