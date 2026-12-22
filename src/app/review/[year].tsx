import Ionicons from '@expo/vector-icons/Ionicons';
import { ImageFormat, Skia, makeImageFromView } from '@shopify/react-native-skia';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  SlideInDown,
  SlideInRight,
  ZoomIn,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { PressableScale } from '../../components/PressableScale';
import { Confetti } from '../../components/scrapbook/Confetti';
import { ScrapObject } from '../../components/scrapbook/ScrapObject';
import type { Entry } from '../../data';
import { shareReviewPng } from '../../data/reviewShare';
import { useYearEntries } from '../../hooks/useData';
import { formatDisplayDate } from '../../lib/dates';
import { gestureStartHaptic, selectHaptic } from '../../lib/haptics';
import { seededRng } from '../../lib/seeded';
import { wrappedSlides, type WrappedSlide } from '../../lib/yearReview';
import { monthName } from '../../lib/yearSpread';
import { useTheme } from '../../theme';
import { withAlpha, type YearPalette } from '../../theme/yearColors';
import { EASE_OUT } from '../../components/transitions';

/** How long a slide stays before the story moves on by itself. */
const SLIDE_MS = 5600;
const STORY_WIDTH = 1080;
const STORY_HEIGHT = 1920;
const STORY_RATIO = STORY_HEIGHT / STORY_WIDTH;
/** A tap on the left part of the screen goes back; anywhere else goes on (as in stories everywhere). */
const BACK_ZONE = 0.3;
/** Pressing longer than this holds the story still instead of moving on. */
const HOLD_MS = 220;
const COUNT_MS = 1200;
const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

interface Scheme { bg: string; fg: string; accent: string }

/**
 * Your year, as a story (the way Spotify's Wrapped tells one): full-screen colour slides that change on their own, a
 * segmented progress bar along the top, tap the right to go on and the left to go back, hold to pause. Each slide makes
 * an entrance (numbers count up, bars grow, the month swings in, a page flies in turning, confetti at the end) over big
 * shapes drifting slowly behind. Share is at the foot, in reach of the thumb: the slide is drawn still at 1080×1920.
 */
