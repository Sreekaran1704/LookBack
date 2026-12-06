import { usePreventRemove } from 'expo-router';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { EASE_IN, EASE_OUT } from './transitions';

export interface MemoryOrigin { x: number; y: number; width: number; printWidth: number; tilt: number }

/** The outer frame stays in layout while the print moves between its measured centres. */
export function MemoryFlightCard({ origin, progress, print, readingWidth, skip, children }: { origin: MemoryOrigin; progress: SharedValue<number>; print: ReactNode; readingWidth: number; /** True once a swipe has taken the page away: no flight back. */ skip?: { current: boolean }; children: ReactNode }) {
  const frame = useRef<ComponentRef<typeof View>>(null);
  const leaving = useRef(false);
  const started = useRef(false);
  const [released, setReleased] = useState(false);
  // While it moves, the card and the print are each one GPU texture: scaled and faded as pictures, instead of
  // re-drawing the filtered film photos at every size (~23 ms a frame on the phone).
  const [flying, setFlying] = useState(true);
  const reduced = useReducedMotion();
  const offset = useSharedValue({ x: 0, y: 0, scale: 1 });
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
    if (skip?.current) { setReleased(true); repeat(); return; }
    setFlying(true);
    const finish = () => { setReleased(true); repeat(); };
    measure(() => {
      progress.set(withTiming(0, { duration: reduced ? 0 : 300, easing: EASE_IN }, (done) => { if (done) scheduleOnRN(finish); }));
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
  const readerStyle = useAnimatedStyle(() => ({ opacity: reduced ? progress.get() : Math.max(0, (progress.get() - 0.54) / 0.46) }));
  const printStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.max(0, (progress.get() - 0.54) / 0.46) }));
  return <View ref={frame} collapsable={false} onLayout={() => {
    if (started.current) return;
    started.current = true;
    measure(() => { if (!leaving.current) progress.set(withTiming(1, { duration: reduced ? 120 : 430, easing: EASE_OUT }, (done) => { if (done) scheduleOnRN(setFlying, false); })); });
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
