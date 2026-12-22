import { tellFriendsAboutMe } from '../data/social/postman';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { stepIn, stepOut } from '../components/transitions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PillButton } from '../components/Buttons';
import { TimeSheet, Wheel } from '../components/TimeSheet';
import { MONTH_DAYS, MONTHS } from '../lib/birthday';
import { ActionBar, type BarAction } from '../components/Screen';
import { SlideSwitch } from '../components/Hardware';
import { PaperPicker } from '../components/Pickers';
import { applyChosenIcon } from '../device/appIcon';
import { PortraitBuddy, usePortraitFace, usePortraitHop } from '../components/PortraitBuddy';
import { PortraitChoices } from '../components/PortraitChoices';
import { Buddy } from '../components/scrapbook/Buddy';
import { FilmPortrait } from '../components/scrapbook/FilmPortrait';
import { PaperBackground } from '../components/scrapbook/PaperBackground';
import { accountRepository, backupRepository, DEFAULT_REMINDER, settingsRepository, type AccountStatus, type BackupStatus } from '../data';
import { AppleSignInButton } from '../components/AppleSignIn';
import { UsernameField, useAccountUsername, useUsernameCheck } from '../components/UsernameField';
import { claimUsername } from '../data/social/usernames';
import { useProfile, useReminderSettings, useToday } from '../hooks/useData';
import { useFriendNumber } from '../hooks/useSharing';
import { parseLocalDate } from '../lib/dates';
import { encodePortrait, portraitFor, randomPortrait, type Portrait } from '../lib/portrait';
import { successHaptic } from '../lib/haptics';
import { requestPermission } from '../notifications/scheduler';
import { useLook, useTheme, withAlpha, type PaperTone } from '../theme';

import { Letter } from '../components/scrapbook/MemoryLetters';
import { SAMPLE_PHOTO, sampleMemory } from '../lib/sampleMemory';

// Google comes before your name and portrait: connecting brings back what a reinstall lost (your pages, name and
// portrait from Drive), so the next steps open already filled in.
// Your username comes after your portrait (so whoever finds you sees it), and only once you're signed in to sharing.
const STEPS = ['hello', 'backup', 'name', 'birthday', 'portrait', 'username', 'paper', 'reminder', 'done'] as const;
/** How tall your portrait is on the first run's portrait step. */
const PORTRAIT_H = 170;

const TONES = [
  { value: 'light', label: 'Day', icon: 'sunny-outline' },
  { value: 'dark', label: 'Night', icon: 'moon-outline' },
] as const;

