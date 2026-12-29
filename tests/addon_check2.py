"""Independent check of the add-ons of 2.8.3: python3 tests/addon_check2.py DIRECTORY
Writes computed images there (also used by addon_more_test.js) and compares every result with NumPy, SciPy and scikit-image."""
import json, subprocess, sys
from pathlib import Path
import numpy as np, tifffile
from scipy import ndimage as ndi, optimize, spatial
from skimage import measure
from skimage.filters import threshold_li, threshold_otsu
root = Path(__file__).resolve().parents[1]; out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); rng = np.random.default_rng(5)
JS = """const fs=require('fs'),vm=require('vm');const {id,input:i}=JSON.parse(fs.readFileSync(process.argv[1]));i.pixels=i.pixels.map(p=>Array.isArray(p[0])?p.map(q=>Float64Array.from(q)):Float64Array.from(p));
const r=vm.runInNewContext(fs.readFileSync(process.argv[2]+'/'+id+'.js','utf8')+';run(input)',{input:i,Error});console.log(JSON.stringify({tables:r.tables,used:r.used||[],notes:r.notes}))"""
def run(id, pixels, params, regions=(), um=.25, **more):
    pixels = np.asarray(pixels); h, w = pixels.shape[-2:]
    inp = {'params': params, 'image': {'width': w, 'height': h, 'pixelSizeUm': [um, um] if um else None, 'channels': [{'name': str(k)} for k in range(len(pixels))]}, 'pixels': [(p.reshape(len(p), -1) if p.ndim == 3 else p.ravel()).tolist() for p in pixels],
           'regions': [{'name': n, 'background': bool(b), 'pixels': np.flatnonzero(m).tolist()} for n, m, b in regions], 'lines': [], **more}
    (out / 'x.json').write_text(json.dumps({'id': id, 'input': inp})); p = subprocess.run(['node', '-e', JS, str(out / 'x.json'), str(root / 'addons')], capture_output=True, text=True, encoding='utf-8')
    if p.returncode: print(p.stderr[-800:]); sys.exit(1)
    return json.loads(p.stdout)
def same(name, a, b, tol=1e-9, atol=1e-9):
    f = lambda q: np.array([[np.nan if v is None else v for v in np.atleast_1d(r)] for r in q], float); a, b = f(a), f(b); ok = a.shape == b.shape and np.allclose(a, b, rtol=tol, atol=atol, equal_nan=True); print('ok' if ok else 'FAIL', name)
    if not ok:
        print(a.shape, b.shape)
        if a.shape == b.shape: k = np.argwhere(~np.isclose(a, b, rtol=tol, atol=atol, equal_nan=True)); print(k[:8], [(a[tuple(q)], b[tuple(q)]) for q in k[:8]])
        sys.exit(1)

# ---- objects: ellipses at any angle, irregular shapes with holes, some cut by the edge
H, W = 260, 340; yy, xx = np.mgrid[:H, :W]; A = np.full((H, W), 200.)
for cy in range(20, H, 44):
    for cx in range(4, W, 48):
        a, b, t = rng.uniform(5, 17), rng.uniform(4, 11), rng.uniform(0, np.pi); u, v = (xx - cx) * np.cos(t) + (yy - cy) * np.sin(t), -(xx - cx) * np.sin(t) + (yy - cy) * np.cos(t); m = (u / a) ** 2 + (v / b) ** 2 <= 1
        if rng.random() < .3: m |= (abs(xx - cx - 6) < 4) & (abs(yy - cy - 6) < 7)
        A[m] = rng.uniform(900, 2000)
        if rng.random() < .3: A[(yy - cy) ** 2 + (xx - cx) ** 2 < 5] = 200
A = np.round(np.clip(A + rng.normal(0, 25, A.shape), 0, None)); tifffile.imwrite(out / 'objects.tif', A.astype('u2'), imagej=True, resolution=(4, 4), metadata={'unit': 'um'})
F = ndi.gaussian_filter(A, 1.0, truncate=4.0)
def objects(on, edge, holes=True, small=20):
    if holes: on = ndi.binary_fill_holes(on)
    lab, n = ndi.label(on, np.ones((3, 3))); keep = [k for k in range(1, n + 1) if (lab == k).sum() >= small and not (edge and ((lab[0] == k).any() or (lab[-1] == k).any() or (lab[:, 0] == k).any() or (lab[:, -1] == k).any()))]; return lab, keep
