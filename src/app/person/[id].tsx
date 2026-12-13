import { GestureDetector } from 'react-native-gesture-handler';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, ScrollView, Text, View, StyleSheet } from 'react-native';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import type { IconName } from '../../components/Buttons';
import { Composer, MessageMenu, ReactionChips, SnippetSheet, VoiceBubble, type SnippetBubble } from '../../components/Chat';
import { SongCard, SongSheet } from '../../components/Songs';
import { Dust } from '../../components/Dust';
import { FlipItem, dropIn, flyBetween, liftOut, useFlip, useFlipListStyle } from '../../components/FlipList';
import { makeImageFromView, type SkImage } from '@shopify/react-native-skia';
import { parseSong, type Song } from '../../lib/song';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { DiaryDock } from '../../components/DiaryDock';
import { PersonSeal } from '../../components/PersonSeal';
import { PressableScale } from '../../components/PressableScale';
import { ReportSheet } from '../../components/ReportSheet';
import { PageFooter, PageHeader, usePageContentStyle } from '../../components/Screen';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { useStatusPill } from '../../components/StatusPill';
import { entriesRepository } from '../../data';
import { sharingRepository } from '../../data/sharingRepository';
import { deleteForEveryone, deleteForMe, seeChat, sendChat } from '../../data/social/postman';
import { useAppOpen } from '../../hooks/useAppOpen';
import { useAllEntries, useProfile, useToday } from '../../hooks/useData';
import { threadLoaded, useGivenPages, useGonePeople, useMessages, usePeople, useReactions, useReceivedLetters } from '../../hooks/useSharing';
import { canUnsend, chatUnlocked, reactionsOn } from '../../lib/chat';
import { formatDisplayDate, toLocalDate } from '../../lib/dates';
import { groupByPerson } from '../../lib/sharedPeople';
import { mixHex, useTheme, withAlpha } from '../../theme';
import { EASE_OUT } from '../../components/transitions';
import { sentWord } from '../../lib/sentStatus';

const fileUri = (path: string | null) => (path ? sharingRepository.fileUri(path) : null);
const SEAL = 48;
const THUMB = 56;
/** The memories are built this long after the chat has opened, out of sight (hidden, so they cost nothing to draw). */
const MEM_BUILD_MS = 600;
const MEM_BEHIND = 0;
/** The chat crumbling to dust (and gathering back), and when the memories start to fall in. */
const DUST_MS = 1000;
/** The chat's picture for the dust is taken ahead, once the chat has been still this long. */
const SNAP_AFTER_MS = 450;
const DROP_AFTER_MS = 380;
/** Coming back: how long the chat takes to fade in, starting as the cards lift away. */
const CHAT_BACK_MS = 300;
const CHAT_BACK_AFTER_MS = 120;

/**
 * Your chat with one friend (opened from Chat, growing out of their row like an app opening): their portrait at the
 * top right (tap it for their profile page, /friend/[id]), then pages and messages back and forth in one thread,
 * oldest at the top, theirs left on paper and yours right in gilt. The message box (text, or the mic) opens once a page
 * has passed between you. Long press anything to react, select bubbles to quote a picture of them into today's page,
 * or delete a message (for you, or for everyone until they've seen it). Memories in the bar hides the words and shows
 * only the pages you've given each other, bigger and warmer.
 */
