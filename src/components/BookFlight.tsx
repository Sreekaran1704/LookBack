import { shelfFit } from '../theme/fit';
import { CharmLayer } from './CharmArt';
import type { Charm } from '../lib/charmCollection';
import { router } from '../lib/router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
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
import { FLIGHT_COVER, OFF_SHELF } from './Covered';
import type { SpineLight } from '../lib/windowLight';
import { washedDesk } from './scrapbook/PaperBackground';
import { bookSettleHaptic, bookSlideHaptic, coverThudHaptic, pageFlickHaptic } from '../lib/haptics';
import { GOLD, GOLD_LIGHT } from '../theme/keepsake';
import { seededRng } from '../lib/seeded';
import { useTheme, withAlpha } from '../theme';
import { yearPalette } from '../theme/yearColors';
import { AlbumStack, type DiaryFrame } from './scrapbook/AlbumStack';
import { TURNED } from '../theme/light';
import { bookCorners, endpaper, spineCorner, volumeColor } from '../theme/volume';
import { BookSpine, PhotoBookmark } from './scrapbook/BookSpine';
import { CoverCharms } from './Keepsake';
import { LiteShadows } from './ThemeProvider';
import { Hardcover } from './scrapbook/Hardcover';
import { Texture } from './scrapbook/Texture';
import { EASE_OUT } from './transitions';
import { HAND_TAIL, usePageContentStyle } from './Screen';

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
  /** The case's own light on it as it is pulled out; it leaves that light behind on the way. */
  light?: SpineLight;
  /** Where the spine stands on the shelf (window coordinates). */
  frame: DiaryFrame;
}

interface BookFlightApi {
  /** Pulls a diary off the shelf and opens it into its year page. */
  fly: (flight: Flight) => void;
  /** The year whose diary is off the shelf (its spot shows a gap), or null. */
  flying: number | null;
  /** The year page calls this once it has drawn, so the page covering it can fade away. */
  ready: (year: number, title?: Spot) => void;
}
/** Where the year page's title stands on screen (its top left corner). */
interface Spot { x: number; y: number }

const BookFlightContext = createContext<BookFlightApi>({ fly: () => undefined, flying: null, ready: () => undefined });

export function useBookFlight(): BookFlightApi {
  return useContext(BookFlightContext);
}

