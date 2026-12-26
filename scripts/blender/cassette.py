# Renders a cassette as a real object, straight from above, in the material it is made of (`kind`):
#   lacquer  black urushi with a moon and drifting dust in gold (maki-e)      wood   oiled walnut, an enamel plate, a brushed brass foot
#   titanium milled from the solid: a polished chamfer, spun dishes round the ports, one garnet ring
#   china    glazed bone china, its lines cobalt under the glaze, gilt laid on by hand      moulded   a plastic shell with a pasted label (the others)
# The light is a room's, not a trick of the edges: a window with bars hangs over the tape and is mirrored in whatever shines (`day`), or a lamp (`night`).
# The window of the tape comes out see-through, with the rim's shadow, what the pane mirrors and the light on the hubs, because the tape and the hubs behind it move in
# the app (`Cassette.tsx`); hubs are rendered under even light, as they turn and the light must not turn with them.
#   Blender -b -P cassette.py -- <spec.json> <out.png> <shell|name|hub|pack|inside> <px per unit> <samples> <day|night>
# The spec (colors, label print, window) is written by scripts/make-cassettes.mjs. Units: the cassette's own 100 x 63.
import bpy, sys, os, json, math
import numpy as np
from mathutils import Vector
spec, out, what, px, samples, hour = sys.argv[sys.argv.index('--')+1:][:6]
s = json.load(open(spec)); PX = float(px)
NAME = what == 'name'                            # the shell again with the name cut into it, only that part of it
if NAME: what = 'shell'
R = 24.0 if what == 'shell' else 36.0            # points per unit
W, H = {'shell': (100, 63), 'inside': (100, 63), 'hub': (14, 14), 'pack': (36, 36)}[what]
if what == 'inside': R = 16.0
R = float(os.environ.get('DETAIL', R))         # fewer points for a quick look
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = int(samples); sc.cycles.use_denoising = True
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
for d in p.devices: d.use = True
sc.cycles.device = 'GPU'; sc.view_settings.view_transform = 'Standard'; sc.render.film_transparent = True
nx, ny = int(W*R)+1, int(H*R)+1
X, Y = np.meshgrid(np.linspace(0, W, nx), np.linspace(0, H, ny))
rng = np.random.default_rng(5)
def sm(a, b, v): t = np.clip((v-a)/(b-a), 0, 1); return t*t*(3-2*t)
def rr(x, y, w, h, r):                             # signed distance, negative inside a rounded box
    qx, qy = np.abs(X-x-w/2)-w/2+r, np.abs(Y-y-h/2)-h/2+r
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0))+np.minimum(np.maximum(qx, qy), 0)-r
def disc(x, y, r): return np.hypot(X-x, Y-y)-r
def dome(d, r): return r*np.sqrt(np.clip(1-(1-np.clip(-d/r, 0, 1))**2, 0, 1))   # how high a rounded edge of radius r has risen, d inside it
def lin(h): c = np.array([int(h[i:i+2], 16)/255 for i in (1, 3, 5)]); return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
def blur(a, n):
    k = np.hanning(n*2+3)[1:-1]; k /= k.sum()
    for ax in (0, 1): p = np.pad(a, [(n, n) if i == ax else (0, 0) for i in (0, 1)], 'edge'); a = sum(w*np.take(p, range(i, i+a.shape[ax]), ax) for i, w in enumerate(k))
    return a
Z = np.zeros_like(X); C = np.zeros(X.shape+(3,)); M = np.zeros_like(X); Q = np.full_like(X, .5); K = np.zeros_like(X); SS = np.zeros_like(X); A = np.zeros_like(X); TX = np.ones_like(X); TY = np.zeros_like(X); kind = s.get('kind', 'moulded'); hole = np.full_like(X, 9.0)
def paint(k, color=None, metal=None, rough=None, coat=None, soft=None, brushed=None):
    global C, M, Q, K, SS, A
    k = np.clip(k, 0, 1)
    if color is not None: C = C*(1-k[..., None])+(lin(color) if isinstance(color, str) else color)*k[..., None]
    if metal is not None: M = M*(1-k)+metal*k
    if rough is not None: Q = Q*(1-k)+rough*k
    if coat is not None: K = K*(1-k)+coat*k
    if soft is not None: SS = SS*(1-k)+soft*k
    if brushed is not None: A = A*(1-k)+brushed*k
edge = lambda d, w=.06: sm(w, -w, d)              # 1 inside
fine = blur(rng.normal(0, 1, X.shape), 1)
def cloud(cell, seed=1, sx=1.0):                   # smooth noise, about 0 +- 1, `cell` units across (longer by sx along x)
    g = np.random.default_rng(seed); gx, gy = int(W/(cell*sx))+4, int(H/cell)+4; n = g.normal(0, 1, (gy, gx)); u, v = X/(cell*sx)+1, Y/cell+1; i, j = u.astype(int), v.astype(int); fu, fv = u-i, v-j
    fu, fv = fu*fu*(3-2*fu), fv*fv*(3-2*fv); return (n[j, i]*(1-fu)+n[j, i+1]*fu)*(1-fv)+(n[j+1, i]*(1-fu)+n[j+1, i+1]*fu)*fv
def streaks(long, seed): g = np.random.default_rng(seed).normal(0, 1, (ny, nx+long*2)); c = np.cumsum(g, 1); return (c[:, long*2-1:nx+long*2-1]-c[:, :nx])/math.sqrt(long*2)
def print_of(path):
    im = bpy.data.images.load(path); iw, ih = im.size; T = np.array(im.pixels[:], 'f4').reshape(ih, iw, 4)[::-1]; return T[np.clip((Y/63*ih).astype(int), 0, ih-1), np.clip((X/100*iw).astype(int), 0, iw-1), :3]
