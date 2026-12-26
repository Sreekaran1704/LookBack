import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { PixelRatio, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { resolvePhotoUri } from '../data';
import {
  acceptCouple, askToBeCouple, bringUpCouple, cancelCoupleAsk, clearCoupleTaken, comeBackToCouple, declineCouple, endCouple, missYou, putOffCouple,
  setCoupleView, setPageJustForMe,
} from '../data/social/couple';
import type { ReceivedLetter } from '../data/sharingRepository';
import { useLoveFirst, type LoveFirst } from '../dev/loveFirst';
import { useCharms } from '../hooks/useCharms';
import { useCouple, useMinuteClock } from '../hooks/useCouple';
import { useLetterPageFit, useLinesHeight } from '../hooks/useFit';
import { useGivenPages, useLoveMoments, usePeople, useReceivedLetters } from '../hooks/useSharing';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { anniversaryYears, ASK_DAYS, askExpires, canMiss, coupleLine, endsAt, letterDay, letterWeek, LOVE_LINE, LOVE_MEANS, loveAskMeans, MISS_GAP_MS, missedToday, missWait, NO_COUPLE, sentDays, showsCouple, timeLeft, togetherStreak, togetherWords, type CoupleAsk } from '../lib/couple';
import { useStatusPill } from './StatusPill';
import { clockTime, formatDayMonth, formatDisplayDate, parseLocalDate, toLocalDate } from '../lib/dates';
import { breakUpWords, endNowWords } from '../lib/farewells';
import { selectHaptic, sendHaptic, toggleHaptic } from '../lib/haptics';
import { pairSize } from '../lib/pairStamp';
import { portraitFor } from '../lib/portrait';
import { router } from '../lib/router';
import { makeTheme, mixHex, ThemeContext, useLook, useTheme, withAlpha } from '../theme';
import { ENVELOPE, liningPath } from '../theme/envelope';
import { coinFit, linesThatFit } from '../theme/fit';
import { washiTileBody } from '../theme/washiPrint';
import { PillButton } from './Buttons';
import { dressedFor, wornBy } from './CharmArt';
import { ConfirmSheet } from './ConfirmSheet';
import { FarewellSheet } from './FarewellSheet';
import { DECK_VISIBLE, DeckCard, SQUARED, useDeck } from './Deck';
import { Fold } from './Fold';
import { holdPager } from './pagerPosition';
import { FriendGrid } from './FriendGrid';
import { FindFriendSheet } from './FriendSheets';
import { ListGroup, ListRow, PaperCard, SectionLabel } from './ListParts';
import { openLoveView } from './loveOpen';
import { PersonSeal } from './PersonSeal';
import { PressableScale } from './PressableScale';
import { BarCard, useInkCard } from './Screen';
import { Sheet, SheetActions } from './Sheet';
import { EASE_OUT } from './transitions';
import { POST_INK, STOCK, STOCK_EDGE } from './scrapbook/FilmPortrait';
import { MissHeart } from './scrapbook/MissHeart';
import { pairUri } from './scrapbook/portraitImage';
import { WaxSeal } from './scrapbook/WaxSeal';
import { HalfCoin, StampCoin, StampsCard, useStampsInk } from './StampCoin';
import { Cassette } from './scrapbook/Cassette';
import { Raster } from './scrapbook/Raster';

/**
 * Couple mode's pieces (rules in lib/couple.ts, the phone's side in data/social/couple.ts): the You group (the switch,
 * the view, coming back), the sheet that says what it is and asks who, the request card in Chatter, Miss you, and Home's
 * letter, sharing row, stamps and portraits.
 */

/** The partner (or the person asked) as a person on this phone. */
function usePartner(): { id: string; name: string; portrait: string | null } | null {
  const c = useCouple();
  const people = usePeople();
  return useMemo(() => {
    if (!c.partner) return null;
    const p = people.find((x) => x.id === c.partner);
    return { id: c.partner, name: p?.name ?? 'your partner', portrait: p?.portrait ?? null };
  }, [c.partner, people]);
}

// ---- You

/** You → Love letters. Until someone is asked it opens what they are (or the invitation waiting for you); from then on it is a switch (take the request back, end, come back), with the view while together. */
export function useLoveRows(account: boolean): { rows: ReactNode; sheets: ReactNode; /** Asked, together or ending: more than an invitation. */ live: boolean } {
  const pretend = useLoveFirst();
  const own = useCouple();
  const c = pretend ? NO_COUPLE : own;
  const people = usePeople();
  const theirs = usePartner();
  const partner = pretend ? null : theirs;
  const [meeting, setMeeting] = useState(false);
  const [asking, setAsking] = useState<'cancel' | 'end' | 'endNow' | null>(null);
  const now = useMinuteClock(!!c.ending);
  const name = partner?.name ?? '';
  const takenName = c.taken ? people.find((p) => p.id === c.taken?.id)?.name ?? 'They' : null;
  const left = c.ending ? timeLeft(endsAt(c.ending), now) : '';

  const on = c.status === 'asking' || (c.status === 'together' && c.ending?.by !== 'me');
  const sub = takenName ? `${takenName} already writes Love letters with someone`
    : c.status === 'asking' ? `Waiting for ${name}`
    : c.status === 'together' && c.ending?.by === 'me' ? `Ends in ${left} · turn on to come back`
    : c.status === 'together' && c.ending?.by === 'them' ? `${name} is ending it · ${left} left`
    : c.status === 'together' ? `With ${name}`
    : c.asks.length > 1 ? `${c.asks.length} people are waiting for your answer`
    : c.asks.length ? `${people.find((p) => p.id === c.asks.at(-1)!.from)?.name ?? 'Someone'} is waiting for your answer`
    : LOVE_LINE;
  const open = () => {
    if (c.taken) void clearCoupleTaken();
    // Someone is waiting: to where you answer. One put off is only beside their name.
    const waiting = c.asks.filter((a) => !a.later);
    const last = c.asks.at(-1);
    if (waiting.length) router.navigate('/shared');
    else if (last) router.push({ pathname: '/person/[id]', params: { id: last.from } });
    else setMeeting(true);
  };
  const change = (next: boolean) => {
    if (c.taken) void clearCoupleTaken();
    if (c.status === 'asking') {
      if (!next) setAsking('cancel');
    } else if (c.ending?.by === 'me') {
      if (next) void comeBackToCouple();
    } else if (!next) {
      setAsking(c.ending?.by === 'them' ? 'endNow' : 'end');
    }
  };

  const rows = [
    // Your partner's face once there is one, until then the seal it all goes under.
    <ListRow key="love" label="Love letters" hint={LOVE_LINE} sub={sub}
      picture={partner ? <PersonSeal name={partner.name} portrait={partner.portrait} size={LOVE_FACE} painted /> : <WaxHeart size={LOVE_FACE * 0.8} />}
      {...(c.status === 'none' ? { onPress: open } : { toggle: { checked: on, busy: false, disabled: false, onChange: change } })} />,
    c.status === 'together' ? (
      <ListRow key="view" label="Love view" sub="Only the two of you" picture={null}
        toggle={{ checked: c.view === 'couple', busy: false, disabled: false, onChange: (v) => (v ? void openLoveView(() => setCoupleView('couple')) : void setCoupleView('normal')) }} />
    ) : null,
  ];
  const sheets = (
    <>
      <LoveSheet visible={meeting} signedIn={pretend?.signedIn ?? account} pretend={pretend} onClose={() => setMeeting(false)} />
      <ConfirmSheet
        visible={asking === 'cancel'}
        title={`Take back what you asked ${name}?`}
        message="It disappears from their Chatter."
        confirmLabel="Take it back"
        onConfirm={() => { setAsking(null); void cancelCoupleAsk(); }}
        onCancel={() => setAsking(null)}
      />
      <FarewellSheet visible={asking === 'end' || asking === 'endNow'} words={asking === 'endNow' ? endNowWords(name) : breakUpWords(name)} icon="heart-dislike-outline"
        onConfirm={() => { setAsking(null); void endCouple(); }} onCancel={() => setAsking(null)} />
    </>
  );
  return { rows, sheets, live: c.status !== 'none' };
}

/** How tall a partner's stamp stands in a row. */
const LOVE_FACE = 48;

/** Someone's letter in its open envelope, in the paper Love letters would give you. Only to look at. */
export function LoveSample({ width }: { width: number }) {
  const { look, setLook } = useLook();
  const value = useMemo(() => ({ look, setLook, theme: makeTheme(look, 1, true) }), [look, setLook]);
  return (
    <ThemeContext.Provider value={value}>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width }}>
        <PartnerEnvelope name="Noor" letter={{ id: 'sample', body: 'You left your scarf here. I’m keeping it.', photoPath: null, voicePath: null, voiceTitle: null }} />
      </View>
    </ThemeContext.Provider>
  );
}

