import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Modal } from './AppColumn';
import { PillButton } from './Buttons';
import { ConfirmSheet } from './ConfirmSheet';
import { FriendGrid } from './FriendGrid';
import { ListGroup, ListRow, Toggle } from './ListParts';
import { PersonSeal } from './PersonSeal';
import { PressableScale } from './PressableScale';
import { BarCard, useInkCard } from './Screen';
import { SheetActions } from './ScheduleSheet';
import { EASE_OUT, sheetIn } from './transitions';
import { Texture } from './scrapbook/Texture';
import {
  acceptCouple, askToBeCouple, cancelCoupleAsk, clearCoupleTaken, comeBackToCouple, declineCouple, endCouple, missYou,
  setCoupleView, setPageJustForMe,
} from '../data/social/couple';
import { useCouple, useMinuteClock } from '../hooks/useCouple';
import { useGivenPages, usePeople, useReceivedLetters } from '../hooks/useSharing';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { anniversaryYears, canMiss, ENDING_DAYS, endsAt, letterDay, letterWeek, MISS_GAP_MS, sentDays, showsCouple, timeLeft, togetherStreak } from '../lib/couple';
import { toLocalDate } from '../lib/dates';
import { sendHaptic, toggleHaptic } from '../lib/haptics';
import { useTheme, withAlpha } from '../theme';
import Svg, { Circle, Ellipse, G, Path, SvgXml } from 'react-native-svg';
import { washiTileBody } from '../theme/washiPrint';
import { Raster } from './scrapbook/Raster';
import { Cassette } from './scrapbook/Cassette';
import { Image } from 'expo-image';
import { resolvePhotoUri } from '../data';
import type { ReceivedLetter } from '../data/sharingRepository';

/**
 * Couple mode's pieces (rules in lib/couple.ts, the phone's side in data/social/couple.ts): the You group (the switch,
 * the view, coming back), the "Who is with you in this?" sheet, the request card in Chat, Miss you, and Home's couple
 * card and portraits.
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

/** You → Couple mode: one switch (ask, take the request back, end, come back), and the view while together. */
export function CoupleGroup() {
  const c = useCouple();
  const people = usePeople();
  const partner = usePartner();
  const [picking, setPicking] = useState(false);
  const [asking, setAsking] = useState<'cancel' | 'end' | 'endNow' | null>(null);
  const now = useMinuteClock(!!c.ending);
  const name = partner?.name ?? '';
  const takenName = c.taken ? people.find((p) => p.id === c.taken?.id)?.name ?? 'They' : null;
  const left = c.ending ? timeLeft(endsAt(c.ending), now) : '';

  const on = c.status === 'asking' || (c.status === 'together' && c.ending?.by !== 'me');
  const sub = takenName ? `${takenName} is already in couple mode`
    : c.status === 'asking' ? `Waiting for ${name}`
    : c.status === 'together' && c.ending?.by === 'me' ? `Ends in ${left} · turn on to come back`
    : c.status === 'together' && c.ending?.by === 'them' ? `${name} is ending it · ${left} left`
    : c.status === 'together' ? `With ${name}`
    : undefined;
  const change = (next: boolean) => {
    if (c.taken) void clearCoupleTaken();
    if (c.status === 'none') {
      if (next) setPicking(true);
    } else if (c.status === 'asking') {
      if (!next) setAsking('cancel');
    } else if (c.ending?.by === 'me') {
      if (next) void comeBackToCouple();
    } else if (!next) {
      setAsking(c.ending?.by === 'them' ? 'endNow' : 'end');
    }
  };

  return (
    <>
      <ListGroup title="Couple mode">
        <ListRow icon="heart-outline" label="Couple mode" sub={sub} toggle={{ checked: on, busy: false, disabled: false, onChange: change }} />
        {c.status === 'together' ? (
          <ListRow icon="eye-outline" label="Couple view"
            right={<Toggle value={c.view === 'couple'} onChange={(v) => void setCoupleView(v ? 'couple' : 'normal')} label="Couple view" />} />
        ) : null}
      </ListGroup>
      <CouplePickSheet visible={picking} onClose={() => setPicking(false)} />
      <ConfirmSheet
        visible={asking === 'cancel'}
        title={`Take your request to ${name} back?`}
        message="It leaves their Chat."
        confirmLabel="Take it back"
        onConfirm={() => { setAsking(null); void cancelCoupleAsk(); }}
        onCancel={() => setAsking(null)}
      />
      <ConfirmSheet
        visible={asking === 'end'}
        title={`Break up with ${name}?`}
        message={`${name} is told now. In ${ENDING_DAYS} days your chats and every page you gave each other are deleted from both phones, unless you come back.`}
        confirmLabel="End couple mode"
        mood="sleepy"
        onConfirm={() => { setAsking(null); void endCouple(); }}
        onCancel={() => setAsking(null)}
      />
      <ConfirmSheet
        visible={asking === 'endNow'}
        title={`End it with ${name} now?`}
        message="They ended it too, so it ends now: your chats and every page you gave each other are deleted from both phones."
        confirmLabel="End and delete"
        mood="sleepy"
        onConfirm={() => { setAsking(null); void endCouple(); }}
        onCancel={() => setAsking(null)}
      />
    </>
  );
}

