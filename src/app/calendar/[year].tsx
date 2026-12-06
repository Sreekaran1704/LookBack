import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { PressableScale } from '../../components/PressableScale';
import { selectHaptic } from '../../lib/haptics';
import { ActionBar, BarCard, PageFooter, PageHeader, usePageContentStyle, useInkCard } from '../../components/Screen';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { resolvePhotoUri } from '../../data/photoStore';
import type { Entry } from '../../data/types';
import { useAfterTransition } from '../../hooks/useAfterTransition';
import { useToday, useYearEntries } from '../../hooks/useData';
import { monthGrid, yearStats } from '../../lib/calendar';
import { formatDisplayDate, parseLocalDate } from '../../lib/dates';
import { monthName } from '../../lib/yearSpread';
import { mixHex, useTheme, withAlpha } from '../../theme';
import { GOLD, GOLD_DARK, GOLD_LIGHT } from '../../theme/keepsake';

const months = Array.from({ length: 12 }, (_, index) => index + 1);
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
/** A written day's tile, at most this big; the gold bar that joins a run of days, and its thickness. */
const TILE_MAX = 40;
const RUN_H = 6;
/** How deep a written day's leather is taken from the year colour towards its own deepest shade. */
const LEATHER_DEPTH = 0.55;

/**
 * A year's calendar, made like the rest of the diary: the year's numbers on a bar-paper card, then a card per month.
 * A written day is a little leather tile in the year's colour with a gold numeral (a photo day shows its photo as an
 * old print), days in a row are chained by a gold bar like Home's streak strip, today has a dashed gilt ring, and
 * unwritten days are quiet numerals (days to come only faintly printed). Tap a written day to open it.
 */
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
            <PageHeader title={validYear ? `${year}` : 'Calendar'} subtitle={validYear ? 'every day you wrote, bound in gold' : 'That year is out of reach.'} accent={colors.gilt} buddy={false} />
            {validYear ? <YearNumbers pages={stats.written} run={stats.longestStreak} best={best ? monthName(best[0]).slice(0, 3) : '—'} /> : null}
          </View>
        }
        ListFooterComponent={<PageFooter label="a year of little marks" />}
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
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Text style={[typography.title, { color: bar.ink, fontSize: 34, lineHeight: 40, fontVariant: ['lining-nums'], alignSelf: 'stretch', textAlign: 'center', paddingRight: 0 }]}>{value}</Text>
      <Text numberOfLines={1} style={[typography.stamp, { color: bar.muted, fontSize: 10, letterSpacing: 1.6, alignSelf: 'stretch', textAlign: 'center', paddingRight: 0 }]}>{label}</Text>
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
  const { colors, typography, spacing } = theme;
  const bar = useInkCard();
  const { width } = useWindowDimensions();
  const palette = theme.year(year);
  const leather = mixHex(palette.primary, palette.ink, LEATHER_DEPTH);
  const grid = monthGrid(year, month, 0);
  const pad = spacing.md;
  // Days share the card's real inner width (measured; its border and the card's own padding made a width worked out
  // from the screen too wide, pushing Saturday into the edge). Until it's measured, a careful guess.
  const [inner, setInner] = useState(width - spacing.gutter * 2 - pad * 2 - 8);
  const tile = Math.min(TILE_MAX, inner / 7 - 6);
  const written = (date: string, inMonth: boolean) => inMonth && date <= today && byDate.has(date);
  // Folding: the days' height eases to nothing (measured once drawn), the chevron turns from down to right.
  const reduced = useReducedMotion();
  const open = useSharedValue(closed ? 0 : 1);
  const daysH = useSharedValue(0);
  useEffect(() => {
    open.set(withTiming(closed ? 0 : 1, { duration: reduced ? 0 : FOLD_MS, easing: Easing.bezier(0.25, 0, 0.2, 1) }));
  }, [closed, open, reduced]);
  const daysStyle = useAnimatedStyle(() => (daysH.get() > 0 ? { height: daysH.get() * open.get(), opacity: open.get() } : {}));
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${90 * open.get()}deg` }] }));

  return (
    <BarCard style={{ paddingVertical: spacing.md, paddingHorizontal: pad }}>
      <PressableScale onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: !closed }}
        accessibilityLabel={`${monthName(month)}, ${count} ${count === 1 ? 'page' : 'pages'}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 36, paddingHorizontal: 2 }}>
        <Animated.View style={chevron}><Ionicons name="chevron-forward" size={15} color={bar.muted} /></Animated.View>
        <Text style={[typography.stamp, { color: bar.ink, letterSpacing: 2.4, flex: 1 }]}>{monthName(month).toUpperCase()}</Text>
        <Text style={[typography.caption, { color: bar.muted, fontVariant: ['lining-nums'] }]}>{count ? `${count} ${count === 1 ? 'page' : 'pages'} ` : 'no pages '}</Text>
      </PressableScale>
      <Animated.View style={[{ overflow: 'hidden' }, daysStyle]}>
      <View style={{ gap: spacing.sm, paddingTop: spacing.sm }} onLayout={(e) => {
        daysH.set(e.nativeEvent.layout.height);
        if (Math.abs(e.nativeEvent.layout.width - inner) > 0.5) setInner(e.nativeEvent.layout.width);
      }}>
      <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: withAlpha(colors.gilt, 0.45) }} />
      <View style={{ flexDirection: 'row' }}>
        {WEEKDAYS.map((day, i) => (
          <Text key={i} style={[typography.stamp, { flex: 1, color: bar.muted, fontSize: 10, textAlign: 'center', paddingRight: 0 }]}>{day}</Text>
        ))}
      </View>
      {grid.map((week) => (
        <View key={week[0]!.date} style={{ flexDirection: 'row', height: tile + 6, alignItems: 'center' }}>
          {week.map((day, i) => {
            const entry = written(day.date, day.inMonth) ? byDate.get(day.date) : undefined;
            const before = i > 0 && !!entry && written(week[i - 1]!.date, week[i - 1]!.inMonth);
            const after = i < 6 && !!entry && written(week[i + 1]!.date, week[i + 1]!.inMonth);
            const visible = day.inMonth;
            const future = day.date > today;
            const isToday = day.inMonth && day.date === today;
            return (
              <View key={day.date} style={{ flex: 1, height: tile + 6, alignItems: 'center', justifyContent: 'center' }}>
                {/* Days in a row are chained by a gold bar, like the streak strip on Home. */}
                {before || after ? (
                  <View style={{ position: 'absolute', left: before ? 0 : '50%', right: after ? 0 : '50%', height: RUN_H, borderRadius: RUN_H / 2,
                    backgroundImage: `linear-gradient(180deg, ${GOLD_LIGHT}, ${GOLD} 55%, ${GOLD_DARK})` }} />
                ) : null}
                {entry ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Open the page from ${formatDisplayDate(day.date)}`} onPress={() => router.push(`/memory/${entry.id}`)}
                    style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })}>
                    <DayTile entry={entry} day={day.day} size={tile} leather={leather} />
                  </Pressable>
                ) : visible ? (
                  <View style={{ width: tile, height: tile, borderRadius: 8, alignItems: 'center', justifyContent: 'center',
                    borderWidth: isToday ? 1.2 : 0, borderStyle: 'dashed', borderColor: colors.gilt }}>
                    {/* Days still to come are only faintly printed, so the month reads whole. */}
                    <Text style={[typography.label, { fontSize: 16, color: isToday ? bar.ink : withAlpha(bar.muted, future ? 0.3 : 0.75), fontVariant: ['lining-nums'], paddingRight: 0 }]}>{day.day}</Text>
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

/** A written day: leather in the year's colour with a fine gold ring and gold numeral; a photo day shows its photo. */
function DayTile({ entry, day, size, leather }: { entry: Entry; day: number; size: number; leather: string }) {
  const { typography } = useTheme();
  const uri = entry.photoPath ? resolvePhotoUri(entry.photoPath) : null;
  return (
    <View style={{ width: size, height: size, borderRadius: 8, overflow: 'hidden', backgroundColor: leather, alignItems: 'center', justifyContent: 'center',
      borderWidth: 1, borderColor: GOLD, boxShadow: `0px 1px 2px ${withAlpha(GOLD_DARK, 0.5)}` }}>
      {uri ? (
        <>
          <Image source={{ uri }} recyclingKey={uri} cachePolicy="memory" contentFit="cover" style={StyleSheet.absoluteFill} />
          {/* An old print: a wash of the leather over it, darker at the foot where the numeral sits. */}
          <View style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(180deg, ${withAlpha(leather, 0.15)}, ${withAlpha(leather, 0.75)})` }]} />
        </>
      ) : null}
      <Text style={[typography.label, { fontSize: 17, color: GOLD_LIGHT, fontVariant: ['lining-nums'], paddingRight: 0, marginTop: uri ? size * 0.25 : 0 }]}>{day}</Text>
      {!uri && entry.voicePath ? <Ionicons name="mic" size={9} color={GOLD} style={{ position: 'absolute', bottom: 2 }} /> : null}
    </View>
  );
}
