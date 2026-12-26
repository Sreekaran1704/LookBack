import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { PixelRatio, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { selectHaptic } from '../lib/haptics';
import { useAfterTransition } from '../hooks/useAfterTransition';
import { coversHair, encodePortrait, offeredOptions, PORTRAIT_COLOR_OF, PORTRAIT_OPTIONS, PORTRAIT_SECTIONS, PORTRAIT_TABS, type Portrait, type PortraitPart, type PortraitZoom } from '../lib/portrait';
import { radii as radius, useTheme, withAlpha } from '../theme';
import { PressableScale } from './PressableScale';
import { PORTRAIT_SWATCHES } from './scrapbook/FilmPortrait';
import { cachedPortraitPartUri, portraitPartUri } from './scrapbook/portraitImage';
import Animated, { FadeIn, FadeInLeft, FadeInRight, useReducedMotion } from 'react-native-reanimated';
import { EASE_OUT } from './transitions';

/** A picture wants to be about this wide; the row is then shared out evenly, so nothing is cut at the edge. */
const TILE_ABOUT = 78;

/**
 * The option pictures are whole portraits. Drawn as live SVG they cost ~40 ms each on the screen's thread (a tab shows
 * ~30: the page froze for over a second on opening and on every tap). Now each is painted once by Skia into a small
 * image (`portraitImage.ts`, a few ms, off the screen's thread) and shown as a plain picture. They are painted in
 * turns, a few per frame (`FRAME_BUDGET_MS`), nearest your choice first, each keeping its last look until its turn.
 */
const FRAME_BUDGET_MS = 6;
/** The choices sliding in from the side you moved to. */
const SLIDE_MS = 220;
type Job = { prio: number; run: () => void };
const jobs = new Set<Job>();
let pumping = false;
function pump() {
  let next: Job | undefined;
  for (const job of jobs) if (!next || job.prio < next.prio) next = job;
  if (!next) {
    pumping = false;
    return;
  }
  const start = performance.now();
  while (next) {
    jobs.delete(next);
    next.run();
    if (performance.now() - start > FRAME_BUDGET_MS) break;
    next = undefined;
    for (const job of jobs) if (!next || job.prio < next.prio) next = job;
  }
  requestAnimationFrame(pump);
}
function schedule(job: Job): () => void {
  jobs.add(job);
  if (!pumping) {
    pumping = true;
    requestAnimationFrame(pump);
  }
  return () => {
    jobs.delete(job);
  };
}

const Tile = memo(function Tile({ portrait, zoom, prio, ready, size }: { portrait: Portrait; zoom: PortraitZoom; prio: number; ready: boolean; size: number }) {
  const px = Math.round(size * PixelRatio.get());
  const code = encodePortrait(portrait);
  // Already painted (a tab seen before, an undo): shown at once.
  const [shown, setShown] = useState(() => ({ code, uri: cachedPortraitPartUri(portrait, zoom, px) ?? null }));
  // Painted before (a tab seen before, an undo, a choice changed back): no wait.
  const cached = shown.code === code ? undefined : cachedPortraitPartUri(portrait, zoom, px);
  const view = cached ? { code, uri: cached } : shown;
  const stale = view.code !== code || !view.uri;
  useEffect(() => {
    if (!ready || !stale) return;
    return schedule({ prio, run: () => setShown({ code, uri: portraitPartUri(portrait, zoom, px) }) });
    // Only when the picture really changes (`code`); the object itself is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, stale, zoom, ready, prio, px]);
  // Nothing until the page has slid in, even if painted before: the slide's first frame stays light.
  return view.uri && ready ? <Image source={{ uri: view.uri }} style={{ width: size, height: size }} transition={140} cachePolicy="memory" /> : null;
}, (a, b) => a.zoom === b.zoom && a.prio === b.prio && a.ready === b.ready && a.size === b.size && encodePortrait(a.portrait) === encodePortrait(b.portrait));

const section = (part: PortraitPart) => PORTRAIT_SECTIONS.find((s) => s.part === part)!;
const said = (option: string) => option.charAt(0).toUpperCase() + option.slice(1);

/**
 * The character maker's choices, one part at a time: five areas along the top, that area's parts under them, then the part's colours
 * and every option as a picture of your own character wearing it. Nothing waits off the side but colours.
 * The areas and parts are told apart by ink, never the accent: the accent is for the option you're wearing.
 * First run scrolls the whole step; on the page itself (`pinned`) only the pictures scroll.
 */
export function PortraitChoices({ value, onChange, pinned = false }: {
  value: Portrait; onChange: (next: Portrait) => void; pinned?: boolean;
}) {
  const { colors, spacing, typography, motion } = useTheme();
  const reduce = useReducedMotion();
  const [area, setArea] = useState(0);
  // Each area remembers the part you were on.
  const [on, setOn] = useState<readonly number[]>(() => PORTRAIT_TABS.map(() => 0));
  // Which way the choices came from.
  const [way, setWay] = useState(1);
  // The pictures start once the page has slid in, so the slide itself stays smooth.
  const ready = useAfterTransition(motion.screenFallbackMs);
  const parts = PORTRAIT_TABS[area]!.parts;
  const at = on[area]!;
  const part = parts[at]!;
  const color = PORTRAIT_COLOR_OF[part];
  const enter = reduce ? FadeIn.duration(140) : (way > 0 ? FadeInRight : FadeInLeft).duration(SLIDE_MS).easing(EASE_OUT);
  const openArea = (i: number) => {
    if (i === area) return;
    selectHaptic();
    setWay(i - area);
    setArea(i);
  };
  const openPart = (i: number) => {
    if (i === at) return;
    selectHaptic();
    setWay(i - at);
    setOn(on.map((was, k) => (k === area ? i : was)));
  };
  const wear = (which: PortraitPart, i: number) => {
    if (i === value[which]) return;
    selectHaptic();
    onChange({ ...value, [which]: i });
  };
  const ink = colors.cardInk;
  return (
    <View style={pinned ? { flex: 1 } : undefined}>
      <View accessibilityRole="tablist" style={[styles.row, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.cardLine }]}>
        {PORTRAIT_TABS.map(({ label }, i) => (
          <PressableScale key={label} accessibilityRole="tab" accessibilityState={{ selected: i === area }} haptic={false}
            onPress={() => openArea(i)} style={styles.area}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[typography.label, { color: i === area ? ink : colors.cardMuted }]}>{label}</Text>
            <View style={[styles.line, { backgroundColor: i === area ? ink : 'transparent' }]} />
          </PressableScale>
        ))}
      </View>
      <ScrollView key={area} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: spacing.xs, paddingTop: spacing.sm }}>
        {parts.map((p, i) => (
          <PressableScale key={p} accessibilityRole="tab" accessibilityState={{ selected: i === at }} haptic={false} onPress={() => openPart(i)}
            style={[styles.part, { paddingHorizontal: spacing.md, borderRadius: radius.pill, backgroundColor: i === at ? withAlpha(ink, 0.1) : 'transparent' }]}>
            <Text numberOfLines={1} style={[typography.labelSmall, { color: i === at ? ink : colors.cardMuted }]}>{section(p).label}</Text>
          </PressableScale>
        ))}
      </ScrollView>
      <Animated.View key={part} entering={enter} style={pinned ? { flex: 1 } : undefined}>
        {color ? <Swatches part={color} value={value[color]} onPick={(i) => wear(color, i)} /> : <View style={{ height: spacing.sm }} />}
        {part === 'hair' && coversHair(value) ? (
          <Text style={[typography.caption, { color: colors.cardMuted, paddingBottom: spacing.sm }]}>Your head covering hides this. It’s under Headwear.</Text>
        ) : null}
        <Pictures part={part} portrait={value} ready={ready} pinned={pinned} onPick={(i) => wear(part, i)} />
      </Animated.View>
    </View>
  );
}