export default function PersonScreen() {
  const { id, x, y } = useLocalSearchParams<{ id: string; x?: string; y?: string }>();
  // Slides in like a messaging app, whole: it waits (briefly) for the thread so nothing pops in after.
  const messages = useMessages(id);
  const given = useGivenPages(id);
  const open = useAppOpen({ x, y }, threadLoaded(id));
  const theme = useTheme();
  const { colors, typography, spacing } = theme;
  const content = usePageContentStyle({ thumbBar: true });
  const people = usePeople();
  const letters = useReceivedLetters();
  const gone = useGonePeople();
  const reactions = useReactions();
  const { data: entries } = useAllEntries();
  const { data: profile } = useProfile();
  const today = useToday();
  const statusPill = useStatusPill();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [memoryMode, setMemoryMode] = useState(false);
  const reduced = useReducedMotion();
  const [openedAt] = useState(() => Date.now());
  // Two lists that both stay built: the chat, and the memories (only the pages, as big cards). Switching flies each
  // page from its bubble to its card (and back) like Tidy up; nothing is built or thrown away on the way.
  const chatFlip = useFlip(true);
  const memFlip = useFlip(false);
  const chatListStyle = useFlipListStyle(chatFlip);
  const memListStyle = useFlipListStyle(memFlip, MEM_BEHIND);
  const memScroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [memBuilt, setMemBuilt] = useState(false);
  const afterBuilt = useRef<(() => void) | null>(null);
  const memPlaced = useRef(false);
  const modeWash = useSharedValue(0);
  const switching = useRef(false);
  const followsNewest = useRef(true);
  const userScrolled = useRef(false);
  const washMotion = useAnimatedStyle(() => ({ opacity: modeWash.get() }));
  useEffect(() => {
    if (!open.ready || memBuilt) return;
    const t = setTimeout(() => setMemBuilt(true), MEM_BUILD_MS);
    return () => clearTimeout(t);
  }, [open.ready, memBuilt]);
  // Chat → Memories: the chat crumbles to dust like a snap, then the memories fall into the box. Back: the cards lift
  // away while the chat fades back in. (Reduced motion: a plain cross-fade.)
  const chatView = useRef<ComponentRef<typeof View>>(null);
  const [chatSize, setChatSize] = useState({ w: 0, h: 0 });
  const [dust, setDust] = useState<SkImage | null>(null);
  const dustP = useSharedValue(0);
  const dustShown = useSharedValue(0);
  // Kept just above nothing (not 0) so its texture is drawn and ready the moment it's needed.
  const dustStyle = useAnimatedStyle(() => ({ opacity: Math.max(0.002, dustShown.get()) }));
  // The picture of the chat is taken ahead of time, while the chat is still (taking it on the tap cost a 50 ms pause
  // before anything moved). Anything that changes the chat (a scroll, a new message) throws it away and takes another.
  const snap = useRef<SkImage | null>(null);
  const snapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inMemories = useRef(false);
  const takeSnapLater = (ms = SNAP_AFTER_MS) => {
    snap.current = null;
    if (snapTimer.current) clearTimeout(snapTimer.current);
    if (reduced) return;
    snapTimer.current = setTimeout(() => {
      if (inMemories.current || switching.current) return;
      makeImageFromView(chatView as never)
        .then((image) => {
          if (!image || inMemories.current || switching.current) return;
          snap.current = image;
          setDust(image);
        })
        .catch(() => undefined);
    }, ms);
  };
  useEffect(() => () => { if (snapTimer.current) clearTimeout(snapTimer.current); }, []);
  useEffect(() => {
    if (open.ready) takeSnapLater(1200);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once the chat has opened
  }, [open.ready]);
  const afterFrames = (run: () => void) => requestAnimationFrame(() => requestAnimationFrame(run));
  const finish = () => { switching.current = false; };
  /** What to start once the page has switched modes (run a frame after React has drawn it). */
  const afterSwitch = useRef<(() => void) | null>(null);
  useEffect(() => {
    const run = afterSwitch.current;
    if (!run) return;
    afterSwitch.current = null;
    const frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [memoryMode]);
  const changeMode = () => {
    if (switching.current) return;
    // Tapped before the memories were built: build them now and switch once they're in place.
    if (!memBuilt) {
      afterBuilt.current = changeMode;
      setMemBuilt(true);
      return;
    }
    switching.current = true;
    Keyboard.dismiss();
    const next = !memoryMode;
    setMemoryMode(next);
    modeWash.set(withTiming(Number(next), { duration: reduced ? 0 : 400 }));
    if (reduced) {
      afterFrames(() => (next ? flyBetween(chatFlip, memFlip, true, finish) : flyBetween(memFlip, chatFlip, true, finish)));
      return;
    }
    if (next) {
      inMemories.current = true;
      // The picture of the chat, already laid over it: in one frame the chat hides, the picture shows and crumbles.
      const snapNow = () => {
        dustShown.set(1);
        chatFlip.shown.set(0);
        dustP.set(0);
        dustP.set(withTiming(1, { duration: DUST_MS, easing: Easing.linear }));
        dropIn(memFlip, false, DROP_AFTER_MS);
        setTimeout(() => { dustShown.set(0); dustP.set(0); finish(); }, DUST_MS + 40);
      };
      if (snap.current) {
        // A frame after the page has switched (bar, title), so that work lands before anything moves.
        afterSwitch.current = snapNow;
        return;
      }
      // No picture ready (it had just changed): take one now.
      makeImageFromView(chatView as never)
        .then((image) => {
          if (!image) throw new Error('no picture');
          snap.current = image;
          setDust(image);
          afterFrames(snapNow);
        })
        .catch(() => afterFrames(() => flyBetween(chatFlip, memFlip, false, finish)));
    } else {
      inMemories.current = false;
      liftOut(memFlip, false, () => { finish(); takeSnapLater(); });
      chatFlip.shown.set(withDelay(CHAT_BACK_AFTER_MS, withTiming(1, { duration: CHAT_BACK_MS, easing: EASE_OUT })));
    }
  };
  const backToThread = useRef<() => void>(() => undefined);
  useEffect(() => { backToThread.current = changeMode; });
  useEffect(() => {
    if (!memoryMode) return;
    const handler = BackHandler.addEventListener('hardwareBackPress', () => { backToThread.current(); return true; });
    return () => handler.remove();
  }, [memoryMode]);
  useEffect(() => {
    if (!open.ready || userScrolled.current) return;
    const frame = requestAnimationFrame(() => scroller.current?.scrollToEnd({ animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [open.ready]);
  const [menu, setMenu] = useState<Item | null>(null);
  const [songs, setSongs] = useState(false);
  /** One tap on a message: just the reactions. A long press: the other options (menu). */
  const [reactFor, setReactFor] = useState<Item | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [snippet, setSnippet] = useState<SnippetBubble[] | null>(null);
  const [replacePhoto, setReplacePhoto] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  /** Their message or page being reported (its words go with the report). */
  const [reporting, setReporting] = useState<Item | null>(null);
  // Looking at the chat: their new messages are read, and their phone hears they've been seen. Not while it is only
  // built ahead of the tap (nobody has looked yet).
  useEffect(() => {
    if (open.shown && messages.some((m) => !m.mine && m.state === 'new')) void seeChat(id);
  }, [messages, id, open.shown]);

  const group = groupByPerson(people, letters).find((g) => g.id === id) ?? null;
  const person = group?.person ?? null;
  const name = group?.name ?? 'Someone';
  const myName = profile?.name || 'me';
  const notFriends = !!person && !person.friends;
  const canChat = !!person?.friends && chatUnlocked(group?.letters.length ?? 0, given.length);
  const fail = (e: unknown) => setProblem(e instanceof Error ? e.message : String(e));

  // One thread, both ways, in the order they happened.
  const pages: Item[] = [
    ...(group?.letters ?? []).map(
      (l): Item => ({
        key: `in-${l.id}`,
        target: l.id,
        kind: 'page',
        mine: false,
        at: l.receivedAt,
        date: l.memoryDate,
        line: l.body.split('\n')[0] || l.voiceTitle || (l.photoPath ? 'a photo' : 'a recording'),
        photo: fileUri(l.photoPath),
        voiceUri: null,
        voiceWave: null,
        voiceMs: null,
        hasVoice: !!l.voicePath,
        unread: !l.openedAt,
        foot: formatDisplayDate(toLocalDate(new Date(l.receivedAt))),
        icon: null,
        iconOn: false,
        state: 'page',
        label: `Open the page ${name} gave you, from ${formatDisplayDate(l.memoryDate)}`,
        open: () => router.push(`/letter/${l.id}`),
      }),
    ),
    ...given.map((g): Item => {
      const entry = entries?.find((e) => e.id === g.entryId) ?? null;
      const date = entry?.localDate ?? g.memoryDate;
      // Like Snapchat: one short word, no step-by-step sending. Sealed in their box is delivered (it's theirs once they
      // open the app); kept is opened.
      const how = sentWord(g.state);
      return {
        key: `out-${g.id}`,
        target: g.id,
        kind: 'page',
        mine: true,
        at: g.givenAt,
        date,
        line: entry ? entry.text.split('\n')[0] || (entry.photoPath ? 'a photo' : 'a recording') : 'no longer in your diary',
        photo: fileUri(entry?.photoPath ?? null),
        voiceUri: null,
        voiceWave: null,
        voiceMs: null,
        hasVoice: !!entry?.voicePath,
        unread: false,
        foot: `${how} · ${formatDisplayDate(toLocalDate(new Date(g.givenAt)))}`,
        icon: ({ waiting: 'paper-plane-outline', sealed: 'paper-plane', kept: 'mail-open-outline', declined: 'close-circle-outline', returned: 'paper-plane-outline' } as const)[g.state],
        iconOn: g.state === 'kept',
        state: 'page',
        label: `Open your page from ${date ? formatDisplayDate(date) : 'that day'}`,
        open: entry ? () => router.push(`/memory/${entry.id}`) : null,
      };
    }),
  ];
  const ticks: Partial<Record<string, IconName>> = { sending: 'time-outline', sent: 'mail-outline', delivered: 'checkmark-done', seen: 'eye-outline', returned: 'time-outline' };
  const chat: Item[] = messages.map((m) => ({
    key: `msg-${m.id}`,
    target: m.id,
    kind: m.kind === 'voice' ? 'voice' : m.kind === 'song' ? 'song' : 'text',
    song: m.kind === 'song' ? songFrom(m.body) : null,
    mine: m.mine,
    at: m.at,
    date: null,
    line: m.body,
    photo: null,
    voiceUri: fileUri(m.voicePath),
    voiceWave: m.voiceWave,
    voiceMs: m.voiceMs,
    hasVoice: m.kind === 'voice',
    unread: false,
    foot: new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
    icon: m.mine ? (ticks[m.state] ?? null) : null,
    iconOn: m.state === 'seen',
    state: m.state,
    label: m.kind === 'voice' ? 'A voice message' : m.kind === 'song' ? `A song: ${songFrom(m.body)?.title ?? ''}` : m.body,
    open: null,
  }));
  const thread = [...pages, ...chat].sort((a, b) => a.at.localeCompare(b.at));
  const memThread = [...pages].sort((a, b) => a.at.localeCompare(b.at));

  const subtitle = !group
      ? 'not on this phone any more'
      : gone.has(id)
        ? 'their account is gone · add them again'
        : notFriends
          ? "hasn't added you back yet · pages go once they do"
          : canChat
            ? `${person?.best ? '❤️ best friends · ' : ''}${pages.length === 1 ? 'one page' : `${pages.length} pages`} between you`
            : 'give them a page to start your chat';

  /** How many items the thread had when it last scrolled to the newest. */
  const shownCount = useRef(-1);
  const toggle = (it: Item) => setPicked((p) => (p.includes(it.key) ? p.filter((k) => k !== it.key) : [...p, it.key]));
  const stopSelecting = () => {
    setSelecting(false);
    setPicked([]);
  };
  const openSnippet = () => {
    const chosen = thread.filter((t) => picked.includes(t.key));
    if (!chosen.length) return;
    setSnippet(
      chosen.map((t) => ({
        key: t.key,
        mine: t.mine,
        who: t.mine ? myName : name,
        text: t.kind === 'text' ? t.line : null,
        voiceMs: t.voiceMs,
        voiceWave: t.voiceWave,
        page: t.kind === 'page' ? { date: t.date ? formatDisplayDate(t.date) : 'a page', line: t.line, photo: t.photo } : null,
        song: t.kind === 'song' && t.song ? { title: t.song.title, artist: t.song.artist, art: t.song.art, line: t.song.line } : null,
        time: formatDisplayDate(toLocalDate(new Date(t.at))),
      })),
    );
  };
  // The picture of the picked bubbles becomes today's page's photo (asking first if one is there).
  const saveSnippet = async (uri: string, replace: boolean) => {
    try {
      const existing = await entriesRepository.getByDate(today);
      if (existing?.photoPath && !replace) {
        setReplacePhoto(uri);
        return;
      }
      await entriesRepository.saveForDate({ localDate: today, text: existing?.text ?? '', photo: { kind: 'set', sourceUri: uri } });
      setSnippet(null);
      setReplacePhoto(null);
      stopSelecting();
      statusPill.show("Added to today's memory");
      // Straight to today's page, so they can write what the conversation meant beside it.
      router.push('/entry');
    } catch (e) {
      fail(e);
    }
  };

  const best = !!person?.best;
  const emblem = (
              group ? (
      <PressableScale
        onPress={(e) => router.push({ pathname: '/friend/[id]', params: { id, x: String(Math.round(e.nativeEvent.pageX)), y: String(Math.round(e.nativeEvent.pageY)) } })}
        accessibilityRole="button"
        accessibilityLabel={`${name}'s profile`}
      >
        <View>
          {/* The film portrait is an SVG painted on the CPU (~33 ms the first time). It is drawn with the rest of the page
              before the page moves; held back until after the slide, it cost a 56 ms frame as the page came to rest. */}
          <PersonSeal name={group.name} portrait={group.portrait} size={SEAL} hole={colors.desk} />
          {best ? <Text style={{ position: 'absolute', right: -6, bottom: -4, fontSize: 16 }}>❤️</Text> : null}
        </View>
      </PressableScale>
    ) : null
  );
  return (
    <>
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, open.scrimStyle]} />
    <GestureDetector gesture={open.swipe}>
    <Animated.View style={open.style} onLayout={open.onLayout} renderToHardwareTextureAndroid={open.layer} needsOffscreenAlphaCompositing={false}>
      <PaperBackground variant="dots" desk />
      {/* Memory mode: the page warms, like lamplight on old photos. */}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: withAlpha(colors.gilt, 0.11) }, washMotion]} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={{ flex: 1 }}>
        <Animated.View ref={chatView} collapsable={false} pointerEvents={memoryMode ? 'none' : 'auto'} style={[{ flex: 1 }, chatListStyle]}
          onLayout={(e) => setChatSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        <ScrollView
          ref={scroller}
          style={{ flex: 1 }}
          contentContainerStyle={content}
          keyboardShouldPersistTaps="handled"
          onScroll={({ nativeEvent }) => {
            if (userScrolled.current) followsNewest.current = nativeEvent.contentSize.height - nativeEvent.layoutMeasurement.height - nativeEvent.contentOffset.y <= 24;
          }}
          onScrollBeginDrag={() => { userScrolled.current = true; snap.current = null; }}
          onScrollEndDrag={() => takeSnapLater()}
          onMomentumScrollEnd={() => takeSnapLater()}
          scrollEventThrottle={32}
          onContentSizeChange={() => {
            // Built before it slides in: start it at the newest, so the page arrives whole.
            if (!open.ready) { scroller.current?.scrollToEnd({ animated: false }); shownCount.current = thread.length; return; }
            // To the newest only when something new arrives (or on opening): picking messages changes the size too,
            // and used to throw you to the bottom after picking one at the top.
            if (!memoryMode) takeSnapLater();
            if (memoryMode || selecting || thread.length === shownCount.current) return;
            shownCount.current = thread.length;
            followsNewest.current = true;
            scroller.current?.scrollToEnd({ animated: false });
          }}
        >
          <PageHeader
            title={name}
            subtitle={subtitle}
            accent={colors.gilt}
            buddy={false}
            emblem={emblem}
          />

          <View>
          {thread.length ? (
            <View style={{ gap: spacing.md }}>
              {thread.map((it) =>
                (
                  <FlipItem key={it.key} flip={chatFlip} id={it.key} layer={it.kind === 'page'}>
                    <Bubble
                      fresh={!reduced && Date.parse(it.at) >= openedAt}
                      mine={it.mine}
                      bare={it.kind === 'song' && !!it.song}
                      label={it.label}
                      picked={selecting ? picked.includes(it.key) : null}
                      // One tap: a page opens, a message gets the reaction bar. Long press: add to today's memory, delete.
                      onPress={selecting ? () => toggle(it) : (it.open ?? (person?.friends ? () => setReactFor(it) : null))}
                      onLongPress={selecting ? null : () => setMenu(it)}
                    >
                      {it.kind === 'text' ? (
                        <Text style={[typography.hand, { color: colors.ink, fontSize: 19, lineHeight: 24 }]}>{it.line}</Text>
                      ) : it.kind === 'voice' ? (
                        <VoiceBubble uri={it.voiceUri} wave={it.voiceWave} ms={it.voiceMs} />
                      ) : it.kind === 'song' ? (
                        it.song ? <SongCard song={it.song} bare /> : <Text style={[typography.caption, { color: colors.inkMuted }]}>a song</Text>
                      ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                          {it.unread ? <Ionicons name="mail" size={THUMB * 0.7} color={colors.inkBlue} /> : (
                            <View style={it.photo ? { transform: [{ rotate: it.mine ? '2deg' : '-2deg' }] } : undefined}>
                              <MemoryTile item={it} size={THUMB} />
                            </View>
                          )}
                          <View style={{ flex: 1 }}>
                            <Text numberOfLines={1} style={[typography.print, { color: colors.ink, fontWeight: it.unread ? '700' : '400' }]}>
                              {it.date ? formatDisplayDate(it.date) : 'a page'}
                            </Text>
                            <Text numberOfLines={2} style={[typography.hand, { color: colors.inkBlue, fontSize: 18, lineHeight: 22 }]}>
                              {it.line}
                            </Text>
                          </View>
                        </View>
                      )}
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 2 }}>
                        <Text numberOfLines={1} style={[typography.caption, { color: it.kind === 'song' && it.song ? colors.onDeskMuted : colors.inkMuted, fontSize: 13, lineHeight: 17, flex: 1, textAlign: 'right' }]}>
                          {it.foot}
                        </Text>
                        {it.icon ? <Ionicons name={it.icon} size={15} color={it.iconOn ? colors.gilt : it.kind === 'song' && it.song ? colors.onDeskMuted : colors.inkMuted} /> : null}
                        {it.unread ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: colors.sepia }} /> : null}
                      </View>
                    </Bubble>
                    <ReactionChips
                      mine={it.mine}
                      reactions={reactionsOn(it.target, reactions)}
                      // Tap your reaction to take it away.
                      onRemoveMine={person?.friends ? () => sendChat(id, { kind: 'react', target: it.target, emoji: '' }).catch(fail) : undefined}
                    />
                  </FlipItem>
                ),
              )}
            </View>
          ) : group ? (
            <Text style={[typography.caption, { color: colors.onDeskMuted, textAlign: 'center', alignSelf: 'stretch' }]}>
              Give them a page and your chat starts here: theirs on the left, yours on the right.
            </Text>
          ) : null}
          {problem ? (
            <Text accessibilityRole="alert" style={[typography.print, { color: colors.onDesk }]}>
              {problem}
            </Text>
          ) : null}
          <PageFooter label={`chat · ${name}`} />
          </View>
        </ScrollView>
        </Animated.View>
        {/* The memories: built once the chat has settled and kept hidden behind it, so switching only moves things. */}
        {memBuilt ? (
          <Animated.View pointerEvents={memoryMode ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, memListStyle]}>
            <ScrollView
              ref={memScroller}
              style={{ flex: 1 }}
              contentContainerStyle={content}
              scrollEventThrottle={32}
              onContentSizeChange={() => {
                if (memPlaced.current) return;
                // Starts at the newest, like the chat, so the pages in view have their cards in view.
                memPlaced.current = true;
                memScroller.current?.scrollToEnd({ animated: false });
                const then = afterBuilt.current;
                afterBuilt.current = null;
                if (then) requestAnimationFrame(() => requestAnimationFrame(then));
              }}
            >
              <PageHeader title={`You & ${name}`} accent={colors.gilt} buddy={false} emblem={emblem} />
              {memThread.length ? (
                <View style={{ gap: spacing.xl }}>
                  {memThread.map((it, i) => (
                    <FlipItem key={it.key} flip={memFlip} id={it.key} layer>
                      <PressableScale onPress={it.open ?? undefined} disabled={!it.open} accessibilityRole="button" accessibilityLabel={it.label}>
                        <MemoryCard item={it} tilt={i % 2 ? 2.5 : -2.5} who={it.mine ? myName : name} />
                      </PressableScale>
                    </FlipItem>
                  ))}
                </View>
              ) : (
                <Text style={[typography.caption, { color: colors.onDeskMuted, textAlign: 'center', alignSelf: 'stretch' }]}>No memories between you yet.</Text>
              )}
              <PageFooter label={`memories · ${name}`} />
            </ScrollView>
          </Animated.View>
        ) : null}
        {dust && chatSize.w ? (
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, dustStyle]}>
            <Dust image={dust} width={chatSize.w} height={chatSize.h} progress={dustP} />
          </Animated.View>
        ) : null}
        </View>
        <DiaryDock
          actions={
            selecting
              ? [
                  { key: 'cancel', label: 'Cancel', icon: 'close', onPress: stopSelecting },
                  { key: 'quote', label: picked.length ? `Add ${picked.length}` : 'Add', icon: 'bookmark-outline', primary: colors.gilt, accessibilityLabel: "Add the picked ones to today's memory", onPress: openSnippet },
                ]
              : [
                  { key: 'back', label: 'Back', icon: 'chevron-back', onPress: memoryMode ? changeMode : open.close },
                  {
                    key: 'memories',
                    label: 'Memories',
                    icon: memoryMode ? 'images' : 'images-outline',
                    active: memoryMode,
                    accessibilityLabel: memoryMode ? 'Back to the chat' : 'Memory mode: only the pages you shared',
                    onPress: changeMode,
                  },
                ]
          }
        >
          {/* The message box, once a page has passed between you (and you're friends). */}
          {/* (Built after the page has opened: its text box and recorder are the heaviest part of the first frame.) */}
          {/* Kept built and the same size in memory mode, only invisible and lifted out of the column: building it
              again cost the way back its first frame, and folding it made Android re-measure its text box. */}
          {open.ready && canChat && !selecting ? (
            <View pointerEvents={memoryMode ? 'none' : 'auto'} style={memoryMode ? { position: 'absolute', left: 0, right: 0, bottom: 0, opacity: 0 } : null}>
            <Composer onSendText={(text) => sendChat(id, { kind: 'text', text }).then(() => true, (error) => { fail(error); return false; })} onSendVoice={(v) => sendChat(id, { kind: 'voice', uri: v.uri, ms: v.ms, wave: v.wave }).catch(fail)}
              onSong={() => setSongs(true)} />
            </View>
          ) : null}
        </DiaryDock>
      </KeyboardAvoidingView>
      <SongSheet visible={songs} name={name} onClose={() => setSongs(false)} onSend={(song) => void sendChat(id, { kind: 'song', song }).catch(fail)} />
      {/* One tap on a message: react. */}
      <MessageMenu
        visible={!!reactFor}
        current={reactFor ? (reactionsOn(reactFor.target, reactions).find((r) => r.from === 'me')?.emoji ?? null) : null}
        onReact={(emoji: string) => {
          const target = reactFor?.target;
          setReactFor(null);
          if (target) sendChat(id, { kind: 'react', target, emoji }).catch(fail);
        }}
        onSelect={null}
        onDeleteMe={null}
        onDeleteAll={null}
        onClose={() => setReactFor(null)}
      />
      {/* A long press: add to today's memory, delete (a page, which opens on a tap, gets its reactions here too). */}
      <MessageMenu
        visible={!!menu}
        current={menu ? (reactionsOn(menu.target, reactions).find((r) => r.from === 'me')?.emoji ?? null) : null}
        onReact={
          person?.friends && menu?.kind === 'page'
            ? (emoji: string) => {
                const target = menu.target;
                setMenu(null);
                sendChat(id, { kind: 'react', target, emoji }).catch(fail);
              }
            : null
        }
        onSelect={() => {
          const first = menu?.key;
          setMenu(null);
          setSelecting(true);
          setPicked(first ? [first] : []);
        }}
        onDeleteMe={
          menu && menu.kind !== 'page'
            ? () => {
                const target = menu.target;
                setMenu(null);
                deleteForMe(target).catch(fail);
              }
            : null
        }
        onDeleteAll={
          menu && menu.kind !== 'page' && canUnsend({ mine: menu.mine, state: menu.state })
            ? () => {
                const target = menu.target;
                setMenu(null);
                deleteForEveryone(id, target).catch(fail);
              }
            : null
        }
        onReport={
          menu && !menu.mine
            ? () => {
                setReporting(menu);
                setMenu(null);
              }
            : null
        }
        onClose={() => setMenu(null)}
      />
      <ReportSheet
        visible={reporting !== null}
        mode="report"
        personId={id}
        name={name}
        excerpt={reporting ? `${reporting.kind}${reporting.at ? ` · ${reporting.at}` : ''}: ${reporting.kind === 'song' && reporting.song ? `${reporting.song.title} · ${reporting.song.artist}` : reporting.line}` : null}
        onClose={() => setReporting(null)}
        onBlocked={() => router.dismissTo('/shared')}
      />
      <SnippetSheet
        visible={snippet !== null && replacePhoto === null}
        title={`${name} & ${myName}`}
        bubbles={snippet ?? []}
        onAdd={(b64: string) => {
          sharingRepository
            .saveSnapshot(b64)
            .then((uri) => saveSnippet(uri, false))
            .catch(fail);
        }}
        onClose={() => setSnippet(null)}
      />
      <ConfirmSheet
        visible={replacePhoto !== null}
        title="Today's page has a photo"
        message="Put these there instead? The photo on today's page is replaced."
        confirmLabel="Replace it"
        confirmIcon="image-outline"
        onConfirm={() => {
          if (replacePhoto) void saveSnippet(replacePhoto, true);
        }}
        onCancel={() => setReplacePhoto(null)}
      />
    </Animated.View>
    </GestureDetector>
    </>
  );
}

