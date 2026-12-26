import { ImageShader, Skia, useImage } from '@shopify/react-native-skia';
import { useAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as SplashScreen from 'expo-splash-screen';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, makeMutable, runOnJS, useAnimatedStyle, useDerivedValue, useFrameCallback, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { settingsRepository } from '../data';
import { iconShowing } from '../device/appIcon';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { arriveHaptic, tapHaptic } from '../lib/haptics';
import { tellsRename } from '../lib/rename';
import { ART, cameraFor, FIELD, homeScale, lookAt, seen, SHEETS, SPLASH_DP, TORN_PAPER, walked } from '../lib/tornName';
import { APP_VERSION } from '../lib/version';
import { useTheme } from '../theme';
import { TornSheet } from './TornSheet';
import { EASE_IN_OUT } from './transitions';

interface Props {
  /** Home is there behind the paper (mounted; it may not have been drawn yet). */
  room: boolean;
  /** The moment to build Home. */
  onBuild: () => void;
  onDone: () => void;
}

/** The icon's artwork, whole and unaltered, by the icon's name. */
const ICONS: Record<string, number> = {
  PaperInk: require('../../assets/icon.png'),
  PaperIvory: require('../../assets/icons/PaperIvory.png'),
  PaperTobacco: require('../../assets/icons/PaperTobacco.png'),
  PaperOxblood: require('../../assets/icons/PaperOxblood.png'),
  PaperNavy: require('../../assets/icons/PaperNavy.png'),
};
const EDGES: number = require('../../assets/torn-name.png');
const paper = Skia.RuntimeEffect.Make(TORN_PAPER);

/** Android's own launch pictures (plugins/withPaperSplash.js) and how wide it draws each (dp). */
const LAUNCH: Record<string, { art: number; dp: number }> = {
  PaperInk: { art: require('../../assets/splash/PaperInk.png'), dp: SPLASH_DP },
  PaperIvory: { art: require('../../assets/splash/PaperIvory.png'), dp: SPLASH_DP * 1.6 },
  PaperTobacco: { art: require('../../assets/splash/PaperTobacco.png'), dp: SPLASH_DP * 1.6 },
  PaperOxblood: { art: require('../../assets/splash/PaperOxblood.png'), dp: SPLASH_DP * 1.6 },
  PaperNavy: { art: require('../../assets/splash/PaperNavy.png'), dp: SPLASH_DP * 1.6 },
};
/**
 * The launch picture once more, in the app: it stands wherever the app has nothing to show yet, so whenever Android takes its own away, what is behind it is the same.
 */
export function LaunchPicture() {
  const [icon] = useState(iconShowing);
  const { art, dp } = LAUNCH[icon] ?? LAUNCH.PaperInk!;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: (SHEETS[icon] ?? SHEETS.PaperInk!).paper }]}>
      <Image source={art} fadeDuration={0} style={{ width: dp, height: dp }} />
    </View>
  );
}

/**
 * One take (ms from the clock's start): the camera draws back from the icon while the rest of the name tears open along the ruled lines (`TEAR_AT`), stays long
 * enough to be read (`READ_MS`), and goes in through the l to Home. Nothing can be seen inside until it is 70% of the way there (`SEE_FROM`). No cut and no fade.
 *
 * Home is prepared while the name tears (`BUILD_AT`): that work is not on the thread that draws, so nothing moving feels it. Only its last step holds the screen up (~0.2 s),
 * and it lands while the name stands still to be read. Built before the clock, the icon stood there for a second and a half; asked for only once the name stood, the name
 * did (2026-12-25, the user turned down both). `BUILD_AT` counts from the first movement: the last step comes 0.09 to 0.16 s after it, so never before the tear has ended: at 380 it froze the tear's last stretch. A slower phone only reads a little longer.
 */
const BACK_MS = 480;
const TEAR_AT = 20;
const TEAR_MS = 540;
const BUILD_AT = TEAR_AT + TEAR_MS - 80;
const READ_MS = 60;
const IN_MS = 740;
/** Home starts falling into place this long before the camera moves, behind the paper: its first frame is a slow one. */
const ROOM_FIRST_MS = 60;
/** However long Home takes, it goes in by then. */
const ROOM_MAX_MS = 2500;
const DRAWN_MAX_MS = 260;
const QUIET_FRAMES = 3;
const QUIET_GAP_MS = 18;
const SKIP_MS = 420;
/** Reduce motion: the name takes the icon's place, then Home the name's. */
const SWAP_MS = 180;
/** Frames on time (each under `CALM_GAP_MS` apart) before Android's launch picture goes: the paper's first draw has to be on screen. */
const CALM_FRAMES = 4;
const CALM_GAP_MS = 20;
const SETTLED_MAX_MS = 900;
/** The most it waits for the artwork. */
const PICTURE_MAX_MS = 1500;

