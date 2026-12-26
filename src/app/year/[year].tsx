import type { Charm } from '../../lib/charmCollection';
import { usePhotoUsable } from '../../hooks/usePhotoUsable';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { router } from '../../lib/router';
import { memo, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { PageHeader, usePageContentStyle } from '../../components/Screen';
import { LiteShadows } from '../../components/ThemeProvider';
import { BuddySays } from '../../components/scrapbook/Buddy';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { Raster } from '../../components/scrapbook/Raster';
import { ScrapObject } from '../../components/scrapbook/ScrapObject';
import { photoExists, resolvePhotoUri, type Entry } from '../../data';
import { DiaryDock } from '../../components/DiaryDock';
import { PAPER_TABS_H } from '../../components/PaperTabs';
import { PageSearch, useSearchPillSpace } from '../../components/PageSearch';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Polaroid, polaroidHeight } from '../../components/scrapbook/Polaroid';
import { formatMonthDay, parseLocalDate } from '../../lib/dates';
import { PressableScale } from '../../components/PressableScale';
import { useToday } from '../../hooks/useData';
import { useShownYear } from '../../hooks/useLetters';
import { pageRoute } from '../../lib/loveLetters';
import { useAfterTransition } from '../../hooks/useAfterTransition';
import { useBookFlight } from '../../components/BookFlight';
import { useHideWhenCovered } from '../../components/Covered';
import { cardsScatterHaptic, setDownHaptic, stackUpHaptic } from '../../lib/haptics';
import { hashString, lookForEntry } from '../../lib/seeded';
import { useCharms } from '../../hooks/useCharms';
import { CharmArt } from '../../components/CharmArt';
import { groupByMonth, monthName, scatterLayout, tidyLayout, type Slot, PILE_NOTE_LINES } from '../../lib/yearSpread';
import { useTheme } from '../../theme';
import { OPEN_MEMORY } from '../../components/MemoryFlightCard';
import { EASE_OUT } from '../../components/transitions';

/** Height of a tidy cell relative to its width: fits a polaroid with its caption. */
const CELL_RATIO = 1.3;
/**
 * A note's height in the tidy rows, as a share of its width: a heading line plus up to PILE_NOTE_LINES of words (about
 * this many letters each). Fitted on the phone at the tidy size (1 line 0.26, 3 lines 0.41, 5 lines 0.67 of the width).
 */
const NOTE_BASE = 0.18;
const NOTE_LINE = 0.1;
const NOTE_LINE_CHARS = 28;

/** A page holding only a voice note: its heading and the cassette in its pouch. */
const VOICE_RATIO = 0.74;

/** How tall a memory really is, as a share of its width: a polaroid's print, or a page as long as its words. */
function heightRatio(entry: Entry, cardW: number, border: number, caption: number): number {
  if (entry.photoPath && photoExists(entry.photoPath)) return polaroidHeight(cardW * MINIATURE, border, caption) / (cardW * MINIATURE);
  const lines = Math.min(PILE_NOTE_LINES, entry.text.trim().split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / NOTE_LINE_CHARS)), 0));
  if (entry.voicePath) return VOICE_RATIO + (entry.text.trim() ? NOTE_LINE * lines : 0);
  return NOTE_BASE + NOTE_LINE * lines;
}
/** Prepare the finished drawings under the opening cover, with a bounded render window. */
const PREPARE_BATCH = 2;
const PREPARE_TICK_MS = 32;
/** Under the open book nothing moves, so the pages are built in bigger steps and the zoom doesn't wait for them. */
const PREPARE_BATCH_HIDDEN = 5;
const PREPARE_TICK_HIDDEN_MS = 4;
const WINDOW_STEP = 240;
const WINDOW_SCREENS = 0.5;
const MINIATURE = 1.7;
/**
 * The pile stacks up one memory at a time, bottom of the pile first: each gets its turn STACK_STEP_MS after the one under
 * it and takes FALL_MS to fall, turn and settle with a soft overshoot. One UI-thread clock (in ms) drives them all, so no
 * work happens in React while it plays (the cards are already built and painted under the cover).
 */
