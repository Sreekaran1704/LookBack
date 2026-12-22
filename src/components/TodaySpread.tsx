import Ionicons from '@expo/vector-icons/Ionicons';
import { useEntryDraft } from '../hooks/useEntryDraft';
import { liveDraft } from '../lib/entryDraft';
import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ComponentRef, type Ref } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { resolvePhotoUri, type Entry } from '../data';
import { formatDiaryDate, formatDisplayDate, resurfaceDate } from '../lib/dates';
import { tapHaptic } from '../lib/haptics';
import { formatVoiceMs } from '../lib/voice';
import { useTheme, withAlpha } from '../theme';
import { revealKeepsake } from './KeepsakeReveal';
import { ReturnStamp } from './ReturnStamp';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { EASE_IN, EASE_OUT } from './transitions';
import Svg, { Path } from 'react-native-svg';
import { TapePouch } from './scrapbook/TapePouch';
import { CASSETTE_HEIGHT, CASSETTE_WIDTH } from '../theme/cassetteFaces';
import { Cassette } from './scrapbook/Cassette';
import { Raster } from './scrapbook/Raster';
import { Texture } from './scrapbook/Texture';
import { vintageFilm } from './scrapbook/shared';

interface Props {
  /** Today's page, or null when nothing is written yet. */
  entry: Entry | null;
  today: string;
  width: number;
  /** Opens today's page (from its photo or tape). */
  onOpen: () => void;
  /** The full writing page, for adding a photo or a voice note. */
  onWrite: (mode: 'photo' | 'voice') => void;
  /** Tapping the right page: Home lifts it off into the writing sheet (`TodayWriter`). */
  onStartWriting: () => void;
  /** True while the page is off the diary being written on: the right page lies blank under it. */
  writing: boolean;
  /** The right page, so the writing sheet can lift off it and settle back onto it. */
  pageRef: Ref<ComponentRef<typeof View>>;
  /** Changes when a page has just been kept: the return stamp lands (and the charm shows on the day's first page). */
  kept: { at: number; first: boolean } | null;
}

/** The open book: its height for its width, the cover showing around the pages, and the page stack under them. */
export const SPREAD_RATIO = 0.74;
const COVER = 7;
const STACK = 4;
export const LINE_GAP = 22;
/** The stamp's own place under the diary while it rests there (it used to land on the words). */
const STAMP_SLOT = 78;
/** How long the stamp rests before its place closes: time to enjoy the page just written. */
const STAMP_REST_MS = 2600;
/** The polaroid on the left page and the tape pouch. */
const POLAROID_RATIO = 0.8;
const POUCH_RATIO = 0.84;
const TAPE_STRIP = 'rgba(245, 238, 220, 0.75)';
const POLAROID = '#FBFAF6';
/** The right page curving down into the gutter: a shade along its bound edge, light across its middle. */
export const RIGHT_PAGE_SHADE = 'linear-gradient(90deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.05) 18%, rgba(255,255,255,0.25) 55%, rgba(0,0,0,0.03) 100%)';

/**
 * "Today" on Home: the diary lying open at today's page, and you write on it right here. The right page starts "Dear me,"
 * on its ruled lines; tap it and write in your own hand, then "keep it" (or just put the keyboard away). The left page
 * holds a photo as a taped polaroid or a voice note as a cassette in its pouch, or the date with "+ a photo" and
 * "+ your voice", which open the full writing page for those.
 */