const CLICK = require('../../assets/sounds/tape-clunk.wav');
const CLICK_VOLUME = 0.35;

/** How far in the camera is: 1 once the app is open. Home stands further off behind the paper until then. */
export const wayIn = makeMutable(1);

/** 1 while the paper hides everything (Love view's opening): what is behind it isn't drawn at all. */
export const roomHidden = makeMutable(0);

/** Home, seen through the paper: further away until the camera is through. */
export function useRoomBehind() {
  return useAnimatedStyle(() => ({ opacity: roomHidden.get() ? 0 : 1, transform: [{ scale: homeScale(wayIn.get()) }] }));
}

export const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

function setVolume(player: AudioPlayer, volume: number) {
  player.volume = volume;
}
function remember(ref: { current: boolean }, value: boolean) {
  ref.current = value;
}

/**
 * The startup moment, in one shot: the app icon that was tapped, the name torn out of the same sheet, and in through its l to
 * Home. Tap to go straight in. Nothing in React changes while it runs. The click is opt-in (You → Launch sound).
 */
export function Intro({ room, onBuild, onDone }: Props) {
  const theme = useTheme();
  const { width: W, height: H } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [icon] = useState(iconShowing);
  const art = useImage(ICONS[icon] ?? ICONS.PaperInk!);
  const edges = useImage(EDGES);
  const drawn = art !== null && edges !== null;
  const [late, setLate] = useState(false);
  /** Whether to tell the whole name: null until it's known. Whoever hasn't been told it yet sees only the l, and goes in through it. */
  const [named, setNamed] = useState<boolean | null>(null);
  const [roomLate, setRoomLate] = useState(false);
  const ready = ((drawn && named !== null) || late);
  /** The name has been read, or skipped: in as soon as Home is there. */
  const [read, setRead] = useState(false);
  const hurry = useRef(false);
  const [armed, setArmed] = useState(false);
  const leaving = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const withSound = useRef(false);
  const click = useAudioPlayer(CLICK);

  const back = useSharedValue(0);
  const tear = useSharedValue(0);
  const time = useSharedValue(0);
  const shown = useSharedValue(1);
  const quiet = useSharedValue(0);
  const going = useSharedValue(false);
  const pace = useSharedValue(IN_MS);

  useEffect(() => {
    setVolume(click, CLICK_VOLUME);
    settingsRepository.getLaunchSound().then((on) => remember(withSound, on), () => undefined);
    settingsRepository.getWhatsNewSeen().then((last) => setNamed(!tellsRename({ seen: last, current: APP_VERSION })), () => setNamed(true));
  }, [click]);

  const camera = useMemo(() => cameraFor(W, H), [W, H]);
  const colors = useMemo(() => {
    const sheet = SHEETS[icon] ?? SHEETS.PaperInk!;
    return { paper: rgb(sheet.paper), rule: rgb(sheet.rule), inside: rgb(sheet.inside) };
  }, [icon]);

  const uniforms = useDerivedValue(() => {
    const push = walked(camera, time.get());
    const at = lookAt(camera, back.get(), push);
    return {
      size: [W, H], look: [at.x, at.y], k: at.k, open: tear.get(), dusk: Math.min(1, push / 0.5), see: seen(push), rules: Math.max(back.get(), Math.min(1, push * 3)),
      paper: colors.paper, rule: colors.rule, inside: colors.inside,
    };
  });

  const finish = useCallback(() => {
    wayIn.set(1);
    onDone();
  }, [onDone]);
  /** All that goes with the way in (the camera is moving already: `off`). */
  const goneIn = useCallback((ms: number) => {
    if (leaving.current) return;
    leaving.current = true;
    timers.current.forEach(clearTimeout);
    if (reduceMotion) {
      shown.set(withTiming(0, { duration: SWAP_MS }, (done) => { if (done) runOnJS(finish)(); }));
      return;
    }
    timers.current.push(setTimeout(arriveHaptic, ROOM_FIRST_MS + ms * 0.86));
    // The clock is over Home from here on, no longer over the paper (nothing in React changes).
    timers.current.push(setTimeout(() => setStatusBarStyle(theme.dark ? 'light' : 'dark'), ROOM_FIRST_MS + ms * 0.8));
  }, [reduceMotion, shown, finish, theme.dark]);
  /**
   * In, from the thread that draws: as soon as Home's own first frames are over (`QUIET_FRAMES` on time, or `DRAWN_MAX_MS`), however busy React still is. Asked from React, the
   * name stood a quarter of a second longer than it had to.
   */
  const off = useFrameCallback(({ timeSincePreviousFrame: gap, timeSinceFirstFrame: since }) => {
    'worklet';
    quiet.set(gap !== null && gap < QUIET_GAP_MS ? quiet.get() + 1 : 0);
    if (going.get() || (quiet.get() < QUIET_FRAMES && since < DRAWN_MAX_MS)) return;
    going.set(true);
    const ms = pace.get();
    if (!reduceMotion) {
      const way = { duration: ms, easing: Easing.bezier(0.42, 0, 0.72, 0.92) };
      wayIn.set(withTiming(1, { ...way, duration: ms + ROOM_FIRST_MS }));
      time.set(withDelay(ROOM_FIRST_MS, withTiming(1, way, (done) => { if (done) runOnJS(finish)(); })));
    }
    runOnJS(goneIn)(ms);
  }, false);
  const goIn = useCallback((ms: number) => {
    pace.set(ms);
    off.setActive(true);
  }, [pace, off]);

  useEffect(() => {
    if (!reduceMotion) wayIn.set(0);
    const id = setTimeout(() => setLate(true), PICTURE_MAX_MS);
    const roomId = setTimeout(() => setRoomLate(true), ROOM_MAX_MS);
    return () => { clearTimeout(id); clearTimeout(roomId); };
  }, [reduceMotion]);

  // The native splash is this very picture: it goes once the paper is on screen, and the clock starts.
  useEffect(() => {
    if (!ready) return;
    let first = 0;
    let last = 0;
    let calm = 0;
    let id = 0;
    const tick = (now: number) => {
      if (!first) first = now;
      else calm = now - last < CALM_GAP_MS ? calm + 1 : 0;
      last = now;
      if (calm < CALM_FRAMES && now - first <= SETTLED_MAX_MS) { id = requestAnimationFrame(tick); return; }
      SplashScreen.hideAsync().catch(() => undefined);
      setArmed(true);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [ready]);

  useEffect(() => {
    if (!armed) return;
    const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
    const pending = timers.current;
    at(named && drawn && paper && !reduceMotion ? BUILD_AT : 0, onBuild);
    if (!paper || !drawn || !named) at(0, () => setRead(true));
    else if (reduceMotion) {
      shown.set(withSequence(withTiming(0.001, { duration: SWAP_MS }), withTiming(1, { duration: SWAP_MS })));
      back.set(withDelay(SWAP_MS, withTiming(1, { duration: 0 })));
      tear.set(withDelay(SWAP_MS, withTiming(1, { duration: 0 })));
      at(theme.motion.introReducedHoldMs + SWAP_MS * 2, () => setRead(true));
    } else {
      back.set(withTiming(1, { duration: BACK_MS, easing: EASE_IN_OUT }));
      tear.set(withDelay(TEAR_AT, withTiming(1, { duration: TEAR_MS, easing: Easing.bezier(0.3, 0, 0.4, 1) })));
      at(TEAR_AT, () => {
        tapHaptic();
        if (withSound.current) click.seekTo(0).then(() => click.play()).catch(() => undefined);
      });
      at(TEAR_AT + TEAR_MS + READ_MS, () => setRead(true));
    }
    return () => pending.forEach(clearTimeout);
  }, [armed, named, drawn, reduceMotion, onBuild, back, tear, shown, click, theme.motion.introReducedHoldMs]);

  useEffect(() => {
    if (!read || !(room || roomLate)) return;
    goIn(!paper || !drawn ? 0 : hurry.current ? SKIP_MS : IN_MS);
  }, [read, room, roomLate, drawn, goIn]);
  const skip = () => {
    if (leaving.current || !armed) return;
    tapHaptic();
    hurry.current = true;
    onBuild();
    if (read && room) goIn(SKIP_MS);
    else setRead(true);
  };

  const style = useAnimatedStyle(() => ({ opacity: shown.get() }));
  // Under the paper until the camera moves: the paper is drawn a few frames after it is asked for, and Home would show meanwhile.
  const waiting = useAnimatedStyle(() => ({ opacity: back.get() > 0 || time.get() > 0 ? 0 : 1 }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={skip} accessibilityRole="button" accessibilityLabel="Skip the intro">
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, waiting]}><LaunchPicture /></Animated.View>
        {paper && drawn ? (
          <TornSheet width={W} height={H} paper={paper} uniforms={uniforms}>
                <ImageShader image={edges} fit="none" rect={{ x: 0, y: 0, width: FIELD.width * FIELD.perUnit, height: FIELD.height * FIELD.perUnit }} sampling={{ filter: 1, mipmap: 0 }} />
                <ImageShader image={art} fit="none" rect={{ x: 0, y: 0, width: ART.size, height: ART.size }} sampling={{ filter: 1, mipmap: 0 }} />
              </TornSheet>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}
