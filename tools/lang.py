# Makes the page of every language from index.html and lang/CODE.json: CODE.html, demo.CODE.js, clips.CODE.js.
# The visit counter (oaiq) stays on the English page only.
# python3 lang.py THIS_FOLDER          writes the pages; stops and names every sentence without a translation
# python3 lang.py THIS_FOLDER --list   prints every sentence of the English page
import sys,re,json,glob,os,hashlib
D=sys.argv[1].rstrip('/')+'/'; SITE='https://shenxicao.github.io/zn-viewer/'
GLOBE='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M2.8 12h18.4M12 2.8c5 5.4 5 13 0 18.4M12 2.8c-5 5.4-5 13 0 18.4"/></svg>'
INLINE={'a','b','i','small','output'}; ATTR=r'\b(aria-label|alt|data-l)="([^"]*)"'; LETTER=re.compile(r'[A-Za-z]{2}')
read=lambda f:open(D+f,encoding='utf-8').read()
def write(f,s): open(D+f,'w',encoding='utf-8').write(s)
def tag(t): m=re.match(r'<(/?)([A-Za-z0-9]+)',t); return (m[2].lower(),bool(m[1])) if m else ('!',False)
def pieces(run): # a run of text and inline tags; splits it where only whole elements stand side by side, and unwraps single elements
    while run and not run[0].strip(): yield run[0]; run=run[1:]
    tail=[]
    while run and not run[-1].strip(): tail.insert(0,run[-1]); run=run[:-1]
    if run:
        parts=[]; depth=0; cur=[]; bare=False
        for t in run:
            if t.startswith('<img'): parts.append([t]) if not depth else cur.append(t)
            elif t.startswith('<'):
                n,end=tag(t); cur.append(t); depth+=-1 if end else 1
                if depth==0: parts.append(cur); cur=[]
            elif depth: cur.append(t)
            elif t.strip(): bare=True; break
            else: parts.append([t])
        if bare or cur: yield run
        else:
            for p in parts:
                if len(p)==1: yield p[0]
                else:
                    yield p[0]; yield from pieces(p[1:-1]); yield p[-1]
    yield from tail
def short(run): # tags with attributes become <a1>, <a2>; the translation may move them
    out=''; kept={}; stack=[]; n=0
    for t in run:
        if not t.startswith('<'): out+=t; continue
        name,end=tag(t)
        if name=='img': n+=1; kept['img'+str(n)]=(t,name); out+='<img'+str(n)+'>'; continue
        if end: out+='</'+stack.pop()+'>'
        else:
            k=name
            if ' ' in t: n+=1; k=name+str(n)
            kept[k]=(t,name); stack.append(k); out+='<'+k+'>'
    return re.sub(r'\s+',' ',out).strip(),kept
def page(html,tr):
    skip=None; run=[]; out=[]
    def flush():
        for p in pieces(run):
            if isinstance(p,str): out.append(p); continue
            key,kept=short(p)
            if not LETTER.search(re.sub('<[^>]*>','',key)): out.append(''.join(p)); continue
            s=tr(key)
            for k,(full,name) in kept.items():
                if ' ' in full and s.count('<'+k+'>')!=1: problems.append('tag <'+k+'> missing in: '+s)
                s=s.replace('<'+k+'>',full).replace('</'+k+'>','</'+name+'>')
            out.append(s)
        run.clear()
    for t in re.split(r'(<!--.*?-->|<[^>]+>)',html,flags=re.S):
        if not t: continue
        if t.startswith('<'):
            n,end=tag(t)
            if skip:
                out.append(t)
                if end and n==skip: skip=None
                continue
            t=re.sub(ATTR,lambda m:m[1]+'="'+(tr(m[2]) if LETTER.search(m[2]) else m[2])+'"',t)
            if n=='meta' and re.search(r'(name="description"|og:title|og:description)',t): t=re.sub(r'content="([^"]*)"',lambda m:'content="'+tr(m[1])+'"',t)
            if (n in INLINE or n=='img') and 'data-keep' not in t: run.append(t); continue
            flush(); out.append(t)
            if n in ('script','style','pre') and not end: skip=n
        elif skip: out.append(t)
        else: run.append(t)
    flush(); return ''.join(out)
