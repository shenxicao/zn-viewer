"""Independent check of the add-ons in addons/: python3 tests/addon_check.py DIRECTORY
Writes a computed two-channel image (two.tif) with known spots, runs each add-on with Node and compares with
NumPy, SciPy and scikit-image. Needs numpy, scipy, scikit-image, tifffile."""
import json, subprocess, sys
from pathlib import Path
import numpy as np, tifffile
from scipy import ndimage as ndi
from skimage.filters import threshold_otsu
root = Path(__file__).resolve().parents[1]; out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(7); H, W = 200, 260
spots = []
while len(spots) < 40:
    p = rng.uniform(12, [H - 12, W - 12])
    if all(np.hypot(*(p - q)) > 14 for q in spots): spots.append(p)
yy, xx = np.mgrid[:H, :W]
def draw(ps, amp, s=2.1): return sum(a * np.exp(-((yy - y) ** 2 + (xx - x) ** 2) / (2 * s * s)) for (y, x), a in zip(ps, amp))
A = 200 + draw(spots, rng.uniform(300, 900, 40)) + rng.normal(0, 12, (H, W))
B = 150 + draw(spots[:25], rng.uniform(300, 700, 25)) + rng.normal(0, 10, (H, W))
im = np.clip(np.round([A, B]), 0, 65535).astype(np.uint16)
tifffile.imwrite(out / 'two.tif', im, imagej=True, metadata={'axes': 'CYX', 'unit': 'um'}, resolution=(4, 4))
cell = ((xx - 80) ** 2 + (yy - 90) ** 2 < 50 ** 2); bkg = (xx > 230) & (yy > 170)
inp = {'image': {'width': W, 'height': H, 'pixelSizeUm': [0.25, 0.25], 'channels': [{'name': 'A'}, {'name': 'B'}]},
       'pixels': im.reshape(2, -1).tolist(), 'regions': [{'name': 'cell', 'background': False, 'pixels': np.flatnonzero(cell).tolist()}, {'name': 'bg', 'background': True, 'pixels': np.flatnonzero(bkg).tolist()}]}
(out / 'in.json').write_text(json.dumps(inp))
js = """const fs=require('fs'),vm=require('vm');const i=JSON.parse(fs.readFileSync(process.argv[1]));i.pixels=i.pixels.map(p=>Uint16Array.from(p));
const r=(id,p)=>{const c={input:{...i,params:p},Error};return vm.runInNewContext(fs.readFileSync(process.argv[2]+'/'+id+'.js','utf8')+';run(input)',c).tables};
console.log(JSON.stringify({c:r('colocalization',{a:0,b:1,method:'Otsu',ta:0,tb:0}),s:r('region-statistics',{}),k:r('count-spots',{ch:0,size:6,k:8})}))"""
got = json.loads(subprocess.run(['node', '-e', js, str(out / 'in.json'), str(root / 'addons')], capture_output=True, text=True, check=True).stdout)
def same(name, a, b, tol=1e-9):
    ok = np.allclose(np.array(a, float), np.array(b, float), rtol=tol, atol=1e-9); print('ok' if ok else 'FAIL', name)
    if not ok: print(a, b); sys.exit(1)
a, b = im.astype(float); ta, tb = threshold_otsu(im[0].astype(float)), threshold_otsu(im[1].astype(float))
for row, m in zip(got['c'][0]['rows'], [np.ones((H, W), bool), cell]):
    x, y = a[m], b[m]
    same('colocalization ' + row[0], row[1:], [x.size, np.corrcoef(x, y)[0, 1], x[(x > ta) & (y > tb)].sum() / x[x > ta].sum(), y[(x > ta) & (y > tb)].sum() / y[y > tb].sum(), 100 * ((x > ta) & (y > tb)).mean()])
for row, c in zip(got['s'][0]['rows'], [a, b]):
    v, g = c[cell], c[bkg].mean(); same('region statistics ' + row[1], row[2:], [v.size, v.size * .0625, v.mean(), np.median(v), v.std(ddof=1), v.min(), v.max(), v.sum(), g, v.mean() - g, v.sum() - g * v.size])
s = 6 / (2 * 2 ** .5); L = -s * s * ndi.gaussian_laplace(a, s, truncate=4.0); P = np.array([[r[2] - .5, r[1] - .5, r[4]] for r in got['k'][1]['rows']])
same('spot filter response', P[:, 2], L[P[:, 0].astype(int), P[:, 1].astype(int)], 1e-6)
d = np.array([np.hypot(P[:, 0] - y, P[:, 1] - x).min() for y, x in spots]); print('spots found', len(P), 'of 40, largest distance', round(d.max(), 2), 'px'); assert len(P) == 40 and d.max() < 1.5
same('spots in region', got['k'][0]['rows'][1][1], cell[P[:, 0].astype(int), P[:, 1].astype(int)].sum())
