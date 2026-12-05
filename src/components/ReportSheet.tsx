import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { sharingRepository } from '../data/sharingRepository';
import { REPORT_REASONS, reportPerson, type ReportReason } from '../data/social/reports';
import { useTheme } from '../theme';
import { PillButton } from './Buttons';
import { ConfirmSheet } from './ConfirmSheet';
import { Toggle } from './ListParts';
import { useStatusPill } from './StatusPill';

/**
 * Block or report a friend (App Store rule 1.2). `block` (from their profile): blocking is the point, a reason is
 * optional and sends a report too. `report` (a message's long press): a reason, the message's words, and "also block"
 * (on by default). Blocking removes them and ignores everything of theirs until you scan their code again.
 */
export function ReportSheet({ visible, mode, personId, name, excerpt = null, onClose, onBlocked }: {
  visible: boolean;
  mode: 'block' | 'report';
  personId: string;
  name: string;
  /** The words of the message being reported, sent with the report. */
  excerpt?: string | null;
  onClose: () => void;
  /** After a block (e.g. leave their chat). */
  onBlocked?: () => void;
}) {
  const { colors, spacing, typography } = useTheme();
  const statusPill = useStatusPill();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [block, setBlock] = useState(true);
  // Fresh choices every time it opens.
  function close() {
    setReason(null);
    setBlock(true);
    onClose();
  }
  const blocking = mode === 'block' || block;

  async function confirm() {
    close();
    try {
      const why = reason ?? (mode === 'report' ? 'other' : null);
      if (why) await reportPerson(personId, why, excerpt);
      if (blocking) await sharingRepository.block(personId, name);
      statusPill.show(why ? "Thank you. We'll look within a day" : `${name} is blocked`);
      if (blocking) onBlocked?.();
    } catch (error) {
      Alert.alert("That didn't go through", error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <ConfirmSheet
      visible={visible}
      mood="peek"
      title={mode === 'block' ? `Block ${name}?` : `Report ${name}?`}
      message={
        mode === 'block'
          ? `No pages, messages or alerts from ${name}, and they're off your friends. Scan their code again to undo. Want to tell us why? (You don't have to.)`
          : `We read every report within a day. Only the reason and this message are sent: the rest of your chats never leave your phones.`
      }
      confirmLabel={mode === 'block' ? 'Block' : 'Report'}
      confirmIcon={mode === 'block' ? 'hand-left-outline' : 'flag-outline'}
      onConfirm={() => void confirm()}
      onCancel={close}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center', marginTop: spacing.md }}>
        {REPORT_REASONS.map((r) => (
          <PillButton key={r.id} label={r.label} tone={reason === r.id ? 'dark' : 'paper'} onPress={() => setReason(reason === r.id ? null : r.id)} />
        ))}
      </View>
      {mode === 'report' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md }}>
          {/* Caveat is under-measured on Android: the label takes the row's width, not its own. */}
          <Text style={[typography.print, { color: colors.ink, flex: 1 }]}>{`Also block ${name}`}</Text>
          <Toggle value={block} onChange={setBlock} label={`Also block ${name}`} />
        </View>
      ) : null}
    </ConfirmSheet>
  );
}
