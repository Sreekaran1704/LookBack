import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps } from 'react';
import { Text, View } from 'react-native';
import { monthGrid } from '../lib/calendar';
import { formatLocalDate, parseLocalDate, shiftMonths, type LocalDate } from '../lib/dates';
import { selectHaptic } from '../lib/haptics';
import { useTheme, withAlpha } from '../theme';
import { useBarPaper } from './PaperTabs';
import { PressableScale } from './PressableScale';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * The app's own calendar: a month at a time, from `first` to `last`; days outside them are faint. With `years`, double arrows step a whole year (a letter can
 * wait decades, and nobody should tap 120 months), and the month is written short, so its year always has room.
 */
export function MonthPicker({ first, last, chosen, years = false, onPick }: { first: LocalDate; last: LocalDate; chosen: LocalDate | null; years?: boolean; onPick: (day: LocalDate) => void }) {
  const theme = useTheme();
  const { typography, colors, spacing } = theme;
  const bar = useBarPaper();
  const [shown, setShown] = useState(() => { const { year, month } = parseLocalDate(chosen ?? first); return { year, month }; });
  const firstMonth = `${first.slice(0, 7)}-01`;
  const lastMonth = `${last.slice(0, 7)}-01`;
  const moved = (by: number) => shiftMonths(shown, by);
  const can = (by: number) => { const m = moved(by); const key = formatLocalDate({ ...m, day: 1 }); return key >= firstMonth && key <= lastMonth; };
  const arrow = (by: number, icon: ComponentProps<typeof Ionicons>['name'], label: string) => (
    <PressableScale onPress={() => { if (can(by)) { setShown(moved(by)); selectHaptic(); } }} disabled={!can(by)} accessibilityRole="button" accessibilityLabel={label} hitSlop={4}>
      <Ionicons name={icon} size={22} color={can(by) ? colors.primary : withAlpha(bar.muted, 0.4)} style={{ padding: 6 }} />
    </PressableScale>
  );
  const cell = 36;
  return (
    <View style={{ paddingHorizontal: spacing.lg, gap: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {years ? arrow(-12, 'play-back-outline', 'The year before') : null}
        {arrow(-1, 'chevron-back', 'Previous month')}
        <Text numberOfLines={1} adjustsFontSizeToFit style={[typography.heading, { flex: 1, textAlign: 'center', color: bar.ink }]}>{`${MONTHS[shown.month - 1]?.slice(0, years ? 3 : undefined)} ${shown.year} `}</Text>
        {arrow(1, 'chevron-forward', 'Next month')}
        {years ? arrow(12, 'play-forward-outline', 'The year after') : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {WEEKDAYS.map((w, i) => <Text key={i} style={[typography.fine, { width: cell, textAlign: 'center', color: bar.muted }]}>{w}</Text>)}
      </View>
      {/* Always six weeks, so the card keeps its size from month to month (a shorter month left it jumping). */}
      {[...monthGrid(shown.year, shown.month, 0), ...Array.from({ length: 6 }, () => null)].slice(0, 6).map((week, wi) => !week ? (
        <View key={wi} style={{ height: cell }} />
      ) : (
        <View key={wi} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {week.map((d) => {
            const open = d.inMonth && d.date >= first && d.date <= last;
            const on = d.date === chosen && d.inMonth;
            return (
              <PressableScale key={d.date} disabled={!open} onPress={() => onPick(d.date)}
                accessibilityLabel={d.date} accessibilityState={{ disabled: !open, selected: on }}>
                <View style={{ width: cell, height: cell, borderRadius: cell / 2, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: on ? theme.colors.panel : 'transparent', borderWidth: on ? 1.5 : 0, borderColor: theme.colors.primary }}>
                  <Text style={[typography.print, { fontVariant: ['lining-nums'], color: !d.inMonth ? 'transparent' : on ? theme.colors.cardInk : open ? bar.ink : withAlpha(bar.muted, 0.35) }]}>
                    {d.inMonth ? d.day : ''}
                  </Text>
                </View>
              </PressableScale>
            );
          })}
        </View>
      ))}
    </View>
  );
}
