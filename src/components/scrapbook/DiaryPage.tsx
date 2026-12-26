import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { tapHaptic, toggleHaptic } from '../../lib/haptics';
import { formatVoiceMs } from '../../lib/voice';
import { mixHex, useTheme, withAlpha } from '../../theme';
import { CASSETTE_HEIGHT, CASSETTE_WIDTH } from '../../theme/cassetteFaces';
import { Cassette } from './Cassette';
import { TapePouch } from './TapePouch';
import { useLetterPageFit } from '../../hooks/useFit';
import { PAGE } from '../../theme/fit';
import { vintageFilm } from './shared';
import type { VoicePlayer } from './Waveform';
import { WritableText, type NoteEditor } from './WritableText';

interface Props {
  width: number;
  /** The person's words (handwritten in blue-black ink on the ruled lines). */
  text: string;
  /** A photo, tucked in with four photo corners. */
  uri?: string | null;
  /** The date at the top of the page ("The 20th of November, 2025"). */
  date: string;
  /** The same date, shorter, for when the page is too narrow for `date` ("21st Dec, 2024"). */
  shortDate?: string;
  /** A voice memory: a small cassette tucked into a paper pocket glued to the page. */
  voice?: { ms: number | null; title?: string | null; player?: VoicePlayer; compact?: boolean };
  numberOfLines?: number;
  lift?: number;
  /** A letter being read by itself: at least a whole ruled sheet, however few its words (a photo or a tape already fills one). */
  sheet?: boolean;
  /** Write on the page itself (the writing page). */
  editor?: NoteEditor;
  /**
   * What you wrote back to your past self when this came back, in sepia under the original ("a year on"). With
   * `replyEditor` it is a text box: you write the reply on the page itself.
   */
  reply?: { text: string; label: string } | null;
  replyEditor?: NoteEditor;
  /** While writing: a tap on the photo, to swap it or take it out. */
  onPhoto?: () => void;
}

/** The date face's average letter width, in ems (to tell whether the long date fits). */
const DATE_CHAR_EM = 0.46;
const PHOTO_RATIO = 0.75;
const CORNER = 13;
/** With a photo on the page the cassette is the smaller of the two, or the pair of them push the words out of sight. */
const BESIDE_PHOTO = 0.66;
/** Two more pages show under this one, a few points out. */
const PAGE_EDGE = 3;

/**
 * A memory as a page of the diary: aged cream paper bound on the left (a red margin line), the date at the top in
 * sepia print, a photo held by photo corners, a voice memory as a cassette in a paper pocket, and the person's own
 * words handwritten in blue-black ink on ruled lines. No tape, stickers or tilt: it's a page, not a scrap.
 */
