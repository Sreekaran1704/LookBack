import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import Svg, { Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme, withAlpha } from '../theme';
import type { coinFit } from '../theme/fit';
import { WALNUT_DARK } from '../theme/keepsake';
import type { CoinColors } from '../theme/roles';
import { PaperCard } from './ListParts';
import { DESK_RULE_INSET, DeskCard } from './Screen';

/**
 * A day you wrote, wherever it is shown (the Stamps card on Home, a year's calendar): a coin struck in the paper's own metal,
 * its number stamped in. Metal means earned and nothing else does, so a written day never wears a button's or a status's
 * color. A photo day carries its photo in the coin. In Love view every stamp is a heart (2026-12-23, the user).
 */
const SHINE = '#FFFFFF';
const lit = (c: CoinColors) => `${c.light} 0%, ${c.face} 55%, ${c.shade} 100%`;
/** The bar that joins days written in a row. */
export const barFace = (c: CoinColors) => `linear-gradient(180deg, ${lit(c)})`;

/** A heart in a 100 box, full enough that a date sits in it, and how much bigger than a coin it is struck to weigh the same. */
const HEART = 'M50 93 C44 88 5 62 5 33 C5 17 16 7 29 7 C39 7 46 12 50 20 C54 12 61 7 71 7 C84 7 95 17 95 33 C95 62 56 88 50 93 Z';
const HEART_SIZE = 1.18;

function HeartCoin({ fit, day, flame, bare = false }: { fit: ReturnType<typeof coinFit>; day: number; flame?: boolean; bare?: boolean }) {
  const { dark, coin, typography } = useTheme();
  const size = fit.size * HEART_SIZE;
  const over = (size - fit.size) / 2;
  return (
    <View style={[styles.middle, { width: fit.size, height: fit.size }]}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute', left: -over, top: -over }}>
        <Defs>
          <RadialGradient id="metal" cx="34" cy="26" r="78" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={coin.light} /><Stop offset="0.55" stopColor={coin.face} /><Stop offset="1" stopColor={coin.shade} />
          </RadialGradient>
        </Defs>
        <Path d={HEART} fill={WALNUT_DARK} opacity={dark ? 0.55 : 0.25} transform="translate(0 5)" />
        <Path d={HEART} fill="url(#metal)" stroke={dark ? coin.light : coin.edge} strokeWidth={2} />
        <Path d={HEART} fill="none" stroke={coin.mark} strokeWidth={1.4} opacity={dark ? 0.35 : 0.5} transform="translate(9 8) scale(0.82)" />
      </Svg>
      {bare ? null : flame ? <Ionicons name="flame" size={fit.number} color={coin.mark} style={{ marginBottom: fit.rim }} />
        : <Text allowFontScaling={false} style={[typography.stamp, styles.number, { fontSize: fit.number, lineHeight: fit.number * 1.3, marginBottom: fit.rim, color: coin.mark }]}>{day}</Text>}
    </View>
  );
}

export function StampCoin(props: CoinProps) {
  const { couple } = useTheme();
  return couple ? <HeartCoin fit={props.fit} day={props.day} flame={props.flame} /> : <RoundCoin {...props} />;
}

/** Today, not written yet: the empty shape waiting for its stamp, the date in it. */
export function WaitingCoin({ size, ink, children }: { size: number; ink: string; children: ReactNode }) {
  const { couple } = useTheme();
  if (!couple) return <View style={[styles.middle, { width: size, height: size, borderRadius: size, borderWidth: 1, borderColor: ink }]}>{children}</View>;
  return <View style={[styles.middle, { width: size, height: size }]}><HeartRing size={size} ink={ink} /><View style={{ marginBottom: size * 0.1 }}>{children}</View></View>;
}
function HeartRing({ size: coin, ink }: { size: number; ink: string }) {
  const size = coin * HEART_SIZE;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute', left: (coin - size) / 2, top: (coin - size) / 2 }}>
      <Path d={HEART} fill="none" stroke={ink} strokeWidth={2.6} />
    </Svg>
  );
}

