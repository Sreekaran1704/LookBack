import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Image } from 'expo-image';
import { PixelRatio, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { sharingRepository } from '../data/sharingRepository';
import { usePeekFit } from '../hooks/useFit';
import type { Said } from '../lib/chatter';
import { pressHaptic, releaseHaptic } from '../lib/haptics';
import { gifFrom, keyboardPicture, songFrom } from '../lib/messageBody';
import { defaultPortrait, parsePortrait } from '../lib/portrait';
import { motion, useTheme } from '../theme';
import { waveBars } from '../theme/comic';
import { GoogleEmoji } from './ChatStickers';
import { Balloon, PEN, useComicInk, VOICE_BARS, type Drawn } from './ComicPanel';
import { GiftStill } from './GiftWrap';
import { PaperCard } from './ListParts';
import { holdPager } from './pagerPosition';
import { Cassette } from './scrapbook/Cassette';
import { SKIN } from './scrapbook/FilmPortrait';
import { portraitArtUri } from './scrapbook/portraitImage';
import { SealedLetter } from './scrapbook/SealedLetter';
import { Cover } from './Songs';
import { EASE_IN_OUT, EASE_OUT } from './transitions';

/** How long someone called up stays (ms), and longer by the letter while there's something to read. */
const UP_MS = 1300;
const READ_MS = 22;
/** Called while already up: a nod, as a share of the way down. */
const NOD = 0.16;
const NOD_MS = 110;

type Fit = ReturnType<typeof usePeekFit>;
const faceOf = (who: Drawn) => parsePortrait(who.portrait) ?? defaultPortrait(who.name);

/**
 * Whoever you're talking with, leaning over the top edge of the friends' card: no box of its own, only the two of you and one balloon. Whoever is speaking is up; the other has
 * ducked, eyes over the edge and fingers on it, listening. Flick the balloon sideways for what was said before: as each one comes in, its speaker comes up and the other goes
 * down with your finger. A tap on whoever is listening brings them up with the last thing they said, then they duck again. What isn't words stands out of its balloon, as on the widget's comic.
 * The card under them is everyone as a plain row, whoever you're talking with first.
 */
export function PeekTalk({ children, ...talk }: Talk & { /** The friends' rows, whoever you're talking with first. */ children: ReactNode }) {
  const { width, them, you, said } = talk;
  const fit = usePeekFit(width);
  const edge = said.length ? fit.stage : fit.head;
  return (
    <View style={{ width }}>
      {/* Someone else in the lead is another talk, but the same rows: they stay, and can travel. */}
      <PeekStage key={them.id} {...talk} />
      <PaperCard>{children}</PaperCard>
      <Fingers who={them} fit={fit} top={edge} />
      <Fingers who={you} fit={fit} right top={edge} />
    </View>
  );
}

interface Talk { width: number; them: Drawn & { id: string }; you: Drawn; /** Oldest first. */ said: readonly Said[]; when: (at: string | null) => string; onOpen: () => void }

export function PeekStage({ width, them, you, said, when, onOpen, size = 1 }: Talk & { /** Larger than on Chatter, where the rows under them matter too. */ size?: number }) {
  const fit = usePeekFit(width * size);
  const reduce = useReducedMotion();
  const list = useRef<ComponentRef<typeof Animated.ScrollView>>(null);
  const last = said.length - 1;
  const at = useSharedValue(Math.max(0, last));
  const sides = useMemo(() => said.map((s) => Number(s.mine)), [said]);
  // Whose turn it is where the balloons are: 0 theirs, 1 yours, and between the two while they slide.
  const turn = useDerivedValue(() => {
    const from = Math.min(sides.length - 1, Math.max(0, Math.floor(at.get())));
    return interpolate(at.get() - from, [0.15, 0.85], [sides[from] ?? 0, sides[from + 1] ?? sides[from] ?? 0], 'clamp');
  });
  const theirs = useDerivedValue(() => 1 - turn.get());
  const onScroll = useAnimatedScrollHandler((e) => { at.set(e.contentOffset.x / width); });
  // It opens on the newest; something new slides in from the right, where newer things are.
  const placed = useRef(false);
  const toEnd = () => { list.current?.scrollToEnd({ animated: placed.current && !reduce }); placed.current = true; };
  // A tap on whoever has ducked: up they come with the last thing they said, and down again by themselves once it's been read, back to where the talk was. Your finger on the
  // talk keeps it where it is. Someone who has said nothing just looks up; whoever is already up nods.
  const theirPop = useSharedValue(0);
  const yourPop = useSharedValue(0);
  const leftUp = useDerivedValue(() => Math.min(1, Math.max(0, theirs.get() + theirPop.get())));
  const rightUp = useDerivedValue(() => Math.min(1, Math.max(0, turn.get() + yourPop.get())));
  const down = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stay = () => { if (down.current) clearTimeout(down.current); down.current = null; };
  useEffect(() => stay, []);
  const call = (mine: boolean) => {
    const here = Math.min(last, Math.max(0, Math.round(at.get())));
    const i = said.findLastIndex((s) => s.mine === mine);
    const pop = mine ? yourPop : theirPop;
    const [rise, sink] = [{ duration: reduce ? 0 : motion.sheetInMs, easing: EASE_OUT }, { duration: reduce ? 0 : motion.sheetOutMs, easing: EASE_IN_OUT }];
    if (said[here]?.mine === mine) { pop.set(withSequence(withTiming(-NOD, { duration: NOD_MS, easing: EASE_OUT }), withTiming(0, { duration: NOD_MS * 1.6, easing: EASE_OUT }))); return; }
    if (i < 0) { pop.set(withSequence(withTiming(1, rise), withDelay(UP_MS, withTiming(0, sink)))); return; }
    stay();
    list.current?.scrollTo({ x: i * width, animated: !reduce });
    down.current = setTimeout(() => list.current?.scrollTo({ x: here * width, animated: !reduce }), UP_MS + READ_MS * Math.min(said[i]!.words.length, 90));
  };
  const many = said.length > 1;
  return (
      <View style={{ height: said.length ? fit.stage : fit.head }}>
        {said.length ? (
          <Animated.ScrollView ref={list} horizontal pagingEnabled scrollEnabled={many} showsHorizontalScrollIndicator={false} overScrollMode="never" keyboardShouldPersistTaps="handled"
            onScroll={onScroll} scrollEventThrottle={8} onContentSizeChange={toEnd} style={StyleSheet.absoluteFill}
            // A sideways drag here moves the talk, not the page.
            onTouchStart={() => { stay(); if (many) holdPager(true); }} onTouchEnd={() => holdPager(false)} onTouchCancel={() => holdPager(false)} onMomentumScrollEnd={() => holdPager(false)}>
            {said.map((s, i) => (
              <View key={`${s.at}|${s.mine}`} style={{ width, height: fit.stage, justifyContent: 'flex-end', paddingBottom: fit.over, paddingLeft: s.mine ? 0 : fit.beside, paddingRight: s.mine ? fit.beside : 0 }}>
                <Pressable onPress={onOpen} onPressIn={pressHaptic} onPressOut={releaseHaptic} unstable_pressDelay={80} accessibilityRole="button"
                  accessibilityLabel={[s.mine ? 'You' : them.name, s.words, when(s.at)].filter(Boolean).join(', ')} accessibilityHint="Opens your chat"
                  style={({ pressed }) => ({ alignSelf: s.mine ? 'flex-end' : 'flex-start', maxWidth: '100%', opacity: pressed ? 0.86 : 1 })}>
                  <Words said={s} when={[s.mine ? 'You' : '', s.mine && i === last && s.state ? s.state : when(s.at)].filter(Boolean).join(' · ')} fit={fit} />
                </Pressable>
              </View>
            ))}
          </Animated.ScrollView>
        ) : null}
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: fit.head, overflow: 'hidden' }}>
          <Head who={them} up={leftUp} fit={fit} label={`What ${them.name} said last`} onPress={() => call(false)} />
          <Head who={you} up={rightUp} fit={fit} right label="What you said last" onPress={() => call(true)} />
        </View>
      </View>
  );
}

