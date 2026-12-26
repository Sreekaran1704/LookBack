import { ProblemLine } from '../components/ProblemLine';
import { tellFriendsAboutMe } from '../data/social/postman';
import { useLocalSearchParams } from 'expo-router';
import { router } from '../lib/router';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardRoom } from '../components/KeyboardRoom';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { stepIn, stepOut } from '../components/transitions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressableScale } from '../components/PressableScale';
import { tellProblem } from '../components/Notice';
import { TimeSheet, Wheel } from '../components/TimeSheet';
import { MONTH_DAYS, MONTHS } from '../lib/birthday';
import { ActionBar, type BarAction } from '../components/Screen';
import { SlideSwitch } from '../components/Hardware';
import { PaperPicker } from '../components/Pickers';
import { applyChosenIcon } from '../device/appIcon';
import { PortraitBuddy, usePortraitFace, usePortraitHop } from '../components/PortraitBuddy';
import { PortraitChoices } from '../components/PortraitChoices';
import { FilmPortrait } from '../components/scrapbook/FilmPortrait';
import { Texture } from '../components/scrapbook/Texture';
import { OPENING } from '../lib/letterWords';
import { SHOW_DEV_TOOLS } from '../lib/flags';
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
/** How tall your portrait is on its step, as a share of the screen. */
const PORTRAIT_SHARE = 0.21;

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
  const { colors, spacing, typography, radii } = theme;
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const today = useToday();
  // `?at=reminder` opens one step (developer builds only), to look at it without answering the ones before.
  const { at } = useLocalSearchParams<{ at?: string }>();
  const [step, setStep] = useState(() => (SHOW_DEV_TOOLS ? Math.max(0, STEPS.findIndex((s) => s === at)) : 0));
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
  const skip = () => setStep((s) => Math.min(s + 1, steps.length - 1));
  const { width, height } = useWindowDimensions();
  const portraitH = Math.round(height * PORTRAIT_SHARE);
  const nav: StepNav = { back: step > 0 ? back : undefined, onScroll };

  const page = () => {
    switch (current) {
      case 'hello':
        // The envelope is the whole pitch: open one before you're asked for anything.
        return (
          <StepPage nav={nav} title="A year from now, this is yours to open" body="Write to yourself today. Your letter comes back on this date, next year."
            actions={[{ key: 'begin', icon: 'arrow-forward', label: 'Begin', primary: colors.primary, onPress: next }]}>
            <View style={{ alignItems: 'center', gap: spacing.lg }}>
              <Letter entry={sampleMemory(today)} today={today} width={width - spacing.gutter * 4} first={false} perch={false} label={false} samplePhoto={SAMPLE_PHOTO}
                onOpen={(id) => router.navigate({ pathname: '/memory/[id]', params: { id, sample: '1' } })} />
              <Text style={[typography.caption, { color: colors.onDeskMuted, textAlign: 'center', alignSelf: 'stretch' }]}>Tap it. This one has waited a year.</Text>
            </View>
          </StepPage>
        );
      case 'backup':
        return <BackupStep nav={nav} onNext={next} />;
      case 'name':
        return (
          <StepPage nav={nav} title="Who are you writing to?"
            actions={[{ key: 'name', icon: 'arrow-forward', label: who ? 'That’s me' : 'Skip', primary: who ? colors.primary : undefined, onPress: next }]}>
            {/* The first line of every letter, with your name in it. */}
            <View style={{ backgroundColor: colors.paper, borderRadius: radii.paper, padding: spacing.lg, gap: spacing.xs, boxShadow: theme.shadow(undefined, 1) }}>
              <Texture kind="paper" opacity={0.45} radius={radii.paper} />
              <View style={[styles.row, { gap: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: colors.ruleLine }]}>
                <Text style={[typography.handLarge, { color: colors.inkBlue }]}>Dear</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="your first name"
                  placeholderTextColor={withAlpha(colors.ink, 0.5)}
                  cursorColor={colors.inkBlue}
                  autoFocus
                  returnKeyType="next"
                  onSubmitEditing={next}
                  maxLength={24}
                  style={[typography.handLarge, { flex: 1, color: colors.inkBlue, padding: 0 }]}
                  accessibilityLabel="Your first name"
                />
              </View>
              <Text style={[typography.hand, { color: withAlpha(colors.ink, 0.8) }]}>{`${OPENING.line} `}</Text>
            </View>
          </StepPage>
        );
      case 'birthday':
        return (
          <StepPage nav={nav} title="When’s your birthday?" body="You can leave a letter waiting for it."
            actions={[
              { key: 'skip', icon: 'play-skip-forward-outline', label: 'Skip', accessibilityLabel: 'Skip the birthday', onPress: skip },
              { key: 'birthday', icon: 'arrow-forward', label: 'That’s it', primary: colors.primary, onPress: next },
            ]}>
            <StepCard>
              <View style={[styles.row, { justifyContent: 'center' }]}>
                <Wheel items={MONTHS} index={bMonth} width={(width - spacing.gutter * 4) / 2} label="Month" small onChange={(m) => {
                  setBMonth(m);
                  setBDay((d) => Math.min(d, MONTH_DAYS[m]! - 1));
                }} />
                <Wheel key={bMonth} items={Array.from({ length: MONTH_DAYS[bMonth]! }, (_, i) => String(i + 1))} index={bDay} width={(width - spacing.gutter * 4) / 3} label="Day" onChange={setBDay} />
              </View>
            </StepCard>
          </StepPage>
        );
      case 'portrait':
        return (
          <StepPage nav={nav} title="Put a face to it" body="Friends see it beside every letter you send."
            actions={[
              { key: 'surprise', icon: 'shuffle', label: 'Surprise', accessibilityLabel: 'Surprise me: a whole new character', onPress: () => setPortrait(randomPortrait()) },
              { key: 'portrait', icon: 'arrow-forward', label: 'This is me', primary: colors.primary, onPress: next },
            ]}>
            <Animated.View ref={filmRef} collapsable={false} style={{ alignSelf: 'center' }}>
              <FilmPortrait name={who} birthday={profile?.birthday ?? birthdayValue} portrait={portrait} size={portraitH} hole={colors.desk} face={face} frame={friendNumber} paintedArt />
            </Animated.View>
            <PortraitChoices value={portrait} onChange={setPortrait} />
          </StepPage>
        );
      case 'username':
        return <UsernameStep nav={nav} onNext={next} />;
      case 'paper':
        return <PaperStep nav={nav} onNext={next} />;
      case 'reminder':
        return <ReminderStep nav={nav} onNext={next} />;
      case 'done':
        return (
          <StepPage nav={{ onScroll }} title={who ? `Dear ${who},` : OPENING.hello} body="Your first letter is still blank."
            actions={[
              { key: 'look', icon: 'home-outline', label: 'Look around', onPress: () => void finish(false) },
              { key: 'write', icon: 'create-outline', label: 'Write it', accessibilityLabel: 'Write today’s letter', primary: colors.primary, onPress: () => void finish(true) },
            ]} />
        );
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <KeyboardRoom style={{ flex: 1 }}>
        {/* How far along: a row of small diamonds, filled as you go. */}
        <View style={[styles.row, { justifyContent: 'center', gap: spacing.md, paddingTop: insets.top + spacing.lg }]} accessibilityLabel={`Step ${step + 1} of ${steps.length}`}>
          {steps.map((s, i) => (
            <View key={s} style={{ width: spacing.sm, height: spacing.sm, transform: [{ rotate: '45deg' }], borderWidth: 1, borderColor: colors.gilt, backgroundColor: i <= step ? colors.gilt : 'transparent' }} />
          ))}
        </View>
        <View style={{ flex: 1 }}>
          <Animated.View key={current} entering={stepIn(reduceMotion)} exiting={stepOut(reduceMotion)} style={{ flex: 1 }}>{page()}</Animated.View>
          {current === 'portrait' ? <PortraitBuddy portrait={portrait} out={out} /> : null}
        </View>
      </KeyboardRoom>
    </View>
  );
}

