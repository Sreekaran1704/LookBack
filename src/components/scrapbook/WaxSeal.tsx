import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { mixHex, useTheme, withAlpha } from '../../theme';

const WAX = { shape: require('../../../assets/love/wax-shape.webp'), light: require('../../../assets/love/wax-light.webp') };

/** The heart's own edge in the picture (600 across), and its pale wax: in the seal's own color only its shadow told it apart, which no eye catches at 40 dp. */
export const HEART = 'M300 428C268 392 206 346 178 306C140 250 158 156 234 153C268 152 292 170 300 190C308 170 332 152 366 153C442 156 460 250 422 306C394 346 332 392 300 428Z';
const PALE_WAX = '#FFF4E6';
const DARK_WAX = '#2A120C';
/** Pale wax (a seal by lamplight) takes a dark heart: pale on pale is lost. */
const isPale = (hex: string) => 0.299 * parseInt(hex.slice(1, 3), 16) + 0.587 * parseInt(hex.slice(3, 5), 16) + 0.114 * parseInt(hex.slice(5, 7), 16) > 140;

/** A heart set in a seal of another color, pale in deep wax and dark in pale wax: modelled (`scripts/blender/wax-heart.py`), kept as light and shade over whatever color the wax is. */
export function WaxSeal({ size, color }: { size: number; color: string }) {
  const { colors } = useTheme();
  const heart = isPale(color) ? DARK_WAX : PALE_WAX;
  return (
    <View style={{ width: size, height: size }}>
      <Image source={WAX.shape} tintColor={withAlpha(colors.shadowBase, 0.35)} contentFit="fill" style={[StyleSheet.absoluteFill, { transform: [{ translateX: size * 0.03 }, { translateY: size * 0.06 }] }]} />
      <Image source={WAX.shape} tintColor={color} contentFit="fill" style={StyleSheet.absoluteFill} />
      <Image source={WAX.light} contentFit="fill" style={StyleSheet.absoluteFill} />
      <Svg width={size} height={size} viewBox="0 0 600 600" style={StyleSheet.absoluteFill}>
        <Path d={HEART} fill={mixHex(heart, color, 0.3)} transform="translate(5 9)" />
        <Path d={HEART} fill={mixHex(heart, color, 0.06)} />
      </Svg>
    </View>
  );
}
