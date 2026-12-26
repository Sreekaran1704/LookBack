import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAllEntries, useToday } from '../hooks/useData';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { pageFlickHaptic } from '../lib/haptics';
import { showsTour, type WhatsNewCard } from '../lib/whatsNew';
import { useTheme } from '../theme';
import { insideFit } from '../theme/fit';
import { Modal } from './AppColumn';
import { PillButton } from './Buttons';
import { SQUARED } from './Deck';
import { PaperCard } from './ListParts';
import { PressableScale } from './PressableScale';
import { RenameStory } from './RenameStory';
import { PaperBackground } from './scrapbook/PaperBackground';
import { HAND_TAIL } from './Screen';
import { EASE_OUT } from './transitions';
import { InsideEdge, InsidePicture } from './WhatsNewPictures';

/** How far a card leans as it is dealt away, in degrees. */
const DEALT_TURN = 5;
/** How many cards show their foot under the one in front. */
const BEHIND = 2;
/** The next card is this far on its way before its thing starts up out of it. */
const RISE_FROM = 0.85;
const RISE_MS = 620;
/** Between two things built ahead, and how long after a touch the deck counts as still. */
const BUILD_GAP_MS = 120;
const REST_MS = 500;

interface Props {
  visible: boolean;
  version: string;
  cards: WhatsNewCard[];
  /** Tell the rename first (someone who knew the old name), then the cards. */
  rename?: boolean;
  onDone: () => void;
  /** Closed by going to write today's letter. */
  onWrite: () => void;
}

/**
 * What's inside, as a small deck: each card holds one real thing from the app, standing in it like a letter in its envelope. A swipe deals the front card away with
 * your thumb, and the next one's thing comes up out of it on the way; swiped back, it goes down into its card again. The last card leads to today's letter.
 * Going back is a swipe, or the phone's own back.
 */