unlin = lambda c: np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
def foot_of(slope=.36): return np.maximum(np.maximum(51.6-Y, (21.2-(Y-51.6)*slope)-X), X-(78.8+(Y-51.6)*slope))
def openings(lip, lipw=.22):                       # the holes a tape has at its foot, with the tape, its spring and its felt pad inside
    global Z
    h = np.minimum.reduce([rr(24.2, 56.6, 4.8, 9, .5), rr(71, 56.6, 4.8, 9, .5), rr(44.4, 57.2, 11.2, 9, .6), disc(35.6, 58.4, 1.75), disc(64.4, 58.4, 1.75)])
    if lip: Z = Z+lip*np.exp(-((h-.4)/lipw)**2)
    else: Z = Z-.55*sm(.45, 0, h)*(h > 0)           # a chamfer instead
    k = edge(h, .03); Z = Z*(1-k)-5.5*k; paint(k, '#0B0A0B', 0, .7, 0, 0, 0)
    tape = k*edge(np.abs(Y-61.3)-.95, .05)*edge(-np.minimum(disc(35.6, 58.4, 1.7), 9), .01); Z += 3.4*tape; paint(tape, s['tape'], 0, .22)
    spring = k*edge(np.abs(Y-(59.0+.019*(X-50)**2))-.17, .04)*edge(np.abs(X-50)-5, .05); Z += 4.2*spring*(1-tape); paint(spring*(1-tape), '#D8B98A', 1, .25)
    pad = edge(rr(48, 59.2, 4, 1.9, .3), .05); Z = Z*(1-pad)+(-.9+.3*blur(rng.normal(0, 1, X.shape), 2))*pad; paint(pad, '#D9CDB2', 0, .95)
    return h
def screw(x, y, i, r, drive, color, rough=.2, sink=.55):
    global Z
    d = np.hypot(X-x, Y-y); well = sm(r+.42, r+.2, d); Z = Z*(1-well)+(float(Z[int(y*R), int((x+r+1.2)*R)])-sink)*well; head = sm(r+.03, r-.03, d); a = math.radians(24+i*41); u, v = (X-x)*math.cos(a)+(Y-y)*math.sin(a), -(X-x)*math.sin(a)+(Y-y)*math.cos(a)
    if drive == 'slot': cut = np.maximum(np.abs(v)-.2, np.abs(u)-r)
    elif drive == 'torx': cut = d-.78-.20*np.cos(6*np.arctan2(v, u))
    else: cut = np.minimum(np.maximum(np.abs(u)-r*.6, np.abs(v)-.2), np.maximum(np.abs(v)-r*.6, np.abs(u)-.2))
    Z += head*(sink*.85+.34*np.sqrt(np.clip(1-(d/(r*1.12))**2, 0, 1))-.6*sm(.07, -.07, cut)); paint(well, '#1A1512', .6, .5, 0, 0, 0); paint(head, color, 1, rough, 0, 0, 0)

def scratches(n, seed, lo, hi, tilt=None):         # hairlines, each a slight curve, some deeper than others; `tilt`: mostly along x
    g = np.random.default_rng(seed); m = np.zeros_like(X)
    for _ in range(n):
        L_ = g.uniform(lo, hi); a_ = g.uniform(0, math.pi) if tilt is None else g.normal(0, tilt); t_ = np.linspace(0, 1, int(L_*R*1.4)+2); b_ = a_+g.normal(0, .25)*t_
        x_, y_ = g.uniform(0, W)+np.cumsum(np.cos(b_))*L_/len(t_), g.uniform(0, H)+np.cumsum(np.sin(b_))*L_/len(t_); i, j = (y_*R).round().astype(int), (x_*R).round().astype(int)
        ok = (i >= 0)*(i < ny)*(j >= 0)*(j < nx); np.maximum.at(m, (i[ok], j[ok]), (g.uniform(.25, 1)**1.6*np.sin(math.pi*t_)**.4)[ok])
    return m
def cracks(cell, seed, w):                         # a net of fine cracks, `cell` units across: where two nearest points are equally far
    g = np.random.default_rng(seed); ux, uy = X/cell+.35*cloud(cell*1.7, seed+1), Y/cell+.35*cloud(cell*1.7, seed+2); gx, gy = int(W/cell)+6, int(H/cell)+6; J = g.random((gy, gx, 2)); i0, j0 = np.floor(uy).astype(int), np.floor(ux).astype(int); a1 = np.full_like(X, 9); a2 = a1.copy()
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            i, j = i0+di, j0+dj; q = J[np.clip(i+2, 0, gy-1), np.clip(j+2, 0, gx-1)]; d_ = np.hypot(ux-j-q[..., 0], uy-i-q[..., 1]); a2 = np.where(d_ < a1, a1, np.minimum(a2, d_)); a1 = np.minimum(a1, d_)
    return sm(w, 0, (a2-a1)*cell)
def specks(n, seed, lo, hi):
    g = np.random.default_rng(seed); m = np.zeros_like(X)
    for x, y, q in zip(g.uniform(0, W, n), g.uniform(0, H, n), lo+(hi-lo)*g.random(n)**3):
        i0, i1, j0, j1 = max(int((y-q)*R)-1, 0), int((y+q)*R)+3, max(int((x-q)*R)-1, 0), int((x+q)*R)+3; m[i0:i1, j0:j1] = np.maximum(m[i0:i1, j0:j1], sm(q+.03, q-.03, np.hypot(X[i0:i1, j0:j1]-x, Y[i0:i1, j0:j1]-y)))
    return m
def rubbed(seed, reach=1.0):                         # rubbed bare along the very edge: thin, broken, most at the corners, where a hand and a pocket touch
    corner = np.clip(1.15-np.minimum(X, 100-X)/16, 0, 1)*np.clip(1.15-np.minimum(Y, 63-Y)/13, 0, 1); d_ = shell+.55*reach-.10*blur(cloud(.45, seed), 2)-.16*cloud(1.7, seed+1)-.5*reach*corner
    return sm(-.12, .14, d_)*np.clip(.55+.30*cloud(2.6, seed+2)+.35*corner, 0, 1)
GOLD = '#D9A648'
if what == 'shell':
    shell = rr(.4, .4, 99.2, 62.2, s['corner']); L = s['label']; lab = rr(*L); wax = np.zeros_like(X); panes = [rr(*w) for w in s['windows']]; holes = None
    crown = 1.5*(1-((X-50)/50)**2)*(1-.6*((Y-31.5)/31.5)**2)   # nothing real is dead flat: this is what bends a reflection
