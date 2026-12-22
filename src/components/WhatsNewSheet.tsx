import { pageFlickHaptic } from '../lib/haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Modal } from './AppColumn';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Animated, { FadeIn, FadeInDown, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useProfile } from '../hooks/useData';
import { defaultPortrait, PORTRAIT_OPTIONS, portraitFor, type Portrait, type PortraitPart } from '../lib/portrait';
import { useFriendNumber, usePeople } from '../hooks/useSharing';
import { showsTour, type WhatsNewCard, type WhatsNewPicture } from '../lib/whatsNew';
import { cassetteStyle, mixHex, useTheme, withAlpha } from '../theme';
import { CapsuleEnvelope } from './CapsuleLetters';
import { CharmArt } from './CharmArt';
import { describe as describeCharm } from '../lib/charmCollection';
import { PressableScale } from './PressableScale';
import { Cassette } from './scrapbook/Cassette';
import { FilmPortrait, PortraitSticker } from './scrapbook/FilmPortrait';
import { RecordingDeck } from './scrapbook/RecordingDeck';
import { Texture } from './scrapbook/Texture';
import { BarCard, HAND_TAIL, useInkCard } from './Screen';
import { Stitches } from './PaperTabs';
import { EASE_OUT } from './transitions';

const WIDGET_TODAY = require('../../assets/widget-preview.png');
const WIDGET_PERSON = require('../../assets/widget-person-preview.png');
const PICTURE_H = 210;
const PICTURE_MIN_WIDTH = 288;
const CARD_WIDTH_RATIO = 0.78;

interface Props {
  visible: boolean;
  version: string;
  cards: WhatsNewCard[];
  onDone: () => void;
}

