# The charms of the shelf and the diary, modelled and lit by the app's lamp (up to the left). One picture a design and stage. What wears the edition's
# color is kept as light and shade only, with its shape beside it (`-tint`), so one picture serves all five editions (see src/components/CharmPicture.tsx).
#   blender -b --factory-startup -P scripts/blender/charms.py -- <out dir> <px> <samples> <design:stage> [design:stage …]
import bpy, sys, math, os, random
import numpy as np
from mathutils import Vector, Matrix
from mathutils.geometry import tessellate_polygon
a = sys.argv[sys.argv.index('--')+1:]
OUT, PX, SA, JOBS = a[0], int(a[1]), int(a[2]), a[3:]
sin, cos, pi, tau = math.sin, math.cos, math.pi, math.tau
D = bpy.data
rad = math.radians

def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = SA; sc.cycles.use_denoising = True
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = True
    sc.cycles.device = 'GPU'; sc.cycles.max_bounces = 10; sc.cycles.transparent_max_bounces = 16
    sc.view_settings.view_transform = 'Khronos PBR Neutral'; sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'
    MATS.clear(); return sc

# ---- what things are made of -------------------------------------------------------------------------------------------------------------
MATS = {}
def node(m, kind, **k):
    n = m.node_tree.nodes.new(kind)
    for q, v in k.items():
        if q in n.inputs: n.inputs[q].default_value = v
        else: setattr(n, q, v)
    return n
def bsdf(name, col, rough=.5, metal=0, **k):
    m = D.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    for q, v in k.items(): b.inputs[q.replace('_', ' ')].default_value = v
    return m, b
def bump(m, b, tex, strength, dist=.02):
    n = node(m, 'ShaderNodeBump', Strength=strength, Distance=dist); m.node_tree.links.new(tex, n.inputs['Height']); m.node_tree.links.new(n.outputs[0], b.inputs['Normal'])
def noise(m, scale, detail=4, stretch=(1, 1, 1)):
    co = node(m, 'ShaderNodeTexCoord'); mp = node(m, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
    n = node(m, 'ShaderNodeTexNoise', Scale=scale, Detail=detail); m.node_tree.links.new(co.outputs['Object'], mp.inputs[0]); m.node_tree.links.new(mp.outputs[0], n.inputs['Vector']); return n
def ramp(m, src, stops):
    r = node(m, 'ShaderNodeValToRGB'); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for q, (p, c) in zip(e, stops): q.position = p; q.color = (*c, 1)
    m.node_tree.links.new(src, r.inputs[0]); return r
def mat(name):
    if name in MATS: return MATS[name]
    U = UNIT
    if name == 'gold':
        m, b = bsdf(name, (.86, .52, .17), .24, 1); n = noise(m, 6/U, 6); r = ramp(m, n.outputs[0], [(.3, (.17,)*3), (.75, (.36,)*3)]); m.node_tree.links.new(r.outputs[0], b.inputs['Roughness'])
    elif name == 'oldgold': m, b = bsdf(name, (.50, .27, .08), .42, 1)
    elif name == 'copper': m, b = bsdf(name, (.80, .33, .15), .3, 1)
    elif name == 'steel': m, b = bsdf(name, (.68, .70, .73), .2, 1)
    elif name == 'blued': m, b = bsdf(name, (.03, .09, .25), .25, .85)
    elif name in ('wood', 'woodx'):
        m, b = bsdf(name, (.2, .08, .03), .36, 0, Coat_Weight=.35, Coat_Roughness=.18)
        st = (1.1, 1.1, .13) if name == 'wood' else (.12, 1.1, 1.3)
        n = noise(m, 9/U, 9, st); r = ramp(m, n.outputs[0], [(.28, (.050, .018, .008)), (.47, (.155, .058, .023)), (.58, (.225, .092, .036)), (.75, (.105, .038, .015))]); m.node_tree.links.new(r.outputs[0], b.inputs['Base Color'])
        f = noise(m, 60/U, 3, (st[0]*1.4, 1.4, st[2]*.8)); bump(m, b, f.outputs[0], .12, .012*U)
    elif name in ('ed', 'edm', 'edl', 'edv', 'edg'):
        # The edition's color: glaze, matte cloth, leather, velvet, a cut stone. Grey here; the app dyes it.
        rough = {'ed': .16, 'edm': .75, 'edl': .48, 'edv': .95, 'edg': .06}[name]
        m, b = bsdf(name, (GREY,)*3, rough, 0)
        if name == 'ed': b.inputs['Coat Weight'].default_value = .8; b.inputs['Coat Roughness'].default_value = .05
        if name == 'edv': b.inputs['Sheen Weight'].default_value = .5
        if name == 'edl': bump(m, b, noise(m, 38/U, 5).outputs[0], .3, .02*U)
        if name == 'edm':
            w = node(m, 'ShaderNodeTexWave', Scale=20/U, Distortion=.4); w.bands_direction = 'Y'; co = node(m, 'ShaderNodeTexCoord'); m.node_tree.links.new(co.outputs['Object'], w.inputs[0]); bump(m, b, w.outputs[1], .22, .012*U)
        if name == 'edg': b.inputs['Specular IOR Level'].default_value = 1; b.inputs['Coat Weight'].default_value = 1
    elif name == 'ivory': m, b = bsdf(name, (.86, .78, .62), .4, 0, Coat_Weight=.3)
    elif name == 'pearl': m, b = bsdf(name, (.90, .85, .77), .17, .15, Coat_Weight=1, Coat_Roughness=.06)
    elif name == 'wax': m, b = bsdf(name, (.93, .84, .66), .5, 0, Subsurface_Weight=.4, Subsurface_Scale=.12*U)
    elif name == 'ink': m, b = bsdf(name, (.012, .010, .014), .22, 0, Coat_Weight=.6)
    elif name == 'dark': m, b = bsdf(name, (.03, .02, .018), .7)
    elif name == 'night': m, b = bsdf(name, (.012, .03, .085), .3, 0, Coat_Weight=.5)
    elif name == 'moss': m, b = bsdf(name, (.10, .17, .035), .95); bump(m, b, noise(m, 30/U, 6).outputs[0], 1, .05*U)
    elif name == 'bark':
        m, b = bsdf(name, (.11, .065, .04), .9); n = noise(m, 14/U, 8, (1, 1, .3)); r = ramp(m, n.outputs[0], [(.3, (.035, .018, .010)), (.6, (.16, .095, .058)), (.8, (.24, .16, .10))]); m.node_tree.links.new(r.outputs[0], b.inputs['Base Color']); bump(m, b, n.outputs[0], .9, .05*U)
    elif name.startswith('leaf'): i = int(name[4:]); m, b = bsdf(name, [(.035, .115, .030), (.060, .175, .040), (.115, .25, .060)][i], .6, 0, Subsurface_Weight=.15, Subsurface_Scale=.05)
    elif name == 'petal': m, b = bsdf(name, (.93, .55, .60), .55, 0, Subsurface_Weight=.3, Subsurface_Scale=.05)
    elif name == 'rose': m, b = bsdf(name, (.82, .30, .32), .6, 0, Sheen_Weight=.4)
    elif name == 'skin': m, b = bsdf(name, (.80, .50, .34), .5, 0, Coat_Weight=.5)
    elif name == 'fish': m, b = bsdf(name, (.95, .27, .03), .28, 0, Coat_Weight=.8)
    elif name == 'fish2': m, b = bsdf(name, (.98, .62, .12), .28, 0, Coat_Weight=.8)
    elif name == 'sand': m, b = bsdf(name, (.72, .55, .33), .95); bump(m, b, noise(m, 60/U, 3).outputs[0], .9, .03*U)
    elif name == 'coral': m, b = bsdf(name, (.90, .24, .20), .6)
    elif name == 'bird': m, b = bsdf(name, (.12, .33, .62), .55)
    elif name == 'breast': m, b = bsdf(name, (.90, .42, .14), .6)
    elif name == 'mirror': m, b = bsdf(name, (.80, .87, .90), .04, 1)
    elif name == 'enamel': m, b = bsdf(name, (.93, .90, .82), .22, 0, Coat_Weight=.6)
    elif name in ('flame', 'core', 'glow'):
        m = D.materials.new(name); m.use_nodes = True; m.node_tree.nodes.clear(); o = node(m, 'ShaderNodeOutputMaterial')
        e = node(m, 'ShaderNodeEmission'); e.inputs[0].default_value = {'flame': (1, .33, .05, 1), 'core': (1, .72, .28, 1), 'glow': (.55, .85, 1, 1)}[name]; e.inputs[1].default_value = {'flame': 2.2, 'core': 3.2, 'glow': 1.1}[name]; m.node_tree.links.new(e.outputs[0], o.inputs[0]); b = None
    elif name in ('glass', 'water', 'jelly'):
        # Thin glass: what is behind shows through, and only its faces' reflections are its own (so the picture stays see-through).
        m = D.materials.new(name); m.use_nodes = True; m.node_tree.nodes.clear(); o = node(m, 'ShaderNodeOutputMaterial'); L = m.node_tree.links
        t = node(m, 'ShaderNodeBsdfTransparent'); mix = node(m, 'ShaderNodeMixShader'); lw = node(m, 'ShaderNodeLayerWeight', Blend=.28)
        if name == 'glass': g = node(m, 'ShaderNodeBsdfGlossy', Roughness=.03); g.inputs[0].default_value = (.95, .98, 1, 1); L.new(lw.outputs['Fresnel'], mix.inputs[0])
        elif name == 'water': g = node(m, 'ShaderNodeBsdfDiffuse'); g.inputs[0].default_value = (.25, .62, .74, 1); mix.inputs[0].default_value = .13
        else: g = node(m, 'ShaderNodeEmission', Strength=1.3); g.inputs[0].default_value = (.75, .62, 1, 1); r = ramp(m, lw.outputs['Facing'], [(.1, (.22,)*3), (.9, (.85,)*3)]); L.new(r.outputs[0], mix.inputs[0])
        L.new(t.outputs[0], mix.inputs[1]); L.new(g.outputs[0], mix.inputs[2]); L.new(mix.outputs[0], o.inputs[0])
    else: raise KeyError(name)
    MATS[name] = m; return m
GREY = .30
UNIT = 1.0

# ---- shapes ------------------------------------------------------------------------------------------------------------------------------
def add(name, v, f, m, smooth=True, bevel=0, seg=3, auto=None):
    me = D.meshes.new(name); me.from_pydata(v, [], f); me.update(); me.validate()
    o = D.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat(m))
    if smooth: me.shade_smooth()
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = rad(32); b.harden_normals = False
        w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True
    return o
def put(o, at=(0, 0, 0), rot=(0, 0, 0), k=1):
    k = (k,)*3 if isinstance(k, (int, float)) else k
    o.matrix_world = Matrix.Translation(at) @ Matrix.LocRotScale(None, __import__('mathutils').Euler([rad(r) for r in rot]), Vector(k)) @ o.matrix_world; return o
def box(x, y, z, w, d, h, m, bevel=.03):
    X, Y, Z = w/2, d/2, h/2; v = [(sx*X, sy*Y, sz*Z) for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)]
    return put(add('box', v, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], m, True, min(bevel, min(w, d, h)*.45)), (x, y, z))
