import { router } from 'expo-router';
import { memo, useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { ListGroup, ListRow, Toggle } from '../../components/ListParts';
import { useNavScroll } from '../../components/NavBar';
import { PersonSeal } from '../../components/PersonSeal';
import { useWornCharms } from '../../components/Keepsake';
import { PressableScale } from '../../components/PressableScale';
import { HAND_TAIL, PageFooter, usePageContentStyle } from '../../components/Screen';
import { ReminderGroup } from '../../components/SettingsCards';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { accountRepository, settingsRepository, type AccountStatus } from '../../data';
import { tellFriendsAboutMe } from '../../data/social/postman';
import { useCapsules } from '../../hooks/useCapsules';
import { useAllEntries, useProfile, useShowKeepsakes, useToday } from '../../hooks/useData';
import { useReceivedLetters } from '../../hooks/useSharing';
import { useTheme } from '../../theme';

/**
 * You: who you are at the top (your portrait, your name, how long you've kept the diary), then short grouped lists like
 * a phone's settings: your diary (its look, letters to your future self), reminders, your account and friends, and
 * Settings. Anything with more to it opens its own page.
 */
function YouScreen() {
  const pageContent = usePageContentStyle();
  const onScroll = useNavScroll();
  const today = useToday();
  const { data: profile } = useProfile();
  const { data: entries = [] } = useAllEntries();
  const name = profile?.name ?? '';
  const letters = useReceivedLetters();
  const sealed = useCapsules().filter((c) => c.opensOn > today).length;
  const [account, setAccount] = useState<AccountStatus | null>(null);
  const [autoAccept, setAutoAccept] = useState(true);
  const [launchSound, setLaunchSound] = useState(false);
  useEffect(() => {
    const load = () => {
      accountRepository.getStatus().then(setAccount, () => undefined);
    };
    load();
    return accountRepository.subscribe(load);
  }, []);
  useEffect(() => {
    const load = () => {
      void settingsRepository.getAutoAccept().then(setAutoAccept, () => undefined);
      void settingsRepository.getLaunchSound().then(setLaunchSound, () => undefined);
    };
    load();
    return settingsRepository.subscribe(load);
  }, []);

  // Only worth a word when something needs doing.
  const accountValue = !account || account.email ? undefined : account.available ? 'Off' : undefined;
  const unread = letters.filter((l) => !l.openedAt).length;
  const charms = useWornCharms(entries, today);
  const showKeepsakes = useShowKeepsakes();

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={pageContent} onScroll={onScroll} scrollEventThrottle={16}>
        <Profile birthday={profile?.birthday} name={name} portrait={profile?.portrait ?? null} charms={charms} />

        <ListGroup title="Your diary">
          <ListRow icon="color-palette-outline" label="Look" onPress={() => router.push('/look')} />
          <ListRow icon="gift-outline" label="Charms" onPress={() => router.push('/keepsakes')} />
          <ListRow icon="sparkles-outline" label="Show charms"
            right={<Toggle value={showKeepsakes} onChange={(next) => void settingsRepository.setShowKeepsakes(next)} label="Show finished charms on the shelves and your portrait" />} />
          <ListRow icon="mail-outline" label="Letters to future you" value={sealed ? `${sealed} sealed` : undefined} onPress={() => router.push('/future')} />
          <ListRow icon="musical-note-outline" label="Launch sound"
            right={<Toggle value={launchSound} onChange={(next) => void settingsRepository.setLaunchSound(next)} label="Play a click when the diary opens" />} />
        </ListGroup>

        <ReminderGroup />

        <ListGroup title="Account">
          <ListRow icon="logo-google" label="Backup" value={accountValue} onPress={() => router.push('/account')} />
          <ListRow icon="people-outline" label="Friends" value={unread ? `${unread} new` : undefined} onPress={() => router.navigate('/shared')} />
          <ListRow icon="download-outline" label="Accept pages"
            right={<Toggle value={autoAccept} onChange={(next) => void settingsRepository.setAutoAccept(next)} label="Pages from friends arrive by themselves" />} />
        </ListGroup>

        <ListGroup>
          <ListRow icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} />
        </ListGroup>

        <PageFooter label="you · your account" />
      </Animated.ScrollView>
    </View>
  );
}

/**
 * The top of You: your portrait big in the middle (tap to change it), your name under it in gilt (tap to change it),
 * and Portrait / Name as rows like the rest of the page.
 */
function Profile({ name, portrait, charms, birthday }: { name: string; birthday?: string; portrait: string | null; charms: readonly string[] }) {
  const { colors, spacing, typography } = useTheme();
  // Plain text until tapped: a text box on a bar page gets focus whenever the page appears (a stall, and sometimes the
  // keyboard popping up by itself).
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const save = () => {
    const next = draft.trim();
    setEditing(false);
    if (next !== name) settingsRepository.setProfile({ name: next }).then(tellFriendsAboutMe, () => undefined);
  };
  const edit = () => {
    setDraft(name);
    setEditing(true);
  };
  return (
    <View style={{ alignItems: 'center', gap: spacing.sm, paddingTop: spacing.md }}>
      <PressableScale onPress={() => router.push('/portrait')} accessibilityRole="button" accessibilityLabel="Your portrait. Tap to change it">
        <PersonSeal birthday={birthday} name={name || 'you'} portrait={portrait} size={128} charms={charms} />
      </PressableScale>
      {editing ? (
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onBlur={save}
          onSubmitEditing={save}
          autoFocus
          placeholder="your name"
          placeholderTextColor={colors.onDeskMuted}
          returnKeyType="done"
          maxLength={24}
          style={[typography.title, { color: colors.giltBright, alignSelf: 'stretch', textAlign: 'center', paddingVertical: 0 }]}
          accessibilityLabel="Your name"
        />
      ) : (
        <PressableScale onPress={edit} accessibilityRole="button" accessibilityLabel={name ? `Your name, ${name}. Tap to change` : 'Add your name'} style={{ alignSelf: 'stretch' }}>
          <Text numberOfLines={1} style={[typography.title, { color: name ? colors.giltBright : colors.onDeskMuted, textAlign: 'center' }]}>
            {name || 'Your name'}
            {HAND_TAIL}
          </Text>
        </PressableScale>
      )}
      {/* Like every other setting on this page: rows in a paper card. */}
      <View style={{ alignSelf: 'stretch', paddingTop: spacing.xs }}>
        <ListGroup>
          <ListRow icon="happy-outline" label="Portrait" onPress={() => router.push('/portrait')} />
          <ListRow icon="create-outline" label="Name" onPress={edit} />
        </ListGroup>
      </View>
    </View>
  );
}

// Memoised, ignoring props, like the other bar pages: the page slider re-renders every page when the route changes.
export default memo(YouScreen, () => true);
