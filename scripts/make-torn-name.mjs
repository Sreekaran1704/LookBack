/**
 * The startup shot's shapes, taken from the app icon (never redrawn): `node scripts/make-torn-name.mjs`
 *  - assets/torn-name.png: how far every point of the sheet is from a torn edge (red: the l's hole in the icon, green: the
 *    l with its torn rim, blue: the other letters of the name), so `tornPaper.ts` can draw them sharp at any size;
 *  - assets/torn-love.png: the same (blue only) for "letters", "+" and "love", Love view's opening (`components/LoveOpening.tsx`);
 *  - assets/splash/<icon>.png: each icon's l on its flat paper, for the splash Android draws before the app runs.
 * It prints the numbers `src/lib/tornName.ts` holds. Run it again only if the icon's artwork or the name's letters change.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const CK = await require('canvaskit-wasm')({ locateFile: (f) => path.join(root, 'node_modules/canvaskit-wasm/bin', f) });
const info = (width, height) => ({ width, height, colorType: CK.ColorType.RGBA_8888, alphaType: CK.AlphaType.Unpremul, colorSpace: CK.ColorSpace.SRGB });

const N = 1024;
/** The icon's l lies on the name's l at this many icon pixels a unit, from this corner (fitted; the strokes are as wide). */
const ART = { perUnit: 8.8, x: 249.96, y: 170 };
/** The other letters stand this much further right, so their torn rims clear the l's. */
const NUDGE = 3;
const FIELD = { left: -24, top: -18, width: 460, height: 136, perUnit: 4, range: 8 };

const read = (file) => CK.MakeImageFromEncoded(fs.readFileSync(path.join(root, 'assets', file)));
const pixels = (image) => image.readPixels(0, 0, info(image.width(), image.height()));

