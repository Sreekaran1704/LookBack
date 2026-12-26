import type { ReactNode } from 'react';
import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { filmTone, PORTRAIT_OPTIONS, type Portrait } from '../../lib/portrait';
import { mixHex } from '../../theme';

/**
 * The options added on 2026-12-24, drawn exactly as `FilmPortrait` draws the rest: flat colour, a thin ink edge, a lighter strand or
 * a darker fold. The user turned down two redraws of the whole character that day ("the style in the app is nice, build on that"):
 * never change the style, only add to it. No hooks: these are also written out as markup and painted (`portraitImage.ts`), so only
 * the elements it knows (G, Path, Circle, Ellipse, Rect) may be used, and things are placed with `transform`, never `x` / `y` on a G.
 */
export type Inks = {
  t: (hex: string) => string;
  /** Skin, its shade, hair with its dark and light, the top's own colour with its dark and lights, ink and gold: all already toned. */
  sk: string; shade: string; hc: string; hcD: string; hcL: string;
  out: string; outD: string; outL: string; outL2: string; cov: string; covEdge: string; ink: string; gold: string; lip: string;
  /** The neck's sides and the shoulders' (they follow the build). */
  nl: number; nr: number; sl: number; sr: number;
  bodyClip: string;
};

const WHITE = '#FFFFFF';
const CREAM = '#F1E8D6';
const PEARL = '#F6F0E2';
const PEARL_EDGE = '#B9A98A';
const MOUTH_IN = '#6A2A2A';
const TONGUE = '#D98078';
const ROSE = '#B5404A';
const PETALS = ['#E0A0A8', '#F1E8D6', '#C8606A', '#E9C46A'];
const LEAF = '#5E7A58';

const F = (d: string, fill: string, opacity?: number) => <Path d={d} fill={fill} opacity={opacity} />;
const L = (d: string, stroke: string, width: number, opacity?: number) => <Path d={d} stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={opacity} />;
const dots = (pts: readonly (readonly number[])[], r: number, fill: string, opacity?: number) => pts.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={r} fill={fill} opacity={opacity} />);
const bloom = (x: number, y: number, r: number, petal: string, eye: string, key?: number) => (
  <G key={key} transform={`translate(${x} ${y})`}>
    {[0, 72, 144, 216, 288].map((a) => <Ellipse key={a} cx={0} cy={-r * 0.6} rx={r * 0.45} ry={r * 0.62} fill={petal} transform={`rotate(${a})`} />)}
    <Circle r={r * 0.32} fill={eye} />
  </G>
);
const bothSides = (one: (d: 1 | -1) => ReactNode) => <G>{([-1, 1] as const).map((d) => <G key={d} transform={d === 1 ? undefined : 'translate(64 0) scale(-1 1)'}>{one(d)}</G>)}</G>;

/** A plait hanging from (x, y): leaves of hair laid either side, a tie and a tuft at its end. */
function plait(i: Inks, x: number, y: number, links: number, w: number, lean = 0) {
  return (
    <G>
      {Array.from({ length: links }, (_, k) => {
        const s = 1 - (k / links) * 0.3;
        return (
          <G key={k} transform={`translate(${x + lean * k} ${y + k * w * 0.62}) scale(${s})`}>
            <Ellipse cx={-w * 0.24} cy={0} rx={w * 0.36} ry={w * 0.5} fill={i.hc} transform="rotate(-28)" />
            <Ellipse cx={w * 0.24} cy={0} rx={w * 0.36} ry={w * 0.5} fill={i.hc} transform="rotate(28)" />
            <Path d={`M${-w * 0.42} ${-w * 0.18} L0 ${w * 0.32} L${w * 0.42} ${-w * 0.18}`} stroke={i.hcD} strokeWidth={0.55} fill="none" />
          </G>
        );
      })}
      <G transform={`translate(${x + lean * links} ${y + links * w * 0.62})`}>
        <Path d={`M${-w * 0.2} 0 Q${-w * 0.36} ${w * 0.6} 0 ${w * 0.85} Q${w * 0.36} ${w * 0.6} ${w * 0.2} 0Z`} fill={i.hc} />
        <Rect x={-w * 0.26} y={-w * 0.18} width={w * 0.52} height={w * 0.3} rx={0.5} fill={i.gold} />
      </G>
    </G>
  );
}

export function moreFaces(kind: string): string | null {
  return kind === 'diamond' ? 'M32 14 C39 14 43.4 18.5 45.2 24 C46.6 28.5 46.4 31.5 44.6 35 C41.5 41 36 45.6 32 45.6 C28 45.6 22.5 41 19.4 35 C17.6 31.5 17.4 28.5 18.8 24 C20.6 18.5 25 14 32 14Z'
    : kind === 'strong jaw' ? 'M32 14 C42 14 45.8 20 45.8 28 C45.8 33 45.8 36 44.6 39 C43 43 38.5 46.4 35 46.4 L29 46.4 C25.5 46.4 21 43 19.4 39 C18.2 36 18.2 33 18.2 28 C18.2 20 22 14 32 14Z' : null;
}

/** A few lighter strands on the hair there already was, as Side part has always had. */
export function strands(kind: string, i: Inks): ReactNode {
  const d = ({
    crop: 'M21 19 Q23 13.6 29 12.6 M25 18 Q26.6 14.8 31 14.2', quiff: 'M24.4 13.6 Q28 7.6 38.6 7 M27.4 15.6 Q31.4 10.8 41 10.6 M31.6 16.6 Q36 13.8 42.6 14', mullet: 'M21 19 Q23 13.6 29 12.6 M19 36 Q18.8 42 20.6 47',
    bob: 'M20 24 Q21.6 14.6 30 12 M23.6 19 Q26 15.4 30.6 14.4 M16.6 32 Q16 39 18.6 43', waves: 'M20 23 Q21.6 14.6 30 11.8 M24 18.4 Q26.4 15 31 14 M15.6 34 Q15 43 17.2 49', long: 'M20 24 Q21.6 14.8 30 12 M24 18.6 Q26 15.4 30.6 14.2 M16 38 Q15.4 50 17.8 59 M48 38 Q48.4 48 47 57',
    ponytail: 'M20.6 19 Q23 13.4 30 12.4 M25 17.8 Q28 14.6 33 14.2 M48 26 Q52.4 33 50.4 43', bun: 'M21 19 Q24 13.4 30.4 12.2 M42.6 18.6 Q40 13.6 34.6 12.4 M28.4 8.6 Q29.6 5.6 32.6 5', 'top knot': 'M21 19 Q24 13.4 30.4 12.2 M42.6 18.6 Q40 13.6 34.6 12.4 M29.8 7.4 Q30.6 5.4 32.6 5', fade: 'M24 15.6 Q28 11.8 35 11.6 M26.6 17 Q30 14.4 36 14.2',
  } as Record<string, string>)[kind];
  return d ? L(d, i.hcL, 0.6, 0.75) : null;
}

