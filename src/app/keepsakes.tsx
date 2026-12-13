import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, Pressable, SectionList, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DiaryDock } from '../components/DiaryDock';
import { SectionLabel } from '../components/ListParts';
import { MemoryKeepsake } from '../components/MemoryKeepsake';
import { PressableScale } from '../components/PressableScale';
import { BarCard, HAND_TAIL, PageFooter, PageHeader, usePageContentStyle, useInkCard } from '../components/Screen';
import { PaperBackground } from '../components/scrapbook/PaperBackground';
import { Raster } from '../components/scrapbook/Raster';
import { EASE_OUT, EASE_IN_OUT } from '../components/transitions';
import { useAllEntries, useToday } from '../hooks/useData';
import { tapHaptic } from '../lib/haptics';
import { keepsakeKind, keepsakeLine, monthlyKeepsakes, type MonthlyKeepsake } from '../lib/memoryKeepsakes';
import { monthName } from '../lib/yearSpread';
import { useTheme } from '../theme';

/** Where a keepsake was picked up from (its place in the window). */
interface Picked {
  item: MonthlyKeepsake;
  x: number;
  y: number;
  w: number;
}

const keyOf = (item: MonthlyKeepsake) => `${item.year}-${item.month}`;
/** The padding round each drawing in its card (it measures with it). */
const SPOT_PAD = 6;
const NEXT_NAME = { diary: 'a gilt diary', cupboard: 'a mantel clock', portrait: 'a portrait frame' } as const;
type KeepsakeRow = { key: string; items: MonthlyKeepsake[] };

/**
 * Your keepsakes: this month's, being built a part for every day you write, big at the top; then every month
 * before it, placed where it lives (finished or as far as it got), by year. Tap one to pick it up.
 */