/**
 * Before anyone is asked: what Love letters are, with one to look at, and only then who it is. What's still missing (an account, a friend) is the button
 * itself, never a dead one. `pretend` (Developer) sends nothing.
 */
function LoveSheet({ visible, signedIn, pretend, onClose }: { visible: boolean; signedIn: boolean; pretend: LoveFirst | null; onClose: () => void }) {
  const { typography, spacing, colors } = useTheme();
  const card = useInkCard();
  const people = usePeople();
  const friends = pretend?.friends ?? people.filter((p) => p.friends);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const { width, height } = useWindowDimensions();
  const inside = width - spacing.sm * 2 - spacing.lg * 2;
  // As large as the sheet lets it be, but never so tall that the words have to scroll on a short phone.
  const sample = Math.min(inside * 0.72, (height * 0.24) / (ENVELOPE.flap + ENVELOPE.pocket));
  const close = () => {
    setPicking(false);
    setPicked(null);
    onClose();
  };
  const next = !signedIn ? { label: 'Sign in first', icon: 'person-circle-outline' as const, go: () => { close(); router.push('/account'); } }
    : !friends.length ? { label: 'Add them', icon: 'person-add-outline' as const, go: () => { close(); setFinding(true); } }
    : { label: 'Choose them', icon: 'heart' as const, go: () => setPicking(true) };
  const send = () => {
    if (!picked) return;
    sendHaptic();
    if (!pretend) void askToBeCouple(picked);
    close();
  };
  const said = (words: string) => <Text key={words} style={[typography.caption, { color: colors.cardMuted }]}>{words}</Text>;
  return (
    <>
      <Sheet visible={visible} title={picking ? 'Who is it?' : 'Love letters are for two'} onClose={close}>
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.sm }}>
          {picking ? (
            <>
              <FriendGrid ink={{ name: card.ink, muted: card.muted }} width={inside} columns={3}
                friends={friends.map((p) => ({ id: p.id, name: p.name, portrait: p.portrait, best: 'best' in p && !!p.best, selected: picked === p.id }))}
                onPress={(f) => {
                  toggleHaptic(picked !== f.id);
                  setPicked((now) => (now === f.id ? null : f.id));
                }} />
              {said(`They have ${ASK_DAYS} days to say yes. Even then, any day can stay yours alone.`)}
            </>
          ) : (
            <>
              <View style={{ alignItems: 'center', paddingVertical: spacing.sm }}><LoveSample width={sample} /></View>
              <View style={{ gap: spacing.sm }}>{LOVE_MEANS.map(said)}</View>
            </>
          )}
        </ScrollView>
        {picking ? <SheetActions onCancel={() => { setPicking(false); setPicked(null); }} cancelLabel="Back" label="Ask" icon="heart" onPress={send} disabled={!picked} />
          : <SheetActions onCancel={close} cancelLabel="Not now" label={next.label} icon={next.icon} onPress={next.go} />}
      </Sheet>
      <FindFriendSheet visible={finding} onClose={() => setFinding(false)} />
    </>
  );
}

