import * as ImagePicker from 'expo-image-picker';
import { useCouplePartnerInView } from '../hooks/useCouple';
import Ionicons from '@expo/vector-icons/Ionicons';
import { revealKeepsake } from '../components/KeepsakeReveal';
import { MentionSheet, MentionSuggest } from '../components/MentionSheet';
import { PressableScale } from '../components/PressableScale';
import { giveMemory } from '../data/social/postman';
import { usePeople } from '../hooks/useSharing';
import { completeMention, finishedMentions, mentionLine, mentionSuggestions, toggleMention, typingMention, type Mention } from '../lib/mentions';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { useAfterTransition } from '../hooks/useAfterTransition';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { PillButton } from '../components/Buttons';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { useVoiceTextOffer } from '../components/VoiceTextOffer';
import { openTranscriber } from '../ml/transcribe';
import { voiceWords } from '../ml/voiceWords';
import { cleanTranscript } from '../lib/transcript';
import { ActionBar, ActionRow, PageHeader, usePageContentStyle, type BarAction } from '../components/Screen';
import { useStatusPill } from '../components/StatusPill';
import { ReturnStamp } from '../components/ReturnStamp';
import { PaperBackground } from '../components/scrapbook/PaperBackground';
import { ScrapObject } from '../components/scrapbook/ScrapObject';
import { ShredAway } from '../components/scrapbook/ShredAway';
import { sheetIn, sheetOut } from '../components/transitions';
import { VoiceStrip, useVoiceRecording, type VoiceDraft } from '../components/VoiceRecorder';
import { entriesRepository, newEntryId, resolvePhotoUri, resolveVoiceUri, type Entry, type PhotoChange, type VoiceChange } from '../data';
import { clearEntryDraft, readEntryDraft, storeEntryDraft } from '../data/entryDraft';
import { useToday } from '../hooks/useData';
import { useVoicePlayback } from '../hooks/useVoicePlayback';
import { formatDisplayDate, resurfaceDate } from '../lib/dates';
import { rejectHaptic, successHaptic } from '../lib/haptics';
import { useTheme } from '../theme';
import { overOurApp } from '../device/away';
import { addScannedWords } from '../lib/scanText';
import { useScanPage } from '../hooks/useScanPage';
import { ScanReview } from '../components/ScanReview';

