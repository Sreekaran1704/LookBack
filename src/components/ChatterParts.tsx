import { holdHaptic } from '../lib/haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useLinesHeight } from '../hooks/useFit';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import type { MessageMatch } from '../lib/chatSearch';
import { PEEK_BACK, TALK_BACK, talkTurns, talkWhen, type TalkFacts, type TalkIcon, type TalkLine } from '../lib/chatter';
import { useProfile } from '../hooks/useData';
import { useMessages } from '../hooks/useSharing';
import { useTheme, withAlpha } from '../theme';
import { MissYouButton } from './Couple';
import type { IconName } from './Buttons';
import { PeekAlone, PeekTalk } from './PeekTalk';
import { PersonSeal } from './PersonSeal';

const LINE_ICONS: Record<TalkIcon, IconName> = { mic: 'mic', 'musical-notes': 'musical-notes', gift: 'gift', mail: 'mail', happy: 'happy', image: 'image' };

export interface Friend { id: string; name: string; portrait: string | null }

/** The width of what stands on Chatter: the page's column. */
export function useCardWidth(): number {
  const { spacing } = useTheme();
  return useWindowDimensions().width - (spacing.gutter + spacing.xs) * 2;
}

/** The rows' grid, which the panel that leads them stands on too: a portrait as tall as its two lines, and where the words beside it start. */
export function useRowGrid() {
  const { typography, spacing } = useTheme();
  const portrait = useLinesHeight(typography.print, typography.small);
  return { portrait, column: spacing.lg + (portrait * 64) / 72 + spacing.md };
}

/**
 * Whoever you're talking with leads Chatter: the two of you lean over the friends' card, one balloon between you (PeekTalk). `children`: the friends' rows, theirs first and
 * like any other, so the way into the chat is the one everybody knows (the user, 2026-12-25). `thread`: pretend friends only (Developer panel).
 */
export function TalkLead({ friend, facts, thread, now, onPress, children }: {
  friend: Friend; facts: TalkFacts; thread?: readonly NonNullable<TalkFacts['message']>[]; now: Date; onPress: () => void; children: ReactNode;
}) {
  const { data: profile } = useProfile();
  const messages = useMessages(friend.id);
  const talk = thread ?? messages;
  // Where the balloons begin stays put while the page is open, so a new one is added at the end and slides in.
  const all = useMemo(() => talkTurns(facts, talk, now, TALK_BACK), [facts, talk, now]);
  const begin = () => ({ id: friend.id, at: all.at(-PEEK_BACK)?.at ?? null });
  const [start, setStart] = useState(begin);
  if (start.id !== friend.id) setStart(begin());
  const from = start.at;
  const said = useMemo(() => (from ? all.filter((s) => s.at! >= from) : all.slice(-PEEK_BACK)), [all, from]);
  return (
    <PeekTalk width={useCardWidth()} them={friend} you={{ name: profile?.name || 'you', portrait: profile?.portrait ?? null }} said={said} when={(at) => talkWhen(at, now)} onOpen={onPress}>{children}</PeekTalk>
  );
}

/** Nobody to talk with yet: you, looking over the edge. Signed out, or no friend to write to. */
export function NobodyYet({ title, message }: { title: string; message: string }) {
  const { data: profile } = useProfile();
  return <PeekAlone width={useCardWidth()} you={{ name: profile?.name || 'you', portrait: profile?.portrait ?? null }} title={title} message={message} />;
}