export default function WrappedScreen() {
  const { year: param } = useLocalSearchParams<{ year: string }>();
  const year = Number(param);
  const { data } = useYearEntries(year);
  const theme = useTheme();
  const { colors, spacing, typography, sizes } = theme;
  const palette = theme.year(year);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const slides = useMemo(() => (data ? wrappedSlides(data, year) : []), [data, year]);
  const byId = useMemo(() => new Map((data ?? []).map((e) => [e.id, e])), [data]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [photoQuestion, setPhotoQuestion] = useState(false);
  const [capture, setCapture] = useState<{ includePhoto: boolean } | null>(null);
  const [laidOut, setLaidOut] = useState(false);
  const progress = useSharedValue(0);
  const held = useRef(false);
  const exportView = useRef<ComponentRef<typeof View>>(null);
  const slide = slides[Math.min(index, Math.max(0, slides.length - 1))];
  const last = index >= slides.length - 1;
  const busy = paused || photoQuestion || capture !== null;

  const go = useCallback((to: number) => {
    setIndex((i) => {
      const next = Math.min(Math.max(0, to), slides.length - 1);
      if (next !== i) selectHaptic();
      return next;
    });
  }, [slides.length]);
  const next = useCallback(() => setIndex((i) => Math.min(i + 1, slides.length - 1)), [slides.length]);

  // The progress segment fills while the slide shows; when full, the story moves on (and stops at the last). A new
  // slide always starts its segment from empty (reading the old value here raced the UI thread: a full segment ended
  // the next slide at once and the story ran to the end); after a pause it carries on from where it was held.
  const shownIndex = useRef(-1);
  useEffect(() => {
    if (!slides.length || busy) {
      cancelAnimation(progress);
      return;
    }
    const fresh = shownIndex.current !== index;
    shownIndex.current = index;
    const done = (finished?: boolean) => {
      'worklet';
      if (finished && !last) scheduleOnRN(next);
    };
    if (fresh) {
      progress.set(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: SLIDE_MS, easing: Easing.linear }, done)));
    } else {
      const left = Math.max(0.05, 1 - progress.get());
      progress.set(withTiming(1, { duration: left * SLIDE_MS, easing: Easing.linear }, done));
    }
    return () => cancelAnimation(progress);
  }, [index, busy, last, slides.length, progress, next]);

  const scheme = slide ? schemeFor(slide, palette, colors) : { bg: palette.ink, fg: palette.tint, accent: palette.primary };
  const moment = slide?.kind === 'moment' ? byId.get(slide.entryId) : undefined;

  function share() {
    if (!slide) return;
    if (moment?.photoPath) setPhotoQuestion(true);
    else start(false);
  }
  function start(includePhoto: boolean) {
    setPhotoQuestion(false);
    setLaidOut(false);
    setCapture({ includePhoto });
  }

  useEffect(() => {
    if (!capture || !laidOut) return;
    let cancelled = false;
    let second = 0;
    async function draw() {
      try {
        const image = await makeImageFromView(exportView as never);
        if (!image) throw new Error('The slide could not be drawn.');
        try {
          const surface = Skia.Surface.MakeOffscreen(STORY_WIDTH, STORY_HEIGHT);
          if (!surface) throw new Error('There is not enough room to draw the slide.');
          try {
            surface.getCanvas().drawImageRectCubic(image, Skia.XYWHRect(0, 0, image.width(), image.height()),
              Skia.XYWHRect(0, 0, STORY_WIDTH, STORY_HEIGHT), 1 / 3, 1 / 3);
            surface.flush();
            const png = surface.makeImageSnapshot();
            try {
              if (!cancelled) await shareReviewPng(png.encodeToBytes(ImageFormat.PNG));
            } finally {
              png.dispose();
            }
          } finally {
            surface.dispose();
          }
        } finally {
          image.dispose();
        }
      } catch (error) {
        if (!cancelled) Alert.alert('Your slide could not be shared', error instanceof Error ? error.message : String(error));
      } finally {
        if (!cancelled) setCapture(null);
      }
    }
    // Photos take a moment to load into the still copy: give it a few frames.
    const first = setTimeout(() => { second = requestAnimationFrame(() => void draw()); }, capture.includePhoto ? 450 : 60);
    return () => { cancelled = true; clearTimeout(first); cancelAnimationFrame(second); };
  }, [capture, laidOut]);

  const exportW = Math.min(420, width - spacing.xxl);

  return (
    <View style={{ flex: 1, backgroundColor: scheme.bg }}>
      {/* The still copy for sharing, drawn under the story. */}
      {capture && slide ? (
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
          style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <View ref={exportView} collapsable={false} onLayout={() => setLaidOut(true)}
            style={{ width: exportW, height: exportW * STORY_RATIO, backgroundColor: scheme.bg, overflow: 'hidden' }}>
            <Slide slide={slide} scheme={scheme} entry={moment} w={exportW} h={exportW * STORY_RATIO} still includePhoto={capture.includePhoto} />
            <Text style={[typography.stamp, { position: 'absolute', bottom: spacing.lg, alignSelf: 'center', color: withAlpha(scheme.fg, 0.7) }]}>{`LOOKBACK · ${year}`}</Text>
          </View>
        </View>
      ) : null}

      {/* The story itself: each slide arrives in its own colour. */}
      {slide ? (
        <Animated.View key={`bg-${index}`} entering={reduce ? FadeIn.duration(120) : SlideInDown.duration(560).easing(KINETIC)} style={[StyleSheet.absoluteFill, { backgroundColor: scheme.bg }]}>
          <Shapes seed={`${year}-${index}`} color={scheme.accent} w={width} h={height} still={reduce} />
          <Pressable
            style={{ flex: 1, paddingTop: insets.top + spacing.xxxl, paddingBottom: insets.bottom + sizes.pillHeightLarge + spacing.xxl }}
            accessibilityRole="button"
            accessibilityLabel={last ? 'The last slide' : 'Next slide'}
            accessibilityHint="Tap the left side to go back. Hold to pause."
            delayLongPress={HOLD_MS}
            onLongPress={() => { held.current = true; setPaused(true); gestureStartHaptic(); }}
            onPressOut={() => { if (held.current) { held.current = false; setPaused(false); } }}
            onPress={(e) => { if (e.nativeEvent.locationX < width * BACK_ZONE) go(index - 1); else go(index + 1); }}
          >
            <Slide slide={slide} scheme={scheme} entry={moment} w={width} h={height - insets.top - insets.bottom - spacing.xxxl * 2 - sizes.pillHeightLarge} />
          </Pressable>
        </Animated.View>
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={[typography.caption, { color: colors.onDesk }]}>{data ? 'There were no pages to bind.' : ''}</Text>
        </View>
      )}

      {/* Progress segments and close, on top. */}
      <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + spacing.sm, left: spacing.md, right: spacing.md, gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          {slides.map((s, i) => <Segment key={i} state={i < index ? 'done' : i === index ? 'now' : 'later'} progress={progress} color={scheme.fg} />)}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={[typography.stamp, { flex: 1, color: withAlpha(scheme.fg, 0.8) }]}>{`YOUR ${year}${paused ? ' · PAUSED' : ''}`}</Text>
          <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()}>
            <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="close" size={sizes.icon + 4} color={scheme.fg} />
            </View>
          </PressableScale>
        </View>
      </View>

      {/* Share, at the foot where the thumb is. */}
      {slide ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: spacing.gutter, right: spacing.gutter, bottom: insets.bottom + spacing.lg, flexDirection: 'row', gap: spacing.md }}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Share this slide as an image" disabled={capture !== null} onPress={share} style={{ flex: 1 }}>
            <View style={{ minHeight: sizes.pillHeightLarge, borderRadius: sizes.pillHeightLarge, backgroundColor: scheme.fg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm }}>
              <Ionicons name="share-social" size={sizes.icon} color={scheme.bg} />
              <Text style={[typography.label, { color: scheme.bg }]}>{capture ? 'Getting it ready…' : 'Share this'}</Text>
            </View>
          </PressableScale>
          {last ? (
            <PressableScale accessibilityRole="button" accessibilityLabel="Watch again" onPress={() => { progress.set(0); setIndex(0); }}>
              <View style={{ width: sizes.pillHeightLarge, height: sizes.pillHeightLarge, borderRadius: sizes.pillHeightLarge, borderWidth: 2, borderColor: scheme.fg, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="refresh" size={sizes.icon} color={scheme.fg} />
              </View>
            </PressableScale>
          ) : null}
        </View>
      ) : null}

      <ConfirmSheet visible={photoQuestion} title="Include the photo?" message="This slide can carry the photo from your page."
        confirmLabel="Include" cancelLabel="Without it" onDismiss={() => setPhotoQuestion(false)}
        onConfirm={() => start(true)} onCancel={() => start(false)} />
    </View>
  );
}

