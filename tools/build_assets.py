import sys,json,numpy as np,tifffile
from PIL import Image
src,out=sys.argv[1:3]
a=tifffile.imread(src+'/examples/cells_movie.tif').astype(float)
R=json.load(open(src+'/examples/cells_movie.tif.rois.json'))['rois']
y,x=np.mgrid[:192,:192]
def mask(r):
    # centers may follow either pixel convention; both are tried by the caller
    dx,dy=x+OFF-r['x'],y+OFF-r['y']
    if r['shape']=='oval': return (dx/r['half_width'])**2+(dy/r['half_height'])**2<=1
    return (abs(dx)<=r['half_width'])&(abs(dy)<=r['half_height'])
ref={1:(71.24,64.22),2:(73.53,51.5),3:(72.26,58.24),4:(30.99,61.12),5:(1.49,1.25),6:(43.18,44.17),7:(38.11,56.95),8:(37.69,59.43),9:(67.8,68.59)}
for OFF in (.5,0):
    bg=[r for r in R if r['background']][0]; b=a[:,mask(bg)].mean(1); cells=[]; worst=0
    for i,r in enumerate([r for r in R if not r['background']],1):
        f=a[:,mask(r)].mean(1)-b
        A=100*(f/f[30:40].mean()-1)
        # response matrix: local F0 = 10 frames before each stimulus; window = stimulus + 3 s
        d=[100*(f[s:s+16].max()/f[s-10:s].mean()-1) for s in (40,90)]
        d2=[A[s:s+16].max() for s in (40,90)]
        print(OFF,r['name'],np.round(d,2),np.round(d2,2),ref[i])
        cells.append(dict(n=r['name'],x=r['x'],y=r['y'],r=r['half_width'],a=ref[i][0],b=ref[i][1],v=[round(float(q),1) for q in A]))
    if OFF==.5: keep=cells
json.dump(keep,open(out+'/cells.json','w'),separators=(',',':'))
lo,hi=180,np.percentile(a,99.9)
fr=(np.clip((a[::2]-lo)/(hi-lo),0,1)**.8*255).astype('uint8')
sheet=np.zeros((6*192,10*192),'uint8')
for i,f in enumerate(fr): sheet[i//10*192:i//10*192+192,i%10*192:i%10*192+192]=f
Image.fromarray(sheet).convert('RGB').save(out+'/img/movie.webp',quality=55,method=6)
I=lambda n:Image.open(src+f'/docs/images/{n}.png').convert('RGB')
k=2940/2551
def crop(n,box,w,o=None):
    im=I(n)
    if box: im=im.crop([int(v*k) for v in box])
    im=im.resize((w,round(im.height*w/im.width)),Image.LANCZOS); im.save(out+f'/img/{o or n}.webp',quality=84,method=6); print(o or n,im.size)
crop('gel',(437,243,1968,1456),1500); crop('3d',(540,75,2551,1225),1700)
crop('verify',(722,404,1830,1052),1200); crop('find',(652,252,1900,1204),1300)
im=Image.open(src+'/ZN_Viewer.png'); im.resize((192,192),Image.LANCZOS).save(out+'/img/icon.png'); im.resize((48,48),Image.LANCZOS).save(out+'/favicon.png')
# link preview, 1200 x 630
r=I('response'); c=Image.new('RGB',(1200,630),(15,18,24)); r=r.resize((1160,round(r.height*1160/r.width)),Image.LANCZOS); c.paste(r,(20,190)); 
from PIL import ImageDraw,ImageFont
f=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',52,index=1); g=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',27)
ic=im.convert('RGBA').resize((110,110),Image.LANCZOS); c.paste(ic,(40,42),ic); D=ImageDraw.Draw(c); D.text((172,44),'ZN Viewer',font=f,fill='white'); D.text((172,110),'Open microscope files, measure them, make the figure. Free.',font=g,fill=(190,200,215))
c.save(out+'/img/share.png',optimize=True)
