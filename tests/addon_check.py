"""Independent check of the add-ons in addons/: python3 tests/addon_check.py DIRECTORY
Writes a computed two-channel image (two.tif) with known spots, runs each add-on with Node and compares with
NumPy, SciPy and scikit-image. Needs numpy, scipy, scikit-image, tifffile."""
import json, subprocess, sys
from pathlib import Path
import numpy as np, tifffile
from scipy import ndimage as ndi
from skimage.filters import threshold_li, threshold_otsu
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
inp['lines'] = [{'name': 'Line 1', 'x1': 10.3, 'y1': 20.7, 'x2': 200.4, 'y2': 150.2}, {'name': 'Line 2', 'x1': 90, 'y1': 180, 'x2': 60, 'y2': 9.9}]
(out / 'in.json').write_text(json.dumps(inp))
js = """const fs=require('fs'),vm=require('vm');const i=JSON.parse(fs.readFileSync(process.argv[1]));i.pixels=i.pixels.map(p=>Uint16Array.from(p));
const r=(id,p)=>{const c={input:{...i,params:p},Error};return vm.runInNewContext(fs.readFileSync(process.argv[2]+'/'+id+'.js','utf8')+';run(input)',c).tables};
console.log(JSON.stringify({c:r('colocalization',{a:0,b:1,method:'Otsu',ta:0,tb:0}),s:r('region-statistics',{}),l:r('line-profile',{width:3,scale:false}),k:r('count-spots',{ch:0,size:6,k:8})}))"""
got = json.loads(subprocess.run(['node', '-e', js, str(out / 'in.json'), str(root / 'addons')], capture_output=True, text=True, encoding='utf-8', check=True).stdout)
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

# line profile: bilinear interpolation, mean of three parallel lines
want = []
for l in inp['lines']:
    p, q = np.array([l['y1'], l['x1']]), np.array([l['y2'], l['x2']]); n = round(np.hypot(*(q - p))); u = (q - p) / np.hypot(*(q - p)); t = np.linspace(0, 1, n + 1)[:, None]; pts = p + (q - p) * t - .5
    f = [np.mean([ndi.map_coordinates(c, (pts + o * np.array([u[1], -u[0]])).T, order=1, mode='nearest') for o in (-1, 0, 1)], 0) for c in (a, b)]
    want += [[i + 1, d, x, y] for i, (d, x, y) in enumerate(zip(t[:, 0] * np.hypot(*(q - p)) * .25, *f))]
same('line profile, %d points' % len(want), [[r[1], r[2], r[4], r[5]] for r in got['l'][0]['rows']], want)

# nuclear to cytoplasmic ratio on computed cells: nuclei of any size, some touching or cut by the edge, one with a hole
from skimage import measure
rng = np.random.default_rng(3); H, W = 220, 300; yy, xx = np.mgrid[:H, :W]; N = np.full((H, W), 100.); S = np.full((H, W), 60.)
for k, (y, x) in enumerate([(30, 40), (30, 110), (35, 180), (40, 296), (110, 50), (110, 67), (120, 150), (120, 230), (190, 60), (190, 140), (185, 230), (60, 250)]):
    r = rng.uniform(9, 14); e = np.hypot((yy - y) / 1.15, xx - x); S = np.where(e < r + 14, 60 + rng.uniform(150, 400), S); S = np.where(e < r, 60 + rng.uniform(100, 900), S); N = np.where(e < r, rng.uniform(600, 1400), N)
    if k == 6: N = np.where(e < 3, 100, N)
nc = np.clip(np.round([N + rng.normal(0, 15, N.shape), S + rng.normal(0, 8, S.shape)]), 0, 65535).astype(np.uint16)
tifffile.imwrite(out / 'nuclei.tif', nc, imagej=True, metadata={'axes': 'CYX', 'unit': 'um'}, resolution=(4, 4))
P = dict(nuc=0, sig=1, sigma=1.5, method='Otsu', level=0, small=10, large=0, gap=2, ring=5, bg='Darkest 2% of the image', edge=True, split=False)
(out / 'in2.json').write_text(json.dumps({'image': {'width': W, 'height': H, 'pixelSizeUm': [.25, .25], 'channels': [{'name': 'n'}, {'name': 's'}]}, 'pixels': nc.reshape(2, -1).tolist(), 'regions': [], 'lines': []}))
js2 = js[:js.index('console.log')] + "console.log(JSON.stringify(r('nuclear-cytoplasmic-ratio'," + json.dumps(P) + ")))"
r = json.loads(subprocess.run(['node', '-e', js2, str(out / 'in2.json'), str(root / 'addons')], capture_output=True, text=True, encoding='utf-8', check=True).stdout)
F = ndi.gaussian_filter(nc[0].astype(float), 1.5, truncate=4.0); on = ndi.binary_fill_holes(F > threshold_otsu(F)); lab, n = ndi.label(on, np.ones((3, 3)))
keep = [i for i in range(1, n + 1) if (lab == i).sum() >= np.pi * 25]; dist = np.array([ndi.distance_transform_edt(lab != i) for i in keep]); own = dist.argmin(0); d = dist.min(0); s2 = nc[1].astype(float); bg = np.percentile(s2, 2); rows = []
for j, i in enumerate(keep):
    m = lab == i
    if m[0].any() or m[-1].any() or m[:, 0].any() or m[:, -1].any(): continue
    ring = (own == j) & (d > 2) & (d <= 7); cy, cx = ndi.center_of_mass(m); x, y = s2[m].mean() - bg, s2[ring].mean() - bg; rows.append([cx + .5, cy + .5, m.sum(), m.sum() * .0625, ring.sum(), x, y, x / y])
