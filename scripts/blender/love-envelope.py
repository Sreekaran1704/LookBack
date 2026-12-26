# Renders the Love letters envelope as grey pictures, an open envelope seen from its back: `back` (its inside and the raised flap, where the
# printed lining goes) and `pocket` (the side flaps and the bottom flap folded over them, with the shadow they throw on the letter).
# Any paper's color goes on under them (`theme/envelope.ts` holds the same shapes, in shares of the width).
#   Blender -b -P love-envelope.py -- <back|pocket> <out.png> <px per dp> <samples>
import bpy, sys, math
import numpy as np
from mathutils import Vector
what, out, px, samples = sys.argv[sys.argv.index('--')+1:]
PX, SA = float(px), int(samples)
W = 331.0; FLAP = .30*W; H = .58*W; PAD = 14.0   # PAD: room for the shadow round the pocket
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = SA; sc.cycles.use_denoising = True
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
for d in p.devices: d.use = True
sc.cycles.device = 'GPU'
sc.view_settings.view_transform = 'Standard'; sc.render.film_transparent = True
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'

def rounded(pts, n=14):
    """A closed outline whose corners are rounded: [(x, y, r)], y down."""
    o = []; m = len(pts)
    for i, (x, y, r) in enumerate(pts):
        a, b = np.array(pts[i-1][:2]), np.array(pts[(i+1) % m][:2]); c = np.array([x, y])
        if r <= 0: o.append(tuple(c)); continue
        ua, ub = (a-c)/np.linalg.norm(a-c), (b-c)/np.linalg.norm(b-c)
        s, e = c+ua*r, c+ub*r
        for k in range(n+1):
            t = k/n; o.append(tuple((1-t)**2*s + 2*t*(1-t)*c + t*t*e))
    return o
def sheet(name, outline, z, thick=.55):
    me = bpy.data.meshes.new(name); n = len(outline)
    v = [(x, -y, z(x, y)) for x, y in outline] + [(x, -y, z(x, y)-thick) for x, y in outline]
    me.from_pydata(v, [], [list(range(n))[::-1], list(range(n, 2*n))] + [[i, (i+1) % n, n+(i+1) % n, n+i] for i in range(n)]); me.update()
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); me.materials.append(mat)
    bv = ob.modifiers.new('b', 'BEVEL'); bv.width = .22; bv.segments = 2; bv.limit_method = 'ANGLE'
    return ob
mat = bpy.data.materials.new('paper'); mat.use_nodes = True; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']
bs.inputs['Base Color'].default_value = (.5, .5, .5, 1); bs.inputs['Roughness'].default_value = .88
co = nt.nodes.new('ShaderNodeNewGeometry')
def bump(scale, strength, dist, after=None, stretch=None):
    n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 5
    src = co.outputs['Position']
    if stretch:
        m = nt.nodes.new('ShaderNodeMapping'); m.inputs['Scale'].default_value = stretch; nt.links.new(src, m.inputs['Vector']); src = m.outputs['Vector']
    nt.links.new(src, n.inputs['Vector']); b = nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = strength; b.inputs['Distance'].default_value = dist
    nt.links.new(n.outputs['Fac'], b.inputs['Height'])
    if after: nt.links.new(after.outputs['Normal'], b.inputs['Normal'])
    return b
last = bump(.012, .35, 3); last = bump(1.5, .28, .22, last); last = bump(.8, .2, .2, last, (1, .16, 1))   # never quite flat, cotton tooth, long fibers
nt.links.new(last.outputs['Normal'], bs.inputs['Normal'])

R = 7.0
body = rounded([(0, 0, 0), (W, 0, 0), (W, H, R), (0, H, R)])
flap = rounded([(0, 0, 0), (.035*W, -FLAP, .075*W), (W-.035*W, -FLAP, .075*W), (W, 0, 0)])
if what == 'back':
    sheet('body', body, lambda x, y: 0)
    # The flap leans back from its fold.
    sheet('flap', flap, lambda x, y: .1 - y*.05)
    # The pocket is there but unseen: it shades the inside.
    def dark(ob): ob.visible_camera = False
else: dark = lambda ob: None
V = .275*W
side = lambda s: [((x if s < 0 else W-x), y) for x, y in rounded([(0, 0, 2.5), (.515*W, V, 16), (0, H, R)])]
A = .235*W
bottom = rounded([(0, H, R), (W/2, A, 20), (W, H, R)])
mid = lambda x: min(x, W-x)
objs = [sheet('left', side(-1), lambda x, y: 2.2 + .012*x), sheet('right', side(1)[::-1], lambda x, y: 2.9 + .012*(W-x)),
        sheet('bottom', bottom, lambda x, y: 4.4 + .024*(H-y))]