def lathe(p, m, n=72, close=False):
    """`p`: (radius, height) from the foot up."""
    v = [(r*cos(tau*i/n), r*sin(tau*i/n), z) for r, z in p for i in range(n)]
    f = [(j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i) for j in range(len(p)-1) for i in range(n)]
    if p[0][0] > 1e-4 and not close: f.append(tuple(range(n))[::-1])
    if p[-1][0] > 1e-4 and not close: f.append(tuple((len(p)-1)*n+i for i in range(n)))
    o = add('lathe', v, f, m); e = o.modifiers.new('e', 'EDGE_SPLIT'); e.split_angle = rad(38); return o
def ball(x, y, z, r, m, k=(1, 1, 1), rot=(0, 0, 0), n=40):
    return put(lathe([(r*sin(pi*i/24)+1e-5, -r*cos(pi*i/24)) for i in range(25)], m, n), (x, y, z), rot, k)
def cyl(x, y, z, r, h, m, rot=(0, 0, 0), bevel=.02, n=64):
    b = min(bevel, r*.45, h*.45); return put(lathe([(r-b, -h/2), (r-b*.3, -h/2+b*.3), (r, -h/2+b), (r, h/2-b), (r-b*.3, h/2-b*.3), (r-b, h/2)], m, n), (x, y, z), rot)
def tube(pts, r, m, closed=False, n=12, smooth=True):
    """A wire through `pts`; `r` may run along it."""
    c = D.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = 1; c.bevel_resolution = n//3; c.use_fill_caps = True
    s = c.splines.new('NURBS' if smooth else 'POLY'); s.points.add(len(pts)-1); s.use_cyclic_u = closed
    if smooth: s.order_u = 3; s.use_endpoint_u = not closed; s.resolution_u = 8
    for i, p in enumerate(pts): s.points[i].co = (*p, 1); s.points[i].radius = r(i/(len(pts)-1)) if callable(r) else r
    o = D.objects.new('t', c); bpy.context.scene.collection.objects.link(o); c.materials.append(mat(m)); return o
def ring(x, y, z, R, r, m, rot=(90, 0, 0), n=96, k=1):
    v = [((R+r*cos(b))*cos(q), (R+r*cos(b))*sin(q), r*sin(b)) for i in range(n) for q in [tau*i/n] for j in range(16) for b in [tau*j/16]]
    return put(add('ring', v, [(i*16+j, ((i+1) % n)*16+j, ((i+1) % n)*16+(j+1) % 16, i*16+(j+1) % 16) for i in range(n) for j in range(16)], m), (x, y, z), rot, k)
def slab(p, h, m, z=0, bevel=.02, holes=(), seg=3):
    """A flat shape `p` (x, y), `h` thick, standing up from `z`. Its rim is eased."""
    loops = [list(p)] + [list(q) for q in holes]; flat = [Vector((x, y, 0)) for l in loops for x, y in l]; n = len(flat)
    tri = tessellate_polygon([[Vector((x, y, 0)) for x, y in l] for l in loops])
    v = [(q.x, q.y, z) for q in flat]+[(q.x, q.y, z+h) for q in flat]; f = []
    for t in tri:
        A, B, C = (flat[i] for i in t); up = (B-A).cross(C-A).z > 0; t = t if up else t[::-1]
        f += [tuple(i+n for i in t), tuple(t[::-1])]
    s = 0
    for l in loops:
        k = len(l); area = sum(l[i][0]*l[(i+1) % k][1]-l[(i+1) % k][0]*l[i][1] for i in range(k)); ccw = (area > 0) != (s > 0)
        for i in range(k):
            q, w = s+i, s+(i+1) % k; f.append((q, w, w+n, q+n) if ccw else (w, q, q+n, w+n))
        s += k
    o = add('slab', v, f, m, True)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = min(bevel, h*.49); b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = rad(50)
    e = o.modifiers.new('e', 'EDGE_SPLIT'); e.split_angle = rad(48); return o
def arc(cx, cy, r, a, b, n=16): return [(cx+r*cos(rad(a+(b-a)*i/n)), cy+r*sin(rad(a+(b-a)*i/n))) for i in range(n+1)]
def round_rect(x, y, w, h, r, n=8): return arc(x+w-r, y+h-r, r, 0, 90, n)+arc(x+r, y+h-r, r, 90, 180, n)+arc(x+r, y+r, r, 180, 270, n)+arc(x+w-r, y+r, r, 270, 360, n)
def shrink(p, d):
    """`p` drawn in by `d` all round."""
    q = [Vector(i) for i in p]; k = len(q); area = sum(q[i].x*q[(i+1) % k].y-q[(i+1) % k].x*q[i].y for i in range(k)); s = 1 if area > 0 else -1; o = []
    for i in range(k):
        a_, b_ = (q[i]-q[i-1]), (q[(i+1) % k]-q[i])
        if a_.length < 1e-9 or b_.length < 1e-9: a_ = b_ = (q[(i+2) % k]-q[i-2])
        n1, n2 = Vector((-a_.y, a_.x)).normalized(), Vector((-b_.y, b_.x)).normalized(); n = (n1+n2); l = max(n.length/2, .35); n = n.normalized() if n.length > 1e-6 else n1
        o.append(tuple(q[i]+n*(s*d/l)))
    # A point that ends up nearer the old edge than `d` has crossed over at a tight turn: it goes.
    def far(x, y): return min(((x-q[i].x-(t:=max(0, min(1, ((x-q[i].x)*(e:=q[(i+1) % k]-q[i]).x+(y-q[i].y)*e.y)/max(e.length_squared, 1e-9))))*e.x)**2+(y-q[i].y-t*e.y)**2) for i in range(k))
    kept = [v for v in o if far(*v) >= (d*.93)**2]; return kept if len(kept) > 5 else o
def gem(x, y, z, r, rot=(0, 0, 0), pearls=0, set_='gold', sides=10):
    """A brilliant in a rubbed-over setting, its table facing +z (then turned by `rot`)."""
    M = []; k = sides
    v = [(0, 0, -.1*r)]; lv = [(1, .10, 0), (.98, .22, 0), (.80, .42, .5), (.56, .56, 0)]
    for R, h, off in lv: v += [(R*r*cos(tau*(i+off)/k), R*r*sin(tau*(i+off)/k), h*r) for i in range(k)]
    f = []
    for L in range(3):
        for i in range(k):
            a0, a1, b0, b1 = 1+L*k+i, 1+L*k+(i+1) % k, 1+(L+1)*k+i, 1+(L+1)*k+(i+1) % k
            f += [(a0, a1, b0), (a1, b1, b0)] if lv[L+1][2] else ([(a0, a1, b1), (a0, b1, b0)] if not lv[L][2] else [(a0, a1, b1), (a0, b1, b0)])
    f.append(tuple(1+3*k+i for i in range(k)))
    M.append(add('gem', v, f, 'edg', False))
    M.append(lathe([(r*1.02, -.12*r), (r*1.24, -.10*r), (r*1.25, .16*r), (r*1.16, .30*r), (r*1.03, .31*r), (r*.97, .20*r), (r*.97, -.12*r)], set_, 56, True))
    for i in range(8): q = tau*(i+.5)/8; M.append(ball(cos(q)*r*1.03, sin(q)*r*1.03, .30*r, .10*r, set_, n=14))
    for i in range(pearls): q = tau*i/pearls; M.append(ball(cos(q)*r*1.42, sin(q)*r*1.42, .1*r, 1.5*pi*r/pearls*.92, 'pearl', n=20))
    for o in M: put(o, (x, y, z), rot)
    return M
def text(s, x, y, z, size, m, rot=(90, 0, 0), depth=.006, bold=False):
    c = D.curves.new('x', 'FONT'); c.body = s; c.size = size; c.extrude = depth; c.bevel_depth = depth*.4; c.align_x = 'CENTER'; c.align_y = 'CENTER'
    for q in ('/System/Library/Fonts/Supplemental/Didot.ttc', '/System/Library/Fonts/Supplemental/Baskerville.ttc'):
        if os.path.exists(q): c.font = D.fonts.load(q, check_existing=True); break
    o = D.objects.new('x', c); bpy.context.scene.collection.objects.link(o); c.materials.append(mat(m)); return put(o, (x, y, z), rot)
def scroll(x, y, z, k, m, flip=1, r=.05, turn=0):
    """A leafy C-scroll lying in the xy plane."""
    p = []
    for i in range(26):
        t = i/25; q = -1.2+t*7.4; R = .16+(1-t)*.62; p.append((flip*(cos(q)*R*k-.25*k), sin(q)*R*k, 0))
    return [put(tube(p, lambda t: r*k*(1.25-.6*t), m), (x, y, z), (0, 0, turn)), put(ball(p[-1][0], p[-1][1], 0, r*k*1.9, m, n=16), (x, y, z), (0, 0, turn))]
def flower(at, k, m='petal', rot=(0, 0, 0), eye='gold', n=5):
    M = []
    for i in range(n):
        o = ball(0, .52, .10, .42, m, (.9, 1.12, .30), (18, 0, 0), 18); put(o, (0, 0, 0), (0, 0, 360*i/n)); M.append(o)
    M.append(ball(0, 0, .15, .19, eye, (1, 1, .7), n=16))
    for i in range(6): M.append(ball(cos(tau*i/6)*.2, sin(tau*i/6)*.2, .22, .05, eye, n=8))
    for o in M: put(o, at, rot, k)
    return M

# ---- the shelf: z up, seen from the front and a little above; things stand on z = 0 --------------------------------------------------------
rng = random.Random(4)
def dial(x, y, z, R):
    """A clock's face towards you (-y)."""
    put(lathe([(R*.93, 0), (R*1.05, .0), (R*1.10, .05), (R*1.09, .12), (R*1.02, .15), (R*.95, .11), (R*.93, .06)], 'gold', 96, True), (x, y, z), (90, 0, 0))
    cyl(x, y-.02, z, R*.95, .06, 'enamel', (90, 0, 0))
    f = y-.055
    for i in range(60):
        q = tau*i/60; big = i % 5 == 0; l = .07 if big else .03
        put(box(0, 0, R*(.89-l/2), .018*R*(1.4 if big else .7), .006, l*R*1.1, 'ink', 0), (x, f, z), (0, math.degrees(q), 0))
    for i, n in enumerate(['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']):
        q = tau*i/12; put(text(n, 0, 0, 0, R*.20, 'ink', (90, 0, 0), .003), (x+sin(q)*R*.70, f, z+cos(q)*R*.70), (0, math.degrees(q) if 3 < i < 9 and False else math.degrees(q), 0))
    def hand(l, w, ang, m='blued'):
        p = [(-w*.25, -l*.12), (w*.25, -l*.12), (w*.22, l*.30), (w*.62, l*.52), (w*.30, l*.74), (0, l), (-w*.30, l*.74), (-w*.62, l*.52), (-w*.22, l*.30)]
        put(slab(p, .012, m, 0, .004), (x, f-.03, z), (90, 0, 0)) and None
        o = D.objects[-1]
        return o
    for l, w, ang, dy in ((R*.46, R*.13, 304, .02), (R*.76, R*.10, 54, .035)):
        p = [(-w*.25, -l*.14), (w*.25, -l*.14), (w*.20, l*.28), (w*.62, l*.50), (w*.26, l*.74), (0, l), (-w*.26, l*.74), (-w*.62, l*.50), (-w*.20, l*.28)]
        o = slab(p, .012, 'blued', 0, .004); put(o, (0, 0, 0), (90, 0, 0)); put(o, (x, f-dy, z), (0, ang, 0))
    ball(x, f-.05, z, R*.055, 'gold')
