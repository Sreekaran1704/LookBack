import { useEntryDraft } from '../hooks/useEntryDraft';
import { liveDraft } from '../lib/entryDraft';
import { Image } from 'expo-image';
import { useState, type ComponentRef, type Ref } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { resolvePhotoUri, type Entry } from '../data';
import { formatDiaryDateShort, formatDisplayDate } from '../lib/dates';
import { tapHaptic } from '../lib/haptics';
import { OPENING } from '../lib/letterWords';
import { formatVoiceMs } from '../lib/voice';
import { bookCorners } from '../theme/volume';
import { useTheme, withAlpha } from '../theme';
import { useDiaryWords } from './letterFlight';
import { useDiaryFit } from '../hooks/useFit';
import { linesThatFit } from '../theme/fit';
import Animated from 'react-native-reanimated';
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
  /** The writing page, lifted off this diary: to write, or straight to adding a photo or a voice note. */
  onWrite: (mode?: 'photo' | 'voice') => void;
  /** The right page, so the letter can lift off it and settle back onto it. */
  pageRef: Ref<ComponentRef<typeof View>>;
}

/** The polaroid on the left page and the tape pouch. */
const POLAROID_RATIO = 0.8;
const POUCH_RATIO = 0.84;
const TAPE_STRIP = 'rgba(245, 238, 220, 0.75)';
/** The leaves seen at the foot, the lowest drawn first, and the line where one lies on the next. */
const LEAVES = [3, 2, 1];
const LEAF_EDGE = 'rgba(0,0,0,0.22)';
/** The right page curving down into the gutter: a shade along its bound edge, light across its middle. */
export const RIGHT_PAGE_SHADE = 'linear-gradient(90deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.05) 18%, rgba(255,255,255,0.25) 55%, rgba(0,0,0,0.03) 100%)';

/**
 * "Today" on Home: the diary lying open at today's page. The right page starts "Dear me, you'll forget today…" on its ruled lines; tap it
 * and that page lifts off into the writing page (`/entry`), the same one the bar's Write and Edit open. The left page
 * holds a photo as a taped polaroid or a voice note as a cassette in its pouch, or just "+ a photo" and "+ your voice".
 */
