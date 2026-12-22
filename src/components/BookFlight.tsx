import { CharmLayer } from './CharmArt';
import type { Charm } from '../lib/charmCollection';
import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
  withSpring
} from 'react-native-reanimated';
import { useProfile } from '../hooks/useData';
import { FLIGHT_COVER } from './Covered';
import { bookSettleHaptic, bookSlideHaptic, coverThudHaptic, pageFlickHaptic } from '../lib/haptics';
import { GOLD, GOLD_DARK, GOLD_LIGHT } from '../theme/keepsake';
import { seededRng } from '../lib/seeded';
import { mixHex, useTheme, withAlpha } from '../theme';
import { AlbumStack, type DiaryFrame } from './scrapbook/AlbumStack';
import { BookSpine, PhotoBookmark } from './scrapbook/BookSpine';
import { CoverCharms } from './Keepsake';
import { LiteShadows } from './ThemeProvider';
import { Texture } from './scrapbook/Texture';
import { EASE_OUT } from './transitions';

export interface Flight {
  bookmark?: string;
  diaryCharms?: readonly Charm[];
  year: number;
  count: number;
  age: number;
  /** Width the diary's cover is drawn at before scaling. */
  width: number;
  /** The shelf's tallest spine (BookSpine's maxHeight), so the flying spine matches the one on the shelf. */
  spineMax: number;
  /** The year's finished months (every day written): a charm for each hangs on a gold chain across the cover. */
  charmMonths?: readonly number[];
  /** Where the spine stands on the shelf (window coordinates). */
  frame: DiaryFrame;
}

interface BookFlightApi {
  /** Pulls a diary off the shelf and opens it into its year page. */
  fly: (flight: Flight) => void;
  /** The year whose diary is off the shelf (its spot shows a gap), or null. */
  flying: number | null;
  /** The year page calls this once it has drawn, so the page covering it can fade away. */
  ready: (year: number) => void;
}

const BookFlightContext = createContext<BookFlightApi>({ fly: () => undefined, flying: null, ready: () => undefined });

export function useBookFlight(): BookFlightApi {
  return useContext(BookFlightContext);
}