def tuft(cx, cy, cz, rx, ry, rz, n, k=1.0, lo=-.5):
    """A cushion of needles: thousands of little blades standing out of a flattened ball, paler where the light falls."""
    V = [[], [], []]; F = [[], [], []]
    for _ in range(n):
        u = rng.uniform(lo, 1); q = rng.uniform(0, tau); s = math.sqrt(max(0, 1-u*u)); d = Vector((s*cos(q), s*sin(q), u)); jig = rng.uniform(.80, 1.02)
        p = Vector((cx+rx*d.x*jig, cy+ry*d.y*jig, cz+rz*d.z*jig)); out = (d+Vector([rng.gauss(0, .45) for _ in range(3)])+Vector((0, 0, .35))).normalized(); side = out.cross(Vector([rng.gauss(0, 1) for _ in range(3)])).normalized()
        l, w = .125*k*rng.uniform(.7, 1.25), .019*k; g = 0 if u < .05 else 1 if u < .62 or rng.random() < .45 else 2; b = len(V[g])
        V[g] += [p-side*w, p+side*w, p+out*l*.6+side*w*.9, p+out*l, p+out*l*.6-side*w*.9]; F[g].append((b, b+1, b+2, b+3, b+4))
    for g in range(3):
        if V[g]: add('needles', V[g], F[g], f'leaf{g}', False)
    ball(cx, cy, cz, 1, 'leaf0', (rx*.86, ry*.86, rz*.8), n=24)

def bonsai(s):
    # An oval pot, glazed, on little feet.
    P = lathe([(.60, .09), (.80, .12), (.93, .30), (.985, .50), (1.0, .56), (1.075, .58), (1.085, .64), (1.05, .675), (.97, .675), (.94, .62), (.94, .60)], 'ed', 96, True); put(P, k=(1.12, .72, 1))
    cyl(0, 0, .12, .62, .06, 'dark')
    for x in (-.62, .62):
        for y in (-.34, .34): put(box(0, 0, .06, .30, .16, .13, 'ed', .03), (x, y, 0))
    put(lathe([(1.0, 0), (.95, .05), (.7, .11), (.3, .15), (0.001, .16)], 'moss', 64), (0, 0, .59), k=(1.06, .68, 1))
    for x, y, r in ((.55, -.34, .10), (.70, -.22, .07), (-.66, -.28, .08)): ball(x, y, .68, r, 'sand', (1.2, 1, .7))
    grown = s >= 2
    trunk = [(-.10, 0, .62), (-.22, -.02, .85), (.10, 0, 1.10), (.32, .02, 1.36), (.10, 0, 1.66), (-.16, 0, 1.92), (.02, 0, 2.18)] if grown or s == 1 else [(-.05, 0, .62), (-.10, 0, .95), (.06, 0, 1.25), (.0, 0, 1.6)]
    tube(trunk, (lambda t: .20*(1-t)**.8+.045) if grown or s == 1 else (lambda t: .10*(1-t)+.03), 'bark', n=24)
    for q in range(6): tube([(-.10+cos(q*1.05)*.10, sin(q*1.05)*.10, .82), (-.10+cos(q*1.05)*.30, sin(q*1.05)*.22, .69), (-.10+cos(q*1.05)*.46, sin(q*1.05)*.32, .62)], lambda t: .07*(1-t)+.02, 'bark')
    limbs = [((.22, 0, 1.24), (.62, -.04, 1.34), (1.00, -.02, 1.48)), ((.12, 0, 1.62), (-.36, -.03, 1.60), (-.86, 0, 1.74)), ((-.10, 0, 1.90), (.22, .05, 2.04), (.62, .02, 2.10))]
    if s >= 1:
        for l in limbs: tube(l, lambda t: .075*(1-t)+.028, 'bark')
        # Copper wire, wound to bend them.
        if s < 3:
            for l in limbs[:2]:
                pts = []; A, B, C = map(Vector, l)
                for i in range(90):
                    t = .06+.9*i/89; p = A*(1-t)**2+B*2*t*(1-t)+C*t*t; r = .075*(1-t)+.05; w = t*tau*9; pts.append((p.x+(.1*r)*cos(w), p.y+r*cos(w), p.z+r*sin(w)))
                tube(pts, .013, 'copper', n=9)
    if s < 1: tuft(0, 0, 1.72, .36, .30, .26, 900, .9); tuft(-.2, 0, 1.36, .22, .18, .12, 420, .8); tuft(.25, -.02, 1.46, .2, .17, .12, 380, .8)
    elif s == 1:
        for x, y, z, r in ((1.02, 0, 1.55, .27), (-.90, 0, 1.80, .27), (.66, 0, 2.17, .23), (.0, 0, 2.30, .30), (.45, -.06, 1.46, .14)): tuft(x, y, z, r, r*.85, r*.55, int(2600*r), .85)
    else:
        for x, y, z, a_, h in ((1.02, -.02, 1.58, .47, .20), (-.92, 0, 1.84, .55, .23), (.66, .03, 2.20, .42, .19), (-.02, 0, 2.44, .60, .30), (-.42, .08, 2.18, .34, .16)): tuft(x, y, z, a_, a_*.72, h, int(5200*a_), 1)
    if s >= 3:
        r2 = random.Random(8)
        for x, y, z, a_, h in ((1.02, -.02, 1.58, .47, .20), (-.92, 0, 1.84, .55, .23), (.66, .03, 2.20, .42, .19), (-.02, 0, 2.44, .60, .30)):
            for _ in range(int(15*a_)):
                q = r2.uniform(pi*1.08, pi*1.92); u = r2.uniform(.05, .85); c = math.sqrt(1-u*u); flower((x+a_*cos(q)*c*1.03, y+a_*.72*sin(q)*c*1.03-.05, z+h*u*1.06), r2.uniform(.062, .085), rot=(68-u*50, 0, r2.uniform(-25, 25)))
        for x, y in ((.30, -.58), (-.38, -.60), (.02, -.66)): flower((x, y, .70), .06, rot=(20, 0, x*80))
    if s >= 4:
        # A songbird on the low branch.
        B = [ball(0, 0, 0, .155, 'bird', (1.28, .92, .95), (0, -24, 0)), ball(-.045, -.035, -.035, .135, 'breast', (1.05, .85, .92), (0, -24, 0)), ball(-.165, 0, .13, .105, 'bird'), ball(-.185, -.03, .10, .085, 'breast'),
             put(lathe([(.030, 0), (.001, .10)], 'gold', 16), (-.255, -.012, .125), (0, -95, 0)), ball(-.205, -.088, .155, .018, 'ink')]
        o = slab([(0, -.045), (.30, -.05), (.34, .0), (.30, .05), (0, .045)], .02, 'bird'); B.append(put(o, (.14, 0, -.06), (0, 28, 0)))
        o = ball(.05, -.13, .0, .12, 'bird', (1.35, .28, .62), (0, 24, 0)); B.append(o)
        for x in (-.02, .04): B.append(tube([(x, -.02, -.13), (x-.01, -.03, -.21)], .008, 'gold'))
        for o in B: put(o, (1.05, -.18, 2.06), k=1.08)
BONSAI = (3.3, .0)

def lantern(s):
    cyl(0, 0, .07, .78, .14, 'wood', bevel=.045)
    if s >= 1:
        lathe([(.55, .13), (.72, .14), (.76, .19), (.72, .235), (.62, .25), (.60, .29), (.70, .33), (.93, .38), (.98, .43), (.96, .47), (.90, .455), (.62, .42), (.36, .41), (.36, .52), (.33, .52), (.33, .40), (.05, .40)], 'gold', 96, True)
        tube([(-.90, 0, .43), (-1.12, 0, .40), (-1.26, 0, .55), (-1.18, 0, .76), (-1.00, 0, .74), (-.97, 0, .62)], .042, 'gold', n=18)
    z0 = .42 if s else .14
    top = z0+.86; w = [(.30, z0), (.30, top-.05), (.285, top), (.24, top-.02), (.16, top-.055), (.05, top-.06), (.001, top-.06)]; lathe(w, 'wax', 64)
    for q, l in ((3.7, .34), (4.6, .22), (5.4, .46)): tube([(cos(q)*.26, sin(q)*.26, top-.01), (cos(q)*.308, sin(q)*.308, top-.06), (cos(q)*.312, sin(q)*.312, top-l)], lambda t: .026+.022*(t > .8), 'wax')
    tube([(0, 0, top-.07), (.008, 0, top+.03), (.0, 0, top+.09)], .012, 'dark')
    # The flame, and the light it gives.
    f = [(.001, 0), (.055, .03), (.088, .10), (.083, .18), (.050, .29), (.022, .38), (.001, .47)]
    put(lathe(f, 'flame', 32), (0, 0, top+.03)); put(lathe([(r*.55, h*.62) for r, h in f], 'core', 32), (0, -.055, top+.05))
    l = D.lights.new('f', 'POINT'); l.energy = 14; l.color = (1, .62, .28); l.shadow_soft_size = .08; o = D.objects.new('f', l); o.location = (0, -.13, top+.25); bpy.context.scene.collection.objects.link(o)
    if s >= 2:
        H = 1.92; n = 6
        for i in range(n):
            q = tau*(i+.5)/n; a0, a1 = Vector((cos(q)*.80, sin(q)*.80, .44)), Vector((cos(q)*.66, sin(q)*.66, H)); tube([a0, a1], .030, 'gold', smooth=False, n=15)
            q2 = tau*(i+1.5)/n; b0, b1 = Vector((cos(q2)*.79, sin(q2)*.79, .46)), Vector((cos(q2)*.65, sin(q2)*.65, H-.02)); add('pane', [a0*.99, b0, b1, a1*.99], [(0, 1, 2, 3)], 'glass', False)
        for z, R, r in ((.46, .84, .036), (H, .70, .042)):
            pts = [(cos(tau*(i+.5)/n)*R, sin(tau*(i+.5)/n)*R, z) for i in range(n)]; tube(pts+[pts[0]], r, 'gold', smooth=False)
        if s < 3: tube([(-.6, 0, H), (-.5, 0, H+.5), (0, 0, H+.72), (.5, 0, H+.5), (.6, 0, H)], .028, 'gold')
    if s >= 3:
        lathe([(.88, 1.90), (.92, 1.93), (.90, 1.97), (.80, 2.00)], 'gold', 96)
        lathe([(.86, 1.975), (.74, 2.02), (.58, 2.11), (.44, 2.24), (.33, 2.40), (.26, 2.52)], 'ed', 96, True)
        for i in range(12): q = tau*i/12; tube([(cos(q)*(r+.006), sin(q)*(r+.006), h) for r, h in ((.86, 1.98), (.74, 2.025), (.58, 2.115), (.44, 2.245), (.33, 2.405), (.26, 2.52))], .010, 'gold')
        for i in range(12):
            # Pierced: little stars of light between its ribs.
            q = tau*(i+.5)/12; p = [(cos(rad(90+36*j))*(.070 if j % 2 == 0 else .030), sin(rad(90+36*j))*(.070 if j % 2 == 0 else .030)) for j in range(10)]
            o = slab(p, .008, 'core', 0, 0); put(o, (0, 0, 0), (58, 0, 0)); put(o, (0, -.665, 2.085), (0, 0, 0)); put(o, rot=(0, 0, math.degrees(q)+90))
        lathe([(.27, 2.50), (.32, 2.53), (.31, 2.58), (.22, 2.60), (.19, 2.66), (.10, 2.70), (.05, 2.78), (.001, 2.80)], 'gold', 64)
        ring(0, 0, 2.94, .165, .030, 'gold')
        for i in range(24): q = tau*i/24; ball(cos(q)*.90, sin(q)*.90, 1.875, .032, 'gold', n=16)

