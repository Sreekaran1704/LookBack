import { ImageShader, Skia, useImage } from '@shopify/react-native-skia';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet } from 'react-native';
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { arriveHaptic, heartbeatHaptic, liftHaptic, setDownHaptic, tapHaptic } from '../lib/haptics';
import { router } from '../lib/router';
import { LOVE_FIELD, loveCamera, loveLook, loveWords, seen, TORN_LOVE, walked } from '../lib/tornName';
import { makeTheme, mixHex, useLook, useTheme } from '../theme';
import { afterCalmFrames } from './calmFrames';
import { rgb, roomHidden, wayIn } from './Intro';
import { TornSheet } from './TornSheet';
import { EASE_IN_OUT } from './transitions';

const EDGES: number = require('../../assets/torn-love.png');
const paper = Skia.RuntimeEffect.Make(TORN_LOVE);

/** Out of the l to "letters"; "+love" tearing open while the camera draws back; a moment to read it; love going to the front; "love letters"; in. */
const OUT_MS = 950;
const TEAR_MS = 900;
const SUM_MS = 340;
const SWAP_MS = 900;
const READ_MS = 420;
const IN_MS = 1150;
/** Behind the paper nothing is drawn while it moves, until this long before the camera goes in: the name stands still then, so nobody sees Love view's first frame. */
const ROOM_FIRST_MS = 360;
const SKIP_MS = 420;
/** The most it waits for the shapes, and for Love view to be drawn behind the paper. */
const PICTURE_MAX_MS = 600;
const DRAWN_MAX_MS = 2000;
/** Frames on time in a row before Love view counts as built: with fewer, the tear began in a pause of it and stuttered (2026-12-25). */
const BUILT_FRAMES = 10;
const CHANGE_MAX_MS = 900;
/** Reduce motion: the whole name fades in over the page, then away over Love view. */
const FADE_MS = 200;
const HOLD_MS = 900;
const FALL = Easing.bezier(0.28, 0.08, 0.5, 1);
const WALK = Easing.bezier(0.5, 0, 0.72, 0.92);

/**
 * Love view opens the way the app does, in one take on the same torn paper: the page you were on falls back behind the l of "letters", the
 * plus and "love" tear open beside it as the sheet blushes, love goes over to the front ("love letters"), and you go in through its l. Love view is put in place while the paper
 * hides everything. Tap or Back goes straight in.
 */
