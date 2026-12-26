import Ionicons from '@expo/vector-icons/Ionicons';
import { Skia } from '@shopify/react-native-skia';
import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Keyboard, PixelRatio, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { sharingRepository } from '../data/sharingRepository';
import { useComicFit } from '../hooks/useFit';
import { useTalkScroll } from '../hooks/useTalkScroll';
import { TEXT_MAX, type Reply } from '../lib/chat';
import { HANDED, handedCaption, type Said, type TalkLine } from '../lib/chatter';
import { pressHaptic, releaseHaptic } from '../lib/haptics';
import { clock } from '../lib/notices';
import { animatedEmojiUrl } from '../lib/googleEmoji';
import { gifFrom, keyboardPicture, songFrom } from '../lib/messageBody';
import { defaultPortrait, parsePortrait } from '../lib/portrait';
import { motion, useTheme } from '../theme';
import { CASSETTE_HEIGHT, CASSETTE_WIDTH } from '../theme/cassetteFaces';
import { COMIC_ON_INK, comicColors, thoughtCloud, waveBars } from '../theme/comic';
import { GoogleEmoji } from './ChatStickers';
import { GIFT_SHAPE, GiftStill } from './GiftWrap';
import { ENVELOPE_RATIO } from './scrapbook/Envelope';
import { portraitArtUri } from './scrapbook/portraitImage';
import { usePageActive } from './PageActive';
import { PressableScale } from './PressableScale';
import { Raster } from './scrapbook/Raster';
import { SealedLetter } from './scrapbook/SealedLetter';
import { Texture } from './scrapbook/Texture';
import { Cassette } from './scrapbook/Cassette';
import { drawHanging, drawSong, drawSticker, drawTape } from './scrapbook/comicScenes';
import { usePainted } from './scrapbook/paintedScene';

export interface Drawn { name: string; portrait: string | null }

type Fit = ReturnType<typeof useComicFit>;
type Ink = ReturnType<typeof comicColors>;
/** The pen: the panel's edge and the bubble's are the only lines in it. */
export const PEN = 1.6;
const CASSETTE_RATIO = CASSETTE_HEIGHT / CASSETTE_WIDTH;
/** How many bars of a voice its tape has room for. */
export const VOICE_BARS = 22;
/** The record's own label, the logo's wine. */
export const RECORD_LABEL = '#7A1236';

/**
 * Whoever you're talking with, as a comic that isn't finished: one scene on one sheet of plain comic paper, the two of you at its foot facing each other. What they said stands
 * over you both; the balloon beside you is only pencilled in, and inked once you've answered in it. One rule is broken on purpose: what isn't words (a voice, a song, a sticker,
 * a picture, a gift, a letter) stands out over the panel's top edge, handed to you rather than printed. Nothing else leaves the frame.
 * The talk scrolls inside the panel (`earlier`, `since`): it rests on the newest, and what you said before they answered is just above it. The two of you, their name and the line
 * to write on stay where they are; something handed over the edge goes back behind it as you scroll away.
 * Sides say whose a thing is, as in any chat: all of theirs is at the left, over them; all of yours at the right.
 */
