import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { grain, useTheme, withAlpha } from '../theme';
import { Modal } from './AppColumn';
import type { IconName } from './Buttons';
import { KeyboardRoom } from './KeyboardRoom';
import { Stitches } from './PaperTabs';
import { PressableScale, PressTint } from './PressableScale';
import { Texture } from './scrapbook/Texture';
import { sheetIn } from './transitions';

/**
 * The one sheet: every question, notice and picker in the app comes up on it. A round card a step lighter than the page, low
 * on the screen where the thumb is, its question on top and its answers (`SheetActions`) at the foot; the page dims behind
 * it and a tap there is the same as the quiet answer. It rides up with the keyboard and never grows past the screen.
 */
export function Sheet({ visible, title, onClose, closeLabel = 'Close', children }: { visible: boolean; title: string; onClose: () => void; closeLabel?: string; children: ReactNode }) {
  const theme = useTheme();
  const { colors, spacing, typography, radii } = theme;
  const reduceMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const radius = radii.card * 1.5;
  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'} statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {visible ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.6) }]}>
          <Pressable accessibilityLabel={closeLabel} onPress={onClose} style={StyleSheet.absoluteFill} />
          <KeyboardRoom pointerEvents="box-none" style={{ flex: 1 }}>
            <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: spacing.sm, paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.sm }}>
              <Animated.View entering={sheetIn(reduceMotion)} style={{
                maxHeight: '100%', padding: spacing.lg, gap: spacing.md, borderRadius: radius, overflow: 'hidden', backgroundColor: colors.raised,
                borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(colors.gilt, 0.35), boxShadow: theme.shadow(undefined, 3),
              }}>
                <Texture kind="paper" opacity={grain(0.45, theme.dark)} radius={radius} />
                <Text accessibilityRole="header" style={[typography.heading, { color: colors.cardInk }]}>{title}</Text>
                {children}
              </Animated.View>
            </View>
          </KeyboardRoom>
        </View>
      ) : null}
    </Modal>
  );
}

/** A button's words held on one line: Android measures them a hair too narrow, and an ordinary space let the last word drop to a line nobody sees ("Remove" for "Remove audio"). */
const unbroken = (label: string) => `\u00A0${label.replace(/ /g, '\u00A0')}\u00A0`;

/** Letters that still fit half the sheet; a longer answer ("Yes, delete my account") takes the full width. */
const LONG_ANSWER = 16;

/**
 * A sheet's answers: the quiet one a stitched capsule, the other filled with the accent (red when it deletes or ends
 * something). Without `label`, only the quiet one.
 */
export function SheetActions({ onCancel, cancelLabel = 'Cancel', label, icon, onPress, disabled, busy = false, danger = false }: {
  onCancel: () => void; cancelLabel?: string; label?: string; icon?: IconName; onPress?: () => void; disabled?: boolean; danger?: boolean;
  /** Working on it: it keeps its color, softer, with a turning wheel, so it doesn't look switched off. */
  busy?: boolean;
}) {
  const theme = useTheme();
  const { colors, typography, control, spacing, sizes } = theme;
  const h = control.height + spacing.xs;
  // Red is never the only sign that this one can't be undone.
  const sign = icon ?? (danger ? 'alert-circle-outline' : undefined);
  const long = (label?.length ?? 0) > LONG_ANSWER;
  const place = long ? null : styles.half;
  const text = [typography.label, { textAlign: 'center' as const, flexShrink: 1 }];
  const s = danger ? theme.states.danger : theme.states.accent;
  const off = !!disabled && !busy;
  const ink = off ? s.onOff : s.onRest;
  return (
    <View style={{ flexDirection: long ? 'column-reverse' : 'row', gap: spacing.sm, marginTop: spacing.xs }}>
      <PressableScale onPress={onCancel} accessibilityRole="button" accessibilityLabel={cancelLabel} style={place}>
        <View style={[styles.capsule, { height: h, borderRadius: h / 2, paddingHorizontal: spacing.md, backgroundColor: colors.panel, boxShadow: theme.shadow(undefined, 1) }]}>
          <Texture kind="paper" opacity={grain(0.5, theme.dark)} radius={h / 2} />
          <Stitches radius={h / 2} />
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[text, { color: colors.cardInk }]}>{unbroken(cancelLabel)}</Text>
        </View>
      </PressableScale>
      {label ? (
        <PressableScale love={!danger} fadeOff={false} onPress={onPress} disabled={disabled || busy} accessibilityState={{ disabled: off, busy }} accessibilityRole="button" accessibilityLabel={label} style={place}>
          <View style={[styles.capsule, { height: h, borderRadius: h / 2, paddingHorizontal: spacing.md, gap: spacing.sm, backgroundColor: off ? s.off : busy ? s.working : s.rest, ...(off || busy ? null : theme.lit(1)) }]}>
            <PressTint color={s.pressed} radius={h / 2} />
            {busy ? <ActivityIndicator size="small" color={ink} /> : sign ? <Ionicons name={sign} size={sizes.iconSmall + 2} color={ink} /> : null}
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[text, { color: ink }]}>{unbroken(label)}</Text>
          </View>
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  half: { flex: 1 },
  capsule: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