interface StepNav { back?: () => void; onScroll: ComponentProps<typeof Animated.ScrollView>['onScroll'] }

/**
 * One page of the first run: the question, one line at most, what you answer with, and every button in the bar at the
 * foot, where the thumb is and always in the same order (Back · the way past it · the answer).
 */
function StepPage({ nav, title, body, actions, children }: { nav: StepNav; title: string; body?: string; actions: readonly BarAction[]; children?: ReactNode }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <>
      <Animated.ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" onScroll={nav.onScroll} scrollEventThrottle={16}
        contentContainerStyle={{ flexGrow: 1, justifyContent: children ? 'flex-start' : 'center', gap: spacing.xxl, paddingHorizontal: spacing.gutter, paddingTop: spacing.xxl, paddingBottom: spacing.xl }}>
        <View style={{ gap: spacing.sm }}>
          <Text accessibilityRole="header" style={[typography.title, { color: colors.giltBright }]}>{title}</Text>
          {body ? <Text style={[typography.print, { color: colors.onDeskMuted }]}>{body}</Text> : null}
        </View>
        {children}
      </Animated.ScrollView>
      <ActionBar withNavBar={false} actions={nav.back ? [{ key: 'back', icon: 'chevron-back', label: 'Back', onPress: nav.back }, ...actions] : actions} />
    </>
  );
}