export function moreBack(kind: string, i: Inks): ReactNode {
  switch (kind) {
    case 'curtain bangs': return <G>{F('M15 25 C12.6 38 13.6 46 13 53 C16 58 22 57 26 55 H38 C42 57 48 58 51 53 C50.4 46 51.4 38 49 25 C48.6 14 43 8.8 32 8.8 C21 8.8 15.4 14 15 25Z', i.hc)}{L('M15.8 36 Q15 46 16 53 M48.2 36 Q49 46 48 53', i.hcL, 0.6, 0.75)}</G>;
    case 'straight fringe': return <G>{F('M15 24 C13.6 36 13.8 48 14.4 59 H49.6 C50.2 48 50.4 36 49 24 C48.6 14 43 8.8 32 8.8 C21 8.8 15.4 14 15 24Z', i.hc)}{L('M16.6 36 V56 M47.4 36 V56', i.hcL, 0.6, 0.75)}</G>;
    case 'space buns': return <G>{bothSides(() => <G><Circle cx={43.6} cy={10.4} r={5.6} fill={i.hc} />{L('M40.4 10.6 Q40.8 7.2 44 7 M43 13 Q46.6 12.6 46.6 9.4', i.hcL, 0.6, 0.75)}</G>)}</G>;
    case 'puffs': return <G>{bothSides(() => <G>{dots([[45, 14], [41.6, 10.6], [48.4, 10.6], [45, 7.4], [50, 15.4], [41.4, 16]], 4, i.hc)}{L('M42 8.6 q0.6 -2.6 3 -2.6 M46.6 12 q2.4 -0.4 3 2 M42.4 13.6 q0.4 -1.8 2.2 -1.8', i.hcL, 0.7, 0.75)}</G>)}</G>;
    case 'two braids': return <G>{bothSides(() => plait(i, 47.4, 35, 6, 5.4, -0.1))}</G>;
    case 'side braid': return <G>{F('M43 24 C49 28 50 34 47.6 38 L43 40Z', i.hc)}{plait(i, 47, 37, 6, 6.2, -0.7)}</G>;
    case 'high pony': return <G>{F('M31 10 C36 1.6 50 3.6 53.4 15 C56 25 52.6 34 55 44 C48.6 41 47 33 47 27 C46.6 18 41 13 33 12Z', i.hc)}{L('M38 7.6 Q48 8.6 50 19 Q51.4 28 51.4 36', i.hcL, 0.65, 0.75)}</G>;
    case 'low bun': return <G>{F('M44 24 C48.6 28 49 34 47 39 L42 40Z', i.hc)}<Circle cx={45.6} cy={41} r={5.6} fill={i.hc} />{L('M44.6 41.8 Q44.6 38.6 47.6 38.4 M46.6 44 Q49.4 43.2 49 40.4', i.hcL, 0.6, 0.75)}</G>;
    case 'shag': return <G>{F('M16 25 C13.6 36 14.6 45 17 52 L20 47.6 L22.4 53 L26 48 H38 L41.6 53 L44 47.6 L47 52 C49.4 45 50.4 36 48 25 C47.6 14 42 8.8 32 8.8 C22 8.8 16.4 14 16 25Z', i.hc)}{L('M16.8 36 Q16.4 42 18 47', i.hcL, 0.6, 0.75)}</G>;
    default: return null;
  }
}

