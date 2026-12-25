"""Independent check of the add-ons for region curves (response speed, correlation, ROC): python3 tests/addon_check3.py DIRECTORY
Compares them with NumPy, SciPy and scikit-learn on computed curves, and writes a small movie there for addon_traces_test.js."""
import itertools, json, subprocess, sys
from pathlib import Path
import numpy as np, tifffile
from scipy import signal, stats
from sklearn.metrics import roc_auc_score
root = Path(__file__).resolve().parents[1]; out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); rng = np.random.default_rng(11)
JS = """const fs=require('fs'),vm=require('vm');const {id,input:i}=JSON.parse(fs.readFileSync(process.argv[1]));for(const c of i.traces.curves)c.corrected=Float64Array.from(c.corrected,v=>v===null?NaN:v);
const r=vm.runInNewContext(fs.readFileSync(process.argv[2]+'/'+id+'.js','utf8')+';run(input)',{input:i,Error});console.log(JSON.stringify({tables:r.tables,used:r.used||[],notes:r.notes}))"""
def run(id, time, curves, stimuli=(), **params):
    inp = {'params': {'ch': 0, **params}, 'traces': {'time': list(map(float, time)), 'timeUnit': 's', 'stimuli': list(stimuli), 'curves': [{'region': 'r%d' % k, 'background': False, 'channel': 0, 'corrected': [None if np.isnan(v) else float(v) for v in c]} for k, c in enumerate(curves)]}}
    (out / 'x.json').write_text(json.dumps({'id': id, 'input': inp})); p = subprocess.run(['node', '-e', JS, str(out / 'x.json'), str(root / 'addons')], capture_output=True, text=True, encoding='utf-8')
    if p.returncode: print(p.stderr[-800:]); sys.exit(1)
    return json.loads(p.stdout)
num = lambda q: np.array([[np.nan if v is None else v for v in r] for r in q], float)
def same(name, a, b, atol=1e-8):
    a, b = num(a), num(b); ok = a.shape == b.shape and np.allclose(a, b, rtol=1e-8, atol=atol, equal_nan=True); print('ok' if ok else 'FAIL', name)
    if not ok: k = np.argwhere(~np.isclose(a, b, rtol=1e-8, atol=atol, equal_nan=True)) if a.shape == b.shape else []; print(a.shape, b.shape, k[:6], [(a[tuple(q)], b[tuple(q)]) for q in k[:6]]); sys.exit(1)
def events(t, onsets, length, names, conc=None, pre=5, post=3):
    e = []
    for k, o in enumerate(onsets):
        on = np.flatnonzero((t >= o) & (t < o + length)); a, b = on[0], on[-1]
        e.append(dict(name=names[k], concentration=conc[k] if conc else '', trial=str(k + 1), first=int(a), last=int(b), baseline=np.flatnonzero((t < t[a]) & (t >= t[a] - pre)).tolist(), response=np.flatnonzero((t >= t[a]) & (t <= t[b] + post)).tolist()))
    return e

# ---- speed: smooth responses of known rise and decay, uneven frames, noise, missing frames, decreases, responses that do not come back
t = np.cumsum(rng.uniform(.08, .12, 2400)); onsets = [30, 80, 130, 180, 225]; ev = events(t, onsets, 2, ['a', 'a', 'b', 'b', 'c'])
curves = []
for rise, fall, amp in [(.3, 3, .8), (1, 8, .5), (.5, 60, 1), (.3, 4, -.4), (.2, 2, 0)]:
    y = np.zeros(len(t))
    for o in onsets: s = np.clip(t - o, 0, None); y += amp * (1 - np.exp(-s / rise)) * np.exp(-s / fall)
    curves.append(500 * (1 + y) + rng.normal(0, 6, len(t)))
curves[1][rng.choice(len(t), 60, replace=False)] = np.nan; curves[0][(t > 31.5) & (t < 33.5)] = np.nan
def speed(F, e, k, sgn):
    use = np.isfinite(F); tt, f = t[use], F[use]; pos = np.flatnonzero(use); B, R = np.isin(pos, e['baseline']), np.isin(pos, e['response']); f0 = f[B].mean(); d = 100 * (f - f0) / f0; sd = d[B].std(ddof=1)
    s = sgn or (1 if d[R].max() >= -d[R].min() else -1); g = s * d; top = g[R].max()
    if not (top > 0 and top >= 3 * sd): return [s * top, sd] + [np.nan] * 7
    pk = np.flatnonzero(R & (g == top))[0]; end = np.flatnonzero(pos < (ev[k + 1]['first'] if k + 1 < len(ev) else 1e9))[-1]; b0 = np.flatnonzero(B)[-1]; usual = np.median(np.diff(t)); t0 = t[e['first']]
    cross = lambda i, v: np.nan if tt[i] - tt[i - 1] > 3 * usual else np.interp(v, *(zip(*sorted([(g[i - 1], tt[i - 1]), (g[i], tt[i])]))))
    span = np.arange(b0 + 1, pk + 1); i90 = next(i for i in span if g[i] >= .9 * top); T = {.9: cross(i90, .9 * top)}
    for q in (.5, .1): z = [i for i in range(b0 + 1, i90 + 1) if g[i] >= q * top > g[i - 1]]; T[q] = cross(z[-1], q * top) if z else np.nan
    down = [i for i in range(pk + 1, end + 1) if g[i] < .5 * top]; h = cross(down[0], .5 * top) if down else np.nan
    return [s * top, sd, tt[pk] - t0, T[.9] - T[.1], T[.5] - t0, h - tt[pk], h - T[.5], T[.1] - t0, h - t0]
