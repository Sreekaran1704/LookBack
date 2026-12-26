import { useCouplePartnerInView } from '../hooks/useCouple';
import Ionicons from '@expo/vector-icons/Ionicons';
import { revealKeepsake } from '../components/KeepsakeReveal';
import { MentionSheet, MentionSuggest } from '../components/MentionSheet';
import { useLetterFlight } from '../components/letterFlight';
import { PressableScale } from '../components/PressableScale';
import { giveMemory } from '../data/social/postman';
import { usePeople } from '../hooks/useSharing';
import { completeMention, finishedMentions, mentionLine, mentionSuggestions, namesTogether, toggleMention, typingMention, type Mention } from '../lib/mentions';
import { useLocalSearchParams, usePreventRemove } from 'expo-router';
import { router } from '../lib/router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardRoom, keyboardRoom } from '../components/KeyboardRoom';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { useAfterTransition } from '../hooks/useAfterTransition';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useWritingEnd } from '../hooks/useWritingEnd';
import { PhotoChoices } from '../components/PhotoChoices';
import { useVoiceAndWords } from '../components/useVoiceAndWords';
import { SectionLabel } from '../components/ListParts';
import { ActionBar, ActionRow, useActionRowHeight, usePageContentStyle, type BarAction } from '../components/Screen';
import { useStatusPill } from '../components/StatusPill';
import { ReturnStamp } from '../components/ReturnStamp';
import { PaperBackground } from '../components/scrapbook/PaperBackground';
import { ScrapObject } from '../components/scrapbook/ScrapObject';
import { ShredAway } from '../components/scrapbook/ShredAway';
import { sheetIn, sheetOut } from '../components/transitions';
import { RecordingSheet, type VoiceDraft } from '../components/VoiceRecorder';
import { entriesRepository, newEntryId, resolvePhotoUri, resolveVoiceUri, type Entry, type PhotoChange, type VoiceChange } from '../data';
import { clearEntryDraft, readEntryDraft, storeEntryDraft } from '../data/entryDraft';
import { useToday } from '../hooks/useData';
import { useLetterPageFit, useLinesHeight } from '../hooks/useFit';
import { useVoicePlayback } from '../hooks/useVoicePlayback';
import { formatDisplayDate, resurfaceDate } from '../lib/dates';
import { rejectHaptic, successHaptic } from '../lib/haptics';
import { useTheme } from '../theme';
import { linesThatFit } from '../theme/fit';
import { pickPhoto } from '../device/pickPhoto';
import { OPENING_LINE, sealWord } from '../lib/letterWords';
import { LetterNotSaved, TakeOutSheet, TearOutSheet, letterNotDeleted } from '../components/LetterSheets';
import { addScannedWords } from '../lib/scanText';
import { useScanPage } from '../hooks/useScanPage';
import { ScanReview } from '../components/ScanReview';
import { pretendPicture, pretendWrite } from '../dev/writeDemo';

/** An unwritten page fills the room above the keyboard with ruled lines, never fewer than this (or beside a photo or tape). */
const MIN_LINES = 3;
const TITLE = 'Today’s letter';
/** The wax seal: its size, and how big it starts before it is pressed down. */
/** Let the writing page slide away before the keepsake reveal comes up. */
const REVEAL_DELAY_MS = 450;

/**
 * Today's page. The diary page itself is the text box: you write on its ruled lines, in your own hand. Photo adds
 * (or changes) a photo, held by photo corners; Voice records a tape, which is tucked into a pocket on the page.
 * Seal saves it, pressing a wax seal onto the page: it comes back to you on this day next year. The buttons sit at
 * the foot, in reach of a thumb, and ride up with the keyboard.
 */