export function moreFront(kind: string, i: Inks): ReactNode {
  const crown = (foot: number) => F(`M17.6 ${foot} C17 14 24 10 32 10 C40 10 47 14 46.4 ${foot} C43 19.5 38 17.5 32 18 C26 17.5 21 19.5 17.6 ${foot}Z`, i.hc);
  const parted = (foot: number) => F(`M17.4 ${foot} C16 14.6 24 9.6 32 9.6 C40 9.6 48 14.6 46.6 ${foot} C44 21.6 38.6 17.4 32 14.8 C25.4 17.4 20 21.6 17.4 ${foot}Z`, i.hc);
  const combed = L('M21 19.6 Q23.6 13.6 30 12 M43 19.6 Q40.4 13.6 34 12', i.hcL, 0.6, 0.75);
  const part = L('M32 14.6 V10.2', i.hcD, 0.55);
  const sides = F('M18.2 28 C18 20 20 16.4 23 14.6 H41 C44 16.4 46 20 45.8 28 C44.6 23.6 43 20.6 40 19.4 H24 C21 20.6 19.4 23.6 18.2 28Z', i.hc, 0.5);
  switch (kind) {
    case 'pixie': return <G>{F('M17.8 31 C14.8 18 21 8.8 32.4 8.8 C44 8.8 48.6 18 46.4 30 C45.6 26 44.6 23.6 43.4 21.8 C38 23 32.6 21.4 29.4 17.8 C27.8 21.6 24 24.2 20.2 24.6 C19 26.6 18.2 28.6 17.8 31Z', i.hc)}{L('M30.4 16.4 Q35 20.2 42.4 19.6 M31.4 13.6 Q36 17 43.4 16.6 M27.6 17.4 Q25.4 21 20.8 22.4', i.hcL, 0.6, 0.75)}</G>;
    case 'curtain bangs': return <G>{F('M17 32 C14.6 15 24 8.8 32 8.8 C40 8.8 49.4 15 47 32 C46.4 29.4 46 27.6 45.4 26.2 C39.4 25 34.4 20.4 32 14 C29.6 20.4 24.6 25 18.6 26.2 C18 27.6 17.6 29.4 17 32Z', i.hc)}{L('M30.6 13.6 Q27.4 20.6 20 23.6 M28.4 12.2 Q25 17.6 19.4 20.2 M33.4 13.6 Q36.6 20.6 44 23.6 M35.6 12.2 Q39 17.6 44.6 20.2', i.hcL, 0.6, 0.75)}{part}</G>;
    case 'straight fringe': return <G>{F('M16.6 33 C14.6 15 24 8.8 32 8.8 C40 8.8 49.4 15 47.4 33 L46.2 24.4 Q39 25.6 32 25.6 Q25 25.6 17.8 24.4Z', i.hc)}{L('M22 23.6 Q22 15.4 28 11.4 M27 24.2 Q27.2 16.4 31 11.6 M42 23.6 Q42 15.4 36 11.4 M37 24.2 Q36.8 16.4 33 11.6', i.hcL, 0.6, 0.75)}</G>;
    case 'space buns': case 'puffs': return <G>{parted(27)}{L('M20.6 20 Q24.6 14.6 30.4 12.4 M43.4 20 Q39.4 14.6 33.6 12.4', i.hcL, 0.6, 0.75)}{part}</G>;
    case 'two braids': return <G>{parted(33)}{L('M20.4 21 Q24.6 15 30.4 12.4 M43.6 21 Q39.4 15 33.6 12.4', i.hcL, 0.6, 0.75)}{part}</G>;
    case 'low bun': return <G>{parted(29)}{L('M20.4 21 Q24.6 15 30.4 12.4 M43.6 21 Q39.4 15 33.6 12.4', i.hcL, 0.6, 0.75)}{part}</G>;
    case 'side braid': return <G>{F('M17.4 29 C15.6 15 23 9 32 9 C41 9 48 15 47 29 C46 24.6 44.8 21.6 43 19.6 C37 21 29.6 20 25.4 16.4 C21.6 19.4 18.6 23.6 17.4 29Z', i.hc)}{L('M26 15 Q31.6 18.6 43 17.4 M28 12.4 Q34 15.6 43 14.8', i.hcL, 0.6, 0.75)}</G>;
    case 'high pony': return <G>{crown(26)}{combed}<Rect x={30.4} y={8.4} width={5} height={2.6} rx={1.1} fill={i.gold} /></G>;
    case 'slick back': return <G>{F('M17.8 27 C16.4 15 23 8.6 32 8.6 C41 8.6 47.6 15 46.2 27 C45.2 22.6 43.6 19 40 17 Q32 14.4 24 17 C20.4 19 18.8 22.6 17.8 27Z', i.hc)}{L('M23.6 16.6 Q25.4 12.4 30 10.6 M27.6 15.6 Q29 12.6 32.6 11 M31.8 15.2 Q33 12.8 36 11.6 M36.4 15.6 Q37.4 13.8 39.6 13', i.hcL, 0.6, 0.75)}</G>;
    case 'curly top': return <G>{sides}{dots([[22.6, 15], [25.6, 10.8], [30, 8.8], [34.6, 8.8], [39, 10.8], [41.6, 15], [26.6, 16.4], [31.4, 14.4], [36.6, 15.8]], 3.5, i.hc)}{L('M23.4 11.4 q0.6 -2.6 3 -2.4 M28.6 8.4 q1 -2 3.2 -1.2 M36.6 9.4 q2.4 -0.6 3 1.8 M25.4 15.8 q0.6 -2 2.6 -1.6 M30.6 13.6 q1 -1.6 2.8 -0.6 M36 15 q1.2 -1.6 2.8 -0.2', i.hcL, 0.7, 0.75)}</G>;
    case 'undercut': return <G>{sides}{F('M43.6 19.4 C45.6 11.6 40.4 7.2 32 7.6 C23.6 8 18 13 20 22.6 C21.6 25.4 23.2 26.8 24.6 27.2 C23.2 22.4 26 18.8 31.4 18 C36 17.4 40.6 17.8 43.6 19.4Z', i.hc)}{L('M41 15.4 Q34 11.6 27 15 Q22.8 17.4 22.4 21.4 M39.6 12.2 Q32.6 9 25.8 12.4', i.hcL, 0.6, 0.75)}</G>;
    case 'shag': return <G>{F('M16.4 34 C14.4 16 23 8.8 32 8.8 C41 8.8 49.6 16 47.6 34 C46.8 29.6 46 26.6 44.8 24.4 L41.6 22.4 L39 24.4 L35.6 21.4 L32 24.2 L28.4 21.4 L25 24.4 L22.4 22.4 L19.2 24.4 C18 26.6 17.2 29.6 16.4 34Z', i.hc)}{L('M20.6 21 Q22.4 14.6 28.6 12 M25 22.4 Q25.6 16.6 30 13 M39 22.4 Q38.4 16.6 34 13', i.hcL, 0.6, 0.75)}</G>;
    case 'finger waves': return <G>{F('M17.6 28 C16 14.6 24 9 32 9 C40 9 48 14.6 46.4 28 C46 24.4 45 22 43 20.6 C40.4 18.8 38.6 21 36 19.4 C33.4 17.8 31.6 15.4 28.4 16 C24.2 16.8 23.6 20.2 21.2 21.4 C19.2 22.6 18.2 24.8 17.6 28Z', i.hc)}{L('M19.6 21 Q23.4 15 28.2 14.4 T37 17.2 T45 19.6 M20.8 17.4 Q24.8 12 29.2 11.8 T37.6 14.4 T43.8 16', i.hcL, 0.8, 0.8)}</G>;
    default: return null;
  }
}

