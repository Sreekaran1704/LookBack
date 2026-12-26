import Ionicons from '@expo/vector-icons/Ionicons';
import { Atlas, Canvas, Group, ImageFormat, makeImageFromView, Skia, useImage, useRectBuffer, useRSXformBuffer } from '@shopify/react-native-skia';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, interpolate, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import type { Entry } from '../data';
import { shareReviewPng } from '../data/reviewShare';
import { useLinesHeight } from '../hooks/useFit';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { formatMonthDay, parseLocalDate } from '../lib/dates';
import { arriveHaptic, cardsLandHaptic, coverThudHaptic, gestureStartHaptic, liftHaptic, selectHaptic } from '../lib/haptics';
import { router } from '../lib/router';
import { sceneWords, type YearScene } from '../lib/yearReview';
import { pieceAt, yearTake, type Box, type YearTake as Take } from '../lib/yearTake';
import { monthName } from '../lib/yearSpread';
import { mixHex, useTheme, withAlpha } from '../theme';
import { bookCorners, endpaper, volumeColor, yearFoil } from '../theme/volume';
import { PillButton } from './Buttons';
import { afterCalmFrames } from './calmFrames';
import { tellProblem } from './Notice';
import { PressableScale } from './PressableScale';
import { Hardcover } from './scrapbook/Hardcover';
import { PaperBackground } from './scrapbook/PaperBackground';
import { ScrapObject } from './scrapbook/ScrapObject';
import { Texture } from './scrapbook/Texture';
import { BarButton } from './Screen';
import { EASE_OUT } from './transitions';
import { numeralPlaces, paintYearPaper, type YearPaper } from './yearPaper';

const DIE = require('../../assets/diary/hardcover-year-cover-foil-dec24.webp');
/** Blowing in; from one place to the next; into the book, which has the cover to close as well; what's left of a move the thumb let go of. */
const IN_MS = 2100;
const MOVE_MS = 1350;
const BIND_MS = 2300;
const LEAST_MS = 320;
const START_MAX_MS = 1800;
/** Each piece eases by itself, so the whole starts at once and only comes to rest softly. */
const TAKE = Easing.bezier(0.32, 0.2, 0.36, 1);
/** A drag this long (share of the screen's height) is a whole move; let go past this much of it, or this fast, it goes on. */
const DRAG = 0.5;
const GO_ON = 0.16;
const FLICK = 500;
/** When in the last move the board has come, and the cover falls shut. */
const BOARD_IN = 0.5;
const CLOSES = [0.56, 0.97] as const;
const PERSPECTIVE = 1400;
/** A shared picture is a story's shape. */
const STORY = { width: 1080, height: 1920 } as const;
const clamp01 = (v: number) => { 'worklet'; return Math.min(1, Math.max(0, v)); };

/**
 * Your year in one take (2026-12-26). Nothing is a slide: a slip of paper for every day blows in and settles into the year's numerals, as they are pressed into its
 * diary; the slips fall into their days, and those you wrote on turn into letters; the same letters are strung into the longest run, laid out as the fullest month,
 * opened one by one, and at last bound, the cover closing over all of them. It goes with the thumb, up for on and down for back, and waits for you: no clock.
 * Everything that moves follows one value (`p`, the scene it is at) on the drawing thread; React only changes at rest.
 */