export function WhatsNewSheet({ visible, version, cards, rename = false, onDone, onWrite }: Props) {
  const theme = useTheme();
  const { colors, spacing, typography, sizes } = theme;
  const reduce = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width: step } = useWindowDimensions();
  const cardW = step - spacing.gutter * 2;
  const today = useToday();
  const written = !!useAllEntries().data?.some((e) => e.localDate === today);
  const [page, setPage] = useState(0);
  const [told, setTold] = useState(!rename);
  // After the rename the cards are built out of sight first, then come up through its light.
  const [warm, setWarm] = useState(false);
  const shown = useSharedValue(rename ? 0 : 1);
  const shownStyle = useAnimatedStyle(() => ({ opacity: Math.max(0.002, shown.get()), transform: [{ translateY: (1 - shown.get()) * spacing.xl }] }));
  // One texture until it has come up: faded live, every card's blurred shadow is drawn again each frame.
  const [settled, setSettled] = useState(!rename);
  const warmUp = useCallback(() => setWarm(true), []);
  const enterDeck = (ms: number) => shown.set(ms ? withDelay(ms * 0.8, withTiming(1, { duration: 420, easing: EASE_OUT })) : 1);
  const tell = () => setTold(true);
  useEffect(() => {
    if (!told || settled) return;
    const id = setTimeout(() => setSettled(true), 600);
    return () => clearTimeout(id);
  }, [told, settled]);

  // The words are measured first (every card as tall as the tallest); what the page has left over them is the things' room.
  const [cardH, setCardH] = useState(0);
  const [room, setRoom] = useState(0);
  const measured = useCallback((h: number) => setCardH((was) => (h > was + 0.5 ? Math.ceil(h) : was)), []);
  const { lie, stage } = insideFit(cardW, room, cardH);
  const ready = room > 0 && cardH > 0;
  // The first thing comes up once the deck is there to be looked at.
  const open = useSharedValue(0);
  useEffect(() => {
    if (ready && told) open.set(reduce ? 1 : withDelay(rename ? 0 : 260, withTiming(1, { duration: RISE_MS, easing: EASE_OUT })));
  }, [ready, told, reduce, rename, open]);

  const scrollX = useSharedValue(0);
  const scroller = useRef<ComponentRef<typeof Animated.ScrollView>>(null);
  const onScroll = useAnimatedScrollHandler((e) => { scrollX.set(e.contentOffset.x); });
  const lastStep = useRef(step);
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    scrollX.set(page * step);
    scroller.current?.scrollTo({ x: page * step, animated: false });
  }, [page, scrollX, step]);
  const last = page >= cards.length - 1;

  // The things are built ahead, one at a time and never while a card moves: building one mid-swipe held it up for up to 0.1 s.
  const [built, setBuilt] = useState(1);
  const moving = useRef(false);
  const rest = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touch = (on: boolean) => {
    if (rest.current) clearTimeout(rest.current);
    if (on) moving.current = true;
    else rest.current = setTimeout(() => { moving.current = false; }, REST_MS);
  };
  useEffect(() => {
    if (!ready || built >= cards.length) return;
    let id: ReturnType<typeof setTimeout>;
    const next = () => { if (moving.current) id = setTimeout(next, REST_MS); else setBuilt((n) => n + 1); };
    // The first one's way up comes first.
    id = setTimeout(next, built === 1 && !rename ? RISE_MS + 300 : BUILD_GAP_MS);
    return () => clearTimeout(id);
  }, [ready, built, cards.length, rename]);
  const go = (to: number) => {
    touch(true);
    touch(false);
    pageFlickHaptic(0.8);
    setPage(to);
    scroller.current?.scrollTo({ x: to * step, animated: !reduce });
  };
  const back = () => {
    if (!told) { enterDeck(0); tell(); } else if (page > 0) go(page - 1);
    else onDone();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={back}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.desk }]}>
        <PaperBackground variant="dots" desk />
        {told || warm ? (
          <Animated.View renderToHardwareTextureAndroid={!settled} style={[{ flex: 1, paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg }, shownStyle]} pointerEvents={told ? 'auto' : 'none'}
            accessibilityElementsHidden={!told} importantForAccessibility={told ? 'auto' : 'no-hide-descendants'}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.gutter }}>
              <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[typography.titleNarrow, { flex: 1, color: colors.giltBright }]}>
                {showsTour(cards, version) ? 'Inside Lettersplus' : 'What’s new'}{HAND_TAIL}
              </Text>
              {last && written ? null : (
                <PressableScale accessibilityRole="button" onPress={onDone} style={{ minWidth: sizes.circleButton, minHeight: sizes.circleButton, alignItems: 'flex-end', justifyContent: 'center' }}>
                  <Text style={[typography.label, { color: colors.onDeskMuted }]}>{last ? 'Not now ' : 'Skip '}</Text>
                </PressableScale>
              )}
            </View>
            <ScrollView style={{ flex: 1 }} onLayout={(e) => setRoom(Math.floor(e.nativeEvent.layout.height))} nestedScrollEnabled showsVerticalScrollIndicator={false} overScrollMode="never"
              contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end' }}>
              <Animated.ScrollView ref={scroller} horizontal pagingEnabled nestedScrollEnabled showsHorizontalScrollIndicator={false} bounces={false} overScrollMode="never"
                removeClippedSubviews={false} decelerationRate="fast" disableIntervalMomentum onScroll={onScroll} scrollEventThrottle={16} style={{ flexGrow: 0 }}
                contentContainerStyle={{ paddingHorizontal: spacing.gutter, gap: step - cardW, paddingBottom: lie * (BEHIND + 1) }}
                onScrollBeginDrag={() => touch(true)} onScrollEndDrag={() => touch(false)}
                onMomentumScrollEnd={(e) => {
                  const index = Math.max(0, Math.min(cards.length - 1, Math.round(e.nativeEvent.contentOffset.x / step)));
                  if (index !== page) pageFlickHaptic(0.8);
                  setPage(index);
                }}>
                {cards.map((card, index) => (
                  <InsideCard key={card.title} card={card} index={index} count={cards.length} width={cardW} words={cardH} stage={ready ? stage : 0} lie={lie} onMeasure={measured} step={step} scrollX={scrollX} open={open}
                    active={told && index === page} near={ready && (index < built || Math.abs(index - page) <= 1)} reduce={reduce} />
                ))}
              </Animated.ScrollView>
            </ScrollView>
            <View style={{ paddingHorizontal: spacing.gutter, paddingTop: spacing.md }}>
              <PillButton large tone="dark" label={!last ? 'Next' : written ? 'Back to my letters' : 'Write today’s letter'} onPress={!last ? () => go(page + 1) : written ? onDone : onWrite} />
            </View>
          </Animated.View>
        ) : null}
        {told ? null : <View style={StyleSheet.absoluteFill}><RenameStory onArrived={warmUp} onEnter={enterDeck} onDone={tell} /></View>}
      </View>
    </Modal>
  );
}

