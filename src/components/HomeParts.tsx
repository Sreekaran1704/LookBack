import type { Href } from 'expo-router';
import { charmAway, charmSpot, portraitTarget } from './keepsakeTargets';
import { CouplePortraits, useHomePartner } from './Couple';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from '../lib/router';
import { useMemo, useRef, type ComponentProps, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import type { Entry } from '../data';
import { useCapsules } from '../hooks/useCapsules';
import { laterNow } from '../lib/yourThings';
import { recentDays, streaks } from '../lib/calendar';
import { atLocalTime, formatDayMonth, formatDisplayDate, greetingFor, parseLocalDate } from '../lib/dates';
import { useCharms } from '../hooks/useCharms';
import { monthName } from '../lib/yearSpread';
import { useTheme, withAlpha } from '../theme';
import { CharmInRow, WITH_FACE } from './KeepsakeReveal';
import { openLetter } from './letterFlight';
import { holdPager } from './pagerPosition';
import { useSettled } from './opening';
import { PersonSeal } from './PersonSeal';
import { useLinesHeight } from '../hooks/useFit';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { coinFit } from '../theme/fit';
import { barFace, StampCoin, StampsCard, WaitingCoin } from './StampCoin';
import { useFriendNumber } from '../hooks/useSharing';
import { PressableScale } from './PressableScale';
import { ListGroup, ListRow } from './ListParts';
import { DESK_RULE_INSET, HAND_TAIL } from './Screen';
import { notchHaptic, pressHaptic, releaseHaptic } from '../lib/haptics';

/** The pieces of Home: the date and a hello at the top, the strip of days (with this month's charms), and the tiles. */

/**
 * The top of Home: today's date ("4 December"), "Good morning, Sree" under it, and your portrait on the right. This is
 * context, not the point of the page, so it stays smaller than the letter below it (CLAUDE.md, "Emphasis").
 */
export function HomeGreeting({ today, name, portrait }: { today: string; name: string; portrait: string | null }) {
  // Couple view: your partner's portrait beside yours.
  const partner = useHomePartner();
  const { colors, typography, spacing } = useTheme();
  const hello = `${greetingFor(new Date().getHours())}${name ? `, ${name}` : ''}`;
  const friendNumber = useFriendNumber();
  const lines = useLinesHeight(typography.headline, typography.caption);
  const size = Math.round(lines * PORTRAIT_SHARE);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <Text numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header" style={[typography.headline, { fontFamily: typography.label.fontFamily, fontVariant: ['lining-nums'], color: colors.giltBright }]}>
          {formatDayMonth(today)}
          {HAND_TAIL}
        </Text>
        <Text numberOfLines={2} style={[typography.caption, { color: colors.onDeskMuted }]}>{hello}</Text>
      </View>
      <PressableScale onPress={() => router.push('/portrait')} accessibilityRole="button" accessibilityLabel="Your character">
        <View ref={portraitTarget} collapsable={false}>
          {partner
            ? <CouplePortraits name={name} portrait={portrait} partner={partner} height={lines * PAIR_SHARE} />
            : <PersonSeal name={name || 'you'} portrait={portrait} size={size} personal painted frame={friendNumber} />}
        </View>
      </PressableScale>
    </View>
  );
}

/** Your portrait, as a share of the two lines it stands beside. */
const PORTRAIT_SHARE = 0.84;
/** The two of you: the stamp is as tall as the lines, and the heads and heart stand out over it. */
const PAIR_SHARE = 1.12;

/** The strip shows exactly this many whole days (its width is shared out among them), and each day's coin. */
const DAYS_SHOWN = 7;
const MIN_DAYS = 30;
const MAX_DAYS = 730;
const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * The streak, on a card (leather by lamplight, pale paper by day): your run on the left and this month's charm on the right (it opens Charms), then every
 * day since your first page as a sideways strip (today at the right end, where it opens). Only what you earned shows:
 * written days are coins, days in a row are joined by a bar, the run's latest day carries a flame. A missed day is just
 * its number, and a run of none is never announced. Tap a day to open it (today: write it); anywhere else opens the year's calendar.
 */
