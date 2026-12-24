# The sample movie examples/cells_movie.tif without loss, in 16 squares of 48 x 48 pixels, so that the page loads only
# what a dragged circle needs. python3 build_movie.py MAIN_FOLDER THIS_FOLDER
import sys,os,json,gzip,numpy as np,tifffile
src,out=sys.argv[1:3]; os.makedirs(out+'/movie',exist_ok=True)
a=tifffile.imread(src+'/examples/cells_movie.tif').astype(int); T,H,W=a.shape
for j in range(4):
    for i in range(4):
        p=a[:,j*48:j*48+48,i*48:i*48+48].reshape(T,-1).T          # pixel, time
        m=np.median(p,1).astype(int); r=p-m[:,None]; z=np.where(r>=0,2*r,-2*r-1)
        b=m.astype('<u2').tobytes()+(z&255).astype('u1').tobytes()+(z>>8).astype('u1').tobytes()
        open(f'{out}/movie/{j*4+i}.bin','wb').write(gzip.compress(b,9,mtime=0))
b=[r for r in json.load(open(src+'/examples/cells_movie.tif.rois.json'))['rois'] if r['background']][0]
y,x=np.mgrid[:H,:W]; k=(abs(x+.5-b['x'])<=b['half_width'])&(abs(y+.5-b['y'])<=b['half_height'])
open(out+'/movie/background.bin','wb').write(a[:,k].mean(1).astype('<f8').tobytes())
