import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { memo, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddFriendDial } from '../../components/AddFriendDial';
import { PillButton } from '../../components/Buttons';
import { NobodyYet, FriendRow, MessageRow, TalkLead, type Friend } from '../../components/ChatterParts';
import { ChatterRows } from '../../components/ChatterRows';
import { CoupleRequests } from '../../components/Couple';
import { FindFriendSheet, RequestsSheet } from '../../components/FriendSheets';
import { PaperCard, SectionLabel } from '../../components/ListParts';
import { useNavScroll } from '../../components/NavBar';
import { usePageActive } from '../../components/PageActive';
import { FOUND_OUT_MS, SearchCapsule, SearchNote, SearchShell } from '../../components/PageSearch';
import { PAPER_TABS_H } from '../../components/PaperTabs';
import { MyCard, ScanPerson } from '../../components/People';
import { ProblemLine } from '../../components/ProblemLine';
import { PageHeader, usePageContentStyle, type BarSlot } from '../../components/Screen';
import { Sheet } from '../../components/Sheet';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { EASE_OUT } from '../../components/transitions';
import { accountRepository, type AccountStatus } from '../../data';
import { addPersonAndTell, bringChatsHere } from '../../data/social/postman';
import { pretendThread, usePretendChatter } from '../../dev/chatterDemo';
import { useCouple, useCouplePartnerInView } from '../../hooks/useCouple';
import { useProfile } from '../../hooks/useData';
import { useAddBackRequests, useAllGivenPages, useAllMessages, useBlockedPeople, useGonePeople, useLatestMessages, useMyChatsPhone, useOldPhones, usePeople, useReceivedLetters, useUnreadMessages, warmThreads } from '../../hooks/useSharing';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import { chatterOrder, talkLine, type TalkFacts } from '../../lib/chatter';
import { searchMessages } from '../../lib/chatSearch';
import { searchFriends } from '../../lib/friendSearch';
import { problemFor } from '../../lib/problems';
import { router } from '../../lib/router';
import { latestGiven } from '../../lib/sentStatus';
import { groupByPerson } from '../../lib/sharedPeople';
import { whenRouterReady } from '../../lib/whenRouterReady';
import { useTheme } from '../../theme';

/**
 * Chatter: who you write to. Whoever you're talking with leads: the two of you lean over the friends' card, one balloon between you (`PeekTalk`; who that is, what is said and when: `lib/chatter.ts`); every
 * one is one quiet row each in that card, them first. Built for one hand: it all rests at the foot, over Search and Add friend. To give a letter, open it and tap Give.
 */