/** "Who is with you in this?": your friends as a grid, pick one, Send. */
export function CouplePickSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const { typography, spacing, radii, colors } = theme;
  const card = useInkCard();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const friends = usePeople().filter((p) => p.friends);
  const [picked, setPicked] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const gridW = width - spacing.sm * 2 - spacing.lg * 2;
  const close = () => {
    setPicked(null);
    onClose();
  };
  const send = () => {
    if (!picked) return;
    sendHaptic();
    void askToBeCouple(picked);
    close();
  };
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.6) }]}>
        <Pressable accessibilityLabel="Close" onPress={close} style={StyleSheet.absoluteFill} />
        <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Animated.View entering={sheetIn(reduce)} style={{
            marginHorizontal: spacing.sm, marginBottom: insets.bottom + spacing.sm, maxHeight: '86%', borderRadius: radii.card * 1.5,
            backgroundColor: card.bg, overflow: 'hidden', boxShadow: theme.shadow(undefined, 3), padding: spacing.lg, gap: spacing.lg,
            borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(colors.gilt, theme.dark ? 0.35 : 0.3),
          }}>
            <Texture kind="paper" opacity={card.texture} radius={radii.card * 1.5} />
            <Text accessibilityRole="header" style={[typography.heading, { color: card.ink, textAlign: 'center' }]}>Who is with you in this?</Text>
            {friends.length ? (
              <FriendGrid ink={{ name: card.ink, muted: card.muted }} width={gridW} columns={3}
                friends={friends.map((p) => ({ id: p.id, name: p.name, portrait: p.portrait, best: p.best, selected: picked === p.id }))}
                onPress={(f) => {
                  toggleHaptic(picked !== f.id);
                  setPicked((now) => (now === f.id ? null : f.id));
                }} />
            ) : (
              <Text style={[typography.print, { color: card.muted, textAlign: 'center' }]}>Add a friend in Chat first.</Text>
            )}
            <SheetActions onCancel={close} label="Send" icon="heart" onPress={send} disabled={!picked} />
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
}

// ---- Chat

/** A couple request waiting for you, at the top of Chat: only while one waits. */
export function CoupleRequests() {
  const c = useCouple();
  const people = usePeople();
  const { typography, spacing } = useTheme();
  const card = useInkCard();
  if (!c.asks.length || c.status === 'together') return null;
  return (
    <View style={{ gap: spacing.md }}>
      {c.asks.map((a) => {
        const p = people.find((x) => x.id === a.from);
        const name = p?.name ?? 'Someone';
        return (
          <BarCard key={a.from} style={{ padding: spacing.lg, gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <PersonSeal name={name} portrait={p?.portrait ?? null} hole={card.bg} size={48} />
              <Text style={[typography.print, { color: card.ink, flex: 1 }]}>{`💞 ${name} wants to be in couple mode with you`}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <PillButton label="Not now" grow onPress={() => void declineCouple(a.from)} />
              <PillButton label="Activate" icon="heart" tone="dark" grow onPress={() => { sendHaptic(); void acceptCouple(a.from); }} />
            </View>
          </BarCard>
        );
      })}
    </View>
  );
}

/**
 * Miss you: sends "… is missing you" (once in 10 minutes; "sent" until then). `pill`: the couple card's filled rose
 * capsule (white heart and word); otherwise a heart with an optional word (Chat's pinned row).
 */
export function MissYouButton({ ink, label = false, pill = false }: { ink: string; label?: boolean; pill?: boolean }) {
  const c = useCouple();
  const theme = useTheme();
  const { colors, typography, spacing } = theme;
  const [, setTick] = useState(0);
  const ready = canMiss(c, new Date());
  // Ready again 10 minutes after the last one.
  useEffect(() => {
    if (ready || !c.lastMiss) return;
    const wait = new Date(c.lastMiss).getTime() + MISS_GAP_MS - Date.now();
    const timer = setTimeout(() => setTick((n) => n + 1), Math.max(1000, wait));
    return () => clearTimeout(timer);
  }, [ready, c.lastMiss]);
  if (c.status !== 'together') return null;
  const accent = theme.couple?.accent ?? colors.primary;
  const onAccent = theme.couple?.onAccent ?? colors.onPrimary;
  if (pill) {
    return (
      <PressableScale disabled={!ready} onPress={() => { sendHaptic(); void missYou(); }} hitSlop={6}
        accessibilityRole="button" accessibilityLabel={ready ? 'Miss you: tell them you miss them' : 'Miss you sent'}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing.md, height: 36, borderRadius: 18,
          backgroundColor: ready ? accent : withAlpha(accent, 0.45), boxShadow: theme.shadow(undefined, 0.5) }}>
        <Ionicons name="heart" size={16} color={onAccent} />
        <Text style={[typography.print, { color: onAccent, fontSize: 15, lineHeight: 19 }]}>{ready ? 'Miss you' : 'Sent'}</Text>
      </PressableScale>
    );
  }
  return (
    <PressableScale disabled={!ready} onPress={() => { sendHaptic(); void missYou(); }} hitSlop={8}
      accessibilityRole="button" accessibilityLabel={ready ? 'Miss you: tell them you miss them' : 'Miss you sent'}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
      <Ionicons name={ready ? 'heart' : 'heart-outline'} size={22} color={accent} />
      {label ? <Text style={[typography.label, { color: ink, fontSize: 16, lineHeight: 20 }]}>{ready ? 'Miss you' : 'sent 💞'}</Text> : null}
    </PressableScale>
  );
}

