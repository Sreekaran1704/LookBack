import { useAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Canvas, Group, interpolateColors, LinearGradient, Path, Picture, Skia, useImage, vec } from '@shopify/react-native-skia';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useTextScale } from '../hooks/useFit';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { iconNameFor } from '../lib/appIcon';
import { arriveHaptic, cardEdgeHaptic, coverThudHaptic, dustHaptic, rewardHaptic, setDownHaptic, tapHaptic, thudHaptic } from '../lib/haptics';
import { BEATS, KNOCK_LINES, KNOCKS, LETTER_BOX, OLD_NAME, shatter, type Pt } from '../lib/rename';
import { useLook, useTheme, withAlpha } from '../theme';
import { WINE } from '../theme/papers';
import { PillButton } from './Buttons';
import { afterCalmFrames } from './calmFrames';
import { PaperLight, type LightState } from './PaperLight';
import { NAME_MARK } from '../theme/logoPaths';
import { PressableScale } from './PressableScale';
import { clamp01, CORNER, GATHER_MS, LOOSEN_MS, out, PAPER_MS, smooth, TAIL_MS, useScenePicture } from './renameScene';
import { EASE_IN } from './transitions';

const NAME_L = Skia.Path.MakeFromSVGString(NAME_MARK.l)!;
const NAME_REST = Skia.Path.MakeFromSVGString(NAME_MARK.rest)!;
const LBOX = NAME_MARK.lBox;
/** The l leaves the icon and flies to its place, then the rest writes itself. */
const FLY_MS = 620;
const OLD_ICON = require('../../assets/old-icon.png');
const NEW_ICONS: Record<string, number> = {
  PaperIvory: require('../../assets/icons/PaperIvory.png'),
  PaperTobacco: require('../../assets/icons/PaperTobacco.png'),
  PaperOxblood: require('../../assets/icons/PaperOxblood.png'),
  PaperNavy: require('../../assets/icons/PaperNavy.png'),
};
const BLACK_ICON: number = require('../../assets/icon.png');

const WRITE_MS = 850;
/** How long the pictures get to load before only the end is shown. */
const WAIT_MS = 1500;
/** Left alone this long, it breaks by itself: nobody gets stuck here. */
const ALONE_MS = 8000;
/** Going in through the l. */
const ENTER_MS = 760;
const CLUNK = require('../../assets/sounds/knock.wav');
const CHIME = require('../../assets/sounds/chime.wav');
function play(player: AudioPlayer, volume: number) {
  player.volume = volume;
  player.seekTo(0).then(() => player.play()).catch(() => undefined);
}


/**
 * The rename as one unbroken scene in one place, like an icon and its label on a home screen. The person breaks the old
 * cassette open with three taps (the cracks run from their finger, light showing through); while its pieces hang in the air the tape inside comes loose, and that same ribbon
 * draws itself into the l. The paper grows out from the line until it is the new icon. The old name is stamped and
 * drops; the new one writes itself where it was. Everything after the last tap reads one clock (`t`, ms), light, sound
 * and touches included, and React changes nothing while it runs. Then in through the l to what's inside. Skip is always there; with reduced motion only the last picture is shown.
 */
