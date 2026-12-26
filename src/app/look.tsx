import { useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { DiaryDock } from '../components/DiaryDock';
import { SlideSwitch } from '../components/Hardware';
import { LookPreview } from '../components/LookPreview';
import { CassettePicker, PaperPicker, useCassettesInTurn } from '../components/Pickers';
import { PageHeader, usePageContentStyle } from '../components/Screen';
import { PaperBackground } from '../components/scrapbook/PaperBackground';
import { applyChosenIcon } from '../device/appIcon';
import { useToday } from '../hooks/useData';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { parseLocalDate } from '../lib/dates';
import { router } from '../lib/router';
import { CASSETTE_STYLES, useLook, useTheme, type PaperTone } from '../theme';

const TONES = [
  { value: 'light', label: 'Day', icon: 'sunny-outline' },
  { value: 'dark', label: 'Night', icon: 'moon-outline' },
] as const;

/**
 * Opened from You. Your letter as it will look, then what changes it, in the order it is reached for: the light (any evening), the paper (now and then), the
 * cassette (rarely, and only seen with a voice). They need no headings: each choice is the thing itself with its name.
 */
export default function Screen() {
  const theme = useTheme();
  const { spacing } = theme;
  const { look, setLook } = useLook();
  const { width } = useWindowDimensions();
  const pageContent = usePageContentStyle({ thumbBar: true });
  // The knob slides at once; the look itself follows a moment later (ThemeProvider).
  const [tone, setTone] = useState<PaperTone | null>(null);
  const [turn, setTurn] = useState(0);
  const drawn = useCassettesInTurn(CASSETTE_STYLES.length + 1);
  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView contentContainerStyle={[pageContent, { gap: spacing.lg }]}>
        <PageHeader title="Look" accent={theme.year(parseLocalDate(useToday()).year).secondary} />
        <LookPreview width={width - (spacing.gutter + spacing.xs) * 2} turn={turn} drawn={drawn > 0} />
        <SlideSwitch<PaperTone> options={TONES} value={tone ?? look.tone} onChange={(next) => { setTone(next); setLook({ ...look, tone: next }); }} />
        <PaperPicker value={look.paper} tone={look.tone} onChange={(paper) => { setLook({ ...look, paper }); void applyChosenIcon(paper); }} />
        {/* Love view plays its own cassette, so there is none to pick there. */}
        {theme.couple ? null : (
          <CassettePicker value={look.cassette} drawn={drawn - 1} onChange={(cassette) => {
            if (cassette !== look.cassette) setLook({ ...look, cassette, cassetteChosen: true });
            setTurn((n) => n + 1);
          }} />
        )}
      </Animated.ScrollView>
      <DiaryDock actions={[{ key: 'back', label: 'Back', icon: 'chevron-back', onPress: () => router.back() }]} />
    </View>
  );
}
