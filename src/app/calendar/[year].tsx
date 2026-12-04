import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionBar, PageFooter, PageHeader, SectionHeader, usePageContentStyle } from '../../components/Screen';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import type { Entry } from '../../data/types';
import { useAfterTransition } from '../../hooks/useAfterTransition';
import { useToday, useYearEntries } from '../../hooks/useData';
import { monthGrid, yearStats } from '../../lib/calendar';
import { formatDisplayDate, parseLocalDate } from '../../lib/dates';
import { monthName } from '../../lib/yearSpread';
import { mixHex, useTheme, withAlpha } from '../../theme';

/** How deep a written day's cloth is taken from the year colour (the cupboard's spines). */
const CLOTH_DEPTH = 0.45;
const CLOTH_SHADE = '#000000';

const months = Array.from({ length: 12 }, (_, index) => index + 1);
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function CalendarScreen() {
  const { year: param } = useLocalSearchParams<{ year: string }>();
  const year = Number(param);
  const validYear = Number.isInteger(year) && year >= 1000 && year < 9999;
  const today = useToday();
  const { data } = useYearEntries(year);
  const { colors, motion, spacing } = useTheme();
  const ready = useAfterTransition(motion.screenFallbackMs);
  const style = usePageContentStyle({ thumbBar: true, gap: false });
  const byDate = useMemo(() => new Map((data ?? []).filter((entry) => entry.localDate <= today)
    .map((entry) => [entry.localDate, entry])), [data, today]);
  const stats = yearStats([...byDate.keys()], year, today);
  // From the month of the year's first page to this month (or December for a past year): no empty pages to scroll
  // past before the first stamp, and none for months still to come.
  const firstMonth = Math.min(...[...byDate.keys()].map((date) => parseLocalDate(date).month), 12);
  const now = parseLocalDate(today);
  const lastMonth = year < now.year ? 12 : year === now.year ? now.month : 0;
  const shown = months.filter((month) => month >= firstMonth && month <= lastMonth);

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <FlatList
        data={ready && validYear ? shown : []}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={5}
        contentContainerStyle={style}
        keyExtractor={String}
        ItemSeparatorComponent={() => <View style={{ height: spacing.xxl }} />}
        ListHeaderComponent={<View style={{ marginBottom: spacing.lg }}><PageHeader
          title={validYear ? `${year} Calendar` : 'Calendar'}
          subtitle={validYear ? `${stats.written} ${stats.written === 1 ? 'page' : 'pages'} · Longest run: ${stats.longestStreak} ${stats.longestStreak === 1 ? 'day' : 'days'}` : 'That year is out of reach.'}
          accent={colors.gilt} buddy={false}
        /></View>}
        ListFooterComponent={<PageFooter label="a year of little marks" />}
        renderItem={({ item }) => <Month year={year} month={item} today={today} byDate={byDate} />}
      />
      <ActionBar withNavBar={false} actions={[{ key: 'back', label: 'Back', icon: 'chevron-back', onPress: () => router.back() }]} />
    </View>
  );
}

function Month({ year, month, today, byDate }: { year: number; month: number; today: string; byDate: ReadonlyMap<string, Entry> }) {
  const theme = useTheme();
  const { colors, typography, spacing, sizes, radii } = theme;
  const palette = theme.year(year);
  const cloth = mixHex(palette.primary, CLOTH_SHADE, CLOTH_DEPTH);
  const grid = monthGrid(year, month, 0);
  const count = grid.flat().filter((day) => day.inMonth && byDate.has(day.date)).length;
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title={monthName(month)} detail={`${count} ${count === 1 ? 'page' : 'pages'}`} />
      <View style={{ flexDirection: 'row' }}>
        {weekdays.map((day) => <Text key={day} style={[typography.small, { flex: 1, color: colors.onDeskMuted, textAlign: 'center' }]}>{day}</Text>)}
      </View>
      {grid.map((week) => (
        <View key={week[0]!.date} style={{ flexDirection: 'row' }}>
          {week.map((day) => {
            const entry = day.inMonth ? byDate.get(day.date) : undefined;
            const visible = day.inMonth && day.date <= today;
            const isToday = day.date === today && day.inMonth;
            const stamp = (
              <View style={{
                width: '92%', maxWidth: sizes.circleButton, aspectRatio: 1, borderRadius: radii.pill,
                borderWidth: isToday ? spacing.xxs : StyleSheet.hairlineWidth,
                borderColor: isToday ? colors.giltBright : entry ? withAlpha(theme.card.gilt, 0.6) : colors.onDeskFaint,
                opacity: visible ? 1 : 0,
                alignItems: 'center', justifyContent: 'center',
                // A written day is bound like its diary's spine: the year's cloth, deep, lettered in gold.
                backgroundColor: entry ? cloth : undefined,
              }}>
                <Text style={[typography.small, { color: entry ? theme.card.gilt : colors.onDeskMuted, fontVariant: ['lining-nums'] }]}>{visible ? day.day : null}</Text>
                {entry ? <Ionicons name={entry.photoPath ? 'image-outline' : entry.voicePath ? 'mic-outline' : 'pencil-outline'} size={spacing.md} color={theme.card.gilt} /> : null}
              </View>
            );
            return entry ? (
              <Pressable key={day.date} style={{ flex: 1, alignItems: 'center' }} accessibilityRole="button"
                accessibilityLabel={`Open page from ${formatDisplayDate(day.date)}`}
                onPress={() => router.push(`/memory/${entry.id}`)}>{stamp}</Pressable>
            ) : <View key={day.date} style={{ flex: 1, alignItems: 'center' }}>{stamp}</View>;
          })}
        </View>
      ))}
    </View>
  );
}
