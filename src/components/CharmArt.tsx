import { memo, useEffect, useMemo, type ReactNode } from 'react';
import { View } from 'react-native';
import { G, SvgAst, parse, type XmlAST } from 'react-native-svg';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useCharms } from '../hooks/useCharms';
import { usePageActive } from './PageActive';
import { allDefs, artwork, crops, type NecklaceShape } from '../lib/charmArtwork';
import type { Charm } from '../lib/charmCollection';
import { filmTone, PORTRAIT_OPTIONS, type Portrait } from '../lib/portrait';
import { artTree, SKIN, HAIR } from './scrapbook/FilmPortrait';
import { svgMarkup } from './scrapbook/portraitImage';

// Keep the static artwork cached. Only the moving SVG group updates on the UI thread.
const MovingGroup = Animated.createAnimatedComponent(G);
function Motion({ children, motion, seconds }: { children?: ReactNode; motion?: string; seconds?: string }) {
  const phase = useSharedValue(0);
  const reduce = useReducedMotion();
  // A moving charm redraws its whole SVG every frame: hold still while its page is hidden (as the bunny does).
  const active = usePageActive();
  useEffect(() => {
    if (reduce || !active) return;
    phase.set(withRepeat(withTiming(2 * Math.PI, { duration: Number(seconds) * 1000, easing: Easing.linear }), -1));
    return () => cancelAnimation(phase);
  }, [reduce, active, phase, seconds]);
  const animatedProps = useAnimatedProps(() => {
    const t = phase.get();
    const a = motion === 'turn' ? t : 0;
    const c = Math.cos(a),
      s = Math.sin(a);
    return {
      opacity: motion === 'glint' ? 0.62 + 0.36 * Math.cos(t) : 1,
      matrix: [motion === 'flutter' ? 0.76 + 0.24 * Math.cos(t) : c, s, -s, c, 0, 0],
    };
  });
  return reduce ? <G>{children}</G> : <MovingGroup animatedProps={animatedProps}>{children}</MovingGroup>;
}
function attachMotion(node: XmlAST): XmlAST {
  // The parser types Tag as the union of every SVG element, including stops.
  // Only our own tagged groups carry motion and seconds.
  if (node.tag === 'g' && node.props.motion) node.Tag = Motion as XmlAST['Tag'];
  for (const child of node.children) if (typeof child !== 'string') attachMotion(child);
  return node;
}
function Drawing({ xml, size, animate = true }: { xml: string; size?: number; animate?: boolean }) {
  const ast = useMemo(
    () => parse(animate ? xml : xml.replace(/ motion="\w+" seconds="[.\d]+"/g, ''), animate ? attachMotion : undefined),
    [xml, animate],
  );
  return (
    <SvgAst
      ast={ast}
      override={{
        width: size ?? '100%',
        height: size ?? '100%',
        pointerEvents: 'none',
        preserveAspectRatio: size ? 'xMidYMid meet' : 'none',
      }}
    />
  );
}

