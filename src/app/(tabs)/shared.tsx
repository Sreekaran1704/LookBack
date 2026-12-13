import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useIsFocused } from 'expo-router';
import { memo, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { PillButton } from '../../components/Buttons';
import { useNavScroll } from '../../components/NavBar';
import { MyCard, ScanPerson } from '../../components/People';
import { AddFriendDial } from '../../components/AddFriendDial';
import { PressableScale } from '../../components/PressableScale';
import { FRIEND_SEARCH_FROM } from '../../components/FriendSearch';
import { SearchCapsule, SearchShell } from '../../components/PageSearch';
import { searchFriends } from '../../lib/friendSearch';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PAPER_TABS_H } from '../../components/PaperTabs';
import { PersonSeal } from '../../components/PersonSeal';
import { BarCard, PageFooter, PageHeader, Panel, usePageContentStyle, useInkCard } from '../../components/Screen';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { usePageActive } from '../../components/PageActive';
import { sheetIn } from '../../components/transitions';
import { accountRepository, type AccountStatus } from '../../data';
import { addBack, addPersonAndTell, notNowAddBack } from '../../data/social/postman';
import { useProfile } from '../../hooks/useData';
import { useAddBackRequests, useAllGivenPages, useGonePeople, usePeople, useReceivedLetters, useUnreadMessages, warmThreads } from '../../hooks/useSharing';
import { formatDisplayDate, toLocalDate } from '../../lib/dates';
import { groupByPerson } from '../../lib/sharedPeople';
import { latestGiven, sentWord } from '../../lib/sentStatus';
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
  // Searching filters the list right here: the round search button at the foot stretches into the bar, and the friends
  // above it narrow as you type (no separate search page). While it's open, Add friend steps aside.
  const [searching, setSearching] = useState(false);
  const [term, setTerm] = useState('');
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
    if (!pageActive) {
      setShowCard(false);
      // The search too: a text box left focused on a hidden bar page makes Android slide that page back into view.
      setSearching(false);
      setTerm('');
    }
  }
  const [scanning, setScanning] = useState(false);
  const [problem, setProblem] = useState('');
  const people = usePeople();
  const letters = useReceivedLetters();
  const given = useAllGivenPages();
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
  // The newest page you gave each friend, for its one word (Sent · Delivered · Opened).
  const lastSent = (id: string) => latestGiven(given.filter((x) => x.personId === id));
  const groups = groupByPerson(people, letters);
  const shown = term.trim() ? searchFriends(term.trim(), groups).map((m) => m.item) : groups;
  // What's worth reading about a friend, under their name (the same line in the list and in the search).
  const statusFor = (g: (typeof groups)[number]): string => {
    const chats = unreadChat.get(g.id) ?? 0;
    return g.person && gone.has(g.id)
      ? 'their account is gone · add them again'
      : g.person && !g.person.friends
        ? "added · waiting for them to add you back"
      : chats
        ? `💬 ${chats === 1 ? 'a new message' : `${chats} new messages`}`
      : lastSent(g.id)
        ? sentWord(lastSent(g.id)!.state)
        : g.letters.length
          ? `${g.letters.length === 1 ? 'a page' : `${g.letters.length} pages`}${g.unread ? ` · ${g.unread} new` : ''} · last ${formatDisplayDate(toLocalDate(new Date(g.lastAt ?? '')))}`
          : '';
  };
  // Read each friend's thread ahead, so a chat slides in whole on the first tap.
  const groupIds = groups.map((g) => g.id).join(',');
  useEffect(() => {
    if (groupIds) warmThreads(groupIds.split(','));
  }, [groupIds]);
  const topFriend = groups[0]?.id;
  const rowStyle = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: spacing.md, minHeight: control.height + 6, borderTopWidth: 1, borderTopColor: withAlpha(bar.ink, 0.15) };

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView contentContainerStyle={[content, { flexGrow: 1 }]} onScroll={onScroll} scrollEventThrottle={16}>
        {topFriend ? <ChatPreloader id={topFriend} /> : null}
        <PageHeader title="Chat" accent={colors.gilt} buddy={false} />
        {/* Friends read top-down from just under the title (pushed to the bottom, a short list floated in the middle).
            What you tap to add someone is the round button at the bottom right, under the thumb. */}
        {!account ? null : !me ? (
          <Panel bar>
            <Text style={[typography.heading, { color: bar.ink }]}>Give a page to someone you trust</Text>
            <Text style={[typography.caption, { color: bar.muted }]}>
              {account.available
                ? `Connect ${account.appleAvailable ? 'Google or Apple' : 'Google'} on the You page first. Pages go straight to their phone, encrypted.`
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
            {/* Friends as a list (no heading: the page is called Chat): portrait, name, one short status. */}
            <View style={{ gap: spacing.md }}>
              {shown.map((g) => {
                const chats = unreadChat.get(g.id) ?? 0;
                const sent = lastSent(g.id);
                const detail = g.person && gone.has(g.id) ? 'account gone'
                  : g.person && !g.person.friends ? "hasn't added you back"
                  : chats ? `${chats} new ${chats === 1 ? 'message' : 'messages'}`
                  : g.unread ? `${g.unread} new ${g.unread === 1 ? 'page' : 'pages'}`
                  : sent ? sentWord(sent.state)
                  : '';
                const fresh = !!(g.unread || chats);
                const status = statusFor(g);
                return (
                  <PressableScale key={g.id}
                    // The same params as `ChatPreloader`'s, so the chat built ahead is the one that opens.
                    onPress={() => router.push({ pathname: '/person/[id]', params: { id: g.id } })}
                    accessibilityRole="button" accessibilityLabel={status ? `${g.name}: ${status}` : g.name}>
                    <BarCard style={{ flexDirection: 'row', alignItems: 'center', minHeight: control.height + 18, paddingVertical: spacing.sm, gap: spacing.md, paddingHorizontal: spacing.md + 4,
                      opacity: g.person && (gone.has(g.id) || !g.person.friends) ? 0.6 : 1 }}>
                      <PersonSeal name={g.name} portrait={g.portrait} hole={bar.bg} />
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={[typography.print, { color: bar.ink, fontWeight: fresh ? '700' : '400' }]}>
                          {`${g.name}${g.person?.best ? ' ❤️' : ''}`}
                        </Text>
                        {detail ? (
                          <Text numberOfLines={1} style={[typography.caption, { color: fresh ? colors.giltBright : bar.muted, fontSize: 14, lineHeight: 18 }]}>{detail}</Text>
                        ) : null}
                      </View>
                      {fresh ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.gilt }} /> : null}
                      <Ionicons name="chevron-forward" size={18} color={bar.muted} />
                    </BarCard>
                  </PressableScale>
                );
              })}
              {term && !shown.length ? <Text style={[typography.small, { color: colors.onDeskMuted, textAlign: 'center' }]}>No friend by that name.</Text> : null}
              {groups.length ? null : (
                <Panel bar style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
                  <Ionicons name="person-add-outline" size={18} color={bar.ink} style={{ marginTop: 2 }} />
                  <Text style={[typography.caption, { color: bar.ink, flex: 1 }]}>{'Tap Add friend and swap codes.'}</Text>
                </Panel>
              )}
            </View>

          </>
        )}
        {problem ? (
          <Text accessibilityRole="alert" style={[typography.print, { color: colors.onDesk }]}>
            {problem}
          </Text>
        ) : null}
        <PageFooter label="shared · phone to phone" />
        {/* Room for the Add friend and search buttons, under the footer so they never sit on it. */}
        {account && me ? <View style={{ height: dialSpace + (groups.length >= FRIEND_SEARCH_FROM ? ADD_FRIEND_SIZE + spacing.md : 0) }} /> : null}
      </Animated.ScrollView>
      {account && me && groups.length >= FRIEND_SEARCH_FROM ? (
        <SearchCapsule bottom={PAPER_TABS_H + insets.bottom + spacing.md} label="Search friends" onOpenChange={setSearching}
          panel={(from, at, onClosed) => (
            <SearchShell inline from={from} right={at} onClosed={() => { setTerm(''); onClosed(); }} input={term} onInput={setTerm}
              scrollKey="" label="Search friends" placeholder="A name" headline="" subline="" />
          )} />
      ) : null}
      {account && me && !searching ? (
        <AddFriendDial bottom={PAPER_TABS_H + insets.bottom + spacing.md + (groups.length >= FRIEND_SEARCH_FROM ? ADD_FRIEND_SIZE + spacing.md : 0)} choices={[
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
/** The top friend's chat is built this long after Chat is in front and nothing is open over it. */
const PREBUILD_AFTER_MS = 2000;

/**
 * Builds the top friend's chat ahead of the tap (hidden and still; it doesn't count as read), so a tap only slides it
 * in: built on the tap it took ~400 ms before anything moved. Its own component, so a chat opening re-renders only this.
 */
function ChatPreloader({ id }: { id: string }) {
  const active = usePageActive();
  const focused = useIsFocused();
  useEffect(() => {
    if (!active || !focused) return;
    const timer = setTimeout(() => router.prefetch({ pathname: '/person/[id]', params: { id } }), PREBUILD_AFTER_MS);
    return () => clearTimeout(timer);
  }, [active, focused, id]);
  return null;
}

export default memo(SharedScreen, () => true);

/** The round search button's size (`SearchCapsule`), so Add friend stacks just above it. */
const ADD_FRIEND_SIZE = 48;
