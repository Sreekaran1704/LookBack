import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { makeMutable, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

/**
 * 1 while the top page is leaving or being pulled aside, uncovering the page under it (a swipe-back, a chat sliding
 * out, a memory flying back to the pile): that page draws again from the first frame. Reset once it is focused.
 */
export const SWIPE_REVEAL = makeMutable(0);

/** 1 while a page slides or fades over another, set by the root stack (`pagesMove`, `pagesRest`). */
const PAGES_MOVING = makeMutable(0);
/** Longer than any page's own motion: if its end is never told, the pictures go anyway. */
const MOVING_MAX_MS = 900;
let rest: ReturnType<typeof setTimeout> | null = null;
export function pagesRest() {
  if (rest) clearTimeout(rest);
  rest = null;
  PAGES_MOVING.set(0);
}
export function pagesMove() {
  if (rest) clearTimeout(rest);
  PAGES_MOVING.set(1);
  rest = setTimeout(pagesRest, MOVING_MAX_MS);
}
/**
 * A page is one picture (a GPU texture) while pages move, the one that slides and the one under it: drawing all of both again for each frame took ~11 ms, and at 120 a second
 * there are 8 (2026-12-25: every page opened and closed at about 60). Only while they move: at rest it would be memory for nothing, and a picture redrawn at every change.
 */
export function usePictureWhileMoving() {
  return useAnimatedProps(() => ({ renderToHardwareTextureAndroid: PAGES_MOVING.get() > 0 || SWIPE_REVEAL.get() > 0 }));
}

/** The top page is about to leave: the page under it shows again at once. */
export function uncoverBelow() {
  SWIPE_REVEAL.set(1);
}


/**
 * 1 while the diary flight's backdrop fully covers the screen: the bar's pages under it need not be drawn (they were
 * drawn every frame of the flight under an opaque sheet). Set by `BookFlight`.
 */
export const FLIGHT_COVER = makeMutable(0);
/** The year whose diary has left the shelf (0 = none). Set on the UI thread the moment its twin moves, so no frame shows neither or both. */
export const OFF_SHELF = makeMutable(0);

/** How long after another page opens over this one before it stops drawing: that page has arrived and is opaque. */
const COVERED_AFTER_MS = 750;

/**
 * For a page that other opaque pages open over (the bar's pages, a year diary): once a page has opened over it, it
 * stops being drawn. Every pushed page is a transparent modal, so Android went on painting every page under it, each
 * with its full-screen paper: 4× overdraw on every pixel, the GPU at ~100% and 12–20 ms frames on the 120 Hz screen. Shown again the moment it is
 * focused (Back pops onto it) or a swipe-back starts to uncover it. All on the UI thread: nothing re-renders.
 */
export function useHideWhenCovered(underFlight = false) {
  const covered = useSharedValue(0);
  useFocusEffect(
    useCallback(() => {
      covered.set(0);
      SWIPE_REVEAL.set(0);
      return () => covered.set(withDelay(COVERED_AFTER_MS, withTiming(1, { duration: 0 })));
    }, [covered]),
  );
  return useAnimatedStyle(() => {
    const hidden = (covered.get() >= 1 && !SWIPE_REVEAL.get()) || (underFlight && FLIGHT_COVER.get() >= 1);
    return { opacity: hidden ? 0 : 1 };
  });
}