if what == 'shell' and kind == 'lacquer':
    paint(np.ones_like(X), '#070609', 0, .30, 1); Z = dome(shell, 1.9)+crown+.010*cloud(7, 3)+.0009*fine
    a = foot_of(); Z += .8*sm(0, .55, -a); holes = openings(0)
    # The moon, rising behind the right-hand reel: leaf laid on lacquer, thinner where it was rubbed, over a mist of gold dust.
    leaf = edge(disc(71, 33, 16.4), .05); worn = np.clip(.93+.10*cloud(1.6, 5)+.10*cloud(.35, 6), 0, 1)*(1-.5*sm(1.9, 2.5, np.abs(cloud(3.1, 9))))
    g = np.random.default_rng(11); mist = np.exp(-(((X-50)*.36+(Y-47)*.93+2.0*np.sin(X/13+.6))/5.5)**2)*(.35+.65*sm(8, 60, X))+.9*np.exp(-((np.hypot(X-71, Y-33)-17)/3.6)**2)
    speck = np.zeros_like(X); n = 15000; px_, py_ = g.uniform(0, W, n), g.uniform(0, H, n); size = .035+.085*g.random(n)**4
    keep = g.random(n) < mist[np.clip((py_*R).astype(int), 0, ny-1), np.clip((px_*R).astype(int), 0, nx-1)]*.95
    for x, y, q in zip(px_[keep], py_[keep], size[keep]):
        i0, i1, j0, j1 = max(int((y-q)*R)-1, 0), int((y+q)*R)+3, max(int((x-q)*R)-1, 0), int((x+q)*R)+3; speck[i0:i1, j0:j1] = np.maximum(speck[i0:i1, j0:j1], sm(q+.02, q-.02, np.hypot(X[i0:i1, j0:j1]-x, Y[i0:i1, j0:j1]-y)))
    solid = np.where(a < -.2, .55, 1)*(shell < -.5)
    paint(leaf*worn, '#EBBB5C', 1, .43, .35); Z += .05*leaf+.018*leaf*cloud(.8, 8); paint(speck*solid, '#EDC069', 1, .25, .2)
    seam = np.maximum(edge(np.abs((X-71+.25*cloud(3, 15)+60) % 8.2-4.1)-.045, .04), edge(np.abs((Y-33+.25*cloud(3, 16)+60) % 8.2-4.1)-.045, .04)); crackle = cracks(1.5, 17, .05)*sm(-.2, .9, cloud(4, 18))
    paint(leaf*np.clip(.55*seam+.8*crackle, 0, 1), '#3A2208', .6, .5); Z -= .03*leaf*crackle
    line = edge(np.abs(shell+2.5)-.13, .04)*(a > .4); paint(line*np.clip(.82+.3*cloud(1.1, 19), .25, 1), GOLD, 1, .22, .3); Z += .04*line
    # Handled for years: rubbed through to the red undercoat along the edges, polished into hairlines, a palm's haze where the light shows it.
    paint(rubbed(12), '#6E1F12', 0, .42, .5)
    hair = scratches(420, 101, 1.5, 16); Q += .05*np.clip(cloud(6, 102)+.4*cloud(1.4, 103), 0, 2); K -= .25*np.clip(cloud(5, 104), 0, 1); paint(hair*.5, '#4A4448', 0, .5); Z -= .006*hair
    for i, (x, y) in enumerate(s['screws']): screw(x, y, i, 1.15, 'slot', GOLD, .2)
if what == 'shell' and kind == 'wood':
    # Walnut, flat-sawn: growth rings cut at a slant, so they run long and close up round a slow swell; pores as short dark dashes along the grain.
    warp = 2.6*cloud(17, 21, 2.6)+.9*cloud(6, 22, 4)+.16*cloud(1.2, 23, 9); ring = (Y*.62+warp+.0045*(X-30)**2*.5)/1.55; f = ring-np.floor(ring); late = f**2.2*(1-sm(.93, 1, f))
    tone = np.clip(.40-.42*late+.14*cloud(9, 24, 3)+.06*streaks(60, 25)+.05*streaks(14, 26), 0, 1)[..., None]
    pores = sm(1.55, 2.3, streaks(26, 27)+.5*late); wood = lin('#2B1409')*(1-tone)+lin('#A0673A')*tone; wood = wood*(1-.72*pores[..., None])
    paint(np.ones_like(X), wood, 0, .42, .35); Q += .10*late; Z = dome(shell, 2.8)+crown-.10*pores-.045*late+.007*fine+.02*cloud(2.2, 29, 5); dent = specks(26, 105, .15, .5)*sm(-5, -1, shell); Z -= .10*blur(dent, 3); paint(rubbed(106)*.7, '#A9754A', 0, .6, .1); paint(scratches(90, 108, 1, 7)*.6, '#C79C70', 0, .6, 0)
    # The enamel plate: sunk in, held by a fine brass bezel, its stripes run on from the edge and turn round the right-hand reel.
    bez = edge(np.abs(lab+.1)-.42, .05); inlab = edge(lab+.4, .04); ground = np.median(Z[inlab > .9]); Z = Z*(1-inlab)+(crown-.2+2.25)*inlab
    paint(inlab, unlin(print_of(s['print'])), 0, .32, .7); Z += inlab*(.004*cloud(.7, 31)+.02*cloud(5, 32)); Z += bez*.55*np.sqrt(np.clip(1-((lab+.1)/.5)**2, 0, 1)); paint(bez, '#C9974A', 1, .24, 0)
    # Fired enamel is never perfect: orange peel, pin specks, a few hairline cracks near the brass, old scratches holding a little dirt.
    Z += inlab*(.0035*blur(cloud(.5, 34), 3)+.02*cloud(2.8, 35)); paint(inlab*specks(170, 109, .03, .10), '#5A4632', 0, .5, .3); paint(inlab*cracks(3.4, 110, .035)*sm(-5, -.6, lab)*.55, '#6B5136', 0, .5, .2); paint(inlab*scratches(120, 111, 1, 9)*.32, '#8D7756', 0, .55, .1)
    paint(bez*np.clip(.12+.25*blur(cloud(1.4, 112), 4), 0, .5), '#6A4A1C', .8, .45)
    a = foot_of(); foot = edge(a, .04); Z = Z*(1-foot)+(3.35+crown*.4-.34*sm(-.42, 0, a))*foot*sm(0, .5, -shell)+Z*foot*(1-sm(0, .5, -shell)); brush = streaks(70, 33)
    paint(foot, '#D09C50', 1, .42, 0, 0, .75); Z += foot*.0016*brush; Q += foot*.03*brush; paint(foot*sm(-.5, -.1, a), '#D9AC62', 1, .18, 0, 0, 0)
    tarnish = blur(np.clip(.10+.16*cloud(6, 113)+.10*cloud(2, 114)+.5*sm(.5, 0, np.abs(a+.2)), 0, .5), 6); paint(foot*tarnish, '#7A5420', .85, .5); paint(foot*scratches(160, 115, 1, 10, .5)*.7, '#F0CB84', 1, .25, 0, 0, 0)
    holes = openings(0)
    for i, (x, y) in enumerate(s['screws']): screw(x, y, i, 1.3, 'slot', '#CF9E50', .22)