for way, sgn in (('Increase', 1), ('Decrease', -1), ('Whichever is larger', 0)):
    r = run('response-speed', t, curves, ev, way=way, sd=3, least=0, smooth=1); want = [speed(c, e, k, sgn) for c in curves for k, e in enumerate(ev)]
    same('speed, %s: %d responses with times' % (way, np.isfinite(num(want)[:, 3]).sum()), [x[3:12] for x in r['tables'][1]['rows']], want)
rows = r['tables'][1]['rows']; print('   ', sorted({x[13] for x in rows}))
r = run('response-speed', t, curves, ev, way='Increase', sd=3, least=0, smooth=5); F = [np.array([np.nan if np.isnan(c[i]) else 0 for i in range(len(c))]) for c in curves]
def smooth(c):
    f = c[np.isfinite(c)]; g = np.array([f[max(0, i - 2):i + 3].mean() for i in range(len(f))]); o = np.full(len(c), np.nan); o[np.isfinite(c)] = g; return o
same('speed, averaged over 5 frames', [x[3:12] for x in r['tables'][1]['rows']], [speed(smooth(c), e, k, 1) for c in curves for k, e in enumerate(ev)])

def meanspeed(F, names):
    rows = []
    for nm in names:
        g = [k for k, e in enumerate(ev) if e['name'] == nm]; off = np.arange(-70, 3000); A = np.full((len(g), len(off)), np.nan); T = A.copy(); B = np.ones(len(off), bool); R = B.copy(); lim = 1e9; full = True
        for a, k in enumerate(g):
            e = ev[k]; f0 = np.nanmean(F[e['baseline']]); fr = e['first'] + off; good = (fr >= 0) & (fr < len(t)); A[a, good] = 100 * (F[fr[good]] - f0) / f0; T[a, good] = t[fr[good]] - t[e['first']]; B &= np.isin(fr, e['baseline']); R &= np.isin(fr, e['response']); lim = min(lim, (ev[k + 1]['first'] if k + 1 < len(ev) else len(t)) - 1 - e['first'])
        use = (off <= lim) & (off >= off[B][0]) & (np.isfinite(A).sum(0) * 2 >= len(g)); d = np.array([x[np.isfinite(x)].mean() for x in A[:, use].T]); rows.append(one(T[:, use].mean(0), d, B[use], R[use], 0))
    return rows
def one(tt, g, B, R, t0):
    sd = g[B].std(ddof=1); top = g[R].max(); usual = np.median(np.diff(t))
    if not (top > 0 and top >= 3 * sd): return [top, sd] + [np.nan] * 7
    pk = np.flatnonzero(R & (g == top))[0]; b0 = np.flatnonzero(B)[-1]; cross = lambda i, v: np.nan if tt[i] - tt[i - 1] > 3 * usual else tt[i - 1] + (v - g[i - 1]) / (g[i] - g[i - 1]) * (tt[i] - tt[i - 1])
    i90 = next(i for i in range(b0 + 1, pk + 1) if g[i] >= .9 * top); T = {.9: cross(i90, .9 * top)}
    for q in (.5, .1): z = [i for i in range(b0 + 1, i90 + 1) if g[i] >= q * top > g[i - 1]]; T[q] = cross(z[-1], q * top) if z else np.nan
    down = [i for i in range(pk + 1, len(g)) if g[i] < .5 * top]; h = cross(down[0], .5 * top) if down else np.nan
    return [top, sd, tt[pk] - t0, T[.9] - T[.1], T[.5] - t0, h - tt[pk], h - T[.5], T[.1] - t0, h - t0]
