import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { mixHex, useTheme, withAlpha } from '../theme';
import { CountMark } from './ChatterParts';
import { usePageActive } from './PageActive';
import { PressableScale } from './PressableScale';
import { BarButton, BarCapsule, BarCard, HAND_TAIL, useInkCard, type BarSlot } from './Screen';
import { Stitches } from './PaperTabs';
import { Texture } from './scrapbook/Texture';
import { EASE_IN, EASE_OUT } from './transitions';

/**
 * The box is a bento of tiles sized by how much each matters (the user's ask, 2026-12-18): the most important choice
 * (`size`, highest first) is a full-width tile on top, under it the next as a half-width tile and the last two as
 * quarter tiles. Username leads, unless someone is waiting: then Requests does.
 */
const HERO_H = 86;
const ROW_H = 98;
const TILE_RADIUS = 18;
/** Medallion and name sizes for the big, wide and small tiles. */
const TILE_ICON = [54, 40, 36] as const;
const TILE_NAME = [21, 17, 14] as const;

interface Choice {
  key: string;
  label: string;
  /** The one or two words under its round button. */
  short: string;
  /** How much it matters, 0–1: its round button is this share of the largest. */
  size: number;
  detail: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  /** A number waiting (friend requests): a gilt badge on the icon. */
  count?: number;
}

/** The round Add friend button's size. */
const ROUND = 48;

/** The count on a choice's icon and on the Add friend button (friend requests waiting). */
function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', top: -6, right: -8 }}>
      <CountMark count={count} />
    </View>
  );
}

/**
 * `slot`: a labelled "Add friend" capsule there instead of the round button (Chat, beside Search). `badge`: friend
 * requests waiting, shown on the button so they're seen without opening it. `away`: it steps aside where it stands (Search is stretching over its place).
 */
export function AddFriendDial({ bottom, choices, slot, badge = 0, away = false }: { away?: boolean; bottom: number; choices: readonly Choice[]; slot?: BarSlot; badge?: number }) {
  const theme = useTheme();
  const bar = useInkCard();
  const { colors, typography, spacing } = theme;
  const reduced = useReducedMotion();
  const active = usePageActive();
  const [requested, setOpen] = useState(false);
  const open = active && requested;
  const reveal = useSharedValue(0);
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (!active) setOpen(false);
  }

  useEffect(() => {
    reveal.set(withTiming(Number(open), { duration: reduced ? 0 : open ? 260 : 160, easing: open ? EASE_OUT : EASE_IN }));
    if (!open) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { setOpen(false); return true; });
    return () => back.remove();
  }, [open, reduced, reveal]);

  const aside = useSharedValue(0);
  useEffect(() => { aside.set(withTiming(Number(away), { duration: reduced ? 0 : away ? 90 : 220, easing: EASE_OUT })); }, [away, reduced, aside]);
  const asideStyle = useAnimatedStyle(() => ({ opacity: 1 - aside.get() }));

  const veil = useAnimatedStyle(() => ({ opacity: reveal.get() }));
  const sheet = useAnimatedStyle(() => {
    const p = reveal.get();
    return { opacity: Math.min(1, p * 1.6), transform: [{ translateY: reduced ? 0 : (1 - p) * 16 }, { scale: reduced ? 1 : 0.9 + p * 0.1 }] };
  });
  const plus = useAnimatedStyle(() => ({ opacity: 1 - reveal.get(), transform: [{ rotate: `${reduced ? 0 : reveal.get() * 30}deg` }] }));

  const pick = (choice: Choice) => {
    const finish = () => { setOpen(false); choice.onPress(); };
    reveal.set(withTiming(0, { duration: reduced ? 0 : 150, easing: EASE_IN }, (done) => {
      if (done) scheduleOnRN(finish);
    }));
  };

  return (
    // Above a search button stacked over it (zIndex 20): opened, its veil and choices cover that button.
    <Animated.View pointerEvents={away ? 'none' : 'box-none'} accessibilityElementsHidden={away} importantForAccessibility={away ? 'no-hide-descendants' : 'auto'} style={[StyleSheet.absoluteFill, { zIndex: 30 }, asideStyle]}>
      <Animated.View pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(colors.deskDeep, 0.73) }, veil]}>
        <Pressable onPress={() => setOpen(false)} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View pointerEvents={open ? 'box-none' : 'none'} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        style={[{ position: 'absolute', left: spacing.gutter, right: spacing.gutter, bottom: bottom + (slot?.height ?? ROUND) + spacing.md, maxWidth: 410, alignSelf: 'center', transformOrigin: 'right bottom' }, sheet]}>
        <BarCard raster={false} radius={20} style={{ paddingTop: spacing.lg, paddingBottom: spacing.sm, paddingHorizontal: spacing.md }}>
          <Text accessibilityRole="header" style={[typography.stamp, { color: colors.giltBright, letterSpacing: 2, paddingHorizontal: spacing.xs, marginBottom: spacing.md }]}>ADD A FRIEND</Text>
          <Bento choices={choices} onPick={pick} />
        </BarCard>
      </Animated.View>
      <PressableScale accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={open ? 'Close Add friend' : badge ? `Add friend, ${badge} ${badge === 1 ? 'request' : 'requests'}` : 'Add friend'}
        onPress={() => setOpen((value) => !value)} style={slot ? { position: 'absolute', left: slot.left, bottom } : { position: 'absolute', right: spacing.gutter, bottom }}>
        {slot ? (
          <BarCapsule width={slot.width} height={slot.height} icon="person-add-outline" label={open ? 'Close' : 'Add friend'}>
            <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
              <Animated.View style={plus}><Ionicons name="person-add-outline" size={20} color={bar.ink} /></Animated.View>
              <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, veil]}>
                <Ionicons name="close" size={22} color={bar.ink} />
              </Animated.View>
            </View>
          </BarCapsule>
        ) : (
          <BarButton size={ROUND}>
            <Animated.View style={plus}><Ionicons name="person-add-outline" size={20} color={bar.ink} /></Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, veil]}>
              <Ionicons name="close" size={22} color={bar.ink} />
            </Animated.View>
          </BarButton>
        )}
        {open ? null : <CountBadge count={badge} />}
      </PressableScale>
    </Animated.View>
  );
}