// ---- Chat

/** Invitations waiting for you, at the top of Chatter: the newest, with any others in one deck under it (swiped, or its line tapped), so your chats stay where they are. */
export function CoupleRequests() {
  const c = useCouple();
  const asks = c.status === 'together' ? [] : c.asks.filter((a) => !a.later);
  return asks.length ? <InviteDeck asks={asks} /> : null;
}

function InviteDeck({ asks }: { asks: readonly CoupleAsk[] }) {
  const people = usePeople();
  const { control, sizes, typography, spacing, colors } = useTheme();
  const card = useInkCard();
  const width = useWindowDimensions().width - spacing.gutter * 2;
  const { order, exit, dragX, pan, next } = useDeck(asks.map((a) => a.from).reverse(), width);
  // Two lines whatever the name, so every card is as tall as the next.
  const nameRoom = useLinesHeight(typography.print) * 2;
  const under = SQUARED.stepY * width * Math.min(asks.length - 1, DECK_VISIBLE - 1);
  const at = asks.length - asks.findIndex((a) => a.from === order[0]);
  return (
    <View style={{ gap: spacing.xs }}>
      <GestureDetector gesture={pan}>
        <View style={{ paddingBottom: under }} onTouchStart={() => { if (asks.length > 1) holdPager(true); }} onTouchEnd={() => holdPager(false)} onTouchCancel={() => holdPager(false)}>
          {asks.map((a) => {
            const p = people.find((x) => x.id === a.from);
            const name = p?.name ?? 'Someone';
            return (
              <DeckCard key={a.from} width={width} pos={order.indexOf(a.from)} count={asks.length} dragX={dragX} exit={exit?.key === a.from ? exit : null} lie={SQUARED} sizes>
                <BarCard style={{ padding: spacing.lg, gap: spacing.md }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: nameRoom }}>
                    <PersonSeal name={name} portrait={p?.portrait ?? null} hole={card.bg} size={control.height} />
                    <Text numberOfLines={2} style={[typography.print, { color: card.ink, flex: 1 }]}>{coupleLine('ask', false, name)}</Text>
                  </View>
                  <InviteAnswer from={a.from} name={name} />
                </BarCard>
              </DeckCard>
            );
          })}
        </View>
      </GestureDetector>
      {asks.length > 1 ? (
        <PressableScale onPress={next} accessibilityRole="button" accessibilityLabel={`Invitation ${at} of ${asks.length}. Only one gets your yes. Show the next`}
          style={{ minHeight: sizes.circleButton, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs }}>
          <Text style={[typography.caption, { color: colors.onDeskMuted }]}>{at} of {asks.length} · only one gets your yes</Text>
          <Ionicons name="arrow-forward" size={sizes.iconSmall} color={colors.onDeskMuted} />
        </PressableScale>
      ) : null}
    </View>
  );
}

/** What a yes means, and the two answers. Not now keeps it beside their name in the chat and on their profile, and says so; there, `until` it runs out, the other answer is a plain no. */
function InviteAnswer({ from, name, until, onPutOff }: { from: string; name: string; until?: string; onPutOff?: () => void }) {
  const { typography, spacing } = useTheme();
  const pill = useStatusPill();
  const card = useInkCard();
  return (
    <>
      <Text style={[typography.caption, { color: card.muted }]}>{loveAskMeans(name)}{until ? ` You have until ${until}.` : ''}</Text>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {until ? <PillButton label="Say no" grow onPress={() => void declineCouple(from)} />
          : <PillButton label="Not now" grow onPress={() => { onPutOff?.(); void putOffCouple(from); pill.show(`Not a no. It waits beside ${name}’s name`); }} />}
        <PillButton label="Say yes" icon="heart" tone="dark" grow onPress={() => { sendHaptic(); void openLoveView(() => acceptCouple(from)); }} />
      </View>
    </>
  );
}

