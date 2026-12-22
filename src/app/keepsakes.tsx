import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  BackHandler,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useWindowDimensions } from "../hooks/useWindowDimensions";
import Animated, {
  type SharedValue,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PillButton } from "../components/Buttons";
import { DiaryDock } from "../components/DiaryDock";
import {
  CharmInPlace,
  CharmNext,
  untilNext,
  writtenToday,
} from "../components/KeepsakeReveal";
import { SectionLabel } from "../components/ListParts";
import { PressableScale } from "../components/PressableScale";
import {
  BarCard,
  HAND_TAIL,
  PageHeader,
  usePageContentStyle,
  useInkCard,
} from "../components/Screen";
import { PaperBackground } from "../components/scrapbook/PaperBackground";
import { Raster } from "../components/scrapbook/Raster";
import { EASE_IN_OUT, EASE_OUT } from "../components/transitions";
import { useCharms } from "../hooks/useCharms";
import { useToday } from "../hooks/useData";
import { charmProgress, type Charm } from "../lib/charmCollection";
import { liftHaptic, setDownHaptic } from "../lib/haptics";
import { monthName } from "../lib/yearSpread";
import { useTheme, withAlpha } from "../theme";

/** Where a charm was picked up from (its place in the window). */
interface Picked {
  key: string;
  x: number;
  y: number;
  w: number;
}

/** The padding round each drawing in its card (it measures with it). */
const SPOT_PAD = 6;
const CENTRED = { alignSelf: "stretch", textAlign: "center" } as const;
const PLACE = [
  "Place on shelf",
  "Attach to diary",
  "Wear on portrait",
  "Add to cassettes",
];
type CharmRow = { key: string; items: Charm[] };

/**
 * How far a charm has got, in a few words. This month's, before today's page, says how near its next form is; once
 * today is written `CharmNext` shows what that form is instead.
 */
const lineFor = (item: Charm, today = "") => {
  const next =
    today.slice(0, 7) === item.key && !writtenToday(item, today)
      ? untilNext(item)
      : null;
  return next
    ? `${item.details[item.stage]} · ${next}`
    : `${item.details[item.stage]} · ${item.progress} of ${item.goal}`;
};

/**
 * This month's charm, how far along: a gilt bar filling with the days written, a notch at each form it unlocks (lit once
 * reached). No words under it (the user's call): the counts are for screen readers only (`charmProgress`, tested).
 */
function CharmProgress({ item, today }: { item: Charm; today: string }) {
  const { spacing, colors } = useTheme();
  const bar = useInkCard();
  const p = charmProgress(item, today);
  const next = p.next === null ? "every form unlocked"
    : p.reachable ? `next form in ${p.toNext}` : `next form needs ${p.toNext}, ${p.daysLeft} left`;
  return (
    <View style={{ alignSelf: "stretch", gap: spacing.sm, marginTop: spacing.xs }}
      accessibilityLabel={`${p.written} of ${p.goal} days written, ${p.daysLeft} days left to write, ${next}`}>
      <View style={{ height: 14, justifyContent: "center" }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: withAlpha(colors.gilt, 0.22), overflow: "hidden" }}>
          <View style={{ width: `${(p.written / p.goal) * 100}%`, height: 4, backgroundColor: colors.giltBright }} />
        </View>
        {item.milestones.map((m) => {
          const lit = p.written >= m;
          return (
            <View key={m} style={{ position: "absolute", left: `${(m / p.goal) * 100}%`, marginLeft: -7, width: 14, height: 14, borderRadius: 7,
              backgroundColor: lit ? colors.giltBright : bar.bg, borderWidth: 1.5, borderColor: lit ? colors.giltBright : withAlpha(colors.gilt, 0.6) }} />
          );
        })}
      </View>
    </View>
  );
}

/**
 * Your charms, as 1.7.0 laid out its keepsakes: this month's, growing a detail for every day you write, big at the top
 * and shown where it lives (on your portrait, a cassette, the diary, the shelf); then every month before it by year,
 * two to a row. Tap one to pick it up: it lifts to the middle, with how it grows and a button to put it in its place.
 */
