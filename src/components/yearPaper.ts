import { FilterMode, MipmapMode, PaintStyle, Skia, TileMode, type SkCanvas, type SkImage } from '@shopify/react-native-skia';
import { fillPoints, LETTER_TALL, SLIP_TALL } from '../lib/yearTake';
import { yearPressed, YEAR_SHEET } from '../theme/volume';

/**
 * The paper in the year's take, painted once: a slip, and a sealed letter at three sizes (one shrunk from large to a calendar's day lost its flap and seal).
 * Moving, they are only pictures laid down by the graphics chip (`Atlas`), hundreds at a time.
 */
export interface PaperColors { slip: string; slipEdge: string; paper: string; edge: string; rule: string; seal: string; sealLight: string; shadow: string }
/** Widths in pixels, small to large, and the room round each for its shadow. */
const LETTERS = [48, 132, 420] as const;
const SLIP = 30;
const ROOM = 0.14;
export interface Cell { x: number; y: number; w: number; h: number; /** The paper's own width in it. */ size: number }
export interface YearPaper { image: SkImage; slip: Cell; letters: Cell[] }

function cells(): { slip: Cell; letters: Cell[]; width: number; height: number } {
  let x = 0;
  const cell = (size: number, tall: number): Cell => {
    const c = { x, y: 0, w: Math.ceil(size * (1 + ROOM * 2)), h: Math.ceil(size * (tall + ROOM * 2)), size };
    x += c.w + 2;
    return c;
  };
  const letters = LETTERS.map((w) => cell(w, LETTER_TALL));
  const slip = cell(SLIP, SLIP_TALL);
  return { slip, letters, width: x, height: Math.max(...letters.map((c) => c.h), slip.h) };
}

function paint(color: string, stroke?: number) {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  if (stroke) { p.setStyle(PaintStyle.Stroke); p.setStrokeWidth(stroke); }
  return p;
}
function sheet(canvas: SkCanvas, c: Cell, tall: number, color: string, edge: string, shadow: string) {
  const w = c.size;
  const box = Skia.RRectXY(Skia.XYWHRect(c.x + w * ROOM, c.y + w * ROOM, w, w * tall), w * 0.035, w * 0.035);
  const under = paint(shadow);
  under.setMaskFilter(Skia.MaskFilter.MakeBlur(0, w * 0.035, true));
  canvas.save();
  canvas.translate(0, w * 0.035);
  canvas.drawRRect(box, under);
  canvas.restore();
  canvas.drawRRect(box, paint(color));
  // Light from the top left, like everything else on the desk.
  const light = Skia.Paint();
  light.setAntiAlias(true);
  light.setShader(Skia.Shader.MakeLinearGradient({ x: c.x, y: c.y }, { x: c.x + w, y: c.y + w * tall }, [Skia.Color('rgba(255,255,255,0.3)'), Skia.Color('rgba(255,255,255,0)'), Skia.Color('rgba(0,0,0,0.14)')], [0, 0.45, 1], TileMode.Clamp));
  canvas.drawRRect(box, light);
  canvas.drawRRect(box, paint(edge, Math.max(1, w * 0.008)));
}
function letter(canvas: SkCanvas, c: Cell, k: PaperColors) {
  sheet(canvas, c, LETTER_TALL, k.paper, k.edge, k.shadow);
  const w = c.size;
  const [l, t] = [c.x + w * ROOM, c.y + w * ROOM];
  const tip = t + w * LETTER_TALL * 0.56;
  const flap = Skia.PathBuilder.Make().moveTo(l, t).lineTo(l + w / 2, tip).lineTo(l + w, t).build();
  const fold = paint(k.shadow, Math.max(1.4, w * 0.02));
  fold.setMaskFilter(Skia.MaskFilter.MakeBlur(0, w * 0.012, true));
  canvas.save();
  canvas.clipRect(Skia.XYWHRect(l, t, w, w * LETTER_TALL), 1, true);
  canvas.translate(0, w * 0.014);
  canvas.drawPath(flap, fold);
  canvas.restore();
  canvas.drawPath(flap, paint(k.rule, Math.max(1.4, w * 0.011)));
  // The wax: a day's letter is known by it, so on the smallest it is larger.
  const r = w * (w < 60 ? 0.13 : 0.085);
  canvas.drawCircle(l + w / 2, tip + r * 0.12, r * 1.04, paint(k.shadow));
  const wax = paint(k.seal);
  wax.setShader(Skia.Shader.MakeRadialGradient({ x: l + w / 2 - r * 0.35, y: tip - r * 0.4 }, r * 1.6, [Skia.Color(k.sealLight), Skia.Color(k.seal)], null, TileMode.Clamp));
  canvas.drawCircle(l + w / 2, tip, r, wax);
  if (w > 60) canvas.drawCircle(l + w / 2, tip, r * 0.66, paint(k.sealLight, Math.max(1, r * 0.08)));
}

