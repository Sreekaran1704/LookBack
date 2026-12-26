import { tellProblem } from '../../components/Notice';
import { useLocalSearchParams } from 'expo-router';
import { router } from '../../lib/router';
import { usePhotoUsable } from '../../hooks/usePhotoUsable';
import { mentionLine } from '../../lib/mentions';
import { memo, useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { TearOutSheet, letterNotDeleted } from '../../components/LetterSheets';
import { KeyboardRoom } from '../../components/KeyboardRoom';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { GiveSheet } from '../../components/GiveSheet';
import { ActionRow, PageHeader, usePageContentStyle, type BarAction } from '../../components/Screen';
import { PillButton } from '../../components/Buttons';
import { sheetIn, sheetOut } from '../../components/transitions';
import { useTextScale } from '../../hooks/useFit';
import { memoryCardSides } from '../../lib/polaroid';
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
import { entriesRepository, resolveVoiceUri, voiceFileTime, type Entry } from '../../data';
import { clearEntryDraft, readEntryDraft, storeEntryDraft } from '../../data/entryDraft';
import { REPLY, sealWord } from '../../lib/letterWords';
import { canEditWords } from '../../lib/transcript';
import { useTapeDeck } from '../../hooks/useTapeDeck';
import { useVoicePlayback } from '../../hooks/useVoicePlayback';
import { afterCalmFrames } from '../../components/calmFrames';
import { useAfterTransition } from '../../hooks/useAfterTransition';
import { arriveHaptic, rejectHaptic, setDownHaptic, successHaptic } from '../../lib/haptics';
import { useEntry, useToday } from '../../hooks/useData';
import { myPortraitArtwork } from '../../device/nowPlaying';
import { voiceNowPlaying } from '../../lib/notices';
import { formatDisplayDate, formatMonthDay, memoryKicker, parseLocalDate, toLocalDate } from '../../lib/dates';
import { SAMPLE_AUDIO, SAMPLE_MEMORY_ID, SAMPLE_PHOTO, sampleMemory } from '../../lib/sampleMemory';
import { useTheme } from '../../theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** First-screen fit: the header's height, the page's bar, the deck row, the prompt lines, and a polaroid's height for its width. */
const HEADER_H = 150;
/** An unsealed reply is kept beside the days' own drafts. */
const replyKey = (id: string) => `reply:${id}`;
const BAR_H = 90;
const DECK_H = 76;
/** "sealed on …" under the memory. */
const SEALED_H = 24;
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
  const { colors, spacing, typography, control } = theme;
  const reduceMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { data: storedEntry } = useEntry(id);
  const isSample = sample === '1' && id === SAMPLE_MEMORY_ID;
  const [sampleReply, setSampleReply] = useState('');
  const entry = isSample ? { ...sampleMemory(today), reply: sampleReply } : storedEntry;
  // The flight's miniature: a polaroid only when its photo can be read (else the diary page, with its cassette).
  const printPhoto = usePhotoUsable(entry?.photoPath);
  const pageContent = usePageContentStyle({ thumbBar: true });

  const palette = theme.year(parseLocalDate(entry?.localDate ?? today).year);
  const kicker = entry ? memoryKicker(entry.localDate, today) : '';
  const savedOn = entry ? formatDisplayDate(toLocalDate(new Date(entry.createdAt))) : '';

  const [asking, setAsking] = useState(false);
  const [giving, setGiving] = useState(false);
  // More: the slip above the bar with the page's rarer actions (Delete).
  const [more, setMore] = useState(false);
  const [labeling, setLabeling] = useState(false);
  // Correcting what Voice in words wrote (it keeps slips: "I had did this, sorry, I want to…").
  const [editingSaid, setEditingSaid] = useState(false);
  const [saidDraft, setSaidDraft] = useState('');
  const [savingSaid, setSavingSaid] = useState(false);
  const editSaid = useCallback(() => {
    setSaidDraft(storedEntry?.voiceText?.trim() ?? '');
    setEditingSaid(true);
  }, [storedEntry?.voiceText]);
  // The words can be corrected for 24 hours after the recording, then they are kept as they are.
  const [openedAt] = useState(() => Date.now());
  const saidEditable = !!storedEntry?.voicePath && canEditWords(storedEntry.localDate, voiceFileTime(storedEntry.voicePath), openedAt);
  const saveSaid = async () => {
    if (!entry?.voicePath) return;
    setSavingSaid(true);
    try {
      await entriesRepository.setVoiceText(entry.id, entry.voicePath, saidDraft.trim());
      setEditingSaid(false);
      successHaptic();
    } catch {
      tellProblem('spokenWords');
    } finally {
      setSavingSaid(false);
    }
  };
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
    } catch {
      tellProblem('tapeLabel');
    } finally {
      setSavingLabel(false);
    }
  };
  const hasVoice = isSample || entry?.voicePath != null;
  // A voice-only page has a card once its words are written out (Voice in words): the card shows them, the cassette
  // under it plays the voice.
  const hasPage = entry != null && (entry.text.trim().length > 0 || entry.photoPath != null || !!entry.voiceText?.trim());
  // Writing back to your past self: any page from before today can be answered, right on the page, in sepia.
  const canWriteBack = entry != null && entry.localDate < today;
  // Everything you'd reach for sits on the first screen: the memory is sized so that its tape deck and when it was
  // sealed fit under it, above Reply and the page's buttons.
  const below = (hasVoice ? DECK_H : 0) + SEALED_H + (canWriteBack ? control.height + spacing.md : 0) + spacing.xl * 2;
  const textScale = useTextScale();
  const cardW = Math.max(MIN_CARD_W, Math.min(width - 56, (height - insets.top - HEADER_H - BAR_H - insets.bottom - below) / CARD_RATIO));
  // Turn is offered only when the card's back shows something the front doesn't (a short note would repeat itself).
  const hasBack = !!entry && hasPage && memoryCardSides(entry.text, entry.voiceText, isSample || printPhoto.usable, cardW, textScale).hasBack;
  const [back, setBack] = useState(false);
  const turnCard = useCallback(() => setBack((b) => !b), []);
  // The page slides in light (paper, title, buttons); the memory itself (photo decode, polaroid, audio player) is built
  // once it has arrived, then drops in. Building it mid-slide cost a frame of over a second.
  const settled = useAfterTransition(theme.motion.screenFallbackMs);
  const arrived = settled;
  // The memory is built (drawn, but not yet visible) and drops in only once frames come on time again: building it in
  // the drop's first frames cost a 46 ms frame. The soft tick goes with the drop, the way a card clicks onto the desk.
  const [dropping, setDropping] = useState(false);
  const flown = !!origin;
  useEffect(() => {
    if (!arrived) return;
    // A memory flown from the pile arrives as the flight lands (a soft tick); one that drops in is felt as it lands.
    return afterCalmFrames(() => { setDropping(true); if (flown) arriveHaptic(); }, DROP_CALM_MAX_MS);
  }, [arrived, flown]);
  const voicePlayer = useVoicePlayback(arrived ? (isSample ? SAMPLE_AUDIO : entry?.voicePath ? resolveVoiceUri(entry.voicePath) : null) : null,
    async () => ({ ...voiceNowPlaying({ day: entry ? formatDisplayDate(entry.localDate) : 'a memory' }), artworkUrl: await myPortraitArtwork() }));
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
  const [writing, setWriting] = useState(false);
  // Swipe right to go back (SwipeBackLayout, from the root stack): once a swipe took the page away, no flight back.
  const swiped = useSwipedBack();
  const [draft, setDraft] = useState('');
  const [sealing, setSealing] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const startWriting = () => {
    setLabeling(false);
    setMore(false);
    setDraft(entry?.reply ?? '');
    setWriting(true);
    // One left unsealed is still here.
    if (entry && !isSample) void readEntryDraft(replyKey(entry.id)).then((kept) => { if (kept?.text) setDraft((now) => (now === (entry.reply ?? '') ? kept.text : now)); }).catch(() => undefined);
  };
  /** Closing never loses a reply: it waits, unsealed, like a letter does. */
  const typeReply = (text: string) => {
    setDraft(text);
    if (!entry || isSample) return;
    void (text.trim() && text !== entry.reply ? storeEntryDraft(replyKey(entry.id), { base: null, text, photo: { kind: 'keep' }, voice: { kind: 'keep' }, mentions: [] }) : clearEntryDraft(replyKey(entry.id))).catch(() => undefined);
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
        void clearEntryDraft(replyKey(entry.id)).catch(() => undefined);
      })
      .catch(() => tellProblem('reply'))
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
      .catch(() => {
        setShredding(null);
        letterNotDeleted();
      });
  };

  const card = entry && hasPage ? (editingSaid ? (
    // Correcting what you said: the words on paper where the card was, close to the top (above the keyboard).
    <View style={{ width: cardW, backgroundColor: colors.paper, padding: spacing.lg, gap: spacing.sm, boxShadow: theme.shadow() }}>
      <Texture kind="paper" opacity={0.7} />
      <Text style={[typography.caption, { color: colors.sepia }]}>what you said</Text>
      <TextInput cursorColor={colors.inkBlue} value={saidDraft} onChangeText={setSaidDraft} multiline autoFocus editable={!savingSaid} accessibilityLabel="What you said"
        style={[typography.hand, { color: colors.inkBlue, minHeight: 120, textAlignVertical: 'top' }]} />
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.lg }}>
        <Pressable disabled={savingSaid} onPress={() => setEditingSaid(false)} accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center' }}><Text style={[typography.label, { color: colors.inkMuted }]}>Cancel</Text></Pressable>
        <Pressable disabled={savingSaid} onPress={() => void saveSaid()} accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center' }}><Text style={[typography.label, { color: colors.ink }]}>{savingSaid ? 'Keeping…' : 'Keep'}</Text></Pressable>
      </View>
    </View>
  ) : <MemoryCard key={entry.id} entry={entry} width={cardW} back={back} onTurn={turnCard} samplePhoto={isSample ? SAMPLE_PHOTO : undefined}
    onEditSaid={!isSample && !writing && saidEditable ? editSaid : undefined} />) : null;
  const actions: BarAction[] = writing
    ? [
        { key: 'close', icon: 'close', label: 'Close', onPress: () => setWriting(false) },
        { key: 'seal', icon: 'checkmark', label: entry?.reply && draft.trim().length === 0 ? 'Remove' : sealWord(!!entry?.reply), primary: colors.primary, busy: sealing, disabled: sealing || draft.trim() === (entry?.reply ?? ''), onPress: seal },
      ]
    : [{ key: 'back', icon: 'chevron-back', label: 'Back', onPress: () => router.back() }];
  // Back · Turn · Give · More. Reply has its own big button above the bar; Delete waits in More.
  if (!writing && !editingSaid && hasBack) actions.push({ key: 'turn', icon: 'sync-outline', label: back ? 'Front' : 'Turn', accessibilityLabel: back ? 'Turn to the front of the memory' : 'Turn over and read the back', onPress: turnCard });
  if (!isSample && !writing && entry) actions.push({ key: 'give', icon: 'gift-outline', label: 'Give', accessibilityLabel: 'Give this page to someone', active: giving, onPress: () => { setMore(false); setGiving(true); } });
  if (!isSample && !writing && entry) actions.push({ key: 'more', icon: 'ellipsis-horizontal', label: 'More', accessibilityLabel: 'More for this memory', active: more, onPress: () => setMore((m) => !m) });
  const moreActions: BarAction[] = [
    { key: 'delete', icon: 'trash-outline', label: 'Delete', accessibilityLabel: 'Delete this memory', onPress: () => { setMore(false); setAsking(true); } },
  ];
  const replying = !writing && !editingSaid && !labeling && canWriteBack && !!entry;
  if (isSample && !writing) actions.push({ key: 'write', icon: 'create-outline', label: 'My page', onPress: () => router.replace('/entry') });
  const replyEditor = writing
    ? { value: draft, onChangeText: typeReply, placeholder: REPLY.placeholder, autoFocus: true, accessibilityLabel: 'Your reply to your past self' }
    : undefined;

  const reveal = origin && entry ? chrome : undefined;
  const reader = (
    // padding: the page shrinks above the keyboard while you write back, and the bar rides up with it.
    <KeyboardRoom style={{ flex: 1 }}>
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
          <BuddySays mood="sleepy" accent={palette.primary} text="There’s no letter here any more." />
        ) : entry ? (
          <>
            <DropIn ready={dropping} onLand={setDownHaptic} index={origin ? theme.motion.dropMaxAnimated : 0} style={{ alignItems: 'center', paddingTop: spacing.lg, paddingBottom: spacing.xs, gap: spacing.xl }}>
              {origin && card ? (
                // Grows out of its own card in the pile (the same polaroid or note), and flies back to it.
                <MemoryFlightCard id={entry.id} origin={origin} progress={flightProgress} readingWidth={cardW} skip={swiped}
                  print={printPhoto.usable
                    ? <Polaroid frontOnly width={origin.printWidth} uri={resolvePhotoUri(entry.photoPath!)} tint={colors.sepia} words={entry.text} date={formatMonthDay(entry.localDate)} onFail={printPhoto.fail} />
                    : <ScrapObject photoUri={null} entry={entry} look={{ ...lookForEntry(entry, theme.scrap.maxTilt, theme.scrap.maxOffset), tilt: 0 }} raster={false} width={origin.printWidth} numberOfLines={PILE_NOTE_LINES} inYear />}>
                  {card}
                </MemoryFlightCard>
              ) : arrived ? card : null}
              {(!writing && arrived && hasVoice && voicePlayer && hasPage) || (!isSample && hasVoice && !writing) || entry.reply || writing ? (
              <Animated.View style={[{ alignSelf: 'stretch', gap: spacing.xl }, reveal]}>
              {/* The voice, on the page under the memory (not over the page's words). */}
              {!writing && arrived && hasVoice && voicePlayer && hasPage ? <TapeRecorder width={width - spacing.gutter * 2} player={voicePlayer} label={voiceTitle} deck={deck} lift={cassetteLift} /> : null}
              {/* What you said (Voice in words) is on the card: its front for a voice-only page, else its back. */}
              {!isSample && hasVoice && !writing ? (
                <View style={{ alignSelf: 'stretch', gap: spacing.sm }}>
                  {labeling ? (
                    <View style={{ backgroundColor: colors.paper, padding: spacing.lg, gap: spacing.sm, boxShadow: theme.shadow() }}>
                      <Text style={[typography.caption, { color: colors.inkMuted }]}>A few words for the cassette</Text>
                      <TextInput cursorColor={colors.inkBlue} value={labelDraft} onChangeText={setLabelDraft} maxLength={60} autoFocus editable={!savingLabel} placeholder="e.g. The walk home" placeholderTextColor={colors.inkMuted} accessibilityLabel="Cassette label" style={[typography.hand, { color: colors.inkBlue, minHeight: 48 }]} />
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
                  <Text style={[typography.print, { color: colors.ink }]}>{REPLY.greeting(formatMonthDay(entry.localDate))}</Text>
                  <WritableText text={entry.reply ?? ''} editor={replyEditor} style={[typography.hand, { color: colors.inkBlue }]} />
                  {!writing && entry.repliedAt ? <Text style={[typography.caption, { color: colors.inkMuted }]}>written back on {formatDisplayDate(toLocalDate(new Date(entry.repliedAt)))}</Text> : null}
                </View>
              ) : null}
              </Animated.View>
              ) : null}
            </DropIn>
            {/* Full width + right-aligned: a shrink-wrapped Caveat label gets under-measured on Android and loses its last word. */}
            {/* Right under it: an answer to write, and when it was sealed. */}
            <Animated.View style={reveal}>
            {/* When it was sealed, only if that wasn't its own day (the page says the day already). Tucked just under the card. */}
            {savedOn !== formatDisplayDate(entry.localDate) ? <View style={{ alignItems: 'center', gap: 2, marginTop: -spacing.lg }}>
              <Text style={[typography.fine, { color: colors.onDeskMuted, alignSelf: 'stretch', textAlign: 'center' }]}>sealed on {savedOn} </Text>
            </View> : null}
            {!isSample && arrived && !writing && !labeling ? <SameDayPages date={entry.localDate} /> : null}
            </Animated.View>
          </>
        ) : null}
      </ScrollView>
      {/* The page's buttons at the foot, in reach of a thumb. Today's page is edited from the bar's + (it turns into a pencil), so no Edit here. */}
      <Animated.View style={reveal}>
        {/* The one thing this page asks of you, big and in reach of the thumb. */}
        {replying && !more ? (
          <View style={{ marginHorizontal: spacing.gutter, marginBottom: spacing.md }}>
            <PillButton large tone="dark" icon="create-outline" label={entry?.reply ? 'Change your reply' : 'Reply to your past self'}
              accessibilityLabel={entry?.reply ? 'Change your reply to your past self' : 'Write back to your past self'} onPress={startWriting} />
          </View>
        ) : null}
        {/* More's choices, on a slip just above the bar (the same make as the bar's own places, as on the writing page). */}
        {more && !writing ? (
          <Animated.View entering={sheetIn(reduceMotion)} exiting={sheetOut(reduceMotion)} style={{ marginHorizontal: spacing.gutter, marginBottom: spacing.sm }}>
            <ActionRow actions={moreActions} />
          </Animated.View>
        ) : null}
        <DiaryDock actions={actions} />
      </Animated.View>
      </View>
      {/* The voice's cassette, lifted up over the page when it plays (built once the memory has arrived). */}
      {!writing && arrived && hasVoice && voicePlayer && entry && (liftReady || cassetteLift.held) ? <LiftedCassette lift={cassetteLift} label={voiceTitle} player={voicePlayer} deck={deck} /> : null}
      {entry && !isSample ? <GiveSheet visible={giving} entryId={entry.id} onClose={() => setGiving(false)} /> : null}
      {entry ? (
        <TearOutSheet
          entry={entry}
          visible={asking}
          onConfirm={shred}
          onCancel={() => setAsking(false)}
        />
      ) : null}
      {/* Then you tear it out yourself: pull the strip down the middle of the page (Keep it backs out). */}
      {shredding ? <ShredAway entry={shredding} onDone={afterShred} onCancel={() => setShredding(null)} /> : null}
    </KeyboardRoom>
  );
  return reader;
});
