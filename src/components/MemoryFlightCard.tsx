import { usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { makeMutable, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { EASE_IN_OUT, EASE_OUT } from './transitions';
import { uncoverBelow } from './Covered';

/** The memory whose card is out of the pile right now ('' = none): the pile leaves its spot empty while it is open. */
/** Where on the way the miniature hands over to the full card. */
const SWAP_FROM = 0.62;
/** Each half of the hand-over (the card coming up, then the miniature lifting off), as a share of the way. */
const SWAP_SPAN = 0.12;

export const OPEN_MEMORY = makeMutable('');

export interface MemoryOrigin { x: number; y: number; width: number; printWidth: number; tilt: number }

/** The outer frame stays in layout while the print moves between its measured centres. */
export function MemoryFlightCard({ id, origin, progress, print, readingWidth, skip, children }: { id: string; origin: MemoryOrigin; progress: SharedValue<number>; print: ReactNode; readingWidth: number; /** True once a swipe has taken the page away: no flight back. */ skip?: { current: boolean }; children: ReactNode }) {
  const frame = useRef<ComponentRef<typeof View>>(null);
  const leaving = useRef(false);
  const started = useRef(false);
  const [released, setReleased] = useState(false);
  // While it moves, the card and the print are each one GPU texture: scaled and faded as pictures, instead of
  // re-drawing the filtered film photos at every size (~23 ms a frame on the phone).
  const [flying, setFlying] = useState(true);
  const reduced = useReducedMotion();
  const offset = useSharedValue({ x: 0, y: 0, scale: 1 });
  // However the page goes (a swipe, a delete, a back without the flight), the pile gets its card back.
  useEffect(() => () => OPEN_MEMORY.set(''), []);
  const measure = (next: () => void) => {
    if (!frame.current) { next(); return; }
    frame.current.measureInWindow((x, y, w, h) => {
      offset.set({ x: origin.x - x - w / 2, y: origin.y - y - h / 2, scale: origin.width / Math.max(1, w) });
      next();
    });
  };
  usePreventRemove(!released, ({ repeat }) => {
    if (leaving.current) return;
    leaving.current = true;
    uncoverBelow();
    if (skip?.current) { OPEN_MEMORY.set(''); setReleased(true); repeat(); return; }
    setFlying(true);
    const finish = () => { OPEN_MEMORY.set(''); setReleased(true); repeat(); };
    measure(() => {
      progress.set(withTiming(0, { duration: reduced ? 0 : 340, easing: EASE_IN_OUT }, (done) => { if (done) scheduleOnRN(finish); }));
    });
  });
  const style = useAnimatedStyle(() => {
    const t = 1 - progress.get();
    const source = offset.get();
    return { opacity: reduced ? progress.get() : Math.min(1, progress.get() * 20), transform: [
      { translateX: reduced ? 0 : t * source.x }, { translateY: reduced ? 0 : t * source.y },
      { rotate: `${reduced ? 0 : t * origin.tilt}deg` }, { scale: reduced ? 1 : 1 + t * (source.scale - 1) },
    ] };
  });
  // The miniature becomes the full card only near the end, when it has almost stopped moving: the swap reads as the
  // words settling, not as one card turning into another mid-flight.
  // The full card comes up under the miniature first, then the miniature lifts off it: never both half-faded at once
  // (that showed two sets of words, one ghosted through the other).
  const readerStyle = useAnimatedStyle(() => ({ opacity: reduced ? progress.get() : Math.min(1, Math.max(0, (progress.get() - SWAP_FROM) / SWAP_SPAN)) }));
  const printStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, Math.max(0, (progress.get() - SWAP_FROM - SWAP_SPAN) / SWAP_SPAN)) }));
  return <View ref={frame} collapsable={false} onLayout={() => {
    if (started.current) return;
    started.current = true;
    measure(() => { if (leaving.current) return; OPEN_MEMORY.set(id); progress.set(withTiming(1, { duration: reduced ? 120 : 430, easing: EASE_OUT }, (done) => { if (done) scheduleOnRN(setFlying, false); })); });
  }}>
    <Animated.View style={style}>
      <Animated.View style={readerStyle} renderToHardwareTextureAndroid={flying}>{children}</Animated.View>
      {!reduced ? (
        <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          renderToHardwareTextureAndroid={flying} style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, printStyle]}>
          <View style={{ width: origin.printWidth, flexShrink: 0, transform: [{ scale: readingWidth / origin.printWidth }] }}>
            {print}
          </View>
        </Animated.View>
      ) : null}
    </Animated.View>
  </View>;
}
