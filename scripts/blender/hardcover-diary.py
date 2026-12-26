# Renders the hardcover diary as grey pictures: a clean, gently rounded spine, a stiff front board with its hinge groove, and the numerals pressed
# into each (`cover-digits`, `spine-digits`, with the shapes from `digit-shapes.py`). Any theme's color and foil go on under them.
import bpy, sys, math
what, out, w, h, px, samples, shapes = (sys.argv[sys.argv.index('--')+1:]+[''])[:7]
W, H, PX, SA = float(w), float(h), float(px), int(samples)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = SA; sc.cycles.use_denoising = False
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
for d in p.devices: d.use = True
sc.cycles.device = 'GPU'
sc.view_settings.view_transform = 'Standard'; sc.render.film_transparent = True
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'

# units: 1 = 1 dp
import numpy as np
R = 7.0  # points per dp
nx, ny = int(W*R)+1, int(H*R)+1
X, Y = np.meshgrid(np.linspace(0, W, nx), np.linspace(0, H, ny))
def sm(a, b, v): t = np.clip((v-a)/(b-a), 0, 1); return t*t*(3-2*t)
rng = np.random.default_rng(11)
def soft(a, n):
    k = np.hanning(n*2+3)[1:-1]; k /= k.sum()
    p = np.pad(a, n, 'edge')
    p = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), 1, p); return np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), 0, p)
def cloudy(cell):
    # Slow unevenness: pulp never settles flat.
    gy, gx = int(H/cell)+3, int(W/cell)+3; g = rng.normal(0, 1, (gy, gx)); a, b = Y/cell, X/cell; i, j = a.astype(int), b.astype(int); u, v = sm(0,1,a-i), sm(0,1,b-j)
    return (g[i,j]*(1-v)+g[i,j+1]*v)*(1-u)+(g[i+1,j]*(1-v)+g[i+1,j+1]*v)*u
# Boards covered in smooth matte paper: only the finest tooth, no weave and no fibres.
grain = .009*soft(rng.normal(0, 1, X.shape), 1) + .010*cloudy(16)
tone = np.ones_like(X)
if what == 'spine':
    u = (X/W)*2-1
    Z = 5.2*np.sqrt(np.clip(1-(u*.90)**2, 0, 1))                       # a gently rounded back
    e = np.minimum(X, W-X); Z -= .8*np.exp(-((e-3.4)/.9)**2)            # the joint, pressed in crisply along both sides
    edge = np.minimum(Y, H-Y); Z -= 1.2*(1-np.sqrt(np.clip(1-(1-np.clip(edge/1.3,0,1))**2,0,1)))  # turned in at head and tail
elif what == 'cover':
    e = np.minimum(np.minimum(X+40, W-X), np.minimum(Y, H-Y))
    Z = 3.4 - 1.9*(1-np.sqrt(np.clip(1-(1-np.clip(e/1.5,0,1))**2,0,1)))  # a thick board with a crisp turned edge
    Z -= 1.7*np.exp(-(np.abs(X-13.0)/2.1)**3)                            # the hinge groove, steep and clean
    Z += -.9*((X/W-.55)**2+(Y/H-.5)**2)                                  # the faintest bow, so light travels across it
else:
    # The numerals, stamped deep and sharp: steep walls and a flat foot.
    q = np.load(shapes)[:ny, :nx]; q = np.pad(q, ((0, ny-q.shape[0]), (0, nx-q.shape[1])), 'edge')
    deep = 1.0 if what == 'cover-digits' else .85
    inside = sm(-.24, .30, q)
    Z = 3-deep*inside + .09*np.exp(-((q+.6)/.4)**2)
