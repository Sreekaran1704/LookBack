import { useCouple } from '../hooks/useCouple';
import { blockWords } from '../lib/farewells';
import { tellProblem } from './Notice';
import { useState } from 'react';
import { blockFriend } from '../data/social/postman';
import { Text, View } from 'react-native';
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
  const couple = useCouple();
  const words = blockWords(name, couple.status === 'together' && couple.partner === personId);

  async function confirm() {
    close();
    let blocked = false;
    try {
      const why = reason ?? (mode === 'report' ? 'other' : null);
      // Block first: it's what keeps them safe, and a report that can't be sent (offline) must never stop it.
      if (blocking) await blockFriend(personId, name);
      blocked = blocking;
      if (why) await reportPerson(personId, why, excerpt);
      statusPill.show(why ? 'Reported. We read it within a day' : `${name} is blocked`);
    } catch (error) {
      tellProblem(blocked ? 'reportAfterBlock' : 'report', error);
    } finally {
      if (blocked) onBlocked?.();
    }
  }

  return (
    <ConfirmSheet
      visible={visible}
      title={mode === 'block' ? words.title : `What did ${name} do?`}
      message={mode === 'block' ? `${words.message}\nWant to tell us why?` : 'We read it within a day. We see your reason and this message, nothing else.'}
      danger={mode === 'block'}
      confirmLabel={mode === 'block' ? words.confirm : block ? 'Report and block' : 'Report'}
      cancelLabel={words.cancel}
      confirmIcon={mode === 'block' ? 'hand-left-outline' : 'flag-outline'}
      onConfirm={() => void confirm()}
      onCancel={close}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md }}>
        {REPORT_REASONS.map((r) => (
          <PillButton key={r.id} label={r.label} tone={reason === r.id ? 'dark' : 'paper'} onPress={() => setReason(reason === r.id ? null : r.id)} />
        ))}
      </View>
      {mode === 'report' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md }}>
          {/* Caveat is under-measured on Android: the label takes the row's width, not its own. */}
          <Text style={[typography.print, { color: colors.cardInk, flex: 1 }]}>{`Also block ${name}`}</Text>
          <Toggle value={block} onChange={setBlock} label={`Also block ${name}`} />
        </View>
      ) : null}
    </ConfirmSheet>
  );
}
