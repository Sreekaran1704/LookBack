import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, Fragment, useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { tapHaptic } from '../lib/haptics';
import { grain, useTheme, withAlpha } from '../theme';
import type { IconName } from './Buttons';
import { PressableScale } from './PressableScale';
import { Raster } from './scrapbook/Raster';
import { Texture } from './scrapbook/Texture';
import { EASE_OUT } from './transitions';

/**
 * The calm pieces Home and You are built from, so both read as one designed page instead of a pile of different
 * objects: a quiet section label, one paper card material, and grouped rows like a phone's settings (icon, label,
 * value, chevron or switch).
 */

/** One paper card: the panel colour with a fine paper grain, rounded, lifted a little. Still, so it's a texture. */
export function PaperCard({ children, style, raster = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; raster?: boolean }) {
  const theme = useTheme();
  const { colors, radii } = theme;
  return (
    <Raster enabled={raster}>
      <View style={[{ borderRadius: radii.card, backgroundColor: colors.panel, boxShadow: theme.shadow(undefined, 1), overflow: 'hidden' }, style]}>
        <Texture kind="paper" opacity={grain(0.4, theme.dark)} radius={radii.card} />
        {children}
      </View>
    </Raster>
  );
}

/**
 * A section's small printed label in spaced capitals ("FROM YOUR PAST SELF"), with an optional detail or link on the
 * right and an optional quiet line under it.
 */
export function SectionLabel({ title, detail, action, note }: { title: string; detail?: string; action?: { label: string; onPress: () => void }; note?: string }) {
  const { colors, typography, spacing, sizes } = useTheme();
  return (
    <View style={{ marginBottom: spacing.md, gap: spacing.xxs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: typography.small.lineHeight }}>
        <Text numberOfLines={1} style={[typography.stamp, { color: colors.onDeskMuted, flex: 1 }]} accessibilityRole="header">{title.toUpperCase()}</Text>
        {action ? (
          <PressableScale onPress={action.onPress} accessibilityRole="button" accessibilityLabel={action.label} hitSlop={10}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <Text style={[typography.small, { color: colors.primary }]}>{action.label}</Text>
              <Ionicons name="chevron-forward" size={sizes.iconSmall - 2} color={colors.primary} />
            </View>
          </PressableScale>
        ) : detail ? (
          <Text numberOfLines={1} style={[typography.small, { color: colors.onDeskMuted }]}>{detail}</Text>
        ) : null}
      </View>
      {note ? <Text style={[typography.caption, { color: colors.onDeskMuted }]}>{note}</Text> : null}
    </View>
  );
}

/** The hairline between two rows. */
export function RowLine({ inset = 0 }: { inset?: number }) {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.cardLine, marginLeft: inset }} />;
}

/** A labelled card of rows, a hairline between each. `plain`: its rows are words only (things you set), so the hairlines start at the words; rows that open a place of the app have its picture. */
export function ListGroup({ title, note, plain = false, pictured = false, children }: { title?: string; note?: string; plain?: boolean; /** Its rows show the thing itself (`picture`). */ pictured?: boolean; children: ReactNode }) {
  const { colors, spacing, typography } = useTheme();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View>
      {title ? <SectionLabel title={title} /> : null}
      <PaperCard style={{ paddingHorizontal: spacing.lg }}>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 ? <RowLine inset={plain ? 0 : (pictured ? PICTURE : ICON_BADGE) + spacing.md} /> : null}
            {row}
          </Fragment>
        ))}
      </PaperCard>
      {note ? <Text style={[typography.small, { color: colors.onDeskMuted, paddingHorizontal: spacing.sm, paddingTop: spacing.sm }]}>{note}</Text> : null}
    </View>
  );
}

const ICON_BADGE = 34;
/** The width a thing's own picture gets in a row. */
export const PICTURE = 56;

/**
 * One row: an icon on an ink disc, the label (with an optional line under it), and on the right a value and a chevron
 * when it opens something, or any control (`right`, e.g. a `Toggle`).
 */