// No compression here (quality 1, the default): the picker re-encoding a full-size photo held the page up before it
// showed, and `photoStore.importPhoto` shrinks it to 1600 px once, when the page is kept.
const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
/** The page is what you write on, so it is drawn big. */
const PAGE_RATIO = 0.92;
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
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const captureStarted = useRef(false);
  const wrotePage = useRef(false);
  const saveInProgress = useRef(false);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (dismissTimer.current) clearTimeout(dismissTimer.current); }, []);
  const { colors, spacing, typography } = theme;
  const pageContent = usePageContentStyle({ withNavBar: false, gap: false, thumbBar: true });
  const { width } = useWindowDimensions();
  const today = useToday();
  const statusPill = useStatusPill();
  const reduceMotion = useReducedMotion();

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
  // The bar is Close · Add · Update · More: Add holds Photo / Scan / Voice / With, More the things that take something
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
  const [keyboardUp, setKeyboardUp] = useState(false);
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
  // One recorder for both: a voice note on the page, or (Speak) your words written out onto the page to fix.
  const dictating = useRef(false);
  const [speaking, setSpeaking] = useState(false);
  const [writingOut, setWritingOut] = useState(false);
  const rec = useVoiceRecording((draft) => {
    if (!dictating.current) return changeVoice(draft);
    dictating.current = false;
    setSpeaking(false);
    setWritingOut(true);
    void (async () => {
      const transcriber = await openTranscriber();
      try {
        const words = cleanTranscript(await transcriber.transcribeUri(draft.uri), draft.ms);
        if (words) setText((now) => (now.trim() ? now.trimEnd() + ' ' : '') + words);
      } finally {
        transcriber.dispose();
      }
    })()
      .catch(() => Alert.alert('Couldn’t write that out', 'Try again, or type it.'))
      .finally(() => setWritingOut(false));
  });
  // While "Turn voice into text" is off, Voice offers it first (until it has been turned down twice).
  const voiceText = useVoiceTextOffer();

  useEffect(() => {
    let active = true;
    Promise.all([entriesRepository.getByDate(today), readEntryDraft(today)]).then(([existing, draft]) => {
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
  }, [today, attempt]);

  useEffect(() => {
    if (!loaded || captureStarted.current || !mode) return;
    captureStarted.current = true;
    if (mode === 'voice' && !voiceDraft) void rec.start();
  }, [loaded, mode, rec, voiceDraft]);

  useEffect(() => {
    if (!loaded || wrotePage.current) return;
    const base = existingEntry?.updatedAt ?? null;
    const changed = text !== (existingEntry?.text ?? '') || photo.kind !== 'keep' || voice.kind !== 'keep'
      || JSON.stringify(mentions) !== JSON.stringify(existingEntry?.mentions ?? []);
    void (changed ? storeEntryDraft(today, { base, text, photo, voice, mentions }) : clearEntryDraft(today))
      .catch(() => undefined);
  }, [today, loaded, existingEntry, text, photo, voice, mentions]);

  const allowClose = usePreventRemove(saving);

  async function pick(source: 'library' | 'camera') {
    if (source === 'camera') {
      const permission = await overOurApp(() => ImagePicker.requestCameraPermissionsAsync());
      if (!permission.granted) {
        Alert.alert('Camera is off', 'Allow camera access in Settings to take a photo.');
        return;
      }
    }
    const result =
      await overOurApp(() => (source === 'camera' ? ImagePicker.launchCameraAsync(PICKER_OPTIONS) : ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS)));
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;
    setPhoto({ kind: 'set', sourceUri: asset.uri });
    setPreviewUri(asset.uri);
    setPhotoSheet(false);
  }

  // Scan a paper page (feature 4, the bar's Scan): reviewed first (`ScanReview`), then kept as photo and / or words.
  const { scan, scanning, review: scanReview } = useScanPage({
    onKeep: ({ photo: uri, words }) => {
      if (uri) {
        setPhoto({ kind: 'set', sourceUri: uri });
        setPreviewUri(uri);
      }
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

  const canSave = loaded && !saving && (text.trim().length > 0 || previewUri !== null || voiceDraft !== null);
  const comesBack = formatDisplayDate(resurfaceDate(today));

  async function save() {
    if (!canSave || rec.recording || writingOut || saveInProgress.current) return;
    saveInProgress.current = true;
    setSaving(true);
    try {
      const saved = await entriesRepository.saveForDate({ localDate: today, text, photo, voice, id: entryId, mentions });
      wrotePage.current = true;
      void clearEntryDraft(today).catch(() => undefined);
      Keyboard.dismiss();
      if (reduceMotion) successHaptic();
      // A new page shows this month's charm and its countdown once the writing page has gone, a day written again
      // after deleting it too (it was already counted, but the person still expects to see where they stand).
      const earned = existingEntry === null;
      const reveal = () => earned && setTimeout(() => revealKeepsake(today), REVEAL_DELAY_MS);
      // Friends you chose to send it to get it in your chat with them (straight to their phone, or sealed in the mailbox).
      const sendTo = mentions.filter((m) => notify.includes(m.id));
      const queued = Promise.allSettled(sendTo.map((m) => giveMemory(saved.id, m.id)));
      // A diary page isn't locked (you can read and edit it straight away): it's saved, and comes back next year. Only
      // letters to future you are sealed.

      const finish = () => {
        if (sendTo.length) {
          void queued.then((results) => {
            const failed = results.filter((r) => r.status === 'rejected').length;
            statusPill.show(failed ? `Saved · couldn't share with ${failed} of ${results.length}` : 'Saved · queued for sharing');
          });
        } else if (reduceMotion && !earned) statusPill.show(`Saved · back on ${comesBack}`);
        setSaving(false);
        allowClose();
        router.back();
        reveal();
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

  const pageW = (width - spacing.gutter * 2) * PAGE_RATIO;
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

  const recording = rec.recording;
  const startVoice = () => {
    closeSheets();
    if (voicePlayer?.playing) voicePlayer.toggle();
    dictating.current = false;
    setSpeaking(false);
    void voiceText.offer(() => void rec.start());
  };
  // Speak: say it and it's written onto the page (needs "Turn voice into text"; offered every time while it's off).
  const speak = () => {
    closeSheets();
    if (rec.recording || writingOut) return;
    if (voicePlayer?.playing) voicePlayer.toggle();
    void voiceText.offer(async () => {
      if (!(await voiceWords.ready().catch(() => false))) {
        if (voiceWords.getState().downloading !== null)
          Alert.alert('Still downloading', 'The voice reader is on its way. Try again once it’s done (You → Turn voice into text).');
        return;
      }
      dictating.current = true;
      setSpeaking(true);
      void rec.start();
    }, true);
  };
  // Add: everything that puts something on the page.
  const addActions: BarAction[] = [
    { key: 'photo', icon: 'image-outline', label: 'Photo', accessibilityLabel: 'Add a photo', onPress: () => { closeSheets(); setPhotoSheet(true); } },
    // Scan a handwritten page: the scan becomes the photo, its words are typed onto the page.
    { key: 'scan', icon: 'scan-outline', label: 'Scan', disabled: scanning, accessibilityLabel: 'Scan a handwritten page', onPress: () => { closeSheets(); void scan(); } },
    { key: 'speak', icon: 'waveform', label: 'Speak', disabled: writingOut, accessibilityLabel: 'Speak to type: your words are written onto the page', onPress: speak },
    ...(voiceDraft ? [] : [{ key: 'voice', icon: 'mic-outline' as const, label: 'Voice', accessibilityLabel: 'Record a voice note', onPress: startVoice }]),
    { key: 'with', icon: 'people-outline', label: 'With', active: mentions.length > 0, accessibilityLabel: 'Mention friends who were with you', onPress: () => { closeSheets(); setFriendSheet(true); } },
  ];
  // More: changing or taking away what's there. Each one that takes something away asks first.
  const moreActions: BarAction[] = [
    ...(voiceDraft ? [
      { key: 'again', icon: 'mic-outline' as const, label: 'Re-record', accessibilityLabel: 'Record the voice note again', onPress: startVoice },
      { key: 'voice-out', icon: 'mic-off-outline' as const, label: 'No voice', accessibilityLabel: 'Take the voice note out', onPress: () => { closeSheets(); setAskRemoveVoice(true); } },
    ] : []),
    ...(previewUri ? [{ key: 'photo-out', icon: 'image-outline' as const, label: 'No photo', accessibilityLabel: 'Take the photo out', onPress: () => { closeSheets(); setAskRemovePhoto(true); } }] : []),
    ...(existingEntry ? [{ key: 'delete', icon: 'trash-outline' as const, label: 'Delete', tint: colors.wax, accessibilityLabel: "Delete today's page", onPress: () => { closeSheets(); setAskDelete(true); } }] : []),
  ];
  const adding = addSheet || photoSheet || friendSheet;
  const actions: BarAction[] = [
    { key: 'close', icon: 'close', label: 'Close', onPress: () => router.back() },
    {
      key: 'add', icon: 'add-circle-outline', label: 'Add', active: adding, disabled: recording || scanning,
      accessibilityLabel: 'Add a photo, a scan, your voice or friends',
      onPress: () => { const open = !adding; closeSheets(); setAddSheet(open); },
    },
    { key: 'save', icon: 'checkmark', label: isEdit ? 'Update' : 'Seal', primary: colors.primary, disabled: !canSave || recording || writingOut, onPress: save },
    ...(moreActions.length ? [{
      key: 'more', icon: 'ellipsis-horizontal' as const, label: 'More', active: moreSheet, disabled: recording,
      accessibilityLabel: 'More: re-record, take things out, delete',
      onPress: () => { const open = !moreSheet; closeSheets(); setMoreSheet(open); },
    }] : []),
  ];

  if (!loaded) return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <View style={pageContent}>
        <PageHeader title="Today's page" accent={colors.gilt} />
        <Text accessibilityLiveRegion="polite" style={[typography.print, { color: colors.onDesk, marginVertical: spacing.xl }]}>
          {loadFailed ? "Couldn't open today's page. Your saved page hasn't changed." : "Opening today's page…"}
        </Text>
        {loadFailed ? <PillButton label="Try again" onPress={() => { setLoadFailed(false); setAttempt((n) => n + 1); }} /> : null}
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      {/* padding on both platforms: the page shrinks above the keyboard, so everything can be scrolled into view while typing. */}
      <KeyboardAvoidingView pointerEvents={sealing ? 'none' : 'auto'} style={{ flex: 1 }} behavior="padding">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[pageContent, { gap: spacing.xl }, Platform.OS === 'ios' ? { paddingTop: spacing.xl } : null]}
        >
          {/* The date is at the top of the page itself, as a diary writes it, so the title just says whose page this is. */}
          <PageHeader title="Today's page" accent={colors.gilt} />

          {/* Today's page, live: you write on it. */}
          <View style={{ alignItems: 'center', gap: spacing.lg }}>
            <ScrapObject
              entry={previewEntry}
              photoUri={previewUri}
              width={pageW}
              raster={false}
              voicePlayer={voicePlayer}
              voiceCompact={keyboardUp && !!voiceDraft}
              editor={
                loaded
                  ? {
                      value: text,
                      onChangeText: onWords,
                      placeholder: 'What would you like to remember?',
                      focusWhen: arrived && !mode && !isEdit && !voiceDraft,
                      onFocus: closeSheets,
                      accessibilityLabel: "Today's page",
                    }
                  : undefined
              }
            />
            {mentions.length ? (
              <PressableScale onPress={() => setFriendSheet(true)} accessibilityRole="button" accessibilityLabel={`${mentionLine(mentions)}. Change`}>
                <View style={[styles.row, { gap: spacing.xs, alignItems: 'center' }]}>
                  <Ionicons name="people" size={18} color={colors.giltBright} />
                  <Text style={[typography.print, { color: colors.giltBright }]}>{mentionLine(mentions)}</Text>
                  {notify.length ? <Ionicons name="paper-plane" size={15} color={colors.giltBright} /> : null}
                </View>
              </PressableScale>
            ) : null}
            {sealing ? <ReturnStamp until={comesBack} /> : (
              <Text style={[typography.caption, { color: colors.onDeskMuted, textAlign: 'center', alignSelf: 'stretch' }]}>
              {writingOut ? 'Writing out what you said…'
                : notify.length
                ? `Goes to ${mentions.filter((m) => notify.includes(m.id)).map((m) => m.name).join(', ')} when sealed`
                : canSave ? `Comes back on ${comesBack}` : 'Only you will read this, a year from now'}
            </Text>
            )}
          </View>
        </ScrollView>

        {/* Photo choices, in a sheet just above the buttons. */}
        {photoSheet ? (
          <Animated.View
            entering={sheetIn(reduceMotion)}
            exiting={sheetOut(reduceMotion)}
            style={{ marginHorizontal: spacing.gutter, marginBottom: spacing.sm, backgroundColor: colors.panel, borderRadius: 6, padding: spacing.md, gap: spacing.md, boxShadow: theme.shadow(undefined, 1) }}
          >
            <Text style={[typography.label, { color: colors.ink }]}>{previewUri ? 'Another photo?' : 'Tuck a photo into the page'}</Text>
            <View style={[styles.row, { gap: spacing.md }]}>
              <PillButton label="Library" icon="images-outline" grow onPress={() => pick('library')} />
              <PillButton label="Camera" icon="camera-outline" grow onPress={() => pick('camera')} />
            </View>
            {previewUri ? <PillButton label="Take the photo out" icon="close" onPress={removePhoto} /> : null}
          </Animated.View>
        ) : null}
        {suggestions.length && typing && !friendSheet ? (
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
        {/* The page's buttons at the foot, where a thumb reaches them; they ride up with the keyboard. The voice strip
            only shows while recording (Done); listening is the cassette on the page, re-recording and removing are in More. */}
        <VoiceStrip rec={rec} value={null} player={voicePlayer} onRemove={() => setAskRemoveVoice(true)} accent={colors.giltBright} dictation={speaking} />
        <ActionBar withNavBar={false} actions={actions} />
      </KeyboardAvoidingView>

      {saveFailed ? (
        <ConfirmSheet visible title="Couldn’t save this page" message="Your draft is still open. Try saving again before you leave."
          cancelLabel="Edit" confirmLabel="Try again" confirmIcon="refresh"
          onCancel={() => setSaveFailed(false)} onConfirm={() => { setSaveFailed(false); void save(); }} />
      ) : null}
      {voiceText.sheet}
      <ConfirmSheet
        visible={askRemoveVoice}
        title="Take the tape out?"
        message={`Only the voice note goes; your words${previewUri ? ' and photo stay' : ' stay'}.${existingEntry?.voicePath ? " It's gone for good once you tap Update." : ''}`}
        confirmLabel="Remove audio"
        confirmIcon="mic-off-outline"
        onConfirm={() => {
          setAskRemoveVoice(false);
          if (voicePlayer?.playing) voicePlayer.toggle();
          changeVoice(null);
        }}
        onCancel={() => setAskRemoveVoice(false)}
      />
      <ConfirmSheet
        visible={askRemovePhoto}
        title="Take the photo out?"
        message={`Only the photo goes; your words stay.${existingEntry?.photoPath ? " It's gone for good once you tap Update." : ''}`}
        confirmLabel="Remove photo"
        confirmIcon="image-outline"
        onConfirm={() => {
          setAskRemovePhoto(false);
          removePhoto();
        }}
        onCancel={() => setAskRemovePhoto(false)}
      />
      {existingEntry ? (
        <ConfirmSheet
          visible={askDelete}
          title="Tear out today's page?"
          message={`Today's page${existingEntry.photoPath ? ', photo and all,' : existingEntry.voicePath ? ', voice and all,' : ''} is gone for good, here and in your backup.`}
          confirmLabel="Delete page"
          confirmIcon="trash-outline"
          onConfirm={() => {
            setAskDelete(false);
            rejectHaptic();
            setShredding(existingEntry);
          }}
          onCancel={() => setAskDelete(false)}
        />
      ) : null}
      <ScanReview {...scanReview} />
      {shredding ? (
        <ShredAway
          entry={shredding}
          onDone={() => {
            entriesRepository
              .remove(shredding.id)
              .then(() => router.back())
              .catch((error: unknown) => {
                setShredding(null);
                Alert.alert("Couldn't delete", error instanceof Error ? error.message : String(error));
              });
          }}
          onCancel={() => setShredding(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row' } });
