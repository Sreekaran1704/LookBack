# The tree outside the case's window, once for each season: the same tree, so a year only changes what it wears.
import bpy, sys, math, numpy as np
from mathutils import Vector, Matrix
season, out, px, samples = sys.argv[sys.argv.index('--')+1:][:4]; PX, SA = int(px), int(samples)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
sc.render.engine='CYCLES'; sc.cycles.samples=SA; sc.cycles.use_denoising=False
p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices()
for d in p.devices: d.use=True
sc.cycles.device='GPU'; sc.cycles.max_bounces=6; sc.view_settings.view_transform='Standard'; sc.render.film_transparent=True
rng=np.random.default_rng(11)
lines=[]; twigs=[]
def grow(p,d,r,length,depth):
    n=7; pts=[(p.copy(),r)]; q=p.copy(); dd=d.normalized(); end=r*(.62 if depth<5 else .3)
    for i in range(n):
        up=Vector((0,0,1)); wob=Vector(rng.normal(0,1,3))*.17
        dd=(dd+wob+up*(.05 if depth else .02)-Vector((0,0,1))*(.03*max(0,depth-3))).normalized(); q=q+dd*length/n
        rr=r+(end-r)*(i+1)/n; pts.append((q.copy(),rr))
        if depth>=3: twigs.append((q.copy(),dd.copy(),rr))
        if depth>=1 and depth<6 and i in (2,4) and rng.random()<.72:
            side(q,dd,rr*.55,length*.62,depth+1)
    lines.append(pts)
    if depth<6:
        for k in range(2 if depth else 3): side(q-dd*r*.4,dd,end*((1.0 if depth==0 else .92) if k==0 else .7),length*rng.uniform(.66,.86),depth+1,.35 if k==0 else .8)
def side(q,dd,r,l,depth,spread=.8):
    if r<.006 or depth>6: return
    ax=dd.cross(Vector(rng.normal(0,1,3))).normalized(); a=rng.uniform(.6,1.25)*spread
    grow(q.copy(),(Matrix.Rotation(a,3,ax)@dd),r,l,depth)