/** The conversation open under a profile, so an invitation slid off that profile opens there. */
const talks = new Map<string, () => void>();

/** An invitation in one conversation: whose it is while it waits, put off or not, and whether you've unfolded it. */
export function useInviteInTalk(id: string, startOpen: boolean) {
  const c = useCouple();
  const ask = c.status === 'together' ? undefined : c.asks.find((a) => a.from === id);
  const waiting = c.status === 'together' ? null : ask ? 'theirs' as const : c.status === 'asking' && c.partner === id ? 'mine' as const : null;
  const [wanted, setWanted] = useState(startOpen);
  useEffect(() => {
    const show = () => setWanted(true);
    talks.set(id, show);
    return () => { if (talks.get(id) === show) talks.delete(id); };
  }, [id]);
  // Answered or taken back: the next one waits behind its button again.
  const [was, setWas] = useState(waiting);
  if (waiting !== was) {
    setWas(waiting);
    if (!waiting) setWanted(false);
  }
  // Put off, it asks for a plain yes or no, and says until when. Decided as it unfolds, so its words don't change while it folds away.
  const open = wanted && !!waiting;
  const putOffUntil = ask?.later ? askExpires(ask.at) : null;
  const [until, setUntil] = useState(putOffUntil);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setUntil(putOffUntil);
  }
  return { waiting, until, open, setOpen: setWanted };
}
type InviteInTalk = ReturnType<typeof useInviteInTalk>;

/** Beside the name for as long as an invitation waits, after a Not now too: a heart, with a dot if it is yours to answer. It unfolds the invitation and folds it back. */
export function InviteButton({ invite, name }: { invite: InviteInTalk; name: string }) {
  const { colors, sizes } = useTheme();
  if (!invite.waiting) return null;
  const theirs = invite.waiting === 'theirs';
  const dot = sizes.iconSmall * 0.6;
  return (
    <PressableScale onPress={() => { selectHaptic(); invite.setOpen(!invite.open); }} hitSlop={sizes.hitSlop} accessibilityRole="button" accessibilityState={{ expanded: invite.open }}
      accessibilityLabel={theirs ? `${name}’s invitation waits for your answer` : `Your invitation to ${name}`}>
      <View style={{ width: sizes.icon * 1.6, height: sizes.icon * 1.6, borderRadius: sizes.icon, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.onDesk, invite.open ? 0.18 : 0.08) }}>
        <Ionicons name={theirs ? 'heart' : 'heart-outline'} size={sizes.iconSmall} color={colors.onDesk} />
        {theirs ? <View style={{ position: 'absolute', top: 0, right: 0, width: dot, height: dot, borderRadius: dot, backgroundColor: colors.primary, borderWidth: 1.5, borderColor: colors.desk }} /> : null}
      </View>
    </PressableScale>
  );
}

/** The invitation its button unfolds from under the name bar: theirs with its two answers, yours as a line. Over the talk, so nothing in it moves; a tap on the talk folds it back. */
export function LoveInvite({ id, name, invite }: { id: string; name: string; invite: InviteInTalk }) {
  const { colors, typography, spacing, shadow } = useTheme();
  const card = useInkCard();
  const { waiting, open, setOpen } = invite;
  // What it says stays on it while it folds away.
  const [said, setSaid] = useState(waiting);
  if (waiting && waiting !== said) setSaid(waiting);
  if (!said) return null;
  return (
    <>
      {open ? <Pressable onPress={() => setOpen(false)} accessibilityLabel="Fold the invitation back" style={[StyleSheet.absoluteFill, { zIndex: 4 }]} /> : null}
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, zIndex: 5, backgroundColor: colors.panel, boxShadow: open ? shadow(undefined, 1) : undefined }}>
        <Fold open={open}>
          <View key={said} style={{ gap: spacing.sm, paddingHorizontal: spacing.gutter, paddingVertical: spacing.md }}>
            <Text style={[typography.print, { color: card.ink }]}>{coupleLine('ask', said === 'mine', name)}</Text>
            {said === 'theirs' ? <InviteAnswer from={id} name={name} until={invite.until ? formatDayMonth(toLocalDate(new Date(invite.until))) : undefined} onPutOff={() => setOpen(false)} /> : <Text style={[typography.caption, { color: card.muted }]}>It’s {name}’s to answer now. Second thoughts? Take it back on You.</Text>}
          </View>
        </Fold>
      </View>
    </>
  );
}

/** How much of the width it is slid before letting go takes it into the conversation, and how fast a flick does. */
const INTO_TALK = 0.3;
const INTO_TALK_FLICK = 800;

/**
 * Their invitation on their own profile, whether you put it off or haven't answered yet: the place to find it again. It folds away once it's answered, taken back or
 * run out. Slid to the right it opens in your conversation, which lies under this page (`onTalk` closes the page); its last line does the same with a tap.
 */