export function TodaySpread({ entry, today, width, onOpen, onWrite, pageRef }: Props) {
  const theme = useTheme();
  const { colors, typography, spacing } = theme;
  const fit = useDiaryFit(width);
  const { height: h, pageW, pageH, cover, stack, gap } = fit;
  const corners = bookCorners(width / 2);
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
        borderTopLeftRadius: side === 'left' ? corners.leaf : 1,
        borderBottomLeftRadius: side === 'left' ? corners.leaf : 1,
        borderTopRightRadius: side === 'right' ? corners.leaf : 1,
        borderBottomRightRadius: side === 'right' ? corners.leaf : 1,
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
      <View style={{ width: polaroidW, padding: polaroidW * 0.06, paddingBottom: polaroidW * 0.2, backgroundColor: colors.paperWhite, transform: [{ rotate: '-3deg' }], boxShadow: '0px 3px 6px rgba(0,0,0,0.3)' }}>
        <Texture kind="paper" opacity={0.4} />
        <View style={[{ width: '100%', aspectRatio: 1 }, vintageFilm(theme)]}>
          <Image source={{ uri }} style={{ flex: 1 }} contentFit="cover" transition={theme.motion.imageFadeMs} cachePolicy="memory-disk" />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: 'linear-gradient(126deg, rgba(255,255,255,0.20), transparent 45%, rgba(23,14,9,0.06))' }]} />
        </View>
        {/* A strip of tape holding it to the page. */}
        <View style={{ position: 'absolute', top: -polaroidW * 0.08, left: polaroidW * 0.3, width: polaroidW * 0.4, height: polaroidW * 0.16, backgroundColor: TAPE_STRIP, transform: [{ rotate: '4deg' }], borderLeftWidth: 1, borderRightWidth: 1, borderColor: 'rgba(0,0,0,0.05)' }} />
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

  // Drawn inside the page's padding, like the words, while `firstRule` is counted from the page's own edge.
  const ruled = (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: linesThatFit(pageH - fit.firstRule - spacing.md, gap) }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: fit.firstRule - spacing.md + gap * i, height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.ruleLine }} />
      ))}
    </View>
  );

  // The tape sits above the words when the photo has the left page.
  const pouchH = pouchW * 0.88 * CASSETTE_HEIGHT / CASSETTE_WIDTH + spacing.sm;
  const maxLines = uri && hasVoice ? Math.max(1, fit.lines - Math.ceil(pouchH / gap)) : fit.lines;
  const handStyle = [typography.hand, { color: colors.inkBlue, fontSize: fit.hand, lineHeight: gap, marginTop: spacing.xs }];
  const [overflows, setOverflows] = useState(false);

  const startWriting = () => {
    tapHaptic();
    onWrite();
  };

  const link = (label: string, onPress: () => void, a11y: string) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} hitSlop={8}>
      <Text allowFontScaling={false} style={[typography.label, { color: colors.sepia, fontSize: fit.foot, lineHeight: gap, paddingRight: 0 }]}>{label} </Text>
    </Pressable>
  );

  const wordsStyle = useDiaryWords();
  const rightPage = (
    <View style={{ flex: 1 }}>
      {ruled}
      <Animated.View style={[{ flex: 1 }, wordsStyle]}>
      <Text allowFontScaling={false} numberOfLines={1} style={[typography.caption, { color: colors.inkMuted, fontSize: fit.date, lineHeight: fit.dateLine }]}>
        {formatDiaryDateShort(today)}
      </Text>
        <Pressable onPress={startWriting} accessibilityRole="button" accessibilityLabel={words ? "Add more to today's letter" : "Write today's letter"} style={{ flex: 1 }}>
          {words ? (
            <View>
              <Text allowFontScaling={false} numberOfLines={maxLines} style={[handStyle]}>{words}</Text>
              {/* The same words unclipped and unseen, to tell whether they run past the page. */}
              <Text allowFontScaling={false} style={[handStyle, { position: 'absolute', left: 0, right: 0, opacity: 0 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                onTextLayout={(e) => { const more = e.nativeEvent.lines.length > maxLines; if (more !== overflows) setOverflows(more); }}>
                {words}
              </Text>
            </View>
          ) : (
            <>
              <Text allowFontScaling={false} style={[typography.hand, { color: colors.inkBlue, fontSize: fit.hello, lineHeight: gap, marginTop: spacing.xs }]}>{`${OPENING.hello} `}</Text>
              <Text allowFontScaling={false} style={[typography.hand, { color: withAlpha(colors.ink, 0.8), fontSize: fit.hand, lineHeight: gap }]}>{`${OPENING.line} `}</Text>
            </>
          )}
          {uri ? pouch : null}
          <View style={{ flex: 1 }} />
          {words ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: spacing.xs }}>
            {/* More words than the page shows: they carry on over the leaf (tap to read and add). */}
            <View style={{ flex: 1 }}>
              {overflows ? (
                <Text allowFontScaling={false} style={[typography.printItalic, { fontSize: fit.foot, lineHeight: fit.footLine, color: colors.sepia, paddingRight: 0 }]}>{'continues ↷ '}</Text>
              ) : null}
            </View>
            <Text allowFontScaling={false} style={[typography.printItalic, { fontSize: fit.foot, lineHeight: fit.footLine, color: colors.sepia, paddingRight: 0 }]}>add more </Text>
            </View>
          ) : null}
        </Pressable>
      </Animated.View>
    </View>
  );

  // The left page: the photo or the tape, or a way to add them. The date is above and on the right page already.
  const leftPage =
    uri || hasVoice ? (
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel="Open today's letter" style={{ flex: 1 }}>
        {polaroid}
        {uri ? null : pouch}
      </Pressable>
    ) : (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
        {link('+ a photo', () => onWrite('photo'), 'Add a photo to today')}
        {link('+ your voice', () => onWrite('voice'), 'Record a voice note for today')}
      </View>
    );

  const spread = (
    <View style={{ width, height: h, padding: cover, paddingBottom: cover + stack }}>
      {/* The cover, showing around the pages, and the page stack under them. */}
      <View style={[StyleSheet.absoluteFill, { borderRadius: corners.board, backgroundColor: theme.diary.cover, boxShadow: theme.shadow(undefined, 1.4), borderWidth: 1, borderColor: 'rgba(0,0,0,0.25)' }]} />
      {/* The leaves under the open ones: the very same sheet, each a little lower, so their corners run along with the pages'. The lowest first. */}
      {LEAVES.map((n) => (
        <View key={n} style={{ position: 'absolute', left: cover, width: pageW * 2, top: cover + (stack * n) / LEAVES.length, height: pageH, borderRadius: corners.leaf, backgroundColor: colors.paper, backgroundImage: `linear-gradient(${withAlpha('#000000', 0.05 + 0.05 * n)}, ${withAlpha('#000000', 0.05 + 0.05 * n)})`, borderBottomWidth: StyleSheet.hairlineWidth * 2, borderColor: LEAF_EDGE }} />
      ))}
      <View style={{ flexDirection: 'row' }}>
        {page('left', leftPage)}
        {page('right', rightPage)}
      </View>
      {/* The gutter where the pages meet. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: width / 2 - 1, top: cover, bottom: cover, width: 2, backgroundColor: 'rgba(0,0,0,0.18)' }} />
    </View>
  );

  // Kept as a texture: the writing happens on the page that lifts off it.
  return <Raster>{spread}</Raster>;
}