export function TodaySpread({ entry, today, width, onOpen, onWrite, onStartWriting, writing, pageRef, kept }: Props) {
  const theme = useTheme();
  const { colors, typography, spacing } = theme;
  const reduced = useReducedMotion();
  // A page just kept: a place opens under the diary and the return stamp presses into it, rests there while you look at
  // your page, then the place closes (`stampedAt`). Only then may the month's charm have its moment (on a day that
  // completes a form; `revealKeepsake`).
  const [stampedAt, setStampedAt] = useState<number | null>(null);
  const stamped = kept != null && kept.at !== stampedAt;
  const slot = useSharedValue(0);
  const slotStyle = useAnimatedStyle(() => ({ height: slot.get() }));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useEffect(() => {
    if (!kept) return;
    if (timer.current) clearTimeout(timer.current);
    const done = () => {
      setStampedAt(kept.at);
      if (kept.first) revealKeepsake(today);
    };
    slot.set(withTiming(STAMP_SLOT, { duration: reduced ? 0 : 240, easing: EASE_OUT }));
    timer.current = setTimeout(() => {
      slot.set(withTiming(0, { duration: reduced ? 0 : 260, easing: EASE_IN }, (finished) => { if (finished) scheduleOnRN(done); }));
    }, reduced ? 1200 : STAMP_REST_MS);
  }, [kept]); // eslint-disable-line react-hooks/exhaustive-deps
  const h = width * SPREAD_RATIO;
  const pageW = (width - COVER * 2) / 2;
  const pageH = h - COVER * 2 - STACK;
  // What the page holds now: the saved page with today's unsaved draft over it (the same draft both editors write), so
  // words typed on the writing page, a photo picked or a voice recorded show here at once.
  const draft = liveDraft(useEntryDraft(today), entry);
  const savedUri = entry?.photoPath ? resolvePhotoUri(entry.photoPath) : null;
  const uri = draft?.photo.kind === 'set' ? draft.photo.sourceUri : draft?.photo.kind === 'remove' ? null : savedUri;
  const words = (draft ? draft.text : entry?.text ?? '').trim();
  const hasVoice = draft?.voice.kind === 'set' ? true : draft?.voice.kind === 'remove' ? false : entry?.voicePath != null;

  const page = (side: 'left' | 'right', children: React.ReactNode) => (
    <View
      ref={side === 'right' ? pageRef : undefined}
      collapsable={false}
      style={{
        width: pageW,
        height: pageH,
        backgroundColor: colors.paper,
        borderTopLeftRadius: side === 'left' ? 6 : 1,
        borderBottomLeftRadius: side === 'left' ? 6 : 1,
        borderTopRightRadius: side === 'right' ? 6 : 1,
        borderBottomRightRadius: side === 'right' ? 6 : 1,
        overflow: 'hidden',
        // The page curves down into the gutter: a shade along its bound edge, light across its middle.
        backgroundImage:
          side === 'left'
            ? 'linear-gradient(90deg, rgba(0,0,0,0.03) 0%, rgba(255,255,255,0.25) 45%, rgba(0,0,0,0.05) 82%, rgba(0,0,0,0.22) 100%)'
            : RIGHT_PAGE_SHADE,
        padding: spacing.md,
      }}
    >
      <Texture kind="paper" opacity={0.45} />
      {children}
    </View>
  );

  const polaroidW = pageW * POLAROID_RATIO;
  const polaroid = uri ? (
    <View style={{ alignItems: 'center', marginTop: spacing.sm }}>
      <View style={{ width: polaroidW, padding: polaroidW * 0.06, paddingBottom: polaroidW * 0.2, backgroundColor: POLAROID, transform: [{ rotate: '-3deg' }], boxShadow: '0px 3px 6px rgba(0,0,0,0.3)' }}>
        <Texture kind="paper" opacity={0.4} />
        <View style={[{ width: '100%', aspectRatio: 1 }, vintageFilm(theme)]}>
          <Image source={{ uri }} style={{ flex: 1 }} contentFit="cover" transition={theme.motion.imageFadeMs} cachePolicy="memory-disk" />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: 'linear-gradient(126deg, rgba(255,255,255,0.20), transparent 45%, rgba(23,14,9,0.06))' }]} />
        </View>
        {/* A strip of tape holding it to the page. */}
        <View style={{ position: 'absolute', top: -8, left: polaroidW * 0.3, width: polaroidW * 0.4, height: 16, backgroundColor: TAPE_STRIP, transform: [{ rotate: '4deg' }], borderLeftWidth: 1, borderRightWidth: 1, borderColor: 'rgba(0,0,0,0.05)' }} />
      </View>
    </View>
  ) : null;

  const pouchW = pageW * POUCH_RATIO;
  const pouch = hasVoice ? (
    <View style={{ alignItems: 'center', marginTop: spacing.sm }}>
      <TapePouch width={pouchW} cassetteHeight={pouchW * 0.88 * CASSETTE_HEIGHT / CASSETTE_WIDTH}>
        <Cassette width={pouchW * 0.88} title={entry?.voiceTitle || formatDisplayDate(today)} detail={formatVoiceMs(draft?.voice.kind === 'set' ? draft.voice.ms : entry?.voiceMs)} />
      </TapePouch>
    </View>
  ) : null;

  const ruled = (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: Math.floor(pageH / LINE_GAP) }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: spacing.sm, right: spacing.sm, top: spacing.xl + LINE_GAP * (i + 1), height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.ruleLine }} />
      ))}
    </View>
  );

  const maxLines = uri && hasVoice ? 2 : 6;
  const handStyle = [typography.hand, { color: colors.inkBlue, fontSize: 19, lineHeight: LINE_GAP, marginTop: spacing.xs }];
  const [overflows, setOverflows] = useState(false);

  const startWriting = () => {
    if (kept) setStampedAt(kept.at);
    if (timer.current) clearTimeout(timer.current);
    slot.set(withTiming(0, { duration: 200, easing: EASE_IN }));
    tapHaptic();
    onStartWriting();
  };

  const link = (label: string, onPress: () => void, a11y: string) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} hitSlop={8}>
      <Text style={[typography.label, { color: colors.sepia, fontSize: 16, lineHeight: 22, paddingRight: 0 }]}>{label} </Text>
    </Pressable>
  );

  const rightPage = (
    <View style={{ flex: 1 }}>
      {ruled}
      <Text numberOfLines={2} style={[typography.caption, { color: colors.sepia, fontSize: 13, lineHeight: 18 }]}>
        {formatDiaryDate(today)}
      </Text>
      {writing ? (
        // Lifted off into the writing sheet: the page lies blank until it settles back.
        <View style={{ flex: 1 }} />
      ) : (
        <Pressable onPress={startWriting} accessibilityRole="button" accessibilityLabel={words ? "Add more to today's page" : "Write today's page"} style={{ flex: 1 }}>
          {words ? (
            <View>
              <Text numberOfLines={maxLines} style={[handStyle]}>{words}</Text>
              {/* The same words unclipped and unseen, to tell whether they run past the page. */}
              <Text style={[handStyle, { position: 'absolute', left: 0, right: 0, opacity: 0 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                onTextLayout={(e) => { const more = e.nativeEvent.lines.length > maxLines; if (more !== overflows) setOverflows(more); }}>
                {words}
              </Text>
            </View>
          ) : (
            <>
              <Text style={[typography.hand, { color: colors.inkBlue, fontSize: 21, lineHeight: LINE_GAP, marginTop: spacing.xs }]}>Dear me, </Text>
              <Text style={[typography.hand, { color: withAlpha(colors.ink, 0.8), fontSize: 19, lineHeight: LINE_GAP }]}>today I want to remember… </Text>
            </>
          )}
          {uri ? pouch : null}
          <View style={{ flex: 1 }} />
          {words ? null : (
            // Nothing written yet: say so plainly, in ink, at the foot of the page.
            <View style={{ alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing.xs, borderBottomWidth: 1, borderBottomColor: withAlpha(colors.sepia, 0.5), paddingBottom: 1 }}>
              <Ionicons name="pencil" size={14} color={colors.sepia} />
              <Text style={[typography.printItalic, { fontSize: 18, lineHeight: 24, color: colors.sepia, paddingRight: 0 }]}>write now </Text>
            </View>
          )}
          {words ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: spacing.xs }}>
            {/* More words than the page shows: they carry on over the leaf (tap to read and add). */}
            <View style={{ flex: 1 }}>
              {overflows ? (
                <Text style={[typography.printItalic, { fontSize: 15, lineHeight: 20, color: colors.sepia, paddingRight: 0 }]}>{'continues ↷ '}</Text>
              ) : null}
            </View>
            <View>
              <View style={{ width: 78, height: 32, transform: [{ rotate: '-3deg' }] }}>
                {/* A scrap held to the page with the same translucent tape as the photo. */}
                <Svg pointerEvents="none" width={78} height={34} style={StyleSheet.absoluteFill}>
                  <Path d="M1 2 L76 1 L77 29 L72 30 L66 29 L59 32 L52 30 L45 31 L38 29 L31 32 L24 30 L17 31 L10 29 L2 31 Z" fill="rgba(66,43,20,0.17)" transform="translate(0 1.5)" />
                  <Path d="M1 1 L76 0 L77 28 L72 29 L66 28 L59 31 L52 29 L45 30 L38 28 L31 31 L24 29 L17 30 L10 28 L2 30 Z" fill={colors.paperWhite} stroke="rgba(110,83,47,0.12)" strokeWidth={0.5} />
                </Svg>
                <View pointerEvents="none" style={{ position: 'absolute', left: 2, right: 2, top: 1, height: 26 }}><Texture kind="paper" opacity={0.4} /></View>
                <View pointerEvents="none" style={{ position: 'absolute', left: 5, top: -3, width: 24, height: 8, backgroundColor: TAPE_STRIP, transform: [{ rotate: '-7deg' }], borderLeftWidth: 0.5, borderRightWidth: 0.5, borderColor: 'rgba(92,72,40,0.08)' }} />
                {/* Quick: adds to the page right here. The bar's Edit opens the full writing page. */}
                <Text numberOfLines={1} adjustsFontSizeToFit style={[typography.printItalic, { fontSize: 17, lineHeight: 28, color: colors.sepia, textAlign: 'center', paddingRight: 0 }]}>add more </Text>
                <Svg pointerEvents="none" width={78} height={32} style={StyleSheet.absoluteFill}><Path d="M25 25 Q39 23.5 54 25" stroke={colors.sepia} strokeWidth={0.7} opacity={0.6} fill="none" strokeLinecap="round" /></Svg>
              </View>
            </View>
            </View>
          ) : null}
        </Pressable>
      )}
    </View>
  );

  // The left page: the photo or the tape, or the date with a way to add them.
  const leftPage =
    uri || hasVoice ? (
      <Pressable onPress={onOpen} disabled={writing} accessibilityRole="button" accessibilityLabel="Open today's page" style={{ flex: 1 }}>
        {polaroid}
        {uri ? null : pouch}
      </Pressable>
    ) : (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xs }}>
        <Text style={[typography.stampLarge, { color: colors.sepia, fontSize: 34, lineHeight: 38, paddingRight: 0 }]}>{today.slice(8)}</Text>
        <Text style={[typography.caption, { color: colors.inkMuted, alignSelf: 'stretch', textAlign: 'center' }]}>{entry ? 'today' : 'a fresh page'} </Text>
        <View style={{ marginTop: spacing.md, alignItems: 'center', gap: spacing.xs }}>
          {link('+ a photo', () => onWrite('photo'), 'Add a photo to today')}
          {link('+ your voice', () => onWrite('voice'), 'Record a voice note for today')}
        </View>
      </View>
    );

  const spread = (
    <View style={{ width, height: h, padding: COVER, paddingBottom: COVER + STACK }}>
      {/* The cover, showing around the pages, and the page stack under them. */}
      <View style={[StyleSheet.absoluteFill, { borderRadius: 10, backgroundColor: theme.couple?.cover ?? colors.deskDeep, boxShadow: theme.shadow(undefined, 1.4), borderWidth: 1, borderColor: 'rgba(0,0,0,0.25)' }]} />
      <View style={{ position: 'absolute', left: COVER + 2, right: COVER + 2, bottom: COVER - 1, height: STACK + 2, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, backgroundColor: colors.paperWhite, borderTopWidth: 1, borderColor: 'rgba(0,0,0,0.1)' }} />
      <View style={{ flexDirection: 'row' }}>
        {page('left', leftPage)}
        {page('right', rightPage)}
      </View>
      {/* The gutter where the pages meet. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: width / 2 - 1, top: COVER, bottom: COVER + STACK, width: 2, backgroundColor: 'rgba(0,0,0,0.18)' }} />
    </View>
  );

  // Kept as a texture: the writing happens on the sheet above it.
  return (
    <View>
      <Raster>{spread}</Raster>
      {/* The stamp's own place, under the book: it never covers the page just written. */}
      <Animated.View pointerEvents="none" style={[{ overflow: 'hidden', justifyContent: 'center' }, slotStyle]}>
        {stamped ? <ReturnStamp until={formatDisplayDate(resurfaceDate(today))} /> : null}
      </Animated.View>
    </View>
  );
}