export function InviteOnProfile({ id, name, onTalk }: { id: string; name: string; onTalk: () => void }) {
  const c = useCouple();
  const { sizes, typography, spacing } = useTheme();
  const card = useInkCard();
  const { width } = useWindowDimensions();
  const ask = c.status === 'together' ? undefined : c.asks.find((a) => a.from === id);
  // What it says stays on it while it folds away.
  const [said, setSaid] = useState(ask?.at ?? null);
  if (ask && ask.at !== said) setSaid(ask.at);
  const x = useSharedValue(0);
  const armed = useSharedValue(false);
  const intoTalk = () => {
    sendHaptic();
    void bringUpCouple(id);
    talks.get(id)?.();
    onTalk();
  };
  const pan = usePanGesture({
    enabled: !!ask,
    // Sooner than the page's own swipe back, so it is the invitation that follows the finger.
    activeOffsetX: 12,
    failOffsetX: -10,
    failOffsetY: [-14, 14],
    onUpdate: (e) => {
      x.set(Math.max(0, e.translationX));
      const past = e.translationX > width * INTO_TALK;
      if (past === armed.get()) return;
      armed.set(past);
      if (past) scheduleOnRN(selectHaptic);
    },
    onDeactivate: (e) => {
      const goes = !e.canceled && (armed.get() || e.velocityX > INTO_TALK_FLICK);
      armed.set(false);
      x.set(withTiming(goes ? width : 0, { duration: 220, easing: EASE_OUT }));
      if (goes) scheduleOnRN(intoTalk);
    },
  });
  const sliding = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  if (!said) return null;
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={sliding}>
        <Fold open={!!ask}>
          <View style={{ paddingTop: spacing.xl, paddingBottom: spacing.sm, paddingHorizontal: spacing.xxs }}>
            <BarCard style={{ padding: spacing.lg, gap: spacing.md }}>
              <Text style={[typography.print, { color: card.ink }]}>{coupleLine('ask', false, name)}</Text>
              <InviteAnswer from={id} name={name} until={formatDayMonth(toLocalDate(new Date(askExpires(said))))} />
              <PressableScale onPress={intoTalk} accessibilityRole="button" accessibilityLabel="Show it in your conversation" style={{ minHeight: sizes.circleButton, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs }}>
                <Text style={[typography.caption, { color: card.muted }]}>Slide it back into your chat</Text>
                <Ionicons name="arrow-forward" size={sizes.iconSmall} color={card.muted} />
              </PressableScale>
            </BarCard>
          </View>
        </Fold>
      </Animated.View>
    </GestureDetector>
  );
}

/** Whether Miss you can be sent, kept current: again 10 minutes after the last one. */
function useMissReady(): boolean {
  const c = useCouple();
  const [, setTick] = useState(0);
  const ready = canMiss(c, new Date());
  useEffect(() => {
    if (ready || !c.lastMiss) return;
    const wait = new Date(c.lastMiss).getTime() + MISS_GAP_MS - Date.now();
    const timer = setTimeout(() => setTick((n) => n + 1), Math.max(1000, wait));
    return () => clearTimeout(timer);
  }, [ready, c.lastMiss]);
  return ready;
}
const sendMiss = () => { sendHaptic(); void missYou(); };

/** Miss you, as a small heart on your partner's row in Chatter: wistful until you say it, glad for the 10 minutes after. */
export function MissYouButton() {
  const c = useCouple();
  const { sizes } = useTheme();
  const ready = useMissReady();
  if (c.status !== 'together') return null;
  return (
    <PressableScale love onPress={ready ? sendMiss : undefined} hitSlop={sizes.hitSlop}
      accessibilityRole="button" accessibilityLabel={ready ? 'Miss you: tell them you miss them' : 'Miss you sent'}>
      <MissHeart mood={ready ? 'missing' : 'told'} size={sizes.icon + 8} />
    </PressableScale>
  );
}

/** How long the button says when the next one can go, after a tap that was too soon. */
const TOO_SOON_MS = 2600;
/**
 * Miss you on Home. Sent, it says so; a tap before the next one can go is still answered (a beat, a heart, and how long to wait), so it
 * never feels broken (2026-12-23, the user).
 */
function MissYou({ name, grow = false, back = false }: { name: string; grow?: boolean; /** They said it since you last did. */ back?: boolean }) {
  const { lastMiss } = useCouple();
  const { sizes } = useTheme();
  const ready = useMissReady();
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(0), TOO_SOON_MS);
    return () => clearTimeout(timer);
  }, [wait]);
  if (ready) return <PillButton love label={back ? 'Miss you too' : 'Miss you'} mark={<MissHeart mood="missing" size={sizes.icon + 6} />} grow={grow} onPress={sendMiss} accessibilityLabel={`Miss you: tell ${name} you miss them`} />;
  return (
    <PillButton love label={wait ? (grow ? `Again in ${wait} min` : `In ${wait} min`) : `Told ${name}`} mark={<MissHeart mood={wait ? 'soon' : 'told'} size={sizes.icon + 6} />} grow={grow}
      onPress={() => setWait(missWait(lastMiss, new Date()))} accessibilityLabel={wait ? `You can tell ${name} again in ${wait} minutes` : `${name} knows you miss them`} />
  );
}

/** Beside Miss you, for the rest of the day they said it. */
function useMissed(personId: string, today: string) {
  const { lastMiss } = useCouple();
  return missedToday(useLoveMoments(personId), lastMiss, today);
}
function MissesYou({ name, at }: { name: string; at: string }) {
  const { colors, typography, spacing, sizes } = useTheme();
  return (
    <Animated.View entering={arrive} accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <MissHeart mood="missed" size={sizes.icon + 6} />
      <Text style={[typography.print, { color: colors.cardInk, flexShrink: 1 }]}>{`${name} misses you`}<Text style={[typography.small, { color: colors.cardMuted }]}>{`  ${clockTime(at)}`}</Text></Text>
    </Animated.View>
  );
}
const arrive = FadeInDown.duration(230).easing(EASE_OUT);

