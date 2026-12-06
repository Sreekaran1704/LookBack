import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, cancelAnimation, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { useProfile } from '../hooks/useData';
import { defaultPortrait, PORTRAIT_OPTIONS, portraitFor, type Portrait, type PortraitPart } from '../lib/portrait';
import { usePeople } from '../hooks/useSharing';
import type { WhatsNewCard, WhatsNewPicture } from '../lib/whatsNew';
import { cassetteStyle, mixHex, useTheme, withAlpha } from '../theme';
import { CapsuleEnvelope } from './CapsuleLetters';
import { CharmDiary } from './Keepsake';
import { keepsake } from '../lib/keepsake';
import { monthlyKeepsake } from '../lib/memoryKeepsakes';
import { MemoryKeepsake } from './MemoryKeepsake';
import { PressableScale } from './PressableScale';
import { Cassette } from './scrapbook/Cassette';
import { FilmPortrait, PortraitSticker } from './scrapbook/FilmPortrait';
import { RecordingDeck } from './scrapbook/RecordingDeck';
import { Texture } from './scrapbook/Texture';
import { HAND_TAIL } from './Screen';

const WIDGET_TODAY = require('../../assets/widget-preview.png');
const WIDGET_PERSON = require('../../assets/widget-person-preview.png');
/** Height of each card's picture, so the words line up from card to card. */
const PICTURE_H = 210;

interface Props {
  visible: boolean;
  version: string;
  cards: WhatsNewCard[];
  onDone: () => void;
}

/** Gap between cards in the carousel, and how much of the next card peeks in. */
const CARD_GAP = 14;
const CARD_WIDTH_RATIO = 0.8;

/**
 * "What's new", once after an update, made to be looked forward to (in the spirit of Arc's release pages): the whole
 * screen in the diary's leather with big soft colour drifting behind, the version number landing digit by digit, then
 * the new things as tall cards in a carousel. The card in front sits square and full size; its neighbours peek in
 * smaller, dimmer and turned a little, and everything follows the finger. Each card is a live picture made of the
 * app's own pieces, a number, a title and a line or two. The big button is at the foot, under the thumb.
 */
/** Things arrive and settle, no bounce. */
const CALM = Easing.bezier(0.16, 1, 0.3, 1);

