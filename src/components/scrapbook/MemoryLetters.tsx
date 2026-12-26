// Home's letters as in the Play Store release: the envelope opens in place (flap, then the page slides up out of it on a
// quick spring) and a tap on the page opens the memory. A multi-step reader that carried the letter onto its own page
// was tried and removed (2026-12-12): it felt slow next to this.
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { DECK_VISIBLE, DeckCard, FANNED, useDeck } from '../Deck';
import { holdPager } from '../pagerPosition';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Rect } from 'react-native-svg';
import type { Entry } from '../../data';
import type { ReceivedLetter } from '../../data/sharingRepository';
import { sameDayNames } from '../../lib/sameDay';
import { formatDisplayDate, parseLocalDate, yearsAgoLabel, yearsBetween } from '../../lib/dates';
import { flapHaptic } from '../../lib/haptics';
import { seededRng } from '../../lib/seeded';
import { mixHex, useTheme, withAlpha } from '../../theme';
import { useEnvelopeFit, useLinesHeight } from '../../hooks/useFit';
import { useProfile } from '../../hooks/useData';
import { DropIn } from './DropIn';
import { ENVELOPE_RATIO, EnvelopeAddress, EnvelopeFlap, EnvelopeFoil, EnvelopePost, FLAP_RATIO, INSIDE_SHADE, LETTER_RATIO } from './Envelope';
import { WaxSeal } from './WaxSeal';
import { ScrapObject } from './ScrapObject';
import { deg } from './shared';
import { Raster } from './Raster';

interface Props {
  /** Matches for today, most recent year first. */
  entries: Entry[];
  today: string;
  paired?: ReadonlyMap<string, readonly ReceivedLetter[]>;
  onOpen: (id: string) => void;
}

/** Envelope width as a share of the content width (one letter, or the top of a deck of several). */
const WIDTH_SINGLE = 0.82;
const WIDTH_MANY = 0.8;
/** How far the letter rises out of the envelope, as a share of the envelope height. */
const RISE_RATIO = 0.62;
/** …or as far as the section's heading and the gap over it reach, whichever is less: it covers the heading, never the greeting. */
function useRise(height: number): number {
  const { spacing, typography } = useTheme();
  const over = useLinesHeight(typography.small) + spacing.md + spacing.xxl - spacing.sm;
  return Math.min(height * RISE_RATIO, over / (1 - PERCH_SHOWN));
}
/**
 * The room the letter rises into overlaps the page above it (the section heading), so Home doesn't keep a big empty gap
 * over a sealed envelope; only this much shows between the heading and the envelope.
 */
const PERCH_SHOWN = 0.12;
const SHADE = '#000000';
/** How far the year's color is deepened into wax and stamp ink. */
const WAX_DEPTH = 0.35;
/** How long after a tap the envelope stays live (the flap and letter spring), before it is cached again. */
const SETTLE_MS = 900;

/**
 * "On this day" as letters from your past self: one cream envelope per earlier year, sealed with wax pressed with
 * the diary's stamp, a postage stamp with the year and today's postmark. Tap an envelope and its flap opens and
 * the page slides out; tap the page to read it in full.
 * Several years make a deck: swipe the top letter away and it tucks itself in at the back, or tap a
 * year's stamp underneath to bring that letter to the top.
 */
export function MemoryLetters({ entries, today, paired, onOpen }: Props) {
  const { spacing } = useTheme();
  const { width: screenW } = useWindowDimensions();
  const contentW = screenW - spacing.gutter * 2;
  if (entries.length === 1 && entries[0]) {
    return (
      <View style={styles.center}>
        <DropIn index={0}>
          <Letter entry={entries[0]} today={today} width={contentW * WIDTH_SINGLE} onOpen={onOpen} first />
        </DropIn>
        <SharedDayNote letters={paired?.get(entries[0].localDate)} />
      </View>
    );
  }
  // Remount the deck when the set of letters changes (a new day), so it starts in order again.
  return <LetterDeck key={entries.map((e) => e.id).join()} entries={entries} today={today} paired={paired} onOpen={onOpen} width={contentW * WIDTH_MANY} />;
}