# It stands outside to the right and leans over the window.
grow(Vector((2.5,0,-.4)),Vector((-.10,0,1)),.24,2.15,0)
def mat(name,c,rough=.8,trans=0,var=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=rough
    if var:
        nt=m.node_tree; a=nt.nodes.new('ShaderNodeVertexColor'); a.layer_name='c'; nt.links.new(a.outputs[0],b.inputs['Base Color'])
        if trans:
            t=nt.nodes.new('ShaderNodeBsdfTranslucent'); nt.links.new(a.outputs[0],t.inputs[0]); mx=nt.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value=trans
            o=nt.nodes['Material Output']; nt.links.new(b.outputs[0],mx.inputs[1]); nt.links.new(t.outputs[0],mx.inputs[2]); nt.links.new(mx.outputs[0],o.inputs[0])
    return m
bark=mat('bark',(.085,.062,.047),.9); nt=bark.node_tree
n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=9; n.inputs['Detail'].default_value=9; bm=nt.nodes.new('ShaderNodeBump'); bm.inputs['Strength'].default_value=.9; bm.inputs['Distance'].default_value=.06; nt.links.new(n.outputs[0],bm.inputs['Height']); nt.links.new(bm.outputs[0],nt.nodes['Principled BSDF'].inputs['Normal'])
rmp=nt.nodes.new('ShaderNodeValToRGB'); rmp.color_ramp.elements[0].color=(.035,.026,.02,1); rmp.color_ramp.elements[1].color=(.17,.135,.105,1); rmp.color_ramp.elements[0].position=.35; rmp.color_ramp.elements[1].position=.68; nt.links.new(n.outputs[0],rmp.inputs[0]); nt.links.new(rmp.outputs[0],nt.nodes['Principled BSDF'].inputs['Base Color'])
def curve(name,ls,m,off=(0,0,0),k=1,flat=False):
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=1; c.bevel_resolution=2; c.use_fill_caps=True
    for pts in ls:
        s=c.splines.new('POLY'); s.points.add(len(pts)-1)
        for a,(q,r) in zip(s.points,pts):
            o=Vector(off)*r; a.co=(q.x+o.x,q.y+o.y,q.z+o.z,1); a.radius=max(r*k,.0045)
    ob=bpy.data.objects.new(name,c); sc.collection.objects.link(ob); c.materials.append(m)
curve('wood',lines,bark)
def leaves(shape,count,size,cols,spread,hang=0,trans=.45):
    V=[];F=[];C=[]
    for q,d,r in twigs:
        for _ in range(rng.poisson(count)):
            o=Vector(rng.normal(0,spread,3)); rot=Matrix.Rotation(rng.uniform(0,6.28),3,'Z')@Matrix.Rotation(rng.normal(.5+hang,.5),3,'X')@Matrix.Rotation(rng.normal(0,.6),3,'Y'); s=size*rng.uniform(.65,1.3); c=np.array(cols[rng.integers(len(cols))])*rng.uniform(.75,1.2)
            for part in shape:
                b=len(V); 
                for v in part: w=q+o+rot@(Vector(v)*s); V.append((w.x,w.y,w.z)); C.append((*np.clip(c*(1 if len(v)<4 else v[3]),0,1),1))
                F.append(tuple(range(b,b+len(part))))
    me=bpy.data.meshes.new('l'); me.from_pydata(V,[],F); at=me.color_attributes.new('c','FLOAT_COLOR','POINT'); at.data.foreach_set('color',np.array(C,'f4').ravel()); me.materials.append(mat('leaf',(1,1,1),.55,trans,1)); ob=bpy.data.objects.new('l',me); sc.collection.objects.link(ob); print('leaves',len(F))
leaf=[[(0,0,0),(.20,.28,.05),(.22,.58,.05),(0,1,-.04),(0,.5,0)],[(0,0,0),(0,.5,0),(0,1,-.04),(-.22,.58,.05),(-.20,.28,.05)]]
petals=[[(0,0,0)]+[(math.sin(a+t)*rr,math.cos(a+t)*rr,.12) for t,rr in ((-.42,.62),(-.2,.95),(.2,.95),(.42,.62))] for a in [i*2*math.pi/5 for i in range(5)]]
if season=='summer': leaves(leaf,8.5,.135,[(.085,.20,.035),(.12,.27,.05),(.06,.15,.03),(.17,.32,.07)],.10)
if season=='spring': leaves(petals,8,.062,[(.93,.60,.68),(.96,.74,.79),(.98,.86,.88),(.90,.50,.60)],.085,trans=.5); leaves(leaf,1.0,.08,[(.30,.42,.10),(.36,.48,.14)],.07)
if season=='autumn': leaves(leaf,4.6,.14,[(.72,.27,.035),(.80,.42,.05),(.55,.12,.03),(.82,.55,.10),(.40,.16,.05)],.10,hang=.5)
if season=='winter': leaves(leaf,.05,.11,[(.22,.12,.06)],.05,hang=.9)
if season=='snow': curve('snow',lines,mat('snow',(.93,.95,.99),.55),(0,-.1,.62),.74)
wo=bpy.data.worlds.new('w'); sc.world=wo; wo.use_nodes=True; wo.node_tree.nodes['Background'].inputs[0].default_value=(.9,.95,1,1); wo.node_tree.nodes['Background'].inputs[1].default_value=.75
L=bpy.data.lights.new('s','SUN'); L.energy=3.2; L.angle=math.radians(4); lo=bpy.data.objects.new('s',L); sc.collection.objects.link(lo); lo.rotation_euler=Vector((.5,.62,-.75)).to_track_quat('-Z','Y').to_euler()
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=6.2; co=bpy.data.objects.new('c',cam); co.location=(0,-30,3.1); co.rotation_euler=(math.pi/2,0,0); sc.collection.objects.link(co); sc.camera=co
sc.render.resolution_x=round(PX*.72); sc.render.resolution_y=PX; sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'; sc.render.filepath=out; bpy.ops.render.render(write_still=True)
