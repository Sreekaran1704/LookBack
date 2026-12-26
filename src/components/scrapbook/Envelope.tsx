import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useEnvelopeFit } from '../../hooks/useFit';
import { useTheme, withAlpha } from '../../theme';
import { deg } from './shared';

/**
 * The parts of the app's one envelope, fine stationery with a gold foil rule: a past letter's (`MemoryLetters`) and Later's (`LaterEnvelope`) are built from
 * them, so a change here changes both. Everything is a share of its width (`envelopeFit`).
 */
export const ENVELOPE_RATIO = 0.64;
export const FLAP_RATIO = 0.56;
/** The letter inside, as a share of the envelope's width. */
export const LETTER_RATIO = 0.84;
/** The inside of an envelope is a shade deeper than its paper. */
export const INSIDE_SHADE = 0.16;
export const FOIL = '#B8914A';
const FOIL_LIGHT = '#E2C27C';

/** The flap, pointing down (turn it over for an open one), with its foil edge while it's shut. */
export function EnvelopeFlap({ width, foil = false }: { width: number; foil?: boolean }) {
  const { colors } = useTheme();
  const fit = useEnvelopeFit(width);
  const { k } = fit;
  const h = width * ENVELOPE_RATIO * FLAP_RATIO;
  return (
    <Svg width={width} height={h}>
      <Path d={`M 0 0 L ${width} 0 L ${width / 2 + 6 * k} ${h - 6 * k} Q ${width / 2} ${h} ${width / 2 - 6 * k} ${h - 6 * k} Z`} fill={colors.paperWhite} stroke={withAlpha(colors.ink, 0.28)} strokeWidth={1} strokeLinejoin="round" />
      {foil ? <Path d={`M ${fit.foil} 0 L ${width / 2} ${h - fit.foilInner} L ${width - fit.foil} 0`} fill="none" stroke={FOIL} strokeWidth={1.4 * k} strokeLinejoin="round" opacity={0.85} /> : null}
    </Svg>
  );
}

/** The double foil rule round a sealed front. */
export function EnvelopeFoil({ width }: { width: number }) {
  const fit = useEnvelopeFit(width);
  return (
    <>
      <View style={{ position: 'absolute', left: fit.foil, right: fit.foil, top: fit.foil, bottom: fit.foil, borderRadius: 2, borderWidth: 1, borderColor: withAlpha(FOIL, 0.8) }} />
      <View style={{ position: 'absolute', left: fit.foilInner, right: fit.foilInner, top: fit.foilInner, bottom: fit.foilInner, borderRadius: 1, borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(FOIL, 0.55) }} />
    </>
  );
}

/** The address, handwritten on two ruled lines at the foot: to you, by name, and when to open it. */
export function EnvelopeAddress({ width, name, line, stamped = false }: { width: number; name: string; line: string; stamped?: boolean }) {
  const { colors, typography } = useTheme();
  const fit = useEnvelopeFit(width);
  const rule = <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: withAlpha(colors.ink, 0.3) }} />;
  return (
    <View style={{ position: 'absolute', left: fit.left, right: stamped ? fit.stamp + fit.left : fit.left, bottom: fit.foot, gap: fit.k }}>
      <Text allowFontScaling={false} numberOfLines={1} style={[typography.hand, { color: colors.inkBlue, fontSize: fit.name, lineHeight: fit.nameLine }]}>{name || 'Me'}, </Text>
      {rule}
      <Text allowFontScaling={false} numberOfLines={1} style={[typography.hand, { color: colors.inkBlue, fontSize: fit.day, lineHeight: fit.dayLine }]}>{line} </Text>
      {rule}
    </View>
  );
}

/** What the post puts on a letter once it has arrived: an engraved stamp with the year it was written, and the day's postmark struck across it. */
export function EnvelopePost({ width, year, color, day, stampTilt, postmarkTilt }: { width: number; year: number; color: string; day: string; stampTilt: number; postmarkTilt: number }) {
  const { colors, typography } = useTheme();
  const fit = useEnvelopeFit(width);
  const { k } = fit;
  return (
    <>
      <View style={{
        position: 'absolute', right: fit.stampSide, bottom: fit.stampSide, width: fit.stamp, height: fit.stampHeight, backgroundColor: color,
        // Its perforations show the paper.
        borderWidth: 2 * k, borderStyle: 'dashed', borderColor: colors.paperWhite, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: deg(stampTilt) }],
      }}>
        <View style={{ position: 'absolute', left: fit.stampEdge, right: fit.stampEdge, top: fit.stampEdge, bottom: fit.stampEdge, borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(FOIL_LIGHT, 0.8) }} />
        <Text allowFontScaling={false} style={[typography.stampLarge, { color: FOIL_LIGHT, paddingRight: 0, letterSpacing: 0, fontSize: fit.year, lineHeight: fit.year * 1.3 }]}>{year}</Text>
      </View>
      {/* Wavy cancellation lines struck across the stamp. */}
      <Svg pointerEvents="none" width={fit.stamp * 1.9} height={fit.stamp * 0.7} style={{ position: 'absolute', right: fit.stampSide - fit.stamp * 0.2, bottom: fit.stampSide + fit.stamp * 0.3 }}>
        {[0.2, 0.45, 0.7].map((y) => (
          <Path key={y} d={`M 0 ${fit.stamp * 0.7 * y} q ${fit.stamp * 0.24} ${-5 * k} ${fit.stamp * 0.48} 0 t ${fit.stamp * 0.48} 0 t ${fit.stamp * 0.48} 0 t ${fit.stamp * 0.48} 0`}
            stroke={withAlpha(colors.sepia, 0.5)} strokeWidth={1.2 * k} fill="none" />
        ))}
      </Svg>
      {/* Struck just left of the stamp, its ring catching the stamp's edge (above it, so the date reads whole). */}
      <View style={{
        position: 'absolute', right: fit.stampSide + fit.stamp * 0.82, bottom: fit.stampSide + fit.stamp * 0.32, zIndex: 2, width: fit.postmark, height: fit.postmark,
        borderRadius: fit.postmark / 2, borderWidth: 1.2 * k, borderColor: withAlpha(colors.sepia, 0.6), alignItems: 'center', justifyContent: 'center', transform: [{ rotate: deg(postmarkTilt) }],
      }}>
        <Text allowFontScaling={false} numberOfLines={1} style={[typography.stamp, { color: withAlpha(colors.sepia, 0.7), fontSize: fit.mark, lineHeight: fit.mark * 1.25, letterSpacing: 0.6, paddingRight: 0 }]}>{day.toUpperCase()}</Text>
      </View>
    </>
  );
}
