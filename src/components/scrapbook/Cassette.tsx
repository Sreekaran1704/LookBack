import { CharmArt, CharmLayer } from '../CharmArt';
import { RisingHearts } from './RisingHearts';
import { heartbeatHaptic } from '../../lib/haptics';
import { useCharms } from '../../hooks/useCharms';
import { memo, useEffect, useMemo } from 'react';
import { PixelRatio, StyleSheet, Text, View, type TextStyle } from 'react-native';
import Animated, { useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { reelSpeedStep, reelTarget } from '../../lib/reelMotor';
import { Canvas, Image, ImageSVG, Skia, type SkImage, type SkSVG } from '@shopify/react-native-skia';
import { useTheme, type CassetteStyle } from '../../theme';
import { cassetteArtwork, cassetteHub, cassetteSvgDocument } from '../../theme/cassetteArtwork';
import { CASSETTE_HEIGHT, CASSETTE_HUB_X, CASSETTE_HUB_Y, CASSETTE_WIDTH, cassetteBrand, cassetteFace, reelPeriod } from '../../theme/cassetteFaces';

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


const HUB_BOX = 14;

/**
 * The art is drawn by Skia from the same SVG (one native view, painted on the GPU). react-native-svg made a native view
 * of every element, ~150 a cassette, which cost ~70 ms each time one appeared. Parsed drawings are kept, so the same
 * cassette (same style, same tape wound) is parsed once.
 */
const parsed = new Map<string, SkSVG | null>();
/** The document's fixed pixel size (for the widget): without it, Skia scales the viewBox to the canvas. */
const FIXED_SIZE = ' width="400" height="252"';
const PARSED_MAX = 48;
function svgFor(xml: string): SkSVG | null {
  let svg = parsed.get(xml);
  if (svg === undefined) {
    svg = Skia.SVG.MakeFromString(xml);
    if (parsed.size >= PARSED_MAX) parsed.delete(parsed.keys().next().value as string);
    parsed.set(xml, svg);
  }
  return svg;
}

/**
 * The cassette's face painted once into a picture at its size on screen. Drawing the SVG itself re-ran all ~600 of its
 * shapes every time the view was drawn (~20 ms a cassette), and a card that is a texture redraws all of its cassettes
 * whenever anything in it changes. A picture is drawn for free. Kept per drawing and size (a few MB each, so few).
 */
const painted = new Map<string, SkImage | null>();
const PAINTED_MAX = 16;
function paintedFor(xml: string, width: number, height: number): SkImage | null {
  const scale = PixelRatio.get();
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const key = `${w}x${h}|${xml}`;
  let image = painted.get(key);
  if (image === undefined) {
    image = null;
    const svg = svgFor(xml);
    const surface = svg ? Skia.Surface.MakeOffscreen(w, h) ?? Skia.Surface.Make(w, h) : null;
    if (svg && surface) {
      surface.getCanvas().drawSvg(svg, w, h);
      surface.flush();
      image = surface.makeImageSnapshot().makeNonTextureImage();
    }
    if (painted.size >= PAINTED_MAX) painted.delete(painted.keys().next().value as string);
    painted.set(key, image);
  }
  return image;
}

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
  const ownHubs = !!reels || (spinning !== undefined && !reduceMotion && (width >= 110 || spinning));
  // Tape wound in steps of 1%: a recording redraws 100 times a minute at most, and those drawings are kept.
  const wound = Math.round(played * 100) / 100;
  const { placed } = useCharms();
  const personal = !style && !reels && (title !== 'LookBack' || detail !== 'C·365');
  const hubs = personal ? placed.find((a) => a.design === 18) : undefined;
  const branded = title === 'LookBack';
  const artworkXml = useMemo(() => cassetteSvgDocument(cassetteArtwork(look, wound, !ownHubs, branded)).replace(FIXED_SIZE, ''), [look, wound, ownHubs, branded]);
  // While recording the tape winds in 1% steps: one new picture every ~0.6 s, no more work than drawing it live.
  const picture = useMemo(() => paintedFor(artworkXml, width, height), [artworkXml, width, height]);
  const hub = useMemo(() => svgFor(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${HUB_BOX} ${HUB_BOX}">${cassetteHub(look, HUB_BOX / 2, HUB_BOX / 2)}</svg>`), [look]);
  const label = face.label;
  const brand = branded ? cassetteBrand(look.id) : null;
  const titleStyle = brand ?? { handwriting: face.handwriting, size: face.handwriting ? 9 : 6.5 };
  const titleWidth = look.id === 'ivory' || look.id === 'love' ? 60 : label.width - 7 - (detail ? 16 : 0);
  const light = isLight(look.label);
  // A love tape: hearts drift up from the reels while it plays, and it starts with a heartbeat.
  const loving = look.id === 'love' && !reels && animateReels && !rewinding;
  useEffect(() => {
    if (loving && width >= 110) heartbeatHaptic();
  }, [loving, width]);

  return (
    <View style={{ width, height, borderRadius: face.corner * unit, boxShadow: `0px ${unit * 1.4}px ${unit * 3}px rgba(0,0,0,0.36)` }}>
      <Canvas style={{ width, height }} pointerEvents="none">
        {picture
          ? <Image image={picture} x={0} y={0} width={width} height={height} fit="fill" />
          : <ImageSVG svg={svgFor(artworkXml)} x={0} y={0} width={width} height={height} />}
      </Canvas>
      {ownHubs || hubs ? CASSETTE_HUB_X.map((cx, i) => (
        <Animated.View key={cx} pointerEvents="none" style={[{
          position: 'absolute', left: (cx - (hubs ? 10 : HUB_BOX / 2)) * unit, top: (CASSETTE_HUB_Y - (hubs ? 10 : HUB_BOX / 2)) * unit,
        }, i === 0 ? leftTurn : rightTurn]}>
          {hubs ? <CharmArt item={hubs} size={20 * unit} box="125 112 86 86" /> : <Canvas style={{ width: HUB_BOX * unit, height: HUB_BOX * unit }}>
            <ImageSVG svg={hub} x={0} y={0} width={HUB_BOX * unit} height={HUB_BOX * unit} />
          </Canvas>}
        </Animated.View>
      )) : null}
      {personal && <CharmLayer category={3} width={width} height={height} excludeReels />}
      {look.id === 'love' && !reels && width >= 110 ? <RisingHearts width={width} height={height} color={look.accent} playing={loving} /> : null}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={{
          position: 'absolute', left: (label.x + 3.2) * unit, top: label.y * unit,
          width: titleWidth * unit, height: 13.5 * unit, justifyContent: 'center',
        }}>
          <Engraved unit={unit} light={light} numberOfLines={1} adjust minimumFontScale={0.72} style={[
            titleStyle.handwriting ? theme.typography.hand : theme.typography.stamp,
            { color: look.ink, fontSize: titleStyle.size * unit, lineHeight: 11.5 * unit, letterSpacing: 0, paddingRight: unit },
          ]}>{title}</Engraved>
        </View>
        {detail ? (
          <View style={{ position: 'absolute', right: (100 - label.x - label.width + 3) * unit, top: (label.y + 4.4) * unit, width: (look.id === 'ivory' || look.id === 'love' ? 17 : 15) * unit }}>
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