problems=[]
codes=sorted(os.path.basename(f)[:-5] for f in glob.glob(D+'lang/*.json')); L={c:json.loads(read('lang/'+c+'.json')) for c in codes}
def links(here): # the menu behind the globe in the header; it works without scripts
    all_=[('en','English','en','./')]+[(c,L[c]['name'],L[c]['html'],c+'.html') for c in codes]; now=next(x for x in all_ if x[0]==here)
    return f'<div id="langs"><details><summary title="Language / 语言">{GLOBE}<span lang="{now[2]}">{now[1]}</span></summary><ul>'+''.join(f'<li><a href="{u}" lang="{h}" hreflang="{h}"'+(' aria-current="true"' if c==here else '')+f'>{n}</a></li>' for c,n,h,u in all_)+'</ul></details></div>'
en=read('index.html')
if '--list' in sys.argv:
    seen=[]; page(re.sub(r'<div id="langs">.*?</div>','<langs>',en),lambda k:(k in seen or seen.append(k)) and k or k); print('\n'.join(seen)); sys.exit()
SPAN=r'<div id="langs">.*?</div>'
en=re.sub(SPAN,lambda m:links('en'),en); write('index.html',en)
code=lambda s:hashlib.sha256(s.encode()).hexdigest()[:8]
for c in codes:
    P=L[c]; used=set(); missing=[]
    def tr(k):
        if k in P['page']: used.add(k); return P['page'][k]
        if k in P['same']: used.add(k); return k
        missing.append(k); return k
    s=page(re.sub(SPAN,'<langs>',re.sub(r'<script>(?:(?!</script>).)*oaiq.*?</script>\n','',en,flags=re.S)),tr).replace('<langs>',links(c))
    s=s.replace('<html lang="en">','<html lang="'+P['html']+'">').replace('rel="canonical" href="'+SITE,'rel="canonical" href="'+SITE+c+'.html').replace('og:url" content="'+SITE,'og:url" content="'+SITE+c+'.html')
    old=[k for k in list(P['page'])+P['same'] if k not in used]; js={}
    for f in ('demo','clips'): js[f]=read(f+'.js')
    for a,b in sorted(P['script'].items(),key=lambda x:-len(x[0])): # longest first
        if not any(a in v for v in js.values()): old.append('script: '+a)
        for f in js: js[f]=js[f].replace(a,b)
    a="SITE + (/calcium|own/.test(shown) ? '#' + shown : shown + '/')"; assert a in js['demo']; js['demo']=js['demo'].replace(a,"SITE + '"+c+".html#' + shown").replace('copy(e.currentTarget, SITE)',"copy(e.currentTarget, SITE + '"+c+".html')")
    left=[]
    for f,v in js.items():
        for m in re.finditer(r"'((?:[^'\\\n]|\\.)*)'",v):
            if re.search(r"[A-Za-z]{2,} [a-z]|^ ?[A-Z][a-z]{2,}",m[1]) and not re.search('[^\x00-\u2fff]',m[1]) and m[1] not in P['script_same']: left.append(m[1])
        write(f'{f}.{c}.js',v); s,k=re.subn(f'"{f}\\.js(\\?v=\\w+)?"',f'"{f}.{c}.js?v={code(v)}"',s); assert k==1,f
    for n,times in P.get('clips',{}).items(): # recordings made in this language, with the start time of every step
        i=s.index('clips/'+n+'.mp4'); j=s.index('</ol>',i); part=s[i:j]
        for k in ('mp4','webp'): part=re.sub(rf'clips/{n}\.{k}(\?v=\w+)?',f'clips/{c}/{n}.{k}?v='+hashlib.sha256(open(D+f'clips/{c}/{n}.{k}','rb').read()).hexdigest()[:8],part)
        if len(re.findall('data-t=',part))!=len(times): problems.append(f'{c}: steps of the recording {n}'); continue
        t=iter(times); s=s[:i]+re.sub(r'data-t="[^"]*"',lambda m:f'data-t="{next(t)}"',part)+s[j:]
    write(c+'.html',s)
    for name,x in (('no translation',missing),('no longer on the page',old),('English left in the scripts',left)): problems+=[f'{c}: {name}: {y}' for y in x]
if problems: print('\n'.join(problems)); sys.exit(1)
print('languages:',', '.join(codes) or 'none')