export function ListRow({ icon, label, hint, sub, value, onPress, right, toggle, danger = false, picture, wrong = false }: {
  /** The thing itself, small, instead of an icon. */ picture?: ReactNode; /** `value` says something is wrong: a sign and red words. */ wrong?: boolean;
  /** Left out on a page of words only. */ icon?: IconName; /** Deletes something: red, with a sign of its own in `right`. */ danger?: boolean; label: string; /** What it does, for screen readers only. */ hint?: string; sub?: string; value?: string; onPress?: () => void; right?: ReactNode;
  toggle?: { checked: boolean; busy: boolean; disabled: boolean; onChange: (next: boolean) => void };
}) {
  const { colors, typography, spacing, sizes } = useTheme();
  const spoken = hint ? `${label}, ${hint}` : label;
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: picture === undefined ? sizes.rowHeight + 6 : PICTURE + spacing.lg, paddingVertical: spacing.sm }}>
      {/* A light disc: a soft wash of ink with an ink icon (solid ink discs made every row heavy). */}
      {picture !== undefined ? <View pointerEvents="none" style={{ width: PICTURE, alignItems: 'center' }}>{picture}</View> : icon ? <View style={{ width: ICON_BADGE, height: ICON_BADGE, borderRadius: ICON_BADGE / 2, backgroundColor: withAlpha(colors.cardInk, 0.07), alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={sizes.iconSmall + 2} color={colors.cardInk} />
      </View> : null}
      <View style={{ flex: 1 }}>
        <Text style={[typography.print, { color: danger ? colors.warn : colors.cardInk }]}>{label}</Text>
        {sub ? <Text style={[typography.small, { color: colors.cardMuted }]}>{sub}</Text> : null}
      </View>
      {value && wrong ? <Ionicons name="alert-circle" size={sizes.iconSmall} color={colors.warn} style={{ marginRight: -spacing.sm }} /> : null}
      {value ? <Text numberOfLines={1} style={[typography.small, { color: wrong ? colors.warn : colors.cardMuted, maxWidth: '45%', textAlign: 'right' }]}>{value}</Text> : null}
      {toggle ? <ToggleMark value={toggle.checked} /> : right ?? (onPress ? <Ionicons name="chevron-forward" size={sizes.iconSmall} color={colors.cardMuted} /> : null)}
    </View>
  );
  if (toggle) {
    return (
      <Pressable accessibilityRole="switch" accessibilityLabel={spoken}
        accessibilityState={{ checked: toggle.checked, busy: toggle.busy, disabled: toggle.disabled }}
        disabled={toggle.disabled} onPress={() => { tapHaptic(); toggle.onChange(!toggle.checked); }}>
        {body}
      </Pressable>
    );
  }
  if (!onPress) return body;
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={value ? `${spoken}, ${value}` : spoken}>
      {body}
    </PressableScale>
  );
}

/** An on/off switch: an ink track when on, a pale one when off, the knob sliding across. */
export function Toggle({ value, onChange, label }: { value: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} accessibilityLabel={label} hitSlop={8}
      onPress={() => { tapHaptic(); onChange(!value); }}>
      <ToggleMark value={value} />
    </Pressable>
  );
}

function ToggleMark({ value }: { value: boolean }) {
  const theme = useTheme();
  const { colors } = theme;
  const reduce = useReducedMotion();
  const on = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    on.set(reduce ? (value ? 1 : 0) : withTiming(value ? 1 : 0, { duration: 220, easing: EASE_OUT }));
  }, [value, reduce, on]);
  // On is the paper's own ink (`switchOn`), not the button's accent; off is only the card's ink, quiet. No check in the knob (the user's call).
  // Colours worked out here, not inside the animated style (a plain JS call there crashes on the UI thread).
  const tone = theme.states.on.track;
  const off = withAlpha(colors.cardInk, 0.1);
  const offEdge = withAlpha(colors.cardInk, 0.4);
  const gilt = tone;
  const onEdge = gilt;
  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.get(), [0, 1], [off, gilt]),
    borderColor: interpolateColor(on.get(), [0, 1], [offEdge, onEdge]),
  }));
  const knobOff = theme.dark ? colors.cardMuted : colors.paperWhite;
  const knobOn = theme.states.on.knob;
  const knob = useAnimatedStyle(() => ({
    transform: [{ translateX: on.get() * (TRACK_W - KNOB - 6) }],
    backgroundColor: interpolateColor(on.get(), [0, 1], [knobOff, knobOn]),
  }));
  return (
    <Animated.View style={[{ width: TRACK_W, height: KNOB + 6, borderRadius: KNOB, padding: 1.5, borderWidth: 1.5 }, track]}>
      <Animated.View style={[{ width: KNOB, height: KNOB, borderRadius: KNOB / 2,
        boxShadow: `0px 1px 2px ${withAlpha(colors.shadowBase, 0.35)}` }, knob]} />
    </Animated.View>
  );
}

const TRACK_W = 50;
const KNOB = 24;
