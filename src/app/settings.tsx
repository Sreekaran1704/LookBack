import { tryWindow } from '../hooks/useWindowSky';
import { CLEAR, type Season, type Weather } from '../lib/windowLight';
import { askForPlace, forgetPlace, useWindowPlace } from '../hooks/useWindowPlace';
import { tell, tellProblem } from '../components/Notice';
import Constants from 'expo-constants';
import { router } from '../lib/router';
import { memo, useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { DiaryDock } from '../components/DiaryDock';
import { ListGroup, ListRow } from '../components/ListParts';
import { BackupCard } from '../components/BackupCard';
import { BlockedRow } from '../components/Blocked';
import { ModelFeatureRow } from '../components/ModelFeatureRow';
import { ReminderGroup } from '../components/SettingsCards';
import { VOICE_TEXT_MESSAGE, VOICE_TEXT_TITLE } from '../components/VoiceTextOffer';
import { useAccount } from '../hooks/useAccount';
import { voiceWords } from '../ml/voiceWords';
import { setLeftHanded, useLeftHanded } from '../hooks/useHand';
import { PageHeader, usePageContentStyle } from '../components/Screen';
import { useStatusPill } from '../components/StatusPill';
import { PaperBackground } from '../components/scrapbook/PaperBackground';
import { nextLoveFirst } from '../dev/loveFirst';
import { nextTrouble } from '../dev/trouble';
import { nextLater } from '../dev/laterDemo';
import { pretendScan } from '../dev/scanDemo';
import { ScanReview } from '../components/ScanReview';
import { nextWrite, pageToTear } from '../dev/writeDemo';
import { ShredAway } from '../components/scrapbook/ShredAway';
import type { Entry } from '../data';
import { clearSampleEntries, seedSampleEntries } from '../dev/seed';
import { clearSampleFriend, SAMPLE_FRIEND_ID, seedSampleFriend } from '../dev/seedFriend';
import { rehearsePush } from '../../modules/lookback-notify';
import { useToday } from '../hooks/useData';
import { parseLocalDate, toLocalDate } from '../lib/dates';
import { tryCharms } from '../hooks/useCharms';
import { CharmPreview } from '../components/KeepsakeReveal';
import { SHOW_DEV_TOOLS } from '../lib/flags';
import { settingsRepository } from '../data';
import { sendTestNotification } from '../notifications/scheduler';
import { useLook, useTheme, type PaperTone } from '../theme';
import { overOurApp } from '../device/away';

/**
 * Everything you set, by the moment that sends someone here: a reminder came at the wrong time (daily) → the page is too bright (any evening) → are my letters safe, or a new phone → writing is
 * awkward (your voice, your hand) → a taste to change → something is wrong. Your letters' safety comes before all of it, but only while they could be lost.
 * Space parts the groups; no labels, since every row says what it is. Words only: the places that have a picture are on You.
 */
function SettingsScreen() {
  const theme = useTheme();
  const pageContent = usePageContentStyle({ thumbBar: true });
  const me = useAccount();
  const palette = theme.year(parseLocalDate(useToday()).year);

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={pageContent}>
        <PageHeader title="Settings" accent={palette.secondary} />

        {me.words?.risk ? <BackupCard me={me} /> : null}
        <ReminderGroup />
        <NightGroup />
        <AccountGroup value={me.words?.value} />
        <WritingGroup />
        <TasteGroup />
        <HelpGroup />
        <Imprint />
        {SHOW_DEV_TOOLS ? <DeveloperGroup /> : null}

      </Animated.ScrollView>
      <DiaryDock actions={[{ key: 'back', label: 'Back', icon: 'chevron-back', onPress: () => router.back() }]} />
    </View>
  );
}

const PRIVACY_URL = 'https://sreekaran1704.github.io/LookBack/privacy/';
/** Where to reach the developer (App Store rule 1.2 wants it in apps where people talk to each other). */
const CONTACT_URL = 'https://github.com/Sreekaran1704/LookBack/issues';

/** Google's page for its animated Noto emoji, with their licence (CC BY 4.0). */
const NOTO_EMOJI_URL = 'https://googlefonts.github.io/noto-emoji-animation/';
/** Whose reports the window's weather comes from (CC BY 4.0). */
const OPEN_METEO_URL = 'https://open-meteo.com/';
const visit = (url: string) => void overOurApp(() => Linking.openURL(url)).catch(() => undefined);

