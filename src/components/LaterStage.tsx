import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, makeMutable, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import type { LocalDate } from '../lib/dates';
import { arriveHaptic, flapHaptic, setDownHaptic, thudHaptic } from '../lib/haptics';
import { motion } from '../theme/tokens';
import { afterCalmFrames } from './calmFrames';
import { LaterBack, LaterFront, useLaterWidth } from './CapsuleLetters';
import { ENVELOPE_RATIO, LETTER_RATIO } from './scrapbook/Envelope';
import { EASE_IN, EASE_IN_OUT, EASE_OUT } from './transitions';

export type ViewRef = ComponentRef<typeof View>;
export interface Rect { x: number; y: number; width: number; height: number }

/** The letter whose envelope is in the air: its own place on Home or Later stands empty meanwhile. */
export const LATER_AWAY = makeMutable('');

/** Where `view` is inside `root` (both measured in the window, so scrolling and a tablet's column are counted in). */
export function measureIn(root: ViewRef | null, view: ViewRef | null, then: (rect: Rect | null) => void) {
  if (!root || !view) return then(null);
  root.measureInWindow((rx, ry) => view.measureInWindow((x, y, width, height) => then(width ? { x: x - rx, y: y - ry, width, height } : null)));
}

/** The envelope rests with its middle here, down the page: the letter needs the room over it to come out. */
const REST = 0.6;
/** How far down inside the envelope the letter's top edge lies, and where its pocket begins (as `LaterFront`). */
const LAID = 0.08;
const POCKET = 0.42;
const FOLD_MS = 460;
const SLIDE_MS = 420;
const FLAP_MS = 300;
const PRESS_MS = 170;
const REST_MS = 900;
const CALM_MAX_MS = 160;

/** Where the envelope rests on a page this size. */
export function useLaterRest(): Rect {
  const { height: pageH, width: pageW } = useWindowDimensions();
  const width = useLaterWidth();
  const height = width * ENVELOPE_RATIO;
  return { x: (pageW - width) / 2, y: pageH * REST - height / 2, width, height };
}

/**
 * A letter for later, going into its envelope or coming out: one motion, played either way, so opening it undoes exactly what sealing did. Sealing: the page
 * shrinks to a letter over the envelope, slides in, the flap folds down and the clock is pressed on. Opening is the same backwards, and ends with the letter
 * lying where the page draws it. `letter` is that page's place; `from` is where the envelope was lying (it comes over from there first).
 */
