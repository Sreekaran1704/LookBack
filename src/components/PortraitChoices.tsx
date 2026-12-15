import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { PixelRatio, ScrollView, StyleSheet, Switch, Text, View, type ScrollViewInstance } from 'react-native';
import { selectHaptic } from '../lib/haptics';
import { useAfterTransition } from '../hooks/useAfterTransition';
import { coversHair, encodePortrait, offeredOptions, PORTRAIT_OPTIONS, PORTRAIT_SECTIONS, PORTRAIT_TABS, type Portrait, type PortraitPart, type PortraitZoom } from '../lib/portrait';
import { useTheme, withAlpha } from '../theme';
import { PressableScale } from './PressableScale';
import { PORTRAIT_SWATCHES } from './scrapbook/FilmPortrait';
import { cachedPortraitPartUri, portraitPartUri } from './scrapbook/portraitImage';
import Animated, { FadeIn, FadeInLeft, FadeInRight, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { EASE_OUT } from './transitions';

const SWATCH = 32;
const TILE = 54;
const ACCENT = '#9D392C';
const NAVY = '#182D40';

/**
 * The option pictures are whole portraits. Drawn as live SVG they cost ~40 ms each on the screen's thread (a tab shows
 * ~30: the page froze for over a second on opening and on every tap). Now each is painted once by Skia into a small
 * image (`portraitImage.ts`, a few ms, off the screen's thread) and shown as a plain picture. They are painted in
 * turns, a few per frame (`FRAME_BUDGET_MS`), nearest your choice first, each keeping its last look until its turn.
 */
const FRAME_BUDGET_MS = 6;
/** Switching tabs: the pill's glide and the choices sliding in. */
const SLIDE_MS = 260;
const TILE_PX = Math.round(TILE * PixelRatio.get());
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

const Tile = memo(function Tile({ portrait, zoom, prio, ready }: { portrait: Portrait; zoom: PortraitZoom; prio: number; ready: boolean }) {
  const code = encodePortrait(portrait);
  // Already painted (a tab seen before, an undo): shown at once.
  const [shown, setShown] = useState(() => ({ code, uri: cachedPortraitPartUri(portrait, zoom, TILE_PX) ?? null }));
  // Painted before (a tab seen before, an undo, a choice changed back): no wait.
  const cached = shown.code === code ? undefined : cachedPortraitPartUri(portrait, zoom, TILE_PX);
  const view = cached ? { code, uri: cached } : shown;
  const stale = view.code !== code || !view.uri;
  useEffect(() => {
    if (!ready || !stale) return;
    return schedule({ prio, run: () => setShown({ code, uri: portraitPartUri(portrait, zoom, TILE_PX) }) });
    // Only when the picture really changes (`code`); the object itself is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, stale, zoom, ready, prio]);
  // Nothing until the page has slid in, even if painted before: the slide's first frame stays light.
  return view.uri && ready ? <Image source={{ uri: view.uri }} style={styles.picture} transition={140} cachePolicy="memory" /> : null;
}, (a, b) => a.zoom === b.zoom && a.prio === b.prio && a.ready === b.ready && encodePortrait(a.portrait) === encodePortrait(b.portrait));

/** Onboarding scrolls the whole step. In the standalone editor only the rows scroll. */
export function PortraitChoices({ value, onChange, pinned = false }: {
  value: Portrait; onChange: (next: Portrait) => void; pinned?: boolean;
}) {
  const { colors, typography, motion } = useTheme();
  const [tab, setTab] = useState(0);
  const reduce = useReducedMotion();
  // The navy pill glides to the tab you pick, and the choices slide in from that side.
  const [from, setFrom] = useState(0);
  const [tabsW, setTabsW] = useState(0);
  const pillW = tabsW > 0 ? (tabsW - 6) / PORTRAIT_TABS.length : 0;
  const pillX = useSharedValue(0);
  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: pillX.get() }] }));
  const pick = (i: number) => {
    if (i === tab) return;
    setFrom(tab);
    setTab(i);
    pillX.set(reduce ? i * pillW : withTiming(i * pillW, { duration: SLIDE_MS, easing: EASE_OUT }));
  };
  const enter = reduce ? FadeIn.duration(160) : (tab > from ? FadeInRight : FadeInLeft).duration(SLIDE_MS).easing(EASE_OUT);
  // The pictures start once the page has slid in, so the slide itself stays smooth.
  const ready = useAfterTransition(motion.screenFallbackMs);
  const parts = PORTRAIT_TABS[tab]!.parts;
  const rows = parts.map((part) => {
    const { label, zoom, swatch } = PORTRAIT_SECTIONS.find(s => s.part === part)!;
    if (part === 'freckles' || part === 'blush' || part === 'lashes') {
      return (
        <View key={part} style={[styles.toggle, { borderBottomColor: withAlpha(colors.ink, 0.1) }]}>
          <Text style={[typography.label, { color: colors.ink }]}>{label}</Text>
          <Switch accessibilityLabel={label} value={!!value[part]} trackColor={{ true: NAVY }}
            onValueChange={enabled => onChange({ ...value, [part]: enabled ? 1 : 0 })} />
        </View>
      );
    }
    return (
      <OptionRow key={part} part={part} label={label} zoom={zoom} swatch={!!swatch}
        portrait={value} value={value[part]} ready={ready}
        onPick={(i) => {
          if (i === value[part]) return;
          selectHaptic();
          onChange({ ...value, [part]: i });
        }}
      />
    );
  });
  return (
    <View style={pinned ? { flex: 1 } : undefined}>
      <View accessibilityRole="tablist" style={[styles.tabs, { backgroundColor: withAlpha(colors.ink, 0.065) }]}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          setTabsW(w);
          pillX.set(tab * ((w - 6) / PORTRAIT_TABS.length));
        }}>
        {pillW > 0 ? <Animated.View pointerEvents="none" style={[styles.pill, { width: pillW }, pillStyle]} /> : null}
        {PORTRAIT_TABS.map(({ label }, i) => (
          <PressableScale key={label} accessibilityRole="tab" accessibilityState={{ selected: i === tab }}
            accessibilityLabel={label} onPress={() => pick(i)} style={styles.tab}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[typography.label, { color: i === tab ? '#FFF7E4' : colors.ink, fontSize: 16 }]}>{label}</Text>
          </PressableScale>
        ))}
      </View>
      <Animated.View key={tab} entering={enter} style={pinned ? { flex: 1 } : undefined}>
        {pinned ? <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator contentContainerStyle={{ paddingBottom: 12 }}>{rows}</ScrollView> : rows}
      </Animated.View>
    </View>
  );
}