/** Day or night, under the name people look for. The same choice stands in Look, where the letter shows it. */
function NightGroup() {
  const { look, setLook } = useLook();
  // The knob slides at once; the look itself follows a moment later (ThemeProvider).
  const [tone, setTone] = useState<PaperTone | null>(null);
  return (
    <ListGroup plain>
      <ListRow label="Night mode" hint="your paper by lamplight" toggle={{ checked: (tone ?? look.tone) === 'dark', busy: false, disabled: false,
        onChange: (on) => { const next = on ? 'dark' : 'light'; setTone(next); setLook({ ...look, tone: next }); } }} />
    </ListGroup>
  );
}

/** What helps when writing is awkward: say it instead, or bring the buttons to your other hand. */
function WritingGroup() {
  const left = useLeftHanded();
  return (
    <ListGroup plain>
      <ModelFeatureRow feature={voiceWords} label="Turn voice into text" onTitle={VOICE_TEXT_TITLE} onMessage={VOICE_TEXT_MESSAGE}
        offTitle="Stop writing out your voice?" offMessage="The words already written stay. The voice reader is removed, freeing 510 MB." />
      <ListRow label="Left-handed" hint="puts the round buttons on the left" toggle={{ checked: left, busy: false, disabled: false, onChange: setLeftHanded }} />
    </ListGroup>
  );
}

/** What it looks and sounds like around your letters: nice to have, nothing depends on it. */
function TasteGroup() {
  const [sound, setSound] = useState<boolean | null>(null);
  useEffect(() => {
    const load = () => void settingsRepository.getLaunchSound().then(setSound, () => undefined);
    load();
    return settingsRepository.subscribe(load);
  }, []);
  return (
    <ListGroup plain>
      <SkyRow />
      <ListRow label="Launch sound" hint="a click as Lettersplus opens"
        toggle={{ checked: !!sound, busy: false, disabled: sound === null, onChange: (next) => void settingsRepository.setLaunchSound(next) }} />
    </ListGroup>
  );
}

function AccountGroup({ value }: { value?: string }) {
  return (
    <ListGroup plain>
      <ListRow label="Backup and sign-in" value={value} onPress={() => router.push('/account')} />
      <BlockedRow />
    </ListGroup>
  );
}

function HelpGroup() {
  return (
    <ListGroup plain>
      <ListRow label="Report a problem" onPress={() => visit(CONTACT_URL)} />
      <ListRow label="Read the first page again" onPress={() => router.push('/welcome')} />
    </ListGroup>
  );
}

/** The last thing in a printed book: which edition this is, what it keeps to itself, and who else had a hand in it (both licences, CC BY 4.0, ask to be named). */
function Imprint() {
  const { colors, spacing, typography } = useTheme();
  const quiet = [typography.small, { color: colors.onDeskMuted }];
  return (
    <View>
      <Text style={[...quiet, { paddingVertical: spacing.sm }]}>Lettersplus {Constants.expoConfig?.version ?? ''}</Text>
      {([['', 'Privacy policy', PRIVACY_URL], ['Weather by', 'Open-Meteo', OPEN_METEO_URL], ['Emoji by', 'Google Noto', NOTO_EMOJI_URL]] as const).map(([what, who, url]) => (
        <Pressable key={who} accessibilityRole="link" accessibilityLabel={`${what} ${who}`.trim()} onPress={() => visit(url)} style={{ paddingVertical: spacing.sm }}>
          <Text style={quiet}>{what ? `${what} ` : ''}<Text style={{ textDecorationLine: 'underline' }}>{who}</Text></Text>
        </Pressable>
      ))}
    </View>
  );
}

