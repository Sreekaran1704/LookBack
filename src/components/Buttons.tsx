import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps , ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { grain, control, useTheme } from '../theme';
import { Stitches, WashIn } from './PaperTabs';
import { Texture } from './scrapbook/Texture';
import { PressableScale } from './PressableScale';
import { HAND_TAIL } from './Screen';

export type IconName = ComponentProps<typeof Ionicons>['name'];

interface CircleButtonProps {
  icon: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  /** Shadow tint (a year color). */
  tint?: string;
}

/** A round paper disc with a soft tinted shadow (back, add, settings…). Stays paper-light in dark mode. */
export function CircleButton({ icon, onPress, accessibilityLabel, tint }: CircleButtonProps) {
  const theme = useTheme();
  const { colors, sizes } = theme;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={sizes.hitSlop}
      style={[
        styles.circle,
        {
          width: sizes.circleButton,
          height: sizes.circleButton,
          borderRadius: sizes.circleButton / 2,
          backgroundColor: colors.control,
          boxShadow: theme.shadow(tint, 0.8),
        },
      ]}
    >
      <Ionicons name={icon} size={sizes.icon} color={colors.cardInk} />
    </PressableScale>
  );
}

export type PillTone = 'paper' | 'dark' | 'red';

interface PillButtonProps {
  /** A drawing of its own in the icon's place (Miss you's heart). */
  mark?: ReactNode;
  label: string;
  icon?: IconName;
  tone?: PillTone;
  /** Tall, full-width call to action. */
  large?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** A sticker pill: this color with white text and a white die-cut edge (overrides `tone`). */
  color?: string;
  /** Share a row equally with the buttons next to it. */
  grow?: boolean;
  /** With `color`: a quiet sticker, white with a colored edge and colored text (for cautious actions). */
  outline?: boolean;
  /** Working on it: softer, with a turning wheel, not switched off. */
  busy?: boolean;
  /** Said to your partner: it beats like a heart when pressed. */
  love?: boolean;
}

/**
 * Pill: paper by default, `dark` (solid wine) for the main action, `red` (solid) for one that deletes or removes.
 * Without onPress it's a static badge.
 */
export function PillButton({ label, icon, tone = 'paper', large = false, onPress, disabled, accessibilityLabel, color, grow = false, outline = false, busy = false, love = false, mark }: PillButtonProps) {
  const theme = useTheme();
  const { colors, sizes, spacing, typography } = theme;
  // The same stitched cream paper as the bar and every other control; the main action is solid wine set into it (the
  // capsule stays pale by lamplight, so wine reads in both tones), a status is marked with a highlighter wash.
  const s = tone === 'red' ? theme.states.danger : theme.states.accent;
  const solid = !color && (tone === 'dark' || tone === 'red');
  const off = !!disabled && !busy;
  const wash = color ? (outline ? null : color) : solid ? (off ? s.off : busy ? s.working : s.rest) : null;
  const ink = solid ? (off ? s.onOff : s.onRest) : color && outline ? color : colors.cardInk;
  const content = (
    <>
      <Texture kind="paper" opacity={grain(0.5, theme.dark)} radius={control.radius} />
      <Stitches />
      {wash ? <WashIn color={wash} solid={solid} pressed={solid ? s.pressed : undefined} /> : null}
      {busy ? <ActivityIndicator size="small" color={ink} /> : mark ? mark : icon ? <Ionicons name={icon} size={large ? sizes.icon - 2 : sizes.iconSmall + 1} color={ink} /> : null}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[typography.small, { color: ink, fontWeight: '700', flexShrink: 1, paddingRight: 0 }, (large || grow) && !icon && !mark ? styles.fill : null]}>
        {/* The tail: Android under-measures the hand and would drop the last word ("Reply to your past"). */}
        {label}{HAND_TAIL}
      </Text>
    </>
  );
  const style = [
    styles.pill,
    {
      minHeight: control.height,
      paddingHorizontal: spacing.gutter,
      gap: spacing.sm,
      borderRadius: control.radius,
      backgroundColor: colors.panel,
      boxShadow: theme.shadow(undefined, 0.8),
    },
    grow ? styles.grow : large ? styles.stretch : styles.hug,
  ];

  if (!onPress) {
    return (
      <View style={style} accessibilityLabel={accessibilityLabel ?? label}>
        {content}
      </View>
    );
  }
  return (
    <PressableScale love={love} onPress={onPress} disabled={disabled || busy} fadeOff={off && !solid} accessibilityRole="button" accessibilityState={{ disabled: off, busy }} accessibilityLabel={accessibilityLabel ?? label} style={style}>
      {content}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  hug: { alignSelf: 'flex-start' },
  stretch: { alignSelf: 'stretch' },
  // A shrink-wrapped label in a wide pill loses its last word on Android ("Wear on" for "Wear on portrait").
  fill: { flex: 1, textAlign: 'center' },
  grow: { flex: 1, paddingHorizontal: 12 },
});