/** Each slide's colours: the year's palette and the diary's own leather, wax and sepia, never the same twice in a row. */
function schemeFor(slide: WrappedSlide, p: YearPalette, c: ReturnType<typeof useTheme>['colors']): Scheme {
  switch (slide.kind) {
    case 'intro': return { bg: p.ink, fg: p.tint, accent: p.primary };
    case 'pages': return { bg: p.primary, fg: p.ink, accent: p.tint };
    case 'streak': return { bg: c.wax, fg: c.paperWhite, accent: p.secondary };
    case 'month': return { bg: p.secondary, fg: p.ink, accent: p.primary };
    case 'words': return { bg: p.tint, fg: p.ink, accent: p.primary };
    case 'moment': return slide.index % 2 === 0 ? { bg: c.desk, fg: c.paperWhite, accent: p.primary } : { bg: p.ink, fg: p.tint, accent: p.secondary };
    case 'replies': return { bg: c.sepia, fg: c.paperWhite, accent: p.secondary };
    case 'outro': return { bg: p.primary, fg: p.ink, accent: p.secondary };
  }
}

function Segment({ state, progress, color }: { state: 'done' | 'now' | 'later'; progress: { get(): number; value: number }; color: string }) {
  const fill = useAnimatedStyle(() => ({ width: `${(state === 'done' ? 1 : state === 'now' ? progress.value : 0) * 100}%` }));
  return (
    <View style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: withAlpha(color, 0.3), overflow: 'hidden' }}>
      <Animated.View style={[{ height: '100%', backgroundColor: color }, fill]} />
    </View>
  );
}