def rows(lab, keep, I, u=.25):
    r = []
    for k in keep:
        m = lab == k; p = measure.regionprops(m.astype(int), I)[0]; y, x = np.nonzero(m); c = np.concatenate([np.c_[x + i, y + j] for i in (0, 1) for j in (0, 1)]).astype(float); hull = spatial.ConvexHull(c); q = c[hull.vertices]
        ang = np.degrees(p.orientation) + 90; ang = ang % 180 # skimage: from the row axis, counterclockwise
        ax = [np.sqrt(v ** 2 + 16 / 12) for v in (p.axis_major_length, p.axis_minor_length)] # skimage takes pixels as points; the add-on, like MATLAB, as squares (+1/12 in the second moments)
        r.append([p.centroid[1] + .5, p.centroid[0] + .5, p.area, p.area * u * u, p.perimeter * u, 4 * np.pi * p.area / p.perimeter ** 2, ax[0] * u, ax[1] * u, ax[0] / ax[1], ang, spatial.distance.pdist(q).max() * u, p.area / hull.volume, p.intensity_mean, I[m].sum()])
    return r
base = dict(ch=0, what='Brighter than a threshold', sigma=1, method='Otsu', level=0, small=20, large=0, holes=True, edge=True)
for name, extra, on in [('bright, Otsu', {}, F > threshold_otsu(F)), ('with holes, edge objects kept', dict(holes=False, edge=False), F > threshold_otsu(F)), ('Li', dict(method='Li (lower, finds dim ones)'), F > threshold_li(F, tolerance=1e-7)), ('typed value', dict(method='Typed value', level=700), F > 700)]:
    q = {**base, **extra}; lab, keep = objects(on, q['edge'], q['holes']); want = np.array(rows(lab, keep, A)); r = run('object-shapes', [A], q); got = np.array([x[2:16] for x in r['tables'][1]['rows']], float)
    round_ = want[:, 8] < 1 + 1e-9; assert (np.isnan(got[:, 9]) == round_).all(); got[round_, 9] = want[round_, 9] # a round object has no direction
    d = abs(got[:, 9] - want[:, 9]); assert np.minimum(d, 180 - d).max() < 1e-6; got[:, 9] = want[:, 9] = 0; same('objects %s: %d with 14 values each' % (name, len(want)), got, want, 1e-8)
    a = want[:, 3]; cov = np.isin(lab, keep).mean() * 100; same('  summary', [r['tables'][0]['rows'][0][1:11]], [[len(a), len(a) / (H * W / 16), cov / 100 * H * W / 16, cov, a.mean(), np.median(a), a.std(ddof=1), np.median(want[:, 5]), np.median(want[:, 8]), np.median(want[:, 12])]], 1e-8)
D = 5000 - A; G = ndi.gaussian_filter(D, 1., truncate=4.); lab, keep = objects(G < threshold_otsu(G), True); r = run('object-shapes', [D], {**base, 'what': 'Darker than a threshold'}); same('dark objects', [x[4:6] for x in r['tables'][1]['rows']], [[(lab == k).sum(), (lab == k).sum() / 16] for k in keep])
left = xx < 170; r = run('object-shapes', [A], base, [('left', left, 0), ('right', ~left, 0)]); lab, keep = objects(F > threshold_otsu(F), True); cx = np.array([ndi.center_of_mass(lab == k)[1] for k in keep]); on = np.isin(lab, keep); same('objects by region', [x[1:5:3] for x in r['tables'][0]['rows']], [[(np.round(cx) < 170).sum(), 100 * on[left].mean()], [(np.round(cx) >= 170).sum(), 100 * on[~left].mean()]])
regs = [('r%d' % k, lab == k, 0) for k in keep[:9]]; r = run('object-shapes', [A], {**base, 'what': 'The regions drawn or imported'}, regs); same('regions as objects', [x[4:8] for x in r['tables'][1]['rows']], np.array(rows(lab, keep[:9], A))[:, 2:6], 1e-8)

# ---- positive cells
H, W = 240, 300; yy, xx = np.mgrid[:H, :W]; N = np.full((H, W), 100.); M1 = np.full((H, W), 60.); M2 = np.full((H, W), 90.); truth = []
for cy in range(20, H, 40):
    for cx in range(20, W, 38):
        m = (yy - cy) ** 2 + (xx - cx) ** 2 <= rng.uniform(7, 11) ** 2; p, s = rng.random() < .4, rng.random() < .5; truth.append((p, s)); N[m] = 1500; M1[m] = 700 if p else 150; M2[m] = 800 if s else 160
