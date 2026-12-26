# Renders the Love letters wax seal as light and shade only (its shape and its light, like `love-envelope.py`): a poured blob with a pressed, sunken
# face and a heart standing up in it. Blender -b -P wax-heart.py -- <out.png> <px>
import bpy, sys, math
import numpy as np
from mathutils import Vector
out, px = sys.argv[sys.argv.index('--')+1:]; N = int(px); G = 420
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = 160; sc.cycles.use_denoising = True
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
for d in p.devices: d.use = True
sc.cycles.device = 'GPU'; sc.view_settings.view_transform = 'Standard'; sc.render.film_transparent = True
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'
v = np.linspace(-1.12, 1.12, G); X, Y = np.meshgrid(v, v)          # y down
def sm(a, b, t): t = np.clip((t-a)/(b-a), 0, 1); return t*t*(3-2*t)
th = np.arctan2(Y, X); r = np.hypot(X, Y)
edge = .93 + .035*np.sin(3*th+.6) + .022*np.sin(5*th+2) + .012*np.sin(9*th+1)
q = r/edge
hx, hy = X/.40, -(Y+.02)/.40+.12
heart = (hx**2+hy**2-1)**3 - hx**2*hy**3                              # below 0 inside
hd = np.cbrt(heart)
Z = .20*np.sqrt(np.clip(1-np.clip((q-.72)/.28, 0, 1)**2, 0, 1))        # the blob's rounded lip
Z -= .085*(1-sm(.62, .70, q))                                        # the die's sunken face
Z += .07*(1-sm(-.12, .16, hd))                                       # the heart it leaves standing
Z += .006*np.sin(X*7+Y*3)+.005*np.sin(Y*9-X*4)
Z[q > 1] = -1
me = bpy.data.meshes.new('w'); i = np.arange(G*G).reshape(G, G)
f = np.stack([i[:-1,:-1], i[1:,:-1], i[1:,1:], i[:-1,1:]], -1).reshape(-1, 4); ok = (q.ravel()[f] <= 1.0).all(1); f = f[ok]
me.from_pydata(np.stack([X.ravel(), -Y.ravel(), Z.ravel()], 1).tolist(), [], f.tolist()); me.update()
for pl in me.polygons: pl.use_smooth = True
ob = bpy.data.objects.new('w', me); sc.collection.objects.link(ob)
m = bpy.data.materials.new('wax'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.3, .3, .3, 1); b.inputs['Roughness'].default_value = .34; me.materials.append(m)
wo = bpy.data.worlds.new('w'); sc.world = wo; wo.use_nodes = True; wo.node_tree.nodes['Background'].inputs[1].default_value = .5; wo.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
L = bpy.data.lights.new('s', 'SUN'); L.energy = 2.4; L.angle = math.radians(24); lo = bpy.data.objects.new('s', L); sc.collection.objects.link(lo); lo.rotation_euler = Vector((.55, -.68, -.6)).to_track_quat('-Z', 'Y').to_euler()
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2.0; co = bpy.data.objects.new('c', cam); co.location = (0, 0, 10); sc.collection.objects.link(co); sc.camera = co
sc.render.resolution_x = sc.render.resolution_y = N; sc.render.resolution_percentage = 100; sc.render.filepath = out; bpy.ops.render.render(write_still=True)
im = bpy.data.images.load(out); a = np.array(im.pixels[:], 'f4').reshape(N, N, 4); al = a[..., 3]; l = a[..., :3].mean(-1)/np.maximum(al, 1e-3)
d = l/np.median(l[al > .99])-1
def save(name, rgb, alpha):
    o = np.zeros((N, N, 4), 'f4'); o[..., :3] = rgb[..., None]; o[..., 3] = alpha
    k = bpy.data.images.new(name, N, N, alpha=True); k.colorspace_settings.name = 'sRGB'; k.alpha_mode = 'STRAIGHT'; k.pixels.foreach_set(o.ravel()); k.update(); k.file_format = 'PNG'; k.save(filepath=out.replace('.png', f'-{name}.png')); k.file_format = 'WEBP'; k.save(filepath=out.replace('.png', f'-{name}.webp'), quality=92)
save('light', (d > 0).astype('f4'), np.where(d > 0, np.clip(d*.5, 0, .75), np.clip(-d*1.1, 0, .7))*al); save('shape', np.ones((N, N), 'f4'), al); print('saved')