def clock(s):
    R = .80
    if s >= 1:
        zc = 2.0
        p = [(.96, .28)]+arc(0, zc, .96, 0, 180, 40)+[(-.96, .28)]
        o = slab(p, .84, 'wood', 0, .045, holes=[] if s < 2 else [[(x, z) for x, z in [(-.46, .40), (-.46, .72)]+arc(0, .72, .46, 180, 0, 20)+[(.46, .40)]]]); put(o, (0, .42, 0), (90, 0, 0))
        box(0, 0, .245, 2.24, 1.02, .09, 'woodx', .03); box(0, 0, .185, 2.32, 1.08, .035, 'gold', .012); box(0, 0, .085, 2.48, 1.18, .17, 'woodx', .04)
        for x in (-1.0, 1.0): ball(x, -.60, .085, .045, 'gold')
        ins = [(.89, .33)]+arc(0, zc, .89, 0, 180, 40)+[(-.89, .33)]; tube([(x, -.425, z) for x, z in ins]+[(.89, -.425, .33)], .011, 'gold', smooth=False)
    else:
        zc = .98; put(lathe([(.66, -.24), (.80, -.22), (.86, -.10), (.86, .16), (.82, .22)], 'wood', 96), (0, 0, zc), (90, 0, 0))
        for x in (-.46, .46): tube([(x, 0, .42), (x*1.28, 0, .06)], .055, 'gold', smooth=False)
        for x in (-.46, .46): ball(x*1.3, 0, .06, .075, 'gold')
    front = -.43 if s else -.23
    dial(0, front, zc, R if s else .78)
    if s >= 2:
        box(0, -.16, .80, .98, .03, 1.1, 'ed', .0)
        w = [(-.46, .40), (-.46, .72)]+arc(0, .72, .46, 180, 0, 24)+[(.46, .40)]; tube([(x, -.43, z) for x, z in w]+[(-.46, -.43, .40)], .026, 'gold', smooth=False)
        tube([(0, -.27, 1.25), (.02, -.27, .72)], .016, 'gold', smooth=False); cyl(.02, -.27, .68, .185, .06, 'gold', (90, 0, 0)); ring(.02, -.305, .68, .15, .012, 'oldgold'); gem(.02, -.30, .68, .085, (90, 0, 0))
        add('g', [(-.44, -.425, .42), (.44, -.425, .42), (.44, -.425, 1.0), (-.44, -.425, 1.0)], [(0, 1, 2, 3)], 'glass', False)
    elif s == 1: gem(0, -.43, .74, .15, (90, 0, 0), 14); [put(q, (0, -.43, .74), (90, 0, 0)) for k in (1, -1) for q in scroll(k*.42, 0, 0, .28, 'gold', k)]
    if s >= 3:
        y = front-.06; z = zc-.33; cyl(0, y, z, .165, .02, 'night', (90, 0, 0)); ring(0, y-.01, z, .17, .020, 'gold')
        m = arc(0, 0, .095, 60, 300, 24)+arc(.055, 0, .083, 270, 90, 24); put(slab(m, .02, 'gold', 0, .005), (.0, y-.012, z), (90, 0, 18))
        for x, h, r in ((.07, .07, .010), (.10, -.01, .007), (.05, -.05, .008)): ball(x, y-.015, z+h, r, 'pearl', n=12)
    if s >= 4:
        for k in (-1, 1):
            B = [lathe([(.42, 0), (.43, .02), (.41, .05), (.385, .14), (.33, .24), (.23, .32), (.10, .36), (.001, .37)], 'gold', 80), ball(0, 0, .40, .055, 'gold'), cyl(0, 0, -.10, .035, .24, 'oldgold')]
            for o in B: put(o, (k*.62, 0, 2.93), (0, k*32, 0))
        tube([(-.34, 0, 3.14), (-.30, 0, 3.40), (0, 0, 3.52), (.30, 0, 3.40), (.34, 0, 3.14)], .035, 'gold', n=18); tube([(0, -.02, 2.94), (0, -.02, 3.20)], .022, 'gold', smooth=False); ball(0, -.02, 3.22, .075, 'gold')

def aquarium(s):
    lathe([(.60, .0), (.86, .0), (.90, .05), (.86, .13), (.72, .17)], 'ed', 96); lathe([(.70, .165), (.76, .185), (.70, .21)], 'gold', 96)
    # The bowl: thin glass, a thick lip, water almost to its neck.
    b = [(.55, .20), (.80, .30), (1.08, .60), (1.20, 1.00), (1.14, 1.42), (.94, 1.74), (.80, 1.86)]
    fine = []
    for i in range(len(b)-1):
        p0, p1, p2, p3 = (Vector(b[max(0, min(len(b)-1, i+k))]) for k in (-1, 0, 1, 2))
        for j in range(8): t = j/8; fine.append(tuple(.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t**3)))
    fine.append(b[-1])
    lathe(fine, 'glass', 128, True); ring(0, 0, 1.88, .82, .045, 'steel', (0, 0, 0)); MATS['steel']
    inner = [(r*.975, z+.01) for r, z in fine if z < 1.62]; r1 = inner[-1][0]
    lathe(inner, 'water', 96, True); lathe([(r1*.02, 1.63), (r1, 1.63)], 'water', 96, True)
    put(lathe([(.001, .0), (.80, .02), (.93, .12), (.86, .20), (.5, .25), (.001, .28)], 'sand', 64), (0, 0, .28))
    r2 = random.Random(5)
    for _ in range(34): q, R = r2.uniform(0, tau), r2.uniform(.2, .85); ball(cos(q)*R, sin(q)*R, .52+.02*r2.random(), r2.uniform(.03, .065), r2.choice(['edm', 'ivory', 'sand']), (1.2, 1, .7), n=14)
    def fish(x, y, z, k, way=1, m='fish', tilt=0):
        o = [ball(0, 0, 0, .20, m, (1.55, .62, 1), n=32), ball(-.10, 0, .02, .155, 'fish2' if m == 'fish' else m, (1.2, .70, .8), n=24)]
        for a0 in (24, -24): o.append(put(ball(.17, 0, 0, .17, m, (1.15, .10, .52), n=20), (.24, 0, 0), (0, a0, 0)))
        o += [put(ball(0, 0, .0, .15, m, (1.1, .10, .72), n=20), (.0, 0, .19), (0, 22, 0)), put(ball(0, 0, 0, .09, m, (1, .15, .62), n=16), (-.03, -.13, -.07), (40, 30, 0))]
        for side in (-1, 1): o += [ball(-.215, side*.082, .05, .034, 'enamel', n=16), ball(-.228, side*.100, .052, .020, 'ink', n=12)]
        for q in o: put(q, (x, y, z), (0, tilt, 0 if way > 0 else 180), k)
    fish(-.12, -.30, 1.12, 1.35 if s < 2 else 1.18, 1, tilt=-6)
    if s >= 1:
        for x, y, h in ((-.70, .10, .85), (-.52, .30, 1.0), (.62, .22, .98), (.80, .0, .66), (.44, .38, .8)):
            for j in range(4):
                p = [(x+(j-1.5)*.05+sin(i*.9+j+x*5)*.055*i/4, y, .50+h*i/7*(1-.10*j)) for i in range(8)]; tube(p, lambda t: .030*(1-t)+.008, f'leaf{1+j % 2}')
                for i in range(1, 7):
                    for sd in (-1, 1): ball(p[i][0]+sd*.06, p[i][1], p[i][2], .062*(1-i*.08), f'leaf{1+(i+j) % 2}', (1.15, .25, .45), (0, -sd*32, 0), 10)
    if s >= 2:
        for x, y, z, k, w in ((.50, -.42, 1.34, .46, 1), (.70, -.22, 1.18, .40, 1), (.42, -.30, 1.08, .38, 1), (-.58, -.38, .84, .44, -1), (-.32, -.52, .72, .36, -1)): fish(x, y, z, k, w, 'fish2')
    if s >= 3:
        def branch(p, d, l, r, n):
            q = p+d*l; tube([p, (p+q)/2+Vector((r2.uniform(-.02, .02), 0, 0)), q], lambda t: r*(1-.25*t), 'coral'); ball(*q, r*.85, 'coral', n=12)
            if n:
                for sg in (-1, 1): branch(q, (d+Vector((sg*r2.uniform(.45, .85), r2.uniform(-.3, .3), .15))).normalized(), l*.72, r*.74, n-1)
        branch(Vector((.36, -.42, .50)), Vector((.05, 0, 1)), .17, .042, 4); branch(Vector((-.52, -.40, .48)), Vector((-.1, 0, 1)), .13, .036, 3)
        ball(.02, -.62, .55, .12, 'edm', (1.2, 1, .7))
    if s >= 4:
        put(lathe([(.17, .0), (.20, .03), (.195, .09), (.15, .17), (.08, .215), (.001, .23)], 'jelly', 40), (-.52, -.34, 1.26))
        for i in range(8): q = tau*i/8; tube([(-.52+cos(q)*.13, -.34+sin(q)*.13, 1.27), (-.52+cos(q)*.10+.03, -.34+sin(q)*.1, 1.12), (-.52+cos(q)*.14-.02, -.34+sin(q)*.1, .98), (-.52+cos(q)*.10, -.34+sin(q)*.1, .86)], lambda t: .010*(1-.6*t), 'jelly')
    for x, z, r in ((-.25, 1.45, .030), (-.18, 1.53, .020), (.20, .95, .022), (.24, 1.06, .016)): ball(x, -.55, z, r, 'glass', n=16)