nm = [np.round(np.clip(q + rng.normal(0, 12, q.shape), 0, None)) for q in (N, M1, M2)]; tifffile.imwrite(out / 'marker.tif', np.array(nm).astype('u2'), imagej=True, resolution=(4, 4), metadata={'axes': 'CYX', 'unit': 'um'})
F = ndi.gaussian_filter(nm[0], 1.5, truncate=4.); lab, keep = objects(F > threshold_otsu(F), True, small=50); v = [np.array([q[lab == k].mean() for k in keep]) - np.percentile(q, 2) for q in nm[1:]]
base = dict(cells='Nuclei found in a stain', nuc=0, sigma=1.5, small=50, a=1, b=2, cut='Typed value', level=300, level2=350, two=True, bg='Darkest 2% of the image')
for cut in ('Typed value', 'Otsu between cells'):
    lim = (300, 350) if cut[0] == 'T' else [threshold_otsu(x) for x in v]; a, b = v[0] > lim[0], v[1] > lim[1]; n = len(keep); r = run('positive-cells', nm, {**base, 'cut': cut})
    same('positive cells, %s: %d cells' % (cut, n), [[x[4], x[6]] for x in r['tables'][1]['rows']], np.c_[v[0], v[1]]); same('  groups', [x[3] for x in r['tables'][0]['rows']], [100 * q.mean() for q in (a, ~a, b, a & b, a & ~b, ~a & b, ~a & ~b)])
assert (sum(a), sum(b)) == (sum(p for p, _ in truth), sum(s for _, s in truth)); print('ok   all cells as made')
r = run('positive-cells', nm, {**base, 'cells': 'The regions drawn or imported', 'two': False}, [('c%d' % k, lab == k, 0) for k in keep]); same('  the same cells as regions', [x[4] for x in r['tables'][1]['rows']], v[0])
# nuclei that touch or overlap by a tenth of their diameter, of known number and position; a scale bar with a label over all channels
H, W = 700, 700; yy, xx = np.mgrid[:H, :W]; N = np.zeros((H, W)); at = []; pairs = 0
for cy in range(45, H - 80, 62):
    for cx in range(50, W - 40, 75):
        k = rng.integers(1, 4); t = rng.uniform(0, np.pi); r0 = rng.uniform(8, 12); pairs += k > 1
        for i in range(k):
            x, y = cx + (i - (k - 1) / 2) * 1.8 * r0 * np.cos(t), cy + (i - (k - 1) / 2) * 1.8 * r0 * np.sin(t); u, v = (xx - x) * np.cos(t) + (yy - y) * np.sin(t), -(xx - x) * np.sin(t) + (yy - y) * np.cos(t); N[(u / r0) ** 2 + (v / r0 / rng.uniform(.9, 1.15)) ** 2 <= 1] = rng.uniform(700, 1100); at.append((x, y))
