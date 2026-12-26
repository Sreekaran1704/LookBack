import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { deckOrder } from '../lib/deck';
import { gestureStartHaptic, pageFlickHaptic, selectHaptic } from '../lib/haptics';
import { useTheme } from '../theme';

/** Several of one thing in one place (the letters that came back, invitations): the top one is swiped away and tucks in at the back. */

/** How the cards under the top one lie: how far each peeks out and turns, as shares of the width, degrees and scale. */
export interface DeckLie { stepX: number; stepY: number; turn: number; shrink: number; dragTurn: number }
/** Letters, thrown down by hand. */
export const FANNED: DeckLie = { stepX: 0.034, stepY: 0.045, turn: 3.5, shrink: 0.045, dragTurn: 16 };
/** Cards with buttons on them: squared up, each one's foot showing under the one above. */
export const SQUARED: DeckLie = { stepX: 0, stepY: 0.032, turn: 0, shrink: 0.05, dragTurn: 60 };
export const DECK_VISIBLE = 3;
/** A swipe further than this share of the width (or this fast) sends the top one to the back. */
const FLING_SHARE = 0.26;
const FLING_VELOCITY = 850;
const FLY_OUT = 1.15;

interface Exit { key: string; x: number; n: number }

/** `keys` top first. One that comes while you look goes to the back, so nothing changes under your thumb. */
export function useDeck(keys: readonly string[], width: number) {
  const { motion } = useTheme();
  const [kept, setKept] = useState<readonly string[]>(keys);
  const order = deckOrder(kept, keys);
  const [exit, setExit] = useState<Exit | null>(null);
  const dragX = useSharedValue(0);
  const front = order[0] ?? '';

  // The top one goes to the back; it slides in again from the side it was thrown to.
  const cycle = (x: number) => {
    pageFlickHaptic();
    setExit((e) => ({ key: front, x, n: (e?.n ?? 0) + 1 }));
    setKept([...order.slice(1), ...order.slice(0, 1)]);
    dragX.set(0);
  };
  const bring = (key: string) => {
    const at = order.indexOf(key);
    if (at <= 0) return;
    selectHaptic();
    setKept([...order.slice(at), ...order.slice(0, at)]);
  };
  const pan = usePanGesture({
    enabled: order.length > 1,
    activeOffsetX: [-12, 12],
    failOffsetY: [-14, 14],
    onActivate: () => {
      scheduleOnRN(gestureStartHaptic);
    },
    onUpdate: (e) => {
      dragX.set(e.translationX);
    },
    onDeactivate: (e) => {
      const fling = Math.abs(e.translationX) > width * FLING_SHARE || Math.abs(e.velocityX) > FLING_VELOCITY;
      if (!fling || e.canceled) {
        dragX.set(withSpring(0, motion.lift));
        return;
      }
      const to = (e.translationX + e.velocityX * 0.1 >= 0 ? 1 : -1) * width * FLY_OUT;
      dragX.set(
        withTiming(to, { duration: motion.imageFadeMs }, (done) => {
          if (done) scheduleOnRN(cycle, to);
        }),
      );
    },
  });
  return { order, exit, dragX, pan, next: () => cycle(-width * FLY_OUT), bring };
}

/** One card in the deck, springing to its place in the pile; the top one follows the finger. With `sizes` it gives the deck its height. */
export function DeckCard({ width, pos, count, dragX, exit, lie, sizes = false, children }: {
  width: number;
  pos: number;
  count: number;
  dragX: SharedValue<number>;
  exit: Exit | null;
  lie: DeckLie;
  sizes?: boolean;
  children: ReactNode;
}) {
  const { motion } = useTheme();
  const reduceMotion = useReducedMotion();
  const slot = useSharedValue(pos);
  const ownX = useSharedValue(0);
  const front = pos === 0;
  useEffect(() => {
    slot.set(reduceMotion ? withTiming(pos, { duration: motion.imageFadeMs }) : withSpring(pos, motion.fan));
  }, [pos, slot, reduceMotion, motion.fan, motion.imageFadeMs]);
  // Thrown off the top: come back in from where it flew to, tucking in behind the others.
  const exitN = exit?.n;
  const exitAt = exit?.x;
  useEffect(() => {
    if (exitN === undefined || exitAt === undefined) return;
    ownX.set(exitAt);
    ownX.set(reduceMotion ? withTiming(0, { duration: motion.imageFadeMs }) : withSpring(0, motion.fan));
  }, [exitN, exitAt, ownX, reduceMotion, motion.fan, motion.imageFadeMs]);

  const style = useAnimatedStyle(() => {
    const s = slot.get();
    const side = Math.round(s) % 2 === 0 ? 1 : -1;
    const drag = front ? dragX.get() : 0;
    return {
      opacity: s > DECK_VISIBLE - 0.5 ? Math.max(0, DECK_VISIBLE + 0.5 - s) : 1,
      transform: [
        { translateX: drag + ownX.get() + s * lie.stepX * width * side },
        { translateY: s * lie.stepY * width },
        { rotate: `${drag / lie.dragTurn + s * lie.turn * side}deg` },
        { scale: 1 - s * lie.shrink },
      ],
    };
  });
  return (
    <Animated.View pointerEvents={front ? 'box-none' : 'none'} accessibilityElementsHidden={!front} importantForAccessibility={front ? 'auto' : 'no-hide-descendants'}
      style={[sizes && front ? null : StyleSheet.absoluteFill, { zIndex: count - pos, transformOrigin: lie.turn ? 'center' : 'bottom' }, style]}>
      {children}
    </Animated.View>
  );
}