LAND = [
 # lon, lat: the Americas, Greenland, Eurasia, Africa, Arabia with it, Australia, the larger islands. Simple but true.
 [(-168,66),(-156,71),(-141,70),(-128,70),(-115,68),(-108,68),(-95,69),(-94,62),(-93,59),(-85,55),(-80,52),(-79,55),(-77,60),(-72,62),(-66,58),(-61,56),(-56,52),(-60,50),(-66,50),(-65,48),(-61,46),(-66,44),(-70,43),(-70,41),(-74,40),(-76,36),(-80,32),(-81,28),(-80,25),(-82,27),(-84,30),(-90,29),(-94,29),(-97,26),(-97,21),(-94,18),(-91,19),(-90,21),(-87,21),(-88,16),(-84,15),(-83,10),(-80,9),(-77,8),(-79,7),(-83,8),(-86,11),(-92,14),(-97,16),(-105,20),(-109,25),(-113,30),(-115,31),(-110,24),(-114,28),(-117,33),(-121,36),(-124,41),(-124,47),(-128,51),(-134,57),(-140,60),(-150,60),(-158,57),(-163,55),(-157,59),(-164,63)],
 [(-77,8),(-72,12),(-63,11),(-57,6),(-51,4),(-50,0),(-44,-2),(-37,-4),(-35,-8),(-39,-14),(-40,-20),(-45,-23),(-48,-27),(-53,-33),(-57,-36),(-62,-39),(-65,-43),(-67,-48),(-69,-52),(-74,-52),(-75,-46),(-73,-39),(-71,-30),(-70,-20),(-76,-14),(-80,-6),(-80,-1),(-78,3)],
 [(-55,60),(-44,60),(-40,65),(-24,69),(-20,74),(-18,80),(-32,83),(-58,82),(-70,77),(-55,71),(-53,66)],
 [(-9,37),(-9,43),(-2,44),(-1,47),(-4,48),(2,51),(8,54),(9,57),(11,55),(14,54),(20,55),(24,59),(29,60),(22,60),(22,63),(25,66),(21,65),(17,61),(18,59),(14,56),(11,59),(6,58),(5,62),(12,66),(20,70),(28,71),(40,67),(44,67),(54,69),(68,69),(73,72),(82,73),(100,77),(113,74),(130,72),(150,71),(170,70),(179,68),(178,64),(163,60),(162,56),(156,51),(156,57),(163,62),(150,59),(136,55),(141,52),(135,44),(130,42),(129,36),(126,35),(125,40),(119,39),(122,37),(120,34),(122,31),(120,26),(114,22),(108,21),(109,13),(105,9),(100,13),(103,2),(99,7),(98,16),(94,17),(90,22),(86,20),(80,15),(80,11),(77,8),(73,17),(72,21),(67,24),(62,25),(57,26),(51,28),(48,30),(52,24),(56,26),(59,23),(55,17),(44,12),(39,20),(35,28),(35,32),(36,36),(28,37),(27,40),(33,42),(41,41),(37,45),(33,46),(28,43),(26,40),(23,37),(20,40),(13,45),(18,40),(16,38),(12,42),(9,44),(3,43),(0,39),(-5,36)],
 [(-6,36),(10,37),(11,33),(20,31),(32,31),(35,27),(37,21),(43,12),(51,12),(47,4),(40,-3),(40,-11),(35,-20),(35,-25),(31,-30),(26,-34),(19,-34),(15,-27),(12,-17),(13,-8),(9,-1),(9,4),(4,6),(-8,4),(-13,8),(-17,14),(-17,21),(-13,28),(-9,32)],
 [(114,-22),(114,-34),(123,-34),(131,-31),(138,-35),(146,-39),(150,-37),(153,-28),(146,-19),(142,-11),(140,-17),(136,-12),(130,-12),(122,-18)],
 [(44,-25),(47,-25),(50,-15),(49,-12),(44,-17)],[(-5,50),(1,51),(0,54),(-2,57),(-5,58),(-5,55),(-3,54),(-5,52)],[(-10,52),(-6,52),(-6,55),(-9,54)],[(-24,65),(-14,65),(-18,63),(-22,64)],[(131,33),(140,35),(142,40),(145,43),(141,45),(139,38),(133,35)],[(95,5),(106,-6),(114,-8),(104,-1)],[(109,1),(117,7),(118,1),(114,-4)],[(131,-1),(141,-3),(150,-10),(141,-9)],[(-85,22),(-75,20),(-80,23)],[(-74,18),(-68,18),(-72,20)]]
def earth():
    W, H = 1440, 720; x = np.arange(W)/W*360-180; y = 90-np.arange(H)/H*180; X, Y = np.meshgrid(x, y); K = np.zeros((H, W), bool)
    for p in LAND:
        n = len(p); inside = np.zeros_like(K)
        for i in range(n):
            (x0, y0), (x1, y1) = p[i], p[i-1]; c = ((y0 > Y) != (y1 > Y)) & (X < (x1-x0)*(Y-y0)/((y1-y0) or 1e-9)+x0); inside ^= c
        K |= inside
    K |= Y < -72
    k = K.astype('f4')
    for _ in range(2): k = (k+np.roll(k, 1, 0)+np.roll(k, -1, 0)+np.roll(k, 1, 1)+np.roll(k, -1, 1))/5
    return k
def globe(s):
    global WORLD
    cz = 1.62; R = .98; n = 360; m = 180; k = WORLD if 'WORLD' in globals() else earth(); WORLD = k
    V = []; F = [[], []]
    for j in range(m+1):
        la = pi/2-pi*j/m
        for i in range(n):
            lo = tau*i/n-pi; h = k[min(719, int(j/m*719)), int(i/n*1440) % 1440]; r = R*(1+.022*h); V.append((r*cos(la)*cos(lo), r*cos(la)*sin(lo), r*sin(la)))
    for j in range(m):
        for i in range(n):
            l = k[min(719, int((j+.5)/m*719)), int((i+.5)/n*1440) % 1440] > .5; F[int(l)].append((j*n+i, (j+1)*n+i, (j+1)*n+(i+1) % n, j*n+(i+1) % n))
    parts = [add('sea', V, F[0], 'ed'), add('land', V, F[1], 'gold' if s >= 3 else 'ivory')]
    if s >= 1:
        for q in range(0, 180, 30): parts.append(ring(0, 0, 0, R*1.003, .0045, 'gold', (90, 0, q)))
        for la in (-60, -30, 0, 30, 60): parts.append(ring(0, 0, R*1.003*sin(rad(la)), R*1.003*cos(rad(la)), .0045 if la else .008, 'gold', (0, 0, 0)))
    for o in parts: put(o, (0, 0, 0), (0, 0, -90+22)); put(o, (0, 0, cz), (0, 20, 0))
    lathe([(.60, 0), (.80, 0), (.83, .05), (.80, .11), (.60, .15), (.40, .19)], 'wood', 96); lathe([(.36, .18), (.40, .20), (.36, .23), (.16, .27), (.10, .34), (.13, .40), (.08, .46), (.07, .56)], 'gold', 64)
    tilt = 20
    if s >= 2:
        # The meridian: a brass half ring, graduated, holding the poles.
        pr = [(1.07, -.045), (1.15, -.045), (1.15, .045), (1.07, .045)]; N = 80; v = []; f = []
        for i in range(N+1):
            q = rad(-90+180*i/N); v += [(r*cos(q), y, r*sin(q)) for r, y in pr]
        for i in range(N): f += [(i*4+j, i*4+(j+1) % 4, i*4+4+(j+1) % 4, i*4+4+j) for j in range(4)]
        put(add('mer', v, f+[(0, 1, 2, 3)], 'gold', True, .008), (0, 0, cz), (0, tilt, 0))
        for i in range(1, 36): q = rad(-90+5*i); put(box(1.11, -.047, 0, .06 if i % 3 == 0 else .03, .004, .006, 'ink', 0), (0, 0, cz), (0, -math.degrees(q)+tilt, 0))
        for k_ in (1, -1): put(cyl(0, 0, k_*1.08, .035, .20, 'gold'), (0, 0, cz), (0, tilt, 0)); put(ball(0, 0, k_*1.20, .062, 'gold'), (0, 0, cz), (0, tilt, 0))
    else:
        for k_ in (1, -1): put(ball(0, 0, k_*1.0, .05, 'gold'), (0, 0, cz), (0, tilt, 0))
    if s >= 3:
        for rr, w, t in ((1.36, .022, (74, 14, 0)), (1.50, .016, (98, -12, 0)))[:1 if s == 3 else 2]: ring(0, 0, cz, rr, w, 'gold', (90-t[0]+0, t[1], 0))
    if s >= 4: ball(1.32, -.42, cz-.24, .125, 'enamel'); ring(1.32, -.42, cz-.24, .125, .012, 'gold', (70, 10, 0))
def musicbox(s):
    W, Dp, H = 2.5, 1.35, .86
    def ornament(k, y, z, rot):
        for f in (1, -1):
            for o in scroll(f*k*1.05, 0, 0, k*.55, 'gold', f, .06): put(o, (0, y, z), rot)
            for o in scroll(f*k*1.9, 0, 0, k*.38, 'gold', -f, .07): put(o, (0, y, z), rot)
    for x in (-1, 1):
        for y in (-1, 1): ball(x*W*.44, y*Dp*.40, .07, .10, 'gold', (1.1, 1.1, .75))
    z0 = .12
    if s < 2: box(0, 0, z0+H/2, W, Dp, H, 'woodx', .05); box(0, 0, z0+H+.02, W*1.015, Dp*1.03, .035, 'gold', .012); box(0, 0, z0+H+.14, W*1.01, Dp*1.02, .22, 'woodx', .09)
    else:
        for x, y, w, d in ((0, -Dp/2+.05, W, .10), (0, Dp/2-.05, W, .10), (-W/2+.05, 0, .10, Dp), (W/2-.05, 0, .10, Dp)): box(x, y, z0+H/2, w, d, H, 'woodx', .03)
        box(0, 0, z0+H-.10, W-.16, Dp-.16, .05, 'edv', .02)
        tube([(x, y, z0+H+.004) for x, y in round_rect(-W/2+.05, -Dp/2+.05, W-.1, Dp-.1, .06)]+[(W/2-.05, Dp/2-.11, z0+H+.004)], .016, 'gold', smooth=False)
    y = -Dp/2-.004
    fr = round_rect(-W/2+.13, z0+.11, W-.26, H-.22, .08); tube([(x, y, z) for x, z in fr+fr[:1]], .013, 'gold', smooth=False)
    put(slab(round_rect(-W/2+.17, z0+.15, W-.34, H-.30, .06), .012, 'edl', 0, .004), (0, y+.004, 0), (90, 0, 0)) if s >= 1 else None
    if s >= 1: ornament(.42, y-.018, z0+H/2, (90, 0, 0)); gem(0, y-.01, z0+H/2, .135, (90, 0, 0), 12)
    else: put(lathe([(.13, 0), (.13, .02), (.10, .035)], 'gold', 40), (0, y, z0+H/2), (90, 0, 0)); cyl(0, y-.036, z0+H/2+.02, .025, .01, 'ink', (90, 0, 0)); box(0, y-.036, z0+H/2-.03, .022, .01, .07, 'ink', 0)
    if s >= 2:
        # The lid stands open behind, lined and with a looking glass in it.
        L = []; hz = 1.34; g = slab(round_rect(-W/2, 0, W, hz, .10), .13, 'woodx', 0, .035, holes=[round_rect(-W/2+.15, .14, W-.30, hz-.28, .06)]); L.append(g)
        L.append(slab(round_rect(-W/2+.12, .11, W-.24, hz-.22, .06), .02, 'mirror', .03, 0)); q = round_rect(-W/2+.15, .14, W-.30, hz-.28, .06); L.append(tube([(x, z, .13) for x, z in q+q[:1]], .018, 'gold', smooth=False))
        for o in L: put(o, (0, Dp/2+.06, z0+H+.02), (76, 0, 0))
        for x in (-.8, .8): cyl(x, Dp/2-.02, z0+H+.02, .035, .30, 'gold', (0, 90, 0))
        lathe_ = lathe([(.30, 0), (.34, .01), (.33, .05), (.25, .07), (.10, .09), (.05, .11)], 'gold', 64); put(lathe_, (0, -.05, z0+H-.07))
        for x in (-.72, .72): flower((x, -.10, z0+H-.03), .15, 'rose' if x < 0 else 'petal', (12, 0, 20*x))
    if s == 3:
        p = [(cos(rad(90+36*i))*(.30 if i % 2 == 0 else .13), sin(rad(90+36*i))*(.30 if i % 2 == 0 else .13)) for i in range(10)]
        V = [(x, 0, z) for x, z in p]+[(0, -.09, 0), (0, .09, 0)]; F = [((i+1) % 10, i, 10) for i in range(10)]+[(i, (i+1) % 10, 11) for i in range(10)]; put(add('star', V, F, 'gold', False), (0, -.05, z0+H+.52), (0, 0, 14)); tube([(0, -.05, z0+H), (0, -.05, z0+H+.32)], .018, 'gold', smooth=False)
    if s >= 4:
        # She stands on the points of one foot, her arms round over her head.
        X = []; b = 0
        X += [tube([(0, 0, .04), (.0, 0, .14), (.008, 0, .33), (0, 0, .52)], lambda t: .020+.020*t, 'skin'), tube([(0, 0, .50), (.13, -.02, .42), (.17, -.02, .34), (.02, -.03, .30)], lambda t: .038-.018*t, 'skin'), ball(0, 0, .055, .021, 'rose', (1, 1, 2.4))]
        for R, z, r in ((.36, .50, .035), (.32, .535, .05), (.26, .56, .06)):
            n = 96; v = [(0, 0, z+r*.9)]+[((R+.012*cos(i*tau/n*16))*cos(tau*i/n), (R+.012*cos(i*tau/n*16))*sin(tau*i/n), z+.022*sin(i*tau/n*16)) for i in range(n)]; f = [(0, 1+i, 1+(i+1) % n) for i in range(n)]; X.append(add('tutu', v, f, 'petal' if R != .32 else 'rose'))
        X += [put(lathe([(.055, 0), (.075, .06), (.078, .13), (.082, .19), (.06, .22)], 'rose', 40), (0, 0, .55), k=(1, .75, 1)), ball(0, 0, .775, .055, 'skin', (1.25, .75, .6)), tube([(0, 0, .78), (0, 0, .85)], .022, 'skin'), ball(0, 0, .905, .070, 'skin', (.88, .92, 1.08)), ball(0, .012, .925, .074, 'dark', (.92, .92, .95)), ball(0, .02, 1.005, .035, 'dark'), ball(0, -.018, .900, .064, 'skin', (.86, .92, 1.0))]
        for f in (1, -1): X.append(tube([(f*.065, 0, .775), (f*.21, -.03, .86), (f*.225, -.03, 1.02), (f*.10, -.03, 1.15), (f*.02, -.03, 1.17)], lambda t: .021-.008*t, 'skin'))
        for o in X: put(o, (0, -.05, z0+H-.02), k=1.06)