N = ndi.gaussian_filter(N, 1); M = np.where(N > 100, 300., 0); px = [np.round(np.clip(q + 60 + rng.normal(0, 8, q.shape), 0, 4000)) for q in (N, M, M * 0)]
for q in px: q[660:664, 40:300] = 4095; q[650:674, 40:42] = q[650:674, 298:300] = 4095; q[672:680, 150:153] = q[672:674, 150:160] = q[672:680, 158:160] = 4095
one = {**base, 'cut': 'Typed value', 'level': 150, 'two': False, 'a': 1}; r = run('positive-cells', px, one); t = r['tables'][1]['rows']; got = np.array([x[1:3] for x in t]); d = spatial.distance.cdist(at, got)
miss = [np.round(q, 1) for q, m in zip(at, d.min(1)) if m >= 4]; print(miss) if miss else None
print('%s %d nuclei, %d groups of two or three: %d found' % ('ok  ' if len(t) == len(at) and (d.min(1) < 4).all() and (d.min(0) < 4).all() and pairs > 20 else 'FAIL', len(at), pairs, len(t))); assert len(t) == len(at) and (d.min(1) < 4).all()
assert any('scale bar' in n and 'x 40 to 300, y 660' in n for n in r['notes']) and any(n.startswith('Divided: %d objects' % pairs) for n in r['notes']); print('ok   the scale bar and the divided groups are reported')
F = ndi.gaussian_filter(px[0], 1.5, truncate=4.)
r = run('positive-cells', px, {**one, 'split': False, 'bar': False}); lab, keep = objects(F > threshold_otsu(F), True, small=50); same('undivided and with the bar: %d objects' % len(keep), [[x[3], x[4]] for x in r['tables'][1]['rows']], [[(lab == k).sum(), px[1][lab == k].mean() - np.percentile(px[1], 2)] for k in keep])
r = run('positive-cells', nm, {**base, 'find': 'Li (lower, finds dim nuclei)'}); G = ndi.gaussian_filter(nm[0], 1.5, truncate=4.); same("Li's threshold", [r['used'][0]['value']], [threshold_li(G, tolerance=1e-7)], 1e-6)
r = run('object-shapes', px, dict(ch=0, what='Brighter than a threshold', sigma=1.5, method='Otsu', level=0, small=50, large=0, holes=True, edge=True, split=True)); assert len(r['tables'][1]['rows']) == len(at); r = run('nuclear-cytoplasmic-ratio', px, dict(nuc=0, sig=1, sigma=1.5, method='Otsu', level=0, small=8, large=0, gap=2, ring=5, bg='None', edge=True)); assert len(r['tables'][1]['rows']) == len(at); print('ok   the same number in the two other add-ons')

# ---- FRAP: noisy curves of known k and mobile fraction, uneven times, a missing value
t = np.r_[np.arange(12) * .5, 6 + np.cumsum(rng.uniform(.4, .6, 160))]; n = len(t); b0 = 12; ref = 900 * np.exp(-.004 * np.arange(n)); curves = [('ref cell', False, 80 + ref + rng.normal(0, 3, n)), ('out', True, 80 + rng.normal(0, 1, n))]; true = [(.08, .7, .15), (.3, .4, .3), (.05, .95, .1)]
for j, (k, mob, start) in enumerate(true):
    y = np.where(np.arange(n) < b0, 1, start + mob * (1 - start) * (1 - np.exp(-k * np.clip(t - t[b0], 0, None)))); f = 80 + 600 * y * ref / 900 + rng.normal(0, 4, n)
    if j == 1: f[40] = np.nan
    curves.append(('spot %d' % j, False, f))
tr = dict(time=t.tolist(), timeUnit='s', stimuli=[], curves=[dict(region=a, background=b, channel=0, raw=[None if np.isnan(v) else v for v in c]) for a, b, c in curves])
JS = JS.replace("const r=vm", "if(i.traces)for(const c of i.traces.curves)c.raw=c.raw.map(v=>v===null?NaN:v);const r=vm")
for useref in (True, False):
    r = run('frap-recovery', np.zeros((1, 2, 2)), dict(ch=0, when='Found by the largest drop', frame=0, pre=0, last=0, ref='With regions named ref...' if useref else 'No'), traces=tr); want, norm = [], []
    if not useref: r['tables'][0]['rows'] = [x for x in r['tables'][0]['rows'] if x[0][0] == 's']; r['tables'][1]['rows'] = [x for x in r['tables'][1]['rows'] if x[0][0] == 's']
    bk = curves[1][2]; R = curves[0][2] - bk if useref else np.ones(n)
    for _, _, f in curves[2:]:
        s = f - bk; y = s / s[:b0].mean() * R[:b0].mean() / R; ok = ~np.isnan(y) & (np.arange(n) >= b0); T = t[ok] - t[b0]; g = lambda T, a, b, k: a + b * (1 - np.exp(-k * T)); (a, b, k), _ = optimize.curve_fit(g, T, y[ok], (.2, .5, .1), ftol=1e-14, xtol=1e-14, gtol=1e-14); e = y[ok] - g(T, a, b, k)
        want.append([np.log(2) / k, b / (1 - a), 1 - b / (1 - a), k, a, a + b, y[b0], 1 - (e ** 2).sum() / ((y[ok] - y[ok].mean()) ** 2).sum(), ok.sum()]); norm.append(y)
    got = [[*x[1:2], *x[3:]] for x in r['tables'][0]['rows']]
    if not useref: assert got[1][:3] == [None] * 3 and any('spot 1: this is not' in x for x in r['notes']), (got[1], r['notes'][:3]); del got[1], want[1] # fades without the reference: no recovery that levels off
    same('FRAP fits, reference ' + str(useref), got, want, 1e-5); same('  normalized curves', [x[5] for x in r['tables'][1]['rows']], np.concatenate(norm)); assert r['used'][0]['value'] == b0 + 1
    if useref: print('   known k, mobile fraction', [(k, m) for k, m, _ in true], 'found', [(round(w[3], 3), round(w[1], 3)) for w in want]); assert all(abs(w[3] / k - 1) < .15 and abs(w[1] - m) < .04 for w, (k, m, _) in zip(want, true))
