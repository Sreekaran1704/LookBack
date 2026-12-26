import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { countPressed, foilAt, yearPressed, YEAR_SHEET, type Face, type Pressed } from '../../theme/volume';

/**
 * A hardcover: stiff covers in smooth matte paper, a clean spine, a crisp hinge groove, and the year stamped deep into it with foil at its foot.
 * Modelled in Blender (`scripts/blender/hardcover-diary.py`) and kept as light and shade only, so one picture serves every color and every metal.
 * Never kept on disk by expo-image (`cachePolicy`): it knows a picture only by its name, and brought an older design back after a change.
 */
const BARE = { spine: require('../../../assets/diary/hardcover-spine-dec24.webp'), cover: require('../../../assets/diary/hardcover-cover-dec24.webp') };
const PRESSED = { spine: require('../../../assets/diary/hardcover-year-spine-dec24.webp'), cover: require('../../../assets/diary/hardcover-year-cover-dec24.webp') };
const FOIL = { spine: require('../../../assets/diary/hardcover-year-spine-foil-dec24.webp'), cover: require('../../../assets/diary/hardcover-year-cover-foil-dec24.webp') };

function Numerals({ face, at, foil, height, lamp }: { face: Face; at: readonly Pressed[]; foil: string; height: number; lamp?: number }) {
  const cell = YEAR_SHEET[face];
  return at.map(({ digit, x, y, scale, blank }, i) => {
    const [w, h] = [cell.width * scale, cell.height * scale];
    // All ten numerals are one strip; the box shows one of them.
    const strip = { position: 'absolute' as const, left: -digit * w, top: 0, width: w * 10, height: h };
    return (
      <View key={i} style={{ position: 'absolute', left: x - w / 2, top: y - h / 2, width: w, height: h, overflow: 'hidden' }}>
        {blank ? null : <Image cachePolicy="memory" source={FOIL[face]} tintColor={foilAt(foil, y, height, lamp)} contentFit="fill" style={strip} />}
        <Image cachePolicy="memory" source={PRESSED[face]} contentFit="fill" style={strip} />
      </View>
    );
  });
}

interface Props {
  face: Face;
  width: number;
  height: number;
  color: string;
  /** What is stamped into it: the year, and on the spine how many pages it holds. Without it, a plain cover. */
  stamped?: { year: number; foil: string; count?: number; /** 0 to 1: a lamp over its head, caught in the foil. */ lamp?: number };
  /** Seen from behind (the inside of a cover): the groove on the other side. */
  inside?: boolean;
}

/** A face of a year's diary. */
export const Hardcover = memo(function Hardcover({ face, width, height, color, stamped, inside = false }: Props) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color }]}>
      <Image cachePolicy="memory" source={BARE[face]} contentFit="fill" style={[StyleSheet.absoluteFill, inside ? { transform: [{ scaleX: -1 }] } : null]} />
      {stamped ? <Numerals face={face} at={yearPressed(face, stamped.year, width, height)} foil={stamped.foil} height={height} lamp={stamped.lamp} /> : null}
      {stamped?.count === undefined ? null : <Numerals face="cover" at={countPressed(stamped.count, width, height)} foil={stamped.foil} height={height} lamp={stamped.lamp} />}
    </View>
  );
});
