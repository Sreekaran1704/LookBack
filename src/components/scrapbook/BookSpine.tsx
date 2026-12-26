import { shelfFit } from '../../theme/fit';
import { diaryTarget } from '../keepsakeTargets';
import type { Charm } from '../../lib/charmCollection';
import { dye } from '../../lib/charmPlaces';
import { Image } from 'expo-image';
import { memo, useRef, type ComponentProps, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { tapHaptic } from '../../lib/haptics';
import { seededRng } from '../../lib/seeded';
import { useTheme } from '../../theme';
import { mixHex, withAlpha } from '../../theme/yearColors';
import { inTheCase, spineCorner, volumeColor, yearFoil } from '../../theme/volume';
import { PHOTO_GLOSS, SPINE_LIGHT, thrown } from '../../theme/light';
import { diaryAgeLabel, type DiaryFrame } from './AlbumStack';
import { OFF_SHELF } from '../Covered';
import { litBy, type SpineLight } from '../../lib/windowLight';
import { Hardcover } from './Hardcover';
import { Raster } from './Raster';
import { ENAMELS, GOLD_LIGHT as BRACELET_GOLD } from '../../theme/keepsake';

interface Props {
  bookmark?: string;
  /** Moves or fades the photo peeking out (the opening book). */
  peekStyle?: ComponentProps<typeof Animated.View>['style'];
  diaryCharms?: readonly Charm[];
  year: number;
  count: number;
  /** Whole years since this diary's year (0 = this year's). Older spines look more worn. */
  age: number;
  /** Tallest a spine gets; each book is a little shorter or taller than the next (seeded by year). */
  maxHeight: number;
  /** Tapped: gets where the spine is on screen, so the book can be pulled out from exactly there. */
  onPress?: (frame: DiaryFrame) => void;
  /** The months whose charm bracelet was finished: each hangs round the spine, its charm dangling at the side. */
  bracelets?: readonly number[];
  /** The case's own light on it (the window behind, the lamp above); without it, the app's lamp from the top left. */
  light?: SpineLight;
}

/** The tallest spine its small parts were drawn on. */
const SPINE_UNITS = 190;
/** At most this many bracelets show round a spine (more are counted in its label). */
const SPINE_BRACELETS = 4;

const LIGHT = '#FFFFFF';
const DARK = '#000000';
const MAX_WEAR_AGE = 6;
const FADE_PER_YEAR = 0.02;

/** Spine width and height for a year's book (seeded, so each book keeps its size). */
export const SPINE_WIDEST = 0.326;
export function spineSize(year: number, maxHeight: number): { width: number; height: number } {
  const rng = seededRng(`spine-${year}`);
  return { width: Math.round(maxHeight * rng.range(0.274, SPINE_WIDEST)), height: Math.round(maxHeight * rng.range(0.84, 1)) };
}

/**
 * A year's volume standing on the shelf, spine out: one of a series of hardcovers (`Hardcover`, colored by `volumeColor`: this year's is the diary open on Home, a
 * past year's its own color), the year and its number of pages stamped into it in the theme's foil.
 * A photo you saved peeks out of the top, or this year's ribbon does. Older ones are a little sun-faded.
 */
export const BookSpine = memo(function BookSpine({ year, count, age, maxHeight, bookmark, peekStyle, onPress, bracelets = [], diaryCharms = [], light }: Props) {
  const theme = useTheme();
  const { colors, motion } = theme;
  const ref = useRef<ComponentRef<typeof View>>(null);
  const { width: w, height: h } = spineSize(year, maxHeight);
  const fit = shelfFit(maxHeight);
  const STICK = fit.stick;
  /** One small part of the spine (a ribbon's hem, a charm's ring), so whatever hangs on it grows with it. */
  const u = maxHeight / SPINE_UNITS;
  const wear = Math.min(Math.max(age, 0), MAX_WEAR_AGE);
  // Lit by the very light the shelves get, so cover and foil belong to the hour and the weather outside.
  const by = light?.by;
  const [own, metal] = [volumeColor(year, age, theme.diary.cover), yearFoil(age, theme.diary.foil)];
  const cover = by ? litBy(own, by) : own;
  // Foil mirrors the lamp as well as taking its light, so it never goes as dim as the cover round it.
  const foil = by ? mixHex(litBy(metal, by), metal, 0.5) : metal;

  // Pressing tips the book forward a touch, as if a finger hooked its top.
  const pressed = useSharedValue(0);
  const onShelf = !!onPress;
  const tipStyle = useAnimatedStyle(() => ({
    // Off the shelf (a gap is left where it stood) from the very frame its twin starts to move.
    opacity: onShelf && OFF_SHELF.get() === year ? 0 : 1,
    transform: [{ translateY: -pressed.get() * 6 }, { rotate: `${-pressed.get() * 3}deg` }],
  }));

  const bodyH = h - STICK;
  const round = spineCorner(w);
  /** Just under its head: the charms of its months. */
  const under = STICK + bodyH * 0.12;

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
    >
      <Animated.View ref={ref} collapsable={false} style={[{ width: w, height: h, transformOrigin: 'bottom' }, tipStyle]}>
        <Raster>
          <View style={{ width: w, height: h }}>
            {bookmark ? (
              <Animated.View style={[{ position: 'absolute', left: w - fit.photo * 1.26, top: u, transform: [{ rotate: '5deg' }] }, peekStyle]}>
                <PhotoBookmark uri={bookmark} width={fit.photo} />
              </Animated.View>
            ) : null}
            {/* This year's ribbon, hanging out of the top. */}
            {age <= 0 && !bookmark ? <View style={{ position: 'absolute', left: w * 0.62, top: STICK * 0.3, width: 7 * u, height: 18 * u, backgroundColor: colors.wax, borderTopLeftRadius: 2 * u, borderTopRightRadius: 2 * u }} /> : null}
            {/* The body: a hard, gently rounded back, with a soft shadow on the back of the case. */}
            <View style={{ position: 'absolute', top: STICK, width: w, height: bodyH, borderRadius: round, backgroundColor: cover,
              boxShadow: theme.lite ? undefined : `${thrown(8, theme.dark ? 0.45 : 0.24)}, ${thrown(1.5, 0.22)}` }}>
              <View style={[StyleSheet.absoluteFill, { borderRadius: round, overflow: 'hidden' }]}>
                <Hardcover face="spine" width={w} height={bodyH} color={cover} stamped={{ year, foil, count, lamp: light?.lamp }} />
                {/* A little sun-faded with age. */}
                <View style={[StyleSheet.absoluteFill, { backgroundColor: LIGHT, opacity: wear * FADE_PER_YEAR }]} />
                <View style={[StyleSheet.absoluteFill, { backgroundImage: light ? inTheCase(light) : SPINE_LIGHT }]} />
              </View>
            </View>
            {/* The charms on its cover, told from the spine: a small enamel stud for each across the head, clear of the year. */}
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: STICK + bodyH * 0.075, flexDirection: 'row', justifyContent: 'center', gap: w * 0.05 }}>
              {diaryCharms.map((charm, index) => (
                <View key={charm.key} collapsable={false} ref={index === 0 && onPress && year === new Date().getFullYear() ? diaryTarget : undefined}
                  style={{ width: w * 0.105, height: w * 0.105, borderRadius: w * 0.0525, borderWidth: w * 0.014, borderColor: foil, backgroundColor: by ? litBy(dye(charm.edition), by) : dye(charm.edition) }} />
              ))}
            </View>
            {/* Finished bracelets, slipped over the spine under its head, a charm hanging from each. */}
            {bracelets.slice(0, SPINE_BRACELETS).map((month, i) => {
              const y = under + (2 + i * 6) * u;
              return (
                <View key={month} pointerEvents="none" style={{ position: 'absolute', left: -2 * u, top: y, width: w + 4 * u, height: 6 * u }}>
                  <View style={{ flex: 1, borderRadius: 3 * u, borderWidth: 1.5 * u, borderColor: BRACELET_GOLD, boxShadow: `0px 1px 0px ${withAlpha(DARK, 0.5)}` }} />
                  <View style={{ position: 'absolute', right: i % 2 ? undefined : -3 * u, left: i % 2 ? -3 * u : undefined, top: 3 * u, width: 7 * u, height: 7 * u, borderRadius: 4 * u, borderWidth: 1, borderColor: BRACELET_GOLD, backgroundColor: ENAMELS[(month + i) % ENAMELS.length] }} />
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
export function PhotoBookmark({ uri, width }: { uri: string; width: number }) {
  const edge = width * 0.055;
  return (
    <View style={{ width, height: width * 0.85, padding: edge, borderRadius: edge, backgroundColor: '#DFCB9F', boxShadow: '1px 2px 3px rgba(24,15,7,0.44)' }}>
      <Image source={{ uri }} recyclingKey={uri} contentFit="cover" contentPosition="center"
        style={{ width: '100%', height: '100%', backgroundColor: '#8C7960', borderRadius: edge / 2 }} />
      <View pointerEvents="none" style={{ position: 'absolute', top: edge, left: edge, right: edge, bottom: edge, borderRadius: edge / 2, backgroundColor: withAlpha(DARK, PHOTO_GLOSS.through), backgroundImage: PHOTO_GLOSS.over }} />
    </View>
  );
}