export default function EntryScreen() {
  const theme = useTheme();
  const { mode, lift } = useLocalSearchParams<{ mode?: string; lift?: string }>();
  // Opened from Home, this is the diary's own page lifted off; it's laid back when you go.
  const { landed: flightLanded, leave: flightLeave, leaving: flightLeaving, letterStyle: flightLetterStyle, on: flightOn, onPlaced: flightOnPlaced, place: flightPlace, roundStyle: flightRoundStyle, wordsStyle: flightWordsStyle } = useLetterFlight(lift !== undefined);
  const captureStarted = useRef(false);
  const wrotePage = useRef(false);
  const saveInProgress = useRef(false);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (dismissTimer.current) clearTimeout(dismissTimer.current); }, []);
  const { colors, spacing, typography } = theme;
  const pageContent = usePageContentStyle({ withNavBar: false, gap: false, thumbBar: true });
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const statusPill = useStatusPill();
  const reduceMotion = useReducedMotion();

  // Developer panel only: a made-up letter. Nothing done to it is kept, and the real one isn't touched.
  const [pretend] = useState(pretendWrite);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  // Once the page has slid up: the text box is focused (keyboard up) only then.
  const arrived = useAfterTransition(theme.motion.screenFallbackMs);
  const [isEdit, setIsEdit] = useState(false);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<PhotoChange>({ kind: 'keep' });
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [photoSheet, setPhotoSheet] = useState(mode === 'photo');
  // Friends mentioned on the page, and the ones to send it to when it's sealed.
  const [friendSheet, setFriendSheet] = useState(false);
  // The bar is Close · Add · Seal (Reseal) · More: Add holds Photo / Scan / Voice / With, More the things that take something
  // away (each asks first). One sheet open at a time.
  const [addSheet, setAddSheet] = useState(false);
  const [moreSheet, setMoreSheet] = useState(false);
  const [askRemovePhoto, setAskRemovePhoto] = useState(false);
  const closeSheets = () => {
    setPhotoSheet(false);
    setFriendSheet(false);
    setAddSheet(false);
    setMoreSheet(false);
  };
  // While the keyboard is up, the cassette folds down to one line so the words stay in sight.
  // A long letter opens where it was left off (its end, just over the keyboard), and the page moves up under the words as they grow.
  const pageW = width - (spacing.gutter + spacing.xs) * 2;
  const sheet = useLetterPageFit(pageW);
  const [scroller, field, typedAt, wordsHeight, onScroll, followEnd] = useWritingEnd(sheet.line);
  const [keyboardUp, setKeyboardUp] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardUp(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const [mentions, setMentions] = useState<Mention[]>([]);
  const [notify, setNotify] = useState<string[]>([]);
  // Couple view: only your partner to mention or send it to.
  const partnerInView = useCouplePartnerInView();
  const friends = usePeople().filter((p) => p.friends && (!partnerInView || p.id === partnerInView));
  // "@an" being typed at the end of the words: the friends it could be.
  const typing = typingMention(text);
  const suggestions = typing && friends.length ? mentionSuggestions(friends, typing.query, mentions) : [];
  const addMentions = (people: readonly Mention[]) =>
    setMentions((list) => people.reduce((acc, p) => (acc.some((m) => m.id === p.id) ? acc : toggleMention(acc, p)), list));
  const onWords = (next: string) => {
    // A name written out in full after an @ ("@Anitha ") counts as picking them.
    const { text: words, found } = friends.length ? finishedMentions(next, friends) : { text: next, found: [] };
    if (found.length) addMentions(found.map((p) => ({ id: p.id, name: p.name })));
    // Adding to the end keeps the end in sight; correcting something further up leaves the page where it is.
    typedAt(words, text);
    // Writing again puts any slip away: one thing over the page at a time.
    closeSheets();
    setText(words);
  };
  // Known before saving, so the page you see is exactly the one saved.
  const [entryId, setEntryId] = useState(newEntryId);
  const [existingEntry, setExistingEntry] = useState<Entry | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sealing, setSealing] = useState(false);
  /** Taking the voice note off asks first (only the voice goes; the words and photo stay). */
  const [askRemoveVoice, setAskRemoveVoice] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [shredding, setShredding] = useState<Entry | null>(null);
  const [voice, setVoice] = useState<VoiceChange>({ kind: 'keep' });
  const [voiceDraft, setVoiceDraft] = useState<VoiceDraft | null>(null);
  const voicePlayer = useVoicePlayback(voiceDraft?.uri ?? null);
  const { rec, speaking, writingOut, voice: startVoice, speak, keep, discard, sheet: voiceTextSheet } = useVoiceAndWords({
    onVoice: (draft) => changeVoice(draft),
    text,
    setText: (next) => { typedAt(next, text, true); setText(next); },
    offerFirst: true,
    onStart: () => { closeSheets(); if (voicePlayer?.playing) voicePlayer.toggle(); },
  });

  useEffect(() => {
    let active = true;
    const reading = pretend ? (pretend.shut ? Promise.reject(new Error('pretend')) : Promise.resolve([pretend.existing, pretend.draft] as const)) : Promise.all([entriesRepository.getByDate(today), readEntryDraft(today)]);
    reading.then(([existing, draft]) => {
      if (!active) return;
      if (existing) {
        setIsEdit(true);
        setText(existing.text);
        setPreviewUri(existing.photoPath ? resolvePhotoUri(existing.photoPath) : null);
        setEntryId(existing.id);
        setExistingEntry(existing);
        setMentions(existing.mentions ?? []);
        if (existing.voicePath) setVoiceDraft({ uri: resolveVoiceUri(existing.voicePath), wave: existing.voiceWave ?? [], ms: existing.voiceMs ?? 0 });
      }
      if (draft && draft.base === (existing?.updatedAt ?? null)) {
        setText(draft.text);
        setMentions(draft.mentions);
        setPhoto(draft.photo);
        if (draft.photo.kind !== 'keep') setPreviewUri(draft.photo.kind === 'set' ? draft.photo.sourceUri : null);
        setVoice(draft.voice);
        if (draft.voice.kind !== 'keep') setVoiceDraft(draft.voice.kind === 'set' ? { uri: draft.voice.sourceUri, wave: draft.voice.wave, ms: draft.voice.ms } : null);
      }
      setLoaded(true);
    }).catch(() => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, [today, attempt, pretend]);

  useEffect(() => {
    if (!loaded || captureStarted.current || !mode) return;
    captureStarted.current = true;
    if (mode === 'voice' && !voiceDraft) void rec.start();
  }, [loaded, mode, rec, voiceDraft]);

  /** Something here isn't on the sealed letter yet. */
  const changed = text !== (existingEntry?.text ?? '') || photo.kind !== 'keep' || voice.kind !== 'keep'
    || JSON.stringify(mentions) !== JSON.stringify(existingEntry?.mentions ?? []);
  useEffect(() => {
    if (!loaded || wrotePage.current || pretend) return;
    const base = existingEntry?.updatedAt ?? null;
    void (changed ? storeEntryDraft(today, { base, text, photo, voice, mentions }) : clearEntryDraft(today))
      .catch(() => undefined);
  }, [today, loaded, existingEntry, text, photo, voice, mentions, pretend, changed]);

  const [released, setReleased] = useState(false);
  const allowClose = usePreventRemove(saving || (flightOn && !released), ({ repeat }) => {
    if (saving || flightLeaving.current) return;
    flightLeave(() => { setReleased(true); repeat(); });
  });

  function putPhoto(uri: string) {
    if (pretend) pretendPicture(uri);
    setPhoto({ kind: 'set', sourceUri: uri });
    setPreviewUri(uri);
  }
  async function pick(from: 'library' | 'camera') {
    const uri = await pickPhoto(from);
    if (!uri) return;
    putPhoto(uri);
    setPhotoSheet(false);
  }

  // Scan a paper page (feature 4, the bar's Scan): reviewed first (`ScanReview`), then kept as photo and / or words.
  const { scan, scanning, review: scanReview } = useScanPage({
    onKeep: ({ photo: uri, words }) => {
      if (uri) putPhoto(uri);
      if (words) setText((now) => addScannedWords(now, words));
    },
  });


  function removePhoto() {
    setPhoto(existingEntry?.photoPath ? { kind: 'remove' } : { kind: 'keep' });
    setPreviewUri(null);
    setPhotoSheet(false);
  }

  function changeVoice(draft: VoiceDraft | null) {
    setVoiceDraft(draft);
    if (draft) setVoice({ kind: 'set', sourceUri: draft.uri, wave: draft.wave, ms: draft.ms });
    else setVoice(existingEntry?.voicePath ? { kind: 'remove' } : { kind: 'keep' });
  }

  // A sealed letter nobody has touched has nothing to reseal: its words lead, not the button.
  const canSave = loaded && !saving && (!isEdit || changed || notify.length > 0) && (text.trim().length > 0 || previewUri !== null || voiceDraft !== null);
  const comesBack = formatDisplayDate(resurfaceDate(today));

  async function save() {
    if (!canSave || rec.recording || writingOut || saveInProgress.current) return;
    saveInProgress.current = true;
    setSaving(true);
    try {
      if (pretend?.stuck) throw new Error('pretend');
      const saved = pretend ? { id: entryId } : await entriesRepository.saveForDate({ localDate: today, text, photo, voice, id: entryId, mentions });
      wrotePage.current = true;
      if (!pretend) void clearEntryDraft(today).catch(() => undefined);
      Keyboard.dismiss();
      if (reduceMotion) successHaptic();
      // A new page shows this month's charm and its countdown once the writing page has gone, a day written again
      // after deleting it too (it was already counted, but the person still expects to see where they stand).
      const earned = existingEntry === null && !pretend;
      const reveal = () => earned && setTimeout(() => revealKeepsake(today), REVEAL_DELAY_MS);
      // Friends you chose to send it to get it in your chat with them (straight to their phone, or sealed in the mailbox).
      const sendTo = mentions.filter((m) => notify.includes(m.id) && !pretend);
      const queued = Promise.allSettled(sendTo.map((m) => giveMemory(saved.id, m.id)));
      // A diary page isn't locked (you can read and edit it straight away): it's saved, and comes back next year. Only
      // letters to future you are sealed.

      const finish = () => {
        if (sendTo.length) {
          void queued.then((results) => {
            const failed = results.filter((r) => r.status === 'rejected').length;
            statusPill.show(failed ? `Sealed · it didn’t reach ${failed} of ${results.length}` : 'Sealed · on its way');
          });
        } else if (reduceMotion && !earned) statusPill.show(`Sealed · back on ${comesBack}`);
        setSaving(false);
        flightLeave(() => {
          setReleased(true);
          allowClose();
          router.back();
          reveal();
        });
      };
      if (reduceMotion) finish();
      else {
        setSealing(true);
        dismissTimer.current = setTimeout(finish, 850);
      }
    } catch {
      saveInProgress.current = false;
      setSaving(false);
      setSaveFailed(true);
    }
  }

  // As wide as the page's column, so its edge lines up with the label above it.
  // The empty page takes what the label, its caption, the buttons and the keyboard leave.
  const wordsAround = useLinesHeight(typography.stamp, typography.caption);
  const roomForWords = height - keyboardRoom(height) - insets.top - useActionRowHeight() - wordsAround - sheet.frame - spacing.lg * 4 - spacing.xl;
  // The page as it will be saved.
  const previewEntry: Entry = {
    id: entryId,
    localDate: today,
    text,
    photoPath: previewUri ? (existingEntry?.photoPath ?? 'preview') : null,
    createdAt: existingEntry?.createdAt ?? today,
    updatedAt: existingEntry?.updatedAt ?? today,
    reply: existingEntry?.reply ?? null,
    repliedAt: existingEntry?.repliedAt ?? null,
    objectType: existingEntry?.objectType ?? null,
    tapePattern: existingEntry?.tapePattern ?? null,
    sticker: existingEntry?.sticker ?? null,
    stickerColor: existingEntry?.stickerColor ?? null,
    tapeColor: existingEntry?.tapeColor ?? null,
    voicePath: voiceDraft ? (existingEntry?.voicePath ?? 'preview') : null,
    voiceWave: voiceDraft?.wave ?? null,
    voiceMs: voiceDraft?.ms ?? null,
  };

  const goesTo = mentions.filter((m) => notify.includes(m.id)).map((m) => m.name);
  const recording = rec.recording;
  // Add: everything that puts something on the page.
  const addActions: BarAction[] = [
    { key: 'photo', icon: 'image-outline', label: 'Photo', accessibilityLabel: 'Add a photo', onPress: () => { closeSheets(); setPhotoSheet(true); } },
    // Scan a handwritten page: the scan becomes the photo, its words are typed onto the page.
    { key: 'scan', icon: 'scan-outline', label: 'Scan', disabled: scanning, accessibilityLabel: 'Scan a handwritten page', onPress: () => { closeSheets(); void scan(); } },
    { key: 'speak', icon: 'speak', label: 'Speak', disabled: writingOut, accessibilityLabel: 'Speak to type: your words are written onto the page', onPress: speak },
    ...(voiceDraft ? [] : [{ key: 'voice', icon: 'mic-outline' as const, label: 'Voice', accessibilityLabel: 'Record a voice note', onPress: startVoice }]),
    // Only while there is someone to choose (a choice that can't be made is left out).
    ...(friends.length ? [{ key: 'with', icon: 'people-outline' as const, label: 'With', active: mentions.length > 0, accessibilityLabel: 'Mention friends who were with you', onPress: () => { closeSheets(); setFriendSheet(true); } }] : []),
  ];
  // More: changing or taking away what's there. Each one that takes something away asks first.
  const moreActions: BarAction[] = [
    ...(voiceDraft ? [
      { key: 'again', icon: 'mic-outline' as const, label: 'Re-record', accessibilityLabel: 'Record the voice note again', onPress: startVoice },
      { key: 'voice-out', icon: 'mic-off-outline' as const, label: 'No voice', accessibilityLabel: 'Take the voice note out', onPress: () => { closeSheets(); setAskRemoveVoice(true); } },
    ] : []),
    ...(existingEntry ? [{ key: 'delete', icon: 'trash-outline' as const, label: 'Delete', tint: colors.warn, accessibilityLabel: "Delete today's letter", onPress: () => { closeSheets(); setAskDelete(true); } }] : []),
  ];
  const adding = addSheet || photoSheet || friendSheet;
  const actions: BarAction[] = [
    { key: 'close', icon: 'close', label: 'Close', onPress: () => router.back() },
    {
      key: 'add', icon: 'add-circle-outline', label: 'Add', active: adding, disabled: recording || scanning,
      accessibilityLabel: 'Add a photo, a scan, your voice or friends',
      onPress: () => { const open = !adding; closeSheets(); setAddSheet(open); },
    },
    { key: 'save', icon: 'checkmark', label: sealWord(isEdit), accessibilityLabel: isEdit ? 'Save your changes to today’s letter' : 'Seal today’s letter', primary: colors.primary, disabled: !canSave || recording || writingOut, onPress: save },
    ...(moreActions.length ? [{
      key: 'more', icon: 'ellipsis-horizontal' as const, label: 'More', active: moreSheet, disabled: recording,
      accessibilityLabel: 'More: re-record, take things out, delete',
      onPress: () => { const open = !moreSheet; closeSheets(); setMoreSheet(open); },
    }] : []),
  ];

  // Home's diary stays in sight for the moment today's words take to load.
  if (!loaded && !loadFailed && flightOn) return <View style={{ flex: 1 }} />;
  if (!loaded) return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <View style={pageContent}>
        <SectionLabel title={TITLE} />
        <Text accessibilityLiveRegion="polite" style={[typography.print, { color: colors.onDesk, marginVertical: spacing.xl }]}>
          {loadFailed ? 'Today’s letter won’t open. It’s still there, unchanged.' : ''}
        </Text>
      </View>
      <View style={{ flex: 1 }} />
      {loadFailed ? (
        <ActionBar withNavBar={false} actions={[
          { key: 'close', icon: 'close', label: 'Close', onPress: () => router.back() },
          { key: 'again', icon: 'refresh', label: 'Try again', primary: colors.primary, onPress: () => { setLoadFailed(false); setAttempt((n) => n + 1); } },
        ]} />
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Animated.View style={[StyleSheet.absoluteFill, flightRoundStyle]}><PaperBackground variant="dots" desk /></Animated.View>
      {/* padding on both platforms: the page shrinks above the keyboard, so everything can be scrolled into view while typing. */}
      <KeyboardRoom pointerEvents={sealing ? 'none' : 'auto'} style={{ flex: 1 }}>
        <ScrollView
          ref={scroller}
          onScroll={onScroll} scrollEventThrottle={16} onLayout={followEnd}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[pageContent, { gap: spacing.xs }, Platform.OS === 'ios' ? { paddingTop: spacing.xl } : null]}
        >
          {/* The same small label as over Home's diary: your words are the loudest thing here (CLAUDE.md, "Emphasis"). */}
          <Animated.View style={flightWordsStyle}><SectionLabel title={TITLE} /></Animated.View>

          {/* Today's page, live: you write on it. */}
          <View style={{ alignItems: 'center', gap: spacing.lg }}>
            <View ref={flightPlace} collapsable={false} onLayout={flightOnPlaced}>
            <Animated.View renderToHardwareTextureAndroid={!flightLanded} style={[styles.letter, flightLetterStyle]}>
            <ScrapObject
              entry={previewEntry}
              photoUri={previewUri}
              width={pageW}
              raster={false}
              voicePlayer={voicePlayer}
              voiceCompact={keyboardUp && !!voiceDraft}
              onPhoto={recording || saving ? undefined : () => { Keyboard.dismiss(); const open = !photoSheet; closeSheets(); setPhotoSheet(open); }}
              editor={
                loaded
                  ? {
                      value: text,
                      onChangeText: onWords,
                      placeholder: OPENING_LINE,
                      minLines: previewUri || voiceDraft ? MIN_LINES : linesThatFit(roomForWords, sheet.line, MIN_LINES),
                      focusWhen: (flightOn ? flightLanded : arrived) && !mode && !isEdit && !voiceDraft,
                      onFocus: closeSheets,
                      field,
                      onWordsHeight: wordsHeight,
                      accessibilityLabel: "Today's letter",
                    }
                  : undefined
              }
            />
            {/* Pressed onto the letter's own foot, so it goes back into the diary with it. */}
            {sealing ? <ReturnStamp until={comesBack} /> : null}
            </Animated.View>
            </View>
            <Animated.View style={[{ alignSelf: 'stretch', alignItems: 'flex-start', gap: spacing.sm }, flightWordsStyle]}>
            {mentions.length ? (
              <PressableScale onPress={() => setFriendSheet(true)} accessibilityRole="button" accessibilityLabel={`${mentionLine(mentions)}. Change`}>
                <View style={[styles.row, { gap: spacing.xs, alignItems: 'center' }]}>
                  <Ionicons name="people" size={18} color={colors.onDesk} />
                  <Text style={[typography.print, { color: colors.onDesk }]}>{mentionLine(mentions)}</Text>
                  {notify.length ? <Ionicons name="paper-plane" size={15} color={colors.onDesk} /> : null}
                </View>
              </PressableScale>
            ) : null}
            {sealing ? null : (
              <Text style={[typography.caption, { color: colors.onDeskMuted, alignSelf: 'stretch' }]}>
              {speaking && !text.trim() ? 'Start talking…' : writingOut ? 'Checking what it heard…'
                : notify.length
                ? `${namesTogether(goesTo)} ${goesTo.length === 1 ? 'gets' : 'get'} this the moment you ${isEdit ? 'reseal' : 'seal'} it`
                // One line from start to finish: it used to change at the first letter typed.
                : `You’ll read this on ${comesBack}`}
            </Text>
            )}
            </Animated.View>
          </View>
        </ScrollView>

        {/* Photo choices, in a sheet just above the buttons. */}
        {photoSheet ? <PhotoChoices has={!!previewUri} onPick={pick} onRemove={() => { closeSheets(); setAskRemovePhoto(true); }} /> : null}
        {suggestions.length && typing && !friendSheet && !addSheet && !photoSheet && !moreSheet ? (
          <MentionSuggest
            people={suggestions}
            onPick={(p) => {
              setText(completeMention(text, typing.start, p.name));
              addMentions([{ id: p.id, name: p.name }]);
            }}
          />
        ) : null}
        {friendSheet ? <MentionSheet friends={friends} mentions={mentions} notify={notify} onChange={setMentions} onNotify={setNotify} /> : null}
        {/* Add's and More's choices, on a slip just above the bar (the same make as the bar's own places). */}
        {addSheet && !recording ? (
          <Animated.View entering={sheetIn(reduceMotion)} exiting={sheetOut(reduceMotion)} style={{ marginHorizontal: spacing.gutter, marginBottom: spacing.sm }}>
            <ActionRow actions={addActions} />
          </Animated.View>
        ) : null}
        {moreSheet && !recording ? (
          <Animated.View entering={sheetIn(reduceMotion)} exiting={sheetOut(reduceMotion)} style={{ marginHorizontal: spacing.gutter, marginBottom: spacing.sm }}>
            <ActionRow actions={moreActions} />
          </Animated.View>
        ) : null}
        {/* The page's buttons at the foot, where a thumb reaches them; they ride up with the keyboard. While you
            record, the recorder stands in their place; listening is the cassette on the page, re-recording and removing are in More. */}
        <Animated.View style={flightRoundStyle}>
        {recording ? <RecordingSheet rec={rec} writes={speaking} onDone={keep} onDiscard={discard} /> : <ActionBar withNavBar={false} actions={actions} />}
        </Animated.View>
      </KeyboardRoom>

      {saveFailed ? (
        <LetterNotSaved onClose={() => setSaveFailed(false)} onRetry={() => { setSaveFailed(false); void save(); }} />
      ) : null}
      {voiceTextSheet}
      <TakeOutSheet
        what={askRemoveVoice ? 'voice' : askRemovePhoto ? 'photo' : null}
        stays={{ words: text.trim().length > 0, other: askRemoveVoice ? !!previewUri : !!voiceDraft }}
        sealed={askRemoveVoice ? !!existingEntry?.voicePath : !!existingEntry?.photoPath}
        onCancel={() => { setAskRemoveVoice(false); setAskRemovePhoto(false); }}
        onConfirm={() => {
          if (askRemovePhoto) removePhoto();
          else {
            if (voicePlayer?.playing) voicePlayer.toggle();
            changeVoice(null);
          }
          setAskRemoveVoice(false);
          setAskRemovePhoto(false);
        }}
      />
      {existingEntry ? (
        <TearOutSheet
          entry={existingEntry}
          visible={askDelete}
          onConfirm={() => {
            setAskDelete(false);
            rejectHaptic();
            setShredding(existingEntry);
          }}
          onCancel={() => setAskDelete(false)}
        />
      ) : null}
      <ScanReview {...scanReview} hasPhoto={!!previewUri} />
      {shredding ? (
        <ShredAway
          entry={shredding}
          onDone={() => {
            (pretend ? Promise.resolve() : entriesRepository.remove(shredding.id))
              .then(() => flightLeave(() => { setReleased(true); allowClose(); router.back(); }, true))
              .catch(() => {
                setShredding(null);
                letterNotDeleted();
              });
          }}
          onCancel={() => setShredding(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row' }, letter: { transformOrigin: 'top left' } });
