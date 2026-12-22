import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { memo, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { Modal } from '../../components/AppColumn';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { PillButton } from '../../components/Buttons';
import { useNavScroll } from '../../components/NavBar';
import { MyCard, ScanPerson } from '../../components/People';
import { AddFriendDial } from '../../components/AddFriendDial';
import { CoupleRequests, MissYouButton } from '../../components/Couple';
import { useCouple, useCouplePartnerInView } from '../../hooks/useCouple';
import { FindFriendSheet, RequestsSheet } from '../../components/FriendSheets';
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
import { addPersonAndTell } from '../../data/social/postman';
import { useProfile } from '../../hooks/useData';
import { useAddBackRequests, useAllGivenPages, useBlockedPeople, useAllMessages, useGonePeople, usePeople, useLatestMessages, useReceivedLetters, useUnreadMessages, warmThreads } from '../../hooks/useSharing';
import { formatDisplayDate, toLocalDate } from '../../lib/dates';
import { groupByPerson, latestFirst, latestOf } from '../../lib/sharedPeople';
import { replyText } from '../../lib/chat';
import { latestGiven, messageWord, sentWord } from '../../lib/sentStatus';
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
  const [finding, setFinding] = useState(false);
  const [showRequests, setShowRequests] = useState(false);
  // A "wants to be friends" notification opens Chat with Requests open.
  const { requests: openRequests } = useLocalSearchParams<{ requests?: string }>();
  const [seenOpen, setSeenOpen] = useState<string | undefined>(undefined);
  if (openRequests !== seenOpen) {
    setSeenOpen(openRequests);
    if (openRequests === '1') setShowRequests(true);
  }
  useEffect(() => {
    if (openRequests === '1') router.setParams({ requests: undefined });
  }, [openRequests]);
  const [problem, setProblem] = useState('');
  const people = usePeople();
  const letters = useReceivedLetters();
  const given = useAllGivenPages();
  const requests = useAddBackRequests();
  const unreadChat = useUnreadMessages();
  const latestMessage = useLatestMessages();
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
  // Whoever you last talked with at the top (a message or a page, either way), like a messaging app.
  // Someone you blocked isn't in your chats (their pages wait 7 days in case you unblock them).
  const blockedIds = new Set(useBlockedPeople().map((b) => b.id));
  const everyone = latestFirst(groupByPerson(people, letters.filter((l) => !blockedIds.has(l.senderId))), (g) => latestOf(g.lastAt, latestMessage.get(g.id)?.at, lastSent(g.id)?.givenAt));
  // Your partner (couple mode) is pinned at the top in public view; in couple view Chat is only the two of you (the
  // user's call, 2026-12-17): other friends' chats are hidden, not deleted, and come back when couple view is off.
  const couple = useCouple();
  const partnerId = couple.status === 'together' ? couple.partner : null;
  const partnerInView = useCouplePartnerInView();
  const groups = partnerInView ? everyone.filter((g) => g.id === partnerInView) : everyone;
  const pinned = partnerId ? [...groups.filter((g) => g.id === partnerId), ...groups.filter((g) => g.id !== partnerId)] : groups;
  const shown = term.trim() ? searchFriends(term.trim(), groups).map((m) => m.item) : pinned;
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
          // The newest chat is at the top, so a long list opens there and scrolls down to older ones.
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
            {/* Friends as a list (no heading: the page is called Chat): portrait, name, one short status. The most
                recent chat at the top (2026-12-15, the user's ask; it used to read upward from the foot). */}
            <View style={{ gap: spacing.md }}>
              {/* A couple request waiting for your answer: only while one waits. */}
              {searching ? null : <CoupleRequests />}
              {/* One card with a row per friend, like a messaging app's list (2026-12-15: a card each took too much room). */}
              {shown.length ? (
              <BarCard style={{ paddingVertical: 2, paddingHorizontal: spacing.md }}>
              {shown.map((g, i) => {
                const chats = unreadChat.get(g.id) ?? 0;
                const sent = lastSent(g.id);
                const last = latestMessage.get(g.id);
                // The newest thing between you: your message's word (Sent · Delivered · Opened), their message itself,
                // or a page's word.
                const lastLine = last && (!sent || last.at >= sent.givenAt)
                  ? last.mine
                    ? `${messageWord(last.state) ?? 'Sent'} · ${replyText(last.kind, last.body)}`
                    : last.opensAt && !last.unwrapped ? '🎁 A wrapped gift' : replyText(last.kind, last.body)
                  : sent ? sentWord(sent.state) : '';
                const detail = g.person && gone.has(g.id) ? 'account gone'
                  : g.person && !g.person.friends ? "hasn't added you back"
                  : chats ? `${chats} new ${chats === 1 ? 'message' : 'messages'}`
                  : g.unread ? `${g.unread} new ${g.unread === 1 ? 'page' : 'pages'}`
                  : lastLine;
                const fresh = !!(g.unread || chats);
                const status = statusFor(g);
                return (
                  <Pressable key={g.id}
                    // The same params as `ChatPreloader`'s, so the chat built ahead is the one that opens.
                    onPress={() => router.push({ pathname: '/person/[id]', params: { id: g.id } })}
                    accessibilityRole="button" accessibilityLabel={status ? `${g.name}: ${status}` : g.name}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, gap: spacing.md,
                      borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: withAlpha(bar.ink, 0.18),
                      backgroundColor: pressed ? withAlpha(bar.ink, 0.06) : 'transparent',
                      opacity: g.person && (gone.has(g.id) || !g.person.friends) ? 0.6 : 1 })}>
                      <PersonSeal name={g.name} portrait={g.portrait} hole={bar.bg} size={ROW_PORTRAIT} />
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={[typography.print, { color: bar.ink, fontWeight: fresh ? '700' : '400' }]}>
                          {`${g.name}${g.id === partnerId ? ' 💞' : g.person?.best ? ' ❤️' : ''}`}
                        </Text>
                        {detail ? (
                          <Text numberOfLines={1} style={[typography.caption, { color: fresh ? colors.giltBright : bar.muted, fontSize: 14, lineHeight: 18 }]}>{detail}</Text>
                        ) : null}
                      </View>
                      {fresh ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.gilt }} /> : null}
                      {g.id === partnerId ? <MissYouButton ink={bar.ink} /> : null}
                  </Pressable>
                );
              })}
              </BarCard>
              ) : null}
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
                  <Text style={[typography.caption, { color: bar.ink, flex: 1 }]}>{'Tap Add friend to find them by their username.'}</Text>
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
      {/* Couple view is just the two of you: no adding friends (the user's call, 2026-12-18). */}
      {account && me && !searching && !partnerInView ? (
        <AddFriendDial bottom={actionsBottom} slot={addSlot(groups.length >= FRIEND_SEARCH_FROM)} choices={[
          { key: 'find', label: 'Find by username', short: 'Username', size: requests.length ? 0.86 : 1, detail: 'Type their @username', icon: 'at-outline', onPress: () => setFinding(true) },
          { key: 'requests', label: 'Requests', short: 'Requests', size: requests.length ? 1 : 0.82, detail: requests.length ? `${requests.length} waiting` : 'None yet', icon: 'mail-unread-outline', count: requests.length, onPress: () => setShowRequests(true) },
          { key: 'scan', label: 'Scan a friend’s code', short: 'Scan', size: 0.7, detail: 'With the camera or from a photo', icon: 'scan-outline', onPress: () => setScanning(true) },
          { key: 'code', label: 'My code', short: 'My code', size: 0.6, detail: 'Show it, or share it', icon: 'qr-code-outline', onPress: () => setShowCard(true) },
        ]} badge={requests.length} />
      ) : null}
      <FindFriendSheet visible={finding} onClose={() => setFinding(false)} />
      <RequestsSheet visible={showRequests} onClose={() => setShowRequests(false)} />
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

/** A friend's portrait in the Chat list (small, so many fit). */
const ROW_PORTRAIT = 40;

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
