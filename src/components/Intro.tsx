import { useAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Animated, { Easing, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { settingsRepository, type Entry } from '../data';
import { tapHaptic } from '../lib/haptics';
import { useTheme, withAlpha } from '../theme';
import { cassetteFace } from '../theme/cassetteFaces';
import { Cassette } from './scrapbook/Cassette';
import { EASE_OUT } from './transitions';

interface Props {
  entries: Entry[];
  today: string;
  onDone: () => void;
}

/** The splash's background (app.json → expo-splash-screen → backgroundColor), so nothing jumps when it hides. */
const SPLASH_BG = '#0B0B0C';
/** The cassette, as a share of the screen's width, and the tilt it settles at. */
const CASSETTE_SHARE = 0.7;
const SETTLE_TILT = -2;

/**
 * The three beats (ms from the clock's start; the user found a first 800 ms cut too fast to follow):
 * 0–450 the cassette settles in with a slight tilt while a narrow reflection runs across it;
 * 450–1000 the take-up reel starts, pulls the tape taut and catches the other one (one soft click, `CATCH_AT`);
 * 1000–2100 a strip of tape draws out of the head opening and lies down on the first rule of today's page, and the dark
 * sheet parts along that line (top half up with the cassette, bottom half down), so the page comes into view around
 * the tape. Only transforms move while it parts: nothing is blended over the whole screen.
 */
const SETTLE_MS = 450;
const SHINE_MS = 700;
const TAKEUP_AT = 450;
const CATCH_AT = 760;
const TAPE_AT = 1000;
const DRAW_MS = 380;
const LAY_AT = 1250;
const LAY_MS = 420;
const OPEN_AT = 1500;
const OPEN_MS = 560;
const TAPE_FADE_MS = 160;
/** How fast the reels run once both turn (degrees per ms), and the strip of tape's thickness. */
const REEL_SPEED = 1.5;
const TAPE_PX = 2.4;
/** Where today's page's first rule sits, as a share of the screen's height (the strip lies down there). */
const FIRST_RULE_SHARE = 0.41;
/** How soft the parting edges of the dark sheet are (px). */
const FEATHER = 90;
/**
 * The clock starts once frames arrive on time (`CALM_FRAMES` in a row, each under `CALM_GAP_MS` apart): the home page
 * underneath is drawn for the first time right after mounting (~220 ms, then a few slow frames on the phone), still
 * hidden under the dark sheet, so that doesn't eat the opening beat. `CALM_MAX_MS` caps the wait.
 */
const CALM_FRAMES = 4;
const CALM_GAP_MS = 20;
const CALM_MAX_MS = 1200;

const CLICK = require('../../assets/sounds/tape-clunk.wav');
const CLICK_VOLUME = 0.35;

function setVolume(player: AudioPlayer, volume: number) {
  player.volume = volume;
}
function remember(ref: { current: boolean }, value: boolean) {
  ref.current = value;
}

/**
 * The startup moment: the app's own cassette arriving, catching and threading itself onto today's page. The native
 * splash is only the dark background, so the app opens straight into it. Tap to skip; with "reduce motion" it is a
 * short fade. The click is opt-in (You → Launch sound). Nothing in React changes while it runs (a mid-motion
 * re-render cost a 29 ms frame).
 */
export function Intro({ onDone }: Props) {
  const theme = useTheme();
  const { width: W, height: H } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [armed, setArmed] = useState(false);
  const leaving = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const withSound = useRef(false);
  const click = useAudioPlayer(CLICK);

  const settle = useSharedValue(0);
  const shine = useSharedValue(0);
  const left = useSharedValue(0);
  const right = useSharedValue(0);
  const draw = useSharedValue(0);
  const lay = useSharedValue(0);
  const open = useSharedValue(0);
  const fade = useSharedValue(0);
  const reels = useMemo(() => [left, right] as const, [left, right]);

  useEffect(() => {
    setVolume(click, CLICK_VOLUME);
    settingsRepository.getLaunchSound().then((on) => remember(withSound, on), () => undefined);
  }, [click]);

  const cassW = W * CASSETTE_SHARE;
  const cassH = cassW * 0.63;
  const cassX = (W - cassW) / 2;
  const cassY = H * 0.42 - cassH / 2;
  const corner = cassetteFace(theme.cassette.id).corner * (cassW / 100);
  // The head opening at the foot of the cassette, where the tape shows; and the rule it lies down on.
  const headY = cassY + cassH * (61.9 / 63);
  const ruleY = H * FIRST_RULE_SHARE;
  const tapeW = W - theme.spacing.gutter * 2;
  // The two halves of the dark sheet, overlapping by a feather each side of the rule so the seam is closed at rest.
  const topH = ruleY + FEATHER;
  const bottomTop = ruleY - FEATHER;
  const clear = withAlpha(SPLASH_BG, 0);

  const finish = useCallback(() => onDone(), [onDone]);
  const leave = useCallback((fast: boolean) => {
    if (leaving.current) return;
    leaving.current = true;
    timers.current.forEach(clearTimeout);
    const ms = fast ? 260 : OPEN_MS;
    if (fast) lay.set(withTiming(1, { duration: 200 }));
    open.set(withTiming(1, { duration: ms, easing: Easing.inOut(Easing.cubic) }));
    fade.set(withDelay(Math.max(0, ms - TAPE_FADE_MS), withTiming(1, { duration: TAPE_FADE_MS }, (done) => {
      if (done) runOnJS(finish)();
    })));
  }, [lay, open, fade, finish]);

  // The native splash is the same dark sheet: hide it as soon as this is on screen. Start the clock a few frames
  // later, once the page underneath has had its (slow) first draw.
  useEffect(() => {
    let first = 0;
    let last = 0;
    let calm = 0;
    let id = 0;
    const tick = (now: number) => {
      if (!first) {
        first = now;
        SplashScreen.hideAsync().catch(() => undefined);
      } else {
        calm = now - last < CALM_GAP_MS ? calm + 1 : 0;
      }
      last = now;
      if (calm >= CALM_FRAMES || now - first > CALM_MAX_MS) setArmed(true);
      else id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (!armed) return;
    const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
    if (reduceMotion) {
      settle.set(withTiming(1, { duration: theme.motion.imageFadeMs }));
      at(theme.motion.introReducedHoldMs, () => leave(true));
    } else {
      // Beat 1: in from a touch above and bigger, turning to rest at a slight tilt; the light runs across it.
      settle.set(withTiming(1, { duration: SETTLE_MS, easing: EASE_OUT }));
      shine.set(withTiming(1, { duration: SHINE_MS, easing: Easing.inOut(Easing.quad) }));
      // Beat 2: the take-up reel winds up to speed, the other is pulled along once the tape is taut.
      const runFor = OPEN_AT + OPEN_MS - TAPE_AT + 200;
      const spinUp = (from: number) => {
        const ms = TAPE_AT - from;
        const angle = (REEL_SPEED * ms) / 2;
        return withDelay(from, withSequence(
          withTiming(angle, { duration: ms, easing: Easing.in(Easing.quad) }),
          withTiming(angle + REEL_SPEED * runFor, { duration: runFor, easing: Easing.linear }),
        ));
      };
      right.set(spinUp(TAKEUP_AT));
      left.set(spinUp(CATCH_AT));
      at(CATCH_AT, () => {
        tapHaptic();
        if (withSound.current) click.seekTo(0).then(() => click.play()).catch(() => undefined);
      });
      // Beat 3: the tape draws out of the head and lies down on today's first rule; then the page opens around it.
      draw.set(withDelay(TAPE_AT, withTiming(1, { duration: DRAW_MS, easing: EASE_OUT })));
      lay.set(withDelay(LAY_AT, withTiming(1, { duration: LAY_MS, easing: Easing.inOut(Easing.cubic) })));
      at(OPEN_AT, () => leave(false));
    }
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, [armed, reduceMotion, leave, settle, shine, left, right, draw, lay, click, theme.motion.imageFadeMs, theme.motion.introReducedHoldMs]);

  const topStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -open.get() * topH }] }));
  const bottomStyle = useAnimatedStyle(() => ({ transform: [{ translateY: open.get() * (H - bottomTop) }] }));
  const cassStyle = useAnimatedStyle(() => {
    const s = settle.get();
    const l = lay.get();
    return {
      opacity: Math.min(1, s * 1.6) * (1 - l * 0.85),
      transform: [
        // Lifts as the tape leaves it, then goes up with the top half of the sheet.
        { translateY: (1 - s) * -14 - l * cassH * 0.25 - open.get() * topH },
        { scale: 1.05 - s * 0.05 - l * 0.06 },
        { rotate: `${SETTLE_TILT - (1 - s) * 4}deg` },
      ],
    };
  });
  // A narrow band of light crossing the shell from the left, the way a reflection slides over plastic as it turns.
  const shineStyle = useAnimatedStyle(() => ({
    opacity: Math.sin(Math.PI * shine.get()),
    transform: [{ translateX: -cassW * 0.3 + shine.get() * cassW * 1.4 }, { rotate: '18deg' }],
  }));
  const tapeStyle = useAnimatedStyle(() => {
    const d = draw.get();
    const l = lay.get();
    return {
      opacity: d > 0 ? 1 - fade.get() : 0,
      transform: [
        { translateY: headY + (ruleY - headY) * l },
        // Out of the head both ways: a short strip first, then the whole width of the page's rule.
        { scaleX: (0.18 + d * 0.32) * (1 - l) + l },
      ],
    };
  });

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View pointerEvents="none" style={[{
        position: 'absolute', left: 0, right: 0, top: 0, height: topH,
        backgroundImage: `linear-gradient(180deg, ${SPLASH_BG} 0%, ${SPLASH_BG} ${((ruleY / topH) * 100).toFixed(1)}%, ${clear} 100%)`,
      }, topStyle]} />
      <Animated.View pointerEvents="none" style={[{
        position: 'absolute', left: 0, right: 0, top: bottomTop, height: H - bottomTop + FEATHER,
        backgroundImage: `linear-gradient(180deg, ${clear} 0%, ${SPLASH_BG} ${((FEATHER / (H - bottomTop + FEATHER)) * 100).toFixed(1)}%, ${SPLASH_BG} 100%)`,
      }, bottomStyle]} />
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => {
          tapHaptic();
          leave(true);
        }}
        accessibilityRole="button"
        accessibilityLabel="Skip the intro"
      >
        <Animated.View style={[{ position: 'absolute', left: cassX, top: cassY, width: cassW, height: cassH }, cassStyle]}>
          <Cassette width={cassW} title="LookBack" detail="C·365" played={0.2} reels={reels} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: corner, overflow: 'hidden' }]}>
            <Animated.View style={[{
              position: 'absolute', top: -cassH * 0.3, width: cassW * 0.1, height: cassH * 1.6,
              backgroundImage: `linear-gradient(90deg, ${withAlpha(theme.paper.light, 0)} 0%, ${withAlpha(theme.paper.light, 0.42)} 50%, ${withAlpha(theme.paper.light, 0)} 100%)`,
            }, shineStyle]} />
          </View>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[{
          position: 'absolute', left: (W - tapeW) / 2, top: 0, width: tapeW, height: TAPE_PX, borderRadius: TAPE_PX / 2,
          backgroundColor: theme.cassette.tape,
          backgroundImage: `linear-gradient(180deg, ${withAlpha(theme.paper.light, 0.35)} 0%, ${withAlpha(theme.paper.light, 0)} 60%)`,
        }, tapeStyle]} />
      </Pressable>
    </View>
  );
}