/**
 * One part's choices as a sideways row. It keeps its chosen option in view: placed there when it opens, and slid
 * to it when it changes (Surprise me) and is off to one side.
 */
function OptionRow({ part, label, zoom, swatch, portrait, value, onPick, ready }: {
  part: PortraitPart; label: string; zoom: PortraitZoom; swatch: boolean; portrait: Portrait; value: number; onPick: (i: number) => void; ready: boolean;
}) {
  const { colors, spacing, typography } = useTheme();
  const scroller = useRef<ScrollViewInstance>(null);
  const items = useRef<{ x: number; w: number }[]>([]);
  const view = useRef({ x: 0, w: 0 });
  const placed = useRef(false);
  // Whether more options wait off either side: the row's edge fades there, so the ones you can't see yet are hinted at.
  const [more, setMore] = useState({ left: false, right: false });
  const content = useRef(0);
  const edges = () => {
    const { x, w } = view.current;
    const next = { left: x > 4, right: x + w < content.current - 4 };
    setMore((was) => (was.left === next.left && was.right === next.right ? was : next));
  };
  const options = offeredOptions(part);
  const selected = options.indexOf(value);
  const longRow = options.length > (swatch ? 6 : 4);
  const step = (delta: number) => onPick(options[(selected + delta + options.length) % options.length]!);
  const reveal = (animated: boolean) => {
    const item = items.current[value];
    const { x, w } = view.current;
    if (!item || !w) return;
    if (item.x >= x && item.x + item.w <= x + w) return;
    scroller.current?.scrollTo({ x: Math.max(0, item.x - (w - item.w) / 2), animated });
  };
  useEffect(() => {
    if (placed.current) reveal(true);
    // Only when the choice changes; `reveal` reads the latest positions from refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <View style={{ paddingVertical: spacing.xs }}>
      {part === 'hair' && coversHair(portrait) ? (
        <Text style={[typography.caption, { color: colors.inkMuted }]}>Hair is hidden under your head covering. You can change it below.</Text>
      ) : null}
      <View style={styles.rowHeader}>
        <Text numberOfLines={1} style={[typography.label, { color: colors.ink, flex: 1 }]}>{label}</Text>
        {longRow && (
          <>
            <PressableScale accessibilityRole="button" accessibilityLabel={`Previous ${label}`} haptic={false}
              onPress={() => step(-1)} style={styles.step}>
              <Ionicons name="chevron-back" size={18} color={NAVY} />
            </PressableScale>
            <Text accessibilityLiveRegion="polite" style={[typography.caption, styles.count, { color: colors.inkMuted }]}>
              {`${selected + 1} of ${options.length}`}
            </Text>
            <PressableScale accessibilityRole="button" accessibilityLabel={`Next ${label}`} haptic={false}
              onPress={() => step(1)} style={styles.step}>
              <Ionicons name="chevron-forward" size={18} color={NAVY} />
            </PressableScale>
          </>
        )}
      </View>
      <View>
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          view.current.x = e.nativeEvent.contentOffset.x;
          edges();
        }}
        onContentSizeChange={(w) => {
          content.current = w;
          edges();
        }}
        onLayout={(e) => {
          view.current.w = e.nativeEvent.layout.width;
          reveal(false);
          edges();
        }}
        contentContainerStyle={{ gap: swatch ? 4 : 8, paddingVertical: 3, paddingRight: 4, flexGrow: 1, justifyContent: 'center' }}
      >
        {options.map((i, n) => {
          const option = PORTRAIT_OPTIONS[part][i]!;
          const chosen = value === i;
          const color = swatch ? PORTRAIT_SWATCHES[part]?.[i] : undefined;
          return (
            <PressableScale
              key={option}
              haptic={false}
              style={{ alignItems: 'center' }}
              onPress={() => onPick(i)}
              onLayout={(e) => {
                const { x, width } = e.nativeEvent.layout;
                items.current[i] = { x, w: width };
                if (i === value && !placed.current) {
                  placed.current = true;
                  requestAnimationFrame(() => reveal(false));
                }
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: chosen }}
              accessibilityLabel={`${label} ${option}`}
            >
              {color ? (
                <View style={[styles.swatchRing, { borderColor: chosen ? ACCENT : 'transparent' }]}>
                  <View style={[styles.swatch, { backgroundColor: color, borderColor: withAlpha(colors.ink, 0.25) }]} />
                </View>
              ) : (
                <>
                  <View style={[styles.tileRing, { borderColor: chosen ? ACCENT : withAlpha(colors.ink, 0.13) }]}>
                    <View style={styles.tile}>
                      <Tile portrait={{ ...portrait, ...(part === 'hair' ? { cover: 0 } : {}), [part]: i }} zoom={part === 'hair' ? 'whole' : zoom} prio={Math.abs(n - selected)} ready={ready} />
                    </View>
                  </View>
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[typography.caption, styles.name, { color: chosen ? ACCENT : colors.ink }]}>
                    {option.charAt(0).toUpperCase() + option.slice(1)}
                  </Text>
                </>
              )}
            </PressableScale>
          );
        })}
      </ScrollView>
      {more.left ? <View pointerEvents="none" style={[styles.edge, { left: 0, backgroundImage: `linear-gradient(90deg, ${colors.panel}, ${withAlpha(colors.panel, 0)})` }]} /> : null}
      {more.right ? <View pointerEvents="none" style={[styles.edge, { right: 0, backgroundImage: `linear-gradient(270deg, ${colors.panel}, ${withAlpha(colors.panel, 0)})` }]} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', padding: 3, marginTop: 12, marginBottom: 4, borderRadius: 16 },
  tab: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 13 },
  pill: { position: 'absolute', left: 3, top: 3, bottom: 3, borderRadius: 13, backgroundColor: NAVY },
  toggle: { minHeight: 52, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  rowHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 32 },
  step: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  edge: { position: 'absolute', top: 0, bottom: 0, width: 36 },
  count: { minWidth: 64, textAlign: 'center', fontSize: 15, fontVariant: ['tabular-nums'] },
  name: { width: TILE + 8, marginTop: 4, fontSize: 14, lineHeight: 17, textAlign: 'center' },
  tileRing: { padding: 2, borderRadius: 15, borderWidth: 2 },
  tile: { width: TILE, height: TILE, borderRadius: 11, overflow: 'hidden' },
  picture: { width: TILE, height: TILE },
  swatchRing: { padding: 4, borderRadius: SWATCH, borderWidth: 2 },
  swatch: { width: SWATCH, height: SWATCH, borderRadius: SWATCH / 2, borderWidth: StyleSheet.hairlineWidth * 2 },
});