same('nuclear to cytoplasmic ratio, %d nuclei' % len(rows), [q[2:] for q in r[1]['rows']], rows)
v = np.array(rows)[:, -1]; same('its summary', r[0]['rows'][0][1:], [len(v), len(v), np.median(v), v.mean(), v.std(ddof=1)]); assert len(rows) == 10

js3 = js[:js.index('console.log')] + "const q=r('nuclear-cytoplasmic-ratio'," + json.dumps({**P, 'method': 'Li (lower, finds dim ones)'}) + ");console.log(JSON.stringify(q))"
rl = json.loads(subprocess.run(['node', '-e', js3, str(out / 'in2.json'), str(root / 'addons')], capture_output=True, text=True, encoding='utf-8', check=True).stdout)
labl, nl = ndi.label(ndi.binary_fill_holes(F > threshold_li(F, tolerance=1e-7)), np.ones((3, 3))); al = [(labl == i).sum() for i in range(1, nl + 1) if (labl == i).sum() >= np.pi * 25 and not (np.r_[labl[0], labl[-1], labl[:, 0], labl[:, -1]] == i).any()]
same("nuclei by Li's threshold, areas", [q[4] for q in rl[1]['rows']], al)

# two regions with one name must not be pooled
half = [{'name': 'cell', 'background': False, 'pixels': np.flatnonzero(z).tolist()} for z in (xx < 150, xx >= 150)]; doc = json.loads((out / 'in2.json').read_text()); doc['regions'] = half; (out / 'in2b.json').write_text(json.dumps(doc))
r = json.loads(subprocess.run(['node', '-e', js2, str(out / 'in2b.json'), str(root / 'addons')], capture_output=True, text=True, encoding='utf-8', check=True).stdout); x = np.array(rows)[:, 0] - .5
same('two regions with one name', [q[1] for q in r[0]['rows']], [(np.round(x) < 150).sum(), (np.round(x) >= 150).sum()])

# spontaneous calcium events: curves with drift, noise and events of known time and size, uneven frame times, missing values,
# a pause, two frame rates and a stimulus; for each of the three settings
rng = np.random.default_rng(11); n = 3000; t = np.cumsum(rng.uniform(.09, .11, n)); t[1800:] += 25; t[2500:] = t[2499] + np.cumsum(rng.uniform(.27, .33, n - 2500)); curves, truth = [], []
for k in range(4):
    at = np.sort(rng.choice(np.arange(5, t[-1] - 10, 9), 12, replace=False)) + rng.uniform(0, 2, 12); amp = rng.uniform(.4, 1.2, 12) if k < 3 else np.zeros(12)
    f = sum(a * np.where(t >= s, (1 - np.exp(-np.clip(t - s, 0, None) / .15)) * np.exp(-np.clip(t - s, 0, None) / .8), 0) for s, a in zip(at, amp)); F = 500 * (1 - .15 * t / t[-1]) * (1 + f) + rng.normal(0, 15, n)
    if k == 1: F[700:705] = np.nan; F[900:902] = np.nan
    curves.append(F); truth.append(at if k < 3 else at[:0])
stim = [{'name': 's', 'first': 1000, 'last': 1040, 'response': list(range(1041, 1100))}]
LV = {'Balanced (3 SD, 3 frames)': (3, 3), 'Sensitive (3 SD, 2 frames)': (3, 2), 'Strict (4 SD, 3 frames)': (4, 3)}
doc = {'image': {}, 'pixels': [], 'regions': [], 'lines': [], 'traces': {'time': t.tolist(), 'timeUnit': 's', 'stimuli': stim, 'curves': [{'region': 'r%d' % k, 'background': False, 'channel': 0, 'corrected': [None if np.isnan(v) else v for v in F]} for k, F in enumerate(curves)]}}
(out / 'in3.json').write_text(json.dumps(doc))
blocked = np.zeros(n, bool); blocked[1000:1100] = True
def pieces(T, bl): # split where a step is longer than 3 times the usual one on both sides, and at the stimulus
    st = np.diff(T); br = [i + 1 for i in range(len(st)) if st[i] > 3 * max(np.median(st[max(0, i - 5):i]) if i else 0, np.median(st[i + 1:i + 6]) if i + 1 < len(st) else 0)]
    lab = np.zeros(len(T), int); lab[br] = 1; lab[1:] += bl[1:] != bl[:-1]; lab = np.cumsum(lab > 0)
    return [np.flatnonzero((lab == q) & ~bl) for q in np.unique(lab[~bl])], set(br)
