import { router } from 'expo-router';
import { useMemo } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { DiaryDock } from '../components/DiaryDock';
import { CharmDiary } from '../components/Keepsake';
import { SectionLabel } from '../components/ListParts';
import { PageFooter, PageHeader, Panel, usePageContentStyle, useInkCard } from '../components/Screen';
import { PaperBackground } from '../components/scrapbook/PaperBackground';
import { Raster } from '../components/scrapbook/Raster';
import { useAllEntries, useToday } from '../hooks/useData';
import { parseLocalDate } from '../lib/dates';
import { keepsake, keepsakeLine, keepsakeMonths, type Keepsake } from '../lib/keepsake';
import { monthName } from '../lib/yearSpread';
import { useTheme } from '../theme';

/**
 * The charms of every month you wrote in, newest first, grouped by year: a little diary per month with a charm
 * hung on it for every day you wrote, each as far as it got.
 */
export default function KeepsakesScreen() {
  const theme = useTheme();
  const bar = useInkCard();
  const { typography, spacing } = theme;
  const pageContent = usePageContentStyle({ thumbBar: true });
  const today = useToday();
  const { width } = useWindowDimensions();
  const { data: entries = [] } = useAllEntries();
  const palette = theme.year(parseLocalDate(today).year);
  const dates = useMemo(() => entries.map((e) => e.localDate), [entries]);
  const years = useMemo(() => {
    const groups = new Map<number, Keepsake[]>();
    for (const { year, month } of keepsakeMonths(dates, today)) {
      // Only months you wrote in: a month with no charm on it isn't shown.
      const k = keepsake(dates, year, month, today);
      if (k.got > 0) groups.set(year, [...(groups.get(year) ?? []), k]);
    }
    return [...groups.entries()];
  }, [dates, today]);
  const complete = years.reduce((n, [, ks]) => n + ks.filter((k) => k.complete).length, 0);
  const cell = Math.floor((width - (spacing.gutter + spacing.xs) * 2 - spacing.md) / 2);

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView contentContainerStyle={pageContent}>
        <PageHeader title="Charms" count={complete || undefined}
          subtitle={complete ? `${complete} diaries full · a charm for every day` : 'a new charm on the diary for every day you write'} accent={palette.secondary} />
        {years.map(([year, ks]) => (
          <View key={year}>
            <SectionLabel title={String(year)} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
              {ks.map((k) => (
                <View key={k.month} style={{ width: cell }} accessible accessibilityLabel={`${monthName(k.month)} ${year}, charms: ${keepsakeLine(k)}`}>
                  <Panel bar style={{ alignItems: 'center', gap: spacing.xs, paddingRight: spacing.md }}>
                    <Raster>
                      <View style={{ paddingVertical: spacing.sm }}>
                        <CharmDiary keepsake={k} width={cell - spacing.gutter - spacing.xl} />
                      </View>
                    </Raster>
                    <Text style={[typography.label, { color: bar.ink, alignSelf: 'stretch', textAlign: 'center' }]}>{`${monthName(k.month)} `}</Text>
                    <Text numberOfLines={1} style={[typography.small, { color: bar.muted, alignSelf: 'stretch', textAlign: 'center' }]}>
                      {k.complete ? 'finished' : `${k.got} of ${k.pieces.length} charms`}
                    </Text>
                  </Panel>
                </View>
              ))}
            </View>
          </View>
        ))}
        <PageFooter label="the charms · a diary for every month" />
      </Animated.ScrollView>
      <DiaryDock actions={[{ key: 'back', label: 'Back', icon: 'chevron-back', onPress: () => router.back() }]} />
    </View>
  );
}
