import { router } from 'expo-router';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { DiaryDock } from '../components/DiaryDock';
import { PageFooter, PageHeader, usePageContentStyle } from '../components/Screen';
import { PaperBackground } from '../components/scrapbook/PaperBackground';
import { LookCard } from '../components/SettingsCards';
import { useToday } from '../hooks/useData';
import { parseLocalDate } from '../lib/dates';
import { useTheme } from '../theme';

/** Opened from You: your paper and your cassette. */
export default function Screen() {
  const theme = useTheme();
  const pageContent = usePageContentStyle({ thumbBar: true });
  const palette = theme.year(parseLocalDate(useToday()).year);
  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={pageContent}>
        <PageHeader title="Look" subtitle="your paper and your cassette" accent={palette.secondary} />
        <LookCard palette={palette} />
        <PageFooter label="you · the look" />
      </Animated.ScrollView>
      <DiaryDock actions={[{ key: 'back', label: 'Back', icon: 'chevron-back', onPress: () => router.back() }]} />
    </View>
  );
}