function SharedScreen() {
  const theme = useTheme();
  const { colors, spacing, control } = theme;
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  // Searching puts the page's own things aside and shows friends and messages over the search bar.
  const [searching, setSearching] = useState(false);
  const { width } = useWindowDimensions();
  // Search and Add friend side by side along the foot, just above the bar (Add friend alone, full width, with no friends; in Love view,
  // where nobody is added, Search alone is Flashback's round button in its corner).
  const actionsBottom = PAPER_TABS_H + insets.bottom + spacing.md;
  const half = (width - spacing.gutter * 2 - spacing.md) / 2;
  const searchSlot = useMemo<BarSlot>(() => ({ left: spacing.gutter, width: half, height: control.height }), [spacing.gutter, half, control.height]);
  const addSlot = (both: boolean): BarSlot => both
    ? { left: spacing.gutter + half + spacing.md, width: half, height: control.height }
    : { left: spacing.gutter, width: width - spacing.gutter * 2, height: control.height };
  const [term, setTerm] = useState('');
  const content = usePageContentStyle();
  const onScroll = useNavScroll();
  const { data: profile } = useProfile();
  const name = profile?.name || 'Someone';
  const [account, setAccount] = useState<AccountStatus | null>(null);
  const [showCard, setShowCard] = useState(false);
  // Your code folds away by itself: Back closes it, and so does leaving the page (it was still open on coming back).
  const pageActive = usePageActive();
  const [wasActive, setWasActive] = useState(pageActive);
  // "2:36 pm" becomes "Yesterday" only as the page comes to the front again, never under your eyes.
  const [now, setNow] = useState(() => new Date());
  if (wasActive !== pageActive) {
    setWasActive(pageActive);
    if (pageActive) setNow(new Date());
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
  // A "wants to be friends" notification opens Chatter with Requests open.
  const { requests: openRequests } = useLocalSearchParams<{ requests?: string }>();
  const [seenOpen, setSeenOpen] = useState<string | undefined>(undefined);
  if (openRequests !== seenOpen) {
    setSeenOpen(openRequests);
    if (openRequests === '1') setShowRequests(true);
  }
  useEffect(() => {
    if (openRequests === '1') router.setParams({ requests: undefined });
  }, [openRequests]);
  const [failed, setFailed] = useState('');
  const people = usePeople();
  const letters = useReceivedLetters();
  const given = useAllGivenPages();
  const requests = useAddBackRequests();
  const unreadChat = useUnreadMessages();
  const latestMessage = useLatestMessages();
  const gone = useGonePeople();
  const chatsMoved = useMyChatsPhone() === 'moved';
  const oldPhones = useOldPhones();
  const pretend = usePretendChatter();
  useEffect(() => {
    const load = () => accountRepository.getStatus().then(setAccount, () => undefined);
    load();
    return accountRepository.subscribe(load);
  }, []);
  const me = account?.findable && !pretend.signedOut ? account.id : null;
  const add = (person: { id: string; name: string; key?: string | null }, trust: 'scanned' | 'learned' = 'learned') => {
    setFailed('');
    addPersonAndTell(person.id, person.name, person.key ?? null, trust).catch((e: unknown) => setFailed(problemFor('addFriend', e).message));
  };
  const problem = pretend.problem ? problemFor('addFriend', null).message : failed;
  // Someone you blocked isn't in your chats (their letters wait 7 days in case you unblock them).
  const blockedIds = new Set(useBlockedPeople().map((b) => b.id));
  const real = groupByPerson(people, letters.filter((l) => !blockedIds.has(l.senderId))).map((g) => {
    const last = g.letters[0];
    return {
      id: g.id, name: g.name, portrait: g.portrait, addedAt: g.person?.addedAt ?? null,
      reach: !g.person ? 'yes' as const : gone.has(g.id) ? 'gone' as const : g.person.friends ? 'yes' as const : 'waiting' as const,
      oldPhone: oldPhones.has(g.id),
      pinned: !!g.person?.pinned, muted: !!g.person?.muted,
      message: latestMessage.get(g.id) ?? null,
      given: latestGiven(given.filter((x) => x.personId === g.id)),
      received: last ? { receivedAt: last.receivedAt, memoryDate: last.memoryDate } : null,
      unread: g.unread + (unreadChat.get(g.id) ?? 0),
    };
  });
  // Your partner comes first in public view; in Love view Chatter is only the two of you (the user's call, 2026-12-17):
  // other friends' chats are hidden, not deleted, and come back when Love view is off.
  const couple = useCouple();
  const partnerId = couple.status === 'together' ? couple.partner : null;
  const partnerInView = useCouplePartnerInView();
  const friends = pretend.friends ?? (partnerInView ? real.filter((g) => g.id === partnerInView) : real);
  const { lead, rest, rows: inOrder } = chatterOrder<TalkFacts & Friend>(friends, partnerId);
  const query = term.trim();
  const shown = query ? searchFriends(query, inOrder).map((m) => m.item) : inOrder;
  // The search finds words in your chats too, under the friends (newest first; a tap opens that chat).
  const allMessages = useAllMessages(friends.map((g) => g.id), searching);
  const hits = query ? searchMessages(term, allMessages.filter((m) => !m.opensAt || m.unwrapped || (m.mine && m.opensAt <= new Date().toISOString())), (id) => friends.find((g) => g.id === id)?.name ?? '') : [];
  // Read each friend's thread ahead, so a chat slides in whole on the first tap.
  const friendIds = friends.map((g) => g.id).join(',');
  useEffect(() => {
    if (friendIds) warmThreads(friendIds.split(','));
  }, [friendIds]);
  // The same params as `ChatPreloader`'s, so the chat built ahead is the one that opens.
  const openChat = (id: string) => router.push({ pathname: '/person/[id]', params: { id } });
  const row = (g: (typeof friends)[number], i: number, onPress = () => openChat(g.id), onHold?: () => void) => (
    <FriendRow key={g.id} friend={g} line={talkLine(g, now)} now={now} first={i === 0} reachable={g.reach === 'yes'} partner={g.id === partnerId} pinned={g.pinned} muted={g.muted} onPress={onPress} onHold={onHold} />
  );
  const rows = <ChatterRows rows={inOrder} holdable={!pretend.friends} onOpen={openChat}>{row}</ChatterRows>;

  // The page's own things fade where they stand while you search, and are back as the bar starts home.
  const aside = useSharedValue(0);
  useEffect(() => { aside.set(searching || reduce ? withTiming(Number(searching), { duration: reduce ? 0 : 90, easing: EASE_OUT }) : withDelay(FOUND_OUT_MS, withTiming(0, { duration: 220, easing: EASE_OUT }))); }, [searching, reduce, aside]);
  const asideStyle = useAnimatedStyle(() => ({ opacity: 1 - aside.get() }));
  // A panel with nothing under it stands in the middle of the page; with others it rests at the foot, by the thumb.
  const alone = !me || !rest.length;
  const searchable = !!account && !!me && friends.length > 0;

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView contentContainerStyle={[content, { flexGrow: 1 }]} onScroll={onScroll} scrollEventThrottle={16} scrollEnabled={!searching} keyboardShouldPersistTaps="handled">
        {lead && !pretend.friends ? <ChatPreloader id={lead.id} /> : null}
        <PageHeader title="Chatter" hint="chats with your friends" accent={colors.gilt} buddy={false} />
        <Animated.View pointerEvents={searching ? 'none' : 'auto'} accessibilityElementsHidden={searching} importantForAccessibility={searching ? 'no-hide-descendants' : 'auto'} style={[{ marginTop: 'auto', marginBottom: alone ? 'auto' : 0, gap: spacing.xl }, asideStyle]}>
          {!account ? null : !me ? (
            <>
            <NobodyYet title="Write to someone who isn’t you" message={account.available
              ? `Sign in with ${account.appleAvailable ? 'Google or Apple' : 'Google'} first. What you send goes sealed, from your phone to theirs.`
              : 'Writing to friends isn’t switched on in this version.'} />
            {account.available ? <PillButton label="Sign in" icon="person-circle-outline" tone="dark" large onPress={() => router.push('/account')} /> : null}
            </>
          ) : (
            <>
              {/* Someone asked to write Love letters with you: the one thing here that waits for a yes. */}
              <CoupleRequests />
              {lead ? <TalkLead friend={lead} facts={lead} thread={pretend.friends ? pretendThread(lead.id) : undefined} now={now} onPress={() => openChat(lead.id)}>{rows}</TalkLead>
                : <NobodyYet title="Who would you write to?" message={rest.length ? 'You can write once they add you back.' : 'Add them by their username, or scan the code on their phone.'} />}
              {!lead && rest.length ? <PaperCard>{rows}</PaperCard> : null}
            </>
          )}
          {chatsMoved ? <PillButton label="Bring your chats to this phone" icon="phone-portrait-outline" tone="dark" large onPress={() => void bringChatsHere().catch((e: unknown) => setFailed(problemFor('message', e).message))} /> : null}
          {problem ? <ProblemLine>{problem}</ProblemLine> : null}
          {/* Room for Search and Add friend, so the last friend rests just above them. */}
          {account && me ? <View style={{ height: control.height }} /> : null}
        </Animated.View>
      </Animated.ScrollView>
      {searchable ? (
        <SearchCapsule bottom={actionsBottom} slot={partnerInView ? undefined : searchSlot} label="Search friends and chats" onOpenChange={setSearching}
          panel={(from, at, onClosed) => (
            <SearchShell inline from={from} right={at} onClosed={() => { setTerm(''); onClosed(); }} input={term} onInput={setTerm}
              scrollKey="" label="Search friends and chats" placeholder="A name or words">
              {shown.length ? <PaperCard>{shown.map((g, i) => row(g, i))}</PaperCard> : null}
              {hits.length ? (
                <View style={{ marginTop: shown.length ? spacing.md : 0 }}>
                  <SectionLabel title="In your chats" />
                  <PaperCard>{hits.map((hit, i) => <MessageRow key={hit.id} hit={hit} now={now} first={i === 0} onPress={() => openChat(hit.personId)} />)}</PaperCard>
                </View>
              ) : null}
              {query && !shown.length && !hits.length ? <SearchNote>{`Nobody here is called “${query}”, and nobody said it.`}</SearchNote> : null}
            </SearchShell>
          )} />
      ) : null}
      {/* Love view is just the two of you: no adding friends (the user's call, 2026-12-18). */}
      {account && me && !partnerInView ? (
        <AddFriendDial bottom={actionsBottom} away={searching} slot={addSlot(searchable)} choices={[
          { key: 'find', label: 'Find by username', short: 'Username', size: requests.length ? 0.86 : 1, detail: 'Type their @username', icon: 'at-outline', onPress: () => setFinding(true) },
          { key: 'requests', label: 'Requests', short: 'Requests', size: requests.length ? 1 : 0.82, detail: requests.length ? `${requests.length} waiting` : '', icon: 'mail-unread-outline', count: requests.length, onPress: () => setShowRequests(true) },
          { key: 'scan', label: 'Scan a friend’s code', short: 'Scan', size: 0.7, detail: 'With the camera or from a photo', icon: 'scan-outline', onPress: () => setScanning(true) },
          { key: 'code', label: 'My code', short: 'My code', size: 0.6, detail: 'Show it, or share it', icon: 'qr-code-outline', onPress: () => setShowCard(true) },
        ]} badge={requests.length} />
      ) : null}
      <FindFriendSheet visible={finding} onClose={() => setFinding(false)} />
      <RequestsSheet visible={showRequests} onClose={() => setShowRequests(false)} />
      {showCard && me ? (
        <Sheet visible title="Let them scan you" onClose={() => setShowCard(false)}><MyCard id={me} name={name} onDone={() => setShowCard(false)} /></Sheet>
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
    let cancel: (() => void) | null = null;
    const timer = setTimeout(() => {
      cancel = whenRouterReady(() => router.prefetch({ pathname: '/person/[id]', params: { id } }));
    }, PREBUILD_AFTER_MS);
    return () => {
      clearTimeout(timer);
      cancel?.();
    };
  }, [active, focused, id]);
  return null;
}

export default memo(SharedScreen, () => true);