if what == 'shell' and kind == 'titanium':
    ch = 1.15; chamf = np.clip(-shell/ch, 0, 1); Z = 1.05*chamf+crown*.8; brush = streaks(150, 41); near = streaks(24, 42)
    paint(np.ones_like(X), '#8B8883', 1, .36, 0, 0, .82); Z += .0011*brush+.0008*near; Q += .022*brush; paint(edge(-shell-ch, .05), '#B9B6B0', 1, .13, 0, 0, 0)
    # Brushed by hand and carried in a pocket: the grain is uneven, there are scratches across it, and the edges are bruised bright.
    Z += .0016*streaks(9, 116); hair = scratches(330, 117, 1, 13); paint(hair*.75, '#D6D3CC', 1, .22, 0, 0, 0); Z -= .008*hair; paint(scratches(120, 118, .5, 6)*.8, '#4C4946', 1, .5)
    C *= (1+.07*cloud(8, 119, 3)+.05*streaks(40, 120))[..., None]; paint(rubbed(121)*.8, '#DAD7D0', 1, .3)
    # The name plate: a shallow pocket, bead-blasted, its walls cut at a slant and left bright.
    pocket = sm(0, .55, -lab); Z -= .62*pocket; paint(edge(lab, .03), '#C4C1BB', 1, .14, 0, 0, 0); paint(edge(lab+.55, .03), '#6E6B67', 1, .5, 0, 0, 0); Z += edge(lab+.55, .03)*(.020*fine+.010*cloud(.3, 123)-.0011*brush)
    for i, (x, w) in enumerate(((29, panes[0]), (71, panes[1]))):
        # Spun on a lathe: rings so fine they only show as two fans of light, which stay put.
        d = np.hypot(X-x, Y-33); dish = edge(d-13.15, .03); spin = np.random.default_rng(50+i).normal(0, 1, 9000)[np.clip((d*160).astype(int), 0, 8999)]
        Z = Z*(1-dish)+(1.05+crown*.8-.75*np.clip((13.15-d)/2.3, 0, 1)+.0016*spin)*dish; paint(dish, '#A5A29C', 1, .27, 0, 0, .9); rad = np.maximum(d, .1); TX = np.where(dish > .5, -(Y-33)/rad, TX); TY = np.where(dish > .5, (X-x)/rad, TY)
        # Welded in, so the metal round it took on heat: straw, then violet, then blue.
        for at_, wide_, tint in ((13.7, .45, '#A98350'), (14.4, .45, '#7A6078'), (15.1, .6, '#5D7288')): paint((d > 13.2)*edge(lab*-1, .05)*np.exp(-((d-at_-.18*cloud(3, 124+i))/wide_)**2)*.30, tint)
        paint(dish*sm(.55, .9, np.random.default_rng(60+i).random(400)[np.clip((d*14).astype(int), 0, 399)])*.35, '#5E5B57', 1, .3)
        lip = edge(np.abs(d-13.15)-.14, .03); paint(lip, '#DAD7D1', 1, .1, 0, 0, 0); inner = edge(np.abs(d-10.95)-.42, .03); Z += .32*inner*np.sqrt(np.clip(1-((d-10.95)/.46)**2, 0, 1)); paint(inner, '#A3142F' if i == 0 else '#DAD7D1', 1, .2 if i == 0 else .12, .4 if i == 0 else 0, 0, 0)
    a = foot_of(); Z += 1.0*sm(0, .6, -a); cut = edge(np.maximum(a, -a-.6), .03); paint(cut, '#CBC8C2', 1, .12, 0, 0, 0); holes = openings(0)
    for i, (x, y) in enumerate(s['screws']): screw(x, y, i, 1.3, 'torx', '#5C5955', .28, .4)
if what == 'shell' and kind == 'china':
    # Glaze pools a little: softer than anything cut, and never quite flat.
    a = foot_of(.42); round_ = lambda v, w: sm(-w, w, v)
    paint(np.ones_like(X), '#E2D8C5', 0, .34, 1, .55); Z = dome(shell, 2.3)+crown+1.15*round_(-a, 1.5)*sm(.4, 3, -shell)+.030*cloud(5.5, 61)+.008*cloud(1.9, 62)
    # Old glaze: a net of fine cracks tea has got into, iron specks from the clay, a pinhole here and there.
    net = np.maximum(cracks(4.6, 130, .06), .6*cracks(1.7, 133, .04)*sm(.1, .9, cloud(8, 136))); paint(net*np.clip(.50+.30*cloud(9, 137), .1, .85), '#8C6B45'); Z -= .010*net
    paint(specks(130, 138, .03, .11)*.8, '#6B4A2C'); pin = specks(26, 139, .06, .13); Z -= .12*pin; C *= (1+.035*cloud(11, 140)+.02*cloud(2.5, 141))[..., None]
    # The lines of a letter in cobalt, brushed on under the glaze: heavier where the brush rested.
    blue = np.zeros_like(X)
    for i, y in enumerate((25.6, 31.8, 38, 44.2)): blue += edge(np.abs(Y-y-.05*cloud(9, 80+i, 2))-.13-.035*cloud(6, 90+i, 2), .07)*sm(9.5, 10.6, X)*sm(90.5, 89.4, X)
    paint(blue*np.clip(.74+.12*cloud(3, 63, 4), 0, 1), '#23468F')
    hand = cloud(7, 64); gilt = np.maximum(edge(np.abs(shell+2.85)-.36-.03*hand, .05)*(a > .5), edge(np.abs(Y-19.4-.03*hand)-.12, .04)*sm(9.5, 10, X)*sm(90.5, 90, X))
    paint(gilt*np.clip(.95+.35*cloud(1.3, 142), .15, 1)*(1-.7*net), '#E0AE55', 1, .30, 0, 0); paint(scratches(140, 143, 1, 9)*.22, '#9C8A70', 0, .5, .4); Z += .03*gilt; holes = openings(.20, .5)
    for i, (x, y) in enumerate(s['screws']): screw(x, y, i, 1.1, 'slot', GOLD, .2, .3)