interface CoinProps { fit: ReturnType<typeof coinFit>; day: number; flame?: boolean; photo?: string | null; voice?: boolean }

function RoundCoin({ fit, day, flame = false, photo, voice = false }: CoinProps) {
  const theme = useTheme();
  const { typography } = theme;
  const { coin } = theme;
  const round = { width: fit.size, height: fit.size, borderRadius: fit.size };
  return (
    <View style={[round, styles.middle, {
      backgroundImage: `radial-gradient(circle at 35% 30%, ${lit(coin)})`,
      boxShadow: `0px ${theme.dark ? '2px 3px' : '1px 2px'} ${withAlpha(WALNUT_DARK, theme.dark ? 0.65 : 0.35)}, inset 0px 1px 0px ${withAlpha(theme.dark ? coin.face : coin.mark, theme.dark ? 0.9 : 0.4)}`,
      // On pale paper the coin needs its own edge.
      ...(theme.dark ? null : { borderWidth: 1, borderColor: coin.edge }),
    }]}>
      {photo ? (
        <View style={[StyleSheet.absoluteFill, { margin: fit.rim, borderRadius: fit.size, overflow: 'hidden' }]}>
          <Image source={{ uri: photo }} recyclingKey={photo} cachePolicy="memory" contentFit="cover" style={StyleSheet.absoluteFill} />
          {/* Dim enough that the number reads on any photo. */}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(WALNUT_DARK, 0.55) }]} />
        </View>
      ) : (
        <View style={[StyleSheet.absoluteFill, { margin: fit.rim, borderRadius: fit.size, borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(coin.mark, theme.dark ? 0.35 : 0.5) }]} />
      )}
      {flame ? <Ionicons name="flame" size={fit.number} color={coin.mark} /> : (
        <Text allowFontScaling={false} style={[typography.stamp, styles.number, { fontSize: fit.number, lineHeight: fit.number * 1.3, color: photo ? SHINE : coin.mark }]}>{day}</Text>
      )}
      {voice && !photo ? <Ionicons name="mic" size={fit.number * 0.55} color={coin.mark} style={{ position: 'absolute', bottom: fit.rim }} /> : null}
    </View>
  );
}

/** Half a heart: a day only one of you wrote (yours is the left half, theirs the right), the missing half only its outline. */
export function HalfCoin({ fit, day, side, ink }: { fit: ReturnType<typeof coinFit>; day: number; side: 'left' | 'right'; ink: string }) {
  const size = fit.size * HEART_SIZE;
  const over = (size - fit.size) / 2;
  return (
    <View style={{ width: fit.size, height: fit.size }}>
      <HeartRing size={fit.size} ink={withAlpha(ink, 0.5)} />
      <View style={{ position: 'absolute', top: -over, bottom: -over, [side]: -over, width: size / 2, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', top: over, [side]: over }}><HeartCoin fit={fit} day={day} bare /></View>
      </View>
    </View>
  );
}

/** The card stamps are kept on: leather by lamplight, pale paper by day, a tooled rule just inside its edge. */
export function StampsCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const Card = theme.dark ? DeskCard : PaperCard;
  const inset = DESK_RULE_INSET;
  return (
    <Card style={style}>
      {theme.dark ? null : <View pointerEvents="none" style={{ position: 'absolute', left: inset, right: inset, top: inset, bottom: inset, borderRadius: theme.radii.card - inset, borderWidth: 1, borderColor: withAlpha(theme.coin.face, 0.55) }} />}
      {children}
    </Card>
  );
}
/** The inks on that card. */
export function useStampsInk(): { ink: string; muted: string; label: string } {
  const { dark, card, colors } = useTheme();
  return dark ? { ink: card.ink, muted: card.inkMuted, label: card.gilt } : { ink: colors.cardInk, muted: colors.cardMuted, label: colors.cardMuted };
}

const styles = StyleSheet.create({
  middle: { alignItems: 'center', justifyContent: 'center' },
  number: { letterSpacing: 0, fontVariant: ['lining-nums'], paddingRight: 0 },
});