export function YearTake({ year, entries, scenes, today }: { year: number; entries: readonly Entry[]; scenes: readonly YearScene[]; today: string }) {
  const theme = useTheme();
  const { colors, spacing, typography, sizes } = theme;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const age = parseLocalDate(today).year - year;
  const last = scenes.length - 1;
  const cover = volumeColor(year, age, theme.diary.cover);
  const foil = yearFoil(age, theme.diary.foil);

  const head = insets.top + spacing.sm + sizes.circleButton;
  // The title and two lines under it; what is left between them and the buttons is the paper's.
  const words = useLinesHeight(typography.title, typography.caption, typography.caption) + spacing.sm;
  const foot = insets.bottom + spacing.lg + sizes.pillHeightLarge;
  const label = useLinesHeight(typography.stamp) + spacing.xs;
  const top = head + words + spacing.lg;
  const bottom = height - foot - spacing.xl;

  const die = useImage(DIE);
  const paper = useMemo(() => paintYearPaper({
    slip: theme.dark ? foil : cover, slipEdge: withAlpha(theme.dark ? mixHex(foil, colors.desk, 0.5) : cover, 0.6),
    paper: theme.dark ? colors.paperWhite : cover, edge: theme.dark ? withAlpha(colors.ink, 0.35) : mixHex(cover, '#000000', 0.35), rule: theme.dark ? withAlpha(colors.ink, 0.55) : foil,
    seal: theme.dark ? colors.wax : foil, sealLight: mixHex(theme.dark ? colors.wax : foil, '#FFFFFF', 0.28), shadow: withAlpha(colors.shadowBase, theme.dark ? 0.6 : 0.32),
  }), [theme.dark, foil, cover, colors]);
  const first = scenes[0]!;
  const days = first.kind === 'year' ? first.days : 365;
  const take = useMemo(() => {
    if (!die) return null;
    const inner = width - spacing.gutter * 2;
    const { places, pitch } = numeralPlaces(die, year, days, inner, bottom - top);
    const written = [...new Set(entries.map((e) => e.localDate))].sort();
    return yearTake({ width, height, gutter: spacing.gutter, stage: { top, bottom }, label, year, scenes, written, numerals: places.map(([x, y]) => [x + spacing.gutter, y + top]), pitch });
  }, [die, width, height, spacing.gutter, top, bottom, label, year, days, entries, scenes]);

  const p = useSharedValue(-1);
  /** Where it is going, or was last sent to. */
  const aim = useSharedValue(0);
  const from = useSharedValue(0);
  const sheen = useSharedValue(0);
  const stage = useSharedValue(1);
  const [index, setIndex] = useState(0);
  const [begun, setBegun] = useState(false);
  const [sharing, setSharing] = useState(false);
  const view = useRef<ComponentRef<typeof View>>(null);

  const arrived = useCallback((i: number) => {
    setIndex(i);
    setBegun(true);
    const scene = scenes[i];
    if (scene?.kind === 'run') cardsLandHaptic(scene.dates.length, 60);
    else if (scene?.kind === 'letter') liftHaptic();
    else if (scene && scene.kind !== 'bound') arriveHaptic();
    // The lamp catches the foil once, as the book comes to rest.
    if (scene?.kind === 'bound') sheen.set(withDelay(120, withTiming(1, { duration: 1100, easing: EASE_OUT })));
    else sheen.set(0);
  }, [scenes, sheen]);

  const send = useCallback((to: number, ms: number) => {
    'worklet';
    aim.set(to);
    p.set(withTiming(to, { duration: ms, easing: TAKE }, (done) => { if (done) scheduleOnRN(arrived, to); }));
  }, [aim, p, arrived]);

  const go = (by: 1 | -1) => {
    const to = Math.min(last, Math.max(0, aim.get() + by));
    if (to === aim.get()) return;
    selectHaptic();
    if (reduce) {
      // No travelling: it fades out in one place and in at the next.
      aim.set(to);
      stage.set(withTiming(0, { duration: 140 }, (done) => {
        if (!done) return;
        p.set(to);
        stage.set(withTiming(1, { duration: 220 }));
        scheduleOnRN(arrived, to);
      }));
      return;
    }
    send(to, to === last || aim.get() === last ? BIND_MS : MOVE_MS);
  };

  // The paper blows in once the page has slid in and everything is built.
  useEffect(() => {
    if (!take || !paper) return;
    if (reduce) { p.set(0); return; }
    return afterCalmFrames(() => p.set(withTiming(0, { duration: IN_MS, easing: TAKE }, (done) => { if (done) scheduleOnRN(arrived, 0); })), START_MAX_MS, 8);
  }, [take, paper, reduce, p, arrived]);

  // The cover's thud belongs to the moment it lands, whoever moved it: the clock or the thumb.
  const pan = usePanGesture({
    enabled: !reduce,
    activeOffsetY: [-10, 10],
    failOffsetX: [-24, 24],
    onActivate: () => {
      cancelAnimation(p);
      from.set(p.get());
      scheduleOnRN(gestureStartHaptic);
    },
    onUpdate: (e) => {
      const at = from.get() - e.translationY / (height * DRAG);
      const base = Math.round(from.get());
      // One move at a time, and it only gives a little past the ends.
      const held = Math.min(Math.min(last, base + 1), Math.max(Math.max(0, base - 1), at));
      p.set(held + (at - held) * 0.06);
    },
    onDeactivate: (e) => {
      const base = Math.round(from.get());
      const gone = p.get() - base;
      const flick = Math.abs(e.velocityY) > FLICK && Math.sign(-e.velocityY) === Math.sign(gone);
      const to = Math.min(last, Math.max(0, base + (Math.abs(gone) > GO_ON || flick ? Math.sign(gone) : 0)));
      const whole = to === last || base === last ? BIND_MS : MOVE_MS;
      send(to, Math.max(LEAST_MS, whole * Math.min(1, Math.abs(to - p.get()))));
    },
  });

  const share = async () => {
    setSharing(true);
    try {
      // The brand line is drawn only for the picture; give it its frame.
      await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
      const picture = await makeImageFromView(view as never);
      const surface = picture ? Skia.Surface.MakeOffscreen(STORY.width, STORY.height) ?? Skia.Surface.Make(STORY.width, STORY.height) : null;
      if (!picture || !surface) throw new Error('The year could not be drawn.');
      const k = Math.min(picture.width() / STORY.width, picture.height() / STORY.height);
      const [w, h] = [STORY.width * k, STORY.height * k];
      surface.getCanvas().drawImageRectCubic(picture, Skia.XYWHRect((picture.width() - w) / 2, (picture.height() - h) / 2, w, h), Skia.XYWHRect(0, 0, STORY.width, STORY.height), 1 / 3, 1 / 3);
      surface.flush();
      await shareReviewPng(surface.makeImageSnapshot().encodeToBytes(ImageFormat.PNG));
    } catch {
      tellProblem('slide');
    } finally {
      setSharing(false);
    }
  };

  const scene = scenes[index]!;
  const over = age > 0;
  const said = sceneWords(scene, year, over);
  const stageStyle = useAnimatedStyle(() => ({ opacity: stage.get() }));
  const nextStyle = useAnimatedStyle(() => ({ opacity: 1 - clamp01((p.get() - last + 0.6) / 0.4) }));
  const endStyle = useAnimatedStyle(() => ({ opacity: clamp01((p.get() - last + 0.25) / 0.25) }));
  const atEnd = index === last;
  const storyFoot = Math.max(0, (height - (width * STORY.height) / STORY.width) / 2);

  return (
    <View style={{ flex: 1 }}>
      <GestureDetector gesture={pan}>
        <View ref={view} collapsable={false} style={StyleSheet.absoluteFill}>
          <PaperBackground variant="plain" desk />
          <Animated.View style={[StyleSheet.absoluteFill, stageStyle]}>
            {take && paper ? (
              <>
                <Board p={p} last={last} box={take.book} color={cover} inside={endpaper(year, theme.dark ? colors.desk : undefined, age <= 0 ? theme.diary.foil : undefined)} />
                <Threads p={p} at={scenes.findIndex((s) => s.kind === 'run')} lines={take.threads} color={theme.dark ? foil : cover} />
                <Papers p={p} take={take} paper={paper} />
                <CalendarWords p={p} at={scenes.findIndex((s) => s.kind === 'days')} monthAt={scenes.findIndex((s) => s.kind === 'month')} take={take} label={label} />
                {scenes.map((s, i) => (s.kind === 'letter' ? <Opened key={s.entryId} p={p} at={i} box={take.card} entry={entries.find((e) => e.id === s.entryId)!} /> : null))}
                <Cover p={p} last={last} box={take.book} color={cover} foil={foil} year={year} sheen={sheen} inside={endpaper(year, theme.dark ? colors.desk : undefined, age <= 0 ? theme.diary.foil : undefined)} />
              </>
            ) : null}
            {scenes.map((s, i) => <Words key={i} p={p} at={i} top={head} words={sceneWords(s, year, over)} />)}
          </Animated.View>
          {sharing ? <Text style={[typography.stamp, { position: 'absolute', left: 0, right: 0, bottom: storyFoot + spacing.xl, textAlign: 'center', color: colors.onDeskMuted }]}>LETTERSPLUS</Text> : null}
          <Pressable style={StyleSheet.absoluteFill} onPress={() => go(1)} accessibilityRole="button" accessibilityLabel={`${said.title}. ${scene.kind === 'letter' ? formatMonthDay(scene.date) : said.line}`} accessibilityHint={atEnd ? undefined : 'Tap for what comes next'}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => go(e.nativeEvent.actionName === 'decrement' ? -1 : 1)} />
        </View>
      </GestureDetector>

      <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + spacing.xs, right: spacing.gutter - spacing.sm }}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={{ width: sizes.circleButton, height: sizes.circleButton, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close" size={sizes.icon} color={colors.onDeskMuted} />
        </PressableScale>
      </View>

      {/* On, by the thumb; at the end, the book itself. */}
      <Animated.View pointerEvents={atEnd ? 'none' : 'box-none'} accessibilityElementsHidden={atEnd} importantForAccessibility={atEnd ? 'no-hide-descendants' : 'auto'}
        style={[{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + spacing.lg, alignItems: 'center' }, nextStyle]}>
        {begun ? (
          <PressableScale onPress={() => go(1)} accessibilityRole="button" accessibilityLabel="What comes next">
            <BarButton size={sizes.circleButton}><Ionicons name="chevron-up" size={sizes.icon} color={colors.cardInk} /></BarButton>
          </PressableScale>
        ) : null}
      </Animated.View>
      <Animated.View pointerEvents={atEnd ? 'box-none' : 'none'} accessibilityElementsHidden={!atEnd} importantForAccessibility={atEnd ? 'auto' : 'no-hide-descendants'}
        style={[{ position: 'absolute', left: spacing.gutter, right: spacing.gutter, bottom: insets.bottom + spacing.lg, flexDirection: 'row', gap: spacing.md }, endStyle]}>
        <PillButton label={sharing ? 'Drawing it' : 'Share'} icon="share-social-outline" large grow disabled={sharing} onPress={() => void share()} />
        <PillButton label={`Open ${year}`} icon="book-outline" tone="dark" large grow onPress={() => router.replace(`/year/${year}`)} />
      </Animated.View>
    </View>
  );
}

