import { CommonActions } from 'expo-router/react-navigation';
import { useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeOut, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardRoom, keyboardRoom } from '../../components/KeyboardRoom';
import { LaterDaySheet } from '../../components/LaterDaySheet';
import { LaterStage, measureIn, useLaterRest, type Rect, type ViewRef } from '../../components/LaterStage';
import { LetterNotSaved, TakeOutSheet } from '../../components/LetterSheets';
import { SectionLabel } from '../../components/ListParts';
import { useWritingEnd } from '../../hooks/useWritingEnd';
import { PhotoChoices } from '../../components/PhotoChoices';
import { ScanReview } from '../../components/ScanReview';
import { ActionBar, ActionRow, useActionRowHeight, usePageContentStyle, type BarAction } from '../../components/Screen';
import { sheetIn, sheetOut } from '../../components/transitions';
import { useVoiceAndWords } from '../../components/useVoiceAndWords';
import { RecordingSheet, type VoiceDraft } from '../../components/VoiceRecorder';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { ScrapObject } from '../../components/scrapbook/ScrapObject';
import { clearEntryDraft, readEntryDraft, storeEntryDraft } from '../../data/entryDraft';
import { pickPhoto } from '../../device/pickPhoto';
import { useAfterTransition } from '../../hooks/useAfterTransition';
import { laterActions } from '../../hooks/useCapsules';
import { useToday } from '../../hooks/useData';
import { useLetterPageFit, useLinesHeight } from '../../hooks/useFit';
import { useScanPage } from '../../hooks/useScanPage';
import { useVoicePlayback } from '../../hooks/useVoicePlayback';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import { capsulePage, LATER, waitWords } from '../../lib/capsule';
import type { LocalDate } from '../../lib/dates';
import { sealWord } from '../../lib/letterWords';
import { router } from '../../lib/router';
import { addScannedWords } from '../../lib/scanText';
import { useTheme } from '../../theme';
import { linesThatFit } from '../../theme/fit';

const MIN_LINES = 3;
/** The unsealed letter is kept under this name beside the days' own drafts. */
const DRAFT = 'later';

/**
 * Writing to your future self, on the same ruled sheet as today's letter. Seal asks one thing, the day; then the letter goes into its envelope in front of
 * you, the clock is pressed on, and the envelope is laid with the others on Later. Nothing written is lost by leaving: it waits here unsealed.
 */
