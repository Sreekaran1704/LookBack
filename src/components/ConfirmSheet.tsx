import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Modal } from './AppColumn';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { sheetIn } from './transitions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, withAlpha } from '../theme';
import { PillButton, type IconName } from './Buttons';
import { HAND_TAIL, Panel } from './Screen';
import { Buddy, type BuddyMood } from './scrapbook/Buddy';

interface Props {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  confirmIcon?: IconName;
  cancelLabel?: string;
  mood?: BuddyMood;
  /** Only the quiet button (something is under way, or there's nothing to decide). */
  single?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onDismiss?: () => void;
  /** Choices asked with the question (the report sheet's reasons), between the words and the buttons. */
  children?: React.ReactNode;
}

/**
 * A question asked on paper instead of a system dialog: a diary page on the dimmed leather, the diary's stamp
 * resting on its top edge, and two buttons (the quiet one keeps things as they are). Tapping outside or the back
 * button is the same as the quiet one.
 */
export function ConfirmSheet({ visible, title, message, confirmLabel, confirmIcon, cancelLabel = 'Cancel', mood = 'peek', single = false, onConfirm, onCancel, onDismiss = onCancel, children }: Props) {
  const theme = useTheme();
  const { colors, spacing, sizes, typography } = theme;
  const reduceMotion = useReducedMotion();
  const stamp = sizes.buddy * 0.9;
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'} statusBarTranslucent navigationBarTranslucent onRequestClose={onDismiss}>
      {/* The dimmed page fades in and out with the dialog (the Modal's fade); the card eases up into place. */}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.55) }]}>
        <Pressable accessibilityLabel={onDismiss === onCancel ? cancelLabel : 'Close'} onPress={onDismiss} style={StyleSheet.absoluteFill} />
        {/* At the foot like every other sheet, in reach of the thumb. */}
        <View pointerEvents="box-none" style={[styles.foot, { paddingHorizontal: spacing.gutter, paddingBottom: insets.bottom + spacing.lg }]}>
          {/* Eases up a little and settles, no bounce: a springy zoom on a question felt jarring. */}
          <Animated.View
            entering={sheetIn(reduceMotion)}
            style={{ alignSelf: 'stretch' }}
          >
            {/* The diary's cassette, set down on the page's top edge, half over it. */}
            <View style={{ alignItems: 'center', marginBottom: -stamp * 0.3, zIndex: 2 }}>
              <Buddy mood={mood === 'peek' ? 'happy' : mood} size={stamp} entrance={false} />
            </View>
            <Panel seed="confirm" style={{ paddingTop: stamp * 0.4 }}>
              <Text style={[typography.heading, { color: colors.ink, textAlign: 'center', alignSelf: 'stretch' }]}>
                {title}
                {HAND_TAIL}
              </Text>
              <Text style={[typography.caption, { color: colors.inkMuted, marginTop: spacing.sm, textAlign: 'center', alignSelf: 'stretch' }]}>{message}</Text>
              {children}
              <View style={[styles.row, { gap: spacing.md, marginTop: spacing.lg, marginBottom: spacing.sm }]}>
                {/* The buttons say plainly what happens (the user's review): the warmth stays in the title and the words above. */}
                <PillButton label={cancelLabel} grow onPress={onCancel} />
                {single ? null : <PillButton label={confirmLabel} icon={confirmIcon} tone="dark" grow onPress={onConfirm} />}
              </View>
            </Panel>
          </Animated.View>
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  foot: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  row: { flexDirection: 'row' },
});