r = run('response-speed', t, curves, ev, by='Mean curve of each stimulus', way='Increase', sd=3, least=0, smooth=1); same('speed, mean curve of each stimulus', [x[3:12] for x in r['tables'][0]['rows']], [v for c in curves for v in meanspeed(c, ['a', 'b', 'c'])])
# why the mean: six noisy trials (noise 25 %, peak 100 %), true half-decay 1.5 s
t0 = np.arange(700) * .2; e0 = events(t0, 10 + 20. * np.arange(6), 2, ['a'] * 6); y0 = np.zeros(700)
for e in e0: s = np.clip(t0 - t0[e['first']], 0, None); y0 += np.where(s < 2, s / 2, 2 ** (-(s - 2) / 1.5) * (s < 18))
N = 300 * (1 + y0 + np.random.default_rng(5).normal(0, .25, (20, 700))); half = {by: np.nanmedian(num([x[8:9] for x in run('response-speed', t0, N, e0, by=by, way='Increase', sd=3, least=0, smooth=1)['tables'][-1]['rows']])) for by in ('Each trial', 'Mean curve of each stimulus')}; clean = num([run('response-speed', t0, [300 * (1 + y0)], e0, way='Increase', sd=3, least=0, smooth=1)['tables'][1]['rows'][0][8:9]])[0, 0]
print('    noisy trials, half-decay without noise %.2f s: each trial %.2f s, mean curve %.2f s' % (clean, *half.values()))