i = np.arange(120); y = np.where(i < 10, 1, .2 + .56 * (1 - np.exp(-.07 * np.clip(i - 10, 0, None)))); mv = 100 + rng.normal(0, 4, (120, 60, 90)); mv[:, 5:55, 5:75] += 400; mv[:, 25:37, 30:42] += (400 * (y - 1))[:, None, None]; tifffile.imwrite(out / 'frap.tif', np.round(mv).astype('u2'), imagej=True, resolution=(4, 4), metadata={'axes': 'TYX', 'finterval': 1., 'unit': 'um'})

# ---- kymograph: two spots of known speed on noise
T, H, W = 40, 80, 150; yy, xx = np.mgrid[:H, :W]; K = 200 + rng.normal(0, 8, (T, H, W)); d = np.array([.8, .35]) / np.hypot(.8, .35)
for f in range(T): p = np.array([15.5, 12.5]) + d * 2.4 * f; K[f] += 900 * np.exp(-((xx + .5 - p[0]) ** 2 + (yy + .5 - p[1]) ** 2) / 6)
K = np.round(K); tifffile.imwrite(out / 'moving.tif', K.astype('u2'), imagej=True, resolution=(4, 4), metadata={'axes': 'TYX', 'finterval': .2, 'unit': 'um'}); e = np.array([15.5, 12.5]) + d * 105
ln = [dict(name='Line 1', x1=15.5, y1=12.5, x2=e[0], y2=e[1]), dict(name='Line 2', x1=140.2, y1=70.1, x2=30.7, y2=5.3)]
for join, wd in (('Mean', 3), ('Maximum', 4), ('Mean', 1)):
    r = run('kymograph', K[None], dict(ch=0, width=wd, join=join, level=False, speed=True), lines=ln, time=dict(values=(np.arange(T) * .2).tolist(), unit='s')); want, sp = [], []
    for l in ln:
        p, q = np.array([l['y1'], l['x1']]), np.array([l['y2'], l['x2']]); L = np.hypot(*(q - p)); n = round(L); u = (q - p) / L; pts = p + (q - p) * np.linspace(0, 1, n + 1)[:, None] - .5; k = np.array([getattr(np, {'Mean': 'mean', 'Maximum': 'max'}[join])([ndi.map_coordinates(c, (pts + o * np.array([u[1], -u[0]])).T, order=1, mode='nearest') for o in np.arange(wd) - (wd - 1) / 2], 0) for c in K])
        want += [[f + 1, f * .2, L * .25 * i / n, k[f, i]] for f in range(T) for i in range(n + 1)]; sp.append(np.polyfit(np.arange(T) * .2, L * .25 / n * k.argmax(1), 1)[0])
    same('kymograph %s of %d: %d values' % (join, wd, len(want)), [x[1:] for x in r['tables'][1]['rows']], want); same('  speed', [x[12] for x in r['tables'][0]['rows']], sp)
    assert abs(sp[0] - 2.4 * .25 / .2) < .03
print('   known speed 3 um/s, found', round(sp[0], 3))

# ---- Sholl: a random branching cell and a second one
H = W = 300; yy, xx = np.mgrid[:H, :W]; Q = np.zeros((H, W)); body = []
for c0, r0, k0 in (((110, 120), 9, 6), ((220, 230), 7, 5)):
    m = (yy - c0[0]) ** 2 + (xx - c0[1]) ** 2 <= r0 ** 2; Q[m] = 1; body.append(m); tips = [(np.array(c0, float), a) for a in np.linspace(0, 2 * np.pi, k0, endpoint=False)]
    for g in range(3):
        new = []
        for p, a in tips:
            for s in range(22 + 6 * (2 - g)): a += rng.normal(0, .07); p = p + [np.sin(a), np.cos(a)]; Q[(yy - p[0]) ** 2 + (xx - p[1]) ** 2 <= 2.2] = 1
            new += [(p, a - .45), (p, a + .45)]
        tips = new
