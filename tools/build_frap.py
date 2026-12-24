# The FRAP demo: a computed movie whose half-times are known, and the unchanged code of the add-on "FRAP recovery".
# python3 build_frap.py MAIN_FOLDER THIS_FOLDER
import sys,re,gzip,json,numpy as np
from scipy.ndimage import gaussian_filter as G
src,out=sys.argv[1:3]; rng=np.random.default_rng(21); T,N,B=90,144,10; y,x=np.mgrid[:N,:N]+.5
tex=G(rng.normal(size=(N,N)),3.2); tex/=tex.std(); im=np.zeros((N,N))
cells=[(43,46,29,24,.5),(102,58,25,29,-.4),(58,108,34,20,.12)]          # two bleached cells and one that is left alone
for cx,cy,a,b,w in cells:
    u,v=(x-cx)*np.cos(w)+(y-cy)*np.sin(w),-(x-cx)*np.sin(w)+(y-cy)*np.cos(w); r=np.hypot(u/a,v/b); im=np.maximum(im,150*(r<=1)*(1-.22*r**2))
im=G(im,1.3)*(1+.055*tex)
spots=[dict(name='A',x=40,y=47,r=9,start=.22,half=4,mobile=.45),dict(name='B',x=104,y=60,r=9,start=.22,half=12,mobile=.85)]
film=[]
for t in range(T):
    f=im.copy()
    if t>=B:
        for s in spots:
            level=s['start']+s['mobile']*(1-s['start'])*(1-2**(-(t-B)/s['half']))
            f*=1-(1-level)*G((np.hypot(x-s['x'],y-s['y'])<=s['r']).astype(float),.7)
    f*=np.exp(-t/170)                                                     # every image also bleaches the whole field a little
    film.append(np.clip(np.rint(rng.normal(10+f,.42*np.sqrt(10+f))),0,255))
film=np.array(film,np.uint8); data=gzip.compress(film.tobytes(),9,mtime=0); open(out+'/frap.bin','wb').write(data); print(len(data),'bytes, largest',film.max())
code=open(src+'/addons/frap-recovery.js').read(); ver=re.search(r'"version": "([^"]+)"',code)[1]
regions=dict(ref=dict(x=58,y=108,rx=22,ry=11),bkg=dict(x=126,y=122,rx=12,ry=12))
open(out+'/frap.js','w').write('// addons/frap-recovery.js, version '+ver+', copied without changes by tools/build_frap.py.\nwindow.frap = (() => {\n'+code+'\nreturn { run, check };\n})();\n// the computed spots with their true half-time (s) and mobile fraction, and the two fixed regions\nwindow.frapTruth = '+json.dumps(spots,separators=(',',':'))+';\nwindow.frapRegions = '+json.dumps(regions,separators=(',',':'))+';\n')
