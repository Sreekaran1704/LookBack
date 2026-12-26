import { Sheet, SheetActions } from './Sheet';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { PillButton } from './Buttons';
import { ConfirmSheet } from './ConfirmSheet';
import { ListRow } from './ListParts';
import { PersonSeal } from './PersonSeal';
import { unblockPerson } from '../data/social/postman';
import { useMinuteClock } from '../hooks/useCouple';
import { useBlockedPeople } from '../hooks/useSharing';
import { blockedLine } from '../lib/blocking';
import { useTheme } from '../theme';
import type { BlockedPerson } from '../data/sharingRepository';

/**
 * Settings → Blocked: a row (only when someone is blocked) that opens the list: each person, how long until your chats and
 * pages with them are deleted (7 days after blocking), and Unblock.
 */
export function BlockedRow() {
  const blocked = useBlockedPeople();
  const [open, setOpen] = useState(false);
  if (!blocked.length) return null;
  return (
    <>
      <ListRow label="Blocked" value={String(blocked.length)} onPress={() => setOpen(true)} />
      <BlockedSheet visible={open} people={blocked} onClose={() => setOpen(false)} />
    </>
  );
}

function BlockedSheet({ visible, people, onClose }: { visible: boolean; people: readonly BlockedPerson[]; onClose: () => void }) {
  const theme = useTheme();
  const { colors, typography, spacing } = theme;
  const now = useMinuteClock(visible);
  const [unblocking, setUnblocking] = useState<BlockedPerson | null>(null);
  return (
    <>
    <Sheet visible={visible} title="Blocked" onClose={onClose}>
              <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: spacing.md }}>
                {people.map((b) => (
                  <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                    <PersonSeal name={b.name} portrait={b.portrait} size={44} />
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={[typography.print, { color: colors.cardInk }]}>{b.name}</Text>
                      <Text style={[typography.small, { color: colors.cardMuted }]}>{blockedLine(b, now)}</Text>
                    </View>
                    <PillButton label="Unblock" onPress={() => setUnblocking(b)} />
                  </View>
                ))}
              </ScrollView>
      <SheetActions onCancel={onClose} cancelLabel="Done" />
    </Sheet>
      <ConfirmSheet
        visible={!!unblocking}
        title={`Unblock ${unblocking?.name ?? ''}?`}
        message={unblocking?.forgottenAt ? 'They can reach you again, starting from an empty chat.' : 'They can reach you again, and your chats and pages are all still there.'}
        confirmLabel="Unblock"
        onConfirm={() => {
          const b = unblocking;
          setUnblocking(null);
          if (b) void unblockPerson(b.id);
          if (people.length <= 1) onClose();
        }}
        onCancel={() => setUnblocking(null)}
      />
    </>
  );
}