function DeveloperGroup() {
  const [scanAt, setScanAt] = useState<number | null>(null);
  const [tearing, setTearing] = useState<Entry | null>(null);
  const [preview, setPreview] = useState(false);
  const statusPill = useStatusPill();
  return (
    <>
    {preview && <CharmPreview onDone={() => setPreview(false)} />}
    <ListGroup title="Developer">
      <ListRow icon="add-circle-outline" label="Seed sample memories"
        onPress={async () => {
          try {
            const added = await seedSampleEntries();
            await seedSampleFriend();
            statusPill.show(`Added ${added} sample memories and Sam`);
          } catch (e) {
            statusPill.show(`Couldn't seed: ${e instanceof Error ? e.message : String(e)}`);
          }
        }} />
      <ListRow icon="remove-circle-outline" label="Clear sample memories"
        onPress={async () => {
          try {
            const removed = await clearSampleEntries();
            const people = await clearSampleFriend();
            statusPill.show(`Removed ${removed} sample memories and ${people} sample friend`);
          } catch (e) {
            statusPill.show(`Couldn't clear: ${e instanceof Error ? e.message : String(e)}`);
          }
        }} />
      <ListRow icon="create-outline" label="Write: next pretend letter" onPress={() => statusPill.show(nextWrite())} />
      <ListRow icon="scan-outline" label="Scan: every moment" onPress={() => setScanAt(0)} />
      <ScanReview state={scanAt === null ? null : pretendScan(scanAt)} onKeep={() => setScanAt(scanAt! < 3 ? scanAt! + 1 : null)} onCancel={() => setScanAt(scanAt! < 3 ? scanAt! + 1 : null)} />
      <ListRow icon="cut-outline" label="Tearing: a pretend page" onPress={() => setTearing(pageToTear(false))} />
      <ListRow icon="cut-outline" label="Tearing: a pretend voice page" onPress={() => setTearing(pageToTear(true))} />
      {tearing ? <ShredAway entry={tearing} onDone={() => setTearing(null)} onCancel={() => setTearing(null)} /> : null}
      <ListRow icon="time-outline" label="Later: next pretend letters" onPress={() => statusPill.show(nextLater())} />
      <ListRow icon="warning-outline" label="Settings: next trouble" onPress={() => statusPill.show(nextTrouble())} />
      <ListRow icon="megaphone-outline" label="Show What's new next start" onPress={async () => { await settingsRepository.setWhatsNewSeen('0.0.0'); statusPill.show("What's new shows the next time Lettersplus starts"); }} />
      <ListRow icon="sparkles-outline" label="Preview all charms" onPress={() => setPreview(true)} />
      <ListRow icon="gift-outline" label="Show the charm pop-up" onPress={async () => (await import('../dev/charmMoment')).playCharmMoment(toLocalDate(new Date()))} />
      <ListRow icon="color-wand-outline" label="Try charms in their places" onPress={() => statusPill.show(tryCharms())} />
      <ListRow icon="analytics-outline" label="Smart reminders: show state"
        onPress={async () => tell({ title: 'Smart reminders', message: await (await import('../dev/smartReminders')).smartReminderState() })} />
      <ListRow icon="chatbubbles-outline" label="Chatter: next pretend state"
        onPress={async () => { statusPill.show((await import('../dev/chatterDemo')).nextChatter()); }} />
      <ListRow icon="chatbubble-outline" label="Sam sends messages"
        onPress={async () => { (await import('../dev/notifyDemo')).samSendsMessages(); statusPill.show('Sam is writing…'); }} />
      {([['text', 'a message'], ['ask', 'Love letters'], ['stuck', 'the app stuck']] as const).map(([what, label]) => (
        <ListRow key={what} icon="moon-outline" label={`Closed app: ${label}`}
          onPress={() => { rehearsePush(12, what, SAMPLE_FRIEND_ID); statusPill.show('Lettersplus closes itself now. Rings in about 12 seconds.'); }} />
      ))}
      <ListRow icon="radio-outline" label="Push: this phone"
        onPress={async () => { const a = await import('../data/social/alerts'); tell({ title: 'Push', message: `Address: ${a.pushAddressState()}\n\nLast alert: ${a.lastAlertState()}` }); }} />
      <ListRow icon="mail-outline" label="Sam gives a memory"
        onPress={async () => { (await import('../dev/notifyDemo')).samGivesMemory(); statusPill.show('Sam is giving you a memory…'); }} />
      <ListRow icon="heart-half-outline" label="Love letters: next first time" onPress={() => statusPill.show(nextLoveFirst())} />
      <ListRow icon="heart-circle-outline" label="Play the Love letters opening" hint="Only the look of this phone changes, and back"
        onPress={async () => { await (await import('../dev/coupleDemo')).playLoveOpening(); }} />
      <ListRow icon="heart-outline" label="Sam asks for Love letters"
        onPress={async () => { (await import('../dev/coupleDemo')).samCouple('ask'); statusPill.show('Sam is asking… see Chatter'); }} />
      <ListRow icon="heart-dislike-outline" label="Sam takes the invitation back"
        onPress={async () => { (await import('../dev/coupleDemo')).samCouple('cancel'); statusPill.show('Sam is taking it back…'); }} />
      <ListRow icon="heart" label="Sam says yes (after you ask Sam)"
        onPress={async () => { (await import('../dev/coupleDemo')).samCouple('yes'); statusPill.show('Sam is answering…'); }} />
      <ListRow icon="mail-open-outline" label="Sam's page of today arrives"
        onPress={async () => { const kind = await (await import('../dev/coupleDemo')).samPageToday(); statusPill.show(`Sam’s page is here (${kind})`); }} />
      <ListRow icon="heart-circle-outline" label="Sam misses you"
        onPress={async () => { (await import('../dev/coupleDemo')).samCouple('miss'); statusPill.show('Sam is missing you…'); }} />
      <ListRow icon="heart-dislike-outline" label="Sam breaks up"
        onPress={async () => { (await import('../dev/coupleDemo')).samCouple('end'); statusPill.show('Sam is ending it…'); }} />
      <ListRow icon="return-up-back-outline" label="Sam comes back"
        onPress={async () => { (await import('../dev/coupleDemo')).samCouple('back'); statusPill.show('Sam is coming back…'); }} />
      <ListRow icon="play-forward-outline" label="Skip couple waits (3 / 7 days)"
        onPress={async () => { await (await import('../dev/coupleDemo')).skipCoupleWait(); statusPill.show('Waits skipped'); }} />
      <ListRow icon="person-remove-outline" label="Sam removes you"
        onPress={async () => { await (await import('../dev/coupleDemo')).samRemovesYou(); statusPill.show('Sam removed you'); }} />
      <ListRow icon="ban-outline" label="Skip block wait (7 days)"
        onPress={async () => { await (await import('../dev/coupleDemo')).skipBlockWait(); statusPill.show('Block wait skipped'); }} />
      {([['some', 'some letters'], ['full', 'every day'], ['one', 'one letter']] as const).map(([kind, label]) => (
        <ListRow key={kind} icon="book-outline" label={`Your year: ${label}`} onPress={() => router.push(`/review/2025?pretend=${kind}`)} />
      ))}
      <ListRow icon="partly-sunny-outline" label="Window: an hour later"
        onPress={() => tryWindow((now) => ({ ...now, minutes: (now.minutes + 60) % (24 * 60) }))} />
      <ListRow icon="rainy-outline" label="Window: next weather"
        onPress={() => tryWindow((now) => {
          const next = (WEATHERS.findIndex(([, w]) => w === now.weather) + 1) % WEATHERS.length;
          const [name, weather] = WEATHERS[next] ?? ['The real weather', null];
          statusPill.show(name);
          return { ...now, weather };
        })} />
      <ListRow icon="leaf-outline" label="Window: next season"
        onPress={() => tryWindow((now) => {
          const season = SEASONS[(SEASONS.indexOf(now.season) + 1) % SEASONS.length] ?? null;
          statusPill.show(season ?? 'The real season');
          return { ...now, season };
        })} />
      <ListRow icon="download-outline" label="Show a download"
        onPress={async () => (await import('../dev/notifyDemo')).downloadDemo()} />
      <ListRow icon="notifications-outline" label="Send test notification"
        onPress={async () => {
          const ok = await sendTestNotification();
          if (ok) statusPill.show('Test notification in 3 seconds');
          else tellProblem('notificationsOff');
        }} />
    </ListGroup>
    </>
  );
}


