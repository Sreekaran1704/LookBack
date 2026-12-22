import { homeScroll } from '../../components/keepsakeTargets';
import { useReceivedLetters } from '../../hooks/useSharing';
import { sameDayPairs } from '../../lib/sameDay';
import { reviewAvailable } from '../../lib/yearReview';
import { CapsuleArrival } from '../../components/CapsuleLetters';
import { HomeDays, HomeGreeting, HomeTiles } from '../../components/HomeParts';
import { CoupleHome, useHomePartner } from '../../components/Couple';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SectionLabel } from '../../components/ListParts';
import { useCapsules } from '../../hooks/useCapsules';
import { router } from 'expo-router';
import { memo, useCallback, useRef, useState, type ComponentRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useHomeTopRequest, useNavScroll } from '../../components/NavBar';
import { usePageContentStyle } from '../../components/Screen';
import { SPREAD_RATIO, TodaySpread } from '../../components/TodaySpread';
import { TodayWriter, type Rect } from '../../components/TodayWriter';
import { MemoryLetters } from '../../components/scrapbook/MemoryLetters';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { useAllEntries, useProfile, useToday } from '../../hooks/useData';
import { formatMonthDay, parseLocalDate } from '../../lib/dates';
import { lookbackFor } from '../../lib/lookback';
import { useTheme } from '../../theme';

function MemoriesScreen() {
  const theme = useTheme();
  const { spacing } = theme;
  const { width } = useWindowDimensions();
  const today = useToday();
  const { data: entries = [] } = useAllEntries();
  const { data: profile } = useProfile();
  // A sealed letter keeps waiting on Home from its day until it's read, even if the app wasn't opened that day.
  const capsules = useCapsules().filter((capsule) => capsule.opensOn <= today && !capsule.openedAt);
  // Tapping Home while on home scrolls back to the top.
  const scroll = homeScroll;
  // Writing lifts today's page off the diary into a sheet over the whole page (`TodayWriter`), and settles it back.
  const root = useRef<ComponentRef<typeof View>>(null);
  const rightPage = useRef<ComponentRef<typeof View>>(null);
  const [writing, setWriting] = useState(false);
  const [kept, setKept] = useState<{ at: number; first: boolean } | null>(null);
  const measurePage = useCallback(() => new Promise<Rect | null>((resolve) => {
    const page = rightPage.current;
    const host = root.current;
    if (!page || !host) return resolve(null);
    host.measureInWindow((hx, hy) => {
      page.measureInWindow((x, y, width, height) => resolve(width > 0 ? { x: x - hx, y: y - hy, width, height } : null));
    });
  }), []);
  const reduced = useReducedMotion();
  const onScroll = useNavScroll();
  useHomeTopRequest(useCallback(() => scroll.current?.scrollTo({ y: 0, animated: !reduced }), [reduced, scroll]));

  const letters = useReceivedLetters();
  const { years, halfYear, firstPage } = lookbackFor(entries, today);
  const paired = sameDayPairs(years, letters);
  const openMemory = (id: string) => router.push(`/memory/${id}`);
  const todayEntry = entries.find((e) => e.localDate === today);
  const currentYear = parseLocalDate(today).year;
  const reviewYear = [currentYear, currentYear - 1].find((year) => reviewAvailable(year, today)
    && entries.some((entry) => entry.localDate.startsWith(`${year}-`)));
  const contentW = width - spacing.gutter * 2;
  const pageContent = usePageContentStyle();

  const comesBack = years.length > 0 || capsules.length > 0;
  // Pages to look back on (half a year ago, your first page) are tiles with Future me at the foot of Home, not a slip
  // under the diary (the review found it looked out of place there).
  const lookbacks = [
    ...(halfYear ? [{ key: 'half', icon: 'time-outline' as const, title: 'Half a year ago', line: `${formatMonthDay(halfYear.localDate)} · read it again`,
      label: `Open your page from half a year ago, ${formatMonthDay(halfYear.localDate)}`, onPress: () => openMemory(halfYear.id) }] : []),
    ...(firstPage ? [{ key: 'first', icon: 'bookmark-outline' as const, title: 'Your first page', line: `${firstPage.days} days ago · read it again`,
      label: `Open your first page, written ${firstPage.days} days ago`, onPress: () => openMemory(firstPage.entry.id) }] : []),
  ];
  const todayPage = (
    <View>
      <SectionLabel title={todayEntry ? 'Today’s memory' : 'Today’s page'} note={writing || todayEntry || comesBack ? undefined : 'What would you like to remember?'} />
      {/* The diary lying open at today's page: you write on it right here. */}
      <TodaySpread
        entry={todayEntry ?? null}
        today={today}
        width={contentW}
        onOpen={() => todayEntry && router.push(`/memory/${todayEntry.id}`)}
        onWrite={(mode) => router.push({ pathname: '/entry', params: { mode } })}
        onStartWriting={() => setWriting(true)}
        writing={writing}
        pageRef={rightPage}
        kept={kept}
      />
    </View>
  );

  return (
    <View ref={root} collapsable={false} style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView ref={scroll} automaticallyAdjustKeyboardInsets directionalLockEnabled contentContainerStyle={pageContent} keyboardShouldPersistTaps="handled" onScroll={onScroll} scrollEventThrottle={16}>
        {/* The day, a hello, and you. Writing and settings live in the bar at the bottom. */}
        {/* Above the letters: the room an open letter rises into reaches up under the portrait and caught its taps. */}
        <View style={{ zIndex: 1 }}>
          <HomeGreeting today={today} name={profile?.name ?? ''} portrait={profile?.portrait ?? null} />
        </View>

        {/* Couple view: the two of you, your partner's page of today, Miss you. */}
        <CoupleHome today={today} />

        {/* The heart of it: on a day something comes back, the letters lead; otherwise today's page does. */}
        {comesBack ? (
          <View>
            {/* The date is already the page's heading; this corner says how many came back instead. */}
            <SectionLabel title="From your past self" detail={lettersLabel(years.length + capsules.length)} />
            {capsules.map((capsule) => <CapsuleArrival key={capsule.id} capsule={capsule} />)}
            {years.length > 0 ? <MemoryLetters entries={years} today={today} paired={paired} onOpen={openMemory} /> : null}
          </View>
        ) : todayPage}

        {comesBack ? todayPage : null}

        {entries.length > 0 ? <StreakFold entries={entries} today={today} /> : null}

        {/* No "For later" heading over one tile, and no "Your years · Open" row: the tile says what it is, and Years is
            in the bar. */}
        <HomeTiles today={today} reviewYear={reviewYear} lookbacks={lookbacks} />
      </Animated.ScrollView>
      {writing ? (
        <TodayWriter
          entry={todayEntry ?? null}
          today={today}
          measurePage={measurePage}
          restingHeight={contentW * SPREAD_RATIO}
          onWrite={(mode) => router.push(mode === 'full' ? '/entry' : { pathname: '/entry', params: { mode } })}
          onDone={(done) => {
            setWriting(false);
            if (done) setKept({ at: Date.now(), first: done.first });
          }}
        />
      ) : null}
    </View>
  );
}


