import Ionicons from '@expo/vector-icons/Ionicons';
import { useBlockedPeople, useFriendNumber } from '../../hooks/useSharing';
import { router } from 'expo-router';
import { memo, useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { ListGroup, ListRow, Toggle } from '../../components/ListParts';
import { CoupleGroup } from '../../components/Couple';
import { BlockedRow } from '../../components/Blocked';
import { UsernameSheet } from '../../components/FriendSheets';
import { useAccountUsername } from '../../components/UsernameField';
import { useNavScroll } from '../../components/NavBar';
import { PersonSeal } from '../../components/PersonSeal';
import { PressableScale } from '../../components/PressableScale';
import { HAND_TAIL, usePageContentStyle } from '../../components/Screen';
import { ReminderGroup } from '../../components/SettingsCards';
import { ModelFeatureRow } from '../../components/ModelFeatureRow';
import { VOICE_TEXT_MESSAGE, VOICE_TEXT_TITLE } from '../../components/VoiceTextOffer';
import { voiceWords } from '../../ml/voiceWords';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { accountRepository, settingsRepository, type AccountStatus } from '../../data';
import { tellFriendsAboutMe } from '../../data/social/postman';
import { useCapsules } from '../../hooks/useCapsules';
import { useProfile, useToday } from '../../hooks/useData';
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
  const name = profile?.name ?? '';
  const sealed = useCapsules().filter((c) => c.opensOn > today).length;
  const [account, setAccount] = useState<AccountStatus | null>(null);
  const [launchSound, setLaunchSound] = useState(false);
  const { name: username, looking: findingUsername } = useAccountUsername();
  const [pickingName, setPickingName] = useState(false);
  const blockedCount = useBlockedPeople().length;
  useEffect(() => {
    const load = () => {
      accountRepository.getStatus().then(setAccount, () => undefined);
    };
    load();
    return accountRepository.subscribe(load);
  }, []);
  useEffect(() => {
    const load = () => {
      void settingsRepository.getLaunchSound().then(setLaunchSound, () => undefined);
    };
    load();
    return settingsRepository.subscribe(load);
  }, []);

  // Only worth a word when something needs doing.
  const accountValue = !account || account.email ? undefined : account.available ? 'Off' : undefined;

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={pageContent} onScroll={onScroll} scrollEventThrottle={16}>
        <Profile birthday={profile?.birthday} name={name} portrait={profile?.portrait ?? null} />

        <ListGroup title="Your diary">
          <ListRow icon="color-palette-outline" label="Look" onPress={() => router.push('/look')} />
          <ListRow icon="gift-outline" label="Charms" onPress={() => router.push('/keepsakes')} />
          <ListRow icon="mail-outline" label="Letters to future you" value={sealed ? `${sealed} sealed` : undefined} onPress={() => router.push('/capsule/new')} />
        </ListGroup>

        {/* Couple mode: ask a friend, and once you're together, the view on Home (or end it). */}
        {account?.findable ? <CoupleGroup /> : null}

        {/* What you hear and say, apart from the pages themselves. */}
        <ListGroup title="Sound & voice">
          <ModelFeatureRow feature={voiceWords} icon="mic-outline" label="Turn voice into text"
            onTitle={VOICE_TEXT_TITLE}
            onMessage={VOICE_TEXT_MESSAGE}
            offTitle="Stop writing out your voice?" offMessage="The words already written stay. The voice reader is removed, freeing 510 MB." />
          <ListRow icon="musical-note-outline" label="Launch sound"
            right={<Toggle value={launchSound} onChange={(next) => void settingsRepository.setLaunchSound(next)} label="Play a click when the diary opens" />} />
        </ListGroup>

        <ReminderGroup />

        <ListGroup title="Account">
          {/* Only once there's a sharing account: a username is how friends find you. */}
          {account?.findable ? <ListRow icon="at-outline" label="Username" value={username ? `@${username}` : findingUsername ? '…' : 'Pick one'} onPress={username || findingUsername ? undefined : () => setPickingName(true)} /> : null}
          <ListRow icon="logo-google" label="Backup" value={accountValue} onPress={() => router.push('/account')} />
          {/* Only while someone is blocked: who, how long until your chats with them go, Unblock. */}
          {blockedCount ? <BlockedRow /> : null}
        </ListGroup>
        <UsernameSheet visible={pickingName && !username} onClose={() => setPickingName(false)} />

        <ListGroup>
          <ListRow icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} />
        </ListGroup>

      </Animated.ScrollView>
    </View>
  );
}

/**
 * The top of You: your portrait big in the middle (tap to change it), your name under it in gilt (tap to change it),
 * each with a pen to say it can be changed (the Portrait / Name rows only repeated them: 2026-12-15 review).
 */
function Profile({ name, portrait, birthday }: { name: string; birthday?: string; portrait: string | null; }) {
  const { colors, spacing, typography } = useTheme();
  const friendNumber = useFriendNumber();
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
      {/* Your stamp, made like Home's (the friend-number frame, a fine gilt edge): a button that opens the portrait maker. */}
      <PressableScale onPress={() => router.push('/portrait')} accessibilityRole="button" accessibilityLabel="Your portrait stamp. Tap to change your portrait">
        <View style={{ padding: 3, borderRadius: 8, borderWidth: 1, borderColor: colors.gilt }}>
          <PersonSeal birthday={birthday} name={name || 'you'} portrait={portrait} size={128} personal frame={friendNumber} />
        </View>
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
            {'  '}
            <Ionicons name="pencil" size={16} color={colors.onDeskMuted} />
            {HAND_TAIL}
          </Text>
        </PressableScale>
      )}
    </View>
  );
}

// Memoised, ignoring props, like the other bar pages: the page slider re-renders every page when the route changes.
export default memo(YouScreen, () => true);
