import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Entry } from '../data';
import { useCapsules } from '../hooks/useCapsules';
import { recentDays, streaks } from '../lib/calendar';
import { atLocalTime, formatDayMonth, formatDisplayDate, greetingFor, parseLocalDate } from '../lib/dates';
import { keepsake, keepsakeLine } from '../lib/keepsake';
import { monthName } from '../lib/yearSpread';
import { mixHex as mixWith, useTheme, withAlpha } from '../theme';
import { CharmDiary, charmDiaryWidth } from './Keepsake';
import { holdPager } from './pagerPosition';
import { PersonSeal } from './PersonSeal';
import { PressableScale } from './PressableScale';
import type { IconName } from './Buttons';
import { BarBadge, BarCard, HAND_TAIL, Panel, useInkCard } from './Screen';

/** The pieces of Home: the date and a hello at the top, the strip of days (with this month's charms), and the tiles. */

/**
 * The top of Home: today's date big in gilt ("4 December"), "good morning, Sree" under it, and your portrait on the
 * right (it opens You).
 */
export function HomeGreeting({ today, name, portrait, charms }: { today: string; name: string; portrait: string | null; charms?: readonly string[] }) {
  const { colors, typography, spacing } = useTheme();
  const hello = `${greetingFor(new Date().getHours())}${name ? `, ${name}` : ''}`;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header" style={[typography.title, styles.emboss, { fontFamily: typography.label.fontFamily, fontVariant: ['lining-nums'], color: colors.giltBright }]}>
          {formatDayMonth(today)}
          {HAND_TAIL}
        </Text>
        <Text numberOfLines={1} style={[typography.caption, { color: colors.onDeskMuted }]}>{hello}</Text>
      </View>
      <PressableScale onPress={() => router.navigate('/you')} accessibilityRole="button" accessibilityLabel="You">
        <PersonSeal name={name || 'you'} portrait={portrait} size={72} charms={charms} />
      </PressableScale>
    </View>
  );
}

/** Each day tile in the strip, and the gap between them; the strip shows at least this many days back. */
const TILE_W = 40;
const TILE_H = 54;
const TILE_GAP = 8;
const MIN_DAYS = 30;
const MAX_DAYS = 730;
const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
/** The tiny charm diary at the strip's top right. */
const CHARMS_MINI_H = 30;

/**
 * The streak, on a leather card: your best run on the left and this month's charms as a tiny diary on the right (it
 * opens Charms), then every day since your first page as a sideways strip of day tiles (today at the right end, where
 * it opens). Written days are gold-stamped, days written in a row are chained into one bar, and the run's latest day
 * carries a flame and the run's count. Tap a day to open it (today: write it).
 */
