import { router } from 'expo-router';
import { memo, useEffect, useMemo, useState } from 'react';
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
import { accountRepository, backupRepository, settingsRepository, type AccountStatus, type BackupStatus } from '../../data';
import { tellFriendsAboutMe } from '../../data/social/postman';
import { useCapsules } from '../../hooks/useCapsules';
import { useAllEntries, useProfile, useToday } from '../../hooks/useData';
import { usePeople, useReceivedLetters } from '../../hooks/useSharing';
import { formatDisplayDate, formatMonthDay, toLocalDate } from '../../lib/dates';
import { paperByName } from '../../theme/papers';
import { useLook, useTheme } from '../../theme';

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
  const { look } = useLook();
  const theme = useTheme();
  const name = profile?.name ?? '';
  const people = usePeople();
  const letters = useReceivedLetters();
  const sealed = useCapsules().filter((c) => c.opensOn > today).length;
  const friends = people.filter((p) => p.friends).length;
  const [account, setAccount] = useState<AccountStatus | null>(null);
  const [backup, setBackup] = useState<BackupStatus | null>(null);
  const [autoAccept, setAutoAccept] = useState(true);
  useEffect(() => {
    const load = () => {
      accountRepository.getStatus().then(setAccount, () => undefined);
      backupRepository.getStatus().then(setBackup, () => undefined);
    };
    load();
    return accountRepository.subscribe(load);
  }, []);
  useEffect(() => {
    const load = () => void settingsRepository.getAutoAccept().then(setAutoAccept, () => undefined);
    load();
    return settingsRepository.subscribe(load);
  }, []);

  const first = useMemo(() => entries.reduce<string | null>((min, e) => (!min || e.localDate < min ? e.localDate : min), null), [entries]);
  const facts = [
    first ? `since ${formatDisplayDate(first)}` : null,
    `${entries.length} ${entries.length === 1 ? 'page' : 'pages'}`,
    `${friends} ${friends === 1 ? 'friend' : 'friends'}`,
  ].filter(Boolean).join(' · ');
  const lookValue = `${paperByName(look.paper).label} · ${look.tone === 'dark' ? 'Night' : 'Day'} · ${theme.cassette.name}`;
  const accountValue = !account ? '' : account.email
    ? (backup?.lastBackupAt ? `Backed up ${formatMonthDay(toLocalDate(new Date(backup.lastBackupAt)))}` : 'Connected')
    : account.available ? 'Not connected' : 'Not in this build';
  const unread = letters.filter((l) => !l.openedAt).length;
  const charms = useWornCharms(entries, today);

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={pageContent} onScroll={onScroll} scrollEventThrottle={16}>
        <Profile name={name} portrait={profile?.portrait ?? null} facts={facts} charms={charms} />

        <ListGroup title="Your diary">
          <ListRow icon="color-palette-outline" label="Look" sub={lookValue} onPress={() => router.push('/look')} />
          <ListRow icon="gift-outline" label="Keepsakes" sub="Your collection and monthly charms" onPress={() => router.push('/keepsakes')} />
          <ListRow icon="mail-outline" label="Letters to future you" sub={sealed ? `${sealed} sealed, waiting for their day` : 'Seal one for a day to come'} onPress={() => router.push('/future')} />
        </ListGroup>

        <ReminderGroup />

        <ListGroup title="Account" note="Anyone you haven’t added still asks before a page comes in.">
          <ListRow icon="logo-google" label="Google & backup" sub={accountValue} onPress={() => router.push('/account')} />
          <ListRow icon="people-outline" label="Friends" sub={`${friends} ${friends === 1 ? 'friend' : 'friends'}${unread ? ` · ${unread} new ${unread === 1 ? 'page' : 'pages'}` : ''}`} onPress={() => router.navigate('/shared')} />
          <ListRow icon="download-outline" label="Accept pages" sub="From friends, without asking"
            right={<Toggle value={autoAccept} onChange={(next) => void settingsRepository.setAutoAccept(next)} label="Pages from friends arrive by themselves" />} />
        </ListGroup>

        <ListGroup>
          <ListRow icon="settings-outline" label="Settings" sub="About the diary" onPress={() => router.push('/settings')} />
        </ListGroup>

        <PageFooter label="you · your account" />
      </Animated.ScrollView>
    </View>
  );
}

/**
 * The top of You: your portrait big in the middle (tap to change it), your name under it in gilt (tap to change it),
 * one line of how the diary is going, and Portrait / Name as rows like the rest of the page.
 */
function Profile({ name, portrait, facts, charms }: { name: string; portrait: string | null; facts: string; charms: readonly string[] }) {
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
        <PersonSeal name={name || 'you'} portrait={portrait} size={128} charms={charms} />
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
      <Text style={[typography.caption, { color: colors.onDeskMuted, alignSelf: 'stretch', textAlign: 'center' }]}>{facts}</Text>
      {/* Like every other setting on this page: rows in a paper card. */}
      <View style={{ alignSelf: 'stretch', paddingTop: spacing.xs }}>
        <ListGroup>
          <ListRow icon="happy-outline" label="Portrait" sub="How your people see you" onPress={() => router.push('/portrait')} />
          <ListRow icon="create-outline" label="Name" sub={name || 'Add your name'} onPress={edit} />
        </ListGroup>
      </View>
    </View>
  );
}

// Memoised, ignoring props, like the other bar pages: the page slider re-renders every page when the route changes.
export default memo(YouScreen, () => true);