export function WhatsNewSheet({ visible, version, cards, onDone }: Props) {
  const theme = useTheme();
  const { colors, spacing, typography, sizes, radii } = theme;
  const reduce = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const cardW = Math.min(screenW * CARD_WIDTH_RATIO, 420);
  const step = cardW + CARD_GAP;
  const side = (screenW - cardW) / 2;
  const inner = cardW - spacing.lg * 2;
  const [page, setPage] = useState(0);
  const scrollX = useSharedValue(0);
  const scroller = useRef<ComponentRef<typeof Animated.ScrollView>>(null);
  const last = page >= cards.length - 1;
  const year = new Date().getFullYear();
  const blobs = [theme.year(year).primary, theme.year(year - 1).primary, theme.year(year - 2).primary];
  const onScroll = useAnimatedScrollHandler((e) => { scrollX.set(e.contentOffset.x); });
  const [major, minor] = version.split('.');

  const go = (to: number) => {
    setPage(to);
    scroller.current?.scrollTo({ x: to * step, animated: !reduce });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onDone}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.desk }]}>
        <Texture kind="leather" opacity={0.6} />
        {blobs.map((color, i) => <Blob key={i} i={i} color={color} w={screenW} h={screenH} still={reduce} />)}

        {/* One centred column, like a release page: a quiet stamp, the big title, then the version. Skip sits apart, top right. */}
        <View style={{ paddingTop: insets.top + spacing.lg, alignItems: 'center', paddingHorizontal: spacing.gutter }}>
          <Animated.Text entering={reduce ? FadeIn : FadeIn.duration(500)} style={[typography.stamp, { color: withAlpha(colors.giltBright, 0.85), textAlign: 'center', alignSelf: 'stretch' }]}>
            {`NEW IN LOOKBACK `}
          </Animated.Text>
          <Animated.Text entering={reduce ? FadeIn : FadeInDown.delay(120).duration(640).easing(CALM)}
            style={[typography.title, { fontSize: 46, lineHeight: 54, color: colors.giltBright, textAlign: 'center', alignSelf: 'stretch', marginTop: spacing.sm }]}>
            {`What’s new `}
          </Animated.Text>
          <Animated.View entering={reduce ? FadeIn : FadeInDown.delay(260).duration(560).easing(CALM)}
            style={{ marginTop: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(colors.giltBright, 0.5) }}>
            <Text style={[typography.stamp, { color: colors.onDesk }]}>{`VERSION ${[major, minor].filter(Boolean).join('.')}  ·  ${cards.length} NEW THINGS `}</Text>
          </Animated.View>
          {last ? null : (
            <PressableScale accessibilityRole="button" accessibilityLabel="Skip" onPress={onDone}
              style={{ position: 'absolute', right: spacing.gutter, top: insets.top + spacing.sm }}>
              <Text style={[typography.label, { color: withAlpha(colors.onDesk, 0.7), padding: spacing.xs }]}>{'Skip '}</Text>
            </PressableScale>
          )}
        </View>

        {/* The carousel. */}
        <Animated.View entering={reduce ? FadeIn : FadeInDown.delay(380).duration(700).easing(CALM)} style={{ flex: 1, marginTop: spacing.xl }}>
          <Animated.ScrollView
            ref={scroller}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={step}
            decelerationRate="fast"
            disableIntervalMomentum
            onScroll={onScroll}
            scrollEventThrottle={16}
            contentContainerStyle={{ paddingHorizontal: side, gap: CARD_GAP, alignItems: 'stretch' }}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / step))}
          >
            {cards.map((card, i) => (
              <FeatureCard key={card.title} card={card} index={i} count={cards.length} width={cardW} step={step} scrollX={scrollX} near={Math.abs(i - page) <= 1}
                tint={theme.year(year - i).tint} accent={theme.year(year - i).primary}>
                <Picture kind={card.picture} width={inner} />
              </FeatureCard>
            ))}
          </Animated.ScrollView>
        </Animated.View>

        {/* Where you are, and the big button under the thumb. */}
        <View style={{ paddingHorizontal: spacing.gutter, paddingBottom: insets.bottom + spacing.lg, paddingTop: spacing.md, gap: spacing.md }}>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
            {cards.map((c, i) => <Dot key={c.title} i={i} step={step} scrollX={scrollX} color={colors.giltBright} />)}
          </View>
          <PressableScale accessibilityRole="button" accessibilityLabel={last ? "Let's go" : 'Next'} onPress={() => (last ? onDone() : go(page + 1))}>
            <View style={{ minHeight: sizes.pillHeightLarge, borderRadius: radii.pill, backgroundColor: colors.giltBright, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, boxShadow: theme.shadow(undefined, 2) }}>
              <Text style={[typography.label, { color: colors.onPrimary, fontSize: 20 }]}>{last ? "Let's go " : 'Next '}</Text>
              <Ionicons name={last ? 'sparkles' : 'arrow-forward'} size={sizes.icon} color={colors.onPrimary} />
            </View>
          </PressableScale>
        </View>
      </View>
    </Modal>
  );
}

function FeatureCard({ card, index, count, width, step, scrollX, near, tint, accent, children }: {
  card: WhatsNewCard; index: number; count: number; width: number; step: number; scrollX: SharedValue<number>; near: boolean;
  tint: string; accent: string; children: ReactNode;
}) {
  const theme = useTheme();
  const { colors, spacing, typography, radii } = theme;
  const style = useAnimatedStyle(() => {
    const d = (scrollX.value - index * step) / step;
    const k = Math.min(1, Math.abs(d));
    return {
      // The neighbours just step back a little and dim: no tilt (turned cards made the page feel off-balance).
      opacity: 1 - k * 0.5,
      transform: [{ scale: 1 - k * 0.08 }],
    };
  });
  return (
    <Animated.View style={[{ width, borderRadius: radii.album, backgroundColor: colors.panel, overflow: 'hidden', boxShadow: theme.shadow(undefined, 3) }, style]}>
      <Texture kind="paper" opacity={0.45} radius={radii.album} />
      {/* The picture fills the top of the card on a wash of colour; the words sit under it, centred. */}
      <View style={{ flex: 1, minHeight: PICTURE_H, alignItems: 'center', justifyContent: 'center', backgroundImage: `linear-gradient(160deg, ${tint} 0%, ${withAlpha(accent, 0.55)} 100%)` }}>
        {near ? children : null}
      </View>
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm, alignItems: 'center' }}>
        <Text style={[typography.stamp, { color: colors.sepia, textAlign: 'center', alignSelf: 'stretch' }]}>{`${index + 1} OF ${count} `}</Text>
        <Text style={[typography.headline, { color: colors.ink, textAlign: 'center', alignSelf: 'stretch' }]}>{card.title}{HAND_TAIL}</Text>
        <Text style={[typography.print, { color: colors.inkMuted, textAlign: 'center', alignSelf: 'stretch' }]}>{card.body}</Text>
      </View>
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

