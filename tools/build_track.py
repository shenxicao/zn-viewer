# The tracking demo: a computed movie of three cells whose paths are known, and the unchanged functions with which the program follows a cell.
# python3 build_track.py MAIN_FOLDER THIS_FOLDER
import sys,re,gzip,json,numpy as np
from take import take
src,out=sys.argv[1:3]; rng=np.random.default_rng(8); T,N=60,240; s=np.linspace(0,1,T); y,x=np.mgrid[:N,:N]
t2=2*np.pi
paths=[(38+165*s,58+27*np.sin(t2*s*1.15)),                                   # swims along a wave
       (72+34*np.cos(-t2*1.12*s-2.2),170+34*np.sin(-t2*1.12*s-2.2)),         # swims in a circle
       (172+30*np.sin(t2*s*.8+.4),212-92*s)]                                 # swims up in a bend
fine=np.linspace(0,1,T*20-19); cells=[]
for k,(px,py) in enumerate(paths):
    a=np.unwrap(np.arctan2(np.gradient(py),np.gradient(px))); cells.append([px,py,a])
film=[]
for t in range(T):
    im=np.zeros((N,N))
    for px,py,a in cells:
        u,v=(x-px[t])*np.cos(a[t])+(y-py[t])*np.sin(a[t]),-(x-px[t])*np.sin(a[t])+(y-py[t])*np.cos(a[t]); v=v-.012*u**2
        im+=500*np.exp(-((u/17)**2+(v/6)**2)**2)+900*np.exp(-((u-11)**2+v**2)/14)+500*np.exp(-((u+9)**2+(v-2)**2)/8)   # the body of the sample swimming_cell.tif
    im*=.16*np.exp(-t/75); film.append(np.clip(np.rint(rng.normal(12+im,.35*np.sqrt(12+im))),0,255))      # the light fades to less than half
film=np.array(film,np.uint8)
d=min(np.hypot(cells[i][0]-cells[j][0],cells[i][1]-cells[j][1]).min() for i in range(3) for j in range(i))
print('largest',film.max(),'closest cells',round(d,1),'px; fastest',round(max(np.hypot(np.diff(c[0]),np.diff(c[1])).max() for c in cells),2),'px, most turn',round(max(np.degrees(np.abs(np.diff(c[2])).max()) for c in cells),1))
open(out+'/track.bin','wb').write(gzip.compress(film.tobytes(),9,mtime=0))
truth=[[[round(float(c[0][t])+.5,2),round(float(c[1][t])+.5,2),round(float(np.degrees(c[2][t])),2)] for t in range(T)] for c in cells]
ver=re.search(r'"version": "([^"]+)"',open(src+'/package.json').read())[1]; L=open(src+'/src/tracking.js').read().split('\n')
code='\n'.join(take(n,L) for n in ['trkImage','trkGrid','trkSample','trkNormalize','trkScore','trkStep','trkStep1','trkRefine','trkFollow','trkDefaults'])
open(out+'/track.js','w').write(f'''// Following a cell in ZN Viewer {ver}: functions of src/tracking.js, copied without changes by tools/build_track.py.
window.track = (() => {{
{code}
return {{ trkImage, trkFollow, trkDefaults, trkSample }};
}})();
// the computed cells: x, y (pixels) and direction (degrees) in every image
window.trackTruth = {json.dumps(truth,separators=(',',':'))};
''')