/** A song message's body (JSON) → the song, or null if it can't be read. */
function songFrom(body: string): Song | null {
  try {
    return parseSong(JSON.parse(body));
  } catch {
    return null;
  }
}

interface Item {
  key: string;
  /** What a reaction is on: the page's gift id or the message's id (the same on both phones). */
  target: string;
  kind: 'page' | 'text' | 'voice' | 'song';
  /** A song message's song (lib/song.ts). */
  song?: Song | null;
  mine: boolean;
  at: string;
  date: string | null;
  line: string;
  photo: string | null;
  voiceUri: string | null;
  voiceWave: number[] | null;
  voiceMs: number | null;
  hasVoice: boolean;
  unread: boolean;
  foot: string;
  icon: IconName | null;
  iconOn: boolean;
  /** A message's state (for delete for everyone), or 'page'. */
  state: string;
  label: string;
  open: (() => void) | null;
}

/** A page as a little square: its photo, or paper with a page or tape icon. */
function MemoryTile({ item, size }: { item: Item; size: number }) {
  const { colors } = useTheme();
  return item.photo ? (
    <Image source={{ uri: item.photo }} style={{ width: size, height: size, borderRadius: 6 }} contentFit="cover" />
  ) : (
    <View style={{ width: size, height: size, borderRadius: 6, backgroundColor: withAlpha(colors.ink, 0.07), alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={item.hasVoice ? 'recording-outline' : 'document-text-outline'} size={size * 0.4} color={colors.inkMuted} />
    </View>
  );
}

/** Memory mode: a page as a big, softly tilted keepsake card (the photo or its words, the day, who gave it). */
function MemoryCard({ item, tilt, who }: { item: Item; tilt: number; who: string }) {
  const theme = useTheme();
  const { colors, typography, spacing } = theme;
  return (
    <View
      style={{
        width: '86%',
        alignSelf: item.mine ? 'flex-end' : 'flex-start',
        padding: spacing.md,
        paddingBottom: spacing.lg,
        borderRadius: 6,
        backgroundColor: mixHex(colors.panel, colors.gilt, item.mine ? 0.18 : 0.06),
        transform: [{ rotate: `${tilt}deg` }],
        boxShadow: theme.shadow(undefined, 2),
        gap: spacing.sm,
      }}
    >
      {item.photo ? (
        <Image source={{ uri: item.photo }} style={{ width: '100%', aspectRatio: 1, borderRadius: 3 }} contentFit="cover" />
      ) : (
        <Text numberOfLines={6} style={[typography.hand, { color: colors.inkBlue, fontSize: 22, lineHeight: 29 }]}>
          {item.line}
        </Text>
      )}
      <Text style={[typography.hand, { color: colors.ink, fontSize: 19, lineHeight: 24, textAlign: 'center', alignSelf: 'stretch' }]}>
        {`${item.date ? formatDisplayDate(item.date) : 'a page'} · from ${who} `}
      </Text>
    </View>
  );
}

/**
 * One thing in the thread, as a chat bubble: theirs on the left on plain paper with its corner tucked in at the bottom
 * left, yours on the right washed in gilt with its corner tucked in at the bottom right. Paper stays light, so the
 * words are ink in both tones.
 */
const arrive = FadeInDown.duration(230).easing(EASE_OUT);

function Bubble({ fresh, mine, onPress, onLongPress, picked, label, bare = false, children }: { fresh: boolean; mine: boolean; onPress: (() => void) | null; onLongPress: (() => void) | null; picked: boolean | null; label: string; bare?: boolean; children: ReactNode }) {
  const theme = useTheme();
  const { colors, spacing } = theme;
  const body = (
    <View
      // Bare (a song): no bubble round it, just the record on the page (a ring only while it's picked).
      style={bare ? { padding: spacing.xs, borderRadius: 16, borderWidth: picked ? 2 : 0, borderColor: colors.onDesk } : {
        padding: spacing.sm,
        borderRadius: 16,
        borderBottomLeftRadius: mine ? 16 : 4,
        borderBottomRightRadius: mine ? 4 : 16,
        backgroundColor: mine ? mixHex(colors.panel, colors.gilt, 0.32) : colors.panel,
        borderWidth: picked ? 2 : 1,
        borderColor: picked ? colors.ink : mine ? withAlpha(colors.gilt, 0.55) : withAlpha(colors.ink, 0.12),
        boxShadow: theme.shadow(undefined, 1),
      }}
    >
      {children}
      {/* Picking bubbles to quote: a tick in the corner. */}
      {picked !== null ? (
        <View style={{ position: 'absolute', top: -8, [mine ? 'left' : 'right']: -8, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: picked ? colors.ink : colors.panel, borderWidth: 1, borderColor: colors.ink }}>
          {picked ? <Ionicons name="checkmark" size={14} color={colors.panel} /> : null}
        </View>
      ) : null}
    </View>
  );
  return (
    <Animated.View entering={fresh ? arrive : undefined} style={{ width: '82%', alignSelf: mine ? 'flex-end' : 'flex-start' }}>
      {onPress || onLongPress ? (
        <PressableScale onPress={onPress ?? undefined} onLongPress={onLongPress ?? undefined} delayLongPress={350} accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Long press to add it to today's memory or delete it">
          {body}
        </PressableScale>
      ) : (
        body
      )}
    </Animated.View>
  );
}
