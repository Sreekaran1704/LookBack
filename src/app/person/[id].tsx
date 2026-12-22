import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useImperativeHandle, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, KeyboardAvoidingView, ScrollView, Text, View, StyleSheet, type GestureResponderEvent } from 'react-native';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import Animated, { Easing, FadeInDown, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import type { IconName } from '../../components/Buttons';
import { Composer, MessageMenu, ReactionChips, SnippetSheet, VoiceBubble, type SnippetBubble } from '../../components/Chat';
import { SongCard, SongSheet } from '../../components/Songs';
import { Dust } from '../../components/Dust';
import { FlipItem, dropIn, flyBetween, liftOut, useFlip, useFlipListStyle } from '../../components/FlipList';
import { makeImageFromView, type SkImage } from '@shopify/react-native-skia';
import { parseSong, type Song } from '../../lib/song';
import { DiaryDock } from '../../components/DiaryDock';
import { PersonSeal } from '../../components/PersonSeal';
import { Raster } from '../../components/scrapbook/Raster';
import { PressableScale } from '../../components/PressableScale';
import { ReportSheet } from '../../components/ReportSheet';
import { HAND_TAIL, usePageContentStyle } from '../../components/Screen';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { useStatusPill } from '../../components/StatusPill';
import { entriesRepository, settingsRepository } from '../../data';
import { sharingRepository } from '../../data/sharingRepository';
import { setChatOnScreen } from '../../notifications/live';
import { deleteForEveryone, deleteForMe, seeChat, sendChat, sendScheduledNow } from '../../data/social/postman';
import { useAppOpen } from '../../hooks/useAppOpen';
import { useAllEntries, useProfile, useToday } from '../../hooks/useData';
import { threadLoaded, useGivenPages, useGonePeople, useMessages, usePeople, useReactions, useReceivedLetters } from '../../hooks/useSharing';
import { IMAGE_EXTS, canSaveToToday, canUnsend, imageIsGif, type ImageExt, imageSize, parseGif, reactionsOn, replyText, type Gif, type Reply } from '../../lib/chat';
import { isEmojiCode } from '../../lib/googleEmoji';
import { GifBubble, ReplyQuote, StickerBubble, stickerWords } from '../../components/ChatStickers';
import { WrappedGift } from '../../components/GiftWrap';
import { formatDisplayDate, toLocalDate } from '../../lib/dates';
import { groupByPerson } from '../../lib/sharedPeople';
import { mixHex, useTheme, withAlpha } from '../../theme';
import { EASE_OUT } from '../../components/transitions';
import { messageWord, sentWord } from '../../lib/sentStatus';
import { dustHaptic, holdHaptic, selectHaptic } from '../../lib/haptics';

const fileUri = (path: string | null) => (path ? sharingRepository.fileUri(path) : null);
/** The friend's portrait in the chat's header (small, like a messaging app's). */
const SEAL = 40;
const THUMB = 56;
/** The memories are built this long after the chat has opened, out of sight (hidden, so they cost nothing to draw). */
const MEM_BUILD_MS = 600;
const MEM_BEHIND = 0;
/** The chat crumbling to dust (and gathering back), and when the memories start to fall in. */
const DUST_MS = 1000;
/**
 * The chat's picture for the dust is taken ahead, once the chat has been still this long. Taking it draws the whole
 * chat into a bitmap, so it waits for a real pause, not each gap between flicks (450 ms made scrolling stutter).
 */
const SNAP_AFTER_MS = 1500;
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
  // While the keyboard is up the bar folds away (more room for the chat) and the newest message stays in view; the
  // swipe back is off then, so dragging the cursor along the message box moves the cursor, not the page.
  const [typing, setTyping] = useState(false);
  const open = useAppOpen({ x, y }, threadLoaded(id), !typing);
  const theme = useTheme();
  const { colors, typography, spacing } = theme;
  const content = usePageContentStyle({ thumbBar: true });
  const insets = useSafeAreaInsets();
  const people = usePeople();
  const letters = useReceivedLetters();
  const gone = useGonePeople();
  const reactions = useReactions();
  const { data: entries } = useAllEntries();
  const { data: profile } = useProfile();
  const today = useToday();
  const statusPill = useStatusPill();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  /** Where each message sits in the thread (its target id → y), for jumping to the one a reply answers. */
  const itemY = useRef(new Map<string, number>());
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
  /** The dust layer holds the picture itself, so a new picture redraws only it, never the chat's messages. */
  const dustLayer = useRef<{ set: (image: SkImage) => void } | null>(null);
  const setDust = (image: SkImage) => dustLayer.current?.set(image);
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
        dustHaptic(DUST_MS);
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
  // The message you held: outlined while its sheet is open, and lifted above the sheet if it would be under it.
  const { height: windowH } = useWindowDimensions();
  const scrollY = useRef(0);
  const [liftRoom, setLiftRoom] = useState(0);
  const holdOpen = (it: Item, e: GestureResponderEvent | undefined, sheetH: number, open: (it: Item) => void) => {
    open(it);
    const under = (e?.nativeEvent.pageY ?? 0) - (windowH - sheetH - LIFT_MARGIN);
    if (under <= 0) return;
    // Room at the foot first (the newest message can't scroll any higher), then scroll it into sight.
    setLiftRoom(under);
    requestAnimationFrame(() => requestAnimationFrame(() => scroller.current?.scrollTo({ y: scrollY.current + under, animated: !reduced })));
  };
  const letGo = () => setLiftRoom(0);
  // What sits docked over the chat's foot (the tip, the picking line, the message box): the chat leaves that much room.
  const [dockedH, setDockedH] = useState(0);
  useEffect(() => {
    const keepNewest = () => requestAnimationFrame(() => requestAnimationFrame(() => {
      if (followsNewest.current) scroller.current?.scrollToEnd({ animated: true });
    }));
    const show = Keyboard.addListener('keyboardDidShow', () => { setTyping(true); keepNewest(); });
    const hide = Keyboard.addListener('keyboardDidHide', () => { setTyping(false); keepNewest(); });
    return () => { show.remove(); hide.remove(); };
  }, []);
  // A one-time hint that messages can be held (to react, or to save them on today's page).
  const [hintSeen, setHintSeen] = useState(true);
  useEffect(() => {
    void settingsRepository.getChatSaveHintSeen().then(setHintSeen, () => undefined);
  }, []);
  const seeHint = () => {
    if (hintSeen) return;
    setHintSeen(true);
    void settingsRepository.setChatSaveHintSeen().catch(() => undefined);
  };
  const [problem, setProblem] = useState('');
  /** Their message or page being reported (its words go with the report). */
  const [reporting, setReporting] = useState<Item | null>(null);
  // Looking at the chat: their new messages are read, and their phone hears they've been seen. Not while it is only
  // built ahead of the tap (nobody has looked yet).
  useEffect(() => {
    if (open.shown && messages.some((m) => !m.mine && m.state === 'new')) void seeChat(id);
  }, [messages, id, open.shown]);
  // While this chat is in front, their messages don't pop up as notifications, and the ones waiting go.
  useEffect(() => {
    if (!open.shown || !id) return;
    setChatOnScreen(id);
    return () => setChatOnScreen(null);
  }, [id, open.shown]);

  const group = groupByPerson(people, letters).find((g) => g.id === id) ?? null;
  const person = group?.person ?? null;
  const name = group?.name ?? 'Someone';
  const myName = profile?.name || 'me';
  const notFriends = !!person && !person.friends;
  // Friends chat straight away (both added each other); no page has to pass first.
  const canChat = !!person?.friends;
  /** The message being answered (shown above the box). */
  const [replyTo, setReplyTo] = useState<Item | null>(null);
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
  const ticks: Partial<Record<string, IconName>> = { scheduled: 'alarm-outline', sending: 'time-outline', sent: 'mail-outline', delivered: 'checkmark-done', seen: 'eye-outline', returned: 'time-outline' };
  const chat: Item[] = messages.map((m) => ({
    key: `msg-${m.id}`,
    target: m.id,
    kind: m.kind === 'voice' ? 'voice' : m.kind === 'song' ? 'song' : m.kind === 'sticker' ? 'sticker' : m.kind === 'gif' ? 'gif' : m.kind === 'image' ? 'image' : 'text',
    song: m.kind === 'song' ? songFrom(m.body) : null,
    gifPic: m.kind === 'gif' ? gifFrom(m.body) : m.kind === 'image' ? keyboardPicture(m.body, fileUri(m.voicePath)) : null,
    reply: m.reply ?? null,
    mine: m.mine,
    at: m.at,
    date: null,
    // A gift still wrapped keeps its words out of everything (quotes, labels) until it's unwrapped.
    line: m.opensAt && !m.mine && !m.unwrapped ? '' : m.body,
    photo: null,
    voiceUri: fileUri(m.voicePath),
    voiceWave: m.voiceWave,
    voiceMs: m.voiceMs,
    hasVoice: m.kind === 'voice',
    unread: false,
    // A scheduled one says when it goes ("goes 9:00 pm", "goes Tue 9:00 am").
    foot: m.state === 'scheduled'
      ? `goes ${toLocalDate(new Date(m.at)) === toLocalDate(new Date()) ? '' : `${new Date(m.at).toLocaleDateString([], { weekday: 'short' })} `}${new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
      : new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
    gift: m.opensAt ? { opensAt: m.opensAt, unwrapped: !!m.unwrapped } : null,
    // Only a scheduled one keeps an icon; how far the others got is a word under your newest (Snapchat-style).
    icon: m.mine && m.state === 'scheduled' ? (ticks[m.state] ?? null) : null,
    iconOn: false,
    state: m.state,
    label: m.opensAt && !m.mine && !m.unwrapped ? 'A wrapped gift' : m.kind === 'voice' ? 'A voice message' : m.kind === 'song' ? `A song: ${songFrom(m.body)?.title ?? ''}` : m.kind === 'sticker' ? stickerWords(m.body) : m.kind === 'gif' ? 'A GIF' : m.kind === 'image' ? (imageIsGif(m.body) ? 'A GIF' : 'A sticker') : m.body,
    open: null,
  }));
  // A sticker this app can't draw (not one of Google's emoji) is left out rather than shown as an empty line.
  const thread = [...pages, ...chat.filter((it) => it.kind !== 'sticker' || isEmojiCode(it.line))].sort((a, b) => a.at.localeCompare(b.at));
  // Your newest message says how far it got, in one word: Sending, Sent, Delivered, Opened (updated as ticks arrive).
  const newestMine = [...chat].reverse().find((it) => it.mine && it.state !== 'scheduled');
  if (newestMine) {
    const word = messageWord(newestMine.state as Parameters<typeof messageWord>[0]);
    if (word) newestMine.foot = `${word} · ${newestMine.foot}`;
  }
  /** A reply's quote: who wrote the answered message and a line of it. */
  const quoteFor = (r: Reply) => ({ who: r.by === 'me' ? 'You' : name, text: r.text });
  const startReply = (it: Item) => {
    setReplyTo(it);
  };
  /** What goes with a message sent while answering one. */
  const replyFor = (): Reply | null => replyTo ? { id: replyTo.target, text: replyText(replyTo.kind, replyTo.kind === 'page' ? '' : replyTo.label), by: replyTo.mine ? 'me' : 'you' } : null;
  const sendWithReply = async (send: (reply: Reply | null) => Promise<void>) => {
    const reply = replyFor();
    setReplyTo(null);
    await send(reply);
  };
  const scrollToMessage = (target: string) => {
    const y = itemY.current.get(target);
    if (y != null && shownThread.some((it) => it.target === target)) return void scroller.current?.scrollTo({ y: Math.max(0, y - 80), animated: true });
    // Not loaded yet: load back to it, then go there once it's laid out.
    const at = thread.find((it) => it.target === target)?.at;
    if (!at) return;
    setOldestAt(at);
    setTimeout(() => {
      const there = itemY.current.get(target);
      if (there != null) scroller.current?.scrollTo({ y: Math.max(0, there - 80), animated: true });
    }, 350);
  };
  const memThread = [...pages].sort((a, b) => a.at.localeCompare(b.at));

  const subtitle = !group
      ? 'not on this phone any more'
      : gone.has(id)
        ? 'their account is gone · add them again'
        : notFriends
          ? "hasn't added you back yet · pages go once they do"
          : undefined;

  // Like WhatsApp: a chat opens with only its newest messages built, and older ones load in pages as you scroll up
  // near the top, the view held where it was (building a whole long chat at once is what made opening it slow).
  // `oldestAt` pins the oldest one shown once you've scrolled, so a new message never pushes one out above you.
  const [oldestAt, setOldestAt] = useState<string | null>(null);
  const startAt = oldestAt ?? thread[Math.max(0, thread.length - CHAT_PAGE)]?.at ?? '';
  const shownThread = thread.filter((it) => it.at >= startAt);
  const olderLeft = shownThread.length < thread.length;
  /** Set while older messages are being added above: the content's height before, to keep the view still. */
  const prepending = useRef<number | null>(null);
  const contentH = useRef(0);
  const loadOlder = (count = CHAT_PAGE) => {
    if (!olderLeft || prepending.current !== null) return;
    const first = thread.length - shownThread.length;
    prepending.current = contentH.current;
    // If nothing changes size, don't stay stuck waiting for it.
    setTimeout(() => { prepending.current = null; }, 1000);
    setOldestAt(thread[Math.max(0, first - count)]?.at ?? null);
  };
  /** How many items the thread had when it last scrolled to the newest. */
  const shownCount = useRef(-1);
  // Only what can be shown goes into the picture (not a page no longer in your diary, a wrapped gift, a message not yet sent).
  const savable = (it: Item) => canSaveToToday({ kind: it.kind, available: it.kind !== 'page' || it.mine === false || !!it.open, wrapped: !!it.gift && !it.mine && !it.gift.unwrapped, state: it.state });
  const toggle = (it: Item) => {
    if (!savable(it)) return;
    setPicked((p) => (p.includes(it.key) ? p.filter((k) => k !== it.key) : [...p, it.key]));
  };
  const startSelecting = (first?: Item) => {
    seeHint();
    setSelecting(true);
    setPicked(first && savable(first) ? [first.key] : []);
  };
  const todayHasPhoto = !!entries?.find((e) => e.localDate === today)?.photoPath;
  const stopSelecting = () => {
    setSelecting(false);
    setPicked([]);
  };
  const openSnippet = () => {
    const chosen = thread.filter((t) => picked.includes(t.key) && savable(t));
    if (!chosen.length) return;
    setSnippet(
      chosen.map((t) => ({
        key: t.key,
        mine: t.mine,
        who: t.mine ? myName : name,
        // A sticker or GIF goes into the picture as a word (it can't be drawn offline).
        text: t.kind === 'text' ? t.line : t.kind === 'sticker' ? '🐰 Sticker' : t.kind === 'gif' ? 'GIF' : t.kind === 'image' ? 'Sticker' : null,
        voiceMs: t.voiceMs,
        voiceWave: t.voiceWave,
        page: t.kind === 'page' ? { date: t.date ? formatDisplayDate(t.date) : 'a page', line: t.line, photo: t.photo } : null,
        song: t.kind === 'song' && t.song ? { title: t.song.title, artist: t.song.artist, art: t.song.art, line: t.song.line } : null,
        time: formatDisplayDate(toLocalDate(new Date(t.at))),
      })),
    );
  };
  // The picture of the picked bubbles becomes today's page's photo (the preview has said if it takes an old one's place).
  const saveSnippet = async (uri: string) => {
    try {
      const existing = await entriesRepository.getByDate(today);
      await entriesRepository.saveForDate({ localDate: today, text: existing?.text ?? '', photo: { kind: 'set', sourceUri: uri } });
      setSnippet(null);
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
          {/* The face is one painted picture (cached): as live SVG it cost 73 ms frames as the chat opened (2026-12-15). */}
          <PersonSeal name={group.name} portrait={group.portrait} size={SEAL} hole={colors.desk} painted />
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
        {/* Their name and portrait stay at the top while the chat scrolls under them, like a messaging app. */}
        {/* Compact, like a messaging app (2026-12-15: the big title and stamp left little room for the conversation). */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: insets.top + spacing.sm, paddingHorizontal: spacing.gutter, paddingBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: withAlpha(colors.gilt, 0.45) }}>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={[typography.heading, { color: colors.giltBright, fontSize: 26, lineHeight: 32 }]}>{name}{HAND_TAIL}</Text>
            {subtitle ? <Text numberOfLines={1} style={[typography.caption, { color: colors.onDeskMuted, fontSize: 15, lineHeight: 20 }]}>{subtitle}</Text> : null}
          </View>
          {emblem}
        </View>
        <ScrollView
          ref={scroller}
          style={{ flex: 1 }}
          contentContainerStyle={[content, { paddingTop: spacing.lg, paddingBottom: (content.paddingBottom as number ?? 0) + dockedH }]}
          keyboardShouldPersistTaps="handled"
          onScroll={({ nativeEvent }) => {
            scrollY.current = nativeEvent.contentOffset.y;
            // Near the top: the next page of older messages.
            if (open.ready && !memoryMode && userScrolled.current && nativeEvent.contentOffset.y < nativeEvent.layoutMeasurement.height * 0.75) loadOlder();
            if (userScrolled.current) followsNewest.current = nativeEvent.contentSize.height - nativeEvent.layoutMeasurement.height - nativeEvent.contentOffset.y <= 24;
          }}
          onScrollBeginDrag={() => { userScrolled.current = true; snap.current = null; if (!oldestAt && startAt) setOldestAt(startAt); }}
          onScrollEndDrag={() => takeSnapLater()}
          onMomentumScrollEnd={() => takeSnapLater()}
          scrollEventThrottle={32}
          onContentSizeChange={(_w, h) => {
            const before = prepending.current;
            contentH.current = h;
            // Older messages went in above: move down by what they added, so what you were reading stays put.
            if (before !== null && h !== before) {
              prepending.current = null;
              scroller.current?.scrollTo({ y: scrollY.current + (h - before), animated: false });
              return;
            }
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
          <View>
          {thread.length ? (
            <View style={{ gap: spacing.md }}>
              {olderLeft ? <ActivityIndicator color={colors.gilt} style={{ paddingVertical: spacing.sm }} /> : null}
              {shownThread.map((it) =>
                (
                  // Where each one sits, so tapping a reply's quote can scroll to the message it answers.
                  <View key={it.key} onLayout={(e) => { itemY.current.set(it.target, e.nativeEvent.layout.y); }}>
                  <FlipItem flip={chatFlip} id={it.key} layer={it.kind === 'page'}>
                    <Bubble
                      fresh={!reduced && Date.parse(it.at) >= openedAt}
                      mine={it.mine}
                      bare={(it.kind === 'song' && !!it.song) || it.kind === 'sticker' || ((it.kind === 'gif' || it.kind === 'image') && !!it.gifPic)}
                      label={it.label}
                      picked={selecting && savable(it) ? picked.includes(it.key) : null}
                      dimmed={selecting && !savable(it)}
                      held={menu?.key === it.key || reactFor?.key === it.key}
                      // One tap: a page opens, a message gets the reaction bar. Long press: add to today's memory, delete.
                      onPress={selecting ? () => toggle(it) : (it.open ?? (person?.friends ? (e) => holdOpen(it, e, REACT_SHEET_H, setReactFor) : null))}
                      onLongPress={selecting ? null : (e) => { holdHaptic(); seeHint(); holdOpen(it, e, MENU_SHEET_H, setMenu); }}
                      // Drag it to the right to answer it, like WhatsApp.
                      onSwipeReply={canChat && !selecting && it.state !== 'scheduled' ? () => startReply(it) : null}
                    >
                      {it.reply ? <ReplyQuote {...quoteFor(it.reply)} onPress={() => scrollToMessage(it.reply!.id)} /> : null}
                      {it.kind === 'sticker' ? (
                        <StickerBubble name={it.line} />
                      ) : it.kind === 'gif' || it.kind === 'image' ? (
                        // A keyboard sticker (transparent) sits on the page; a GIF gets its rounded frame.
                        it.gifPic ? <GifBubble gif={it.gifPic} plain={it.kind === 'image' && !it.gifPic.title} /> : <Text style={[typography.caption, { color: colors.inkMuted }]}>a GIF</Text>
                      ) : it.kind === 'text' && it.gift ? (
                        <WrappedGift opensAt={it.gift.opensAt} mine={it.mine} unwrapped={it.gift.unwrapped} name={name}
                          onUnwrap={() => void sharingRepository.unwrap(it.target).catch(fail)}>
                          <Text style={[typography.print, { color: colors.ink, fontSize: 16, lineHeight: 22 }]}>{it.line}</Text>
                        </WrappedGift>
                      ) : it.kind === 'text' ? (
                        // Upright print: the handwriting face was hard to read in a chat (2026-12-15).
                        <Text style={[typography.print, { color: colors.ink, fontSize: 16, lineHeight: 22 }]}>{it.line}</Text>
                      ) : it.kind === 'voice' ? (
                        <VoiceBubble uri={it.voiceUri} wave={it.voiceWave} ms={it.voiceMs} from={it.mine ? null : { name, portrait: group?.portrait ?? null }} to={name} />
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
                        <Text numberOfLines={1} style={[typography.caption, { color: (it.kind === 'song' && it.song) || it.kind === 'sticker' || it.kind === 'gif' || it.kind === 'image' ? colors.onDeskMuted : colors.inkMuted, fontSize: 13, lineHeight: 17, flex: 1, textAlign: 'right' }]}>
                          {it.foot}
                        </Text>
                        {it.icon ? <Ionicons name={it.icon} size={15} color={it.iconOn ? colors.wine : it.kind === 'song' && it.song ? colors.onDeskMuted : colors.inkMuted} /> : null}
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
                  </View>
                ),
              )}
            </View>
          ) : group ? (
            <Text style={[typography.caption, { color: colors.onDeskMuted, textAlign: 'center', alignSelf: 'stretch' }]}>
              Say hello: theirs on the left, yours on the right.
            </Text>
          ) : null}
          {problem ? (
            <Text accessibilityRole="alert" style={[typography.print, { color: colors.onDesk }]}>
              {problem}
            </Text>
          ) : null}
          {/* Room to lift a held message above its sheet. */}
          {liftRoom ? <View style={{ height: liftRoom }} /> : null}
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
              {/* The name on the left, the portrait on the right, like the chat's own header (the user's ask, 2026-12-15). */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xl }}>
                <Text numberOfLines={1} style={[typography.heading, { color: colors.giltBright, fontSize: 26, lineHeight: 32, flex: 1 }]}>{`You & ${name}`}{HAND_TAIL}</Text>
                {emblem}
              </View>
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
            </ScrollView>
          </Animated.View>
        ) : null}
        {chatSize.w ? <DustLayer ref={dustLayer} width={chatSize.w} height={chatSize.h} progress={dustP} style={dustStyle} /> : null}
        {/* Docked over the chat's foot (the tip, the picking line, the message box): inside the chat's column, not
            hung above the bar's dock, so Android hands touches to the text box (outside its parent's bounds a tap only
            focused it: the cursor never moved to where you tapped or dragged it). */}
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 10 }}>
          {/* Not in memory mode: the message box lifts out of the column there, and nothing may re-render the chat mid-switch. */}
          <View onLayout={(e) => { if (!memoryMode) setDockedH(Math.round(e.nativeEvent.layout.height)); }}>
          {selecting ? (
            <Text style={[typography.caption, { color: colors.onDesk, textAlign: 'center', alignSelf: 'stretch', paddingVertical: spacing.sm, backgroundColor: colors.desk }]}>
              {"Pick messages: they're saved as a picture on today's diary page "}
            </Text>
          ) : null}
          {/* Once: messages can be held. Gone after a long press, Save chat, or its ✕. */}
          {!hintSeen && open.ready && canChat && !selecting && !memoryMode && thread.some(savable) ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginHorizontal: spacing.gutter, marginBottom: spacing.sm, paddingVertical: spacing.xs, paddingLeft: spacing.md,
              borderRadius: 12, borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(colors.gilt, 0.5), backgroundColor: mixHex(colors.desk, colors.gilt, 0.14) }}>
              <Ionicons name="hand-left-outline" size={16} color={colors.giltBright} />
              <Text style={[typography.caption, { color: colors.onDesk, flex: 1 }]}>{"Hold a message to react, or to save it on today's page "}</Text>
              <PressableScale onPress={seeHint} hitSlop={8} accessibilityRole="button" accessibilityLabel="Hide this tip" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="close" size={16} color={colors.onDeskMuted} />
              </PressableScale>
            </View>
          ) : null}
          {/* The message box, once a page has passed between you (and you're friends). */}
          {/* (Built after the page has opened: its text box and recorder are the heaviest part of the first frame.) */}
          {/* Kept built and the same size in memory mode, only invisible and lifted out of the column: building it
              again cost the way back its first frame, and folding it made Android re-measure its text box. */}
          {open.ready && canChat && !selecting ? (
            <View pointerEvents={memoryMode ? 'none' : 'auto'} style={memoryMode ? { position: 'absolute', left: 0, right: 0, bottom: 0, opacity: 0 } : null}>
            <Composer onSendText={(text, options) => sendWithReply((reply) => sendChat(id, { kind: 'text', text, sendAt: options?.sendAt, opensAt: options?.opensAt }, reply)).then(() => true, (error) => { fail(error); return false; })}
              onSendVoice={(v) => void sendWithReply((reply) => sendChat(id, { kind: 'voice', uri: v.uri, ms: v.ms, wave: v.wave }, reply)).catch(fail)}
              onSong={() => setSongs(true)}
              onPicture={(p) => {
                const ext = pictureExt(p.mime);
                if (ext) void sendWithReply((reply) => sendChat(id, { kind: 'image', uri: p.uri, w: p.width, h: p.height, ext }, reply)).catch(fail);
              }}
              replying={replyTo ? { who: replyTo.mine ? 'yourself' : name, text: replyText(replyTo.kind, replyTo.kind === 'page' ? '' : replyTo.label) } : null}
              onCancelReply={() => setReplyTo(null)} />
            </View>
          ) : null}
          </View>
        </View>
        </View>
        <DiaryDock
          folded={typing}
          actions={
            selecting
              ? [
                  { key: 'cancel', label: 'Cancel', icon: 'close', onPress: stopSelecting },
                  { key: 'quote', label: picked.length ? `Add ${picked.length}` : 'Add', icon: 'bookmark-outline', primary: colors.primary, disabled: !picked.length, accessibilityLabel: "Add the picked ones to today's memory", onPress: openSnippet },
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
                  // The way in that doesn't need a long press: pick messages to save as a picture on today's page.
                  ...(!memoryMode && thread.some(savable)
                    ? [{ key: 'save', label: 'Save chat', icon: 'bookmark-outline' as const, accessibilityLabel: "Save chat: pick messages to keep on today's diary page", onPress: () => startSelecting() }]
                    : []),
                ]
          }
        />
      </KeyboardAvoidingView>
      <SongSheet visible={songs} name={name} onClose={() => setSongs(false)} onSend={(song) => void sendChat(id, { kind: 'song', song }).catch(fail)} />
      {/* One tap on a message: react. */}
      <MessageMenu
        visible={!!reactFor}
        current={reactFor ? (reactionsOn(reactFor.target, reactions).find((r) => r.from === 'me')?.emoji ?? null) : null}
        onReact={(emoji: string) => {
          const target = reactFor?.target;
          setReactFor(null);
          letGo();
          if (target) sendChat(id, { kind: 'react', target, emoji }).catch(fail);
        }}
        onSelect={null}
        onDeleteMe={null}
        onDeleteAll={null}
        onClose={() => { setReactFor(null); letGo(); }}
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
        onReply={canChat && menu && menu.state !== 'scheduled' ? () => { const it = menu; setMenu(null); letGo(); startReply(it); } : null}
        onSendNow={menu?.state === 'scheduled' ? () => {
          const target = menu.target;
          setMenu(null);
          sendScheduledNow(target).catch(fail);
        } : null}
        onSelect={menu?.state === 'scheduled' ? null : () => {
          const first = menu ?? undefined;
          setMenu(null);
          letGo();
          startSelecting(first);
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
          menu && menu.kind !== 'page' && menu.state !== 'scheduled' && canUnsend({ mine: menu.mine, state: menu.state })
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
        onClose={() => { setMenu(null); letGo(); }}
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
        visible={snippet !== null}
        title={`${name} & ${myName}`}
        bubbles={snippet ?? []}
        replaces={todayHasPhoto}
        onAdd={(b64: string) => {
          sharingRepository
            .saveSnapshot(b64)
            .then((uri) => saveSnippet(uri))
            .catch(fail);
        }}
        onClose={() => setSnippet(null)}
      />
    </Animated.View>
    </GestureDetector>
    </>
  );
}

/** A song message's body (JSON) → the song, or null if it can't be read. */
/** The kind of file a keyboard picture is, from its type (null: not one we send). */
function pictureExt(mime: string): ImageExt | null {
  const ext = mime === 'image/jpeg' ? 'jpg' : mime.replace('image/', '');
  return IMAGE_EXTS.find((e) => e === ext) ?? null;
}

/** A keyboard picture as something GifBubble draws (a GIF keeps the title 'gif', so it gets its frame). */
function keyboardPicture(body: string, uri: string | null): Gif | null {
  const size = imageSize(body);
  return size && uri ? { url: uri, w: size.w, h: size.h, title: imageIsGif(body) ? 'gif' : '' } : null;
}

function gifFrom(body: string): Gif | null {
  try {
    return parseGif(JSON.parse(body));
  } catch {
    return null;
  }
}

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
  kind: 'page' | 'text' | 'voice' | 'song' | 'sticker' | 'gif' | 'image';
  /** A song message's song (lib/song.ts). */
  song?: Song | null;
  /** A GIF message's picture. */
  gifPic?: Gif | null;
  /** The message this one answers. */
  reply?: Reply | null;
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
  /** A time bomb: wrapped like a gift until `opensAt` (null while yours waits to be sent). */
  gift?: { opensAt: string; unwrapped: boolean } | null;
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
      <Text style={[typography.caption, { color: colors.ink, textAlign: 'center', alignSelf: 'stretch' }]}>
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

/** A held message's sheet (menu, or reactions only), for lifting the message above it. */
const MENU_SHEET_H = 380;
const REACT_SHEET_H = 110;
const LIFT_MARGIN = 56;

/** How far a message is dragged to the right before letting go answers it. */
const REPLY_PULL = 64;
/** Messages built at a time, like WhatsApp's pages (the newest first, older as you scroll up). */
const CHAT_PAGE = 30;
/** The furthest it follows the finger. */
const REPLY_MAX = 96;

/**
 * Drag a message to the right to reply (like WhatsApp): it follows the finger (with a little resistance), a reply
 * arrow fades in behind it, a tick when it's far enough, and letting go there opens the reply strip; it slides back
 * either way, with no bounce. Only a rightward drag starts it (a scroll or a leftward drag passes through), and it starts sooner than
 * the page's swipe back, which still works from the space between messages.
 */
function SwipeToReply({ onReply, children }: { onReply: () => void; children: ReactNode }) {
  const { colors } = useTheme();
  const x = useSharedValue(0);
  const armed = useSharedValue(false);
  const pan = usePanGesture({
    activeOffsetX: 12,
    failOffsetX: -10,
    failOffsetY: [-14, 14],
    onUpdate: (e) => {
      const t = Math.max(0, e.translationX);
      // Follows the finger at first, then drags behind it.
      const shown = t < REPLY_PULL ? t : REPLY_PULL + (REPLY_MAX - REPLY_PULL) * (1 - Math.exp(-(t - REPLY_PULL) / 60));
      x.set(shown);
      const past = shown >= REPLY_PULL;
      if (past !== armed.get()) {
        armed.set(past);
        if (past) scheduleOnRN(selectHaptic);
      }
    },
    onDeactivate: (e) => {
      if (armed.get() && !e.canceled) scheduleOnRN(onReply);
      armed.set(false);
      // Slides back, no bounce (the user's call).
      x.set(withTiming(0, { duration: 180, easing: EASE_OUT }));
    },
  });
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const arrow = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), [16, REPLY_PULL], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(x.get(), [16, REPLY_PULL, REPLY_MAX], [0.5, 1, 1.12], 'clamp') }],
  }));
  return (
    <GestureDetector gesture={pan}>
      <View>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, justifyContent: 'center' }, arrow]}>
          <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.gilt, 0.3) }}>
            <Ionicons name="arrow-undo" size={18} color={colors.giltBright} />
          </View>
        </Animated.View>
        <Animated.View style={moving}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}

function Bubble({ fresh, mine, onPress, onLongPress, onSwipeReply = null, picked, held = false, dimmed = false, label, bare = false, children }: {
  fresh: boolean;
  /** Dragged to the right past `REPLY_PULL`: answer it. */
  onSwipeReply?: (() => void) | null;
  mine: boolean;
  onPress: ((e: GestureResponderEvent) => void) | null;
  onLongPress: ((e: GestureResponderEvent) => void) | null;
  picked: boolean | null;
  /** Its sheet is open: outlined in gilt, so you can see which one you held. */
  held?: boolean;
  /** Picking, and this one can't be picked (a page no longer in your diary): faded, no tick. */
  dimmed?: boolean;
  label: string;
  bare?: boolean;
  children: ReactNode;
}) {
  const theme = useTheme();
  const { colors, spacing } = theme;
  const body = (
    <View
      // Bare (a song): no bubble round it, just the record on the page (a ring only while it's picked).
      style={bare ? { padding: spacing.xs, borderRadius: 16, borderWidth: picked || held ? 2 : 0, borderColor: held ? colors.giltBright : colors.onDesk, opacity: dimmed ? 0.45 : 1 } : {
        padding: spacing.sm,
        opacity: dimmed ? 0.45 : 1,
      }}
    >
      {/* The bubble's paper, still, as a texture under the words: its blurred shadow with uneven corners (the tail) is
          drawn through a software mask, and drawn live it was re-made and uploaded every frame of a scroll
          (2026-12-15 trace). What's inside (a playing wave, a countdown) stays live on top. */}
      {bare ? null : (
        <Raster style={StyleSheet.absoluteFill}>
          <View style={{
            flex: 1,
            borderRadius: 16,
            borderBottomLeftRadius: mine ? 16 : 4,
            borderBottomRightRadius: mine ? 4 : 16,
            backgroundColor: mine ? mixHex(colors.panel, colors.gilt, 0.32) : colors.panel,
            borderWidth: picked || held ? 2 : 1,
            borderColor: held ? colors.giltBright : picked ? colors.ink : mine ? withAlpha(colors.gilt, 0.55) : withAlpha(colors.ink, 0.12),
            boxShadow: theme.shadow(undefined, 1),
          }} />
        </Raster>
      )}
      {children}
      {/* Picking bubbles to quote: a tick in the corner. */}
      {picked !== null ? (
        <View style={{ position: 'absolute', top: -8, [mine ? 'left' : 'right']: -8, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: picked ? colors.ink : colors.panel, borderWidth: 1, borderColor: colors.ink }}>
          {picked ? <Ionicons name="checkmark" size={14} color={colors.panel} /> : null}
        </View>
      ) : null}
    </View>
  );
  const pressable = onPress || onLongPress ? (
    <PressableScale onPress={onPress ?? undefined} onLongPress={onLongPress ?? undefined} delayLongPress={350} accessibilityRole="button" accessibilityLabel={label}
      accessibilityHint={onSwipeReply ? 'Drag right to reply. Long press to react, reply, add it to today\'s memory or delete it' : "Long press to react, add it to today's memory or delete it"}>
      {body}
    </PressableScale>
  ) : (
    body
  );
  return (
    <Animated.View entering={fresh ? arrive : undefined} style={{ width: '82%', alignSelf: mine ? 'flex-end' : 'flex-start' }}>
      {onSwipeReply ? <SwipeToReply onReply={onSwipeReply}>{pressable}</SwipeToReply> : pressable}
    </Animated.View>
  );
}

/**
 * The chat's picture crumbling to dust, laid over it (kept just above nothing so it is ready). It keeps the picture in
 * its own state: as the chat page's state, each new picture re-rendered every message (a 28 ms frame after a scroll).
 */
function DustLayer({ ref, width, height, progress, style }: {
  ref: Ref<{ set: (image: SkImage) => void } | null>;
  width: number; height: number; progress: SharedValue<number>; style: ReturnType<typeof useAnimatedStyle>;
}) {
  const [image, setImage] = useState<SkImage | null>(null);
  useImperativeHandle(ref, () => ({ set: setImage }), []);
  if (!image) return null;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Dust image={image} width={width} height={height} progress={progress} />
    </Animated.View>
  );
}