function SharedDayNote({ letters }: { letters?: readonly ReceivedLetter[] }) {
  const { colors, spacing, typography } = useTheme();
  const names = letters ? sameDayNames(letters) : '';
  return names ? <Text style={[typography.caption, { color: colors.onDeskMuted, marginTop: spacing.xs, alignSelf: 'stretch', textAlign: 'center' }]}>
    …and {names} wrote that day too.
  </Text> : null;
}

function LetterDeck({ entries, today, paired, onOpen, width }: Props & { width: number }) {
  const theme = useTheme();
  const { colors, spacing, typography, sizes } = theme;
  const { order, exit, dragX, pan, next, bring } = useDeck(entries.map((e) => e.id), width);
  // The arrows are as tall as a button's words need, so they grow with the text.
  const arrow = useLinesHeight(typography.caption) * 1.5;
  const frontEntry = entries.find((e) => e.id === order[0]) ?? entries[0];
  const height = width * ENVELOPE_RATIO;
  const rise = useRise(height);

  return (
    <View style={{ alignItems: 'center', gap: spacing.md }}>
      <View style={{ width, height: rise + height + FANNED.stepY * width * (DECK_VISIBLE - 1), marginTop: -rise * (1 - PERCH_SHOWN) }}>
        {/* The space above is where the open letter rises; the count is in the section's corner ("4 letters"). */}
        <GestureDetector gesture={pan}>
          {/* While a finger is on the deck the pages hold still: the swipe moves the letter, not the whole page. */}
          <View style={StyleSheet.absoluteFill} onTouchStart={() => holdPager(true)} onTouchEnd={() => holdPager(false)} onTouchCancel={() => holdPager(false)}>
            {entries.map((entry) => {
              return (
                <DeckCard key={entry.id} width={width} pos={order.indexOf(entry.id)} count={entries.length} dragX={dragX} exit={exit?.key === entry.id ? exit : null} lie={FANNED}>
                  <Letter entry={entry} today={today} width={width} onOpen={onOpen} first={false} perch={false} label={false} closeKey={order.join()} />
                </DeckCard>
              );
            })}
          </View>
        </GestureDetector>
      </View>

      {/* Full width + centred: a shrink-wrapped Caveat label gets under-measured on Android. */}
      {frontEntry ? (
        <Text style={[typography.headline, { color: colors.giltBright, textAlign: 'center', alignSelf: 'stretch' }]}>
          {yearsAgoLabel(yearsBetween(frontEntry.localDate, today))}
        </Text>
      ) : null}
      {frontEntry ? <SharedDayNote letters={paired?.get(frontEntry.localDate)} /> : null}
      {/* The top letter's year between two arrows: back brings the last letter up, forward sends this one to the back. */}
      {frontEntry ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.lg }}>
          <Pressable onPress={() => bring(order[order.length - 1] ?? '')} hitSlop={sizes.hitSlop} accessibilityRole="button" accessibilityLabel="The letter before"
            style={{ width: arrow, height: arrow, borderRadius: arrow, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(colors.gilt, 0.45) }}>
            <Ionicons name="chevron-back" size={sizes.iconSmall} color={colors.giltBright} />
          </Pressable>
          <View accessibilityLabel={`Letter from ${parseLocalDate(frontEntry.localDate).year}, 1 of ${entries.length}`} style={{ minWidth: arrow * 2, alignItems: 'center' }}>
            <Text style={[typography.cardTitle, { color: colors.giltBright, paddingRight: 0, fontVariant: ['lining-nums', 'tabular-nums'] }]}>{parseLocalDate(frontEntry.localDate).year}</Text>
          </View>
          <Pressable onPress={() => next()} hitSlop={sizes.hitSlop} accessibilityRole="button" accessibilityLabel="The next letter"
            style={{ width: arrow, height: arrow, borderRadius: arrow, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(colors.gilt, 0.45) }}>
            <Ionicons name="chevron-forward" size={sizes.iconSmall} color={colors.giltBright} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

interface LetterProps {
  samplePhoto?: number;
  entry: Entry;
  today: string;
  width: number;
  onOpen: (id: string) => void;
  /** The first letter's line says a letter came back; any others say "and one from". */
  first: boolean;
  /** Show the note above the sealed envelope (off in a deck, which has one note for all). */
  perch?: boolean;
  /** Show "One year ago today" underneath (off in a deck, which shows it once). */
  label?: boolean;
  /** Changing this tucks the letter back into its envelope. */
  closeKey?: string;
}

export function Letter({ samplePhoto, entry, today, width, onOpen, first, perch = true, label = true, closeKey }: LetterProps) {
  const theme = useTheme();
  const { colors, spacing, typography, motion } = theme;
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  // While the flap moves, the envelope is drawn live; once it is shut and still it becomes a texture.
  const [settling, setSettling] = useState(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (settleTimer.current) clearTimeout(settleTimer.current); }, []);
  const progress = useSharedValue(0);

  const year = parseLocalDate(entry.localDate).year;
  const { data: profile } = useProfile();
  const name = profile?.name?.trim() ?? '';
  const rng = seededRng(`letter-${entry.id}`);
  const tilt = rng.range(-1.5, 1.5);
  const stampTilt = rng.range(-6, 6);
  const postmarkTilt = rng.range(-18, 4);
  // Airmail envelopes were white paper.
  const paper = colors.paperWhite;
  const inside = mixHex(colors.paper, SHADE, INSIDE_SHADE);
  const fit = useEnvelopeFit(width);
  const { k, seal } = fit;
  const wax = mixHex(theme.year(year).primary, SHADE, WAX_DEPTH);

  const height = width * ENVELOPE_RATIO;
  const rise = useRise(height);
  const flapH = height * FLAP_RATIO;
  const letterW = width * LETTER_RATIO;

  // Tucked back in whenever the deck is shuffled.
  const [seenCloseKey, setSeenCloseKey] = useState(closeKey);
  if (closeKey !== seenCloseKey) {
    setSeenCloseKey(closeKey);
    setOpen(false);
  }

  useEffect(() => {
    const target = open ? 1 : 0;
    progress.set(reduceMotion ? withTiming(target, { duration: motion.imageFadeMs }) : withSpring(target, motion.fan));
  }, [open, progress, reduceMotion, motion.fan, motion.imageFadeMs]);

  // The flap flips up: the closed flap folds away in the first half, the open one unfolds behind the letter in the second.
  const closedFlap = useAnimatedStyle(() => ({ transform: [{ scaleY: Math.max(0, 1 - progress.get() * 2) }] }));
  const openFlap = useAnimatedStyle(() => ({ transform: [{ scaleY: Math.max(0, Math.min(1, progress.get() * 2 - 1)) }] }));
  const letterStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.get() * 4),
    transform: [{ translateY: (1 - Math.min(1, progress.get())) * rise }],
  }));
  const shadowStyle = useAnimatedStyle(() => ({ opacity: Math.max(0, 0.7 - Math.abs(progress.get() - 0.24) * 2) }));
  const closedOnly = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - progress.get() * 3) }));

  const finishPeel = (next: boolean) => {
    if (next !== open) flapHaptic(next);
    setOpen(next);
    setSettling(true);
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => setSettling(false), SETTLE_MS);
  };
  const toggle = () => finishPeel(!open);
  const peel = usePanGesture({
    enabled: !reduceMotion && !open,
    activeOffsetY: -5,
    failOffsetX: [-14, 14],
    onActivate: () => { scheduleOnRN(setSettling, true); },
    onUpdate: (event) => { progress.set(Math.max(0, Math.min(1, -event.translationY / rise))); },
    onDeactivate: (event) => {
      const next = !event.canceled && (progress.get() > 0.42 || event.velocityY < -500);
      progress.set(withSpring(next ? 1 : 0, motion.fan));
      scheduleOnRN(finishPeel, next);
    },
  });

  return (
    <View style={{ width, gap: spacing.md }}>
      {/* A sealed, still envelope is kept as a texture: its soft shadow is drawn once instead of every frame
          (the bunnies bob all the time, which would otherwise redraw it 60 times a second). */}
      <Raster enabled={!open && !settling}>
      <View style={{ width, height: rise + height, marginTop: perch ? -rise * (1 - PERCH_SHOWN) : 0, transform: [{ rotate: deg(tilt) }] }}>
        {/* Waiting on top of the sealed envelope. */}
        <Animated.View pointerEvents="none" style={[styles.perch, { height: rise, paddingHorizontal: spacing.md }, closedOnly]}>
        </Animated.View>

        <View style={{ position: 'absolute', top: rise, width, height }}>
          {/* Inside of the envelope. */}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: inside, borderRadius: fit.corner }]} />
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -flapH, width, height: flapH, transformOrigin: 'bottom' }, openFlap]}>
            <View style={{ transform: [{ scaleY: -1 }] }}><EnvelopeFlap width={width} /></View>
          </Animated.View>

          {/* The memory, sliding up out of the pocket. Clipped at the bottom so it stays tucked in. */}
          <View pointerEvents="box-none" style={{ position: 'absolute', top: -rise, left: 0, right: 0, height: rise + height - fit.corner, overflow: 'hidden' }}>
            <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[{ position: 'absolute', top: fit.tuck, left: (width - letterW) / 2 }, letterStyle]}>
              {samplePhoto ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Read the sample memory" onPress={() => onOpen(entry.id)}
                  style={{ width: letterW, backgroundColor: paper, padding: spacing.sm, gap: spacing.xs }}>
                  <Text numberOfLines={2} style={[typography.hand, { color: colors.inkBlue }]}>{entry.text}</Text>
                  <Image source={samplePhoto} style={{ width: '100%', height: rise * 0.65 }} contentFit="cover" />
                </Pressable>
              ) : <ScrapObject entry={entry} width={letterW} numberOfLines={4} onPress={() => onOpen(entry.id)} />}
            </Animated.View>
          </View>

          {/* Front of the envelope. */}
          <Pressable
            onPress={toggle}
            accessibilityRole="button"
            accessibilityLabel={open ? `Put the ${year} letter away` : `Open the letter from ${year}`}
            style={{ position: 'absolute', top: open ? height * 0.42 : 0, bottom: 0, left: 0, right: 0 }}
          />
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { top: height * 0.42, borderBottomLeftRadius: fit.corner, borderBottomRightRadius: fit.corner, overflow: 'hidden' }]}
          >
            <Svg width={width} height={height * 0.58}>
              <Rect x={0} y={0} width={width} height={height * 0.58} fill={paper} />
            </Svg>
            <EnvelopeAddress width={width} name={name} line={`to open on ${formatDisplayDate(today).replace(/,? \d{4}$/, '')}`} stamped />
            <EnvelopePost width={width} year={year} color={wax} day={formatDisplayDate(today).replace(/,? \d{4}$/, '')} stampTilt={stampTilt} postmarkTilt={postmarkTilt} />
          </View>
          {/* Upper part of the front, shown only while sealed. */}
          <Animated.View
            pointerEvents="none"
            style={[{ position: 'absolute', top: 0, left: 0, right: 0, height: height * 0.42 + 1, backgroundColor: paper, borderTopLeftRadius: fit.corner, borderTopRightRadius: fit.corner, overflow: 'hidden' }, closedOnly]}
          >
          </Animated.View>
          {/* The gold foil rule round the sealed front (put away with the flap while it's open). */}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, closedOnly]}><EnvelopeFoil width={width} /></Animated.View>

          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: '25%', right: '25%', top: flapH - 8 * k, height: 11 * k, borderRadius: 10 * k, backgroundImage: 'radial-gradient(closest-side, rgba(50,35,20,0.35), transparent)' }, shadowStyle]} />
          {/* The flap, tucked shut: a gold foil edge, and a wax seal in the year's colour pressed over its point. */}
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, width, height: flapH, transformOrigin: 'top' }, closedFlap]}>
            <EnvelopeFlap width={width} foil />
            <View style={{ position: 'absolute', left: (width - seal) / 2, top: flapH - seal * 0.72 }}><WaxSeal size={seal} color={wax} /></View>
          </Animated.View>

          {!open ? (
            <GestureDetector gesture={peel}>
              <Pressable onPress={toggle} accessible={false} style={{ position: 'absolute', left: width / 2 - seal, top: flapH - seal, width: seal * 2, height: seal * 1.6 }} />
            </GestureDetector>
          ) : null}
          {/* Paper shadow under the whole envelope. */}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: -1, borderRadius: fit.corner, boxShadow: theme.shadow(undefined, 1.2) }]} />
        </View>
      </View>
      </Raster>
      {/* Full width + centred: a shrink-wrapped Caveat label gets under-measured on Android. */}
      {label ? <Text style={[typography.headline, { color: colors.giltBright, textAlign: 'center', alignSelf: 'stretch' }]}>{yearsAgoLabel(yearsBetween(entry.localDate, today))}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  perch: { flexDirection: 'row', alignItems: 'flex-end' },
  stamps: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
});