/** A part's colours in one row, the one you're wearing kept in view. */
function Swatches({ part, value, onPick }: { part: PortraitPart; value: number; onPick: (i: number) => void }) {
  const { colors, spacing } = useTheme();
  const scroller = useRef<ScrollViewInstance>(null);
  const view = useRef({ x: 0, w: 0 });
  const [more, setMore] = useState(false);
  const step = SWATCH_CELL;
  const options = PORTRAIT_OPTIONS[part];
  const edge = () => setMore(view.current.x + view.current.w < options.length * step - 4);
  const reveal = (animated: boolean) => {
    const { x, w } = view.current;
    const left = value * step;
    if (w && (left < x || left + step > x + w)) scroller.current?.scrollTo({ x: Math.max(0, left - (w - step) / 2), animated });
  };
  useEffect(() => {
    reveal(true);
    // Only when the choice changes; `reveal` reads the latest place from a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <View style={{ paddingVertical: spacing.xs }}>
      <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} scrollEventThrottle={32} accessibilityRole="radiogroup"
        onScroll={(e) => { view.current.x = e.nativeEvent.contentOffset.x; edge(); }}
        onLayout={(e) => { view.current.w = e.nativeEvent.layout.width; reveal(false); edge(); }}>
        {options.map((option, i) => (
          <PressableScale key={option} haptic={false} onPress={() => onPick(i)} accessibilityRole="radio" accessibilityState={{ selected: i === value }}
            accessibilityLabel={`${section(part).label}: ${option}`} style={styles.swatchCell}>
            <View style={[styles.swatchRing, { borderColor: i === value ? colors.primary : 'transparent' }]}>
              <View style={[styles.swatch, { backgroundColor: PORTRAIT_SWATCHES[part]?.[i], borderColor: withAlpha(colors.cardInk, 0.25) }]} />
            </View>
          </PressableScale>
        ))}
      </ScrollView>
      {more ? <View pointerEvents="none" style={[styles.edge, { backgroundImage: `linear-gradient(270deg, ${colors.panel}, ${withAlpha(colors.panel, 0)})` }]} /> : null}
    </View>
  );
}

