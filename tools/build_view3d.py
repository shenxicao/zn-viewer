# The 3D demo: a computed two-channel stack whose content is known, and the unchanged functions of the program's 3D view.
# python3 build_view3d.py MAIN_FOLDER THIS_FOLDER
import sys,re,gzip,numpy as np
from scipy.ndimage import gaussian_filter as G
src,out=sys.argv[1:3]; rng=np.random.default_rng(5)
NX,NY,NZ=128,128,88                                  # voxels of 1 x 1 x 1 um
z,y,x=np.mgrid[:NZ,:NY,:NX].astype(np.float32); C=np.array([NX/2,NY/2,NZ/2])
X,Y,Zc=x-C[0],y-C[1],z-C[2]
rad=lambda v:35*np.sqrt(np.clip(1-((v+0)/60)**2,.02,1))*(1-.004*v) # radius of the club-shaped piece of tissue at height v
glow=np.zeros((NZ,NY,NX),np.float32); label=np.zeros_like(glow)
# scales: thin plates that lie on the surface like roof tiles and glow in both channels
for row,v in enumerate(np.arange(-56,56,8.5)):
    R=float(rad(v)); n=max(3,int(round(2*np.pi*R/11.5)))
    for k in range(n):
        a=2*np.pi*(k+.5*(row%2)+rng.uniform(-.16,.16))/n; h=v+rng.uniform(-2,2); L=rng.uniform(9,12.5); W=rng.uniform(4.4,6); lift=rng.uniform(.1,.28)
        d=np.array([np.cos(a),0,np.sin(a)]); s=np.array([-np.sin(a),0,np.cos(a)]); R=float(rad(h))
        slope=np.clip((float(rad(h+3))-float(rad(h-3)))/6,-1.6,1.6); l=np.array([0,1,0])+d*(slope+lift)+s*rng.uniform(-.18,.18); l/=np.linalg.norm(l)
        nrm=np.cross(l,s); c=d*(R+1.8)+np.array([0,h,0]); P=[X-c[0],Y-c[1],Zc-c[2]]
        p=sum(P[i]*l[i] for i in range(3)); q=sum(P[i]*s[i] for i in range(3)); t=sum(P[i]*nrm[i] for i in range(3))
        w=W*np.sqrt(np.clip(1-(p/L)**4,0,1))*(.86+.14*p/L); m=(np.abs(p)<L)&(np.abs(q)<w)&(np.abs(t+q*q/(2*max(R,9)))<1.25)
        ribs=.74+.26*np.cos(q*2.4); glow[m]=np.maximum(glow[m],(rng.uniform(130,235)*ribs)[m])
def ball(c,r,v):
    m=((X-c[0])/r[0])**2+((Y-c[1])/r[1])**2+((Zc-c[2])/r[2])**2<=1; label[m]=np.maximum(label[m],v)
def tube(p,r,v):
    for a,b in zip(p[:-1],p[1:]):
        for f in np.linspace(0,1,max(2,int(np.linalg.norm(b-a)*1.5))): ball(a+(b-a)*f,(r,r,r),v)
# seven labeled cells inside, each with a process to the surface and one to the common bundle; only channel 1 sees them
CELLS=[(-15,-30,3),(13,-25,-9),(-2,-13,13),(-18,-3,-8),(17,3,6),(0,14,-15),(-9,20,9)]
for i,c in enumerate(CELLS):
    c=np.array(c,float); v=rng.uniform(105,135); ball(c,(5.2,6.4,5.2),v)
    o=np.array([c[0],0,c[2]]); o/=np.linalg.norm(o); e=o*(float(rad(c[1]-9))-5)+np.array([0,c[1]-9,0]); tube([c,(c+e)/2+rng.normal(0,1.2,3),e],1.3,v*.8)
    tube([c,c*np.array([.45,1,.45])+np.array([0,13,0]),np.array([c[0]*.1,46,c[2]*.1])],1.1,v*.7)
# small nuclei that only channel 2 sees
other=np.zeros_like(glow); spots=[]
while len(spots)<16:
    v=rng.uniform(-38,34); a=rng.uniform(0,2*np.pi); q=rng.uniform(0,.72)*float(rad(v)); c=np.array([q*np.cos(a),v,q*np.sin(a)])
    if all(np.linalg.norm(c-np.array(o))>12 for o in CELLS) and all(np.linalg.norm(c-o)>9 for o in spots): spots.append(c)