export default function NewCapsuleScreen() {
  const theme = useTheme();
  const { colors, spacing, typography, motion } = theme;
  const today = useToday();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const content = usePageContentStyle({ thumbBar: true });
  const reduced = useReducedMotion();
  const navigation = useNavigation();
  const arrived = useAfterTransition(motion.screenFallbackMs);
  const rest = useLaterRest();
  const root = useRef<ViewRef>(null);
  const place = useRef<ViewRef>(null);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [voice, setVoice] = useState<VoiceDraft | null>(null);
  const [slip, setSlip] = useState<'add' | 'photo' | 'more' | null>(null);
  const [asking, setAsking] = useState<'day' | 'voice' | 'photo' | null>(null);
  const pageW = width - (spacing.gutter + spacing.xs) * 2;
  const sheet = useLetterPageFit(pageW);
  const [scroller, field, typedAt, wordsHeight, onScroll, followEnd] = useWritingEnd(sheet.line);
  const [keyboardUp, setKeyboardUp] = useState(() => Keyboard.isVisible());
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<LocalDate | null>(null);
  /** Sealed: its id, its day, and where the page was when it folded up. */
  const [sealed, setSealed] = useState<{ id: string; opensOn: LocalDate; letter: Rect } | null>(null);
  const savingNow = useRef(false);
  const { scan, scanning, review: scanReview } = useScanPage({
    onKeep: ({ photo: uri, words }) => {
      if (uri) setPhoto(uri);
      if (words) setText((now) => addScannedWords(now, words));
    },
  });
  const player = useVoicePlayback(voice?.uri ?? null);
  const { rec, speaking, writingOut, voice: record, speak, keep, discard, sheet: voiceTextSheet } = useVoiceAndWords({
    onVoice: setVoice,
    text,
    setText: (next) => { typedAt(next, text, true); setText(next); },
    offerFirst: true,
    onStart: () => { setSlip(null); if (player?.playing) player.toggle(); },
  });
  const something = !!(text.trim() || photo || voice);

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setKeyboardUp(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeyboardUp(false));
    return () => { shown.remove(); hidden.remove(); };
  }, []);

  // What was left here unsealed comes back.
  useEffect(() => {
    let active = true;
    void readEntryDraft(DRAFT).catch(() => null).then((draft) => {
      if (!active) return;
      if (draft) {
        setText(draft.text);
        if (draft.photo.kind === 'set') setPhoto(draft.photo.sourceUri);
        if (draft.voice.kind === 'set') setVoice({ uri: draft.voice.sourceUri, wave: draft.voice.wave, ms: draft.voice.ms });
      }
      setLoaded(true);
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!loaded || savingNow.current) return;
    void (something ? storeEntryDraft(DRAFT, {
      base: null, text, mentions: [],
      photo: photo ? { kind: 'set', sourceUri: photo } : { kind: 'keep' },
      voice: voice ? { kind: 'set', sourceUri: voice.uri, wave: voice.wave, ms: voice.ms } : { kind: 'keep' },
    }) : clearEntryDraft(DRAFT)).catch(() => undefined);
  }, [loaded, something, text, photo, voice]);

  async function seal(opensOn: LocalDate) {
    if (savingNow.current) return;
    savingNow.current = true;
    setAsking(null);
    setSlip(null);
    setSaving(true);
    if (player?.playing) player.toggle();
    try {
      const letter = await laterActions.create({ opensOn, text, photoUri: photo, voice });
      void clearEntryDraft(DRAFT).catch(() => undefined);
      measureIn(root.current, place.current, (rect) => {
        if (rect) setSealed({ id: letter.id, opensOn, letter: rect });
        else if (navigation.isFocused()) router.dismissTo('/future');
      });
    } catch {
      savingNow.current = false;
      setSaving(false);
      setFailed(opensOn);
    }
  }

  // Written from an old letter's page: that page is taken away while the envelope hides it, or it flashes up as this one leaves for Later.
  useEffect(() => {
    if (!sealed) return;
    const { routes, index } = navigation.getState() as { routes: { name: string }[]; index: number };
    const kept = routes.filter((r, i) => i === index || r.name !== 'capsule/[id]');
    if (kept.length < routes.length) navigation.dispatch(CommonActions.reset({ index: kept.length - 1, routes: kept }));
  }, [sealed, navigation]);

  /** The envelope goes to its place on Later; this page only clears away round it. */
  function layDown() {
    if (!sealed || !navigation.isFocused()) return;
    navigation.setOptions({ animation: 'fade' } as never);
    root.current?.measureInWindow((x, y) => router.dismissTo({
      pathname: '/future',
      params: { sealed: sealed.id, x: String(rest.x + x), y: String(rest.y + y), w: String(rest.width), h: String(rest.height) },
    }));
  }

  async function pick(from: 'library' | 'camera') {
    const uri = await pickPhoto(from);
    if (!uri) return;
    setPhoto(uri);
    setSlip(null);
  }

  const around = useLinesHeight(typography.stamp, typography.caption);
  const room = height - keyboardRoom(height) - insets.top - useActionRowHeight() - around - sheet.frame - spacing.lg * 4 - spacing.xl;
  const page = capsulePage({
    id: DRAFT, writtenOn: today, text, photoPath: photo ? 'preview' : null, voicePath: voice ? 'preview' : null,
    voiceWave: voice?.wave ?? null, voiceMs: voice?.ms ?? null, createdAt: today, updatedAt: today,
  });
  const add: BarAction[] = [
    { key: 'photo', icon: 'image-outline', label: 'Photo', accessibilityLabel: 'Add a photo', onPress: () => setSlip('photo') },
    { key: 'scan', icon: 'scan-outline', label: 'Scan', disabled: scanning, accessibilityLabel: 'Scan a handwritten page', onPress: () => { setSlip(null); void scan(); } },
    { key: 'speak', icon: 'speak', label: 'Speak', disabled: writingOut, accessibilityLabel: 'Speak to type: your words are written onto the page', onPress: speak },
    ...(voice ? [] : [{ key: 'voice', icon: 'mic-outline' as const, label: 'Voice', accessibilityLabel: 'Record a voice note', onPress: record }]),
  ];
  const more: BarAction[] = [
    ...(voice ? [
      { key: 'again', icon: 'mic-outline' as const, label: 'Re-record', accessibilityLabel: 'Record the voice note again', onPress: record },
      { key: 'voice-out', icon: 'mic-off-outline' as const, label: 'No voice', accessibilityLabel: 'Take the voice note out', onPress: () => { setSlip(null); setAsking('voice'); } },
    ] : []),
  ];
  const still = saving || rec.recording || writingOut;
  const actions: BarAction[] = [
    { key: 'close', label: 'Close', icon: 'close', disabled: saving, onPress: () => router.back() },
    { key: 'add', label: 'Add', icon: 'add-circle-outline', active: slip === 'add' || slip === 'photo', disabled: still || scanning, accessibilityLabel: 'Add a photo, a scan or your voice',
      onPress: () => setSlip(slip === 'add' || slip === 'photo' ? null : 'add') },
    { key: 'seal', label: sealWord(false), icon: 'checkmark', primary: colors.primary, disabled: !something || still, accessibilityLabel: 'Seal it and pick the day it opens',
      onPress: () => { Keyboard.dismiss(); setSlip(null); setAsking('day'); } },
    ...(more.length ? [{ key: 'more', label: 'More', icon: 'ellipsis-horizontal' as const, active: slip === 'more', disabled: still, accessibilityLabel: 'More: re-record, take things out',
      onPress: () => setSlip(slip === 'more' ? null : 'more') }] : []),
  ];
  const row = slip === 'add' ? add : slip === 'more' ? more : null;

  return (
    <View ref={root} collapsable={false} style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <KeyboardRoom pointerEvents={saving ? 'none' : 'auto'} style={{ flex: 1 }}>
        <ScrollView ref={scroller} onScroll={onScroll} scrollEventThrottle={16} onLayout={followEnd} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[content, { gap: spacing.xs }]}>
          <View style={sealed ? styles.away : null}><SectionLabel title="A letter for later" /></View>
          <View style={{ alignItems: 'center', gap: spacing.lg }}>
            {/* While it's being sealed the letter is the one in the air (`LaterStage`). */}
            <View ref={place} collapsable={false} style={sealed ? styles.away : null}>
              <ScrapObject entry={page} photoUri={photo} width={pageW} raster={false} voicePlayer={player} voiceCompact={keyboardUp && !!voice} onPhoto={still ? undefined : () => { Keyboard.dismiss(); setSlip(slip === 'photo' ? null : 'photo'); }} editor={{
                value: text,
                onChangeText: (next) => { typedAt(next, text); setSlip(null); setText(next); },
                placeholder: LATER.greeting,
                minLines: photo || voice ? MIN_LINES : linesThatFit(room, sheet.line, MIN_LINES),
                focusWhen: arrived && loaded && !something,
                onFocus: () => setSlip(null),
                field,
                onWordsHeight: wordsHeight,
                accessibilityLabel: 'Your letter to your future self',
              }} />
            </View>
            {sealed ? null : <Text style={[typography.caption, { color: colors.onDeskMuted, alignSelf: 'stretch' }]}>{speaking && !text.trim() ? 'Start talking…' : writingOut ? 'Checking what it heard…' : 'You pick the day it opens when you seal it'}</Text>}
          </View>
        </ScrollView>
        {slip === 'photo' ? <PhotoChoices has={!!photo} onPick={(from) => void pick(from)} onRemove={() => { setSlip(null); setAsking('photo'); }} /> : null}
        {row && !rec.recording ? (
          <Animated.View key={slip} entering={sheetIn(reduced)} exiting={sheetOut(reduced)} style={{ marginHorizontal: spacing.gutter, marginBottom: spacing.sm }}><ActionRow actions={row} /></Animated.View>
        ) : null}
        {sealed ? null : (
          <Animated.View exiting={FadeOut.duration(motion.imageFadeMs)}>
            {rec.recording ? <RecordingSheet rec={rec} writes={speaking} onDone={keep} onDiscard={discard} /> : <ActionBar withNavBar={false} actions={actions} />}
          </Animated.View>
        )}
      </KeyboardRoom>
      {sealed ? (
        <LaterStage way="seal" letter={sealed.letter} opensOn={sealed.opensOn} onDone={layDown} foot={(
          <View accessibilityLiveRegion="polite" style={{ alignSelf: 'stretch', paddingTop: spacing.xl, gap: spacing.xs }}>
            <Text style={[typography.heading, { color: colors.onDesk, textAlign: 'center' }]}>{LATER.sealedUntil(sealed.opensOn)} </Text>
            <Text style={[typography.caption, { color: colors.onDeskMuted, textAlign: 'center' }]}>{waitWords(sealed, today)}</Text>
          </View>
        )}>
          <ScrapObject entry={page} photoUri={photo} width={pageW} raster={false} editor={{ value: text, onChangeText: () => undefined, placeholder: '', minLines: 1, focusWhen: false, accessibilityLabel: '' }} />
        </LaterStage>
      ) : null}
      {asking === 'day' ? <LaterDaySheet onClose={() => setAsking(null)} onSeal={(day) => void seal(day)} /> : null}
      <TakeOutSheet what={asking === 'voice' || asking === 'photo' ? asking : null} sealed={false} onCancel={() => setAsking(null)}
        stays={{ words: text.trim().length > 0, other: asking === 'voice' ? !!photo : !!voice }}
        onConfirm={() => { if (asking === 'photo') setPhoto(null); else { if (player?.playing) player.toggle(); setVoice(null); } setAsking(null); }} />
      {voiceTextSheet}
      {failed ? <LetterNotSaved onClose={() => setFailed(null)} onRetry={() => { const day = failed; setFailed(null); void seal(day); }} /> : null}
      <ScanReview {...scanReview} hasPhoto={!!photo} />
    </View>
  );
}

const styles = StyleSheet.create({ away: { opacity: 0 } });