/** Every option of a part, as many to a row as the room takes. */
function Pictures({ part, portrait, ready, pinned, onPick }: { part: PortraitPart; portrait: Portrait; ready: boolean; pinned: boolean; onPick: (i: number) => void }) {
  const { colors, spacing } = useTheme();
  const { label, zoom } = section(part);
  const options = offeredOptions(part);
  const value = portrait[part];
  const chosen = options.indexOf(value);
  const [room, setRoom] = useState(0);
  const gap = spacing.sm;
  const columns = Math.max(3, Math.min(options.length, Math.round((room + gap) / (TILE_ABOUT + gap))));
  const size = room ? Math.floor((room - gap * (columns - 1)) / columns) : 0;
  const inside = size - RING * 2;
  const scroller = useRef<ScrollViewInstance>(null);
  const view = useRef({ y: 0, h: 0 });
  const reveal = (animated: boolean) => {
    const { y, h } = view.current;
    const top = Math.floor(Math.max(0, chosen) / columns) * (size + gap);
    if (h && size && (top < y || top + size > y + h)) scroller.current?.scrollTo({ y: Math.max(0, top - (h - size) / 2), animated });
  };
  useEffect(() => {
    reveal(true);
    // Only when the choice changes (Shuffle, Undo); `reveal` reads the latest place from a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const grid = (
    <View accessibilityRole="radiogroup" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={[styles.grid, { gap }]}>
      {size > 0 ? options.map((i, n) => {
        const worn = i === value;
        return (
          <PressableScale key={i} haptic={false} onPress={() => onPick(i)} accessibilityRole="radio" accessibilityState={{ selected: worn }}
            accessibilityLabel={`${label}: ${said(PORTRAIT_OPTIONS[part][i]!)}`} style={{ width: size, height: size }}>
            <View style={[styles.tile, { borderRadius: radius.album, borderColor: worn ? colors.primary : 'transparent' }]}>
              <View style={{ width: inside, height: inside, borderRadius: radius.album - RING, overflow: 'hidden', backgroundColor: withAlpha(colors.cardInk, 0.06) }}>
                <Tile portrait={{ ...portrait, ...(part === 'hair' ? { cover: 0 } : {}), [part]: i }} zoom={zoom} prio={Math.abs(n - chosen)} ready={ready} size={inside} />
              </View>
            </View>
            {worn ? (
              <View style={[styles.check, { backgroundColor: colors.primary, borderColor: colors.panel }]}>
                <Ionicons name="checkmark" size={12} color={colors.onPrimary} />
              </View>
            ) : null}
          </PressableScale>
        );
      }) : null}
    </View>
  );
  if (!pinned) return grid;
  return (
    <ScrollView ref={scroller} style={{ flex: 1 }} showsVerticalScrollIndicator={false} scrollEventThrottle={32} contentContainerStyle={{ paddingBottom: spacing.lg }}
      onScroll={(e) => { view.current.y = e.nativeEvent.contentOffset.y; }}
      onLayout={(e) => { view.current.h = e.nativeEvent.layout.height; }}
      onContentSizeChange={() => reveal(false)}>
      {grid}
    </ScrollView>
  );
}

const RING = 3;
const SWATCH_CELL = 44;

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  area: { flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  line: { position: 'absolute', bottom: 0, left: '22%', right: '22%', height: 2, borderRadius: 1 },
  part: { minHeight: 40, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { flex: 1, borderWidth: RING, alignItems: 'center', justifyContent: 'center' },
  check: { position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  swatchCell: { width: SWATCH_CELL, height: SWATCH_CELL, alignItems: 'center', justifyContent: 'center' },
  swatchRing: { padding: 3, borderRadius: SWATCH_CELL, borderWidth: 2 },
  swatch: { width: 28, height: 28, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth * 2 },
  edge: { position: 'absolute', top: 0, bottom: 0, right: 0, width: 36 },
});
