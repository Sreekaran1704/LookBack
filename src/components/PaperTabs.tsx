import Ionicons from '@expo/vector-icons/Ionicons';
import { ComposerIcon } from './ComposerIcons';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, type LayoutChangeEvent, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { tapHaptic } from '../lib/haptics';
import { STATES, control, useTheme, withAlpha } from '../theme';
import type { IconName } from './Buttons';
import { Texture } from './scrapbook/Texture';
import { PressTint } from './PressableScale';

export interface PaperTab {
  key: string;
  /** An Ionicons name, or 'speak' (Speak to type's own drawing). */
  icon: IconName | 'speak';
  label: string;
  onPress: () => void;
  /** The page you're on (or a switched-on action): it sits on the highlighter wash. */
  active?: boolean;
  /** The page's main action (save, write back): filled with this color, lettered in `onPrimary`. */
  primary?: string;
  /** Kept for callers; the bar is one paper. */
  color?: string;
  /** Icon color (e.g. the year's color for play). */
  tint?: string;
  disabled?: boolean;
  /** Working on it: softer, with a turning wheel, not switched off. */
  busy?: boolean;
  accessibilityLabel?: string;
  /** A small count on the icon (new pages given to you). */
  badge?: number;
  /** A picture in place of the icon (the You page: your portrait), and how tall it is. Drawn once, not per ink. */
  picture?: { node: ReactNode; height: number };
}

/** The bar holds an icon over a label, so it is a little taller than a one-line control. */
const BAR_H = 60;
const ICON = 21;
/** The thread's thickness. */
/** The shade behind a place: this far inside the bar's tooled rule all round, its corners following the rule's. */
const SHADE_GAP = 2;
const SHADE_IN = control.stitchInset + SHADE_GAP;
const SHADE_RADIUS = control.radius - SHADE_IN;
/** An icon fills its box and a label has room under its letters, so together they sit this much low to look centered. */
const EVEN = 1.2;
/** How strong the ink is on the places you're not on (the one you're on is full ink, bold, on the wash). */
const MUTED_INK = 0.82;

/**
 * What the bar is made of: cream card paper by day; at night a deep lamp-lit strip in the paper's own dark shade with
 * light engraved ink (`theme.nav`), so the bar is as dark as the night page instead of a bright cream band.
 */
export function useBarPaper(): { bg: string; ink: string; muted: string; texture: number } {
  const theme = useTheme();
  if (theme.dark) return { bg: theme.nav.strip, ink: theme.nav.ink, muted: theme.nav.inkMuted, texture: 0.16 };
  return { bg: theme.colors.panel, ink: theme.colors.cardInk, muted: withAlpha(theme.colors.cardInk, MUTED_INK), texture: 0.32 };
}

/** Height of the bar and the gap under it (without the room for the phone's own bar). */
export const PAPER_TABS_H = BAR_H + 10;
/** On small or short windows the bar is more compact; on wide ones it stops growing and sits centred. */
const COMPACT_W = 380;
const COMPACT_H = 640;
const COMPACT_BAR_H = control.height;
const WIDE_MAX = 560;

/** The square button in the middle, as a share of the bar's height. */
const MIDDLE = 1.08;
/** One side of the middle: its places, and the room round them shared out, most of it between the two so they never read as one (2026-12-25, the user). */
const SIDE = { flex: 1, flexDirection: 'row' } as const;
const BETWEEN = 1.3;
/** A finger may land this far beside a place. */
const REACH = { left: 8, right: 8 };

/** The bar's size for this window: its height, icon and label size, and how wide it may get. */
export function useBarMetrics(): { barH: number; icon: number; label: number; maxW: number | undefined; middle: number } {
  const { width, height } = useWindowDimensions();
  const compact = width < COMPACT_W || height < COMPACT_H;
  return { barH: compact ? COMPACT_BAR_H : BAR_H, icon: compact ? ICON - 2 : ICON, label: compact ? 11 : 13, maxW: width > WIDE_MAX + 80 ? WIDE_MAX : undefined, middle: Math.round((compact ? COMPACT_BAR_H : BAR_H) * MIDDLE) };
}

/**
 * The bottom bar, One UI style, made exactly like every other control in the diary (`control` tokens): the same cream
 * card paper as the Settings cards and buttons, with its grain and paper shadow, stitched round just inside its edge,
 * and equal places, each a small ink drawing with a printed label. The page you're on has the same highlighter wash as
 * a chosen option; with `slide` (the pager's position) it slides along with your finger as you swipe between pages. A
 * page's main action is a solid button.
 */
