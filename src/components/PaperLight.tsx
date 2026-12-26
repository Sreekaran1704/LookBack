import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { useDerivedValue, useFrameCallback, useReducedMotion, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { StyleSheet, View } from 'react-native';
import { mixHex, PAPER_CHOICES } from '../theme';

/** Light has no edges, so it is drawn small and stretched: a sixteenth of the work. */
const SHRINK = 4;

const LIGHT = Skia.RuntimeEffect.Make(`
uniform float2 size;
uniform float2 center;
uniform float time;
uniform float power;
uniform float focus;
uniform float ring;
uniform float ringPower;
uniform float3 c0; uniform float3 c1; uniform float3 c2; uniform float3 c3;

half4 main(float2 p) {
  float2 uv = (p - center) / size.x;
  float d = length(uv);
  float T = time * 0.35;
  float2 q = uv * 1.7;
  q += 0.34 * float2(sin(q.y * 2.3 + T * 1.3), cos(q.x * 2.0 - T));
  q += 0.20 * float2(sin(q.y * 4.1 - T * 1.7 + 1.0), cos(q.x * 3.6 + T * 1.1));
  float w0 = pow(0.5 + 0.5 * sin(q.x * 2.4 + T), 4.0);
  float w1 = pow(0.5 + 0.5 * sin(q.y * 2.6 - T * 1.2 + 2.0), 4.0);
  float w2 = pow(0.5 + 0.5 * sin((q.x + q.y) * 2.1 + T * 0.8 + 4.0), 4.0);
  float w3 = pow(0.5 + 0.5 * sin((q.x - q.y) * 2.3 - T * 0.9 + 1.0), 4.0);
  // The even mix of all four stands in where none is strong, or it goes black there.
  float3 color = (c0 * w0 + c1 * w1 + c2 * w2 + c3 * w3 + (c0 + c1 + c2 + c3) * 0.015) / (w0 + w1 + w2 + w3 + 0.06);
  float swirl = 0.72 + 0.28 * sin(q.x * 3.0 + q.y * 2.0 + T * 2.0);
  float body = exp(-d * d * mix(2.6, 17.0, focus)) * swirl;
  float wave = exp(-pow((d - ring) * 7.0, 2.0)) * ringPower;
  float a = clamp(power * body + wave, 0.0, 0.92);
  return half4(half3(color * a), a);
}`);

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
/** Light is stronger than ink: the same hue, further from grey, or the mix of several turns to mud. */
const glow = (c: [number, number, number]) => {
  const grey = (c[0] + c[1] + c[2]) / 3;
  return c.map((v) => Math.min(1, Math.max(0, grey + (v - grey) * 2.1 + 0.06))) as [number, number, number];
};
const NAMES = ['ivory', 'tobacco', 'oxblood', 'navy'];
/** The light is the papers' own colors: Butter, Peach, Blush and Sky, between their tile and their printed dots. */
const COLORS = NAMES.map((n) => { const p = PAPER_CHOICES.find((x) => x.name === n) ?? PAPER_CHOICES[0]!; return glow(rgb(mixHex(p.dots, p.tile, 0.45))); });

export interface LightState {
  power: number;
  /** 0 = across the whole page, 1 = gathered in one place. */
  focus: number;
  /** A wave going out: how far (in screen widths) and how bright. */
  ring: number;
  ringPower: number;
}

/** Soft moving light in the papers' colors, round a point on the page. `state` is read on the UI thread every frame. */
export function PaperLight({ center, state }: { center: readonly [number, number]; state: SharedValue<LightState> }) {
  const { width, height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const w = Math.ceil(width / SHRINK);
  const h = Math.ceil(height / SHRINK);
  const time = useSharedValue(0);
  useFrameCallback((f) => { time.set(f.timeSinceFirstFrame / 1000); }, !reduce);
  const [cx, cy] = center;
  const [c0, c1, c2, c3] = COLORS as [number, number, number][];
  const uniforms = useDerivedValue(() => {
    const s = state.get();
    return { size: [w, h], center: [cx / SHRINK, cy / SHRINK], time: time.get(), power: s.power, focus: s.focus, ring: s.ring, ringPower: s.ringPower, c0: c0!, c1: c1!, c2: c2!, c3: c3! };
  });
  const place = useMemo(() => ({ position: 'absolute' as const, left: (width - w) / 2, top: (height - h) / 2, width: w, height: h, transform: [{ scale: SHRINK }] }), [width, height, w, h]);
  if (!LIGHT) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <Canvas style={place}><Fill><Shader source={LIGHT} uniforms={uniforms} /></Fill></Canvas>
    </View>
  );
}
