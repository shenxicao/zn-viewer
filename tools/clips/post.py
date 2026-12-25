import json,os,sys,subprocess,numpy as np
from PIL import Image,ImageDraw,ImageFont
W,H,F=1200,750,25
name=sys.argv[1]; prev=len(sys.argv)>2; O=os.environ.get('ZN_OUT','out')+'/'; d=O+name+'/'; segs=json.load(open(d+'segs.json')); cache={}
z=[i for i,s in enumerate(segs) if s['dur']==80]; keep=set(z[::max(1,len(z)//12)]); segs=[s for i,s in enumerate(segs) if s['dur']!=80 or i in keep]
if name=='published':
    for s in segs: s['dur']*=.88
def pic(n):
    if n not in cache:
        if len(cache)>4: cache.pop(next(iter(cache)))
        cache[n]=Image.open(d+n).convert('RGB')
    return cache[n]
ease=lambda t:t*t*(3-2*t)
A=[(0,0),(0,17),(4,13.2),(6.8,19.2),(9.4,18.1),(6.7,12.2),(12.2,12.2)]
def pointer(im,x,y,press):
    s=1.75;k=4;L=Image.new('RGBA',(110*k,110*k),(0,0,0,0));g=ImageDraw.Draw(L);o=40*k
    if press: g.ellipse([o-24*k,o-24*k,o+24*k,o+24*k],fill=(110,163,255,110),outline=(159,193,255,230),width=2*k)
    P=[(o+a*s*k,o+b*s*k) for a,b in A];g.polygon(P,fill=(15,18,24,255));g.line(P+[P[0]],fill=(255,255,255,255),width=int(2.2*k),joint='curve')
    L=L.resize((110,110),Image.LANCZOS);im.paste(L,(int(x-40),int(y-40)),L)
font=ImageFont.truetype('/System/Library/Fonts/SFNS.ttf',27)
try: font.set_variation_by_name('Semibold')
except Exception: pass
def frames():
    last=None;key=None;t=0.;end=0.;i=0
    for s in segs:
        a=end;end+=s['dur']/1000
        while i/F<end:
            u=ease(min(1,max(0,(i/F-a)/max(1e-6,end-a))));lin=(i/F-a)/max(1e-6,end-a);v=lin if s['press'] else u
            m=[p+(q-p)*u for p,q in zip(s['m0'],s['m1'])];c=[p+(q-p)*v for p,q in zip(s['c0'],s['c1'])];k=(s['img'],*[round(z,2) for z in m+c],s['press'],s['cap'])
            if k!=key:
                src=pic(s['img']);r=src.width/1280;w=m[2]*r;box=(m[0]*r,m[1]*r,m[0]*r+w,m[1]*r+w*H/W)
                im=src.resize((W,H),Image.LANCZOS,box=(max(0,box[0]),max(0,box[1]),min(src.width,box[2]),min(src.height,box[3])))
                q=W/m[2];pointer(im,(c[0]-m[0])*q,(c[1]-m[1])*q,s['press'])
                last=im;key=k
            yield last;i+=1
if prev:
    # one picture for each still moment
    out=[];seen=None
    t=0
    for s in segs:
        if s['dur']>=700: out.append(s);seen=s['img']
    n=len(out);cols=3;T=Image.new('RGB',(cols*650,((n+2)//3)*410),'#444')
    for j,s in enumerate(out):
        src=pic(s['img']);r=src.width/1280;m=s['m1'];w=m[2]*r;im=src.resize((640,400),Image.LANCZOS,box=(m[0]*r,m[1]*r,min(src.width,m[0]*r+w),min(src.height,m[1]*r+w*.625)));T.paste(im,((j%3)*650,(j//3)*410))
    T.save('prev-'+O[:-1]+'-'+name+'.png');sys.exit()
P=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(F),'-i','-','-an','-c:v','libx264','-preset','veryslow','-tune','animation','-crf','25','-pix_fmt','yuv420p','-movflags','+faststart',f'{O}{name}.mp4'],stdin=subprocess.PIPE)
n=0
for f in frames(): P.stdin.write(f.tobytes());n+=1;last=f
P.stdin.close();P.wait();last.save(f'{O}{name}.png')
t=0;st=[]
for s in segs:
    if s['cap'] and (not st or st[-1][1]!=s['cap']): st.append([round(t,2),s['cap']])
    t+=s['dur']/1000
json.dump(st,open(f'{O}{name}.json','w'),ensure_ascii=False);print(name,n/F,'s')
