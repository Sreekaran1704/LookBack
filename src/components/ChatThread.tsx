import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useImperativeHandle, useState, type ReactNode, type Ref } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { FadeInDown, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useDrawnType } from '../hooks/useFit';
import { useLeftHanded } from '../hooks/useHand';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { formatDisplayDate } from '../lib/dates';
import { selectHaptic } from '../lib/haptics';
import { useTheme, withAlpha } from '../theme';
import { bubblePaper } from '../theme/roles';
import { PillButton, type IconName } from './Buttons';
import { CountMark } from './ChatterParts';
import { PressableScale } from './PressableScale';
import { BarButton, useInkCard, writingSheet } from './Screen';
import { Raster } from './scrapbook/Raster';
import { SealedLetter } from './scrapbook/SealedLetter';
import { Texture } from './scrapbook/Texture';
import { EASE_OUT, sheetIn, sheetOut } from './transitions';

/**
 * What a conversation is made of (`app/person/[id].tsx` puts it together, `lib/talk.ts` holds its days and turns). The words lead: names, times and controls step back,
 * and a bubble is only as wide as what it says. A letter you gave each other isn't a message about a letter, it is the letter: a sheet of paper, or a sealed envelope
 * until it's opened.
 */

/** The widest anything said gets, and how wide a letter lies in the thread, as shares of the column. */
const SAID_MAX = 0.82;
const LETTER_WIDTH = 0.62;
/** Lines of a letter that show before you open it. */
const LETTER_LINES = 4;
const LETTER_LINES_WITH_PHOTO = 2;
const CORNER = 18;
/** The corner nearest whoever is talking, on the last thing they said. */
const POINT = 4;

/** The column messages stand in, and the most room one gets. */
export function useThreadWidth(): { column: number; said: number; letter: number } {
  const { spacing } = useTheme();
  const column = useWindowDimensions().width - spacing.gutter * 2;
  return { column, said: Math.floor(column * SAID_MAX), letter: Math.round(column * LETTER_WIDTH) };
}

/** The day the messages under it are from. */
export function DayLine({ day }: { day: string }) {
  const { colors, typography, spacing } = useTheme();
  return <Text accessibilityRole="header" style={[typography.labelSmall, { color: colors.onDeskMuted, textAlign: 'center', alignSelf: 'stretch', paddingTop: spacing.lg, paddingBottom: spacing.md }]}>{`${day} `}</Text>;
}

/** Everything under it came while you were away. */
export function NewLine() {
  const { colors, typography, spacing } = useTheme();
  const rule = <View style={{ flex: 1, height: StyleSheet.hairlineWidth * 2, backgroundColor: withAlpha(colors.onDesk, 0.28) }} />;
  return (
    <View accessible accessibilityLabel="New messages" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md }}>
      {rule}
      <Text style={[typography.labelSmall, { color: colors.onDesk }]}>{'New '}</Text>
      {rule}
    </View>
  );
}

/** Said where the message box would be, on the same sheet as it: why you can't write, or what you're picking for. */
export function DockNote({ children }: { children: string }) {
  const theme = useTheme();
  const { colors, spacing, typography, control } = theme;
  return (
    <View style={{ marginHorizontal: spacing.gutter, marginBottom: spacing.sm, minHeight: control.height, justifyContent: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, ...writingSheet(theme) }}>
      <Text style={[typography.small, { color: colors.cardInk }]}>{children}</Text>
    </View>
  );
}

/** From here on they write from another phone. The same account, so nothing waits; only someone who didn't expect it needs to know. */
export function NewPhoneLine({ name }: { name: string }) {
  return <Told icon="phone-portrait-outline">{`${name} is on a new phone. Didn’t expect that? Ask if it’s them.`}</Told>;
}