/** Hosts the flying diary above every screen. Wrap the navigator with it. */
export function BookFlightProvider({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const [flight, setFlight] = useState<Flight | null>(null);
  const readyListenerRef = useRef<((year: number, title?: Spot) => void) | null>(null);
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
  const ready = useCallback((year: number, title?: Spot) => readyListenerRef.current?.(year, title), []);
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
const TWIN_GONE_MS = 40;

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
/** How dark a face is, turned `deg` about its upright hinge (0 = facing you). Read from a table made ahead (theme/light.ts), so nothing is worked out mid-turn. */
const TURN_DEG = TURNED.deg;
const TURN_DARK = TURNED.dark;
function shadeAt(deg: number): number {
  'worklet';
  return interpolate(deg, TURN_DEG, TURN_DARK, 'clamp');
}
/** How far through the turn the cover starts to open. */
const TURN_INTO_OPEN = 0.72;
/** How far into the zoom the year reaches its place in the page's title (before the book starts to fade). */
const YEAR_HOME = 0.55;
/** The zoom hands over to the year's page only once its own page all but fills the screen. */
const FADE_FROM = 0.82;
/** The year's middle on the title page (a share of its height). */
const YEAR_ON_PAGE = 0.4;
/** The title page's frame, in from the hinge and from the open edge (shares of the page), and half of what trails the year (of its type size). */
const FRAME_LEFT = 0.14;
const FRAME_RIGHT = 0.09;
const YEAR_TAIL = 0.2;
const PAGE_LINES = 7;
/** The words on the left page (ours, so printed) sit on these ruled lines (1-based), inside this margin. */
const WORDS_LINE = 3;
const PAGE_MARGIN = 8;
/** Both boards are one size and stand proud of the pages by the same all round, so left and right are level when it lies open. */
const BOARD_OVERHANG = 3;
/** How far the block of pages shows past the first one, at its open edge (in page edges). Never below: the pages would stand lower than the other side. */
const PAGES_OUT = 2.4;
const LEAVES = 13;
/** What lies on either side of the hinge meets it with square corners. */
const ON_RIGHT = { borderTopLeftRadius: 0, borderBottomLeftRadius: 0 } as const;
const ON_LEFT = { borderTopRightRadius: 0, borderBottomRightRadius: 0 } as const;
/** Years whose diary has flown open since Lettersplus started: opening one again is quicker (motion.bookFlightRevisit). */
const openedThisRun = new Set<number>();

/**
 * Opening a diary, as one solid book (2026-12-24, the user: well stitched). The hinge arrives in the middle of the screen and never moves again: spine, cover, pages and
 * zoom all happen about it. Nothing appears, stops or changes color between two steps; each starts while the one before is still easing out:
 * 1. it tips forward and slides up out of its row on the shelf, and the room softens to paper;
 * 2. it floats to the middle in a little arc, growing, its own shadow under it all the way, the window's light giving way to the room's;
 * 3. it turns like a real box, cover, pages and all on one hinge, each face darkening as it turns from the light;
 * 4. before the turn has died away the cover is already swinging open; it lies flat, showing its endpaper; two pages flutter
 *    over after it; the book settles into lamplight, a few specks of paper dust drifting free;
 * 5. meanwhile the year's page has been opened underneath, hidden by the paper, so its loading never
 *    shows; once it has drawn, the book zooms into its right-hand page until that page is the year's
 *    page: the paper takes on that page's color and the year on it travels to where that page's title stands. Its memories stack on after that (the year screen waits for us).
 */
function FlyingDiary({
  flight,
  readyListenerRef,
  onDone,
}: {
  flight: Flight;
  readyListenerRef: React.RefObject<((year: number, title?: Spot) => void) | null>;
  onDone: () => void;
}) {
  const theme = useTheme();
  const { colors, motion, sizes, typography } = theme;
  const { width: W, height: H } = useWindowDimensions();
  const [revisit] = useState(() => openedThisRun.has(flight.year));
  useEffect(() => {
    openedThisRun.add(flight.year);
  }, [flight.year]);
  const timing = useMemo(() => {
    return revisit ? { ...motion.bookFlight, ...motion.bookFlightRevisit } : motion.bookFlight;
  }, [revisit, motion.bookFlight, motion.bookFlightRevisit]);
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
  /** Where the year page's title stands (window coordinates); until it says, the usual place. */
  const pageStyle = usePageContentStyle({ gap: false, thumbBar: true });
  const homeX = useSharedValue(Number(pageStyle.paddingHorizontal ?? 0));
  const homeY = useSharedValue(Number(pageStyle.paddingTop ?? 0));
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
  const { board, leaf: leafR } = bookCorners(coverW);
  // A page: inside the boards, the leaves under it showing at its open edge.
  const pageW = coverW - BOARD_OVERHANG - edge * PAGES_OUT;
  const pageH = coverH - BOARD_OVERHANG * 2;
  const sc = (W * COVER_SHARE) / coverW;
  const coverWs = coverW * sc;
  const coverHs = coverH * sc;
  const cx = W / 2;
  const cy = H * TARGET_Y;
  // The hinge: the spine's right edge, the cover's left, the gutter of the open spread.
  // It stands in the middle of the screen from the moment the book gets there, so opening it needs no slide.
  const hingeX = cx;
  // The spine flies from the shelf so its right edge lands on the hinge, growing to the cover's height.
  // (Its body only: the room above it, where a photo peeks out, isn't the book, and made the spine shorter than the cover it joins.)
  const stick = shelfFit(flight.spineMax).stick;
  const spineH = frame.height - stick;
  const spineScale = coverHs / spineH;
  const fromX = frame.x + frame.width;
  const fromY = frame.y + stick + spineH / 2;
  const titleStyle = W < sizes.narrowWindow ? typography.titleNarrow : typography.title;
  const titleH = titleStyle.lineHeight ?? 0;
  // The middle of the title page's frame, and the room the year keeps after its last numeral (HAND_TAIL): what you see is centred, not its box.
  const yearNudge = (pageW * (FRAME_LEFT - FRAME_RIGHT)) / 2 + (titleStyle.fontSize ?? 0) * YEAR_TAIL;
  // Zooming into the right page until it fills the screen.
  const pageCx = cx + (pageW * sc) / 2;
  const zoom = Math.max(W / (pageW * sc), H / (pageH * sc)) * 1.08;
  // The right-hand page is a cream diary page; the dive cross-fades from it into the theme's page.
  const pageColor = colors.paper;
  const yearDesk = flight.age > 0 ? washedDesk(colors.desk, yearPalette(flight.year).primary, theme.dark) : colors.desk;
  const inside = endpaper(flight.year, theme.dark ? colors.desk : undefined, flight.age > 0 ? undefined : colors.gilt);
  const material = volumeColor(flight.year, flight.age, theme.diary.cover);
  const lineGap = pageH / (PAGE_LINES + 1);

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
    const turnAt = travelAt + m.travelMs * 0.6;
    turn.set(withDelay(turnAt, withTiming(1, { duration: m.turnMs, easing: Easing.inOut(Easing.cubic) })));
    // The cover starts to lift while the turn is still easing out: one swing, never a stop.
    const openAt = turnAt + m.turnMs * TURN_INTO_OPEN;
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
    readyListenerRef.current = (year, title) => {
      if (year !== flight.year) return;
      if (title) { homeX.set(title.x); homeY.set(title.y); }
      pageDrawn = true;
      maybeDive();
    };
    // Spread out so no single frame builds much; each stage is in place well before it shows.
    // The cover is built just after the spine (not in the same frame), while the book has barely started to move.
    // Its twin on the shelf goes while this one still stands exactly over it, so no frame shows two books.
    at(LIFT_AT_MS - TWIN_GONE_MS, () => OFF_SHELF.set(flight.year));
    at(COVER_AT_MS, () => setStage(1));
    at(travelAt + m.travelMs * 0.14, () => setStage(2));
    // The inside of the cover on a frame of its own, so the page block and it are never first drawn together.
    at(travelAt + m.travelMs * 0.32, () => setStage(2.5));
    at(travelAt + m.travelMs * 0.5, () => setStage(3));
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
    // (From the last page's final, all but still, stretch: the open book is a glance, not a wait.)
    at(openedAt - m.settleMs - m.pageMs * 0.3, enter);
    at(openedAt, () => {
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
  }, [enter, dive, onDone, pull, travel, turn, open, page0, page1, burst, timing, thud, startDive, readyListenerRef, flight.year, homeX, homeY]);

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
    return Math.min(1, Math.max(0, (d - FADE_FROM) / (1 - FADE_FROM)));
  };
  const backdropOpacity = (p: number, t: number, d: number) => {
    'worklet';
    return Math.min(1, p * 0.4 + t * 0.6) * (1 - fadeOut(d));
  };
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdropOpacity(pull.get(), travel.get(), dive.get()) }));
  // While the backdrop hides everything, the bar's pages under it stop being drawn (on the UI thread, no re-render).
  useAnimatedReaction(() => backdropOpacity(pull.get(), travel.get(), dive.get()), (cover) => FLIGHT_COVER.set(cover >= 0.999 ? 1 : 0));
  useEffect(() => () => { FLIGHT_COVER.set(0); OFF_SHELF.set(0); }, []);

  /** How far the cover has come round: 90 = edge-on beside the spine, 0 = facing you, -180 = lying open on the left. */
  // (These helpers are handed their values: Reanimated only follows the ones a style reads itself, and a cover that read
  // `open` in here froze half open once the turn was over.)
  const coverAngle = (turned: number, opened: number) => {
    'worklet';
    return (1 - turned) * 90 - opened * 180;
  };
  /** The hinge's offset from where it ends up, the book's lean, and its scale relative to the end (all from the flight). */
  const flightOf = (p: number, travelled: number) => {
    'worklet';
    const t = Math.min(1, travelled);
    const arc = Math.sin(t * Math.PI);
    return {
      x: (fromX - hingeX) * (1 - t),
      y: (fromY - cy) * (1 - t) - p * 26 * (1 - t) - arc * ARC_PX,
      lean: -arc * 5 + p * (1 - t) * -4,
      grow: (1 + p * 0.06 * (1 - t)) * (1 + (spineScale - 1) * t),
    };
  };

  // The whole book floats, leans and grows as one thing; its parts only turn on the hinge. Leaning each part by itself opened a wedge between spine and cover
  // (Android works out a lean and a turn together a little differently for each).
  const bookStyle = useAnimatedStyle(() => {
    const f = flightOf(pull.get(), travel.get());
    return { transform: [{ translateX: f.x }, { translateY: f.y }, { rotateZ: `${f.lean}deg` }, { scale: f.grow / spineScale }] };
  });
  // The spine: its right edge is the hinge; it turns away as the cover comes round.
  const spineStyle = useAnimatedStyle(() => {
    const r = turn.get();
    if (r >= 0.999) return { opacity: 0 };
    return {
      opacity: 1,
      transform: [
        { perspective: PERSPECTIVE },
        { rotateY: `${-r * 90}deg` },
        { scale: spineScale },
      ],
    };
  });
  // One photo: it leaves the spine's head as the same one comes round among the pages.
  const peekStyle = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - turn.get() * 9) }));
  const joinStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, travel.get() * 2) }));
  const spineShade = useAnimatedStyle(() => ({ opacity: shadeAt(-turn.get() * 90) }));

  // The cover: comes round on the same edge, then swings open over the top and lies flat on the left.
  const coverStyle = useAnimatedStyle(() => {
    const angle = coverAngle(turn.get(), open.get());
    if (turn.get() <= 0.001 || angle <= -90) return { opacity: 0 };
    return {
      opacity: 1,
      transform: [
        { perspective: PERSPECTIVE },
        { rotateY: `${angle}deg` },
        { scale: sc },
      ],
    };
  });
  const blockShade = useAnimatedStyle(() => ({ opacity: shadeAt((1 - turn.get()) * 90) }));
  const coverShade = useAnimatedStyle(() => ({ opacity: shadeAt(coverAngle(turn.get(), open.get())) }));
  // The inside of the cover, seen once it has gone over the top.
  const insideStyle = useAnimatedStyle(() => {
    const angle = coverAngle(turn.get(), open.get());
    if (angle > -90) return { opacity: 0 };
    return {
      opacity: 1,
      transform: [{ perspective: PERSPECTIVE }, { rotateY: `${180 + angle}deg` }, { scale: sc }],
    };
  });
  const insideShade = useAnimatedStyle(() => ({ opacity: shadeAt(180 + coverAngle(turn.get(), open.get())) }));
  // The pages under the cover come round with it on the same hinge: it is one book.
  const blockStyle = useAnimatedStyle(() => {
    const r = turn.get();
    if (r <= 0.001) return { opacity: 0 };
    return {
      opacity: 1,
      transform: [{ perspective: PERSPECTIVE }, { rotateY: `${(1 - r) * 90}deg` }, { scale: sc }],
    };
  });
  // As the book becomes the page its paper takes on that page's own color, before the one hands over to the other.
  const paperStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, dive.get() / YEAR_HOME) }));
  // The year on the title page travels to the year page's title: the same word all the way.
  const yearOnPage = useAnimatedStyle(() => ({ opacity: dive.get() > 0 ? 0 : 1 }));
  const yearW = useSharedValue(0);
  const yearStyle = useAnimatedStyle(() => {
    const d = dive.get();
    if (d <= 0) return { opacity: 0 };
    const e = 1 - (1 - Math.min(1, d / YEAR_HOME)) ** 3;
    return {
      opacity: 1,
      color: interpolateColor(e, [0, 1], [colors.ink, colors.giltBright]),
      transform: [
        { translateX: homeX.get() * e + (pageCx + yearNudge * sc - yearW.get() / 2) * (1 - e) },
        { translateY: homeY.get() * e + (cy + (YEAR_ON_PAGE - 0.5) * pageH * sc - titleH / 2) * (1 - e) },
        { scale: sc + (1 - sc) * e },
      ],
    };
  });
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
  // The book's own shadow: under it all the way from the shelf, as wide as what stands over it (the spine, the cover, the open spread).
  const shadowW = coverWs * 1.3;
  const spineWs = frame.width * spineScale;
  const shadowStyle = useAnimatedStyle(() => {
    const [r, o, f] = [turn.get(), open.get(), flightOf(pull.get(), travel.get())];
    const size = f.grow / spineScale;
    const closed = (r * coverWs - (1 - r) * spineWs) / 2;
    const wide = (spineWs + (coverWs - spineWs) * r) / coverWs;
    return {
      opacity: Math.min(1, travel.get() * 1.6) * 0.55,
      transform: [{ translateX: f.x + closed * (1 - o) * size }, { translateY: f.y + (coverHs / 2) * (size - 1) }, { scaleX: (wide + (2 - wide) * o) * size }, { scaleY: size }],
    };
  });
  // The window's light on the spine stays behind with the shelf.
  const windowLight = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, travel.get() * 1.25) }));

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
    <Svg pointerEvents="none" width={pageW} height={pageH} style={StyleSheet.absoluteFill}>
      <Path d={Array.from({ length: PAGE_LINES }, (_, i) => {
        const y = (pageH / (PAGE_LINES + 1)) * (i + 1);
        return `M ${PAGE_MARGIN} ${y} H ${pageW - PAGE_MARGIN}`;
      }).join(' ')} stroke={colors.ruleLine} strokeWidth={0.8} />
    </Svg>
  ), [pageW, pageH, colors.ruleLine]);
  const leaves = useMemo(() => {
    const x = edge * PAGES_OUT;
    // A leaf's outline at depth k: along the head, round the corner, down the open edge and back along the foot.
    const r = leafR;
    const leaf = (k: number) => `M ${pageW - r * 0.6} 0 H ${pageW + x * k - r} Q ${pageW + x * k} 0 ${pageW + x * k} ${r} V ${pageH - r} Q ${pageW + x * k} ${pageH} ${pageW + x * k - r} ${pageH} H ${pageW - r * 0.6}`;
    const at = Array.from({ length: LEAVES }, (_, i) => (i + 1) / LEAVES);
    return {
      block: `M 0 0 H ${pageW + x - r} Q ${pageW + x} 0 ${pageW + x} ${r} V ${pageH - r} Q ${pageW + x} ${pageH} ${pageW + x - r} ${pageH} H 0 Z`,
      fine: at.map(leaf).join(' '),
      deep: at.filter((_, i) => i % 5 === 2).map(leaf).join(' '),
    };
  }, [pageW, pageH, edge, leafR]);
  // The spine's right edge and the cover's left edge are the same hinge (see `hinge`).
  // Laid out on the book's own hinge, never shifted there: Android turns a shift and a 3D turn in one transform into a slant (the wedge beside the cover).
  const spineHinge = hinge('left', frame.x + frame.width + hingeX - fromX, frame.y + cy - fromY, frame.width, frame.height, stick + spineH / 2);
  const coverHinge = hinge('right', hingeX, pageTop, flight.width, sizes.albumHeight, coverH / 2);
  const insideHinge = hinge('left', hingeX, pageTop, coverW, coverH, coverH / 2);
  const sheet = { width: pageW, height: pageH, borderRadius: leafR, backgroundColor: colors.paperWhite, borderWidth: 0.6, borderColor: withAlpha(colors.sepia, 0.2), overflow: 'hidden' as const };

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.desk }, backdropStyle]} />

      {/* Fades as one picture (offscreen), or the pages' edges would show through the page as it goes. */}
      <Animated.View pointerEvents="none" needsOffscreenAlphaCompositing style={[StyleSheet.absoluteFill, { transformOrigin: [pageCx, cy, 0] }, sceneStyle]}>
        {/* Warm glow: a native radial gradient (GPU; as an SVG this size it cost 22 ms to paint), only scaled and faded. */}
        {/* Only by lamplight: on a day page it showed as rings. */}
        {sceneStage >= 2 && theme.dark ? (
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
            { backgroundImage: `radial-gradient(closest-side, ${withAlpha(INK_BLACK, 0.32)} 0%, ${withAlpha(INK_BLACK, 0)} 100%)` },
            shadowStyle,
          ]}
        />

        {/* Everything that moves is drawn without blurred shadows, so each frame stays cheap. */}
        <LiteShadows>
          <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: [hingeX, cy, 0] }, bookStyle]}>
          {/* The pages under the cover: edges peeking out, and the first page (the year page in small). */}
          {sceneStage >= 2 ? (
          <Animated.View style={[coverHinge.box, blockStyle]}>
            <View style={coverHinge.face}>
            {/* What it holds, poking out from under the cover: photos, a tape, letters, notes. It is a collection, not a notebook.
                (Not a GPU texture: inside a turning 3D hinge Android can fall back to a software layer, a frame over a second long.) */}
            {flight.bookmark ? (
              <View style={{ position: 'absolute', top: -11, right: flight.width * 0.19, transform: [{ rotate: '5deg' }] }}>
                <PhotoBookmark uri={flight.bookmark} width={shelfFit(flight.spineMax).photo} />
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
            {/* The back board: the same size as the front one. */}
            <View style={{ position: 'absolute', left: 0, top: 0, width: coverW, height: coverH,
              borderTopRightRadius: board, borderBottomRightRadius: board, backgroundColor: material, overflow: 'hidden' }}>
            </View>
            {/* The block of pages, seen at its open edge: hundreds of leaves, not quite even, stained in the year's color. */}
            <Svg width={pageW + edge * PAGES_OUT} height={pageH} style={{ position: 'absolute', left: 0, top: BOARD_OVERHANG }}>
              <Path d={leaves.block} fill={inside} />
              <Path d={leaves.fine} stroke={colors.sepia} strokeOpacity={0.28} strokeWidth={0.35} fill="none" />
              <Path d={leaves.deep} stroke={colors.sepia} strokeOpacity={0.5} strokeWidth={0.5} fill="none" />
            </Svg>
            <View style={[sheet, ON_RIGHT, { position: 'absolute', left: 0, top: BOARD_OVERHANG, backgroundColor: pageColor, alignItems: 'center', justifyContent: 'center' }]}>
              <Texture kind="paper" opacity={0.4} />
              <Animated.View style={[StyleSheet.absoluteFill, wordsStyle]}>
                {/* The title page: the label's own double rule, the year, whose it is and how full, from the middle. */}
                <View style={{ position: 'absolute', left: pageW * FRAME_LEFT, right: pageW * FRAME_RIGHT, top: pageH * 0.08, bottom: pageH * 0.08, borderWidth: 0.8, borderColor: withAlpha(colors.sepia, 0.6), padding: 2 }}>
                  <View style={{ flex: 1, borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(colors.sepia, 0.5), alignItems: 'center', paddingTop: pageH * (YEAR_ON_PAGE - 0.08) + titleH * 0.55 }}>
                    {name ? <Text numberOfLines={1} allowFontScaling={false} style={[typography.handSmall, { color: colors.ink, textAlign: 'center', alignSelf: 'stretch' }]}>{`${name} `}</Text> : null}
                    <Text allowFontScaling={false} style={[typography.stamp, { color: colors.inkMuted, textAlign: 'center', alignSelf: 'stretch', paddingRight: 0 }]}>{`${flight.count} ${flight.count === 1 ? 'page' : 'pages'}`}</Text>
                  </View>
                </View>
              </Animated.View>
              <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: pageH * YEAR_ON_PAGE - titleH / 2, transform: [{ translateX: yearNudge }] }, yearOnPage]}>
                <Text numberOfLines={1} allowFontScaling={false} style={[titleStyle, { color: colors.ink, textAlign: 'center' }]}>{`${flight.year}${HAND_TAIL}`}</Text>
              </Animated.View>
              {/* The gutter: pages curve down into the spine. */}
              <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: coverW * 0.1, backgroundColor: colors.sepia, opacity: 0.08 }} />
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: yearDesk }, paperStyle]} />
            </View>
            <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: coverW, height: coverH, borderTopRightRadius: board, borderBottomRightRadius: board, backgroundColor: INK_BLACK }, blockShade]} />
            </View>
          </Animated.View>
          ) : null}

          {/* The inside of the cover, lying open on the left: the same board with a plain endpaper on it. */}
          {sceneStage >= 2.5 ? (
          <Animated.View style={[insideHinge.box, insideStyle]}>
            <View style={[insideHinge.face, ON_LEFT, { borderTopLeftRadius: board, borderBottomLeftRadius: board, overflow: 'hidden', backgroundColor: material }]}>
              <Hardcover face="cover" width={coverW} height={coverH} color={material} inside />
              {/* Its endpaper, in the year's color, pasted right into the hinge: as tall as the pages across from it. */}
              <View style={{ position: 'absolute', right: 0, top: BOARD_OVERHANG, width: coverW - BOARD_OVERHANG, height: pageH, borderTopLeftRadius: leafR, borderBottomLeftRadius: leafR, alignItems: 'center', justifyContent: 'center',
                backgroundColor: inside }}>
                <Texture kind="paper" opacity={0.4} />
                {/* Whose diary this is, printed straight on the endpaper. */}
                <Text style={[typography.stamp, { color: colors.ink, fontSize: 7, letterSpacing: 1.6, textAlign: 'center', alignSelf: 'stretch' }]}>BELONGS TO</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[typography.handSmall, { color: colors.ink, textAlign: 'center', alignSelf: 'stretch' }]}>{`${name || 'you'} `}</Text>
              </View>
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.ink }, insideShade]} />
            </View>
          </Animated.View>
          ) : null}

          {/* Two pages flutter over after the cover. */}
          {sceneStage >= 3 ? (
          <>
          <FlutterPage progress={page0} turn={turn} hingeX={hingeX} top={pageTop} coverW={coverW} coverH={coverH} pageW={pageW} sc={sc} sheet={sheet} ruled={ruled} ink={colors.ink} />
          <FlutterPage
            progress={page1}
            turn={turn}
            hingeX={hingeX}
            top={pageTop}
            coverW={coverW}
            coverH={coverH}
            pageW={pageW}
            sc={sc}
            sheet={sheet}
            ruled={ruled}
            ink={colors.ink}
            back={
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, wordsStyle]}>
                {/* Written on the ruled lines, one line each, like the rest of the diary. */}
                {['a little distance,', 'a different light'].map((words, i) => (
                  <Text key={words} numberOfLines={1} adjustsFontSizeToFit style={[typography.printItalic, {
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
              <AlbumStack year={flight.year} count={flight.count} width={flight.width} coverUri={null} age={flight.age} raster showLabel={false} coverOnly joined />
              <CharmLayer category={1} width={coverW} height={coverH} />
              {flight.charmMonths?.length ? <CoverCharms months={flight.charmMonths} width={coverW} height={coverH} /> : null}
              <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: coverW, height: coverH, borderTopRightRadius: board, borderBottomRightRadius: board, backgroundColor: INK_BLACK }, coverShade]} />
            </View>
          </Animated.View>
          ) : null}

          {/* The spine, as it left the shelf. */}
          <Animated.View style={[spineHinge.box, spineStyle]}>
            <View style={spineHinge.face}>
              {/* Off the shelf its rounded back squares up where the cover joins it, so no notch opens at the hinge. */}
              <Animated.View style={[{ position: 'absolute', right: 0, top: stick, width: spineCorner(frame.width), height: spineH, backgroundColor: material }, joinStyle]} />
              <BookSpine year={flight.year} count={flight.count} age={flight.age} maxHeight={flight.spineMax} bookmark={flight.bookmark} peekStyle={peekStyle} diaryCharms={flight.diaryCharms} />
              {flight.light ? (
                <Animated.View style={[StyleSheet.absoluteFill, windowLight]}>
                  <BookSpine year={flight.year} count={flight.count} age={flight.age} maxHeight={flight.spineMax} bookmark={flight.bookmark} peekStyle={peekStyle} diaryCharms={flight.diaryCharms} light={flight.light} />
                </Animated.View>
              ) : null}
              <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: stick, height: spineH, backgroundColor: colors.ink, borderTopLeftRadius: spineCorner(frame.width), borderBottomLeftRadius: spineCorner(frame.width) }, spineShade]} />
            </View>
          </Animated.View>

          </Animated.View>
          {sparkles.slice(0, sparks).map((s, i) => (
            <SparkleBit key={i} bit={s} cx={cx} cy={cy} burst={burst} />
          ))}
        </LiteShadows>
      </Animated.View>
      {/* The year, on its way from the title page to the title. */}
      <Animated.Text allowFontScaling={false} numberOfLines={1} onLayout={(e) => yearW.set(e.nativeEvent.layout.width)}
        style={[titleStyle, { position: 'absolute', left: 0, top: 0 }, yearStyle]}>{`${flight.year}${HAND_TAIL}`}</Animated.Text>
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
  // The same up and down: with its middle anywhere but on the hinge's, a face leans as it turns and a wedge opens between it and the next one.
  const half = Math.max(originY, height - originY);
  return {
    box: { position: 'absolute' as const, left: hingeX - faceW, top: top + originY - half, width: faceW * 2, height: half * 2, transformOrigin: [faceW, half, 0] as [number, number, number] },
    face: { position: 'absolute' as const, left: side === 'right' ? faceW : 0, top: half - originY, width: faceW, height },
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
  pageW,
  sc,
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
  pageW: number;
  sc: number;
  sheet: object;
  ruled: ReactNode;
  ink: string;
  back?: ReactNode;
}) {
  const frontStyle = useAnimatedStyle(() => {
    const q = progress.get() * 180;
    const r = turn.get();
    if (r <= 0.001 || q >= 90) return { opacity: 0 };
    return {
      opacity: 1,
      // Coming round with the book, then turning.
      transform: [{ perspective: PERSPECTIVE }, { rotateY: `${(1 - r) * 90 - q}deg` }, { scale: sc }],
    };
  });
  const backStyle = useAnimatedStyle(() => {
    const q = progress.get() * 180;
    if (q < 90) return { opacity: 0 };
    return {
      opacity: 1,
      transform: [{ perspective: PERSPECTIVE }, { rotateY: `${180 - q}deg` }, { scale: sc }],
    };
  });
  const frontShade = useAnimatedStyle(() => ({ opacity: shadeAt((1 - turn.get()) * 90 - progress.get() * 180) }));
  const backShade = useAnimatedStyle(() => ({ opacity: shadeAt((1 - progress.get()) * 180) }));
  const front = hinge('right', hingeX, top, coverW, coverH, coverH / 2);
  const rear = hinge('left', hingeX, top, coverW, coverH, coverH / 2);
  return (
    <>
      <Animated.View style={[front.box, frontStyle]}>
        <View style={[front.face, sheet, ON_RIGHT, { width: pageW, height: coverH - BOARD_OVERHANG * 2, top: BOARD_OVERHANG }]}>
          {ruled}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: ink }, frontShade]} />
        </View>
      </Animated.View>
      <Animated.View style={[rear.box, backStyle]}>
        {/* Lying open on the left, inside the board: the leather shows round it. */}
        <View style={[rear.face, sheet, ON_LEFT, { left: coverW - pageW, width: pageW, height: coverH - BOARD_OVERHANG * 2, top: BOARD_OVERHANG }]}>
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
