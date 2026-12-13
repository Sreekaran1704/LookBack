import { keepsakeTargets, homeScroll, yearsScroll } from './keepsakeTargets';
import { router } from 'expo-router';
import { scheduleOnRN } from 'react-native-worklets';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useAllEntries, useShowKeepsakes } from '../hooks/useData';
import { parseLocalDate, type LocalDate } from '../lib/dates';
import { keepsakeHome, monthlyKeepsake } from '../lib/memoryKeepsakes';
import { monthName } from '../lib/yearSpread';
import { ENAMELS, GOLD, GOLD_LIGHT } from '../theme/keepsake';
import { useTheme } from '../theme';
import { PillButton } from './Buttons';
import { MemoryKeepsake } from './MemoryKeepsake';
import { HAND_TAIL, Panel, useInkCard } from './Screen';
import { Confetti } from './scrapbook/Confetti';
import { EASE_OUT, sheetIn } from './transitions';

const listeners = new Set<(date: LocalDate) => void>();
const CONFETTI = [GOLD_LIGHT, GOLD, ...ENAMELS.slice(0, 3)];
/** The words wait until the new part has landed in its place (MemoryKeepsake's `setIn`, ~1.2 s), then rise in. */
const WORDS_AT_MS = 1150;
const wordsIn = (reduceMotion: boolean, step: number) =>
  reduceMotion ? FadeIn.duration(200) : FadeInDown.delay(WORDS_AT_MS + step * 140).duration(420).easing(EASE_OUT);

/** After a new page is saved: show the part it set on this month's keepsake. */
export function revealKeepsake(date: LocalDate) {
  listeners.forEach((listener) => listener(date));
}

/** Mounted once in the root layout: shows the reveal whenever `revealKeepsake` asks. */
export function KeepsakeRevealHost() {
  const [date, setDate] = useState<LocalDate | null>(null);
  useEffect(() => {
    listeners.add(setDate);
    return () => {
      listeners.delete(setDate);
    };
  }, []);
  if (!date) return null;
  return <KeepsakeReveal date={date} onDone={() => setDate(null)} />;
}

/**
 * The part today's page set: this month's keepsake drawn big with the new stud / hour mark / pearl dropping into its
 * place with a glint ("The 5th gilt stud is set"), how far it has got, and, on the day it's finished, confetti and
 * where it will live.
 */