/** Hosts the flying diary above every screen. Wrap the navigator with it. */
export function BookFlightProvider({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const [flight, setFlight] = useState<Flight | null>(null);
  const readyListenerRef = useRef<((year: number) => void) | null>(null);
  const fly = useCallback(
    (next: Flight) => {
      if (reduceMotion) {
        router.push(`/year/${next.year}`);
        return;
      }
      setFlight((current) => current ?? next);
    },
    [reduceMotion],
  );
  // Once the book has become the year page it is gone: nothing of it stays over the page. Back is the page's own
  // quick fade to the shelf (a flight back to the shelf was tried and never ran smoothly enough).
  const finishFlight = useCallback(() => setFlight(null), []);
  const ready = useCallback((year: number) => readyListenerRef.current?.(year), []);
  const value = useMemo(() => ({ fly, flying: flight?.year ?? null, ready }), [fly, flight, ready]);
  return (
    <BookFlightContext.Provider value={value}>
      {children}
      {flight ? <FlyingDiary flight={flight} readyListenerRef={readyListenerRef} onDone={finishFlight} /> : null}
    </BookFlightContext.Provider>
  );
}

const SPARKLES = 3;
/** When the cover is built: a few frames after the spine, before the book is moving fast. */
const COVER_AT_MS = 20;
/** Let the two heaviest pieces mount while the book still stands on the shelf. */
const LIFT_AT_MS = 100;

/** The silk ribbon hanging out of the foot of the pages (share of the cover's width from the spine). */
const RIBBON_AT = 0.68;
const RIBBON_W = 9;
/** For the ribbon's sheen and the shading inside the cover (drawing constants). */
const INK_BLACK = '#000000';
const PAPER_WHITE = '#FFFFFF';
/** One more sparkle is built every so often before the burst, so no frame builds them all. */
const SPARK_EVERY_MS = 45;
/** The cover's width on screen when it opens (the open spread is twice this), centred a little above the middle. */
const COVER_SHARE = 0.39;
const TARGET_Y = 0.44;
/** Height of the little arc it floats along on the way. */
const ARC_PX = 24;
const PERSPECTIVE = 1400;
/** Light falling off a face as it turns away from you. */
const SHADE = 0.32;
const PAGE_LINES = 7;
/** The words on the left page sit on these ruled lines (1-based), inside this margin. */
const WORDS_LINE = 3;
const PAGE_MARGIN = 8;
/** The boards stand proud of the pages, as on a real hardback: the leather shows round the open pages. */
const BOARD_OVERHANG = 3;
/** Years whose diary has flown open since LookBack started: opening one again is quicker (motion.bookFlightRevisit). */
const openedThisRun = new Set<number>();

/**
 * Opening a diary, as one solid book:
 * 1. it tips forward and slides up out of its row on the shelf, and the room softens to paper;
 * 2. it floats to the middle in a little arc, growing, a soft shadow gathering under it;
 * 3. it turns like a real box: the spine swings away as the cover swings round on the same edge, each
 *    face darkening as it turns from the light;
 * 4. the cover swings open on its spine and lies flat, showing its lined inside; two pages flutter
 *    over after it; the book settles into lamplight, a few specks of paper dust drifting free;
 * 5. meanwhile the year's page has been opened underneath, hidden by the paper, so its loading never
 *    shows; once it has drawn, the book zooms into its right-hand page until that page is the year's
 *    page, and the book fades into it. Its memories stack on after that (the year screen waits for us).
 */
function FlyingDiary({
  flight,
  readyListenerRef,
  onDone,
}: {
  flight: Flight;
  readyListenerRef: React.RefObject<((year: number) => void) | null>;
  onDone: () => void;
}) {
  const theme = useTheme();
  const { colors, motion, sizes, typography, radii } = theme;
  const { width: W, height: H } = useWindowDimensions();
  const [revisit] = useState(() => openedThisRun.has(flight.year));
  useEffect(() => {
    openedThisRun.add(flight.year);
  }, [flight.year]);
  const timing = useMemo(() => {
    return revisit ? { ...motion.bookFlight, ...motion.bookFlightRevisit } : motion.bookFlight;
  }, [revisit, motion.bookFlight, motion.bookFlightRevisit]);
  const palette = theme.year(flight.year);
  const name = useProfile().data?.name.trim() ?? '';
  const pull = useSharedValue(0);
  const travel = useSharedValue(0);
  const turn = useSharedValue(0);
  const open = useSharedValue(0);
  const page0 = useSharedValue(0);
  const page1 = useSharedValue(0);
  const burst = useSharedValue(0);
  /** 0..1: the book zooms into its right page, which becomes the year page. */
  const dive = useSharedValue(0);
  const diving = useRef(false);
  /** Stops the tap-to-skip layer catching touches (once the book dives into the page, the page is yours). */
  const releaseTouches = useRef<(() => void) | null>(null);
  const entered = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  /**
   * The pieces are built a few at a time, each a little before it is needed, instead of all in the first frame
   * (which took 150 ms and made the spine stutter as it left the shelf): 0 the spine; 1 the cover; 2 the pages
   * under it, its lining and the glow; 3 the fluttering pages. The sparkles come one at a time (all ten in one
   * frame cost ~80 ms as the cover opened).
   */
  const [stage, setStage] = useState(0);
  const [sparks, setSparks] = useState(0);
  const sceneStage = stage;

  const { frame } = flight;
  const edge = sizes.albumPageEdge;
  // The cover's own size (AlbumStack draws it at the top left of `flight.width` × albumHeight).
  const coverW = flight.width - edge * 3;
  const coverH = sizes.albumHeight - edge * 3;
  const sc = (W * COVER_SHARE) / coverW;
  const coverWs = coverW * sc;
  const coverHs = coverH * sc;
  const cx = W / 2;
  const cy = H * TARGET_Y;
  // The spine edge (hinge) of the closed book, centred; once open the spread is centred instead.
  const hingeX = cx - coverWs / 2;
  const spread = coverWs / 2;
  // The spine flies from the shelf so its right edge lands on the hinge, growing to the cover's height.
  const spineScale = coverHs / frame.height;
  const fromX = frame.x + frame.width;
  const fromY = frame.y + frame.height / 2;
  // Zooming into the right page until it fills the screen.
  const pageCx = cx + coverWs / 2;
  const zoom = Math.max(W / coverWs, H / coverHs) * 1.08;
  // The right-hand page is a cream diary page; the dive cross-fades from it into the volume's leather page.
  const pageColor = colors.paper;
  const lineGap = coverH / (PAGE_LINES + 1);

  const startDive = useCallback(() => {
    if (diving.current) return;
    diving.current = true;
    // The year page is drawn and showing through: a tap on its Tidy up (or anything) reaches it, instead of being
    // swallowed by the skip layer while the book fades away (it read as Tidy up missing taps).
    releaseTouches.current?.();
    dive.set(
      withTiming(1, { duration: timing.diveMs, easing: Easing.inOut(Easing.cubic) }, (done) => {
        if (done) runOnJS(onDone)();
      }),
    );
  }, [dive, timing.diveMs, onDone]);
  const thud = useCallback(() => coverThudHaptic(), []);

  const enter = useCallback(() => {
    if (entered.current) return;
    entered.current = true;
    router.push(`/year/${flight.year}`);
  }, [flight.year]);
  const skip = () => {
    enter();
    onDone();
  };

  useEffect(() => {
    const m = timing;
    pull.set(withDelay(LIFT_AT_MS, withTiming(1, { duration: m.pullMs, easing: EASE_OUT })));
    const travelAt = LIFT_AT_MS + m.pullMs * 0.6;
    travel.set(withDelay(travelAt, withSpring(1, { duration: m.travelMs, dampingRatio: 0.9 })));
    const turnAt = travelAt + m.travelMs * 0.7;
    turn.set(withDelay(turnAt, withTiming(1, { duration: m.turnMs, easing: Easing.inOut(Easing.cubic) })));
    const openAt = turnAt + m.turnMs;
    // A real cover: slow to lift, quicker over the top, easing down flat.
    open.set(
      withDelay(
        openAt,
        withTiming(1, { duration: m.openMs, easing: Easing.bezier(0.42, 0, 0.25, 1) }, (done) => {
          if (done) runOnJS(thud)();
        }),
      ),
    );
    const pagesAt = openAt + m.openMs * 0.45;
    page0.set(withDelay(pagesAt, withTiming(1, { duration: m.pageMs, easing: Easing.bezier(0.4, 0, 0.3, 1) })));
    page1.set(withDelay(pagesAt + m.pageGapMs, withTiming(1, { duration: m.pageMs, easing: Easing.bezier(0.4, 0, 0.3, 1) })));
    burst.set(withDelay(openAt + m.openMs * 0.55, withTiming(1, { duration: m.burstMs, easing: EASE_OUT })));
    const openedAt = Math.max(openAt + m.openMs, pagesAt + m.pageGapMs + m.pageMs) + m.settleMs;

    const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
    let pageDrawn = false;
    let bookOpen = false;
    const maybeDive = () => {
      if (pageDrawn && bookOpen) startDive();
    };
    readyListenerRef.current = (year) => {
      if (year !== flight.year) return;
      pageDrawn = true;
      maybeDive();
    };
    // Spread out so no single frame builds much; each stage is in place well before it shows.
    // The cover is built just after the spine (not in the same frame), while the book has barely started to move.
    at(COVER_AT_MS, () => setStage(1));
    at(travelAt + m.travelMs * 0.3, () => setStage(2));
    // The inside of the cover on a frame of its own, so the page block and it are never first drawn together.
    at(travelAt + m.travelMs * 0.55, () => setStage(2.5));
    at(turnAt + m.turnMs * 0.5, () => setStage(3));
    // Touches timed to the motion: the spine brushing out of its row, the box settling as its cover faces you, the
    // cover's thud (from its own animation landing), then the last page flicking down after it. The first page lands
    // with the cover (measured 30 ms apart), so its flick would only blur the thud.
    at(LIFT_AT_MS, bookSlideHaptic);
    at(turnAt + m.turnMs * 0.92, bookSettleHaptic);
    at(pagesAt + m.pageGapMs + m.pageMs * 0.85, () => pageFlickHaptic(0.8));
    for (let i = 0; i < SPARKLES; i++) at(openAt - m.pageGapMs + i * SPARK_EVERY_MS, () => setSparks(i + 1));
    // The year page is opened once the book lies open and still: building it under the turning book cost three
    // 60-70 ms frames mid-turn, and drawing it under the paper slowed every frame of the cover opening. It builds while
    // you look at the open spread; the zoom waits for it.
    at(openedAt, () => {
      enter();
      bookOpen = true;
      maybeDive();
    });
    // Never get stuck if the page's "drawn" signal doesn't come.
    at(openedAt + m.readyFallbackMs, startDive);
    const pending = timers.current;
    return () => {
      pending.forEach(clearTimeout);
      readyListenerRef.current = null;
    };
  }, [enter, dive, onDone, pull, travel, turn, open, page0, page1, burst, timing, thud, startDive, readyListenerRef, flight.year]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (entered.current) router.back();
      onDone();
      return true;
    });
    return () => back.remove();
  }, [onDone]);

  // The room behind softens to paper as the book leaves the shelf; fully opaque by the time the year
  // page is opened underneath, so its loading is never seen. It clears as the book becomes the page.
  const fadeOut = (d: number) => {
    'worklet';
    return Math.min(1, Math.max(0, (d - 0.55) / 0.45));
  };
  const backdropOpacity = () => {
    'worklet';
    return Math.min(1, pull.get() * 0.4 + travel.get() * 0.6) * (1 - fadeOut(dive.get()));
  };
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdropOpacity() }));
  // While the backdrop hides everything, the bar's pages under it stop being drawn (on the UI thread, no re-render).
  useAnimatedReaction(backdropOpacity, (cover) => FLIGHT_COVER.set(cover >= 0.999 ? 1 : 0));
  useEffect(() => () => FLIGHT_COVER.set(0), []);

  /** The hinge's offset from where it ends up, the book's lean, and its scale relative to the end (all from the flight). */
  const flightOf = () => {
    'worklet';
    const t = Math.min(1, travel.get());
    const p = pull.get();
    const arc = Math.sin(t * Math.PI);
    return {
      x: (fromX - hingeX) * (1 - t),
      y: (fromY - cy) * (1 - t) - p * 26 * (1 - t) - arc * ARC_PX,
      lean: -arc * 5 + p * (1 - t) * -4,
      grow: (1 + p * 0.06 * (1 - t)) * (1 + (spineScale - 1) * t),
    };
  };

  // The spine: its right edge is the hinge; it turns away as the cover comes round.
  const spineStyle = useAnimatedStyle(() => {
    const r = turn.get();
    if (r >= 0.999) return { opacity: 0 };
    const f = flightOf();
    return {
      opacity: 1,
      transform: [
        { translateX: hingeX - fromX + f.x },
        { translateY: cy - fromY + f.y },
        { perspective: PERSPECTIVE },
        { rotateZ: `${f.lean}deg` },
        { rotateY: `${-r * 90}deg` },
        { scale: f.grow },
      ],
    };
  });
  const spineShade = useAnimatedStyle(() => ({ opacity: turn.get() * SHADE * 1.6 }));

  // The cover: comes round on the same edge, then swings open over the top and lies flat on the left.
  const coverStyle = useAnimatedStyle(() => {
    const r = turn.get();
    const opening = open.get();
    const angle = (1 - r) * 90 - opening * 180;
    if (r <= 0.001 || angle <= -90) return { opacity: 0 };
    const f = flightOf();
    return {
      opacity: 1,
      transform: [
        { translateX: f.x + opening * spread },
        { translateY: f.y },
        { perspective: PERSPECTIVE },
        { rotateZ: `${f.lean}deg` },
        { rotateY: `${angle}deg` },
        { scale: (sc * f.grow) / spineScale },
      ],
    };
  });
  const coverShade = useAnimatedStyle(() => {
    const angle = (1 - turn.get()) * 90 - open.get() * 180;
    return { opacity: (Math.abs(angle) / 90) * SHADE };
  });
  // The inside of the cover, seen once it has gone over the top.
  const insideStyle = useAnimatedStyle(() => {
    const opening = open.get();
    const a = opening * 180;
    if (a <= 90) return { opacity: 0 };
    return {
      opacity: 1,
      transform: [{ translateX: opening * spread }, { perspective: PERSPECTIVE }, { rotateY: `${180 - a}deg` }, { scale: sc }],
    };
  });
  const insideShade = useAnimatedStyle(() => ({ opacity: ((180 - open.get() * 180) / 90) * SHADE }));
  // The pages under the cover, there once the book has turned round.
  const blockStyle = useAnimatedStyle(() => ({
    opacity: turn.get() > 0.96 ? 1 : 0,
    transform: [{ translateX: open.get() * spread }, { scale: sc }],
  }));
  // Words on the pages are drawn small; they fade as the book zooms in, so they never loom huge.
  const wordsStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, dive.get() * 2.5) }));

  // The whole book (and its glow) zooms into the right page, then fades into the real page.
  const sceneStyle = useAnimatedStyle(() => {
    const d = dive.get();
    return {
      opacity: 1 - fadeOut(d),
      transform: [{ translateX: (cx - pageCx) * d }, { translateY: (H / 2 - cy) * d }, { scale: 1 + (zoom - 1) * d }],
    };
  });

  const glowSize = coverWs * 2.4;
  const glowStyle = useAnimatedStyle(() => ({
    opacity: open.get() * 0.28,
    transform: [{ scale: 0.6 + open.get() * 0.55 }],
  }));
  // A soft shadow on the paper under the book, gathering as it comes to rest, widening as it opens.
  const shadowW = coverWs * 1.3;
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, travel.get()) * 0.55,
    transform: [{ translateX: open.get() * spread }, { scaleX: 1 + open.get() * 0.85 }],
  }));

  const sparkles = useMemo(() => {
    const rng = seededRng(`sparkle-${flight.year}`);
    return Array.from({ length: SPARKLES }, (_, i) => ({
      angle: (i / SPARKLES) * Math.PI * 2 + rng.range(-0.2, 0.2),
      distance: coverWs * rng.range(0.5, 1.1),
      size: rng.range(2, 4),
      spin: rng.range(-90, 90),
      // Flecks of gold leaf, not stickers.
      color: i % 2 === 0 ? colors.giltBright : colors.gilt,
    }));
  }, [flight.year, coverWs, colors.giltBright, colors.gilt]);

  const pageTop = cy - coverH / 2;
  const ruled = useMemo(() => (
    <Svg pointerEvents="none" width={coverW} height={coverH} style={StyleSheet.absoluteFill}>
      <Path d={Array.from({ length: PAGE_LINES }, (_, i) => {
        const y = (coverH / (PAGE_LINES + 1)) * (i + 1);
        return `M 8 ${y} H ${coverW - 8}`;
      }).join(' ')} stroke={colors.ruleLine} strokeWidth={0.8} />
    </Svg>
  ), [coverW, coverH, colors.ruleLine]);
  // The spine's right edge and the cover's left edge are the same hinge (see `hinge`).
  const spineHinge = hinge('left', frame.x + frame.width, frame.y, frame.width, frame.height, frame.height / 2);
  const coverHinge = hinge('right', hingeX, pageTop, flight.width, sizes.albumHeight, coverH / 2);
  const insideHinge = hinge('left', hingeX, pageTop, coverW, coverH, coverH / 2);
  const sheet = { width: coverW, height: coverH, borderRadius: 6, backgroundColor: colors.paperWhite, borderWidth: 0.6, borderColor: withAlpha(palette.ink, 0.25), overflow: 'hidden' as const };

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.desk }, backdropStyle]} />

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transformOrigin: [pageCx, cy, 0] }, sceneStyle]}>
        {/* Warm glow: a native radial gradient (GPU; as an SVG this size it cost 22 ms to paint), only scaled and faded. */}
        {sceneStage >= 2 ? (
          <Animated.View
            style={[
              { position: 'absolute', left: cx - glowSize / 2, top: cy - glowSize / 2, width: glowSize, height: glowSize, borderRadius: glowSize / 2 },
              { backgroundImage: `radial-gradient(circle closest-side, ${withAlpha(GOLD_LIGHT, 0.6)} 0%, ${withAlpha(GOLD, 0.22)} 45%, ${withAlpha(GOLD, 0)} 100%)` },
              glowStyle,
            ]}
          />
        ) : null}

        {/* The book's shadow on the paper (a native gradient). */}
        <Animated.View
          style={[
            { position: 'absolute', left: cx - shadowW / 2, top: cy + coverHs / 2 - coverHs * 0.06, width: shadowW, height: coverHs * 0.16, borderRadius: shadowW / 2 },
            { backgroundImage: `radial-gradient(closest-side, ${withAlpha(palette.ink, 0.5)} 0%, ${withAlpha(palette.ink, 0)} 100%)` },
            shadowStyle,
          ]}
        />

        {/* Everything that moves is drawn without blurred shadows, so each frame stays cheap. */}
        <LiteShadows>
          {/* The pages under the cover: edges peeking out, and the first page (the year page in small). */}
          {sceneStage >= 2 ? (
          <Animated.View style={[{ position: 'absolute', left: hingeX, top: pageTop, width: flight.width, height: sizes.albumHeight, transformOrigin: [0, coverH / 2, 0] }, blockStyle]}>
            {/* What it holds, poking out from under the cover: photos, a tape, letters, notes. It is a collection, not a notebook.
                (Not a GPU texture: inside a turning 3D hinge Android can fall back to a software layer, a frame over a second long.) */}
            {flight.bookmark ? (
              <View style={{ position: 'absolute', top: -11, right: flight.width * 0.19, transform: [{ rotate: '5deg' }] }}>
                <PhotoBookmark uri={flight.bookmark} />
              </View>
            ) : null}
            {/* A silk ribbon, hanging out of the foot of the pages, cut in a swallowtail. */}
            <View style={{ position: 'absolute', left: coverW * RIBBON_AT, top: coverH - 4, width: RIBBON_W, height: coverH * 0.2, backgroundColor: colors.wax,
              backgroundImage: `linear-gradient(90deg, ${withAlpha(INK_BLACK, 0.25)}, ${withAlpha(PAPER_WHITE, 0.18)} 45%, ${withAlpha(INK_BLACK, 0.3)})`,
              transform: [{ rotate: '6deg' }], transformOrigin: 'top' }}>
              <Svg width={RIBBON_W} height={6} style={{ position: 'absolute', bottom: -0.5 }}>
                <Path d={`M 0 6 L ${RIBBON_W / 2} 0.5 L ${RIBBON_W} 6 Z`} fill={colors.desk} />
              </Svg>
            </View>
            {/* The back board, standing proud of the pages round the edge. */}
            <View style={{ position: 'absolute', left: 0, top: -BOARD_OVERHANG, width: coverW + edge * 4.2 + BOARD_OVERHANG, height: coverH + edge * 3 + BOARD_OVERHANG * 2,
              borderTopRightRadius: radii.album, borderBottomRightRadius: radii.album, backgroundColor: mixHex(palette.primary, INK_BLACK, 0.62) }} />
            {/* The block of pages, its edges gilded. */}
            {[6, 5, 4, 3, 2, 1].map((layer) => (
              <View key={layer} style={[sheet, { position: 'absolute', left: edge * layer * 0.7, top: edge * layer * 0.5, backgroundColor: layer % 2 ? GOLD : GOLD_LIGHT, borderColor: withAlpha(GOLD_DARK, 0.6) }]} />
            ))}
            <View style={[sheet, { position: 'absolute', left: 0, top: 0, backgroundColor: pageColor, alignItems: 'center', justifyContent: 'center' }]}>
              <Texture kind="paper" opacity={0.7} />
              <Animated.View style={[{ alignItems: 'center', alignSelf: 'stretch', gap: 3 }, wordsStyle]}>
                <Text style={[typography.stamp, { color: colors.inkMuted, fontSize: 8, letterSpacing: 2, textAlign: 'center', alignSelf: 'stretch' }]}>{name ? 'THE DIARY OF' : 'THE DIARY'}</Text>
                {name ? <Text numberOfLines={1} style={[typography.handSmall, { color: colors.ink, textAlign: 'center', alignSelf: 'stretch' }]}>{`${name} `}</Text> : null}
                <View style={{ width: '34%', height: 0.8, backgroundColor: GOLD, marginVertical: 2 }} />
                <Text style={[typography.albumYear, { color: colors.sepia, textAlign: 'center', alignSelf: 'stretch', fontVariant: ['lining-nums'] }]}>{flight.year}</Text>
                <Text style={[typography.stamp, { color: colors.inkMuted, fontSize: 8, letterSpacing: 1.4, textAlign: 'center', alignSelf: 'stretch', fontVariant: ['lining-nums'] }]}>
                  {`${flight.count} ${flight.count === 1 ? 'PAGE' : 'PAGES'}`}
                </Text>
              </Animated.View>
              {/* The gutter: pages curve down into the spine. */}
              <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: coverW * 0.1, backgroundColor: palette.ink, opacity: 0.08 }} />
            </View>
          </Animated.View>
          ) : null}

          {/* The inside of the cover, lying open on the left: the volume's leather with a marbled paper pastedown inside a gilt line. */}
          {sceneStage >= 2.5 ? (
          <Animated.View style={[insideHinge.box, insideStyle]}>
            <View style={[insideHinge.face, sheet, { backgroundColor: mixHex(palette.primary, INK_BLACK, 0.62), alignItems: 'center', justifyContent: 'center' }]}>
              {/* The leather turned in round the edge, then a marbled endpaper inside a fine gilt line. */}
              <View style={{ width: coverW * 0.86, height: coverH * 0.88, borderRadius: 2, borderWidth: 0.8, borderColor: GOLD, alignItems: 'center', justifyContent: 'center',
                backgroundColor: mixHex(palette.primary, colors.paper, 0.78),
                backgroundImage: `radial-gradient(circle at 22% 18%, ${withAlpha(palette.primary, 0.3)} 0%, transparent 28%), radial-gradient(circle at 78% 34%, ${withAlpha(palette.ink, 0.16)} 0%, transparent 30%), radial-gradient(circle at 35% 72%, ${withAlpha(palette.primary, 0.24)} 0%, transparent 32%), radial-gradient(circle at 82% 86%, ${withAlpha(GOLD, 0.22)} 0%, transparent 26%)` }}>
                {/* The bookplate: whose diary this is. */}
                <View style={{ width: coverW * 0.6, paddingVertical: 8, paddingHorizontal: 4, alignItems: 'center', gap: 2, backgroundColor: colors.paperWhite, borderRadius: 2,
                  borderWidth: 0.8, borderColor: GOLD_DARK, boxShadow: `0px 1px 2px ${withAlpha(INK_BLACK, 0.25)}` }}>
                  <View pointerEvents="none" style={{ position: 'absolute', left: 2.5, right: 2.5, top: 2.5, bottom: 2.5, borderWidth: 0.5, borderColor: withAlpha(GOLD_DARK, 0.6) }} />
                  <Text style={[typography.stamp, { color: GOLD_DARK, fontSize: 7, letterSpacing: 1.6, textAlign: 'center', alignSelf: 'stretch' }]}>EX LIBRIS</Text>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={[typography.handSmall, { color: colors.ink, textAlign: 'center', alignSelf: 'stretch' }]}>{`${name || 'yours'} `}</Text>
                  <Text style={{ color: palette.primary, fontSize: 9, lineHeight: 11 }}>♥</Text>
                </View>
              </View>
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.ink }, insideShade]} />
            </View>
          </Animated.View>
          ) : null}

          {/* Two pages flutter over after the cover. */}
          {sceneStage >= 3 ? (
          <>
          <FlutterPage progress={page0} turn={turn} hingeX={hingeX} top={pageTop} coverW={coverW} coverH={coverH} sc={sc} spread={spread} open={open} sheet={sheet} ruled={ruled} ink={colors.ink} />
          <FlutterPage
            progress={page1}
            turn={turn}
            hingeX={hingeX}
            top={pageTop}
            coverW={coverW}
            coverH={coverH}
            sc={sc}
            spread={spread}
            open={open}
            sheet={sheet}
            ruled={ruled}
            ink={colors.ink}
            back={
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, wordsStyle]}>
                {/* Written on the ruled lines, one line each, like the rest of the diary. */}
                {['a little distance,', 'a different light'].map((words, i) => (
                  <Text key={words} numberOfLines={1} adjustsFontSizeToFit style={[typography.hand, {
                    position: 'absolute', left: PAGE_MARGIN, right: PAGE_MARGIN, top: lineGap * (WORDS_LINE + i) - lineGap * 0.86,
                    fontSize: lineGap * 0.72, lineHeight: lineGap, color: colors.sepia, textAlign: 'center', paddingRight: 0,
                  }]}>{`${words} `}</Text>
                ))}
              </Animated.View>
            }
          />
          </>
          ) : null}

          {/* The cover, which comes round on the spine's edge and swings open. */}
          {sceneStage >= 1 ? (
          <Animated.View style={[coverHinge.box, coverStyle]}>
            <View style={coverHinge.face}>
              <AlbumStack year={flight.year} count={flight.count} width={flight.width} coverUri={null} age={flight.age} raster showLabel={false} coverOnly />
              <CharmLayer category={1} width={coverW} height={coverH} />
              {flight.charmMonths?.length ? <CoverCharms months={flight.charmMonths} width={coverW} height={coverH} /> : null}
              <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: coverW, height: coverH, borderRadius: radii.album, backgroundColor: colors.ink }, coverShade]} />
            </View>
          </Animated.View>
          ) : null}

          {/* The spine, as it left the shelf. */}
          <Animated.View style={[spineHinge.box, spineStyle]}>
            <View style={spineHinge.face}>
              <BookSpine year={flight.year} count={flight.count} age={flight.age} maxHeight={flight.spineMax} bookmark={flight.bookmark} diaryCharms={flight.diaryCharms} />
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.ink, borderRadius: radii.album }, spineShade]} />
            </View>
          </Animated.View>

          {sparkles.slice(0, sparks).map((s, i) => (
            <SparkleBit key={i} bit={s} cx={cx} cy={cy} burst={burst} />
          ))}
        </LiteShadows>
      </Animated.View>
      <SkipLayer onSkip={skip} releaseRef={releaseTouches} />
    </View>
  );
}

