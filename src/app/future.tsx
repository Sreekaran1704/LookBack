import { router } from 'expo-router';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { DiaryDock } from '../components/DiaryDock';
import { PageFooter, PageHeader, usePageContentStyle } from '../components/Screen';
import { PaperBackground } from '../components/scrapbook/PaperBackground';
import { FutureLettersCard } from '../components/CapsuleLetters';
import { useToday } from '../hooks/useData';
import { parseLocalDate } from '../lib/dates';
import { useTheme } from '../theme';

/** Opened from You: letters sealed for a day to come. */
export default function Screen() {
  const theme = useTheme();
  const pageContent = usePageContentStyle({ thumbBar: true });
  const palette = theme.year(parseLocalDate(useToday()).year);
  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={pageContent}>
        <PageHeader title="Future you" subtitle="letters sealed for a day to come" accent={palette.secondary} />
        <FutureLettersCard />
        <PageFooter label="you · letters to future you" />
      </Animated.ScrollView>
      <DiaryDock actions={[{ key: 'back', label: 'Back', icon: 'chevron-back', onPress: () => router.back() }]} />
    </View>
  );
}
