import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { router } from '../../lib/router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { PressableScale } from '../../components/PressableScale';
import { selectHaptic } from '../../lib/haptics';
import { ActionBar, BarCard, PageHeader, usePageContentStyle, useInkCard } from '../../components/Screen';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { resolvePhotoUri } from '../../data/photoStore';
import type { Entry } from '../../data/types';
import { useAfterTransition } from '../../hooks/useAfterTransition';
import { useToday } from '../../hooks/useData';
import { useShownYear } from '../../hooks/useLetters';
import { pageRoute } from '../../lib/loveLetters';
import { monthGrid, yearStats } from '../../lib/calendar';
import { formatDisplayDate, parseLocalDate } from '../../lib/dates';
import { monthName } from '../../lib/yearSpread';
import { useTheme, withAlpha } from '../../theme';
import { coinFit } from '../../theme/fit';
import { barFace, StampCoin, WaitingCoin } from '../../components/StampCoin';
import { EASE_OUT } from '../../components/transitions';

const months = Array.from({ length: 12 }, (_, index) => index + 1);
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
/**
 * A year's calendar, made like the rest of the diary: the year's numbers on a bar-paper card, then a card per month.
 * A written day is the same coin as on Home's Stamps (a photo day carries its photo), days in a row are joined by a bar of
 * the same metal, today is a ring waiting for its coin, and
 * unwritten days are quiet numerals (days to come only faintly printed). Tap a written day to open it.
 */
export default function CalendarScreen() {
  const { year: param } = useLocalSearchParams<{ year: string }>();
  const year = Number(param);
  const validYear = Number.isInteger(year) && year >= 1000 && year < 9999;
  const today = useToday();
  const { data } = useShownYear(year);
  const { colors, motion, spacing } = useTheme();
  const ready = useAfterTransition(motion.screenFallbackMs);
  const style = usePageContentStyle({ thumbBar: true, gap: false });
  const byDate = useMemo(() => new Map((data ?? []).filter((entry) => entry.localDate <= today)
    .map((entry) => [entry.localDate, entry])), [data, today]);
  const stats = yearStats([...byDate.keys()], year, today);
  // From the month of the year's first page to this month (or December for a past year).
  const firstMonth = Math.min(...[...byDate.keys()].map((date) => parseLocalDate(date).month), 12);
  const now = parseLocalDate(today);
  const lastMonth = year < now.year ? 12 : year === now.year ? now.month : 0;
  const shown = months.filter((month) => month >= firstMonth && month <= lastMonth);
  const perMonth = useMemo(() => {
    const counts = new Map<number, number>();
    for (const date of byDate.keys()) counts.set(parseLocalDate(date).month, (counts.get(parseLocalDate(date).month) ?? 0) + 1);
    return counts;
  }, [byDate]);
  const best = [...perMonth.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  // Months folded shut (tap a month's name), kept here so a month scrolled away and back stays as you left it.
  const [closed, setClosed] = useState<ReadonlySet<number>>(() => new Set());
  const toggle = (month: number) => {
    selectHaptic();
    setClosed((now) => {
      const next = new Set(now);
      if (!next.delete(month)) next.add(month);
      return next;
    });
  };

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <FlatList
        data={ready && validYear ? [...shown].reverse() : []}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={5}
        contentContainerStyle={style}
        keyExtractor={String}
        ItemSeparatorComponent={() => <View style={{ height: spacing.lg }} />}
        ListHeaderComponent={
          <View style={{ marginBottom: spacing.xl, gap: spacing.lg }}>
            <PageHeader title={validYear ? `${year}` : 'Calendar'} subtitle={validYear ? undefined : 'That year is out of reach.'} accent={colors.gilt} buddy={false} />
            {validYear ? <YearNumbers pages={stats.written} run={stats.longestStreak} best={best ? monthName(best[0]).slice(0, 3) : '—'} /> : null}
          </View>
        }
        extraData={closed}
        renderItem={({ item }) => <Month year={year} month={item} today={today} byDate={byDate} count={perMonth.get(item) ?? 0} closed={closed.has(item)} onToggle={() => toggle(item)} />}
      />
      <ActionBar withNavBar={false} actions={[{ key: 'back', label: 'Back', icon: 'chevron-back', onPress: () => router.back() }]} />
    </View>
  );
}

/** The year in three numbers, on bar paper with gilt rules between them. */
function YearNumbers({ pages, run, best }: { pages: number; run: number; best: string }) {
  const { typography, spacing, colors } = useTheme();
  const bar = useInkCard();
  const cell = (value: string, label: string) => (
    <View style={{ flex: 1, alignItems: 'center', gap: spacing.xxs }}>
      <Text style={[typography.title, { color: bar.ink, fontVariant: ['lining-nums'], alignSelf: 'stretch', textAlign: 'center', paddingRight: 0 }]}>{value}</Text>
      <Text numberOfLines={1} style={[typography.stampSmall, { color: bar.muted, letterSpacing: 1.6, alignSelf: 'stretch', textAlign: 'center', paddingRight: 0 }]}>{label}</Text>
    </View>
  );
  const rule = <View style={{ width: StyleSheet.hairlineWidth * 2, alignSelf: 'stretch', marginVertical: spacing.xs, backgroundColor: withAlpha(colors.gilt, 0.45) }} />;
  return (
    <BarCard style={{ flexDirection: 'row', paddingVertical: spacing.lg, paddingHorizontal: spacing.sm }}>
      {cell(String(pages), pages === 1 ? 'PAGE' : 'PAGES')}
      {rule}
      {cell(String(run), 'LONGEST RUN')}
      {rule}
      {cell(best, 'BEST MONTH')}
    </BarCard>
  );
}

