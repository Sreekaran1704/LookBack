import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { countdown } from '../lib/chat';
import { flapHaptic, rewardHaptic } from '../lib/haptics';
import { mixHex, useTheme, withAlpha } from '../theme';
import { EASE_IN, EASE_IN_OUT, EASE_OUT } from './transitions';

const BOX_W = 132;
const BODY_H = 70;
const LID_H = 24;
const RIBBON = 14;
/** The unwrap: the lid and bow fly off, then the box drops away and the words come out. */
const LID_OFF_MS = 420;
const BOX_OFF_MS = 300;
const WORDS_IN_MS = 360;

/**
 * A time bomb in the chat: the message arrives wrapped like a gift (leather box, gilt ribbon and bow) with its countdown
 * ticking under it. Once it runs out, theirs wiggles and waits for a tap to be unwrapped; yours simply opens. Until then
 * the words aren't drawn at all.
 */
export function WrappedGift({ opensAt, mine, unwrapped, name, onUnwrap, children }: {
  /** When it can be opened (ISO). */
  opensAt: string;
  mine: boolean;
  unwrapped: boolean;
  /** Their name (on yours: "opens for Anitha in …"). */
  name: string;
  onUnwrap: () => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  const { colors, typography, spacing } = theme;
  const reduceMotion = useReducedMotion();
  const [now, setNow] = useState(() => new Date());
  const left = countdown(opensAt, now);
  const due = !left;
  const [opening, setOpening] = useState(false);
  const [opened, setOpened] = useState(false);
  const open = opened || (due && (mine || unwrapped) && !opening);

  // The countdown ticks once a second, only while there's one to show.
  useEffect(() => {
    if (open || due) return undefined;
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [opensAt, open, due]);

  const lid = useSharedValue(0);
  const box = useSharedValue(0);
  const wiggle = useSharedValue(0);
  const ready = due && !mine && !unwrapped && !opening;
  // Ready to unwrap: a little shake every so often, asking for the tap.
  useEffect(() => {
    if (!ready || reduceMotion) return;
    wiggle.set(withRepeat(withSequence(
      withDelay(1200, withTiming(1, { duration: 90, easing: EASE_OUT })),
      withTiming(-1, { duration: 120, easing: EASE_IN_OUT }),
      withTiming(1, { duration: 120, easing: EASE_IN_OUT }),
      withTiming(0, { duration: 90, easing: EASE_OUT }),
    ), -1));
    return () => wiggle.set(0);
  }, [ready, reduceMotion, wiggle]);

  const unwrap = () => {
    if (!ready) return;
    setOpening(true);
    flapHaptic(true);
    wiggle.set(0);
    const lidMs = reduceMotion ? 0 : LID_OFF_MS;
    lid.set(withTiming(1, { duration: lidMs, easing: EASE_OUT }));
    box.set(withDelay(lidMs * 0.6, withTiming(1, { duration: reduceMotion ? 0 : BOX_OFF_MS, easing: EASE_IN })));
    setTimeout(() => {
      rewardHaptic();
      setOpened(true);
      onUnwrap();
    }, lidMs * 0.6 + (reduceMotion ? 0 : BOX_OFF_MS));
  };

  const lidStyle = useAnimatedStyle(() => ({
    opacity: 1 - lid.get(),
    transform: [{ translateY: -56 * lid.get() }, { translateX: 18 * lid.get() }, { rotate: `${-22 * lid.get()}deg` }],
  }));
  const boxStyle = useAnimatedStyle(() => ({
    opacity: 1 - box.get(),
    transform: [{ rotate: `${4 * wiggle.get()}deg` }, { scale: 1 - 0.12 * box.get() }],
  }));

  if (open) {
    return <Animated.View entering={opened && !reduceMotion ? FadeIn.duration(WORDS_IN_MS) : undefined}>{children}</Animated.View>;
  }

  const leather = theme.card.face;
  const gilt = theme.card.gilt;
  const lidFace = mixHex(leather, '#FFFFFF', 0.1);
  const line = left
      ? mine ? `opens for ${name} in ${left}` : `opens in ${left}`
      : mine ? 'opened' : 'Tap to unwrap';
  return (
    <Pressable onPress={ready ? unwrap : undefined} disabled={!ready} accessibilityRole={ready ? 'button' : undefined}
      accessibilityLabel={ready ? 'Unwrap the gift' : `A wrapped gift, ${line}`}
      style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs, minWidth: BOX_W + spacing.xl }}>
      <Animated.View style={[{ width: BOX_W, height: BODY_H + LID_H + 24, justifyContent: 'flex-end' }, boxStyle]}>
        {/* The box: leather, a gilt ribbon down and across, a fine tooled line round the edge. */}
        <View style={{ width: BOX_W - 10, alignSelf: 'center', height: BODY_H, borderRadius: 6, backgroundColor: leather, overflow: 'hidden',
          boxShadow: theme.shadow(undefined, 1.6), borderWidth: 1, borderColor: withAlpha(gilt, 0.5) }}>
          <View style={{ position: 'absolute', left: (BOX_W - 10 - RIBBON) / 2, top: 0, bottom: 0, width: RIBBON, backgroundColor: gilt }} />
          <View style={{ position: 'absolute', top: (BODY_H - RIBBON) / 2, left: 0, right: 0, height: RIBBON, backgroundColor: gilt }} />
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 8, backgroundColor: withAlpha('#000000', 0.18) }} />
        </View>
        {/* The lid with the bow on it: what flies off. */}
        <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom: BODY_H - 4, alignItems: 'center' }, lidStyle]}>
          <Bow gilt={gilt} />
          <View style={{ width: BOX_W, height: LID_H, borderRadius: 5, backgroundColor: lidFace, overflow: 'hidden',
            boxShadow: theme.shadow(undefined, 1), borderWidth: 1, borderColor: withAlpha(gilt, 0.55) }}>
            <View style={{ position: 'absolute', left: (BOX_W - RIBBON) / 2, top: 0, bottom: 0, width: RIBBON, backgroundColor: gilt }} />
          </View>
        </Animated.View>
      </Animated.View>
      <Text style={[ready ? typography.print : typography.small, { color: ready ? colors.cardInk : colors.cardMuted, fontVariant: ['lining-nums', 'tabular-nums'], textAlign: 'center', alignSelf: 'stretch' }]}>
        {line}
      </Text>
    </Pressable>
  );
}

