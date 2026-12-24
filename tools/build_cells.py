# The counting demo: a computed image whose answer is known, and the unchanged code of the add-on "Percentage of positive cells".
# python3 build_cells.py MAIN_FOLDER THIS_FOLDER
import sys,re,json,numpy as np
from scipy.ndimage import gaussian_filter as G
src,out=sys.argv[1:3]; rng=np.random.default_rng(12); N=300
y,x=np.mgrid[:N,:N]; cells=[]
while len(cells)<52:
    cx,cy=rng.uniform(19,N-19,2); r=rng.uniform(8.5,12.5)
    if all(np.hypot(cx-c[0],cy-c[1])>r+c[2]+5 for c in cells): cells.append((cx,cy,r))
nuc=np.zeros((N,N)); mark=np.zeros((N,N)); truth=[]
tex=G(rng.normal(size=(N,N)),2.2); tex/=tex.std()
for k,(cx,cy,r) in enumerate(cells):
    e,a=rng.uniform(.78,1),rng.uniform(0,np.pi)
    u,v=(x-cx)*np.cos(a)+(y-cy)*np.sin(a),-(x-cx)*np.sin(a)+(y-cy)*np.cos(a)
    m=(u/r)**2+(v/(r*e))**2<=1
    pos=k<20                                   # 20 of the 52 cells carry the marker
    level=rng.lognormal(np.log(330),.33) if pos else rng.lognormal(np.log(95),.38)
    nuc[m]=rng.uniform(700,1100); mark[m]=level; truth.append([round(cx+.5,1),round(cy+.5,1),int(pos)])
nuc=G(nuc,1.1)*(1+.1*tex); mark=G(mark,1.1)*(1+.12*np.roll(tex,40,0))
haze=G(rng.normal(size=(N,N)),45); haze=(haze-haze.min())/np.ptp(haze)
a=np.stack([rng.poisson(np.clip(60+nuc,0,None)),rng.poisson(np.clip(50+18*haze+mark,0,None))]).astype('<u2')
open(out+'/cells.bin','wb').write(a.tobytes())
code=open(src+'/addons/positive-cells.js').read(); ver=re.search(r'"version": "([^"]+)"',code)[1]
open(out+'/cells.js','w').write('// addons/positive-cells.js, version '+ver+', copied without changes by tools/build_cells.py.\nwindow.positiveCells = (() => {\n'+code+'\nreturn run;\n})();\n// centers of the computed cells, and whether each one carries the marker (1) or not (0)\nwindow.cellTruth = '+json.dumps(truth,separators=(',',':'))+';\n')
