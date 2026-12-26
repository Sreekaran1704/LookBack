import { whenRouterReady } from '../lib/whenRouterReady';
import { router } from '../lib/router';
import { useRef } from 'react';
import { useWindowDimensions } from './useWindowDimensions';
import { usePanGesture } from 'react-native-gesture-handler';
import { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { EASE_OUT } from '../components/transitions';
import { SWIPE_REVEAL } from '../components/Covered';

/** How far (share of the width) or how fast a swipe must go to take the page away, and how dark the page behind is. */
const SWIPE_SHARE = 0.33;
const SWIPE_VELOCITY = 800;
const DIM = 0.32;

/**
 * Swipe right anywhere to go back, like a chat app: the page follows the finger and the page behind lightens into view;
 * past a third of the way (or flicked) it slides off and the page closes, otherwise it slides back. Android's own back
 * gesture owns the screen edges, so it starts anywhere (a mostly sideways drag to the right). `swiped.current` is true
 * once a swipe took the page away, so its own closing animation can be skipped.
 */
export function useSwipeBack(enabled = true, startWidth = 1) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const dx = useSharedValue(0);
  const swiped = useRef(false);
  const leave = () => {
    swiped.current = true;
    // A link or notification can be opening another page at this very moment.
    whenRouterReady(() => router.back());
  };
  const gesture = usePanGesture({
    enabled: enabled && !reduced,
    // Starts only in the left part of the page, so a horizontal list scrolled to the right can still be scrolled back.
    hitSlop: { left: 0, width: width * startWidth },
    activeOffsetX: 16,
    failOffsetX: -12,
    failOffsetY: [-16, 16],
    // The page underneath may have stopped drawing while covered (`useHideWhenCovered`): it shows from the first move.
    onActivate: () => { SWIPE_REVEAL.set(1); },
    onUpdate: (e) => {
      dx.set(Math.max(0, e.translationX));
    },
    onDeactivate: (e) => {
      if (e.canceled) { dx.set(withTiming(0, { duration: 180 }, () => SWIPE_REVEAL.set(0))); return; }
      if (e.translationX > width * SWIPE_SHARE || e.velocityX > SWIPE_VELOCITY) {
        const left = Math.max(0, width - dx.get());
        dx.set(withTiming(width, { duration: Math.max(90, 240 * (left / width)), easing: EASE_OUT }, (done) => {
          if (done) scheduleOnRN(leave);
        }));
      } else {
        dx.set(withTiming(0, { duration: 220, easing: EASE_OUT }, () => SWIPE_REVEAL.set(0)));
      }
    },
  });
  const style = useAnimatedStyle(() => ({ flex: 1, transform: [{ translateX: dx.get() }] }));
  /** A dark sheet behind the page: it lightens as the page is pulled away. */
  const scrimStyle = useAnimatedStyle(() => ({ opacity: DIM * (1 - dx.get() / width) * Number(dx.get() > 0) }));
  return { gesture, style, scrimStyle, swiped };
}
