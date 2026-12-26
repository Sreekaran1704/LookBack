import type { SkCanvas, SkImage, SkPath, Skia as SkiaApi } from '@shopify/react-native-skia';

/**
 * What Chatter's comic panel shows when a friend sent something that isn't words, painted as things lying on its paper under the app's one lamp (top left):
 * a voice is tape run out of a cassette with its waveform on it; a song is a record whose grooves come loose and become the staff; an emoji is a die-cut vinyl
 * sticker with a corner lifting. Painted once each (`usePainted`), in dp: the canvas is already scaled. (Skia is passed in, so they can be painted and judged off the phone.)
 */
type Sk = typeof SkiaApi;
// Skia's enums by number, so nothing here needs the native module: Clamp tiles, stroke style, normal blur.
const [CLAMP, STROKE, NORMAL, ROUND, INTERSECT, DIFFERENCE] = [0, 1, 0, 1, 1, 0];
const SHADE = '#1A0E06';

function paint(Skia: Sk, color: string, alpha = 1) {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  p.setAlphaf(alpha);
  return p;
}
function pen(Skia: Sk, color: string, width: number, alpha = 1) {
  const p = paint(Skia, color, alpha);
  p.setStyle(STROKE);
  p.setStrokeWidth(width);
  p.setStrokeCap(ROUND);
  return p;
}
function soft(Skia: Sk, alpha: number, blur: number) {
  const p = paint(Skia, SHADE, alpha);
  p.setMaskFilter(Skia.MaskFilter.MakeBlur(NORMAL, blur, true));
  return p;
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

/** Recording tape: charcoal, never brown, with the lamp lying along it as one cool, narrow shine. */
const TAPE = { deep: '#17161B', lit: '#37353D', shine: '#E9EDF4', print: '#F6EDDA', leader: '#EFE6D2' } as const;

/**
 * The tape between the cassette's foot and whoever is speaking, so the voice is plainly theirs: pulled tight and seen on its edge, two fine straight strands, out of one reel and
 * back to the other. Never one thick strand, and never a curve: that looked like something else.
 */
export function drawHanging(Skia: Sk, c: SkCanvas, from: readonly [number, number], to: readonly [number, number], tall: number) {
  const w = tall * 0.11;
  for (const [x1, x2] of [[from[0] - tall * 0.95, to[0] - tall * 0.3], [from[0] + tall * 0.95, to[0] + tall * 0.3]] as const) {
    const p = Skia.PathBuilder.Make().moveTo(x1, from[1]).lineTo(x2, to[1]).build();
    c.save(); c.translate(w * 0.8, w); const shade = pen(Skia, SHADE, w, 0.28); shade.setMaskFilter(Skia.MaskFilter.MakeBlur(NORMAL, w * 0.6, true)); c.drawPath(p, shade); c.restore();
    c.drawPath(p, pen(Skia, TAPE.deep, w));
    c.save(); c.translate(-w * 0.25, 0); c.drawPath(p, pen(Skia, TAPE.shine, w * 0.28, 0.5)); c.restore();
  }
}

/**
 * The tape run out from behind whoever is speaking toward you, lying flat on the paper: a smooth, dark, glossy strip with their voice on it, printed as bars as tall as they were
 * loud, and the pale leader every tape ends in. (It once stood on its edge in brown ripples and looked like anything but tape.) `bars`: how loud they were, 0 to 1 each.
 */
export function drawTape(Skia: Sk, c: SkCanvas, { from, to, low, behind, tall, bars }: { from: number; to: number; /** The height its middle lies at. */ low: number; /** How much lower it starts, behind them. */ behind: number; /** The tape's own width. */ tall: number; bars: readonly number[] }) {
  const long = to - from;
  // Up from behind them, then all but straight: one slow, shallow bend, as a strip that was wound up lies.
  const mid = (x: number) => { const t = (x - from) / long; return low + behind * (1 - smooth(t / 0.26)) - Math.sin(smooth((t - 0.2) / 0.8) * Math.PI) * tall * 0.14; };
  const slope = (x: number) => (mid(x + 0.5) - mid(x - 0.5));
  /** The strip between two of its long lines, `a` and `b` of its width from its middle. */
  const strip = (x1: number, x2: number, a: number, b: number, slant = 0) => {
    const p = Skia.PathBuilder.Make();
    const at = (x: number, off: number): [number, number] => { const k = slope(x); const l = Math.hypot(k, 1); return [x - (k / l) * off * tall, mid(x) + off * tall / l]; };
    const n = Math.ceil((x2 - x1) / 1.5);
    for (let i = 0; i <= n; i++) { const [x, y] = at(lerp(x1, x2, i / n), a); if (i) p.lineTo(x, y); else p.moveTo(x, y); }
    for (let i = n; i >= 0; i--) { const [x, y] = at(lerp(x1, x2 - slant, i / n), b); p.lineTo(x, y); }
    return p.close().build();
  };
  const cut = tall * 0.45;
  const body = strip(from, to, -0.5, 0.5, cut);
  c.save();
  c.translate(tall * 0.07, tall * 0.13);
  c.drawPath(body, soft(Skia, 0.36, tall * 0.09));
  c.restore();
  const face = Skia.Paint();
  face.setAntiAlias(true);
  face.setShader(Skia.Shader.MakeLinearGradient(Skia.Point(from, 0), Skia.Point(to, 0), [TAPE.deep, TAPE.lit, TAPE.deep, TAPE.deep, TAPE.lit].map((v) => Skia.Color(v)), [0, 0.3, 0.52, 0.8, 1], CLAMP));
  c.drawPath(body, face);
  const lead = to - tall * 1.1;
  c.drawPath(strip(lead, to, -0.5, 0.5, cut), paint(Skia, TAPE.leader));
  // Their voice, from where it clears them to the splice.
  const first = from + long * 0.2;
  const gap = (lead - tall * 0.35 - first) / bars.length;
  const print = pen(Skia, TAPE.print, Math.min(gap * 0.5, tall * 0.14), 0.94);
  bars.forEach((loud, i) => {
    const x = first + gap * (i + 0.5);
    const h = tall * lerp(0.03, 0.31, loud);
    c.drawPath(Skia.PathBuilder.Make().moveTo(x, mid(x) - h).lineTo(x, mid(x) + h).build(), print);
  });
  // Its upper edge takes the lamp, its lower one stays in shade.
  c.drawPath(strip(from, to, -0.5, -0.45), paint(Skia, TAPE.shine, 0.55));
  c.drawPath(strip(from, to - cut, 0.45, 0.5), paint(Skia, '#000000', 0.35));
}

/** A quaver as an engraver cuts it, its head at 0, 0, one unit high from head to stem's end. */
function quaver(Skia: Sk, joined: boolean): SkPath {
  const head = (x: number, y: number) => `M${x + 0.2} ${y - 0.09}C${x + 0.24} ${y + 0.04} ${x + 0.06} ${y + 0.17} ${x - 0.08} ${y + 0.15}C${x - 0.22} ${y + 0.13} ${x - 0.23} ${y - 0.01} ${x - 0.11} ${y - 0.1}C${x + 0.01} ${y - 0.19} ${x + 0.17} ${y - 0.2} ${x + 0.2} ${y - 0.09}Z`;
  const stem = (x: number, y: number, end: number) => `M${x + 0.135} ${y - 0.06}L${x + 0.135} ${end}L${x + 0.205} ${end}L${x + 0.205} ${y - 0.05}Z`;
  const d = joined
    ? `${head(0, 0)}${stem(0, 0, -0.9)}${head(0.72, -0.1)}${stem(0.72, -0.1, -1)}M0.135 -0.92L0.925 -1.03L0.925 -0.84L0.135 -0.73Z`
    : `${head(0, 0)}${stem(0, 0, -1)}M0.135 -1C0.2 -0.72 0.56 -0.68 0.42 -0.24C0.42 -0.5 0.3 -0.6 0.135 -0.62Z`;
  return Skia.Path.MakeFromSVGString(d)!;
}

/**
 * The sleeve with the record half out of it. The record's outer grooves come loose at its foot, go down behind whoever sings it and run out the other side of them as the five lines
 * of a staff, notes standing on it, fading before it reaches you. `left`, `top`: the sleeve's corner; `mouth`: where the staff starts; `end`, `foot`: where it is gone, and the height
 * of its middle line.
 */
export function drawSong(Skia: Sk, c: SkCanvas, { size, left, top, mouth, end, foot, behind, art, label }: { size: number; mouth: number; /** How much lower the staff starts, behind them. */ behind: number; left: number; top: number; end: number; foot: number; art: SkImage | null; /** The record's own label. */ label: string }) {
  const r = size * 0.47;
  const [cx, cy] = [left + size * 0.98, top + size / 2];
  const disc = Skia.PathBuilder.Make().addCircle(cx, cy, r).build();
  // The record's shadow, then the record.
  c.drawCircle(cx + size * 0.035, cy + size * 0.05, r, soft(Skia, 0.42, size * 0.035));
  const vinyl = paint(Skia, '#121113');
  c.drawCircle(cx, cy, r, vinyl);
  // Grooves throw the lamp back as two bow ties, one of them wide.
  const sheen = Skia.Paint();
  sheen.setAntiAlias(true);
  const gleam = [0, 0.05, 0.34, 0.05, 0, 0, 0.03, 0.17, 0.03, 0, 0, 0.05, 0.3, 0.05, 0, 0, 0.03, 0.2, 0.03, 0];
  const stops = [0.02, 0.07, 0.115, 0.16, 0.23, 0.32, 0.36, 0.39, 0.42, 0.47, 0.52, 0.57, 0.615, 0.66, 0.73, 0.82, 0.86, 0.89, 0.92, 0.97];
  sheen.setShader(Skia.Shader.MakeSweepGradient(cx, cy, gleam.map((a) => Skia.Color(`rgba(236, 232, 240, ${a})`)), stops, CLAMP));
  c.drawCircle(cx, cy, r * 0.985, sheen);
  for (let g = 0.42; g < 0.97; g += 0.022) c.drawCircle(cx, cy, r * g, pen(Skia, '#000000', size * 0.004, g > 0.6 && g < 0.63 ? 0.9 : 0.42));
  c.drawCircle(cx, cy, r * 0.985, pen(Skia, '#FFFFFF', size * 0.006, 0.22));
  // The label, dished a little, and the hole through it to the paper.
  const paper = Skia.Paint();
  paper.setAntiAlias(true);
  paper.setShader(Skia.Shader.MakeRadialGradient(Skia.Point(cx - r * 0.12, cy - r * 0.14), r * 0.42, [Skia.Color(label), Skia.Color('#2A0611')], [0.2, 1], CLAMP));
  c.drawCircle(cx, cy, r * 0.36, paper);
  c.drawCircle(cx, cy, r * 0.3, pen(Skia, '#F0D9A8', size * 0.005, 0.6));
  c.drawCircle(cx, cy, r * 0.045, paint(Skia, '#D8CBA8'));

  // The loosened grooves: round the foot of the record, off it at its lowest point, and down behind them.
  const run = end - mouth;
  const gap = size * 0.07;
  const loose = [0, 1, 2, 3, 4].map((i) => {
    const g = r * (0.66 + i * 0.075);
    const [y, x2] = [cy + g, mouth + (2 - i) * gap * 0.8];
    const p = Skia.PathBuilder.Make();
    p.addArc(Skia.XYWHRect(cx - g, cy - g, g * 2, g * 2), 10, 80);
    p.moveTo(cx, y);
    p.cubicTo(cx - r * 0.5, y, x2, y + r * 0.3, x2, foot + behind);
    return p.build();
  });
  c.save();
  c.clipPath(disc, INTERSECT, true);
  for (const l of loose) c.drawPath(l, pen(Skia, '#EDE6DA', size * 0.011, 0.62));
  c.restore();
  c.save();
  c.clipPath(disc, DIFFERENCE, true);
  for (const l of loose) c.drawPath(l, pen(Skia, '#1C1814', size * 0.0125, 0.9));
  c.restore();
  // And out the other side of them, toward you, dying away.
  const fades = (rgb: string, alpha: number) => {
    const p = pen(Skia, '#000000', size * 0.0125);
    const at = (a: number) => Skia.Color(`rgba(${rgb}, ${a})`);
    p.setShader(Skia.Shader.MakeLinearGradient(Skia.Point(mouth, 0), Skia.Point(end, 0), [at(alpha), at(alpha), at(0)], [0, 0.72, 1], CLAMP));
    return p;
  };
  for (const i of [0, 1, 2, 3, 4]) {
    const y2 = foot + (i - 2) * gap;
    const l = Skia.PathBuilder.Make().moveTo(mouth, y2 + behind)
      .cubicTo(mouth + run * 0.14, y2 + behind, mouth + run * 0.2, y2 - gap * 0.4, mouth + run * 0.42, y2 - gap * 0.2)
      .cubicTo(mouth + run * 0.62, y2, mouth + run * 0.8, y2 + gap * 0.9, end, y2 - gap * 0.3).build();
    c.save(); c.translate(size * 0.008, size * 0.018); c.drawPath(l, fades('26, 14, 6', 0.16)); c.restore();
    c.drawPath(l, fades('28, 24, 20', 0.9));
  }
  // Notes in wet black ink, standing a hair off the paper.
  for (const [t, dy, s, joined, lean] of [[0.36, 0.8, 0.21, false, -4], [0.52, 0.6, 0.19, true, 3], [0.76, 1.1, 0.21, false, -3]] as const) {
    c.save();
    c.translate(mouth + run * t, foot + dy * gap);
    c.rotate(lean, 0, 0);
    c.scale(size * s, size * s);
    const n = quaver(Skia, joined);
    c.save(); c.translate(0.07, 0.1); c.drawPath(n, soft(Skia, 0.4, 0.045)); c.restore();
    const ink = Skia.Paint();
    ink.setAntiAlias(true);
    ink.setShader(Skia.Shader.MakeLinearGradient(Skia.Point(-0.2, -1), Skia.Point(0.5, 0.2), [Skia.Color('#4A4550'), Skia.Color('#0E0C10'), Skia.Color('#2B2730')], [0, 0.45, 1], CLAMP));
    c.drawPath(n, ink);
    // The lamp in the wet head.
    c.drawOval(Skia.XYWHRect(-0.12, -0.085, 0.13, 0.055), paint(Skia, '#FFFFFF', 0.7));
    c.restore();
  }

  c.save();
  c.translate(left, top);
  // The sleeve: card with its art, lit from the top left, darker where it opens.
  const sleeve = Skia.RRectXY(Skia.XYWHRect(0, 0, size, size), size * 0.022, size * 0.022);
  c.save(); c.translate(size * 0.03, size * 0.05); c.drawRRect(sleeve, soft(Skia, 0.45, size * 0.04)); c.restore();
  c.save();
  c.clipRRect(sleeve, INTERSECT, true);
  if (art) c.drawImageRectOptions(art, Skia.XYWHRect(0, 0, art.width(), art.height()), Skia.XYWHRect(0, 0, size, size), 1, 2, Skia.Paint());
  else {
    // No picture of the album: a plain blue sleeve, a foil note pressed into it.
    c.drawRect(Skia.XYWHRect(0, 0, size, size), paint(Skia, '#22375E'));
    c.translate(size * 0.36, size * 0.68);
    c.scale(size * 0.42, size * 0.42);
    const n = quaver(Skia, true);
    c.save(); c.translate(0.012, 0.018); c.drawPath(n, paint(Skia, '#FFFFFF', 0.25)); c.restore();
    const foil = Skia.Paint();
    foil.setAntiAlias(true);
    foil.setShader(Skia.Shader.MakeLinearGradient(Skia.Point(-0.2, -1), Skia.Point(0.9, 0.2), ['#F6E3B4', '#B98B45', '#F0D59A', '#9A6E30'].map((v) => Skia.Color(v)), [0, 0.35, 0.6, 1], CLAMP));
    c.drawPath(n, foil);
    c.scale(1 / (size * 0.42), 1 / (size * 0.42));
    c.translate(-size * 0.36, -size * 0.68);
  }
  const over = (x1: number, y1: number, x2: number, y2: number, colors: string[], stopsAt: number[]) => {
    const p = Skia.Paint();
    p.setShader(Skia.Shader.MakeLinearGradient(Skia.Point(x1, y1), Skia.Point(x2, y2), colors.map((v) => Skia.Color(v)), stopsAt, CLAMP));
    c.drawRect(Skia.XYWHRect(0, 0, size, size), p);
  };
  // The record's round pressed through the card by years of standing on a shelf, then the lamp, then the open side.
  c.drawCircle(size / 2, size / 2, r, pen(Skia, '#FFFFFF', size * 0.012, 0.1));
  c.drawCircle(size / 2 + size * 0.006, size / 2 + size * 0.008, r, pen(Skia, '#000000', size * 0.01, 0.12));
  over(0, 0, size, size, ['rgba(255,250,238,0.34)', 'rgba(255,250,238,0.05)', 'rgba(20,10,4,0.02)', 'rgba(20,10,4,0.3)'], [0, 0.35, 0.6, 1]);
  over(size * 0.9, 0, size, 0, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.3)'], [0, 1]);
  c.restore();
  c.drawRRect(Skia.RRectXY(Skia.XYWHRect(size * 0.004, size * 0.004, size * 0.992, size * 0.992), size * 0.02, size * 0.02), pen(Skia, '#FFF6E2', size * 0.008, 0.35));
  c.restore();
}

/**
 * A die-cut vinyl sticker made from any cut-out picture: a white border following its shape, the lamp in its gloss, its shadow on the paper, and its lower right corner lifting so
 * the matte back shows. `shape` is the picture grown by its border (`stickerShape`), `res` the canvas in pixels, `box` where the picture lies in it, `rim` the border's width.
 */
export const STICKER = `
uniform shader art;
uniform shader shape;
uniform float2 res; uniform float4 box; uniform float2 src; uniform float rim; uniform float fold;
half4 pic(float2 p) {
  float2 u = (p - box.xy) / box.zw;
  if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) return half4(0.0);
  return art.eval(u * src);
}
float cut(float2 p) { return shape.eval(clamp(p, float2(0.0), res)).a; }
half4 main(float2 p) {
  float2 n = normalize(float2(0.62, 0.78));
  float2 mid = box.xy + box.zw * 0.5;
  float d = dot(p - mid, n) - fold;
  float R = rim * 2.4;
  half3 ink = half3(0.10, 0.055, 0.02);
  // Its shadow on the paper: tight where it is stuck, wide and soft where it lifts.
  float lift = smoothstep(-R * 1.2, R * 1.4, d);
  float2 so = float2(0.55, 0.9) * rim * mix(0.4, 1.5, lift);
  float sh = 0.0;
  float sw = rim * mix(0.45, 1.5, lift);
  for (int i = 0; i < 32; i++) { float t = float(i) * 2.399963; float2 q = p - so + sw * sqrt((float(i) + 0.5) / 32.0) * 1.25 * float2(cos(t), sin(t)); float qd = dot(q - mid, n) - fold; sh += cut(q) * (1.0 - smoothstep(0.0, R * 0.55, qd)); }
  half4 c = half4(ink, 1.0) * half(0.46 * sh / 32.0);
  // What is still stuck down.
  if (d < 0.0) {
    float m = cut(p);
    half4 a = pic(p);
    half3 face = half3(0.985, 0.975, 0.95) * half(1.0 - a.a) + a.rgb;
    // The cut edge: light at its upper left, shade at its lower right.
    float2 e = float2(rim * 0.22);
    float hi = cut(p) - cut(p - e), lo = cut(p) - cut(p + e);
    face += half3(0.10) * half(clamp(hi, 0.0, 1.0));
    face -= half3(0.20, 0.21, 0.24) * half(clamp(lo, 0.0, 1.0));
    // The gloss: one soft window of the lamp across the upper left, and a fine streak beside it.
    float2 g = (p - box.xy) / box.zw;
    float s = g.x * 0.8 + g.y;
    float band = smoothstep(0.30, 0.36, s) * (1.0 - smoothstep(0.62, 0.70, s)) + 0.6 * smoothstep(0.75, 0.765, s) * (1.0 - smoothstep(0.80, 0.815, s));
    face += half3(1.0, 0.98, 0.94) * half(band * 0.13 * (1.0 - 0.5 * g.x));
    // It bends up toward the fold.
    face *= half(1.0 - 0.22 * smoothstep(-R * 1.5, -R * 0.2, d));
    c = mix(c, half4(face, 1.0), half(m));
  }
  // The lifted corner, folded back over itself: its matte underside, round as a small tube.
  if (d < 0.0 && d > -R * 2.6) {
    float2 q = p - 2.0 * d * n;
    float m = cut(q);
    float t = clamp(-d / R, 0.0, 1.0);
    float round = sin(clamp(t, 0.0, 1.0) * 3.14159 * 0.62 + 0.35);
    half3 back = mix(half3(0.70, 0.66, 0.58), half3(0.985, 0.965, 0.92), half(round));
    back -= half3(0.10) * half(smoothstep(0.6, 1.0, t)) * half(1.0 - t * 0.4);
    // The shade it throws on the sticker under it.
    float near = 0.0;
    for (int i = 0; i < 24; i++) { float a = float(i) * 2.399963; near += cut(q + rim * float2(0.5, 0.5) + rim * 1.5 * sqrt((float(i) + 0.5) / 24.0) * float2(cos(a), sin(a))); }
    c.rgb *= half(1.0 - 0.4 * near / 24.0 * (1.0 - m) * float(c.a > 0.5));
    c = mix(c, half4(back, 1.0), half(m));
  }
  return c;
}`;

/** The picture's outline grown by `rim` all round: where the sticker is cut. */
export function stickerShape(Skia: Sk, art: SkImage, px: number, box: readonly [number, number, number, number], rim: number): SkImage | null {
  const surface = Skia.Surface.Make(px, px);
  if (!surface) return null;
  const c = surface.getCanvas();
  const p = Skia.Paint();
  p.setColorFilter(Skia.ColorFilter.MakeBlend(Skia.Color('#FFFFFF'), 5));
  const from = Skia.XYWHRect(0, 0, art.width(), art.height());
  for (const r of [1, 0.55]) for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    c.drawImageRectOptions(art, from, Skia.XYWHRect(box[0] + Math.cos(a) * rim * r, box[1] + Math.sin(a) * rim * r, box[2], box[3]), 1, 1, p);
  }
  surface.flush();
  return surface.makeImageSnapshot();
}