export const DiaryPage = memo(function DiaryPage({ width, text, uri, date, shortDate, voice, numberOfLines, lift = 1, sheet = false, editor, reply, replyEditor, onPhoto }: Props) {
  const theme = useTheme();
  const { colors, typography } = theme;
  const { k, hand: handSize, line: lineH, date: dateSize, dateLine, sheetLines } = useLetterPageFit(width);
  const [wordsH, setWordsH] = useState(0);
  const onWords = (e: LayoutChangeEvent) => setWordsH(e.nativeEvent.layout.height);
  const inner = width - (PAGE.left + PAGE.right) * k;
  // The long date at this size would run past the page (a small page in a pile): write the short one instead.
  const dateText = shortDate && date.length * dateSize * DATE_CHAR_EM > inner ? shortDate : date;
  const hasWords = text.trim().length > 0 || editor !== undefined;
  const ruled = Math.max(1, Math.floor(wordsH / lineH));
  const shape = { borderTopLeftRadius: 2, borderBottomLeftRadius: 2, borderTopRightRadius: 7 * k, borderBottomRightRadius: 7 * k };

  return (
    <View style={{ width }}>
      {/* The pages underneath, a few points out. */}
      <View style={[StyleSheet.absoluteFill, shape, { backgroundColor: colors.paper, opacity: 0.55, transform: [{ translateX: PAGE_EDGE }, { translateY: PAGE_EDGE }] }]} />
      <View
        style={[
          shape,
          {
            backgroundColor: colors.paper,
            paddingLeft: PAGE.left * k,
            paddingRight: PAGE.right * k,
            paddingTop: PAGE.top * k,
            paddingBottom: PAGE.bottom * k,
            gap: PAGE.gap * k,
            boxShadow: theme.shadow(undefined, lift),
            // Light falls across the page: two corners a touch in shade. Plain shade, never an ink: the title ink there tinted the paper.
            backgroundImage: 'radial-gradient(circle at 100% 0%, rgba(0,0,0,0.07) 0%, rgba(0,0,0,0) 45%), radial-gradient(circle at 0% 100%, rgba(0,0,0,0.055) 0%, rgba(0,0,0,0) 40%)',
          },
        ]}
      >
        <View style={{ position: 'absolute', left: PAGE.marginAt * k, top: 0, bottom: 0, width: StyleSheet.hairlineWidth * 2, backgroundColor: colors.marginLine }} />
        {/* Shrinks to fit a small page rather than losing its year to "…" (full width: Android under-measures). */}
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55} style={[typography.caption, { color: colors.sepia, fontSize: dateSize, lineHeight: dateLine, alignSelf: 'stretch', paddingRight: 2 * k }]}>
          {dateText}
        </Text>

        {uri ? (onPhoto ? (
          <Pressable onPress={() => { tapHaptic(); onPhoto(); }} accessibilityRole="button" accessibilityLabel="Your photo" accessibilityHint="Swap it or take it out">
            <TuckedPhoto uri={uri} width={inner} k={k} />
          </Pressable>
        ) : <TuckedPhoto uri={uri} width={inner} k={k} />) : null}
        {voice?.compact ? <TapeLine k={k} ms={voice.ms} player={voice.player} />
          : voice ? <TapePocket width={uri ? inner * BESIDE_PHOTO : inner} k={k} ms={voice.ms} title={voice.title} player={voice.player} /> : null}

        {hasWords ? (
          <View onLayout={onWords} style={sheet && !uri && !voice ? { minHeight: sheetLines * lineH } : null}>
            {/* Ruled lines under the handwriting, one per line of it. */}
            {wordsH > 0
              ? Array.from({ length: ruled }, (_, i) => (
                  <View key={i} pointerEvents="none" style={{ position: 'absolute', left: -PAGE.left * k * 0.35, right: 0, top: (i + 1) * lineH - 2, height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.ruleLine }} />
                ))
              : null}
            <WritableText
              sized
              text={text}
              editor={editor}
              minHeight={(editor?.minLines ?? 0) * lineH}
              numberOfLines={numberOfLines}
              style={[typography.hand, { color: colors.inkBlue, fontSize: handSize, lineHeight: lineH }]}
            />
          </View>
        ) : null}

        {reply || replyEditor ? (
          // The reply: a little further in, a sepia rule beside it, headed with how long after it was written.
          <View style={{ marginTop: 6 * k, paddingLeft: 12 * k, borderLeftWidth: 1, borderLeftColor: colors.marginLine, gap: 2 * k }}>
            <Text allowFontScaling={false} style={[typography.caption, { color: colors.sepia, fontSize: dateSize * 0.9, lineHeight: dateSize * 1.2 }]}>
              {reply?.label ?? 'a year on'}:
            </Text>
            <WritableText
              sized
              text={reply?.text ?? ''}
              editor={replyEditor}
              numberOfLines={numberOfLines}
              style={[typography.hand, { color: colors.sepia, fontSize: handSize, lineHeight: lineH }]}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
});

/** A photo slipped into four dark paper photo corners, printed like an old photograph. */
function TuckedPhoto({ uri, width, k }: { uri: string; width: number; k: number }) {
  const theme = useTheme();
  const { colors } = theme;
  const h = width * PHOTO_RATIO;
  const c = CORNER * k;
  // Paper corners in the page's own shade: black ones were the darkest thing on the page, over the words and the photo.
  const corner = mixHex(colors.paper, colors.ink, 0.42);
  return (
    <View style={{ width, height: h, padding: 4 * k, backgroundColor: colors.paperWhite, boxShadow: '0px 1px 3px rgba(0,0,0,0.25)' }}>
      <View style={[{ flex: 1 }, vintageFilm(theme)]}>
        <Image source={{ uri }} style={{ flex: 1 }} contentFit="cover" transition={theme.motion.imageFadeMs} cachePolicy="memory-disk" />
      </View>
      {/* Four photo corners: a dark triangle over each corner of the print. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: -2, top: -2, width: 0, height: 0, borderTopWidth: c, borderRightWidth: c, borderTopColor: corner, borderRightColor: 'transparent' }} />
      <View pointerEvents="none" style={{ position: 'absolute', right: -2, top: -2, width: 0, height: 0, borderTopWidth: c, borderLeftWidth: c, borderTopColor: corner, borderLeftColor: 'transparent' }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: -2, bottom: -2, width: 0, height: 0, borderBottomWidth: c, borderRightWidth: c, borderBottomColor: corner, borderRightColor: 'transparent' }} />
      <View pointerEvents="none" style={{ position: 'absolute', right: -2, bottom: -2, width: 0, height: 0, borderBottomWidth: c, borderLeftWidth: c, borderBottomColor: corner, borderLeftColor: 'transparent' }} />
    </View>
  );
}

/**
 * A cassette in the stitched leather pouch (`TapePouch`, the same as Home's): the same `Cassette` as everywhere else (the person's chosen
 * style, its label, reels that turn while it plays; it used to be a hand-drawn dark tape of its own). Tap it to listen.
 */
function TapePocket({ width, k, ms, title, player }: { width: number; k: number; ms: number | null; title?: string | null; player?: VoicePlayer }) {
  const { colors, typography } = useTheme();
  const playing = player?.playing ?? false;
  const tapeW = width * 0.78;
  const tapeH = tapeW * CASSETTE_HEIGHT / CASSETTE_WIDTH;

  const tape = (
    <View style={{ alignItems: 'center', alignSelf: 'center', gap: 4 * k }}>
      <TapePouch width={width * 0.9} cassetteHeight={tapeH}>
        <View style={{ transform: [{ rotate: '-2deg' }] }}>
          <Cassette width={tapeW} title={title?.trim() || 'a voice note'} detail={formatVoiceMs(ms)} spinning={playing} />
        </View>
      </TapePouch>
      {/* Only where it can be played; in the diary and the timeline the cassette is enough (the user's call). */}
      {player ? (
        <Text style={[typography.handSmall, { color: colors.inkMuted, fontSize: 14 * Math.max(0.85, k), lineHeight: 18 * Math.max(0.85, k) }]}>
          {playing ? 'playing…' : 'tap the tape to listen'}
        </Text>
      ) : null}
    </View>
  );

  if (!player) return tape;
  return (
    <Pressable
      onPress={() => {
        toggleHaptic(!playing);
        player.toggle();
      }}
      accessibilityRole="button"
      accessibilityLabel={playing ? 'Pause the voice note' : 'Play the voice note'}
    >
      {tape}
    </Pressable>
  );
}

/**
 * The voice note folded down to one line while you type (the cassette would push the words out of sight): play, "Voice
 * note · 0:08". Tap it to listen; the cassette comes back when the keyboard goes.
 */
function TapeLine({ k, ms, player }: { k: number; ms: number | null; player?: VoicePlayer }) {
  const { colors, typography, spacing } = useTheme();
  const playing = player?.playing ?? false;
  const size = 15 * Math.max(0.85, k);
  return (
    <Pressable
      disabled={!player}
      onPress={() => {
        toggleHaptic(!playing);
        player?.toggle();
      }}
      accessibilityRole="button"
      accessibilityLabel={playing ? 'Pause the voice note' : 'Play the voice note'}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: 8, backgroundColor: withAlpha(colors.ink, 0.08) }}
    >
      <Ionicons name={playing ? 'pause-circle-outline' : 'play-circle-outline'} size={size * 1.4} color={colors.ink} />
      <Text numberOfLines={1} style={[typography.print, { flex: 1, color: colors.ink, fontSize: size, lineHeight: size * 1.35 }]}>
        {`Voice note · ${formatVoiceMs(ms)} `}
      </Text>
    </Pressable>
  );
}