/** Every slip and letter, laid down by the graphics chip in two calls a frame. */
const Papers = memo(function Papers({ p, take, paper }: { p: SharedValue<number>; take: Take; paper: YearPaper }) {
  // Kept on the drawing thread: as plain values these lists were copied and searched through again for each effect.
  const kept = useSharedValue({ slips: take.slips, letters: take.letters, slipTurn: take.slipTurn, letterTurn: take.letterTurn });
  const cells = useSharedValue({ slip: paper.slip, letters: paper.letters });
  const slips = useRSXformBuffer(take.slipTurn.length, (form, i) => {
    'worklet';
    const at = p.get();
    // They have all sunk into the page by then.
    if (at > 2) { form.set(0, 0, 0, 0); return; }
    const { slips: places, slipTurn } = kept.get();
    const { slip } = cells.get();
    const [x, y, w, r] = pieceAt(places, slipTurn, i, at);
    const k = w / slip.size;
    const [c, s] = [Math.cos(r) * k, Math.sin(r) * k];
    form.set(c, s, x - (c * slip.w - s * slip.h) / 2, y - (s * slip.w + c * slip.h) / 2);
  });
  const slipCells = useMemo(() => take.slipTurn.map(() => Skia.XYWHRect(paper.slip.x, paper.slip.y, paper.slip.w, paper.slip.h)), [take, paper]);
  const letters = useRSXformBuffer(take.letterTurn.length, (form, i) => {
    'worklet';
    const { letters: places, letterTurn } = kept.get();
    const [x, y, w, r] = pieceAt(places, letterTurn, i, p.get());
    const all = cells.get().letters;
    const cell = w < 24 ? all[0]! : w < 62 ? all[1]! : all[2]!;
    const k = w / cell.size;
    const [c, s] = [Math.cos(r) * k, Math.sin(r) * k];
    form.set(c, s, x - (c * cell.w - s * cell.h) / 2, y - (s * cell.w + c * cell.h) / 2);
  });
  const letterCells = useRectBuffer(take.letterTurn.length, (rect, i) => {
    'worklet';
    const { letters: places, letterTurn } = kept.get();
    const w = pieceAt(places, letterTurn, i, p.get())[2];
    const all = cells.get().letters;
    const cell = w < 24 ? all[0]! : w < 62 ? all[1]! : all[2]!;
    rect.setXYWH(cell.x, cell.y, cell.w, cell.h);
  });
  // Days that stay only dates go pale as they reach their place.
  const pale = useDerivedValue(() => interpolate(p.get(), [0.35, 1, 1.5], [1, 0.42, 0], 'clamp'));
  return (
    <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Group opacity={pale}><Atlas image={paper.image} sprites={slipCells} transforms={slips} /></Group>
      <Atlas image={paper.image} sprites={letterCells} transforms={letters} />
    </Canvas>
  );
});