if what == 'shell' and kind == 'moulded':
    paint(np.ones_like(X), s['shell'], 0, s['shellRough'], .5); Z = dome(shell, 2.2)+crown
    Z += .008*fine+.005*cloud(.28, 150)              # the mould's fine matte tooth
    hair = scratches(300, 151, 1, 12); paint(hair*.4, lin(s['shell'])*.55+.35, 0, .6, 0); Z -= .006*hair; Q += .05*np.clip(cloud(5, 152), 0, 2)
    paint(rubbed(153)*.35, lin(s['shell'])*.6+.32, 0, .55, .1)
    groove = lambda d, w, deep: -deep*np.exp(-(d/w)**2)
    Z += groove(shell+2.35, .16, .30)              # the line where the two halves meet
    # Finger grips down both sides, and moulded ribs along the head.
    for x in (3.55, 96.45):
        for y in np.arange(15, 48, 1.7): Z += .34*sm(.34, -.1, rr(x-.95, y-.32, 1.9, .64, .32))
    # The label's well, and the paper lying in it.
    Z -= .42*edge(lab-.22, .1)
    img = bpy.data.images.load(s['print']); iw, ih = img.size; T = np.array(img.pixels[:], 'f4').reshape(ih, iw, 4)[::-1]
    foilimg = bpy.data.images.load(s['foil']); F = np.array(foilimg.pixels[:], 'f4').reshape(ih, iw, 4)[::-1][..., 0]
    yi, xi = np.clip((Y/63*ih).astype(int), 0, ih-1), np.clip((X/100*iw).astype(int), 0, iw-1)
    inlab = edge(lab, .05); srgb = T[yi, xi, :3]; col = np.where(srgb <= .04045, srgb/12.92, ((srgb+.055)/1.055)**2.4)
    fibre = blur(rng.normal(0, 1, X.shape), 3); col = col*(1+.10*fibre[..., None]); Z += inlab*(.17+.022*fibre*(1-F[yi, xi])+.003*fine)
    paint(inlab, np.clip(col, 0, 1), 0, s['labelRough'], 0)
    # Paper that has been handled: fibres, a little foxing, soft wear at its corners.
    paint(inlab*np.clip(.05*cloud(9, 155)+.02*cloud(2, 156), 0, .12), '#B99566'); paint(inlab*specks(60, 157, .02, .08)*.3, '#8A6238'); Z += inlab*.018*blur(rng.normal(0, 1, X.shape), 2)
    foil = inlab*F[yi, xi]; paint(foil, s['foilColor'], 1, .24); Z -= .05*foil
    # The foot: a thicker block, its shoulders sloping.
    a = np.maximum(np.maximum(51.6-Y, (21.2-(Y-51.6)*.36)-X), X-(78.8+(Y-51.6)*.36)); foot = edge(a, .04); Z += 1.5*sm(0, 1.15, -a)*sm(0, 1.2, -shell); paint(foot, s['foot'])
    Z += groove(np.abs(Y-53.9)+np.maximum(0, np.abs(np.abs(X-50)-17)-8)*.8, .14, .16)*foot
    floor = -5.5
    holes = np.minimum.reduce([rr(24.2, 56.6, 4.8, 9, .5), rr(71, 56.6, 4.8, 9, .5), rr(44.4, 57.2, 11.2, 9, .6), disc(35.6, 58.4, 1.75), disc(64.4, 58.4, 1.75)])
    Z += .30*np.exp(-((holes-.45)/.22)**2)*foot   # each hole's own moulded lip
    k = edge(holes, .03); Z = Z*(1-k)+floor*k; paint(k, '#0B0A0B', 0, .7)
    tape = k*edge(np.abs(Y-61.3)-.95, .05)*edge(np.minimum(disc(35.6, 58.4, 1.7), 9)*-1, .01); Z += 3.4*tape; paint(tape, s['tape'], 0, .22)
    spring = k*edge(np.abs(Y-(59.0+.055*(X-50)**2*.35))-.17, .04)*edge(np.abs(X-50)-5, .05); Z += 4.2*spring*(1-tape); paint(spring*(1-tape), '#D8B98A', 1, .25)
    pad = edge(rr(48, 59.2, 4, 1.9, .3), .05); Z = Z*(1-pad)+(-.9+.10*blur(rng.normal(0, 1, X.shape), 2)*3)*pad; paint(pad, '#D9CDB2', 0, .95)
    # Four screws, sunk in their wells.
    for i, (x, y) in enumerate(s['screws']):
        d = np.hypot(X-x, Y-y); Z -= 1.0*sm(2.15, 1.75, d)*np.where(d < 2.2, 1, 0); head = sm(1.66, 1.58, d)
        t = math.radians(14+i*27); u, v = (X-x)*math.cos(t)+(Y-y)*math.sin(t), -(X-x)*math.sin(t)+(Y-y)*math.cos(t)
        cross = np.minimum(np.maximum(np.abs(u)-.98, np.abs(v)-.21), np.maximum(np.abs(v)-.98, np.abs(u)-.21))
        Z += head*(.35+.55*np.sqrt(np.clip(1-(d/1.9)**2, 0, 1))-.62*sm(.07, -.09, cross)); paint(sm(1.72, 1.6, d), s['screw'], 1, .26)
if what == 'shell' and s.get('marks'):             # small marks at the foot, cut (or moulded) in
    mk = print_of(s['marks'])[..., 0]; Z += (.16 if kind == 'moulded' else -.28)*blur(mk, 1)
    if kind != 'moulded': paint(mk, {'lacquer': GOLD, 'wood': '#120703', 'titanium': '#24221F', 'china': '#23468F'}[kind], kind == 'lacquer', .4, 0, 0, 0)
if NAME:
    # "Lettersplus", cut in the letters of the opening screen: the upper edge throws its shadow onto the floor of the cut and the lower lip catches
    # the light. Gold is laid into lacquer, cobalt runs into the china, enamel fills metal; paper is pressed.
    ink_ = print_of(s['name'])[..., 0]; far = np.where(ink_ > .5, 9.0, 0.0)
    for _ in range(22):
        g_ = np.pad(far, 1, 'edge')
        for i, j in ((0, 1), (2, 1), (1, 0), (1, 2), (0, 0), (0, 2), (2, 0), (2, 2)): far = np.minimum(far, g_[i:i+ny, j:j+nx]+(1.4142 if i != 1 and j != 1 else 1)/R)
    paper = kind == 'moulded'; deep = .26 if paper else .62; near = blur(ink_, 4); inside_ = np.clip(ink_, 0, 1)
    Z -= sm(0, .13, far)*deep+.07*sm(.02, .45, near)*(ink_ < .5)*(not paper)   # steep walls, a flat floor, and the edge eased where the tool went in
    if kind == 'lacquer': paint(inside_, '#C08F3C', 1, .5, 0, 0, 0)
    elif kind == 'titanium': paint(inside_, '#DDD9D0', 0, .9, 0, 0, 0)
    else: paint(inside_, lin(s['ink'])*.55, 0, .95, 0, 0, 0)