export function HomeDays({ entries, today }: { entries: readonly Entry[]; today: string }) {
  const theme = useTheme();
  const { typography, spacing, colors } = theme;
  // This month's keepsake is as tall as the run and the line under it, quieter than both; what you wear is seen close, so it can still be made out (the user: the chain got lost, then a big one shouted).
  const inPlace = useAnimatedStyle(() => ({ opacity: charmAway.get() ? 0 : 1 }));
  const keepsakeSize = Math.round(useLinesHeight(typography.cardTitle, typography.small));
  // Leather by lamplight; by day pale card paper (the dark leather outweighed the letter above it, the user's call).
  const card = theme.dark ? theme.card : { ink: colors.cardInk, inkMuted: colors.cardMuted, gilt: theme.coin.face };
  const byDate = useMemo(() => new Map(entries.map((e) => [e.localDate, e])), [entries]);
  const dates = useMemo(() => entries.map((e) => e.localDate), [entries]);
  const { current, longest } = useMemo(() => streaks(dates, today), [dates, today]);
  const days = useMemo(() => {
    const first = dates.reduce<string | null>((min, d) => (!min || d < min ? d : min), null);
    const since = first ? Math.round((atLocalTime(today, 12).getTime() - atLocalTime(first, 12).getTime()) / 86_400_000) + 1 : 0;
    return recentDays(dates, today, Math.min(MAX_DAYS, Math.max(MIN_DAYS, since)));
  }, [dates, today]);
  const settled = useSettled();
  const latest = useMemo(() => [...days].reverse(), [days]);
  const { month } = parseLocalDate(today);
  const keepsake = useCharms().items.find((a) => a.key === today.slice(0, 7));
  const notch = useRef<number | null>(null);
  // Seven whole days, never a sliver: the strip's width (less its side padding) is shared out among them, and it
  // stops on a whole day (the review found the first day cut off).
  const pad = spacing.lg - DESK_RULE_INSET - 1;
  const aside = DESK_RULE_INSET + 1 + pad;
  // As wide as the card leaves it, known before it is measured, or the whole strip would be laid out twice.
  const { width } = useWindowDimensions();
  const [stripW, setStripW] = useState(width - spacing.gutter * 2 - aside * 2);
  // The padding sits outside the scrolling window, so the window is exactly seven days wide (padding inside it showed
  // a sliver of an eighth day at the left edge).
  const DAY_W = stripW / DAYS_SHOWN;
  const fit = coinFit(DAY_W);
  const { size: COIN, ...coinIs } = fit;
  const coinBox = [styles.coin, { width: COIN, height: COIN, borderRadius: COIN }];
  const coinNumber = [typography.stamp, styles.coinNumber, { fontSize: coinIs.number, lineHeight: coinIs.number * 1.3 }];
  // Where the run ends: today once it's written, otherwise yesterday (the run still stands until today is over).
  const runEnd = current === 0 ? null : byDate.has(today) ? today : days[days.length - 2]?.date ?? null;
  const openCalendar = () => router.push({ pathname: '/calendar/[year]', params: { year: today.slice(0, 4) } });
  const best = Math.max(longest, current);
  const run = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
  const headline = current > 0 ? `${run(current)} in a row` : `Your best · ${run(best)}`;
  const support = current === 0 ? null : best > current ? `Your best · ${run(best)}` : current > 1 ? 'Your best run yet' : 'Write tomorrow to make it two';
  return (
    <StampsCard style={{ paddingLeft: 0, paddingRight: 0, paddingTop: spacing.lg, paddingBottom: spacing.md, gap: spacing.md }}>
      {/* The whole card opens the year's calendar; the charm and the written days, over it, open themselves. */}
      <Pressable onPress={openCalendar} onPressIn={pressHaptic} onPressOut={releaseHaptic} unstable_pressDelay={40} accessibilityRole="button" accessibilityLabel={`${headline}. See every day of ${today.slice(0, 4)}`}
        style={({ pressed }) => [StyleSheet.absoluteFill, { backgroundColor: pressed ? withAlpha(card.ink, 0.07) : 'transparent' }]} />
      <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg }}>
        <View pointerEvents="none" style={{ flex: 1, gap: spacing.xxs }}>
          <Text style={[typography.stamp, { color: theme.dark ? card.gilt : card.inkMuted }]} accessibilityLabel="Stamps, the days in a row you have written">STAMPS</Text>
          <Text numberOfLines={2} style={[typography.cardTitle, { color: card.ink }]}>{`${headline}${HAND_TAIL}`}</Text>
          {support ? <Text style={[typography.small, { color: card.inkMuted }]}>{support}</Text> : null}
        </View>
        {/* This month's keepsake, standing free on the leather; it opens Keepsakes. */}
        <PressableScale onPress={() => router.navigate('/keepsakes')} accessibilityRole="button" hitSlop={8}
          accessibilityLabel={`${monthName(month)}'s ${keepsake?.title ?? 'mystery charm'}${keepsake ? `, ${keepsake.progress} of ${keepsake.goal} days` : ''}. See your charms`}>
          {keepsake ? <Animated.View ref={charmSpot} collapsable={false} style={inPlace}><CharmInRow item={keepsake} size={keepsakeSize} around={WITH_FACE} /></Animated.View> : <Text style={[typography.title,{color:card.gilt}]}>?</Text>}
        </PressableScale>
      </View>
      <FlatList
        // Today first, turned round: it opens on today by itself, and only the days near the window are built (every day since your first page was, twice, as Home opened).
        data={latest}
        inverted
        horizontal
        keyExtractor={(day) => day.date}
        initialNumToRender={DAYS_SHOWN + 1}
        maxToRenderPerBatch={DAYS_SHOWN}
        windowSize={settled ? 5 : 1}
        getItemLayout={(_, index) => ({ length: DAY_W, offset: DAY_W * index, index })}
        style={{ marginHorizontal: aside, overflow: 'hidden' }}
        onLayout={(e) => { const w = e.nativeEvent.layout.width; if (Math.abs(w - stripW) > 0.5) setStripW(w); }}
        snapToInterval={DAY_W}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        // A sideways drag here moves the days, not the page: hold the page slider while a finger is down.
        onTouchStart={() => holdPager(true)}
        onTouchEnd={() => holdPager(false)}
        onTouchCancel={() => holdPager(false)}
        onMomentumScrollEnd={() => holdPager(false)}
        // A notch for each day passing under the finger, like a dial.
        scrollEventThrottle={16}
        onScroll={(e) => {
          const at = Math.round(e.nativeEvent.contentOffset.x / DAY_W);
          if (notch.current !== null && at !== notch.current) notchHaptic();
          notch.current = at;
        }}
        contentContainerStyle={{ paddingTop: spacing.xxs, paddingBottom: spacing.xs }}
        renderItem={({ item: day, index }) => {
          const entry = byDate.get(day.date);
          const { day: n, month: m } = parseLocalDate(day.date);
          const onPress = entry ? () => router.push(`/memory/${entry.id}`) : day.today ? () => openLetter() : openCalendar;
          const top = n === 1 ? monthName(m).slice(0, 3).toUpperCase() : WEEKDAY[atLocalTime(day.date, 12).getDay()];
          const joinedBefore = day.written && latest[index + 1]?.written;
          const joinedAfter = day.written && latest[index - 1]?.written;
          const flame = day.date === runEnd;
          return (
            <Pressable onPress={onPress} accessibilityRole="button"
              accessibilityLabel={`${formatDisplayDate(day.date)}${day.written ? ', written' : day.today ? ', today' : ''}${flame ? `, ${current} days in a row` : ''}`}
              style={({ pressed }) => ({ width: DAY_W, alignItems: 'center', gap: spacing.xs, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
              <Text style={[typography.stampSmall, { letterSpacing: 1, color: n === 1 || day.today ? card.ink : card.inkMuted }]}>{top}</Text>
              <View style={{ alignSelf: 'stretch', height: COIN, alignItems: 'center', justifyContent: 'center' }}>
                {/* Days written in a row are joined by a bar; nothing is drawn between the others. */}
                {joinedBefore ? <View style={{ position: 'absolute', left: 0, width: '50%', top: (COIN - coinIs.bar) / 2, height: coinIs.bar, backgroundImage: barFace(theme.coin) }} /> : null}
                {joinedAfter ? <View style={{ position: 'absolute', right: 0, width: '50%', top: (COIN - coinIs.bar) / 2, height: coinIs.bar, backgroundImage: barFace(theme.coin) }} /> : null}
                {day.written ? (
                  <StampCoin fit={fit} day={n} flame={flame} />
                ) : day.today ? (
                  // Today, not yet written: a ring waiting for its coin (Write is the bar's job, so no plus here).
                  <WaitingCoin size={COIN} ink={card.gilt}>
                    <Text allowFontScaling={false} style={[coinNumber, { color: card.ink }]}>{n}</Text>
                  </WaitingCoin>
                ) : (
                  // Missed: only its number, on the leather (no empty hole).
                  <View style={coinBox}>
                    <Text allowFontScaling={false} style={[coinNumber, { color: card.inkMuted, fontSize: coinIs.missed }]}>{n}</Text>
                  </View>
                )}
              </View>
            </Pressable>
          );
        }}
      />
    </StampsCard>
  );
}

export type LookbackTile = { key: string; icon: ComponentProps<typeof Ionicons>['name']; title: string; line: string; label: string; onPress: () => void };

/**
 * The foot of Home: your year (only once it's bound, at wrapped time), pages to look back on, and a letter for later.
 * The quietest thing on the page, so plain rows in one card, the same as You's.
 */
export function HomeTiles({ today, reviewYear, lookbacks = [] }: { today: string; reviewYear: number | undefined; lookbacks?: readonly LookbackTile[] }) {
  const later = laterNow(useCapsules(), today);
  return (
    <ListGroup>
      {reviewYear !== undefined ? (
        <ListRow icon="book-outline" label={`Your ${reviewYear}`} sub="Bound and ready to open" onPress={() => router.push(`/review/${reviewYear}`)} />
      ) : null}
      {lookbacks.map((t) => <ListRow key={t.key} icon={t.icon} label={t.title} hint={t.label} sub={t.line} onPress={t.onPress} />)}
      {/* A letter that's here already leads the page, so this row doesn't say it again. */}
      <ListRow icon="time-outline" label="Later" hint="letters to your future self" sub={later.here ? undefined : later.line ?? 'Seal a letter for a day to come'}
        onPress={() => router.push(later.here ? '/future' : later.href as Href)} />
    </ListGroup>
  );
}

const styles = StyleSheet.create({
  coin: { alignItems: 'center', justifyContent: 'center' },
  coinNumber: { letterSpacing: 0, fontVariant: ['lining-nums'], paddingRight: 0 },
});
