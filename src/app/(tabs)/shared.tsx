import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useIsFocused } from 'expo-router';
import { memo, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { PillButton } from '../../components/Buttons';
import { useNavScroll } from '../../components/NavBar';
import { MyCard, ScanPerson } from '../../components/People';
import { AddFriendDial } from '../../components/AddFriendDial';
import { PressableScale } from '../../components/PressableScale';
import { FRIEND_SEARCH_FROM } from '../../components/FriendSearch';
import { SearchCapsule, SearchShell } from '../../components/PageSearch';
import { searchFriends } from '../../lib/friendSearch';
import { searchMessages } from '../../lib/chatSearch';
import { SectionLabel } from '../../components/ListParts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PAPER_TABS_H } from '../../components/PaperTabs';
import { PersonSeal } from '../../components/PersonSeal';
import { BarCard, PageHeader, Panel, usePageContentStyle, useInkCard, type BarSlot } from '../../components/Screen';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { usePageActive } from '../../components/PageActive';
import { sheetIn } from '../../components/transitions';
import { accountRepository, type AccountStatus } from '../../data';
import { addBack, addPersonAndTell, notNowAddBack } from '../../data/social/postman';
import { useProfile } from '../../hooks/useData';
import { useAddBackRequests, useAllGivenPages, useAllMessages, useGonePeople, usePeople, useReceivedLetters, useUnreadMessages, warmThreads } from '../../hooks/useSharing';
import { formatDisplayDate, toLocalDate } from '../../lib/dates';
import { groupByPerson } from '../../lib/sharedPeople';
import { latestGiven, sentWord } from '../../lib/sentStatus';
import { useTheme, withAlpha } from '../../theme';

/**
 * Shared: the pages people gave you, and your people (each with their seal), passed phone to phone like AirDrop.
 * Built for one hand: a short list of friends rests at the foot of the page, the newest nearest the thumb, just above
 * two labelled buttons, Search and Add friend (which opens into Scan and My code). A longer list opens scrolled to its
 * foot and scrolls up through older chats. To give a page, open it and tap Give.
 */
function SharedScreen() {
  const theme = useTheme();
  const bar = useInkCard();
  const { colors, typography, spacing, control } = theme;
  const insets = useSafeAreaInsets();
  // Searching filters the friends in place (see below).
  const [searching, setSearching] = useState(false);
  const { width } = useWindowDimensions();
  // Search and Add friend side by side along the foot, just above the bar (Add friend alone, full width, with no friends).
  const actionsBottom = PAPER_TABS_H + insets.bottom + spacing.md;
  const half = (width - spacing.gutter * 2 - spacing.md) / 2;
  const searchSlot: BarSlot = { left: spacing.gutter, width: half, height: control.height };
  const addSlot = (both: boolean): BarSlot => both
    ? { left: spacing.gutter + half + spacing.md, width: half, height: control.height }
    : { left: spacing.gutter, width: width - spacing.gutter * 2, height: control.height };
  const scroll = useRef<ComponentRef<typeof Animated.ScrollView>>(null);
  // A list longer than the page opens at its foot (the newest), once; after that the scroll stays where you leave it.
  const openedAtFoot = useRef(false);
  // Searching: the friends rest at the foot, so the keyboard would cover them. Leave its height at the foot of the
  // page (less the bar's, which steps aside) and keep the list scrolled down, so the matches sit just above the capsule.
  const [keyboardH, setKeyboardH] = useState(0);
  useEffect(() => {
    if (!searching) return;
    const show = Keyboard.addListener('keyboardDidShow', (e) => setKeyboardH(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardH(0));
    return () => {
      show.remove();
      hide.remove();
      setKeyboardH(0);
    };
  }, [searching]);
  const searchRoom = searching ? Math.max(0, keyboardH - PAPER_TABS_H - insets.bottom) : 0;
  // Searching filters the list right here: the round search button at the foot stretches into the bar, and the friends
  // above it narrow as you type (no separate search page). While it's open, Add friend steps aside.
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
  // The search finds words in your chats too, under the friends (newest first; a tap opens that chat).
  const allMessages = useAllMessages(groups.map((g) => g.id), searching);
  const messageHits = term.trim() ? searchMessages(term, allMessages.filter((m) => !m.opensAt || m.unwrapped || (m.mine && m.opensAt <= new Date().toISOString())), (id) => groups.find((g) => g.id === id)?.name ?? '') : [];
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
      <Animated.ScrollView ref={scroll} contentContainerStyle={[content, { flexGrow: 1 }]} onScroll={onScroll} scrollEventThrottle={16}
        onContentSizeChange={() => {
          // While searching, the matches stay down by the capsule as the list narrows.
          if (searching) {
            scroll.current?.scrollToEnd({ animated: false });
            return;
          }
          if (openedAtFoot.current || !groups.length) return;
          openedAtFoot.current = true;
          scroll.current?.scrollToEnd({ animated: false });
        }}>
        {topFriend ? <ChatPreloader id={topFriend} /> : null}
        <PageHeader title="Chat" accent={colors.gilt} buddy={false} />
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
          // At the foot of the page (marginTop auto), where the thumb is: a short list rests just above Search and Add friend.
          <View style={{ marginTop: 'auto', gap: spacing.xxl }}>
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
            {/* Friends as a list (no heading: the page is called Chat): portrait, name, one short status. Most recent at
                the foot, nearest the buttons, so the list reads upward into older chats. */}
            <View style={{ gap: spacing.md }}>
              {[...shown].reverse().map((g) => {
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
              {messageHits.length ? (
                <View style={{ gap: spacing.sm, marginTop: shown.length ? spacing.md : 0 }}>
                  <SectionLabel title="In your chats" />
                  {messageHits.map((hit) => (
                    <PressableScale key={hit.id} onPress={() => router.push({ pathname: '/person/[id]', params: { id: hit.personId } })}
                      accessibilityRole="button" accessibilityLabel={`${hit.mine ? 'You' : hit.name}: ${hit.excerpt}`}>
                      <BarCard style={{ paddingVertical: spacing.sm, paddingHorizontal: spacing.md + 4, gap: 2 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
                          <Text numberOfLines={1} style={[typography.print, { color: bar.ink, flex: 1 }]}>{hit.mine ? `You → ${hit.name}` : hit.name}</Text>
                          <Text style={[typography.caption, { color: bar.muted, fontSize: 13 }]}>{formatDisplayDate(toLocalDate(new Date(hit.at)))}</Text>
                        </View>
                        <Text numberOfLines={2} style={[typography.hand, { color: bar.muted, fontSize: 17, lineHeight: 22 }]}>
                          {marked(hit.excerpt, hit.ranges).map((part, i) => (
                            <Text key={i} style={part.on ? { color: bar.ink, backgroundColor: withAlpha(colors.gilt, 0.35) } : undefined}>{part.text}</Text>
                          ))}
                        </Text>
                      </BarCard>
                    </PressableScale>
                  ))}
                </View>
              ) : null}
              {term && !shown.length && !messageHits.length ? <Text style={[typography.small, { color: colors.onDeskMuted, textAlign: 'center' }]}>Nothing by that name or in your chats.</Text> : null}
              {groups.length ? null : (
                <Panel bar style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
                  <Ionicons name="person-add-outline" size={18} color={bar.ink} style={{ marginTop: 2 }} />
                  <Text style={[typography.caption, { color: bar.ink, flex: 1 }]}>{'Tap Add friend and swap codes.'}</Text>
                </Panel>
              )}
            </View>
          </View>
        )}
        {problem ? (
          <Text accessibilityRole="alert" style={[typography.print, { color: colors.onDesk }]}>
            {problem}
          </Text>
        ) : null}
        {/* Room for Search and Add friend, so the last friend rests just above them. */}
        {account && me ? <View style={{ height: control.height + spacing.md + searchRoom }} /> : null}
      </Animated.ScrollView>
      {account && me && groups.length >= FRIEND_SEARCH_FROM ? (
        <SearchCapsule bottom={actionsBottom} slot={searchSlot} label="Search friends and chats" onOpenChange={setSearching}
          panel={(from, at, onClosed) => (
            <SearchShell inline from={from} right={at} onClosed={() => { setTerm(''); onClosed(); }} input={term} onInput={setTerm}
              scrollKey="" label="Search friends and chats" placeholder="A name or words" headline="" subline="" />
          )} />
      ) : null}
      {account && me && !searching ? (
        <AddFriendDial bottom={actionsBottom} slot={addSlot(groups.length >= FRIEND_SEARCH_FROM)} choices={[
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

/** A piece of text cut into plain and highlighted parts at the given ranges. */
function marked(text: string, ranges: readonly [number, number][]): { text: string; on: boolean }[] {
  const parts: { text: string; on: boolean }[] = [];
  let at = 0;
  for (const [a, b] of ranges) {
    if (a < at) continue;
    if (a > at) parts.push({ text: text.slice(at, a), on: false });
    parts.push({ text: text.slice(a, b), on: true });
    at = b;
  }
  if (at < text.length) parts.push({ text: text.slice(at), on: false });
  return parts;
}