bare = what in ('spine', 'cover')
Z = Z + grain*(1 if bare else .3*inside)
me = bpy.data.meshes.new('b')
v = np.stack([X.ravel(), -Y.ravel(), Z.ravel()], 1)
idx = np.arange(nx*ny).reshape(ny, nx)
f = np.stack([idx[:-1,:-1], idx[1:,:-1], idx[1:,1:], idx[:-1,1:]], -1).reshape(-1, 4)
me.vertices.add(len(v)); me.vertices.foreach_set('co', v.ravel().astype('f4'))
me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel().astype('i4'))
me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype='i4')); me.update(calc_edges=True); me.validate()
ob = bpy.data.objects.new('b', me); sc.collection.objects.link(ob)
at = me.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT'); g = np.clip(.42*tone, .05, .9).ravel(); at.data.foreach_set('color', np.stack([g, g, g, np.ones_like(g)], 1).ravel().astype('f4'))
mat = bpy.data.materials.new('c'); mat.use_nodes = True; bs = mat.node_tree.nodes['Principled BSDF']
at_ = mat.node_tree.nodes.new('ShaderNodeVertexColor'); at_.layer_name = 'tone'; mat.node_tree.links.new(at_.outputs[0], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = .5; bs.inputs['Specular IOR Level'].default_value = .5
me.materials.append(mat)
# A soft window up to the left and the room's own light: the app's lamp direction.
wo = bpy.data.worlds.new('w'); sc.world = wo; wo.use_nodes = True; wo.node_tree.nodes['Background'].inputs[0].default_value = (1,1,1,1); wo.node_tree.nodes['Background'].inputs[1].default_value = .55
L = bpy.data.lights.new('s','SUN'); L.energy = 2.1; L.angle = math.radians(14); lo = bpy.data.objects.new('s', L); sc.collection.objects.link(lo)
from mathutils import Vector
lo.rotation_euler = Vector((.62,-.62,-.62)).to_track_quat('-Z','Y').to_euler()
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(W, H); co = bpy.data.objects.new('c', cam); co.location = (W/2, -H/2, 200); sc.collection.objects.link(co); sc.camera = co; cam.clip_end = 1000
sc.render.resolution_x = round(W*PX); sc.render.resolution_y = round(H*PX); sc.render.resolution_percentage = 100
sc.render.filepath = out; bpy.ops.render.render(write_still=True)
# → a picture of only light and shade (black and white, see-through), to lay over any board.
im = bpy.data.images.load(out); w2, h2 = im.size; a = np.array(im.pixels[:], 'f4').reshape(h2, w2, 4); L = a[..., :3].mean(-1); M = float(np.median(L)); d = L/M-1
o = np.zeros((h2, w2, 4), 'f4'); o[..., :3] = (d > 0)[..., None]; o[..., 3] = np.where(d > 0, np.clip(d*1.25, 0, .5), np.clip(-d*1.7, 0, .8))
if not bare:
    # Nothing past the pressed edge, or each numeral's box would show on the board.
    yq = np.clip(((np.arange(h2)+.5)/PX*R).astype(int), 0, ny-1); xq = np.clip(((np.arange(w2)+.5)/PX*R).astype(int), 0, nx-1); o[..., 3] *= sm(-2.6, -1.2, q)[yq][:, xq][::-1]
if not bare:
    # Foil catches the lamp: one soft band of light across every numeral, a little shade either side of it.
    yy, xx = np.mgrid[0:h2, 0:w2]/PX; yy = yy[::-1]; cell = W/10 if what == 'cover-digits' or what == 'spine-digits' else W
    t = ((xx % cell)/cell*.8+yy/H*.6)-.62; gleam = .55*np.exp(-(t/.17)**2)-.16*np.exp(-((np.abs(t)-.42)/.2)**2)
    kk = sm(-.02, .3, q)[yq][:, xq][::-1]; s_ = np.where(o[..., 0] > .5, 1, -1)*o[..., 3]; s_ = s_+gleam*kk*(1-np.abs(s_)); o[..., :3] = (s_ > 0)[..., None]; o[..., 3] = np.clip(np.abs(s_), 0, .85)
m2 = bpy.data.images.new('o', w2, h2, alpha=True); m2.colorspace_settings.name = 'sRGB'; m2.alpha_mode = 'STRAIGHT'; m2.pixels.foreach_set(o.ravel()); m2.update(); m2.file_format = 'WEBP'; m2.filepath_raw = out.replace('.png', '.webp'); m2.save(filepath=out.replace('.png', '.webp'), quality=90); m2.file_format = 'PNG'; m2.save(filepath=out.replace('.png', '_m.png')); print('saved', M)
if not bare:
    # The foil at the foot of the numerals, as a shape to tint with the theme's metal.
    k = sm(-.02, .3, q); n = np.zeros((h2, w2, 4), 'f4'); n[..., :3] = 1
    yi = np.clip(((np.arange(h2)+.5)/PX*R).astype(int), 0, ny-1); xi = np.clip(((np.arange(w2)+.5)/PX*R).astype(int), 0, nx-1); n[..., 3] = k[yi][:, xi][::-1]
    m3 = bpy.data.images.new('f', w2, h2, alpha=True); m3.alpha_mode = 'STRAIGHT'; m3.pixels.foreach_set(n.ravel()); m3.update(); m3.file_format = 'WEBP'; m3.save(filepath=out.replace('.png', '_foil.webp'), quality=90); m3.file_format = 'PNG'; m3.save(filepath=out.replace('.png', '_foil.png'))