if what == 'shell':
    # The window: its rim, then a pane that shows only what it mirrors (taken out below).
    for d in panes:
        hole = np.minimum(hole, d)
        if kind == 'titanium': continue
        flat = kind in ('china', 'lacquer'); wide = 1.25 if kind == 'china' else .8 if kind == 'lacquer' else 1.05; rim = edge(d-wide-(.08*cloud(2.4, 71) if kind == 'china' else 0), .05); up = np.median(Z[np.abs(d-wide-.4) < .1])
        Z = Z*(1-rim)+(Z+.05-1.3*sm(.8, 0, d)*(kind == 'china') if flat else up+.45*np.sqrt(np.clip(1-((d-.5)/.62)**2, 0, 1)))*rim
        if kind == 'lacquer': Z -= rim*.5*sm(.8, 0, d)
        paint(rim, '#D8A449' if kind == 'china' else s['rim'], 1, .19, 0, 0, 0)
    k = edge(hole, .03); Z = Z*(1-k)+(crown+.15+.004*cloud(6, 72))*k; paint(k, '#000000', 0, .5, 1, 0, 0)
    if s['mark']:                                  # wax, poured over the foot of the letter and pressed
        x, y, r = 50, 49.9, 4.1; t = np.arctan2(Y-y, X-x); wob = .28*np.sin(3*t+.7)+.20*np.sin(5*t+2.1)+.12*np.sin(8*t+.3); d = np.hypot(X-x, Y-y); w = d-r-wob
        wax = edge(w, .05); up = .25+1.05*np.sqrt(np.clip(1-(1-np.clip(-w/1.15, 0, 1))**2, 0, 1)); up -= .62*sm(3.02, 2.78, d); up += .015*blur(rng.normal(0, 1, X.shape), 4)*4
        if s['mark'] == 'heart':
            hx, hy = (X-x)/1.62, (y+.12-Y)/1.62; mark = sm(.06, -.06, (hx*hx+hy*hy-1)**3-hx*hx*hy**3)
        else: mark = sm(.12, -.12, np.minimum(np.maximum(np.abs(X-x)-1.75, np.abs(Y-y)-.42), np.maximum(np.abs(Y-y)-1.75, np.abs(X-x)-.42)))
        up += .50*mark; base = .2; Z = Z*(1-wax)+(base+float(np.median(Z[wax > .5]))+up)*wax; paint(wax, s['wax'], 0, .36, .55, .25, 0); C = np.where((wax*mark)[..., None] > 0, C*(1-(wax*mark*.75)[..., None])+lin(s['waxMark'])*(wax*mark*.75)[..., None], C)
elif what == 'hub':
    c = 7.0; d = np.hypot(X-c, Y-c); t = np.arctan2(Y-c, X-c); hole = 5.75-d
    paint(np.ones_like(X), s['hub'], s.get('hubMetal', 0), .3, 0 if s.get('hubMetal') else .5)
    Z = 1.1*sm(5.75, 5.2, d)-.42*np.exp(-((d-4.55)/.2)**2)-.25*sm(4.4, 4.1, d); bore = edge(d-3.5, .03)
    teeth = np.zeros_like(X)
    for i in range(6):
        q = i*math.pi/3+.2; u, v = (X-c)*math.cos(q)+(Y-c)*math.sin(q), -(X-c)*math.sin(q)+(Y-c)*math.cos(q); teeth = np.maximum(teeth, edge(np.maximum(np.maximum(1.75-u, u-3.6), np.abs(v)-.34-.05*(u-2)), .04))
    k = bore*(1-teeth); Z = Z*(1-k)-5*k; paint(k, '#0D0C0D', 0, .6)
    for i in range(3):                             # three moulded pockets, and the notch that clamps the tape
        q = i*2*math.pi/3+.9; f = edge(np.abs(np.hypot(X-c-math.cos(q)*4.93, Y-c-math.sin(q)*4.93))-.36, .06); Z -= .5*f
    f = edge(np.maximum(np.abs(Y-c)-.45, 4.75-(X-c)), .05)*edge(d-5.9, .05); Z -= .55*f; Z += .006*fine
elif what == 'pack':
    c = 18.0; d = np.hypot(X-c, Y-c); t = np.arctan2(Y-c, X-c); hole = 17.6-d
    n = int(17.8*R); turns = np.convolve(rng.normal(0, 1, n*3), [.25, .5, .25], 'same'); slow = np.interp(np.arange(n*3), np.arange(0, n*3, 26), rng.normal(0, 1, len(range(0, n*3, 26))))
    q = np.clip((d*R*1.5).astype(int), 0, n*3-1); wind = .75*turns[q]+.55*slow[q]; proud = (np.random.default_rng(7).random(n*3) > .965)[q]*1.0
    # Edge-on tape shines like a record: two soft fans of light, one facing the lamp and one across from it.
    fan = np.exp(-((np.angle(np.exp(1j*(t+2.28))))/.30)**2)+.75*np.exp(-((np.angle(np.exp(1j*(t-.86))))/.30)**2)
    g = 1+.22*wind+.9*proud*(.4+fan)+(2.6+.8*wind)*fan*sm(4, 9, d)+.35*sm(-2.6, -1.5, np.abs(t+.7)*-1)*0
    paint(np.ones_like(X), np.clip(lin('#33221B')[None, None, :]*g[..., None]*.62, 0, 1), 0, .55); Z = .03*wind+.05*proud
elif what == 'inside' and not s['clear']:          # behind the reels: the slip sheet, graphite on film, with its pressed ribs and the shine the reels have rubbed into it
    paint(np.ones_like(X), '#0E0D0C', 0, .75); hole = -rr(.8, .8, 98.4, 61.4, s['corner']); Z = .010*fine+.05*cloud(6, 170, 3)
    for y in (24.5, 28.7, 33, 37.3, 41.5): rib = np.exp(-((Y-y)/.42)**2)*sm(37, 41, X)*sm(63, 59, X); Z += .5*rib; paint(rib*.5, '#2B2725', 0, .4)
    for x in (29, 71): d = np.hypot(X-x, Y-33); paint(sm(17.2, 16.6, d)*sm(6, 8, d)*np.clip(.35+.25*np.random.default_rng(171).normal(0, 1, 500)[np.clip((d*22).astype(int), 0, 499)], 0, .8), '#262220', 0, .4)
    paint(scratches(220, 172, 1, 9)*.4, '#3C3733', 0, .45)