def spans(d, sd, parts, hi, least):
    res = []
    for p in parts:
        settled, s = False, None
        for i in p:
            if not settled: settled = d[i] <= .5 * sd; continue
            if s is None and d[i] > hi * sd: s = i
            elif s is not None and d[i] < .5 * sd:
                if i - s >= least: res.append((s, i, 0))
                s = None
        if s is not None and p[-1] + 1 - s >= least: res.append((s, p[-1], 1))
    return res
for level, (hi, least) in LV.items():
    P = dict(ch=0, window=20, level=level, gap=3, rest=True); every, summary = [], []; tot = np.zeros(4, int)
    js3 = js[:js.index('console.log')].replace("i.pixels=", "i.traces.curves.forEach(c=>c.corrected=Float64Array.from(c.corrected,v=>v===null?NaN:v));i.pixels=") + "console.log(JSON.stringify(r('calcium-events'," + json.dumps(P) + ")))"
    r = json.loads(subprocess.run(['node', '-e', js3, str(out / 'in3.json'), str(root / 'addons')], capture_output=True, text=True, encoding='utf-8', check=True).stdout)
    for k, F in enumerate(curves):
        ok = ~np.isnan(F); T, G, bl = t[ok], F[ok], blocked[ok]; B = np.array([np.percentile(G[np.abs(T - x) <= 10], 8) for x in T]); d = 100 * (G - B) / B; d = d - np.median(d); sd = 1.4826 * np.median(-d[d < 0]); parts, br = pieces(T, bl)
        up, down = spans(d, sd, parts, hi, least), spans(-d, sd, parts, hi, least); amp = [d[a:b + 1].max() for a, b, _ in up]
        every += [[T[a], T[a + d[a:b + 1].argmax()], T[b], x, T[b] - T[a], np.trapezoid(d[a:b + 1], T[a:b + 1])] for (a, b, _), x in zip(up, amp)]
        last = np.array([i + 1 in br or i + 1 == len(T) for i in range(len(T))]); st = np.diff(T, append=T[-1]); st[last] = np.diff(T, prepend=T[0])[last]; seen = st[~bl].sum(); whole = [x for x, e in zip(amp, up) if not e[2]]
        summary.append([len(up), seen, 60 * len(up) / seen, np.mean(whole) if whole else np.nan, len(up) - len(whole), len(down), sd])
        gone = lambda x: t[1000] <= x <= t[1099] or t[1799] - .5 < x < t[1800] + .5 or (k == 1 and t[699] - .5 < x < t[705] + .5); want = [x for x in truth[k] if not gone(x)]; hit = sum(any(abs(T[a] - x) < .6 for a, _, _ in up) for x in want); tot += [len(want), hit, len(up) - hit, len(down)]
    print('  ', level, 'true events', tot[0], 'found', tot[1], 'extra', tot[2], 'negative', tot[3]); assert tot[1] == tot[0] and (least < 3 or hi < 4 or tot[2] <= 2)
    same('calcium events, %d events' % len(every), [[q[2], q[3], q[4], q[6], q[7], q[9]] for q in r[1]['rows']], every)
    num = lambda q: [np.nan if v is None else v for v in q]; A, S2 = np.array([num([q[1], q[2], q[3], q[5], q[9], q[11], q[10]]) for q in r[0]['rows']], float), np.array(summary, float); assert (np.isnan(A) == np.isnan(S2)).all(); same('their summary', np.nan_to_num(A), np.nan_to_num(S2))
# the same kind of curve as a small movie, to open in the app: events start at frames 100, 220 and 400, 10 frames a second
i = np.arange(600); f = sum(np.where(i >= s, np.exp(-np.clip(i - s, 0, None) / 8.), 0) for s in (100, 220, 400)); m = 300 + rng.normal(0, 6, (600, 40, 60)); m[:, 10:30, 15:40] += (400 * (1 + f))[:, None, None]
tifffile.imwrite(out / 'events.tif', np.round(m).astype(np.uint16), imagej=True, metadata={'axes': 'TYX', 'finterval': .1, 'unit': 'um'}, resolution=(4, 4))
