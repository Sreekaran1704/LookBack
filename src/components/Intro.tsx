import { useAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Appearance, Pressable, StyleSheet, View } from 'react-native';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Animated, { Easing, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { settingsRepository, type Entry } from '../data';
import { tapHaptic } from '../lib/haptics';
import { useTheme, withAlpha } from '../theme';
import { MARK } from '../theme/logoPaths';
import { paperByName, WINE } from '../theme/papers';
import { EASE_OUT } from './transitions';

interface Props {
  entries: Entry[];
  today: string;
  onDone: () => void;
}

/**
 * The native splash's two pictures (app.json → expo-splash-screen): the logo on Butter, by day and by lamplight. Android
 * draws it before the app runs, so it follows the phone's own dark mode, not the paper picked here; the intro starts
 * from exactly the same picture, so nothing jumps when the splash hides. Change them together.
 */
const BUTTER = paperByName('ivory');
const SPLASH = {
  day: { sheet: BUTTER.light, ink: WINE },
  night: { sheet: BUTTER.dark, ink: BUTTER.tile },
} as const;
/** The splash picture's `imageWidth`, and how much of its height the logo fills (assets/splash-icon.png, centred). */
const SPLASH_IMAGE_DP = 180;
const MARK_H = SPLASH_IMAGE_DP * (636 / 1024);
const MARK_W = MARK_H * (MARK.width / MARK.height);

/**
 * The beats (ms from the clock's start):
 * 0–760 the l waves hello, leaning from its foot, with one soft click as it swings over (`CLICK_AT`);
 * 700–1650 a line of its ink draws out from its foot and lies down on the first rule of today's page, and the sheet
 * parts along that line (top half up with the l, bottom half down), so the page comes into view around the line. Only
 * transforms move while it parts: nothing is blended over the whole screen.
 */
const WAVE = [{ deg: -9, ms: 180 }, { deg: 11, ms: 220 }, { deg: -5, ms: 190 }, { deg: 0, ms: 170 }] as const;
const CLICK_AT = 180;
const LINE_AT = 700;
const DRAW_MS = 340;
const LAY_AT = 880;
const LAY_MS = 420;
const OPEN_AT = 1090;
const OPEN_MS = 560;
const LINE_FADE_MS = 160;
const LINE_PX = 2.4;
/** Where today's page's first rule sits, as a share of the screen's height (the line lies down there). */
const FIRST_RULE_SHARE = 0.41;
/** How soft the parting edges of the sheet are (px). */
const FEATHER = 90;
/**
 * The clock starts once frames arrive on time (`CALM_FRAMES` in a row, each under `CALM_GAP_MS` apart): the home page
 * underneath is drawn for the first time right after mounting (~220 ms, then a few slow frames on the phone), still
 * hidden under the sheet, so that doesn't eat the opening beat. `CALM_MAX_MS` caps the wait.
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
 * The startup moment: the logo waves, then its ink runs out into today's first rule and the page opens around it. Tap to
 * skip; with "reduce motion" it is a short fade. The click is opt-in (You → Launch sound). Nothing in React changes
 * while it runs (a mid-motion re-render cost a 29 ms frame).
 */
export function Intro({ onDone }: Props) {
  const theme = useTheme();
  const { width: W, height: H } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  // Read once: the splash was drawn with the phone's setting at launch.
  const [{ sheet, ink }] = useState(() => (Appearance.getColorScheme() === 'dark' ? SPLASH.night : SPLASH.day));
  const [armed, setArmed] = useState(false);
  const leaving = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const withSound = useRef(false);
  const click = useAudioPlayer(CLICK);

  const lean = useSharedValue(0);
  const draw = useSharedValue(0);
  const lay = useSharedValue(0);
  const open = useSharedValue(0);
  const fade = useSharedValue(0);

  useEffect(() => {
    setVolume(click, CLICK_VOLUME);
    settingsRepository.getLaunchSound().then((on) => remember(withSound, on), () => undefined);
  }, [click]);

  const markY = (H - MARK_H) / 2;
  const footY = markY + MARK_H;
  const ruleY = H * FIRST_RULE_SHARE;
  const lineW = W - theme.spacing.gutter * 2;
  // The two halves of the sheet, overlapping by a feather each side of the rule so the seam is closed at rest.
  const topH = ruleY + FEATHER;
  const bottomTop = ruleY - FEATHER;
  const clear = withAlpha(sheet, 0);

  const finish = useCallback(() => onDone(), [onDone]);
  const leave = useCallback((fast: boolean) => {
    if (leaving.current) return;
    leaving.current = true;
    timers.current.forEach(clearTimeout);
    const ms = fast ? 260 : OPEN_MS;
    if (fast) lay.set(withTiming(1, { duration: 200 }));
    open.set(withTiming(1, { duration: ms, easing: Easing.inOut(Easing.cubic) }));
    fade.set(withDelay(Math.max(0, ms - LINE_FADE_MS), withTiming(1, { duration: LINE_FADE_MS }, (done) => {
      if (done) runOnJS(finish)();
    })));
  }, [lay, open, fade, finish]);

  // The native splash is the same picture: hide it as soon as this is on screen. Start the clock a few frames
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
      at(theme.motion.introReducedHoldMs, () => leave(true));
    } else {
      lean.set(withSequence(...WAVE.map(({ deg, ms }) => withTiming(deg, { duration: ms, easing: Easing.inOut(Easing.sin) }))));
      at(CLICK_AT, () => {
        tapHaptic();
        if (withSound.current) click.seekTo(0).then(() => click.play()).catch(() => undefined);
      });
      draw.set(withDelay(LINE_AT, withTiming(1, { duration: DRAW_MS, easing: EASE_OUT })));
      lay.set(withDelay(LAY_AT, withTiming(1, { duration: LAY_MS, easing: Easing.inOut(Easing.cubic) })));
      at(OPEN_AT, () => leave(false));
    }
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, [armed, reduceMotion, leave, lean, draw, lay, click, theme.motion.introReducedHoldMs]);

  const topStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -open.get() * topH }] }));
  const bottomStyle = useAnimatedStyle(() => ({ transform: [{ translateY: open.get() * (H - bottomTop) }] }));
  const markStyle = useAnimatedStyle(() => {
    const l = lay.get();
    return {
      opacity: 1 - l,
      transform: [
        // Lifts as its ink leaves it, then goes up with the top half of the sheet.
        { translateY: -l * MARK_H * 0.25 - open.get() * topH },
        { rotate: `${lean.get()}deg` },
      ],
    };
  });
  const lineStyle = useAnimatedStyle(() => {
    const d = draw.get();
    const l = lay.get();
    return {
      opacity: d > 0 ? 1 - fade.get() : 0,
      transform: [
        { translateY: footY + (ruleY - footY) * l },
        // Out from the foot both ways: a short stroke first, then the whole width of the page's rule.
        { scaleX: (0.04 + d * 0.46) * (1 - l) + l },
      ],
    };
  });

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View pointerEvents="none" style={[{
        position: 'absolute', left: 0, right: 0, top: 0, height: topH,
        backgroundImage: `linear-gradient(180deg, ${sheet} 0%, ${sheet} ${((ruleY / topH) * 100).toFixed(1)}%, ${clear} 100%)`,
      }, topStyle]} />
      <Animated.View pointerEvents="none" style={[{
        position: 'absolute', left: 0, right: 0, top: bottomTop, height: H - bottomTop + FEATHER,
        backgroundImage: `linear-gradient(180deg, ${clear} 0%, ${sheet} ${((FEATHER / (H - bottomTop + FEATHER)) * 100).toFixed(1)}%, ${sheet} 100%)`,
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
        <Animated.View style={[{ position: 'absolute', left: (W - MARK_W) / 2, top: markY, width: MARK_W, height: MARK_H, transformOrigin: '50% 100%' }, markStyle]}>
          <Svg width={MARK_W} height={MARK_H} viewBox={`0 0 ${MARK.width} ${MARK.height}`}>
            <Path d={MARK.d} fill={ink} />
          </Svg>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[{
          position: 'absolute', left: (W - lineW) / 2, top: 0, width: lineW, height: LINE_PX, borderRadius: LINE_PX / 2, backgroundColor: ink,
        }, lineStyle]} />
      </Pressable>
    </View>
  );
}
