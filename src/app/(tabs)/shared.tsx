import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { memo, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { PillButton } from '../../components/Buttons';
import { useNavScroll } from '../../components/NavBar';
import { MyCard, ScanPerson } from '../../components/People';
import { AddFriendDial } from '../../components/AddFriendDial';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PAPER_TABS_H } from '../../components/PaperTabs';
import { PersonSeal } from '../../components/PersonSeal';
import { PressableScale } from '../../components/PressableScale';
import { BarCard, PageFooter, PageHeader, Panel, usePageContentStyle, useInkCard } from '../../components/Screen';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { usePageActive } from '../../components/PageActive';
import { sheetIn } from '../../components/transitions';
import { accountRepository, type AccountStatus } from '../../data';
import { type Person } from '../../data/sharingRepository';
import { addBack, addPersonAndTell, notNowAddBack } from '../../data/social/postman';
import { useProfile } from '../../hooks/useData';
import { useAddBackRequests, useGonePeople, useOutbox, usePeople, useReceivedLetters, useUnreadMessages, warmThreads } from '../../hooks/useSharing';
import { formatDisplayDate, toLocalDate } from '../../lib/dates';
import { groupByPerson } from '../../lib/sharedPeople';
import { useTheme, withAlpha } from '../../theme';

/**
 * Shared: the pages people gave you, and your people (each with their seal), passed phone to phone like AirDrop.
 * Built for one hand: the reading sits at the top, and what you tap (Add friend, which opens into Scan and My code) is
 * at the bottom right, just above the bar. To give a page, open it and tap Give.
 */
