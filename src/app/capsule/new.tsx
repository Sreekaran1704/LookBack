import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Modal } from '../../components/AppColumn';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition, SlideOutDown, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { PillButton } from '../../components/Buttons';
import { CapsuleEnvelope } from '../../components/CapsuleLetters';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { PressableScale } from '../../components/PressableScale';
import { ActionBar, PageHeader, usePageContentStyle } from '../../components/Screen';
import { useStatusPill } from '../../components/StatusPill';
import { EASE_IN, EASE_OUT, sheetIn } from '../../components/transitions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VoiceStrip, useVoiceRecording, type VoiceDraft } from '../../components/VoiceRecorder';
import { Confetti } from '../../components/scrapbook/Confetti';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { Texture } from '../../components/scrapbook/Texture';
import { capsulesRepository, settingsRepository } from '../../data';
import { useProfile, useToday } from '../../hooks/useData';
import { readBirthday } from '../../lib/birthday';
import { useScanPage } from '../../hooks/useScanPage';
import { ScanReview } from '../../components/ScanReview';
import { addScannedWords } from '../../lib/scanText';
import { useVoicePlayback } from '../../hooks/useVoicePlayback';
import { capsuleDate, daysUntil, opensOnPresets } from '../../lib/capsule';
import { addDays, atLocalTime, parseLocalDate, toLocalDate, type LocalDate } from '../../lib/dates';
import { selectHaptic, successHaptic } from '../../lib/haptics';
import { useTheme } from '../../theme';
import { withAlpha } from '../../theme/yearColors';
import { overOurApp } from '../../device/away';

type Choice = 'year' | 'five' | 'birthday' | 'date';
const CHOICES: readonly { key: Choice; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'year', label: 'In a year', icon: 'repeat-outline' },
  { key: 'five', label: 'In 5 years', icon: 'hourglass-outline' },
  { key: 'birthday', label: 'My birthday', icon: 'gift-outline' },
  { key: 'date', label: 'Pick a day', icon: 'calendar-outline' },
];
/** Ruled lines on the letter, and how many the empty letter shows. */
const RULE_GAP = 34;
const MIN_LINES = 6;

/**
 * Writing to your future self, on a real letter: "Dear me in 2027," at the top, your words in handwriting on ruled
 * paper (a photo tucked into the corner, a voice note clipped on), and your name and today's date at the foot. Seal
 * brings up a sheet from the foot: four big cards for when it opens, the countdown, and the wax. Sealing plays out: the letter slips down into the envelope,
 * the wax seal is pressed on and hearts fly; then it's back to where you were.
 */