/**
 * Tap anywhere to skip the opening, until `releaseRef` is called (the dive): then it goes and touches pass to the page.
 * Its own state, so letting go re-renders only this, not the book mid-motion.
 */
function SkipLayer({ onSkip, releaseRef }: { onSkip: () => void; releaseRef: React.RefObject<(() => void) | null> }) {
  const [through, setThrough] = useState(false);
  useEffect(() => {
    releaseRef.current = () => setThrough(true);
    return () => { releaseRef.current = null; };
  }, [releaseRef]);
  if (through) return null;
  return <Pressable accessibilityRole="button" accessibilityLabel="Skip diary opening" onPress={onSkip} style={StyleSheet.absoluteFill} />;
}

/**
 * Where a face that turns on a hinge is drawn. Android turns a view in 3D around the view's centre and
 * only shifts it flat to honour `transformOrigin`, so under perspective a face turning on its edge
 * drifts off the hinge, each face by a different amount (the narrow spine and the wide cover came apart).
 * So every hinged face sits in a box twice its width whose centre IS the hinge: the faces stay joined.
 * `side` is which side of the hinge the face lies on; `hingeX` is the hinge's x on the page.
 */
function hinge(side: 'left' | 'right', hingeX: number, top: number, faceW: number, height: number, originY: number) {
  return {
    box: { position: 'absolute' as const, left: hingeX - faceW, top, width: faceW * 2, height, transformOrigin: [faceW, originY, 0] as [number, number, number] },
    face: { position: 'absolute' as const, left: side === 'right' ? faceW : 0, top: 0, width: faceW, height },
  };
}