export function RenameStory({ onArrived, onEnter, onDone }: {
  /** The scene has come to rest: a good moment to get what's inside ready. */
  onArrived: () => void;
  /** Going in, over this many ms. */
  onEnter: (ms: number) => void;
  onDone: () => void;
}) {
  const theme = useTheme();
  const { colors, spacing, typography } = theme;
  const { look } = useLook();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const scale = useTextScale();
  const reduce = useReducedMotion();
  const size = Math.round(Math.min(W * 0.52, H * 0.26));
  const wordW = Math.min(size * 1.36, W - spacing.gutter * 2);
  const nameK = wordW / NAME_MARK.width;
  const wordH = NAME_MARK.height * nameK;
  const nameH = Math.max(wordH, (typography.handLarge.lineHeight ?? 0) * scale) + spacing.lg;
  const picture = NEW_ICONS[iconNameFor(look.paper)];
  const ink = picture ? WINE : '#FFFFFF';

  const oldIcon = useImage(OLD_ICON);
  const newIcon = useImage(picture ?? BLACK_ICON);
  const [slots, setSlots] = useState<{ icon?: Pt; name?: Pt }>({});
  const placed = (key: 'icon' | 'name') => (e: LayoutChangeEvent) => {
    const { x, y } = e.nativeEvent.layout;
    setSlots((was) => (was[key]?.[0] === x && was[key]?.[1] === y ? was : { ...was, [key]: [x, y] }));
  };
  const [arrived, setArrived] = useState(reduce);
  const [late, setLate] = useState(false);
  const t = useSharedValue<number>(reduce ? BEATS.end : -1);
  const knocks = useSharedValue(0);
  const shake = useSharedValue(0);
  const flash = useSharedValue(0);
  const breath = useSharedValue(0);
  const enter = useSharedValue(0);
  const [taps, setTaps] = useState(0);
  const count = useRef(0);
  const [broken, setBroken] = useState(() => shatter());
  const clunk = useAudioPlayer(CLUNK);
  const chime = useAudioPlayer(CHIME);
  const [calm, setCalm] = useState(false);
  const veil = useSharedValue(1);
  const quiet = useSharedValue(reduce);
  const ready = !!oldIcon && !!newIcon && !!slots.icon && !!slots.name;

  // The pictures couldn't be read in time: show the end rather than an empty page.
  useEffect(() => {
    if (ready) return;
    const id = setTimeout(() => { setLate(true); setArrived(true); t.set(BEATS.end); }, WAIT_MS);
    return () => clearTimeout(id);
  }, [ready, t]);
  useEffect(() => {
    if (!ready || reduce || late) return;
    breath.set(withRepeat(withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.sin) }), -1, true));
    return afterCalmFrames(() => setCalm(true), 900);
  }, [ready, reduce, late, breath]);

  const knock = useCallback((blow?: Pt) => {
    if (count.current >= KNOCKS) return;
    count.current += 1;
    const n = count.current;
    // The first tap decides where it breaks from.
    if (n === 1 && blow) setBroken(shatter(blow));
    setTaps(n);
    if (n === KNOCKS) coverThudHaptic(); else thudHaptic();
    play(clunk, 0.3 + n * 0.2);
    knocks.set(n);
    flash.set(withSequence(withTiming(1, { duration: 50 }), withTiming(0, { duration: 420 })));
    shake.set(withSequence(withTiming(1, { duration: 40 }), withTiming(-0.8, { duration: 55 }), withTiming(0.45, { duration: 55 }), withTiming(0, { duration: 80 })));
    if (n === KNOCKS) {
      cancelAnimation(breath);
      t.set(withDelay(110, withTiming(0, { duration: 0 }, () => {
        t.set(withTiming(BEATS.end, { duration: BEATS.end, easing: Easing.linear }, (done) => { if (done) scheduleOnRN(setArrived, true); }));
      })));
    }
  }, [breath, clunk, flash, knocks, shake, t]);
  // Left alone, it goes by itself.
  useEffect(() => {
    if (!calm || arrived || taps >= KNOCKS) return;
    const id = setTimeout(() => knock(), taps === 0 ? ALONE_MS : ALONE_MS / 2);
    return () => clearTimeout(id);
  }, [calm, arrived, taps, knock]);
  const tapIcon = (e: GestureResponderEvent) => {
    const inside = (v: number) => Math.min(0.8, Math.max(0.2, v / size));
    knock([inside(e.nativeEvent.locationX), inside(e.nativeEvent.locationY)]);
  };
  useEffect(() => {
    if (!arrived) return;
    // Not under the button as it fades in.
    const id = setTimeout(onArrived, 450);
    return () => clearTimeout(id);
  }, [arrived, onArrived]);
  useEffect(() => {
    if (arrived) AccessibilityInfo.announceForAccessibility(`${OLD_NAME} is now Lettersplus. Your letters are all here.`);
  }, [arrived]);

  const touch = (i: number) => {
    [() => dustHaptic(LOOSEN_MS), arriveHaptic, setDownHaptic, thudHaptic, cardEdgeHaptic, tapHaptic][i]?.();
    if (i === 3) play(clunk, 0.6);
    // The chime once, as the new name starts to appear.
    if (i === 5) { play(chime, 0.5); rewardHaptic(); }
  };
  // Each touch at the moment the thing lands, read off the same clock.
  useAnimatedReaction(() => {
    const now = t.get();
    const at = [BEATS.burst + 200, BEATS.gather + GATHER_MS + TAIL_MS, BEATS.paper + PAPER_MS * 0.8, BEATS.stamp, BEATS.drop, BEATS.write + FLY_MS * 0.85];
    let n = 0;
    while (n < at.length && now >= at[n]!) n++;
    return n;
  }, (n, was) => {
    if (was !== null && n > was && !quiet.get()) scheduleOnRN(touch, n - 1);
  });

  const skip = () => {
    if (arrived || quiet.get()) return;
    tapHaptic();
    quiet.set(true);
    cancelAnimation(t);
    cancelAnimation(breath);
    // A cut to the last picture, not the whole scene at a gallop.
    veil.set(withSequence(withTiming(0, { duration: 160 }, () => { t.set(BEATS.end); }), withTiming(1, { duration: 260 })));
    setArrived(true);
  };

  const [ix, iy] = slots.icon ?? [0, 0];
  const [nx, ny] = slots.name ?? [0, 0];

  /** The light: waiting behind the tape, stronger with each tap, out in a wave, gathered into the l, then at rest. */
  const light = useDerivedValue<LightState>(() => {
    const now = t.get();
    const go = enter.get();
    if (now < 0) return { power: 0.16 + knocks.get() * 0.14 + breath.get() * 0.08 + flash.get() * 0.3, focus: 0.75, ring: 0, ringPower: 0 };
    const burst = out(now / 260);
    const hold = 0.9 - 0.3 * smooth((now - 300) / 900);
    const pull = smooth((now - BEATS.gather) / (GATHER_MS + TAIL_MS));
    const free = smooth((now - BEATS.paper) / PAPER_MS);
    const dim = smooth((now - BEATS.stamp + 500) / 600) * (1 - smooth((now - BEATS.write) / 700));
    const first = clamp01(now / 900);
    const second = clamp01((now - BEATS.paper - 80) / 1000);
    const third = clamp01((now - BEATS.write - 100) / 1200);
    const wave = third > 0 ? third : second > 0 ? second : first;
    return {
      power: ((0.44 + (hold - 0.44) * burst) * (1 - free) + 0.62 * free) * (1 - 0.65 * dim) + go * 0.5,
      focus: Math.max(0.75 * (1 - burst), pull * (1 - free)) * (1 - go),
      ring: 0.1 + wave * 1.5,
      ringPower: 0.55 * (1 - wave) ** 1.6 * (wave > 0 ? 1 : 0),
    };
  });

  const scene = useScenePicture({ t, knocks, shake, breath, flash, broken, oldIcon, newIcon, size, screenH: H, ink, dark: theme.dark });

  const nameW = NAME_MARK.width;
  const edge = nameW * 0.14;
  const penFrom = useDerivedValue(() => vec(LBOX.left + (nameW + edge) * smooth((t.get() - BEATS.write - FLY_MS * 0.75) / WRITE_MS) - edge, 0));
  const penTo = useDerivedValue(() => vec(LBOX.left + (nameW + edge) * smooth((t.get() - BEATS.write - FLY_MS * 0.75) / WRITE_MS), 0));
  const wordOn = useDerivedValue(() => (t.get() > BEATS.write ? 1 : 0));

  // From the icon, where it lies exactly over its own l, down in a small arc to the head of the name.
  const firstOn = useDerivedValue(() => (t.get() > BEATS.write ? 1 : 0));
  const firstAt = useDerivedValue(() => {
    const k = smooth((t.get() - BEATS.write) / FLY_MS);
    const big = ((LETTER_BOX.bottom - LETTER_BOX.top) * size) / (LBOX.bottom - LBOX.top);
    const fromX = ix + ((LETTER_BOX.left + LETTER_BOX.right) / 2) * size - ((LBOX.left + LBOX.right) / 2) * big;
    const fromY = iy + LETTER_BOX.top * size - LBOX.top * big;
    const toY = ny + (nameH - wordH) / 2;
    return [{ translateX: fromX + (nx - fromX) * k - Math.sin(k * Math.PI) * size * 0.16 }, { translateY: fromY + (toY - fromY) * k }, { scale: big + (nameK - big) * k }];
  });
  const firstColor = useDerivedValue(() => interpolateColors(t.get(), [BEATS.write, BEATS.write + FLY_MS], [ink, colors.giltBright]));

  const nameStyle = useAnimatedStyle(() => {
    const now = t.get();
    const f = Math.max(0, now - BEATS.drop) / 1000;
    const e = now - BEATS.stamp;
    const knock = e >= 0 && e < 200 ? Math.sin((e / 200) * Math.PI) : 0;
    return {
      opacity: f > 0.75 ? 0 : 1,
      transform: [{ translateY: knock * 4 + 0.5 * H * 4 * f * f }, { rotate: `${knock * -1.2 + f * 32}deg` }, { scale: 1 - knock * 0.03 }],
    };
  });
  const stampStyle = useAnimatedStyle(() => {
    const k = clamp01((t.get() - BEATS.stamp + 130) / 130);
    return { opacity: clamp01(k * 2), transform: [{ rotate: '-9deg' }, { scale: 2.4 - 1.4 * k * k }] };
  });
  const restStyle = useAnimatedStyle(() => ({ opacity: clamp01((t.get() - BEATS.paper - PAPER_MS) / 200) }));
  const lineStyle = useAnimatedStyle(() => ({ opacity: out((t.get() - BEATS.line) / 420) }));
  const veilStyle = useAnimatedStyle(() => ({ opacity: veil.get() }));
  // In through the l: the scene grows round it and lets go into the light.
  const enterStyle = useAnimatedStyle(() => {
    const k = enter.get();
    return { opacity: 1 - clamp01((k - 0.3) / 0.35), transform: [{ scale: 1 + k * k * 7 }] };
  });
  const footStyle = useAnimatedStyle(() => ({ opacity: 1 - clamp01(enter.get() * 3) }));
  // The light goes last, as the cards come up through it.
  const lightStyle = useAnimatedStyle(() => ({ opacity: 1 - clamp01((enter.get() - 0.72) / 0.28) }));
  const goIn = () => {
    if (enter.get() > 0) return;
    onEnter(reduce ? 0 : ENTER_MS);
    if (reduce) return onDone();
    dustHaptic(ENTER_MS);
    enter.set(withTiming(1, { duration: ENTER_MS, easing: EASE_IN }, (done) => { if (done) scheduleOnRN(onDone); }));
  };
  const middle: [number, number] = [W / 2, iy + insets.top + size / 2];

  return (
    <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom + spacing.lg }}>
      {ready ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, lightStyle]}><PaperLight center={middle} state={light} /></Animated.View> : null}
      <Animated.View renderToHardwareTextureAndroid={arrived} style={[{ flex: 1, transformOrigin: [W / 2, iy + size / 2, 0] }, enterStyle]}>
        <Animated.View style={[{ flex: 1, alignItems: 'center' }, veilStyle]}>
          <View style={{ flex: 1 }} />
          <View onLayout={placed('icon')} style={{ width: size, height: size }}>
            <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size * CORNER, backgroundColor: colors.desk, boxShadow: theme.shadow(undefined, 2.4) }, restStyle]} />
            {/* It stays through the last tap: taken away under the finger, that touch never ends and the next press is lost. */}
            {arrived ? null : (
              <Pressable onPressIn={tapIcon} disabled={!calm} hitSlop={spacing.lg} accessibilityRole="button" accessibilityLabel="Break the old cassette open"
                accessible={taps < KNOCKS} importantForAccessibility={taps < KNOCKS ? 'yes' : 'no'}
                accessibilityHint={`${KNOCKS - taps} taps left`} style={[StyleSheet.absoluteFill, { zIndex: 2 }]} />
            )}
          </View>
          <View onLayout={placed('name')} style={{ width: wordW, height: nameH, marginTop: spacing.xl, alignItems: 'center', justifyContent: 'center' }}>
            {late && !ready ? <Text style={[typography.title, { color: colors.giltBright }]}>{'Lettersplus '}</Text> : null}
            {arrived ? null : (
              <Animated.View style={[{ alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' }, nameStyle]}>
                <Text style={[typography.handLarge, { color: colors.onDesk, alignSelf: 'stretch', textAlign: 'center' }]}>{OLD_NAME}</Text>
                <Animated.View style={[{ position: 'absolute', top: '74%', right: 0, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: 6, borderWidth: 2.5, borderColor: colors.warn, backgroundColor: colors.desk }, stampStyle]}>
                  <Text style={[typography.stampLarge, { color: colors.warn }]}>© TAKEN</Text>
                </Animated.View>
              </Animated.View>
            )}
          </View>
          <View style={{ marginTop: spacing.lg, paddingHorizontal: spacing.gutter, alignSelf: 'stretch' }}>
            {calm && !arrived && taps < KNOCKS ? (
              <Animated.View key={taps} entering={FadeIn.duration(taps ? 120 : 420)} style={{ position: 'absolute', left: spacing.gutter, right: spacing.gutter, top: 0 }}>
                <Text accessibilityLiveRegion="polite" style={[typography.heading, { color: colors.onDesk, textAlign: 'center' }]}>{KNOCK_LINES[taps]}</Text>
              </Animated.View>
            ) : null}
            <Animated.View style={lineStyle} accessibilityElementsHidden={!arrived} importantForAccessibility={arrived ? 'auto' : 'no-hide-descendants'}>
            <Text style={[typography.heading, { color: colors.onDesk, textAlign: 'center' }]}>{'The name was taken.\nYour letters weren’t.'}</Text>
            </Animated.View>
          </View>
          <View style={{ flex: 1 }} />
          {ready ? (
            <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Group transform={[{ translateX: ix }, { translateY: iy }]}>
                <Picture picture={scene} />
              </Group>
              <Group transform={firstAt} opacity={firstOn}>
                <Path path={NAME_L} color={firstColor} />
              </Group>
              <Group transform={[{ translateX: nx }, { translateY: ny + (nameH - wordH) / 2 }, { scale: nameK }]} opacity={wordOn}>
                <Path path={NAME_REST}><LinearGradient start={penFrom} end={penTo} colors={[colors.giltBright, withAlpha(colors.giltBright, 0)]} /></Path>
              </Group>
            </Canvas>
          ) : null}
        </Animated.View>
      </Animated.View>
      <Animated.View style={[{ paddingHorizontal: spacing.gutter, minHeight: theme.sizes.pillHeightLarge }, footStyle]}>
        {arrived ? (
          <Animated.View entering={FadeIn.duration(280)}>
            <PillButton label="See what’s inside" tone="dark" large grow onPress={goIn} />
          </Animated.View>
        ) : (
          <PressableScale onPress={skip} accessibilityRole="button" style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg }}>
            <Text style={[typography.label, { color: colors.onDeskMuted }]}>{'Skip '}</Text>
          </PressableScale>
        )}
      </Animated.View>
    </View>
  );
}
