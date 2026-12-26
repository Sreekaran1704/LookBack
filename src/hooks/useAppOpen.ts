import { useIsFocused, usePreventRemove } from 'expo-router';
import { router } from '../lib/router';
import { useEffect, useRef, useState } from 'react';
import { useWindowDimensions } from './useWindowDimensions';
import { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { usePanGesture } from 'react-native-gesture-handler';
import { whenRouterReady } from '../lib/whenRouterReady';
import { EASE_IN, EASE_OUT } from '../components/transitions';
import { SWIPE_REVEAL, uncoverBelow } from '../components/Covered';

/** Like a messaging app: the page slides in from the right over the one behind, which dims; back slides it away. */
const OPEN_MS = 300;
const CLOSE_MS = 240;
/** How dark the page behind gets. */
const DIM = 0.32;
/** The longest a page waits for its content before sliding in anyway. */
const WAIT_MS = 250;
/** How far (share of the width) or how fast a swipe must go to take the page away. */
const SWIPE_SHARE = 0.33;
const SWIPE_VELOCITY = 800;

/**
 * Opens a page the way a chat app does: it slides in from the right edge as one GPU texture (already built, so nothing
 * pops in afterwards) while the page behind dims; Back slides it out again. `origin` is kept for callers.
 */
export function useAppOpen(_origin: { x?: string | string[]; y?: string | string[] }, contentReady = true, swipeable = true) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  const departing = useRef(false);
  const swipedOff = useRef(false);
  const [ready, setReady] = useState(false);
  // A page can be built ahead of the tap (`router.prefetch`, the Chat tab does it for the top friend): it waits, built
  // and still, until it is really opened, then slides in at once.
  const focused = useIsFocused();
  const [shown, setShown] = useState(focused);
  if (focused && !shown) setShown(true);
  const [released, setReleased] = useState(false);
  const [laidOut, setLaidOut] = useState(false);
  const onLayout = () => setLaidOut(true);
  // Waits for the page's content (so it slides in whole), but never longer than WAIT_MS.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (contentReady || !shown) return;
    const timer = setTimeout(() => setWaited(true), WAIT_MS);
    return () => clearTimeout(timer);
  }, [contentReady, shown]);
  const go = shown && laidOut && (contentReady || waited);

  useEffect(() => {
    if (!go || departing.current) return;
    const frame = requestAnimationFrame(() => {
      if (departing.current) return;
      progress.set(withTiming(1, { duration: reduced ? 100 : OPEN_MS, easing: EASE_OUT }, (finished) => {
        if (finished) scheduleOnRN(setReady, true);
      }));
    });
    return () => cancelAnimationFrame(frame);
  }, [go, progress, reduced]);

  usePreventRemove(shown && !released, ({ repeat }) => {
    if (departing.current) return;
    // No re-render on the way out (it rebuilt the whole page into a texture, a 60 ms first frame): fading and
    // shrinking the page is a property change Android draws without one.
    departing.current = true;
    uncoverBelow();
    const finish = () => { setReleased(true); repeat(); };
    // After a swipe it carries on from where the finger let go, as fast as it was going (no fresh ease-in).
    const swiped = swipedOff.current;
    progress.set(withTiming(0, { duration: reduced ? 90 : swiped ? Math.max(90, CLOSE_MS * progress.get()) : CLOSE_MS, easing: swiped ? EASE_OUT : EASE_IN }, (finished) => {
      if (finished) scheduleOnRN(finish);
    }));
  });

  // Swipe right anywhere to go back, like a chat app: the page follows the finger and the page behind lightens into
  // view; past a third of the way (or flicked) it goes, otherwise it slides back. Android's own back gesture owns the
  // screen edges, so this starts anywhere (a mostly sideways drag to the right).
  const goBack = () => {
    swipedOff.current = true;
    // A link or notification can be opening another page at this very moment.
    whenRouterReady(() => router.back());
  };
  const swipe = usePanGesture({
    // Off while typing (`swipeable`): dragging the cursor to the right in a text box would start it and lose the box.
    enabled: ready && !reduced && swipeable,
    activeOffsetX: 16,
    failOffsetX: -12,
    failOffsetY: [-16, 16],
    onActivate: () => { SWIPE_REVEAL.set(1); },
    onUpdate: (e) => {
      progress.set(1 - Math.max(0, e.translationX) / width);
    },
    onDeactivate: (e) => {
      if (e.translationX > width * SWIPE_SHARE || e.velocityX > SWIPE_VELOCITY) scheduleOnRN(goBack);
      else progress.set(withTiming(1, { duration: 220, easing: EASE_OUT }, () => SWIPE_REVEAL.set(0)));
    },
  });

  // One pixel of the page shows while it waits, so Android draws its texture before it moves (the first two frames
  // of the slide used to take 20 ms each to draw it).
  const animated = useAnimatedStyle(() => {
    const t = progress.get();
    return reduced ? { flex: 1, opacity: t } : { flex: 1, transform: [{ translateX: (1 - t) * (width - 1) }] };
  });
  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.get() * DIM }));

  return {
    style: [{ flex: 1 }, animated],
    /** A dark sheet behind the page (put it before the page): the page behind dims as this one slides over it. */
    scrimStyle,
    ready,
    /** True once the page has really been opened (not just built ahead). */
    shown,
    close: () => { whenRouterReady(() => router.back()); },
    layer: !ready,
    /** Wrap the page in a GestureDetector with this, for swipe-to-go-back. */
    swipe,
    onLayout,
  };
}
