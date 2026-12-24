# The gel demo: a computed gel picture whose band sizes are known, and the unchanged modules of GelFigure that ZN Viewer contains.
# python3 build_gel.py MAIN_FOLDER THIS_FOLDER
import sys,re,io,json,numpy as np,tifffile
from scipy.ndimage import gaussian_filter as G,rotate
src,out=sys.argv[1:3]; rng=np.random.default_rng(4); H,W=640,640; y,x=np.mgrid[:H,:W].astype(float)
NL=8; X=[74+70*i for i in range(NL)]; bpy=lambda b:512-150*np.log10(b/250)-7*np.log10(b/250)**2       # migration, slightly curved
ladder=[(b,1 if b in (6000,3000,1000) else .5) for b in [10000,8000,6000,5000,4000,3500,3000,2500,2000,1500,1000,750,500,250]]
samples=[[(1500,.95)],[(800,.9)],[(1500,.6),(800,.7)],[],[(1500,.9)],[(800,1)],[(1500,.55),(800,.75)]]     # wild type, deletion, both, water (empty), and again
im=np.zeros((H,W))
for i,bands in enumerate([ladder]+samples):
    for b,a in bands: yy=bpy(b); im+=a*np.exp(-(np.abs(x-X[i])/21)**6-((y-yy-.004*(x-X[i])**2)/2.6)**2)
    well=np.exp(-(np.abs(x-X[i])/23)**8-((y-196)/3)**2); im+=.10*well+.03*np.exp(-(np.abs(x-X[i])/21)**6)*(y>196)*(len(bands)>0)
gel=(x>28)&(x<612)&(y>172)&(y<534); im=im*.82*gel+np.where(gel,.115,.035)
im=G(im,.6); im=rotate(im,3.6,reshape=False,order=1,mode='nearest')                                       # the gel lies askew on the imager
im+=.03*np.exp(-(((x-330)/330)**2+((y-350)/300)**2)); im=np.clip(np.rint(im*225+rng.normal(0,1.1,(H,W))),0,255).astype(np.uint8)
f=io.BytesIO(); tifffile.imwrite(f,im,compression='zlib',metadata=None,predictor=True); open(out+'/gel.tif','wb').write(f.getvalue())
h=open(src+'/gel/GelFigure.html',encoding='utf-8').read(); mods=dict(re.findall(r'<script>/\* js/([\w.-]+)\.js \*/\n(.*?)</script>',h,re.S))
want=['storage','i18n','tiff','colour','ladder-cache','ladders','engine','name-text','render','app']
lic=open(src+'/gel/LICENSE.txt').read().strip()
code='\n'.join(f'/* js/{n}.js */\n{mods[n]}' for n in want)
code=re.sub(r'^window\.__GELFIGURE_SINGLEFILE__.*$','',code,flags=re.M)                                     # only the texts of the full program's menus
open(out+'/gel.js','w').write('''/* GelFigure 2.0.3, https://github.com/BiosickQiuence/GelFigure : the modules that read, straighten, crop, measure and draw a gel,
copied without changes by tools/build_gel.py. The lines before the first module stand in for the rest of that program; nothing is stored.

'''+lic+'''
*/
window.gelfigure = (() => {
const page = window, blank = () => ({ classList: { toggle() {} }, style: {}, append() {}, remove() {} });
const document = { createElement: t => page.document.createElement(t), createElementNS: (a, b) => page.document.createElementNS(a, b), getElementById: id => id === 'busy' ? blank() : null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: {}, body: blank() };
const location = { search: '?lang=en', protocol: '' };
const store = { getItem: () => null, setItem() {}, removeItem() {} };
const window_ = { document, location, localStorage: store, crypto: page.crypto, DecompressionStream: page.DecompressionStream, addEventListener() {}, dispatchEvent() {}, setTimeout: page.setTimeout.bind(page) };
(window => {
'''+code+'''
})(window_);
Object.assign(window_.App, { saveDraft: async () => {}, saveDraftSoon() {}, newCachedProject() {} });
return window_;
})();
// true sizes of the computed bands, lane by lane, in base pairs
window.gelTruth = '''+json.dumps([[b for b,_ in l] for l in [ladder]+samples])+''';
''')
