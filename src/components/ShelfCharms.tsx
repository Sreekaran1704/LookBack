import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useCharms } from '../hooks/useCharms';
import type { Charm, Spot } from '../lib/charmCollection';
import { boardUnder, SHELF_BOX, SHELF_FOOT, standCharms, type Stand } from '../lib/charmPlaces';
import { holdHaptic, setDownHaptic } from '../lib/haptics';
import { router } from '../lib/router';
import { monthName } from '../lib/yearSpread';
import { useTheme } from '../theme';
import { shelfFit } from '../theme/fit';
import { CharmArt } from './CharmArt';
import { cupboardTarget, yearsScroll } from './keepsakeTargets';
import { holdPager } from './pagerPosition';
import { PressableScale } from './PressableScale';
import { EASE_OUT } from './transitions';

/** One shelf of the case: the free part of its board, and where things stand on it. */
export interface ShelfRoom { from: number; to: number; /** How far down the case a foot stands. */ foot: number; height: number }

/**
 * While a charm is in the hand the page neither scrolls nor slides to the next one: either would take the finger away from it. The slider settles whose a touch
 * is as the finger lands, so it is held from then (`touched`), before anyone knows whether this is a tap or a hold.
 */
let carrying = false;
const touched = (down: boolean) => { if (!carrying) holdPager(down); };
const inHand = (held: boolean) => {
  carrying = held;
  holdPager(held);
  (yearsScroll.current as unknown as { setNativeProps?: (p: object) => void } | null)?.setNativeProps?.({ scrollEnabled: !held });
  if (held) holdHaptic();
};

const HOLD_MS = 260;
const SETTLE_MS = 280;
const LIFTED = 1.07;

/**
 * The charms standing in the case with the diaries. Hold one and it comes up off its board; carry it anywhere and it is set down on the board under it, the
 * others making room. They stay where they are put (`Award.spot`, on every phone through Drive). Laid over the case, so one can pass from shelf to shelf.
 */