const STACK_STEP_MS = 26;
const FALL_MS = 270;
/** How far past "landed" the settle overshoots (0 = none). Soft: a paper dropping, not a ball. */
const SETTLE_OVERSHOOT = 0.32;
const SCATTER_DROP_PX = 100;
/** The room beside a pile's page, and how many share the page's width (`scatterLayout` then overlaps them). */
const PILE_GAP = 18;
/** The clock once the stack-up is over: far past every turn, so memories scrolled into view later are simply there. */
const LANDED = 1e9;
const EMPTY_ENTRIES: Entry[] = [];

/**
 * A year, opened: every entry thrown on the page in a loose pile. "Tidy up" slides each one into
 * place under its month; "Scatter" throws them back.
 */
export default function YearScreen() {
  const { year: yearParam } = useLocalSearchParams<{ year: string }>();
  const year = Number(yearParam);
  const today = useToday();
  const currentYear = parseLocalDate(today).year;
  const theme = useTheme();
  const { spacing, scrap, typography, motion, sizes } = theme;
  const palette = theme.year(year);
  const { width } = useWindowDimensions();
  const { data: loadedEntries, love } = useShownYear(year);
  const entries = loadedEntries ?? EMPTY_ENTRIES;
  const reduceMotion = useReducedMotion();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [tidy, setTidy] = useState(false);
  const [builtIndex, setBuiltIndex] = useState(false);
  const [closedMonths, setClosedMonths] = useState<ReadonlySet<number>>(() => new Set());
  const toggleMonth = (month: number) => {
    setClosedMonths((previous) => {
      const next = new Set(previous);
      if (!next.delete(month)) next.add(month);
      return next;
    });
  };
  const progress = useSharedValue(0);
  const monthFolds = useSharedValue<number[]>(Array.from({ length: 12 }, () => 0));
  useEffect(() => {
    const target = Array.from({ length: 12 }, (_, i) => Number(closedMonths.has(i + 1)));
    monthFolds.set(reduceMotion ? target : withTiming(target, { duration: 320, easing: EASE_OUT }));
  }, [closedMonths, monthFolds, reduceMotion]);
  // One UI-thread clock reveals already-drawn cards; React does no work during their entrance.
  const entrance = useSharedValue(0);
  const transitioned = useAfterTransition(motion.screenMs + 80);
  const { ready, flying } = useBookFlight();
  const coveredStyle = useHideWhenCovered();
  const arrived = transitioned && flying !== year;
  const [drawn, setDrawn] = useState(false);
  const [shown, setShown] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [windowTop, setWindowTop] = useState(0);
  const [pileTop, setPileTop] = useState(0);
  const [viewH, setViewH] = useState(0);
  // Where the pile starts in the scroll content: the foot of the title block (`pileTop` is measured inside
  // `LiteShadows`' own view, so it reads 0).
  const [titleFoot, setTitleFoot] = useState(0);
  const { height: screenH } = useWindowDimensions();

  const contentW = width - spacing.xl * 2;
  // Room for the month's keepsake beside its name.
  const headerH = Math.max(typography.month.lineHeight ?? 0, KEEPSAKE_H) + 36;
  const mountInset = 14;
  const indexGap = 12;
  const indexInnerWidth = contentW - mountInset * 2;
  // Tidied, the pages are big enough to read: two a row on a phone, three only where each still gets ~150 dp.
  const indexColumns = indexInnerWidth >= 3 * TIDY_MIN_W + 2 * indexGap ? 3 : 2;
  const indexWidth = (indexInnerWidth - (indexColumns - 1) * indexGap) / indexColumns;
  const itemW = (contentW - PILE_GAP * (scrap.scatterColumns - 1)) / scrap.scatterColumns;
  const cellH = itemW * CELL_RATIO;
  // Each memory is laid out (and its texture taken) at the larger of its pile and tidy sizes and only ever scaled
  // down, so tidied cards stay sharp instead of being a small texture blown up.
  const cardW = Math.max(itemW, indexWidth);
  const cardH = cardW * CELL_RATIO;
  // A polaroid's print is taller than its slot and hangs below it: keep that much room under the pile, so the last row
  // never runs into the footer (or under the search button).
  const pileOverhang = Math.max(0, polaroidHeight(cardW * MINIATURE, sizes.polaroidBorder, sizes.polaroidCaption) / MINIATURE - cardH)
    * Math.max(scrap.scatterScale * itemW / cardW, 1);

  const pillSpace = useSearchPillSpace();
  // The room under the title down to the search button: a short pile spreads to fill it (not a band of empty paper).
  const pileRoom = viewH && titleFoot ? Math.max(0, viewH - titleFoot - pillSpace - spacing.xl - pileOverhang) : 0;

  const { groups, items, scatterH, tidyH, headers, monthRows } = useMemo(() => {
    const months = groupByMonth(entries);
    const ratio = (e: Entry) => heightRatio(e, cardW, sizes.polaroidBorder, sizes.polaroidCaption);
    const tidied = tidyLayout(
      months.map(({ entries: pages }) => pages.map((entry) => entry.id)),
      {
        itemW: indexWidth, cellH: indexWidth * CELL_RATIO, columns: indexColumns, gap: indexGap, headerH,
        groupGap: MONTH_GAP, maxTilt: 0, heights: months.map(({ entries: pages }) => pages.map((e) => indexWidth * ratio(e))),
      },
    );
    const flat = months.flatMap((g) => g.entries);
    // The pile is in a shuffled (but stable) order, so months are mixed up until it is tidied.
    const shuffled = [...flat].sort((a, b) => hashString(a.id) - hashString(b.id));
    const scattered = scatterLayout(
      shuffled.map((e) => e.id),
      {
        width: contentW, itemW, itemH: cellH, columns: scrap.scatterColumns, scale: scrap.scatterScale,
        rowRatio: scrap.scatterRowRatio, maxTilt: scrap.scatterTilt, minHeight: pileRoom,
      },
    );
    const pileIndex = new Map(shuffled.map((e, i) => [e.id, i]));
    const monthRows = Array.from({ length: 12 }, () => 0);
    const monthBottoms = Array.from({ length: 12 }, () => 0);
    months.forEach(({ month }, i) => {
      const end = tidied.headers[i + 1] ?? tidied.height;
      monthRows[month - 1] = Math.max(0, end - (tidied.headers[i] ?? 0) - headerH - MONTH_GAP);
      monthBottoms[month - 1] = end - 16;
    });
    const fallback: Slot = { x: 0, y: 0, rotate: 0, scale: 1 };
    return {
      groups: months,
      monthRows,
      items: flat.map((entry, i) => {
        const z = pileIndex.get(entry.id) ?? 0;
        const thrown = scattered.slots[z] ?? fallback;
        // The pile's slot is for an itemW × cellH card: same centre, scaled down from the bigger card.
        const from = {
          ...thrown,
          scale: thrown.scale * itemW / cardW,
          x: thrown.x + (itemW - cardW) / 2,
          y: thrown.y + (cellH - cardH) / 2,
        };
        const indexed = tidied.slots[i] ?? fallback;
        const scale = indexWidth / cardW;
        const to = {
          ...indexed, scale,
          x: indexed.x + mountInset + (indexWidth - cardW) / 2,
          y: indexed.y + (scale - 1) * cardH / 2,
        };
        const month = parseLocalDate(entry.localDate).month;
        const printBottom = indexed.y + indexWidth * ratio(entry);
        const roomBelow = Math.max(0, (monthBottoms[month - 1] ?? 0) - printBottom);
        return { entry, z, from, to, month, roomBelow };
      }),
      scatterH: scattered.height,
      tidyH: tidied.height,
      headers: tidied.headers,
    };
  }, [entries, itemW, cellH, cardW, cardH, contentW, headerH, indexColumns, indexWidth, scrap, sizes, pileRoom]);

  // Each month's keepsake, as far as it got (this month's still building).
  const { items: awards } = useCharms();
  const keepsakes = groups.map((g) => awards.find((item) => item.year === year && item.month === g.month));

  const closedTargets = useMemo(() => Array.from({ length: 12 }, (_, i) => Number(closedMonths.has(i + 1))), [closedMonths]);
  const visibleItems = useMemo(() => {
    const top = windowTop - pileTop - screenH * WINDOW_SCREENS;
    const bottom = windowTop - pileTop + screenH * (1 + WINDOW_SCREENS);
    const near = (y: number) => y + cardH * 1.5 > top && y < bottom;
    return items.filter(({ from, to, month }) => near(from.y) || (builtIndex &&
      (near(to.y) || near(to.y - foldedAbove(monthRows, closedTargets, month)))));
  }, [items, windowTop, pileTop, screenH, cardH, builtIndex, monthRows, closedTargets]);

  // Each visible memory's turn in the stack-up: its place in the pile among those on screen (bottom first).
  const turnOf = useMemo(() => {
    const order = [...visibleItems].sort((a, b) => a.z - b.z);
    return new Map(order.map((it, i) => [it.entry.id, i]));
  }, [visibleItems]);
  const stackMs = Math.max(0, visibleItems.length - 1) * STACK_STEP_MS + FALL_MS;

  useEffect(() => {
    if (revealed || shown >= visibleItems.length || (flying !== year && !transitioned)) return;
    const hidden = flying === year;
    const timer = setTimeout(() => setShown((n) => Math.min(visibleItems.length, n + (hidden ? PREPARE_BATCH_HIDDEN : PREPARE_BATCH))), hidden ? PREPARE_TICK_HIDDEN_MS : PREPARE_TICK_MS);
    return () => clearTimeout(timer);
  }, [revealed, shown, visibleItems.length, flying, year, transitioned]);

  const title = useRef<ComponentRef<typeof View>>(null);
  // Hand over only once the finished visible cards have had a chance to lay out and paint.
  useEffect(() => {
    if (!drawn || loadedEntries === undefined || shown < visibleItems.length) return;
    let second = 0;
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => {
      // Where its title stands, so the year on the book's title page can travel to that very spot.
      if (title.current) title.current.measureInWindow((x: number, y: number) => ready(year, { x, y }));
      else ready(year);
    }); });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [drawn, loadedEntries, shown, visibleItems.length, ready, year]);

  useEffect(() => {
    if (!arrived || revealed || loadedEntries === undefined || shown < visibleItems.length) return;
    const frame = requestAnimationFrame(() => {
      setRevealed(true);
      // Every memory landing on the pile, in time: each lands STACK_STEP_MS after the one under it, ~80% into its fall.
      if (!reduceMotion && visibleItems.length > 0) {
        const n = visibleItems.length;
        setTimeout(() => stackUpHaptic(n, STACK_STEP_MS), FALL_MS * 0.8);
      }
      entrance.set(
        withTiming(stackMs, { duration: reduceMotion ? motion.imageFadeMs : stackMs, easing: Easing.linear }, (done) => {
          if (done) entrance.set(LANDED);
        }),
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [arrived, revealed, loadedEntries, shown, visibleItems.length, entrance, reduceMotion, motion.imageFadeMs, stackMs]);

  const spreadSize = useAnimatedStyle(() => {
    const phase = progress.get();
    if (phase === 0) return { height: scatterH };
    const indexHeight = tidyH - foldedAbove(monthRows, monthFolds.get());
    return { height: scatterH + (indexHeight - scatterH) * phase };
  });
  useEffect(() => {
    const target = tidy ? 1 : 0;
    progress.set(reduceMotion ? target : withTiming(target, { duration: 460, easing: EASE_OUT }));
  }, [tidy, progress, reduceMotion]);

  const toggle = () => {
    // (The bar's button gives the tap.)
    // The memories slide into their places (or are thrown back) and settle together at the end of the 460 ms move.
    if (!reduceMotion) setTimeout(tidy ? cardsScatterHaptic : setDownHaptic, 420);
    if (tidy && windowTop > scatterH - screenH * 0.6) scroll.current?.scrollTo({ y: 0, animated: !reduceMotion });
    entrance.set(LANDED);
    setBuiltIndex(true);
    setTidy((t) => !t);
  };
  const pageContent = usePageContentStyle({ gap: false, thumbBar: true });
  const insets = useSafeAreaInsets();

  return (
    <Animated.View style={[{ flex: 1 }, coveredStyle]} onLayout={() => setDrawn(true)}>
      {/* The volume's own leather: the cover, stained a little with the year's color. */}
      <PaperBackground variant="dots" desk wash={year < parseLocalDate(today).year ? palette.primary : undefined} waitForTexture />
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        onLayout={(e) => setViewH(e.nativeEvent.layout.height)}
        scrollEventThrottle={64}
        onScroll={(e) => {
          const step = Math.floor(e.nativeEvent.contentOffset.y / WINDOW_STEP) * WINDOW_STEP;
          setWindowTop((prev) => (prev === step ? prev : step));
        }}
        contentContainerStyle={pageContent}
      >
        <View ref={title} collapsable={false} style={{ marginBottom: spacing.xxl }} onLayout={(e) => setTitleFoot(e.nativeEvent.layout.y + e.nativeEvent.layout.height + spacing.xxl)}>
          <PageHeader
            title={String(year)}
            accent={palette.secondary}
            subtitle={entries.length > 0 ? `${entries.length} ${love ? (entries.length === 1 ? 'letter' : 'letters') : entries.length === 1 ? 'page' : 'pages'}` : undefined}
          />
        </View>

        {entries.length === 0 ? (
          <BuddySays mood="sleepy" accent={palette.primary} text={love ? 'No letters between you this year.' : 'You never wrote here.'} />
        ) : (
          <LiteShadows>
          <Animated.View style={[spreadSize, { marginBottom: pileOverhang }]} onLayout={(e) => setPileTop(e.nativeEvent.layout.y)}>
            {builtIndex && groups.map((group, i) => (headers[i + 1] ?? tidyH) > windowTop - pileTop - screenH && (headers[i] ?? 0) - foldedAbove(monthRows, closedTargets, group.month) < windowTop - pileTop + screenH * 2 ? (
              <MonthHeader
                key={group.month}
                month={group.month}
                keepsake={keepsakes[i]}
                closed={closedMonths.has(group.month)}
                onToggle={() => toggleMonth(group.month)}
                active={tidy}
                top={headers[i] ?? 0}
                monthRows={monthRows}
                monthFolds={monthFolds}
                progress={progress}
                count={group.entries.length}
                height={(headers[i + 1] ?? tidyH) - (headers[i] ?? 0) - 16}
              />
            ) : null)}
            {visibleItems.slice(0, revealed ? undefined : shown).map(({ entry, z, from, to, month, roomBelow }) => (
              <SpreadItem key={entry.id} entry={entry} z={z} from={from} to={to} month={month} roomBelow={roomBelow} monthRows={monthRows} monthFolds={monthFolds} hidden={tidy && closedMonths.has(month)} width={cardW} height={cardH}
                progress={progress} entrance={entrance} entranceIndex={turnOf.get(entry.id) ?? 0} reduced={reduceMotion} near />
            ))}
          </Animated.View>
          </LiteShadows>
        )}
        {/* Room for the search pill above the dock. */}
        {entries.length > 0 ? <View style={{ height: pillSpace }} /> : null}
      </ScrollView>
      {/* Back, at the foot where a thumb reaches it (Tidy up / Scatter is in the bar). */}
      {/* Inside a diary the page's own buttons replace the main bar: Back, and Tidy up / Scatter. */}
      <DiaryDock
        actions={[
          { key: 'back', icon: 'chevron-back', label: 'Back', onPress: () => router.back() },
          { key: 'calendar', icon: 'calendar-outline', label: 'Days', accessibilityLabel: 'Calendar', onPress: () => router.push({ pathname: '/calendar/[year]', params: { year } }) },
          // The year in review is told from everything you wrote, so Love view has none.
          ...(entries.length > 0 && year < currentYear && !love ? [{ key: 'review', icon: 'book-outline' as const, label: 'Review', onPress: () => router.push(`/review/${year}`) }] : []),
          ...(entries.length > 1
            ? [{ key: 'tidy', icon: tidy ? ('shuffle' as const) : ('albums-outline' as const), label: tidy ? 'Scatter' : 'Tidy up', tint: theme.colors.giltBright, active: tidy, onPress: toggle }]
            : []),
        ]}
      />
      {/* Search this year, right here over the diary: the pill sits just above the dock. */}
      {entries.length > 0 ? <PageSearch year={year} bottom={PAPER_TABS_H + insets.bottom + spacing.md} /> : null}
    </Animated.View>
  );
}

interface SpreadItemProps {
  entry: Entry;
  /** Stacking order in the pile. */
  z: number;
  from: Slot;
  to: Slot;
  width: number;
  height: number;
  progress: SharedValue<number>;
  near: boolean;
  month: number;
  monthRows: number[];
  monthFolds: SharedValue<number[]>;
  hidden: boolean;
  roomBelow: number;
  entrance: SharedValue<number>;
  entranceIndex: number;
  reduced: boolean;
}

const SpreadItem = memo(function SpreadItem({ entry, z, from, to, width, height, progress, entrance, entranceIndex, reduced, near, month, monthRows, monthFolds, hidden, roomBelow }: SpreadItemProps) {
  const { scrap, colors, radii, opacity, sizes } = useTheme();
  const look = useMemo(() => ({ ...lookForEntry(entry, scrap.maxTilt, scrap.maxOffset), tilt: 0 }), [entry, scrap.maxTilt, scrap.maxOffset]);
  const card = useRef<ComponentRef<typeof View>>(null);
  const photo = usePhotoUsable(entry.photoPath);
  const openMemory = () => {
    card.current?.measureInWindow((x, y, w, h) => {
      if (w <= 0 || h <= 0) return;
      const delay = reduced ? 0 : (entranceIndex % 5) * 0.018;
      const phase = progress.get();
      const p = Math.max(0, Math.min(1, (phase - delay) / (1 - delay)));
      const tilt = from.rotate + (to.rotate - from.rotate) * p;
      const scale = from.scale + (to.scale - from.scale) * p;
      const printWidth = width * MINIATURE;
      // Every memory grows out of its own card in the pile (and flies back to it): a polaroid's print is taller than
      // its slot, a note is its slot.
      const printHeight = entry.photoPath ? polaroidHeight(printWidth, sizes.polaroidBorder, sizes.polaroidCaption) / MINIATURE : height;
      const offset = (printHeight - height) * scale / 2;
      const angle = tilt * Math.PI / 180;
      router.navigate({ pathname: pageRoute(entry), params: {
        id: entry.id, cx: String(x + w / 2 - offset * Math.sin(angle)), cy: String(y + h / 2 + offset * Math.cos(angle)),
        sw: String(width * scale), pw: String(printWidth), tilt: String(tilt),
      } });
    });
  };
  const style = useAnimatedStyle(() => {
    const phase = Math.max(0, Math.min(1, progress.get()));
    const delay = reduced ? 0 : (entranceIndex % 5) * 0.018;
    const p = Math.max(0, Math.min(1, (phase - delay) / (1 - delay)));
    let indexY = to.y;
    let inPanel = 1;
    if (phase > 0) {
      const folds = monthFolds.get();
      const fold = folds[month - 1] ?? 0;
      indexY -= foldedAbove(monthRows, folds, month) + fold * 10;
      const panelLoss = fold * (monthRows[month - 1] ?? 0);
      // Reveal each row only once its own panel has room for it.
      const inside = Math.max(0, Math.min(1, 1 + (roomBelow - panelLoss) / 18));
      inPanel = 1 - (1 - inside * (1 - fold)) * phase;
    }
    const clock = entrance.get();
    // This memory's own fall: it starts on its turn and lasts FALL_MS.
    const t = Math.max(0, Math.min(1, (clock - entranceIndex * STACK_STEP_MS) / FALL_MS));
    const fade = Math.min(1, t * 5);
    // Falls fast, settles softly with a little overshoot (ease-out-back). At rest under the cover (clock 0) it is painted
    // at its final place, so its picture is ready before the fall.
    const u = t - 1;
    const settle = 1 + (SETTLE_OVERSHOOT + 1) * u * u * u + SETTLE_OVERSHOOT * u * u;
    const d = reduced || clock === 0 ? 1 : settle;
    return {
      // While this memory is open, its card is lifted out of the pile (the open one is the same card, grown): no twin
      // left behind. It is back the moment the flight home lands on its spot.
      opacity: OPEN_MEMORY.get() === entry.id ? 0 : (reduced ? Math.max(0.001, fade) : clock === 0 ? 0.001 : fade) * inPanel,
      transform: [
        { translateX: from.x + (to.x - from.x) * p },
        { translateY: from.y + (indexY - from.y) * p - (1 - d) * SCATTER_DROP_PX },
        { rotate: `${from.rotate + (to.rotate - from.rotate) * p + (1 - d) * 18}deg` },
        { scale: (from.scale + (to.scale - from.scale) * p) * (0.97 + Math.min(1, d) * 0.03) },
      ],
    };
  });
  return (
    <Animated.View ref={card} collapsable={false} pointerEvents={hidden ? 'none' : 'auto'} accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'} style={[styles.item, { width, height, zIndex: z }, style]}>
      {/* The picture is taken outside the miniature's scale-down, so it is the size you see (about 1 MB),
          not the 1.7× size the object is laid out at. Offscreen memories are unmounted by the render window. */}
      <Raster enabled={near}>
      <View style={{ width, height }}>
      <View style={[styles.miniature, { width: width * MINIATURE, transform: [{ scale: 1 / MINIATURE }] }]}>
        {/* A flat offset shape stands in for the blurred paper shadow, which is too costly for a whole pile. */}
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.shadowBase, opacity: opacity.pileShadow, borderRadius: radii.paper * 2, transform: [{ translateX: 4 }, { translateY: 6 }] },
          ]}
        />
        {photo.usable ? (
          <PressableScale onPress={openMemory} accessibilityRole="button" accessibilityLabel={`Open memory from ${formatMonthDay(entry.localDate)}`}>
            <Polaroid frontOnly width={width * MINIATURE} uri={resolvePhotoUri(entry.photoPath!)} tint={colors.sepia} words={entry.text} date={formatMonthDay(entry.localDate)} onFail={photo.fail} />
          </PressableScale>
        ) : (
          // No photo, or one that can't be read: the diary page (a voice memory shows its cassette).
          <ScrapObject entry={entry} look={look} raster={false} width={width * MINIATURE} numberOfLines={PILE_NOTE_LINES} inYear onPress={openMemory} photoUri={null} />
        )}
      </View>
      </View>
      </Raster>
    </Animated.View>
  );
});

