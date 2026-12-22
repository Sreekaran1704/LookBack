import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Modal } from './AppColumn';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ScanKeep, ScanReviewProps } from '../hooks/useScanPage';
import { selectHaptic } from '../lib/haptics';
import { scanKeepReady } from '../lib/scanText';
import { useTheme, withAlpha } from '../theme';
import { useBarPaper } from './PaperTabs';
import { PressableScale } from './PressableScale';
import { SheetActions } from './ScheduleSheet';
import { EASE_IN_OUT, sheetIn } from './transitions';

/** One pass of the reading line down the page. */
const SWEEP_MS = 1500;
const CHOICES: { key: ScanKeep; label: string; keep: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { key: 'both', label: 'Photo and text', keep: 'Keep both', icon: 'albums-outline' },
  { key: 'text', label: 'Text only', keep: 'Keep text', icon: 'document-text-outline' },
  { key: 'photo', label: 'Photo only', keep: 'Keep photo', icon: 'image-outline' },
];

/**
 * The scan review (2026-12-14, the user's review: the scan was added at once, its words typed in with only a passing
 * pill): a sheet at the foot on bar paper. The whole scanned page (never cropped) while a gilt line sweeps down it as
 * it's read; then the words, to correct right here; then how to keep it: photo and text, text only, photo only.
 * Cancel drops the scan; Keep adds it.
 */
export function ScanReview({ state, onKeep, onCancel }: ScanReviewProps) {
  return (
    <Modal visible={!!state} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onCancel}>
      {state ? <ReviewCard state={state} onKeep={onKeep} onCancel={onCancel} /> : null}
    </Modal>
  );
}

