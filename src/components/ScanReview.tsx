import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';
import type { ScanReviewProps, ScanReviewState } from '../hooks/useScanPage';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { useLetterPageFit, useLinesHeight } from '../hooks/useFit';
import { capsulePage } from '../lib/capsule';
import { toLocalDate } from '../lib/dates';
import { selectHaptic } from '../lib/haptics';
import { SCAN } from '../lib/letterWords';
import { scanKeeps } from '../lib/scanText';
import { linesThatFit } from '../theme/fit';
import { useTheme, withAlpha } from '../theme';
import { Modal } from './AppColumn';
import { KeyboardRoom, keyboardRoom } from './KeyboardRoom';
import { ActionBar, useActionRowHeight, usePageContentStyle, type BarAction } from './Screen';
import { PressableScale } from './PressableScale';
import { PaperBackground } from './scrapbook/PaperBackground';
import { ScrapObject } from './scrapbook/ScrapObject';
import { EASE_IN_OUT, EASE_OUT } from './transitions';

/** One pass of the reading light down the page. */
const SWEEP_MS = 1700;
/** The lines it found light up down the page, and stay long enough to be seen, before the page goes onto the letter. */
const MARK_MS = 520;
const SEEN_MS = 420;
const TURN_MS = 380;

/**
 * After a scan, one thing at a time. First only the page, lying on the desk while a light reads down it; the lines it found light up on it. Then the letter as it will be: the words on its own
 * rules, to put right there, and the scan as its photo, each of them on or off in the bar. A page with no words asks nothing: it's a photo.
 * Nothing is on the real letter until Keep; Cancel drops the scan.
 */
export function ScanReview({ state, onKeep, onCancel, hasPhoto = false }: ScanReviewProps & { /** The letter has a photo already; it holds one. */ hasPhoto?: boolean }) {
  const reduced = useReducedMotion();
  return (
    <Modal visible={state !== null} animationType={reduced ? 'none' : 'fade'} statusBarTranslucent navigationBarTranslucent onRequestClose={onCancel}>
      {state ? <Review hasPhoto={hasPhoto} state={state} onKeep={onKeep} onCancel={onCancel} /> : null}
    </Modal>
  );
}

function Review({ state, onKeep, onCancel, hasPhoto }: ScanReviewProps & { hasPhoto: boolean; state: ScanReviewState }) {
  const reduced = useReducedMotion();
  const read = state.step.kind === 'read' ? state.step : null;
  const found = !!read?.words.trim();
  /** The page has shown what was found on it; the letter's turn. */
  const [turned, setTurned] = useState(false);
  useEffect(() => {
    if (!found) return;
    const t = setTimeout(() => setTurned(true), reduced ? 0 : (read?.marks?.length ? MARK_MS : 0) + SEEN_MS);
    return () => clearTimeout(t);
  }, [found, reduced, read?.marks?.length]);
  const [looking, setLooking] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      {found && turned ? (
        <Animated.View key="letter" entering={FadeIn.duration(TURN_MS)} style={{ flex: 1 }}>
          <Letter uri={state.uri} words={read!.words} hasPhoto={hasPhoto} onLook={() => setLooking(true)} onKeep={onKeep} onCancel={onCancel} />
        </Animated.View>
      ) : (
        <Animated.View key="page" exiting={reduced ? undefined : FadeOut.duration(TURN_MS)} style={{ flex: 1 }}>
          <Page state={state} hasPhoto={hasPhoto} found={found} onLook={() => setLooking(true)} onKeep={onKeep} onCancel={onCancel} />
        </Animated.View>
      )}
      {looking ? <WholePage uri={state.uri} onClose={() => setLooking(false)} /> : null}
    </View>
  );
}

