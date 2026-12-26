import { memo, useEffect, useMemo, type ReactNode } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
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
import { allDefs, artwork } from '../lib/charmArtwork';
import { coverPlaces, DIARY_BOX, pinsAt, PINS } from '../lib/charmPlaces';
import { inTapeOrder, reelArt, TAPE, tapeCharm, TAPE_CLOSE } from '../lib/charmTape';
import { dressedFor, inOrder, onStamp, WORN, wornCharm, WORN_CLOSE } from '../lib/charmWorn';
import type { Charm } from '../lib/charmCollection';
import { filmTone, type Portrait } from '../lib/portrait';
import type { CassetteStyle } from '../theme/cassettes';
import { useTheme } from '../theme';
import { CharmPicture } from './CharmPicture';
import { artTree, HAIR, SKIN, TOPS } from './scrapbook/FilmPortrait';
import { svgMarkup, type Worn } from './scrapbook/portraitImage';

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
/** Drawn again only when the drawing itself changes: the charms are read again as Home opens, and that held up the camera for ~25 ms (2026-12-25). */
const Drawing = memo(function Drawing({ xml, size, animate = true }: { xml: string; size?: number; animate?: boolean }) {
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
});

/** The person's portrait in the charm's own colors: pressed into the wax, or printed on the sticker. */
function faceOn({ design, stage }: Charm, p: Portrait) {
  const skin = filmTone(p.film, SKIN[p.skin] ?? SKIN[5]!);
  const face = `<g transform="translate(1.6 4.5) scale(.95)">${svgMarkup(artTree({ p, uid: 'charmPortrait' })).join('')}</g>`;
  return design === 9 || stage < 4 ? face.replaceAll(skin, '#C68E66').replaceAll(filmTone(p.film, HAIR[p.hairColor] ?? HAIR[0]!), '#1E1712') : face;
}
const definitions = allDefs.match(/<(linearGradient|radialGradient|clipPath)\b[^>]*>[\s\S]*?<\/\1>/g) ?? [];
const defsFor = (body: string) => definitions.filter((def) => body.includes('url(#' + def.match(/id="([^"]+)"/)?.[1] + ')')).join('');
function documentFor(body: string, box: string) {
  const defs = defsFor(body);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + box + '"><defs>' + defs + '</defs>' + body + '</svg>';
}

/** One charm on the character, in the portrait's units. */
const onPerson = (item: Charm, p: Portrait, scarf = false) =>
  wornCharm(item, p, { skin: filmTone(p.film, SKIN[p.skin] ?? SKIN[5]!), sleeve: filmTone(p.film, TOPS[p.topColor] ?? TOPS[0]!) }, {
    scarf, kitten: item.design === WORN.companion ? artwork(17, item.progress, item.edition, item.stage, '') : '',
  });
/** Every charm a person wears, in the portrait's units, held still: for pictures painted in one go. */
export function wornBy(p: Portrait, items: readonly Charm[]): Worn {
  const picked = items.filter((a) => a.category === 2);
  if (!picked.length) return { art: '', defs: '' };
  const scarf = picked.some((a) => a.design === WORN.scarf);
  const art = inOrder(picked).map((a) => onPerson(a, p, scarf)).join('').replace(/ motion="\w+" seconds="[.\d]+"/g, '');
  return { art, defs: defsFor(art) };
}
const onTape = (item: Charm, p: Portrait, look: CassetteStyle) =>
  tapeCharm(item, look.id, item.design === TAPE.sticker ? faceOn(item, p) : '', { dark: parseInt(look.label.slice(1, 3), 16) < 120 });

/** What a modelled charm can't hold in one picture for everyone: a pin for each day written, the year on the binding, your portrait in the wax, the light that moves. */
function detail(item: Charm, p: Portrait): { xml: string; moves: boolean } {
  const { design, stage, progress } = item;
  const [bx, by, w, h] = DIARY_BOX[design] ?? [0, 0, 100, 100];
  const line = PINS[design];
  let body = '';
  if (design === 11 && stage >= 2) body += `<text x="${COVER_LABEL.x}" y="${COVER_LABEL.y}" transform="rotate(-90 ${COVER_LABEL.x} ${COVER_LABEL.y})" text-anchor="middle" font-family="serif" font-weight="bold" font-size="${COVER_LABEL.size}" letter-spacing=".6" fill="#f3cf82">${item.year}</text>`;
  if (design === 9) body += `<g transform="translate(74.1 167) scale(.5)">${artwork(9, progress, item.edition, stage, faceOn(item, p))}</g>`;
  if (line) body += pinsAt(design, progress, stage).map(({ x, y }) => { const [cx, cy, r] = [bx + x * w, by + y * h, line.size * w]; return `<circle cx="${cx + r * 0.25}" cy="${cy + r * 0.45}" r="${r}" fill="#00000059"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="${line.tone}"/><circle cx="${cx - r * 0.3}" cy="${cy - r * 0.3}" r="${r * 0.36}" fill="#fff6d8"/>`; }).join('');
  if (design === 1) body += `<g motion="glint" seconds="3.6"><circle cx="${FLAME.x}" cy="${FLAME.y}" r="${FLAME.reach}" fill="url(#light)"/></g>`;
  if (design === 2 && stage === 4) body += `<g transform="translate(${DIAL.x} ${DIAL.y})"><g motion="turn" seconds="60"><path d="M0 3.4V-${DIAL.hand}" stroke="#a8362c" stroke-width=".7" stroke-linecap="round" fill="none"/></g><circle r="1.1" fill="#8f5a24"/></g>`;
  return { xml: body ? documentFor(body, `${bx} ${by} ${w} ${h}`) : '', moves: body.includes('motion=') };
}
/** The binding's label on the cover, the lantern's flame and the clock's dial in their pictures (of 100). */
const COVER_LABEL = { x: 22.6, y: 94, size: 6.4 } as const;
const FLAME = { x: 47.5, y: 50, reach: 26 } as const;
const DIAL = { x: 49.7, y: 47.3, hand: 15.5 } as const;

/** A modelled charm with its details, filling the box round it. `quiet`: small or in a crowd, where nothing moves and pins would be specks. */
function Modelled({ item, picture, by, quiet = false }: { item: Charm; picture?: number; by?: readonly number[]; quiet?: boolean }) {
  const { portrait } = useCharms();
  const lower = picture !== undefined && picture !== item.design;
  const { xml } = useMemo(() => (lower ? { xml: '' } : detail(item, portrait)), [item, portrait, lower]);
  return (
    <CharmPicture item={item} picture={picture} by={by}>
      {xml ? <View style={StyleSheet.absoluteFill}><Drawing xml={xml} animate={!quiet} /></View> : null}
    </CharmPicture>
  );
}

/**
 * A charm on its own, whole, in a size × size box: a shelf or diary charm as it was modelled, a character's or a cassette's as it is made for this person and
 * this cassette. `by`: the light on the shelf.
 */
export const CharmArt = memo(function CharmArt({ item, size, by, still = false }: { item: Charm; size: number; by?: readonly number[]; still?: boolean }) {
  const { portrait } = useCharms();
  const { cassette } = useTheme();
  const modelled = item.category < 2;
  const xml = useMemo(() => (modelled ? '' : item.category === 2 ? documentFor(onPerson(item, portrait), WORN_CLOSE[item.design]!) : documentFor(onTape(item, portrait, cassette), TAPE_CLOSE[item.design]!)), [modelled, item, portrait, cassette]);
  const quiet = still || size < 60;
  if (!modelled) return <Drawing xml={xml} size={size} animate={!quiet} />;
  const [, , w, h] = DIARY_BOX[item.design] ?? [0, 0, 1, 1];
  const k = size / Math.max(w, h);
  return (
    <View pointerEvents="none" style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: w * k, height: h * k }}><Modelled item={item} by={by} quiet={quiet} /></View>
    </View>
  );
});

