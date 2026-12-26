import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { settingsRepository } from '../data';
import { useProfile, useToday } from '../hooks/useData';
import { readBirthday } from '../lib/birthday';
import { capsuleDate, LATER, LATER_YEARS, opensOnPresets } from '../lib/capsule';
import { addDays, shiftYears, type LocalDate } from '../lib/dates';
import { selectHaptic } from '../lib/haptics';
import { useTheme } from '../theme';
import { BirthdaySheet } from './BirthdaySheet';
import { MonthPicker } from './MonthPicker';
import { tellProblem } from './Notice';
import { PressableScale } from './PressableScale';
import { Sheet, SheetActions } from './Sheet';

/** The last question before a letter for later is sealed: its day. Each answer shows the date it means, and the button says the whole promise. */
export function LaterDaySheet({ onSeal, onClose }: { onSeal: (day: LocalDate) => void; onClose: () => void }) {
  const theme = useTheme();
  const { colors, spacing, typography, radii, sizes } = theme;
  const today = useToday();
  const tomorrow = addDays(today, 1);
  const { data: profile } = useProfile();
  const [told, setTold] = useState<string | null>(null);
  const birthday = told ?? readBirthday(profile?.birthday);
  const presets = opensOnPresets(today, birthday ? (`2000-${birthday}` as LocalDate) : undefined);
  const [choice, setChoice] = useState(0);
  const [own, setOwn] = useState<LocalDate | null>(null);
  const [asking, setAsking] = useState(false);
  const OWN = 3;
  const day = choice === OWN ? own : presets[choice]?.date ?? null;
  const rows = [
    ...presets.map((p) => ({ label: p.label, sub: capsuleDate(p.date) })),
    ...(birthday ? [] : [{ label: 'My birthday', sub: 'Which day is it?' }]),
    { label: 'Another day', sub: own ? capsuleDate(own) : '' },
  ];
  const pick = (index: number) => {
    selectHaptic();
    if (index === 2 && !birthday) return setAsking(true);
    setChoice(index);
  };
  if (asking) return (
    <BirthdaySheet onClose={() => setAsking(false)} onSet={(value) => {
      setAsking(false);
      if (!value) return;
      setTold(value);
      setChoice(2);
      settingsRepository.setProfile({ birthday: value }).catch(() => tellProblem('account'));
    }} />
  );
  return (
    <Sheet visible title={LATER.when} onClose={onClose} closeLabel="Keep writing">
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: spacing.sm }}>
        {rows.map((row, i) => {
          const on = choice === i;
          return (
            <PressableScale key={row.label} haptic={false} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={row.sub ? `${row.label}, ${row.sub}` : row.label} onPress={() => pick(i)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: sizes.rowHeight, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.card, borderWidth: 1.5, borderColor: on ? colors.primary : colors.cardLine }}>
              <Text style={[typography.label, { flex: 1, color: colors.cardInk }]}>{row.label}</Text>
              <Text style={[typography.caption, { color: on ? colors.cardInk : colors.cardMuted }]}>{row.sub}</Text>
              {/* Its place is kept, so a date doesn't move when it's chosen. (Android draws a transparent icon black: hide it by its opacity.) */}
              <Ionicons name="checkmark-circle" size={sizes.icon} color={colors.primary} style={{ opacity: on ? 1 : 0 }} />
            </PressableScale>
          );
        })}
        {choice === OWN ? (
          <View style={{ paddingTop: spacing.sm }}>
            <MonthPicker years first={tomorrow} last={shiftYears(today, LATER_YEARS)} chosen={own} onPick={(d) => { selectHaptic(); setOwn(d); }} />
          </View>
        ) : null}
      </ScrollView>
      <SheetActions onCancel={onClose} cancelLabel="Keep writing" label={day ? LATER.sealUntil(day) : 'Pick a day'} icon="lock-closed" disabled={!day} onPress={() => day && onSeal(day)} />
    </Sheet>
  );
}