/** What you answer with, on the same card everywhere. */
function StepCard({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ backgroundColor: theme.colors.panel, borderRadius: theme.radii.panel, padding: theme.spacing.lg, gap: theme.spacing.lg, boxShadow: theme.shadow(undefined, 1) }}>{children}</View>
  );
}

function PaperStep({ nav, onNext }: { nav: StepNav; onNext: () => void }) {
  const { colors } = useTheme();
  const { look, setLook } = useLook();
  return (
    <StepPage nav={nav} title="Choose your paper" body="Night is the same paper by lamplight."
      actions={[{ key: 'paper', icon: 'arrow-forward', label: 'This one', primary: colors.primary, onPress: onNext }]}>
      <StepCard>
        <PaperPicker value={look.paper} tone={look.tone} onChange={(paper) => { setLook({ ...look, paper }); void applyChosenIcon(paper); }} />
        <SlideSwitch<PaperTone> options={TONES} value={look.tone} onChange={(tone) => setLook({ ...look, tone })} />
      </StepCard>
    </StepPage>
  );
}

function ReminderStep({ nav, onNext }: { nav: StepNav; onNext: () => void }) {
  const { typography, colors } = useTheme();
  const { data: reminder = DEFAULT_REMINDER } = useReminderSettings();
  const [picking, setPicking] = useState(false);
  const time = formatTime(reminder.hour, reminder.minute);

  const turnOn = async () => {
    // Said no: go on all the same, and say where to change it.
    if (await requestPermission()) {
      await settingsRepository.setReminder({ enabled: true });
      successHaptic();
    } else tellProblem('notificationsOff');
    onNext();
  };

  return (
    <StepPage nav={nav} title="When should an old letter knock?" body="Only on days one comes back."
      actions={[
        { key: 'skip', icon: 'notifications-off-outline', label: 'Don’t', accessibilityLabel: 'Don’t tell me', onPress: onNext },
        { key: 'on', icon: 'notifications-outline', label: 'Tell me', accessibilityLabel: `Tell me at ${time}`, primary: colors.primary, onPress: () => void turnOn() },
      ]}>
      <PressableScale onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel={`${time}. Change the time`}>
        <StepCard>
          <Text style={[typography.title, { color: colors.cardInk, textAlign: 'center' }]}>{time}</Text>
          <Text style={[typography.caption, { color: colors.cardMuted, textAlign: 'center' }]}>Change the time</Text>
        </StepCard>
      </PressableScale>
      <TimeSheet visible={picking} hour={reminder.hour} minute={reminder.minute} onClose={() => setPicking(false)}
        onSet={(hour, minute) => {
          setPicking(false);
          void settingsRepository.setReminder({ hour, minute });
        }} />
    </StepPage>
  );
}

