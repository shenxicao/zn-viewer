# Last step before a push: puts a short code of each file's content behind its name, so that a browser never mixes a kept old file with a new page.
# python3 stamp.py THIS_FOLDER
import sys,re,hashlib
d=sys.argv[1]+'/'; code=lambda f:hashlib.sha256(open(d+f,'rb').read()).hexdigest()[:8]
def put(page,names,quote):
    s=open(d+page).read()
    for n in names:
        s,k=re.subn(quote+re.escape(n)+r'(\?v=\w+)?'+quote,lambda m:m[0][0]+n+'?v='+code(n)+m[0][0],s); assert k,(page,n)
    open(d+page,'w').write(s)
put('demo.js',['cells.js','cells.bin','frap.js','frap.bin','view3d.js','stack.bin','track.js','track.bin','gel.js','gel.tif'],"'")
put('index.html',['style.css','measure.js','demo.js','clips.js']+[f'clips/{n}.{k}' for n in ('open','stimuli','electro','fiji','folder','find','published','vr','follow','figure','animals','hash','page') for k in ('mp4','webp')]+[f'ba/{n}-{k}.webp' for n in ('deep','sharp','noise','drift','noisy','cells') for k in 'ab'],'"')
for p,h in [('3d','3d'),('track','track'),('gel','gel'),('cells','cells'),('frap','frap'),('verify','verify')]:
    f=p+'/index.html'; s=open(d+f).read(); s,k=re.subn(r'\.\./(\?v=\w+)?#'+h,'../?v='+code('index.html')+'#'+h,s); assert k==2,p; open(d+f,'w').write(s)
# "What is new" shows three versions: the newest open, two folded. Older ones leave the page and stay behind the link to all versions.
s=open(d+'index.html').read(); s=s[s.index('id="new"'):]; s=s[:s.index('</section>')]; v=re.findall(r'<details( open)?>',s)
if len(v)>3 or v[:1]!=[' open'] or ' open' in v[1:]: sys.exit('What is new: show three versions at most, only the newest open; take the oldest out')
import subprocess
sys.exit(subprocess.call([sys.executable,__file__.replace('stamp.py','lang.py'),sys.argv[1]])) # the pages in other languages follow the English one