// ---- Home

/** Your portrait and your partner's, together (Home's greeting, couple view). */
export function CouplePortraits({ name, portrait, partner, size, frame }: { name: string; portrait: string | null; partner: { name: string; portrait: string | null }; size: number; frame?: string }) {
  const theme = useTheme();
  const { colors } = theme;
  const heart = Math.round(size * 0.36);
  return (
    <View accessible accessibilityLabel={`You and ${partner.name}`} style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
      <View style={{ transform: [{ rotate: '-4deg' }], marginRight: -size * 0.22 }}>
        <PersonSeal name={partner.name} portrait={partner.portrait} size={size} />
      </View>
      <View style={{ transform: [{ rotate: '4deg' }] }}>
        <PersonSeal name={name || 'you'} portrait={portrait} size={size} personal frame={frame} />
      </View>
      <View style={{ position: 'absolute', left: size * 0.78 - heart / 2, bottom: -heart * 0.25, width: heart, height: heart, borderRadius: heart / 2,
        backgroundColor: theme.couple ? theme.couple.heart : colors.gilt, alignItems: 'center', justifyContent: 'center', borderWidth: 2,
        borderColor: theme.couple ? WAX_RIM : colors.giltBright }}>
        <Ionicons name="heart" size={heart * 0.6} color={theme.couple ? WAX_RIM : colors.panel} />
      </View>
    </View>
  );
}

/** The partner shown with your portrait on Home, in couple view (null otherwise). */
export function useHomePartner(): { name: string; portrait: string | null } | null {
  const c = useCouple();
  const partner = usePartner();
  return showsCouple(c) && partner ? partner : null;
}

/** Two lovebirds side by side on a wire (rose and cream), drawn small beside "You & Sam" and on Sam's letter. */
export function Lovebirds({ width, ink }: { width: number; ink: string }) {
  const h = width * 0.5;
  const line = { stroke: BIRD_INK, strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={width} height={h} viewBox="0 0 140 70">
      <Path d="M2 54 Q70 66 138 50" fill="none" stroke={ink} strokeWidth={2} />
      {/* The rose one, looking right. */}
      <Path d="M30 44 L20 50 L24 42 Z" fill={BIRD_ROSE} {...line} />
      <Ellipse cx={44} cy={40} rx={15} ry={13} fill={BIRD_ROSE} {...line} />
      <Circle cx={53} cy={26} r={9.5} fill={BIRD_ROSE} {...line} />
      <Path d="M62 25 L68 27.5 L62 30 Z" fill={BIRD_BEAK} {...line} strokeWidth={1.1} />
      <Circle cx={56} cy={24.5} r={2} fill={BIRD_INK} />
      <Path d="M36 38 Q44 33 50 41 Q44 46 36 38 Z" fill={BIRD_ROSE_DEEP} {...line} strokeWidth={1.1} />
      <Path d="M42 52 L41 57 M48 52 L48 57" {...line} />
      {/* The cream one, looking left. */}
      <Path d="M110 44 L120 50 L116 42 Z" fill={BIRD_CREAM} {...line} />
      <Ellipse cx={96} cy={40} rx={15} ry={13} fill={BIRD_CREAM} {...line} />
      <Circle cx={87} cy={26} r={9.5} fill={BIRD_CREAM} {...line} />
      <Path d="M78 25 L72 27.5 L78 30 Z" fill={BIRD_BEAK} {...line} strokeWidth={1.1} />
      <Circle cx={84} cy={24.5} r={2} fill={BIRD_INK} />
      <Path d="M104 38 Q96 33 90 41 Q96 46 104 38 Z" fill={BIRD_CREAM_DEEP} {...line} strokeWidth={1.1} />
      <Path d="M92 52 L92 57 M98 52 L99 57" {...line} />
    </Svg>
  );
}