function SharedScreen() {
  const theme = useTheme();
  const bar = useInkCard();
  const { colors, typography, spacing, control } = theme;
  const insets = useSafeAreaInsets();
  const dialSpace = control.height + control.stitchInset * 2 + spacing.md;
  const reduceMotion = useReducedMotion();
  const content = usePageContentStyle();
  const onScroll = useNavScroll();
  const { data: profile } = useProfile();
  const name = profile?.name || 'Someone';
  const [account, setAccount] = useState<AccountStatus | null>(null);
  const [showCard, setShowCard] = useState(false);
  // Your code folds away by itself: Back closes it, and so does leaving the page (it was still open on coming back).
  const pageActive = usePageActive();
  const [wasActive, setWasActive] = useState(pageActive);
  if (wasActive !== pageActive) {
    setWasActive(pageActive);
    if (!pageActive) setShowCard(false);
  }
  const [scanning, setScanning] = useState(false);
  const [problem, setProblem] = useState('');
  const people = usePeople();
  const letters = useReceivedLetters();
  const outbox = useOutbox();
  const requests = useAddBackRequests();
  const unreadChat = useUnreadMessages();
  const gone = useGonePeople();
  useEffect(() => {
    const load = () => accountRepository.getStatus().then(setAccount, () => undefined);
    load();
    return accountRepository.subscribe(load);
  }, []);
  const me = account?.findable ? account.id : null;
  // Bluetooth only while this page is in front (the bar pages stay built behind each other).
  const add = (person: { id: string; name: string; key?: string | null }, trust: 'scanned' | 'learned' = 'learned') => {
    setProblem('');
    addPersonAndTell(person.id, person.name, person.key ?? null, trust).catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)));
  };
  const waitingFor = (p: Person) => outbox.filter((o) => o.personId === p.id).length;
  const groups = groupByPerson(people, letters);
  // Read each friend's thread ahead, so a chat slides in whole on the first tap.
  const groupIds = groups.map((g) => g.id).join(',');
  useEffect(() => {
    if (groupIds) warmThreads(groupIds.split(','));
  }, [groupIds]);
  const friendRow = { flexDirection: 'row' as const, alignItems: 'center' as const, minHeight: control.height + 18, paddingVertical: spacing.sm };
  const rowStyle = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: spacing.md, minHeight: control.height + 6, borderTopWidth: 1, borderTopColor: withAlpha(bar.ink, 0.15) };

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView contentContainerStyle={[content, { flexGrow: 1 }]} onScroll={onScroll} scrollEventThrottle={16}>
        <PageHeader title="Chat" subtitle="your friends, and the pages between you" accent={colors.gilt} buddy={false} />
        {/* Friends read top-down from just under the title (pushed to the bottom, a short list floated in the middle).
            What you tap to add someone is the round button at the bottom right, under the thumb. */}
        {!account ? null : !me ? (
          <Panel bar>
            <Text style={[typography.heading, { color: bar.ink }]}>Give a page to someone you trust</Text>
            <Text style={[typography.caption, { color: bar.muted }]}>
              {account.available
                ? `Connect ${account.appleAvailable ? 'Google or Apple' : 'your Google account'} on the You page first. It only lets your phones find each other: a page goes straight from your phone to theirs, encrypted; if their phone is off, it waits sealed so only their phone can open it.`
                : "Giving pages isn't switched on in this build yet."}
            </Text>
            {account.available ? <PillButton label="Connect on You" icon="person-circle-outline" tone="dark" large onPress={() => router.navigate('/you')} /> : null}
          </Panel>
        ) : (
          <>
            {/* Like Snapchat's "Added me": people who added you, waiting for you to add them back. */}
            {requests.length ? (
              <Panel bar>
                <Text style={[typography.heading, { color: bar.ink }]}>Added you</Text>
                {requests.map((r) => (
                  <View key={r.id} style={rowStyle}>
                    <PersonSeal name={r.name} portrait={null} />
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={[typography.print, { color: bar.ink }]}>
                        {r.name}
                      </Text>
                      <Text numberOfLines={1} style={[typography.caption, { color: bar.muted, fontSize: 14, lineHeight: 18 }]}>
                        added you · add back to be friends
                      </Text>
                    </View>
                    <PillButton label="Not now" onPress={() => void notNowAddBack(r.id)} />
                    <PillButton label="Add back" icon="person-add-outline" tone="dark" onPress={() => addBack(r.id).catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))} />
                  </View>
                ))}
              </Panel>
            ) : null}
            {/* Each friend is a sticker of their own (no heading: the page is called Chat). */}
            <View style={{ gap: spacing.md }}>
              {groups.map((g) => {
                const chats = unreadChat.get(g.id) ?? 0;
                const status = g.person && gone.has(g.id)
                  ? 'their account is gone · add them again'
                  : g.person && !g.person.friends
                    ? "added · waiting for them to add you back"
                  : chats
                    ? `💬 ${chats === 1 ? 'a new message' : `${chats} new messages`}`
                  : g.person && waitingFor(g.person)
                    ? `${waitingFor(g.person)} waiting to go to them`
                    : g.letters.length
                      ? `${g.letters.length === 1 ? 'a page' : `${g.letters.length} pages`}${g.unread ? ` · ${g.unread} new` : ''} · last ${formatDisplayDate(toLocalDate(new Date(g.lastAt ?? '')))}`
                      : '';
                return (
                  <PressableScale
                    key={g.id}
                    // The chat grows out of the row you tapped.
                    onPress={(e) => router.push({ pathname: '/person/[id]', params: { id: g.id, x: String(Math.round(e.nativeEvent.pageX)), y: String(Math.round(e.nativeEvent.pageY)) } })}
                    accessibilityRole="button"
                    accessibilityLabel={status ? `${g.name}: ${status}` : g.name}
                  >
                    <BarCard style={[friendRow, { gap: spacing.md, paddingHorizontal: spacing.md + 4 }]}>
                      <PersonSeal name={g.name} portrait={g.portrait} hole={bar.bg} />
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={[typography.print, { color: bar.ink, fontWeight: g.unread || chats ? '700' : '400' }]}>
                          {`${g.name}${g.person?.best ? ' ❤️' : ''}`}
                        </Text>
                        {status ? (
                          <Text numberOfLines={1} style={[typography.caption, { color: bar.muted, fontSize: 14, lineHeight: 18 }]}>
                            {status}
                          </Text>
                        ) : null}
                      </View>
                      {g.unread || chats ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: bar.accent, boxShadow: `0px 0px 6px ${bar.accent}` }} /> : null}
                      <Ionicons name="chevron-forward" size={18} color={bar.ink} />
                    </BarCard>
                  </PressableScale>
                );
              })}
              {groups.length ? null : (
                <Panel bar style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
                  <Ionicons name="person-add-outline" size={18} color={bar.ink} style={{ marginTop: 2 }} />
                  <Text style={[typography.caption, { color: bar.ink, flex: 1 }]}>{'Become friends by swapping codes: tap Add friend, show them My code and they Scan it (or send it with Share code), then add each other.'}</Text>
                </Panel>
              )}
            </View>

            {/* Room for the Add friend button over the foot of the page. */}
            <View style={{ height: dialSpace }} />
          </>
        )}
        {problem ? (
          <Text accessibilityRole="alert" style={[typography.print, { color: colors.onDesk }]}>
            {problem}
          </Text>
        ) : null}
        <PageFooter label="shared · phone to phone" />
      </Animated.ScrollView>
      {account && me ? (
        <AddFriendDial bottom={PAPER_TABS_H + insets.bottom + spacing.md} choices={[
          { key: 'scan', label: 'Scan a friend’s code', detail: 'With the camera or from a photo', icon: 'scan-outline', onPress: () => setScanning(true) },
          { key: 'code', label: 'My code', detail: 'Show it, or share it', icon: 'qr-code-outline', onPress: () => setShowCard(true) },
        ]} />
      ) : null}
      {showCard && me ? (
        <Modal transparent visible animationType="fade" onRequestClose={() => setShowCard(false)}>
          <View style={{ flex: 1, justifyContent: 'center', padding: spacing.gutter, backgroundColor: colors.scrim }}>
            <Pressable onPress={() => setShowCard(false)} accessibilityLabel="Close my code" style={StyleSheet.absoluteFill} />
            <Animated.View entering={sheetIn(reduceMotion)}>
              <Panel bar><MyCard onBar id={me} name={name} onDone={() => setShowCard(false)} /></Panel>
            </Animated.View>
          </View>
        </Modal>
      ) : null}
      <ScanPerson
        visible={scanning}
        onClose={() => setScanning(false)}
        onPerson={(person) => {
          setScanning(false);
          if (person.id !== me) add(person, 'scanned');
        }}
      />
    </View>
  );
}

// Memoised, ignoring props, like the other bar pages: the page slider re-renders every page when the route changes.
export default memo(SharedScreen, () => true);