/** How long a month takes to fold shut or open. */
const FOLD_MS = 300;

function Month({ year, month, today, byDate, count, closed, onToggle }: {
  year: number; month: number; today: string; byDate: ReadonlyMap<string, Entry>; count: number; closed: boolean; onToggle: () => void;
}) {
  const theme = useTheme();
  const { colors, typography, spacing, control, sizes } = theme;
  const bar = useInkCard();
  const { width } = useWindowDimensions();
  const grid = monthGrid(year, month, 0);
  const pad = spacing.md;
  // Days share the card's real inner width (measured; its border and the card's own padding made a width worked out
  // from the screen too wide, pushing Saturday into the edge). Until it's measured, a careful guess.
  const [inner, setInner] = useState(width - spacing.gutter * 2 - pad * 2 - 8);
  const fit = coinFit(inner / 7);
  const tile = fit.size;
  const written = (date: string, inMonth: boolean) => inMonth && date <= today && byDate.has(date);
  // Folding: the days' height eases to nothing (measured once drawn), the chevron turns from down to right.
  const reduced = useReducedMotion();
  const open = useSharedValue(closed ? 0 : 1);
  const daysH = useSharedValue(0);
  useEffect(() => {
    open.set(withTiming(closed ? 0 : 1, { duration: reduced ? 0 : FOLD_MS, easing: EASE_OUT }));
  }, [closed, open, reduced]);
  const daysStyle = useAnimatedStyle(() => (daysH.get() > 0 ? { height: daysH.get() * open.get(), opacity: open.get() } : {}));
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${90 * open.get()}deg` }] }));

  return (
    <BarCard style={{ paddingVertical: spacing.md, paddingHorizontal: pad }}>
      <PressableScale onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: !closed }}
        accessibilityLabel={`${monthName(month)}, ${count} ${count === 1 ? 'page' : 'pages'}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: control.height * 0.7, paddingHorizontal: spacing.xxs }}>
        <Animated.View style={chevron}><Ionicons name="chevron-forward" size={sizes.iconSmall} color={bar.muted} /></Animated.View>
        <Text style={[typography.stamp, { color: bar.ink, letterSpacing: 2.4, flex: 1 }]}>{monthName(month).toUpperCase()}</Text>
        <Text style={[typography.caption, { color: bar.muted, fontVariant: ['lining-nums'] }]}>{count ? `${count} ${count === 1 ? 'page' : 'pages'} ` : ''}</Text>
      </PressableScale>
      <Animated.View style={[{ overflow: 'hidden' }, daysStyle]}>
      <View style={{ gap: spacing.sm, paddingTop: spacing.sm }} onLayout={(e) => {
        daysH.set(e.nativeEvent.layout.height);
        if (Math.abs(e.nativeEvent.layout.width - inner) > 0.5) setInner(e.nativeEvent.layout.width);
      }}>
      <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: withAlpha(colors.gilt, 0.45) }} />
      <View style={{ flexDirection: 'row' }}>
        {WEEKDAYS.map((day, i) => (
          <Text key={i} style={[typography.stampSmall, { flex: 1, color: bar.muted, textAlign: 'center', paddingRight: 0 }]}>{day}</Text>
        ))}
      </View>
      {grid.map((week) => (
        <View key={week[0]!.date} style={{ flexDirection: 'row', height: inner / 7, alignItems: 'center' }}>
          {week.map((day, i) => {
            const entry = written(day.date, day.inMonth) ? byDate.get(day.date) : undefined;
            const before = i > 0 && !!entry && written(week[i - 1]!.date, week[i - 1]!.inMonth);
            const after = i < 6 && !!entry && written(week[i + 1]!.date, week[i + 1]!.inMonth);
            const visible = day.inMonth;
            const future = day.date > today;
            const isToday = day.inMonth && day.date === today;
            return (
              <View key={day.date} style={{ flex: 1, height: inner / 7, alignItems: 'center', justifyContent: 'center' }}>
                {/* Days in a row are chained by a gold bar, like the streak strip on Home. */}
                {before || after ? (
                  <View style={{ position: 'absolute', left: before ? 0 : '50%', right: after ? 0 : '50%', height: fit.bar, backgroundImage: barFace(theme.coin) }} />
                ) : null}
                {entry ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Open the page from ${formatDisplayDate(day.date)}`} onPress={() => router.push({ pathname: pageRoute(entry), params: { id: entry.id } })}
                    style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })}>
                    <StampCoin fit={fit} day={day.day} photo={entry.photoPath ? resolvePhotoUri(entry.photoPath) : null} voice={!!entry.voicePath} />
                  </Pressable>
                ) : isToday ? (
                  <WaitingCoin size={tile} ink={theme.coin.face}>
                    <Text allowFontScaling={false} style={[typography.stamp, { letterSpacing: 0, fontSize: fit.missed, lineHeight: fit.missed * 1.3, color: bar.ink, fontVariant: ['lining-nums'], paddingRight: 0 }]}>{day.day}</Text>
                  </WaitingCoin>
                ) : visible ? (
                  <View style={{ width: tile, height: tile, borderRadius: tile, alignItems: 'center', justifyContent: 'center' }}>
                    {/* Days still to come are only faintly printed, so the month reads whole. */}
                    <Text allowFontScaling={false} style={[typography.stamp, { letterSpacing: 0, fontSize: fit.missed, lineHeight: fit.missed * 1.3, color: withAlpha(bar.muted, future ? 0.3 : 0.75), fontVariant: ['lining-nums'], paddingRight: 0 }]}>{day.day}</Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
      </View>
      </Animated.View>
    </BarCard>
  );
}
