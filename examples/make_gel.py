"""Write gel.tif, a computed gel picture with 8 lanes. python3 make_gel.py gel.tif"""
import numpy as np,tifffile,sys
r=np.random.default_rng(1);h,w=700,900;y,x=np.mgrid[:h,:w];im=1500+r.normal(0,60,(h,w))+600*np.exp(-((y-350)/500)**2)
def band(cx,cy,a): 
    global im; im+=a*np.exp(-(np.abs(x-cx)/32)**6-((y-cy)/5)**2)
L=[90+103*i for i in range(8)]
for bp in [10000,8000,6000,5000,4000,3000,2500,2000,1500,1000,750,500,250]: band(L[0],620-250*np.log10(bp/250)*1.35,14000 if bp in(3000,1000) else 7000)
for i,cx in enumerate(L[1:]):
    if i!=3: band(cx,300+20*(i%3),20000)
    if i in(1,5): band(cx,480,9000)
tifffile.imwrite(sys.argv[1],im.clip(0,65535).astype('uint16'))
