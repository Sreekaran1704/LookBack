import { problemLine } from '../../lib/problems';
import { GestureDetector } from 'react-native-gesture-handler';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { router } from '../../lib/router';
import { useEffect, useImperativeHandle, useRef, useState, type ComponentRef, type Ref } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, Pressable, ScrollView, Text, View, StyleSheet, type GestureResponderEvent, type TextInput } from 'react-native';
import { KeyboardRoom } from '../../components/KeyboardRoom';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import type { IconName } from '../../components/Buttons';
import { Composer, MessageMenu, ReactionChips, SnippetSheet, VoiceBubble, type SnippetBubble } from '../../components/Chat';
import { Bubble, DayLine, DockNote, LetterNote, NewLine, NewPhoneLine, Told, OldPhoneNote, SaidWhen, SaidWords, ToNewest, useThreadWidth, type ToNewestHandle } from '../../components/ChatThread';
import { ProblemLine } from '../../components/ProblemLine';
import { InviteButton, LoveInvite, useInviteInTalk } from '../../components/Couple';
import { useCouple } from '../../hooks/useCouple';
import { coupleLine, loveMoments, toldOnce } from '../../lib/couple';
import { dayWords, firstNew, layTalk } from '../../lib/talk';
import { SongCard, SongSheet } from '../../components/Songs';
import { Dust } from '../../components/Dust';
import { FlipItem, dropIn, flyBetween, liftOut, useFlip, useFlipListStyle } from '../../components/FlipList';
import { makeImageFromView, type SkImage } from '@shopify/react-native-skia';
import { gifFrom, keyboardPicture, songFrom } from '../../lib/messageBody';
import type { Song } from '../../lib/song';
import { DiaryDock } from '../../components/DiaryDock';
import { PersonSeal } from '../../components/PersonSeal';
import { PressableScale } from '../../components/PressableScale';
import { ReportSheet } from '../../components/ReportSheet';
import { HAND_TAIL, usePageContentStyle } from '../../components/Screen';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { useStatusPill } from '../../components/StatusPill';
import { entriesRepository, settingsRepository } from '../../data';
import { sharingRepository } from '../../data/sharingRepository';
import { setChatOnScreen } from '../../notifications/live';
import { deleteForEveryone, deleteForMe, itsThem, seeChat, sendChat, sendScheduledNow } from '../../data/social/postman';
import { useAppOpen } from '../../hooks/useAppOpen';
import { useAllEntries, useProfile, useToday } from '../../hooks/useData';
import { threadLoaded, useGivenPages, useGonePeople, useLoveMoments, useMessages, useMovedAt, useOldPhones, usePeople, useReactions, useReceivedLetters } from '../../hooks/useSharing';
import { IMAGE_EXTS, canSaveToToday, canUnsend, imageIsGif, type ImageExt, reactionsOn, replyText, type Gif, type Reply } from '../../lib/chat';
import { isEmojiCode } from '../../lib/googleEmoji';
import { GifBubble, ReplyQuote, StickerBubble, stickerWords } from '../../components/ChatStickers';
import { WrappedGift } from '../../components/GiftWrap';
import { clockTime, formatDisplayDate, toLocalDate } from '../../lib/dates';
import { groupByPerson } from '../../lib/sharedPeople';
import { useTheme, withAlpha } from '../../theme';
import { EASE_OUT } from '../../components/transitions';
import { messageWord, sentWord } from '../../lib/sentStatus';
import { dustHaptic, holdHaptic } from '../../lib/haptics';

const fileUri = (path: string | null) => (path ? sharingRepository.fileUri(path) : null);
/** The friend's portrait in the chat's header (small, like a messaging app's). */
const SEAL = 40;
/** A letter's lines on its big card in Letters. */
const CARD_LINES = 6;
/** A held message is lifted this far clear of its sheet. */
const LIFT_MARGIN = 56;
/** Messages built at a time, like WhatsApp's pages (the newest first, older as you scroll up). */
const CHAT_PAGE = 30;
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