/** Big soft shapes drifting and turning behind the words: only transforms, so they cost the GPU almost nothing. */
function Shapes({ seed, color, w, h, still }: { seed: string; color: string; w: number; h: number; still: boolean }) {
  const shapes = useMemo(() => {
    const rnd = seededRng(seed).next;
    return Array.from({ length: 3 }, (_, i) => ({
      size: w * (0.55 + rnd() * 0.6),
      x: rnd() * w - w * 0.3,
      y: rnd() * h - h * 0.15,
      round: i !== 1,
      drift: (rnd() - 0.5) * w * 0.25,
      turn: (rnd() - 0.5) * 120,
      ms: 5200 + rnd() * 3000,
    }));
  }, [seed, w, h]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {shapes.map((s, i) => <Drifter key={i} {...s} color={color} still={still} />)}
    </View>
  );
}

function Drifter({ size, x, y, round, drift, turn, ms, color, still }: { size: number; x: number; y: number; round: boolean; drift: number; turn: number; ms: number; color: string; still: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    t.set(withRepeat(withTiming(1, { duration: ms, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(t);
  }, [ms, still, t]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x + drift * t.value }, { translateY: y - drift * 0.6 * t.value }, { rotate: `${turn * t.value}deg` }, { scale: 1 + 0.08 * t.value }],
  }));
  return <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: round ? size : size * 0.18, backgroundColor: withAlpha(color, 0.22) }, style]} />;
}

/** A number that counts up to `to` as the slide arrives (or simply is `to` when drawn still). */
function useCountUp(to: number, still: boolean, delay = 250): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (still) return;
    let frame = 0;
    const startAt = Date.now() + delay;
    const tick = () => {
      const k = Math.min(1, Math.max(0, (Date.now() - startAt) / COUNT_MS));
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, still, delay]);
  return still ? to : n;
}

interface SlideProps { slide: WrappedSlide; scheme: Scheme; entry?: Entry; w: number; h: number; still?: boolean; includePhoto?: boolean }

function Slide(props: SlideProps) {
  const { slide } = props;
  switch (slide.kind) {
    case 'intro': return <Intro {...props} slide={slide} />;
    case 'pages': return <Pages {...props} slide={slide} />;
    case 'streak': return <Streak {...props} slide={slide} />;
    case 'month': return <Month {...props} slide={slide} />;
    case 'words': return <Words {...props} slide={slide} />;
    case 'moment': return <Moment {...props} slide={slide} />;
    case 'replies': return <Replies {...props} slide={slide} />;
    case 'outro': return <Outro {...props} slide={slide} />;
  }
}

/** The slide's type, sized from its width so the shared copy matches the screen. */
function useType(w: number) {
  const { typography } = useTheme();
  const scale = w / 400;
  const big = (base: TextStyle, size: number): TextStyle => ({ ...base, fontSize: size * scale, lineHeight: size * scale * 1.05, paddingRight: size * scale * 0.08 });
  return {
    giant: big(typography.albumYear, 150),
    huge: big(typography.title, 74),
    head: big(typography.title, 40),
    line: big(typography.caption, 22),
    small: big(typography.stamp, 13),
  };
}

/**
 * Wrapped's motion: type arrives fast and lands dead still (a long exponential ease-out, the way story recaps move),
 * never a spring. Springs made every number wobble and read as cheap.
 */