SHELF = {0: (bonsai, 3.2), 1: (lantern, 3.3), 2: (clock, 3.9), 3: (aquarium, 2.75), 4: (globe, 3.35), 5: (musicbox, 3.1)}

# ---- the diary: a cover 136 × 188 lying face up at z = 0 (x right, y down as in the app, so -y here) ---------------------------------------
CW, CH, CR = 136, 188, 13.6
def cover_plane():
    o = slab([(x, -y) for x, y in round_rect(0, 0, CW, CH, CR)], 3.4, 'dark', -3.4, 1.2); o.is_shadow_catcher = True; return o
def flat(p): return [(x, -y) for x, y in p]
def bookmark(s):
    # A silk ribbon out of the head of the pages, over the front, hanging past the foot.
    x0, w, n = 30.6, 8, 90; V = []; F = []; m = 8
    path = [(1.5, -9), (-1.2, -6), (-2.2, -2), (-1.2, .9), (3, 1.2), (30, .8), (60, 1.7), (95, .8), (140, 1.6), (180, .9), (189, .2), (195, -3), (203, -5), (214, -5.5)]
    def at(t):
        q = t*(len(path)-1); i = min(int(q), len(path)-2); p = [path[max(0, min(len(path)-1, i+k))] for k in (-1, 0, 1, 2)]; u = q-i
        return [.5*(2*p[1][c]+(-p[0][c]+p[2][c])*u+(2*p[0][c]-5*p[1][c]+4*p[2][c]-p[3][c])*u*u+(-p[0][c]+3*p[1][c]-3*p[2][c]+p[3][c])*u**3) for c in (0, 1)]
    def mid(y): return x0+.7*sin(y/38)
    for i in range(n+1):
        y, z = at(i/n)
        for j in range(m+1): u = j/m*2-1; V.append((mid(y)+u*w/2, -y+(1.8*abs(u) if i == n and s < 3 else 0), z+.35*(1-u*u)))
    F = [(i*(m+1)+j, (i+1)*(m+1)+j, (i+1)*(m+1)+j+1, i*(m+1)+j+1) for i in range(n) for j in range(m)]
    o = add('ribbon', V, F, 'edm'); o.modifiers.new('s', 'SOLIDIFY').thickness = .35
    def on(y): # height of the ribbon at y
        k = min(range(200), key=lambda q: abs(at(q/199)[0]-y)); return at(k/199)[1]+.4
    if s >= 1:
        for side in (-1, 1):
            y = 1.5
            while y < 210: x = mid(y)+side*(w/2-1.1); put(ball(0, 0, 0, .34, 'gold', (1, 3, .8), n=10), (x, -y, on(y)+.02)); y += 3.2
    if s >= 2:
        tube([(mid(y)+1.1*sin(y/6), -y, on(y)+.12) for y in range(8, 182, 3)], .28, 'gold')
        for i, y in enumerate(range(12, 180, 9)):
            f = 1 if i % 2 else -1; p = [(0, 0), (.9, 1.5), (.75, 3.2), (0, 4.6), (-.75, 3.2), (-.9, 1.5)]; put(slab(p, .3, 'gold', 0, .1), (mid(y)+.6*f, -y, on(y)+.12), (0, 0, -f*52)); ball(mid(y)-f*2.4, -y-3.5, on(y)+.3, .5, 'pearl', n=12)
    if s >= 3:
        ye, ze = 214, -5.5; x = mid(ye); put(lathe([(2.2, 0), (3.0, .8), (2.4, 2.4), (3.2, 4), (2.0, 5.2)], 'gold', 40), (x, -ye-1+4, ze), (90, 0, 0)); r2 = random.Random(3)
        for i in range(120):
            q, R = r2.uniform(0, tau), 2.9*math.sqrt(r2.random()); tube([(x+cos(q)*R*.6, -ye-1, ze+sin(q)*R*.6), (x+cos(q)*R, -ye-9, ze+sin(q)*R*.8), (x+cos(q)*R*1.35+r2.uniform(-.4, .4), -ye-24-r2.uniform(0, 1.6), ze+sin(q)*R*.7)], .26, 'edm' if i % 4 else 'gold', n=6)
    if s >= 4: gem(mid(203), -203, on(203)+.5, 4.4, (0, 0, 0), 14)
def clasp(s):
    # A strap from the back board, round the fore edge and onto the front, between the year's two rows.
    y, h, x0 = 92, 25, 97; e = 141; V = []; n = 40; prof = [(x0+7, 1.6)]
    out = [(x0, 1.7), (x0+20, 1.7), (CW-2, 1.7), (CW+1.5, 1.2), (CW+3.4, -1), (CW+4, -5), (CW+4, -15)]
    ends = round_rect(x0, -y-h/2, CW-x0, h, 7); p = [(CW-1, -y-h/2)]+[(CW-1, -y+h/2)]+arc(x0+8, -y+h/2-8, 8, 90, 180)+arc(x0+8, -y-h/2+8, 8, 180, 270)
    slab(p, 1.9, 'edl', 0, .55)
    v = []; q = [(CW-1.1, 1.9), (CW+1.2, 1.75), (CW+3.0, .6), (CW+3.9, -1.6), (CW+4, -5), (CW+4, -14)]
    for x, z in q: v += [(x, -y-h/2, z), (x, -y+h/2, z)]
    o = add('wrap', v, [(2*i, 2*i+2, 2*i+3, 2*i+1) for i in range(len(q)-1)], 'edl'); o.modifiers.new('s', 'SOLIDIFY').thickness = 1.7
    for sg in (-1, 1):
        x = CW
        while x > x0+9: put(ball(0, 0, 0, .33, 'ivory', (2.6, 1, .8), n=10), (x, -y+sg*(h/2-1.7), 2.0)); x -= 3
    cx = x0+15; cy = -y
    if s < 1: ball(cx, cy, 2.0, 5.2, 'gold', (1, 1, .55)); ring(cx, cy, 2.1, 5.4, .5, 'oldgold', (0, 0, 0))
    else:
        # The catch: a shaped brass plate.
        sh = []
        for i in range(72): t = tau*i/72; r = 10.2+.9*cos(4*t)+(1.2 if s >= 3 else .3)*abs(cos(2*t))**6; sh.append((r*cos(t), r*sin(t)*.98))
        put(slab(sh, 1.6, 'gold', 0, .6), (cx, cy, 1.9)); put(slab(shrink(sh, 1.7), .35, 'gold', 1.6, .12), (cx, cy, 1.9))
        for q in range(4): t = rad(45+90*q); put(ball(0, 0, 0, .95, 'oldgold', (1, 1, .5), n=20), (cx+cos(t)*8, cy+sin(t)*8, 3.75))
        if s < 2: ball(cx, cy, 3.6, 3.8, 'gold', (1, 1, .6))
    if s >= 2: k = [(cos(rad(-60+300*i/20+0))*0, 0) for i in range(1)]; hole = arc(0, 1.3, 2.15, -58, 238, 24)+[(-2.1, -5.0), (2.1, -5.0)]; put(slab(hole, .3, 'ink', 0, 0), (cx, cy, 3.88)); tube([(cx+x, cy+yy, 4.0) for x, yy in hole+hole[:1]], .28, 'gold', smooth=False)
    if s >= 3:
        for f in (1, -1):
            for o in scroll(f*5.6, 2.2, 0, 2.6, 'oldgold', f, .13): put(o, (cx, cy, 3.95))
            for o in scroll(f*4.6, -4.8, 0, 2.0, 'oldgold', -f, .14): put(o, (cx, cy, 3.95))
        gem(CW-9, cy, 2.1, 3.7)
    if s >= 4:
        # Its key, on a ring through the plate.
        rx, ry = cx+1, cy-10.6; ring(rx, ry, 2.6, 3.0, .5, 'gold', (18, 0, 0)); K = []
        for q in (90, 210, 330): K.append(ring(cos(rad(q))*2.9, sin(rad(q))*2.9-5, 0, 2.35, .72, 'gold', (0, 0, 0)))
        K += [ball(0, -5, 0, 1.2, 'gold', n=20), cyl(0, -9.8, 0, 1.5, 1.6, 'gold', (90, 0, 0), .4), cyl(0, -18.6, 0, .95, 18, 'gold', (90, 0, 0), .3), cyl(0, -22, 0, 1.35, 1, 'gold', (90, 0, 0), .3), ball(0, -27.8, 0, 1.15, 'gold', n=20)]
        K.append(put(slab([(.6, -26.8), (5.2, -26.8), (5.2, -25.3), (3.9, -25.3), (3.9, -24.6), (5.2, -24.6), (5.2, -22.9), (.6, -22.9)], 1.0, 'gold', -.5, .18)))
        for o in K: put(o, (rx+.4, ry-1.2, 1.6), (0, 0, 14))