/** You alone, looking over the edge of a card that says who's missing and what to do about it. */
export function PeekAlone({ width, you, title, message }: { width: number; you: Drawn; title: string; message: string }) {
  const { colors, typography, spacing } = useTheme();
  const fit = usePeekFit(width);
  const up = useSharedValue(1);
  return (
    <View style={{ width }}>
      <View style={{ height: fit.head, overflow: 'hidden' }}><Head who={you} up={up} fit={fit} right /></View>
      <PaperCard style={{ padding: spacing.lg, gap: spacing.xs }}>
        <Text accessibilityRole="header" style={[typography.cardTitle, { color: colors.cardInk }]}>{title}</Text>
        <Text style={[typography.small, { color: colors.cardMuted }]}>{message}</Text>
      </PaperCard>
      <Fingers who={you} fit={fit} right top={fit.head} />
    </View>
  );
}

/** Someone behind the card's edge: all the way up, or ducked to their eyes. */
function Head({ who, up, fit, right = false, label, onPress }: { who: Drawn; up: SharedValue<number>; fit: Fit; right?: boolean; label?: string; onPress?: () => void }) {
  const uri = portraitArtUri(faceOf(who), null, '2 -3 60 60', Math.round(fit.head * PixelRatio.get()));
  const down = fit.head - fit.eyes;
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - up.get()) * down }] }));
  if (!uri) return null;
  return (
    <Animated.View style={[{ position: 'absolute', top: 0, [right ? 'right' : 'left']: fit.in, width: fit.head, height: fit.head }, style]}>
      <Pressable disabled={!onPress} onPress={onPress} onPressIn={pressHaptic} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={label} style={StyleSheet.absoluteFill}>
        <Image source={{ uri }} cachePolicy="memory" style={{ width: fit.head, height: fit.head }} />
      </Pressable>
    </Animated.View>
  );
}