// ---- Home

/**
 * The two of you on one stamp, heads together (Home's top, Love view; 2026-12-25, the user: "much better"). It was two stamps, one over the other's
 * face, with a wax seal on the join: three things asking to be looked at, in the quietest place on the page. `height` is all of it, heads and heart too.
 * Painted as one picture, never live: drawn on the spot it held up the startup.
 */
export function CouplePortraits({ name, portrait, partner, height }: { name: string; portrait: string | null; partner: { name: string; portrait: string | null }; height: number }) {
  const { couple, colors } = useTheme();
  const { placed } = useCharms();
  const size = pairSize(height);
  const field = couple?.wax ?? colors.wax;
  const heart = couple?.heart ?? colors.wax;
  const uri = useMemo(() => {
    const me = portraitFor(portrait, name || 'you');
    return pairUri(portraitFor(partner.portrait, partner.name), dressedFor(me, placed), { stock: STOCK, edge: STOCK_EDGE, line: POST_INK, field, heart }, Math.round(size.width * PixelRatio.get()), wornBy(me, placed));
  }, [portrait, name, partner.portrait, partner.name, placed, field, heart, size.width]);
  return (
    <View accessible accessibilityLabel={`You and ${partner.name}`} style={size}>
      {uri ? <Image source={{ uri }} style={size} cachePolicy="memory" /> : null}
    </View>
  );
}

/** Love letters' rose seal. */
function WaxHeart({ size }: { size: number }) {
  const { couple, colors } = useTheme();
  return <WaxSeal size={size} color={couple?.wax ?? colors.wax} />;
}

/** The partner shown with your portrait on Home, in couple view (null otherwise). */
export function useHomePartner(): { name: string; portrait: string | null } | null {
  const c = useCouple();
  const partner = usePartner();
  return showsCouple(c) && partner ? partner : null;
}

const PICTURES = {
  back: { shape: require('../../assets/love/back-shape.webp'), light: require('../../assets/love/back-light.webp') },
  pocket: { shape: require('../../assets/love/pocket-shape.webp'), light: require('../../assets/love/pocket-light.webp') },
};

/** What of their letter shows above the envelope's mouth. */
type EnvelopeLetter = Pick<ReceivedLetter, 'id' | 'body' | 'photoPath' | 'voicePath' | 'voiceTitle'>;

/** The top of their letter: the head of its photo, its cassette, or its first words in their hand, on the letter's own rules. */
function NoteContent({ letter, w, room }: { letter: EnvelopeLetter; w: number; room: number }) {
  const { typography, colors } = useTheme();
  const { hand, line } = useLetterPageFit(w);
  const [lost, setLost] = useState(false);
  const pad = w * 0.06;
  const words = letter.body.trim();
  if (letter.photoPath && !lost) {
    return (
      <View style={{ alignItems: 'center', paddingTop: pad }}>
        <View style={{ padding: w * 0.02, backgroundColor: colors.paperWhite, transform: [{ rotate: '-1.5deg' }], boxShadow: `0px 1px 3px ${withAlpha(colors.shadowBase, 0.35)}` }}>
          <Image source={resolvePhotoUri(letter.photoPath)} onError={() => setLost(true)} contentFit="cover" style={{ width: w * 0.72, height: w * 0.52 }} />
        </View>
      </View>
    );
  }
  if (letter.voicePath) {
    return <View style={{ alignItems: 'center', paddingTop: pad }}><Cassette width={w * 0.62} title={letter.voiceTitle || 'Lettersplus'} played={0.35} /></View>;
  }
  const lines = linesThatFit(room - pad * 0.6, line, 2);
  return (
    <View style={{ paddingHorizontal: pad, paddingTop: pad * 0.6 }}>
      {Array.from({ length: lines }, (_, k) => (
        <View key={k} style={{ position: 'absolute', left: pad, right: pad, top: pad * 0.6 + (k + 0.86) * line, height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.ruleLine }} />
      ))}
      <Text allowFontScaling={false} numberOfLines={lines} style={[typography.hand, { color: colors.inkBlue, fontSize: hand, lineHeight: line }]}>
        {`${words || (lost ? 'The photo didn’t make it.' : 'For you')} `}
      </Text>
    </View>
  );
}

/**
 * Your partner's letter of today, standing in its open envelope: real folded paper (modelled, light and shade only, so it takes any
 * paper's color), lined with the paper's own doodles in foil and sealed with a wax heart. All of it opens the letter.
 */
