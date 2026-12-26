import { AlphaType, Canvas, ColorType, Fill, FilterMode, Group, Path, Image as SkiaImage, ImageShader, MipmapMode, rect, rrect, Shader, Skia, TileMode, useClock, useImage, type SkImage } from '@shopify/react-native-skia';
import { memo, useEffect, useMemo, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { useDerivedValue, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { AIR, AIR_SIZE, caseUniforms, unkeep, FALLS, FAR_SIZE, FAR_SKY, lyingSnow, OUTSIDE, paneRects, RAIN, snowColors, WINDOW_CASE, type CaseLook, type Standing, type WindowState } from '../../lib/windowLight';
import { useTheme } from '../../theme';
import { usePageActive } from '../PageActive';
import { pagerPosition } from '../pagerPosition';

const make = (source: string) => Skia.RuntimeEffect.Make(source);
const air = make(AIR);
const farSky = make(FAR_SKY);
const windowCase = make(WINDOW_CASE);
const rainOnGlass = make(RAIN);
const outside = make(OUTSIDE);

/** One tree through the year (`scripts/blender/window-tree.py`), and the moon's own face (`moon.py`). */
const TREES = {
  spring: require('../../../assets/window/spring.webp'), summer: require('../../../assets/window/summer.webp'),
  autumn: require('../../../assets/window/autumn.webp'), winter: require('../../../assets/window/winter.webp'),
  snow: require('../../../assets/window/snow.webp'),
};
const MOON = require('../../../assets/window/moon.webp');

interface Painted { view: SkImage; far: SkImage }

function pass(effect: NonNullable<typeof air>, uniforms: number[], under: SkImage[], w: number, h: number): SkImage | null {
  const surface = Skia.Surface.MakeOffscreen(w, h);
  if (!surface) return null;
  const paint = Skia.Paint();
  paint.setShader(under.length
    ? effect.makeShaderWithChildren(uniforms, under.map((image) => image.makeShaderOptions(TileMode.Clamp, TileMode.Clamp, FilterMode.Linear, MipmapMode.None)))
    : effect.makeShader(uniforms));
  surface.getCanvas().drawRect(rect(0, 0, w, h), paint);
  surface.flush();
  return surface.makeImageSnapshot();
}

/** Air, then the sky as the shelves see it, then the case: a picture that is then only shown. Null if this phone can't draw it. */
function paintCase(width: number, height: number, shelves: readonly (readonly [number, number])[], diaries: readonly Standing[], light: WindowState, look: CaseLook, tree: SkImage, moon: SkImage): Painted | null {
  if (!air || !farSky || !windowCase) return null;
  try {
    const scale = PixelRatio.get();
    const uniforms = caseUniforms({ width, height, scale, shelves, diaries, light, look, tree: [tree.width(), tree.height()], moon: [moon.width(), moon.height()] });
    const airMap = pass(air, [...AIR_SIZE, ...light.sun, light.sunAlt], [], ...AIR_SIZE);
    const far = airMap && pass(farSky, uniforms, [airMap, moon], ...FAR_SIZE);
    const view = airMap && far && pass(windowCase, uniforms, [far, tree, airMap, moon], Math.round(width * scale), Math.round(height * scale));
    // Out of the graphics chip's own memory, so the screen's thread can show them.
    const kept = view?.makeNonTextureImage();
    const keptFar = far?.makeNonTextureImage();
    return kept && keptFar ? { view: kept, far: keptFar } : null;
  } catch {
    return null;
  }
}

/**
 * The inside of the year diaries' case with a real window for its back (the user's idea, 2026-12-23): the sky over the person now, sun and
 * moon where they are, and every shelf lit from it (`lib/windowLight.ts`). Painted again only when the light has moved, so at rest it is a
 * picture. Only the tree and the weather move, and only while its page is in front.
 */
export const WindowCase = memo(function WindowCase({ width, height, shelves, diaries, light, onSky }: {
  width: number; height: number;
  /** Each shelf's top and the front of its board (dp, from the inside's top). */
  shelves: readonly (readonly [number, number])[];
  diaries: readonly Standing[];
  light: WindowState;
  /** The sky's own light (linear), once it is painted: what else stands in the case is lit by it too. */
  onSky?: (sky: [number, number, number]) => void;
}) {
  const { shelf } = useTheme();
  const tree = useImage(TREES[light.weather.snow > 0 ? 'snow' : light.season]);
  const moon = useImage(MOON);
  const [painted, setPainted] = useState<Painted | null>(null);
  const key = JSON.stringify([width, height, shelves, diaries]);
  useEffect(() => {
    if (!tree || !moon) return;
    const id = requestAnimationFrame(() => {
      const next = paintCase(width, height, shelves, diaries, light, { timber: shelf.timber, bars: shelf.bars, metal: shelf.metal }, tree, moon);
      setPainted(next);
      const middle = next?.far.readPixels(FAR_SIZE[0] / 2, FAR_SIZE[1] / 2, { width: 1, height: 1, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul });
      if (middle) onSky?.(unkeep(middle));
    });
    return () => cancelAnimationFrame(id);
    // `key` stands for the measures (new arrays every time).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, light, shelf.timber, shelf.bars, shelf.metal, tree, moon]);
  const image = painted?.view ?? null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: shelf.lining }]}>
      {image ? <Canvas style={StyleSheet.absoluteFill}><SkiaImage image={image} x={0} y={0} width={width} height={height} fit="fill" /></Canvas> : null}
      {painted && tree ? <Outside width={width} height={height} shelves={shelves} far={painted.far} tree={tree} light={light} /> : null}
    </View>
  );
});