export function LaterStage({ way, letter, from, opensOn, arrived, foot, onDone, children }: {
  way: 'seal' | 'open'; letter: Rect; from?: Rect | null; opensOn: LocalDate; arrived?: { writtenOn: LocalDate; on: LocalDate };
  /** Said under the envelope once it's sealed. */
  foot?: ReactNode; onDone: () => void; children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const { height: pageH } = useWindowDimensions();
  const rest = useLaterRest();
  const sealing = way === 'seal';
  /** 1 = the letter is the page; 0 = letter-sized over the envelope. */
  const page = useSharedValue(sealing ? 1 : 0);
  /** 1 = over the envelope; 0 = inside it. */
  const out = useSharedValue(sealing ? 1 : 0);
  const flap = useSharedValue(sealing ? 1 : 0);
  const press = useSharedValue(sealing ? 0 : 1);
  const glide = useSharedValue(from ? 0 : 1);
  const said = useSharedValue(0);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; }, [onDone]);

  useEffect(() => {
    const finish = () => done.current();
    const all = [page, out, flap, press, glide, said];
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (reduced) {
      if (!sealing) { finish(); return; }
      all.forEach((v) => v.set(v === press || v === glide || v === said ? 1 : 0));
      timer = setTimeout(finish, REST_MS);
      return () => clearTimeout(timer);
    }
    const sealed = () => {
      thudHaptic();
      said.set(withTiming(1, { duration: motion.imageFadeMs }));
      timer = setTimeout(finish, REST_MS);
    };
    const stop = afterCalmFrames(() => {
      if (sealing) {
        page.set(withTiming(0, { duration: FOLD_MS, easing: EASE_IN_OUT }, (ok) => {
          if (!ok) return;
          out.set(withTiming(0, { duration: SLIDE_MS, easing: EASE_IN_OUT }, (inside) => {
            if (!inside) return;
            scheduleOnRN(flapHaptic, false);
            flap.set(withTiming(0, { duration: FLAP_MS, easing: EASE_IN_OUT }, (shut) => {
              if (shut) press.set(withTiming(1, { duration: PRESS_MS, easing: EASE_IN }, (on) => { if (on) scheduleOnRN(sealed); }));
            }));
          }));
        }));
        return;
      }
      glide.set(withTiming(1, { duration: from ? FOLD_MS : 1, easing: EASE_IN_OUT }, (there) => {
        if (!there) return;
        scheduleOnRN(flapHaptic, true);
        flap.set(withTiming(1, { duration: FLAP_MS, easing: EASE_IN_OUT }, (open) => {
          if (!open) return;
          out.set(withTiming(1, { duration: SLIDE_MS, easing: EASE_OUT }, (clear) => {
            if (!clear) return;
            page.set(withTiming(1, { duration: FOLD_MS, easing: EASE_IN_OUT }, (lies) => {
              if (!lies) return;
              scheduleOnRN(arriveHaptic);
              scheduleOnRN(finish);
            }));
          }));
        }));
      }));
    }, CALM_MAX_MS);
    return () => { stop(); clearTimeout(timer); all.forEach((v) => cancelAnimation(v)); };
    // Played once, as it was asked for when it appeared.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const small = (rest.width * LETTER_RATIO) / letter.width;
  const smallX = rest.x + (rest.width * (1 - LETTER_RATIO)) / 2;
  const inY = rest.y + rest.height * LAID;
  const outY = rest.y + rest.height * POCKET - letter.height * small;
  const start = from ? { x: from.x - rest.x + (from.width - rest.width) / 2, y: from.y - rest.y + (from.height - rest.height) / 2, scale: from.width / rest.width } : { x: 0, y: 0, scale: 1 };

  const letterStyle = useAnimatedStyle(() => {
    const p = page.get();
    const o = out.get();
    const y = inY + (outY - inY) * o;
    return {
      opacity: glide.get() < 1 ? 0 : 1,
      transform: [{ translateX: smallX + (letter.x - smallX) * p }, { translateY: y + (letter.y - y) * p }, { scale: small + (1 - small) * p }],
    };
  });
  // A long letter would show under the envelope while it's inside: it is cut at the envelope's foot until it's out, and only then comes in front of it.
  const roomStyle = useAnimatedStyle(() => ({ height: page.get() > 0 ? pageH : rest.y + rest.height, zIndex: page.get() > 0 ? 3 : 1 }));
  const envelopeStyle = useAnimatedStyle(() => {
    const g = 1 - glide.get();
    return { opacity: Math.min(1, (1 - page.get()) * 1.6), transform: [{ translateX: start.x * g }, { translateY: start.y * g }, { scale: 1 + (start.scale - 1) * g }] };
  });
  const saidStyle = useAnimatedStyle(() => ({ opacity: said.get() }));
  const at = { position: 'absolute' as const, left: rest.x, top: rest.y, width: rest.width, height: rest.height };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[at, { zIndex: 0 }, envelopeStyle]}><LaterBack width={rest.width} flap={flap} /></Animated.View>
      <Animated.View style={[styles.room, roomStyle]}>
        <Animated.View renderToHardwareTextureAndroid style={[styles.letter, { width: letter.width, height: letter.height }, letterStyle]}>{children}</Animated.View>
      </Animated.View>
      <Animated.View style={[at, { zIndex: 2 }, envelopeStyle]}>
        <LaterFront width={rest.width} opensOn={opensOn} arrived={arrived} flap={flap} press={press} />
      </Animated.View>
      {foot ? <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: rest.y + rest.height, alignItems: 'center' }, saidStyle]}>{foot}</Animated.View> : null}
    </View>
  );
}

/** Lays an envelope down in its own place on Later, coming from where it was sealed. Without `from` it simply lies there. */
export function useLaidDown(from: Rect | null) {
  const place = useRef<ViewRef>(null);
  const reduced = useReducedMotion();
  const way = useSharedValue(1);
  const offset = useSharedValue({ x: 0, y: 0, scale: 1 });
  const key = from ? `${from.x},${from.y},${from.width}` : '';
  useEffect(() => {
    if (!from || reduced) return;
    place.current?.measureInWindow((x, y, width, height) => {
      if (!width) return;
      offset.set({ x: from.x - x + (from.width - width) / 2, y: from.y - y + (from.height - height) / 2, scale: from.width / width });
      way.set(0);
      way.set(withDelay(80, withTiming(1, { duration: FOLD_MS, easing: EASE_IN_OUT }, (done) => { if (done) scheduleOnRN(setDownHaptic); })));
    });
    // Once for each envelope laid down.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const style = useAnimatedStyle(() => {
    const t = 1 - way.get();
    const o = offset.get();
    return { transform: [{ translateX: o.x * t }, { translateY: o.y * t }, { scale: 1 + (o.scale - 1) * t }] };
  });
  return { place, style };
}

/** An envelope's own place is empty while it's open on its page. */
export function useAwayStyle(id: string) {
  return useAnimatedStyle(() => ({ opacity: LATER_AWAY.get() === id ? 0 : 1 }));
}

const styles = StyleSheet.create({
  room: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  letter: { position: 'absolute', left: 0, top: 0, transformOrigin: 'top left' },
});