export function LoveOpening({ change, onDone }: { change: () => Promise<unknown>; onDone: () => void }) {
  const { colors, couple } = useTheme();
  const { look } = useLook();
  const { width: W, height: H } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const edges = useImage(EDGES);
  const [late, setLate] = useState(false);
  const cancels = useRef<(() => void)[]>([]);
  const phase = useRef<'out' | 'paper' | 'in'>('out');
  const began = useRef(false);
  const torn = useRef(false);

  const away = useSharedValue(0);
  const tear = useSharedValue(0);
  const swap = useSharedValue(0);
  const time = useSharedValue(0);
  const shown = useSharedValue(reduceMotion ? 0 : 1);

  const camera = useMemo(() => loveCamera(W, H), [W, H]);
  // The page's own paper, turning into Love view's as love tears open.
  const [sheets] = useState(() => {
    const love = makeTheme(look, 1, true);
    const sheet = (desk: string, ink: string) => ({ paper: rgb(desk), rule: rgb(mixHex(desk, ink.slice(0, 7), 0.22)) });
    return { from: sheet(colors.desk, colors.onDesk), to: sheet(love.colors.desk, love.colors.onDesk), inside: rgb(love.couple!.wax) };
  });

  const uniforms = useDerivedValue(() => {
    const out = walked({ through: camera.out }, 1 - away.get());
    const push = away.get() < 1 ? out : walked(camera, time.get());
    const open = tear.get();
    const at = loveLook(camera, 1 - out, open, swap.get(), away.get() < 1 ? 0 : push);
    const at3 = loveWords(swap.get());
    const mix = (a: number[], b: number[]) => a.map((v, i) => v + ((b[i] ?? v) - v) * open);
    return {
      size: [W, H], look: [at.x, at.y], k: at.k, open, dusk: Math.min(1, push / 0.5), see: seen(push), rules: 1,
      paper: mix(sheets.from.paper, sheets.to.paper), rule: mix(sheets.from.rule, sheets.to.rule), inside: sheets.inside,
      atLetters: [at3.letters.x, at3.letters.y], atPlus: [at3.plus.x, at3.plus.y], atLove: [at3.love.x, at3.love.y], swap: swap.get(),
    };
  });

  const later = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    cancels.current.push(() => clearTimeout(id));
  }, []);
  const calm = useCallback((fn: () => void, ms: number, frames?: number) => { cancels.current.push(afterCalmFrames(fn, ms, frames)); }, []);

  const finish = useCallback(() => {
    wayIn.set(1);
    roomHidden.set(0);
    onDone();
  }, [onDone]);
  const goIn = useCallback((ms: number) => {
    if (phase.current !== 'paper') return;
    phase.current = 'in';
    cancels.current.forEach((stop) => stop());
    cancels.current = [];
    if (reduceMotion) {
      shown.set(withTiming(0, { duration: FADE_MS }, (done) => { if (done) runOnJS(finish)(); }));
      return;
    }
    roomHidden.set(0);
    // Skipped: love opens where it is, and the camera goes there.
    cancelAnimation(swap);
    tear.set(withTiming(1, { duration: ms / 3 }));
    wayIn.set(withTiming(1, { duration: ms, easing: WALK }));
    time.set(withTiming(1, { duration: ms, easing: WALK }, (done) => { if (done) runOnJS(finish)(); }));
    later(arriveHaptic, ms * 0.86);
  }, [reduceMotion, shown, time, tear, swap, finish, later]);

  /** Nothing can be seen but the paper: Love view goes in behind it, and once it is drawn, love tears open. */
  const proceed = useCallback(() => {
    if (torn.current) return;
    torn.current = true;
    calm(() => {
      if (reduceMotion) { later(() => goIn(0), HOLD_MS); return; }
      tapHaptic();
      // The whole take is handed to the thread that draws, in one go: React being busy can't hold up a step of it.
      const move = TEAR_MS + SUM_MS;
      const way = move + SWAP_MS + READ_MS;
      roomHidden.set(1);
      roomHidden.set(withDelay(way - ROOM_FIRST_MS, withTiming(0, { duration: 0 })));
      tear.set(withTiming(1, { duration: TEAR_MS, easing: EASE_IN_OUT }));
      swap.set(withDelay(move, withTiming(1, { duration: SWAP_MS, easing: Easing.linear })));
      wayIn.set(withDelay(way, withTiming(1, { duration: IN_MS, easing: WALK })));
      time.set(withDelay(way, withTiming(1, { duration: IN_MS, easing: WALK }, (done) => { if (done) runOnJS(finish)(); })));
      later(heartbeatHaptic, TEAR_MS * 0.9);
      later(liftHaptic, move);
      later(setDownHaptic, move + SWAP_MS * 0.93);
      later(() => { phase.current = 'in'; }, way);
      later(arriveHaptic, way + IN_MS * 0.86);
    }, DRAWN_MAX_MS, BUILT_FRAMES);
  }, [reduceMotion, tear, swap, time, calm, later, goIn, finish]);
  /** Love view on is all it waits for, never for the word of it to reach your partner's phone. */
  const behind = useCallback(() => {
    phase.current = 'paper';
    router.navigate('/');
    void change().catch(() => undefined).then(proceed);
    later(proceed, CHANGE_MAX_MS);
  }, [change, proceed, later]);
  useEffect(() => { if (couple && phase.current === 'paper') proceed(); }, [couple, proceed]);

  useEffect(() => {
    const id = setTimeout(() => setLate(true), PICTURE_MAX_MS);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (began.current || !(edges || late)) return;
    began.current = true;
    if (!paper || !edges) { // No shapes: no show, Love view just opens.
      router.navigate('/');
      void change().catch(() => undefined).then(finish);
      return;
    }
    const start = () => {
      if (reduceMotion) {
        tear.set(1);
        swap.set(1);
        away.set(1);
        shown.set(withTiming(1, { duration: FADE_MS }, (done) => { if (done) runOnJS(behind)(); }));
        return;
      }
      wayIn.set(withTiming(0, { duration: OUT_MS, easing: FALL }));
      away.set(withTiming(1, { duration: OUT_MS, easing: FALL }, (done) => { if (done) runOnJS(behind)(); }));
    };
    calm(start, 300);
  }, [edges, late, reduceMotion, change, finish, behind, calm, away, tear, swap, shown]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { goIn(SKIP_MS); return true; });
    return () => back.remove();
  }, [goIn]);
  useEffect(() => () => { cancels.current.forEach((stop) => stop()); wayIn.set(1); roomHidden.set(0); }, []);

  const style = useAnimatedStyle(() => ({ opacity: shown.get() }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => goIn(SKIP_MS)} accessibilityRole="button" accessibilityLabel="Go straight to Love view">
        {paper && edges ? (
          <TornSheet width={W} height={H} paper={paper} uniforms={uniforms}>
                {[0, 1].map((n) => (
                  <ImageShader key={n} image={edges} fit="none" rect={{ x: 0, y: 0, width: LOVE_FIELD.width * LOVE_FIELD.perUnit, height: LOVE_FIELD.height * LOVE_FIELD.perUnit }} sampling={{ filter: 1, mipmap: 0 }} />
                ))}
              </TornSheet>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}