const BIRD_INK = '#472729';
const BIRD_ROSE = '#E9897B';
const BIRD_ROSE_DEEP = '#C98D76';
const BIRD_CREAM = '#FFF5DD';
const BIRD_CREAM_DEEP = '#EBD9C4';
const BIRD_BEAK = '#DFAA52';
/** The wax heart's double rim and the Miss you face. */
const WAX_RIM = '#FFE6B7';
/** The white border of a little print. */
const PRINT_WHITE = '#FFFDF7';
/** Faint ruling on the note paper. */
const RULE = 'rgba(158, 112, 68, 0.14)';
/** The share switch, off: a plain grey track and an empty heart. */
const SWITCH_OFF = '#77736E';
const SWITCH_OFF_HEART = '#54483D';

/**
 * The envelope's proportions, as shares of its width (the prototype's, `prototypes/washi-themes.html`): its height,
 * how far the note stands out above it, the note's side and foot insets, the front's top and the V cut into it.
 */
const ENV_H = 0.726;
const NOTE_OUT = 0.219;
const NOTE_SIDE = 0.069;
const NOTE_FOOT = 0.207;
const FRONT_TOP = 0.069;
const FRONT_V = 0.3;
const ENV_RADIUS = 0.035;
/** Washi tiles on the envelope's front, as a share of its width, and their strength (only at its sides). */
const FRONT_TILE = 0.35;
const FRONT_PRINT = 0.43;

/** The envelope's front: the paper's dye with a sheen and its washi print fading out towards the middle. */
function envelopeFront(w: number, h: number, dye: string, sheet: string, paper: string, radius: number): string {
  const v = h * FRONT_V;
  const r = radius;
  const d = `M0 0 L${w / 2} ${v} L${w} 0 L${w} ${h - r} Q${w} ${h} ${w - r} ${h} L${r} ${h} Q0 ${h} 0 ${h - r} Z`;
  const tile = Math.round(w * FRONT_TILE);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>`
    + `<pattern id="w" width="${tile}" height="${tile}" patternUnits="userSpaceOnUse"><g transform="scale(${tile / 100})">${washiTileBody(paper, sheet)}</g></pattern>`
    + '<linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.13"/><stop offset="0.6" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="1" stop-color="#201509" stop-opacity="0.15"/></linearGradient>'
    + '<linearGradient id="f" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity="1"/><stop offset="0.34" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.66" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="1"/></linearGradient>'
    + `<mask id="m"><rect width="${w}" height="${h}" fill="url(#f)"/></mask><clipPath id="c"><path d="${d}"/></clipPath></defs>`
    + `<g clip-path="url(#c)"><rect width="${w}" height="${h}" fill="${dye}"/><rect width="${w}" height="${h}" fill="url(#s)"/>`
    + `<rect width="${w}" height="${h}" fill="url(#w)" opacity="${FRONT_PRINT}" mask="url(#m)"/></g></svg>`;
}

/** The torn strip of washi tape holding the note: the dye, printed, with ragged ends. */
function washiTape(w: number, h: number, dye: string, print: string, paper: string): string {
  const pts = [[0, 0], [1, 0], [0.97, 0.25], [1, 0.48], [0.97, 0.77], [1, 1], [0, 1], [0.03, 0.7], [0, 0.4], [0.03, 0.25]]
    .map(([x, y]) => `${x! * w},${y! * h}`).join(' ');
  const tile = Math.round(h * 1.7);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>`
    + `<pattern id="w" width="${tile}" height="${tile}" patternUnits="userSpaceOnUse"><g transform="scale(${tile / 100})">${washiTileBody(paper, print)}</g></pattern>`
    + `<clipPath id="c"><polygon points="${pts}"/></clipPath></defs><g clip-path="url(#c)" opacity="0.72">`
    + `<rect width="${w}" height="${h}" fill="${dye}"/><rect width="${w}" height="${h}" fill="url(#w)" opacity="0.45"/></g></svg>`;
}

