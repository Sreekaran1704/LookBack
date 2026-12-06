import * as ImagePicker from 'expo-image-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { revealKeepsake } from '../components/KeepsakeReveal';
import { MentionSheet, MentionSuggest } from '../components/MentionSheet';
import { PressableScale } from '../components/PressableScale';
import { giveMemory } from '../data/social/postman';
import { usePeople } from '../hooks/useSharing';
import { completeMention, finishedMentions, mentionLine, mentionSuggestions, toggleMention, typingMention, type Mention } from '../lib/mentions';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { PillButton } from '../components/Buttons';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { ActionBar, PageHeader, usePageContentStyle, type BarAction } from '../components/Screen';
import { useStatusPill } from '../components/StatusPill';
import { Buddy } from '../components/scrapbook/Buddy';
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

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
/** The page is what you write on, so it is drawn big. */
const PAGE_RATIO = 0.92;
/** The wax seal: its size, and how big it starts before it is pressed down. */
const SEAL_SIZE = 92;
const SEAL_FROM = 1.8;
const SEAL_DELAY_MS = 260;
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

  const [loaded, setLoaded] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<PhotoChange>({ kind: 'keep' });
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [photoSheet, setPhotoSheet] = useState(mode === 'photo');
  // Friends mentioned on the page, and the ones to send it to when it's sealed.
  const [friendSheet, setFriendSheet] = useState(false);
  const [mentions, setMentions] = useState<Mention[]>([]);
  const [notify, setNotify] = useState<string[]>([]);
  const friends = usePeople().filter((p) => p.friends);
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
  const [saving, setSaving] = useState(false);
  const [sealing, setSealing] = useState(false);
  /** Taking the voice note off asks first (only the voice goes; the words and photo stay). */
  const [askRemoveVoice, setAskRemoveVoice] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [shredding, setShredding] = useState<Entry | null>(null);
  const [voice, setVoice] = useState<VoiceChange>({ kind: 'keep' });
  const [voiceDraft, setVoiceDraft] = useState<VoiceDraft | null>(null);
  const voicePlayer = useVoicePlayback(voiceDraft?.uri ?? null);
  const rec = useVoiceRecording((draft) => changeVoice(draft));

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
    }).catch(() => { if (active) Alert.alert("Couldn't open today's page"); });
    return () => { active = false; };
  }, [today]);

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
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Camera is off', 'Allow camera access in Settings to take a photo.');
        return;
      }
    }
    const result =
      source === 'camera' ? await ImagePicker.launchCameraAsync(PICKER_OPTIONS) : await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;
    setPhoto({ kind: 'set', sourceUri: asset.uri });
    setPreviewUri(asset.uri);
    setPhotoSheet(false);
  }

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
    if (!canSave || rec.recording || saveInProgress.current) return;
    saveInProgress.current = true;
    setSaving(true);
    try {
      const saved = await entriesRepository.saveForDate({ localDate: today, text, photo, voice, id: entryId, mentions });
      wrotePage.current = true;
      void clearEntryDraft(today).catch(() => undefined);
      Keyboard.dismiss();
      successHaptic();
      // A new page earns this month's keepsake a piece: show it arriving once the writing page has gone.
      const earned = existingEntry === null;
      const reveal = () => earned && setTimeout(() => revealKeepsake(today), REVEAL_DELAY_MS);
      // Friends you chose to send it to get it in your chat with them (straight to their phone, or sealed in the mailbox).
      const sendTo = mentions.filter((m) => notify.includes(m.id));
      for (const m of sendTo) void giveMemory(saved.id, m.id).catch(() => undefined);
      // A diary page isn't locked (you can read and edit it straight away): it's saved, and comes back next year. Only
      // letters to future you are sealed.
      const message = sendTo.length ? `Saved · sent to ${sendTo.map((m) => m.name).join(', ')}` : `Saved · back on ${comesBack}`;
      const finish = () => {
        statusPill.show(message);
        setSaving(false);
        allowClose();
        router.back();
        reveal();
      };
      if (reduceMotion) finish();
      else {
        setSealing(true);
        dismissTimer.current = setTimeout(finish, 620);
      }
    } catch (error) {
      saveInProgress.current = false;
      setSaving(false);
      Alert.alert("Couldn't save", error instanceof Error ? error.message : String(error));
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

  const actions: BarAction[] = [
    { key: 'close', icon: 'close', label: 'Close', onPress: () => router.back() },
    {
      key: 'photo',
      icon: 'image-outline',
      label: 'Photo',
      tint: colors.giltBright,
      active: photoSheet,
      onPress: () => {
        setFriendSheet(false);
        setPhotoSheet((open) => !open);
      },
    },
    {
      key: 'with',
      icon: 'people-outline',
      label: 'With',
      tint: colors.giltBright,
      active: friendSheet || mentions.length > 0,
      accessibilityLabel: 'Mention friends who were with you',
      onPress: () => {
        setPhotoSheet(false);
        setFriendSheet((open) => !open);
      },
    },
    // Voice starts a recording (and stops it). Once there is a tape, the strip above has Listen / Re-record / Remove.
    ...(voiceDraft && !rec.recording
      ? []
      : [
          {
            key: 'voice',
            icon: rec.recording ? ('stop' as const) : ('mic-outline' as const),
            label: rec.recording ? 'Stop' : 'Voice',
            tint: colors.giltBright,
            active: rec.recording,
            accessibilityLabel: rec.recording ? 'Stop recording' : 'Record a voice note',
            onPress: () => {
              setPhotoSheet(false);
              setFriendSheet(false);
              void (rec.recording ? rec.stop() : rec.start());
            },
          },
        ]),
    ...(existingEntry ? [{ key: 'delete', icon: 'trash-outline' as const, label: 'Delete', accessibilityLabel: "Delete today's page", onPress: () => setAskDelete(true) }] : []),
    { key: 'save', icon: 'checkmark', label: isEdit ? 'Update' : 'Seal', primary: colors.primary, disabled: !canSave || rec.recording, onPress: save },
  ];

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
              editor={
                loaded
                  ? {
                      value: text,
                      onChangeText: onWords,
                      placeholder: 'What is weighing on you today?',
                      autoFocus: !mode && !isEdit && !voiceDraft,
                      onFocus: () => {
                        setPhotoSheet(false);
                        setFriendSheet(false);
                      },
                      accessibilityLabel: "Today's page",
                    }
                  : undefined
              }
            />
            {sealing ? <SealPress until={comesBack} /> : null}
            {mentions.length ? (
              <PressableScale onPress={() => setFriendSheet(true)} accessibilityRole="button" accessibilityLabel={`${mentionLine(mentions)}. Change`}>
                <View style={[styles.row, { gap: spacing.xs, alignItems: 'center' }]}>
                  <Ionicons name="people" size={18} color={colors.giltBright} />
                  <Text style={[typography.print, { color: colors.giltBright }]}>{mentionLine(mentions)}</Text>
                  {notify.length ? <Ionicons name="paper-plane" size={15} color={colors.giltBright} /> : null}
                </View>
              </PressableScale>
            ) : null}
            <Text style={[typography.caption, { color: colors.onDeskMuted, textAlign: 'center', alignSelf: 'stretch' }]}>
              {notify.length
                ? `${mentions.filter((m) => notify.includes(m.id)).map((m) => m.name).join(', ')} will get it in your chat when you seal it.`
                : canSave ? `Seal it, and it comes back to you on ${comesBack}.` : 'Write it as it is. No one reads this but you, a year from now.'}
            </Text>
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
        {/* The page's buttons at the foot, where a thumb reaches them; they ride up with the keyboard. */}
        <VoiceStrip rec={rec} value={rec.recording ? null : voiceDraft} player={voicePlayer} onRemove={() => setAskRemoveVoice(true)} accent={colors.giltBright} />
        <ActionBar withNavBar={false} actions={actions} />
      </KeyboardAvoidingView>

      <ConfirmSheet
        visible={askRemoveVoice}
        title="Take the tape out?"
        message={`Only the voice note goes; your words${previewUri ? ' and photo stay' : ' stay'}.${existingEntry?.voicePath ? " It's gone for good once you tap Update." : ''}`}
        confirmLabel="Take it out"
        confirmIcon="mic-off-outline"
        onConfirm={() => {
          setAskRemoveVoice(false);
          if (voicePlayer?.playing) voicePlayer.toggle();
          changeVoice(null);
        }}
        onCancel={() => setAskRemoveVoice(false)}
      />
      {existingEntry ? (
        <ConfirmSheet
          visible={askDelete}
          title="Tear out today's page?"
          message={`Today's page${existingEntry.photoPath ? ', photo and all,' : existingEntry.voicePath ? ', voice and all,' : ''} leaves this phone now, and your Drive backup at the next backup. There's no getting it back.`}
          confirmLabel="Tear it out"
          confirmIcon="trash-outline"
          onConfirm={() => {
            setAskDelete(false);
            rejectHaptic();
            setShredding(existingEntry);
          }}
          onCancel={() => setAskDelete(false)}
        />
      ) : null}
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

/** Press the stamp onto the original sheet, keeping the writing in place. */
function SealPress({ until }: { until: string }) {
  const theme = useTheme();
  const { colors, typography } = theme;
  const seal = useSharedValue(0);
  useEffect(() => {
    seal.set(withDelay(70, withTiming(1, { duration: SEAL_DELAY_MS })));
  }, [seal]);
  const style = useAnimatedStyle(() => ({
    opacity: seal.get(),
    transform: [{ scale: SEAL_FROM - (SEAL_FROM - 1) * seal.get() }, { rotate: '-12deg' }],
  }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', right: 4, bottom: 0, alignItems: 'flex-end', gap: 8 }}>
      <Animated.View style={[{ width: SEAL_SIZE, height: SEAL_SIZE, borderRadius: SEAL_SIZE / 2, backgroundColor: colors.wax, alignItems: 'center', justifyContent: 'center', boxShadow: theme.shadow(colors.wax) }, style]}>
        <Buddy size={SEAL_SIZE * 0.78} entrance={false} />
      </Animated.View>
      <Text style={[typography.caption, { color: colors.onDesk }]}>Back on {until}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row' } });