Q = np.round(100 + 800 * Q + rng.normal(0, 20, Q.shape)); tifffile.imwrite(out / 'neuron.tif', Q.astype('u2'), imagej=True, resolution=(4, 4), metadata={'unit': 'um'}); np.save(out / 'body.npy', np.array(body)); F = ndi.gaussian_filter(Q, 1., truncate=4.); on = F > threshold_otsu(F); lab, _ = ndi.label(on, np.ones((3, 3)))
for joined in (True, False):
    r = run('sholl-analysis', [Q], dict(ch=0, sigma=1, method='Otsu', level=0, step=1.5, start=0, end=0, joined=joined), [('a', body[0], 0), ('b', body[1], 0)]); want, s = [], []
    for m in body:
        cy, cx = np.array(ndi.center_of_mass(m)) + .5; y, x = np.nonzero(m); r0 = np.ceil(np.hypot(y + .5 - cy, x + .5 - cx).max()); edge = min(cx, cy, W - cx, H - cy); mine = np.isin(lab, np.unique(lab[m & on])) & on if joined else on; rr = np.arange(r0, edge + 1e-9, 6); c = []
        for R in rr: k = max(16, int(np.ceil(4 * np.pi * R))); a = 2 * np.pi * np.arange(k) / k; z = mine[np.floor(cy + R * np.sin(a)).astype(int).clip(0, H - 1), np.floor(cx + R * np.cos(a)).astype(int).clip(0, W - 1)]; c.append((z & ~np.roll(z, 1)).sum() or int(z.all()))
        c = np.array(c); want += [[R * .25, v] for R, v in zip(rr, c)]; s.append([cx, cy, c.max(), rr[c.argmax()] * .25, c.sum(), c.sum() / (c > 0).sum(), rr[c > 0][-1] * .25, len(rr)])
    same('Sholl, %d circles, connected only %s' % (len(want), joined), [x[1:3] for x in r['tables'][1]['rows']], want); same('  summary', [x[1:9] for x in r['tables'][0]['rows']], s)

# ---- direction of fibers
H, W = 200, 260; yy, xx = np.mgrid[:H, :W]; O = np.where(xx < 130, np.sin((xx * np.sin(np.radians(30)) + yy * np.cos(np.radians(30))) * .7), np.sin((xx * np.sin(np.radians(110)) + yy * np.cos(np.radians(110))) * .7)) # stripes that rise at 30 and at 110 degrees
O = np.round(1000 + 300 * O + rng.normal(0, 60, O.shape)); tifffile.imwrite(out / 'fibers.tif', O.astype('u2'), imagej=True, resolution=(4, 4), metadata={'unit': 'um'})
parts = [('l', xx < 115), ('r', xx > 145), ('all', xx >= 0)]; r = run('fiber-orientation', [O], dict(ch=0, sigma=1.5, window=5), [(n, m, 0) for n, m in parts]); gy, gx = [ndi.gaussian_filter(O, 1.5, order=o, truncate=4.) for o in ((1, 0), (0, 1))]; J = [gx * gx, gy * gy, gx * gy]; S = [ndi.gaussian_filter(j, 5, truncate=4.) for j in J]
def angle(a, b, c): e, v = np.linalg.eigh(np.array([[a, c], [c, b]])); s = v[:, 0]; return np.degrees(np.arctan2(-s[1], s[0])) % 180, (e[1] - e[0]) / (e[1] + e[0])
want = [[m.sum(), *angle(*[j[m].sum() for j in J]), (J[0] + J[1])[m].mean()] for _, m in parts]; same('fiber direction and coherency', [x[1:] for x in r['tables'][0]['rows']], want, 1e-8); print('   known 30 and 110 degrees, found', [round(w[1], 2) for w in want[:2]]); assert abs(want[0][1] - 30) < .3 and abs(want[1][1] - 110) < .3
th = (np.degrees(np.arctan2(2 * S[2], S[0] - S[1])) * -.5 + 90) % 180; wt = np.hypot(S[0] - S[1], 2 * S[2]); same('  histogram', [x[3] for x in r['tables'][1]['rows']], np.concatenate([(lambda q: 100 * q / q.sum())(np.histogram(th[m], 36, (0, 180), weights=wt[m])[0]) for _, m in parts]), 1e-7, 1e-7)
(out / 'x.json').unlink(); print('all same')