export function PaperTabs({
  items,
  slide,
  lead,
  corner,
  center,
  centerAt = 2,
  bottomInset = 0,
  style,
}: {
  items: readonly PaperTab[];
  slide?: SharedValue<number>;
  lead?: ReactNode;
  corner?: ReactNode;
  /** A place in the middle of the bar (the Write button), before item `centerAt`. */
  center?: ReactNode;
  centerAt?: number;
  bottomInset?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const { colors, spacing } = theme;
  const [rowW, setRowW] = useState(0);
  const { barH, maxW, middle } = useBarMetrics();
  const middleW = center ? middle : 0;
  const sideW = Math.max(0, rowW - middleW) / 2;
  const slot = items.length > 0 ? rowW / items.length : 0;
  // With a middle, places are as wide as their words (equal ones looked uneven, as Flashback is far longer than You). Where each one came to lie, for the wash.
  const [spots, setSpots] = useState<readonly { x: number; width: number }[]>([]);
  const spotAt = (i: number) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setSpots((was) => (was[i] && Math.abs(was[i].x - x) < 0.5 && Math.abs(was[i].width - width) < 0.5 ? was : Array.from({ length: items.length }, (_, k) => (k === i ? { x, width } : was[k] ?? { x: 0, width: 0 }))));
  };
  // The wash is as wide as the place it lies on: one size for all ran from Home right up to Flashback.
  const lefts = items.map((_, i) => (center ? (spots[i]?.x ?? 0) + (i >= centerAt ? sideW + middleW : 0) : i * slot + SHADE_GAP));
  const widths = items.map((_, i) => (center ? spots[i]?.width ?? 0 : slot - SHADE_GAP * 2));
  const placed = rowW > 0 && (!center || (spots.length === items.length && spots.every((s) => s.width > 0)));
  const bar = useBarPaper();
  const places = (first: number, end: number) => [
    ...items.slice(first, end).flatMap((t, k) => [
      <View key={`before ${t.key}`} style={{ flex: k ? BETWEEN : 1 }} />,
      <BarItem key={t.key} tab={t} index={first + k} slide={slide} barH={barH} onPlace={spotAt(first + k)} />,
    ]),
    <View key="end" style={{ flex: 1 }} />,
  ];
  // The wash follows the pages; with a middle place it glides over it between the pages either side.
  const washStyle = useAnimatedStyle(() => {
    const p = slide ? slide.get() : 0;
    const from = Math.max(0, Math.min(lefts.length - 1, Math.floor(p)));
    const a = lefts[from] ?? 0;
    const b = lefts[from + 1] ?? a;
    const w = widths[from] ?? 0;
    return { width: w + ((widths[from + 1] ?? w) - w) * (p - from), transform: [{ translateX: a + (b - a) * (p - from) }, { rotate: control.washTilt }] };
  });
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.gutter, paddingTop: spacing.xs, paddingBottom: bottomInset + spacing.sm, width: maxW ? maxW + spacing.gutter * 2 : undefined, alignSelf: 'center' }, style]} pointerEvents="box-none">
      {/* The page fades out under the bar and the phone's own buttons, so nothing shows loose behind them (3-button
          navigation leaves a tall strip at the foot). A static gradient: costs nothing per frame. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: -spacing.lg,
          bottom: 0,
          backgroundImage: `linear-gradient(180deg, ${withAlpha(colors.desk, 0)} 0%, ${withAlpha(colors.desk, 0.85)} 45%, ${colors.desk} 100%)`,
        }}
      />
      <View style={{ flex: 1, height: barH, borderRadius: control.radius, backgroundColor: bar.bg, boxShadow: theme.shadow(undefined, 1.2) }}>
        <Texture kind="paper" opacity={bar.texture} radius={control.radius} />
        <Stitches radius={control.radius} />
        <View style={{ flex: 1, flexDirection: 'row', paddingHorizontal: control.stitchInset }}>
          {lead}
          <View style={{ flex: 1, flexDirection: 'row' }} onLayout={(e) => setRowW(e.nativeEvent.layout.width)}>
            {slide && placed ? (
              <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: SHADE_IN, height: barH - SHADE_IN * 2 }, washStyle]}>
                <Wash color={bar.ink} edge radius={SHADE_RADIUS} />
              </Animated.View>
            ) : null}
            {center ? (
              <>
                <View style={SIDE}>{places(0, centerAt)}</View>
                <View pointerEvents="box-none" style={{ width: middleW, height: barH, alignItems: 'center', justifyContent: 'center' }}>{center}</View>
                <View style={SIDE}>{places(centerAt, items.length)}</View>
              </>
            ) : items.map((t, i) => <BarItem key={t.key} tab={t} index={i} slide={slide} barH={barH} />)}
          </View>
        </View>
      </View>
      {corner}
    </View>
  );
}

/**
 * Hand stitches just inside an edge: a dashed waxed thread with a faint shade under each stitch. Only the You page's
 * account buttons (Back up, Disconnect…) keep it; the person liked them stitched.
 */
export function ThreadStitches({ radius = control.radius, inset = control.stitchInset }: { radius?: number; inset?: number }) {
  const { colors } = useTheme();
  return (
    <>
      <View pointerEvents="none" style={{ position: 'absolute', left: inset, right: inset, top: inset + 0.8, bottom: inset - 0.8, borderRadius: Math.max(0, radius - inset), borderWidth: THREAD, borderStyle: 'dashed', borderColor: withAlpha(colors.cardInk, 0.1) }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: inset, right: inset, top: inset, bottom: inset, borderRadius: Math.max(0, radius - inset), borderWidth: THREAD, borderStyle: 'dashed', borderColor: withAlpha(colors.gilt, 0.6) }} />
    </>
  );
}
const THREAD = 1.3;
/** The tilt of a marker stroke, for the stitched account buttons. */
const MARKER_TILT = '-1.5deg';