/** The empty message box's height as last drawn: a chat keeps its place free before the box itself is built. */
let boxHeight: number | null = null;

/**
 * Your conversation with one friend (`components/ChatThread.tsx` has its parts, `lib/talk.ts` its days and turns). What was said leads, then answering it; their name, the
 * times and the controls step back. Letters you gave each other lie in it as paper, sealed until opened. A tap reacts, a drag to the right replies, a hold has everything
 * else. Letters in the bar clears the words away and leaves only the letters, bigger.
 */
export default function PersonScreen() {
  const { id, x, y, invite: invited } = useLocalSearchParams<{ id: string; x?: string; y?: string; invite?: string }>();
  // Slides in like a messaging app, whole: it waits (briefly) for the thread so nothing pops in after.
  const messages = useMessages(id);
  const moments = useLoveMoments(id);
  const couple = useCouple();
  const invite = useInviteInTalk(id, invited === '1');
  const given = useGivenPages(id);
  // While the keyboard is up the bar folds away (more room for the chat) and the newest message stays in view; the
  // swipe back is off then, so dragging the cursor along the message box moves the cursor, not the page.
  const [typing, setTyping] = useState(false);
  const open = useAppOpen({ x, y }, threadLoaded(id), !typing);
  const theme = useTheme();
  const { colors, typography, spacing, control } = theme;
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
  /** The way back down, shown while you read further up. */
  const toNewest = useRef<ToNewestHandle | null>(null);
  const box = useRef<ComponentRef<typeof TextInput>>(null);
  const room = useThreadWidth();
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
  // That room is there only while a message is held, whichever way its sheet closes: Delete used to leave it behind, and the chat hung above an empty gap (2026-12-24).
  const [heldRoom, setHeldRoom] = useState(0);
  const liftRoom = menu || reactFor ? heldRoom : 0;
  const heldAt = useRef(0);
  const holdOpen = (it: Item, e: GestureResponderEvent | undefined, open: (it: Item) => void) => {
    heldAt.current = e?.nativeEvent.pageY ?? 0;
    setHeldRoom(0);
    open(it);
  };
  /** Its sheet says how tall it is: what you held is lifted clear of it. */
  const liftAbove = (sheetH: number) => {
    const under = heldAt.current - (windowH - sheetH - LIFT_MARGIN);
    if (under <= 0 || liftRoom) return;
    // Room at the foot first (the newest message can't scroll any higher), then scroll it into sight.
    setHeldRoom(under);
    requestAnimationFrame(() => requestAnimationFrame(() => scroller.current?.scrollTo({ y: scrollY.current + under, animated: !reduced })));
  };
  // What sits docked over the chat's foot (the tip, the picking line, the message box): the chat leaves that much room.
  const [measuredDock, setDockedH] = useState<number | null>(null);
  // Two frames later: Android runs a scroll before it lays out what just grew, and would stop short of it.
  const stayAtNewest = (animated: boolean) => requestAnimationFrame(() => requestAnimationFrame(() => {
    if (followsNewest.current) scroller.current?.scrollToEnd({ animated });
  }));
  useEffect(() => {
    const keepNewest = () => stayAtNewest(true);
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
  const oldPhone = useOldPhones().has(id);
  const movedAt = useMovedAt(id);
  const notFriends = !!person && !person.friends;
  // Friends chat straight away (both added each other); no page has to pass first.
  const canChat = !!person?.friends;
  // The box is built only once the page is in: until then its place is kept, so the newest message never slides under it.
  const dockedH = measuredDock ?? (canChat ? boxHeight ?? control.height + spacing.xs * 2 : 0);
  /** The message being answered (shown above the box). */
  const [replyTo, setReplyTo] = useState<Item | null>(null);
  const fail = (e: unknown) => setProblem(problemLine('message', e));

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
        words: l.body,
        photo: fileUri(l.photoPath),
        voiceUri: null,
        voiceWave: null,
        voiceMs: null,
        hasVoice: !!l.voicePath,
        unread: !l.openedAt,
        foot: clockTime(l.receivedAt),
        icon: null,
        state: 'page',
        label: `Open the letter ${name} gave you, from ${formatDisplayDate(l.memoryDate)}`,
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
        line: entry ? entry.text.split('\n')[0] || (entry.photoPath ? 'a photo' : 'a recording') : 'Since torn out',
        words: entry?.text ?? '',
        lost: !entry,
        photo: fileUri(entry?.photoPath ?? null),
        voiceUri: null,
        voiceWave: null,
        voiceMs: null,
        hasVoice: !!entry?.voicePath,
        unread: false,
        foot: `${how} · ${clockTime(g.givenAt)}`,
        icon: null,
        state: 'page',
        label: `Open your letter from ${date ? formatDisplayDate(date) : 'that day'}`,
        open: entry ? () => router.push(`/memory/${entry.id}`) : null,
      };
    }),
  ];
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
      ? `goes ${toLocalDate(new Date(m.at)) === toLocalDate(new Date()) ? '' : `${new Date(m.at).toLocaleDateString([], { weekday: 'short' })} `}${clockTime(m.at)}`
      : clockTime(m.at),
    gift: m.opensAt ? { opensAt: m.opensAt, unwrapped: !!m.unwrapped } : null,
    // Only a scheduled one keeps an icon; how far the others got is a word under your newest (Snapchat-style).
    icon: m.mine && m.state === 'scheduled' ? 'time-outline' : null,
    state: m.state,
    label: m.opensAt && !m.mine && !m.unwrapped ? 'A wrapped gift' : m.kind === 'voice' ? 'A voice message' : m.kind === 'song' ? `A song: ${songFrom(m.body)?.title ?? ''}` : m.kind === 'sticker' ? stickerWords(m.body) : m.kind === 'gif' ? 'A GIF' : m.kind === 'image' ? (imageIsGif(m.body) ? 'A GIF' : 'A sticker') : m.body,
    open: null,
  }));
  // A sticker this app can't draw (not one of Google's emoji) is left out rather than shown as an empty line.
  const told: Item[] = loveMoments(moments, couple, id).flatMap((m) => {
    const line = coupleLine(m.act, m.mine, name);
    return line ? [{ key: `love-${m.id}`, target: m.id, kind: 'love' as const, mine: m.mine, at: m.at, date: null, line, photo: null, voiceUri: null, voiceWave: null, voiceMs: null, hasVoice: false, unread: false, foot: '', icon: m.act === 'cancel' || m.act === 'end' ? 'heart-dislike-outline' as const : m.act === 'miss' ? 'heart' as const : 'heart-outline' as const, state: 'love', label: line, open: null }] : [];
  });
  const thread = toldOnce([...pages, ...told, ...chat.filter((it) => it.kind !== 'sticker' || isEmojiCode(it.line))].sort((a, b) => a.at.localeCompare(b.at)));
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
    setProblem('');
    await send(reply);
  };
  const scrollToMessage = (target: string) => {
    // Off to an older one: nothing may pull you back down.
    followsNewest.current = false;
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
      ? 'This person isn’t on your phone any more.'
      : gone.has(id)
        ? 'Their account is gone. Add them again to write.'
        : notFriends
          ? `Your letters reach ${name} once they add you back.`
          : undefined;

  // Like WhatsApp: a chat opens with only its newest messages built, and older ones load in pages as you scroll up
  // near the top, the view held where it was (building a whole long chat at once is what made opening it slow).
  // `oldestAt` pins the oldest one shown once you've scrolled, so a new message never pushes one out above you.
  const [oldestAt, setOldestAt] = useState<string | null>(null);
  const startAt = oldestAt ?? thread[Math.max(0, thread.length - CHAT_PAGE)]?.at ?? '';
  const shownThread = thread.filter((it) => it.at >= startAt);
  const olderLeft = shownThread.length < thread.length;
  const places = layTalk(shownThread.map((it) => ({ key: it.key, mine: it.mine, at: it.at, alone: it.kind === 'page' || it.kind === 'love' || it.state === 'scheduled' })), new Date());
  // Where what's new starts, as it was when you came in (looking at them makes them read), until you answer.
  const [newFrom, setNewFrom] = useState<string | null>();
  if (messages.length && (newFrom === undefined || !open.shown)) {
    const from = firstNew(messages.map((m) => ({ key: `msg-${m.id}`, fresh: !m.mine && m.state === 'new' })));
    if (from !== newFrom) setNewFrom(from);
  }
  const newAt = newFrom ? shownThread.findIndex((it) => it.key === newFrom) : -1;
  const showNew = newAt > 0 && !shownThread.slice(newAt).some((it) => it.mine);
  // The line that they're on a new phone stands over the first thing said since.
  const movedOver = movedAt ? shownThread.findIndex((it) => it.at >= movedAt) : -1;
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
        page: t.kind === 'page' ? { date: t.date ? formatDisplayDate(t.date) : 'a letter', line: t.line, photo: t.photo } : null,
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
      statusPill.show("It’s in today’s letter");
      // Straight to today's page, so they can write what the conversation meant beside it.
      router.push('/entry');
    } catch (e) {
      fail(e);
    }
  };

  const best = !!person?.best;
  const openFriend = (e: GestureResponderEvent) => router.push({ pathname: '/friend/[id]', params: { id, x: String(Math.round(e.nativeEvent.pageX)), y: String(Math.round(e.nativeEvent.pageY)) } });
  const emblem = group ? (
    <PressableScale onPress={openFriend} accessibilityRole="button" accessibilityLabel={`${name}'s profile`}>
      <View>
        {/* The face is one painted picture (cached): as live SVG it cost 73 ms frames as the chat opened (2026-12-15). */}
        <PersonSeal name={group.name} portrait={group.portrait} size={SEAL} hole={colors.desk} painted />
        {best ? <Text style={{ position: 'absolute', right: -6, bottom: -4, fontSize: 16 }}>❤️</Text> : null}
      </View>
    </PressableScale>
  ) : null;
  return (
    <>
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, open.scrimStyle]} />
    <GestureDetector gesture={open.swipe}>
    <Animated.View style={open.style} onLayout={open.onLayout} renderToHardwareTextureAndroid={open.layer} needsOffscreenAlphaCompositing={false}>
      <PaperBackground variant="dots" desk />
      {/* Memory mode: the page warms, like lamplight on old photos. */}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: withAlpha(colors.gilt, 0.11) }, washMotion]} />
      <KeyboardRoom style={{ flex: 1 }}>
        <View style={{ flex: 1 }}>
        <Animated.View ref={chatView} collapsable={false} pointerEvents={memoryMode ? 'none' : 'auto'} style={[{ flex: 1 }, chatListStyle]}
          onLayout={(e) => setChatSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {/* Their name and portrait stay at the top while the chat scrolls under them, like a messaging app. */}
        {/* Compact, like a messaging app (2026-12-15: the big title and stamp left little room for the conversation). */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: insets.top + spacing.sm, paddingHorizontal: spacing.gutter, paddingBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: withAlpha(colors.onDesk, 0.18) }}>
          <Pressable onPress={group ? openFriend : undefined} accessible={false} style={{ flexShrink: 1 }}>
            <Text numberOfLines={1} style={[typography.heading, { color: colors.giltBright }]}>{name}{HAND_TAIL}</Text>
          </Pressable>
          <InviteButton invite={invite} name={name} />
          <Pressable onPress={group ? openFriend : undefined} accessible={false} style={{ flex: 1, alignSelf: 'stretch' }} />
          {emblem}
        </View>
        <View style={{ flex: 1 }}>
        <LoveInvite id={id} name={name} invite={invite} />
        <ScrollView
          ref={scroller}
          style={{ flex: 1 }}
          contentContainerStyle={[content, { paddingTop: spacing.lg, paddingBottom: (content.paddingBottom as number ?? 0) + dockedH }]}
          keyboardShouldPersistTaps="handled"
          onScroll={({ nativeEvent }) => {
            scrollY.current = nativeEvent.contentOffset.y;
            // Near the top: the next page of older messages.
            if (open.ready && !memoryMode && userScrolled.current && nativeEvent.contentOffset.y < nativeEvent.layoutMeasurement.height * 0.75) loadOlder();
            const below = nativeEvent.contentSize.height - nativeEvent.layoutMeasurement.height - nativeEvent.contentOffset.y;
            if (userScrolled.current && !liftRoom) followsNewest.current = below <= 24;
            if (open.ready && !liftRoom) toNewest.current?.away(!followsNewest.current && below > nativeEvent.layoutMeasurement.height / 2);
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
            if (!open.ready) { scroller.current?.scrollToEnd({ animated: false }); stayAtNewest(false); shownCount.current = thread.length; return; }
            // To the newest only when something new arrives (or on opening): picking messages changes the size too,
            // and used to throw you to the bottom after picking one at the top.
            if (!memoryMode) takeSnapLater();
            if (memoryMode || selecting) return;
            if (thread.length === shownCount.current) {
              // Nothing new, but something grew (the message box, a picture, a reaction): at the newest you stay at the newest.
              if (!liftRoom) stayAtNewest(false);
              return;
            }
            const came = thread.length - shownCount.current;
            shownCount.current = thread.length;
            // Reading further up, you stay there: the way back down says how many came. Your own message always takes you to it.
            if (came > 0 && !followsNewest.current && !thread[thread.length - 1]?.mine) return void toNewest.current?.came(came);
            // One taken away: at the newest you stay at the newest; further up, you stay where you were.
            if (came > 0) followsNewest.current = true;
            stayAtNewest(false);
          }}
        >
          <View>
          {thread.length ? (
            <View>
              {olderLeft ? <ActivityIndicator color={colors.onDeskMuted} style={{ paddingVertical: spacing.sm }} /> : null}
              {shownThread.map((it, i) => {
                const place = places[i]!;
                const words = { color: colors.cardInk };
                const isPicture = (it.kind === 'gif' || it.kind === 'image') && !!it.gifPic;
                return (
                  // Where each one sits, so tapping a reply's quote can scroll to the message it answers.
                  <View key={it.key} onLayout={(e) => { itemY.current.set(it.target, e.nativeEvent.layout.y); }} style={{ marginTop: !i || place.day ? 0 : place.first ? spacing.lg : spacing.xs }}>
                  {place.day ? <DayLine day={place.day} /> : null}
                  {i === movedOver ? <NewPhoneLine name={name} /> : null}
                  {showNew && i === newAt ? <NewLine /> : null}
                  {it.kind === 'love' ? <Told icon={it.icon ?? 'heart-outline'}>{it.line}</Told> : (
                  <FlipItem flip={chatFlip} id={it.key} layer={it.kind === 'page'}>
                    <Bubble
                      fresh={!reduced && Date.parse(it.at) >= openedAt}
                      mine={it.mine}
                      last={place.last}
                      bare={it.kind === 'page' || (it.kind === 'song' && !!it.song) || it.kind === 'sticker' || isPicture}
                      label={it.label}
                      picked={selecting && savable(it) ? picked.includes(it.key) : null}
                      dimmed={selecting && !savable(it)}
                      held={menu?.key === it.key || reactFor?.key === it.key}
                      // One tap: a letter opens, a message gets its reactions. A hold: everything else.
                      onPress={selecting ? () => toggle(it) : (it.open ?? (person?.friends ? (e) => holdOpen(it, e, setReactFor) : null))}
                      onLongPress={selecting ? null : (e) => { holdHaptic(); seeHint(); holdOpen(it, e, setMenu); }}
                      onSwipeReply={canChat && !selecting && it.state !== 'scheduled' ? () => startReply(it) : null}
                    >
                      {it.reply ? <ReplyQuote {...quoteFor(it.reply)} bare={isPicture || it.kind === 'song' || it.kind === 'sticker'} onPress={() => scrollToMessage(it.reply!.id)} /> : null}
                      {it.kind === 'page' ? (
                        <LetterNote letter={{ date: it.date, words: it.words ?? '', photo: it.photo, hasVoice: it.hasVoice, sealed: it.unread, lost: !!it.lost }} width={room.letter} to={myName} from={name} />
                      ) : it.kind === 'sticker' ? (
                        <StickerBubble name={it.line} />
                      ) : it.kind === 'gif' || it.kind === 'image' ? (
                        // A keyboard sticker (transparent) sits on the page; a GIF gets its rounded frame.
                        it.gifPic ? <GifBubble gif={it.gifPic} plain={it.kind === 'image' && !it.gifPic.title} /> : <Text style={[typography.chat, words]}>{'This GIF didn’t come through '}</Text>
                      ) : it.kind === 'voice' ? (
                        <VoiceBubble uri={it.voiceUri} wave={it.voiceWave} ms={it.voiceMs} width={room.said - spacing.md * 2} from={it.mine ? null : { name, portrait: group?.portrait ?? null }} to={name} />
                      ) : it.kind === 'song' ? (
                        it.song ? <SongCard song={it.song} width={room.said} /> : <Text style={[typography.chat, words]}>{'This song didn’t come through '}</Text>
                      ) : it.gift ? (
                        <WrappedGift opensAt={it.gift.opensAt} mine={it.mine} unwrapped={it.gift.unwrapped} name={name}
                          onUnwrap={() => void sharingRepository.unwrap(it.target).catch(fail)}>
                          <SaidWords>{it.line}</SaidWords>
                        </WrappedGift>
                      ) : (
                        <SaidWords>{it.line}</SaidWords>
                      )}
                    </Bubble>
                    <ReactionChips
                      mine={it.mine}
                      reactions={reactionsOn(it.target, reactions)}
                      // Tap your reaction to take it away.
                      onRemoveMine={person?.friends ? () => sendChat(id, { kind: 'react', target: it.target, emoji: '' }).catch(fail) : undefined}
                    />
                    {place.last ? <SaidWhen words={it.foot} icon={it.icon} mine={it.mine} /> : null}
                  </FlipItem>
                  )}
                  </View>
                );
              })}
            </View>
          ) : group && canChat ? (
            // Nothing said yet. A tap puts the pen in your hand.
            <Pressable onPress={() => box.current?.focus()} accessibilityRole="button" accessibilityLabel={`Go first, write to ${name}`} style={{ alignItems: 'center', padding: spacing.xl }}>
              <Text style={[typography.heading, { color: colors.onDesk }]}>{'Go first '}</Text>
            </Pressable>
          ) : null}
          {/* Room to lift a held message above its sheet. */}
          {liftRoom ? <View style={{ height: liftRoom }} /> : null}
          </View>
        </ScrollView>
        </View>
        </Animated.View>
        {/* The memories: built once the chat has settled and kept hidden behind it, so switching only moves things. */}
        {memBuilt ? (
          <Animated.View pointerEvents={memoryMode ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, memListStyle]}>
            <ScrollView
              ref={memScroller}
              style={{ flex: 1 }}
              contentContainerStyle={[content, { paddingTop: insets.top + spacing.sm }]}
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
                <Text numberOfLines={1} style={[typography.heading, { color: colors.giltBright, flex: 1 }]}>{`You & ${name}`}{HAND_TAIL}</Text>
                {emblem}
              </View>
              {memThread.length ? (
                <View style={{ gap: spacing.xl }}>
                  {memThread.map((it, i) => (
                    <FlipItem key={it.key} flip={memFlip} id={it.key} layer>
                      <PressableScale onPress={it.open ?? undefined} disabled={!it.open} fadeOff={false} accessibilityRole="button" accessibilityLabel={it.label}>
                        <View style={{ alignSelf: it.mine ? 'flex-end' : 'flex-start', transform: [{ rotate: `${i % 2 ? 2 : -2}deg` }] }}>
                          <LetterNote letter={{ date: it.date, words: it.words ?? '', photo: it.photo, hasVoice: it.hasVoice, sealed: it.unread, lost: !!it.lost }} width={room.said} to={myName} from={name} lines={CARD_LINES} />
                        </View>
                      </PressableScale>
                    </FlipItem>
                  ))}
                </View>
              ) : (
                <Text style={[typography.print, { color: colors.onDeskMuted, alignSelf: 'stretch' }]}>{`No letters between you yet. Open one of yours and give it to ${name}.`}</Text>
              )}
            </ScrollView>
          </Animated.View>
        ) : null}
        {chatSize.w ? <DustLayer ref={dustLayer} width={chatSize.w} height={chatSize.h} progress={dustP} style={dustStyle} /> : null}
        {/* Docked over the chat's foot (the tip, the picking line, the message box): inside the chat's column, not
            hung above the bar's dock, so Android hands touches to the text box (outside its parent's bounds a tap only
            focused it: the cursor never moved to where you tapped or dragged it). */}
        {memoryMode || selecting ? null : <ToNewest ref={toNewest} bottom={dockedH} onPress={() => { followsNewest.current = true; toNewest.current?.away(false); scroller.current?.scrollToEnd({ animated: !reduced }); }} />}
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 10 }}>
          {/* Not in memory mode: the message box lifts out of the column there, and nothing may re-render the chat mid-switch. */}
          <View onLayout={(e) => {
            const h = Math.round(e.nativeEvent.layout.height);
            if (memoryMode) return;
            if (h && canChat && !selecting && !replyTo && hintSeen && !problem && (boxHeight === null || h < boxHeight)) boxHeight = h;
            // Nothing docked yet: the kept place stands.
            setDockedH(h || null);
          }}>
          {selecting ? (
            <DockNote>These go in today’s letter as a picture.</DockNote>
          ) : null}
          {/* What went wrong, right over the box where you were about to say it. */}
          {problem && !memoryMode ? (
            <Pressable onPress={() => setProblem('')} accessibilityRole="alert" style={{ marginHorizontal: spacing.gutter, marginBottom: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: control.radius, backgroundColor: colors.panel }}>
              <ProblemLine>{problem}</ProblemLine>
            </Pressable>
          ) : null}
          {oldPhone && !selecting && !memoryMode ? <OldPhoneNote name={name} onYes={() => itsThem(id).catch(fail)} /> : null}
          {/* No way to write to them: why, where the box would be. */}
          {subtitle && !selecting && !memoryMode ? (
            <DockNote>{subtitle}</DockNote>
          ) : null}
          {/* Once: messages can be held. Gone after a long press, Save chat, or its ✕. */}
          {!hintSeen && open.ready && canChat && !selecting && !memoryMode && thread.some(savable) ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginHorizontal: spacing.gutter, marginBottom: spacing.sm, paddingVertical: spacing.xs, paddingLeft: spacing.md,
              borderRadius: control.radius, backgroundColor: colors.panel }}>
              <Text style={[typography.small, { color: colors.cardInk, flex: 1 }]}>{'Hold a message to keep it in today’s letter '}</Text>
              <PressableScale onPress={seeHint} hitSlop={8} accessibilityRole="button" accessibilityLabel="Hide this tip" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="close" size={16} color={colors.cardMuted} />
              </PressableScale>
            </View>
          ) : null}
          {/* The message box, once a page has passed between you (and you're friends). */}
          {/* (Built after the page has opened: its text box and recorder are the heaviest part of the first frame.) */}
          {/* Kept built and the same size in memory mode, only invisible and lifted out of the column: building it
              again cost the way back its first frame, and folding it made Android re-measure its text box. */}
          {open.ready && canChat && !selecting ? (
            <View pointerEvents={memoryMode ? 'none' : 'auto'} style={memoryMode ? { position: 'absolute', left: 0, right: 0, bottom: 0, opacity: 0 } : null}>
            <Composer to={name} box={box} onSendText={(text, options) => sendWithReply((reply) => sendChat(id, { kind: 'text', text, sendAt: options?.sendAt, opensAt: options?.opensAt }, reply)).then(() => true, (error) => { fail(error); return false; })}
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
                  { key: 'quote', label: picked.length ? `Add ${picked.length}` : 'Add', icon: 'bookmark-outline', primary: colors.primary, disabled: !picked.length, accessibilityLabel: "Add the picked ones to today's letter", onPress: openSnippet },
                ]
              : [
                  { key: 'back', label: 'Back', icon: 'chevron-back', onPress: memoryMode ? changeMode : open.close },
                  ...(pages.length || memoryMode ? [{
                    key: 'memories',
                    label: 'Letters',
                    icon: memoryMode ? 'mail-open' as const : 'mail-open-outline' as const,
                    active: memoryMode,
                    accessibilityLabel: memoryMode ? 'Back to the chat' : 'Only the letters between you',
                    onPress: changeMode,
                  }] : []),
                  // The way in that doesn't need a long press: pick messages to save as a picture on today's page.
                  ...(!memoryMode && thread.some(savable)
                    ? [{ key: 'save', label: 'Save chat', icon: 'bookmark-outline' as const, accessibilityLabel: "Save chat: pick messages to keep in today's letter", onPress: () => startSelecting() }]
                    : []),
                ]
          }
        />
      </KeyboardRoom>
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
        onHeight={liftAbove}
        onSelect={null}
        onDeleteMe={null}
        onDeleteAll={null}
        onClose={() => { setReactFor(null); }}
      />
      {/* A hold: everything that can be done with it. */}
      <MessageMenu
        visible={!!menu}
        current={menu ? (reactionsOn(menu.target, reactions).find((r) => r.from === 'me')?.emoji ?? null) : null}
        when={menu ? (menu.state === 'scheduled' ? menu.foot : `${dayWords(menu.at, new Date())}, ${menu.foot.split(' · ').reverse().join(' · ')}`) : null}
        onHeight={liftAbove}
        onReact={
          person?.friends && menu?.state !== 'scheduled'
            ? (emoji: string) => {
                const target = menu?.target;
                setMenu(null);
                if (target) sendChat(id, { kind: 'react', target, emoji }).catch(fail);
              }
            : null
        }
        onReply={canChat && menu && menu.state !== 'scheduled' ? () => { const it = menu; setMenu(null); startReply(it); } : null}
        onSendNow={menu?.state === 'scheduled' ? () => {
          const target = menu.target;
          setMenu(null);
          sendScheduledNow(target).catch(fail);
        } : null}
        onSelect={menu?.state === 'scheduled' ? null : () => {
          const first = menu ?? undefined;
          setMenu(null);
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
        onClose={() => { setMenu(null); }}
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


interface Item {
  key: string;
  /** What a reaction is on: the page's gift id or the message's id (the same on both phones). */
  target: string;
  kind: 'page' | 'love' | 'text' | 'voice' | 'song' | 'sticker' | 'gif' | 'image';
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
  /** All of a letter's own words (`line` is its first, or what it is). */
  words?: string;
  /** The page itself isn't in the diary: `line` says so in our words, printed rather than handwritten. */
  lost?: boolean;
  photo: string | null;
  voiceUri: string | null;
  voiceWave: number[] | null;
  voiceMs: number | null;
  hasVoice: boolean;
  unread: boolean;
  foot: string;
  icon: IconName | null;
  /** A time bomb: wrapped like a gift until `opensAt` (null while yours waits to be sent). */
  gift?: { opensAt: string; unwrapped: boolean } | null;
  /** A message's state (for delete for everyone), or 'page'. */
  state: string;
  label: string;
  open: (() => void) | null;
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