def corner_shape(c):
    """The upper right guard: the board's own rounded corner, a hair larger, and a scalloped inner edge."""
    X, Y, g = CW+.7, .7, c; p = [(X-g, Y)]+arc(X-CR-.7, Y-CR-.7, CR+.7, 90, 0, 24)+[(X, Y-g)]
    # The inner edge: an ogee, a round, an ogee.
    k = g/35; q = [(6.5+5.2*sin(rad(t)), 1.6+6.4*(1-cos(rad(t)))) for t in range(0, 91, 10)]+[(18.6-6.9*cos(rad(t)), 8.6+7.4*sin(rad(t))) for t in range(12, 48, 6)]
    a_ = [(X-u*k, Y-g+v*k) for u, v in q]; b_ = [(X-g+v*k, Y-u*k) for u, v in q][::-1]
    return p+a_+b_
def corners(s, foot=False):
    sh = corner_shape(35); P = []
    base = slab(sh, 1.7, 'edl' if s < 1 else 'gold', 0, .55); P.append(base)
    rim = [(x, y, -1.8) for x, y in sh[0:26]]
    if s < 1: inn = shrink(sh, 1.6); P.append(tube([(x, y, 1.75) for x, y in inn+inn[:1]], .22, 'ivory', smooth=False))
    if s == 1: P.append(slab(shrink(sh, 2.6), .5, 'edl', 1.5, .2))
    if s >= 2: q = shrink(sh, 3.0); P += [slab(q, .4, 'ed', 1.5, .15), tube([(x, y, 1.8) for x, y in q+q[:1]], .42, 'gold', smooth=False)]
    X, Y = CW+.7, .7
    if s >= 3:
        for f, tx, ty, t in ((1, X-23.5, Y-7.4, 100), (-1, X-7.4, Y-23.5, 170)): P += [put(o) for o in scroll(tx, ty, 2.1, 3.6, 'gold', f, .13, t)]
        P += [ball(X-29, Y-4.6, 2.0, .8, 'gold', n=16), ball(X-4.6, Y-29, 2.0, .8, 'gold', n=16)]
    if s < 4: P += [ball(X-10.6, Y-10.6, 1.9, 2.0 if s < 3 else 2.8, 'gold', (1, 1, .6))]
    else: P += gem(X-11.4, Y-11.4, 1.9, 5.1)
    if foot:
        for o in P: o.matrix_world = Matrix.Translation((0, -CH, 0)) @ Matrix.Diagonal((1, -1, 1, 1)) @ o.matrix_world
def seal(s):
    # Wax dropped at the foot of the cover and pressed, over silk tails.
    cx, cy, R = 74.1, -167, 17.5
    if s >= 2:
        for f in (-1, 1):
            V = []; n = 26
            for i in range(n+1): t = i/n; y = cy-4-t*29; x = cx+f*(3+t*9+1.2*sin(t*6)); z = (.9+.5*sin(t*7)) if y > -CH+1 else .9-(-CH+1-y)*.35; V += [(x-4.4, y+(2.2 if i == n else 0), z), (x, y-(-1.6 if i == n else 0)+(3 if i == n else 0), z+.3), (x+4.4, y+(-1 if i == n else 0), z)]
            o = add('tail', V, [(i*3+j, i*3+3+j, i*3+4+j, i*3+1+j) for i in range(n) for j in range(2)], 'edm'); o.modifiers.new('s', 'SOLIDIFY').thickness = .35
    r2 = np.random.default_rng(6); ph = r2.uniform(0, tau, 6); N, M = 160, 46; V = []
    def rim(t): return R*(1+.045*sin(2*t+ph[0])+.035*sin(3*t+ph[1])+.025*sin(5*t+ph[2])+.012*sin(8*t+ph[3]))
    prof = [(0, .0)]
    for j in range(M+1):
        u = j/M
        for i in range(N):
            t = tau*i/N; r = rim(t)*u if u > .80 else R*.80*(u/.80)*(1+(rim(t)/R-1)*max(0, (u-.6)/.2) if u > .6 else 1)
            if u < .74: z = 1.7
            elif u < .80: z = 1.7+2.3*(.5-.5*cos(pi*(u-.74)/.06))
            else: q = (u-.80)/.20; z = 4.0*math.sqrt(max(0, 1-q**2.3))+.25*sin(3*t+ph[4])*(1-q)*q*4
            V.append((r*cos(t), r*sin(t), z))
    F = [(j*N+i, (j+1)*N+i, (j+1)*N+(i+1) % N, j*N+(i+1) % N) for j in range(M) for i in range(N)]; put(add('wax', V, F, 'ed'), (cx, cy, 0)); MATS['ed'].node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .34
    if s >= 1:
        for i in range(36): t = tau*i/36; ball(cx+cos(t)*R*.725, cy+sin(t)*R*.725, 1.9, .62, 'gold', n=14)
    if s >= 3:
        # Laurel, in gold, round the wax.
        for f in (-1, 1):
            pts = [(cx+f*sin(rad(a_))*R*1.13, cy-cos(rad(a_))*R*1.13, 1.7) for a_ in range(10, 142, 6)]; tube(pts, .45, 'gold')
            for i in range(1, 21):
                x, y, z = pts[min(i, len(pts)-1)]; d = math.degrees(math.atan2(pts[min(i+1, 21)][1]-pts[i-1][1], pts[min(i+1, 21)][0]-pts[i-1][0]))
                for sd in (-1, 1): p = [(0, 0), (1.6, .95), (3.6, .85), (5.4, 0), (3.6, -.85), (1.6, -.95)]; o = slab(p, .5, 'gold', 0, .2); put(o, (0, 0, 0), (sd*18, -12, sd*36)); put(o, (x, y, 1.6), (0, 0, d))
    if s >= 4:
        # A crown at its head.
        p = [(-7, 0), (7, 0), (8.4, 7.4), (4.4, 4.0), (0, 9.4), (-4.4, 4.0), (-8.4, 7.4)]; put(slab(p, 1.5, 'gold', 0, .45), (cx, cy+R*.90, 3.4)); put(box(0, .8, 1.9, 14.6, 2.4, 1.0, 'gold', .35), (cx, cy+R*.90, 3.4))
        for x, y, r in ((-8.4, 8.0, 1.25), (0, 10.2, 1.5), (8.4, 8.0, 1.25)): ball(cx+x, cy+R*.90+y, 4.4, r, 'pearl', n=24)
        for x in (-4.5, 0, 4.5): put(ball(0, 0, 0, .95, 'edg', n=16), (cx+x, cy+R*.90+.8, 5.9))