elif what == 'inside':                             # what a see-through shell shows: the back half, the slip sheet, the corner rollers
    paint(np.ones_like(X), '#7D8B90', 0, .45); hole = -rr(.8, .8, 98.4, 61.4, s['corner']); Z = -1.0*edge(rr(3, 3, 94, 57, 3), .15)+.006*fine
    slip = edge(rr(7, 15, 86, 36, 2), .05); Z += .16*slip; paint(slip, '#A7B3B6', 0, .35)
    for x in (29, 71):
        k = edge(disc(x, 33, 6.6), .05); Z -= 1.6*k; paint(k, '#1A1C1E', 0, .7)
    for x in (10.8, 89.2):
        d = disc(x, 54, 3.0); k = edge(d, .05); Z = Z*(1-k)+(1.5-.9*np.exp(-((d+1.5)/.35)**2)-1.6*edge(d+2.2, .05))*k; paint(k, s['roller'], 0, .3)
    for x, y in ((4.9, 4.9), (95.1, 4.9), (4.9, 58.1), (95.1, 58.1), (50, 51)): Z += 1.2*edge(disc(x, y, 2.6), .15)

me = bpy.data.meshes.new('b'); v = np.stack([X.ravel(), -Y.ravel(), Z.ravel()], 1); idx = np.arange(nx*ny).reshape(ny, nx)
f = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
me.vertices.add(len(v)); me.vertices.foreach_set('co', v.ravel().astype('f4')); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel().astype('i4'))
me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype='i4')); me.update(calc_edges=True)
ob = bpy.data.objects.new('b', me); sc.collection.objects.link(ob)
mat = bpy.data.materials.new('c'); mat.use_nodes = True; N = mat.node_tree; bs = N.nodes['Principled BSDF']
def attr(name, a):
    at = me.color_attributes.new(name, 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.concatenate([a, np.ones(a.shape[:2]+(1,))], -1).ravel().astype('f4')); n = N.nodes.new('ShaderNodeVertexColor'); n.layer_name = name; return n
N.links.new(attr('col', np.clip(C, 0, 1)).outputs[0], bs.inputs['Base Color']); sep = N.nodes.new('ShaderNodeSeparateColor'); N.links.new(attr('mr', np.stack([M, np.clip(Q, .06, 1), K], -1)).outputs[0], sep.inputs[0]); sep2 = N.nodes.new('ShaderNodeSeparateColor'); N.links.new(attr('sa', np.stack([SS, A, M*0], -1)).outputs[0], sep2.inputs[0]); N.links.new(sep.outputs[2], bs.inputs['Coat Weight']); N.links.new(sep2.outputs[0], bs.inputs['Subsurface Weight']); N.links.new(sep2.outputs[1], bs.inputs['Anisotropic']); bs.inputs['Coat Roughness'].default_value = {'lacquer': .035, 'china': .06}.get(kind, .10); bs.inputs['Subsurface Radius'].default_value = (1, .72, .5); bs.inputs['Subsurface Scale'].default_value = .9
if A.any():
    ta = me.attributes.new('tan', 'FLOAT_VECTOR', 'POINT'); ta.data.foreach_set('vector', np.stack([TX, -TY, TX*0], -1).ravel().astype('f4')); tn = N.nodes.new('ShaderNodeAttribute'); tn.attribute_name = 'tan'; N.links.new(tn.outputs['Vector'], bs.inputs['Tangent'])
N.links.new(sep.outputs[0], bs.inputs['Metallic']); N.links.new(sep.outputs[1], bs.inputs['Roughness']); me.materials.append(mat)
if what == 'pack': bs.inputs['Specular IOR Level'].default_value = .12
# The room. By day: a window with bars, hung over the top left and mirrored in whatever shines, a low sun through it, and the room's own soft light, brighter that side.
# By night: one lamp, warm and close, and very little else. Hubs and tape get even light: the hubs turn.
day = hour == 'day'; even = what in ('hub', 'pack', 'inside')
wo = bpy.data.worlds.new('w'); sc.world = wo; wo.use_nodes = True; T = wo.node_tree; bg = T.nodes['Background']; tc = T.nodes.new('ShaderNodeTexCoord'); vm = T.nodes.new('ShaderNodeVectorMath'); vm.operation = 'DOT_PRODUCT'
vm.inputs[1].default_value = Vector((0, 0, 1)) if even else Vector((-.66, .60, .45)); ramp = T.nodes.new('ShaderNodeValToRGB'); e = ramp.color_ramp.elements; m = e.new(.5)
lo, mid, hi = ((.12, .12, .12), (.34, .34, .34), (.85, .85, .85)) if even else ((.04, .04, .05), (.17, .175, .19), (1.05, 1.04, 1.0)) if day else ((.008, .008, .014), (.045, .038, .036), (.72, .54, .37))
e[0].position, e[-1].position = 0, .95; e[0].color, m.color, e[-1].color = lo+(1,), mid+(1,), hi+(1,)
T.links.new(tc.outputs['Generated'], vm.inputs[0]); T.links.new(vm.outputs['Value'], ramp.inputs[0]); T.links.new(ramp.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .9
sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 2.0 if even else 1.95 if day else 1.85; sun.color = (1, .97, .92) if day or even else (1, .86, .68); sun.angle = math.radians(40 if even else 7 if day else 16)
so = bpy.data.objects.new('s', sun); so.rotation_euler = Vector((0, 0, -1) if even else (.60, -.56, -.68) if day else (.66, -.50, -.60)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(so)
if what == 'shell':
    n = 512; gx, gy = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n)); em = np.zeros((n, n, 4), 'f4'); em[..., 3] = 1
    if day:
        cols, rows, bar, fr = 2, 3, .035, .05; u, v = (gx-fr)/(1-2*fr)*cols, (gy-fr)/(1-2*fr)*rows; inside = (u > 0)*(u < cols)*(v > 0)*(v < rows); fu, fv = np.minimum(u % 1, 1-u % 1)/cols, np.minimum(v % 1, 1-v % 1)/rows
        lit = inside*np.clip((np.minimum(fu, fv)-bar/2)/.008, 0, 1); em[..., :3] = lit[..., None]*(np.array([.86, .94, 1.05])*(.55+.75*gy[..., None])+np.array([.25, .16, .05])*(1-gy[..., None])); size, at, turn, power = (58, 46), (33, -14), 17, 2.4
    else:
        d = np.hypot(gx-.5, gy-.5)*2; em[..., :3] = (np.clip(1-d, 0, 1)**1.5*1.0+1.0*np.clip((.30-d)/.06, 0, 1))[..., None]*np.array([1.0, .75, .48]); size, at, turn, power = (74, 74), (27, -7), 0, 2.5
    ci = bpy.data.images.new('win', n, n, alpha=True, float_buffer=True); ci.colorspace_settings.name = 'Non-Color'; ci.pixels.foreach_set(em.ravel()); ci.update()
    bpy.ops.mesh.primitive_plane_add(size=1, location=(at[0], at[1], 30), rotation=(0, 0, math.radians(turn))); pl = bpy.context.object; pl.scale = (size[0], size[1], 1); pl.visible_camera = False; pl.visible_shadow = False
    lm = bpy.data.materials.new('win'); lm.use_nodes = True; G = lm.node_tree; G.nodes.clear(); ti = G.nodes.new('ShaderNodeTexImage'); ti.image = ci; emi = G.nodes.new('ShaderNodeEmission'); emi.inputs[1].default_value = power; tr = G.nodes.new('ShaderNodeBsdfTransparent'); add = G.nodes.new('ShaderNodeAddShader'); o_ = G.nodes.new('ShaderNodeOutputMaterial')
    G.links.new(ti.outputs[0], emi.inputs[0]); G.links.new(emi.outputs[0], add.inputs[0]); G.links.new(tr.outputs[0], add.inputs[1]); G.links.new(add.outputs[0], o_.inputs[0]); pl.data.materials.append(lm)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(W, H); cam.clip_end = 500; co = bpy.data.objects.new('c', cam); co.location = (W/2, -H/2, 200); sc.collection.objects.link(co); sc.camera = co
