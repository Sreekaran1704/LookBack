import { useLocalSearchParams } from 'expo-router';
import { useContext, useMemo } from 'react';
import { Text, View } from 'react-native';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { YearTake } from '../../components/YearTake';
import { pretendYear } from '../../dev/yearDemo';
import { useToday, useYearEntries } from '../../hooks/useData';
import { yearScenes } from '../../lib/yearReview';
import { makeTheme, ThemeContext, useTheme } from '../../theme';

/** Your year, bound: `YearTake` once its letters are read. `pretend` (Developer) shows a made-up year instead of yours. */
export default function ReviewScreen() {
  const { pretend, day } = useLocalSearchParams<{ pretend?: string; day?: string }>();
  const now = useContext(ThemeContext);
  // A made-up year can be looked at by day on another paper, without changing the person's own look.
  const other = useMemo(() => (pretend && day ? { ...now, theme: makeTheme({ ...now.look, paper: day, tone: 'light' }, 1) } : null), [pretend, day, now]);
  return other ? <ThemeContext.Provider value={other}><Review /></ThemeContext.Provider> : <Review />;
}

function Review() {
  const { year: param, pretend } = useLocalSearchParams<{ year: string; pretend?: string }>();
  const year = Number(param);
  const today = useToday();
  const { data: own } = useYearEntries(year);
  const { colors, typography, spacing } = useTheme();
  const entries = useMemo(() => (pretend ? pretendYear(year, pretend) : own), [pretend, year, own]);
  // The take is laid out once: a letter that syncs in while you watch waits for the next time.
  const scenes = useMemo(() => (entries ? yearScenes(entries, year, today) : null), [entries, year, today]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.desk }}>
      {entries && scenes?.length ? <YearTake year={year} entries={entries} scenes={scenes} today={today} /> : (
        <>
          <PaperBackground variant="plain" desk />
          {scenes ? (
            <View style={{ flex: 1, justifyContent: 'center', padding: spacing.gutter, gap: spacing.sm }}>
              <Text accessibilityRole="header" style={[typography.title, { color: colors.giltBright }]}>{`${year} has no letters`}</Text>
              <Text style={[typography.caption, { color: colors.onDeskMuted }]}>There is nothing to bind yet. One letter is enough.</Text>
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}