/** A little round face, sad (Miss you) and crying once it's sent. */
function SadFace({ size, crying }: { size: number; crying: boolean }) {
  return (
    <Svg width={size} height={size * 0.95} viewBox="0 0 40 38">
      <Ellipse cx={20} cy={19} rx={17} ry={15.5} fill={WAX_RIM} stroke="#64392C" strokeWidth={1.8} />
      <Path d="M8 13Q12 13 15 9M25 9Q28 13 32 13M17 27Q20 23 23 27" stroke="#583227" strokeWidth={2} strokeLinecap="round" fill="none" />
      {[12, 28].map((x) => (
        <G key={x} transform={`translate(${x} 19)`}>
          <Ellipse cy={4} rx={5} ry={2.5} fill="#F59A91" />
          <Circle r={4.3} fill="#412A28" />
          <Circle cx={-1} cy={-1.5} r={1.55} fill="#FFFFFF" />
          <Circle cx={1.5} cy={1.6} r={0.85} fill="#FFFFFF" />
        </G>
      ))}
      {crying ? <Path d="M30 22Q22 32 30 32Q38 32 30 22Z" fill="#A6DFF5" stroke="#497591" strokeWidth={1.2} /> : null}
    </Svg>
  );
}

/** The envelope icon on the share slip (a heart sealing it). */
function MailMark({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size * 0.9} viewBox="0 0 38 34">
      <G transform="translate(19 17)">
        <G fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M-15 -10 H15 Q18 -10 18 -7 V8 Q18 11 15 11 H-15 Q-18 11 -18 8 V-7 Q-18 -10 -15 -10 Z" />
          <Path d="M-14-8L0 2 14-8M-14 10L-5 0M14 10L5 0" />
        </G>
        <Path transform="translate(0 1) scale(0.88)" d="M0 6C-13-2-4-10 0-4C4-10 13-2 0 6Z" fill={color} />
      </G>
    </Svg>
  );
}

/**
 * Miss you, as a cream slip with a dashed edge on the envelope: a sad little face and the words; once sent it cries
 * (no words) and leans the other way until you can send another (10 minutes).
 */
function MissYouSlip({ width }: { width: number }) {
  const c = useCouple();
  const theme = useTheme();
  const { typography } = theme;
  const pal = theme.couple;
  const [, setTick] = useState(0);
  const ready = canMiss(c, new Date());
  useEffect(() => {
    if (ready || !c.lastMiss) return;
    const wait = new Date(c.lastMiss).getTime() + MISS_GAP_MS - Date.now();
    const timer = setTimeout(() => setTick((n) => n + 1), Math.max(1000, wait));
    return () => clearTimeout(timer);
  }, [ready, c.lastMiss]);
  if (c.status !== 'together' || !pal) return null;
  const h = Math.round(width * 0.145);
  // Sent, it stays full cream (a disabled press would fade it) and leans the other way: the face cries instead.
  return (
    <View style={{ transform: [{ rotate: ready ? '-3deg' : '2deg' }] }}>
    <PressableScale onPress={() => { if (!ready) return; sendHaptic(); void missYou(); }} hitSlop={6}
      accessibilityRole="button" accessibilityState={{ disabled: !ready }} accessibilityLabel={ready ? 'Miss you: tell them you miss them' : 'Miss you sent'}
      style={{ minWidth: width * 0.5, height: h, paddingHorizontal: width * 0.046, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        gap: width * 0.023, backgroundColor: pal.sheet, borderRadius: 3, boxShadow: '0px 3px 4px rgba(33, 17, 8, 0.27)' }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: 3, left: 3, right: 3, bottom: 3, borderRadius: 2, borderWidth: 1, borderStyle: 'dashed', borderColor: withAlpha(pal.dye, 0.48) }} />
      <SadFace size={h * (ready ? 0.72 : 0.86)} crying={!ready} />
      {ready ? <Text style={[typography.hand, { color: pal.back, fontSize: Math.round(h * 0.56), lineHeight: Math.round(h * 0.66) }]}>{'Miss you '}</Text> : null}
    </PressableScale>
    </View>
  );
}

