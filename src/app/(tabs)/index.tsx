import { homeScroll } from '../../components/keepsakeTargets';
import { useReceivedLetters } from '../../hooks/useSharing';
import { sameDayPairs } from '../../lib/sameDay';
import { reviewAvailable } from '../../lib/yearReview';
import { CapsuleArrival } from '../../components/CapsuleArrival';
import { HomeDays, HomeGreeting, HomeTiles } from '../../components/HomeParts';
import { ForPartner, LoveArrival, LoveStamps, useHomePartner } from '../../components/Couple';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ListGroup, ListRow, SectionLabel } from '../../components/ListParts';
import { useCapsules } from '../../hooks/useCapsules';
import { router } from '../../lib/router';
import { memo, useCallback, useState } from 'react';
import { View } from 'react-native';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { letterPage, openLetter } from '../../components/letterFlight';
import { useHomeTopRequest, useNavScroll } from '../../components/NavBar';
import { usePageContentStyle } from '../../components/Screen';
import { TodaySpread } from '../../components/TodaySpread';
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
  const reduced = useReducedMotion();
  const onScroll = useNavScroll();
  useHomeTopRequest(useCallback(() => scroll.current?.scrollTo({ y: 0, animated: !reduced }), [reduced, scroll]));

  const letters = useReceivedLetters();
  // Love view is only the two of you: what your past self wrote, and wrote for later, waits outside it (hidden, not gone).
  const love = useHomePartner() !== null;
  const { years, halfYear, firstPage } = lookbackFor(entries, today);
  const paired = sameDayPairs(years, letters);
  const openMemory = (id: string) => router.push(`/memory/${id}`);
  const todayEntry = entries.find((e) => e.localDate === today);
  const currentYear = parseLocalDate(today).year;
  const reviewYear = [currentYear, currentYear - 1].find((year) => reviewAvailable(year, today)
    && entries.some((entry) => entry.localDate.startsWith(`${year}-`)));
  const contentW = width - spacing.gutter * 2;
  const pageContent = usePageContentStyle();

  const comesBack = !love && (years.length > 0 || capsules.length > 0);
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
      <SectionLabel title={'Today’s letter'} />
      {/* The diary lying open at today's page; it lifts off into the writing page. */}
      <TodaySpread
        entry={todayEntry ?? null}
        today={today}
        width={contentW}
        onOpen={() => todayEntry && router.push(`/memory/${todayEntry.id}`)}
        onWrite={(mode) => openLetter(mode)}
        pageRef={letterPage}
      />
      <ForPartner today={today} written={!!todayEntry} />
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView ref={scroll} automaticallyAdjustKeyboardInsets directionalLockEnabled contentContainerStyle={pageContent} keyboardShouldPersistTaps="handled" onScroll={onScroll} scrollEventThrottle={16}>
        {/* The day, a hello, and you. Writing and settings live in the bar at the bottom. */}
        {/* Above the letters: the room an open letter rises into reaches up under the portrait and caught its taps. */}
        <View style={{ zIndex: 1 }}>
          <HomeGreeting today={today} name={profile?.name ?? ''} portrait={profile?.portrait ?? null} />
        </View>

        {/* Love view: your partner's letter leads once it's here; until then today's own does. */}
        <LoveArrival today={today} />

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

        <LoveStamps today={today} />

        {entries.length > 0 ? <StreakFold entries={entries} today={today} /> : null}

        {/* No "For later" heading over one tile, and no "Your years · Open" row: the tile says what it is, and Years is
            in the bar. */}
        {love ? null : <HomeTiles today={today} reviewYear={reviewYear} lookbacks={lookbacks} />}
      </Animated.ScrollView>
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

/** Your own stamps; in Love view, where the ones you strike together lead, a row that opens to them. */
function StreakFold({ entries, today }: { entries: Parameters<typeof HomeDays>[0]['entries']; today: string }) {
  const { colors, spacing, sizes } = useTheme();
  const couple = useHomePartner();
  const [open, setOpen] = useState(false);
  if (!couple) return <HomeDays entries={entries} today={today} />;
  return (
    <View style={{ gap: spacing.md }}>
      <ListGroup>
        <ListRow icon="flame-outline" label="Your own stamps" hint={open ? 'close them' : 'the days in a row you have written'} onPress={() => setOpen((v) => !v)}
          right={<Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={sizes.iconSmall} color={colors.cardMuted} />} />
      </ListGroup>
      {open ? <HomeDays entries={entries} today={today} /> : null}
    </View>
  );
}