export default function KeepsakesScreen() {
  const theme = useTheme();
  const { typography, spacing, colors } = theme;
  const bar = useInkCard();
  const today = useToday();
  const { width } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const { data: entries } = useAllEntries();
  const all = useMemo(() => monthlyKeepsakes(entries?.map((entry) => entry.localDate) ?? [], today), [entries, today]);
  const current = all[0];
  const years = useMemo(() => {
    const groups = new Map<number, MonthlyKeepsake[]>();
    for (const item of all.slice(1)) {
      const group = groups.get(item.year) ?? [];
      group.push(item);
      groups.set(item.year, group);
    }
    return Array.from(groups, ([year, items]) => {
      const data: KeepsakeRow[] = [];
      for (let index = 0; index < items.length; index += 2) {
        const first = items[index];
        if (first) data.push({ key: keyOf(first), items: items.slice(index, index + 2) });
      }
      return { key: String(year), year, data };
    });
  }, [all]);
  const finished = all.filter((item) => item.earned).length;
  const content = usePageContentStyle({ thumbBar: true, gap: false });
  const cell = Math.floor((width - (spacing.gutter + spacing.xs) * 2 - spacing.md) / 2);
  const heroSize = Math.min(210, width * 0.52);
  const [picked, setPicked] = useState<Picked | null>(null);
  const spots = useRef(new Map<string, ComponentRef<typeof View>>());
  /** The lifted keepsake's put-down, so Back in the bar sets it down the same way a tap does. */
  const putDownRef = useRef<() => void>(() => setPicked(null));

  const pickUp = (item: MonthlyKeepsake) => {
    const at = spots.current.get(keyOf(item));
    if (!at) return;
    tapHaptic();
    at.measureInWindow((x: number, y: number, w: number) => {
      if (w > 0) setPicked({ item, x, y, w });
    });
  };
  const spot = (item: MonthlyKeepsake, size: number) => (
    // Left empty while it's up, so it looks lifted out of its place.
    <View ref={(v) => { if (v) spots.current.set(keyOf(item), v); else spots.current.delete(keyOf(item)); }}
      collapsable={false} style={{ opacity: picked && keyOf(picked.item) === keyOf(item) ? 0 : 1 }}>
      <Raster><View style={{ padding: SPOT_PAD }}><MemoryKeepsake item={item} size={size} /></View></Raster>
    </View>
  );
  const next = current ? keepsakeKind((current.month % 12) + 1) : null;
  const header = (
    <View style={{ gap: spacing.xxl }}>
      <PageHeader accent={colors.gilt} title="Charms" count={finished || undefined} />
      {current ? (
        <PressableScale onPress={() => pickUp(current)} accessibilityRole="button" accessibilityLabel={`${monthName(current.month)}'s ${current.title}: ${keepsakeLine(current)}. Pick it up`}>
          <BarCard style={{ alignItems: 'center', paddingVertical: spacing.lg, paddingHorizontal: spacing.lg, gap: spacing.sm }}>
            <Text style={[typography.stamp, { color: bar.muted, alignSelf: 'stretch', textAlign: 'center' }]}>{`${monthName(current.month).toUpperCase()} · IN THE MAKING`}</Text>
            {spot(current, heroSize)}
            <Text style={[typography.heading, { color: bar.ink, alignSelf: 'stretch', textAlign: 'center' }]}>{`${current.title}${HAND_TAIL}`}</Text>
            <Text style={[typography.caption, { color: bar.muted, alignSelf: 'stretch', textAlign: 'center' }]}>{`${keepsakeLine(current)} `}</Text>
            {next ? <Text style={[typography.small, { color: bar.muted, alignSelf: 'stretch', textAlign: 'center', opacity: 0.8 }]}>{`Next month: ${NEXT_NAME[next]} `}</Text> : null}
          </BarCard>
        </PressableScale>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk waitForTexture />
      <View style={{ flex: 1, paddingTop: top }} accessibilityElementsHidden={!!picked} importantForAccessibility={picked ? 'no-hide-descendants' : 'auto'}>
        <SectionList
          sections={years}
          contentContainerStyle={[content, { paddingTop: spacing.lg }]}
          initialNumToRender={3}
          windowSize={5}
          removeClippedSubviews={false}
          stickySectionHeadersEnabled={false}
          scrollEnabled={!picked}
          ListHeaderComponent={header}
          renderSectionHeader={({ section }) => <View style={{ marginTop: spacing.xxl }}><SectionLabel title={String(section.year)} /></View>}
          renderItem={({ item: row, index }) => (
            <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: index === 0 ? 0 : spacing.md }}>
              {row.items.map((item) => (
                <PressableScale key={keyOf(item)} style={{ width: cell }} onPress={() => pickUp(item)} accessibilityRole="button"
                  accessibilityLabel={`${monthName(item.month)} ${item.year}, ${item.title}: ${keepsakeLine(item)}. Pick it up`}>
                  <BarCard style={{ alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.md, paddingHorizontal: spacing.sm }}>
                    {spot(item, cell * 0.62)}
                    <Text style={[typography.label, { color: bar.ink, alignSelf: 'stretch', textAlign: 'center' }]}>{`${monthName(item.month)} `}</Text>
                    <Text numberOfLines={2} style={[typography.small, { color: bar.muted, alignSelf: 'stretch', textAlign: 'center' }]}>
                      {item.earned ? `Complete · ${item.title.toLowerCase()}` : `${item.progress} of ${item.goal} · ${item.title.toLowerCase()}`}
                    </Text>
                  </BarCard>
                </PressableScale>
              ))}
            </View>
          )}
          ListFooterComponent={<View style={{ marginTop: spacing.xxl }}><PageFooter label="the charms" /></View>}
        />
        <DiaryDock actions={[{ key: 'back', label: 'Back', icon: 'chevron-back', onPress: () => (picked ? putDownRef.current() : router.back()) }]} />
      </View>
      {picked ? <LiftedKeepsake key={keyOf(picked.item)} picked={picked} onDown={() => setPicked(null)} downRef={putDownRef} /> : null}
    </View>
  );
}