/** A big soft circle of a year's colour drifting slowly behind everything (transforms only: cheap). */
function Blob({ i, color, w, h, still }: { i: number; color: string; w: number; h: number; still: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    t.set(withRepeat(withTiming(1, { duration: 7000 + i * 1800, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(t);
  }, [i, still, t]);
  const size = w * (0.9 + i * 0.15);
  const x0 = [-0.35, 0.45, -0.1][i]! * w;
  const y0 = [-0.1, 0.25, 0.6][i]! * h;
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x0 + (i % 2 ? -1 : 1) * w * 0.12 * t.value }, { translateY: y0 + h * 0.05 * t.value }, { scale: 1 + 0.1 * t.value }],
  }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: withAlpha(color, 0.16) }, style]} />;
}

/** A sample month for the charms card: most days written, a couple missed, the rest still to come. */
/** A February's mantel clock, twelve days in. */
const SAMPLE_CLOCK = monthlyKeepsake(Array.from({ length: 12 }, (_, i) => `2026-02-${String(i + 1).padStart(2, '0')}`), 2026, 2, '2026-02-12');
const SAMPLE_CHARMS = keepsake(
  [1, 2, 3, 4, 6, 7, 8, 9, 10, 12, 13, 14].map((d) => `2026-12-${String(d).padStart(2, '0')}`),
  2026, 12, '2026-12-15',
);