/** How much a scene is there: 1 at rest in it, gone well before the next one stands. */
const here = (p: number, at: number, fade = 0.4) => { 'worklet'; return clamp01(1 - Math.abs(p - at) / fade); };

/** What a scene says, over its paper. It comes up with the thumb's direction and leaves the same way. */
function Words({ p, at, top, words }: { p: SharedValue<number>; at: number; top: number; words: { title: string; line: string } }) {
  const { colors, typography, spacing } = useTheme();
  const { width } = useWindowDimensions();
  const style = useAnimatedStyle(() => {
    const k = here(p.get(), at);
    return { opacity: k, transform: [{ translateY: (at - p.get()) * spacing.xxxl * 1.6 }] };
  });
  const { sizes } = useTheme();
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ position: 'absolute', top, left: spacing.gutter, right: spacing.gutter, gap: spacing.sm }, style]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[width < sizes.narrowWindow ? typography.titleNarrow : typography.title, { color: colors.giltBright }]}>{`${words.title} `}</Text>
      {words.line ? <Text style={[typography.caption, { color: colors.onDeskMuted }]}>{words.line}</Text> : null}
    </Animated.View>
  );
}

/** The months' names over their days, and in the fullest month the numbers of the days between. */
const CalendarWords = memo(function CalendarWords({ p, at, monthAt, take, label }: { p: SharedValue<number>; at: number; monthAt: number; take: Take; label: number }) {
  const { colors, typography } = useTheme();
  const names = useAnimatedStyle(() => ({ opacity: here(p.get(), at, 0.3) }));
  const numbers = useAnimatedStyle(() => ({ opacity: monthAt < 0 ? 0 : here(p.get(), monthAt, 0.3) }));
  return (
    <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, names]}>
        {take.months.map((m) => <Text key={m.label} allowFontScaling={false} style={[typography.fine, { position: 'absolute', left: m.x, top: m.y, height: label, color: colors.onDeskMuted }]}>{monthName(m.label)}</Text>)}
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, numbers]}>
        {take.dates.map((d) => (
          <Text key={d.day} allowFontScaling={false} style={[typography.fine, { position: 'absolute', left: d.x - label, top: d.y - (typography.fine.lineHeight ?? 0) / 2, width: label * 2, textAlign: 'center', color: colors.onDeskMuted }]}>{d.day}</Text>
        ))}
      </Animated.View>
    </>
  );
});