export function PartnerEnvelope({ name, letter }: { name: string; letter: EnvelopeLetter }) {
  const { couple, colors } = useTheme();
  const [w, setW] = useState(0);
  const pal = couple!;
  const lining = useMemo(() => {
    if (!w) return '';
    const h = Math.round(w * (ENVELOPE.flap + 0.42));
    const tile = Math.round(w * 0.19);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>`
      + `<pattern id="p" width="${tile}" height="${tile}" patternUnits="userSpaceOnUse"><g transform="scale(${tile / 100})">${washiTileBody(pal.paper, mixHex(pal.lining, pal.foil, 0.66))}</g></pattern></defs>`
      + `<path d="${liningPath(w)}" fill="${pal.lining}"/><path d="${liningPath(w)}" fill="url(#p)"/></svg>`;
  }, [w, pal.paper, pal.lining, pal.foil]);
  const flap = w * ENVELOPE.flap;
  const pocket = w * ENVELOPE.pocket;
  const pad = w * ENVELOPE.pad;
  const over = w * ENVELOPE.over;
  const letterTop = w * ENVELOPE.letterTop;
  const letterW = w * (1 - ENVELOPE.letterSide * 2);
  const seal = w * ENVELOPE.sealSize;
  const picture = (which: 'back' | 'pocket', at: { top: number; height: number }) => {
    const box = { position: 'absolute' as const, left: -pad, width: w + pad * 2, ...at };
    return { shape: <Image source={PICTURES[which].shape} tintColor={pal.envelope} contentFit="fill" style={box} />, light: <Image source={PICTURES[which].light} contentFit="fill" style={box} /> };
  };
  const back = picture('back', { top: -over, height: flap + over + pocket + pad });
  const front = picture('pocket', { top: flap - over, height: over + pocket + pad });
  return (
    <PressableScale love onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} onPress={() => router.push(`/letter/${letter.id}`)}
      accessibilityRole="button" accessibilityLabel={`Open ${name}’s letter from today`} style={{ aspectRatio: 1 / (ENVELOPE.flap + ENVELOPE.pocket) }}>
      {w ? (
        <Raster>
          <View style={{ height: flap + pocket }}>
            {back.shape}
            <SvgXml xml={lining} width={w} height={Math.round(w * (ENVELOPE.flap + 0.42))} style={{ position: 'absolute' }} />
            {back.light}
            <View style={{ position: 'absolute', left: (w - letterW) / 2, width: letterW, top: letterTop, height: flap + pocket * 0.72 - letterTop, borderRadius: 2, overflow: 'hidden',
              backgroundColor: colors.paperWhite, boxShadow: `0px 1px 4px ${withAlpha(colors.shadowBase, 0.45)}` }}>
              <NoteContent letter={letter} w={letterW} room={flap - letterTop + w * ENVELOPE.mouth} />
            </View>
            {front.shape}
            {front.light}
            <View style={{ position: 'absolute', left: (w - seal) / 2, top: flap + w * ENVELOPE.seal - seal / 2, transform: [{ rotate: '-7deg' }] }}><WaxHeart size={seal} /></View>
          </View>
        </Raster>
      ) : null}
    </PressableScale>
  );
}

/** Love letters on Home: what is there to show, or null outside Love view. */
function useLove(today: string) {
  const c = useCouple();
  const partner = usePartner();
  const letters = useReceivedLetters();
  const theirs = useMemo(() => letters.filter((l) => l.senderId === c.partner), [letters, c.partner]);
  if (!showsCouple(c) || !partner || !c.since) return null;
  const arrived = theirs.filter((l) => l.memoryDate === today).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))[0] ?? null;
  return { c, partner, since: toLocalDate(new Date(c.since)), got: theirs.map((l) => l.memoryDate), arrived };
}

/** It's ending: when, what goes with it, and the way back if you're the one who ended it. */
function EndingCard({ name, ending }: { name: string; ending: NonNullable<ReturnType<typeof useCouple>['ending']> }) {
  const { colors, typography, spacing } = useTheme();
  const now = useMinuteClock(true);
  const mine = ending.by === 'me';
  return (
    <PaperCard style={{ padding: spacing.lg, gap: spacing.sm }}>
      <Text style={[typography.cardTitle, { color: colors.cardInk }]}>{`${mine ? 'You’re' : `${name} is`} ending this in ${timeLeft(endsAt(ending), now)}`}</Text>
      <Text style={[typography.small, { color: colors.cardMuted, marginBottom: mine ? spacing.sm : 0 }]}>
        {`Then every letter and message between you is deleted, on both phones.${mine ? '' : ` Only ${name} can stop it.`}`}
      </Text>
      {mine ? <PillButton label={`Stay with ${name}`} icon="heart" tone="dark" large onPress={() => { sendHaptic(); void comeBackToCouple(); }} /> : null}
    </PaperCard>
  );
}

/** Top of Home in Love view: an ending, an anniversary, and your partner's letter once it's here. Until then today's own letter leads. */
export function LoveArrival({ today }: { today: string }) {
  const love = useLove(today);
  const missed = useMissed(love?.partner.id ?? '', today);
  const { colors, typography, spacing } = useTheme();
  if (!love) return null;
  const { c, partner, since, arrived } = love;
  const years = anniversaryYears(since, today);
  if (!c.ending && !years && !arrived) return null;
  return (
    // Above what follows, like the greeting: whatever reaches up from the section below must never take Miss you's tap.
    <View style={{ gap: spacing.xl, zIndex: 1 }}>
      {c.ending ? <EndingCard name={partner.name} ending={c.ending} /> : null}
      {years ? <Text style={[typography.heading, { color: colors.giltBright }]}>{`${years === 1 ? 'One year' : `${years} years`} of letters with ${partner.name}, today `}</Text> : null}
      {arrived ? (
        <View>
          <SectionLabel title={`From ${partner.name}`} />
          <PartnerEnvelope name={partner.name} letter={arrived} />
          {missed ? <View style={{ alignItems: 'center', marginTop: spacing.lg }}><MissesYou key={missed.at} name={partner.name} at={missed.at} /></View> : null}
          <View style={{ flexDirection: 'row', marginTop: missed ? spacing.sm : spacing.lg }}><MissYou name={partner.name} back={!!missed && !missed.answered} grow /></View>
        </View>
      ) : null}
    </View>
  );
}

/** Under today's letter, because it is about that letter: whether your partner gets it. */
export function ForPartner({ today, written }: { today: string; written: boolean }) {
  const love = useLove(today);
  const { spacing } = useTheme();
  const given = useGivenPages(love?.partner.id ?? '');
  if (!love) return null;
  const { c, partner: { name } } = love;
  const shared = !c.privateDays.includes(today);
  const has = sentDays(given).includes(today);
  const sub = has ? (shared ? `${name} has it` : `${name} has it. Changes stay with you`)
    : !shared ? 'Only you will read it'
    : written ? `On its way to ${name}` : 'Goes once you seal it';
  return (
    <View style={{ marginTop: spacing.md }}>
      <ListGroup>
        <ListRow icon={shared ? 'mail-outline' : 'lock-closed-outline'} label={`For ${name}`} hint={`share today’s letter with ${name}`} sub={sub}
          toggle={{ checked: shared, busy: false, disabled: false, onChange: (next) => void setPageJustForMe(today, !next) }} />
      </ListGroup>
    </View>
  );
}

/** Further down Home: your partner still to write (while their letter isn't here), and the stamps you strike together. */
export function LoveStamps({ today }: { today: string }) {
  const love = useLove(today);
  const missed = useMissed(love?.partner.id ?? '', today);
  const { colors, typography, spacing } = useTheme();
  if (!love) return null;
  const { partner, since, got, arrived } = love;
  return (
    <View style={{ gap: spacing.lg }}>
      {arrived ? null : (
        <PaperCard style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg }}>
          <View style={{ flex: 1 }}>
            {/* What they said matters more than what they haven't written. */}
            {missed ? <MissesYou key={missed.at} name={partner.name} at={missed.at} />
              : <Text style={[typography.print, { color: colors.cardInk }]}>{`${partner.name} still has today to write`}</Text>}
          </View>
          <MissYou name={partner.name} back={!!missed && !missed.answered} />
        </PaperCard>
      )}
      <TogetherStamps partnerId={partner.id} name={partner.name} got={got} since={since} today={today} />
    </View>
  );
}

/** Weekday initials, Sunday first (`Date.getDay`). */
const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * Stamps together, on the same card and in the same metal as your own: a day is one heart, the left half struck by your letter, the right by
 * theirs, its date on it once both came. Days neither wrote are only a date.
 */
function TogetherStamps({ partnerId, name, got, since, today }: { partnerId: string; name: string; got: readonly string[]; since: string; today: string }) {
  const { typography, spacing } = useTheme();
  const card = useStampsInk();
  const given = useGivenPages(partnerId);
  const sent = useMemo(() => sentDays(given), [given]);
  const streak = togetherStreak(sent, got, since, today);
  const week = letterWeek(sent, got, since, today);
  const { headline, support } = togetherWords(streak, letterDay(sent, got, today), name);
  const [w, setW] = useState(0);
  const fit = coinFit(w / week.length);
  return (
    <StampsCard style={{ padding: spacing.lg, gap: spacing.md }}>
      <View accessible style={{ gap: spacing.xxs }}>
        <Text style={[typography.stamp, { color: card.label }]}>STAMPS TOGETHER</Text>
        <Text style={[typography.cardTitle, { color: card.ink }]}>{`${headline} `}</Text>
        <Text style={[typography.small, { color: card.muted }]}>{support}</Text>
      </View>
      <View style={{ flexDirection: 'row' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w ? week.map(({ day, state }) => {
          const { day: n } = parseLocalDate(day);
          const said = state === 'both' ? 'both wrote' : state === 'mine' ? 'you wrote' : state === 'theirs' ? `${name} wrote` : 'no letters';
          return (
            <View key={day} accessible accessibilityLabel={`${formatDisplayDate(day)}, ${said}`} style={{ flex: 1, alignItems: 'center', gap: spacing.xs }}>
              <Text style={[typography.stampSmall, { letterSpacing: 1, color: day === today ? card.ink : card.muted }]}>{WEEKDAY[new Date(`${day}T12:00:00`).getDay()]}</Text>
              <View style={{ width: fit.size, height: fit.size, alignItems: 'center', justifyContent: 'center' }}>
                {state === 'both' ? <StampCoin fit={fit} day={n} />
                  : state === 'mine' || state === 'theirs' ? <HalfCoin fit={fit} day={n} side={state === 'mine' ? 'left' : 'right'} ink={card.ink} />
                  : <Text allowFontScaling={false} style={[typography.stamp, { letterSpacing: 0, paddingRight: 0, fontSize: fit.missed, lineHeight: fit.missed * 1.3, color: day === today ? card.ink : card.muted }]}>{n}</Text>}
              </View>
            </View>
          );
        }) : null}
      </View>
    </StampsCard>
  );
}