/** Your username, for good: typed, checked as you type (free / taken), saved. Already have one: it's shown, not asked. */
function UsernameStep({ nav, onNext }: { nav: StepNav; onNext: () => void }) {
  const { colors } = useTheme();
  const { name: mine, looking } = useAccountUsername();
  const [typed, setTyped] = useState<string | null>(null);
  const value = typed ?? '';
  const check = useUsernameCheck(value);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const free = check.kind === 'free' || check.kind === 'mine';
  const save = async () => {
    if (mine) return onNext();
    if (!free || busy) return;
    setBusy(true);
    setProblem('');
    try {
      const result = await claimUsername(value);
      if (result === 'ok' || result === 'set') {
        if (result === 'ok') successHaptic();
        onNext();
      } else setProblem(result === 'taken' ? 'Someone took it a moment ago. Try another.' : 'That one can’t be used.');
    } catch {
      setProblem('You’re offline. It’s still free to try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <StepPage nav={nav} title={mine ? `You’re @${mine}` : 'What should friends type to find you?'} body={mine ? 'Friends find you by typing it.' : 'It’s yours for good, so pick one you’ll still like.'}
      actions={[
        ...(mine ? [] : [{ key: 'skip', icon: 'play-skip-forward-outline' as const, label: 'Later', accessibilityLabel: 'Pick a username later', onPress: onNext }]),
        { key: 'save', icon: 'checkmark', label: busy ? 'Saving' : mine ? 'Next' : 'Take it', primary: colors.primary, disabled: looking || !(free || mine), busy, onPress: () => void save() },
      ]}>
      {looking ? <ActivityIndicator color={colors.onDesk} /> : mine ? null
        : <UsernameField value={value} onChange={(t) => { setTyped(t); setProblem(''); }} state={check} autoFocus onSubmit={() => void save()} label="Your username" />}
      {problem ? <ProblemLine>{problem}</ProblemLine> : null}
    </StepPage>
  );
}

function BackupStep({ nav, onNext }: { nav: StepNav; onNext: () => void }) {
  const { colors } = useTheme();
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [account, setAccount] = useState<AccountStatus | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    backupRepository.getStatus().then(setStatus, () => undefined);
    accountRepository.getStatus().then(setAccount, () => undefined);
  }, []);
  const run = async (name: 'google' | 'apple', task: () => Promise<boolean>) => {
    setBusy(true);
    try {
      if (await task()) {
        successHaptic();
        onNext();
      }
    } catch (error) {
      tellProblem(name, error);
    } finally {
      setBusy(false);
    }
  };
  const connect = () => run('google', async () => {
    if (!(await accountRepository.connect())) return false;
    await backupRepository.syncNow();
    return true;
  });
  if (status?.account) {
    return (
      <StepPage nav={nav} title="Your letters are backed up" body={`In the Google Drive of\n${status.account}`}
        actions={[{ key: 'on', icon: 'arrow-forward', label: 'Next', primary: colors.primary, onPress: onNext }]} />
    );
  }
  return (
    <StepPage nav={nav} title="Lose the phone, keep the letters" body="A private copy goes to your own Google Drive. If you’ve been here before, it brings everything back."
      actions={[
        { key: 'skip', icon: 'play-skip-forward-outline', label: 'Not now', disabled: busy, onPress: onNext },
        ...(status?.available ? [{ key: 'google', icon: 'logo-google' as const, label: busy ? 'Connecting' : 'Back up', accessibilityLabel: 'Back up with Google', primary: colors.primary, disabled: busy, onPress: () => void connect() }] : []),
      ]}>
      {/* iPhone: Sign in with Apple sits beside Google (App Store rule 4.8). It makes you findable to friends; Drive can be
          added later in You. */}
      {account?.appleAvailable ? <AppleSignInButton onPress={() => void run('apple', async () => !!(await accountRepository.connectApple()))} disabled={busy} /> : null}
    </StepPage>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