export function moreNose(kind: string, i: Inks): ReactNode {
  switch (kind) {
    case 'snub': return <G>{L('M30.6 34.4 q1.4 -1.6 2.8 0', i.shade, 0.8)}<Circle cx={30.9} cy={34.8} r={0.45} fill={i.shade} /><Circle cx={33.1} cy={34.8} r={0.45} fill={i.shade} /></G>;
    case 'straight': return L('M32.4 28.6 L33.4 33.8 Q32.6 34.8 30.9 34.4', i.shade, 0.8);
    case 'rounded': return <G><Ellipse cx={32} cy={33.2} rx={2.3} ry={1.7} fill={i.shade} opacity={0.22} />{L('M29.8 33.6 Q30 35.4 32 35.2 Q34 35.4 34.2 33.6', i.shade, 0.8)}</G>;
    case 'aquiline': return L('M31.8 27.4 Q34 29.4 33.8 33.4 Q32.8 34.8 30.8 34.2', i.shade, 0.8);
    default: return null;
  }
}

export function moreMouth(kind: string, i: Inks): ReactNode {
  const lip = i.t(mixHex('#7A2E2E', '#D07A74', 0.55));
  switch (kind) {
    case 'laugh': return <G>{F('M27 37.4 Q32 38.6 37 37.4 Q36.4 43.6 32 43.6 Q27.6 43.6 27 37.4Z', i.t(MOUTH_IN))}{F('M27.5 37.7 Q32 38.8 36.5 37.7 L36.1 39.4 Q32 40.2 27.9 39.4Z', i.t('#FBF6EE'))}{F('M29.4 42.4 Q32 40.4 34.6 42.4 Q33.4 43.6 32 43.6 Q30.6 43.6 29.4 42.4Z', i.t(TONGUE))}</G>;
    case 'soft smile': return L('M29.8 39 Q32 40.6 34.2 39', i.lip, 1.2);
    case 'full lips': return <G>{F('M28.2 39.2 Q30.2 37.2 32 38.1 Q33.8 37.2 35.8 39.2 Q32 40 28.2 39.2Z', i.t(mixHex('#7A2E2E', '#C0605E', 0.5)))}{F('M28.2 39.2 Q32 40 35.8 39.2 Q34.6 42 32 42 Q29.4 42 28.2 39.2Z', lip)}{L('M28.2 39.2 Q32 40 35.8 39.2', i.lip, 0.5)}</G>;
    case 'pout': return <G>{F('M29.8 39 Q31 37.4 32 38 Q33 37.4 34.2 39 Q33.4 41.4 32 41.4 Q30.6 41.4 29.8 39Z', lip)}{L('M30 39.3 Q32 38.7 34 39.3', i.lip, 0.6)}</G>;
    case 'toothy': return <G>{F('M27.8 37.9 Q32 39.2 36.2 37.9 Q35.6 41.6 32 41.6 Q28.4 41.6 27.8 37.9Z', i.t('#FBF6EE'))}{L('M27.8 37.9 Q32 39.2 36.2 37.9 Q35.6 41.6 32 41.6 Q28.4 41.6 27.8 37.9Z', i.lip, 0.8)}</G>;
    case 'tongue out': return <G>{F('M31.6 39.6 H34.8 V41.8 a1.6 1.6 0 0 1 -3.2 0Z', i.t(TONGUE))}{L('M33.2 40.2 v1.5', i.t('#A8504C'), 0.4)}{L('M28.4 38.4 Q32 41.2 35.6 38.4', i.lip, 1.2)}</G>;
    default: return null;
  }
}

export function moreBlush(kind: string, i: Inks): ReactNode {
  const c = i.t('#D88A7A');
  const cheeks = (rx: number, ry: number, o: number) => <G><Ellipse cx={23.3} cy={35.4} rx={rx} ry={ry} fill={c} opacity={o} /><Ellipse cx={40.7} cy={35.4} rx={rx} ry={ry} fill={c} opacity={o} /></G>;
  return kind === 'rosy' ? <G>{cheeks(3, 2, 0.55)}{L('M22 34.8 l-0.6 1.3 M23.8 34.8 l-0.6 1.3 M40.6 34.8 l-0.6 1.3 M42.4 34.8 l-0.6 1.3', i.t('#B8604E'), 0.45, 0.7)}</G>
    : kind === 'sun-kissed' ? <G>{cheeks(2.6, 1.5, 0.4)}<Ellipse cx={32} cy={33.2} rx={4.4} ry={1.4} fill={c} opacity={0.36} /></G> : null;
}

export function moreMarks(kind: string, i: Inks): ReactNode {
  switch (kind) {
    case 'scattered': return <G opacity={0.45}>{[[21, 33.6], [22.6, 35.6], [24.6, 34.6], [26, 36.4], [28.6, 34.2], [35.4, 34.2], [38, 36.4], [39.4, 34.6], [41.4, 35.6], [43, 33.6], [28, 22.6], [33, 21.6], [36.6, 22.8]].map(([x, y], k) => <Circle key={k} cx={x} cy={y} r={0.24 + (k % 3) * 0.05} fill={i.lip} />)}</G>;
    case 'beauty mark': return <Circle cx={37.4} cy={37} r={0.55} fill={i.ink} />;
    case 'vitiligo': {
      const pale = mixHex(i.sk, i.t('#FFEFE2'), 0.6);
      return <G>{F('M38.4 15.6 C42 17.4 44.4 21.4 44.8 25 C43 26 41.6 24.8 41 22.8 C39 22 37.4 18.6 38.4 15.6Z', pale)}{F('M19.4 33 C21.4 32.6 22.6 34.4 22.2 36.2 C23.6 37.4 23.4 39.6 22.2 40.4 C20.4 38.4 19.4 35.8 19.4 33Z', pale)}{F('M30.4 42.8 C32.4 42 35 42.8 35.6 44 C33.8 44.8 30.8 44.8 29.4 44.2Z', pale)}</G>;
    }
    default: return null;
  }
}

