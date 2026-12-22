import { portraitTarget } from './keepsakeTargets';
import { CouplePortraits, useHomePartner } from './Couple';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useRef, type ComponentProps, type ComponentRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Entry } from '../data';
import { useCapsules } from '../hooks/useCapsules';
import { recentDays, streaks } from '../lib/calendar';
import { atLocalTime, formatDayMonth, formatDisplayDate, greetingFor, parseLocalDate } from '../lib/dates';
import { useCharms } from '../hooks/useCharms';
import { monthName } from '../lib/yearSpread';
import { useTheme, withAlpha } from '../theme';
import { GOLD, GOLD_DARK, GOLD_LIGHT, WALNUT_DARK } from '../theme/keepsake';
import { CharmInPlace } from './KeepsakeReveal';
import { holdPager } from './pagerPosition';
import { PersonSeal } from './PersonSeal';
import { useFriendNumber } from '../hooks/useSharing';
import { PressableScale } from './PressableScale';
import type { IconName } from './Buttons';
import { BarBadge, BarCard, DESK_RULE_INSET, HAND_TAIL, Panel, useInkCard } from './Screen';
import { notchHaptic } from '../lib/haptics';

/** The pieces of Home: the date and a hello at the top, the strip of days (with this month's charms), and the tiles. */

/**
 * The top of Home: today's date big in gilt ("4 December"), "good morning, Sree" under it, and your portrait on the
 * right (it opens You).
 */
export function HomeGreeting({ today, name, portrait }: { today: string; name: string; portrait: string | null }) {
  // Couple view: your partner's portrait beside yours.
  const partner = useHomePartner();
  const { colors, typography, spacing } = useTheme();
  const worn = useCharms().placed.some((a) => a.category === 2);
  const hello = `${greetingFor(new Date().getHours())}${name ? `, ${name}` : ''}`;
  const friendNumber = useFriendNumber();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header" style={[typography.title, styles.emboss, { fontFamily: typography.label.fontFamily, fontVariant: ['lining-nums'], color: colors.giltBright }]}>
          {formatDayMonth(today)}
          {HAND_TAIL}
        </Text>
        <Text numberOfLines={2} style={[typography.caption, { color: colors.onDeskMuted }]}>{hello}</Text>
      </View>
      <PressableScale onPress={() => router.push('/portrait')} accessibilityRole="button" accessibilityLabel="Your portrait">
        <View ref={portraitTarget} collapsable={false} style={{ padding: 2, borderRadius: 6, borderWidth: 1, borderColor: worn ? colors.gilt : 'transparent' }}>
          {partner
            ? <CouplePortraits name={name} portrait={portrait} partner={partner} size={60} frame={friendNumber} />
            : <PersonSeal name={name || 'you'} portrait={portrait} size={72} personal frame={friendNumber} />}
        </View>
      </PressableScale>
    </View>
  );
}

