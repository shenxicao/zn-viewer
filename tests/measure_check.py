"""Independent check of measurements, step 2: read the same files with the nd2 and tifffile packages, recompute with
NumPy, and compare (table values are saved with 7 digits). python3 tests/measure_check.py OUT.json   (OUT.json from tests/measure_check.js)"""
import csv, glob, io, json, os, re, sys
import numpy as np
from matplotlib.path import Path

def load(p, z):  # planes [t, c, y, x], frame times, stimulus voltage
    if p.endswith('.nd2'):
        import nd2
        with nd2.ND2File(p) as f:
            ax = list(f.sizes); a = f.asarray(); ev = f.events()
            if 'C' not in ax: a = a[..., None, :, :]; ax.insert(len(ax) - 2, 'C')
            if 'Z' in ax: ev = [e for e in ev if e.get('Z Index', 0) == 0]; a = np.take(a, z, axis=ax.index('Z')); ax.remove('Z')
            a = np.moveaxis(a, ax.index('C'), 1); volt = next((k for k in ev[0] if k.endswith('[V]')), None)
            return a, np.array([e['Time [s]'] for e in ev]), np.array([float(e[volt]) for e in ev]) if volt else None
    import logging, warnings, tifffile  # Bruker / Prairie View: one file per image, times in the XML, voltages in a CSV
    logging.disable(); warnings.simplefilter('ignore')
    d, stem = os.path.dirname(p), re.sub(r'_Cycle.*', '', os.path.basename(p))
    chs = [sorted(glob.glob(f'{d}/{stem}_Cycle00001_Ch{c}_*.ome.tif')) for c in range(1, 9)]
    a = np.stack([np.stack([tifffile.TiffFile(f).pages[0].asarray() for f in c]) for c in chs if c], 1)
    t = np.array([float(x) for x in re.findall(r'<Frame relativeTime="([\d.]+)"', open(f'{d}/{stem}.xml').read())])
    v = np.genfromtxt(glob.glob(f'{d}/{stem}*VoltageRecording_001.csv')[0], delimiter=',', skip_header=1)
    end = np.r_[t[1:], t[-1] + np.median(np.diff(t))]; mid = np.median(v[:, 1])
    pick = [(lambda w: w[np.argmax(abs(w - mid))])(v[(v[:, 0] / 1000 >= s) & (v[:, 0] / 1000 < e), 1]) if ((v[:, 0] / 1000 >= s) & (v[:, 0] / 1000 < e)).any() else mid for s, e in zip(t, end)]
    return a, t, np.array(pick)

def mask(r, H, W):  # pixels whose centers lie inside the region
    y, x = np.mgrid[:H, :W] + 0.5; th = np.deg2rad(r['angle']); dx, dy = x - r['x'], y - r['y']
    u, v = dx * np.cos(th) + dy * np.sin(th), -dx * np.sin(th) + dy * np.cos(th)
    if r['shape'] == 'oval': return (u / r['half_width']) ** 2 + (v / r['half_height']) ** 2 <= 1
    if r['shape'] == 'box': return (abs(u) <= r['half_width']) & (abs(v) <= r['half_height'])
    return Path(r['points']).contains_points(np.c_[u.ravel(), v.ravel()]).reshape(H, W)

def runs(on): i = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0])); return list(zip(i[::2], i[1::2] - 1))
worst = {}
def same(name, a, b, tol):
    a, b = np.asarray(a, float), np.asarray(b, float); assert a.shape == b.shape, (name, a.shape, b.shape); assert (np.isnan(a) == np.isnan(b)).all(), (name, 'blanks differ')
    e = float(np.nanmax(abs(a - b))) if a.size and not np.isnan(a).all() else 0.0; worst[name] = max(worst.get(name, 0), e); assert e <= tol, (name, e)