const KINETIC = EASE_OUT;
const rise = (delay: number, ms = 620) => FadeInDown.delay(delay).duration(ms).easing(KINETIC);
const slideIn = (delay: number) => SlideInRight.delay(delay).duration(620).easing(KINETIC);

function enter(still: boolean | undefined, anim: ReturnType<typeof FadeInDown.duration> | ReturnType<typeof ZoomIn.duration>) {
  return still ? undefined : anim;
}

function Frame({ children }: { children: ReactNode }) {
  const { spacing } = useTheme();
  return <View style={{ flex: 1, paddingHorizontal: spacing.xl, justifyContent: 'center', gap: spacing.md }}>{children}</View>;
}

function Intro({ slide, scheme, w, still }: SlideProps & { slide: Extract<WrappedSlide, { kind: 'intro' }> }) {
  const t = useType(w);
  const digits = String(slide.year).split('');
  return (
    <Frame>
      <Animated.Text entering={enter(still, FadeInDown.duration(500))} style={[t.line, { color: scheme.fg }]}>{'Your diary, bound. '}</Animated.Text>
      <View style={{ flexDirection: 'row' }}>
        {digits.map((d, i) => (
          <Animated.Text key={i} entering={enter(still, rise(200 + i * 110))} style={[t.giant, { color: scheme.accent }]}>{d}</Animated.Text>
        ))}
      </View>
      <Animated.Text entering={enter(still, FadeInUp.delay(800).duration(500))} style={[t.head, { color: scheme.fg }]}>{'Let’s look back. '}</Animated.Text>
    </Frame>
  );
}

function Pages({ slide, scheme, w, h, still }: SlideProps & { slide: Extract<WrappedSlide, { kind: 'pages' }> }) {
  const t = useType(w);
  const { spacing } = useTheme();
  const n = useCountUp(slide.pages, !!still);
  const most = Math.max(1, ...slide.months);
  const barH = Math.min(h * 0.3, w * 0.55);
  return (
    <Frame>
      <Animated.Text entering={enter(still, FadeInDown.duration(450))} style={[t.line, { color: scheme.fg }]}>{'This year you kept '}</Animated.Text>
      <Animated.Text entering={enter(still, rise(150))} style={[t.giant, { color: scheme.fg }]}>{n}</Animated.Text>
      <Animated.Text entering={enter(still, FadeInUp.delay(350).duration(450))} style={[t.head, { color: scheme.fg }]}>{`${slide.pages === 1 ? 'page' : 'pages'} of ${slide.daysInYear} days `}</Animated.Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: barH, gap: spacing.xs, marginTop: spacing.lg }}>
        {slide.months.map((count, i) => (
          <Bar key={i} k={count / most} i={i} label={MONTH_LETTERS[i]!} color={scheme.fg} still={!!still} small={t.small} />
        ))}
      </View>
    </Frame>
  );
}

function Bar({ k, i, label, color, still, small }: { k: number; i: number; label: string; color: string; still: boolean; small: TextStyle }) {
  const grow = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    grow.set(withDelay(500 + i * 70, withTiming(1, { duration: 760, easing: KINETIC })));
  }, [grow, i, still]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: grow.value }] }));
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
      <Animated.View style={[{ width: '100%', height: `${Math.max(4, k * 86)}%`, borderRadius: 4, backgroundColor: withAlpha(color, k > 0 ? 0.9 : 0.25), transformOrigin: 'bottom' }, style]} />
      <Text style={[small, { color, marginTop: 4 }]}>{label}</Text>
    </View>
  );
}

