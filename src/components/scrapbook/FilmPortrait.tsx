import { memo, useId, type ReactNode, type Ref } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { birthdayLabel } from '../../lib/birthday';
import { coversHair, encodePortrait, filmTone, PORTRAIT_OPTIONS, type Portrait, type PortraitExpression, type PortraitZoom } from '../../lib/portrait';
import { mixHex } from '../../theme';
import { Image } from 'expo-image';
import { PixelRatio, View } from 'react-native';
import { portraitArtUri } from './portraitImage';

/**
 * The stamp, sticker and cameo share a single character drawing.
 * Build, eyes, brows, nose, mouth, hair, facial hair, head covering, top, accessory — the film stock tones every colour.
 * Drawing constants live here (a scrapbook piece); the choices are in `lib/portrait.ts`.
 */

/** Colours for the parts whose options are colours, in `PORTRAIT_OPTIONS` order. */
export const SKIN = ['#F7E1CF', '#F1D0B5', '#EBC3A0', '#E0B48C', '#D6A27A', '#C68E66', '#B07A52', '#9A6844', '#835536', '#6C442A', '#563420', '#3F2618'];
export const HAIR = ['#1E1712', '#3A2618', '#5A3A22', '#7A4E2A', '#A87444', '#D2A564', '#E3C88A', '#9A3A26', '#8E8A84', '#E4E0D8', '#D88AA6', '#5E7FB0'];
export const EYES = ['#3B2A1E', '#5A3A22', '#7A6A3A', '#4E6A4A', '#4A6A8A', '#6A7078'];
export const TOPS = ['#5A2A2E', '#2E4A3A', '#26365A', '#4A3352', '#5B4024', '#3A3A3A', '#B08A2E', '#B4646E', '#6A8EB0', '#E8DCC2', '#7E9670', '#1E1C1A'];
/** The swatch colour shown in the maker for a colour part. */
export const PORTRAIT_SWATCHES: Partial<Record<keyof Portrait, readonly string[]>> = { skin: SKIN, hairColor: HAIR, eyeColor: EYES, topColor: TOPS };

const INK = '#2A2118';
const WHITE = '#FFFFFF';
const BLACK = '#000000';
const EYE_WHITE = '#FBF6EE';
const GOLD = '#C9A45C';
const PEARL = '#F6F0E2';
const PEARL_EDGE = '#B9A98A';
const SHIRT = '#F1E8D6';
const BLUSH = '#D88A7A';
const LIPS = '#7A2E2E';
const MOUTH_IN = '#6A2A2A';
const BINDI = '#A8302E';
const BERET = '#7A2230';
const FLAT_CAP = '#6B5A44';
const PETAL = '#E0A0A8';
const FLOWER_EYE = '#E9C46A';
const BOW = '#A8402E';
const BOW_KNOT = '#7A2230';
/** Glasses: an aviator's brown tint, sunglasses, heart shades. */
const AVIATOR_LENS = '#6A5440';
const SHADES = '#1C1A1E';
const HEART_LENS = '#C84A64';
export const PICTURE_BG = ['#E5BB80', '#C6CED4', '#9DC5BA', '#55516A'];
const CHAIN = '#F2D27A';
const CHAIN_DARK = '#9C7426';
/** Crop for the keepsake cameo. */
const PIC = { x: 8, y: 3, w: 48, h: 66 };
/** The portrait (drawn on a 64-wide canvas) at its own proportions, its shoulders on the picture's foot; the sides crop. */
const ART = { x: 0.64, y: 6.3, scale: 0.98 };

const FACE: Record<string, string> = {
  oval: 'M32 14 C42 14 45.5 21 45.5 29 C45.5 38 40 45 32 45 C24 45 18.5 38 18.5 29 C18.5 21 22 14 32 14Z',
  round: 'M32 14.5 C42 14.5 46.2 21 46.2 30 C46.2 39 40 44.5 32 44.5 C24 44.5 17.8 39 17.8 30 C17.8 21 22 14.5 32 14.5Z',
  square: 'M32 14 C42 14 46 20 46 28 L46 35.5 C46 40.5 42 44.8 36.5 45.8 L27.5 45.8 C22 44.8 18 40.5 18 35.5 L18 28 C18 20 22 14 32 14Z',
  long: 'M32 12.5 C41.5 12.5 45 19.5 45 28 C45 39.5 40 47.5 32 47.5 C24 47.5 19 39.5 19 28 C19 19.5 22.5 12.5 32 12.5Z',
  heart: 'M32 14 C42.5 14 46 21 46 28 C46 36 38.5 44 32 45.5 C25.5 44 18 36 18 28 C18 21 21.5 14 32 14Z',
};

const pick = <K extends keyof typeof PORTRAIT_OPTIONS>(p: Portrait, k: K) => PORTRAIT_OPTIONS[k][p[k]] as (typeof PORTRAIT_OPTIONS)[K][number];

/** The picture itself, in a 64 × 64 box. `face`: a passing expression drawn over the chosen eyes / mouth. */
function Art({ p, face = null }: { p: Portrait; face?: PortraitExpression | null }) {
  return artTree({ p, face, uid: useId().replace(/[^a-zA-Z0-9]/g, '') });
}

/**
 * The portrait's shapes, with no hooks, so the portrait maker can also write them out as one SVG document and have Skia
 * paint it into a small image (`portraitImage.ts`): far cheaper than react-native-svg drawing ~200 shapes on the CPU.
 */