export default function KeepsakesScreen() {
  const theme = useTheme();
  const { typography, spacing, colors } = theme;
  const bar = useInkCard();
  const today = useToday();
  const key = today.slice(0, 7);
  const { width } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const { items, error, ready } = useCharms();
  const current = items.find((a) => a.key === key);
  const years = useMemo(() => {
    const groups = new Map<number, Charm[]>();
    for (const item of [...items]
      .filter((a) => a.key !== key)
      .sort((a, b) => b.key.localeCompare(a.key))) {
      groups.set(item.year, [...(groups.get(item.year) ?? []), item]);
    }
    return Array.from(groups, ([year, list]) => {
      const data: CharmRow[] = [];
      for (let i = 0; i < list.length; i += 2)
        data.push({ key: list[i]!.key, items: list.slice(i, i + 2) });
      return { key: String(year), year, data };
    });
  }, [items, key]);
  const content = usePageContentStyle({ thumbBar: true, gap: false });
  const cell = Math.floor(
    (width - (spacing.gutter + spacing.xs) * 2 - spacing.md) / 2,
  );
  // This month's charm is the collectible on show: big.
  const heroSize = Math.min(250, width * 0.62);
  const [picked, setPicked] = useState<Picked | null>(null);
  const spots = useRef(new Map<string, ComponentRef<typeof View>>());
  /** The lifted charm's put-down, so Back in the bar sets it down the same way a tap does. */
  const putDownRef = useRef<() => void>(() => setPicked(null));
  const lifted = picked ? items.find((a) => a.key === picked.key) : undefined;
  // How far the charm is up (0-1), shared with LiftedCharm: the page fades out under it, so its own words never show
  // through the lifted charm's.
  const up = useSharedValue(0);
  const pageStyle = useAnimatedStyle(() => ({ opacity: 1 - 0.94 * up.get() }));

  const pickUp = (item: Charm) => {
    const at = spots.current.get(item.key);
    if (!at) return;
    // (Felt as it lifts: the lifted charm plays its own lift.)
    at.measureInWindow((x: number, y: number, w: number) => {
      if (w > 0) setPicked({ key: item.key, x, y, w });
    });
  };
  const spot = (item: Charm, size: number) => (
    // Left empty while it's up, so it looks lifted out of its place.
    <View
      ref={(v) => {
        if (v) spots.current.set(item.key, v);
        else spots.current.delete(item.key);
      }}
      collapsable={false}
      style={{ opacity: picked?.key === item.key ? 0 : 1 }}
    >
      <Raster>
        <View style={{ padding: SPOT_PAD }}>
          <CharmInPlace item={item} size={size} />
        </View>
      </Raster>
    </View>
  );
  const header = (
    <View style={{ gap: spacing.xxl }}>
      <PageHeader
        accent={colors.gilt}
        title="Charms"
        count={items.length || undefined}
      />
      {error && (
        <Text style={[typography.caption, { color: colors.onDesk }]}>
          Your charms couldn’t be loaded. Reopen LookBack to retry.
        </Text>
      )}
      {current ? (
        <PressableScale
          onPress={() => pickUp(current)}
          accessibilityRole="button"
          accessibilityLabel={`${monthName(current.month)}'s ${current.title}: ${lineFor(current, today)}. Pick it up`}
        >
          <BarCard
            style={{
              alignItems: "center",
              paddingVertical: spacing.lg,
              paddingHorizontal: spacing.lg,
              gap: spacing.sm,
            }}
          >
            <Text
              style={[typography.stamp, CENTRED, { color: bar.muted }]}
            >{`${monthName(current.month).toUpperCase()} · IN THE MAKING`}</Text>
            {spot(current, heroSize)}
            <Text
              style={[typography.heading, CENTRED, { color: bar.ink }]}
            >{`${current.finish} ${current.title.toLowerCase()}${HAND_TAIL}`}</Text>
            <Text
              style={[typography.caption, CENTRED, { color: bar.muted }]}
            >{`${current.details[current.stage]} `}</Text>
            <CharmProgress item={current} today={today} />
            {writtenToday(current, today) ? (
              <CharmNext item={current} ink={bar.muted} />
            ) : null}
          </BarCard>
        </PressableScale>
      ) : ready ? (
        <BarCard
          style={{ alignItems: "center", padding: spacing.xl, gap: spacing.sm }}
        >
          <Text style={[typography.title, CENTRED, { color: bar.ink }]}>?</Text>
          <Text style={[typography.caption, CENTRED, { color: bar.muted }]}>
            Write today to find this month’s charm.
          </Text>
        </BarCard>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk waitForTexture />
      <View
        style={{ flex: 1, paddingTop: top }}
        accessibilityElementsHidden={!!picked}
        importantForAccessibility={picked ? "no-hide-descendants" : "auto"}
      >
        <Animated.View style={[{ flex: 1 }, pageStyle]}>
          <SectionList
            sections={years}
            contentContainerStyle={[content, { paddingTop: spacing.lg }]}
            initialNumToRender={3}
            windowSize={5}
            removeClippedSubviews={false}
            stickySectionHeadersEnabled={false}
            scrollEnabled={!picked}
            ListHeaderComponent={header}
            renderSectionHeader={({ section }) => (
              <View style={{ marginTop: spacing.xxl }}>
                <SectionLabel title={String(section.year)} />
              </View>
            )}
            renderItem={({ item: row, index }) => (
              <View
                style={{
                  flexDirection: "row",
                  gap: spacing.md,
                  marginTop: index === 0 ? 0 : spacing.md,
                }}
              >
                {row.items.map((item) => (
                  <PressableScale
                    key={item.key}
                    style={{ width: cell }}
                    onPress={() => pickUp(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`${monthName(item.month)} ${item.year}, ${item.finish} ${item.title}: ${lineFor(item)}. Pick it up`}
                  >
                    <BarCard
                      style={{
                        alignItems: "center",
                        gap: spacing.xs,
                        paddingVertical: spacing.md,
                        paddingHorizontal: spacing.sm,
                      }}
                    >
                      {spot(item, cell * 0.62)}
                      <Text
                        style={[typography.label, CENTRED, { color: bar.ink }]}
                      >{`${monthName(item.month)} `}</Text>
                      <Text
                        numberOfLines={2}
                        style={[
                          typography.small,
                          CENTRED,
                          { color: bar.muted },
                        ]}
                      >
                        {item.stage === 4
                          ? `Complete · ${item.title.toLowerCase()} `
                          : `${item.progress} of ${item.goal} · ${item.title.toLowerCase()} `}
                      </Text>
                    </BarCard>
                  </PressableScale>
                ))}
              </View>
            )}
            ListFooterComponent={
              <View style={{ marginTop: spacing.xxl }} />
            }
          />
        </Animated.View>
        <DiaryDock
          actions={[
            {
              key: "back",
              label: "Back",
              icon: "chevron-back",
              onPress: () => (picked ? putDownRef.current() : router.back()),
            },
          ]}
        />
      </View>
      {picked && lifted ? (
        <LiftedCharm
          key={picked.key}
          picked={picked}
          item={lifted}
          t={up}
          onDown={() => setPicked(null)}
          downRef={putDownRef}
        />
      ) : null}
    </View>
  );
}

/**
 * The picked-up charm: it rises from its place to the middle of the screen in a little arc, drawn at its big size so it
 * stays sharp, and lands with a soft rock; its month, how it grows and the button to put it in its place fade in under
 * it. Tap outside (or Back) and it goes back down to its place.
 */
function LiftedCharm({
  picked,
  item,
  t,
  onDown,
  downRef,
}: {
  picked: Picked;
  item: Charm;
  t: SharedValue<number>;
  onDown: () => void;
  downRef: React.RefObject<() => void>;
}) {
  const theme = useTheme();
  const { colors, typography, spacing, motion } = theme;
  const { toggle } = useCharms();
  const today = useToday();
  const lift = motion.charmLift;
  const reduceMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const big = Math.min(width * 0.62, 260);
  const left = (width - big) / 2;
  const top = Math.max(spacing.xxl * 2, (height - big) / 2 - spacing.xxl * 4);
  const small = picked.w - SPOT_PAD * 2;
  const dx = picked.x + picked.w / 2 - (left + big / 2);
  const dy = picked.y + picked.w / 2 - (top + big / 2);
  const startScale = small / big;
  const across = dx === 0 ? 1 : -Math.sign(dx);

  const rock = useSharedValue(0);
  // A ref, not state: a re-render as it starts down made the first frames of the put-down stutter.
  const leaving = useRef(false);

  useEffect(() => {
    liftHaptic();
    // ... and it lands in the middle as the lift ends.
    const landing = setTimeout(setDownHaptic, (reduceMotion ? 180 : lift.upMs) * 0.85);
    t.set(
      withTiming(1, {
        duration: reduceMotion ? 180 : lift.upMs,
        easing: EASE_OUT,
      }),
    );
    if (!reduceMotion) {
      // It leans into the move and settles with a little rock as it lands.
      rock.set(
        withTiming(
          across * 5,
          { duration: lift.upMs * 0.7, easing: EASE_OUT },
          () => {
            rock.set(
              withSpring(0, {
                damping: lift.swingDamping * 2.2,
                stiffness: lift.swingStiffness * 1.6,
              }),
            );
          },
        ),
      );
    }
    return () => clearTimeout(landing);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const putDown = () => {
    if (leaving.current) return;
    leaving.current = true;
    rock.set(withTiming(0, { duration: 120 }));
    t.set(
      withTiming(
        0,
        { duration: reduceMotion ? 150 : lift.downMs, easing: EASE_IN_OUT },
        (done) => {
          if (done) runOnJS(onDown)();
          if (done) runOnJS(setDownHaptic)();
        },
      ),
    );
  };

  useEffect(() => {
    downRef.current = putDown;
  });
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      putDown();
      return true;
    });
    return () => sub.remove();
  });

  const scrim = useAnimatedStyle(() => ({ opacity: t.get() }));
  const words = useAnimatedStyle(() => ({
    opacity: Math.max(0, (t.get() - 0.6) / 0.4),
    transform: [{ translateY: (1 - t.get()) * 12 }],
  }));
  const liftedStyle = useAnimatedStyle(() => {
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

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: colors.scrim },
          scrim,
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={putDown}
          accessibilityRole="button"
          accessibilityLabel="Put it down"
        />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[
          { position: "absolute", left, top, width: big, height: big },
          liftedStyle,
        ]}
      >
        {/* One texture, only moved and scaled: drawn live it re-painted every frame on the way down. */}
        <Raster>
          <CharmInPlace item={item} size={big} />
        </Raster>
      </Animated.View>
      <Animated.View
        pointerEvents="box-none"
        style={[
          {
            position: "absolute",
            left: spacing.gutter,
            right: spacing.gutter,
            top: top + big + spacing.lg,
            gap: spacing.sm,
          },
          words,
        ]}
      >
        <Text
          style={[
            typography.title,
            {
              color: colors.paperWhite,
              textAlign: "center",
              fontVariant: ["lining-nums"],
            },
          ]}
        >{`${monthName(item.month)} ${item.year} `}</Text>
        <Text
          style={[
            typography.label,
            { color: colors.paperWhite, textAlign: "center" },
          ]}
        >{`${item.finish} ${item.title.toLowerCase()} `}</Text>
        <Text
          style={[
            typography.caption,
            { color: colors.paperWhite, textAlign: "center", opacity: 0.85 },
          ]}
        >
          {`${lineFor(item, today)} `}
        </Text>
        {writtenToday(item, today) ? (
          <CharmNext item={item} ink={colors.paperWhite} accent={colors.gilt} />
        ) : null}
        <View
          style={{
            flexDirection: "row",
            gap: spacing.md,
            marginTop: spacing.sm,
          }}
        >
          <PillButton label="Put down" grow onPress={putDown} />
          <PillButton
            label={item.equipped ? "Take off" : PLACE[item.category]!}
            tone="dark"
            grow
            onPress={() => {
              toggle(item.key);
            }}
          />
        </View>
      </Animated.View>
    </View>
  );
}