export function paintYearPaper(colors: PaperColors): YearPaper | null {
  const { slip, letters, width, height } = cells();
  const surface = Skia.Surface.Make(width, height);
  if (!surface) return null;
  const canvas = surface.getCanvas();
  sheet(canvas, slip, SLIP_TALL, colors.slip, colors.slipEdge, colors.shadow);
  for (const c of letters) letter(canvas, c, colors);
  surface.flush();
  const image = surface.makeImageSnapshot().makeNonTextureImage();
  return image ? { image, slip, letters } : null;
}

/** The shapes are read at half size: a slip is larger than what is lost. */
const READ = 0.5;
/**
 * One place for each day inside the year's numerals, exactly as they are pressed into the diary's cover (two over two), as large as `width` × `height` lets them.
 * `die` is that cover's own sheet of numerals; without it the days stand in a plain block.
 */
export function numeralPlaces(die: SkImage | null, year: number, count: number, width: number, height: number): { places: [number, number][]; pitch: number } {
  const { width: dw, height: dh } = YEAR_SHEET.cover;
  // Set on a cover of any size, then measured and scaled to the room.
  const set = yearPressed('cover', year, YEAR_SHEET.cover.across, YEAR_SHEET.cover.down);
  const left = Math.min(...set.map((d) => d.x - (dw * d.scale) / 2));
  const right = Math.max(...set.map((d) => d.x + (dw * d.scale) / 2));
  const top = Math.min(...set.map((d) => d.y - (dh * d.scale) / 2));
  const bottom = Math.max(...set.map((d) => d.y + (dh * d.scale) / 2));
  const k = Math.min(width / (right - left), height / (bottom - top));
  const [w, h] = [(right - left) * k, (bottom - top) * k];
  const [x0, y0] = [(width - w) / 2, (height - h) / 2];
  let inside: (x: number, y: number) => boolean = () => true;
  const [pw, ph] = [Math.ceil(w * READ), Math.ceil(h * READ)];
  const surface = die ? Skia.Surface.Make(pw, ph) : null;
  if (die && surface) {
    const canvas = surface.getCanvas();
    const cell = die.width() / 10;
    for (const d of set) {
      const [cw, ch] = [dw * d.scale * k * READ, dh * d.scale * k * READ];
      canvas.drawImageRectOptions(die, Skia.XYWHRect(d.digit * cell, 0, cell, die.height()), Skia.XYWHRect((d.x - left) * k * READ - cw / 2, (d.y - top) * k * READ - ch / 2, cw, ch), FilterMode.Linear, MipmapMode.None);
    }
    surface.flush();
    const pixels = surface.makeImageSnapshot().makeNonTextureImage()?.readPixels();
    if (pixels) inside = (x, y) => (pixels[(Math.min(ph - 1, Math.floor(y * READ)) * pw + Math.min(pw - 1, Math.floor(x * READ))) * 4 + 3] ?? 0) > 90;
  }
  const { points, pitch } = fillPoints(inside, w, h, count);
  return { places: points.map(([x, y]) => [x + x0, y + y0]), pitch };
}