export function artTree({ p, face: expression = null, uid }: { p: Portrait; face?: PortraitExpression | null; uid: string }) {
  const t = (hex: string) => filmTone(p.film, hex);
  const sk = SKIN[p.skin] ?? SKIN[5]!;
  const hc = HAIR[p.hairColor] ?? HAIR[0]!;
  const out = TOPS[p.topColor] ?? TOPS[0]!;
  const shade = t(mixHex(sk, BLACK, 0.2));
  const lip = t(p.skin >= 10 ? '#E49C82' : mixHex(INK, LIPS, 0.28));
  const cov = t(mixHex(out, WHITE, 0.22));
  const covEdge = t(mixHex(out, BLACK, 0.06));
  const hcD = t(mixHex(hc, BLACK, 0.3));
  const hcL = t(mixHex(hc, WHITE, 0.22));
  const skT = t(sk);
  const hcT = t(hc);
  const outT = t(out);
  const outD = t(mixHex(out, BLACK, 0.25));
  const outL = t(mixHex(out, WHITE, 0.2));
  const outL2 = t(mixHex(out, WHITE, 0.55));
  const scarf = t(mixHex(out, WHITE, 0.45));
  const scarfD = t(mixHex(out, WHITE, 0.3));
  const inkT = t(INK);
  const gold = t(GOLD);
  const hair = pick(p, 'hair');
  const cover = pick(p, 'cover');
  const hijab = cover === 'hijab';
  const showHair = !coversHair(p);
  // Lift tall styles away from the perforated edge while keeping the chin at the collar.
  const tall = cover !== 'none' || ['bun', 'top knot', 'afro', 'coils', 'twist-out'].includes(hair);
  const headTransform = tall ? 'translate(-3.84 3.6) scale(1.12 0.92)' : 'translate(-6.4 -3.8) scale(1.2 1.08)';
  const face = FACE[pick(p, 'face')] ?? FACE.oval!;
  const blobs = (pts: number[][], r: number) => pts.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={r} fill={hcT} />);
  const crown = (y1: number) => (
    <Path d={`M17.6 ${y1} C17 14 24 10 32 10 C40 10 47 14 46.4 ${y1} C43 19.5 38 17.5 32 18 C26 17.5 21 19.5 17.6 ${y1}Z`} fill={hcT} />
  );

  // ---- hair behind the head
  const back: Record<string, ReactNode> = {
    bob: <Path d="M15 24 C14 34 15 41 18 45 L46 45 C49 41 50 34 49 24Z" fill={hcT} />,
    waves: <Path d="M15 24 C13 36 14 46 16 52 Q20 50 22 53 Q26 50 30 53 L34 53 Q38 50 42 53 Q44 50 48 52 C50 46 51 36 49 24Z" fill={hcT} />,
    long: <Path d="M15 26 C13 44 14 55 17 62 L47 62 C50 55 51 44 49 26Z" fill={hcT} />,
    'long curly': blobs([[16, 30], [15, 38], [16, 46], [18, 54], [48, 30], [49, 38], [48, 46], [46, 54], [22, 58], [42, 58], [28, 60], [36, 60]], 5.5),
    ponytail: <Path d="M44 20 C56 22 56 42 50 52 C48 42 47 32 43 26Z" fill={hcT} />,
    bun: <Circle cx={32} cy={10} r={7} fill={hcT} />,
    'top knot': <Circle cx={32} cy={8} r={5} fill={hcT} />,
    mullet: <Path d="M18 30 C17 40 18 47 21 51 L43 51 C46 47 47 40 46 30Z" fill={hcT} />,
    afro: <Circle cx={32} cy={24} r={21} fill={hcT} />,
    coils: blobs([[18, 16], [25, 10], [32, 8], [39, 10], [46, 16], [15, 24], [49, 24], [16, 32], [48, 32]], 6.5),
    'twist-out': blobs([[17, 14], [23, 8], [30, 5], [37, 6], [44, 10], [49, 17], [13, 22], [51, 24], [13, 31], [51, 32], [15, 39], [49, 39]], 6.2),
    locs: [16, 20, 24, 40, 44, 48].map((x) => <Rect key={x} x={x - 2.2} y={22} width={4.4} height={36 + (x % 3) * 3} rx={2.2} fill={hcT} />),
    'box braids': [15, 18.5, 22, 42, 45.5, 49].map((x) => (
      <G key={x}>
        <Rect x={x - 1.6} y={20} width={3.2} height={40 + (x % 2) * 2} rx={1.6} fill={hcT} />
        <Path d={`M${x - 1.6} 30 h3.2 M${x - 1.6} 40 h3.2 M${x - 1.6} 50 h3.2`} stroke={hcD} strokeWidth={0.5} />
      </G>
    )),
  };

  // ---- hair over the head
  const front: Record<string, ReactNode> = {
    bald: <Ellipse cx={27} cy={19} rx={4} ry={2} fill={WHITE} opacity={0.16} />,
    buzz: <Path d="M18.4 26 C18.4 15 25 12 32 12 C39 12 45.6 15 45.6 26 C42 19.5 37 18.5 32 18.5 C27 18.5 22 19.5 18.4 26Z" fill={hcT} opacity={0.78} />,
    crop: crown(27),
    'side part': (
      <G>
        <Path d="M18 27Q13 17 21 13L18 12Q23 8 28 9Q36 5 43 9L41 10Q51 11 46 27L42 17Q35 21 28 18L31 16Q21 18 18 27" fill={hcT} />
        <Path d="M22 14Q27 10 35 10M26 14Q31 12 35 12M41 12Q44 13 45 16" stroke={hcL} strokeWidth={0.65} strokeLinecap="round" fill="none" />
      </G>
    ),
    quiff: (
      <G>
        {crown(27)}
        <Path d="M24 11 C30 2 42 4 44 13 C38 9.5 31 9.5 24 11Z" fill={hcT} />
      </G>
    ),
    fade: (
      <G>
        <Path d="M18.2 28 C18 20 21 15 25 13 C28 9 38 8 42 12 C45 14 46 20 45.8 28 L44.5 24 C44 21 42 19.5 39 19 L25 19 C22 19.5 20 21 19.5 24Z" fill={hcT} />
        <Path d="M18.2 28 L19.5 24 M45.8 28 L44.5 24" stroke={hcT} strokeWidth={1.5} opacity={0.45} />
      </G>
    ),
    mullet: crown(27),
    bob: <Path d="M17 31 C15 15 25 9 32 9 C40 9 49 15 47 31 C44 22 39 17 32 17 C25 17 20 22 17 31Z" fill={hcT} />,
    waves: <Path d="M17 30 C15 15 25 9 32 9 C40 9 49 15 47 30 C44 22 39 16 30 17 C25 18 20 23 17 30Z" fill={hcT} />,
    long: <Path d="M17 31 C15 15 25 9 32 9 C40 9 49 15 47 31 C43 21 37 16 32 16 C27 16 21 21 17 31Z" fill={hcT} />,
    'long curly': blobs([[19, 18], [25, 12], [32, 10], [39, 12], [45, 18], [17, 25], [47, 25]], 5.4),
    ponytail: crown(26),
    bun: crown(26),
    'top knot': crown(25),
    afro: <Path d="M17 24Q17 9 32 9T47 24Q42 17 32 19Q22 17 17 24Z" fill={hcT} />,
    coils: (
      <G>
        {blobs([[19, 18], [24, 14], [30, 15], [36, 12], [41, 15], [45, 18]], 5)}
        <Path d="M17 16q0 -3 3 -3 M23 11q1 -3 4 -2 M30 11q1 -3 4 -2 M37 9q2 -2 4 0 M43 13q3 -1 4 2" stroke={hcL} strokeLinecap="round" strokeWidth={0.8} fill="none" />
      </G>
    ),
    'twist-out': blobs([[21, 16], [27, 12], [33, 11], [39, 12], [44, 16]], 4.6),
    locs: (
      <G>
        {crown(26)}
        {[22, 27, 32, 37, 42].map((x) => (
          <Rect key={x} x={x - 2} y={12} width={4} height={10} rx={2} fill={hcT} stroke={hcD} strokeWidth={0.4} />
        ))}
      </G>
    ),
    'box braids': (
      <G>
        {crown(25)}
        <Path d="M24 13 L22 22 M32 11 L32 18 M40 13 L42 22" stroke={hcL} strokeWidth={0.6} />
      </G>
    ),
    cornrows: (
      <G>
        {crown(25)}
        {[24, 28, 32, 36, 40].map((x) => (
          <Path key={x} d={`M${x} 11.5 Q${x + (x - 32) * 0.25} 17 ${x + (x - 32) * 0.4} 22`} stroke={hcL} strokeWidth={0.6} fill="none" />
        ))}
      </G>
    ),
  };

  // ---- eyes and brows
  const eyeKind = pick(p, 'eyes');
  const lashes = pick(p, 'lashes') === 'lashes';
  const ry = { round: 2.5, almond: 1.9, monolid: 1.5, hooded: 2.1 }[eyeKind] * (expression === 'wow' ? 1.3 : 1);
  const iris = t(EYES[p.eyeColor] ?? EYES[0]!);
  // Closed for the moment: a happy arch (joy, the winking eye) or a soft line (blink).
  const shut = (x: number) =>
    expression === 'joy' || (expression === 'wink' && x > 32) ? 'happy' : expression === 'blink' ? 'closed' : null;
  const eye = (x: number) =>
    shut(x) ? (
      <Path
        key={x}
        d={shut(x) === 'happy' ? `M${x - 3} 31 Q${x} 27.8 ${x + 3} 31` : `M${x - 3} 30.3 Q${x} 31.8 ${x + 3} 30.3`}
        stroke={inkT}
        strokeWidth={1.1}
        fill="none"
        strokeLinecap="round"
      />
    ) : (
    <G key={x}>
      <Ellipse cx={x} cy={30.2} rx={3.1} ry={ry} fill={t(EYE_WHITE)} />
      <Circle cx={x} cy={30.3} r={Math.min(1.8, ry)} fill={iris} />
      <Circle cx={x} cy={30.3} r={0.8} fill={inkT} />
      <Circle cx={x + 0.7} cy={29.6} r={0.5} fill={WHITE} />
      {eyeKind === 'hooded' ? (
        <Path d={`M${x - 3.4} ${30.8 - ry} Q${x} ${29.1 - ry} ${x + 3.4} ${30.8 - ry} L${x + 3.4} ${31.6 - ry} Q${x} ${30.2 - ry} ${x - 3.4} ${31.6 - ry}Z`} fill={shade} />
      ) : null}
      <Path d={`M${x - 3.2} 30.2 Q${x} ${30.2 - ry * 1.55} ${x + 3.2} 30.2`} stroke={inkT} strokeWidth={lashes ? 1.1 : 0.7} fill="none" />
      {eyeKind === 'monolid' ? null : <Path d={`M${x - 2.6} ${29.3 - ry} Q${x} ${28.2 - ry} ${x + 2.6} ${29.3 - ry}`} stroke={shade} strokeWidth={0.45} fill="none" />}
      {lashes ? <Path d={`M${x + 2.6} ${30.2 - ry * 0.9} l1.3 -0.9 M${x + 1.6} ${30.2 - ry * 1.25} l0.9 -1.1`} stroke={inkT} strokeWidth={0.55} /> : null}
    </G>
    );
  const [bw, ba] = ({ thin: [0.9, 1.4], straight: [1.6, 0.2], arched: [1.4, 2.2], thick: [2.4, 1] } as const)[pick(p, 'brows')];
  const browColor = t(mixHex(hc, INK, 0.25));
  const lift = expression === 'wow' ? 1.8 : 0;
  const brow = (x: number, dir: number) => (
    <Path key={`b${x}`} d={`M${x - 3.4} ${26.2 - lift} Q${x} ${26.2 - ba - lift} ${x + 3.4} ${26.2 + dir * 0.3 - lift}`} stroke={browColor} strokeWidth={bw} fill="none" strokeLinecap="round" />
  );

  // ---- nose and mouth
  const nose = {
    small: <Path d="M32.6 31.5 q0.8 2.6 -1.2 3.2" stroke={shade} strokeWidth={0.8} fill="none" strokeLinecap="round" />,
    button: (
      <G>
        <Path d="M30.3 34.2 q1.7 1.4 3.4 0" stroke={shade} strokeWidth={0.8} fill="none" strokeLinecap="round" />
        <Ellipse cx={32} cy={33.2} rx={1.6} ry={1.1} fill={shade} opacity={0.25} />
      </G>
    ),
    broad: (
      <G>
        <Path d="M31 30.5 L30.4 33 M29 34 q1 1.2 3 0.8 q2 0.4 3 -0.8" stroke={shade} strokeWidth={0.9} fill="none" strokeLinecap="round" />
        <Circle cx={29.6} cy={34.2} r={0.5} fill={shade} />
        <Circle cx={34.4} cy={34.2} r={0.5} fill={shade} />
      </G>
    ),
    long: <Path d="M31.4 27.5 L31 33.6 M30 34.6 q2 1 4 0" stroke={shade} strokeWidth={0.8} fill="none" strokeLinecap="round" />,
  }[pick(p, 'nose')];
  const beard = pick(p, 'beard');
  const bearded = beard === 'short beard' || beard === 'full beard';
  const mouthKind = pick(p, 'mouth');
  const grin = (
    <G>
      <Path d="M28.2 38.2 Q32 38.9 35.8 38.2 Q35 42.4 32 42.4 Q29 42.4 28.2 38.2Z" fill={t(MOUTH_IN)} />
      <Path d="M28.8 38.5 Q32 39.2 35.2 38.5 L34.8 39.8 Q32 40.3 29.2 39.8Z" fill={t(EYE_WHITE)} />
    </G>
  );
  const mouth =
    expression === 'wow' ? (
      <Ellipse cx={32} cy={40} rx={1.9} ry={2.4} fill={t(MOUTH_IN)} />
    ) : expression === 'joy' ? (
      grin
    ) : expression === 'wink' ? (
      <Path d="M28.6 38.4 Q32 41.8 35.4 38.4" stroke={lip} strokeWidth={1.3} fill="none" strokeLinecap="round" />
    ) : bearded && mouthKind !== 'grin' ? (
      <Path d="M29.4 40 q2.6 1.3 5.2 0" stroke={p.hairColor < 4 ? t(PEARL) : inkT} strokeWidth={1.1} fill="none" />
    ) : (
      {
        smile: <Path d="M28.6 38.6 Q32 41.4 35.4 38.6" stroke={lip} strokeWidth={1.2} fill="none" strokeLinecap="round" />,
        grin,
        neutral: <Path d="M29.4 39.4 L34.6 39.4" stroke={lip} strokeWidth={1.2} strokeLinecap="round" />,
        smirk: <Path d="M29 39.6 Q32 40.2 35.4 38.4" stroke={lip} strokeWidth={1.2} fill="none" strokeLinecap="round" />,
      }[mouthKind]
    );
  const facialHair = {
    none: null,
    stubble: (
      <G>
        <Path d="M19 33 C19 43 25 46.5 32 46.5 C39 46.5 45 43 45 33 C43 40 38 42.5 32 42.5 C26 42.5 21 40 19 33Z" fill={hcT} opacity={0.24} />
        <Path d="M28 37 Q32 36 36 37" stroke={hcT} strokeWidth={1.6} opacity={0.2} />
      </G>
    ),
    moustache: <Path d="M27.4 37.4 C29 35.6 31 36.2 32 37 C33 36.2 35 35.6 36.6 37.4 C34.6 38.2 33 38 32 37.6 C31 38 29.4 38.2 27.4 37.4Z" fill={hcT} />,
    goatee: <Path d="M27.8 37.4 C30 36 31 36.4 32 37 C33 36.4 34 36 36.2 37.4 C34 38 30 38 27.8 37.4Z M29.3 41.4 C29.8 45.4 34.2 45.4 34.7 41.4 C33 42.4 31 42.4 29.3 41.4Z" fill={hcT} />,
    'short beard': (
      <G>
        <Path d="M18.6 31 C18.6 43 24.5 47.5 32 47.5 C39.5 47.5 45.4 43 45.4 31 C44 38 41 41 37 40.4 C35 38.6 33 39 32 39.3 C31 39 29 38.6 27 40.4 C23 41 20 38 18.6 31Z" fill={hcT} opacity={0.85} />
        <Path d="M27.6 37.3 C29 36 31 36.4 32 37 C33 36.4 35 36 36.4 37.3 C34.6 38 29.4 38 27.6 37.3Z" fill={hcT} />
      </G>
    ),
    'full beard': (
      <G>
        <Path d="M18.2 29 C18 45 24 50.5 32 50.5 C40 50.5 46 45 45.8 29 C44.5 37 41.5 40.5 37 40 C35 38.4 33 38.8 32 39.2 C31 38.8 29 38.4 27 40 C22.5 40.5 19.5 37 18.2 29Z" fill={hcT} />
        <Path d="M27.4 37.3 C29 35.8 31 36.3 32 37 C33 36.3 35 35.8 36.6 37.3 C34.6 38.2 29.4 38.2 27.4 37.3Z" fill={hcD} />
      </G>
    ),
  }[beard];

  // ---- head coverings
  const coverArt = {
    none: null,
    hijab: (
      <G>
        <Path d="M11 64 C11 52 14 44 17.5 40 C13 30 15 11 32 10 C49 11 51 30 46.5 40 C50 44 53 52 53 64Z" fill={cov} />
        <Path d="M19 31 C19 18 24 14.5 32 14.5 C40 14.5 45 18 45 31" fill="none" stroke={covEdge} strokeWidth={0.8} />
      </G>
    ),
    turban: (
      <G>
        <Path d="M17 25 C14 12 24 5 32 5 C40 5 50 12 47 25 C43 20 38 19 32 19.5 C26 19 21 20 17 25Z" fill={cov} />
        <Path d="M20 21 C24 12 36 9 45 16 M18 16 C26 9 38 10 44 21" stroke={covEdge} strokeWidth={0.9} fill="none" />
      </G>
    ),
    headwrap: (
      <G>
        <Path d="M17 24 C15 12 24 8 32 8 C40 8 49 12 47 24 C43 19 38 18 32 18.5 C26 18 21 19 17 24Z" fill={cov} />
        <Path d="M28 9 C24 2 30 0 32 6 C34 0 40 2 36 9Z" fill={cov} />
        <Path d="M20 18 C27 13 37 13 44 18" stroke={covEdge} strokeWidth={0.8} fill="none" />
      </G>
    ),
    kippah: <Path d="M24 13.5 C26 10 38 10 40 13.5 C36 12.5 28 12.5 24 13.5Z" fill={outT} />,
    beret: (
      <G>
        <Path d="M15 21 C16 9 40 6 49 15 C46 20 30 22 15 21Z" fill={t(BERET)} />
        <Circle cx={34} cy={8.5} r={1.6} fill={t(BERET)} />
      </G>
    ),
    'flat cap': <Path d="M17 21 C18 10 44 9 47 19 L53 21 C45 23 28 22 17 21Z" fill={t(FLAT_CAP)} />,
    beanie: (
      <G>
        <Path d="M17 22 C16 10 25 6 32 6 C39 6 48 10 47 22Z" fill={cov} />
        <Rect x={16} y={19} width={32} height={5} rx={2} fill={t(mixHex(out, BLACK, 0.12))} />
      </G>
    ),
    cap: (
      <G>
        <Path d="M17.5 21 C17 9 47 9 46.5 21Z" fill={cov} />
        <Path d="M17 21 C24 19 40 19 47 21 C46 24 18 24 17 21Z" fill={t(mixHex(out, BLACK, 0.2))} />
        <Circle cx={32} cy={10.4} r={1} fill={t(mixHex(out, BLACK, 0.2))} />
      </G>
    ),
  }[cover];

  // ---- accessories
  const accessory = {
    none: null,
    glasses: (
      <G>
        <Rect x={22.6} y={27.3} width={8.4} height={6} rx={1.6} fill="none" stroke={inkT} strokeWidth={1.2} />
        <Rect x={33} y={27.3} width={8.4} height={6} rx={1.6} fill="none" stroke={inkT} strokeWidth={1.2} />
        <Path d="M31 29.4 h2" stroke={inkT} strokeWidth={1} />
      </G>
    ),
    'round specs': (
      <G>
        <Circle cx={26.8} cy={30.2} r={4} fill="none" stroke={gold} strokeWidth={1} />
        <Circle cx={37.2} cy={30.2} r={4} fill="none" stroke={gold} strokeWidth={1} />
        <Path d="M30.8 30 h2.4" stroke={gold} />
      </G>
    ),
    pearls: (
      <G>
        {Array.from({ length: 9 }, (_, k) => {
          const f = k / 8;
          return <Circle key={k} cx={24 + f * 16} cy={50.5 + Math.sin(f * Math.PI) * 3.6} r={1.3} fill={t(PEARL)} stroke={t(PEARL_EDGE)} strokeWidth={0.4} />;
        })}
      </G>
    ),
    earrings: (
      <G>
        <Circle cx={18} cy={36.4} r={2} fill="none" stroke={gold} strokeWidth={0.9} />
        <Circle cx={46} cy={36.4} r={2} fill="none" stroke={gold} strokeWidth={0.9} />
      </G>
    ),
    stud: (
      <G>
        <Circle cx={17.6} cy={34.6} r={0.9} fill={gold} />
        <Circle cx={46.4} cy={34.6} r={0.9} fill={gold} />
      </G>
    ),
    'nose ring': <Circle cx={33.7} cy={34.6} r={1} fill="none" stroke={gold} strokeWidth={0.6} />,
    bindi: <Circle cx={32} cy={24.6} r={1} fill={t(BINDI)} />,
    flower: (
      <G x={43} y={17}>
        {[0, 72, 144, 216, 288].map((r) => (
          <Ellipse key={r} rx={2} ry={3.4} cy={-3} fill={t(PETAL)} rotation={r} />
        ))}
        <Circle r={1.6} fill={t(FLOWER_EYE)} />
      </G>
    ),
    bow: (
      <G>
        <Path d="M39 13 l-6 -4 v8z M39 13 l6 -4 v8z" fill={t(BOW)} />
        <Circle cx={39} cy={13} r={1.4} fill={t(BOW_KNOT)} />
      </G>
    ),
  }[pick(p, 'accessory')];

  // ---- glasses: each lens drawn about its eye (mirrored for the right one, so cat-eyes sweep outwards), with arms to the ears
  const lens = (shape: (dir: number) => ReactNode) =>
    [26.8, 37.2].map((x, k) => (
      <G key={x} transform={`translate(${x} 0) scale(${k === 0 ? 1 : -1} 1)`}>
        {shape(k === 0 ? 1 : -1)}
      </G>
    ));
  const frames = (color: string, width: number, shape: (dir: number) => ReactNode, bridge = 'M31 29.4 h2'): ReactNode => (
    <G>
      {lens(shape)}
      <Path d={`${bridge} M22.6 29 L18.6 28.6 M41.4 29 L45.4 28.6`} stroke={color} strokeWidth={width} fill="none" strokeLinecap="round" />
    </G>
  );
  const heart = 'M0 33 C-5 29.5 -4.8 26 -2.4 26.4 C-1 26.6 -0.3 27.4 0 28.2 C0.3 27.4 1 26.6 2.4 26.4 C4.8 26 5 29.5 0 33Z';
  const glasses = {
    none: null,
    square: frames(inkT, 1, () => <Rect x={-4.2} y={27.3} width={8.4} height={6} rx={1.6} fill="none" stroke={inkT} strokeWidth={1.2} />),
    round: frames(gold, 0.9, () => <Circle cy={30.2} r={4} fill="none" stroke={gold} strokeWidth={1} />, 'M30.8 30 h2.4'),
    'cat-eye': frames(inkT, 1, () => (
      <Path d="M-4.2 28.4 Q-5.2 26.2 -3.2 27.2 Q0 27.6 3.6 27.6 Q4.2 27.7 4 29.2 Q3.6 33 0 33 Q-3.8 33 -4.2 28.4Z" fill="none" stroke={inkT} strokeWidth={1.2} />
    )),
    aviator: frames(gold, 0.7, () => (
      <Path d="M-4.2 28 Q0 26.8 4 28 Q4.4 33.6 0.4 34.2 Q-4 33.8 -4.2 28Z" fill={t(AVIATOR_LENS)} fillOpacity={0.45} stroke={gold} strokeWidth={0.8} />
    ), 'M30.8 28.2 h2.4 M31 29.6 h2'),
    sunglasses: frames(inkT, 1, () => (
      <G>
        <Rect x={-4.4} y={27.2} width={8.8} height={6.2} rx={2.4} fill={t(SHADES)} />
        <Path d="M-2.6 28.6 l2 0" stroke={WHITE} strokeOpacity={0.35} strokeWidth={0.7} strokeLinecap="round" />
      </G>
    )),
    browline: frames(inkT, 1, () => (
      <G>
        <Path d="M-4.2 28.8 Q0 26.8 4.2 28.8" stroke={inkT} strokeWidth={1.9} fill="none" strokeLinecap="round" />
        <Path d="M-4 29 Q-3.8 33 0 33 Q3.8 33 4 29" stroke={gold} strokeWidth={0.6} fill="none" />
      </G>
    )),
    'big round': frames(inkT, 1, () => <Circle cy={30.4} r={5} fill="none" stroke={inkT} strokeWidth={1.1} />, 'M31.6 29.4 h0.8'),
    rimless: frames(gold, 0.5, () => <Rect x={-4.2} y={27.4} width={8.4} height={5.6} rx={2.2} fill={WHITE} fillOpacity={0.14} stroke={WHITE} strokeOpacity={0.55} strokeWidth={0.5} />),
    hexagon: frames(gold, 0.8, () => <Path d="M-2.1 26.6 L2.1 26.6 L4.2 30.2 L2.1 33.8 L-2.1 33.8 L-4.2 30.2Z" fill="none" stroke={gold} strokeWidth={0.9} />),
    'heart shades': frames(t(HEART_LENS), 0.9, () => <Path d={heart} fill={t(HEART_LENS)} fillOpacity={0.85} stroke={t(mixHex(HEART_LENS, BLACK, 0.3))} strokeWidth={0.6} />),
  }[pick(p, 'glasses')];

  // ---- earrings, from each lobe (hidden under a hijab)
  const pearl = (cx: number, cy: number, r: number) => <Circle cx={cx} cy={cy} r={r} fill={t(PEARL)} stroke={t(PEARL_EDGE)} strokeWidth={0.4} />;
  const ears = (one: (x: number) => ReactNode) => (hijab ? null : <G>{[17.6, 46.4].map((x) => <G key={x}>{one(x)}</G>)}</G>);
  const earrings = {
    none: null,
    studs: ears((x) => <Circle cx={x} cy={34.4} r={0.9} fill={gold} />),
    'pearl studs': ears((x) => pearl(x, 34.4, 1.1)),
    hoops: ears((x) => <Circle cx={x} cy={36.4} r={2} fill="none" stroke={gold} strokeWidth={0.9} />),
    'big hoops': ears((x) => <Circle cx={x} cy={38.2} r={3.8} fill="none" stroke={gold} strokeWidth={0.8} />),
    drops: ears((x) => (
      <G>
        <Path d={`M${x} 34.2 V36.4`} stroke={gold} strokeWidth={0.5} />
        <Path d={`M${x} 36 Q${x + 1.6} 38.4 ${x} 39.2 Q${x - 1.6} 38.4 ${x} 36Z`} fill={gold} />
      </G>
    )),
    'pearl drops': ears((x) => (
      <G>
        <Circle cx={x} cy={34.4} r={0.6} fill={gold} />
        <Path d={`M${x} 34.8 V36.2`} stroke={gold} strokeWidth={0.5} />
        {pearl(x, 37.4, 1.3)}
      </G>
    )),
    jhumkas: ears((x) => (
      <G>
        <Circle cx={x} cy={34.4} r={0.7} fill={gold} />
        <Path d={`M${x} 35 V35.8 M${x - 2.1} 38.2 Q${x} 34.6 ${x + 2.1} 38.2Z`} stroke={gold} strokeWidth={0.5} fill={gold} />
        {[-1.4, 0, 1.4].map((d) => <Circle key={d} cx={x + d} cy={39} r={0.45} fill={gold} />)}
      </G>
    )),
    dangles: ears((x) => (
      <G>
        <Path d={`M${x} 34.2 V39`} stroke={gold} strokeWidth={0.4} />
        <Circle cx={x} cy={35.6} r={0.55} fill={gold} />
        <Circle cx={x} cy={37.2} r={0.7} fill={gold} />
        <Circle cx={x} cy={39.2} r={0.95} fill={gold} />
      </G>
    )),
    'ear cuff': ears((x) => <Path d={`M${x - 2.3} 29.4 Q${x} 26.8 ${x + 2.3} 29.4 M${x - 2.4} 30.6 Q${x} 28 ${x + 2.4} 30.6`} stroke={gold} strokeWidth={0.7} fill="none" />),
  }[pick(p, 'earrings')];

  // ---- body
  const build = pick(p, 'build');
  const [sl, sr] = ({ slim: [16, 48], medium: [13, 51], broad: [9, 55] } as const)[build];
  const nw = { slim: 7, medium: 8.5, broad: 10.5 }[build];
  const nl = 32 - nw / 2;
  const nr = 32 + nw / 2;
  const top = {
    tee: <Path d={`M${nl - 1} 47.6 Q32 53 ${nr + 1} 47.6`} fill={skT} stroke={outD} strokeWidth={0.8} />,
    hoodie: (
      <G>
        <Path d={`M${nl - 4} 47 Q32 55 ${nr + 4} 47 Q${nr + 2} 51 32 52 Q${nl - 2} 51 ${nl - 4} 47Z`} fill={outD} />
        <Path d="M30 51.5 v6 M34 51.5 v6" stroke={t(mixHex(out, WHITE, 0.5))} strokeWidth={0.7} />
      </G>
    ),
    shirt: (
      <G>
        <Path d={`M${nl} 47.6 L32 53.5 L${nr} 47.6Z`} fill={skT} />
        <Path d={`M${nl - 1} 47 L31.6 53.6 L27 55 Z M${nr + 1} 47 L32.4 53.6 L37 55Z`} fill={t(SHIRT)} />
      </G>
    ),
    blazer: (
      <G>
        <Path d={`M${nl} 47.6 L32 56 L${nr} 47.6Z`} fill={t(SHIRT)} />
        <Path d={`M${nl - 1.5} 47.4 L32 60 L25 64 L${sl + 3} 64Z M${nr + 1.5} 47.4 L32 60 L39 64 L${sr - 3} 64Z`} fill={outD} />
      </G>
    ),
    polo: (
      <G>
        <Path d={`M${nl} 47.6 L32 50.6 L${nr} 47.6Z`} fill={skT} />
        <Path d={`M${nl - 1.5} 47.2 L32 50.6 L28.4 53.2Z M${nr + 1.5} 47.2 L32 50.6 L35.6 53.2Z`} fill={outL} />
        <Path d="M32 50.6 V56.4" stroke={outD} strokeWidth={0.6} />
        <Circle cx={32.8} cy={52.6} r={0.5} fill={outL} />
        <Circle cx={32.8} cy={54.8} r={0.5} fill={outL} />
      </G>
    ),
    turtleneck: <Path d="M27.6 52 Q32 54 36.4 52" stroke={outD} strokeWidth={0.6} fill="none" opacity={0.5} />,
    'v-neck': <Path d={`M${nl - 1} 47.6 L32 55 L${nr + 1} 47.6Z`} fill={skT} stroke={outD} strokeWidth={0.8} />,
    tank: (
      <Path
        d={`M${nl - 2.5} 47.8 L${nl - 3.4} 52 C${nl - 4} 56 ${nl - 6} 59 ${nl - 7} 64 L${nr + 7} 64 C${nr + 6} 59 ${nr + 4} 56 ${nr + 3.4} 52 L${nr + 2.5} 47.8 L${nr + 1} 47.8 Q32 54 ${nl - 1} 47.8Z`}
        fill={outT}
      />
    ),
    'denim jacket': (
      <G>
        <Path d={`M${nl - 2} 47.4 L${nr + 2} 47.4 L35.6 64 L28.4 64Z`} fill={t(SHIRT)} />
        <Path d={`M${nl} 47.6 Q32 51.6 ${nr} 47.6`} fill={skT} />
        <Path d={`M${nl - 2} 47.2 L${nl - 6.5} 49.6 L${nl - 1.4} 53.4Z M${nr + 2} 47.2 L${nr + 6.5} 49.6 L${nr + 1.4} 53.4Z`} fill={outD} />
        <Path d="M19 55.4 h5.6 v3.8 h-5.6Z M39.4 55.4 h5.6 v3.8 h-5.6Z" fill="none" stroke={outL} strokeWidth={0.5} strokeDasharray="0.8 0.6" />
      </G>
    ),
    kurta: (
      <G>
        <Path d="M32 48.6 V58.6" stroke={outD} strokeWidth={0.7} />
        {[50.6, 53.2, 55.8].map((y) => <Circle key={y} cx={32.9} cy={y} r={0.55} fill={gold} />)}
        <Path d="M27.4 49.4 Q29.6 55 30.6 60 M36.6 49.4 Q34.4 55 33.4 60" stroke={gold} strokeWidth={0.4} strokeDasharray="0.6 0.7" fill="none" />
      </G>
    ),
    cardigan: (
      <G>
        <Path d={`M${nl - 1} 47.4 L32 58 L${nr + 1} 47.4Z`} fill={t(SHIRT)} />
        <Path d={`M${nl} 47.6 Q32 51 ${nr} 47.6`} fill={skT} />
        <Path d={`M${nl - 1} 47.4 L32 58 L${nr + 1} 47.4 M32 58 V64`} stroke={outD} strokeWidth={0.9} fill="none" />
        <Circle cx={31} cy={60} r={0.6} fill={outD} />
        <Circle cx={31} cy={62.6} r={0.6} fill={outD} />
      </G>
    ),
    'striped tee': (
      <G>
        <G clipPath={`url(#b${uid})`}>
          {[51.6, 55.2, 58.8, 62.4].map((y) => <Rect key={y} x={0} y={y} width={64} height={1.6} fill={outL2} />)}
        </G>
        <Path d={`M${nl - 1} 47.6 Q32 53 ${nr + 1} 47.6`} fill={skT} stroke={outD} strokeWidth={0.8} />
      </G>
    ),
    overalls: (
      <G>
        <Path d={`M${nl - 1} 47.6 Q32 52.4 ${nr + 1} 47.6`} fill={skT} stroke={t(mixHex(SHIRT, BLACK, 0.15))} strokeWidth={0.7} />
        <Path d={`M${nl - 3} 48 L25.6 55 M${nr + 3} 48 L38.4 55`} stroke={outT} strokeWidth={2.2} />
        <Path d="M24.6 54.4 H39.4 V64 H24.6Z" fill={outT} />
        <Path d="M28.4 57 h7.2 v3.6 h-7.2Z" fill="none" stroke={outD} strokeWidth={0.5} />
        <Circle cx={25.8} cy={55.4} r={0.8} fill={gold} />
        <Circle cx={38.2} cy={55.4} r={0.8} fill={gold} />
      </G>
    ),
    scarf: <Path d={`M${nl - 1} 47.6 Q32 53 ${nr + 1} 47.6`} fill={skT} stroke={outD} strokeWidth={0.8} />,
    sweater: (
      <G>
        <Path d={`M${nl} 47.6 Q32 52 ${nr} 47.6`} fill={skT} />
        <Path d={`M${nl - 1.4} 47.4 Q32 53.6 ${nr + 1.4} 47.4`} stroke={outD} strokeWidth={2.2} fill="none" />
        <Path d="M26.6 56 v8 M37.4 56 v8 M24.6 56 v8 M39.4 56 v8" stroke={outD} strokeWidth={0.5} opacity={0.55} />
      </G>
    ),
  }[pick(p, 'top')];
  const topKind = pick(p, 'top');
  // Some tops show what's under them: skin for a tank, a cream tee under overalls.
  const bodyFill = topKind === 'tank' ? skT : topKind === 'overalls' ? t(SHIRT) : outT;
  const bodyPath = `M${sl} 64 C${sl + 1} 52 21 47.5 32 47.5 C43 47.5 ${sr - 1} 52 ${sr} 64Z`;
  // Worn over the neck: a turtleneck's roll, a scarf.
  const overNeck =
    topKind === 'turtleneck' ? (
      <G>
        <Rect x={nl - 1.2} y={43.4} width={nw + 2.4} height={6.2} rx={2.2} fill={outT} />
        <Path d={`M${nl + 1} 44.4 v4.4 M32 44.4 v4.4 M${nr - 1} 44.4 v4.4`} stroke={outD} strokeWidth={0.5} opacity={0.6} />
      </G>
    ) : topKind === 'scarf' ? (
      <G>
        <Path d={`M${nl - 2.6} 45 Q32 49.6 ${nr + 2.6} 45 L${nr + 3} 48.8 Q32 54 ${nl - 3} 48.8Z`} fill={scarf} />
        <Path d={`M${nr - 0.6} 49.4 L${nr + 0.8} 58.4 L${nr + 4.4} 57.8 L${nr + 3} 48.6Z`} fill={scarfD} />
        <Path d={`M${nr + 1} 58.6 v1.2 M${nr + 2.2} 58.4 v1.2 M${nr + 3.4} 58.2 v1.2`} stroke={scarfD} strokeWidth={0.5} />
      </G>
    ) : topKind === 'kurta' ? (
      <Rect x={nl - 0.6} y={46.2} width={nw + 1.2} height={2.6} rx={1} fill={outD} />
    ) : null;
  const body = (
    <G>
      <Defs>
        <ClipPath id={`b${uid}`}>
          <Path d={bodyPath} />
        </ClipPath>
      </Defs>
      <Path d={bodyPath} fill={bodyFill} stroke={inkT} strokeWidth={0.55} />
      {top}
      <Rect x={nl} y={40} width={nw} height={9.5} fill={skT} />
      <Rect x={nl} y={40} width={nw} height={3.4} fill={shade} opacity={0.45} />
      {overNeck}
    </G>
  );
  const head = (
    <G>
      {hijab ? null : (
        <G>
          <Ellipse cx={17.6} cy={31} rx={2.3} ry={3.4} fill={skT} stroke={inkT} strokeWidth={0.5} />
          <Ellipse cx={46.4} cy={31} rx={2.3} ry={3.4} fill={skT} stroke={inkT} strokeWidth={0.5} />
          <Path d="M17 30 q1 1.2 0.2 2.6 M47 30 q-1 1.2 -0.2 2.6" stroke={shade} strokeWidth={0.5} fill="none" />
        </G>
      )}
      <Path d={face} fill={skT} />
      <Path d={face} fill="none" stroke={inkT} strokeWidth={0.62} />
      {eye(26.8)}
      {eye(37.2)}
      {brow(26.8, 1)}
      {brow(37.2, -1)}
      {nose}
      {pick(p, 'blush') === 'blush' ? (
        <G>
          <Ellipse cx={23.5} cy={35} rx={2.5} ry={1.4} fill={t(BLUSH)} opacity={0.35} />
          <Ellipse cx={40.5} cy={35} rx={2.5} ry={1.4} fill={t(BLUSH)} opacity={0.35} />
        </G>
      ) : null}
      {pick(p, 'freckles') === 'on' && [23, 41].map((x) => (
        <G key={x} opacity={0.45}>
          <Circle cx={x - 1.3} cy={35.4} r={0.27} fill={lip} />
          <Circle cx={x} cy={34.8} r={0.32} fill={lip} />
          <Circle cx={x + 1.25} cy={35.6} r={0.26} fill={lip} />
        </G>
      ))}
      {facialHair}
      {mouth}
    </G>
  );

  if (hijab) {
    return (
      <G>
        {body}
        {coverArt}
        {head}
        {glasses}
        {earrings}
        {accessory}
      </G>
    );
  }
  return (
    <G>
      <G transform={headTransform}>{showHair ? back[hair] : null}</G>
      {body}
      <G transform={headTransform}>
        {head}
        {showHair ? front[hair] : null}
        {earrings}
        {coverArt}
        {glasses}
        {accessory}
      </G>
    </G>
  );
}