export function moreBeard(kind: string, i: Inks): ReactNode {
  switch (kind) {
    case 'handlebar': return <G>{F('M26.4 37.6 C28.6 35.6 31 36 32 37 C33 36 35.4 35.6 37.6 37.6 C35 38.4 33 38.2 32 37.7 C31 38.2 29 38.4 26.4 37.6Z', i.hc)}{L('M27 37.5 Q24.6 38 24.2 36 M37 37.5 Q39.4 38 39.8 36', i.hc, 0.9)}</G>;
    case 'long beard': return <G>{F('M18.2 29 C18 41 21 46.6 23.4 51.6 C26 57.4 29.4 60 32 60 C34.6 60 38 57.4 40.6 51.6 C43 46.6 46 41 45.8 29 C44.5 37 41.5 40.5 37 40 C35 38.4 33 38.8 32 39.2 C31 38.8 29 38.4 27 40 C22.5 40.5 19.5 37 18.2 29Z', i.hc)}{F('M27.4 37.3 C29 35.8 31 36.3 32 37 C33 36.3 35 35.8 36.6 37.3 C34.6 38.2 29.4 38.2 27.4 37.3Z', i.hcD)}{L('M25.6 45 Q26.6 51.6 29.8 55.6 M29.6 45.6 Q30 51 31.4 54.6 M38.4 45 Q37.4 51.6 34.4 55.6', i.hcL, 0.6, 0.7)}</G>;
    case 'soul patch': return F('M30.6 42 Q32 41.4 33.4 42 Q33.4 44.4 32 45 Q30.6 44.4 30.6 42Z', i.hc);
    case 'sideburns': return bothSides(() => F('M45.6 24 C46 30 45.4 35 43.2 38.4 C42 37 42.8 31.4 43 25.6Z', i.hc));
    default: return null;
  }
}

export function moreCover(kind: string, i: Inks): ReactNode {
  const straw = i.t('#D9BE8C');
  const strawD = i.t('#B0905A');
  switch (kind) {
    case 'bucket hat': return <G>{F('M20.6 17 C20.6 9 25 6.4 32 6.4 C39 6.4 43.4 9 43.4 17Z', i.cov)}{F('M20.6 14.6 C17.4 17.6 14.6 21 13.6 24.6 C20 21.4 26 20.6 32 20.6 C38 20.6 44 21.4 50.4 24.6 C49.4 21 46.6 17.6 43.4 14.6 Q32 12.8 20.6 14.6Z', i.cov)}{L('M20.6 14.7 Q32 12.9 43.4 14.7 M17 19.6 Q32 14.8 47 19.6 M15.2 22.4 Q32 16.6 48.8 22.4', i.covEdge, 0.6)}</G>;
    case 'headband': return <G>{L('M18.4 23.4 Q22 15.4 32 15.4 Q42 15.4 45.6 23.4', i.cov, 3.2)}{F('M32 15.4 L27.4 12 V18.8Z M32 15.4 L36.6 12 V18.8Z', i.cov)}<Circle cx={32} cy={15.4} r={1.5} fill={i.covEdge} /></G>;
    case 'bandana': return <G>{F('M46 20 C50 18.6 53.4 20.4 54.4 24 C51.6 23.6 50.4 24.4 49.6 27.4 C47.4 25.6 46 23 46 20Z', i.outD)}{F('M17 25.4 C14.6 13 23 7.4 32 7.4 C41 7.4 49.4 13 47 25.4 C43 20.6 38 18.8 32 18.8 C26 18.8 21 20.6 17 25.4Z', i.cov)}{dots([[22.4, 15.4], [27, 11.8], [32, 10.4], [37, 11.8], [41.6, 15.4], [29.4, 15.4], [34.6, 15.4], [25, 18.2], [39, 18.2]], 0.7, i.t(CREAM))}</G>;
    case 'sun hat': return <G>{F('M20.4 16.4 C20.4 8 25 5 32 5 C39 5 43.6 8 43.6 16.4Z', straw)}{F('M20.2 12.4 Q32 10.2 43.8 12.4 V16.6 Q32 14.2 20.2 16.6Z', i.out)}{F('M7 21.6 C12 15.6 21 14.4 32 14.4 C43 14.4 52 15.6 57 21.6 C48 18.8 41 18.6 32 18.6 C23 18.6 16 18.8 7 21.6Z', straw)}{L('M12 19 Q21 15.8 32 15.8 Q43 15.8 52 19 M25 8.6 Q28 6.8 32 6.8', strawD, 0.5)}</G>;
    case 'dupatta': return <G>{F('M11.4 74 C12.4 54 15.6 45 16 37 C13 19 20 6.8 32 6.8 C44 6.8 51 19 48 37 C48.4 45 51.6 54 52.6 74 H42 C46 58 46.8 45 46 35 C46.6 21.6 41.4 13.6 32 13 C22.6 13.6 17.4 21.6 18 35 C17.2 45 18 58 22 74Z', i.cov)}{L('M22 74 C18 58 17.2 45 18 35 C17.4 21.6 22.6 13.6 32 13 C41.4 13.6 46.6 21.6 46 35 C46.8 45 46 58 42 74', i.gold, 1)}{L('M15.4 50 Q16.6 44 16.6 38 M48.6 50 Q47.4 44 47.4 38', i.covEdge, 0.6)}</G>;
    case 'flower crown': return <G>{L('M18.4 21.6 Q32 11.6 45.6 21.6', i.t(LEAF), 1.4)}{[[18.6, 20.6, 0, 2.6], [22.8, 17.4, 1, 2.4], [27.4, 15.6, 2, 2.8], [32, 14.8, 3, 2.4], [36.6, 15.6, 1, 2.8], [41.2, 17.4, 2, 2.4], [45.4, 20.6, 0, 2.6]].map(([x, y, c, r], k) => bloom(x!, y!, r!, i.t(PETALS[c!]!), i.t(c === 3 ? '#A86A2E' : '#E9C46A'), k))}</G>;
    default: return null;
  }
}