function Streak({ slide, scheme, w, still }: SlideProps & { slide: Extract<WrappedSlide, { kind: 'streak' }> }) {
  const t = useType(w);
  const { spacing, sizes } = useTheme();
  const n = useCountUp(slide.longest, !!still);
  const flames = Math.min(slide.longest, 14);
  return (
    <Frame>
      <Animated.Text entering={enter(still, FadeInDown.duration(450))} style={[t.line, { color: scheme.fg }]}>{'Your longest run '}</Animated.Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.md }}>
        <Animated.Text entering={enter(still, rise(150))} style={[t.giant, { color: scheme.fg }]}>{n}</Animated.Text>
        <Animated.Text entering={enter(still, slideIn(400))} style={[t.head, { color: scheme.fg }]}>{'days '}</Animated.Text>
      </View>
      <Animated.Text entering={enter(still, FadeInUp.delay(500).duration(450))} style={[t.line, { color: scheme.fg }]}>{'in a row, one little page at a time. '}</Animated.Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg }}>
        {Array.from({ length: flames }, (_, i) => (
          <Animated.View key={i} entering={enter(still, FadeIn.delay(700 + i * 90).duration(360))}
            style={{ width: sizes.circleButton * 0.8, height: sizes.circleButton * 0.8, borderRadius: sizes.circleButton, backgroundColor: withAlpha(scheme.fg, 0.16), alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="flame" size={sizes.icon} color={scheme.accent} />
          </Animated.View>
        ))}
      </View>
    </Frame>
  );
}

function Month({ slide, scheme, w, still }: SlideProps & { slide: Extract<WrappedSlide, { kind: 'month' }> }) {
  const t = useType(w);
  const name = monthName(slide.month);
  const spin = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    spin.set(withRepeat(withTiming(1, { duration: 14000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(spin);
  }, [spin, still]);
  const ring = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));
  return (
    <Frame>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', right: -w * 0.25, top: '18%', width: w * 0.9, height: w * 0.9, borderRadius: w, borderWidth: w * 0.05, borderColor: withAlpha(scheme.accent, 0.5), borderStyle: 'dashed' }, ring]} />
      <Animated.Text entering={enter(still, FadeInDown.duration(450))} style={[t.line, { color: scheme.fg }]}>{'Your fullest month was '}</Animated.Text>
      <Animated.Text entering={enter(still, slideIn(200))} numberOfLines={1} adjustsFontSizeToFit
        style={[t.huge, { color: scheme.fg, fontSize: (t.huge.fontSize ?? 74) * 1.2 }]}>{`${name} `}</Animated.Text>
      <Animated.Text entering={enter(still, FadeInUp.delay(600).duration(450))} style={[t.head, { color: scheme.fg }]}>{`${slide.pages} ${slide.pages === 1 ? 'page' : 'pages'} in one month `}</Animated.Text>
    </Frame>
  );
}

function Words({ slide, scheme, w, still }: SlideProps & { slide: Extract<WrappedSlide, { kind: 'words' }> }) {
  const t = useType(w);
  const { spacing, sizes, radii } = useTheme();
  const n = useCountUp(slide.words, !!still);
  const chips = [
    slide.photos ? { icon: 'image' as const, label: `${slide.photos} ${slide.photos === 1 ? 'photo' : 'photos'}` } : null,
    slide.voices ? { icon: 'mic' as const, label: `${slide.voices} ${slide.voices === 1 ? 'voice note' : 'voice notes'}` } : null,
  ].filter((c) => c !== null);
  return (
    <Frame>
      <Animated.Text entering={enter(still, FadeInDown.duration(450))} style={[t.line, { color: scheme.fg }]}>{'You wrote '}</Animated.Text>
      <Animated.Text entering={enter(still, rise(150))} adjustsFontSizeToFit numberOfLines={1} style={[t.giant, { color: scheme.fg }]}>{n.toLocaleString()}</Animated.Text>
      <Animated.Text entering={enter(still, FadeInUp.delay(350).duration(450))} style={[t.head, { color: scheme.fg }]}>{`${slide.words === 1 ? 'word' : 'words'} to yourself `}</Animated.Text>
      <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
        {chips.map((c, i) => (
          <Animated.View key={c.label} entering={enter(still, slideIn(800 + i * 180))}
            style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radii.pill, backgroundColor: scheme.accent }}>
            <Ionicons name={c.icon} size={sizes.icon} color={scheme.bg} />
            <Text style={[t.line, { color: scheme.bg }]}>{`${c.label} `}</Text>
          </Animated.View>
        ))}
      </View>
    </Frame>
  );
}

