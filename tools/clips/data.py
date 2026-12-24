import numpy as np, tifffile, re, sys, os, zipfile, struct
M='../site-clone/'
for f in ('positive_cells','cells_stack','cells_movie'):
    a=tifffile.imread(M+'examples/'+f+'.tif'); print(f,a.shape,a.dtype,a.min(),a.max())
# an ND2 file with the content of the computed stack, written by the program's own test writer
t=open(M+'tests/make_samples.py').read(); st=tifffile.imread(M+'examples/cells_stack.tif')  # Z C Y X
if st.ndim==4 and st.shape[0]==2: st=st.transpose(1,0,2,3)
Z,C,H,W=st.shape
t=t[:t.index("nd2('multi.nd2'")].replace('H, W = 96, 128',f'H, W = {H}, {W}').replace("'dCalibration': 0.108","'dCalibration': 0.5")
t=t.replace("['GCaMP7s', 'mScarlet-3I', 'DIC']","['mCherry','GFP','DIC']").replace('[0x00FF00, 0x0000FF, 0xFFFFFF]','[0xC800FF, 0x00FF00, 0xFFFFFF]')
sys.argv=['x','data/microscope','--nd2-only']; g={}; exec(t,g); g['cells']=lambda tt,z,c,**k: st[z,c].astype(np.uint16); g['nd2']('synthetic_stack.nd2',1,1,Z,C,'Z'); os.remove('data/microscope/synthetic_stack.nd2.ref.npz')
# six computed stainings
pc=tifffile.imread(M+'examples/positive_cells.tif'); C,H,W=pc.shape; y,x=np.mgrid[:H,:W]
for i,(n,share) in enumerate([('control_1',.25),('control_2',.31),('control_3',.27),('treated_1',.58),('treated_2',.66),('treated_3',.6)]):
    r=np.random.default_rng(40+i); N=46+int(r.integers(0,12)); pts=[]
    while len(pts)<N:
        p=r.uniform(14,[W-14,H-14]); 
        if all(np.hypot(*(p-q))>21 for q in pts): pts.append(p)
        elif r.random()<.002: break
    im=[np.full((H,W),100.) for _ in range(2)]; pos=r.permutation(len(pts))<round(share*len(pts))
    for q,k in zip(pts,pos):
        a,b,th=r.uniform(6,8),r.uniform(5,7),r.uniform(0,3.1); u=(x-q[0])*np.cos(th)+(y-q[1])*np.sin(th); v=-(x-q[0])*np.sin(th)+(y-q[1])*np.cos(th)
        s=1/(1+np.exp((np.hypot(u/a,v/b)-1)*7)); im[0]+=s*r.uniform(700,1100); im[1]+=s*(r.uniform(600,1300) if k else r.uniform(0,60))
    out=[r.poisson(k).astype(np.uint16) for k in im]
    tifffile.imwrite(f'data/staining/synthetic_{n}.tif',np.array(out),imagej=True,resolution=(4,4),metadata={'axes':'CYX','unit':'um'}); print(n,len(pts),pos.sum())
tifffile.imwrite('data/fiji/x.tif',np.zeros((2,2),np.uint8)) if 0 else None
