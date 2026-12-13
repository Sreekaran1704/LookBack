import { router, useLocalSearchParams } from 'expo-router';
import { mentionLine } from '../../lib/mentions';
import { memo, useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { GiveSheet } from '../../components/GiveSheet';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { PageFooter, PageHeader, usePageContentStyle, type BarAction } from '../../components/Screen';
import { BuddySays } from '../../components/scrapbook/Buddy';
import { DropIn } from '../../components/scrapbook/DropIn';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { SameDayPages } from '../../components/scrapbook/SameDayPages';
import { MemoryFlightCard } from '../../components/MemoryFlightCard';
import { useSwipedBack } from '../../components/SwipeBack';
import { Polaroid } from '../../components/scrapbook/Polaroid';
import { resolvePhotoUri } from '../../data/photoStore';
import { MemoryCard } from '../../components/scrapbook/MemoryCard';
import { ScrapObject } from '../../components/scrapbook/ScrapObject';
import { lookForEntry } from '../../lib/seeded';
import { PILE_NOTE_LINES } from '../../lib/yearSpread';
import { WritableText } from '../../components/scrapbook/WritableText';
import { Texture } from '../../components/scrapbook/Texture';
import { DiaryDock } from '../../components/DiaryDock';
import { ShredAway } from '../../components/scrapbook/ShredAway';
import { LiftedCassette, TapeRecorder, useCassetteLift } from '../../components/scrapbook/TapeRecorder';
import { entriesRepository, resolveVoiceUri, type Entry } from '../../data';
import { useTapeDeck } from '../../hooks/useTapeDeck';
import { useVoicePlayback } from '../../hooks/useVoicePlayback';
import { afterCalmFrames } from '../../components/calmFrames';
import { useAfterTransition } from '../../hooks/useAfterTransition';
import { arriveHaptic, rejectHaptic, successHaptic } from '../../lib/haptics';
import { useEntry, useToday } from '../../hooks/useData';
import { formatDisplayDate, formatMonthDay, memoryKicker, parseLocalDate, toLocalDate } from '../../lib/dates';
import { SAMPLE_AUDIO, SAMPLE_MEMORY_ID, SAMPLE_PHOTO, sampleMemory } from '../../lib/sampleMemory';
import { useTheme } from '../../theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** First-screen fit: the header's height, the page's bar, the deck row, the prompt lines, and a polaroid's height for its width. */
const HEADER_H = 150;
const BAR_H = 90;
const DECK_H = 76;
const PROMPT_H = 52;
const CARD_RATIO = 1.28;
const MIN_CARD_W = 200;
/** The memory waits at most this long for calm frames before it drops in. */
const DROP_CALM_MAX_MS = 240;
/** The lifted cassette is built this long after the memory has arrived. */
const LIFT_BUILD_AFTER_MS = 600;

type MemoryParams = { id: string; cx?: string; cy?: string; sw?: string; pw?: string; tilt?: string; sample?: string };

/** The route only passes its values on: a new params object with the same values doesn't render the page again. */
export default function MemoryScreen() {
  const { id, cx, cy, sw, pw, tilt, sample } = useLocalSearchParams<MemoryParams>();
  return <MemoryPage id={id} cx={cx} cy={cy} sw={sw} pw={pw} tilt={tilt} sample={sample} />;
}

const MemoryPage = memo(function MemoryPage({ id, cx, cy, sw, pw, tilt, sample }: MemoryParams) {
  const origin = [cx, cy, sw, pw, tilt].every((v) => v !== undefined && Number.isFinite(Number(v))) && Number(sw) > 0 && Number(pw) > 0
    ? { x: Number(cx), y: Number(cy), width: Number(sw), printWidth: Number(pw), tilt: Number(tilt) } : null;
  const theme = useTheme();
  const flightProgress = useSharedValue(0);
  const flightBackdrop = useAnimatedStyle(() => ({ opacity: Math.min(1, flightProgress.get() * 1.35) }));
  const chrome = useAnimatedStyle(() => ({ opacity: origin ? Math.max(0, (flightProgress.get() - 0.58) / 0.42) : 1 }));
  const { colors, spacing, typography } = theme;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { data: storedEntry } = useEntry(id);
  const isSample = sample === '1' && id === SAMPLE_MEMORY_ID;
  const [sampleReply, setSampleReply] = useState('');
  const entry = isSample ? { ...sampleMemory(today), reply: sampleReply } : storedEntry;
  const pageContent = usePageContentStyle({ thumbBar: true });

  const palette = theme.year(parseLocalDate(entry?.localDate ?? today).year);
  const kicker = entry ? memoryKicker(entry.localDate, today) : '';
  const savedOn = entry ? formatDisplayDate(toLocalDate(new Date(entry.createdAt))) : '';

  const [asking, setAsking] = useState(false);
  const [giving, setGiving] = useState(false);
  const [labeling, setLabeling] = useState(false);
  const [labelDraft, setLabelDraft] = useState('');
  const [savingLabel, setSavingLabel] = useState(false);
  const voiceTitle = entry?.voiceTitle || 'A little of me';
  const saveLabel = async () => {
    if (!entry || savingLabel) return;
    setSavingLabel(true);
    try {
      await entriesRepository.labelVoice(entry.id, labelDraft);
      setLabeling(false);
      successHaptic();
    } catch (error) {
      Alert.alert("Couldn't save the label", error instanceof Error ? error.message : String(error));
    } finally {
      setSavingLabel(false);
    }
  };
  const hasVoice = isSample || entry?.voicePath != null;
  const hasPage = entry != null && (entry.text.trim().length > 0 || entry.photoPath != null);
  // Everything you'd reach for sits on the first screen: the memory is sized so that its tape deck, "what would you
  // tell yourself now?" and when it was sealed all fit under it, above the page's buttons.
  const below = (hasVoice ? DECK_H : 0) + PROMPT_H + spacing.xl * 2;
  const cardW = Math.max(MIN_CARD_W, Math.min(width - 56, (height - insets.top - HEADER_H - BAR_H - insets.bottom - below) / CARD_RATIO));
  const [back, setBack] = useState(false);
  const turnCard = useCallback(() => setBack((b) => !b), []);
  // The page slides in light (paper, title, buttons); the memory itself (photo decode, polaroid, audio player) is built
  // once it has arrived, then drops in. Building it mid-slide cost a frame of over a second.
  const settled = useAfterTransition(theme.motion.screenFallbackMs);
  const arrived = settled;
  // The memory is built (drawn, but not yet visible) and drops in only once frames come on time again: building it in
  // the drop's first frames cost a 46 ms frame. The soft tick goes with the drop, the way a card clicks onto the desk.
  const [dropping, setDropping] = useState(false);
  useEffect(() => {
    if (!arrived) return;
    return afterCalmFrames(() => { setDropping(true); arriveHaptic(); }, DROP_CALM_MAX_MS);
  }, [arrived]);
  const voicePlayer = useVoicePlayback(arrived ? (isSample ? SAMPLE_AUDIO : entry?.voicePath ? resolveVoiceUri(entry.voicePath) : null) : null);
  const deck = useTapeDeck(voicePlayer);
  const cassetteLift = useCassetteLift(deck);
  // The big cassette is built a moment after the page has settled (not in the same frame as the memory), or at once if
  // it is picked up before then.
  const [liftReady, setLiftReady] = useState(false);
  useEffect(() => {
    if (!arrived || liftReady) return;
    const timer = setTimeout(() => setLiftReady(true), LIFT_BUILD_AFTER_MS);
    return () => clearTimeout(timer);
  }, [arrived, liftReady]);
  // Writing back to your past self: any page from before today can be answered, right on the page, in sepia.
  const canWriteBack = entry != null && entry.localDate < today;
  const [writing, setWriting] = useState(false);
  // Swipe right to go back (SwipeBackLayout, from the root stack): once a swipe took the page away, no flight back.
  const swiped = useSwipedBack();
  const [draft, setDraft] = useState('');
  const [sealing, setSealing] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const startWriting = () => {
    setLabeling(false);
    setDraft(entry?.reply ?? '');
    setWriting(true);
  };
  // Bring the reply into view above the keyboard once it is there.
  useEffect(() => {
    if (!writing && !labeling) return;
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 350);
    return () => clearTimeout(t);
  }, [writing, labeling]);
  const seal = () => {
    if (!entry || sealing) return;
    if (isSample) {
      setSampleReply(draft);
      setWriting(false);
      return;
    }
    setSealing(true);
    entriesRepository
      .writeBack(entry.id, draft)
      .then(() => {
        successHaptic();
        setWriting(false);
      })
      .catch((error: unknown) => Alert.alert("Couldn't save your reply", error instanceof Error ? error.message : String(error)))
      .finally(() => setSealing(false));
  };

  // The memory being shredded: kept here so the animation can show it while it is deleted underneath.
  const [shredding, setShredding] = useState<Entry | null>(null);

  const shred = () => {
    if (!entry) return;
    setAsking(false);
    rejectHaptic();
    setShredding(entry);
  };
  const afterShred = () => {
    const gone = shredding;
    if (!gone) return;
    entriesRepository
      .remove(gone.id)
      .then(() => router.back())
      .catch((error: unknown) => {
        setShredding(null);
        Alert.alert("Couldn't delete", error instanceof Error ? error.message : String(error));
      });
  };

  const card = entry && hasPage ? <MemoryCard key={entry.id} entry={entry} width={cardW} back={back} onTurn={turnCard} samplePhoto={isSample ? SAMPLE_PHOTO : undefined} /> : null;
  const actions: BarAction[] = writing
    ? [
        { key: 'cancel', icon: 'close', label: 'Cancel', onPress: () => setWriting(false) },
        { key: 'seal', icon: 'checkmark', label: entry?.reply && draft.trim().length === 0 ? 'Remove' : 'Seal it', primary: colors.primary, disabled: sealing, onPress: seal },
      ]
    : [{ key: 'back', icon: 'chevron-back', label: 'Back', onPress: () => router.back() }];
  if (!writing && entry && hasPage) actions.push({ key: 'turn', icon: 'sync-outline', label: back ? 'Front' : 'Turn', accessibilityLabel: back ? 'Turn to the front of the memory' : 'Turn over and read the back', onPress: turnCard });
  if (!writing && canWriteBack) {
    actions.push({ key: 'reply', icon: 'create-outline', label: 'Reply', tint: colors.giltBright, accessibilityLabel: entry?.reply ? 'Change your reply to your past self' : 'Write back to your past self', onPress: startWriting });
  }
  if (!isSample && !writing && entry) actions.push({ key: 'give', icon: 'gift-outline', label: 'Give', accessibilityLabel: 'Give this page to someone', active: giving, onPress: () => setGiving(true) });
  if (!isSample && !writing && entry) actions.push({ key: 'delete', icon: 'trash-outline', label: 'Delete', accessibilityLabel: 'Delete this memory', onPress: () => setAsking(true) });
  if (isSample && !writing) actions.push({ key: 'write', icon: 'create-outline', label: 'My page', onPress: () => router.replace('/entry') });
  const replyEditor = writing
    ? { value: draft, onChangeText: setDraft, placeholder: 'How does this feel now? What would you tell yourself that day?', autoFocus: true, accessibilityLabel: 'Your reply to your past self' }
    : undefined;

  const reveal = origin && entry ? chrome : undefined;
  const reader = (
    // padding: the page shrinks above the keyboard while you write back, and the bar rides up with it.
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      {origin && storedEntry ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.desk }, flightBackdrop]}>
          <PaperBackground variant="dots" desk />
        </Animated.View>
      ) : <PaperBackground variant="dots" desk />}
      <View style={{ flex: 1 }} pointerEvents={cassetteLift.held ? 'none' : 'auto'} accessibilityElementsHidden={cassetteLift.held}
        importantForAccessibility={cassetteLift.held ? 'no-hide-descendants' : 'auto'}>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={[pageContent, { paddingBottom: spacing.xl }]} keyboardShouldPersistTaps="handled">
        {/* The date is the title (it always fits one line); how long ago it was goes under it. */}
        <Animated.View style={reveal}>
        <PageHeader
          title={isSample ? 'Sample memory' : entry ? formatMonthDay(entry.localDate) : 'A memory'}
          subtitle={entry ? `${kicker} · ${parseLocalDate(entry.localDate).year}${entry.mentions?.length ? ` · ${mentionLine(entry.mentions)}` : ''}` : undefined}
          accent={palette.secondary}
          buddyAccent={palette.primary}
          buddy={false}
        />
        </Animated.View>
        {entry === null ? (
          <BuddySays mood="sleepy" accent={palette.primary} text="This memory isn't here anymore." />
        ) : entry ? (
          <>
            <DropIn ready={dropping} index={origin ? theme.motion.dropMaxAnimated : 0} style={{ alignItems: 'center', paddingVertical: spacing.lg, gap: spacing.xl }}>
              {origin && card ? (
                // Grows out of its own card in the pile (the same polaroid or note), and flies back to it.
                <MemoryFlightCard id={entry.id} origin={origin} progress={flightProgress} readingWidth={cardW} skip={swiped}
                  print={entry.photoPath
                    ? <Polaroid frontOnly width={origin.printWidth} uri={resolvePhotoUri(entry.photoPath)} tint={colors.sepia} words={entry.text} date={formatMonthDay(entry.localDate)} />
                    : <ScrapObject entry={entry} look={{ ...lookForEntry(entry, theme.scrap.maxTilt, theme.scrap.maxOffset), tilt: 0 }} raster={false} width={origin.printWidth} numberOfLines={PILE_NOTE_LINES} />}>
                  {card}
                </MemoryFlightCard>
              ) : arrived ? card : null}
              <Animated.View style={[{ alignSelf: 'stretch', gap: spacing.xl }, reveal]}>
              {/* The voice, on the page under the memory (not over the page's words). */}
              {!writing && arrived && hasVoice && voicePlayer && hasPage ? <TapeRecorder width={width - spacing.gutter * 2} player={voicePlayer} label={voiceTitle} deck={deck} lift={cassetteLift} /> : null}
              {!isSample && hasVoice && !writing ? (
                <View style={{ alignSelf: 'stretch', gap: spacing.sm }}>
                  {labeling ? (
                    <View style={{ backgroundColor: colors.paper, padding: spacing.lg, gap: spacing.sm, boxShadow: theme.shadow() }}>
                      <Text style={[typography.caption, { color: colors.inkMuted }]}>A few words for the cassette</Text>
                      <TextInput value={labelDraft} onChangeText={setLabelDraft} maxLength={60} autoFocus editable={!savingLabel} placeholder="e.g. The walk home" placeholderTextColor={colors.inkMuted} accessibilityLabel="Cassette label" style={[typography.hand, { color: colors.inkBlue, minHeight: 48 }]} />
                      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.lg }}>
                        <Pressable disabled={savingLabel} onPress={() => setLabeling(false)} accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center' }}><Text style={[typography.label, { color: colors.inkMuted }]}>Cancel</Text></Pressable>
                        <Pressable disabled={savingLabel} onPress={() => void saveLabel()} accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center' }}><Text style={[typography.label, { color: colors.ink }]}>{savingLabel ? 'Keeping…' : 'Keep label'}</Text></Pressable>
                      </View>
                    </View>
                  ) : (
                    <Pressable onPress={() => { setLabelDraft(entry.voiceTitle ?? ''); setLabeling(true); }} accessibilityRole="button" accessibilityLabel="Write a label for this cassette" style={{ minHeight: 48, justifyContent: 'center', alignItems: 'center' }}>
                      <Text style={[typography.caption, { color: colors.onDesk }]}>{entry.voiceTitle ? 'Rewrite the cassette label' : 'Write a few words on the cassette'} </Text>
                    </Pressable>
                  )}
                </View>
              ) : null}
              {entry.reply || writing ? (
                <View style={{ alignSelf: 'stretch', backgroundColor: colors.paper, padding: spacing.gutter, gap: spacing.md, transform: [{ rotate: '-1deg' }], boxShadow: theme.shadow() }}>
                  <Texture kind="paper" opacity={0.7} />
                  <Text style={[typography.caption, { color: colors.sepia }]}>a note beside this memory</Text>
                  <WritableText text={entry.reply ?? ''} editor={replyEditor} style={[typography.hand, { color: colors.sepia }]} />
                  {!writing && entry.repliedAt ? <Text style={[typography.caption, { color: colors.inkMuted }]}>written back on {formatDisplayDate(toLocalDate(new Date(entry.repliedAt)))}</Text> : null}
                </View>
              ) : null}
              </Animated.View>
            </DropIn>
            {/* Full width + right-aligned: a shrink-wrapped Caveat label gets under-measured on Android and loses its last word. */}
            {/* Right under it: an answer to write, and when it was sealed. */}
            <Animated.View style={reveal}>
            <View style={{ alignItems: 'center', gap: 2, marginTop: -spacing.lg }}>
              {canWriteBack && !entry.reply && !writing ? (
                <Pressable onPress={startWriting} accessibilityRole="button" accessibilityLabel="Write back to your past self" hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 1, borderBottomColor: colors.onDeskMuted, paddingBottom: 1 }}>
                  <Ionicons name="pencil" size={15} color={colors.onDesk} />
                  <Text style={[typography.caption, { color: colors.onDesk, paddingRight: 0 }]}>What would you tell yourself now? </Text>
                </Pressable>
              ) : null}
              <Text style={[typography.caption, { color: colors.onDeskMuted, fontSize: 14, alignSelf: 'stretch', textAlign: 'center' }]}>sealed on {savedOn} </Text>
            </View>
            {!isSample && arrived && !writing && !labeling ? <SameDayPages date={entry.localDate} /> : null}
            <PageFooter label={`a page from ${parseLocalDate(entry.localDate).year}`} />
            </Animated.View>
          </>
        ) : null}
      </ScrollView>
      {/* The page's buttons at the foot, in reach of a thumb. Today's page is edited from the bar's + (it turns into a pencil), so no Edit here. */}
      <Animated.View style={reveal}><DiaryDock actions={actions} /></Animated.View>
      </View>
      {/* The voice's cassette, lifted up over the page when it plays (built once the memory has arrived). */}
      {!writing && arrived && hasVoice && voicePlayer && entry && (liftReady || cassetteLift.held) ? <LiftedCassette lift={cassetteLift} label={voiceTitle} player={voicePlayer} deck={deck} /> : null}
      {entry && !isSample ? <GiveSheet visible={giving} entryId={entry.id} onClose={() => setGiving(false)} /> : null}
      {entry ? (
        <ConfirmSheet
          visible={asking}
          title="Tear out this page?"
          message={`The page from ${formatDisplayDate(entry.localDate)}${entry.photoPath ? ', photo and all' : entry.voicePath ? ', voice and all' : ''} is gone for good, here and in your backup.`}
          confirmLabel="Tear it out"
          confirmIcon="trash-outline"
          onConfirm={shred}
          onCancel={() => setAsking(false)}
        />
      ) : null}
      {/* Then you tear it out yourself: pull the strip down the middle of the page (Keep it backs out). */}
      {shredding ? <ShredAway entry={shredding} onDone={afterShred} onCancel={() => setShredding(null)} /> : null}
    </KeyboardAvoidingView>
  );
  return reader;
});