// Memoised, ignoring props (it was a bar page; it now opens from You): the page slider re-renders every page when the route changes, and the first time the bar
// opens a page the router hands it a new route object, which rebuilt the whole page once (Settings: 90 ms, the stutter at
// the end of the first swipe to it). The page reads everything it needs through hooks, so its props never matter.
export default memo(SettingsScreen, () => true);

/** The case's window over the person's own place, or over their time zone's city. */
function SkyRow() {
  const place = useWindowPlace();
  const [asking, setAsking] = useState(false);
  const turn = async (on: boolean) => {
    if (!on) { forgetPlace(); return; }
    setAsking(true);
    const answer = await askForPlace().catch(() => 'lost' as const);
    setAsking(false);
    if (answer === 'blocked') tellProblem('placeOff');
    if (answer === 'lost') tellProblem('placeLost');
  };
  return <ListRow label="Sky from where I am" sub="Out of Flashback’s window. Uses your rough location."
    toggle={{ checked: !!place || asking, busy: asking, disabled: asking, onChange: (on) => void turn(on) }} />;
}

const SEASONS: (Season | null)[] = [null, 'spring', 'summer', 'autumn', 'winter'];
const WEATHERS: [string, Weather | null][] = [
  ['The real weather', null],
  ['Clear', CLEAR], ['Windy', { ...CLEAR, cloud: 0.25, wind: 1 }], ['Rain', { ...CLEAR, cloud: 1, rain: 1, wind: 0.35 }],
  ['Snow', { ...CLEAR, cloud: 1, snow: 0.7, wind: 0.2 }], ['Snowstorm', { ...CLEAR, cloud: 1, snow: 1, wind: 1 }],
];