/** The strip shows exactly this many whole days (its width is shared out among them), and each day's coin. */
const DAYS_SHOWN = 7;
const DAY_W_GUESS = 44;
const COIN = 32;
/** This month's keepsake, at the streak card's top right: quieter than the run beside it and your portrait above. */
const KEEPSAKE_SIZE = 50;
const MIN_DAYS = 30;
const MAX_DAYS = 730;
const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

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
  const { month } = parseLocalDate(today);
  const keepsake = useCharms().items.find((a) => a.key === today.slice(0, 7));
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const notch = useRef<number | null>(null);
  // Seven whole days, never a sliver: the strip's width (less its side padding) is shared out among them, and it
  // stops on a whole day (the review found the first day cut off).
  const [stripW, setStripW] = useState(0);
  const pad = spacing.lg - DESK_RULE_INSET - 1;
  // The padding sits outside the scrolling window, so the window is exactly seven days wide (padding inside it showed
  // a sliver of an eighth day at the left edge).
  const DAY_W = stripW > 0 ? stripW / DAYS_SHOWN : DAY_W_GUESS;
  // Where the run ends: today once it's written, otherwise yesterday (the run still stands until today is over).
  const runEnd = current === 0 ? null : byDate.has(today) ? today : days[days.length - 2]?.date ?? null;
  const best = Math.max(longest, current);
  const goldText = { color: WALNUT_DARK };
  return (
    <Panel desk style={{ paddingLeft: 0, paddingRight: 0, paddingTop: spacing.lg, paddingBottom: spacing.md, gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[typography.stamp, { color: card.gilt }]}>WRITING STREAK</Text>
          {/* The run in big lining figures, the words beside it. */}
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
            <Text style={[typography.title, { color: card.ink, fontSize: 46, lineHeight: 52, fontVariant: ['lining-nums'], paddingRight: 0 }]}>{current}</Text>
            <Text numberOfLines={1} style={[typography.label, { color: card.ink, flex: 1 }]}>{`${current === 1 ? 'day' : 'days'} in a row${HAND_TAIL}`}</Text>
          </View>
          <Text style={[typography.small, { color: card.inkMuted, fontVariant: ['lining-nums'] }]}>
            {best > current ? `Your best · ${best} days` : current > 1 ? 'Your best run yet' : 'Write tomorrow to make it two'}
          </Text>
        </View>
        {/* This month's keepsake, standing free on the leather; it opens Keepsakes. */}
        <PressableScale onPress={() => router.navigate('/keepsakes')} accessibilityRole="button" hitSlop={8}
          accessibilityLabel={`${monthName(month)}'s ${keepsake?.title ?? 'mystery charm'}. See your charms`}
          style={{ alignItems: 'center', gap: 2 }}>
          {keepsake ? <CharmInPlace item={keepsake} size={KEEPSAKE_SIZE} alone /> : <Text style={[typography.title,{color:card.gilt}]}>?</Text>}
          <Text style={[typography.stamp, { color: card.inkMuted, fontSize: 10, lineHeight: 13, fontVariant: ['lining-nums'] }]}>{keepsake ? `${keepsake.progress} OF ${keepsake.goal}` : 'MYSTERY'}</Text>
        </PressableScale>
      </View>
      <ScrollView
        ref={strip}
        // A new length (pages from an earlier start restored or removed) builds the strip afresh: Android keeps the old
        // scroll position when the content shrinks, which left the strip scrolled past its end, blank.
        // …and so does a new day width (known once the strip is measured), for the same reason.
        key={`${days.length}:${Math.round(DAY_W * 10)}`}
        horizontal
        style={{ marginHorizontal: DESK_RULE_INSET + 1 + pad, overflow: 'hidden' }}
        onLayout={(e) => { const w = e.nativeEvent.layout.width; if (Math.abs(w - stripW) > 0.5) setStripW(w); }}
        snapToInterval={DAY_W}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        onContentSizeChange={() => strip.current?.scrollToEnd({ animated: false })}
        // A sideways drag here moves the days, not the page: hold the page slider while a finger is down.
        onTouchStart={() => holdPager(true)}
        onTouchEnd={() => holdPager(false)}
        onTouchCancel={() => holdPager(false)}
        onMomentumScrollEnd={() => holdPager(false)}
        // A notch for each day passing under the finger, like a dial (none on the first layout's jump to the end).
        scrollEventThrottle={16}
        onScroll={(e) => {
          const at = Math.round(e.nativeEvent.contentOffset.x / DAY_W);
          if (notch.current !== null && at !== notch.current) notchHaptic();
          notch.current = at;
        }}
        contentContainerStyle={{ paddingTop: 2, paddingBottom: 4 }}
      >
        {days.map((day, i) => {
          const entry = byDate.get(day.date);
          const { day: n, month: m } = parseLocalDate(day.date);
          const onPress = entry ? () => router.push(`/memory/${entry.id}`) : day.today ? () => router.push('/entry') : undefined;
          const top = n === 1 ? monthName(m).slice(0, 3).toUpperCase() : WEEKDAY[atLocalTime(day.date, 12).getDay()];
          const joinedBefore = day.written && days[i - 1]?.written;
          const joinedAfter = day.written && days[i + 1]?.written;
          const flame = day.date === runEnd;
          return (
            <Pressable key={day.date} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'}
              accessibilityLabel={`${formatDisplayDate(day.date)}${day.written ? ', written' : day.today ? ', today' : ''}${flame ? `, ${current} days in a row` : ''}`}
              style={({ pressed }) => ({ width: DAY_W, alignItems: 'center', gap: 6, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
              <Text style={[typography.stamp, { fontSize: 10, lineHeight: 13, letterSpacing: 1, color: n === 1 || day.today ? card.gilt : card.inkMuted }]}>{top}</Text>
              <View style={{ alignSelf: 'stretch', height: COIN, alignItems: 'center', justifyContent: 'center' }}>
                {/* The tooled rule running through the days: a gold bar where days are written in a row. */}
                <View style={{ position: 'absolute', left: 0, right: 0, top: COIN / 2 - 0.5, height: 1, backgroundColor: withAlpha(card.gilt, 0.22) }} />
                {joinedBefore ? <View style={{ position: 'absolute', left: 0, width: '50%', top: COIN / 2 - 1.5, height: 3, backgroundImage: GOLD_BAR }} /> : null}
                {joinedAfter ? <View style={{ position: 'absolute', right: 0, width: '50%', top: COIN / 2 - 1.5, height: 3, backgroundImage: GOLD_BAR }} /> : null}
                {day.written ? (
                  // Written: a struck gold coin, its number stamped in.
                  <View style={[styles.coin, { backgroundImage: GOLD_COIN, boxShadow: `0px 2px 3px ${withAlpha(WALNUT_DARK, 0.65)}, inset 0px 1px 0px ${withAlpha(GOLD_LIGHT, 0.9)}` }]}>
                    <View style={[StyleSheet.absoluteFill, { margin: 3, borderRadius: COIN, borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(WALNUT_DARK, 0.35) }]} />
                    {flame ? <Ionicons name="flame" size={14} color={WALNUT_DARK} /> : <Text style={[typography.stamp, styles.coinNumber, goldText]}>{n}</Text>}
                  </View>
                ) : day.today ? (
                  // Today, not yet written: a gilt ring waiting for its coin.
                  <View style={[styles.coin, { borderWidth: 1.5, borderColor: card.gilt, backgroundColor: withAlpha(card.gilt, 0.1) }]}>
                    <Ionicons name="add" size={16} color={card.gilt} />
                  </View>
                ) : (
                  // Missed: pressed blind into the leather.
                  <View style={[styles.coin, { width: COIN - 6, height: COIN - 6, backgroundColor: withAlpha(WALNUT_DARK, 0.35), boxShadow: `inset 0px 1px 2px ${withAlpha(WALNUT_DARK, 0.7)}, 0px 1px 0px ${withAlpha(GOLD_LIGHT, 0.08)}` }]}>
                    <Text style={[typography.stamp, styles.coinNumber, { color: card.inkMuted, fontSize: 12 }]}>{n}</Text>
                  </View>
                )}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </Panel>
  );
}

/** Polished gold for the coins (lit from the top left) and the bar that joins a run. */
const GOLD_COIN = `radial-gradient(circle at 35% 30%, ${GOLD_LIGHT} 0%, ${GOLD} 55%, ${GOLD_DARK} 100%)`;
const GOLD_BAR = `linear-gradient(180deg, ${GOLD_LIGHT} 0%, ${GOLD} 50%, ${GOLD_DARK} 100%)`;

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
export type LookbackTile = { key: string; icon: ComponentProps<typeof Ionicons>['name']; title: string; line: string; label: string; onPress: () => void };

export function HomeTiles({ today, reviewYear, lookbacks = [] }: { today: string; reviewYear: number | undefined; lookbacks?: readonly LookbackTile[] }) {
  const { spacing } = useTheme();
  const sealed = useCapsules().filter((c) => c.opensOn > today).length;
  return (
    <View style={{ gap: spacing.md }}>
      {lookbacks.map((t) => <Tile key={t.key} icon={t.icon} title={t.title} line={t.line} label={t.label} onPress={t.onPress} />)}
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
  coin: { width: COIN, height: COIN, borderRadius: COIN, alignItems: 'center', justifyContent: 'center' },
  coinNumber: { fontSize: 14, lineHeight: 18, letterSpacing: 0, fontVariant: ['lining-nums'], paddingRight: 0 },
  emboss: { textShadowColor: 'rgba(0, 0, 0, 0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0 },
});