/** "For you, Sam": a slip like the bar with a heart switch (on: shared with them; off: just for you). */
function ShareSlip({ name, shared, onChange }: { name: string; shared: boolean; onChange: (next: boolean) => void }) {
  const theme = useTheme();
  const { typography, spacing } = theme;
  const pal = theme.couple!;
  const reduce = useReducedMotion();
  const on = useSharedValue(shared ? 1 : 0);
  useEffect(() => { on.set(reduce ? (shared ? 1 : 0) : withTiming(shared ? 1 : 0, { duration: 220, easing: EASE_OUT })); }, [shared, reduce, on]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: on.get() * SWITCH_TRAVEL }] }));
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(on.get(), [0, 1], [SWITCH_OFF, pal.dye]) }));
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: shared }} accessibilityLabel={`Share today's page with ${name}`}
      onPress={() => { toggleHaptic(!shared); onChange(!shared); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 70, paddingLeft: spacing.md, paddingRight: spacing.lg,
        borderRadius: 4, backgroundColor: pal.slip, transform: [{ rotate: '0.6deg' }], boxShadow: `0px 2px 4px rgba(39, 19, 2, 0.17), inset 0px 0px 0px 1px rgba(149, 116, 74, 0.27)` }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: 4, left: 4, right: 4, bottom: 4, borderRadius: 3, borderWidth: 1, borderStyle: 'dashed', borderColor: withAlpha(pal.slipInk, 0.32) }} />
      <View style={{ transform: [{ rotate: '-10deg' }], opacity: shared ? 1 : 0.6 }}><MailMark size={42} color={pal.title} /></View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[typography.hand, { color: pal.slipInk, fontSize: 24, lineHeight: 28 }]}>{shared ? `For you, ${name} ` : 'Just for me '}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[typography.print, { color: pal.slipInk, fontSize: 15, lineHeight: 18 }]}>
          {shared ? `Sharing today’s page with ${name}` : 'Keeping today’s page private'}
        </Text>
      </View>
      <Animated.View style={[{ width: SWITCH_W, padding: 3, borderRadius: SWITCH_W / 2, borderWidth: 1, borderColor: pal.gilt,
        boxShadow: 'inset 0px 2px 3px rgba(22, 10, 7, 0.31)' }, track]}>
        <Animated.View style={[{ width: KNOB_W, height: KNOB_W, borderRadius: KNOB_W / 2, backgroundColor: pal.sheet, alignItems: 'center', justifyContent: 'center',
          boxShadow: '0px 1px 2px rgba(33, 20, 16, 0.4)' }, knob]}>
          <Ionicons name={shared ? 'heart' : 'heart-outline'} size={15} color={shared ? pal.heart : SWITCH_OFF_HEART} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}
const SWITCH_W = 58;
const KNOB_W = 26;
const SWITCH_TRAVEL = SWITCH_W - KNOB_W - 8;

/**
 * Your partner's page of today in its envelope (the washi prototype): the back in the paper's ink, the cream note
 * standing out of it with a strip of washi tape and the lovebirds, the dyed front printed with the paper's doodles,
 * a red wax heart, "Sam's page is here" and the Miss you slip. Before it comes the envelope waits empty.
 */
/** What of their page shows on the note standing out of the envelope. */
type EnvelopeLetter = Pick<ReceivedLetter, 'id' | 'body' | 'photoPath' | 'voicePath' | 'voiceTitle'>;

/**
 * The top of their page, on the note that stands out of the envelope (the user's ask, 2026-12-18): a photo page shows
 * the head of its photo as a little print, a voice page a cassette, a written page its first words in handwriting on
 * the note's rules. Nothing to show: the lovebirds.
 */
function NoteContent({ letter, w, rule }: { letter: EnvelopeLetter; w: number; rule: number }) {
  const { typography, colors } = useTheme();
  if (letter.photoPath) {
    return (
      <View style={{ position: 'absolute', top: w * 0.05, left: 0, right: 0, alignItems: 'center' }}>
        <View style={{ padding: w * 0.014, paddingBottom: w * 0.03, backgroundColor: PRINT_WHITE, transform: [{ rotate: '-2.5deg' }],
          boxShadow: '0px 2px 4px rgba(33, 17, 8, 0.3)' }}>
          <Image source={resolvePhotoUri(letter.photoPath)} contentFit="cover" style={{ width: w * 0.56, height: w * 0.42 }} />
        </View>
      </View>
    );
  }
  if (letter.voicePath) {
    return (
      <View style={{ position: 'absolute', top: w * 0.045, left: 0, right: 0, alignItems: 'center', transform: [{ rotate: '-3deg' }] }}>
        <Cassette width={w * 0.58} title={letter.voiceTitle || 'LookBack'} played={0.35} />
      </View>
    );
  }
  const words = letter.body.trim();
  if (!words) return <View style={{ position: 'absolute', right: w * 0.046, top: w * 0.05 }}><Lovebirds width={w * 0.3} ink={BIRD_INK} /></View>;
  // Each line sits on a rule (the line box is a rule apart); the first rule is left free, a letter's top margin, so
  // the words start clear of the washi tape.
  return (
    <Text numberOfLines={5} style={[typography.hand, { position: 'absolute', left: w * 0.06, right: w * 0.06, top: rule * 1.05,
      color: colors.inkBlue, fontSize: Math.round(rule * 0.74), lineHeight: rule }]}>
      {`${words} `}
    </Text>
  );
}