export function ShelfCharms({ charms, rooms, home, width, by }: { charms: Charm[]; rooms: ShelfRoom[]; /** The shelf this year's diary stands on. */ home: number; width: number; by?: readonly number[] }) {
  const { colors, sizes, spacing, typography } = useTheme();
  const { place } = useCharms();
  const fit = useMemo(() => shelfFit(sizes.spineMax), [sizes.spineMax]);
  // What was just put down shows at once; the saved collection says the same a moment later (then `charms` is a new list).
  const [put, setPut] = useState<{ of: Charm[]; spots: Spot[] } | null>(null);
  const [moves, setMoves] = useState(0);
  const fresh = put?.of === charms ? put.spots : null;
  const settings = useMemo(() => ({ home, width, gap: fit.ornamentGap, tallest: Math.min(fit.ornament, ...rooms.map((r) => r.height * 0.9)), least: fit.ornamentLeast }), [home, width, fit, rooms]);
  const stood = useMemo(() => standCharms(charms.map((c, i) => ({ design: c.design, spot: fresh?.[i] ?? c.spot })), rooms, settings), [charms, fresh, rooms, settings]);

  const setDown = (index: number, want: Stand) => {
    // Everything keeps the place it has now, so moving one never rearranges the rest.
    const spots = stood.places.map((p, i) => toSpot(i === index ? want : p, home, width));
    const next = standCharms(charms.map((c, i) => ({ design: c.design, spot: spots[i] })), rooms, settings, index).places.map((p) => toSpot(p, home, width));
    setPut({ of: charms, spots: next });
    setMoves((n) => n + 1);
    place(Object.fromEntries(charms.map((c, i) => [c.key, next[i]!])));
    setTimeout(setDownHaptic, SETTLE_MS * 0.6);
  };

  const untouched = !fresh && charms.every((c) => !c.spot);
  const last = rooms[rooms.length - 1];
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {charms.map((item, i) => {
        const at = stood.places[i]!;
        const [l, r] = SHELF_BOX[item.design]!;
        const w = (r - l) * stood.size;
        return (
          <ShelfCharm key={item.key} item={item} size={stood.size} width={w} before={l * stood.size} by={by} moves={moves} target={i === 0}
            x={at.x - w / 2} y={(rooms[at.row]?.foot ?? 0) - stood.size * (1 - SHELF_FOOT)}
            right={width} floor={(last?.foot ?? 0) - stood.size * (1 - SHELF_FOOT)}
            onDrop={(x, y) => setDown(i, { row: boardUnder(rooms, y + stood.size * (1 - SHELF_FOOT)), x: x + w / 2 })}
            onStep={(rows, along) => setDown(i, { row: Math.max(0, Math.min(rooms.length - 1, at.row + rows)), x: at.x + along * w })} />
        );
      })}
      {untouched && last ? (
        <Animated.View exiting={FadeOut} pointerEvents="none" style={{ position: 'absolute', left: 0, top: last.foot + fit.stand + fit.board + fit.frame + spacing.md }}>
          <Text style={[typography.small, { color: colors.onDeskMuted }]}>Hold a charm to move it</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const toSpot = (p: Stand, home: number, width: number): Spot => ({ shelf: p.row - home, x: Math.round((p.x / width) * 1e4) / 1e4 });

const ACTIONS = [
  { name: 'up', label: 'Move up a shelf', rows: -1, along: 0 }, { name: 'down', label: 'Move down a shelf', rows: 1, along: 0 },
  { name: 'left', label: 'Move left', rows: 0, along: -1 }, { name: 'right', label: 'Move right', rows: 0, along: 1 },
];

function ShelfCharm({ item, size, width, before, by, x, y, right, floor, moves, target, onDrop, onStep }: {
  item: Charm; size: number; width: number; before: number; by?: readonly number[]; x: number; y: number; right: number; floor: number;
  /** Goes up each time something is set down: only then do charms glide to their places. */
  moves: number; target: boolean; onDrop: (x: number, y: number) => void; onStep: (rows: number, along: number) => void;
}) {
  const reduced = useReducedMotion();
  const [atX, atY, lift] = [useSharedValue(x), useSharedValue(y), useSharedValue(0)];
  const [fromX, fromY] = [useSharedValue(x), useSharedValue(y)];
  // Where the finger landed: the gesture's own translation only counts from after the hold, and the charm trailed behind the finger.
  const [downX, downY] = [useSharedValue(0), useSharedValue(0)];
  const seen = useRef(moves);
  useEffect(() => {
    const glide = seen.current !== moves && !reduced;
    seen.current = moves;
    const to = (v: number) => (glide ? withTiming(v, { duration: SETTLE_MS, easing: EASE_OUT }) : v);
    atX.set(to(x));
    atY.set(to(y));
  }, [x, y, moves, reduced, atX, atY]);

  const gesture = usePanGesture({
    activateAfterLongPress: HOLD_MS,
    onBegin: (e) => {
      downX.set(e.absoluteX);
      downY.set(e.absoluteY);
    },
    onActivate: () => {
      fromX.set(atX.get());
      fromY.set(atY.get());
      lift.set(withTiming(1, { duration: 140, easing: EASE_OUT }));
      scheduleOnRN(inHand, true);
    },
    onUpdate: (e) => {
      atX.set(Math.max(0, Math.min(right - width, fromX.get() + e.absoluteX - downX.get())));
      atY.set(Math.max(0, Math.min(floor, fromY.get() + e.absoluteY - downY.get())));
    },
    onDeactivate: (e) => {
      scheduleOnRN(inHand, false);
      lift.set(withTiming(0, { duration: SETTLE_MS, easing: EASE_OUT }));
      // Taken from the hand (a call came in): back to where it stood.
      scheduleOnRN(onDrop, e.canceled ? fromX.get() : atX.get(), e.canceled ? fromY.get() : atY.get());
    },
  });
  // Left while a charm is held (a letter opened from a notification): the page must move again.
  useEffect(() => () => inHand(false), []);
  const style = useAnimatedStyle(() => ({
    zIndex: lift.get() > 0 ? 2 : 1,
    transform: [{ translateX: atX.get() }, { translateY: atY.get() }, { scale: 1 + (LIFTED - 1) * lift.get() }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View onTouchStart={() => touched(true)} onTouchEnd={() => touched(false)} onTouchCancel={() => touched(false)}
        style={[{ position: 'absolute', left: 0, top: 0, width, height: size, transformOrigin: 'bottom' }, style]}>
        <PressableScale accessibilityRole="button" accessibilityLabel={`${monthName(item.month)}'s ${item.title}, ${item.progress} of ${item.goal} days. See your charms`}
          accessibilityHint="Hold to move it" accessibilityActions={ACTIONS.map(({ name, label }) => ({ name, label }))}
          onAccessibilityAction={(e) => { const a = ACTIONS.find((one) => one.name === e.nativeEvent.actionName); if (a) onStep(a.rows, a.along); }}
          onPress={() => router.navigate('/keepsakes')}>
          {/* As wide as what is drawn; its picture reaches past it with nothing but air. */}
          <View ref={target ? cupboardTarget : undefined} collapsable={false} style={{ width: size, marginLeft: -before }}>
            <CharmArt item={item} size={size} by={by} />
          </View>
        </PressableScale>
      </Animated.View>
    </GestureDetector>
  );
}
