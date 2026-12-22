import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  withSpring
} from 'react-native-reanimated';
import { selectHaptic } from '../lib/haptics';
import { CASSETTE_STYLES, PAPERS, cassetteStyle, mixHex, useTheme, withAlpha, type CassetteStyleId, type Paper, type PaperTone } from '../theme';
import type { IconName } from './Buttons';
import { usePageActive } from './PageActive';
import { holdPager } from './pagerPosition';
import { PressableScale } from './PressableScale';
import { useAfterTransition } from '../hooks/useAfterTransition';
import { Cassette } from './scrapbook/Cassette';

export interface ToggleOption<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
}

/**
 * A paper track with a gilt tab that slides to the chosen side ("Day | Lamplight").
 * The tab springs across; with reduce motion it just moves.
 */
export function SlidingToggle<T extends string>({
  options,
  value,
  onChange,
  accent,
}: {
  options: readonly ToggleOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accent?: string;
}) {
  const theme = useTheme();
  const { colors, spacing, radii, typography, sizes, motion } = theme;
  const reduceMotion = useReducedMotion();
  const [w, setW] = useState(0);
  // A value that isn't one of the options (nothing chosen yet) shows no tab.
  const found = options.findIndex((o) => o.value === value);
  const index = Math.max(0, found);
  const at = useSharedValue(index);
  useEffect(() => {
    at.set(reduceMotion ? withTiming(index, { duration: 0 }) : withSpring(index, motion.lift));
  }, [index, at, reduceMotion, motion.lift]);
  const pad = spacing.xs;
  const tabW = w > 0 ? (w - pad * 2) / options.length : 0;
  const tabStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: at.get() * tabW }],
  }));
  const fill = accent ?? colors.primary;

  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessibilityRole="radiogroup"
      style={[
        styles.track,
        {
          padding: pad,
          borderRadius: radii.pill,
          backgroundColor: colors.paperWhite,
          boxShadow: theme.shadow(undefined, 0.6),
        },
      ]}
    >
      {tabW > 0 && found >= 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: pad,
              top: pad,
              bottom: pad,
              width: tabW,
              borderRadius: radii.pill,
              backgroundColor: fill,
            },
            tabStyle,
          ]}
        />
      ) : null}
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <PressableScale
            key={o.value}
            onPress={() => {
              selectHaptic();
              onChange(o.value);
            }}
            haptic={false}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={o.label}
            style={[styles.option, { minHeight: sizes.pillHeight, gap: spacing.sm }]}
          >
            {o.icon ? (
              <Ionicons
                name={o.icon}
                size={sizes.iconSmall + 2}
                color={selected ? colors.onPrimary : colors.inkMuted}
              />
            ) : null}
            {/* Extra room on the right: Android under-measures Caveat and clips the last letter of a short label ("Ligh"). */}
            <Text
              numberOfLines={1}
              textBreakStrategy="simple"
              style={[
                typography.label,
                {
                  color: selected ? colors.onPrimary : colors.inkMuted,
                  paddingRight: spacing.md,
                },
              ]}
            >
              {/* A trailing space: Android under-measures Caveat and clips the last letter of a short label ("Ligh"). */}
              {`${o.label} `}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

/** How far the strip leans over by itself the first time it is shown, so you can see it slides. */
const NUDGE_PX = 56;
const NUDGE_DELAY_MS = 700;
const NUDGE_BACK_MS = 420;
/** Room inside the strip's ends (for the chosen paper's ring and shadow). */
const STRIP_PAD = 8;
const EDGE_SLACK = 4;

/**
 * A sideways strip of paper swatches (in the chosen tone), dotted like the page; the chosen one is lifted and checked.
 * It opens centred on the chosen paper, with quiet ink chevrons beside it (never over a swatch, level with the middle of
 * the swatches, dimmed at an end) and only whole papers in view (the strip is sized to fit them); the first time it's shown it leans over and
 * back by itself. Dragging it holds the bar pages' swiper still.
 */
