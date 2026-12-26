import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from '../lib/router';
import { useMemo, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import type { Entry } from '../data';
import { recentDays, streaks } from '../lib/calendar';
import { atLocalTime, formatDisplayDate, parseLocalDate } from '../lib/dates';
import { grain, useTheme } from '../theme';
import { withAlpha } from '../theme/yearColors';
import { PressableScale } from './PressableScale';
import { holdPager } from './pagerPosition';
import { Raster } from './scrapbook/Raster';
import { Texture } from './scrapbook/Texture';

const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
/** A week fits across the card; six weeks scroll sideways (today at the right end, where it opens). */
const DAYS_IN_VIEW = 7;
const DAYS_SHOWN = 42;

/**
 * Home's run of days: how many days in a row you've kept a page (and your longest), then the last week as stamps,
 * filled in the year's color where you wrote and joined into a chain where the days run on. Today is a dashed ring with
 * a "+" until it's written; swipe right to go back through the last six weeks (the page slider holds still meanwhile).
 * Tapping a stamp opens that page; "See all" opens the year's calendar. Still, so it's a
 * texture (Home re-renders while the emblem bobs).
 */
export function StreakStrip({ entries, today }: { entries: readonly Entry[]; today: string }) {
  const theme = useTheme();
  const { colors, typography, spacing, sizes, radii } = theme;
  const year = parseLocalDate(today).year;
  const palette = theme.year(year);
  const byDate = useMemo(() => new Map(entries.map((e) => [e.localDate, e])), [entries]);
  const dates = useMemo(() => entries.map((e) => e.localDate), [entries]);
  const { current, longest } = useMemo(() => streaks(dates, today), [dates, today]);
  const days = useMemo(() => recentDays(dates, today, DAYS_SHOWN), [dates, today]);
  const todayWritten = byDate.has(today);
  const stamp = sizes.circleButton - spacing.sm;
  const { width } = useWindowDimensions();
  const dayW = (width - spacing.gutter * 2 - spacing.lg * 2) / DAYS_IN_VIEW;
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);

  const line = current === 0
    ? 'Start a run today'
    : todayWritten ? `${current === 1 ? 'day' : 'days'} in a row` : `${current === 1 ? 'day' : 'days'} in a row · keep it going today`;

  return (
    <Raster>
      <View style={{ borderRadius: radii.card, backgroundColor: colors.panel, padding: spacing.lg, gap: spacing.md, boxShadow: theme.shadow(undefined, 1), overflow: 'hidden' }}>
        <Texture kind="paper" opacity={grain(0.4, theme.dark)} radius={radii.card} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ width: sizes.circleButton, height: sizes.circleButton, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: current > 0 ? palette.primary : withAlpha(colors.cardInk, 0.08) }}>
            <Ionicons name={current > 0 ? 'flame' : 'flame-outline'} size={sizes.icon + 4} color={current > 0 ? palette.ink : colors.cardMuted} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
              {current > 0 ? <Text style={[typography.headline, { color: colors.cardInk }]}>{current}</Text> : null}
              <Text numberOfLines={1} style={[typography.print, { color: colors.cardInk, flex: 1 }]}>{line}</Text>
            </View>
            <Text numberOfLines={1} style={[typography.small, { color: colors.cardMuted }]}>
              {longest > 0 ? `Best ${longest} · ${entries.length} ${entries.length === 1 ? 'page' : 'pages'} kept` : 'One small page a day is enough.'}
            </Text>
          </View>
          <PressableScale accessibilityRole="button" accessibilityLabel={`See all of ${year}`} onPress={() => router.push({ pathname: '/calendar/[year]', params: { year } })}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.xs }}>
              <Text style={[typography.small, { color: colors.primary, fontWeight: '700' }]}>See all</Text>
              <Ionicons name="chevron-forward" size={sizes.iconSmall} color={colors.primary} />
            </View>
          </PressableScale>
        </View>

        <ScrollView
          ref={strip}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={dayW}
          decelerationRate="fast"
          onContentSizeChange={() => strip.current?.scrollToEnd({ animated: false })}
          // A sideways drag here moves the days, not the page: hold the page slider while a finger is down.
          onTouchStart={() => holdPager(true)}
          onTouchEnd={() => holdPager(false)}
          onTouchCancel={() => holdPager(false)}
          onMomentumScrollEnd={() => holdPager(false)}
          style={{ marginHorizontal: -spacing.lg }}
          contentContainerStyle={{ paddingHorizontal: spacing.lg }}
        >
          {days.map((day, i) => {
            const entry = byDate.get(day.date);
            const next = days[i + 1];
            const prev = days[i - 1];
            const weekday = WEEKDAY[atLocalTime(day.date, 12).getDay()];
            const label = `${formatDisplayDate(day.date)}${day.written ? ', open the page' : day.today ? ', write today' : ', no page'}`;
            const onPress = entry ? () => router.push(`/memory/${entry.id}`) : day.today ? () => router.push('/entry') : undefined;
            return (
              <Pressable key={day.date} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={label}
                style={{ width: dayW, alignItems: 'center', gap: spacing.xs }}>
                <Text style={[typography.small, { color: day.today ? colors.cardInk : colors.cardMuted, fontWeight: day.today ? '700' : '500' }]}>{weekday}</Text>
                <View style={{ alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', height: stamp }}>
                  {/* The chain: a band behind two stamps in a row. */}
                  {day.written && prev?.written ? <View style={[styles.chain, { left: 0, right: '50%', height: stamp * 0.42, backgroundColor: withAlpha(palette.primary, 0.45) }]} /> : null}
                  {day.written && next?.written ? <View style={[styles.chain, { left: '50%', right: 0, height: stamp * 0.42, backgroundColor: withAlpha(palette.primary, 0.45) }]} /> : null}
                  <View style={{
                    width: stamp, height: stamp, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: day.written ? palette.primary : 'transparent',
                    borderWidth: day.written ? 0 : day.today ? 2 : StyleSheet.hairlineWidth,
                    borderStyle: day.today && !day.written ? 'dashed' : 'solid',
                    borderColor: day.today ? colors.primary : withAlpha(colors.cardInk, 0.25),
                  }}>
                    {day.written ? (
                      <Ionicons name={entry?.photoPath ? 'image' : entry?.voicePath ? 'mic' : 'checkmark'} size={sizes.iconSmall + 2} color={palette.ink} />
                    ) : day.today ? (
                      <Ionicons name="add" size={sizes.icon} color={colors.primary} />
                    ) : null}
                  </View>
                </View>
                <Text style={[typography.fine, { color: colors.cardMuted }]}>{dayLabel(day.date)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Raster>
  );
}

/** The day of the month; the 1st says its month, so you can tell where you are while scrolling back. */
function dayLabel(date: string): string {
  const { day } = parseLocalDate(date);
  return day === 1 ? formatDisplayDate(date).split(' ')[0]! : String(day);
}

const styles = StyleSheet.create({
  chain: { position: 'absolute' },
});