/** How wide the gift is for its height. */
export const GIFT_SHAPE = BOX_W / (BODY_H + LID_H + 24);
/** The same gift, still and `width` wide: in Chatter's comic panel. */
export function GiftStill({ width }: { width: number }) {
  const { card } = useTheme();
  const k = width / BOX_W;
  const [face, gilt] = [card.face, card.gilt];
  return (
    <View style={{ width, height: (BODY_H + LID_H + 24) * k }}>
      <View style={{ width: BOX_W, height: BODY_H + LID_H + 24, justifyContent: 'flex-end', transformOrigin: 'top left', transform: [{ scale: k }] }}>
        <View style={{ width: BOX_W - 10, alignSelf: 'center', height: BODY_H, borderRadius: 6, backgroundColor: face, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', left: (BOX_W - 10 - RIBBON) / 2, top: 0, bottom: 0, width: RIBBON, backgroundColor: gilt }} />
          <View style={{ position: 'absolute', top: (BODY_H - RIBBON) / 2, left: 0, right: 0, height: RIBBON, backgroundColor: gilt }} />
        </View>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: BODY_H - 4, alignItems: 'center' }}>
          <Bow gilt={gilt} />
          <View style={{ width: BOX_W, height: LID_H, borderRadius: 5, backgroundColor: mixHex(face, '#FFFFFF', 0.1), overflow: 'hidden' }}>
            <View style={{ position: 'absolute', left: (BOX_W - RIBBON) / 2, top: 0, bottom: 0, width: RIBBON, backgroundColor: gilt }} />
          </View>
        </View>
      </View>
    </View>
  );
}

/** Two gilt loops, a knot and two short tails, edged in a deeper gold so they read on a cream bubble. */
function Bow({ gilt }: { gilt: string }) {
  const edge = mixHex(gilt, '#000000', 0.35);
  const lift = '0 1px 2px rgba(0,0,0,0.4)';
  const loop = { width: 38, height: 26, borderRadius: 13, borderWidth: 6, borderColor: gilt, outlineWidth: 1, outlineColor: edge, boxShadow: lift } as const;
  return (
    <View style={{ width: 92, height: 30, marginBottom: -3, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', bottom: -6, left: 30, width: 8, height: 16, backgroundColor: gilt, borderRadius: 2, transform: [{ rotate: '28deg' }], boxShadow: lift }} />
      <View style={{ position: 'absolute', bottom: -6, right: 30, width: 8, height: 16, backgroundColor: gilt, borderRadius: 2, transform: [{ rotate: '-28deg' }], boxShadow: lift }} />
      <View style={[loop, { position: 'absolute', left: 4, top: 0, transform: [{ rotate: '-22deg' }] }]} />
      <View style={[loop, { position: 'absolute', right: 4, top: 0, transform: [{ rotate: '22deg' }] }]} />
      <View style={{ width: 16, height: 16, borderRadius: 8, marginTop: 8, backgroundColor: gilt, borderWidth: 1, borderColor: edge, boxShadow: lift }} />
    </View>
  );
}
