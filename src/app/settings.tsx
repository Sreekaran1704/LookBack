import Constants from 'expo-constants';
import { router } from 'expo-router';
import { memo, useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { DiaryDock } from '../components/DiaryDock';
import { ListGroup, ListRow, Toggle } from '../components/ListParts';
import { setLeftHanded, useLeftHanded } from '../hooks/useHand';
import { PageHeader, usePageContentStyle } from '../components/Screen';
import { useStatusPill } from '../components/StatusPill';
import { PaperBackground } from '../components/scrapbook/PaperBackground';
import { cycleAppIcon } from '../device/appIcon';
import { clearSampleEntries, seedSampleEntries } from '../dev/seed';
import { clearSampleFriend, seedSampleFriend } from '../dev/seedFriend';
import { useToday } from '../hooks/useData';
import { parseLocalDate, toLocalDate } from '../lib/dates';
import { CharmPreview, revealKeepsake } from '../components/KeepsakeReveal';
import { SHOW_DEV_TOOLS } from '../lib/flags';
import { settingsRepository } from '../data';
import { sendTestNotification } from '../notifications/scheduler';
import { useTheme } from '../theme';
import { overOurApp } from '../device/away';

/**
 * Settings, the last page of the diary: grouped lists like the You page (About, Help, and the developer tools). The look, reminders, your name,
 * your Google account and backup are on the You page, each with its controls and a line of help inside it, so nothing floats loose.
 */
function SettingsScreen() {
  const theme = useTheme();
  const pageContent = usePageContentStyle({ thumbBar: true });
  const palette = theme.year(parseLocalDate(useToday()).year);

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={pageContent}>
        <PageHeader title="Settings" accent={palette.secondary} />

        <HandGroup />
        <AboutGroup />
        <HelpGroup />
        {SHOW_DEV_TOOLS ? <DeveloperGroup /> : null}

      </Animated.ScrollView>
      <DiaryDock actions={[{ key: 'back', label: 'Back', icon: 'chevron-back', onPress: () => router.back() }]} />
    </View>
  );
}

const PRIVACY_URL = 'https://sreekaran1704.github.io/LookBack/privacy/';
/** Where to reach the developer (App Store rule 1.2 wants it in apps where people talk to each other). */
const CONTACT_URL = 'https://github.com/Sreekaran1704/LookBack/issues';

/** How the phone is held: left-handed puts the floating round buttons on the left. */
function HandGroup() {
  const left = useLeftHanded();
  return (
    <ListGroup title="Hands">
      <ListRow icon="hand-left-outline" label="Left-handed" right={<Toggle value={left} onChange={setLeftHanded} label="Put the round buttons on the left" />} />
    </ListGroup>
  );
}

/** The version, the first page again, the privacy policy and how to reach the developer. */
function AboutGroup() {
  return (
    <ListGroup title="About">
      <ListRow icon="book-outline" label="Version" value={Constants.expoConfig?.version ?? '1.0'} />
      <ListRow icon="sparkles-outline" label="Read the first page again" onPress={() => router.push('/welcome')} />
    </ListGroup>
  );
}

function HelpGroup() {
  return (
    <ListGroup title="Help">
      <ListRow icon="shield-checkmark-outline" label="Privacy policy" onPress={() => void overOurApp(() => Linking.openURL(PRIVACY_URL))} />
      <ListRow icon="chatbubble-ellipses-outline" label="Report a problem" onPress={() => void overOurApp(() => Linking.openURL(CONTACT_URL))} />
    </ListGroup>
  );
}

function DeveloperGroup() {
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
      <ListRow icon="megaphone-outline" label="Show What's new next start" onPress={async () => { await settingsRepository.setWhatsNewSeen('0.0.0'); statusPill.show("What's new shows the next time LookBack starts"); }} />
      <ListRow icon="sparkles-outline" label="Preview all charms" onPress={() => setPreview(true)} />
      <ListRow icon="gift-outline" label="Show the charm pop-up" onPress={() => revealKeepsake(toLocalDate(new Date()))} />
      <ListRow icon="analytics-outline" label="Smart reminders: show state"
        onPress={async () => Alert.alert('Smart reminders', await (await import('../dev/smartReminders')).smartReminderState())} />
      <ListRow icon="happy-outline" label="Next icon mood" onPress={async () => statusPill.show(`Icon: ${await cycleAppIcon()} (see your app drawer)`)} />
      <ListRow icon="chatbubble-outline" label="Sam sends messages"
        onPress={async () => { (await import('../dev/notifyDemo')).samSendsMessages(); statusPill.show('Sam is writing…'); }} />
      <ListRow icon="mail-outline" label="Sam gives a memory"
        onPress={async () => { (await import('../dev/notifyDemo')).samGivesMemory(); statusPill.show('Sam is giving you a memory…'); }} />
      <ListRow icon="download-outline" label="Show a download"
        onPress={async () => (await import('../dev/notifyDemo')).downloadDemo()} />
      <ListRow icon="notifications-outline" label="Send test notification"
        onPress={async () => {
          const ok = await sendTestNotification();
          if (ok) statusPill.show('Test notification in 3 seconds');
          else Alert.alert('Notifications are off', 'Allow notifications to test reminders.');
        }} />
    </ListGroup>
    </>
  );
}


// Memoised, ignoring props (it was a bar page; it now opens from You): the page slider re-renders every page when the route changes, and the first time the bar
// opens a page the router hands it a new route object, which rebuilt the whole page once (Settings: 90 ms, the stutter at
// the end of the first swipe to it). The page reads everything it needs through hooks, so its props never matter.
export default memo(SettingsScreen, () => true);