interface MonthHeaderProps {
  month: number;
  keepsake: Charm | undefined;
  top: number;
  progress: SharedValue<number>;
  count: number;
  height: number;
  closed: boolean;
  onToggle: () => void;
  monthRows: number[];
  monthFolds: SharedValue<number[]>;
  /** Tidied (the heading shows): its charm diary opens Charms. */
  active: boolean;
}

/**
 * Month heading for the tidy view: the month in gilt italic over a tooled gold rule, and beside it the keepsake that
 * month built (its charm bracelet, as far as it got). Fades in as things settle.
 */
function MonthHeader({ month, keepsake: k, top, progress, active, count, height, closed, onToggle, monthRows, monthFolds }: MonthHeaderProps) {
  const { colors, typography, spacing, radii } = useTheme();
  const style = useAnimatedStyle(() => {
    const folds = monthFolds.get();
    return {
      height: height - (monthRows[month - 1] ?? 0) * (folds[month - 1] ?? 0),
      opacity: Math.max(0, (progress.get() - 0.24) / 0.76),
      transform: [{ translateY: -foldedAbove(monthRows, folds, month) - (1 - progress.get()) * spacing.sm }],
    };
  });
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${90 * (1 - (monthFolds.get()[month - 1] ?? 0))}deg` }] }));
  const rule = useAnimatedStyle(() => ({ opacity: 1 - (monthFolds.get()[month - 1] ?? 0) }));
  return (
    <Animated.View pointerEvents={active ? 'box-none' : 'none'} accessibilityElementsHidden={!active} importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      style={[styles.month, { top, height, padding: spacing.md, borderRadius: radii.card, backgroundColor: colors.panel }, style]}>
      <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: KEEPSAKE_H }}>
        <PressableScale accessibilityRole="button" accessibilityState={{ expanded: !closed }}
          accessibilityLabel={`${monthName(month)}, ${count} ${count === 1 ? 'page' : 'pages'}`} onPress={onToggle}
          style={{ flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Animated.View style={chevron}><Ionicons name="chevron-forward" size={16} color={colors.cardMuted} /></Animated.View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text numberOfLines={1} style={[typography.headline, { color: colors.cardInk }]}>{monthName(month)}</Text>
            <Text style={[typography.stamp, { color: colors.cardMuted, letterSpacing: 1.1 }]}>{count} {count === 1 ? 'PAGE' : 'PAGES'}</Text>
          </View>
        </PressableScale>
        {k ? (
          <PressableScale onPress={() => router.push('/keepsakes')} hitSlop={10} accessibilityRole="button"
            accessibilityLabel={`${monthName(month)} charm, ${k.progress} of ${k.goal} days`}>
            <Raster>
              <CharmArt item={k} size={KEEPSAKE_H - 4} still />
            </Raster>
          </PressableScale>
        ) : null}
      </View>
      <Animated.View pointerEvents="none" style={[{ height: StyleSheet.hairlineWidth, marginTop: spacing.sm, backgroundColor: colors.cardLine }, rule]} />
    </Animated.View>
  );
}

/** How tall a month's keepsake stands beside its name. */
const KEEPSAKE_H = 40;
const MONTH_GAP = 34;

/** Tidied cards never shrink below this (dp) when choosing two or three a row. */
const TIDY_MIN_W = 150;

/**
 * Height taken out by the folded months shown above `month` (1–12). Newest month comes first, so those are the later
 * months of the year; `month` 0 = every month (the whole drop). Indexed by month - 1, like `rows` and `folds`.
 */
function foldedAbove(rows: readonly number[], folds: readonly number[], month = 0): number {
  'worklet';
  let height = 0;
  for (let i = month; i < rows.length; i++) height += (rows[i] ?? 0) * (folds[i] ?? 0);
  return height;
}

const styles = StyleSheet.create({
  item: { position: 'absolute', left: 0, top: 0 },
  miniature: { position: 'absolute', left: 0, top: 0, transformOrigin: 'top left' },
  month: { position: 'absolute', left: 0, right: 0 },
});