# ---- correlation: groups of regions with shared slow activity, drift, missing frames
n = 900; t2 = np.arange(n) * .25; act = signal.lfilter(np.exp(-np.arange(40) / 8), 1, rng.random((3, n)) < .03, axis=1); C = np.array([1000 + 300 * act[k % 3] - rng.uniform(.1, .4) * np.arange(n) + rng.normal(0, 20, n) for k in range(9)]); C[2, 100:110] = np.nan; C[5, 500] = np.nan
ev2 = events(t2, [60, 150], 2, ['a', 'b']); mask = np.zeros(n, bool)
for e in ev2: mask[e['first']:e['last'] + 1] = True; mask[e['response']] = True
late = mask.copy()
for e in ev2: late |= (t2 > t2[e['response'][-1]]) & (t2 <= t2[e['response'][-1]] + 7)
for part, take in (('Whole recording', np.ones(n, bool)), ('Without stimuli and responses', ~late), ('Only stimuli and responses', mask)):
    for drift in ('Remove a straight line', 'Leave as it is'):
        away = 2 if part[0] == 'O' else 10; use = take & np.isfinite(C).all(0); X = C[:, use]; tt = t2[use]; Y = X - np.array([np.polyval(np.polyfit(tt, x, 1), tt) for x in X]) if drift[0] == 'R' else X; m = Y.shape[1]
        r = run('region-correlation', t2, C, ev2, part=part, tail=7, drift=drift, away=away); got = {(x[0], x[1]): x[2:6] for x in r['tables'][1]['rows']}; first = int(np.ceil(away / .25)); room = m - 2 * first + 1; k = min(room, 500); sh = [first + i * room // k for i in range(k)]
        want = {}
        for i, j in itertools.combinations(range(9), 2):
            c = stats.pearsonr(Y[i], Y[j])[0]; z = [stats.pearsonr(Y[i], np.roll(Y[j], -s))[0] for s in sh]; want['r%d' % i, 'r%d' % j] = [c, (1 + sum(abs(v) >= abs(c) - 1e-12 for v in z)) / (len(z) + 1)]
        ks = list(want); qv = stats.false_discovery_control([want[x][1] for x in ks]); same('correlation, %s, %s: %d frames' % (part, drift, m), [got[x] for x in ks], [[*want[x], q, m] for x, q in zip(ks, qv)])
        if part[0] == 'W' and drift[0] == 'R':
            sig = {x for x in ks if got[x][2] <= .05}; true = {x for x in ks if int(x[0][1]) % 3 == int(x[1][1]) % 3}; print('    pairs made to share activity', len(true), 'found', len(sig & true), 'others called', len(sig - true)); assert true <= sig
# how often unrelated slow curves are called different from chance at p <= 0.05
hit = tot = 0
for _ in range(20):
    a = signal.lfilter(np.exp(-np.arange(40) / 8), 1, rng.random((6, n)) < .03, axis=1) + rng.normal(0, .05, (6, n)); p = [x[3] for x in run('region-correlation', t2, 100 + 10 * a, part='Whole recording', tail=0, drift='Remove a straight line', away=10)['tables'][1]['rows']]; hit += sum(v <= .05 for v in p); tot += len(p)
print('    unrelated curves with p <= 0.05: %d of %d (%.1f %%)' % (hit, tot, 100 * hit / tot)); assert hit / tot < .08

# ---- ROC
def pperm(a, b):
    v = np.r_[a, b]; f = lambda x, y, axis=-1: abs(stats.rankdata(np.concatenate([x, y], axis=axis), axis=axis)[..., :x.shape[axis]].sum(axis) - len(a) * (len(v) + 1) / 2)
    return stats.permutation_test((a, b), f, vectorized=True, permutation_type='independent', alternative='greater', n_resamples=np.inf).pvalue
for ties in (False, True):
    k = 24; t3 = np.arange(k * 40) * .5; names = ['a', 'b', 'c'] * 8; e3 = events(t3, 5 + 20. * np.arange(k), 2, names); cs = []
    for r_ in range(6):
        y = np.full(len(t3), 200.) if ties else 200 + rng.normal(0, 3, len(t3))
        for q, e in enumerate(e3): y[e['first']:e['first'] + 10] += max(0, (rng.integers(0, 5) if ties else rng.normal(3, 2)) * 10 + 8 * r_ * (names[q] == 'a'))
        cs.append(y)
    for val in ('Mean of the response window', 'Peak in the response window'):
        r = run('tell-stimuli-apart', t3, cs, e3, value=val, conc=True, least=4); want = []
        T = np.array([[(lambda d: d.mean() if val[0] == 'M' else d[np.argmax(abs(d))])(100 * (c[e['response']] / c[e['baseline']].mean() - 1)) for e in e3] for c in cs]); T = np.round(T, 9)
        for a, b in (('a', 'b'), ('a', 'c'), ('b', 'c')):
            for x in T: A, B = (x[[q for q in range(k) if names[q] == w]] for w in (a, b)); want.append([A.mean(), B.mean(), roc_auc_score([1] * len(A) + [0] * len(B), np.r_[A, B]), pperm(A, B)])
        qv = stats.false_discovery_control([w[3] for w in want]); same('ROC, %s%s: %d comparisons' % (val, ', equal values' if ties else '', len(want)), [[x[5], x[6], x[7], x[9], x[10]] for x in r['tables'][0]['rows']], [[*w, q] for w, q in zip(want, qv)])
# many trials: random divisions instead of all
k = 60; t4 = np.arange(k * 20) * .5; e4 = events(t4, 5 + 10. * np.arange(k), 1, ['a', 'b'] * 30, post=1); y = 200 + rng.normal(0, 3, len(t4))
for q, e in enumerate(e4): y[e['response']] += rng.normal(20 + 4 * (q % 2), 8)
x = run('tell-stimuli-apart', t4, [y], e4, value='Mean of the response window', conc=True, least=4)['tables'][0]['rows'][0]; d = [y[e['response']].mean() / y[e['baseline']].mean() for e in e4]; w = stats.mannwhitneyu(d[::2], d[1::2], method='exact'); print('    30 trials each: p %.4f, exact %.4f' % (x[9], w.pvalue)); assert abs(x[7] - w.statistic / 900) < 1e-9 and abs(x[9] - w.pvalue) < 4 * np.sqrt(w.pvalue * (1 - w.pvalue) / 1e4) + 2e-4

# ---- a movie of four cells, also the sample "Three questions about curves": 10 stimuli in turn, activity shared by cells 1 and 2 between them, cell 3 prefers a, cell 4 is slow
nt = 1160; tm = np.arange(nt) * .25; on = 10 + 28. * np.arange(10); m = np.full((nt, 30, 90), 200.); yy, xx = np.mgrid[:30, :90]; sp = np.zeros(nt); sp[[round(4 * (o + 20)) for o in on[[0, 1, 3, 4, 6, 8]]]] = 1; sp = signal.lfilter(np.exp(-np.arange(60) / 6), 1, sp)
size = .5 + rng.normal(0, .05, (4, 10)); size[2] = np.where(np.arange(10) % 2, .3, .8) + rng.normal(0, .05, 10)
for c, (cx, fall) in enumerate([(12, 2), (34, 2), (56, 2), (78, 4)]):
    y = np.zeros(nt)
    for k, o in enumerate(on): s = tm - o; y += np.where(s >= 0, size[c, k] * np.minimum(1, s) * np.exp(-np.clip(s - 1, 0, None) * np.log(2) / fall), 0)
    if c < 2: y += .6 * sp
    m[:, (yy - 12) ** 2 + (xx - cx) ** 2 <= 49] += 800 * (1 + y)[:, None]
m = np.round(np.clip(m + rng.normal(0, 6, m.shape), 0, None)).astype(np.uint16); tifffile.imwrite(out / 'traces.tif', m, imagej=True, metadata={'axes': 'TYX', 'finterval': .25, 'unit': 'um'}, resolution=(4, 4), compression='zlib')
(out / 'traces.csv').write_text('onset_s,offset_s,stimulus\n' + ''.join('%g,%g,%s\n' % (o, o + 1, 'b' if k % 2 else 'a') for k, o in enumerate(on)))
print('all agree')