for m in json.load(open(sys.argv[1])):
    a, t, volt = load(m['file'], m['z']); nt, nc, H, W = a.shape; t = t - t[0]; rois = m['rois']
    assert m['bin'] == 1, 'measured on a preview'; same('frame time (s)', m['times'], t, 1e-3)
    M = [mask(r, H, W) for r in rois]; assert [int(k.sum()) for k in M] == [r['N'][0] for r in rois], 'pixel counts'
    F = np.array([[a[:, c][:, k].astype(float).mean(1) for c in range(nc)] for k in M]); same('mean intensity', [r['F'] for r in rois], F, 1e-6)
    on = volt > (volt.min() + volt.max()) / 2 if volt is not None and np.ptp(volt) > 0.5 else None
    if on is not None: assert (on.astype(int) == m['stim']).all(), 'stimulus frames'
    sig = [i for i, r in enumerate(rois) if not r['background']]; bg = [i for i, r in enumerate(rois) if r['background']]
    n = 0
    for case in m['cases']:
        c = case['c']; b0, b1 = case['base']; ev = []
        if on is not None:
            assert b1 == runs(on)[0][0] - 1
            for s, e in runs(on):
                base = [i for i in range(s) if t[s] - t[i] <= m['pre'] + 1e-9 and not on[i:s].any()]
                resp = [i for i in range(s, nt) if t[i] - t[s] >= c.get('delay', 0) and (i <= e or (t[i] - t[e] <= m['post'] + c.get('delay', 0) and not on[e + 1:i + 1].any()))]
                ev.append((s, e, base, resp))
        back = np.zeros((nc, nt)) if not c['bgSub'] else F[bg].mean(0) if c['bgMode'] == 'roi' else np.array([[np.percentile(p, 2) for p in a[:, k]] for k in range(nc)])
        rows = list(csv.DictReader(io.StringIO('\n'.join(case['csv'])))) if case['csv'] else []
        for j, i in enumerate(sig):
            y = F[i, 0] - back[0]
            if c.get('ref') is not None: r = F[i, c['ref']] - back[c['ref']]; y = np.where(r > 0, y * r[r > 0].mean() / np.where(r > 0, r, 1), np.nan)
            table = y
            if c.get('bleach') == 'linear' and b1 - b0 > 1:  # the viewer needs three frames for a fit
                k, q = np.polyfit(t[b0:b1 + 1], y[b0:b1 + 1], 1); fit = k * t + q; s = fit[b0:b1 + 1].mean()
                if (fit / s > 0.05).all(): y = y / (fit / s)
            if c.get('f0Mode') == 'each':
                f0 = np.full(nt, np.nan); prev = -1; first = True
                for s, e, base, resp in ev:
                    if base: f0[0 if first else max(base[0], prev + 1):] = y[base].mean(); first = False
                    prev = resp[-1] if resp else e
            else: f0 = np.full(nt, np.nanmean(y[b0:b1 + 1]))
            tag = 'dF/F0 (%), ' + ('reference' if 'ref' in c else 'linear trend' if 'bleach' in c else 'F0 per stimulus' if 'f0Mode' in c else 'background ' + c['bgMode'] if c['bgSub'] else 'raw')
            same(tag, [np.nan if x is None else x for x in case['dff'][j]], np.where(f0 > 0, 100 * (y - f0) / f0, np.nan), 1e-6)
            for e, row in zip(ev, [r for r in rows if r['roi'] == rois[i]['name']]):
                s, _, base, resp = e; g = table[base].mean() if base else np.nan; num = lambda k: float(row[k]) if row[k] not in ('', 'NaN') else np.nan
                assert int(row['on_frame']) == s + 1 and int(row['baseline_n']) == len(base) and int(row['response_n']) == len(resp)
                if not g > 0: assert row['status']; continue
                p = 100 * (table / g - 1); q = p[resp]; lim = 3 * p[base].std(ddof=1) if len(base) > 2 else np.inf  # no latency from fewer than three baseline frames
                same('table: F0', num('F0'), g, 1e-6 * g); same('table: peak (%)', num('peak_pct'), q.max(), 1e-4 + 1e-6 * abs(q.max())); same('table: lowest (%)', num('trough_pct'), q.min(), 1e-4 + 1e-6 * abs(q.min())); same('table: mean (%)', num('mean_pct'), q.mean(), 1e-4 + 1e-6 * abs(q.mean()))
                same('table: AUC (% s)', num('auc_pct_time'), np.trapezoid(q, t[resp]), .02 + 2e-3 * abs(np.trapezoid(q, t[resp]))); same('table: time to peak (s)', num('time_to_peak'), t[resp[int(q.argmax())]] - t[s] - c.get('delay', 0), 2e-3)
                hit = lambda z: next((x for x in range(len(resp) - 1) if z[x] and z[x + 1] and resp[x + 1] == resp[x] + 1), None)
                cand = [x for x in ([hit(q > lim)] + ([hit(q < -lim)] if c.get('mark') == 'both' else [])) if x is not None]
                same('table: latency (s)', num('latency'), t[resp[min(cand)]] - t[s] - c.get('delay', 0) if cand else np.nan, 2e-3); n += 1
    print('ok', os.path.basename(m['file']), f'{nt} frames x {nc} channels, {len(rois)} regions, {len(m["cases"])} settings, {n} table rows')
for k, v in worst.items(): print(f'  largest difference, {k}: {v:.2g}')