export function ComicPanel({ width, column, them, you, theirs, yours, earlier, since, more, when, label, onOpen, count, action, write }: {
  width: number; /** Where the rows' text starts. */ column: number; them: Drawn; you: Drawn; /** Null before they've said anything. */ theirs: TalkLine | null; /** What you've said since. */ yours: TalkLine | null;
  /** What was said before theirs, and yours after it but for the newest; `more`: the chat goes further back still. */ earlier: readonly Said[]; since: readonly Said[]; more: boolean;
  when: string; /** Their side read aloud as one button. */ label: string; onOpen: () => void; count?: ReactNode; /** A button of its own, after the name. */ action?: ReactNode; /** The balloon to write back in, while there's nothing of yours. */ write: ReactNode;
}) {
  const { typography, spacing, dark } = useTheme();
  const fit = useComicFit(width, column, theirs?.words.length ?? 0);
  const ink = useComicInk();
  const [lost, setLost] = useState<string | null>(null);
  const [tall, setTall] = useState(0);
  const thing = theirs && lost !== theirs.at ? handed(theirs, { width, fit, ink, dark, onLost: () => setLost(theirs.at) }) : null;
  const [head, setHead] = useState(0);
  const top = theirs ? thing ? Math.max(earlier.length ? fit.talk * 0.7 : 0, thing.height - fit.rise + spacing.xs - head) : 0 : null;
  const talk = useTalkScroll({ said: `${theirs?.at}|${since.length}|${yours?.at}|${earlier.length}`, handed: !!thing, answered: since.length > 0, quoted: !!theirs?.reply, fade: fit.round * 1.4, reach: fit.talk, most: fit.talkMost });
  // Their name goes back to the edge as the thing beside it leaves.
  const beside = thing ? thing.width + spacing.md : 0;
  const nameStyle = useAnimatedStyle(() => ({ transform: [{ translateX: beside * talk.beside.get() }] }));
  const thingStyle = useAnimatedStyle(() => ({ opacity: talk.here.get(), transform: [{ translateY: talk.away.get() }] }));
  const scrolls = earlier.length > 0 || since.length > 0;
  // A thing fills its side of the card, so what you'd said before it stands beside it as one line, like a reply's.
  const asked = earlier.at(-1);
  const answers = theirs?.reply ?? (asked?.mine ? { id: '', by: 'me' as const, text: asked.words } : null);
  const moves = scrolls || talk.long;
  const before = (s: Said, i: number) => <Before key={`${s.at}|${s.mine}|${i}`} said={s} fit={fit} ink={ink} />;
  return (
    <View style={{ width, marginTop: thing ? fit.rise : 0 }}>
      <Sheet ink={ink} />
      <View onLayout={(e) => setTall(Math.round(e.nativeEvent.layout.height))} accessible accessibilityRole="button" accessibilityLabel={label} onAccessibilityTap={onOpen}>
        <Animated.View onLayout={(e) => setHead(Math.round(e.nativeEvent.layout.height))}
          style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm, paddingTop: spacing.md, marginLeft: fit.side, marginRight: fit.side + beside }, nameStyle]}>
          <Text numberOfLines={1} style={[typography.cardTitle, { flexShrink: 1, color: ink.ink }]}>{`${them.name} `}</Text>
          {when ? <Text style={[typography.fine, { color: ink.quiet }]}>{when}</Text> : null}
          {count}
          {action}
        </Animated.View>
        {theirs || scrolls ? (
          <Animated.ScrollView {...talk.scroll} style={[{ height: talk.height }, talk.shown]} scrollEnabled={moves} nestedScrollEnabled keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} overScrollMode="never">
            {/* Its own tap: Android gives the card's button every touch inside it, and the talk could never be scrolled. */}
            <Pressable disabled={!moves} onPress={onOpen} onPressIn={pressHaptic} onPressOut={releaseHaptic} unstable_pressDelay={80} accessible={false} style={{ paddingHorizontal: fit.side }}>
            {more ? <Text style={[typography.fine, { color: ink.quiet, paddingVertical: spacing.xs }]}>Tap the card for older ones </Text> : null}
            {earlier.slice(0, -1).map(before)}
            {/* What they answered. */}
            {earlier.length ? <View key="asked" onLayout={talk.onAsked}>{before(earlier.at(-1)!, earlier.length)}</View> : null}
            {theirs ? (
              <View onLayout={talk.onNewest} style={{ minHeight: top ?? 0, marginTop: thing ? spacing.sm : 0 }}>
                {thing ? (
                  <Lettered at={theirs.at}>
                    <View style={{ marginLeft: beside, paddingBottom: thing.under ?? 0 }}>
                      <Text numberOfLines={2} style={[typography.fine, { color: ink.quiet }]}>{`${thing.sent} `}</Text>
                      {thing.caption ? <Text numberOfLines={3} style={[typography.small, { color: ink.ink }]}>{`${thing.caption} `}</Text> : null}
                      {answers ? <Answered reply={answers} them={them.name} ink={ink} /> : null}
                    </View>
                  </Lettered>
                ) : (
                  <Lettered at={theirs.at} style={{ marginTop: spacing.xs, marginBottom: fit.tail, marginRight: fit.you * 0.6 }}>
                    <Balloon tail="down" tailAt={fit.them * 0.42} face={ink.bubble} fit={fit} ink={ink}>
                      {theirs.reply ? <View style={{ paddingBottom: spacing.xs / 2, marginBottom: spacing.xs / 2, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: ink.quiet }}><Answered reply={theirs.reply} them={them.name} ink={ink} /></View> : null}
                      {theirs.own ? <Text allowFontScaling={false} style={[typography.hand, { color: ink.ink, fontSize: fit.hand, lineHeight: fit.line }]}>{`${theirs.words} `}</Text>
                        : <Text style={[typography.print, { color: ink.ink }]}>{`${theirs.words} `}</Text>}
                    </Balloon>
                  </Lettered>
                )}
              </View>
            ) : null}
            {since.map(before)}
            </Pressable>
          </Animated.ScrollView>
        ) : null}
        {/* Drawn before the people, so a tape or a staff can come from behind them, and over the scrolling talk, whose edge would cut it off. */}
        {thing && tall ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, thingStyle]}><Lettered at={theirs!.at} style={StyleSheet.absoluteFill}>{thing.draw(tall)}</Lettered></Animated.View> : null}
      </View>
      <View style={{ minHeight: fit.them * 0.97, justifyContent: 'flex-end', paddingLeft: fit.them + PEN, paddingRight: fit.you + fit.tail * 0.8, paddingTop: spacing.xs, paddingBottom: fit.foot }}>
        <Figure who={them} size={fit.them} />
        <Figure who={you} size={fit.you} right />
        {/* What you said last, and still a line to say more on: people answer in several short messages. */}
        {yours ? (
          <Lettered at={yours.at} style={{ alignItems: 'flex-end', marginBottom: write ? spacing.xs : 0 }}>
            <Balloon tail="right" face={ink.yours} fit={fit} ink={ink}>
              {yours.own ? <Text allowFontScaling={false} numberOfLines={2} style={[typography.hand, { color: ink.ink, fontSize: fit.mine, lineHeight: fit.mineLine }]}>{`${yours.words} `}</Text>
                : <Text numberOfLines={2} style={[typography.small, { color: ink.ink }]}>{`${yours.words} `}</Text>}
            </Balloon>
            {yours.state ? <Text style={[typography.fine, { color: ink.quiet, marginRight: fit.pad }]}>{yours.state}</Text> : null}
          </Lettered>
        ) : null}
        {write}
      </View>
    </View>
  );
}

