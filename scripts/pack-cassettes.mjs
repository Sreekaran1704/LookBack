/**
 * Puts the cassettes `make-cassettes.mjs` rendered into the app: assets/cassettes/*-<tag>.webp (a new tag for every change: phones keep a picture by its name),
 * src/theme/cassettePictures.ts, and the widget's small copies in src/theme/cassetteData.ts.   node scripts/pack-cassettes.mjs <out dir> <tag>
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const [from, tag] = process.argv.slice(2);
const root = path.dirname(import.meta.dirname);
const CK = await createRequire(import.meta.url)('canvaskit-wasm')();
const NAMES = ['clear', 'retro', 'black', 'ivory', 'blue', 'metal', 'love', 'love-pearl'];
const dir = path.join(root, 'assets/cassettes');
mkdirSync(dir, { recursive: true });

const shrunk = path.join(from, 'small');
mkdirSync(shrunk, { recursive: true });

function shrink(name, width, as) {
  const image = CK.MakeImageFromEncoded(readFileSync(path.join(from, `${name}.png`)));
  const [w, h] = [width, Math.round((width * image.height()) / image.width())];
  const surface = CK.MakeSurface(w, h);
  surface.getCanvas().clear(CK.TRANSPARENT);
  surface.getCanvas().drawImageRectOptions(image, CK.XYWHRect(0, 0, image.width(), image.height()), CK.XYWHRect(0, 0, w, h), CK.FilterMode.Linear, CK.MipmapMode.Linear, null);
  writeFileSync(path.join(shrunk, `${as}.png`), Buffer.from(surface.makeImageSnapshot().encodeToBytes(CK.ImageFormat.PNG, 100)));
  return as;
}
const files = [...NAMES.flatMap((n) => [[`shell-${n}`, 1200, 90, 440], [`shell-${n}-night`, 1200, 90, 440], [`hub-${n}`, 168, 90, 62], [`name-${n}`, 576, 90, 0], [`name-${n}-night`, 576, 90, 0]]), ['pack', 432, 86, 158], ['inside-clear', 800, 84, 440], ['inside-dark', 800, 80, 0]];
const jobs = files.flatMap(([name, width, quality, tiny]) => [[shrink(name, width, name), quality], ...(tiny ? [[shrink(name, tiny, `${name}-tiny`), 80]] : [])]);
// CanvasKit can shrink but not write WebP; Blender can.
const script = path.join(shrunk, 'webp.py');
writeFileSync(script, `import bpy, array
at = ${JSON.stringify(path.resolve(shrunk))} + '/'
for name, quality in ${JSON.stringify(jobs)}:
    im = bpy.data.images.load(at + name + '.png'); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'
    px = array.array('f', [0.0]) * len(im.pixels); im.pixels.foreach_get(px)
    # A new image: a loaded one keeps saving as the kind of file it came from.
    o = bpy.data.images.new(name, *im.size, alpha=True); o.alpha_mode = 'STRAIGHT'; o.pixels.foreach_set(px); o.update()
    o.file_format = 'WEBP'; o.save(filepath=at + name + '.webp', quality=quality)
`);
execFileSync('/Applications/Blender.app/Contents/MacOS/Blender', ['-b', '--python-exit-code', '1', '-P', script], { stdio: ['ignore', 'ignore', 'inherit'] });
for (const old of readdirSync(dir)) if (old.endsWith('.webp')) unlinkSync(path.join(dir, old));
const small = {};
for (const [name, , , tiny] of files) {
  writeFileSync(path.join(dir, `${name}-${tag}.webp`), readFileSync(path.join(shrunk, `${name}.webp`)));
  if (tiny) small[name] = `data:image/webp;base64,${readFileSync(path.join(shrunk, `${name}-tiny.webp`)).toString('base64')}`;
}
const at = (name) => `require('../../assets/cassettes/${name}-${tag}.webp')`;
const key = (n) => (n.includes('-') ? `'${n}'` : n);
writeFileSync(path.join(root, 'src/theme/cassettePictures.ts'), `/** The modelled cassettes: each shell with its glass (see-through where the tape shows), by day and by lamplight, its hub, and "Lettersplus" engraved, to lie over the shell. Written by scripts/pack-cassettes.mjs. */
export const CASSETTE_PICTURES = {
${NAMES.map((n) => `  ${key(n)}: { shell: ${at(`shell-${n}`)}, night: ${at(`shell-${n}-night`)}, hub: ${at(`hub-${n}`)}, name: ${at(`name-${n}`)}, nameNight: ${at(`name-${n}-night`)} },`).join('\n')}
} as const satisfies Record<string, { shell: number; night: number; hub: number; name: number; nameNight: number }>;
/** Wound tape, edge-on. */
export const CASSETTE_PACK: number = ${at('pack')};
/** What shows through the clear shell. */
export const CLEAR_INSIDE: number = ${at('inside-clear')};
/** What shows behind the reels of every other shell. */
export const DARK_INSIDE: number = ${at('inside-dark')};
`);
writeFileSync(path.join(root, 'src/theme/cassetteData.ts'), `/** Small copies of the cassettes for the widget, whose drawing has to carry its pictures inside it. Written by scripts/pack-cassettes.mjs; never edit. */
export const CASSETTE_DATA = {
${NAMES.map((n) => `  ${key(n)}: { shell: '${small[`shell-${n}`]}', night: '${small[`shell-${n}-night`]}', hub: '${small[`hub-${n}`]}' },`).join('\n')}
  pack: '${small.pack}',
  inside: '${small['inside-clear']}',
} as const;
`);
console.log('packed', tag);
