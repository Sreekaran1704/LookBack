import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useProfile } from '../hooks/useData';
import { useEnvelopeFit } from '../hooks/useFit';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { LATER } from '../lib/capsule';
import { formatDisplayDate, parseLocalDate, type LocalDate } from '../lib/dates';
import { mixHex, useTheme } from '../theme';
import { ENVELOPE_RATIO, EnvelopeAddress, EnvelopeFlap, EnvelopeFoil, EnvelopePost, FLAP_RATIO, INSIDE_SHADE } from './scrapbook/Envelope';
import { Raster } from './scrapbook/Raster';

/** Later's own mark: a clock face in a ring of wax. A letter that waits for its time; a heart belongs to Love letters. */
export function ClockSeal({ size }: { size: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Circle cx={50} cy={50} r={49} fill={colors.wax} />
      <Circle cx={50} cy={50} r={37} fill={colors.paperWhite} />
      <Path d="M50 19v7M50 74v7M19 50h7M74 50h7" stroke={colors.ink} strokeWidth={5} strokeLinecap="round" />
      <Path d="M50 30V50L64 59" stroke={colors.ink} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

/** Later at a glance, for a row: an envelope with its flap drawn plainly and the clock big at its corner. Everything is a share of its width. */
export function LaterPicture({ width }: { width: number }) {
  const { colors } = useTheme();
  const height = width * 0.78;
  const clock = width * 0.52;
  return (
    <View style={{ width, height }}>
      <Svg width={width} height={height} viewBox="0 0 100 78">
        <Rect x={3} y={3} width={86} height={58} rx={5} fill={colors.paperWhite} stroke={colors.ink} strokeWidth={3.4} />
        <Path d="M5 7L46 38L87 7" fill="none" stroke={colors.ink} strokeWidth={3.4} strokeLinejoin="round" strokeLinecap="round" />
      </Svg>
      <View style={{ position: 'absolute', right: 0, bottom: 0 }}><ClockSeal size={clock} /></View>
    </View>
  );
}

/** Later's envelope is this share of the page's column, everywhere it is shown whole. */
export const LATER_WIDTH = 0.82;
export function useLaterWidth(): number {
  const { spacing } = useTheme();
  return (useWindowDimensions().width - spacing.gutter * 2) * LATER_WIDTH;
}
const SHADE = '#000000';
/** The clock, against the envelope's width, and where the pocket's front begins. */
const CLOCK = 0.17;
const POCKET = 0.42;

interface Face {
  width: number;
  opensOn?: LocalDate;
  /** Once it's here: the year it was written on the stamp, the day it came in the postmark. */
  arrived?: { writtenOn: LocalDate; on: LocalDate };
  /** Under your name, instead of the day it opens. */
  line?: string;
}

/** What lies behind the letter: the envelope's shadow, its inside and the open flap. `flap`: 0 shut, 1 open (without it, shut). */
export function LaterBack({ width, flap }: { width: number; flap?: SharedValue<number> }) {
  const theme = useTheme();
  const { colors } = theme;
  const fit = useEnvelopeFit(width);
  const height = width * ENVELOPE_RATIO;
  const flapH = height * FLAP_RATIO;
  const openFlap = useAnimatedStyle(() => ({ transform: [{ scaleY: Math.max(0, (flap?.get() ?? 0) * 2 - 1) }] }));
  return (
    <View pointerEvents="none" style={{ width, height }}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: mixHex(colors.paper, SHADE, INSIDE_SHADE), borderRadius: fit.corner, boxShadow: theme.shadow(undefined, 1.2) }]} />
      {flap ? (
        <Animated.View style={[{ position: 'absolute', top: -flapH, width, height: flapH, transformOrigin: 'bottom' }, openFlap]}>
          <View style={{ transform: [{ scaleY: -1 }] }}><EnvelopeFlap width={width} /></View>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** What lies in front of it: the pocket with your address, the flap folded shut, and the clock pressed in wax (`press`: 0 in the hand, 1 pressed). */
export function LaterFront({ width, opensOn, arrived, line, flap, press }: Face & { flap?: SharedValue<number>; press?: SharedValue<number> }) {
  const { colors } = useTheme();
  const { data: profile } = useProfile();
  const fit = useEnvelopeFit(width);
  const height = width * ENVELOPE_RATIO;
  const flapH = height * FLAP_RATIO;
  const clock = width * CLOCK;
  const shut = useAnimatedStyle(() => ({ transform: [{ scaleY: Math.max(0, 1 - (flap?.get() ?? 0) * 2) }] }));
  const shutOnly = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - (flap?.get() ?? 0) * 3) }));
  const wax = useAnimatedStyle(() => {
    const p = press?.get() ?? 1;
    return { opacity: Math.min(1, p * 3), transform: [{ scale: 1 + (1 - p) * 0.9 }] };
  });
  return (
    <View pointerEvents="none" style={{ width, height }}>
      <View style={[StyleSheet.absoluteFill, { top: height * POCKET, backgroundColor: colors.paperWhite, borderBottomLeftRadius: fit.corner, borderBottomRightRadius: fit.corner, overflow: 'hidden' }]}>
        <EnvelopeAddress width={width} name={profile?.name?.trim().split(/\s+/)[0] ?? ''} line={line ?? LATER.address(opensOn)} stamped={!!arrived} />
        {arrived ? <EnvelopePost width={width} year={parseLocalDate(arrived.writtenOn).year} color={colors.wax} day={formatDisplayDate(arrived.on).replace(/,? \d{4}$/, '')} stampTilt={3} postmarkTilt={-9} /> : null}
      </View>
      <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, height: height * POCKET + 1, backgroundColor: colors.paperWhite, borderTopLeftRadius: fit.corner, borderTopRightRadius: fit.corner }, shutOnly]} />
      <Animated.View style={[StyleSheet.absoluteFill, shutOnly]}><EnvelopeFoil width={width} /></Animated.View>
      <Animated.View style={[{ position: 'absolute', top: 0, width, height: flapH, transformOrigin: 'top' }, shut]}>
        <EnvelopeFlap width={width} foil />
        <Animated.View style={[{ position: 'absolute', left: (width - clock) / 2, top: flapH - clock * 0.72, borderRadius: clock, boxShadow: '0px 2px 5px rgba(0,0,0,0.35)' }, wax]}><ClockSeal size={clock} /></Animated.View>
      </Animated.View>
    </View>
  );
}

/** A letter to your future self, sealed: one still picture (nothing in it moves). */
export function LaterEnvelope(face: Face) {
  const height = face.width * ENVELOPE_RATIO;
  return (
    <Raster>
      <View accessible={false} style={{ width: face.width, height }}>
        <LaterBack width={face.width} />
        <View style={StyleSheet.absoluteFill}><LaterFront {...face} /></View>
      </View>
    </Raster>
  );
}