/** Something said before: smaller, with no tail, on the side of whoever said it. What wasn't words is told in words. */
function Before({ said, fit, ink }: { said: Said; fit: Fit; ink: Ink }) {
  const { typography, spacing } = useTheme();
  const { mine, own, words, icon, thing } = said;
  return (
    <View style={{ marginTop: spacing.xs, [mine ? 'marginLeft' : 'marginRight']: fit.you * 0.6 }}>
      <Balloon side={mine ? 'right' : 'left'} face={mine ? ink.yours : ink.bubble} fit={fit} ink={ink}>
        {thing?.kind === 'sticker' ? <GoogleEmoji code={thing.body} size={fit.mineLine * 1.4} /> : own ? <Text allowFontScaling={false} style={[typography.hand, { color: ink.ink, fontSize: fit.mine, lineHeight: fit.mineLine }]}>{`${words} `}</Text> : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            {icon ? <Ionicons name={icon} size={typography.small.fontSize} color={ink.quiet} /> : null}
            <Text style={[typography.small, { flexShrink: 1, color: ink.ink }]}>{`${words} `}</Text>
          </View>
        )}
      </Balloon>
    </View>
  );
}

/** A new message is lettered in where the last one stood. */
function Lettered({ at, style, children }: { at: string | null; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const reduce = useReducedMotion();
  return <Animated.View key={at ?? 'none'} entering={reduce ? undefined : FadeIn.duration(motion.imageFadeMs)} style={style}>{children}</Animated.View>;
}

/** What was written and not sent, by friend: the card and the widget's box share it, and closing either loses nothing. */
const UNSENT = new Map<string, string>();
export const hasUnsent = (id: string) => UNSENT.has(id);

/** What the empty line says. */
export const writeLabel = (theirs: unknown, yours: unknown) => (yours ? 'Say more' : theirs ? 'Write back' : 'Go first');

/** Where you write back: your own balloon, in pencil until you do, with Send in it once there are words. The text box is only there while you write: Android focuses one that is always on a bar page. */
export function WriteBack({ width, column, label, to, id, started = false, onSend, onWriting, onPlace }: { /** The friend. */ id: string; /** Opened to write: the keyboard is up at once. */ started?: boolean; width: number; column: number; /** What the empty line says. */ label: string; to: string; onSend: (text: string) => Promise<void>; onWriting: (on: boolean) => void; /** Its foot in the window, whenever it may have moved under the keyboard. */ onPlace: (foot: number | null) => void }) {
  const { typography, spacing, sizes } = useTheme();
  const fit = useComicFit(width, column, 0);
  const ink = useComicInk();
  const [text, setWords] = useState(() => UNSENT.get(id) ?? '');
  const setText = (next: string) => { setWords(next); if (next) UNSENT.set(id, next); else UNSENT.delete(id); };
  const [writing, setWriting] = useState(started);
  const active = usePageActive();
  const frame = useRef<ComponentRef<typeof View>>(null);
  const words = text.trim();
  // Leaving the page puts the pen down; what you wrote stays on the line.
  if (writing && !active) setWriting(false);
  const place = () => frame.current?.measureInWindow((_x, y, _w, h) => onPlace(y + h));
  useEffect(() => {
    if (!writing) return;
    const shown = Keyboard.addListener('keyboardDidShow', place);
    const hidden = Keyboard.addListener('keyboardDidHide', () => setWriting(false));
    return () => { shown.remove(); hidden.remove(); onPlace(null); onWriting(false); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- they only pass on where it is and whether it is written on.
  }, [writing]);
  const send = async () => {
    if (!words) return;
    // The line is clear at once and the keyboard stays, for the next message.
    setText('');
    try {
      await onSend(words);
    } catch {
      // Back on the line, before anything written since; the page says what went wrong.
      setText([words, UNSENT.get(id)].filter(Boolean).join('\n'));
    }
  };
  const type = [typography.print, { paddingVertical: 0, includeFontPadding: false }] as const;
  const line = (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs, minHeight: sizes.iconSmall * 1.7 }}>
      <View style={{ flex: 1, alignSelf: 'center' }}>
        {writing ? (
          <TextInput autoFocus value={text} onChangeText={setText} multiline maxLength={TEXT_MAX} cursorColor={ink.ink} selectionColor={ink.quiet} placeholder={label} placeholderTextColor={ink.quiet}
            accessibilityLabel={`Write back to ${to}`} style={[type, { color: ink.ink, paddingHorizontal: 0, maxHeight: typography.print.lineHeight! * 3 }]} />
        ) : (
          <Pressable onPress={() => { onWriting(true); setWriting(true); }} hitSlop={sizes.hitSlop} accessibilityRole="button" accessibilityLabel={words || label} accessibilityHint={`Write to ${to} here`}>
            <Text numberOfLines={2} style={[type, { color: words ? ink.ink : ink.quiet }]}>{`${words || label} `}</Text>
          </Pressable>
        )}
      </View>
      {words ? (
        <PressableScale onPress={() => void send()} hitSlop={sizes.hitSlop} accessibilityRole="button" accessibilityLabel="Send"
          style={{ marginRight: -fit.pad * 0.45, borderRadius: sizes.iconSmall, backgroundColor: ink.ink, width: sizes.iconSmall * 1.7, height: sizes.iconSmall * 1.7, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-up" size={sizes.iconSmall} color={COMIC_ON_INK} />
        </PressableScale>
      ) : null}
    </View>
  );
  return (
    // The card under it opens the chat; a touch here is for writing.
    <View ref={frame} collapsable={false} onStartShouldSetResponder={() => true} onLayout={writing ? place : undefined}>
      <Balloon tail="right" wide pencil={!writing && !words} face={writing || words ? ink.yours : 'transparent'} fit={fit} ink={ink}>{line}</Balloon>
    </View>
  );
}

export function useComicInk(): Ink {
  const { colors, dark } = useTheme();
  return useMemo(() => comicColors(colors.desk, dark), [colors.desk, dark]);
}

/** The sheet of comic paper under it all. */
function Sheet({ ink }: { ink: Ink }) {
  const { radii, shadow } = useTheme();
  return (
    <Raster fill>
      <View style={{ flex: 1, borderRadius: radii.card, borderWidth: PEN, borderColor: ink.ink, backgroundColor: ink.paper, overflow: 'hidden', boxShadow: shadow(undefined, 2) }}><Texture kind="paper" opacity={0.3} /></View>
    </Raster>
  );
}

/** Someone in their own colors at the foot of the scene, cut off by the panel's edge: them at the left, you at the right. */
function Figure({ who, size, right = false }: { who: Drawn; size: number; right?: boolean }) {
  const { radii } = useTheme();
  const uri = portraitArtUri(parsePortrait(who.portrait) ?? defaultPortrait(who.name), null, '2 -3 60 60', Math.round(size * PixelRatio.get()));
  if (!uri) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', [right ? 'right' : 'left']: PEN, bottom: PEN, width: size, height: size, overflow: 'hidden', [right ? 'borderBottomRightRadius' : 'borderBottomLeftRadius']: radii.card - PEN }}>
      <Image source={{ uri }} cachePolicy="memory" style={{ width: size, height: size }} />
    </View>
  );
}

/** A balloon, its tail down to whoever stands under it or across to whoever is beside it. `pencil`: only sketched in, waiting for words. */
export function Balloon({ children, tail: way, side, tailAt = 0, pencil = false, wide = false, face, fit, ink }: { children: ReactNode; /** None for something said before. */ tail?: 'down' | 'left' | 'right'; /** Whose side one without a tail stands on. */ side?: 'left' | 'right'; /** For one pointing down: how far along. */ tailAt?: number; pencil?: boolean; /** As wide as it may be. */ wide?: boolean; face: string; fit: Pick<Fit, 'tail' | 'round' | 'pad'>; ink: Ink }) {
  const { tail, round, pad } = fit;
  const [line, pen] = [pencil ? ink.pencil : ink.ink, pencil ? PEN * 0.75 : PEN];
  const down = way === 'down';
  // A see-through balloon still needs its own outline opened where the tail leaves it.
  const inside = face === 'transparent' ? ink.paper : face;
  return (
    <View style={{ alignSelf: wide ? 'stretch' : down || way === 'left' || side === 'left' ? 'flex-start' : 'flex-end', maxWidth: '100%', minWidth: down ? tailAt + tail + round : round * 3.5, paddingHorizontal: pad, paddingVertical: pad * 0.45, borderRadius: round, borderWidth: pen, borderColor: line, backgroundColor: face }}>
      {children}
      {way ? <Svg width={tail} height={tail} viewBox="0 0 20 20" style={[{ position: 'absolute' }, down ? { left: tailAt, bottom: -tail + pen * 0.4 } : way === 'left' ? { left: -tail + pen * 0.4, bottom: round * 0.75, transform: [{ scaleX: -1 }] } : { right: -tail + pen * 0.4, bottom: round * 0.75 }]}>
        <Path d={down ? 'M2 0Q5 11 4 19Q14 11 16 0Z' : 'M0 2Q8 10 19 15Q8 18 0 14Z'} fill={inside} />
        <Path d={down ? 'M2 0Q5 11 4 19Q14 11 16 0' : 'M0 2Q8 10 19 15Q8 18 0 14'} stroke={line} strokeWidth={(pen * 20) / tail} strokeLinejoin="round" fill="none" />
      </Svg> : null}
    </View>
  );
}

/** What it answers: one quiet printed line. */
function Answered({ reply, them, ink }: { reply: Reply; them: string; ink: Ink }) {
  const { typography } = useTheme();
  return <Text numberOfLines={1} style={[typography.fine, { color: ink.quiet }]}>{`${reply.by === 'me' ? 'You' : them}: ${reply.text || 'a message'} `}</Text>;
}

/** Something handed over the panel's top edge on their side, over the one who sent it: its size, what they did in words, the words beside it, and how it's drawn (told how tall their part of the scene is). */
interface Handed { width: number; height: number; /** "sent you a song": whose it is, said outright. */ sent: string; caption: string; /** Room kept under the caption, for what runs below it. */ under?: number; draw: (tall: number) => ReactNode }
interface Scene { width: number; fit: Fit; ink: Ink; dark: boolean; onLost: () => void }

/** What they sent, when it isn't words; null for words (and for a picture that's gone, which is then told in words). */
function handed({ thing, words }: TalkLine, scene: Scene): Handed | null {
  const { fit, width, dark, onLost } = scene;
  const at = (w: number, h: number, node: ReactNode, tilt = 0) => <View style={{ position: 'absolute', left: fit.side, top: -fit.rise, width: w, height: h, transform: [{ rotate: `${-tilt}deg` }] }}>{node}</View>;
  if (thing?.kind === 'voice') {
    const w = Math.round(fit.thing * 1.8);
    return { width: w, height: w * CASSETTE_RATIO, sent: HANDED.voice, caption: thing.ms ? clock(thing.ms) : '', under: fit.thing * 0.2, draw: (tall) => <Voice width={width} tall={tall} shell={w} fit={fit} dark={dark} wave={thing.wave} /> };
  }
  if (thing?.kind === 'song') {
    const song = songFrom(thing.body);
    const size = Math.round(fit.thing * 1.3);
    // Its name in full: the record and the chat have the artist.
    return song ? { width: size * 1.45, height: size, sent: HANDED.song, caption: song.title, under: fit.thing * 0.38, draw: (tall) => <Sung width={width} tall={tall} size={size} fit={fit} art={song.art ?? null} /> } : null;
  }
  if (thing?.kind === 'sticker') {
    const size = fit.thing * 1.55;
    return { width: size, height: size, sent: HANDED.sticker, caption: '', draw: () => at(size, size, <Stuck size={size} url={animatedEmojiUrl(thing.body)} fallback={<GoogleEmoji code={thing.body} size={size * 0.9} />} />) };
  }
  if (thing?.kind === 'gif' || thing?.kind === 'image') {
    const picture = thing.kind === 'image' ? keyboardPicture(thing.body, thing.path ? sharingRepository.fileUri(thing.path) : null) : gifFrom(thing.body);
    if (!picture) return null;
    // A keyboard's sticker is cut out and see-through; a GIF is a whole picture, a print of its own.
    if (thing.kind === 'image' && !/"ext":"(gif|jpg)"/.test(thing.body)) {
      const size = fit.thing * 1.55;
      return { width: size, height: size, sent: HANDED.sticker, caption: '', draw: () => at(size, size, <Stuck size={size} url={picture.url} fallback={<Image source={{ uri: picture.url }} contentFit="contain" onError={onLost} style={{ width: size, height: size }} />} />) };
    }
    const [w, h] = clouded(picture.w / picture.h, fit, width);
    const edge = fit.thing * 0.05;
    return thought({ width: w, height: h, sent: HANDED[thing.kind], caption: '' }, scene, (
      <View style={{ flex: 1, padding: edge, borderRadius: PEN, backgroundColor: COMIC_ON_INK, boxShadow: lamp(w, dark) }}>
        <Image source={{ uri: picture.url }} autoplay={false} cachePolicy="disk" contentFit="cover" onError={onLost} style={{ flex: 1 }} />
      </View>
    ));
  }
  if (thing?.kind === 'gift') { const w = fit.thing * 1.5 * Math.min(1, GIFT_SHAPE); return { width: w, height: w / GIFT_SHAPE, sent: HANDED.gift, caption: handedCaption('gift', words), draw: () => at(w, w / GIFT_SHAPE, <GiftStill width={w} />) }; }
  if (thing?.kind === 'letter') { const [w, h] = clouded(1 / ENVELOPE_RATIO, fit, width); return thought({ width: w, height: h, sent: HANDED.letter, caption: handedCaption('letter', words) }, scene, <SealedLetter width={w} />); }
  return null;
}

/** How big something `shape` times as wide as it is tall may be, so its cloud and trail together stand no taller than the other things do, nor past half the panel. */
function clouded(shape: number, fit: Fit, width: number): [number, number] {
  const one = thoughtCloud(shape, 1, 0, 0);
  const h = Math.min((fit.thing * 2) / one.height, (width * 0.4) / one.width);
  return [h * shape, h];
}

/** A letter or a picture is what they had in mind: it stands in a cloud, whose little bubbles trail down to the head it came out of. */
function thought(of: Omit<Handed, 'draw'>, { fit, ink }: Scene, node: ReactNode): Handed {
  const left = fit.side * 0.5;
  const { path, width, cloud, height, bubbles, ...at } = thoughtCloud(of.width, of.height, PEN, fit.them * 0.5 - left);
  return { ...of, width, height, draw: () => (
    <View style={{ position: 'absolute', left, top: -fit.rise, width, height }}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={StyleSheet.absoluteFill}>
        <Path d={path} fill={ink.bubble} stroke={ink.ink} strokeWidth={PEN} strokeLinejoin="round" />
        {bubbles.map((b, i) => <Circle key={i} cx={b.x} cy={b.y} r={b.d / 2} fill={ink.bubble} stroke={ink.ink} strokeWidth={PEN} />)}
      </Svg>
      <View style={{ position: 'absolute', left: at.left, top: at.top, width: of.width, height: of.height, maxHeight: cloud, transform: [{ rotate: '-2.5deg' }] }}>{node}</View>
    </View>
  ) };
}

/** The shadow something lying on the paper throws, the lamp at the top left. */
const lamp = (size: number, dark: boolean) => `${size * 0.02}px ${size * 0.045}px ${size * 0.08}px rgba(26, 14, 6, ${dark ? 0.5 : 0.36})`;

/** A voice isn't written: their words are the tape itself, down from the cassette behind them and out toward you, their waveform on it. It stops well short of you:
 * run up to your head it looked like yours. */
function Voice({ width, tall, shell, fit, dark, wave }: { width: number; tall: number; shell: number; fit: Fit; dark: boolean; wave: readonly number[] }) {
  const { cassette } = useTheme();
  const bars = useMemo(() => waveBars(wave, VOICE_BARS), [wave]);
  // Tape leaves a cassette at its foot.
  const [h, high] = [tall + fit.them * 0.6, shell * CASSETTE_RATIO - fit.rise - fit.thing * 0.14];
  const tape = usePainted(`tape3|${bars.map((b) => b.toFixed(2)).join()}`, width, h, null, (c) => {
    drawHanging(Skia, c, [fit.side + shell * 0.42, high], [fit.them * 0.5, tall + fit.thing * 0.4], fit.thing * 0.27);
    drawTape(Skia, c, { from: fit.them * 0.6, to: width - fit.you - fit.side * 1.6, low: tall + fit.thing * 0.02, behind: fit.thing * 0.36, tall: fit.thing * 0.27, bars });
    return true;
  });
  return (
    <>
      <Painted uri={tape} width={width} height={h} />
      <View style={{ position: 'absolute', left: fit.side, top: -fit.rise, transform: [{ rotate: '-4deg' }], borderRadius: shell * 0.05, boxShadow: lamp(shell, dark) }}>
        <Cassette width={shell} title="Lettersplus" played={0.4} style={cassette} />
      </View>
    </>
  );
}

/** A song isn't said, it's sung: the record half out of its sleeve, its outer grooves come loose, going behind them and out toward you as the staff, fading before it gets there. */
function Sung({ width, tall, size, fit, art }: { width: number; tall: number; size: number; fit: Fit; art: string | null }) {
  const h = fit.rise + tall + fit.them * 0.6;
  const scene = usePainted(`song|${art ?? ''}`, width, h, art, (c, cover) => {
    drawSong(Skia, c, { size, left: fit.side, top: size * 0.02, mouth: fit.them * 0.6, end: width - fit.you - fit.side, foot: fit.rise + tall + fit.thing * 0.05, behind: fit.thing * 0.4, art: cover, label: RECORD_LABEL });
    return true;
  });
  return <Painted uri={scene} width={width} height={h} top={-fit.rise} />;
}

/** An emoji or a keyboard's sticker, stuck on: die-cut vinyl, one corner lifting. As it came when it can't be painted. */
function Stuck({ size, url, fallback }: { size: number; url: string; fallback: ReactNode }) {
  const rim = size * 0.04;
  const pic = size - rim * 2;
  const side = size * 1.3;
  const uri = usePainted(`stuck|${url}`, side, side, url, (c, art, scale) => !!art && drawSticker(Skia, c, art, { side, pic, rim, scale }));
  return uri === 'none' ? fallback : <Painted uri={uri} width={side} height={side} left={(size - side) / 2} top={(size - side) / 2} />;
}

/** A painted scene where it belongs, once it's ready. */
function Painted({ uri, width, height, left = 0, top = 0 }: { uri: string | null; width: number; height: number; left?: number; top?: number }) {
  if (!uri || uri === 'none') return null;
  return <Image source={{ uri }} style={{ position: 'absolute', left, top, width, height }} contentFit="fill" accessible={false} />;
}