/** A cassette's hub, turned by the reel it sits on: `size` across, its own middle in the middle. */
export const CharmHub = memo(function CharmHub({ item, size }: { item: Charm; size: number }) {
  const xml = useMemo(() => documentFor(reelArt(item.progress, item.edition, item.stage, false), '-42.5 -42.5 85 85'), [item]);
  return <Drawing xml={xml} size={size} animate={false} />;
});

/** The person as the charms they wear show them. */
export { dressedFor };

/** How far the cassette's case reaches past the shell, in the cassette's units (100 × 63). */
const TAPE_BOX = [-13, -11, 126, 85] as const;

/**
 * The charms where they belong, over the thing itself drawn at `width` × `height`: the diary's cover (1), the portrait's stamp (2, `tilted` as the maker shows
 * it; `person` when it isn't the saved one), a cassette (3). Nothing is stretched, and what a person wears never leaves their picture.
 */
export const CharmLayer = memo(function CharmLayer({ category, width, height, tilted = false, items, excludeReels = false, person }: {
  category: 1 | 2 | 3; width: number; height: number; tilted?: boolean; items?: Charm[]; excludeReels?: boolean; person?: Portrait;
}) {
  const { placed, portrait } = useCharms();
  const { cassette } = useTheme();
  const p = person ?? portrait;
  const picked = useMemo(() => (items ?? placed).filter((a) => a.category === category && !(excludeReels && a.design === TAPE.reels)), [items, placed, category, excludeReels]);
  const xml = useMemo(() => {
    if (!picked.length || category === 1) return null;
    if (category === 3) return documentFor(inTapeOrder(picked).map((a) => onTape(a, p, cassette)).join(''), TAPE_BOX.join(' '));
    // The stamp's own drawing of the person (FilmPortrait): small ones show the face larger.
    const { transform, window: [x, y, w, h] } = onStamp(height < 90 && !tilted);
    const scarf = picked.some((a) => a.design === WORN.scarf);
    const body = `<defs><clipPath id="stampWindow"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath></defs><g clip-path="url(#stampWindow)"><g transform="${transform}">${inOrder(picked).map((a) => onPerson(a, p, scarf)).join('')}</g></g>`;
    return documentFor(tilted ? `<g transform="rotate(4 32 36)">${body}</g>` : body, tilted ? '-3 -3 70 78' : '0 0 64 72');
  }, [picked, category, p, cassette, height, tilted]);
  if (category === 1)
    return (
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height }}>
        {coverPlaces(picked.map((a) => a.design), width, height).map(({ picture, design, ...at }) => (
          <View key={picture} style={{ position: 'absolute', ...at }}><Modelled item={picked.find((a) => a.design === design)!} picture={picture} quiet /></View>
        ))}
      </View>
    );
  if (!xml) return null;
  const u = width / 100;
  const at = category === 3 ? { left: TAPE_BOX[0] * u, top: TAPE_BOX[1] * u, width: TAPE_BOX[2] * u, height: TAPE_BOX[3] * u } : { left: 0, top: 0, width, height };
  return <View pointerEvents="none" style={{ position: 'absolute', ...at }}><Drawing xml={xml} animate={width * PixelRatio.get() > 160} /></View>;
});