/** "1 letter", "4 letters". */
function lettersLabel(count: number): string {
  return count === 1 ? '1 letter' : `${count} letters`;
}

// Memoised, ignoring props: the page slider re-renders every page when the route changes, and the first time the bar
// opens a page the router hands it a new route object, which rebuilt the whole page once (Settings: 90 ms, the stutter at
// the end of the first swipe to it). The page reads everything it needs through hooks, so its props never matter.
export default memo(MemoriesScreen, () => true);

/**
 * The streak card; in couple view (the user's mockup) a slim "Writing streak" row on the page, which opens to the
 * card on a tap.
 */
function StreakFold({ entries, today }: { entries: Parameters<typeof HomeDays>[0]['entries']; today: string }) {
  const theme = useTheme();
  const couple = useHomePartner();
  const [open, setOpen] = useState(false);
  if (!couple) return <HomeDays entries={entries} today={today} />;
  const { colors, typography, spacing } = theme;
  return (
    <View style={{ gap: spacing.md }}>
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }}
        style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderRadius: 12,
          backgroundColor: theme.couple?.soft ?? colors.panel }}>
        <Text style={[typography.stamp, { color: colors.onDesk, flex: 1, fontSize: 17, letterSpacing: 3 }]}>WRITING STREAK</Text>
        <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={20} color={colors.onDesk} />
      </Pressable>
      {open ? <HomeDays entries={entries} today={today} /> : null}
    </View>
  );
}
