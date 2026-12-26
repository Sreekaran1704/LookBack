import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MONTH_DAYS, MONTHS } from '../lib/birthday';
import { useTheme } from '../theme';
import { Sheet, SheetActions } from './Sheet';
import { Wheel } from './TimeSheet';

export function BirthdaySheet({ birthday, onSet, onClose }: {
  birthday?: string; onSet: (value: string | null) => void; onClose: () => void;
}) {
  const { colors, spacing, typography } = useTheme();
  const [month, setMonth] = useState(birthday ? Number(birthday.slice(0, 2)) - 1 : 0);
  const [day, setDay] = useState(birthday ? Number(birthday.slice(3)) - 1 : 0);
  const days = Array.from({ length: MONTH_DAYS[month]! }, (_, i) => String(i + 1));
  const number = (index: number) => String(index + 1).padStart(2, '0');
  return (
    <Sheet visible title="Your birthday" onClose={onClose} closeLabel="Cancel">
      <Text style={[typography.caption, { color: colors.cardMuted }]}>Only the month and day go on your character.</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
        <Wheel items={MONTHS} index={month} width={100} label="Month" small onChange={next => {
          setMonth(next);
          setDay(d => Math.min(d, MONTH_DAYS[next]! - 1));
        }} />
        <Wheel key={month} items={days} index={day} width={88} label="Day" onChange={setDay} />
      </View>
      {birthday ? (
        <Pressable accessibilityRole="button" onPress={() => onSet(null)} hitSlop={spacing.sm} style={{ alignSelf: 'stretch' }}>
          <Text style={[typography.label, { textAlign: 'center', color: colors.warn }]}>Remove birthday</Text>
        </Pressable>
      ) : null}
      <SheetActions onCancel={onClose} label="Set" icon="checkmark" onPress={() => onSet(`${number(month)}-${number(day)}`)} />
    </Sheet>
  );
}
