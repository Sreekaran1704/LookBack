import { memo, useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { tapHaptic } from '../../lib/haptics';
import { seededRng } from '../../lib/seeded';
import { useTheme } from '../../theme';
import { withAlpha } from '../../theme/yearColors';
import { bookCorners, volumeColor, yearFoil } from '../../theme/volume';
import { Hardcover } from './Hardcover';
import { Polaroid } from './Polaroid';
import { Raster } from './Raster';
import { deg } from './shared';

interface Props {
  year: number;
  count: number;
  width: number;
  /** A photo to peek out of the pages, if the year has one. */
  coverUri: string | null;
  /** Whole years since this diary's year (0 = this year's). Older diaries look more worn. */
  age?: number;
  /** Tapped: gets where the diary is on screen, so it can fly off the shelf from exactly there. */
  onPress?: (frame: DiaryFrame) => void;
  /** 0 = shut, 1 = cover swung open (used by the flying copy). */
  open?: SharedValue<number>;
  /** Hidden while its flying copy is off the shelf. */
  hidden?: boolean;
  /** Keep the drawn diary as a texture (default). Off for a copy whose cover moves. */
  raster?: boolean;
  /** The age line under the diary ("2 years old"). */
  showLabel?: boolean;
  /** Color of the age line (it sits on wood inside the cupboard). */
  labelColor?: string;
  /** Only the front cover, no pages or shadow under it (the opening book turns it on its own). */
  coverOnly?: boolean;
  /** Its left edge meets the spine (the opening book). */
  joined?: boolean;
}

/** Window position and size of a diary (the book itself, without the age line). */
export interface DiaryFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How far the cover swings open, in degrees. Past 90 it has turned away (its back is hidden). */
const OPEN_DEG = 165;

/** "brand new", "1 year old", "4 years old" */
export function diaryAgeLabel(age: number): string {
  if (age <= 0) return 'brand new';
  return age === 1 ? '1 year old' : `${age} years old`;
}

/** Wear stops getting worse after this many years. */
const MAX_WEAR_AGE = 6;
const FADE_PER_YEAR = 0.02;

const PAGE_LAYERS = 3;
const PEEK_RATIO = 0.42;
const SUN = '#FFFFFF';

/**
 * A year as one volume of a series, modern and a little retro: a hardcover in the year's color (`Hardcover`, `volumeColor`), the year
 * pressed into it in the theme's foil. No leather, straps or stripes.
 */
export const AlbumStack = memo(function AlbumStack({
  year,
  count,
  width,
  coverUri,
  age = 0,
  onPress,
  open,
  hidden = false,
  raster = true,
  showLabel = true,
  labelColor,
  coverOnly = false,
  joined = false,
}: Props) {
  const theme = useTheme();
  const { colors, sizes, spacing, typography, motion, scrap } = theme;
  const palette = theme.year(year);
  const rng = seededRng(`album-${year}`);
  // Only a diary lying loose leans; a cover on its own is part of a book and must meet it squarely.
  const lean = rng.range(-scrap.albumTiltDeg, scrap.albumTiltDeg);
  const tilt = coverOnly ? 0 : lean;
  const peekTilt = rng.range(-10, 10);
  const pressed = useSharedValue(0);
  const bookRef = useRef<ComponentRef<typeof View>>(null);
  const coverStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 900 }, { rotateY: `${-(open?.get() ?? 0) * OPEN_DEG}deg` }],
  }));
  const liftStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${tilt}deg` },
      { translateY: pressed.get() * motion.pressedLift },
      { scale: 1 + pressed.get() * (motion.pressedScale - 1) },
    ],
  }));

  const h = sizes.albumHeight;
  const edge = sizes.albumPageEdge;
  const coverW = width - edge * PAGE_LAYERS;
  const coverH = h - edge * PAGE_LAYERS;
  const { board } = bookCorners(coverW);
  const peekW = width * PEEK_RATIO;
  const peekTop = coverUri ? peekW * 0.55 : 0;

  // How the years show: the cover fades, corners wear through, creases and scuffs appear, then a coffee ring.
  const wear = Math.min(Math.max(age, 0), MAX_WEAR_AGE);
  const cover = volumeColor(year, age, theme.diary.cover);

  return (
    <Pressable
      onPressIn={() => pressed.set(withSpring(1, motion.press))}
      onPressOut={() => pressed.set(withSpring(0, motion.press))}
      onPress={() => {
        tapHaptic();
        bookRef.current?.measureInWindow((x: number, y: number, w: number, hgt: number) => onPress?.({ x, y, width: w, height: hgt }));
      }}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`${year} diary, ${diaryAgeLabel(age)}, ${count} memories`}
      style={{ width, gap: spacing.sm, opacity: hidden ? 0 : 1 }}
    >
      <Raster enabled={raster}>
      <Animated.View ref={bookRef} collapsable={false} style={[{ width, height: h + peekTop }, liftStyle]}>
        {coverUri ? (
          <View style={{ position: 'absolute', top: 0, right: spacing.lg, transform: [{ rotate: deg(peekTilt) }] }}>
            <Polaroid width={peekW} uri={coverUri} tint={palette.primary} />
          </View>
        ) : null}

        {/* Contact shadow where the diary rests on the page. */}
        {coverOnly ? null : <View
          style={{
            position: 'absolute',
            left: spacing.sm,
            right: spacing.xs,
            top: peekTop + h - spacing.lg,
            height: spacing.xl,
            borderRadius: spacing.xl,
            backgroundColor: withAlpha(palette.ink, 0.28),
            boxShadow: `0px 0px ${spacing.md}px ${withAlpha(palette.ink, 0.35)}`,
          }}
        />}

        {/* Page edges sticking out under the cover. */}
        {coverOnly ? null : Array.from({ length: PAGE_LAYERS }, (_, i) => PAGE_LAYERS - i).map((layer) => (
          <View
            key={layer}
            style={{
              position: 'absolute',
              top: peekTop + edge * layer,
              left: edge * layer,
              width: coverW,
              height: coverH,
              borderRadius: board,
              // Pages yellow with age.
              backgroundColor: wear >= 3 ? colors.kraft : layer % 2 ? colors.paperWhite : colors.paper,
              borderWidth: 1,
              borderColor: withAlpha(palette.ink, 0.3),
              boxShadow: theme.shadow(palette.ink, 0.6),
            }}
          />
        ))}

        {/* The first page, under the cover: seen only when the cover swings open. */}
        {open ? (
          <View
            style={{
              position: 'absolute',
              top: peekTop,
              left: 0,
              width: coverW,
              height: coverH,
              borderRadius: board,
              backgroundColor: colors.paperWhite,
              borderWidth: 1,
              borderColor: withAlpha(palette.ink, 0.3),
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing.xs,
            }}
          >
            <Text style={[typography.albumYear, { color: colors.sepia, textAlign: 'center', alignSelf: 'stretch', paddingRight: 0 }]}>
              {year}
            </Text>
            <Text style={[typography.handSmall, { color: colors.inkMuted, textAlign: 'center', alignSelf: 'stretch', paddingRight: 0 }]}>
              {count} {count === 1 ? 'page' : 'pages'}
            </Text>
          </View>
        ) : null}

        {/* The cover swings open on its spine (the left edge). */}
        <Animated.View
          style={[
            { position: 'absolute', top: peekTop, left: 0, width: coverW, height: coverH, transformOrigin: 'left center', backfaceVisibility: 'hidden' },
            open ? coverStyle : null,
          ]}
        >
        <Raster enabled={!!open}>
        <View
          style={{
            width: coverW,
            height: coverH,
            borderRadius: board,
            // Along the spine a board has no corners to round.
            ...(joined ? { borderTopLeftRadius: 0, borderBottomLeftRadius: 0 } : null),
            backgroundColor: cover,
            overflow: 'hidden',
            // Outline and shadow in the diary's own deep shade, so it stands off a page of the same color.
            boxShadow: theme.shadow(palette.ink, 1.4),
          }}
        >
          <Hardcover face="cover" width={coverW} height={coverH} color={cover} stamped={{ year, foil: yearFoil(age, theme.diary.foil) }} />
          {/* A little sun-faded with age. */}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: SUN, opacity: wear * FADE_PER_YEAR }]} />
        </View>
        </Raster>
        </Animated.View>

        {/* This year's diary still has its ribbon bookmark hanging out. */}
        {age <= 0 && !coverOnly ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: coverW * 0.6,
              top: peekTop + coverH - spacing.xs,
              width: spacing.md,
              height: spacing.xl,
              backgroundColor: colors.wax,
              borderBottomLeftRadius: spacing.xs,
              borderBottomRightRadius: spacing.xs,
              zIndex: -1,
            }}
          />
        ) : null}
      </Animated.View>
      </Raster>
      {/* Full width + centred: a shrink-wrapped Caveat label gets under-measured on Android. */}
      {showLabel ? (
        <Text numberOfLines={1} style={[typography.handSmall, { color: labelColor ?? colors.onDeskMuted, textAlign: 'center', marginTop: age <= 0 ? spacing.md : 0 }]}>
          {diaryAgeLabel(age)}
        </Text>
      ) : null}
    </Pressable>
  );
});