function InsideCard({ card, index, count, width, words, stage, lie, onMeasure, step, scrollX, open, active, near, reduce }: {
  card: WhatsNewCard; index: number; count: number; width: number; /** How tall every card is. */ words: number; /** The room over it. */ stage: number; lie: number;
  onMeasure: (h: number) => void; step: number; scrollX: SharedValue<number>; open: SharedValue<number>; active: boolean; near: boolean; reduce: boolean;
}) {
  const { colors, spacing, typography } = useTheme();
  // The front card goes with the thumb; the ones behind stay where the deck lies, squared up, and come forward as it leaves.
  const cardStyle = useAnimatedStyle(() => {
    const at = index - scrollX.get() / step;
    if (reduce) return { opacity: Math.max(0, 1 - Math.abs(at) * 2), transform: [{ translateX: -at * step }] };
    if (at <= 0) return { opacity: 1, transform: [{ rotate: `${Math.max(-1, at) * DEALT_TURN}deg` }] };
    return { opacity: Math.min(1, Math.max(0, BEHIND + 1 - at)), transform: [{ translateX: -at * step }, { translateY: Math.min(at, BEHIND + 1) * lie }, { scale: 1 - Math.min(at, BEHIND + 1) * SQUARED.shrink }] };
  });
  const thingStyle = useAnimatedStyle(() => {
    if (reduce) return { opacity: 1, transform: [{ translateY: 0 }] };
    const down = Math.max(Math.min(1, Math.max(0, index - scrollX.get() / step) / RISE_FROM), index === 0 ? 1 - open.get() : 0);
    // All the way down it isn't drawn at all.
    return { opacity: down < 1 ? 1 : 0, transform: [{ translateY: down * stage * 1.1 }] };
  });
  return (
    <Animated.View accessibilityElementsHidden={!active} importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      style={[{ width, zIndex: count - index, transformOrigin: '50% 100%' }, cardStyle]}>
      {/* Cut off at the card's edge, so what goes down goes into the card. */}
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: stage, overflow: 'hidden', justifyContent: 'flex-end' }}>
        {near ? <Animated.View style={[{ alignItems: 'center' }, thingStyle]}><InsidePicture kind={card.picture} width={width} height={stage} active={active} /></Animated.View> : null}
      </View>
      <View>
        <PaperCard style={{ minHeight: words || undefined }}>
          <View onLayout={(e) => onMeasure(e.nativeEvent.layout.height)} style={{ padding: spacing.xl, gap: spacing.sm }}>
            <Text style={[typography.fine, { color: colors.cardMuted }]}>{`${index + 1} of ${count}`}</Text>
            <Text accessibilityRole="header" style={[typography.heading, { color: colors.cardInk }]}>{card.title}{HAND_TAIL}</Text>
            <Text style={[typography.print, { color: colors.cardMuted }]}>{card.body}</Text>
          </View>
        </PaperCard>
        {near ? <InsideEdge kind={card.picture} width={width} /> : null}
      </View>
    </Animated.View>
  );
}
