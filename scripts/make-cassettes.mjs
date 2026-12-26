/**
 * Paints the cassettes: reads the styles (src/theme/cassettes.ts) and their faces, prints each label (Chrome), and has Blender render the shell, the hub, the
 * wound tape and the inside of the clear one. Needs Blender and Chrome.   node scripts/make-cassettes.mjs <out dir> [ids] [px per unit] [samples]
 * NAMES_ONLY=1 paints only the engraved name. One Blender at a time: two run the graphics card out of memory. Then `node scripts/pack-cassettes.mjs <out dir> <tag>` puts the pictures into the app.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';

registerHooks({ resolve(s, c, next) { try { return next(s, c); } catch (e) { if (s.startsWith('.')) return next(`${s}.ts`, c); throw e; } } });
const { CASSETTE_STYLES, LOVE_CASSETTE, LOVE_CASSETTE_PEARL } = await import('../src/theme/cassettes.ts');
const { CASSETTE_NAME_ROOM, CASSETTE_SCREWS, cassetteFace, cassetteNameBox, cassetteWindowPanels } = await import('../src/theme/cassetteFaces.ts');
const { NAME_MARK } = await import('../src/theme/logoPaths.ts');
const { labelPrint } = await import('../src/theme/cassettePrint.ts');
const [out, ids = 'all', px = '12', samples = '96'] = process.argv.slice(2);
/** What each is made of (scripts/blender/cassette.py); the rest are moulded. */
const KINDS = { black: 'lacquer', retro: 'wood', metal: 'titanium', ivory: 'china' };
const HOURS = (process.env.HOURS ?? 'day,night').split(',');
const root = path.dirname(import.meta.dirname);
const BLENDER = '/Applications/Blender.app/Contents/MacOS/Blender';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
mkdirSync(out, { recursive: true });

function shoot(svg, file) {
  writeFileSync(`${file}.html`, `<!doctype html><body style="margin:0;background:#000"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 63" width="2000" height="1260" style="display:block">${svg}</svg>`);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', `--user-data-dir=${out}/chrome`, '--window-size=2000,1260', `--screenshot=${file}`, `file://${path.resolve(file)}.html`], { stdio: 'ignore' });
}
const blender = (spec, name, what, hour = 'day') => execFileSync(BLENDER, ['-b', '-P', path.join(root, 'scripts/blender/cassette.py'), '--', spec, `${out}/${name}.png`, what, px, samples, hour], { stdio: ['ignore', 'ignore', 'inherit'] });

const all = [...CASSETTE_STYLES.map((s) => [s.id, s]), ['love', LOVE_CASSETTE], ['love-pearl', LOVE_CASSETTE_PEARL]];
const list = (p) => [p.x, p.y, p.width, p.height, p.radius];
for (const [name, style] of all) {
  if (ids !== 'all' && !ids.split(',').includes(name)) continue;
  const face = cassetteFace(style.id);
  shoot(labelPrint(style, false), path.resolve(out, `${name}-print.png`));
  shoot(labelPrint(style, true), path.resolve(out, `${name}-foil.png`));
  const at = cassetteNameBox(face);
  shoot(`<path transform="translate(${at.x} ${at.y}) scale(${at.width / NAME_MARK.width})" d="${NAME_MARK.l} ${NAME_MARK.rest}" fill="#fff"/>`, path.resolve(out, `${name}-name.png`));
  // Which side, and how many letters a year holds. A see-through shell has its rollers there.
  if (!style.clear) shoot(`<g font-family="Futura, Avenir Next, sans-serif" font-size="1.95" font-weight="500" letter-spacing=".18" fill="#fff" text-anchor="middle"><text x="12.1" y="54.6">SIDE A</text><text x="87.9" y="54.6">365 DAYS</text></g>`, path.resolve(out, `${name}-marks.png`));
  const spec = path.resolve(out, `${name}.json`);
  writeFileSync(spec, JSON.stringify({
    kind: KINDS[style.id] ?? 'moulded', corner: face.corner, shell: style.shell, shellRough: 0.36, clear: style.clear, label: list(face.label), labelRough: 0.78,
    name: path.resolve(out, `${name}-name.png`), nameBox: [at.x - CASSETTE_NAME_ROOM, at.y - CASSETTE_NAME_ROOM, at.width + 2 * CASSETTE_NAME_ROOM, at.height + 2 * CASSETTE_NAME_ROOM], ink: style.ink, marks: style.clear ? null : path.resolve(out, `${name}-marks.png`),
    print: path.resolve(out, `${name}-print.png`), foil: path.resolve(out, `${name}-foil.png`), foilColor: style.foil, foot: style.foot, tape: '#3A241B', screws: CASSETTE_SCREWS, screw: style.screw,
    windows: cassetteWindowPanels(face).map(list), rim: style.foil, wax: style.wax, waxMark: style.waxMark, mark: ['lacquer', 'wood', 'titanium'].includes(KINDS[style.id]) ? null : style.id === 'love' ? 'heart' : 'plus',
    hub: style.hub, hubMetal: KINDS[style.id] === 'titanium' || KINDS[style.id] === 'lacquer' ? 1 : 0, roller: style.wax,
  }));
  for (const hour of HOURS) blender(spec, `name-${name}${hour === 'night' ? '-night' : ''}`, 'name', hour);
  if (process.env.NAMES_ONLY) continue;
  for (const hour of HOURS) blender(spec, `shell-${name}${hour === 'night' ? '-night' : ''}`, 'shell', hour);
  blender(spec, `hub-${name}`, 'hub');
  if (name === 'clear') blender(spec, 'inside-clear', 'inside');
  if (name === 'ivory') { blender(spec, 'pack', 'pack'); blender(spec, 'inside-dark', 'inside'); }
}