function PartnerEnvelope({ name, letter }: { name: string; letter: EnvelopeLetter | null }) {
  const theme = useTheme();
  const { typography } = theme;
  const letterId = letter?.id ?? null;
  const pal = theme.couple!;
  const [w, setW] = useState(0);
  const envH = w * ENV_H;
  const out = letterId ? w * NOTE_OUT : 0;
  const frontTop = w * FRONT_TOP;
  const frontH = envH - frontTop;
  const radius = w * ENV_RADIUS;
  const front = useMemo(() => (w ? envelopeFront(Math.round(w), Math.round(frontH), pal.dye, pal.sheet, pal.paper, radius) : ''), [w, frontH, pal.dye, pal.sheet, pal.paper, radius]);
  const tapeW = w * 0.265;
  const tapeH = w * 0.08;
  const tape = useMemo(() => (w ? washiTape(Math.round(tapeW), Math.round(tapeH), pal.dye, pal.print, pal.paper) : ''), [w, tapeW, tapeH, pal.dye, pal.print, pal.paper]);
  const seal = Math.round(w * 0.104);
  const body = w ? (
    <View style={{ height: envH + out }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: out, height: envH, borderRadius: radius, backgroundColor: pal.back, boxShadow: '0px 4px 8px rgba(41, 27, 20, 0.22)' }} />
      {letterId ? (
        <View style={{ position: 'absolute', left: w * NOTE_SIDE, right: w * NOTE_SIDE, top: 0, height: out + envH - w * NOTE_FOOT, borderRadius: 4,
          backgroundColor: pal.sheet, boxShadow: '0px 4px 8px rgba(20, 13, 9, 0.27)', overflow: 'visible' }}>
          {Array.from({ length: Math.floor((out + envH - w * NOTE_FOOT) / (w * 0.076)) }, (_, k) => (
            <View key={k} style={{ position: 'absolute', left: 0, right: 0, top: (k + 1) * w * 0.076, height: 1, backgroundColor: RULE }} />
          ))}
          {letter ? <NoteContent letter={letter} w={w} rule={w * 0.076} /> : null}
          <View style={{ position: 'absolute', left: w * 0.058, top: -tapeH * 0.36, transform: [{ rotate: '-7deg' }] }}>
            <SvgXml xml={tape} width={tapeW} height={tapeH} />
          </View>
        </View>
      ) : null}
      <View style={{ position: 'absolute', left: 0, right: 0, top: out + frontTop, height: frontH }}>
        <SvgXml xml={front} width={w} height={frontH} />
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: out + frontTop + w * 0.2, alignItems: 'center', gap: w * 0.025 }}>
        <View style={{ width: seal, height: seal, borderRadius: seal / 2, backgroundColor: pal.heart, borderWidth: 3, borderColor: WAX_RIM,
          alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-9deg' }], boxShadow: '0px 2px 4px rgba(41, 18, 17, 0.44)' }}>
          <View style={{ position: 'absolute', top: 1.5, left: 1.5, right: 1.5, bottom: 1.5, borderRadius: seal / 2, borderWidth: 1, borderColor: pal.heart }} />
          <Ionicons name="heart" size={seal * 0.42} color={WAX_RIM} />
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[typography.print, { color: pal.sheet, fontSize: Math.round(w * 0.076), lineHeight: Math.round(w * 0.096), alignSelf: 'stretch', textAlign: 'center' }]}>
          {letterId ? `${name}’s page is here ` : `Waiting for ${name}’s page `}
        </Text>
        <MissYouSlip width={w} />
      </View>
    </View>
  ) : null;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {letterId ? (
        <Pressable onPress={() => router.push(`/letter/${letterId}`)} accessibilityRole="button" accessibilityLabel={`Open ${name}'s page from today`}>
          <Raster>{body}</Raster>
        </Pressable>
      ) : <Raster>{body}</Raster>}
    </View>
  );
}

/** Weekday initials, Sunday first (`Date.getDay`). */
const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * The couple writing streak (the user's rule, 2026-12-18): days in a row you wrote to each other, both letters (yours
 * given to them, theirs come to you). A slip like "For you, Sam": the count, the last week as hearts (whole = both
 * letters, half = one, outline = none) with today ringed, and how today stands.
 */