export function WhatsNewSheet({ visible, version, cards, onDone }: Props) {
  const theme = useTheme();
  const { colors, spacing, typography } = theme;
  const reduce = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const cardW = Math.min(Math.round(screenW * CARD_WIDTH_RATIO), 420);
  const step = screenW;
  const side = (screenW - cardW) / 2;
  const [page, setPage] = useState(0);
  // Every card is as tall as the tallest, so the fan's cards all end on the same line at its base.
  const [cardH, setCardH] = useState(0);
  const measured = (h: number) => setCardH((was) => (h > was + 0.5 ? Math.ceil(h) : was));
  const tour = showsTour(cards, version);
  const scrollX = useSharedValue(0);
  const scroller = useRef<ComponentRef<typeof Animated.ScrollView>>(null);
  const last = page >= cards.length - 1;
  const previousStep = useRef(step);
  const onScroll = useAnimatedScrollHandler((e) => { scrollX.set(e.contentOffset.x); });

  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    scrollX.set(page * step);
    scroller.current?.scrollTo({ x: page * step, animated: false });
  }, [page, scrollX, step]);

  const go = (to: number) => {
    pageFlickHaptic(0.8);
    setPage(to);
    scroller.current?.scrollTo({ x: to * step, animated: !reduce });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onDone}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.desk }]}>
        <Texture kind={theme.dark ? 'leather' : 'paper'} opacity={0.5} />
        <ScrollView
          style={{ flex: 1 }}
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            flexGrow: 1, justifyContent: 'center',
            paddingTop: insets.top + spacing.sm, paddingBottom: spacing.sm,
          }}
        >
          <Animated.View entering={reduce ? FadeIn : FadeIn.duration(350)} style={{ width: cardW, alignSelf: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
              <Text style={[typography.stamp, { color: colors.onDesk, flexShrink: 1 }]}>{`VERSION ${version}`}</Text>
              {last ? null : (
                <PressableScale accessibilityRole="button" onPress={onDone}
                  style={{ minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' }}>
                  <Text style={[typography.label, { color: colors.onDesk }]}>{'Skip '}</Text>
                </PressableScale>
              )}
            </View>
            <Text accessibilityRole="header" style={[typography.title, { color: colors.giltBright }]}>
              {tour ? 'Inside LookBack' : 'What’s new'}{HAND_TAIL}
            </Text>
          </Animated.View>

          <Animated.View entering={reduce ? FadeIn : FadeInDown.delay(100).duration(450).easing(EASE_OUT)}>
            <Animated.ScrollView
              ref={scroller}
              horizontal
              nestedScrollEnabled
              showsHorizontalScrollIndicator={false}
              pagingEnabled
              bounces={false}
              overScrollMode="never"
              removeClippedSubviews={false}
              decelerationRate="fast"
              disableIntervalMomentum
              onScroll={onScroll}
              scrollEventThrottle={16}
              contentContainerStyle={{ paddingHorizontal: side, paddingTop: spacing.lg, paddingBottom: spacing.xxl * 2, gap: step - cardW, alignItems: 'center' }}
              onMomentumScrollEnd={(e) => {
                const index = Math.max(0, Math.min(cards.length - 1, Math.round(e.nativeEvent.contentOffset.x / step)));
                if (index !== page) pageFlickHaptic(0.8);
                setPage(index);
              }}
            >
              {cards.map((card, index) => (
                <FeatureCard key={card.title} card={card} index={index} width={cardW} height={cardH} onMeasure={measured} step={step} scrollX={scrollX}
                  compact={screenH < 720} active={index === page} near={Math.abs(index - page) <= 2} reduce={reduce} />
              ))}
            </Animated.ScrollView>
          </Animated.View>
        </ScrollView>

        <View style={{ width: cardW, alignSelf: 'center', paddingBottom: insets.bottom + spacing.lg, paddingTop: spacing.sm, gap: spacing.md }}>
          {cards.length > 1 && (
            <View accessible accessibilityRole="progressbar" accessibilityLabel="Card progress"
              accessibilityValue={{ min: 1, max: cards.length, now: page + 1 }}
              style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
              {cards.map((c, i) => <Dot key={c.title} i={i} step={step} scrollX={scrollX} color={colors.giltBright} />)}
            </View>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: spacing.sm }}>
            {cards.length > 1 && (
              <DeckButton label="Previous" back disabled={page === 0} onPress={() => go(page - 1)} />
            )}
            <DeckButton label={last ? "Let's go" : 'Next'} last={last} onPress={() => last ? onDone() : go(page + 1)} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function DeckButton({ label, back, last, disabled, onPress }: {
  label: string; back?: boolean; last?: boolean; disabled?: boolean; onPress: () => void;
}) {
  const theme = useTheme();
  const { colors, spacing, typography, sizes, radii } = theme;
  const button = useInkCard();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
      accessibilityState={{ disabled: !!disabled }} onPress={onPress} style={{ flex: 1 }}>
      <View style={{
        flexGrow: 1, minHeight: sizes.pillHeightLarge, borderRadius: radii.pill, overflow: 'hidden',
        backgroundColor: back ? 'transparent' : button.bg, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs,
        borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(colors.gilt, 0.45),
        boxShadow: back ? undefined : theme.shadow(undefined, 1.2),
      }}>
        {back ? <Ionicons name="arrow-back" size={18} color={colors.onDesk} /> : (
          <>
            <Texture kind="paper" opacity={button.texture} radius={radii.pill} />
            <Stitches radius={radii.pill} />
          </>
        )}
        <Text style={[typography.label, { flexShrink: 1, textAlign: 'center', color: back ? colors.onDesk : button.ink }]}>{label}</Text>
        {!back && <Ionicons name={last ? 'sparkles' : 'arrow-forward'} size={sizes.icon} color={button.ink} />}
      </View>
    </PressableScale>
  );
}

function FeatureCard({ card, index, width, height, onMeasure, step, scrollX, compact, active, near, reduce }: {
  card: WhatsNewCard; index: number; width: number; height: number; onMeasure: (h: number) => void; step: number; scrollX: SharedValue<number>;
  compact: boolean; active: boolean; near: boolean; reduce: boolean;
}) {
  const { colors, spacing, typography, dark } = useTheme();
  const paper = useInkCard();
  const available = width - 2 * spacing.gutter;
  const pictureWidth = Math.max(PICTURE_MIN_WIDTH, Math.min(available, 348));
  const scale = Math.min(compact ? 0.8 : 1, available / pictureWidth);
  // A hand of cards, fanned like a hand fan: every card turns about one point well below the deck, the one you're on
  // upright and on top, the ones to come fanned out to the right behind it, the ones you've read to the left. A swipe
  // turns the whole fan: the top card swings away to the left and the next swings up into the middle. The pager only
  // moves the cards; each is held in the middle and only turns.
  const style = useAnimatedStyle(() => {
    const rel = index - scrollX.get() / step; // 0 = on top, 1 = next to the right, -1 = the one before, to the left
    const far = Math.abs(rel);
    if (reduce) return { opacity: Math.max(0, 1 - far), zIndex: 100 - Math.round(far * 10), transform: [{ translateX: -rel * step }] };
    const spread = Math.min(far, 3.2) * Math.sign(rel);
    // The card between the top and the left of the fan is the one in your hand: it is pulled out sideways with your
    // finger (about as fast as the finger moves), lifted and turned a little further, then tucked into the fan on the
    // left. The rest of the fan only turns. Swiping back plays the same arc the other way.
    const pull = rel < 0 && rel > -1 ? Math.sin(Math.PI * -rel) : 0;
    return {
      opacity: Math.max(0, Math.min(1, 3.4 - far)),
      zIndex: 100 - Math.round(far * 10),
      transform: [
        { translateX: -rel * step - pull * width * 0.42 },
        { translateY: -pull * 26 },
        { rotate: `${spread * 8 - pull * 9}deg` },
        { scale: 1 - Math.min(far, 3) * 0.025 + pull * 0.03 },
      ],
    };
  });

  const glint = useSharedValue(0);
  useEffect(() => {
    glint.set(active && !reduce ? withDelay(280, withSequence(
      withTiming(1, { duration: 340 }), withTiming(0, { duration: 760 }),
    )) : 0);
  }, [active, reduce, glint]);

  // Let the letter tip towards the light. The heavier objects barely lift.
  const letter = ['same-day', 'lookback', 'mailbox', 'capsule'].includes(card.picture);
  const illustration = useAnimatedStyle(() => {
    const offset = Math.max(-1, Math.min(1, scrollX.get() / step - index));
    const lift = glint.get() * (1 - Math.abs(offset));
    return {
      transform: [
        { translateX: reduce ? 0 : offset * 22 },
        { translateY: -(letter ? 5 : 3) * lift },
        { rotate: `${letter ? lift * 1.8 : 0}deg` },
        { scale: scale * (1 + lift * 0.016) },
      ],
    };
  });

  return (
    <Animated.View accessibilityElementsHidden={!active} importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      // Turning (and shrinking) about the middle of its foot: the fan is held at its base, where every card meets.
      style={[{ width, transformOrigin: '50% 100%' }, style]}>
      <BarCard raster={false} style={{ minHeight: height || undefined, paddingTop: spacing.lg, paddingBottom: compact ? spacing.xl : spacing.xxl }}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => onMeasure(e.nativeEvent.layout.height)} />
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={{ height: Math.round(PICTURE_H * scale), alignItems: 'center', justifyContent: 'center' }}>
          {near && (
            <>
              <View style={[StyleSheet.absoluteFill, {
                backgroundImage: `radial-gradient(ellipse at center, ${withAlpha(colors.gilt, dark ? 0.38 : 0.24)} 0%, ${withAlpha(colors.gilt, 0)} 71%)`,
              }]} />
              <View style={{ position: 'absolute', transform: [{ scale }] }}>
                <StarLight glint={glint} />
              </View>
              <Animated.View style={[{ width: pictureWidth, height: PICTURE_H, alignItems: 'center', justifyContent: 'center' }, illustration]}>
                <Picture kind={card.picture} width={pictureWidth} />
              </Animated.View>
            </>
          )}
        </View>
        <View style={{ alignItems: 'center', paddingHorizontal: spacing.xl, gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View style={{ width: 42, height: 1, backgroundColor: withAlpha(colors.gilt, 0.45) }} />
            <Text style={[typography.stamp, { color: paper.muted }]}>PAGE {String(index + 1).padStart(2, '0')}</Text>
            <View style={{ width: 42, height: 1, backgroundColor: withAlpha(colors.gilt, 0.45) }} />
          </View>
          <Text accessibilityRole="header" style={[width < 320 ? typography.heading : typography.headline,
            { textAlign: 'center', color: paper.ink }]}>{card.title}{HAND_TAIL}</Text>
          <Text style={[typography.print, { textAlign: 'center', color: paper.muted }]}>{card.body}</Text>
        </View>
      </BarCard>
    </Animated.View>
  );
}

// A short catch of light when the page lands. The engraved stars stay still afterwards.
function StarLight({ glint }: { glint: SharedValue<number> }) {
  const { colors, dark } = useTheme();
  const light = useAnimatedStyle(() => ({
    opacity: 0.52 + glint.get() * 0.48,
    transform: [{ scale: 1 + glint.get() * 0.055 }, { translateY: -4 * glint.get() }],
  }));
  const gold = dark ? mixHex(colors.gilt, '#FFF2CE', 0.55) : colors.gilt;
  return (
    <Animated.View style={light}>
      <Svg width={288} height={PICTURE_H}>
        <Circle cx={144} cy={105} r={94} stroke={gold} strokeWidth={0.8} opacity={0.52} fill="none" />
        <Circle cx={144} cy={105} r={99} stroke={gold} strokeDasharray="1 6" fill="none" />
        {[[17, 56, 9], [62, 32, 5], [230, 27, 8], [273, 133, 10], [240, 181, 5], [34, 181, 7]].map(([x, y, r]) => (
          <Path key={x} fill={gold} transform={`translate(${x} ${y}) scale(${r})`}
            d="M0 -1 Q.09 -.1 .78 0 Q.09 .1 0 1 Q-.09 .1 -.78 0 Q-.09 -.1 0 -1Z" />
        ))}
      </Svg>
    </Animated.View>
  );
}

function Dot({ i, step, scrollX, color }: { i: number; step: number; scrollX: SharedValue<number>; color: string }) {
  const style = useAnimatedStyle(() => {
    const k = Math.min(1, Math.abs(scrollX.value / step - i));
    return { width: 22 - k * 16, opacity: 1 - k * 0.6 };
  });
  return <Animated.View style={[{ height: 6, borderRadius: 3, backgroundColor: color }, style]} />;
}

const SAMPLE_CHARM = describeCharm({ key: '2026-12', days: Array.from({ length: 31 }, (_, i) => i + 1), design: 17, edition: 1, equipped: false });

function Picture({ kind, width }: { kind: WhatsNewPicture; width: number }) {
  switch (kind) {
    case 'cassettes':
      return <CassetteFan width={width} />;
    case 'recording':
      return <RecordingDeck width={Math.min(width, 224)} elapsed={14000} />;
    case 'mailbox':
      return <SealedEnvelope width={width} />;
    case 'lookback':
    case 'same-day':
      return <SealedEnvelope width={width} returned />;
    case 'search':
      return <IndexPicture width={width} />;
    case 'scan':
      return <ScanPicture width={width} />;
    case 'voice-words':
      return <VoiceWordsPicture width={width} />;
    case 'meaning':
      return <MeaningPicture width={width} />;
    case 'calendar':
      return <StampsPicture />;
    case 'capsule':
      return <CapsuleEnvelope width={210} />;
    case 'review':
      return <BoundPicture />;
    case 'people':
      return <People width={width} />;
    case 'widgets':
      return <Widgets width={width} />;
    case 'portrait':
      return <PortraitHop />;
    case 'song':
      return <SongPicture />;
    case 'charms':
    case 'keepsake':
      return <CharmArt item={SAMPLE_CHARM} size={152} />;
  }
}

/** A record half out of its sleeve, a note on the sleeve. */
function SongPicture() {
  const { colors, radii, sizes } = useTheme();
  const size = 120;
  return (
    <View style={{ width: size * 1.45, height: size, transform: [{ rotate: '-4deg' }] }}>
      <View style={{ position: 'absolute', left: size * 0.4, top: size * 0.04, width: size * 0.92, height: size * 0.92, borderRadius: size, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute', width: size * 0.74, height: size * 0.74, borderRadius: size, borderWidth: 1, borderColor: withAlpha(colors.paperWhite, 0.1) }} />
        <View style={{ width: size * 0.3, height: size * 0.3, borderRadius: size, backgroundColor: colors.wax }} />
      </View>
      <View style={{ width: size, height: size, borderRadius: radii.paper * 2, backgroundColor: colors.inkBlue, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="musical-notes" size={sizes.icon * 2} color={colors.paperWhite} />
      </View>
    </View>
  );
}

function IndexPicture({ width }: { width: number }) {
  const { colors, spacing, sizes, radii, typography, shadow } = useTheme();
  return (
    <View style={{
      boxShadow: shadow(undefined, 1.5), width: width * 0.78, padding: spacing.xl, gap: spacing.md, backgroundColor: colors.paperWhite,
      borderRadius: radii.paper, transform: [{ rotate: '-5deg' }],
    }}>
      <Texture kind="paper" radius={radii.paper} />
      {['We missed the train', 'and watched the rain', 'from the platform.'].map((line, i) => (
        <Text key={line} allowFontScaling={false} style={[typography.hand, {
          color: colors.inkBlue, fontSize: 19, lineHeight: 23, borderBottomWidth: 1,
          borderColor: withAlpha(colors.inkBlue, 0.18),
        }]}>{i === 1 ? <>and watched the <Text style={{ backgroundColor: withAlpha(colors.gilt, 0.38) }}>rain</Text></> : line}</Text>
      ))}
      <View style={{ position: 'absolute', bottom: -spacing.lg, right: -spacing.md, padding: spacing.md, borderRadius: radii.pill, backgroundColor: colors.inkBlue }}>
        <Ionicons name="search" size={sizes.icon} color={colors.paperWhite} />
      </View>
    </View>
  );
}

/** A printed page caught in the scanner's corners, and the words it read written out on a slip. */
function ScanPicture({ width }: { width: number }) {
  const { colors, spacing, radii, typography, shadow } = useTheme();
  const w = width * 0.5;
  const corner = 18;
  const corners = [
    { top: -6, left: -6, borderTopWidth: 3, borderLeftWidth: 3 },
    { top: -6, right: -6, borderTopWidth: 3, borderRightWidth: 3 },
    { bottom: -6, left: -6, borderBottomWidth: 3, borderLeftWidth: 3 },
    { bottom: -6, right: -6, borderBottomWidth: 3, borderRightWidth: 3 },
  ];
  return (
    <View style={{ width, height: PICTURE_H, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: w, padding: spacing.md, gap: 7, backgroundColor: colors.paperWhite, borderRadius: 2, boxShadow: shadow(undefined, 1), transform: [{ translateX: -w * 0.32 }, { translateY: -14 }, { rotate: '-6deg' }] }}>
        <Texture kind="paper" radius={2} />
        {[0.9, 1, 0.82, 0.95, 0.6, 0.88, 0.7].map((share, i) => (
          <View key={i} style={{ height: 4, width: `${share * 100}%`, borderRadius: 2, backgroundColor: withAlpha(colors.inkBlue, 0.45) }} />
        ))}
        {corners.map((c, i) => <View key={i} style={{ position: 'absolute', width: corner, height: corner, borderColor: colors.gilt, ...c }} />)}
      </View>
      <View style={{ position: 'absolute', right: width * 0.08, bottom: spacing.lg, width: width * 0.52, padding: spacing.md, borderRadius: radii.paper, backgroundColor: colors.paperWhite, boxShadow: shadow(undefined, 1.5), transform: [{ rotate: '4deg' }] }}>
        <Texture kind="paper" radius={radii.paper} />
        {['We missed the train', 'and watched the rain.'].map((line) => (
          <Text key={line} allowFontScaling={false} style={[typography.hand, { color: colors.inkBlue, fontSize: 17, lineHeight: 21 }]}>{line}{HAND_TAIL}</Text>
        ))}
      </View>
    </View>
  );
}

/** A cassette, and what was said on it written out on a slip under it ("what you said", like the memory page). */
function VoiceWordsPicture({ width }: { width: number }) {
  const { colors, spacing, radii, typography, shadow } = useTheme();
  const w = Math.min(150, width * 0.48);
  return (
    <View style={{ width, height: PICTURE_H, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', top: 0, transform: [{ translateX: -width * 0.2 }, { rotate: '-5deg' }], boxShadow: '0px 6px 12px rgba(0,0,0,0.25)', zIndex: 1 }}>
        <Cassette width={w} title="Rainy platform" detail="0:34" played={0.5} />
      </View>
      <View style={{ position: 'absolute', bottom: spacing.md, right: width * 0.1, width: width * 0.6, padding: spacing.md, gap: 2, borderRadius: radii.paper, backgroundColor: colors.paperWhite, boxShadow: shadow(undefined, 1.5), transform: [{ rotate: '3deg' }] }}>
        <Texture kind="paper" radius={radii.paper} />
        <Text allowFontScaling={false} style={[typography.small, { color: colors.sepia, textAlign: 'right' }]}>what you said{HAND_TAIL}</Text>
        {['We missed the train,', 'so we watched the rain.'].map((line) => (
          <Text key={line} allowFontScaling={false} style={[typography.hand, { color: colors.inkBlue, fontSize: 16, lineHeight: 20 }]}>{line}{HAND_TAIL}</Text>
        ))}
      </View>
    </View>
  );
}

/** A search for "a rainy day" finding a page that never says "rainy": the page is marked "feels like it". */
function MeaningPicture({ width }: { width: number }) {
  const { colors, spacing, sizes, radii, typography, shadow } = useTheme();
  return (
    <View style={{ width, height: PICTURE_H, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radii.pill, backgroundColor: colors.inkBlue, boxShadow: shadow(undefined, 1) }}>
        <Ionicons name="search" size={sizes.icon * 0.8} color={colors.paperWhite} />
        <Text allowFontScaling={false} style={[typography.hand, { color: colors.paperWhite, fontSize: 18, lineHeight: 22 }]}>a rainy day{HAND_TAIL}</Text>
      </View>
      <View style={{ width: width * 0.74, padding: spacing.md, gap: 2, borderRadius: radii.paper, backgroundColor: colors.paperWhite, boxShadow: shadow(undefined, 1.5), transform: [{ rotate: '-3deg' }] }}>
        <Texture kind="paper" radius={radii.paper} />
        <Text allowFontScaling={false} style={[typography.small, { color: colors.inkMuted }]}>Nov 20 · feels like it{HAND_TAIL}</Text>
        {['We got soaked on the way home', 'and laughed the whole way.'].map((line) => (
          <Text key={line} allowFontScaling={false} style={[typography.hand, { color: colors.inkBlue, fontSize: 17, lineHeight: 21 }]}>{line}{HAND_TAIL}</Text>
        ))}
      </View>
    </View>
  );
}

function StampsPicture() {
  const { colors, spacing, sizes, radii, typography, shadow } = useTheme();
  return (
    <View style={{ boxShadow: shadow(undefined, 1.5), transform: [{ rotate: '3deg' }], padding: spacing.md, gap: spacing.xs, borderRadius: radii.paper, backgroundColor: colors.paperWhite }}>
      <Texture kind="paper" radius={radii.paper} />
      <Text allowFontScaling={false} style={[typography.stamp, { color: colors.sepia, textAlign: 'center', marginBottom: 4 }]}>FEBRUARY</Text>
      {[0, 1, 2].map((week) => (
        <View key={week} style={{ flexDirection: 'row', gap: spacing.xs }}>
          {Array.from({ length: 7 }, (_, column) => {
            const day = week * 7 + column + 1;
            const written = day % 3 !== 0;
            return (
              <View key={day} style={{
                width: sizes.stampHeight - 8, aspectRatio: 1, borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth,
                borderColor: written ? colors.gilt : colors.ruleLine, backgroundColor: written ? '#DBB86F' : colors.paperWhite,
                alignItems: 'center', justifyContent: 'center',
              }}>
                <Text allowFontScaling={false} style={[typography.small, { color: colors.inkBlue, paddingRight: 0 }]}>{day}</Text>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function BoundPicture() {
  const theme = useTheme();
  const { colors, spacing, sizes, radii } = theme;
  return (
    <View style={{
      height: sizes.albumHeight * 0.85, aspectRatio: 0.72, padding: spacing.sm, backgroundColor: theme.year(2026).ink,
      borderRadius: radii.panel, transform: [{ rotate: '-6deg' }],
    }}>
      <Texture kind="leather" radius={radii.panel} />
      <View style={{ flex: 1, borderRadius: radii.paper, borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.gilt, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="book-outline" size={sizes.buddySmall} color={colors.giltBright} />
      </View>
    </View>
  );
}

/** Three of the six tapes, fanned like they were tipped out of a box, the default (ivory) on top. */
function CassetteFan({ width }: { width: number }) {
  const w = Math.min(140, width * 0.44);
  const fan = [
    { id: 'retro', rotate: '-10deg', x: -w * 0.5, y: 14 },
    { id: 'metal', rotate: '9deg', x: w * 0.5, y: 14 },
    { id: 'ivory', rotate: '-2deg', x: 0, y: -14 },
  ] as const;
  return (
    <View style={{ width, height: PICTURE_H, alignItems: 'center', justifyContent: 'center' }}>
      {fan.map((f) => (
        <View key={f.id} style={{ position: 'absolute', transform: [{ translateX: f.x }, { translateY: f.y }, { rotate: f.rotate }], boxShadow: '0px 6px 12px rgba(0,0,0,0.25)' }}>
          <Cassette width={w} title="LookBack" detail="C90" played={0.35} style={cassetteStyle(f.id)} />
        </View>
      ))}
    </View>
  );
}

/** A sealed envelope with a wax heart and a postmark. */
function SealedEnvelope({ width, returned = false }: { width: number; returned?: boolean }) {
  const { colors, typography } = useTheme();
  const w = Math.min(220, width * 0.8);
  const h = w * 0.62;
  const paper = '#F9ECCE';
  const edge = '#BD9962';
  const seal = w * 0.24;
  return (
    <View style={{ width: w, height: h + 30, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ transform: [{ rotate: '-4deg' }], boxShadow: '0px 8px 16px rgba(0,0,0,0.25)' }}>
        <Svg width={w} height={h}>
          <Rect x={0.5} y={0.5} width={w - 1} height={h - 1} rx={4} fill={paper} stroke={edge} />
          {/* The folds: the bottom flaps meeting, and the top flap closed over them. */}
          <Path d={`M1 ${h - 1} L${w / 2} ${h * 0.5} L${w - 1} ${h - 1}`} stroke={edge} strokeWidth={1} fill="none" />
          <Path d={`M1 1 L${w / 2} ${h * 0.58} L${w - 1} 1 Z`} fill={mixHex(paper, '#000000', 0.05)} stroke={edge} strokeWidth={1} />
          {/* A postmark in the corner. */}
          <Path d={`M${w - 52} 16 h36 M${w - 52} 22 h36 M${w - 52} 28 h36`} stroke={withAlpha(colors.inkBlue, 0.35)} strokeWidth={1.5} />
        </Svg>
        <Texture kind="paper" opacity={0.6} radius={4} />
        <Text allowFontScaling={false} style={[typography.hand, {
          position: 'absolute', left: 14, bottom: 10, color: colors.sepia, fontSize: 19,
        }]}>{returned ? 'From past me' : 'For my eyes only'}</Text>
        {/* The wax seal where the flap closes, a heart pressed into it. */}
        <View style={{ position: 'absolute', left: w / 2 - seal / 2, top: h * 0.58 - seal / 2, width: seal, height: seal, borderRadius: seal / 2, backgroundColor: colors.wax, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 2px 4px rgba(0,0,0,0.35)', backgroundImage: 'radial-gradient(circle at 35% 30%, rgba(255,255,255,0.25) 0%, rgba(255,255,255,0) 60%)' }}>
          <Ionicons name={returned ? 'heart' : 'lock-closed'} size={seal * 0.45} color={paper} />
        </View>
      </View>
    </View>
  );
}

/** One of the three stand-in friends, picked part by part (gentle, everyday looks; nothing random or exaggerated). */
function friend(parts: { [K in PortraitPart]?: (typeof PORTRAIT_OPTIONS)[K][number] }): Portrait {
  const p = { ...defaultPortrait('friend'), beard: 0, cover: 0, accessory: 0, blush: 0, lashes: 0, film: 2 };
  for (const [part, option] of Object.entries(parts) as [PortraitPart, string][]) {
    const i = (PORTRAIT_OPTIONS[part] as readonly string[]).indexOf(option);
    if (i >= 0) p[part] = i;
  }
  return p;
}
const STAND_INS: Portrait[] = [
  friend({ face: 'oval', skin: '3', eyes: 'almond', eyeColor: 'brown', brows: 'arched', nose: 'small', mouth: 'smile', hair: 'bob', hairColor: 'dark brown', top: 'tee', topColor: 'navy', blush: 'blush' }),
  friend({ face: 'round', skin: '6', eyes: 'round', eyeColor: 'dark brown', brows: 'straight', nose: 'button', mouth: 'grin', hair: 'crop', hairColor: 'black', top: 'hoodie', topColor: 'bottle' }),
  friend({ face: 'heart', skin: '9', eyes: 'almond', eyeColor: 'dark brown', brows: 'arched', nose: 'small', mouth: 'smile', hair: 'long curly', hairColor: 'black', top: 'shirt', topColor: 'plum', accessory: 'earrings', lashes: 'lashes' }),
];

/**
 * Your people as their film portraits, each with how many pages: the person's own people when they have some (their
 * real portraits, as they made them), otherwise three friendly stand-ins.
 */
function People({ width }: { width: number }) {
  const { typography } = useTheme();
  const paper = useInkCard();
  const real = usePeople().filter((p) => p.portrait);
  const size = Math.min(78, (width - 42) / 3);
  const shown = real.length >= 2
    ? real.slice(0, 3).map((p, i) => ({ key: p.id, portrait: portraitFor(p.portrait, p.name), label: p.name, pages: null as number | null, i }))
    : STAND_INS.map((portrait, i) => ({ key: String(i), portrait, label: null as string | null, pages: [12, 3, 7][i]!, i }));
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-end' }}>
      {shown.map((p) => (
        <View key={p.key} style={{ alignItems: 'center', transform: [{ rotate: `${(p.i - 1) * 4}deg` }, { translateY: p.i === 1 ? -10 : 0 }] }}>
          <FilmPortrait name={p.label ?? undefined} portrait={p.portrait} size={size} hole={paper.bg} />
          <Text numberOfLines={1} style={[typography.handSmall, { color: paper.ink, textAlign: 'center', width: size + 6, marginTop: 4 }]}>
            {p.label ?? `${p.pages} pages`}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Your own portrait in its film, with the little you hopped out beside it, smiling. */
function PortraitHop() {
  const paper = useInkCard();
  const { data: profile } = useProfile();
  const me = portraitFor(profile?.portrait, profile?.name ?? 'LookBack');
  const friendNumber = useFriendNumber();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
      <View style={{ transform: [{ rotate: '-4deg' }] }}>
        <FilmPortrait name={profile?.name} birthday={profile?.birthday} portrait={me} size={150} hole={paper.bg} face="wow" frame={friendNumber} />
      </View>
      <View style={{ borderRadius: 40, boxShadow: '0px 6px 12px rgba(0,0,0,0.25)', transform: [{ rotate: '6deg' }] }}>
        <PortraitSticker portrait={me} size={80} face="joy" />
      </View>
    </View>
  );
}

/** The two widgets, as they look in the phone's widget list. */
function Widgets({ width }: { width: number }) {
  const w = Math.min(160, (width - 12) / 2);
  return (
    <View style={{ width, height: PICTURE_H, alignItems: 'center', justifyContent: 'center' }}>
      <Image source={WIDGET_TODAY} style={{ position: 'absolute', width: w, height: w * 0.75, transform: [{ translateX: -w * 0.42 }, { translateY: -22 }, { rotate: '-5deg' }] }} contentFit="contain" />
      <Image source={WIDGET_PERSON} style={{ position: 'absolute', width: w, height: w * 0.75, transform: [{ translateX: w * 0.42 }, { translateY: 26 }, { rotate: '4deg' }] }} contentFit="contain" />
    </View>
  );
}