/** The scan on the desk: being read, showing what was found, or with nothing on it to read. */
function Page({ state, hasPhoto, found, onLook, onKeep, onCancel }: ScanReviewProps & { state: ScanReviewState; hasPhoto: boolean; found: boolean; onLook: () => void }) {
  const theme = useTheme();
  const { colors, spacing, typography } = theme;
  const content = usePageContentStyle({ thumbBar: true });
  const reduced = useReducedMotion();
  const [room, setRoom] = useState({ w: 0, h: 0 });
  const [shape, setShape] = useState(0.72);
  const width = Math.min(room.w, room.h * shape);
  const height = width / shape;
  const { step } = state;
  const reading = step.kind !== 'read';
  const marks = step.kind === 'read' ? step.marks ?? [] : [];
  const says = step.kind === 'downloading' ? SCAN.getting(step.progress) : reading || found ? '' : hasPhoto ? SCAN.swaps : SCAN.justPhoto;
  const cancel: BarAction = { key: 'cancel', icon: 'close', label: 'Cancel', accessibilityLabel: 'Throw this scan away', onPress: onCancel };
  return (
    <>
      <View style={[content, { flex: 1, paddingBottom: spacing.lg, gap: spacing.md }]}>
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[typography.headline, { color: colors.giltBright }]}>{`${reading || found ? SCAN.reading : SCAN.nothing} `}</Text>
          {says ? <Text accessibilityLiveRegion="polite" style={[typography.print, { color: colors.onDeskMuted }]}>{says}</Text> : null}
        </View>
        {/* All the room there is: the page is the only thing here. */}
        <View style={{ flex: 1, alignItems: 'center' }} onLayout={(e) => setRoom({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {width > 0 ? (
            <PressableScale onPress={onLook} accessibilityRole="button" accessibilityLabel="Your scanned page" accessibilityHint="See it full screen">
              <View style={{ width, height, backgroundColor: colors.paperWhite, boxShadow: theme.shadow(undefined, 1.4) }}>
                <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
                  <Image source={{ uri: state.uri }} style={StyleSheet.absoluteFill} contentFit="cover" onLoad={(e) => { if (e.source.height) setShape(e.source.width / e.source.height); }} />
                  {reading && !reduced ? <ReadingLight height={height} /> : null}
                  {marks.length ? <Found marks={marks} width={width} height={height} /> : null}
                </View>
              </View>
            </PressableScale>
          ) : null}
        </View>
      </View>
      {/* The photo needn't wait for the reading. */}
      <ActionBar withNavBar={false} actions={[cancel,
        { key: 'photo', icon: reading || found ? 'image-outline' : 'checkmark', label: reading || found ? 'Just photo' : 'Keep photo', accessibilityLabel: 'Keep the scan as a photo, without its words', primary: reading || found ? undefined : colors.primary, onPress: () => onKeep('photo', '') }]} />
    </>
  );
}

const PRETEND = 'scan';
/** The letter as it will be with what was read, and the two things that can be left off it. */
function Letter({ uri, words: first, hasPhoto, onLook, onKeep, onCancel }: Pick<ScanReviewProps, 'onKeep' | 'onCancel'> & { uri: string; words: string; hasPhoto: boolean; onLook: () => void }) {
  const theme = useTheme();
  const { colors, spacing, typography } = theme;
  const content = usePageContentStyle({ thumbBar: true });
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const pageW = width - (spacing.gutter + spacing.xs) * 2;
  const sheet = useLetterPageFit(pageW);
  const [words, setWords] = useState(first);
  const [withWords, setWithWords] = useState(true);
  // A photo you chose isn't swapped for a scan unless you say so.
  const [withPhoto, setWithPhoto] = useState(!hasPhoto);
  const [today] = useState(() => toLocalDate(new Date()));
  const keeps = scanKeeps(withWords ? words : null, withPhoto);
  const around = useLinesHeight(typography.headline, typography.print);
  const lines = linesThatFit(height - keyboardRoom(height) - insets.top - useActionRowHeight() - around - sheet.frame - spacing.lg * 4, sheet.line, 4);
  const page = capsulePage({ id: PRETEND, writtenOn: today, text: withWords ? words : '', photoPath: withPhoto ? 'preview' : null, voicePath: null, voiceWave: null, voiceMs: null, createdAt: today, updatedAt: today });
  const turn = (set: (next: boolean) => void, on: boolean) => () => { selectHaptic(); set(!on); };
  return (
    <KeyboardRoom style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[content, { gap: spacing.md }]}>
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={[typography.headline, { color: colors.giltBright }]}>{`${SCAN.read} `}</Text>
          <Text style={[typography.print, { color: colors.onDeskMuted }]}>{hasPhoto && withPhoto ? SCAN.swaps : SCAN.fix}</Text>
        </View>
        <View style={{ alignItems: 'center' }}>
          <ScrapObject entry={page} photoUri={withPhoto ? uri : null} width={pageW} raster={false} onPhoto={onLook}
            editor={withWords ? { value: words, onChangeText: setWords, placeholder: '', minLines: withPhoto ? 4 : lines, accessibilityLabel: 'The words read from the page. Tap to fix them' } : undefined} />
        </View>
        <PressableScale onPress={onLook} accessibilityRole="button" accessibilityLabel="See the scanned page full screen">
          <Text style={[typography.label, { color: colors.primary }]}>{`${SCAN.look} `}</Text>
        </PressableScale>
      </ScrollView>
      <ActionBar withNavBar={false} actions={[
        { key: 'cancel', icon: 'close', label: 'Cancel', accessibilityLabel: 'Throw this scan away', onPress: onCancel },
        { key: 'words', icon: withWords ? 'document-text' : 'document-text-outline', label: 'Words', active: withWords, accessibilityLabel: withWords ? 'Words, kept. Leave them out' : 'Words, left out. Keep them', onPress: turn(setWithWords, withWords) },
        { key: 'photo', icon: withPhoto ? 'image' : 'image-outline', label: 'Photo', active: withPhoto, accessibilityLabel: withPhoto ? 'Photo, kept. Leave it out' : 'Photo, left out. Keep it', onPress: turn(setWithPhoto, withPhoto) },
        { key: 'keep', icon: 'checkmark', label: 'Keep', primary: colors.primary, disabled: !keeps, accessibilityLabel: 'Put it on your letter',
          onPress: () => { if (keeps) onKeep(keeps, words); } },
      ]} />
    </KeyboardRoom>
  );
}

/** The scan by itself, as large as the screen, to make out a hard word. */
function WholePage({ uri, onClose }: { uri: string; onClose: () => void }) {
  const { colors, spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Animated.View entering={FadeIn.duration(TURN_MS / 2)} exiting={FadeOut.duration(TURN_MS / 2)} style={StyleSheet.absoluteFill}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close the full-screen page" onPress={onClose}
        style={{ flex: 1, backgroundColor: colors.desk, paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.md, paddingHorizontal: spacing.md, gap: spacing.sm }}>
        <Image source={{ uri }} contentFit="contain" style={{ flex: 1 }} />
        <Text style={[typography.caption, { color: colors.onDeskMuted }]}>{'Tap to go back '}</Text>
      </Pressable>
    </Animated.View>
  );
}

/** A band of light going down the page while it's read. The page is white whatever the look, so the light is drawn in ink. */
function ReadingLight({ height }: { height: number }) {
  const { colors } = useTheme();
  const band = height * 0.16;
  const t = useSharedValue(0);
  useEffect(() => { t.set(withRepeat(withTiming(1, { duration: SWEEP_MS, easing: EASE_IN_OUT }), -1, false)); }, [t]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: t.get() * (height + band) - band }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: band }, style]}>
      <View style={{ flex: 1, backgroundImage: `linear-gradient(180deg, ${withAlpha(colors.inkBlue, 0)} 0%, ${withAlpha(colors.inkBlue, 0.22)} 97%, ${withAlpha(colors.inkBlue, 0.6)} 100%)` }} />
    </Animated.View>
  );
}

/** What it found, marked on the person's own writing, from the top of the page to its foot. */
function Found({ marks, width, height }: { marks: readonly string[]; width: number; height: number }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const down = useSharedValue(reduced ? 1 : 0);
  useEffect(() => { down.set(withDelay(60, withTiming(1, { duration: MARK_MS, easing: EASE_OUT }))); }, [down]);
  const style = useAnimatedStyle(() => ({ height: down.get() * height }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width, overflow: 'hidden' }, style]}>
      <Svg width={width} height={height} viewBox="0 0 1 1" preserveAspectRatio="none">
        {marks.map((points) => <Polygon key={points} points={points} fill={colors.inkBlue} fillOpacity={0.2} />)}
      </Svg>
    </Animated.View>
  );
}