export default function NewCapsuleScreen() {
  const theme = useTheme();
  const { colors, spacing, typography, motion, radii, sizes } = theme;
  const insets = useSafeAreaInsets();
  const today = useToday();
  const tomorrow = addDays(today, 1);
  const { width } = useWindowDimensions();
  const content = usePageContentStyle({ thumbBar: true });
  const reduce = useReducedMotion();
  const navigation = useNavigation();
  const status = useStatusPill();
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [voice, setVoice] = useState<VoiceDraft | null>(null);
  // "In a year" is picked to begin with (the app's own rhythm), so Seal is ready as soon as there's something written.
  const [choice, setChoice] = useState<Choice | null>('year');
  // Until a day is chosen in the Seal sheet the letter is to "future me", with no date shown (the user's ask).
  const [picked, setPicked] = useState(false);
  // "My birthday" uses the birthday you already gave the app (month and day, from first run or your portrait); only
  // without one does it ask, and what you pick is saved to your profile.
  const { data: profile } = useProfile();
  const savedBirthday = readBirthday(profile?.birthday);
  const birthdayDate = savedBirthday ? (`2000-${savedBirthday}` as LocalDate) : null;
  const [opensOn, setOpensOn] = useState<LocalDate | null>(() => opensOnPresets(today)[0]!.date);
  const [picker, setPicker] = useState<'birthday' | 'date' | null>(null);
  const [pickerDate, setPickerDate] = useState<LocalDate | null>(null);
  const [photoActions, showPhotoActions] = useState(false);
  const { scan, scanning, review: scanReview } = useScanPage({
    onKeep: ({ photo: uri, words }) => {
      if (uri) setPhoto(uri);
      if (words) setText((now) => addScannedWords(now, words));
    },
  });
  const [asking, setAsking] = useState<'seal' | 'voice' | null>(null);
  const [saving, setSaving] = useState(false);
  const [sealed, setSealed] = useState(false);
  const savingNow = useRef(false);
  const voicePlayer = useVoicePlayback(voice?.uri ?? null);
  const rec = useVoiceRecording(setVoice);
  // Seal opens the "when" sheet as soon as there's something to keep; the sheet's own button needs a day too.
  const hasWords = !!(text.trim() || photo || voice) && !rec.recording && !saving;
  const canSeal = !!opensOn && opensOn >= tomorrow && !!(text.trim() || photo || voice) && !rec.recording && !saving;
  const palette = theme.year(parseLocalDate(opensOn ?? addDays(today, 365)).year);
  const openYear = opensOn ? parseLocalDate(opensOn).year : parseLocalDate(today).year + 1;
  const days = opensOn ? daysUntil({ opensOn }, today) : null;
  const letterW = width - spacing.gutter * 2;

  useEffect(() => {
    if (!sealed || !opensOn) return;
    const back = () => {
      if (!navigation.isFocused()) return;
      status.show(`Sealed until ${capsuleDate(opensOn)}`);
      router.back();
    };
    const timer = setTimeout(back, reduce ? 900 : motion.celebrationMs + 1400);
    return () => clearTimeout(timer);
  }, [sealed, opensOn, reduce, motion.celebrationMs, navigation, status]);

  function choose(next: Choice) {
    selectHaptic();
    Keyboard.dismiss();
    if (next === 'year' || next === 'five') {
      setPicker(null);
      setChoice(next);
      setPicked(true);
      setOpensOn(opensOnPresets(today)[next === 'year' ? 0 : 1]!.date);
      return;
    }
    if (next === 'birthday' && birthdayDate) {
      chooseDate('birthday', birthdayDate);
      return;
    }
    setPickerDate(next === 'date' && choice === 'date' ? opensOn : null);
    setPicker(next);
  }

  function chooseDate(kind: 'birthday' | 'date', date: LocalDate) {
    setPicker(null);
    setChoice(kind);
    setPicked(true);
    if (kind === 'birthday' && !savedBirthday)
      settingsRepository.setProfile({ birthday: date.slice(5) }).catch(() => status.show('Couldn’t save your birthday. Try again.'));
    // A birthday is the next one to come (this year's if it hasn't passed yet).
    setOpensOn(kind === 'birthday' ? (opensOnPresets(today, date).at(2)?.date ?? date) : date);
  }

  async function save() {
    if (!canSeal || !opensOn || savingNow.current) return;
    savingNow.current = true;
    setAsking(null);
    setSaving(true);
    showPhotoActions(false);
    Keyboard.dismiss();
    try {
      await capsulesRepository.create({ opensOn, text, photoUri: photo, voice });
      successHaptic();
      if (navigation.isFocused()) setSealed(true);
    } catch (error) {
      savingNow.current = false;
      setSaving(false);
      Alert.alert('Your letter could not be sealed', error instanceof Error ? error.message : String(error));
    }
  }

  async function pickPhoto(camera: boolean) {
    try {
      if (camera && !(await overOurApp(() => ImagePicker.requestCameraPermissionsAsync())).granted) {
        Alert.alert('Camera is off', 'Allow camera access in Settings to take a photo.');
        return;
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
      const result = await overOurApp(() => (camera ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options)));
      if (!result.canceled && result.assets[0]) {
        setPhoto(result.assets[0].uri);
        showPhotoActions(false);
      }
    } catch (error) {
      Alert.alert('Your photo could not be added', error instanceof Error ? error.message : String(error));
    }
  }

  const lines = Math.max(MIN_LINES, Math.ceil((text.split('\n').length + text.length / 26) + 1));

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={content}>
          <PageHeader
            title={sealed ? 'Sealed' : 'Dear future me'}
            subtitle={sealed && opensOn ? `It opens on ${capsuleDate(opensOn)}.` : picked && opensOn ? `Opens ${capsuleDate(opensOn)}` : undefined}
            accent={colors.gilt}
            buddy={false}
          />

          {sealed && opensOn ? (
            <Animated.View entering={reduce ? FadeIn : ZoomIn.springify().damping(13)} style={{ alignItems: 'center', gap: spacing.lg, paddingTop: spacing.xl }}>
              <View style={{ position: 'absolute', top: '40%', left: '50%' }}>
                {reduce ? null : <Confetti colors={[colors.wax, palette.primary, palette.secondary, colors.gilt]} burstKey={1} />}
              </View>
              <CapsuleEnvelope stamping width={letterW * 0.72} />
              <Animated.Text entering={FadeInDown.delay(500).duration(400)} style={[typography.headline, { color: colors.onDesk, textAlign: 'center', alignSelf: 'stretch' }]}>
                {days === 1 ? 'See you tomorrow ' : `See you in ${days} days `}
              </Animated.Text>
              <Animated.Text entering={FadeInDown.delay(700).duration(400)} style={[typography.caption, { color: colors.onDeskMuted, textAlign: 'center', alignSelf: 'stretch' }]}>
                {'Not even you can open it early.'}
              </Animated.Text>
            </Animated.View>
          ) : (
            <>
              {/* The letter itself. */}
              <Animated.View entering={reduce ? undefined : FadeInDown.duration(motion.sheetInMs).easing(EASE_OUT)} exiting={reduce ? FadeOut : SlideOutDown.duration(420).easing(EASE_IN)}
                style={{ borderRadius: radii.paper, backgroundColor: colors.paperWhite, paddingLeft: spacing.xl + spacing.sm, paddingRight: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.lg, boxShadow: theme.shadow(undefined, 2), transform: [{ rotate: '-0.6deg' }] }}>
                <Texture kind="paper" opacity={0.5} radius={radii.paper} />
                <View pointerEvents="none" style={{ position: 'absolute', left: spacing.lg, top: 0, bottom: 0, width: 1, backgroundColor: colors.marginLine }} />
                {photo ? (
                  <Animated.View entering={ZoomIn.springify().damping(14)} style={[styles.tuck, { right: -spacing.sm, top: -spacing.lg, padding: spacing.xs, paddingBottom: spacing.md, backgroundColor: colors.paperWhite, boxShadow: theme.shadow(undefined, 2) }]}>
                    <Image source={{ uri: photo }} contentFit="cover" style={{ width: sizes.buddy, height: sizes.buddy }} />
                  </Animated.View>
                ) : null}
                <Text style={[typography.hand, { color: colors.sepia, marginBottom: spacing.xs, paddingRight: photo ? sizes.buddy : 0 }]}>{picked ? `Dear me in ${openYear},` : 'Dear future me,'}</Text>
                <View>
                  {/* Ruled lines under the words. */}
                  <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                    {Array.from({ length: lines }, (_, i) => (
                      <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: (i + 1) * RULE_GAP - 4, height: StyleSheet.hairlineWidth, backgroundColor: colors.ruleLine }} />
                    ))}
                  </View>
                  <TextInput
                    value={text}
                    onChangeText={setText}
                    multiline
                    autoFocus
                    placeholder="What do you hope has changed? What should you never forget?"
                    placeholderTextColor={withAlpha(colors.inkBlue, 0.62)}
                    accessibilityLabel="Your letter to your future self"
                    textAlignVertical="top"
                    style={[typography.body, { color: colors.inkBlue, lineHeight: RULE_GAP, minHeight: lines * RULE_GAP, padding: 0 }]}
                  />
                </View>
                {voice ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.sm }}>
                    <Ionicons name="mic" size={sizes.iconSmall} color={colors.sepia} />
                    <Text style={[typography.handSmall, { color: colors.sepia }]}>{'and a voice note, clipped on'}</Text>
                  </View>
                ) : null}
                <Text style={[typography.hand, { color: colors.inkBlue, textAlign: 'right', alignSelf: 'stretch', marginTop: spacing.md }]}>{`— me, ${capsuleDate(today)} `}</Text>
              </Animated.View>

            </>
          )}
        </ScrollView>

        {photoActions && !sealed ? (
          <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOut.duration(140)} style={{ flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm }}>
            <PillButton label="Library" icon="images-outline" grow onPress={() => void pickPhoto(false)} />
            <PillButton label="Camera" icon="camera-outline" grow onPress={() => void pickPhoto(true)} />
            {photo ? <PillButton label="Remove" icon="close" grow onPress={() => { setPhoto(null); showPhotoActions(false); }} /> : null}
          </Animated.View>
        ) : null}
        {sealed ? null : <VoiceStrip rec={rec} value={rec.recording ? null : voice} player={voicePlayer}
          onRemove={() => setAsking('voice')} accent={colors.giltBright} />}
        {sealed ? null : (
          <ActionBar withNavBar={false} actions={[
            { key: 'close', label: 'Close', icon: 'close', disabled: saving, onPress: () => router.back() },
            { key: 'photo', label: 'Photo', icon: 'image-outline', active: photoActions, disabled: saving, onPress: () => showPhotoActions(!photoActions) },
            // Scan a page you wrote by hand: the scan is tucked in as the photo, its words are typed onto the letter.
            { key: 'scan', label: 'Scan', icon: 'scan-outline', active: scanning, disabled: saving || scanning || rec.recording,
              accessibilityLabel: 'Scan a handwritten page', onPress: () => { showPhotoActions(false); void scan(); } },
            { key: 'voice', label: rec.recording ? 'Stop' : 'Voice', icon: rec.recording ? 'stop' : 'mic-outline', disabled: saving || !!voice,
              accessibilityLabel: rec.recording ? 'Stop recording' : 'Record a voice note', onPress: () => void (rec.recording ? rec.stop() : rec.start()) },
            { key: 'seal', label: 'Seal', icon: 'lock-closed-outline', primary: colors.primary, disabled: !hasWords, onPress: () => { Keyboard.dismiss(); setAsking('seal'); } },
          ]} />
        )}
      </KeyboardAvoidingView>
      {/* Seal: first, when should it open? A sheet rises from the foot with the four choices, the countdown and the wax. */}
      <Modal visible={asking === 'seal'} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setAsking(null)}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.55) }]}>
          <Pressable accessibilityLabel="Keep writing" onPress={() => setAsking(null)} style={StyleSheet.absoluteFill} />
          <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end', padding: spacing.gutter, paddingBottom: insets.bottom + spacing.md }}>
            <Animated.View entering={sheetIn(reduce)} style={{ borderRadius: radii.card * 1.5, backgroundColor: colors.panel, padding: spacing.lg, gap: spacing.md, overflow: 'hidden', boxShadow: theme.shadow(undefined, 3) }}>
              <Texture kind="paper" opacity={0.45} radius={radii.card * 1.5} />
              <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: withAlpha(colors.ink, 0.18) }} />
              <View>
                <Text style={[typography.heading, { color: colors.ink }]}>{`When should it open? `}</Text>
                <Text style={[typography.small, { color: colors.inkMuted }]}>{'Once sealed, it stays shut until then.'}</Text>
              </View>
              <View style={{ gap: spacing.md }}>
                
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  {CHOICES.map((c) => {
                    const on = choice === c.key;
                    const sub = on && opensOn ? capsuleDate(opensOn)
                      : c.key === 'year' ? capsuleDate(opensOnPresets(today)[0]!.date)
                      : c.key === 'five' ? capsuleDate(opensOnPresets(today)[1]!.date)
                      : c.key === 'birthday' ? (birthdayDate ? capsuleDate(opensOnPresets(today, birthdayDate).at(2)?.date ?? birthdayDate) : 'tell me when') : 'any day ahead';
                    return (
                      <PressableScale key={c.key} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${c.label}, ${sub}`}
                        disabled={saving} onPress={() => choose(c.key)} style={{ flexGrow: 1, flexBasis: '40%' }}>
                        <Animated.View layout={reduce ? undefined : LinearTransition.duration(220)} style={{
                          minHeight: sizes.rowHeight * 1.6, borderRadius: radii.card, padding: spacing.md, gap: spacing.xs, overflow: 'hidden',
                          backgroundColor: on ? colors.wax : colors.paper, boxShadow: theme.shadow(on ? colors.wax : undefined, on ? 2 : 1),
                        }}>
                          {on ? null : <Texture kind="paper" opacity={0.4} radius={radii.card} />}
                          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Ionicons name={on ? (c.icon.replace('-outline', '') as keyof typeof Ionicons.glyphMap) : c.icon} size={sizes.icon} color={on ? colors.paperWhite : colors.sepia} />
                            <View style={{ flex: 1 }} />
                            {on ? <Animated.View entering={ZoomIn.springify().damping(12)}><Ionicons name="checkmark-circle" size={sizes.icon} color={colors.paperWhite} /></Animated.View> : null}
                          </View>
                          <Text numberOfLines={1} style={[typography.label, { color: on ? colors.paperWhite : colors.ink }]}>{c.label}</Text>
                          <Text numberOfLines={1} style={[typography.small, { color: on ? withAlpha(colors.paperWhite, 0.85) : colors.inkMuted }]}>{sub}</Text>
                        </Animated.View>
                      </PressableScale>
                    );
                  })}
                </View>
                {picker ? (
                  <Animated.View entering={FadeInDown.duration(220)} style={{ gap: spacing.sm }}>
                    {Platform.OS === 'ios' ? (
                      <Text style={[typography.caption, { color: colors.ink }]}>{picker === 'birthday' ? 'When is your birthday?' : 'Which day should it open?'}</Text>
                    ) : null}
                    <DateTimePicker
                      mode="date"
                      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                      minimumDate={picker === 'date' ? atLocalTime(tomorrow) : undefined}
                      value={atLocalTime(pickerDate && (picker === 'birthday' || pickerDate >= tomorrow) ? pickerDate : tomorrow)}
                      onValueChange={(_, value) => {
                        const date = toLocalDate(value);
                        if (Platform.OS === 'ios') setPickerDate(date);
                        else chooseDate(picker, date);
                      }}
                      onDismiss={() => setPicker(null)}
                    />
                    {Platform.OS === 'ios' ? <PillButton label="Done" tone="dark" onPress={() => chooseDate(picker, pickerDate ?? tomorrow)} /> : null}
                  </Animated.View>
                ) : null}
                {/* The countdown, once a day is picked. */}
                {days !== null ? (
                  <Animated.View key={opensOn} entering={reduce ? FadeIn : FadeInDown.duration(320).easing(EASE_OUT)}
                    style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, paddingHorizontal: spacing.xs }}>
                    <Text style={[typography.headline, { color: colors.wax }]}>{days.toLocaleString()}</Text>
                    <Text style={[typography.caption, { color: colors.inkMuted, flex: 1 }]}>{days === 1 ? 'day until it opens' : 'days until it opens'}</Text>
                  </Animated.View>
                ) : (
                  <Text style={[typography.caption, { color: colors.inkMuted }]}>Pick a day, then seal it.</Text>
                )}
              </View>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <PillButton label="Keep writing" grow onPress={() => setAsking(null)} />
                {/* The one strong button: deep ink with light lettering, the strongest contrast on the paper sheet (the blue
                    highlight sank into a blue paper). */}
                <PressableScale accessibilityRole="button" accessibilityLabel="Seal it" disabled={!canSeal} onPress={() => void save()} style={{ flex: 1 }}>
                  <View style={{ flex: 1, minHeight: sizes.pillHeight, borderRadius: radii.pill, backgroundColor: colors.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, boxShadow: theme.shadow(undefined, 2) }}>
                    <Ionicons name="lock-closed" size={sizes.iconSmall + 2} color={colors.paperWhite} />
                    <Text style={[typography.label, { color: colors.paperWhite, fontSize: 20 }]}>{'Seal it '}</Text>
                  </View>
                </PressableScale>
              </View>
            </Animated.View>
          </View>
        </View>
      </Modal>
      <ConfirmSheet visible={asking === 'voice'} title="Take the tape out?" confirmLabel="Remove audio" confirmIcon="mic-off-outline"
        message="The rest of your letter stays here." onConfirm={() => { setVoice(null); setAsking(null); }} onCancel={() => setAsking(null)} />
      <ScanReview {...scanReview} />
    </View>
  );
}

const styles = StyleSheet.create({
  tuck: { position: 'absolute', zIndex: 2, transform: [{ rotate: '6deg' }] },
});
