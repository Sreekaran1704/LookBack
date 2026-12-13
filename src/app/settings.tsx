import Constants from 'expo-constants';
import { router } from 'expo-router';
import { memo } from 'react';
import { Alert, Linking, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { DiaryDock } from '../components/DiaryDock';
import { ListGroup, ListRow } from '../components/ListParts';
import { PageFooter, PageHeader, usePageContentStyle } from '../components/Screen';
import { useStatusPill } from '../components/StatusPill';
import { PaperBackground } from '../components/scrapbook/PaperBackground';
import { cycleAppIcon } from '../device/appIcon';
import { clearSampleEntries, seedSampleEntries } from '../dev/seed';
import { clearSampleFriend, seedSampleFriend } from '../dev/seedFriend';
import { useToday } from '../hooks/useData';
import { parseLocalDate, toLocalDate } from '../lib/dates';
import { revealKeepsake } from '../components/KeepsakeReveal';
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

        <AboutGroup />
        <HelpGroup />
        {SHOW_DEV_TOOLS ? <DeveloperGroup /> : null}

        <PageFooter label="the last page · settings" />
      </Animated.ScrollView>
      <DiaryDock actions={[{ key: 'back', label: 'Back', icon: 'chevron-back', onPress: () => router.back() }]} />
    </View>
  );
}

const PRIVACY_URL = 'https://sreekaran1704.github.io/LookBack/privacy/';
/** Where to reach the developer (App Store rule 1.2 wants it in apps where people talk to each other). */
const CONTACT_URL = 'https://github.com/Sreekaran1704/LookBack/issues';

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
  const statusPill = useStatusPill();
  return (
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
      <ListRow icon="gift-outline" label="Show the charm pop-up" onPress={() => revealKeepsake(toLocalDate(new Date()))} />
      <ListRow icon="happy-outline" label="Next icon mood" onPress={async () => statusPill.show(`Icon: ${await cycleAppIcon()} (see your app drawer)`)} />
      <ListRow icon="notifications-outline" label="Send test notification"
        onPress={async () => {
          const ok = await sendTestNotification();
          if (ok) statusPill.show('Test notification in 3 seconds');
          else Alert.alert('Notifications are off', 'Allow notifications to test reminders.');
        }} />
    </ListGroup>
  );
}


// Memoised, ignoring props (it was a bar page; it now opens from You): the page slider re-renders every page when the route changes, and the first time the bar
// opens a page the router hands it a new route object, which rebuilt the whole page once (Settings: 90 ms, the stutter at
// the end of the first swipe to it). The page reads everything it needs through hooks, so its props never matter.
export default memo(SettingsScreen, () => true);
