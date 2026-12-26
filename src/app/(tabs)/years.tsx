import { yearsScroll } from '../../components/keepsakeTargets';
import { memo, useState } from 'react';
import { View } from 'react-native';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import Animated from 'react-native-reanimated';
import { useNavScroll } from '../../components/NavBar';
import { PAPER_TABS_H } from '../../components/PaperTabs';
import { PageSearch, useSearchPillSpace } from '../../components/PageSearch';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageHeader, usePageContentStyle } from '../../components/Screen';
import { YearsCupboard } from '../../components/YearsCupboard';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { useToday } from '../../hooks/useData';
import { useShownLetters } from '../../hooks/useLetters';
import { groupByYear, parseLocalDate } from '../../lib/dates';
import { useTheme } from '../../theme';

/** Every year's diary in the cupboard, on a page of its own (the bar's Years button). Tap a spine to open that year. */
function YearsScreen() {
  const theme = useTheme();
  const { spacing } = theme;
  const pageContent = usePageContentStyle();
  const onScroll = useNavScroll();
  const { width } = useWindowDimensions();
  const today = useToday();
  // In Love view the shelf holds only what you two wrote to each other.
  const { data: entries = [], love } = useShownLetters();
  const palette = theme.year(parseLocalDate(today).year);
  const years = groupByYear(entries);
  const oldest = years[years.length - 1]?.year;
  const insets = useSafeAreaInsets();
  const pillSpace = useSearchPillSpace();
  // The room under the title, which the bookcase fills with shelves for the years to come.
  const [room, setRoom] = useState(0);

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView ref={yearsScroll} contentContainerStyle={pageContent} onScroll={onScroll} scrollEventThrottle={16}>
        <PageHeader
          title="Flashback"
          hint="your past years"
          count={years.length > 0 ? years.length : undefined}
          subtitle={oldest !== undefined ? undefined : love ? 'The years you wrote to each other will stand here.' : 'Your diaries will stand here.'}
          accent={palette.secondary}
          buddyAccent={palette.primary}
          wall
        />
        {/* The shelf stands at the foot of the page, under the thumb (one-handed, like the bar), not up under the title; no
            footer under it (the user's call), so it sits right above the search button. */}
        <View style={{ flex: 1, justifyContent: 'flex-end' }} onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h !== room) setRoom(h); }}>
          <YearsCupboard entries={entries} today={today} width={width - spacing.gutter * 2} fillHeight={room} love={love} />
        </View>
        {/* Room for the search pill above the bar. */}
        <View style={{ height: pillSpace }} />
      </Animated.ScrollView>
      {entries.length > 0 ? <PageSearch bottom={PAPER_TABS_H + insets.bottom + spacing.md} /> : null}
    </View>
  );
}

// Memoised, ignoring props: the page slider re-renders every page when the route changes, and the first time the bar
// opens a page the router hands it a new route object, which rebuilt the whole page once (Settings: 90 ms, the stutter at
// the end of the first swipe to it). The page reads everything it needs through hooks, so its props never matter.
export default memo(YearsScreen, () => true);