/** The thread the longest run hangs on, drawn through its letters from the first day to the last. */
function Threads({ p, at, lines, color }: { p: SharedValue<number>; at: number; lines: readonly Box[]; color: string }) {
  return <>{lines.map((line, i) => <Thread key={i} p={p} at={at} line={line} color={color} from={0.62 + (0.3 * i) / lines.length} to={0.68 + (0.32 * (i + 1)) / lines.length} />)}</>;
}
function Thread({ p, at, line, color, from, to }: { p: SharedValue<number>; at: number; line: Box; color: string; from: number; to: number }) {
  const style = useAnimatedStyle(() => {
    const f = p.get() - at + 1;
    return { opacity: f > 1 ? clamp01(1 - (f - 1) / 0.2) : 1, transform: [{ scaleX: clamp01((f - from) / (to - from)) }] };
  });
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: line.x, top: line.y - 1, width: line.width, height: 2, borderRadius: 1, backgroundColor: color, transformOrigin: 'left' }, style]} />;
}

/** One of your letters, opened: it grows out of its own envelope and goes back into it. */
const Opened = memo(function Opened({ p, at, box, entry }: { p: SharedValue<number>; at: number; box: Box; entry: Entry }) {
  const [tall, setTall] = useState(0);
  const w = Math.min(box.width * 0.86, box.height * 0.92);
  const fit = tall ? Math.min(1, box.height / tall) : 1;
  const style = useAnimatedStyle(() => {
    const k = clamp01((0.42 - Math.abs(p.get() - at)) / 0.42);
    const grown = 1 - Math.pow(1 - k, 3);
    return { opacity: clamp01(k * 5), transform: [{ translateY: (1 - grown) * box.height * 0.06 }, { scale: fit * (0.52 + 0.48 * grown) }] };
  });
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: box.x, top: box.y, width: box.width, height: box.height, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View onLayout={(e) => setTall(e.nativeEvent.layout.height)} style={[{ width: w }, style]}>
        <ScrapObject entry={entry} width={w} numberOfLines={8} sheet />
      </Animated.View>
    </View>
  );
});