/** One page turning over from the right to the left, its front and back, darkening as it turns. */
function FlutterPage({
  progress,
  turn,
  hingeX,
  top,
  coverW,
  coverH,
  sc,
  spread,
  open,
  sheet,
  ruled,
  ink,
  back,
}: {
  progress: SharedValue<number>;
  /** The book has turned round: the pages lie on the right, over the title page, until they turn. */
  turn: SharedValue<number>;
  hingeX: number;
  top: number;
  coverW: number;
  coverH: number;
  sc: number;
  spread: number;
  open: SharedValue<number>;
  sheet: object;
  ruled: ReactNode;
  ink: string;
  back?: ReactNode;
}) {
  const frontStyle = useAnimatedStyle(() => {
    const q = progress.get() * 180;
    if (turn.get() <= 0.96 || q >= 90) return { opacity: 0 };
    return {
      opacity: 1,
      transform: [{ translateX: open.get() * spread }, { perspective: PERSPECTIVE }, { rotateY: `${-q}deg` }, { scale: sc }],
    };
  });
  const backStyle = useAnimatedStyle(() => {
    const q = progress.get() * 180;
    if (q < 90) return { opacity: 0 };
    return {
      opacity: 1,
      transform: [{ translateX: open.get() * spread }, { perspective: PERSPECTIVE }, { rotateY: `${180 - q}deg` }, { scale: sc }],
    };
  });
  const frontShade = useAnimatedStyle(() => ({ opacity: Math.min(1, progress.get() * 2) * SHADE }));
  const backShade = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - progress.get()) * 2 * SHADE }));
  const front = hinge('right', hingeX, top, coverW, coverH, coverH / 2);
  const rear = hinge('left', hingeX, top, coverW, coverH, coverH / 2);
  return (
    <>
      <Animated.View style={[front.box, frontStyle]}>
        <View style={[front.face, sheet, { width: coverW - BOARD_OVERHANG, height: coverH - BOARD_OVERHANG * 2, top: BOARD_OVERHANG }]}>
          {ruled}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: ink }, frontShade]} />
        </View>
      </Animated.View>
      <Animated.View style={[rear.box, backStyle]}>
        {/* Lying open on the left, inside the board: the leather shows round it. */}
        <View style={[rear.face, sheet, { left: BOARD_OVERHANG, width: coverW - BOARD_OVERHANG, height: coverH - BOARD_OVERHANG * 2, top: BOARD_OVERHANG }]}>
          {ruled}
          {back}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: ink }, backShade]} />
        </View>
      </Animated.View>
    </>
  );
}

interface Bit {
  angle: number;
  distance: number;
  size: number;
  spin: number;
  color: string;
}

function SparkleBit({ bit, cx, cy, burst }: { bit: Bit; cx: number; cy: number; burst: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const b = burst.get();
    return {
      // Pops out, twinkles, then fades as it drifts on.
      opacity: b > 0.001 ? Math.sin(b * Math.PI) * 0.4 : 0,
      transform: [
        { translateX: Math.cos(bit.angle) * bit.distance * b },
        { translateY: Math.sin(bit.angle) * bit.distance * b - b * 20 },
        { rotate: `${bit.spin * b}deg` },
        { scale: Math.sin(Math.min(1, b * 1.6) * Math.PI * 0.5) },
      ],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: cx - bit.size / 2, top: cy - bit.size / 2 }, style]}>
      <View style={{ width: bit.size * 0.5, height: bit.size * 0.5, backgroundColor: bit.color, borderRadius: bit.size }} />
    </Animated.View>
  );
}