/** A fine tooled rule just inside a control's edge (the name is kept from when it was hand stitching). */
export function Stitches({ radius = control.radius, inset = control.stitchInset, color }: { radius?: number; inset?: number; color?: string }) {
  const { colors } = useTheme();
  const line = color ?? colors.gilt;
  // Was a dashed waxed thread; now one fine tooled rule just inside the edge, like the gilt rule on the paper covers.
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: inset, right: inset, top: inset, bottom: inset, borderRadius: Math.max(0, radius - inset), borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(line, 0.28) }}
    />
  );
}

/**
 * What's chosen or what matters: a flat, quiet tint. With `edge` (the bar's page you're on) it's lighter and outlined
 * by a fine line of the same color, so it reads as a clear place rather than a dark patch under the ink. `solid` is a
 * main button: filled, so what sits on it needs its own light or dark ink.
 */
export function Wash({ color, edge = false, marker = false, solid = false, radius = control.radius - control.washInset + 2 }: { color: string; edge?: boolean; marker?: boolean; solid?: boolean; radius?: number }) {
  const theme = useTheme();
  if (solid) {
    // Off and working ones are plainly quieter: no light on them.
    const { accent, danger } = theme.states;
    const lit = [accent.rest, accent.pressed, danger.rest, danger.pressed].includes(color);
    return <View style={[{ flex: 1, borderRadius: radius, backgroundColor: color }, lit ? theme.lit() : null]} />;
  }
  if (marker) {
    // The old highlighter stroke: a little deeper along its foot, the way a marker leaves more ink at the end.
    return (
      <View
        style={{
          flex: 1,
          borderRadius: radius,
          backgroundColor: withAlpha(color, STATES.alarm),
          backgroundImage: `linear-gradient(180deg, ${withAlpha(color, 0)} 0%, ${withAlpha(color, 0.05)} 100%)`,
        }}
      />
    );
  }
  // A flat, quiet tint (no deeper foot, no tilt); with `edge` a fine line of the same color round it.
  return (
    <View
      style={{
        flex: 1,
        borderRadius: radius,
        backgroundColor: withAlpha(color, edge ? 0.12 : 0.2),
        borderWidth: edge ? StyleSheet.hairlineWidth : 0,
        boxShadow: edge ? `inset 0px 1px 2px ${withAlpha(color, 0.12)}` : undefined,
        borderColor: withAlpha(color, 0.35),
      }}
    />
  );
}

/** The wash laid on inside a control, the same distance in and at the same angle everywhere. */
export function WashIn({ color, insetX = control.washInset, insetY = control.washInset, radius = control.radius - control.washInset + 2, edge = false, marker = false, solid = false, pressed }: { color: string; insetX?: number; insetY?: number; radius?: number; edge?: boolean; marker?: boolean; solid?: boolean; pressed?: string }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: insetX, right: insetX, top: insetY, bottom: insetY, transform: [{ rotate: marker ? MARKER_TILT : control.washTilt }] }}>
      <Wash color={color} edge={edge} marker={marker} solid={solid} radius={radius} />
      {pressed ? <PressTint color={pressed} radius={radius} /> : null}
    </View>
  );
}