function KeepsakeReveal({ date, onDone }: { date: LocalDate; onDone: () => void }) {
  const { spacing, typography, colors } = useTheme();
  const bar = useInkCard();
  const reduceMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const { data: entries } = useAllEntries();
  const { year, month, day } = parseLocalDate(date);
  // The page was just saved: count it even if the store hasn't caught up yet.
  const dates = (entries ?? []).map((entry) => entry.localDate);
  const item = monthlyKeepsake(dates.includes(date) ? dates : [...dates, date], year, month, date);
  const canPlace = useShowKeepsakes() && item.earned;
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    if (reduceMotion || !item.earned) return;
    const t = setTimeout(() => setBurst(1), 1300);
    return () => clearTimeout(t);
  }, [reduceMotion, item.earned]);
  const size = Math.min(220, width - spacing.gutter * 2 - spacing.xxl * 2);
  const source = useRef<ComponentRef<typeof View>>(null);
  const [placing, setPlacing] = useState(false);
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);
  const target = useSharedValue({ dx: 0, dy: 0, scale: 1 });
  const progress = useSharedValue(0);
  const backdrop = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, progress.get() * 2.5) }));
  const travel = useAnimatedStyle(() => {
    const t = progress.get();
    const { dx, dy, scale } = target.get();
    return { transform: [{ translateX: dx * t }, { translateY: dy * t - 28 * Math.sin(t * Math.PI) }, { scale: 1 + (scale - 1) * t }] };
  });

  useEffect(() => {
    if (!placing) return;
    const portrait = item.kind === 'portrait';
    const scroll = portrait ? homeScroll : yearsScroll;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    // Wait for the pager to settle and verify two consecutive measurements.
    let previous = '';
    function locate() {
      if (!active) return;
      scroll.current?.scrollTo({ y: 0, animated: false });
      timer = setTimeout(locate, 75);
      keepsakeTargets[item.kind].current?.measureInWindow((x, y, w, h) => {
        if (!active || !w || !h || x < 0 || y < 0 || x + w > width || y + h > height) return;
        const point = [x, y, w, h].join(',');
        if (point !== previous) { previous = point; return; }
        clearTimeout(timer);
        source.current?.measureInWindow((sx, sy, sw, sh) => {
          if (!active || !sw || !sh) return;
          const cx = sx + sw / 2;
          const cy = sy + sh / 2;
          target.set({ dx: x + w / 2 - cx, dy: y + h / 2 - cy, scale: h / size });
          setStart({ x: cx - size / 2, y: cy - size / 2 });
        });
      });
    }
    timer = setTimeout(locate, 160);
    const fallback = setTimeout(onDone, 2100);
    return () => { active = false; clearTimeout(timer); clearTimeout(fallback); };
  }, [placing, item.kind, height, width, size, target, onDone]);

  useEffect(() => {
    if (start) progress.set(withTiming(1, { duration: 620, easing: EASE_OUT }, (done) => { if (done) scheduleOnRN(onDone); }));
  }, [start, progress, onDone]);

  function place() {
    if (!canPlace || placing) return onDone();
    router.navigate(item.kind === 'portrait' ? '/' : '/years');
    if (reduceMotion) {
      const dest = item.kind === 'portrait' ? homeScroll : yearsScroll;
      dest.current?.scrollTo({ y: 0, animated: false });
      onDone();
    } else setPlacing(true);
  }

  const left = item.goal - day;
  // Short and plain: what today added, then how far the month has got.
  const heading = item.earned ? `${monthName(month)} is finished` : `${/^[aeiouh]/i.test(item.part) ? 'An' : 'A'} ${item.part} for today`;
  const caption = item.earned
    ? canPlace ? `It goes ${keepsakeHome(item)}.` : 'Saved in your keepsakes.'
    : `${item.progress} of ${item.goal} ${item.part}s${left > 0 ? ` · ${left} ${left === 1 ? 'day' : 'days'} to go` : ''}`;

  return (
    <Modal visible transparent animationType={reduceMotion ? 'none' : 'fade'} statusBarTranslucent navigationBarTranslucent onRequestClose={onDone}>
      <Animated.View pointerEvents={placing ? "none" : "auto"} style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, backdrop]}>
        <Pressable accessibilityLabel="Close" onPress={onDone} style={StyleSheet.absoluteFill} />
        <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'center', padding: spacing.gutter }}>
          <Animated.View entering={sheetIn(reduceMotion)}>
            <Panel bar style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg }}>
              <Text style={[typography.stamp, { color: bar.muted, alignSelf: 'stretch', textAlign: 'center' }]}>
                {`${monthName(month).toUpperCase()} · ${item.title.toUpperCase()} `}
              </Text>
              <View ref={source} collapsable={false} style={{ paddingVertical: spacing.md, opacity: start ? 0 : 1 }} accessible accessibilityLabel={heading}>
                <MemoryKeepsake item={item} size={size} fresh={reduceMotion ? undefined : day} />
              </View>
              <Animated.View entering={wordsIn(reduceMotion, 0)} style={{ alignSelf: 'stretch' }}>
                <Text style={[typography.heading, { color: bar.ink, textAlign: 'center' }]}>
                  {heading}
                  {HAND_TAIL}
                </Text>
              </Animated.View>
              <Animated.View entering={wordsIn(reduceMotion, 1)} style={{ alignSelf: 'stretch' }}>
                <Text style={[typography.caption, { color: bar.muted, textAlign: 'center' }]}>{`${caption} `}</Text>
              </Animated.View>
              <View style={{ alignSelf: 'stretch', marginTop: spacing.sm }}>
                <PillButton label={canPlace ? item.kind === 'portrait' ? 'Frame my portrait' : item.kind === 'diary' ? 'Attach to diary' : 'Place on shelf' : 'Lovely'} icon="checkmark" tone="dark" onPress={place} large />
              </View>
            </Panel>
          </Animated.View>
        </View>
        {item.earned ? <Confetti colors={CONFETTI} burstKey={burst} /> : null}
      </Animated.View>
      {start ? <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: start.x, top: start.y, width: size, height: size }, travel]}>
        <MemoryKeepsake item={item} size={size} />
      </Animated.View> : null}
    </Modal>
  );
}