function Picture({ kind, width }: { kind: WhatsNewPicture; width: number }) {
  switch (kind) {
    case 'cassettes':
      return <CassetteFan width={width} />;
    case 'recording':
      return <RecordingDeck width={Math.min(width, 250)} elapsed={14000} />;
    case 'mailbox':
      return <SealedEnvelope width={width} />;
    case 'lookback':
      return <SealedEnvelope width={width} postmark="time-outline" />;
    case 'search':
      return <IndexPicture width={width} />;
    case 'calendar':
      return <StampsPicture />;
    case 'capsule':
      return <CapsuleEnvelope />;
    case 'review':
      return <BoundPicture />;
    case 'same-day':
      return <People width={width} />;
    case 'people':
      return <People width={width} />;
    case 'widgets':
      return <Widgets width={width} />;
    case 'portrait':
      return <PortraitHop />;
    case 'song':
      return <SongPicture />;
    case 'charms':
      return <CharmDiary keepsake={SAMPLE_CHARMS} width={130} />;
    case 'keepsake':
      return <MemoryKeepsake item={SAMPLE_CLOCK} size={120} />;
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
  const { colors, spacing, sizes, radii } = useTheme();
  return (
    <View style={{
      width: width * 0.78, padding: spacing.xl, gap: spacing.md, backgroundColor: colors.paperWhite,
      borderRadius: radii.paper, transform: [{ rotate: '-5deg' }],
    }}>
      <Texture kind="paper" radius={radii.paper} />
      {[0.8, 1, 0.6, 0.7].map((line, index) => (
        <View key={line} style={{ height: spacing.xs, width: `${line * 100}%`, backgroundColor: index === 1 ? colors.gilt : colors.ruleLine }} />
      ))}
      <View style={{ position: 'absolute', bottom: -spacing.lg, right: -spacing.md, padding: spacing.md, borderRadius: radii.pill, backgroundColor: colors.inkBlue }}>
        <Ionicons name="search" size={sizes.icon} color={colors.paperWhite} />
      </View>
    </View>
  );
}

function StampsPicture() {
  const { colors, spacing, sizes, radii, typography } = useTheme();
  return (
    <View style={{ padding: spacing.md, gap: spacing.xs, borderRadius: radii.paper, backgroundColor: colors.paperWhite }}>
      <Texture kind="paper" radius={radii.paper} />
      {[0, 1, 2].map((week) => (
        <View key={week} style={{ flexDirection: 'row', gap: spacing.xs }}>
          {Array.from({ length: 5 }, (_, column) => {
            const day = week * 5 + column + 1;
            const written = day % 3 !== 0;
            return (
              <View key={day} style={{
                width: sizes.stampHeight, aspectRatio: 1, borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth,
                borderColor: written ? colors.gilt : colors.ruleLine, backgroundColor: written ? colors.gilt : colors.paperWhite,
                alignItems: 'center', justifyContent: 'center',
              }}>
                <Text style={[typography.small, { color: written ? colors.onPrimary : colors.inkMuted }]}>{day}</Text>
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

/** Three of the six tapes, fanned like they were tipped out of a box. */
function CassetteFan({ width }: { width: number }) {
  const w = Math.min(140, width * 0.44);
  const fan = [
    { id: 'retro', rotate: '-10deg', x: -w * 0.5, y: 14 },
    { id: 'metal', rotate: '9deg', x: w * 0.5, y: 14 },
    { id: 'clear', rotate: '-2deg', x: 0, y: -14 },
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
function SealedEnvelope({ width, postmark = 'earth' }: { width: number; postmark?: 'earth' | 'time-outline' }) {
  const { colors } = useTheme();
  const w = Math.min(220, width * 0.8);
  const h = w * 0.62;
  const paper = mixHex(colors.paper, '#FFFFFF', 0.35);
  const edge = mixHex(colors.paper, '#000000', 0.25);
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
        {/* The wax seal where the flap closes, a heart pressed into it. */}
        <View style={{ position: 'absolute', left: w / 2 - seal / 2, top: h * 0.58 - seal / 2, width: seal, height: seal, borderRadius: seal / 2, backgroundColor: colors.wax, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 2px 4px rgba(0,0,0,0.35)', backgroundImage: 'radial-gradient(circle at 35% 30%, rgba(255,255,255,0.25) 0%, rgba(255,255,255,0) 60%)' }}>
          <Ionicons name="heart" size={seal * 0.45} color={withAlpha('#FFFFFF', 0.55)} />
        </View>
      </View>
      <View style={{ position: 'absolute', right: 0, top: 0, width: 40, height: 40, borderRadius: 20, backgroundColor: colors.inkBlue, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '8deg' }] }}>
        <Ionicons name={postmark} size={24} color={colors.gilt} />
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
  const { colors, typography } = useTheme();
  const real = usePeople().filter((p) => p.portrait);
  const size = Math.min(78, (width - 24) / 3);
  const shown = real.length >= 2
    ? real.slice(0, 3).map((p, i) => ({ key: p.id, portrait: portraitFor(p.portrait, p.name), label: p.name, pages: null as number | null, i }))
    : STAND_INS.map((portrait, i) => ({ key: String(i), portrait, label: null as string | null, pages: [12, 3, 7][i]!, i }));
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-end' }}>
      {shown.map((p) => (
        <View key={p.key} style={{ alignItems: 'center', transform: [{ rotate: `${(p.i - 1) * 4}deg` }, { translateY: p.i === 1 ? -10 : 0 }] }}>
          <FilmPortrait portrait={p.portrait} size={size} hole={colors.panel} />
          <Text numberOfLines={1} style={[typography.handSmall, { color: colors.inkMuted, textAlign: 'center', width: size + 20, marginTop: 4 }]}>
            {p.label ?? `${p.pages} pages`}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Your own portrait in its film, with the little you hopped out beside it, smiling. */
function PortraitHop() {
  const { colors } = useTheme();
  const { data: profile } = useProfile();
  if (!profile) return null;
  const me = portraitFor(profile.portrait, profile.name);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
      <View style={{ transform: [{ rotate: '-4deg' }] }}>
        <FilmPortrait portrait={me} size={150} hole={colors.panel} face="wow" />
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