/** Something that happened between you, told by the app in the middle of the talk: printed small, never a bubble, as nobody said it. */
export function Told({ icon, children }: { icon: IconName; children: string }) {
  const { colors, typography, spacing, sizes } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, marginVertical: spacing.md, paddingHorizontal: spacing.lg }}>
      <Ionicons name={icon} size={sizes.iconSmall - 2} color={colors.onDeskMuted} style={{ marginTop: 3 }} />
      <Text style={[typography.small, { flexShrink: 1, color: colors.onDeskMuted }]}>{`${children} `}</Text>
    </View>
  );
}

/** They write from a phone they had left: nothing goes either way until you say it's them, asked right over the box. */
export function OldPhoneNote({ name, onYes }: { name: string; onYes: () => Promise<void> }) {
  const theme = useTheme();
  const { colors, spacing, typography } = theme;
  const [busy, setBusy] = useState(false);
  return (
    <View accessibilityRole="alert" style={{ marginHorizontal: spacing.gutter, marginBottom: spacing.sm, gap: spacing.sm, padding: spacing.lg, ...writingSheet(theme) }}>
      <Text style={[typography.print, { color: colors.cardInk }]}>{`${name} is back on an old phone.`}</Text>
      <Text style={[typography.small, { color: colors.cardMuted }]}>{'What you write each other waits until you say it’s them. Not sure? Ask them first.'}</Text>
      <PillButton label={`It’s ${name}`} tone="dark" busy={busy} disabled={busy} onPress={() => { setBusy(true); void onYes().finally(() => setBusy(false)); }} />
    </View>
  );
}

/** What was said, in upright print: handwriting was hard to read in a chat (2026-12-15). */
export function SaidWords({ children }: { children: string }) {
  const { colors, typography } = useTheme();
  return <Text style={[typography.chat, { color: colors.cardInk }]}>{children}</Text>;
}

/** Under the last thing said in a turn: when, and for your newest, how far it got. */
export function SaidWhen({ words, icon, mine }: { words: string; icon?: IconName | null; mine: boolean }) {
  const { colors, typography, spacing, sizes } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: mine ? 'flex-end' : 'flex-start', gap: spacing.xs, marginTop: spacing.xs, paddingHorizontal: spacing.xs }}>
      {icon ? <Ionicons name={icon} size={sizes.iconSmall - 2} color={colors.onDeskMuted} /> : null}
      <Text style={[typography.fine, { color: colors.onDeskMuted }]}>{`${words} `}</Text>
    </View>
  );
}

const arrive = FadeInDown.duration(230).easing(EASE_OUT);

/** How far a message is dragged to the right before letting go answers it, and the furthest it follows the finger. */
const REPLY_PULL = 64;
const REPLY_MAX = 96;

/**
 * Drag a message to the right to answer it: it follows the finger (with a little resistance), an arrow comes out from behind it, a tick when it's far enough, and it
 * slides back with no bounce. Only a rightward drag starts it, sooner than the page's swipe back, which still works from the space between messages.
 */
