import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme, withAlpha } from '../theme';
import { usePageActive } from './PageActive';
import { PressableScale } from './PressableScale';
import { BarBadge, BarButton, BarCapsule, BarCard, HAND_TAIL, useInkCard, type BarSlot } from './Screen';
import { EASE_IN, EASE_OUT } from './transitions';

/** The icon disc beside each choice. */
const ICON = 40;

interface Choice {
  key: string;
  label: string;
  detail: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}

/** The round button's size. */
const ROUND = 48;

/** `slot`: a labelled "Add friend" capsule there instead of the round button (Chat, beside Search). */
export function AddFriendDial({ bottom, choices, slot }: { bottom: number; choices: readonly Choice[]; slot?: BarSlot }) {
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
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 30 }]}>
      <Animated.View pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(colors.deskDeep, 0.73) }, veil]}>
        <Pressable onPress={() => setOpen(false)} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View pointerEvents={open ? 'box-none' : 'none'} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        style={[{ position: 'absolute', left: spacing.gutter, right: spacing.gutter, bottom: bottom + (slot?.height ?? ROUND) + spacing.md, maxWidth: 410, alignSelf: 'center', transformOrigin: 'right bottom' }, sheet]}>
        <BarCard raster={false} radius={20} style={{ paddingTop: spacing.lg, paddingBottom: spacing.sm, paddingHorizontal: spacing.md }}>
          <View style={{ paddingHorizontal: spacing.xs, gap: 2, marginBottom: spacing.sm }}>
            <Text accessibilityRole="header" style={[typography.stamp, { color: colors.gilt, letterSpacing: 2 }]}>ADD A FRIEND</Text>
            <Text style={[typography.caption, { color: bar.muted }]}>{`Swap codes once, then pages go phone to phone${HAND_TAIL}`}</Text>
          </View>
          {choices.map((choice, i) => (
            <View key={choice.key}>
              {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth * 2, marginLeft: ICON + spacing.md + spacing.sm, backgroundColor: withAlpha(colors.gilt, 0.28) }} /> : null}
              <PressableScale onPress={() => pick(choice)} accessibilityRole="button" accessibilityLabel={`${choice.label}. ${choice.detail}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 68, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm }}>
                <BarBadge size={ICON}><Ionicons name={choice.icon} size={19} color={bar.ink} /></BarBadge>
                <View style={{ flex: 1 }}>
                  <Text style={[typography.label, { color: bar.ink }]}>{`${choice.label}${HAND_TAIL}`}</Text>
                  <Text style={[typography.small, { color: bar.muted }]}>{`${choice.detail}${HAND_TAIL}`}</Text>
                </View>
                <Ionicons name="chevron-forward" size={15} color={withAlpha(colors.gilt, 0.9)} />
              </PressableScale>
            </View>
          ))}
        </BarCard>
      </Animated.View>
      <PressableScale accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={open ? 'Close Add friend' : 'Add friend'}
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
      </PressableScale>
    </View>
  );
}