const POST_INK = '#192F43';
const STOCK = '#FFF7E4';
const SEAL = '#A6402F';

// Cut the perforations into the outline, so the actual page shows through at every edge.
function stampEdge(columns: number, rows: number) {
  const edge = (dx: number, dy: number, count: number) => {
    const r = (Math.abs(dx) + Math.abs(dy)) / count * 0.23;
    const x = Math.sign(dx) * r;
    const y = Math.sign(dy) * r;
    const side = `l${dx / count / 2 - x} ${dy / count / 2 - y}`;
    return (side + `a${r} ${r} 0 0 0 ${2*x} ${2*y}` + side).repeat(count);
  };
  return 'M1 1' + edge(62, 0, columns) + edge(0, 70, rows) + edge(-62, 0, columns) + edge(0, -70, rows) + 'Z';
}
const FULL_EDGE = stampEdge(14, 16);
const SMALL_EDGE = stampEdge(8, 9);

/** A keepsake stamp. Small list and nav versions reserve the whole print for the face. */
export const FilmPortrait = memo(function FilmPortrait({ portrait, size, frame = '01', face = null, charms, name, birthday, tilted = false, paintedArt = false }: {
  portrait: Portrait; size: number; hole?: string; frame?: string; face?: PortraitExpression | null;
  charms?: readonly string[];
  name?: string;
  birthday?: string;
  tilted?: boolean;
  /**
   * Paint the portrait as a Skia image over the film (`portraitImage.ts`) instead of ~200 live SVG shapes: the frame
   * draws in a few ms instead of ~70 (the portrait page, where it is big and changes as you choose; the chat's header,
   * where the live SVG cost 73 ms frames as the chat opened).
   */
  paintedArt?: boolean;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const small = size < 90;
  const postmark = small ? undefined : birthdayLabel(birthday)?.toUpperCase();
  const caption = name?.trim().replace(/\s+/g, ' ') || 'You';
  // Wide glyphs need more room. Reserve the last ten units for the stamp number.
  const units = Array.from(caption).reduce((n, c) => n + (/[ilI .']/.test(c) ? 0.36 : /[a-z0-9]/.test(c) ? 0.61 : 1), 0);
  const captionSize = Math.min(5.2, 43 / units);
  const edge = small ? SMALL_EDGE : FULL_EDGE;
  const height = small ? 61 : 54;
  const bg = PICTURE_BG[portrait.film] ?? PICTURE_BG[2]!;
  const painted = paintedArt && !charms?.length && !(small && tilted);
  const unit = size / (tilted ? 78 : 72);
  const origin = tilted ? -3 : 0;
  // The picture square (5, 5, 54 × 54 on the film) in the portrait's own units: its group is translate(1.6 4.5) scale(0.95).
  // Small: the picture is 54 × 61 and the portrait's group is translate(-3.2 3) scale(1.1); it is painted as the 61-unit
  // square from (5, 5) and clipped to the picture's width.
  const artSide = small ? 61 : 54;
  const artUri = !painted ? null : small
    ? portraitArtUri(portrait, face, `${(5 + 3.2) / 1.1} ${(5 - 3) / 1.1} ${61 / 1.1} ${61 / 1.1}`, Math.round(61 * unit * PixelRatio.get()))
    : portraitArtUri(portrait, face, `${(5 - 1.6) / 0.95} ${(5 - 4.5) / 0.95} ${54 / 0.95} ${54 / 0.95}`, Math.round(54 * unit * PixelRatio.get()));
  const film = (
    <Svg pointerEvents="none" width={size * (tilted ? 70 / 78 : 64 / 72)} height={size} viewBox={tilted ? '-3 -3 70 78' : '0 0 64 72'}>
      {/* Rotate the paths before rasterization to keep the perforations and type crisp. */}
      <G transform={tilted ? 'rotate(4 32 36)' : undefined}>
        <Defs>
          <ClipPath id={`c${id}`}>
            <Rect x={5} y={5} width={54} height={height} />
          </ClipPath>
        </Defs>
        <Path d={edge} fill="#462C1B" opacity={0.18} transform="translate(0 0.65)" />
        <Path d={edge} fill={STOCK} stroke="#B8A783" strokeWidth={0.29} />
        <G clipPath={`url(#c${id})`}>
          <Rect x={5} y={5} width={54} height={height} fill={bg} />
          <Circle cx={32} cy={34} r={22} fill={WHITE} opacity={0.23} />
          <Path d="M11 12Q11 15 13 15Q11 15 11 18Q11 15 9 15Q11 15 11 12 M53 38Q53 42 56 42Q53 42 53 46Q53 42 50 42Q53 42 53 38 M10 39v2m-1 -1h2" fill={STOCK} stroke={STOCK} strokeWidth={0.3} />
          <G transform={small ? 'translate(-3.2 3) scale(1.1)' : 'translate(1.6 4.5) scale(0.95)'}>
            {painted ? null : <Art p={portrait} face={face} />}
            {charms?.length ? <Necklace charms={charms} build={pick(portrait, 'build')} /> : null}
          </G>
        </G>
        <Rect x={5} y={5} width={54} height={height} stroke={POST_INK} strokeWidth={0.55} fill="none" />
        {!small ? (
          <G fill={POST_INK}>
            <SvgText x={5} y={66.6} fontSize={captionSize} fontFamily="serif" fontWeight="bold">{caption}</SvgText>
            {units * captionSize < 30 && <Path d="M37 65H49" stroke={POST_INK} strokeWidth={0.35} />}
            <SvgText x={59} y={66.8} fontSize={6} fontWeight="bold" fontFamily="serif" textAnchor="end">{frame}</SvgText>
          </G>
        ) : null}
        {postmark ? (
          <G transform="rotate(-17 53 10)">
            <Circle cx={53} cy={10} r={9.6} fill={STOCK} stroke={SEAL} strokeWidth={0.55} />
            <Circle cx={53} cy={10} r={8.3} stroke={SEAL} strokeWidth={0.32} fill="none" />
            <Path d="M49 6.7h8M49 13.3h8" stroke={SEAL} strokeWidth={0.25} />
            <SvgText x={53} y={11.25} fontSize={3.55} fontWeight="bold" fill={SEAL} textAnchor="middle">{postmark}</SvgText>
          </G>
        ) : null}
      </G>
    </Svg>
  );
  if (!painted) return film;
  return (
    <View style={{ width: size * (tilted ? 70 / 78 : 64 / 72), height: size }}>
      {film}
      {artUri && small ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 5 * unit, top: 5 * unit, width: 54 * unit, height: 61 * unit, overflow: 'hidden' }}>
          <Image source={{ uri: artUri }} cachePolicy="memory" style={{ width: artSide * unit, height: artSide * unit }} />
        </View>
      ) : artUri ? (
        <Image source={{ uri: artUri }} transition={90} cachePolicy="memory" pointerEvents="none"
          style={{
            position: 'absolute', left: (5 - origin) * unit, top: (5 - origin) * unit, width: 54 * unit, height: 54 * unit,
            // Turned with the film (rotate(4 32 36)).
            transformOrigin: [27 * unit, 31 * unit, 0], transform: tilted ? [{ rotate: '4deg' }] : [],
          }} />
      ) : null}
    </View>
  );
});

/** The most charms the necklace shows (the newest); more would crowd it. */
const NECKLACE_MAX = 5;

/**
 * A fine gold chain worn over the top: it comes out from under the collar either side of the neck, dips onto the chest, and the
 * charms hang together at its lowest point (the newest in the middle). Sized to the build's neck.
 */
function Necklace({ charms, build }: { charms: readonly string[]; build: string }) {
  const shown = charms.slice(-NECKLACE_MAX);
  const nw = ({ slim: 7, medium: 8.5, broad: 10.5 } as Record<string, number>)[build] ?? 8.5;
  // The chain comes out from under the collar either side of the neck (the neck is too short to show it there: it
  // would cross the chin) and dips onto the chest.
  const a = { x: 32 - nw / 2 - 1.2, y: 48.6 };
  const b = { x: 32 + nw / 2 + 1.2, y: 48.6 };
  const c = { x: 32, y: 57 };
  const at = (t: number) => ({
    x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t ** 2 * b.x,
    y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t ** 2 * b.y,
  });
  // The charms sit close together round the bottom of the chain.
  const spread = Math.min(0.5, 0.11 * (shown.length - 1));
  return (
    <G>
      <Path d={`M${a.x} ${a.y} Q${c.x} ${c.y} ${b.x} ${b.y}`} stroke={CHAIN_DARK} strokeWidth={0.75} fill="none" strokeLinecap="round" />
      <Path d={`M${a.x} ${a.y - 0.25} Q${c.x} ${c.y - 0.25} ${b.x} ${b.y - 0.25}`} stroke={CHAIN} strokeWidth={0.45} fill="none" strokeLinecap="round" />
      {shown.map((color, i) => {
        const t = shown.length === 1 ? 0.5 : 0.5 - spread / 2 + (spread * i) / (shown.length - 1);
        const { x, y } = at(t);
        return (
          <G key={i}>
            <Path d={`M${x} ${y} L${x} ${y + 0.9}`} stroke={CHAIN} strokeWidth={0.4} />
            <Circle cx={x} cy={y + 2.2} r={1.55} fill={CHAIN_DARK} />
            <Circle cx={x} cy={y + 2.05} r={1.15} fill={color} />
            <Circle cx={x - 0.4} cy={y + 1.65} r={0.35} fill={WHITE} opacity={0.75} />
          </G>
        );
      })}
    </G>
  );
}

/**
 * Just the person, out of the film: a round die-cut sticker of them (a white edge, the film's backdrop behind), drawn
 * with a passing `face` when there is one. The portrait maker's little "you" that hops out of the frame and follows you
 * down the choices.
 */
export const PortraitSticker = memo(function PortraitSticker({ portrait, size, face = null, svgRef }: { portrait: Portrait; size: number; face?: PortraitExpression | null; svgRef?: Ref<Svg> }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg pointerEvents="none" ref={svgRef} width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <ClipPath id={`s${id}`}>
          <Circle cx={32} cy={32} r={29} />
        </ClipPath>
      </Defs>
      <Circle cx={32} cy={32} r={31.5} fill={WHITE} />
      <G clipPath={`url(#s${id})`}>
        <Rect width={64} height={64} fill={PICTURE_BG[portrait.film] ?? PICTURE_BG[2]} />
        <G transform="translate(0 4)">
          <Art p={portrait} face={face} />
        </G>
      </G>
      <Circle cx={32} cy={32} r={29} fill="none" stroke={BLACK} strokeOpacity={0.12} strokeWidth={0.8} />
    </Svg>
  );
});