for o in objs: dark(o)
if what == 'pocket':
    me = bpy.data.meshes.new('catch'); me.from_pydata([(-60, 60, 0), (W+60, 60, 0), (W+60, -H-60, 0), (-60, -H-60, 0)], [], [[3, 2, 1, 0]]); me.update()
    c = bpy.data.objects.new('catch', me); sc.collection.objects.link(c); c.is_shadow_catcher = True
for o in sc.objects:   # every sheet's top faces the lamp
    if o.type == 'MESH' and o.name != 'catch':
        import bmesh
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
# The app's one soft lamp, up to the left, and the room's own light.
wo = bpy.data.worlds.new('w'); sc.world = wo; wo.use_nodes = True; wo.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); wo.node_tree.nodes['Background'].inputs[1].default_value = .55
L = bpy.data.lights.new('s', 'SUN'); L.energy = 2.1; L.angle = math.radians(20); lo = bpy.data.objects.new('s', L); sc.collection.objects.link(lo)
lo.rotation_euler = Vector((.55, -.68, -.5)).to_track_quat('-Z', 'Y').to_euler()
x0, x1, y0, y1 = -PAD, W+PAD, -FLAP-2 if what == 'back' else -2, H+PAD
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(x1-x0, y1-y0); cam.clip_end = 2000
ob = bpy.data.objects.new('c', cam); ob.location = ((x0+x1)/2, -(y0+y1)/2, 500); sc.collection.objects.link(ob); sc.camera = ob
sc.render.resolution_x = round((x1-x0)*PX); sc.render.resolution_y = round((y1-y0)*PX); sc.render.resolution_percentage = 100
sc.render.filepath = out; bpy.ops.render.render(write_still=True)

im = bpy.data.images.load(out); w, h = im.size; a = np.array(im.pixels[:], 'f4').reshape(h, w, 4)[::-1]
X, Y = np.meshgrid(x0+(np.arange(w)+.5)/PX, y0+(np.arange(h)+.5)/PX)
def cover(outline):
    """Smooth coverage of an outline, from the distance to its edge."""
    P = np.array(outline); inside = np.zeros(X.shape, bool); D = np.full(X.shape, 1e9)
    for (ax, ay), (bx, by) in zip(P, np.roll(P, -1, 0)):
        if ay != by:
            hit = ((ay > Y) != (by > Y)) & (X < (bx-ax)*(Y-ay)/(by-ay)+ax); inside ^= hit
        t = np.clip(((X-ax)*(bx-ax)+(Y-ay)*(by-ay))/max((bx-ax)**2+(by-ay)**2, 1e-9), 0, 1); D = np.minimum(D, np.hypot(X-ax-t*(bx-ax), Y-ay-t*(by-ay)))
    return np.clip(np.where(inside, D, -D)*PX+.5, 0, 1)
shapes = [body, flap] if what == 'back' else [side(-1), side(1), bottom]
mask = np.max([cover(s) for s in shapes], 0)
light = a[..., :3].mean(-1)/np.maximum(a[..., 3], 1e-3)
M = float(np.median(light[(mask > .99) & ((Y < -8) if what == 'back' else True)])); d = light/M-1   # the inside is measured from the flap, out in the light
al = np.where(d > 0, np.clip(d*1.3, 0, .55), np.clip(-d*1.25, 0, .72)); white = d > 0
al = al*mask + (1-mask)*np.clip(a[..., 3]*.8, 0, .5)*(a[..., :3].mean(-1) < .5); white = white & (mask > .5)
def save(name, rgb, alpha):
    o = np.zeros((h, w, 4), 'f4'); o[..., :3] = rgb[..., None]; o[..., 3] = alpha
    m = bpy.data.images.new(name, w, h, alpha=True); m.colorspace_settings.name = 'sRGB'; m.alpha_mode = 'STRAIGHT'; m.pixels.foreach_set(o[::-1].ravel()); m.update()
    m.file_format = 'PNG'; m.save(filepath=out.replace('.png', f'-{name}.png')); m.file_format = 'WEBP'; m.save(filepath=out.replace('.png', f'-{name}.webp'), quality=90)
save('light', white.astype('f4'), al); save('shape', np.ones((h, w), 'f4'), mask); print('saved', M, w, h)