def pen(s):
    # In its loop on the fore edge, where a diary keeps its pen.
    x, z, r = CW+8.6, -4, 4.7; P = []
    def turn(p, m, n=64): o = lathe(p, m, n); P.append(o); return o
    turn([(.001, 0), (2.2, .15), (3.9, 1.0), (4.6, 2.6), (5.0, 6), (5.2, 24), (5.2, 50), (5.1, 53)], 'ed')
    turn([(5.2, 52), (5.55, 52.4), (5.6, 54), (5.3, 54.8), (5.3, 56), (5.6, 56.6), (5.55, 58.4), (5.1, 59)], 'gold' if s >= 1 else 'steel'); turn([(5.0, 7), (5.28, 7.2), (5.28, 8.2), (5.05, 8.4)], 'gold' if s >= 1 else 'steel')
    turn([(4.7, 58), (4.75, 80), (4.5, 100), (4.0, 111)], 'ed'); turn([(4.05, 110.5), (4.35, 111), (4.3, 112.6), (3.7, 113.2)], 'gold' if s >= 1 else 'steel'); turn([(3.5, 112), (3.2, 119), (2.9, 124), (3.1, 125.5)], 'ink')
    nib = [(-2.7, 124.5), (-3.1, 128), (-2.9, 131), (-1.4, 137), (-.25, 142), (.25, 142), (1.4, 137), (2.9, 131), (3.1, 128), (2.7, 124.5)]; me = slab([(q[0], q[1]) for q in nib], .5, 'gold' if s >= 2 else 'steel', 0, .16)
    P.append(put(me, (0, -2.6, 0), (90, 0, 0))); P.append(put(cyl(0, 0, 0, .55, .1, 'ink', (90, 0, 0)), (0, -3.14, 130))); P.append(tube([(0, -3.12, 130), (0, -3.12, 141.4)], .13, 'ink', smooth=False))
    if s >= 1: P += [tube([(0, -4.4, 5.6), (0, -6.6, 6.4), (0, -6.6, 12), (0, -6.0, 40), (0, -5.7, 44)], lambda t: 1.0-.15*t, 'gold'), ball(0, -5.9, 44.5, 1.45, 'gold')]
    if s >= 3:
        for k in range(2):
            for h in range(4): P.append(tube([(cos(q)*4.86, sin(q)*4.86, 62+t*32) for t in [i/60 for i in range(61)] for q in [(t*2.2*(1 if k else -1)+h/4)*tau]], .16, 'gold', n=6))
        P += [put(ring(0, 0, 61, 4.8, .3, 'gold', (0, 0, 0))), put(ring(0, 0, 95.5, 4.68, .3, 'gold', (0, 0, 0)))]
    if s >= 4:
        v = [(0, 27), (1.5, 31), (2.1, 36), (1.8, 41), (.4, 47), (-.2, 48.5), (-1.7, 43), (-2.0, 37), (-1.3, 31)]
        # A feather laid into the cap beside the clip, and one along the barrel.
        for y0, k, a0 in ((96, .95, 0),):
            P.append(tube([(0, -4.72, y0+1+i*.1) for i in range(0, 140, 10)], .22, 'gold'))
            for i in range(13):
                for sd in (-1, 1): l = 2.7*sin(pi*(i+1.6)/15.5); P.append(tube([(0, -4.72, y0+2+i*.95), (sd*l*.55, -4.62+l*.05, y0+2.2+i*.95-.6), (sd*l, -4.62+l*l*.10, y0+2+i*.95-2.0)], .20, 'gold', n=6))
    for o in P: put(o, (0, 0, 0), (90, 0, 0)); put(o, (x, -26, z), (0, 0, 0))
    # The loop, leather, stitched into the board.
    n = 40; v = []
    for i in range(n+1):
        q = rad(180-300*i/n); v += [(x+6.3*cos(q), -26-26-7, z+6.3*sin(q)), (x+6.3*cos(q), -26-26+7, z+6.3*sin(q))]
    v = [(CW-7, -59, 1.2), (CW-7, -45, 1.2), (CW-1, -59, 1.2), (CW-1, -45, 1.2)]+v[8:]
    o = add('loop', v, [(2*i, 2*i+2, 2*i+3, 2*i+1) for i in range(len(v)//2-1)], 'edl'); o.modifiers.new('s', 'SOLIDIFY').thickness = 1.3
    for q in range(5): put(ball(0, 0, 0, .32, 'ivory', (1, 2.4, .8), n=10), (CW-5.6, -46.8-q*2.6, 1.95))
def binding(s):
    # The spine's cloth, brought round onto the board to past the hinge.
    w = 25; p = [(w, 0.8), (w, -CH-.8)]+arc(CR-.6, -CH+CR-.2, CR+.2, 270, 180, 20)+arc(CR-.6, -CR+.2, CR+.2, 180, 90, 20)
    V = []; F = []; nx, ny = 60, 120
    def prof(x): return 2.0-1.6*math.exp(-(abs(x-13)/2.1)**3)
    for j in range(ny+1):
        y = -CH-.8+(CH+1.6)*j/ny; e = min(y+CH+.8, .8-y); L = -.6+(CR-(math.sqrt(max(0, CR*CR-(CR-e)**2))) if e < CR else 0)
        for i in range(nx+1): x = L+(w-L)*i/nx; V.append((x, y, prof(x)-(1.6*(1-min(1, (x-L)/2))**2)))
    F = [(j*(nx+1)+i, j*(nx+1)+i+1, (j+1)*(nx+1)+i+1, (j+1)*(nx+1)+i) for j in range(ny) for i in range(nx)]; o = add('cloth', V, F, 'edm')
    if s >= 1:
        for y in (30, 70, 118, 158):
            pts = [(x, -y, prof(x)+.4) for x in np.linspace(-.6, w-.2, 24)]; tube(pts, 1.75, 'edl', n=18)
            for d in (-2.6, 2.6): tube([(x, -y+d, prof(x)+.12) for x in np.linspace(-.5, w-.3, 24)], .24, 'gold')
    tube([(w, y, 1.0) for y in np.linspace(-CH-.4, .4, 40)], .5, 'gold' if s >= 1 else 'edl')
    if s >= 2: put(slab([(q[0], q[1]) for q in round_rect(15.6, -112, 8.2, 36, 1.0)], .5, 'night', 1.8, .15)); q = round_rect(16.3, -111.2, 6.8, 34.4, .7); tube([(x, y, 2.35) for x, y in q+q[:1]], .17, 'gold', smooth=False)
    if s >= 3:
        for y0, y1 in ((36, 64), (124, 152)):
            tube([(19.8+1.7*sin((y-y0)/3.2), -y, 2.2) for y in np.linspace(y0, y1, 40)], .26, 'gold')
            for i, y in enumerate(np.arange(y0+1.5, y1-1, 3.6)): f = 1 if i % 2 else -1; put(slab([(0, 0), (.8, 1.2), (.7, 2.4), (0, 3.6), (-.7, 2.4), (-.8, 1.2)], .3, 'gold', 0, .1), (19.8+f*.5, -y, 2.1), (0, 0, -f*62))
    if s >= 4:
        for foot in (0, 1):
            P = [slab([(w+.6, .9), (w+.6, -17), (17, -18.4), (8, -17.4), (-.8, -19.5)]+arc(CR-.8, -CR+.7, CR+.2, 180, 90, 20), 1.3, 'gold', 1.7, .45)]+scroll(14, -8.8, 3.3, 5.2, 'oldgold', 1, .11, 20)+scroll(21, -8, 3.3, 3, 'oldgold', -1, .13)+[ball(x, y, 3.0, .95, 'oldgold', (1, 1, .6), n=20) for x, y in ((22.6, -14.4), (3.4, -15.2))]
            for o in P:
                if foot: o.matrix_world = Matrix.Translation((0, -CH, 0)) @ Matrix.Diagonal((1, -1, 1, 1)) @ o.matrix_world

# design: how it is made, its box on the cover (x, y, wide, high) in the cover's own units, and its picture's points a unit
DIARY = {6: (bookmark, (12, -8, 38, 254), 4.8), 7: (clasp, (90, 74, 66, 66), 9), 8: (corners, (96, -5, 46, 46), 12), 9: (seal, (38, 132, 72, 72), 9), 10: (pen, (120, 18, 40, 156), 4.8), 11: (binding, (-5, -6, 40, 200), 4.8), 24: (lambda s: corners(s, True), (96, 147, 46, 46), 12)}

# ---- light, camera, picture ----------------------------------------------------------------------------------------------------------------
def lamp(at, to, size, power, col, sc, only=None):
    L = D.lights.new('a', 'AREA'); L.shape = 'DISK'; L.size = size; L.energy = power; L.color = col; o = D.objects.new('a', L); o.location = at; o.rotation_euler = (Vector(to)-Vector(at)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o); return o
def world(sc, up, strength):
    # A quiet room: light above, dark below, a window up to the left, so metal has something to mirror.
    w = D.worlds.new('w'); sc.world = w; w.use_nodes = True; T = w.node_tree; b = T.nodes['Background']; co = T.nodes.new('ShaderNodeTexCoord')
    dp = T.nodes.new('ShaderNodeVectorMath'); dp.operation = 'DOT_PRODUCT'; dp.inputs[1].default_value = up; T.links.new(co.outputs['Generated'], dp.inputs[0])
    mr = T.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -1; mr.inputs[2].default_value = 1; T.links.new(dp.outputs['Value'], mr.inputs[0])
    r = T.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position = .28; e[0].color = (.05, .042, .038, 1); e[1].position = 1; e[1].color = (1, .97, .92, 1); q = e.new(.58); q.color = (.20, .19, .18, 1); q = e.new(.80); q.color = (.62, .60, .57, 1)
    T.links.new(mr.outputs[0], r.inputs[0]); T.links.new(r.outputs[0], b.inputs[0]); b.inputs[1].default_value = strength
def pix(path, w, h):
    im = D.images.load(path); im.colorspace_settings.name = 'Non-Color'; a_ = np.array(im.pixels[:], 'f4').reshape(h, w, 4); D.images.remove(im); return a_
def save(a_, path, q=88):
    h, w = a_.shape[:2]; m = D.images.new('o', w, h, alpha=True); m.colorspace_settings.name = 'sRGB'; m.alpha_mode = 'STRAIGHT'; m.pixels.foreach_set(np.clip(a_, 0, 1).astype('f4').ravel()); m.update(); m.file_format = 'WEBP'; m.save(filepath=path, quality=q); D.images.remove(m)
def shoot(i, s):
    global UNIT; import time; t0 = time.time(); UNIT = 1.0 if i < 6 else 22.0
    sc = fresh(); rng.seed(4); cam = D.cameras.new('c'); cam.type = 'ORTHO'; co = D.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; cam.clip_end = 2000
    if i < 6:
        make, side = SHELF[i]; make(s)
        g = add('floor', [(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [(0, 1, 2, 3)], 'dark', False); g.is_shadow_catcher = True
        cam.ortho_scale = side; w_ = h_ = PX; tilt = 9; c = Vector((0, 0, side*FOOT_LIFT)); co.location = c+Vector((0, -20*cos(rad(tilt)), 20*sin(rad(tilt)))); co.rotation_euler = (rad(90-tilt), 0, 0)
        world(sc, Vector((-.45, -.35, .82)).normalized(), .62); lamp((-3.6, -4.2, 5.2), (0, 0, 1.2), 2.6, 330, (1, .96, .90), sc); lamp((4.5, -2.5, 2.4), (0, 0, 1), 3.0, 55, (.86, .92, 1), sc); lamp((2.4, 4, 4), (0, 0, 1.4), 1.6, 120, (1, .93, .84), sc)
    else:
        make, (x, y, wide, high), k = DIARY[i]; make(s); cover_plane(); side = max(wide, high); w_, h_ = round(wide*k*PX/600), round(high*k*PX/600); cam.ortho_scale = side; mx, my = x+wide/2, -y-high/2; co.location = (mx, my, 600)
        world(sc, Vector((-.40, .45, .80)).normalized(), .52); lamp((mx-190, my+240, 330), (mx, my, 0), 95, 1750000, (1, .96, .90), sc); lamp((mx+240, my-120, 200), (mx, my, 0), 140, 160000, (.88, .93, 1), sc)
    sc.render.resolution_x, sc.render.resolution_y = w_, h_; raw = os.path.join(OUT, f'raw-{i}-{s}.png'); sc.render.filepath = raw; bpy.ops.render.render(write_still=True); A = pix(raw, w_, h_)
    # Where the edition's color shows: the same picture with that alone shining.
    for n, m in list(MATS.items()):
        if n in ('glass', 'water', 'jelly'): continue
        T = m.node_tree; o = next(q for q in T.nodes if q.type == 'OUTPUT_MATERIAL'); e = T.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (1, 1, 1, 1) if n in EDITION else (0, 0, 0, 1); T.links.new(e.outputs[0], o.inputs[0])
    for q in ('glass', 'water', 'jelly'):
        if q in MATS: T = MATS[q].node_tree; o = next(k for k in T.nodes if k.type == 'OUTPUT_MATERIAL'); T.links.new(next(k for k in T.nodes if k.type == 'BSDF_TRANSPARENT').outputs[0], o.inputs[0])
    for o in sc.objects:
        if o.is_shadow_catcher: o.hide_render = True
        if o.type == 'LIGHT': o.hide_render = True
    sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.view_settings.view_transform = 'Raw'; sc.render.filepath = raw; bpy.ops.render.render(write_still=True); K = pix(raw, w_, h_); os.remove(raw)
    if i < 6:
        # On the shelf only the shadow close under it is kept, gone before the picture's edge.
        yy, xx = np.mgrid[0:PX, 0:PX]/PX; fade = np.clip(np.minimum(xx, 1-xx)/.13, 0, 1)*np.clip((.13-yy)/.07, 0, 1); fade = fade*fade*(3-2*fade)*.8; A[..., 3] *= np.where((K[..., 3] < .01) & (A[..., :3].max(-1) < .02), fade, 1)
    m = np.clip(K[..., 0]*K[..., 3], 0, 1); al = A[..., 3]; m = np.minimum(m, al); rgb = A[..., :3]; L = rgb@np.array([.3, .59, .11], 'f4')
    ref = .43 if i < 6 else .555; d = L/ref-1; hi = np.clip((L-ref)/(1-ref), 0, 1)**1.15*.96; lo = np.clip(-d*1.02, 0, .93); sh = np.where(d > 0, hi, lo); tone = (d > 0).astype('f4')
    rest = np.clip(al-m, 0, 1); out = np.zeros_like(A); aa = rest+m*sh; share = np.where(aa > 1e-4, rest/np.maximum(aa, 1e-4), 0)[..., None]
    out[..., :3] = rgb*share+tone[..., None]*(1-share); out[..., 3] = aa; save(out, os.path.join(OUT, f'charm-{i}-{s}.webp'))
    t = np.ones_like(A); t[..., 3] = np.where(m > .02, np.clip(m+(1-al)*0, 0, 1), 0); save(t, os.path.join(OUT, f'charm-{i}-{s}-tint.webp'), 80)
    print('CHARM', i, s, round(time.time()-t0, 1), 's', 'median', float(np.median(L[m > .9])) if (m > .9).any() else None, flush=True)
EDITION = ('ed', 'edm', 'edl', 'edv', 'edg')
FOOT_LIFT = .46
os.makedirs(OUT, exist_ok=True)
for j in JOBS: i, s = map(int, j.split(':')); shoot(i, s)