function SwipeToReply({ onReply, children }: { onReply: () => void; children: ReactNode }) {
  const { colors, sizes } = useTheme();
  const x = useSharedValue(0);
  const armed = useSharedValue(false);
  const pan = usePanGesture({
    activeOffsetX: 12,
    failOffsetX: -10,
    failOffsetY: [-14, 14],
    onUpdate: (e) => {
      const t = Math.max(0, e.translationX);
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
          <Ionicons name="arrow-undo" size={sizes.icon} color={colors.onDesk} />
        </Animated.View>
        <Animated.View style={moving}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}

/**
 * One thing in the thread. Words lie on paper: theirs a plain card on the left, yours on the right in a deeper one (`bubblePaper`), the last of a turn with its corner drawn
 * to whoever said it. A song, a sticker, a picture or a letter is a thing of its own and lies straight on the page (`bare`).
 */
export function Bubble({ fresh, mine, last, bare = false, onPress, onLongPress, onSwipeReply = null, picked, held = false, dimmed = false, label, children }: {
  /** It has just come: it rises into its place. */
  fresh: boolean;
  mine: boolean;
  last: boolean;
  bare?: boolean;
  onPress: ((e: GestureResponderEvent) => void) | null;
  onLongPress: ((e: GestureResponderEvent) => void) | null;
  /** Dragged to the right past `REPLY_PULL`: answer it. */
  onSwipeReply?: (() => void) | null;
  /** Picking messages: whether this one is picked, or null when it can't be or you aren't. */
  picked: boolean | null;
  /** Its sheet is open: ringed, so you can see which one you held. */
  held?: boolean;
  /** Picking, and this one can't be picked. */
  dimmed?: boolean;
  label: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  const { colors, spacing, sizes } = theme;
  const { said } = useThreadWidth();
  const papers = bubblePaper(colors.panel, colors.cardInk, theme.dark);
  const ringed = held || !!picked;
  const ring = { borderWidth: ringed ? 2 : theme.dark ? 0 : StyleSheet.hairlineWidth, borderColor: ringed ? colors.primary : colors.cardLine };
  const body = (
    <View style={{ opacity: dimmed ? 0.45 : 1, ...(bare ? null : { paddingHorizontal: spacing.md, paddingVertical: spacing.sm }) }}>
      {/* The paper is a texture under the words: its blurred shadow has uneven corners, which Android draws through a software mask, and live it was made again every frame of
          a scroll (2026-12-15 trace). What's inside (a playing wave, a countdown) stays live on top. */}
      {bare ? null : (
        <Raster fill>
          <View style={{
            flex: 1, borderRadius: CORNER, borderBottomLeftRadius: last && !mine ? POINT : CORNER, borderBottomRightRadius: last && mine ? POINT : CORNER,
            backgroundColor: mine ? papers.mine : papers.theirs, boxShadow: theme.shadow(undefined, 0.8), ...ring,
          }} />
        </Raster>
      )}
      {children}
      {bare && ringed ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { margin: -spacing.xs, borderRadius: CORNER }, ring]} /> : null}
      {/* Beside it, in the empty side of the page: over a corner it covered words. */}
      {picked !== null ? (
        <View style={{ position: 'absolute', top: '50%', marginTop: -sizes.icon / 2, [mine ? 'left' : 'right']: -sizes.icon - spacing.xs, width: sizes.icon, height: sizes.icon, borderRadius: sizes.icon / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: picked ? colors.primary : colors.panel, borderWidth: 1.5, borderColor: picked ? colors.primary : colors.cardMuted }}>
          {picked ? <Ionicons name="checkmark" size={sizes.iconSmall - 2} color={colors.onPrimary} /> : null}
        </View>
      ) : null}
    </View>
  );
  const pressable = onPress || onLongPress ? (
    <PressableScale onPress={onPress ?? undefined} onLongPress={onLongPress ?? undefined} delayLongPress={350} accessibilityRole="button" accessibilityLabel={label}
      accessibilityHint={onSwipeReply ? 'Drag right to reply. Hold for everything else' : 'Hold for everything else'}>
      {body}
    </PressableScale>
  ) : body;
  return (
    <Animated.View entering={fresh ? arrive : undefined} style={{ maxWidth: said, alignSelf: mine ? 'flex-end' : 'flex-start' }}>
      {onSwipeReply ? <SwipeToReply onReply={onSwipeReply}>{pressable}</SwipeToReply> : pressable}
    </Animated.View>
  );
}

export interface LetterFacts {
  /** The day it was written, or null for one given before that was kept. */
  date: string | null;
  words: string;
  photo: string | null;
  hasVoice: boolean;
  /** Theirs, and not opened yet: it stays shut. */
  sealed: boolean;
  /** Yours, and no longer in your diary. */
  lost: boolean;
}

/** A letter between the two of you, this wide: shut in its envelope until it's opened, then its first lines on their paper. */
export function LetterNote({ letter, width, to, from, lines }: { letter: LetterFacts; width: number; /** Whose name is on the envelope, and who it's from. */ to: string; from: string; /** More of it, where there's room. */ lines?: number }) {
  const theme = useTheme();
  const { colors, typography, spacing, radii, sizes } = theme;
  const hand = useDrawnType(typography.handNote);
  const day = letter.date ? formatDisplayDate(letter.date) : 'A letter';
  if (letter.sealed) return <Raster><SealedLetter width={width} name={to} line={`from ${from}`} /></Raster>;
  const shown = lines ?? (letter.photo ? LETTER_LINES_WITH_PHOTO : LETTER_LINES);
  return (
    <Raster>
      <View style={{ width, padding: spacing.md, gap: spacing.sm, borderRadius: radii.paper, backgroundColor: colors.sheet, boxShadow: theme.shadow(undefined, 1.4) }}>
        <Texture kind="paper" opacity={0.5} radius={radii.paper} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Text numberOfLines={1} style={[typography.labelSmall, { color: colors.inkMuted, flex: 1 }]}>{`${day} `}</Text>
          {letter.hasVoice ? <Ionicons name="mic" size={sizes.iconSmall} color={colors.inkMuted} accessibilityLabel="With a voice note" /> : null}
        </View>
        {letter.photo ? <Image source={{ uri: letter.photo }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radii.paper / 2 }} contentFit="cover" /> : null}
        {letter.lost ? <Text style={[typography.small, { color: colors.inkMuted }]}>You tore this one out.</Text> : letter.words ? (
          // On its lines, like the page it came from: a short letter still lies on a whole piece of paper.
          <View style={letter.photo ? null : { height: hand.lineHeight * shown }}>
            {letter.photo ? null : Array.from({ length: shown }, (_, i) => (
              <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: hand.lineHeight * (i + 0.92), height: StyleSheet.hairlineWidth * 2, backgroundColor: withAlpha(colors.inkBlue, 0.16) }} />
            ))}
            <Text allowFontScaling={false} numberOfLines={shown} style={[typography.handNote, hand, { color: colors.inkBlue }]}>{`${letter.words} `}</Text>
          </View>
        ) : letter.photo ? null : <Text style={[typography.small, { color: colors.inkMuted }]}>{letter.hasVoice ? 'Only a voice note' : 'A blank page'}</Text>}
      </View>
    </Raster>
  );
}