function ReviewCard({ state, onKeep, onCancel }: ScanReviewProps & { state: NonNullable<ScanReviewProps['state']> }) {
  const theme = useTheme();
  const { colors, spacing, typography } = theme;
  const bar = useBarPaper();
  const insets = useSafeAreaInsets();
  const { height: H } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const read = state.step.kind === 'read' ? state.step.words : null;
  const [words, setWords] = useState('');
  const [keep, setKeep] = useState<ScanKeep>('both');
  // The words arrive once the page is read (taken in as they come, during render); nothing found leaves only the photo.
  const [seen, setSeen] = useState<string | null>(null);
  if (read !== null && read !== seen) {
    setSeen(read);
    setWords(read);
    if (!read.trim()) setKeep('photo');
  }
  const hasWords = !!words.trim();
  // Keep waits for words unless Photo only is chosen (clearing the words never leaves an empty page to keep).
  const ready = scanKeepReady(keep, read !== null, words);
  const pageH = Math.min(H * 0.3, 260);
  // Tap the page to see it whole, full screen (tap again to put it back).
  const [enlarged, setEnlarged] = useState(false);
  const keepLabel = CHOICES.find((c) => c.key === keep)?.keep ?? 'Keep';

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.55) }]}>
      <Pressable accessibilityLabel="Cancel the scan" onPress={onCancel} style={StyleSheet.absoluteFill} />
      <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={{ flex: 1 }}>
        <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: spacing.gutter, paddingBottom: insets.bottom + spacing.lg, paddingTop: insets.top + spacing.lg }}>
          <Animated.View entering={sheetIn(reduceMotion)} style={{
            padding: spacing.lg, gap: spacing.md, borderRadius: 22, backgroundColor: bar.bg, maxHeight: '100%',
            borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(colors.gilt, 0.6), boxShadow: theme.shadow(undefined, 3),
          }}>
            <Text accessibilityRole="header" style={[typography.label, { color: bar.muted, letterSpacing: 2, fontSize: 13 }]}>SCANNED PAGE</Text>
            <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: spacing.md }} keyboardShouldPersistTaps="handled">
              {/* The whole page, never cropped; while it's read, a line of light passes down it. */}
              <PressableScale onPress={() => setEnlarged(true)} accessibilityRole="button" accessibilityLabel="See the scanned page full screen">
                <View style={{ height: pageH, borderRadius: 12, overflow: 'hidden', backgroundColor: withAlpha(bar.ink, 0.06), borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(colors.gilt, 0.35) }}>
                  <Image source={{ uri: state.uri }} contentFit="contain" style={StyleSheet.absoluteFill} />
                  {read === null && !reduceMotion ? <ReadingSweep height={pageH} /> : null}
                  <View style={{ position: 'absolute', right: 8, bottom: 8, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: withAlpha(bar.bg, 0.85), borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(colors.gilt, 0.6) }}>
                    <Ionicons name="expand-outline" size={16} color={bar.ink} />
                  </View>
                </View>
              </PressableScale>

              {read === null ? (
                <Text accessibilityLiveRegion="polite" style={[typography.caption, { color: bar.muted, textAlign: 'center', alignSelf: 'stretch' }]}>
                  {state.step.kind === 'downloading' ? `Getting the page reader · ${Math.round(state.step.progress * 100)}% ` : 'Reading your page… '}
                </Text>
              ) : read.trim() ? (
                <TextInput value={words} onChangeText={setWords} multiline accessibilityLabel="The words read from the page" scrollEnabled
                  style={[typography.hand, {
                    color: bar.ink, maxHeight: 170, minHeight: 80, padding: spacing.md, borderRadius: 12, textAlignVertical: 'top',
                    backgroundColor: withAlpha(bar.ink, 0.06), borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(colors.gilt, 0.35),
                  }]} />
              ) : (
                <Text style={[typography.caption, { color: bar.muted, textAlign: 'center', alignSelf: 'stretch' }]}>No words found on it </Text>
              )}

            </ScrollView>
            {/* How to keep it stays in view under the words, also while the keyboard is up. */}
            {/* Made like the Delivery sheet's choices: a radio, the choice's icon and its name; the chosen one ringed in gilt. */}
            <View accessibilityRole="radiogroup" style={{ gap: spacing.xs }}>
              {CHOICES.map((c) => {
                const chosen = keep === c.key;
                const off = c.key !== 'photo' && read !== null && !hasWords;
                return (
                  <PressableScale key={c.key} disabled={off} haptic={false} onPress={() => { setKeep(c.key); selectHaptic(); }}
                    accessibilityRole="radio" accessibilityState={{ checked: chosen, disabled: off }} accessibilityLabel={`Keep ${c.label.toLowerCase()}`}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, minHeight: 46, borderRadius: 14, opacity: off ? 0.4 : 1,
                      borderWidth: chosen ? 1.5 : StyleSheet.hairlineWidth * 2, borderColor: chosen ? colors.giltBright : withAlpha(colors.gilt, 0.35),
                      backgroundColor: chosen ? withAlpha(colors.gilt, 0.12) : 'transparent' }}>
                      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: chosen ? colors.giltBright : bar.muted, alignItems: 'center', justifyContent: 'center' }}>
                        {chosen ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.giltBright }} /> : null}
                      </View>
                      <Ionicons name={c.icon} size={18} color={chosen ? colors.giltBright : bar.muted} />
                      <Text style={[typography.print, { color: bar.ink, flex: 1 }]}>{`${c.label} `}</Text>
                    </View>
                  </PressableScale>
                );
              })}
            </View>
            <SheetActions onCancel={onCancel} label={keepLabel} icon="checkmark" disabled={!ready} onPress={() => { if (ready) onKeep(keep, words); }} />
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
      <Modal visible={enlarged} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setEnlarged(false)}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close the full-screen page" onPress={() => setEnlarged(false)}
          style={{ flex: 1, backgroundColor: theme.paper.darkDeep, paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.md, paddingHorizontal: spacing.md }}>
          <Image source={{ uri: state.uri }} contentFit="contain" style={{ flex: 1 }} />
          <Text style={[typography.caption, { color: bar.muted, textAlign: 'center', alignSelf: 'stretch', marginTop: spacing.sm }]}>{'Tap to close '}</Text>
        </Pressable>
      </Modal>
    </View>
  );
}

/** A soft gilt line passing down the page, over and over, while it's read. */
function ReadingSweep({ height }: { height: number }) {
  const { colors } = useTheme();
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withRepeat(withTiming(1, { duration: SWEEP_MS, easing: EASE_IN_OUT }), -1, false));
  }, [t]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: t.get() * (height + 40) - 40 }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: 40 }, style]}>
      <View style={{ flex: 1, backgroundImage: `linear-gradient(180deg, ${withAlpha(colors.giltBright, 0)} 0%, ${withAlpha(colors.giltBright, 0.28)} 85%, ${withAlpha(colors.giltBright, 0.9)} 100%)` }} />
    </Animated.View>
  );
}