/**
 * Just the picture, without the film around it, for a cameo set into something (the portrait-frame keepsake): the
 * portrait's own background, the face and a soft vignette, filling `width` × `height` (cropped to the picture's 48:66).
 */
export const CameoPortrait = memo(function CameoPortrait({ portrait, width, height }: { portrait: Portrait; width: number; height: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  // Show the head and shoulders: the picture's upper part, scaled to the cameo's shape.
  const viewH = PIC.w * (height / width);
  const top = PIC.y + Math.max(0, (PIC.h - viewH) * 0.35);
  return (
    <Svg pointerEvents="none" width={width} height={height} viewBox={`${PIC.x} ${top} ${PIC.w} ${viewH}`} preserveAspectRatio="xMidYMid slice">
      <Defs>
        <RadialGradient id={`v${id}`} cx="50%" cy="42%" r="70%">
          <Stop offset="0.55" stopColor={BLACK} stopOpacity={0} />
          <Stop offset="1" stopColor={BLACK} stopOpacity={0.42} />
        </RadialGradient>
      </Defs>
      <Rect x={PIC.x} y={top} width={PIC.w} height={viewH} fill={PICTURE_BG[portrait.film] ?? PICTURE_BG[2]} />
      <G transform={`translate(${ART.x} ${ART.y}) scale(${ART.scale})`}>
        <Art p={portrait} face={null} />
      </G>
      <Rect x={PIC.x} y={top} width={PIC.w} height={viewH} fill={`url(#v${id})`} />
    </Svg>
  );
});

/** Where each zoom looks, in the picture's own 64 × 64 drawing: a square around the head, eyes, nose and mouth. */
export const ZOOM_BOX: Record<PortraitZoom, string> = {
  whole: '2 0 60 60',
  face: '11 7 42 42',
  chin: '15 22 34 34',
  ears: '3 21 24 24',
  head: '4 -3 56 56',
  eyes: '17 14 30 30',
  mouth: '20 27 24 24',
};

/**
 * A choice in the portrait maker: the portrait itself (with that one part changed) on its film's background, looking
 * at the part it's about, so a choice is seen rather than read. Fills a `size` square.
 */
export const PortraitPart = memo(function PortraitPart({ portrait, zoom, size }: { portrait: Portrait; zoom: PortraitZoom; size: number }) {
  return (
    <Svg pointerEvents="none" width={size} height={size} viewBox={ZOOM_BOX[zoom]}>
      <Rect x={-10} y={-10} width={84} height={84} fill={PICTURE_BG[portrait.film] ?? PICTURE_BG[2]} />
      <Art p={portrait} />
    </Svg>
  );
}, (a, b) => a.size === b.size && a.zoom === b.zoom && encodePortrait(a.portrait) === encodePortrait(b.portrait));
