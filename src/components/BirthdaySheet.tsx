import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Modal } from './AppColumn';
import { MONTH_DAYS, MONTHS } from '../lib/birthday';
import { useTheme, withAlpha } from '../theme';
import { PillButton } from './Buttons';
import { Wheel } from './TimeSheet';

export function BirthdaySheet({ birthday, onSet, onClose }: {
  birthday?: string; onSet: (value: string | null) => void; onClose: () => void;
}) {
  const { colors, typography } = useTheme();
  const [month, setMonth] = useState(birthday ? Number(birthday.slice(0, 2)) - 1 : 0);
  const [day, setDay] = useState(birthday ? Number(birthday.slice(3)) - 1 : 0);
  const days = Array.from({ length: MONTH_DAYS[month]! }, (_, i) => String(i + 1));
  const number = (index: number) => String(index + 1).padStart(2, '0');
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 16, backgroundColor: '#141C2A99' }}>
        <Pressable accessibilityLabel="Cancel" onPress={onClose} style={StyleSheet.absoluteFill} />
        <ScrollView style={{ flexGrow: 0, maxWidth: 390, alignSelf: 'center', width: '100%', borderRadius: 24, backgroundColor: colors.panel }}
          contentContainerStyle={{ padding: 18, gap: 8 }}>
          <Text style={[typography.heading, { color: colors.ink, textAlign: 'center' }]}>Your birthday</Text>
          <Text style={[typography.caption, { color: colors.inkMuted, textAlign: 'center' }]}>Only the month and day go on your stamp.</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
            <View pointerEvents="none" style={{ position: 'absolute', width: '90%', height: 52, borderRadius: 26, backgroundColor: withAlpha(colors.gilt, 0.16) }} />
            <Wheel items={MONTHS} index={month} width={100} label="Month" small onChange={next => {
              setMonth(next);
              setDay(d => Math.min(d, MONTH_DAYS[next]! - 1));
            }} />
            <Wheel key={month} items={days} index={day} width={88} label="Day" onChange={setDay} />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PillButton label="Cancel" grow onPress={onClose} />
            <PillButton label="Set" tone="dark" grow onPress={() => onSet(`${number(month)}-${number(day)}`)} />
          </View>
          {birthday && <Pressable accessibilityRole="button" onPress={() => onSet(null)} style={{ padding: 12 }}>
            <Text style={[typography.label, { textAlign: 'center', color: colors.wax }]}>Remove birthday</Text>
          </Pressable>}
        </ScrollView>
      </View>
    </Modal>
  );
}
