# The moon's near side from its real geography: seas, rayed craters and the large rings at their true places. R = brightness, G/B = how the ground leans.
import numpy as np, bpy, sys
N=384; y,x=np.mgrid[0:N,0:N]; X=(x+.5)/N*2-1; Y=1-(y+.5)/N*2; r=np.hypot(X,Y); k=np.minimum(1,.999/np.maximum(r,1e-6)); X=X*k; Y=Y*k; Z=np.sqrt(np.clip(1-X*X-Y*Y,0,1)); P=np.stack([X,Y,Z],-1)
def at(la,lo): la,lo=np.radians([la,lo]); return np.array([np.cos(la)*np.sin(lo),np.sin(la),np.cos(la)*np.cos(lo)])
def ang(la,lo): return np.arccos(np.clip(P@at(la,lo),-1,1))*1737.4
rng=np.random.default_rng(5)
def fbm(f,oct=6,seed=0):
    g=np.random.default_rng(seed); out=0; w=.5
    for o in range(oct):
        ks=g.normal(0,1,(10,3)); ks/=np.linalg.norm(ks,axis=1)[:,None]; out=out+w*np.mean([np.sin(P@(q*f)+g.uniform(0,6.28)) for q in ks],0); f*=2; w*=.55
    return out
n1=fbm(9,6,1); n2=fbm(24,5,2); n3=fbm(60,4,3)
sea=np.zeros((N,N))
def blob(la,lo,R,d=1.):
    global sea; a=ang(la,lo)*(1+.30*n1+.16*n2); sea=np.maximum(sea,d/(1+np.exp((a-R)/(R*.07+10))))
for b in [(33,-16,540,.95),(28,18,320,.95),(8.5,31,390,1),(17,59,215,.95),(17,55,170,.95),(-5,50,280,.9),(-13,53,220,.85),(-15,35,165,.9),(-24,-39,190,.95),(-21,-17,320,.85),(-12,-14,200,.8),(-10,-23,190,.9),(24,-57,420,.95),(8,-52,430,.95),(40,-52,330,.9),(-5,-46,300,.85),(13,3,120,.85),(7,-31,240,.8),(11,-9,130,.8),(1,-1,120,.65),(44,-31,120,.95),(57,81,130,.8),(13,86,140,.8),(-1,86,150,.8),(-5,-68,85,1),(51,-9,52,1),(38,30,130,.6),(23,2,120,.7),(18,14,90,.8),(3,42,150,.8),(-38,-55,60,.5)]: blob(*b)
for lo in range(-48,46,8): blob(57+4*np.cos(np.radians(lo*2)),lo,95,.72)
alb=.80+.10*n2+.10*n3; alb=alb*(1-sea)+sea*(.40+.10*n1+.07*n2)
H=np.zeros((N,N))
def crater(la,lo,R,depth=1.,peak=False):
    global H; a=ang(la,lo)/R; H=H+depth*R*(np.where(a<1,.17*(a**2-1)+.06*a**8,0)+.06*np.exp(-((a-1)/.16)**2)+(.07*np.exp(-(a/.16)**2) if peak else 0))
for c in [(-58,-14,112),(-9,-2,77),(-13,-3,54),(-18,-2,48),(-11,26,50,1.2,True),(-13,24,49),(-18,24,50),(-25,60,88,1,True),(-44,-55,106,.5),(-9,61,66,1.2,True),(-43,-11,43,1.4,True),(9.6,-20,46,1.4,True),(8,-38,16),(23.7,-47.4,20),(51,-9,50,.5),(-5,-68,86,.4),(-50,-6,80),(-30,-1,60),(-33,1,60),(-42,14,55),(-41,6,60),(50,17,44),(47,40,60),(46,44,42),(-20,-39,55,.6),(30,-4,40,.6),(14,-11,29),(-60,-40,50),(-66,-20,60),(-70,5,60),(-56,30,70),(-50,25,55),(-35,50,40),(16,47,14)]: crater(*c)
u=rng.normal(0,1,(2600,3)); u/=np.linalg.norm(u,axis=1)[:,None]; u[:,2]=np.abs(u[:,2]); size=np.clip(9*(rng.random(2600))**(-1/1.9),9,60)
for q,R in zip(u,size):
    ix,iy=int((q[0]+1)/2*(N-1)),int((1-q[1])/2*(N-1))
    if sea[iy,ix]>.5 and rng.random()<.93: continue
    crater(np.degrees(np.arcsin(q[1])),np.degrees(np.arctan2(q[0],q[2])),R,.8)
def rays(la,lo,R,L,n,s,seed):
    global alb; c=at(la,lo); e=np.cross([0,1,0],c); e/=np.linalg.norm(e); nn=np.cross(c,e); th=np.arctan2(P@nn,P@e); a=ang(la,lo); g=np.random.default_rng(seed); t=np.zeros((N,N))
    for i in range(n): p=g.uniform(-np.pi,np.pi); d=(th-p+np.pi)%(2*np.pi)-np.pi; l=L*g.uniform(.35,1); wd=g.uniform(16,34)/np.maximum(a,30); t=np.maximum(t,np.exp(-(d/wd)**2)*np.clip(1-a/l,0,1)**.8*(.7+.5*n2+.5*n3))
    alb=alb+s*(np.clip(t,0,1)*.8+np.exp(-(a/(R*2.2))**2))
rays(-43,-11,43,1700,17,.30,1); rays(9.6,-20,46,520,14,.26,2); rays(8,-38,16,330,11,.24,3); rays(23.7,-47.4,20,260,9,.42,4); rays(16,47,14,280,7,.24,5); rays(-9,61,66,260,9,.12,6); rays(-32,54,37,330,9,.18,7); rays(4,61,20,200,6,.14,8)
a=ang(-43,-11); alb-=.10*np.exp(-((a-62)/14)**2)
H=H+9*n2+5*n3; g=1737.4*2/N; gy,gx=np.gradient(H,g); f=np.clip(Z,.25,1); nx,ny=-gx*f*2.2,gy*f*2.2
img=np.ones((N,N,4),'f4'); img[...,0]=np.clip(alb,0.08,1); img[...,1]=np.clip(.5+nx/1.7,0,1); img[...,2]=np.clip(.5+ny/1.7,0,1)
out=sys.argv[-1]; im=bpy.data.images.new('m',N,N,float_buffer=False); im.colorspace_settings.name='Non-Color'; im.pixels.foreach_set(img[::-1].ravel()); im.update(); im.file_format='WEBP'; im.filepath_raw=out; im.save(filepath=out,quality=94); print('saved',N)
im.file_format='PNG'; im.save(filepath=out.replace('.webp','.png'))
