"""Movies with known movement and known cells: python3 tests/make_motion.py DIR (numpy, tifffile)"""
import json, os, sys
import numpy as np, tifffile
D = sys.argv[1]; os.makedirs(D, exist_ok=True); r = np.random.default_rng(3); T, H, W = 300, 224, 256; yy, xx = np.mgrid[:H, :W].astype(np.float32)
C = []
while len(C) < 45:
    c = r.uniform([22, 22], [H - 22, W - 22])
    if all(np.hypot(*(c - q)) > 19 for q in C): C.append(c)
t = np.arange(T); d = np.c_[5 * np.sin(2 * np.pi * t / 170), 9 * t / T] + r.normal(0, .3, (T, 2)); d[120:128] += (4, -5); d -= d[0]  # rows, columns
tex = np.zeros((H + 60, W + 60)); k = np.hanning(9)[1:-1]; tex = r.normal(0, 1, tex.shape)
for ax in (0, 1): tex = np.apply_along_axis(np.convolve, ax, tex, k, 'same')
tex *= 12 / tex.std(); kin = np.exp(-np.arange(30) / 7); act = [np.convolve(r.random(T) < .025, kin)[:T] * 110 for _ in C]
lamp = 900 * np.exp(-((yy - 100) ** 2 + (xx - 140) ** 2) / (2 * 90 ** 2)); gain = 1 + .06 * np.sin(t / 9) ; lost = [200, 201, 202]
def bil(a, y, x):
    i, j = np.floor(y).astype(int), np.floor(x).astype(int); u, v = y - i, x - j
    return (a[i, j] * (1 - u) + a[i + 1, j] * u) * (1 - v) + (a[i, j + 1] * (1 - u) + a[i + 1, j + 1] * u) * v
M = np.empty((T, H, W), np.uint16)
for f in range(T):
    if f in lost: M[f] = np.clip(r.normal(600, 12, (H, W)), 0, 65535); continue
    im = 200 + bil(tex, yy + 30 - d[f, 0], xx + 30 - d[f, 1])
    for q, a in zip(C, act):
        y, x = q + d[f]; y0, x0 = int(y) - 14, int(x) - 14; s = np.s_[max(0, y0):y0 + 29, max(0, x0):x0 + 29]
        im[s] += (90 + a[f]) * np.exp(-((np.hypot(yy[s] - y, xx[s] - x) - 5.5) / 1.7) ** 2)
    M[f] = np.clip((im + lamp) * gain[f] + r.normal(0, 14, (H, W)), 0, 65535)
def save(n, a): tifffile.imwrite(os.path.join(D, n), a, imagej=True, resolution=(1, 1), metadata={'axes': 'TYX', 'unit': 'um', 'finterval': .1})
save('motion.tif', M)
E_ = np.zeros_like(M)  # as another program leaves it after registration: moved back by whole pixels, 0 where there is no data; a corner without data
for f in range(T):
    y, x = np.round(d[f]).astype(int); a, b = max(0, -y), max(0, -x); c, e = min(H, H - y), min(W, W - x); E_[f, a:c, b:e] = M[f, a + y:c + y, b + x:e + x]
E_[:, yy + xx < 60] = 0; save('margins.tif', E_)
B_ = np.zeros((1000, H, W), np.uint16); q = np.arange(1000) % T; B_[:] = E_[q]  # a longer one, in which 29 frames are mostly margin
for n, f in enumerate(range(17, 1000, 34)): B_[f, :(20 + 2 * (n % 15))] = 0; B_[f, :, :(25 + n % 12)] = 0
B_[:60, :, -1:] = 0  # a margin of 1 px at the start only
save('badframes.tif', B_)
json.dump({'shift': d[:, ::-1].tolist(), 'lost': lost, 'cells': [[float(c[1]) + .5, float(c[0]) + .5] for c in C]}, open(os.path.join(D, 'motion.json'), 'w'))