/** Under the letters: the back board with the endpaper on it, come up to catch them. */
function Board({ p, last, box, color, inside }: { p: SharedValue<number>; last: number; box: Box; color: string; inside: string }) {
  const theme = useTheme();
  const { board, leaf } = bookCorners(box.width);
  const style = useAnimatedStyle(() => ({ opacity: p.get() > last - 1 ? 1 : 0, transform: [{ translateY: rise(p.get(), last) * box.height * 1.7 }] }));
  const lip = box.width * 0.02;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: box.x, top: box.y, width: box.width, height: box.height, borderRadius: board, borderTopLeftRadius: board * 0.4, borderBottomLeftRadius: board * 0.4, backgroundColor: color, boxShadow: theme.shadow(undefined, 3) }, style]}>
      <View style={{ position: 'absolute', left: 0, right: lip, top: lip, bottom: lip, borderRadius: leaf, borderTopLeftRadius: 0, borderBottomLeftRadius: 0, backgroundColor: inside, overflow: 'hidden' }}>
        <Texture kind="paper" opacity={0.5} />
      </View>
    </Animated.View>
  );
}
const rise = (p: number, last: number) => { 'worklet'; return Math.pow(1 - clamp01((p - last + 1) / BOARD_IN), 3); };

/** The front cover on its hinge: it comes up lying open and falls shut over the year. */
function Cover({ p, last, box, color, foil, year, sheen, inside }: { p: SharedValue<number>; last: number; box: Box; color: string; foil: string; year: number; sheen: SharedValue<number>; inside: string }) {
  const theme = useTheme();
  const { board, leaf } = bookCorners(box.width);
  const w = box.width;
  const angle = useDerivedValue(() => {
    const f = clamp01((p.get() - last + 1 - CLOSES[0]) / (CLOSES[1] - CLOSES[0]));
    // Slow off the table, fast as it falls.
    return -178 * (1 - (f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2));
  });
  useAnimatedReaction(() => angle.get() > -1.5, (shut, was) => { if (shut && was === false) scheduleOnRN(coverThudHaptic); });
  // Turned about the hinge, so it sits in a box twice its width with the hinge in the middle.
  const turn = useAnimatedStyle(() => ({ opacity: p.get() > last - 1 ? 1 : 0, transform: [{ translateY: rise(p.get(), last) * box.height * 1.7 }, { perspective: PERSPECTIVE }, { rotateY: `${angle.get()}deg` }] }));
  const front = useAnimatedStyle(() => ({ opacity: angle.get() > -90 ? 1 : 0 }));
  const back = useAnimatedStyle(() => ({ opacity: angle.get() > -90 ? 0 : 1 }));
  const shade = useAnimatedStyle(() => ({ opacity: Math.sin((-angle.get() * Math.PI) / 180) * 0.5 }));
  const glint = useAnimatedStyle(() => ({ opacity: Math.sin(Math.PI * sheen.get()), transform: [{ translateX: (sheen.get() * 2.4 - 1.2) * w }, { rotate: '18deg' }] }));
  const shape = { borderTopRightRadius: board, borderBottomRightRadius: board, borderTopLeftRadius: board * 0.4, borderBottomLeftRadius: board * 0.4, overflow: 'hidden' as const };
  const lip = w * 0.02;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: box.x - w, top: box.y, width: w * 2, height: box.height }, turn]}>
      <View style={{ position: 'absolute', left: w, width: w, height: box.height }}>
        <Animated.View style={[StyleSheet.absoluteFill, shape, front]}>
          <Hardcover face="cover" width={w} height={box.height} color={color} stamped={{ year, foil }} />
          <Animated.View style={[{ position: 'absolute', top: -box.height * 0.2, bottom: -box.height * 0.2, left: w * 0.3, width: w * 0.4, backgroundImage: `linear-gradient(90deg, ${withAlpha(foil, 0)}, ${withAlpha(mixHex(foil, '#FFFFFF', 0.6), 0.34)}, ${withAlpha(foil, 0)})` }, glint]} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, shape, { backgroundColor: color }, back]}>
          <View style={{ position: 'absolute', left: 0, right: lip, top: lip, bottom: lip, borderTopRightRadius: leaf, borderBottomRightRadius: leaf, backgroundColor: inside, overflow: 'hidden' }}><Texture kind="paper" opacity={0.5} /></View>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, shape, { backgroundColor: theme.colors.shadowBase }, shade]} />
      </View>
    </Animated.View>
  );
}