/** Glasses that need only a lens of their own: drawn about each eye by `FilmPortrait`. */
export function moreLens(kind: string, i: Inks): { color: string; width: number; bridge: string; lens: ReactNode } | null {
  switch (kind) {
    case 'oval': return { color: i.ink, width: 0.9, bridge: 'M31.2 29.8 h1.6', lens: <Ellipse cx={0} cy={30.2} rx={4.5} ry={3.1} fill="none" stroke={i.ink} strokeWidth={1.1} /> };
    case 'half rim': return { color: i.ink, width: 1, bridge: 'M31 28.8 h2', lens: <G>{L('M-4.2 30.4 Q-4.4 27 0 27 Q4.4 27 4.2 30.4', i.ink, 1.3)}{L('M-4.2 30.4 Q-3.8 33.6 0 33.6 Q3.8 33.6 4.2 30.4', WHITE, 0.4, 0.6)}</G> };
    case 'tinted': return { color: i.gold, width: 0.8, bridge: 'M30.8 30 h2.4', lens: <Circle cx={0} cy={30.2} r={4} fill={i.t('#C87A4A')} fillOpacity={0.42} stroke={i.gold} strokeWidth={0.9} /> };
    default: return null;
  }
}

/** One earring hanging from the lobe at `x`. */
export function moreEarring(kind: string, i: Inks, x: number): ReactNode {
  const pearl = (cx: number, cy: number, r: number) => <Circle cx={cx} cy={cy} r={r} fill={i.t(PEARL)} stroke={i.t(PEARL_EDGE)} strokeWidth={0.35} />;
  const d = x < 32 ? -1 : 1;
  switch (kind) {
    case 'stars': return <G>{L(`M${x} 34.4 V36`, i.gold, 0.5)}<Path transform={`translate(${x} 38.2)`} d="M0 -2.3 L0.68 -0.72 L2.3 -0.7 L1.04 0.4 L1.44 2 L0 1.1 L-1.44 2 L-1.04 0.4 L-2.3 -0.7 L-0.68 -0.72Z" fill={i.gold} /></G>;
    case 'hearts': return <G><Circle cx={x} cy={34.4} r={0.6} fill={i.gold} />{F(`M${x} 39.4 C${x - 3.2} 37.2 ${x - 1.8} 35 ${x} 36.3 C${x + 1.8} 35 ${x + 3.2} 37.2 ${x} 39.4Z`, i.t(ROSE))}</G>;
    case 'tassels': return <G><Circle cx={x} cy={34.6} r={0.8} fill={i.gold} />{L(`M${x - 0.9} 36.4 L${x - 1.4} 40.6 M${x - 0.3} 36.4 L${x - 0.45} 41 M${x + 0.3} 36.4 L${x + 0.45} 41 M${x + 0.9} 36.4 L${x + 1.4} 40.6`, i.outL, 0.6)}<Rect x={x - 1.1} y={35.4} width={2.2} height={1.2} rx={0.5} fill={i.gold} /></G>;
    case 'climbers': return <G>{pearl(x, 34.4, 0.95)}{pearl(x + d * 0.9, 32.6, 0.8)}{pearl(x + d * 1.5, 30.9, 0.7)}{pearl(x + d * 1.7, 29.3, 0.6)}</G>;
    default: return null;
  }
}

export function moreAccessory(kind: string, i: Inks): ReactNode {
  const pearl = (cx: number, cy: number, r: number, key?: number) => <Circle key={key} cx={cx} cy={cy} r={r} fill={i.t(PEARL)} stroke={i.t(PEARL_EDGE)} strokeWidth={0.35} />;
  switch (kind) {
    case 'choker': return <G>{F('M28 46.6 Q32 48.4 36 46.6 V48.6 Q32 50.4 28 48.6Z', i.ink)}<Circle cx={32} cy={49.8} r={1} fill={i.gold} /></G>;
    case 'headphones': return <G>{L('M17 29 C14.6 12 23 7 32 7 C41 7 49.4 12 47 29', i.ink, 3)}{L('M17 29 C14.6 12 23 7 32 7 C41 7 49.4 12 47 29', i.t(CREAM), 1.9)}<Rect x={13.6} y={26} width={5.2} height={10} rx={2.5} fill={i.outL} stroke={i.ink} strokeWidth={0.5} /><Rect x={45.2} y={26} width={5.2} height={10} rx={2.5} fill={i.outL} stroke={i.ink} strokeWidth={0.5} /></G>;
    case 'clips': return <G>{L('M40 17.4 L44.4 21.6 M39 20 L43.2 24', i.gold, 1.5)}{pearl(38.6, 15.6, 1)}</G>;
    case 'locket': return <G>{L('M27.6 48.4 Q32 58 36.4 48.4', i.gold, 0.6)}{F('M32 57.6 C28.4 55.2 29.8 52.2 32 53.6 C34.2 52.2 35.6 55.2 32 57.6Z', i.gold)}</G>;
    case 'maang tikka': return <G>{L('M32 10.4 V20', i.gold, 0.6)}<Circle cx={32} cy={14} r={0.7} fill={i.gold} />{F('M32 19 Q34.2 21.2 32 24 Q29.8 21.2 32 19Z', i.gold)}<Circle cx={32} cy={21.6} r={0.7} fill={i.t('#A8302E')} />{pearl(32, 24.9, 0.65)}</G>;
    case 'nose stud': return <Circle cx={34.2} cy={33.6} r={0.6} fill={i.gold} />;
    default: return null;
  }
}