function CoupleStreak({ partnerId, name, got, since, today }: { partnerId: string; name: string; got: readonly string[]; since: string; today: string }) {
  const theme = useTheme();
  const { typography, spacing } = theme;
  const pal = theme.couple!;
  const given = useGivenPages(partnerId);
  const sent = useMemo(() => sentDays(given), [given]);
  const streak = togetherStreak(sent, got, since, today);
  const week = letterWeek(sent, got, since, today);
  const now = letterDay(sent, got, today);
  const line = now === 'both' ? 'Both letters sent today'
    : now === 'mine' ? `Waiting for ${name}’s letter`
    : now === 'theirs' ? `${name} wrote to you · your turn`
    : 'Write to each other today';
  const ink = pal.slipInk;
  return (
    <View accessible accessibilityLabel={`Couple streak: ${streak} ${streak === 1 ? 'day' : 'days'} in a row writing to each other. ${line}.`}
      style={{ gap: spacing.sm, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderRadius: 4, backgroundColor: pal.slip,
        transform: [{ rotate: '-0.4deg' }], boxShadow: '0px 2px 4px rgba(39, 19, 2, 0.17), inset 0px 0px 0px 1px rgba(149, 116, 74, 0.27)' }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: 4, left: 4, right: 4, bottom: 4, borderRadius: 3, borderWidth: 1, borderStyle: 'dashed', borderColor: withAlpha(ink, 0.32) }} />
      <Text style={[typography.label, { color: pal.title, fontSize: 13, lineHeight: 17, letterSpacing: 2.4 }]}>{'COUPLE STREAK '}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
        <Text style={[typography.title, { color: pal.title, fontSize: 44, lineHeight: 50 }]}>{`${streak} `}</Text>
        <Text style={[typography.print, { color: ink, flex: 1, fontSize: 18, lineHeight: 23 }]}>{streak === 1 ? 'day of letters to each other' : 'days of letters to each other'}</Text>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {week.map(({ day, state }) => {
          const isToday = day === today;
          const icon = state === 'both' ? 'heart' : state === 'mine' || state === 'theirs' ? 'heart-half' : 'heart-outline';
          return (
            <View key={day} style={{ alignItems: 'center', gap: 2 }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
                borderWidth: isToday ? 1.5 : 0, borderStyle: 'dashed', borderColor: pal.gilt }}>
                {state === null
                  ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: withAlpha(ink, 0.3) }} />
                  : <Ionicons name={icon} size={22} color={state === 'none' ? withAlpha(ink, 0.35) : pal.heart} />}
              </View>
              <Text style={[typography.label, { color: withAlpha(ink, 0.7), fontSize: 12, lineHeight: 15 }]}>{WEEKDAY[new Date(`${day}T12:00:00`).getDay()]}</Text>
            </View>
          );
        })}
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[typography.small, { color: ink, fontSize: 15, lineHeight: 19 }]}>{`${line} `}</Text>
    </View>
  );
}

/**
 * Home, couple view (the washi prototype, 2026-12-18): "You & Sam" with two lovebirds on a wire; your partner's page of
 * today in its envelope (waiting empty until it comes; tap to read it) with the Miss you slip; then the "For you, Sam"
 * slip that shares today's page. The countdown shows while one of you is ending it.
 */
export function CoupleHome({ today }: { today: string }) {
  const c = useCouple();
  const partner = usePartner();
  const letters = useReceivedLetters();
  const theme = useTheme();
  const { typography, spacing, colors } = theme;
  const now = useMinuteClock(!!c.ending);
  const theirs = useMemo(() => letters.filter((l) => l.senderId === c.partner), [letters, c.partner]);
  if (!showsCouple(c) || !partner || !c.since || !theme.couple) return null;
  const pal = theme.couple;
  const since = toLocalDate(new Date(c.since));
  const got = theirs.map((l) => l.memoryDate);
  const years = anniversaryYears(since, today);
  const todays = theirs.filter((l) => l.memoryDate === today).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))[0];
  const shared = !c.privateDays.includes(today);
  const together = years ? `${years === 1 ? 'One year' : `${years} years`} together today` : null;
  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[typography.title, { color: pal.title, fontSize: 46, lineHeight: 54 }]}>{`You & ${partner.name} `}</Text>
          {together ? <Text style={[typography.small, { color: colors.onDeskMuted }]}>{together}</Text> : null}
        </View>
        <Lovebirds width={110} ink={pal.title} />
      </View>
      {c.ending ? (
        <Text style={[typography.small, { color: colors.giltBright }]}>
          {c.ending.by === 'me' ? `💔 Ending in ${timeLeft(endsAt(c.ending), now)} · You → Couple mode to come back` : `💔 ${partner.name} is ending it · ${timeLeft(endsAt(c.ending), now)} left`}
        </Text>
      ) : null}
      <PartnerEnvelope name={partner.name} letter={todays ?? null} />
      <ShareSlip name={partner.name} shared={shared} onChange={(v) => void setPageJustForMe(today, !v)} />
      <CoupleStreak partnerId={c.partner!} name={partner.name} got={got} since={since} today={today} />
    </View>
  );
}
