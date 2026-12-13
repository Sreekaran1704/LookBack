import { homeScroll } from '../../components/keepsakeTargets';
import { useReceivedLetters } from '../../hooks/useSharing';
import { sameDayPairs } from '../../lib/sameDay';
import { reviewAvailable } from '../../lib/yearReview';
import { CapsuleArrival } from '../../components/CapsuleLetters';
import { useWornCharms } from '../../components/Keepsake';
import { HomeDays, HomeGreeting, HomeTiles } from '../../components/HomeParts';
import { SectionLabel } from '../../components/ListParts';
import { useCapsules } from '../../hooks/useCapsules';
import { router } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, View, useWindowDimensions } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useHomeTopRequest, useNavScroll } from '../../components/NavBar';
import { PageFooter, usePageContentStyle } from '../../components/Screen';
import { TodaySpread } from '../../components/TodaySpread';
import { LookbackLetter, MemoryLetters } from '../../components/scrapbook/MemoryLetters';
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
  // Where "Today" sits on the page, so writing can bring it up above the keyboard.
  const todayY = useRef(0);
  const [writing, setWriting] = useState(false);
  const reduced = useReducedMotion();
  const alignDiary = useCallback(() => {
    scroll.current?.scrollTo({ y: Math.max(0, todayY.current - spacing.md), animated: !reduced });
  }, [reduced, spacing.md, scroll]);
  useEffect(() => {
    if (!writing) return;
    const frame = requestAnimationFrame(alignDiary);
    const keyboard = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', alignDiary);
    return () => { cancelAnimationFrame(frame); keyboard.remove(); };
  }, [alignDiary, writing]);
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
  // This month's charms, worn on your portrait.
  const charms = useWornCharms(entries, today);

  const comesBack = years.length > 0 || capsules.length > 0;
  const extras = (
    <>
      {halfYear ? <LookbackLetter label={`Half a year ago · ${formatMonthDay(halfYear.localDate)}`} onPress={() => openMemory(halfYear.id)} /> : null}
      {firstPage ? <LookbackLetter label={`${firstPage.days} days ago you wrote your first page`} onPress={() => openMemory(firstPage.entry.id)} /> : null}
    </>
  );
  const todayPage = (
    <View onLayout={(e) => (todayY.current = e.nativeEvent.layout.y)}>
      <SectionLabel title={todayEntry ? 'Today’s memory' : 'Today’s page'} note={writing || todayEntry || comesBack ? undefined : 'What would you like to remember?'} />
      {/* The diary lying open at today's page: you write on it right here. */}
      <TodaySpread
        entry={todayEntry ?? null}
        today={today}
        width={contentW}
        onOpen={() => todayEntry && router.push(`/memory/${todayEntry.id}`)}
        onWrite={(mode) => router.push({ pathname: '/entry', params: { mode } })}
        onWritingChange={setWriting}
      />
      {comesBack ? null : extras}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView ref={scroll} automaticallyAdjustKeyboardInsets directionalLockEnabled contentContainerStyle={[pageContent, writing && Platform.OS === 'android' && { paddingBottom: 132 }]} keyboardShouldPersistTaps="handled" onScroll={onScroll} scrollEventThrottle={16}>
        {/* The day, a hello, and you. Writing and settings live in the bar at the bottom. */}
        {/* Above the letters: the room an open letter rises into reaches up under the portrait and caught its taps. */}
        <View style={{ zIndex: 1 }}>
          <HomeGreeting today={today} name={profile?.name ?? ''} portrait={profile?.portrait ?? null} charms={charms} />
        </View>

        {/* The heart of it: on a day something comes back, the letters lead; otherwise today's page does. */}
        {comesBack ? (
          <View>
            {/* The date is already the page's heading; this corner says how many came back instead. */}
            <SectionLabel title="From your past self" detail={lettersLabel(years.length + capsules.length)} />
            {capsules.map((capsule) => <CapsuleArrival key={capsule.id} capsule={capsule} />)}
            {years.length > 0 ? <MemoryLetters entries={years} today={today} paired={paired} onOpen={openMemory} /> : null}
            {extras}
          </View>
        ) : todayPage}

        {comesBack ? todayPage : null}

        {!writing && entries.length > 0 ? <HomeDays entries={entries} today={today} /> : null}

        {/* No "For later" heading over one tile, and no "Your years · Open" row: the tile says what it is, and Years is
            in the bar. */}
        {!writing ? <HomeTiles today={today} reviewYear={reviewYear} /> : null}
        <PageFooter label="page 1 · the cover" />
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