export interface ToNewestHandle { /** Whether you're reading further up. */ away: (on: boolean) => void; /** This many came while you were. */ came: (count: number) => void }

/**
 * The way back down, there only while you're reading further up, with how many came meanwhile: a new message never pulls you off the one you're reading. It keeps its own
 * state, so appearing redraws nothing in the thread.
 */
export function ToNewest({ ref, bottom, onPress }: { ref: Ref<ToNewestHandle | null>; bottom: number; onPress: () => void }) {
  const { spacing, sizes, typography } = useTheme();
  const { ink } = useInkCard();
  const left = useLeftHanded();
  const reduced = useReducedMotion();
  const [away, setAway] = useState(false);
  const [count, setCount] = useState(0);
  useImperativeHandle(ref, () => ({
    away: (on) => { setAway(on); if (!on) setCount(0); },
    came: (n) => setCount((c) => c + n),
  }), []);
  if (!away) return null;
  return (
    <Animated.View entering={sheetIn(reduced)} exiting={sheetOut(reduced)} style={{ position: 'absolute', bottom: bottom + spacing.sm, [left ? 'left' : 'right']: spacing.gutter, zIndex: 9 }}>
      <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={count ? `${count} new, go to the newest` : 'Go to the newest message'}>
        <BarButton size={sizes.circleButton}><Ionicons name="arrow-down" size={sizes.icon} color={ink} /></BarButton>
        {count ? <View style={{ position: 'absolute', top: -typography.fine.lineHeight! / 3, right: 0 }}><CountMark count={count} /></View> : null}
      </PressableScale>
    </Animated.View>
  );
}
