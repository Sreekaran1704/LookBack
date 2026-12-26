import { ScrollView, Text, View } from 'react-native';
import { useTheme } from '../theme';
import type { IconName } from './Buttons';
import { Sheet, SheetActions } from './Sheet';

interface Props {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  confirmIcon?: IconName;
  cancelLabel?: string;
  /** The action deletes, removes or cuts off something: its button is red, not the accent. */
  danger?: boolean;
  /** Only the quiet button (something is under way, or there's nothing to decide). */
  single?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onDismiss?: () => void;
  /** Choices asked with the question (the report sheet's reasons), between the words and the buttons. */
  children?: React.ReactNode;
}

/**
 * A question (or, with `single`, a notice) instead of a system dialog: only the words and the answers, nothing decorating a
 * decision. Tapping outside or the back button is the same as the quiet answer.
 */
export function ConfirmSheet({ visible, title, message, confirmLabel, confirmIcon, cancelLabel = 'Cancel', danger = false, single = false, onConfirm, onCancel, onDismiss = onCancel, children }: Props) {
  const { colors, spacing, typography } = useTheme();
  return (
    <Sheet visible={visible} title={title} onClose={onDismiss} closeLabel={onDismiss === onCancel ? cancelLabel : 'Close'}>
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingBottom: spacing.sm }} keyboardShouldPersistTaps="handled">
        {/* One thought a paragraph: what happens now, then what happens later (the part to remember, so it comes last). */}
        <View style={{ gap: spacing.sm }}>
          {message.split('\n').map((part) => <Text key={part} style={[typography.caption, { color: colors.cardMuted }]}>{part}</Text>)}
        </View>
        {children}
      </ScrollView>
      <SheetActions onCancel={onCancel} cancelLabel={cancelLabel} label={single ? undefined : confirmLabel} icon={confirmIcon} danger={danger} onPress={onConfirm} />
    </Sheet>
  );
}