/** One friend as a row: who, the last thing said, and when. New words stand in full ink beside their number. */
export function FriendRow({ friend, line, now, first, reachable, partner = false, pinned = false, muted = false, onPress, onHold }: { friend: Friend; line: TalkLine; now: Date; first: boolean; /** Not reachable: only the portrait steps back, never the words saying why. */ reachable: boolean; partner?: boolean; pinned?: boolean; muted?: boolean; onPress: () => void; /** Held: pin or mute. */ onHold?: () => void }) {
  const { colors, typography, spacing, sizes } = useTheme();
  const { portrait: size, column } = useRowGrid();
  const fresh = line.unread > 0;
  const when = reachable ? talkWhen(line.at, now) : '';
  const words = [fresh ? '' : line.state, line.brief].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={onPress} onLongPress={onHold && (() => { holdHaptic(); onHold(); })} accessibilityHint={onHold ? 'Hold to pin or mute' : undefined} accessibilityRole="button" accessibilityLabel={[friend.name, pinned ? 'pinned' : '', muted ? 'muted' : '', line.state, line.words, when].filter(Boolean).join(', ')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, backgroundColor: pressed ? withAlpha(colors.cardInk, 0.06) : 'transparent' })}>
      {first ? null : <View style={{ position: 'absolute', top: 0, right: spacing.lg, left: column, height: StyleSheet.hairlineWidth, backgroundColor: colors.cardLine }} />}
      <View style={{ opacity: reachable ? 1 : 0.6 }}><PersonSeal name={friend.name} portrait={friend.portrait} size={size} painted /></View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Text numberOfLines={1} style={[typography.print, { flexShrink: 1, color: colors.cardInk, fontWeight: fresh ? '700' : '400' }]}>{`${friend.name} `}</Text>
          {muted ? <Mark name="notifications-off" size={sizes.iconSmall - 5} /> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          {line.icon ? <Ionicons name={LINE_ICONS[line.icon]} size={sizes.iconSmall - 3} color={fresh ? colors.cardInk : colors.cardMuted} /> : null}
          <Text numberOfLines={1} style={[typography.small, { flex: 1, color: fresh ? colors.cardInk : colors.cardMuted }]}>{`${words} `}</Text>
        </View>
      </View>
      {when || fresh || pinned ? (
        <View style={{ alignSelf: 'stretch', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          {when ? <Text style={[typography.fine, { color: colors.cardMuted }]}>{when}</Text> : null}
          {/* Pinned: in the row's right corner, beside the count when there is one. */}
          {fresh || pinned ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              {pinned ? <Mark name="pin" size={sizes.iconSmall - 3} /> : null}
              {fresh ? <CountMark count={line.unread} quiet={muted} /> : null}
            </View>
          ) : null}
        </View>
      ) : null}
      {partner ? <MissYouButton /> : null}
    </Pressable>
  );
}

/** Pinned, muted: it settles in where it lives. */
function Mark({ name, size }: { name: IconName; size: number }) {
  const { colors, motion } = useTheme();
  return <Animated.View entering={FadeIn.duration(motion.imageFadeMs)} exiting={FadeOut.duration(motion.tabFadeMs)}><Ionicons name={name} size={size} color={colors.cardMuted} /></Animated.View>;
}

/** How many are waiting: a small filled mark with its number (friend requests on Add friend, unread messages in a row). */
export function CountMark({ count, quiet = false }: { count: number; /** From someone muted: counted, not called out. */ quiet?: boolean }) {
  const { colors, typography } = useTheme();
  const line = useLinesHeight(typography.fine);
  if (count <= 0) return null;
  return (
    <View style={{ minWidth: line + 2, height: line + 2, paddingHorizontal: 5, borderRadius: line, justifyContent: 'center', backgroundColor: quiet ? withAlpha(colors.cardInk, 0.12) : colors.primary, alignItems: 'center' }}>
      <Text style={[typography.fine, { color: quiet ? colors.cardInk : colors.onPrimary }]}>{count > 99 ? '99+' : String(count)}</Text>
    </View>
  );
}

/** A message the search found: who, when, and their words with the match marked. */
export function MessageRow({ hit, now, first, onPress }: { hit: MessageMatch; now: Date; first: boolean; onPress: () => void }) {
  const { colors, typography, spacing } = useTheme();
  const who = hit.mine ? `You to ${hit.name}` : hit.name;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${who}: ${hit.excerpt}`}
      style={({ pressed }) => ({ paddingVertical: spacing.md, paddingHorizontal: spacing.lg, backgroundColor: pressed ? withAlpha(colors.cardInk, 0.06) : 'transparent' })}>
      {first ? null : <View style={{ position: 'absolute', top: 0, left: spacing.lg, right: spacing.lg, height: StyleSheet.hairlineWidth, backgroundColor: colors.cardLine }} />}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
        <Text numberOfLines={1} style={[typography.small, { color: colors.cardMuted, flex: 1 }]}>{`${who} `}</Text>
        <Text style={[typography.fine, { color: colors.cardMuted }]}>{talkWhen(hit.at, now)}</Text>
      </View>
      <Text numberOfLines={2} style={[typography.handNote, { color: colors.cardHand }]}>
        {marked(hit.excerpt, hit.ranges).map((part, i) => (
          <Text key={i} style={part.on ? { color: colors.cardInk, backgroundColor: withAlpha(colors.gilt, 0.35) } : undefined}>{part.text}</Text>
        ))}
      </Text>
    </Pressable>
  );
}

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