/** Their fingers over the edge, either side of the head: they stay on it whether they're up or down. */
export function Fingers({ who, fit, top, right = false }: { who: Drawn; fit: Fit; top: number; right?: boolean }) {
  const ink = useComicInk();
  const skin = SKIN[faceOf(who).skin] ?? SKIN[5]!;
  const hand = (key: string) => (
    <View key={key} style={{ flexDirection: 'row' }}>
      {[0.84, 1, 0.9].map((long, i) => <View key={i} style={{ width: fit.finger, height: fit.finger * 1.7 * long, marginLeft: i ? -PEN * 0.6 : 0, borderRadius: fit.finger / 2, borderWidth: PEN * 0.75, borderColor: ink.ink, backgroundColor: skin }} />)}
    </View>
  );
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: top - fit.finger * 0.75, [right ? 'right' : 'left']: fit.in - fit.finger * 0.4, width: fit.head + fit.finger * 0.8, flexDirection: 'row', justifyContent: 'space-between' }}>
      {hand('l')}{hand('r')}
    </View>
  );
}

/** One thing said, in its balloon: when (whose it is, its side and the head beside it say), then the words, or the thing itself. */
function Words({ said, when, fit }: { said: Said; when: string; fit: Fit }) {
  const { typography, spacing } = useTheme();
  const ink = useComicInk();
  const [lost, setLost] = useState(false);
  const thing = lost ? null : held(said, fit, () => setLost(true));
  const print = said.own ? null : [typography.small, { color: ink.ink }];
  return (
    <Balloon tail={said.mine ? 'right' : 'left'} face={said.mine ? ink.yours : ink.bubble} fit={fit} ink={ink}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}>
        {thing ? <View style={{ marginTop: -fit.out, transform: [{ rotate: '-4deg' }] }}>{thing}</View> : null}
        <View style={{ flexShrink: 1 }}>
          {when ? <Text numberOfLines={1} style={[typography.fine, { color: ink.quiet }]}>{`${when} `}</Text> : null}
          <Text numberOfLines={thing ? 2 : fit.lines} allowFontScaling={!said.own} style={print ?? [typography.hand, { color: ink.ink, fontSize: fit.hand, lineHeight: fit.line }]}>{`${said.words} `}</Text>
        </View>
      </View>
    </Balloon>
  );
}

/** What was sent, when it isn't words, small enough to be held up. Null for words, and for a picture that's gone. */
function held({ thing }: Said, fit: Fit, onLost: () => void): ReactNode {
  if (!thing) return null;
  const size = fit.thing;
  switch (thing.kind) {
    case 'voice': return <Voice wave={thing.wave} size={size} />;
    case 'song': { const song = songFrom(thing.body); return song ? <Cover song={song} size={size} playing={false} pulled /> : null; }
    case 'sticker': return <GoogleEmoji code={thing.body} size={size} />;
    case 'gift': return <GiftStill width={size} />;
    case 'letter': return <SealedLetter width={size * 1.3} />;
    default: {
      const picture = thing.kind === 'image' ? keyboardPicture(thing.body, thing.path ? sharingRepository.fileUri(thing.path) : null) : gifFrom(thing.body);
      return picture ? <Image source={{ uri: picture.url }} autoplay={false} cachePolicy="disk" contentFit="cover" onError={onLost} style={{ width: size * Math.min(1.5, picture.w / picture.h), height: size, borderRadius: PEN }} /> : null;
    }
  }
}

/** Their cassette, and what's on it. */
function Voice({ wave, size }: { wave: readonly number[]; size: number }) {
  const { cassette } = useTheme();
  const ink = useComicInk();
  const bars = useMemo(() => waveBars(wave, VOICE_BARS), [wave]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.14 }}>
      <Cassette width={size * 1.35} title="Lettersplus" played={0.4} style={cassette} />
      <View style={{ flexDirection: 'row', alignItems: 'center', height: size * 0.5, gap: 1.5 }}>
        {bars.map((b, i) => <View key={i} style={{ width: 2, height: Math.max(2, b * size * 0.5), borderRadius: 1, backgroundColor: ink.ink }} />)}
      </View>
    </View>
  );
}