function drawing(item: Charm, p: Portrait, shape?: NecklaceShape) {
  const { design, progress, edition, stage } = item;
  let face = '';
  const skin = filmTone(p.film, SKIN[p.skin] ?? SKIN[5]!);
  if (design === 9 || design === 22) {
    face = '<g transform="translate(1.6 4.5) scale(.95)">' + svgMarkup(artTree({ p, uid: 'charmPortrait' })).join('') + '</g>';
    if (design === 9 || stage < 4)
      face = face.replaceAll(skin, '#C68E66').replaceAll(filmTone(p.film, HAIR[p.hairColor] ?? HAIR[0]!), '#1E1712');
  }
  return artwork(design, progress, edition, stage, face, shape)
    .replace('>2026<', '>' + item.year + '<')
    .replace('#c6895e', skin);
}
const definitions = allDefs.match(/<(linearGradient|radialGradient|clipPath)\b[^>]*>[\s\S]*?<\/\1>/g) ?? [];
function documentFor(body: string, box: string) {
  const defs = definitions.filter((def) => body.includes('url(#' + def.match(/id="([^"]+)"/)?.[1] + ')')).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + box + '"><defs>' + defs + '</defs>' + body + '</svg>';
}

export const CharmArt = memo(function CharmArt({ item, size, box }: { item: Charm; size: number; box?: string }) {
  const { portrait } = useCharms();
  const xml = useMemo(() => documentFor(drawing(item, portrait), box ?? crops[item.design]!), [item, portrait, box]);
  return <Drawing xml={xml} size={size} animate={!box && size >= 60} />;
});

/**
 * The necklace worn: from the sides of the neck at the collar, hanging onto the chest, as the 1.7.0 necklace did.
 * Charm units are 4 to a unit of the film (x 0 at 132, y 0 at 26); the person is drawn at translate(1.6 4.5) scale(.95)
 * on a full portrait and translate(-3.2 3) scale(1.1) on a small one (FilmPortrait's `small`), whose strokes and
 * stones are drawn heavier so the chain still reads at Home's 64-72 px. A scarf takes the collar: it hangs lower.
 */
function necklaceOn(p: Portrait, small: boolean, scarf: boolean): NecklaceShape {
  const neck = ({ slim: 7, medium: 8.5, broad: 10.5 } as Record<string, number>)[PORTRAIT_OPTIONS.build[p.build] ?? ''] ?? 8.5;
  const [dx, dy, k] = small ? [-3.2, 3, 1.1] : [1.6, 4.5, 0.95];
  const film = (x: number, y: number) => [132 + 4 * (dx + k * x), 26 + 4 * (dy + k * y)] as const;
  const [left, collar] = film(32 - neck / 2 - 1.2, 48.6 + (scarf ? 2 : 0));
  const [cx] = film(32, 0);
  const w = cx - left;
  return { cx, w, y0: collar, h: 4 * k * 4.4, line: small ? 1.5 : 0.75, bead: (w / 39) * (small ? 1.5 : 1.1) };
}

const order = [11, 8, 6, 7, 9, 10, 15, 12, 13, 14, 16, 17, 23, 19, 21, 20, 18, 22];
export function CharmLayer({
  category,
  width,
  height,
  tilted = false,
  items,
  excludeReels = false,
}: {
  category: 1 | 2 | 3;
  width: number;
  height: number;
  tilted?: boolean;
  items?: Charm[];
  excludeReels?: boolean;
}) {
  const { placed, portrait } = useCharms();
  const xml = useMemo(() => {
    const picked = (items ?? placed).filter((a) => a.category === category && !(excludeReels && a.design === 18));
    if (!picked.length) return null;
    const body = order
      .map((i) => {
        const item = picked.find((a) => a.design === i);
        if (!item) return '';
        let transform = '';
        if (i === 19 || i === 21) transform = 'translate(0 -20) scale(1 1.035)';
        if (i === 18) transform = 'translate(22.6 16) scale(.913)';
        if (i === 20) transform = 'translate(43 186) scale(.77 .71)';
        if (i === 22) transform = 'translate(97 152) scale(.8)';
        if (i === 17) transform = 'translate(76 47) scale(.8)';
        if (category === 2 && !tilted && height < 90 && i !== 17 && i !== 12)
          transform = 'translate(260 155) scale(1.14) translate(-260 -155) ' + transform;
        const art =
          i === 12 ? drawing(item, portrait, necklaceOn(portrait, height < 90 && !tilted, picked.some((a) => a.design === 15))) : drawing(item, portrait);
        return transform ? '<g transform="' + transform + '">' + art + '</g>' : art;
      })
      .join('');
    // Give the pen, case and kitten a margin beyond the original object.
    const box =
      category === 1 ? '86.75 -30 331.5 390' : category === 3 ? '-40 -37 600 378' : tilted ? '50 -64 420 468' : '68 -46 384 432';
    return documentFor(tilted ? '<g transform="rotate(4 260 170)">' + body + '</g>' : body, box);
  }, [items, placed, category, portrait, tilted, height, excludeReels]);
  if (!xml) return null;
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: -width / 4, top: -height / 4, width: width * 1.5, height: height * 1.5 }}
    >
      <Drawing xml={xml} />
    </View>
  );
}