function Moment({ slide, scheme, entry, w, h, still, includePhoto = true }: SlideProps & { slide: Extract<WrappedSlide, { kind: 'moment' }> }) {
  const t = useType(w);
  const { spacing } = useTheme();
  if (!entry) return null;
  const shown = includePhoto ? entry : { ...entry, photoPath: null };
  const tilt = (seededRng(entry.id).next() - 0.5) * 8;
  return (
    <Frame>
      <Animated.Text entering={enter(still, FadeInDown.duration(450))} style={[t.line, { color: scheme.fg }]}>{slide.index === 0 ? 'A moment you kept ' : 'And this one '}</Animated.Text>
      <Animated.Text entering={enter(still, FadeInDown.delay(120).duration(450))} style={[t.head, { color: scheme.fg }]}>{`${formatDisplayDate(entry.localDate)} `}</Animated.Text>
      <Animated.View entering={enter(still, rise(300, 760))}
        style={{ alignItems: 'center', marginTop: spacing.md, transform: [{ rotate: `${tilt}deg` }], maxHeight: h * 0.62 }}>
        <ScrapObject entry={shown} width={Math.min(w * 0.78, h * 0.5)} numberOfLines={4} />
      </Animated.View>
    </Frame>
  );
}

function Replies({ slide, scheme, w, still }: SlideProps & { slide: Extract<WrappedSlide, { kind: 'replies' }> }) {
  const t = useType(w);
  const n = useCountUp(slide.replies, !!still);
  return (
    <Frame>
      <Animated.Text entering={enter(still, FadeInDown.duration(450))} style={[t.line, { color: scheme.fg }]}>{'When old pages came back, '}</Animated.Text>
      <Animated.Text entering={enter(still, FadeInDown.delay(150).duration(450))} style={[t.head, { color: scheme.fg }]}>{'you wrote back '}</Animated.Text>
      <Animated.Text entering={enter(still, rise(300))} style={[t.giant, { color: scheme.fg }]}>{n}</Animated.Text>
      <Animated.Text entering={enter(still, FadeInUp.delay(600).duration(450))} style={[t.head, { color: scheme.fg }]}>{`${slide.replies === 1 ? 'time' : 'times'}. `}</Animated.Text>
    </Frame>
  );
}

function Outro({ slide, scheme, w, still }: SlideProps & { slide: Extract<WrappedSlide, { kind: 'outro' }> }) {
  const t = useType(w);
  const { spacing } = useTheme();
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    if (still) return;
    const timer = setTimeout(() => setBurst(1), 700);
    return () => clearTimeout(timer);
  }, [still]);
  const words = `See you in ${slide.year + 1}`.split(' ');
  return (
    <Frame>
      {burst ? <View pointerEvents="none" style={{ position: 'absolute', left: w / 2, top: '45%' }}><Confetti colors={[scheme.fg, scheme.accent, scheme.bg]} burstKey={burst} /></View> : null}
      <Animated.Text entering={enter(still, FadeInDown.duration(450))} style={[t.line, { color: scheme.fg }]}>
        {slide.pages ? `${slide.pages} ${slide.pages === 1 ? 'page' : 'pages'}, bound and kept. ` : 'A new diary is waiting. '}
      </Animated.Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.xs }}>
        {words.map((word, i) => (
          <Animated.Text key={i} entering={enter(still, rise(200 + i * 160))} style={[t.huge, { color: scheme.fg }]}>{`${word} `}</Animated.Text>
        ))}
      </View>
      <Animated.Text entering={enter(still, FadeInUp.delay(1000).duration(500))} style={[t.line, { color: scheme.fg }]}>{'Every page comes back to you, a year from the day you wrote it. '}</Animated.Text>
    </Frame>
  );
}