/** Paints the sticker into `side` dp square, the picture `pic` dp of it in the middle. `scale`: pixels a dp. */
export function drawSticker(Skia: Sk, c: SkCanvas, art: SkImage, { side, pic, rim, scale }: { side: number; pic: number; rim: number; scale: number }): boolean {
  const fx = Skia.RuntimeEffect.Make(STICKER);
  const px = Math.ceil(side * scale);
  const m = Math.max(art.width(), art.height());
  const [w, h] = [(pic * art.width()) / m, (pic * art.height()) / m];
  const box = [(side - w) / 2, (side - h) / 2, w, h].map((v) => v * scale) as [number, number, number, number];
  const shape = fx && stickerShape(Skia, art, px, box, rim * scale);
  if (!fx || !shape) return false;
  const uniforms: Record<string, number[]> = { res: [px, px], box, src: [art.width(), art.height()], rim: [rim * scale], fold: [pic * 0.425 * scale] };
  const values: number[] = [];
  for (let i = 0; i < fx.getUniformCount(); i++) values.push(...uniforms[fx.getUniformName(i)]!);
  const p = Skia.Paint();
  p.setShader(fx.makeShaderWithChildren(values, [art.makeShaderOptions(0, 0, 1, 1), shape.makeShaderOptions(0, 0, 1, 0)]));
  c.save();
  c.scale(1 / scale, 1 / scale);
  c.drawRect(Skia.XYWHRect(0, 0, px, px), p);
  c.restore();
  return true;
}