function formatTime(hour: number, minute: number): string {
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/**
 * First run (and "Read the first page again" in Settings): the diary's first pages, one at a time, under its stamp:
 * what the diary is for, whether to keep a copy in Google Drive (and bring back an earlier one), whose it is (your
 * name and portrait), its paper and day or lamplight (the whole app changes as you pick), and when letters from the
 * past should arrive. Each answer is saved
 * as soon as it's given, so leaving halfway keeps what was chosen.
 */
export default function WelcomeScreen() {
  const theme = useTheme();
  const { colors, spacing, typography, sizes } = theme;
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const today = useToday();
  const palette = theme.year(parseLocalDate(today).year);
  const [step, setStep] = useState(0);
  // Signed in to sharing (on the backup step, or before): only then is there a username to pick.
  const [findable, setFindable] = useState(false);
  useEffect(() => {
    const load = () => void accountRepository.getStatus().then((a) => setFindable(a.findable), () => undefined);
    load();
    return accountRepository.subscribe(load);
  }, []);
  const steps = findable ? STEPS : STEPS.filter((s) => s !== 'username');
  const current = steps[step] ?? 'hello';
  const { data: profile } = useProfile();
  const friendNumber = useFriendNumber();
  const [name, setName] = useState('');
  const [seenName, setSeenName] = useState<string | undefined>(undefined);
  if (profile?.name !== undefined && profile.name !== seenName) {
    setSeenName(profile.name);
    if (profile.name) setName(profile.name);
  }

  // Your birthday (month and day only, for the stamp): wheels start on the saved one, or today.
  const [bMonth, setBMonth] = useState(() => (profile?.birthday ? Number(profile.birthday.slice(0, 2)) : parseLocalDate(today).month) - 1);
  const [bDay, setBDay] = useState(() => (profile?.birthday ? Number(profile.birthday.slice(3)) : parseLocalDate(today).day) - 1);
  const birthdayValue = `${String(bMonth + 1).padStart(2, '0')}-${String(bDay + 1).padStart(2, '0')}`;

  // Your portrait while you make it; until the first change, the saved one (or the one your name would give you).
  const [portraitEdits, setPortrait] = useState<Portrait | null>(null);
  const portrait = portraitEdits ?? portraitFor(profile?.portrait, name.trim());
  // Scroll the choices and the little you hops out of the film to the bottom right, pulling faces as you change things.
  const { filmRef, onScroll, out, reset: resetHop } = usePortraitHop();
  const { face } = usePortraitFace(portrait);
  useEffect(() => {
    resetHop();
    // Each step starts at its top, with the film.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  const next = () => {
    if (current === 'name') settingsRepository.setProfile({ name: name.trim() }).catch(() => undefined);
    if (current === 'birthday') settingsRepository.setProfile({ birthday: birthdayValue }).catch(() => undefined);
    if (current === 'portrait') settingsRepository.setProfile({ portrait: encodePortrait(portrait) }).then(tellFriendsAboutMe, () => undefined);
    setStep((s) => Math.min(s + 1, steps.length - 1));
  };
  const back = () => (step === 0 ? router.back() : setStep((s) => s - 1));
  const finish = async (write: boolean) => {
    await settingsRepository.setOnboarded(true);
    if (write) router.replace('/entry');
    else router.back();
  };

  const who = name.trim();
  const [showSample, setShowSample] = useState(false);
  const { width } = useWindowDimensions();
  const example = sampleMemory(today);
  // The step's main button lives in the bar, so it is always on screen (never under the keyboard or below the fold).
  const onward: BarAction | null =
    current === 'hello'
      ? { key: 'begin', icon: 'arrow-forward', label: 'Begin', primary: colors.primary, onPress: next }
      : current === 'name'
        ? { key: 'name', icon: 'arrow-forward', label: who ? `${who}'s diary` : 'Skip', primary: who ? colors.primary : undefined, onPress: next }
        : current === 'birthday'
          ? { key: 'birthday', icon: 'arrow-forward', label: "That's it", primary: colors.primary, onPress: next }
        : current === 'portrait'
          ? { key: 'portrait', icon: 'arrow-forward', label: 'This is me', primary: colors.primary, onPress: next }
          : current === 'paper'
            ? { key: 'paper', icon: 'arrow-forward', label: 'This one', primary: colors.primary, onPress: next }
            : null;
  const barActions: BarAction[] = [
    ...(step > 0 && current !== 'done' ? [{ key: 'back', icon: 'chevron-back' as const, label: 'Back', onPress: back }] : []),
    ...(current === 'username' ? [{ key: 'skip', icon: 'play-skip-forward-outline' as const, label: 'Later', accessibilityLabel: 'Pick a username later', onPress: () => setStep((s) => s + 1) }] : []),
    ...(current === 'birthday' ? [{ key: 'skip', icon: 'play-skip-forward-outline' as const, label: 'Skip', accessibilityLabel: 'Skip the birthday', onPress: () => setStep((s) => s + 1) }] : []),
    ...(current === 'portrait' ? [{ key: 'surprise', icon: 'shuffle' as const, label: 'Surprise', accessibilityLabel: 'Surprise me: a whole new portrait', onPress: () => setPortrait(randomPortrait()) }] : []),
    ...(onward ? [onward] : []),
  ];
  const entering = stepIn(reduceMotion);
  const exiting = stepOut(reduceMotion);

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={[styles.top, { paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.gutter, gap: spacing.md }]}>
          <View style={{ width: sizes.circleButton }} />
          {/* Progress: a row of small gilt diamonds, filled as you go. */}
          <View style={[styles.row, { flex: 1, justifyContent: 'center', gap: spacing.md }]} accessibilityLabel={`Step ${step + 1} of ${steps.length}`}>
            {steps.map((s, i) => (
              <View key={s} style={{ width: 9, height: 9, transform: [{ rotate: '45deg' }], borderWidth: 1, borderColor: colors.gilt, backgroundColor: i <= step ? colors.gilt : 'transparent' }} />
            ))}
          </View>
          <View style={{ width: sizes.circleButton }} />
        </View>

        <View style={{ flex: 1 }}>
        <Animated.ScrollView keyboardShouldPersistTaps="handled" onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ flexGrow: 1, padding: spacing.gutter, paddingBottom: insets.bottom + spacing.xl }}>
          <Animated.View key={current} entering={entering} exiting={exiting} style={{ flex: 1, gap: spacing.xl }}>
            {current === 'portrait' ? null : (
              <View style={{ alignItems: 'center' }}>
                <Buddy size={current === 'hello' || current === 'done' ? sizes.buddy * 1.4 : sizes.buddy * 0.8} bump={step} />
              </View>
            )}

            {current === 'hello' ? (
              <Page
                title="This is your diary"
                body="Write or record a little each day. A year later, it comes back to you."
              >
                {showSample ? (
                  <View style={{ alignItems: 'center', gap: spacing.sm }}>
                    <Text style={[typography.label, { color: colors.onDesk }]}>Sample memory · Moving day</Text>
                    <Letter entry={example} today={today} width={Math.min(width * 0.72, 320)} first={false} perch={false} label={false} samplePhoto={SAMPLE_PHOTO}
                      onOpen={(id) => router.navigate({ pathname: '/memory/[id]', params: { id, sample: '1' } })} />
                  </View>
                ) : <PillButton label="See a sample letter" icon="mail-outline" large onPress={() => setShowSample(true)} />}
              </Page>
            ) : null}

            {current === 'name' ? (
              <Page title="Whose diary is this?" body="Your first name, for the cover.">
                <View style={{ backgroundColor: colors.paper, borderRadius: 3, padding: spacing.lg, boxShadow: theme.shadow(undefined, 1) }}>
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="your name"
                    placeholderTextColor={colors.inkMuted}
                    autoFocus
                    returnKeyType="next"
                    onSubmitEditing={next}
                    maxLength={24}
                    style={[typography.handLarge, { color: colors.inkBlue, textAlign: 'center' }]}
                    accessibilityLabel="Your name"
                  />
                </View>
              </Page>
            ) : null}

            {current === 'birthday' ? (
              <Page title="When's your birthday?" body="Just the month and day, for your stamp.">
                <View style={{ backgroundColor: colors.paper, borderRadius: 3, paddingVertical: spacing.md, boxShadow: theme.shadow(undefined, 1), flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                  <View pointerEvents="none" style={{ position: 'absolute', width: '84%', height: 52, borderRadius: 26, backgroundColor: withAlpha(colors.gilt, 0.16) }} />
                  <Wheel items={MONTHS} index={bMonth} width={100} label="Month" small onChange={(m) => {
                    setBMonth(m);
                    setBDay((d) => Math.min(d, MONTH_DAYS[m]! - 1));
                  }} />
                  <Wheel key={bMonth} items={Array.from({ length: MONTH_DAYS[bMonth]! }, (_, i) => String(i + 1))} index={bDay} width={88} label="Day" onChange={setBDay} />
                </View>
              </Page>
            ) : null}

            {current === 'portrait' ? (
              <Page title="And what do you look like?" body="Friends see it on the pages you send.">
                <Animated.View ref={filmRef} collapsable={false} style={{ alignSelf: 'center' }}>
                  <FilmPortrait name={who} birthday={profile?.birthday ?? birthdayValue} portrait={portrait} size={PORTRAIT_H} hole={colors.desk} face={face} frame={friendNumber} paintedArt />
                </Animated.View>
                <PortraitChoices value={portrait} onChange={setPortrait} />
              </Page>
            ) : null}

            {current === 'paper' ? <PaperStep onNext={next} accent={palette.primary} /> : null}
            {current === 'username' ? <UsernameStep onNext={next} /> : null}
            {current === 'reminder' ? <ReminderStep onNext={next} /> : null}
            {current === 'backup' ? <BackupStep onNext={next} /> : null}

            {current === 'done' ? (
              <Page title={who ? `Ready, ${who}` : 'Ready'} body="What's on your mind today?">
                <PillButton label="Write today's page" icon="create-outline" tone="dark" large onPress={() => finish(true)} />
                <PillButton label="Look around first" icon="home-outline" large onPress={() => finish(false)} />
              </Page>
            ) : null}
          </Animated.View>
        </Animated.ScrollView>
        {current === 'portrait' ? <PortraitBuddy portrait={portrait} out={out} /> : null}
        </View>
        {/* Back and the step's own way on, at the foot where a thumb reaches them, riding up with the keyboard. */}
        {barActions.length > 0 ? <ActionBar withNavBar={false} actions={barActions} /> : null}
      </KeyboardAvoidingView>
    </View>
  );
}

function Page({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={{ gap: spacing.lg }}>
      {/* The type styles pad the right for italic tips; the same on the left keeps centred lines truly centred. */}
      <Text style={[typography.title, { color: colors.giltBright, textAlign: 'center', paddingLeft: typography.title.paddingRight }]}>{title}</Text>
      <Text style={[typography.printItalic, { color: colors.onDeskMuted, textAlign: 'center', fontSize: 19, lineHeight: 27, paddingLeft: typography.printItalic.paddingRight }]}>{body}</Text>
      <View style={{ gap: spacing.md, marginTop: spacing.md }}>{children}</View>
    </View>
  );
}

function PaperStep({ onNext, accent }: { onNext: () => void; accent: string }) {
  const theme = useTheme();
  const { spacing, radii, colors } = theme;
  const { look, setLook } = useLook();
  return (
    <Page title="Choose your paper" body="Night is the same paper by lamplight.">
      <View style={{ backgroundColor: colors.panel, borderRadius: radii.panel, padding: spacing.lg, gap: spacing.lg, boxShadow: theme.shadow(undefined, 1) }}>
        <PaperPicker value={look.paper} tone={look.tone} onChange={(paper) => { setLook({ ...look, paper }); void applyChosenIcon(paper); }} />
        <SlideSwitch<PaperTone> options={TONES} value={look.tone} onChange={(tone) => setLook({ ...look, tone })} />
      </View>
    </Page>
  );
}

function ReminderStep({ onNext }: { onNext: () => void }) {
  const theme = useTheme();
  const { spacing, typography, colors, radii } = theme;
  const { data: reminder = DEFAULT_REMINDER } = useReminderSettings();
  const [picking, setPicking] = useState(false);
  const setTime = (d: Date) => settingsRepository.setReminder({ hour: d.getHours(), minute: d.getMinutes() });

  const turnOn = async () => {
    if (!(await requestPermission())) {
      Alert.alert('Notifications are off', 'You can turn them on later in your phone settings.');
      onNext();
      return;
    }
    await settingsRepository.setReminder({ enabled: true });
    successHaptic();
    onNext();
  };

  return (
    <Page title="Letters from the past" body="When an old page comes back, when should we tell you?">
      <View style={[styles.center, { backgroundColor: colors.panel, borderRadius: radii.panel, padding: spacing.lg, boxShadow: theme.shadow(undefined, 1) }]}>
        <PillButton label={formatTime(reminder.hour, reminder.minute)} icon="time-outline" onPress={() => setPicking(true)} accessibilityLabel="Change the time" />
        <Text style={[typography.small, { color: colors.inkMuted, marginTop: spacing.sm }]}>tap to change the time</Text>
      </View>
      <TimeSheet visible={picking} hour={reminder.hour} minute={reminder.minute} onClose={() => setPicking(false)}
        onSet={(hour, minute) => {
          setPicking(false);
          setTime(new Date(2000, 0, 1, hour, minute));
        }} />
      <PillButton label="Yes, send me letters" icon="mail-outline" tone="dark" large onPress={turnOn} />
      <PillButton label="Not now" large onPress={onNext} />
    </Page>
  );
}

/** Your username, for good: typed, checked as you type (free / taken), saved. Already have one: it's shown, not asked. */
function UsernameStep({ onNext }: { onNext: () => void }) {
  const { colors, typography } = useTheme();
  const { name: mine, looking } = useAccountUsername();
  const [typed, setTyped] = useState<string | null>(null);
  const value = typed ?? '';
  const check = useUsernameCheck(value);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const keepsMine = !!mine;
  const save = async () => {
    if (keepsMine) return onNext();
    if (!(check.kind === 'free' || check.kind === 'mine') || busy) return;
    setBusy(true);
    setProblem('');
    try {
      const result = await claimUsername(value);
      if (result === 'ok' || result === 'set') {
        if (result === 'ok') successHaptic();
        onNext();
      } else setProblem(result === 'taken' ? 'Someone just took that one. Try another.' : 'That one can’t be used.');
    } catch {
      setProblem('Couldn’t save it. Are you online?');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page title={keepsMine ? 'Your username' : 'Pick a username'} body={keepsMine ? 'Friends add you by typing it.' : 'Friends add you by typing it. It’s yours for good: it can’t be changed.'}>
      {looking ? (
        <ActivityIndicator color={colors.onDesk} />
      ) : keepsMine ? (
        <Text style={[typography.heading, { color: colors.onDesk, textAlign: 'center' }]}>{`@${mine} `}</Text>
      ) : (
        <UsernameField value={value} onChange={(t) => { setTyped(t); setProblem(''); }} state={check} autoFocus onSubmit={() => void save()} label="Your username" />
      )}
      {problem ? <Text style={[typography.small, { color: colors.warn, textAlign: 'center' }]}>{`${problem} `}</Text> : null}
      <PillButton label={busy ? 'Saving…' : keepsMine ? `Keep @${mine}` : 'Save'} icon="checkmark" tone="dark" large onPress={() => void save()}
        disabled={busy || looking || !(check.kind === 'free' || check.kind === 'mine' || keepsMine)} />
    </Page>
  );
}

function BackupStep({ onNext }: { onNext: () => void }) {
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [account, setAccount] = useState<AccountStatus | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    backupRepository.getStatus().then(setStatus, () => undefined);
    accountRepository.getStatus().then(setAccount, () => undefined);
  }, []);
  // iPhone: Sign in with Apple sits beside Google (App Store rule 4.8). It makes you findable to friends; Drive can be
  // added later on You → Google & backup.
  const connectApple = async () => {
    setBusy(true);
    try {
      if (await accountRepository.connectApple()) {
        successHaptic();
        onNext();
      }
    } catch (error) {
      Alert.alert("Couldn't sign in", error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  const connect = async () => {
    setBusy(true);
    try {
      if (await accountRepository.connect()) {
        await backupRepository.syncNow();
        successHaptic();
        onNext();
      }
    } catch (error) {
      Alert.alert("Couldn't connect", error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  if (status?.account) {
    return (
      <Page title="You’re backed up" body={status.account}>
        <PillButton label="Go on" icon="arrow-forward" tone="dark" large onPress={onNext} />
      </Page>
    );
  }
  return (
    <Page title="Back up your diary" body="Saved privately in your Google Drive. Used LookBack before? Your pages come back.">
      {status?.available ? <PillButton label={busy ? 'Connecting…' : 'Back up with Google'} icon="logo-google" tone="dark" large onPress={connect} disabled={busy} /> : null}
      {account?.appleAvailable ? <AppleSignInButton onPress={connectApple} disabled={busy} /> : null}
      <PillButton label="Maybe later" large onPress={onNext} />
    </Page>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  center: { alignItems: 'center' },
});