for c in spots: m=(X-c[0])**2+(Y-c[1])**2+(Zc-c[2])**2<=9.5; other[m]=rng.uniform(75,110)
psf=(1.1,.7,.7); glow=G(glow,psf); label=G(label,psf); other=G(other,psf); body=G((X*X+Zc*Zc<rad(Y)**2).astype(np.float32),2)*.5
r=G(rng.normal(size=glow.shape),6); r/=r.std()
a=8+body+label+other*.04+glow*.85*(1+.04*r); b=8+body+label*.04+glow+other
st=np.stack([rng.normal(v,.2*np.sqrt(v)) for v in (a,b)]); st=np.clip(np.rint(st),0,255).astype(np.uint8)
print('largest',st.max(),'saturated',(st==255).sum())
open(out+'/stack.bin','wb').write(gzip.compress(st.tobytes(),9,mtime=0))
np.savez_compressed(sys.argv[3],glow=glow,label=label,other=other,st=st) if len(sys.argv)>3 else None

want={'state.js':['COLORS'],'display.js':['percentiles'],
'zn_3d.js':['V3','v3I','v3Mul','v3Ry','v3Rx','v3Trans','v3BgKey','v3Shown','v3Voxel','v3Size','v3GL','v3Prog','v3Free','v3Bin','v3Load','v3Step','v3Tex2','v3White','v3None','v3Render','v3Density'],
'zn_3dseg.js':['G3','G3_PAL','g3Dims','g3Reset','g3Active','g3Tick','g3Read','g3Read1','g3Label','g3VoxUm','g3State','g3Med','g3AF','g3AFRange','g3AFOff','g3Again']}
def take(name,lines):
    i=next(i for i,l in enumerate(lines) if re.match(r'(async )?function '+name+r'\(|const '+name+r' =',l)); j=i
    if not re.search(r'[;}]\s*(//.*)?$',lines[i]) or lines[i].rstrip().endswith('{'):
        j=next(j for j in range(i+1,len(lines)) if re.match(r'\};?\s*$',lines[j]) and '\n'.join(lines[i:j+1]).count('`')%2==0)
    return '\n'.join(lines[i:j+1])
ver=re.search(r'"version": "([^"]+)"',open(src+'/package.json').read())[1]
code='\n'.join(f'// src/{f}\n'+'\n'.join(take(n,open(f'{src}/src/{f}').read().split('\n')) for n in ns) for f,ns in want.items())
open(out+'/view3d.js','w').write(f'''// The 3D view of ZN Viewer {ver}: functions copied without changes by tools/build_view3d.py. The lines before the first
// file name stand in for the rest of the program.
window.view3d = (() => {{
const none = () => {{}}, $ = () => ({{}}), store = {{ get: (k, d) => d }}, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const toast = none, v3Msg = none, syncSliders = none, drawHist = none, drawLuts = none, v3UI = none, g3Find = none, v3Dark = none, v3Specks = none, v3Close = () => {{ V3.on = false; }};
const NX = {NX}, NY = {NY}, NZ = {NZ}, PC = {{ z0: 0, z1: NZ - 1 }}; let stack = null;
const S = {{ t: 0, h: {{ nx: NX, ny: NY, nz: NZ, dx: 1, dy: 1, dz: 1, px: {{ name: 'uint8', arr: Uint8Array }}, sec: (c, z) => c * NZ + z }},
  ch: ['Green', 'Magenta'].map((color, i) => ({{ i, on: true, label: 'Channel ' + (i + 1), color, w: 500, min: 0, max: 255, dmin: 0, dmax: 255 }})) }};
const readSections = async (h, list) => list.map(k => stack.subarray(k * NX * NY, (k + 1) * NX * NY));
{code}
return {{ S, V3, G3, v3I, v3Mul, v3Rx, v3Ry, v3Load, v3Render, v3Size, g3AF, g3AFOff, g3State, use: d => {{ stack = d; }} }};
}})();
''')