function BarItem({ tab, index, slide, barH, onPlace }: { tab: PaperTab; index: number; slide?: SharedValue<number>; barH: number; /** As wide as its words, telling where it came to lie (beside a middle button). */ onPlace?: (e: LayoutChangeEvent) => void }) {
  const theme = useTheme();
  const { colors, typography } = theme;
  // The bar's own ink (dark on cream by day, light engraving at night); the pages you're not on are a softer ink,
  // still plainly readable.
  const { ink, muted, bg } = useBarPaper();
  const on = tab.active || !!tab.primary;
  const off = !!tab.primary && !!tab.disabled && !tab.busy;
  const s = theme.states.accent;
  const { icon: iconSize, label: labelSize } = useBarMetrics();
  const litStyle = useAnimatedStyle(() => ({ opacity: slide ? Math.max(0, 1 - Math.abs(slide.get() - index)) : 1 }));
  // The same line drawing whether you're on the page or not (a filled one turned into a dark blob, worst at night and
  // under a badge): the page you're on is told by full ink, a bold label and its outlined wash.
  // With a picture, the lit copy (laid over the plain one while the pages slide) leaves a gap where it sits, so the
  // picture is drawn once and only the label changes ink.
  const content = (color: string, lit: boolean, overlay = false) => (
    <View style={{ alignItems: 'center', alignSelf: 'stretch', paddingHorizontal: SHADE_GAP * 2, transform: [{ translateY: EVEN }] }}>
      <View>
        {tab.picture ? (
          // The picture takes an icon's room (so its label lines up with the others), sitting on the same line as the
          // icons and standing up out of the top if it's taller.
          <View style={{ height: iconSize, justifyContent: 'flex-end', alignItems: 'center' }}>
            {overlay ? null : <View style={{ marginTop: iconSize - tab.picture.height }}>{tab.picture.node}</View>}
          </View>
        ) : (
          tab.busy ? <View style={{ height: iconSize, justifyContent: 'center' }}><ActivityIndicator size="small" color={color} /></View> : tab.icon === 'speak'
            ? <View style={{ height: iconSize, justifyContent: 'center' }}><ComposerIcon name="speak" color={tab.tint && !tab.primary ? tab.tint : color} size={iconSize} /></View>
            : <Ionicons name={tab.icon} size={iconSize} color={tab.tint && !tab.primary ? tab.tint : color} />
        )}
        {tab.badge ? (
          <View style={{ position: 'absolute', top: -5, right: -11, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: bg }}>
            <Text style={{ color: colors.onFill, fontSize: 10, lineHeight: 12, fontWeight: '700' }}>{tab.badge > 9 ? '9+' : tab.badge}</Text>
          </View>
        ) : null}
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[typography.small, { color, fontSize: labelSize, lineHeight: labelSize + 3, marginTop: 3, alignSelf: 'stretch', textAlign: 'center', fontWeight: lit ? '700' : '600', paddingRight: 0, letterSpacing: 0.3 }]}>
        {/* Android measures a word as wide as itself too short and drops its last letter ("Flashbac"): a hard space each side is what it drops instead. */}
        {onPlace ? `\u00A0${tab.label}\u00A0` : tab.label}
      </Text>
    </View>
  );
  return (
    <Pressable
      onPress={() => {
        tapHaptic();
        tab.onPress();
      }}
      disabled={tab.disabled || tab.busy}
      onLayout={onPlace}
      hitSlop={onPlace ? REACH : undefined}
      accessibilityRole="button"
      accessibilityLabel={tab.accessibilityLabel ?? tab.label}
      accessibilityState={{ selected: tab.active, disabled: tab.disabled, busy: tab.busy }}
      style={({ pressed }) => ({ ...(onPlace ? { flexShrink: 1 } : { flex: 1 }), height: barH, alignItems: 'center', justifyContent: 'center', opacity: tab.primary ? 1 : tab.disabled ? STATES.off : pressed ? STATES.pressed : 1 })}
    >
      {({ pressed }) => (
      <>
      {!slide && on ? <WashIn color={!tab.primary ? ink : off ? s.off : tab.busy ? s.working : pressed ? s.pressed : s.rest} insetX={SHADE_GAP} insetY={SHADE_IN} radius={SHADE_RADIUS} edge={!tab.primary} solid={!!tab.primary} /> : null}
      {slide ? (
        <>
          {content(muted, false)}
          <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, litStyle]}>{content(ink, true, true)}</Animated.View>
        </>
      ) : (
        content(off ? muted : tab.primary ? s.onRest : on ? ink : muted, on)
      )}
      </>
      )}
    </Pressable>
  );
}