/**
 * The picked-up keepsake: it rises from its place to the middle of the screen in a little arc, drawn at its big size
 * so it stays sharp, and lands with a soft rock; its month and how far it got fade in under it. Tap anywhere (or
 * Back) and it goes back down to its place.
 */
function LiftedKeepsake({ picked, onDown, downRef }: { picked: Picked; onDown: () => void; downRef: React.RefObject<() => void> }) {
  const theme = useTheme();
  const { colors, typography, spacing, motion } = theme;
  const lift = motion.charmLift;
  const reduceMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const big = Math.min(width * 0.72, 300);
  const left = (width - big) / 2;
  const top = (height - big) / 2 - spacing.xxl * 1.5;
  const small = picked.w - SPOT_PAD * 2;
  const dx = picked.x + picked.w / 2 - (left + big / 2);
  const dy = picked.y + picked.w / 2 - (top + big / 2);
  const startScale = small / big;
  const across = dx === 0 ? 1 : -Math.sign(dx);

  const t = useSharedValue(0);
  const rock = useSharedValue(0);
  // A ref, not state: a re-render as it starts down made the first frames of the put-down stutter.
  const leaving = useRef(false);

  useEffect(() => {
    t.set(withTiming(1, { duration: reduceMotion ? 180 : lift.upMs, easing: EASE_OUT }));
    if (!reduceMotion) {
      // It leans into the move and settles with a little rock as it lands.
      rock.set(withTiming(across * 5, { duration: lift.upMs * 0.7, easing: EASE_OUT }, () => {
        rock.set(withSpring(0, { damping: lift.swingDamping * 2.2, stiffness: lift.swingStiffness * 1.6 }));
      }));
    }
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const putDown = () => {
    if (leaving.current) return;
    leaving.current = true;
    rock.set(withTiming(0, { duration: 120 }));
    t.set(withTiming(0, { duration: reduceMotion ? 150 : lift.downMs, easing: EASE_IN_OUT }, (done) => {
      if (done) runOnJS(onDown)();
    }));
  };

  useEffect(() => {
    downRef.current = putDown;
  });
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      putDown();
      return true;
    });
    return () => sub.remove();
  });

  const scrim = useAnimatedStyle(() => ({ opacity: t.get() }));
  const words = useAnimatedStyle(() => ({ opacity: Math.max(0, (t.get() - 0.6) / 0.4), transform: [{ translateY: (1 - t.get()) * 12 }] }));
  const lifted = useAnimatedStyle(() => {
    const p = t.get();
    const arc = reduceMotion ? 0 : Math.sin(Math.PI * p) * spacing.xxl;
    return {
      opacity: reduceMotion ? p : 1,
      transform: [
        { translateX: dx * (1 - p) },
        { translateY: dy * (1 - p) - arc },
        { rotate: `${rock.get()}deg` },
        { scale: startScale + (1 - startScale) * p },
      ],
    };
  });
  const { item } = picked;

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, scrim]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={putDown} accessibilityRole="button" accessibilityLabel="Put it down" />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left, top, width: big, height: big }, lifted]}>
        {/* One texture, only moved and scaled: drawn live it re-painted every frame on the way down. */}
        <Raster><MemoryKeepsake item={item} size={big} /></Raster>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: spacing.gutter, right: spacing.gutter, top: top + big + spacing.xl, gap: spacing.xs }, words]}>
        <Text style={[typography.title, { color: colors.paperWhite, textAlign: 'center', fontVariant: ['lining-nums'] }]}>{`${monthName(item.month)} ${item.year} `}</Text>
        <Text style={[typography.label, { color: colors.paperWhite, textAlign: 'center' }]}>{`${item.title} `}</Text>
        <Text style={[typography.caption, { color: colors.paperWhite, textAlign: 'center', opacity: 0.85 }]}>{`${keepsakeLine(item)} `}</Text>
      </Animated.View>
    </View>
  );
}
