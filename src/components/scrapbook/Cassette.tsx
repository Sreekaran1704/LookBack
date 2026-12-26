import { CharmHub, CharmLayer } from '../CharmArt';
import { hubRadius } from '../../lib/charmTape';
import { RisingHearts } from './RisingHearts';
import { heartbeatHaptic } from '../../lib/haptics';
import { useCharms } from '../../hooks/useCharms';
import { memo, useEffect } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';
import Animated, { useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { reelSpeedStep, reelTarget } from '../../lib/reelMotor';
import { Image } from 'expo-image';
import { useTheme, type CassetteStyle } from '../../theme';
import { LOVE_CASSETTE_PEARL } from '../../theme/cassettes';
import { CASSETTE_PACK, CASSETTE_PICTURES, CLEAR_INSIDE, DARK_INSIDE } from '../../theme/cassettePictures';
import { CASSETTE_GUIDES, CASSETTE_HEIGHT, CASSETTE_HUB_X, CASSETTE_HUB_Y, CASSETTE_PACK_BOX, CASSETTE_WIDTH, cassetteNameBox, CASSETTE_NAME_ROOM, cassetteFace, reelPeriod, reelRadii, tapeStrand } from '../../theme/cassetteFaces';

interface Props {
  width: number;
  title: string;
  detail?: string;
  played?: number;
  spinning?: boolean;
  rewinding?: boolean;
  style?: CassetteStyle;
  /** Turns each reel by its own angle (degrees, left then right), for a scene that starts them one after the other. */
  reels?: readonly [SharedValue<number>, SharedValue<number>];
}

/** The hub's picture, in the cassette's units (the hub and a little room round it). */
const HUB_BOX = 14;
/** Behind the glass, where the tape has left the reels, and the tape itself seen edge-on. */
const WELL = '#151214';
const STRAND = '#2C1D17';

/** Engraving: the cut's lower edge catches the light, its upper lip is in shadow. */
const CUT_LIGHT = '#FFFFFF';
const CUT_SHADE = 'rgba(0,0,0,0.55)';

/** Whether a hex colour is light (a paper or brass label) or dark (black plastic, cobalt). */
function isLight(hex: string) {
  const v = parseInt(hex.replace('#', ''), 16);
  return ((v >> 16) & 255) * 0.299 + ((v >> 8) & 255) * 0.587 + (v & 255) * 0.114 > 140;
}

/**
 * Words cut into the label or the shell: a light catch along the bottom of each letter, the letter itself pressed in,
 * and a dark lip along its top edge. Both copies lay out the same way, so they stay aligned at any size.
 */
function Engraved({ unit, light, style, numberOfLines, adjust, minimumFontScale, children }: {
  unit: number; light: boolean; style: TextStyle[]; numberOfLines: number; adjust: boolean; minimumFontScale?: number; children: string;
}) {
  const common = { numberOfLines, adjustsFontSizeToFit: adjust, minimumFontScale } as const;
  return (
    <View>
      <Text {...common} style={[...style, { position: 'absolute', left: 0, right: 0, top: 0.34 * unit, color: CUT_LIGHT, opacity: light ? 0.75 : 0.2 }]}>{children}</Text>
      <Text {...common} style={[...style, {
        opacity: light ? 0.86 : 0.92,
        textShadowColor: CUT_SHADE, textShadowOffset: { width: 0, height: -0.3 * unit }, textShadowRadius: 0.25 * unit,
      }]}>{children}</Text>
    </View>
  );
}

/** How long the frame callback keeps running after the deck lets go, so the reels can coast to rest (`reelMotor`). */
const COAST_MS = 1600;

/**
 * One reel, turned like a motor turns it (`reelMotor`): spins up when PLAY goes down, eases faster or slower as the
 * tape moves across, coasts to rest on pause, stop or the tape running out. Runs on the UI thread only while moving.
 */
function useReel(period: number, running: boolean, reverse: boolean, still: boolean) {
  const angle = useSharedValue(0);
  const speed = useSharedValue(0);
  const target = useSharedValue(0);
  const motor = useFrameCallback((frame) => {
    const next = reelSpeedStep(speed.get(), target.get(), frame.timeSincePreviousFrame ?? 0);
    speed.set(next);
    if (next) angle.set((angle.get() + next * (frame.timeSincePreviousFrame ?? 0)) % 360);
  }, false);
  const moving = running || reverse;
  useEffect(() => {
    target.set(still ? 0 : reelTarget(period, running, reverse));
    if (still) speed.set(0);
  }, [period, running, reverse, still, target, speed]);
  useEffect(() => {
    if (still) {
      motor.setActive(false);
      return;
    }
    if (moving) {
      motor.setActive(true);
      return;
    }
    // Let go: coast to rest, then stop asking for frames.
    const timer = setTimeout(() => motor.setActive(false), COAST_MS);
    return () => clearTimeout(timer);
  }, [moving, still, motor]);
  return angle;
}

export const Cassette = memo(function Cassette({ width, title, detail, played = 0.15, spinning, rewinding = false, style, reels }: Props) {
  const theme = useTheme();
  const look = style ?? theme.cassette;
  const face = cassetteFace(look.id);
  const reduceMotion = useReducedMotion();
  const animateReels = !!spinning && !reduceMotion;
  const unit = width / CASSETTE_WIDTH;
  const height = unit * CASSETTE_HEIGHT;
  // Each reel's speed follows how much tape it holds; the motor eases every change, so the steps never show.
  const position = Math.round(played * 64) / 64;
  const reverse = rewinding && !reduceMotion;
  const leftDrive = useReel(reelPeriod(position, false), animateReels, reverse, reduceMotion || !!reels);
  const rightDrive = useReel(reelPeriod(position, true), animateReels, reverse, reduceMotion || !!reels);
  const left = reels?.[0] ?? leftDrive;
  const right = reels?.[1] ?? rightDrive;
  const leftTurn = useAnimatedStyle(() => ({ transform: [{ rotate: `${-left.get()}deg` }] }));
  const rightTurn = useAnimatedStyle(() => ({ transform: [{ rotate: `${-right.get()}deg` }] }));
  // Tape wound in steps of 1%: only the two packs change size.
  const wound = Math.round(played * 100) / 100;
  const { placed } = useCharms();
  const personal = !style && !reels && (title !== 'Lettersplus' || detail !== 'C·365');
  const hubs = personal ? placed.find((a) => a.design === 18) : undefined;
  const hubR = hubRadius(look.id);
  const branded = title === 'Lettersplus';
  const pictures = CASSETTE_PICTURES[look === LOVE_CASSETTE_PEARL ? 'love-pearl' : look.id];
  const packs = reelRadii(wound);
  const label = face.label;
  const name = cassetteNameBox(face);
  const titleStyle = { handwriting: face.handwriting, size: face.handwriting ? 9 : 6.5 };
  const titleWidth = label.width - 7 - (detail ? 17 : 0);
  const light = isLight(look.label);
  // A love tape: hearts drift up from the reels while it plays, and it starts with a heartbeat.
  const loving = look.id === 'love' && !reels && animateReels && !rewinding;
  useEffect(() => {
    if (loving && width >= 110) heartbeatHaptic();
  }, [loving, width]);

  return (
    <View style={{ width, height, borderRadius: face.corner * unit, boxShadow: `0px ${unit * 1.4}px ${unit * 3}px rgba(0,0,0,0.36)` }}>
      {/* From the back: what lies inside, the wound tape, the hubs, then the shell with its glass and its shadow over them. */}
      {look.clear ? (
        <>
          <Image source={CLEAR_INSIDE} style={StyleSheet.absoluteFill} contentFit="fill" />
          {CASSETTE_HUB_X.map((_, i) => {
            const strand = tapeStrand(i === 0 ? 'left' : 'right', packs[i] ?? 9);
            return <View key={i} style={{ position: 'absolute', left: strand.x * unit, top: strand.y * unit, width: strand.length * unit, height: 0.7 * unit, backgroundColor: STRAND, transformOrigin: 'left', transform: [{ rotate: `${strand.angle}deg` }] }} />;
          })}
          <View style={{ position: 'absolute', left: CASSETTE_GUIDES[0] * unit, width: (CASSETTE_GUIDES[1] - CASSETTE_GUIDES[0]) * unit, top: 56.6 * unit, height: 0.7 * unit, backgroundColor: STRAND }} />
        </>
      ) : (
        <View style={{ position: 'absolute', left: (face.window.x - 1) * unit, top: (face.window.y - 1) * unit, width: (face.window.width + 2) * unit, height: (face.window.height + 2) * unit, borderRadius: face.window.radius * unit, backgroundColor: WELL, overflow: 'hidden' }}>
          <Image source={DARK_INSIDE} contentFit="fill" style={{ position: 'absolute', left: (1 - face.window.x) * unit, top: (1 - face.window.y) * unit, width, height }} />
        </View>
      )}
      {CASSETTE_HUB_X.map((cx, i) => {
        const r = (packs[i] ?? 9) * unit;
        const box = CASSETTE_PACK_BOX * unit;
        return (
          <View key={cx} style={{ position: 'absolute', left: cx * unit - r, top: CASSETTE_HUB_Y * unit - r, width: r * 2, height: r * 2, borderRadius: r, overflow: 'hidden' }}>
            <Image source={CASSETTE_PACK} contentFit="fill" style={{ position: 'absolute', left: r - box / 2, top: r - box / 2, width: box, height: box }} />
          </View>
        );
      })}
      {CASSETTE_HUB_X.map((cx, i) => {
        const half = hubs ? hubR : HUB_BOX / 2;
        return (
          <Animated.View key={cx} pointerEvents="none" style={[{ position: 'absolute', left: (cx - half) * unit, top: (CASSETTE_HUB_Y - half) * unit }, i === 0 ? leftTurn : rightTurn]}>
            {hubs ? <CharmHub item={hubs} size={hubR * 2 * unit} /> : <Image source={pictures.hub} contentFit="fill" style={{ width: HUB_BOX * unit, height: HUB_BOX * unit }} />}
          </Animated.View>
        );
      })}
      <Image source={theme.dark ? pictures.night : pictures.shell} style={StyleSheet.absoluteFill} contentFit="fill" />
      {personal && <CharmLayer category={3} width={width} height={height} excludeReels />}
      {look.id === 'love' && !reels && width >= 110 ? <RisingHearts width={width} height={height} color={look.wax} playing={loving} /> : null}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {/* Our own name is cut into the material (scripts/blender/cassette.py), in the letters of the opening screen; any other title is written live. */}
        {branded ? (
          <Image source={theme.dark ? pictures.nameNight : pictures.name} contentFit="fill" style={{
            position: 'absolute', left: (name.x - CASSETTE_NAME_ROOM) * unit, top: (name.y - CASSETTE_NAME_ROOM) * unit,
            width: (name.width + 2 * CASSETTE_NAME_ROOM) * unit, height: (name.height + 2 * CASSETTE_NAME_ROOM) * unit,
          }} />
        ) : (
          <View style={{
            position: 'absolute', left: (label.x + 3.2) * unit, top: label.y * unit,
            width: titleWidth * unit, height: 13.5 * unit, justifyContent: 'center',
          }}>
            <Engraved unit={unit} light={light} numberOfLines={1} adjust minimumFontScale={0.72} style={[
              titleStyle.handwriting ? theme.typography.hand : theme.typography.stamp,
              { color: look.ink, fontSize: titleStyle.size * unit, lineHeight: 11.5 * unit, letterSpacing: 0, paddingRight: unit },
            ]}>{title}</Engraved>
          </View>
        )}
        {/* Nothing beside our name: its foot already says "365 days". */}
        {detail && !branded ? (
          <View style={{ position: 'absolute', right: (100 - label.x - label.width + 3) * unit, top: (label.y + 4.4) * unit, width: 16 * unit }}>
            <Engraved unit={unit} light={light} numberOfLines={1} adjust style={[
              theme.typography.stamp,
              { textAlign: 'right', color: look.ink, fontSize: 3.9 * unit, lineHeight: 5.8 * unit, letterSpacing: 0, paddingRight: 0 },
            ]}>{detail}</Engraved>
          </View>
        ) : null}
      </View>
    </View>
  );
});
