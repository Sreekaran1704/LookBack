import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, Fragment, useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { tapHaptic } from '../lib/haptics';
import { useTheme, withAlpha } from '../theme';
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
        <Texture kind="paper" opacity={0.4} radius={radii.card} />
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
    <View style={{ marginBottom: spacing.md, gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 24 }}>
        <Text numberOfLines={1} style={[typography.stamp, { color: colors.onDeskMuted, flex: 1 }]} accessibilityRole="header">{title.toUpperCase()}</Text>
        {action ? (
          <PressableScale onPress={action.onPress} accessibilityRole="button" accessibilityLabel={action.label} hitSlop={10}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <Text style={[typography.small, { color: colors.giltBright }]}>{action.label}</Text>
              <Ionicons name="chevron-forward" size={sizes.iconSmall - 2} color={colors.giltBright} />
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

/** A labelled card of rows, a hairline between each. */
export function ListGroup({ title, note, children }: { title?: string; note?: string; children: ReactNode }) {
  const { colors, spacing, typography } = useTheme();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View>
      {title ? <SectionLabel title={title} /> : null}
      <PaperCard style={{ paddingHorizontal: spacing.lg }}>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.ruleLine, marginLeft: ICON_BADGE + spacing.md }} /> : null}
            {row}
          </Fragment>
        ))}
      </PaperCard>
      {note ? <Text style={[typography.small, { color: colors.onDeskMuted, paddingHorizontal: spacing.sm, paddingTop: spacing.sm }]}>{note}</Text> : null}
    </View>
  );
}

const ICON_BADGE = 34;

/**
 * One row: an icon on an ink disc, the label (with an optional line under it), and on the right a value and a chevron
 * when it opens something, or any control (`right`, e.g. a `Toggle`).
 */
export function ListRow({ icon, label, sub, value, onPress, right, toggle }: {
  icon: IconName; label: string; sub?: string; value?: string; onPress?: () => void; right?: ReactNode;
  toggle?: { checked: boolean; busy: boolean; disabled: boolean; onChange: (next: boolean) => void };
}) {
  const { colors, typography, spacing, sizes } = useTheme();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: sizes.rowHeight + 6, paddingVertical: spacing.sm }}>
      {/* A light disc: a soft wash of ink with an ink icon (solid ink discs made every row heavy). */}
      <View style={{ width: ICON_BADGE, height: ICON_BADGE, borderRadius: ICON_BADGE / 2, backgroundColor: withAlpha(colors.ink, 0.07), alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={sizes.iconSmall + 2} color={colors.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[typography.print, { color: colors.ink }]}>{label}</Text>
        {sub ? <Text style={[typography.small, { color: colors.inkMuted }]}>{sub}</Text> : null}
      </View>
      {value ? <Text numberOfLines={1} style={[typography.small, { color: colors.inkMuted, maxWidth: '45%', textAlign: 'right' }]}>{value}</Text> : null}
      {toggle ? <ToggleMark value={toggle.checked} /> : right ?? (onPress ? <Ionicons name="chevron-forward" size={sizes.iconSmall} color={colors.inkMuted} /> : null)}
    </View>
  );
  if (toggle) {
    return (
      <Pressable accessibilityRole="switch" accessibilityLabel={label}
        accessibilityState={{ checked: toggle.checked, busy: toggle.busy, disabled: toggle.disabled }}
        disabled={toggle.disabled} onPress={() => { tapHaptic(); toggle.onChange(!toggle.checked); }}>
        {body}
      </Pressable>
    );
  }
  if (!onPress) return body;
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={value ? `${label}, ${value}` : label}>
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
  // In the diary's gilt, like its other controls (an ink-brown track didn't belong): off a pale gilt wash with a gilt
  // rim, on solid gilt. No check in the knob (the user's call).
  // Colours worked out here, not inside the animated style (a plain JS call there crashes on the UI thread).
  // Couple view: wine leather on the blush cards (the pink accent on pink was hard to see).
  const tone = theme.couple?.cover ?? colors.gilt;
  const off = withAlpha(tone, theme.couple ? 0.12 : 0.16);
  const offEdge = withAlpha(tone, theme.couple ? 0.7 : 0.6);
  const gilt = tone;
  // A light rim when on, in couple view, so it also reads on the deep rose page (Home's share switch).
  const onEdge = theme.couple ? withAlpha('#FFFFFF', 0.6) : gilt;
  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.get(), [0, 1], [off, gilt]),
    borderColor: interpolateColor(on.get(), [0, 1], [offEdge, onEdge]),
  }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: on.get() * (TRACK_W - KNOB - 6) }] }));
  return (
    <Animated.View style={[{ width: TRACK_W, height: KNOB + 6, borderRadius: KNOB, padding: 1.5, borderWidth: 1.5 }, track]}>
      <Animated.View style={[{ width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: colors.paperWhite,
        boxShadow: `0px 1px 2px ${withAlpha(colors.ink, 0.35)}` }, knob]} />
    </Animated.View>
  );
}

const TRACK_W = 50;
const KNOB = 24;