/** Squared distance to the nearest set point, in one line (Felzenszwalb & Huttenlocher). */
function line(f, n) {
  const d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  let k = 0;
  z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s;
    do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k >= 0);
    k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; }
  return d;
}
function distance(set, w, h) {
  const g = Float64Array.from(set, (s) => (s ? 0 : 1e12));
  for (let x = 0; x < w; x++) { const c = new Float64Array(h); for (let y = 0; y < h; y++) c[y] = g[y * w + x]; const d = line(c, h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { const d = line(g.slice(y * w, (y + 1) * w), w); g.set(d, y * w); }
  return g.map(Math.sqrt);
}
/** Signed distance: positive inside. */
function signed(mask, w, h) {
  const out = distance(mask, w, h), inn = distance(mask.map((v) => 1 - v), w, h);
  return out.map((v, i) => inn[i] - v);
}
/** Only what hangs together with the seed pixels. */
function connected(mask, seed) {
  const seen = new Uint8Array(N * N), stack = [];
  for (let i = 0; i < N * N; i++) if (seed[i]) { seen[i] = 1; stack.push(i); }
  while (stack.length) {
    const i = stack.pop(), x = i % N;
    for (const j of [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) if (j >= 0 && j < N * N && mask[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
  }
  return seen;
}

const p = pixels(read('icons/PaperNavy.png'));
const hole = new Uint8Array(N * N), torn = new Uint8Array(N * N);
for (let i = 0; i < N * N; i++) {
  const [r, g, b] = [p[i * 4], p[i * 4 + 1], p[i * 4 + 2]];
  // On blue paper, the wine is the only red thing and the torn rim the only thing without blue in it.
  hole[i] = r - g > 18 && r > b ? 1 : 0;
  torn[i] = hole[i] || (b - r < 14 && Math.max(r, g, b) > 90) ? 1 : 0;
}
let start = 0; // one point well inside the l
for (let i = 0; i < N * N; i++) if (i % N === 500 && (i / N | 0) === 500) start = i;
const seed = new Uint8Array(N * N); seed[start] = 1;
const holeD = signed(connected(hole, seed), N, N), tornD = signed(connected(torn, seed), N, N);

const W = FIELD.width * FIELD.perUnit, H = FIELD.height * FIELD.perUnit;
const src = fs.readFileSync(path.join(root, 'src/theme/logoPaths.ts'), 'utf8');
const rest = CK.Path.MakeFromSVGString(/NAME_MARK[\s\S]*?rest: '([^']+)'/.exec(src)[1]);
const surface = CK.MakeSurface(W, H), c = surface.getCanvas(), ink = new CK.Paint();
ink.setAntiAlias(true);
c.clear(CK.WHITE); c.scale(FIELD.perUnit, FIELD.perUnit); c.translate(NUDGE - FIELD.left, -FIELD.top); c.drawPath(rest, ink);
surface.flush();
const q = pixels(surface.makeImageSnapshot());
const restD = signed(Uint8Array.from({ length: W * H }, (_, i) => (q[i * 4] < 128 ? 1 : 0)), W, H);

const at = (d, x, y) => {
  if (x < 0 || y < 0 || x > N - 2 || y > N - 2) return -1e3;
  const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, i = Y * N + X;
  return (d[i] * (1 - fx) + d[i + 1] * fx) * (1 - fy) + (d[i + N] * (1 - fx) + d[i + N + 1] * fx) * fy;
};
const byte = (units) => Math.max(0, Math.min(255, Math.round(127.5 + (units / FIELD.range) * 127.5)));
const out = new Uint8Array(W * H * 4);
let deep = { d: 0, x: 0, y: 0 };
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x, ux = FIELD.left + (x + 0.5) / FIELD.perUnit, uy = FIELD.top + (y + 0.5) / FIELD.perUnit;
  const ax = ART.x + ux * ART.perUnit, ay = ART.y + uy * ART.perUnit;
  const d = at(holeD, ax, ay) / ART.perUnit;
  if (d > deep.d) deep = { d, x: ux, y: uy };
  out.set([byte(d), byte(at(tornD, ax, ay) / ART.perUnit), byte(restD[i] / FIELD.perUnit), 255], i * 4);
}
const save = (bytes, w, h, file) => {
  const image = CK.MakeImage(info(w, h), bytes, w * 4);
  fs.mkdirSync(path.dirname(path.join(root, 'assets', file)), { recursive: true });
  fs.writeFileSync(path.join(root, 'assets', file), image.encodeToBytes());
};
save(out, W, H, 'torn-name.png');

// "letters", "+" and "love" for Love view's opening, each in its own cell, as they move apart from each other. The o, the v and the plus are
// drawn with the wordmark's pen (its strokes are 9.4 wide, round at the ends, leaning 10 degrees); every other letter is the name's.
{
  const TOP = -18, HEIGHT = 136, PER = 4, CELLS = { letters: [-20, 276], plus: [-30, 30], love: [-20, 200] };
  const width = Object.values(CELLS).reduce((sum, [lo, hi]) => sum + hi - lo, 0), w = width * PER, h = HEIGHT * PER;
  const mark = (key) => new RegExp(`NAME_MARK[\\s\\S]*?${key}: '([^']+)'`).exec(src)[1];
  const pieces = mark('rest').split(/(?=M)/).map((d) => { const n = d.match(/-?[\d.]+/g).map(Number); return { d, x: Math.min(...n.filter((_, i) => i % 2 === 0)) }; });
  const letters = pieces.filter((s) => s.x < 250).map((s) => s.d).join(''), e = pieces.filter((s) => s.x > 50 && s.x < 90).map((s) => s.d).join('');
  const sheet = CK.MakeSurface(w, h), cv = sheet.getCanvas(), fill = new CK.Paint(), pen = new CK.Paint();
  for (const p of [fill, pen]) p.setAntiAlias(true);
  pen.setStyle(CK.PaintStyle.Stroke); pen.setStrokeWidth(9.4); pen.setStrokeCap(CK.StrokeCap.Round); pen.setStrokeJoin(CK.StrokeJoin.Round);
  const put = (d, x, paint) => { cv.save(); cv.translate(x, 0); cv.drawPath(CK.Path.MakeFromSVGString(d), paint); cv.restore(); };
  const leaning = (x, y, draw) => { cv.save(); cv.translate(x, y); cv.skew(-0.176, 0); draw(); cv.restore(); };
  const draw = {
    letters() { put(mark('l'), 0, fill); put(letters, NUDGE, fill); },
    plus() { leaning(0, 60, () => { cv.drawLine(-9.5, 0, 9.5, 0, pen); cv.drawLine(0, -9.5, 0, 9.5, pen); }); },
    love() {
      put(mark('l'), 0, fill);
      leaning(76, 59.93, () => cv.drawOval(CK.LTRBRect(-15.6, -16.5, 15.6, 16.5), pen));
      put('M0 43.4L8.6 76.4L29 43.4', 106, pen);
      put(e, 143 - 51.95, fill);
    },
  };
  cv.clear(CK.WHITE); cv.scale(PER, PER);
  let from = 0;
  for (const [key, [lo, hi]] of Object.entries(CELLS)) { cv.save(); cv.translate(from - lo, -TOP); draw[key](); cv.restore(); from += hi - lo; }
  sheet.flush();
  const px = pixels(sheet.makeImageSnapshot());
  const d = signed(Uint8Array.from({ length: w * h }, (_, i) => (px[i * 4] < 128 ? 1 : 0)), w, h), pic = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) pic.set([0, 0, byte(d[i] / PER), 255], i * 4);
  save(pic, w, h, 'torn-love.png');
  console.log('love', JSON.stringify({ width, CELLS }));
}

// The splash: the icon's own l, its paper fading into the flat color round it (Android cuts the picture to a circle).
const colors = {};
for (const [name, file] of Object.entries({ PaperInk: 'icon.png', PaperIvory: 'icons/PaperIvory.png', PaperTobacco: 'icons/PaperTobacco.png', PaperOxblood: 'icons/PaperOxblood.png', PaperNavy: 'icons/PaperNavy.png' })) {
  const art = pixels(read(file));
  const flat = [0, 1, 2].map((ch) => { const v = []; for (let y = 90; y < 180; y++) for (let x = 20; x < 200; x++) v.push(art[(y * N + x) * 4 + ch]); return v.sort((a, b) => a - b)[v.length >> 1]; });
  const hex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
  const mid = [0, 1, 2].map((ch) => { const v = []; for (let i = 0; i < N * N; i += 7) if (holeD[i] > 30) v.push(art[i * 4 + ch]); return v.sort((a, b) => a - b)[v.length >> 1]; });
  const rule = [0, 1, 2].map((ch) => { const v = []; for (let x = 20; x < 160; x++) { let m = 255; let M = 0; for (let y = 300; y < 325; y++) { const s = art[(y * N + x) * 4 + ch]; m = Math.min(m, s); M = Math.max(M, s); } v.push(flat[0] < 60 ? M : m); } return v.sort((a, b) => a - b)[v.length >> 1]; });
  colors[name] = { paper: hex(flat), rule: hex(rule), inside: hex(mid) };
  const px = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    const a = Math.max(0, Math.min(1, 1 + tornD[i] / 52)), s = a * a * (3 - 2 * a);
    px.set([0, 1, 2].map((ch) => Math.round(flat[ch] + (art[i * 4 + ch] - flat[ch]) * s)).concat(255), i * 4);
  }
  if (name === 'PaperInk') { save(px, N, N, `splash/${name}.png`); continue; } // expo-splash-screen lays this one out itself
  const size = 1152, art180 = 720, sheet = CK.MakeSurface(size, size), cv = sheet.getCanvas();
  cv.clear(CK.TRANSPARENT);
  cv.drawImageRectOptions(CK.MakeImage(info(N, N), px, N * 4), CK.XYWHRect(0, 0, N, N), CK.XYWHRect((size - art180) / 2, (size - art180) / 2, art180, art180), CK.FilterMode.Linear, CK.MipmapMode.None, new CK.Paint());
  sheet.flush();
  fs.writeFileSync(path.join(root, 'assets/splash', `${name}.png`), sheet.makeImageSnapshot().encodeToBytes());
}
console.log(JSON.stringify({ FIELD, ART, deep, colors }, null, 1));