/** What moves outside: the tree, what falls past it, rain on the glass; and snow lying still on the bars. */
function Outside({ width, height, shelves, far, tree, light }: { width: number; height: number; shelves: readonly (readonly [number, number])[]; far: SkImage; tree: SkImage; light: WindowState }) {
  const active = usePageActive();
  const still = useReducedMotion();
  const { snow, wind } = light.weather;
  const { panes, lying } = useMemo(() => {
    const rects = paneRects(width, shelves);
    const path = Skia.PathBuilder.Make();
    for (const [x, y, w, h] of rects) path.addRRect(rrect(rect(x, y, w, h), 0.5, 0.5));
    return { panes: path.detach(), lying: snow > 0 ? lyingSnow(rects, wind) : '' };
  }, [width, shelves, snow, wind]);
  const Weather = active && !still ? Moving : Still;
  return (
    <Canvas style={StyleSheet.absoluteFill}>
      <Group clip={panes}><Weather width={width} height={height} far={far} tree={tree} light={light} /></Group>
      {lying ? <><Path path={lying} color={snowColors(light)[1]} /><Group transform={[{ translateY: -0.9 }]}><Path path={lying} color={snowColors(light)[0]} /></Group></> : null}
    </Canvas>
  );
}

interface WeatherProps { width: number; height: number; far: SkImage; tree: SkImage; light: WindowState }
const FROM_S = 40;
/** Leaves and flakes move slowly enough for this many pictures a second; drawing each of the screen's 120 made it work four times as hard for the same sight. */
const PICTURES = 24;
const small = { filter: FilterMode.Linear, mipmap: MipmapMode.None };
const rainUniforms = (width: number, height: number, light: WindowState, time: number) => {
  'worklet';
  return { size: [width, height], scale: 1, time, ev: light.exposure, lamps: light.lamps, rain: light.weather.rain, sunDir: light.sun, sunAlt: light.sunAlt };
};
const outsideUniforms = (width: number, height: number, tree: readonly [number, number], light: WindowState, falls: number, time: number) => {
  'worklet';
  const { cloud, rain, snow, wind } = light.weather;
  return { size: [width, height], treeSize: [tree[0], tree[1]], scale: 1, time, ev: light.exposure, sunLight: light.sunLight, sunDir: light.sun, sunAlt: light.sunAlt, moonLit: light.moonLit, cloud, rain, snow, wind, falls };
};
type Uniforms = React.ComponentProps<typeof Shader>['uniforms'];
function Scene({ far, tree, light, out, drops }: Omit<WeatherProps, 'width' | 'height'> & { out: Uniforms; drops: Uniforms }) {
  const sky = <ImageShader image={far} fit="none" rect={{ x: 0, y: 0, width: FAR_SIZE[0], height: FAR_SIZE[1] }} sampling={small} />;
  return (
    <>
      {outside ? (
        <Fill>
          <Shader source={outside} uniforms={out}>
            {sky}
            <ImageShader image={tree} fit="none" rect={{ x: 0, y: 0, width: tree.width(), height: tree.height() }} sampling={small} />
          </Shader>
        </Fill>
      ) : null}
      {rainOnGlass && light.weather.rain > 0 ? <Fill><Shader source={rainOnGlass} uniforms={drops}>{sky}</Shader></Fill> : null}
    </>
  );
}
function Still(props: WeatherProps) {
  const { width, height, tree, light } = props;
  return <Scene {...props} out={outsideUniforms(width, height, [tree.width(), tree.height()], light, FALLS[light.season], FROM_S)} drops={rainUniforms(width, height, light, FROM_S)} />;
}
function Moving(props: WeatherProps) {
  const { width, height, tree, light } = props;
  const clock = useClock();
  const held = useSharedValue(0);
  // It holds still while the pages slide, so nothing competes with the thumb.
  const time = useDerivedValue(() => {
    const at = pagerPosition.get();
    const now = Math.floor((clock.get() / 1000) * PICTURES) / PICTURES;
    if (Math.abs(at - Math.round(at)) < 0.002) held.set(now);
    return held.get();
  });
  const size = [tree.width(), tree.height()] as const;
  const falls = FALLS[light.season];
  const out = useDerivedValue(() => outsideUniforms(width, height, size, light, falls, FROM_S + time.get()));
  const drops = useDerivedValue(() => rainUniforms(width, height, light, FROM_S + time.get()));
  return <Scene {...props} out={out} drops={drops} />;
}
