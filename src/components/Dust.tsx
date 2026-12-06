import { Canvas, Fill, ImageShader, Shader, Skia, type SkImage } from '@shopify/react-native-skia';
import { StyleSheet } from 'react-native';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

/**
 * The picture crumbling to dust, worked out on the GPU for every pixel (no per-grain work on the phone's UI thread):
 * the picture is cut into small grains; a ragged front sweeps across it from the left, and each grain it reaches drifts
 * up and to the right along a gently curving breeze, shrinking and fading to nothing. Every grain follows the same
 * curve (only how far it has got differs), so for each pixel the shader can walk back along the curve and find the
 * grain, if any, that has drifted onto it.
 */
const SKSL = `
uniform shader image;
uniform float t;
uniform float2 size;
uniform float grain;

const float SWEEP = 0.55;
const float DRIFT = 190.0;
const int STEPS = 30;

float hash(float2 c, float s) { return fract(sin(dot(c, float2(12.9898, 78.233)) + s * 37.719) * 43758.5453); }

// The breeze: up and to the right, swaying side to side as it goes.
float2 path(float s) {
  float2 dir = float2(0.6, -0.8);
  float2 side = float2(0.8, 0.6);
  return dir * s + side * (12.0 * sin(s / 38.0));
}

half4 main(float2 p0) {
  // Drawn at a third of the size and scaled up (dust is soft): back to the page's own units.
  float2 p = p0 * 3.0;
  float step = DRIFT / float(STEPS - 1);
  for (int k = 0; k < STEPS; k++) {
    float s = float(k) * step;
    float2 q = p - path(s);
    // Walking back along the breeze goes left, to grains the front reached earlier: once even the latest of them
    // has blown away, nothing further back can be here.
    if (SWEEP * (0.72 * (q.x / size.x) + 0.28) < t - (1.0 - SWEEP)) { break; }
    // Grains the front hasn't reached yet haven't moved: they can only be where they started.
    if (k > 0 && SWEEP * 0.72 * (q.x / size.x) > t) { continue; }
    if (q.x < 0.0 || q.y < 0.0 || q.x > size.x || q.y > size.y) { continue; }
    float2 cell = floor(q / grain);
    float2 c = (cell + 0.5) * grain;
    // When the front reaches this grain: left to right, a little lower first, ragged.
    float at = SWEEP * (0.72 * (c.x / size.x) + 0.12 * (1.0 - c.y / size.y) + 0.16 * hash(cell, 1.0));
    float local = clamp((t - at) / (1.0 - SWEEP), 0.0, 1.0);
    float e = local * local * (3.0 - 2.0 * local);
    float travel = e * DRIFT * (0.55 + 0.45 * hash(cell, 2.0));
    float2 at2 = c + path(travel);
    float half_ = grain * 0.5 * (1.0 - e);
    float2 d = p - at2;
    if (abs(d.x) <= half_ && abs(d.y) <= half_) {
      float shrink = max(1.0 - e, 0.05);
      half4 col = image.eval(c + d / shrink);
      return col * half(1.0 - e * e);
    }
  }
  return half4(0.0);
}
`;
const effect = Skia.RuntimeEffect.Make(SKSL);

/** The size of one grain (dp). */
const GRAIN = 6;

/**
 * A picture of the page turning to dust, the way people turn to ash in a snap, as `progress` runs 0 → 1.
 */
export function Dust({ image, width, height, progress }: { image: SkImage; width: number; height: number; progress: SharedValue<number> }) {
  const uniforms = useDerivedValue(() => ({ t: progress.get(), size: [width, height], grain: GRAIN }));
  if (!effect) return null;
  return (
    // A third of the size, scaled up: a ninth of the pixels for the GPU to work out.
    <Canvas pointerEvents="none" style={[StyleSheet.absoluteFill, { width: width / 3, height: height / 3, transformOrigin: 'top left', transform: [{ scale: 3 }] }]}>
      <Fill>
        <Shader source={effect} uniforms={uniforms}>
          <ImageShader image={image} fit="fill" rect={{ x: 0, y: 0, width, height }} />
        </Shader>
      </Fill>
    </Canvas>
  );
}