/** A gilt-ringed disc with the choice's icon in the title color, like a medallion pressed into the tile. */
function Medallion({ icon, size, count }: { icon: Choice['icon']; size: number; count?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
      backgroundColor: withAlpha(colors.gilt, 0.12), borderWidth: 1, borderColor: withAlpha(colors.gilt, 0.55) }}>
      <View pointerEvents="none" style={{ position: 'absolute', left: 3, right: 3, top: 3, bottom: 3, borderRadius: size / 2,
        borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(colors.gilt, 0.3) }} />
      <Ionicons name={icon} size={Math.round(size * 0.46)} color={colors.giltBright} />
      <CountBadge count={count ?? 0} />
    </View>
  );
}

/** One tile of the bento: the bar's paper lifted a touch off the card, its grain, a gilt rule and a soft shadow. */
function Tile({ choice, rank, onPick, style }: { choice: Choice; rank: 0 | 1 | 2; onPick: (choice: Choice) => void; style: object }) {
  const theme = useTheme();
  const bar = useInkCard();
  const { colors, typography, spacing } = theme;
  const face = mixHex(bar.bg, '#FFFFFF', theme.dark ? 0.05 : 0.3);
  const name = (
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
      style={[typography.label, { color: bar.ink, fontSize: TILE_NAME[rank], lineHeight: Math.round(TILE_NAME[rank] * 1.2),
        textAlign: rank === 2 ? 'center' : 'left', alignSelf: 'stretch' }]}>
      {`${rank === 0 ? choice.label : choice.short}${HAND_TAIL}`}
    </Text>
  );
  const detail = rank === 2 || !choice.detail ? null : (
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[typography.fine, { color: bar.muted, fontStyle: 'italic', alignSelf: 'stretch' }]}>
      {`${choice.detail}${HAND_TAIL}`}
    </Text>
  );
  return (
    <PressableScale onPress={() => onPick(choice)} accessibilityRole="button"
      accessibilityLabel={`${choice.label}${choice.count ? `, ${choice.count} waiting` : ''}. ${choice.detail}`}
      style={[{ borderRadius: TILE_RADIUS, backgroundColor: face, boxShadow: theme.shadow(undefined, rank === 0 ? 1.6 : 1.2), overflow: 'visible' }, style]}>
      <Texture kind="paper" opacity={bar.texture} radius={TILE_RADIUS} />
      <Stitches radius={TILE_RADIUS} inset={5} />
      {rank === 0 ? (
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md }}>
          <Medallion icon={choice.icon} size={TILE_ICON[0]} count={choice.count} />
          <View style={{ flex: 1, gap: 2 }}>{name}{detail}</View>
          <Ionicons name="arrow-forward" size={20} color={withAlpha(colors.giltBright, 0.85)} />
        </View>
      ) : rank === 1 ? (
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm }}>
          <Medallion icon={choice.icon} size={TILE_ICON[1]} count={choice.count} />
          <View style={{ flex: 1, gap: 1 }}>{name}{detail}</View>
        </View>
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs }}>
          <Medallion icon={choice.icon} size={TILE_ICON[2]} count={choice.count} />
          {name}
        </View>
      )}
    </PressableScale>
  );
}

/** The choices laid out by importance: one full width, then one half and two quarters. */
function Bento({ choices, onPick }: { choices: readonly Choice[]; onPick: (choice: Choice) => void }) {
  const { spacing } = useTheme();
  // Highest first; a stable sort keeps the given order between equals.
  const [first, second, ...rest] = [...choices].sort((a, b) => b.size - a.size);
  if (!first) return null;
  const gap = spacing.sm;
  return (
    <View style={{ gap, marginBottom: spacing.sm }}>
      <Tile choice={first} rank={0} onPick={onPick} style={{ height: HERO_H }} />
      {second || rest.length ? (
        <View style={{ flexDirection: 'row', height: ROW_H, gap }}>
          {second ? <Tile choice={second} rank={1} onPick={onPick} style={{ flex: 2 }} /> : null}
          {rest.slice(0, 2).map((choice) => <Tile key={choice.key} choice={choice} rank={2} onPick={onPick} style={{ flex: 1 }} />)}
        </View>
      ) : null}
    </View>
  );
}