sc.render.resolution_x = round(W*PX); sc.render.resolution_y = round(H*PX); sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'; sc.render.filepath = out
if NAME:
    bx, by, bw, bh = s['nameBox']; sc.render.use_border = True; m_ = 2; sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = max(0, (bx-m_)/W), min(1, (bx+bw+m_)/W), max(0, 1-(by+bh+m_)/H), min(1, 1-(by-m_)/H)
bpy.ops.render.render(write_still=True)

im = bpy.data.images.load(out); im.colorspace_settings.name = 'Non-Color'; w2, h2 = im.size; a = np.array(im.pixels[:], 'f4').reshape(h2, w2, 4)[::-1].copy()
yy, xx = np.mgrid[0:h2, 0:w2]; yi, xi = np.clip(((yy+.5)/PX*R).round().astype(int), 0, ny-1), np.clip(((xx+.5)/PX*R).round().astype(int), 0, nx-1)
aa = .5/PX; k = sm(-aa, aa, hole)[yi, xi]; a[..., 3] = k
if what == 'shell':
    outside = sm(aa, -aa, shell)[yi, xi]; glass = 1-k; L = a[..., :3].mean(-1)
    if s['clear']:
        # Crystal styrene: seen through where it is flat, whiter and denser wherever it turns or thickens.
        base = np.median(L[(k > .99)]); g = np.hypot(*np.gradient(blur(Z, 2)))[yi, xi]*R; solid = np.clip(edge(lab, .05)+edge(holes, .05)+wax, 0, 1)[yi, xi]
        for x, y in s['screws']: solid = np.maximum(solid, sm(1.9, 1.6, np.hypot(X-x, Y-y))[yi, xi])
        solid = np.maximum(solid, edge(np.minimum(np.abs(hole-.5), 9)-.6, .05)[yi, xi]*.9)
        see = np.clip(.24+.55*np.clip(g, 0, 1)+1.4*np.abs(L-base)+.16*foot[yi, xi]+(.42*hair+.10*np.clip(cloud(7, 158), 0, 1)+.35*specks(160, 159, .03, .08))[yi, xi], 0, .92); k = k*np.maximum(solid, see)
    # The pane: the rim's shadow on the tape behind it, the light falling on the hubs (it stays while they turn), and what the glass mirrors.
    fall = 1.5; back = np.minimum.reduce([rr(w[0]+fall, w[1]+fall*1.1, w[2], w[3], w[4]) for w in s['windows']]); sd = .74*sm(-1.7, 1.0, back)+.10; rf = np.zeros_like(X)
    for x in (29, 71):
        d = np.hypot(X-x, Y-33); on = sm(5.75, 5.6, d)*sm(3.4, 3.6, d); t = ((X-x)*-.7+(Y-33)*-.71)/5.75; sd = 1-(1-sd)*(1-on*np.clip(.12-.50*t, 0, .6)); rf += on*np.clip(t, 0, 1)**2*.16
        sd = 1-(1-sd)*(1-.55*sm(2.6, 0, np.hypot(X-x-1.1, Y-33-1.3)-5.75)*(d > 5.75))
    sd, rf = sd[yi, xi], rf[yi, xi]; mir = np.clip((a[..., :3]-.23)/.77, 0, 1)*.8+(.16*scratches(70, 160, 1, 8)+.22*specks(120, 161, .02, .06))[yi, xi][..., None]*(1 if hour == 'day' else .7); warm = np.array([1, 1, 1.0]) if hour == 'day' else np.array([1, .82, .6]); if_ = mir+rf[..., None]*warm; g_a = 1-(1-sd)*(1-np.clip(if_.max(-1), 0, 1))
    ax = a[..., :3].copy(); mix = k+g_a*glass; a[..., :3] = (ax*k[..., None]+np.minimum(if_, g_a[..., None])*glass[..., None])/np.maximum(mix, 1e-4)[..., None]; a[..., 3] = np.clip(mix, 0, 1)*outside
    if kind != 'titanium':                         # how much tape is left, printed on the inside of the pane
        w = s['windows'][0]; foot_y = w[1]+w[3]-1.1; tick = np.zeros_like(X)
        for i in range(9): tick = np.maximum(tick, edge(np.maximum(np.abs(X-(42+2*i))-.09, np.maximum(Y-foot_y, foot_y-(2.0 if i % 4 == 0 else 1.1)-Y)), .04))
        tk = (tick[yi, xi]*glass*.62)[..., None]; a[..., :3] = a[..., :3]*(1-tk)+lin('#F4EAD2')**.4545*tk; a[..., 3] = np.maximum(a[..., 3], tk[..., 0])
if NAME:
    a[..., 3] *= sm(0, -1, rr(bx, by, bw, bh, .6))[yi, xi]; a = a[round(by*PX):round((by+bh)*PX), round(bx*PX):round((bx+bw)*PX)]; h2, w2 = a.shape[:2]
o = bpy.data.images.new('o', w2, h2, alpha=True); o.alpha_mode = 'STRAIGHT'; o.pixels.foreach_set(np.clip(a[::-1], 0, 1).ravel().astype('f4')); o.update()
o.file_format = 'WEBP'; o.save(filepath=out.replace('.png', '.webp'), quality=88); o.file_format = 'PNG'; o.save(filepath=out); print('saved', out)
