import { diaryTarget } from '../keepsakeTargets';
import type { MonthlyKeepsake } from '../../lib/memoryKeepsakes';
import { Image } from 'expo-image';
import { memo, useRef, type ComponentRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { tapHaptic } from '../../lib/haptics';
import { seededRng } from '../../lib/seeded';
import { useTheme } from '../../theme';
import { mixHex, withAlpha } from '../../theme/yearColors';
import { diaryAgeLabel, type DiaryFrame } from './AlbumStack';
import { Raster } from './Raster';
import { useSvgId } from './shared';
import { ENAMELS, GOLD_LIGHT as BRACELET_GOLD } from '../../theme/keepsake';

interface Props {
  bookmark?: string;
  diaryCharms?: readonly MonthlyKeepsake[];
  year: number;
  count: number;
  /** Whole years since this diary's year (0 = this year's). Older spines look more worn. */
  age: number;
  /** Tallest a spine gets; each book is a little shorter or taller than the next (seeded by year). */
  maxHeight: number;
  /** Tapped: gets where the spine is on screen, so the book can be pulled out from exactly there. */
  onPress?: (frame: DiaryFrame) => void;
  /** Hidden while the book is off the shelf (a gap is left where it stood). */
  hidden?: boolean;
  /** How full the volume is (0–1): this year's fills up as the year goes on, past ones are full. */
  fill?: number;
  /** The months whose charm bracelet was finished: each hangs round the spine, its charm dangling at the side. */
  bracelets?: readonly number[];
}

/** At most this many bracelets show round a spine (more are counted in its label). */
const SPINE_BRACELETS = 4;

const LIGHT = '#FFFFFF';
const DARK = '#000000';
/** Gold leaf on the spine: the same bright gilt by day and night, since the spine itself is always dark leather. */
const SPINE_GILT = '#D4B26A';
/** The room above the spine for things poking out of the top. */
const STICK = 14;
/** What pokes out of a full volume: a page, a photo, a tape, a letter. */
const SLIP_PAPER = '#F1E8D4';
const SLIP_PHOTO = '#FBFAF6';
const SLIP_ENVELOPE = '#F6F4EE';
/** The dark seat a month's diary keepsake sits in on the spine. */
const CHARM_SEAT = '#523920';
const MAX_WEAR_AGE = 6;
const FADE_PER_YEAR = 0.07;

/** Spine width and height for a year's book (seeded, so each book keeps its size). */
export function spineSize(year: number, maxHeight: number): { width: number; height: number } {
  const rng = seededRng(`spine-${year}`);
  return { width: Math.round(rng.range(52, 62)), height: Math.round(maxHeight * rng.range(0.84, 1)) };
}

/** How deep the year's color goes into the leather: a stain, not a paint. */
const LEATHER_DEPTH = 0.62;

/**
 * A year's volume standing on the shelf, spine out: leather in a deep shade of the year's color, rounded (lit down
 * the middle, shaded at the edges), raised bands tooled in gilt, the year in gilt reading up the spine,
 * and the number of pages at the foot. This year's volume has its ribbon hanging out of the top. As a volume fills it
 * gets lived in: pages, photos, tapes and letters poke out of the top, its edge tears and is mended with tape, and pale
 * pen doodles appear. Older volumes are rubbed paler and scuffed.
 */
export const BookSpine = memo(function BookSpine({ year, count, age, maxHeight, bookmark, onPress, hidden = false, fill = 1, bracelets = [], diaryCharms = [] }: Props) {
  const theme = useTheme();
  const { colors, typography, motion } = theme;
  const palette = theme.year(year);
  const roundId = useSvgId('round');
  const ref = useRef<ComponentRef<typeof View>>(null);
  const { width: w, height: h } = spineSize(year, maxHeight);
  const wear = Math.min(Math.max(age, 0), MAX_WEAR_AGE);
  const rng = seededRng(`spine-wear-${year}`);
  const scuffs = Array.from({ length: wear >= 2 ? wear + 1 : 0 }, () => ({
    x: rng.range(6, w - 10),
    y: rng.range(10, h - 12),
    len: rng.range(4, 10),
  }));
  const leather = mixHex(palette.primary, DARK, LEATHER_DEPTH);
  const gilt = SPINE_GILT;
  // A volume gets lived in as it fills: things poking out of the top, a torn edge mended with tape, doodles in pen.
  const full = Math.max(0, Math.min(1, fill));
  const life = seededRng(`spine-life-${year}`);
  const slips = Array.from({ length: Math.round(full * 4) }, (_, i) => ({
    kind: (['paper', 'photo', 'paper', 'envelope'] as const)[(i + Math.floor(life.range(0, 4))) % 4] ?? 'paper',
    x: life.range(2, w - 22),
    lift: life.range(4, STICK - 1),
    tilt: life.range(-14, 14),
  }));

  // Pressing tips the book forward a touch, as if a finger hooked its top.
  const pressed = useSharedValue(0);
  const tipStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -pressed.get() * 6 }, { rotate: `${-pressed.get() * 3}deg` }],
  }));

  // Raised bands across the spine (the cords of the binding), each tooled with two gilt lines.
  const bands = [h * 0.08, h * 0.2, h * 0.8, h * 0.92];
  const titleTop = h * 0.26;
  const titleH = h * 0.48;

  return (
    <Pressable
      onPressIn={() => pressed.set(withSpring(1, motion.press))}
      onPressOut={() => pressed.set(withSpring(0, motion.press))}
      onPress={() => {
        tapHaptic();
        ref.current?.measureInWindow((x: number, y: number, mw: number, mh: number) => onPress?.({ x, y, width: mw, height: mh }));
      }}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`${year} volume, ${diaryAgeLabel(age)}, ${count} ${count === 1 ? 'page' : 'pages'}${bracelets.length ? `, ${bracelets.length} finished ${bracelets.length === 1 ? 'bracelet' : 'bracelets'}` : ''}`}
      hitSlop={{ top: 8, bottom: 8 }}
      style={{ opacity: hidden ? 0 : 1 }}
    >
      <Animated.View ref={ref} collapsable={false} style={[{ width: w, height: h, transformOrigin: 'bottom' }, tipStyle]}>
        <Raster>
          <View style={{ width: w, height: h }}>
            {/* Pages, photos, tapes and letters poking out of the top as the volume fills. */}
            {(bookmark ? slips.filter((sl) => sl.kind !== 'photo' && sl.x < w * 0.42).slice(0, 1) : slips).map((sl, i) => (
              <View
                key={i}
                style={{
                  position: 'absolute',
                  left: sl.x,
                  top: STICK - sl.lift,
                  width: sl.kind === 'photo' ? 16 : 20,
                  height: 18,
                  backgroundColor: sl.kind === 'paper' ? SLIP_PAPER : sl.kind === 'photo' ? SLIP_PHOTO : SLIP_ENVELOPE,
                  borderRadius: 1,
                  transform: [{ rotate: `${sl.tilt}deg` }],
                  boxShadow: '0px 1px 2px rgba(0,0,0,0.3)',
                  overflow: 'hidden',
                }}
              >
                {sl.kind === 'photo' ? <View style={{ margin: 2, height: 9, backgroundColor: palette.primary, opacity: 0.8 }} /> : null}
                {sl.kind === 'envelope' ? <View style={{ alignSelf: 'center', marginTop: 4, width: 6, height: 6, borderRadius: 3, backgroundColor: palette.primary }} /> : null}
                {sl.kind === 'paper' ? <View style={{ marginTop: 5, marginHorizontal: 3, height: 1, backgroundColor: 'rgba(0,0,0,0.2)' }} /> : null}
              </View>
            ))}
            {bookmark ? (
              <View style={{ position: 'absolute', left: w - 34, top: 1, transform: [{ rotate: '5deg' }] }}>
                <PhotoBookmark uri={bookmark} />
              </View>
            ) : null}
            {/* This year's ribbon, hanging out of the top. */}
            {age <= 0 && !bookmark ? <View style={{ position: 'absolute', left: w * 0.62, top: STICK - 10, width: 7, height: 18, backgroundColor: colors.wax, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} /> : null}
            <View style={{ position: 'absolute', top: STICK, width: w, height: h - STICK, borderRadius: 4, backgroundColor: leather, borderWidth: 1, borderColor: withAlpha(DARK, 0.6), overflow: 'hidden' }}>
              <Svg width={w} height={h} style={{ position: 'absolute', left: -1, top: -1 }}>
                <Defs>
                  {/* A rounded spine: light down the middle, falling off to shade at both edges. */}
                  <LinearGradient id={roundId} x1="0" y1="0" x2="1" y2="0">
                    <Stop offset="0" stopColor={DARK} stopOpacity={0.45} />
                    <Stop offset="0.32" stopColor={LIGHT} stopOpacity={0.14} />
                    <Stop offset="0.52" stopColor={LIGHT} stopOpacity={0.04} />
                    <Stop offset="1" stopColor={DARK} stopOpacity={0.5} />
                  </LinearGradient>
                </Defs>
                {/* Rubbed paler with age, and scuffed. */}
                <Rect x={0} y={0} width={w} height={h} fill={LIGHT} opacity={wear * FADE_PER_YEAR * 0.5} />
                {scuffs.map((sc, i) => (
                  <Path key={i} d={`M ${sc.x} ${sc.y} l ${sc.len} ${sc.len * 0.3}`} stroke={LIGHT} strokeWidth={1} opacity={0.25} strokeLinecap="round" />
                ))}
                {bands.map((y) => (
                  <Rect key={y} x={0} y={y - 3.5} width={w} height={7} rx={2} fill={withAlpha(LIGHT, 0.08)} stroke={withAlpha(DARK, 0.35)} strokeWidth={0.8} />
                ))}
                {bands.map((y) => (
                  <Rect key={`g${y}`} x={0} y={y - 4.5} width={w} height={1} fill={gilt} opacity={0.85} />
                ))}
                {bands.map((y) => (
                  <Rect key={`h${y}`} x={0} y={y + 3.5} width={w} height={1} fill={gilt} opacity={0.85} />
                ))}
                <Rect x={0} y={0} width={w} height={h} fill={`url(#${roundId})`} />
              </Svg>

              {/* The year in gilt, reading up the spine. */}
              <View style={{ position: 'absolute', top: titleTop, left: 0, width: w, height: titleH, alignItems: 'center', justifyContent: 'center' }}>
                {/* A darker leather label set into the spine, edged in gilt. */}
                <View style={{ position: 'absolute', left: 7, right: 7, top: 2, bottom: 2, borderRadius: 2, backgroundColor: withAlpha(DARK, 0.28), borderWidth: 0.8, borderColor: withAlpha(gilt, 0.85),
                  boxShadow: `inset 0px 1px 2px ${withAlpha(DARK, 0.5)}` }}>
                  <View style={{ position: 'absolute', left: 2, right: 2, top: 2, bottom: 2, borderRadius: 1, borderWidth: 0.5, borderColor: withAlpha(gilt, 0.5) }} />
                </View>
                <View style={{ width: titleH, alignItems: 'center', transform: [{ rotate: '-90deg' }] }}>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.5}
                    textBreakStrategy="simple"
                    style={[typography.stampLarge, { color: gilt, textAlign: 'center', alignSelf: 'stretch', paddingRight: 0, letterSpacing: 2, textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0 }]}
                  >
                    {year}
                  </Text>
                </View>
              </View>

              {/* How many pages it holds, between the bands at the foot. */}
              <Text numberOfLines={1} style={[typography.stamp, { position: 'absolute', left: 0, right: 0, top: (h - STICK) * 0.83, color: gilt, textAlign: 'center', paddingRight: 0, letterSpacing: 0.5 }]}>
                {count}
              </Text>
            </View>
            {diaryCharms.map((charm, index) => (
              <View key={charm.month} collapsable={false} ref={index === 0 && onPress && year === new Date().getFullYear() ? diaryTarget : undefined} pointerEvents="none" style={{ position: 'absolute', top: h * 0.21 + index * 8, right: 5, width: 8, height: 8,
                padding: 1, borderRadius: 4, borderWidth: 1, borderColor: SPINE_GILT, backgroundColor: CHARM_SEAT }}>
                <View style={{ flex: 1, borderRadius: 3, backgroundColor: withAlpha(SPINE_GILT, 0.15 + 0.85 * charm.progress / charm.goal) }} />
              </View>
            ))}
            {/* Finished bracelets, slipped over the spine just under its top band, a charm hanging from each. */}
            {bracelets.slice(0, SPINE_BRACELETS).map((month, i) => {
              const y = STICK + h * 0.2 + 6 + i * 6;
              return (
                <View key={month} pointerEvents="none" style={{ position: 'absolute', left: -2, top: y, width: w + 4, height: 6 }}>
                  <View style={{ flex: 1, borderRadius: 3, borderWidth: 1.5, borderColor: BRACELET_GOLD, boxShadow: `0px 1px 0px ${withAlpha(DARK, 0.5)}` }} />
                  <View style={{ position: 'absolute', right: i % 2 ? undefined : -3, left: i % 2 ? -3 : undefined, top: 3, width: 7, height: 7, borderRadius: 4, borderWidth: 1, borderColor: BRACELET_GOLD, backgroundColor: ENAMELS[(month + i) % ENAMELS.length] }} />
                </View>
              );
            })}
          </View>
        </Raster>
      </Animated.View>
    </Pressable>
  );
});

/** A backed contact print with a warm paper edge, tucked between the cover and the page block. */
export function PhotoBookmark({ uri }: { uri: string }) {
  return (
    <View style={{ width: 27, height: 23, padding: 1.5, borderRadius: 1.5, backgroundColor: '#DFCB9F', boxShadow: '1px 2px 3px rgba(24,15,7,0.44)' }}>
      <Image source={{ uri }} recyclingKey={uri} contentFit="cover" contentPosition="center"
        style={{ width: '100%', height: '100%', backgroundColor: '#8C7960', borderRadius: 0.7 }} />
      <View pointerEvents="none" style={{ position: 'absolute', top: 1.5, left: 1.5, right: 1.5, height: 5, backgroundImage: 'linear-gradient(180deg, rgba(255,237,194,0.3), transparent)' }} />
    </View>
  );
}
