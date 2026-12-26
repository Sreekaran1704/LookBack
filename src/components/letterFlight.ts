import { router } from '../lib/router';
import { createRef, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Dimensions, Keyboard, type View } from 'react-native';
import { makeMutable, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { setDownHaptic } from '../lib/haptics';
import { motion } from '../theme';
import { afterCalmFrames } from './calmFrames';
import { uncoverBelow } from './Covered';
import { EASE_IN_OUT, EASE_OUT } from './transitions';

/**
 * Today's letter lives on the right page of Home's open diary. Opened from Home, the writing page is that very page
 * lifted off, and closing or sealing it lays it back (CLAUDE.md, "Motion as spatial logic"). From anywhere else the
 * diary isn't in sight, so it rises from the bar's Write button with the navigator's own slide.
 */
export interface PageRect { x: number; y: number; width: number; height: number }

/** The diary's right page on Home (only Home's root sets it). */
export const letterPage = createRef<ComponentRef<typeof View>>();
/** How far the letter is off the diary (0 = lying in it). Home's own words step aside for it (`useDiaryWords`). */
const lifted = makeMutable(0);
/**
 * The hand-over, as shares of the way: the sheet is gone below the first, and only then do the diary's words show, so
 * two sets of words are never seen through each other.
 */
const WORDS_BELOW = 0.05;
const SHEET_FROM = 0.12;
const WORDS_FROM = 0.8;

/** The words on Home's right page: out of sight while the letter is off the diary. */
export function useDiaryWords() {
  return useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - lifted.get() / WORDS_BELOW) }));
}

/** At least this share of the page must be on screen to lift from it or lay the letter back on it. */
const IN_SIGHT = 0.5;
const LAY_BACK_MS = 320;
/** The most the lift waits for the page's first draw to land. */
const CALM_MAX_MS = 100;

function measureLetterPage(then: (rect: PageRect | null) => void) {
  const page = letterPage.current;
  if (!page) return then(null);
  page.measureInWindow((x, y, width, height) => {
    const seen = width > 0 && Math.min(y + height, Dimensions.get('window').height) - Math.max(y, 0) >= height * IN_SIGHT;
    then(seen ? { x, y, width, height } : null);
  });
}

/** Opens today's letter from Home (its diary, the bar's Write or Edit, a stamp), lifting it off the diary when that page is in sight. */
export function openLetter(mode?: string) {
  measureLetterPage((rect) => router.push({ pathname: '/entry', params: { ...(mode ? { mode } : null), ...(rect ? { lift: '1' } : null) } }));
}

/** The writing page's side: `on` when it was lifted off the diary; otherwise everything here stands still. */
export function useLetterFlight(on: boolean) {
  const reduced = useReducedMotion();
  /** The letter's resting place: laid out, never moved itself, so it can be measured at any time. */
  const place = useRef<ComponentRef<typeof View>>(null);
  const still = useSharedValue(1);
  const progress = on ? lifted : still;
  const offset = useSharedValue({ x: 0, y: 0, scale: 1 });
  const torn = useSharedValue(0);
  const [landed, setLanded] = useState(!on);
  const started = useRef(false);
  const leaving = useRef(false);
  const cancelStart = useRef<(() => void) | null>(null);
  useEffect(() => () => {
    cancelStart.current?.();
    // However the page went, the diary gets its words back.
    lifted.set(0);
  }, []);

  const aim = (rect: PageRect | null, then: () => void) => {
    const own = place.current;
    if (!rect || !own || reduced) {
      offset.set({ x: 0, y: 0, scale: 1 });
      return then();
    }
    own.measureInWindow((x, y, width) => {
      offset.set({ x: rect.x - x, y: rect.y - y, scale: rect.width / Math.max(1, width) });
      then();
    });
  };

  const onPlaced = () => {
    if (!on || started.current) return;
    started.current = true;
    measureLetterPage((from) => aim(from, () => {
      cancelStart.current = afterCalmFrames(() => {
        if (leaving.current) return;
        progress.set(withTiming(1, { duration: reduced ? motion.imageFadeMs : motion.writeLiftMs, easing: EASE_OUT }, (done) => {
          if (done) scheduleOnRN(setLanded, true);
        }));
      }, CALM_MAX_MS);
    }));
  };

  /** Lays the letter back on the diary, then goes (`isTorn`: the page is gone, so only the desk clears). */
  const leave = (then: () => void, isTorn = false) => {
    if (leaving.current) return;
    leaving.current = true;
    if (!on) return then();
    Keyboard.dismiss();
    uncoverBelow();
    setLanded(false);
    torn.set(isTorn ? 1 : 0);
    const finish = () => {
      if (!isTorn) setDownHaptic();
      then();
    };
    measureLetterPage((rect) => aim(rect, () => {
      progress.set(withTiming(0, { duration: reduced ? motion.imageFadeMs : LAY_BACK_MS, easing: EASE_IN_OUT }, (done) => {
        if (done) scheduleOnRN(finish);
      }));
    }));
  };

  /** The letter itself. It hands over to the diary's own page in the last steps, as the words change size. */
  const letterStyle = useAnimatedStyle(() => {
    const t = 1 - progress.get();
    const o = offset.get();
    return {
      opacity: torn.get() ? 0 : Math.min(1, Math.max(0, (progress.get() - WORDS_BELOW) / (SHEET_FROM - WORDS_BELOW))),
      transform: [{ translateX: t * o.x }, { translateY: t * o.y }, { scale: 1 + t * (o.scale - 1) }],
    };
  });
  /** Everything round it (the desk, the label, the buttons) only fades: it has no place on Home. */
  const roundStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));

  /** Its label and caption come last and go first, so they never cross Home's own words. */
  const wordsStyle = useAnimatedStyle(() => ({ opacity: Math.max(0, (progress.get() - WORDS_FROM) / (1 - WORDS_FROM)) }));

  return { on, place, onPlaced, landed, leave, leaving, letterStyle, roundStyle, wordsStyle };
}
