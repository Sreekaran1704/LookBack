import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Modal } from './AppColumn';
import { PillButton } from './Buttons';
import { ConfirmSheet } from './ConfirmSheet';
import { ListRow } from './ListParts';
import { PersonSeal } from './PersonSeal';
import { Panel } from './Screen';
import { sheetIn } from './transitions';
import { unblockPerson } from '../data/social/postman';
import { useMinuteClock } from '../hooks/useCouple';
import { useBlockedPeople } from '../hooks/useSharing';
import { blockedLine } from '../lib/blocking';
import { useTheme, withAlpha } from '../theme';
import type { BlockedPerson } from '../data/sharingRepository';

/**
 * You → Blocked: a row (only when someone is blocked) that opens the list: each person, how long until your chats and
 * pages with them are deleted (7 days after blocking), and Unblock.
 */
export function BlockedRow() {
  const blocked = useBlockedPeople();
  const [open, setOpen] = useState(false);
  if (!blocked.length) return null;
  return (
    <>
      <ListRow icon="ban-outline" label="Blocked" value={String(blocked.length)} onPress={() => setOpen(true)} />
      <BlockedSheet visible={open} people={blocked} onClose={() => setOpen(false)} />
    </>
  );
}

function BlockedSheet({ visible, people, onClose }: { visible: boolean; people: readonly BlockedPerson[]; onClose: () => void }) {
  const theme = useTheme();
  const { colors, typography, spacing } = theme;
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const now = useMinuteClock(visible);
  const [unblocking, setUnblocking] = useState<BlockedPerson | null>(null);
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.55) }]}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill} />
        <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: spacing.gutter, paddingBottom: insets.bottom + spacing.lg }}>
          <Animated.View entering={sheetIn(reduce)}>
            <Panel seed="blocked" style={{ gap: spacing.md, maxHeight: 520 }}>
              <Text accessibilityRole="header" style={[typography.heading, { color: colors.ink, textAlign: 'center' }]}>Blocked</Text>
              <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: spacing.md }}>
                {people.map((b) => (
                  <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                    <PersonSeal name={b.name} portrait={b.portrait} size={44} />
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={[typography.print, { color: colors.ink }]}>{b.name}</Text>
                      <Text style={[typography.small, { color: colors.inkMuted }]}>{blockedLine(b, now)}</Text>
                    </View>
                    <PillButton label="Unblock" onPress={() => setUnblocking(b)} />
                  </View>
                ))}
              </ScrollView>
              <PillButton label="Done" large grow onPress={onClose} />
            </Panel>
          </Animated.View>
        </View>
      </View>
      <ConfirmSheet
        visible={!!unblocking}
        title={`Unblock ${unblocking?.name ?? ''}?`}
        message={unblocking?.forgottenAt ? 'They go back to your friends. Your old chats and pages were deleted.' : 'They go back to your friends, with your chats and pages.'}
        confirmLabel="Unblock"
        onConfirm={() => {
          const b = unblocking;
          setUnblocking(null);
          if (b) void unblockPerson(b.id);
          if (people.length <= 1) onClose();
        }}
        onCancel={() => setUnblocking(null)}
      />
    </Modal>
  );
}