export function PaperPicker({
  value,
  tone,
  onChange,
  nudge = true,
}: {
  value: string;
  tone: PaperTone;
  onChange: (paper: string) => void;
  /**
   * Lean over and back the first time it's shown. Off inside a card that is a texture (`Panel`): every frame the strip
   * moves repaints the whole card (~11 ms a frame on the Look page, right as it opens). The arrows show there's more.
   */
  nudge?: boolean;
}) {
  const { spacing, sizes, typography, colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const active = usePageActive();
  const scroller = useRef<ScrollViewInstance>(null);
  const [room, setRoom] = useState(0);
  const [x, setX] = useState(0);
  const gap = spacing.md;
  const step = CHIP_W + gap;
  // The strip is exactly as wide as the whole papers that fit, so none is ever cut off at an edge; the arrows page on.
  const fit = room > 0 ? Math.max(1, Math.min(PAPERS.length, Math.floor((room - STRIP_PAD * 2 + gap) / step))) : 0;
  const stripW = fit * step - gap + STRIP_PAD * 2;
  const max = Math.max(0, PAPERS.length - fit) * step;
  const index = Math.max(
    0,
    PAPERS.findIndex((p) => p.name === value),
  );
  // Open with the chosen paper as near the middle as a whole-paper position allows (only the first time).
  const placed = useRef(false);
  const [home, setHome] = useState<number | null>(null);
  useEffect(() => {
    if (!fit || placed.current) return;
    placed.current = true;
    const to = Math.min(max, Math.max(0, (index - Math.floor((fit - 1) / 2)) * step));
    requestAnimationFrame(() => {
      scroller.current?.scrollTo({ x: to, animated: false });
      setHome(to);
    });
  }, [fit, max, index, step]);
  // The first time the page is in front, lean towards the side with more papers and back.
  const nudged = useRef(false);
  useEffect(() => {
    if (!nudge || !active || home === null || nudged.current || reduceMotion || max <= 0) return undefined;
    nudged.current = true;
    const from = home;
    const to = from + NUDGE_PX <= max ? from + NUDGE_PX : Math.max(0, from - NUDGE_PX);
    const t1 = setTimeout(() => scroller.current?.scrollTo({ x: to, animated: true }), NUDGE_DELAY_MS);
    const t2 = setTimeout(
      () => scroller.current?.scrollTo({ x: from, animated: true }),
      NUDGE_DELAY_MS + NUDGE_BACK_MS,
    );
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [nudge, active, home, max, reduceMotion]);
  const release = () => holdPager(false);
  // An arrow turns to the next set of whole papers.
  const go = (dir: 1 | -1) => {
    const at = Math.round(x / step) * step;
    scroller.current?.scrollTo({ x: Math.min(max, Math.max(0, at + dir * fit * step)), animated: true });
  };
  const moreLeft = x > EDGE_SLACK;
  const moreRight = x < max - EDGE_SLACK;
  const arrowTop = spacing.md + CHIP_H / 2 - arrowSize(sizes.icon) / 2;
  const chosen = PAPERS[index];
  return (
    <View>
    <View style={styles.stripRow}>
      {max > 0 ? <Arrow side="left" top={arrowTop} enabled={moreLeft} onPress={() => go(-1)} /> : null}
      <View style={{ flex: 1, alignItems: 'center' }} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
        {fit ? (
          <ScrollView
            ref={scroller}
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={step}
            scrollEventThrottle={32}
            onScroll={(e) => setX(Math.round(e.nativeEvent.contentOffset.x))}
            onTouchStart={() => holdPager(true)}
            onTouchEnd={release}
            onTouchCancel={release}
            onMomentumScrollEnd={release}
            accessibilityRole="radiogroup"
            accessibilityHint="Slide sideways for more papers"
            style={{ width: stripW, flexGrow: 0 }}
            contentContainerStyle={{ gap, paddingHorizontal: STRIP_PAD, paddingVertical: spacing.md }}
          >
            {PAPERS.map((p) => (
              <PaperChip
                key={p.name}
                paper={p}
                tone={tone}
                selected={p.name === value}
                onPress={() => onChange(p.name)}
              />
            ))}
          </ScrollView>
        ) : null}
      </View>
      {max > 0 ? <Arrow side="right" top={arrowTop} enabled={moreRight} onPress={() => go(1)} /> : null}
    </View>
    {/* The chosen paper's whole name under the strip (a swatch's own label can be squeezed: "Oxblo…"). */}
    {chosen ? (
      <Text accessibilityLiveRegion="polite" style={[typography.label, { color: colors.ink, textAlign: 'center', alignSelf: 'stretch', fontSize: 17, lineHeight: 22 }]}>
        {`${chosen.label} `}
      </Text>
    ) : null}
    </View>
  );
}

const arrowSize = (icon: number) => icon;

/**
 * An arrow beside one end of the strip: a bare ink chevron (no badge or ring; it sits on the paper card, so ink, not
 * gilt), level with the middle of the swatches, with a generous touch area. Dimmed at that end.
 */
function Arrow({
  side,
  top,
  enabled,
  onPress,
}: {
  side: 'left' | 'right';
  top: number;
  enabled: boolean;
  onPress: () => void;
}) {
  const { colors, sizes } = useTheme();
  const left = side === 'left';
  const d = arrowSize(sizes.icon);
  return (
    <PressableScale
      onPress={onPress}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityLabel={left ? 'Earlier papers' : 'More papers'}
      hitSlop={{ top: 24, bottom: 24, left: 12, right: 12 }}
      style={{ marginTop: top, width: d, height: d, alignItems: 'center', justifyContent: 'center' }}
    >
      <Ionicons name={left ? 'chevron-back' : 'chevron-forward'} size={d} color={withAlpha(colors.ink, 0.7)} />
    </PressableScale>
  );
}

/** A paper sample: a small portrait card of the paper, ringed in ink when it is the one chosen. */
const SWATCH_W = 50;
const SWATCH_H = 66;
const RING_GAP = 3;
const RING_W = 1.5;
const CHIP_W = SWATCH_W + (RING_GAP + RING_W) * 2;
const CHIP_H = SWATCH_H + (RING_GAP + RING_W) * 2;

function PaperChip({
  paper,
  tone,
  selected,
  onPress,
}: {
  paper: Paper;
  tone: PaperTone;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { colors, typography, spacing } = theme;
  const dark = tone === 'dark';
  const face = dark ? paper.dark : paper.light;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${paper.label} paper`}
    >
      <View style={{ alignItems: 'center', gap: spacing.xs, width: CHIP_W }}>
        <View
          style={{
            padding: RING_GAP,
            borderRadius: 6 + RING_GAP,
            borderWidth: RING_W,
            borderColor: selected ? colors.ink : 'transparent',
          }}
        >
          {/* The sample: the paper lit from the top left, a hairline edge, and a thin tooled rule inside. */}
          <View
            style={{
              width: SWATCH_W,
              height: SWATCH_H,
              borderRadius: 6,
              backgroundColor: face,
              backgroundImage: `linear-gradient(160deg, ${withAlpha('#FFFFFF', dark ? 0.08 : 0.35)} 0%, ${withAlpha('#FFFFFF', 0)} 50%, ${dark ? withAlpha('#000000', 0.18) : paper.lightDeep} 100%)`,
              borderWidth: StyleSheet.hairlineWidth * 2,
              borderColor: withAlpha(colors.ink, dark ? 0.35 : 0.3),
              boxShadow: theme.shadow(undefined, dark ? 0.5 : 0.8),
            }}
          >
            <View
              style={{
                position: 'absolute',
                top: 5,
                left: 5,
                right: 5,
                bottom: 5,
                borderRadius: 3,
                borderWidth: StyleSheet.hairlineWidth * 2,
                borderColor: withAlpha(dark ? paper.giltNight : paper.giltDay, dark ? 0.55 : 0.75),
              }}
            />
          </View>
        </View>
        {/* Full width + centred: a shrink-wrapped label gets under-measured on Android. */}
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={[
            typography.small,
            {
              alignSelf: 'stretch',
              textAlign: 'center',
              color: selected ? colors.ink : colors.inkMuted,
              paddingRight: 0,
            },
          ]}
        >
          {paper.label}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', alignItems: 'center' },
  stripRow: { flexDirection: 'row', alignItems: 'flex-start' },
  option: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});


/** The selected cassette at full size, with the six alternatives visible together. */
/**
 * A cassette that waits its turn: an empty space of its size until `shown`, then the drawing. Seven at once cost the
 * Look page ~1 s before its slide could start. No fade-in: the Look card is one texture, and anything animating inside
 * it repaints the whole card every frame.
 */
function StagedCassette({ shown, width, ...props }: { shown: boolean; width: number } & ComponentProps<typeof Cassette>) {
  if (!shown) return <View style={{ width, height: width * 0.63 }} />;
  return <Cassette width={width} {...props} />;
}

/** How long a tap plays the picked cassette, the same as the cassette at the top of the page. */
const CASSETTE_PLAY_MS = 2400;

export function CassettePicker({ value, onChange, onPlaying }: {
  value: CassetteStyleId;
  onChange: (id: CassetteStyleId) => void;
  /** The reels are turning (the card around it stops being a still texture meanwhile). */
  onPlaying?: (playing: boolean) => void;
}) {
  const { colors, spacing, radii, typography, motion, couple } = useTheme();
  // A tap on the picked cassette (big or small) plays it for a moment: its reels turn, then stop.
  const [play, setPlay] = useState(0);
  const playing = play > 0;
  useEffect(() => {
    onPlaying?.(playing);
    if (!playing) return;
    const t = setTimeout(() => setPlay(0), CASSETTE_PLAY_MS);
    return () => clearTimeout(t);
  }, [play, playing, onPlaying]);
  const playIt = () => setPlay((n) => n + 1);
  const [rowW, setRowW] = useState(0);
  const selected = cassetteStyle(value);
  const previewWidth = Math.min(250, rowW * 0.79);
  const thumbWidth = Math.floor((rowW / 3 - spacing.xs * 2) * 0.86);
  // The page slides in with only spaces where the cassettes go; once it has landed they're drawn one a frame, the big
  // one first, so no single frame has to draw them all.
  const landed = useAfterTransition(motion.screenFallbackMs);
  const [drawn, setDrawn] = useState(0);
  useEffect(() => {
    if (!landed || rowW === 0 || drawn > CASSETTE_STYLES.length) return;
    const frame = requestAnimationFrame(() => setDrawn((n) => n + 1));
    return () => cancelAnimationFrame(frame);
  }, [landed, rowW, drawn]);

  return (
    <View onLayout={(e) => setRowW(e.nativeEvent.layout.width)} style={{ gap: spacing.md }}>
      {previewWidth > 0 ? (
        <View style={{
          alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radii.card,
          // Couple view: the same lit stage in the paper's dye and envelope ink.
          backgroundColor: couple ? couple.back : '#222528',
          backgroundImage: couple
            ? `radial-gradient(ellipse at 43% 16%, ${couple.dye} 0%, ${mixHex(couple.back, '#000000', 0.1)} 55%, ${mixHex(couple.back, '#000000', 0.4)} 100%)`
            : 'radial-gradient(ellipse at 43% 16%, #4A4540 0%, #2C2D2E 55%, #1D2125 100%)',
          borderWidth: 1, borderColor: withAlpha(colors.gilt, 0.6),
          boxShadow: 'inset 0px 2px 9px rgba(0,0,0,0.42)',
        }}>
          <PressableScale onPress={playIt} accessibilityRole="button" accessibilityLabel={`Play the ${selected.name} cassette`}
            style={{ alignItems: 'center', gap: spacing.sm }}>
            <StagedCassette shown={drawn > 0} width={previewWidth} title="LookBack" detail="C·365" played={0.3} style={selected} spinning={playing} />
            <Text style={[typography.label, { color: '#F1E2C7', textAlign: 'center' }]}>{selected.name}</Text>
          </PressableScale>
        </View>
      ) : null}
      <View accessibilityRole="radiogroup" accessibilityLabel="Cassette style"
        style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm }}>
        {CASSETTE_STYLES.map((style, i) => {
          const on = style.id === value;
          return (
            <View key={style.id} style={{ width: '33.33%', paddingHorizontal: spacing.xs }}>
              <PressableScale
                onPress={() => {
                  if (!on) onChange(style.id);
                  playIt();
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${style.name}, ${style.note}`}
              >
                {/* The chosen one: a full gilt ring on a gilt wash (no check badge: the user's call). */}
                <View style={{
                  alignItems: 'center', paddingVertical: spacing.sm, gap: spacing.xs, borderRadius: radii.card,
                  borderWidth: on ? 2.5 : StyleSheet.hairlineWidth * 2, borderColor: on ? colors.giltBright : withAlpha(colors.ink, 0.14),
                  backgroundColor: on ? withAlpha(colors.gilt, 0.2) : withAlpha(colors.ink, 0.04),
                }}>
                  {thumbWidth > 0 ? <StagedCassette shown={drawn > i + 1} width={thumbWidth} title="LookBack" played={0.3} style={style} spinning={on && playing} /> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
                    <Text style={[typography.caption, { color: on ? colors.ink : colors.inkMuted }]}>{style.name}</Text>
                  </View>
                </View>
              </PressableScale>
            </View>
          );
        })}
      </View>
    </View>
  );
}