export function HomeDays({ entries, today }: { entries: readonly Entry[]; today: string }) {
  const { typography, spacing, card } = useTheme();
  const byDate = useMemo(() => new Map(entries.map((e) => [e.localDate, e])), [entries]);
  const dates = useMemo(() => entries.map((e) => e.localDate), [entries]);
  const { current, longest } = useMemo(() => streaks(dates, today), [dates, today]);
  const days = useMemo(() => {
    const first = dates.reduce<string | null>((min, d) => (!min || d < min ? d : min), null);
    const since = first ? Math.round((atLocalTime(today, 12).getTime() - atLocalTime(first, 12).getTime()) / 86_400_000) + 1 : 0;
    return recentDays(dates, today, Math.min(MAX_DAYS, Math.max(MIN_DAYS, since)));
  }, [dates, today]);
  const { year, month } = parseLocalDate(today);
  const charms = useMemo(() => keepsake(dates, year, month, today), [dates, year, month, today]);
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  // Where the run ends: today once it's written, otherwise yesterday (the run still stands until today is over).
  const runEnd = current === 0 ? null : byDate.has(today) ? today : days[days.length - 2]?.date ?? null;
  const best = Math.max(longest, current);
  const stamped = mixGold(card.gilt);
  return (
    <Panel desk style={{ paddingLeft: 0, paddingRight: 0, paddingTop: spacing.md, paddingBottom: spacing.md, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg }}>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[typography.stamp, { color: card.inkMuted }]}>YOUR BEST</Text>
          <Text numberOfLines={1} style={[typography.label, { color: card.ink }]}>
            {best ? `${best} ${best === 1 ? 'day' : 'days'} in a row` : 'Your first run starts today'}
            {HAND_TAIL}
          </Text>
        </View>
        <PressableScale onPress={() => router.push('/keepsakes')} accessibilityRole="button" accessibilityLabel={`${monthName(month)}'s charms: ${keepsakeLine(charms)}. See all your charms`} hitSlop={10}>
          <CharmDiary keepsake={charms} width={charmDiaryWidth(CHARMS_MINI_H)} mini />
        </PressableScale>
      </View>
      <ScrollView
        ref={strip}
        horizontal
        showsHorizontalScrollIndicator={false}
        onContentSizeChange={() => strip.current?.scrollToEnd({ animated: false })}
        // A sideways drag here moves the days, not the page: hold the page slider while a finger is down.
        onTouchStart={() => holdPager(true)}
        onTouchEnd={() => holdPager(false)}
        onTouchCancel={() => holdPager(false)}
        onMomentumScrollEnd={() => holdPager(false)}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: TILE_GAP, alignItems: 'flex-end' }}
      >
        {days.map((day, i) => {
          const entry = byDate.get(day.date);
          const { day: n, month: m } = parseLocalDate(day.date);
          const onPress = entry ? () => router.push(`/memory/${entry.id}`) : day.today ? () => router.push('/entry') : undefined;
          const top = n === 1 ? monthName(m).slice(0, 3) : WEEKDAY[atLocalTime(day.date, 12).getDay()];
          const chained = day.written && days[i - 1]?.written;
          const flame = day.date === runEnd;
          return (
            <Pressable key={day.date} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'}
              accessibilityLabel={`${formatDisplayDate(day.date)}${day.written ? ', written' : day.today ? ', today' : ''}${flame ? `, ${current} days in a row` : ''}`}
              style={{ width: TILE_W, alignItems: 'center', gap: 4 }}>
              <Text style={[typography.small, { fontSize: 13, lineHeight: 16, color: n === 1 || day.today ? card.gilt : card.inkMuted }]}>{top}</Text>
              <View>
                {/* The chain: a run of written days is linked into one gold bar. */}
                {chained ? <View style={{ position: 'absolute', left: -TILE_GAP - 2, width: TILE_GAP + 4, top: TILE_H / 2 - 2, height: 4, borderRadius: 2, backgroundColor: stamped }} /> : null}
                <View style={[styles.tile, day.written ? {
                  // Written: stamped in gold, raised a little from the leather.
                  backgroundImage: `linear-gradient(160deg, ${card.gilt} 0%, ${stamped} 100%)`,
                  boxShadow: `0px 2px 4px ${withAlpha('#000000', 0.45)}, inset 0px 1px 0px ${withAlpha('#FFFFFF', 0.45)}`,
                } : {
                  // Not written: pressed into the leather (today ringed in gold).
                  backgroundColor: withAlpha('#000000', 0.18),
                  borderWidth: 1, borderStyle: day.today ? 'dashed' : 'solid',
                  borderColor: day.today ? card.gilt : withAlpha(card.ink, 0.14),
                  boxShadow: `inset 0px 1px 3px ${withAlpha('#000000', 0.45)}`,
                }]}>
                  {flame ? <Ionicons name="flame" size={15} color={DARK_INK} /> : day.today && !day.written ? <Ionicons name="add" size={15} color={card.gilt} /> : null}
                  <Text style={[typography.print, { fontSize: 17, lineHeight: 20, color: day.written ? DARK_INK : day.today ? card.gilt : card.inkMuted }]}>{flame ? current : n}</Text>
                </View>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </Panel>
  );
}

/** Lettering stamped on gold: a deep brown. */
const DARK_INK = '#2A1A0C';
/** The gold's deeper side, for gradients and the run's bar. */
const mixGold = (gilt: string) => mixWith(gilt, '#7A5418', 0.45);

/** A tile made like the bottom bar: a gilt-ringed badge, a title, and a line under it. */
function Tile({ icon, title, line, label, onPress }: { icon: IconName; title: string; line: string; label: string; onPress: () => void }) {
  const { typography, spacing, sizes } = useTheme();
  const bar = useInkCard();
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ flex: 1 }}>
      <BarCard style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
        <BarBadge size={sizes.icon * 1.9}>
          <Ionicons name={icon} size={sizes.icon} color={bar.accent} />
        </BarBadge>
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={1} style={[typography.heading, { color: bar.ink, fontSize: 24, lineHeight: 28 }]}>{`${title} `}</Text>
          <Text numberOfLines={2} style={[typography.caption, { color: bar.muted, fontSize: 15, lineHeight: 20 }]}>{line}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={bar.muted} />
      </BarCard>
    </PressableScale>
  );
}

/**
 * For later: a letter to your future self, and (only once the year is bound, at wrapped time) your year as a little
 * book. Each tile is a full-width row.
 */
export function HomeTiles({ today, reviewYear }: { today: string; reviewYear: number | undefined }) {
  const { spacing } = useTheme();
  const sealed = useCapsules().filter((c) => c.opensOn > today).length;
  return (
    <View style={{ gap: spacing.md }}>
      <Tile icon="mail-outline" title="Future me" line={sealed ? `${sealed} sealed · write another` : 'Seal a letter for a day to come'}
        label="Write a letter to your future self" onPress={() => router.push('/capsule/new')} />
      {reviewYear !== undefined ? (
        <Tile icon="book-outline" title={`Your ${reviewYear}`} line="Bound and ready to open" label={`Open your ${reviewYear}, bound`}
          onPress={() => router.push(`/review/${reviewYear}`)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { width: TILE_W, height: TILE_H, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  emboss: { textShadowColor: 'rgba(0, 0, 0, 0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0 },
});
