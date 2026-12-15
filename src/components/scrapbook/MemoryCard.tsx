import Ionicons from '@expo/vector-icons/Ionicons';
import { usePhotoUsable } from '../../hooks/usePhotoUsable';
import { MemoryPhoto } from './MemoryPhoto';
import { memo, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import type { Entry } from '../../data';
import { resolvePhotoUri } from '../../data';
import { formatDisplayDate } from '../../lib/dates';
import { CARD_HAND_LINE, CARD_HAND_SIZE, CARD_PAD, CARD_WORDS_GAP, memoryCardSides } from '../../lib/polaroid';
import { useTheme } from '../../theme';
import { bookSettleHaptic, cardEdgeHaptic } from '../../lib/haptics';
import { Texture } from './Texture';
import { EASE_OUT } from '../transitions';

/** The photograph follows a horizontal finger movement, then settles on one of its two sides.
 * Vertical movement remains available for reading and scrolling; the paper's corners also turn it. */
export const MemoryCard = memo(function MemoryCard({ entry, width, back, onTurn, samplePhoto, onEditSaid }: { entry: Entry; width: number; back: boolean; onTurn: () => void; samplePhoto?: number; onEditSaid?: () => void }) {
  const { typography, colors } = useTheme();
  const reduced = useReducedMotion();
  const [facingBack, setFacingBack] = useState(back);
  const y = useSharedValue(back ? 180 : 0);
  const startAngle = useSharedValue(back ? 180 : 0);
  const turning = useSharedValue(false);
  // A photo that isn't on the phone or can't be shown is drawn as no photo (not an empty "retry" box).
  const stored = usePhotoUsable(entry.photoPath);
  const photo = samplePhoto ?? (stored.usable ? { uri: resolvePhotoUri(entry.photoPath!) } : null);
  const picture = !!photo;
  // What was said on the tape (Voice in words). A page that is only a voice shows it on the front, as its words (the
  // cassette under the card plays it, so no sound wave here: that showed the voice twice); otherwise it is written on
  // the back, under the page's words.
  const said = entry.voiceText?.trim() ?? '';
  // Only a back with something new on it can be turned to (by P.T.O., a corner or a sideways pull).
  const { spokenOnly, words, frontLines, hasBack: turnOver, height } = memoryCardSides(entry.text, entry.voiceText, picture, width);
  useEffect(() => {
    const target = nearestSide(y.get(), back);
    const turns = Math.abs(target - y.get()) > 90;
    y.set(withTiming(target, { duration: reduced ? 0 : 480, easing: Easing.inOut(Easing.cubic) }, (finished) => {
      if (finished && turns) scheduleOnRN(bookSettleHaptic);
    }));
  }, [back, reduced, y]);
  const land = () => { bookSettleHaptic(); onTurn(); };
  const settle = (target: number, changed: boolean) => {
    'worklet';
    turning.set(true);
    y.set(withTiming(target, { duration: reduced ? 0 : 320, easing: EASE_OUT }, (finished) => {
      turning.set(false);
      if (finished && changed) scheduleOnRN(land);
    }));
  };
  const turnCorner = (direction: number) => {
    if (turning.get()) return;
    settle(nearestSide(y.get(), back) + direction * 180, true);
  };
  const pan = usePanGesture({
    enabled: turnOver,
    activeOffsetX: [-10, 10],
    failOffsetY: [-16, 16],
    onActivate: () => {
      cancelAnimation(y);
      turning.set(false);
      startAngle.set(y.get());
    },
    onUpdate: (event) => {
      // A leftward pull turns left, a rightward pull turns right, including from the back.
      const delta = Math.max(-180, Math.min(180, event.translationX / (width * 0.85) * 180));
      y.set(startAngle.get() + delta);
    },
    onDeactivate: (event) => {
      const changed = !event.canceled && (Math.abs(event.translationX) > width * 0.25 || Math.abs(event.velocityX) > 650);
      const direction = (Math.abs(event.velocityX) > 650 ? event.velocityX : event.translationX) >= 0 ? 1 : -1;
      settle(nearestSide(startAngle.get(), back) + (changed ? direction * 180 : 0), changed);
    },
  });
  useAnimatedReaction(
    () => Math.cos(y.get() * Math.PI / 180) < 0,
    (rear, previous) => {
      if (rear === previous) return;
      scheduleOnRN(setFacingBack, rear);
      // Passing edge-on: the faintest tick of the card's edge.
      if (previous !== null) scheduleOnRN(cardEdgeHaptic);
    },
  );
  const curlStyle = useAnimatedStyle(() => {
    const lift = reduced ? 0 : Math.abs(Math.sin(y.get() * Math.PI / 180));
    return { transform: [{ scale: 1 + lift * 0.7 }] };
  });
  const frontStyle = useAnimatedStyle(() => ({ opacity: Math.cos(y.get() * Math.PI / 180) >= 0 ? 1 : 0, transform: [{ perspective: 1100 }, { rotateY: `${y.get()}deg` }] }));
  const backStyle = useAnimatedStyle(() => ({ opacity: Math.cos(y.get() * Math.PI / 180) < 0 ? 1 : 0, transform: [{ perspective: 1100 }, { rotateY: `${y.get() + 180}deg` }] }));
  const paper = { width, height, backgroundColor: colors.paperWhite, padding: CARD_PAD, borderRadius: 2, boxShadow: '0px 12px 18px -8px rgba(35,25,15,0.45), 1px 2px 1px rgba(35,25,15,0.2)' };
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} style={{ width, height }}>
      <Animated.View pointerEvents={facingBack ? 'none' : 'auto'} style={[paper, { position: 'absolute' }, frontStyle]}>
        <Texture kind="paper" opacity={0.7} radius={2} />
        {photo ? <MemoryPhoto key={entry.photoPath ?? 'sample'} source={photo} cachePolicy="memory-disk" size={width - 28} onFail={samplePhoto ? undefined : stored.fail} />
          : spokenOnly ? (
            // A voice-only card: "what you said" (and the Edit pill while it can still be corrected); the date is at its foot.
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
              <Text style={[typography.caption, { color: colors.sepia, flex: 1 }]}>what you said</Text>
              {onEditSaid ? <EditPill onPress={onEditSaid} /> : null}
            </View>
          ) : <Text style={[typography.caption, { color: colors.sepia, marginBottom: 16 }]}>{formatDisplayDate(entry.localDate)}</Text>}
        {(() => {
          const text = <Text numberOfLines={frontLines} style={[typography.hand, { color: colors.inkBlue, fontSize: CARD_HAND_SIZE, lineHeight: CARD_HAND_LINE, marginTop: picture ? CARD_WORDS_GAP : 0, flex: spokenOnly && onEditSaid ? undefined : 1 }]}>{words.front ?? words.teaser ?? ''}{words.back ? '…' : ''}</Text>;
          // A voice-only card's front is what you said: tap it to correct the words.
          return spokenOnly && onEditSaid
            ? <Pressable onPress={onEditSaid} accessibilityRole="button" accessibilityLabel="Edit what you said" style={{ flex: 1 }}>{text}</Pressable>
            : text;
        })()}
        {turnOver ? <Pressable onPress={onTurn} accessibilityRole="button" accessibilityLabel="P.T.O. Turn over to read all your words" style={{ minHeight: 44, justifyContent: 'center' }}><Text style={[typography.caption, { color: colors.sepia, textAlign: 'right' }]}>P.T.O. ↪</Text></Pressable> : <Text style={[typography.caption, { color: colors.sepia, fontSize: 13, textAlign: 'right' }]}>{picture || spokenOnly ? formatDisplayDate(entry.localDate) : 'kept for your future self'}</Text>}
      </Animated.View>
      <Animated.View pointerEvents={facingBack ? 'auto' : 'none'} style={[paper, { position: 'absolute', backgroundColor: colors.paper }, backStyle]}>
        <Texture kind="paper" opacity={0.75} radius={2} />
        <Text style={[typography.caption, { color: colors.sepia, marginBottom: 12 }]}>{formatDisplayDate(entry.localDate)} · on the back</Text>
        <ScrollView nestedScrollEnabled style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }}>
          {entry.text.trim() || !said ? <Text selectable style={[typography.hand, { color: colors.inkBlue, fontSize: 25, lineHeight: 32 }]}>{entry.text.trim() || 'No words that day. Just a moment, kept.'}</Text> : null}
          {said ? (
            <View style={{ marginTop: entry.text.trim() ? 18 : 0, gap: 4 }}>
              {/* Tap the words to correct them (Whisper writes what it heard, slips and all). */}
              <Pressable disabled={!onEditSaid} onPress={onEditSaid} accessibilityRole="button" accessibilityLabel="Edit what you said" style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={[typography.caption, { color: colors.sepia, flex: 1 }]}>what you said</Text>
                  {onEditSaid ? <EditPill /> : null}
                </View>
                <Text style={[typography.hand, { color: colors.inkBlue, fontSize: 22, lineHeight: 28 }]}>{said}</Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
        <Text style={[typography.caption, { color: colors.sepia, fontSize: 13, textAlign: 'right', marginTop: 8 }]}>from the person you were then</Text>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', bottom: 1, right: 1, width: 16, height: 16, transformOrigin: 'bottom right', backgroundImage: `linear-gradient(135deg, transparent 42%, ${colors.kraft} 47%, ${colors.paper} 58%, ${colors.paperWhite} 95%)` }, curlStyle]} />
      {turnOver && ([-1, 1] as const).flatMap((side) => ([false, true] as const).map((bottom) => (
        <Pressable key={`${side}-${bottom}`} onPress={() => turnCorner(side)} accessibilityRole="button" accessibilityLabel={`Turn the ${side < 0 ? 'left' : 'right'} corner of the memory`} hitSlop={4}
          style={{ position: 'absolute', width: 44, height: 44, [side < 0 ? 'left' : 'right']: 0, [bottom ? 'bottom' : 'top']: 0 }} />
      )))}
      </View>
    </GestureDetector>
  );
});

/** Use the nearest equivalent face so a leftward turn never gets animated back around the other way. */
function nearestSide(angle: number, back: boolean): number {
  'worklet';
  const face = back ? 180 : 0;
  return Math.round((angle - face) / 360) * 360 + face;
}

/** A small, plainly visible "Edit" pill (pencil + word), outlined in the sepia of the card's captions. */
function EditPill({ onPress }: { onPress?: () => void }) {
  const { colors, typography } = useTheme();
  const pill = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, borderWidth: 1.2, borderColor: colors.sepia }}>
      <Ionicons name="pencil" size={13} color={colors.sepia} />
      <Text style={[typography.caption, { color: colors.sepia, fontSize: 14, lineHeight: 18 }]}>Edit </Text>
    </View>
  );
  return onPress ? <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel="Edit what you said">{pill}</Pressable> : pill;
}