export function moreTop(kind: string, i: Inks): ReactNode {
  const { nl, nr, sl, sr, out, outD, outL, sk, gold } = i;
  const cream = i.t(CREAM);
  const lapels = (c: string, foot: number, edge: string) => <G>{F(`M${nl - 1.5} 47.2 L32 ${foot} L25.4 ${foot - 1.4} L22.8 54.2 L25 53.2Z M${nr + 1.5} 47.2 L32 ${foot} L38.6 ${foot - 1.4} L41.2 54.2 L39 53.2Z`, c)}{L(`M${nl - 1.5} 47.2 L25 53.2 L22.8 54.2 L25.4 ${foot - 1.4} M${nr + 1.5} 47.2 L39 53.2 L41.2 54.2 L38.6 ${foot - 1.4}`, edge, 0.5)}</G>;
  const inside = (c: string) => F(`M${nl - 1.4} 47.2 H${nr + 1.4} L34.4 64 H29.6Z`, c);
  switch (kind) {
    case 'suit': return <G>{inside(cream)}{F('M30.8 50.4 H33.2 L33.8 52.2 L33 53.4 L34 62 L32 64 L30 62 L31 53.4 L30.2 52.2Z', i.t('#7A2230'))}{lapels(outD, 62, out)}{F(`M${nl - 0.6} 47.2 L32 50.8 L28.6 53Z M${nr + 0.6} 47.2 L32 50.8 L35.4 53Z`, i.t('#FBF6EE'))}{F('M41 57.2 l4 -0.6 v1.1 l-4 0.6Z', cream)}</G>;
    case 'leather jacket': return <G>{inside(cream)}{F(`M${nl} 47.6 Q32 51.6 ${nr} 47.6Z`, sk)}{lapels(outD, 62.4, outL)}{L('M34.4 52 L33 64', i.t('#C6CED4'), 0.7)}{L('M39.8 59.6 l5 -1', i.t('#C6CED4'), 0.6)}<Circle cx={24.6} cy={52.6} r={0.5} fill={i.t('#C6CED4')} /><Circle cx={39.4} cy={52.6} r={0.5} fill={i.t('#C6CED4')} />{L(`M${sl + 3} 61 Q${sl + 4} 55 ${sl + 9} 51.6`, outL, 0.9, 0.7)}</G>;
    case 'varsity': return <G><G clipPath={i.bodyClip}>{F(`M0 44 H${sl + 7.4} L${sl + 9.4} 64 H0Z M64 44 H${sr - 7.4} L${sr - 9.4} 64 H64Z`, cream)}</G>{F(`M${nl} 47.6 Q32 51 ${nr} 47.6Z`, sk)}{L(`M${nl - 1.4} 47.4 Q32 53 ${nr + 1.4} 47.4`, outD, 2.2)}{L(`M${nl - 1.2} 47.6 Q32 52.8 ${nr + 1.2} 47.6`, cream, 0.5)}{L('M32 51.6 V64', outD, 0.6)}{[54.6, 58, 61.4].map((y) => <Circle key={y} cx={33} cy={y} r={0.6} fill={cream} />)}{L('M37 55 L38.6 59 L40.2 55', gold, 1.2)}</G>;
    case 'trench coat': return <G>{inside(i.t('#3A3A3A'))}{F(`M${nl} 47.6 L32 53 L${nr} 47.6Z`, sk)}{lapels(outL, 60, outD)}{L('M32 60 V64', outD, 0.6)}{[[27.6, 61.4], [36.4, 61.4]].map(([x, y]) => <Circle key={x} cx={x} cy={y} r={0.8} fill={outD} />)}{F(`M${sl + 4.4} 54.4 L${sl + 9.4} 51 L${sl + 10.2} 52.4 L${sl + 5.4} 56Z M${sr - 4.4} 54.4 L${sr - 9.4} 51 L${sr - 10.2} 52.4 L${sr - 5.4} 56Z`, outL)}</G>;
    case 'puffer': return <G><G clipPath={i.bodyClip}>{L('M8 54 Q32 57 56 54 M8 58.4 Q32 61.4 56 58.4 M8 62.8 Q32 65.8 56 62.8', outD, 0.8)}{L('M14 55.4 Q20 56.6 27 57 M12 59.8 Q20 61.2 27 61.4', outL, 0.7, 0.8)}</G>{L('M32 50 V64', cream, 0.7)}</G>;
    case 'saree': return <G><G clipPath={i.bodyClip}>{F('M0 44 H64 V64 H0Z', sk)}{F(`M0 64 V55 L${nl - 6} 50.6 Q30 57 ${sr - 2} 58 V64Z`, i.t('#8A5A24'))}{F(`M0 64 V44 H${nl + 0.4} Q35 57 ${sr + 1} 64Z`, out)}{L(`M${nl + 0.4} 47 Q35 57 ${sr + 1} 64`, gold, 1.6)}{L(`M${nl - 3} 49 Q30 59 ${sr - 9} 65 M${nl - 6} 50.4 Q26 60 36 65.6 M${nl - 9.4} 52.4 Q22 60 27 65`, outD, 0.6)}</G></G>;
    case 'sherwani': return <G>{L('M32 49.6 V64', gold, 0.9)}{[52.4, 55.4, 58.4, 61.4].map((y) => <Circle key={y} cx={33.4} cy={y} r={0.65} fill={gold} />)}{[[24.6, 55.6], [24.6, 60.4], [40.4, 55.6], [40.4, 60.4]].map(([x, y], k) => <Path key={k} transform={`translate(${x} ${y})`} d="M0 -1.7 Q0.5 -0.5 1.7 0 Q0.5 0.5 0 1.7 Q-0.5 0.5 -1.7 0 Q-0.5 -0.5 0 -1.7Z" fill={gold} />)}</G>;
    case 'kimono': return <G><G clipPath={i.bodyClip}>{F(`M${nl - 1.6} 44 H${nr + 1.6} L32.4 56Z`, sk)}{bloom(18, 59.6, 2.6, i.t('#E0A0A8'), gold)}{bloom(46, 57, 2.8, i.t('#E0A0A8'), gold)}{bloom(41.4, 62.6, 1.9, cream, gold)}{L(`M${nr + 2.6} 46.4 L28.4 64`, outD, 3.6)}{L(`M${nr + 1.4} 46.4 L27.4 63`, cream, 1.4)}{L(`M${nl - 2.6} 46.4 L36.6 64`, outD, 3.6)}{L(`M${nl - 1.4} 46.4 L33 56.6`, cream, 1.4)}</G></G>;
    case 'off shoulder': return <G><G clipPath={i.bodyClip}>{F('M0 44 H64 V64 H0Z', sk)}{F('M0 57 Q32 61.4 64 57 V66 H0Z', out)}{L('M0 57.2 Q32 61.6 64 57.2', outL, 1)}{L('M20 60.6 V64 M26 61.2 V64 M38 61.2 V64 M44 60.6 V64', outD, 0.5)}</G>{L('M27.4 52.6 Q29.4 53.6 31 53.4 M36.6 52.6 Q34.6 53.6 33 53.4', i.shade, 0.6)}</G>;
    default: return null;
  }
}

