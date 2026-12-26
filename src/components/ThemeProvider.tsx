import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { useCoupleView } from '../hooks/useCouple';
import { useIsFocused } from 'expo-router';
import { settingsRepository } from '../data';
import { DEFAULT_LOOK, layoutScale, makeTheme, motion, ThemeContext, type Look, type ThemeContextValue } from '../theme';
import { afterCalmFrames } from './calmFrames';
import { afterLoveOpening } from './loveOpen';

/**
 * The look in two steps. `front` is the look the person chose: the page in front (and the status bar) take it at once.
 * `settled` follows a moment later, once that page has drawn: the rest of the app (the shell, the navigators, every
 * page out of sight) takes it then, and pages out of sight catch up one at a time (`ThemeHold`). Changing the whole app
 * at once cost ~1 s of JS on every day/night switch (Home, Years, Chat and You stay built behind whatever is open), and
 * the page in front waited for all of it.
 *
 * Both are loaded during the splash (`preloadLook`), so the very first frame is already on the person's own paper.
 */
function createStore() {
  let value: Look = DEFAULT_LOOK;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: Look) {
      value = next;
      listeners.forEach((l) => l());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
const front = createStore();
const settled = createStore();

export async function preloadLook(): Promise<void> {
  const look = await settingsRepository.getLook();
  front.set(look);
  settled.set(look);
}

let knobTimer: ReturnType<typeof setTimeout> | null = null;
let settleTimer: ReturnType<typeof setTimeout> | null = null;
let cancelSettle: (() => void) | null = null;
/** How long the rest of the app waits after the page in front has changed (its draw lands first). */
const SETTLE_AFTER_MS = 200;

/** Saves the look; a new paper or tone shows once the switch's knob has slid, then reaches the rest of the app. */
function setLook(next: Look) {
  settingsRepository.setLook(next).catch(() => undefined);
  const seen = next.paper !== front.get().paper || next.tone !== front.get().tone;
  if (knobTimer) clearTimeout(knobTimer);
  if (!seen) {
    front.set(next);
    settled.set(next);
    return;
  }
  knobTimer = setTimeout(() => {
    knobTimer = null;
    front.set(next);
    if (settleTimer) clearTimeout(settleTimer);
    cancelSettle?.();
    settleTimer = setTimeout(() => {
      cancelSettle = afterCalmFrames(() => settled.set(front.get()), 800);
    }, SETTLE_AFTER_MS);
  }, motion.lookKnobMs);
}

/** One context value per look and scale, so the page in front and the settled app share the very same object. */
const values = new WeakMap<Look, Map<string, ThemeContextValue>>();
/** `couple`: couple view is on (the page is tinted pink, makeTheme). */
function valueFor(look: Look, scale: number, couple: boolean): ThemeContextValue {
  let byScale = values.get(look);
  if (!byScale) values.set(look, (byScale = new Map()));
  const key = `${scale}|${couple ? 1 : 0}`;
  let value = byScale.get(key);
  if (!value) byScale.set(key, (value = { theme: makeTheme(look, scale, couple), look, setLook }));
  return value;
}

/** Gaps follow the window's width (a fold opening, a bigger phone); the same scale for every page. */
function useScale() {
  return layoutScale(useWindowDimensions().width);
}

/** The theme of the look just chosen (for the status bar, which changes with the page in front). */
export function useFrontTheme() {
  return valueFor(useSyncExternalStore(front.subscribe, front.get), useScale(), useCoupleView()).theme;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const look = useSyncExternalStore(settled.subscribe, settled.get);
  const value = valueFor(look, useScale(), useCoupleView());
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Held pages waiting to catch up with the look, released one at a time. */
const waiting: (() => void)[] = [];
let pumping = false;
/** How long held pages wait once the rest of the app has the new look before the first catches up. */
const HOLD_FIRST_MS = 300;
/** The gap between two held pages catching up. */
const HOLD_GAP_MS = 120;

function pump() {
  if (pumping) return;
  pumping = true;
  // While Love view opens, no page out of sight takes its turn: each drew itself anew in the middle of the paper moving (2026-12-25, the user saw it).
  const wait = (ms: number) => setTimeout(() => afterLoveOpening(() => afterCalmFrames(next, 800)), ms);
  const next = () => {
    const release = waiting.shift();
    if (!release) {
      pumping = false;
      return;
    }
    release();
    wait(HOLD_GAP_MS);
  };
  wait(HOLD_FIRST_MS);
}

function queueRelease(release: () => void): () => void {
  waiting.push(release);
  pump();
  return () => {
    const at = waiting.indexOf(release);
    if (at >= 0) waiting.splice(at, 1);
  };
}

/** True inside a hold that is waiting its turn: holds within it keep their pages as they are too. */
const HoldWaiting = createContext(false);

/**
 * Wrap each page of a navigator. In front (`live`) the page takes a new look at once, straight from the chosen one;
 * out of sight it keeps the look it was drawn in and catches up a moment later, in turn. While it waits it also keeps
 * the elements it was last given: its navigator still re-renders (it rebuilds its screens whenever the app does), and
 * taking them would re-render the whole page anyway. A hold inside a waiting one keeps its page too.
 */
export function ThemeHold({ live, children }: { live: boolean; children: ReactNode }) {
  const now = useContext(ThemeContext);
  const outerWaiting = useContext(HoldWaiting);
  const frontValue = valueFor(useSyncExternalStore(front.subscribe, front.get), useScale(), useCoupleView());
  const [shown, setShown] = useState(now);
  const [kept, setKept] = useState<ReactNode>(children);
  // In front: up to date (set during render, so there's no frame of the old look when it comes to the front).
  if (live && shown !== now) setShown(now);
  const waitingTurn = !live && shown !== now;
  const keep = waitingTurn || (outerWaiting && !live);
  if (!keep && kept !== children) setKept(children);
  useEffect(() => {
    if (live || shown === now) return;
    return queueRelease(() => setShown(now));
  }, [live, shown, now]);
  const value = live ? frontValue : waitingTurn ? shown : now;
  return (
    <ThemeContext.Provider value={value}>
      <HoldWaiting.Provider value={keep}>{keep ? kept : children}</HoldWaiting.Provider>
    </ThemeContext.Provider>
  );
}

/** `ThemeHold` for a navigator screen: in front while it's focused. Must be inside the navigator. */
export function ScreenThemeHold({ children }: { children: ReactNode }) {
  return <ThemeHold live={useIsFocused()}>{children}</ThemeHold>;
}

/**
 * Everything inside draws without blurred shadows or shape filters. Used where dozens of small
 * objects are on screen and moving at once (the year pile), where those effects cost frames.
 */
export function LiteShadows({ children }: { children: ReactNode }) {
  const context = useContext(ThemeContext);
  const value = useMemo(() => ({ ...context, theme: { ...context.theme, lite: true, shadow: () => undefined } }), [context]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