/** Worn over the neck: a puffer's and a sherwani's standing collars. */
export function moreOverNeck(kind: string, i: Inks): ReactNode {
  const { nl, nr } = i;
  if (kind === 'puffer') return <G>{F(`M${nl - 2.6} 43.8 Q32 47.4 ${nr + 2.6} 43.8 L${nr + 4} 49.4 Q32 54 ${nl - 4} 49.4Z`, i.out)}{L(`M${nl - 3.2} 46.8 Q32 50.8 ${nr + 3.2} 46.8`, i.outD, 0.6)}{L('M32 46 V52', i.t(CREAM), 0.7)}</G>;
  if (kind === 'sherwani') return <G><Path d={`M${nl - 1} 45 Q${nl} 48 31.4 49.4 V51 Q${nl - 1} 50.4 ${nl - 1.6} 48.6Z M${nr + 1} 45 Q${nr} 48 32.6 49.4 V51 Q${nr + 1} 50.4 ${nr + 1.6} 48.6Z`} fill={i.outD} stroke={i.gold} strokeWidth={0.5} /></G>;
  return null;
}

// ---- what they stand before

/** The film's own backdrop colour, as before there was a choice; then the others, each one flat colour like the rest of the drawing. */
const FILM_BACK = ['#E5BB80', '#C6CED4', '#9DC5BA', '#55516A'];
const BACK = [null, '#E8AE8E', '#E6B9B8', '#A9CDE2', '#B9CC98', '#34406A', '#E8BC5C', '#C4B3DC'];
export function backdropColor(p: Portrait): string {
  const own = BACK[p.backdrop];
  return own ? filmTone(p.film, own) : FILM_BACK[p.film] ?? FILM_BACK[2]!;
}
/** The backdrop and its few printed shapes, filling the box (nothing hides behind the head: they sit at the edges). */
export function backdrop(p: Portrait, x: number, y: number, w: number, h: number): ReactNode {
  const t = (c: string) => filmTone(p.film, c);
  const at = (u: number, v: number) => [x + w * u, y + h * v] as const;
  const k = w / 60;
  const flower = (u: number, v: number, r: number, c: string, eye: string, key: number) => bloom(...at(u, v), r * k, t(c), t(eye), key);
  const cloud = (u: number, v: number, s: number, key: number) => <G key={key} transform={`translate(${at(u, v).join(' ')}) scale(${s * k})`}><Path d="M-7 2 Q-9 -2 -5 -3 Q-3.4 -7 0 -5.4 Q4 -7.4 5 -3 Q9 -2 7 2Z" fill={t('#EAF3F6')} /></G>;
  const scene = {
    classic: null,
    dusk: <Circle cx={at(0.8, 0.24)[0]} cy={at(0.8, 0.24)[1]} r={7 * k} fill={t('#F6D9A0')} />,
    'rose garden': <G>{flower(0.1, 0.2, 6, '#F4D9D6', '#D9A24A', 0)}{flower(0.92, 0.36, 7, '#C77A80', '#E9C46A', 1)}{flower(0.07, 0.66, 6.6, '#C77A80', '#E9C46A', 2)}{flower(0.84, 0.08, 4.6, '#F4D9D6', '#D9A24A', 3)}</G>,
    sky: <G>{cloud(0.13, 0.2, 0.95, 0)}{cloud(0.9, 0.36, 1.1, 1)}{cloud(0.06, 0.58, 0.7, 2)}</G>,
    meadow: <G>{flower(0.08, 0.7, 5.4, '#F6F1E4', '#E0AE3C', 0)}{flower(0.94, 0.56, 6, '#F6F1E4', '#E0AE3C', 1)}{flower(0.12, 0.16, 3.8, '#F6F1E4', '#E0AE3C', 2)}{flower(0.9, 0.14, 4.4, '#F0D27A', '#A86A2E', 3)}</G>,
    night: <G><Circle cx={at(0.84, 0.17)[0]} cy={at(0.84, 0.17)[1]} r={5.4 * k} fill={t('#F3E3B8')} /><Circle cx={at(0.88, 0.145)[0]} cy={at(0.88, 0.145)[1]} r={4.8 * k} fill={backdropColor(p)} />{[[0.1, 0.12], [0.24, 0.06], [0.07, 0.38], [0.94, 0.42], [0.62, 0.05], [0.93, 0.66], [0.12, 0.62]].map(([u, v], i) => <Circle key={i} cx={at(u!, v!)[0]} cy={at(u!, v!)[1]} r={(i % 2 ? 0.55 : 0.85) * k} fill={t('#F3E3B8')} />)}</G>,
    marigold: <G>{flower(0.08, 0.18, 6.4, '#D9822E', '#8A4A1C', 0)}{flower(0.94, 0.3, 5.6, '#D9822E', '#8A4A1C', 1)}{flower(0.07, 0.64, 5, '#F6E2A4', '#C8741E', 2)}{flower(0.9, 0.68, 6.2, '#F6E2A4', '#C8741E', 3)}</G>,
    lilac: <G>{flower(0.1, 0.28, 5.6, '#EFE6F8', '#D9B24A', 0)}{flower(0.92, 0.18, 6.4, '#8F78B8', '#E9C46A', 1)}{flower(0.93, 0.66, 5.2, '#EFE6F8', '#D9B24A', 2)}{flower(0.05, 0.7, 5.4, '#8F78B8', '#E9C46A', 3)}</G>,
  }[PORTRAIT_OPTIONS.backdrop[p.backdrop] ?? 'classic'];
  return <G><Rect x={x} y={y} width={w} height={h} fill={backdropColor(p)} />{scene}</G>;
}
