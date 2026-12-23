"""Makes the two example files in this folder. Everything in them is computed; nothing comes from an experiment.
python3 examples/make_examples.py   (needs numpy and tifffile)"""
from pathlib import Path
import numpy as np, tifffile
here = Path(__file__).parent; rng = np.random.default_rng(3)

# a movie: 9 cells, 120 frames, 2 frames per second; most of them respond at 20 s and 45 s
T, N = 120, 192; y, x = np.mgrid[:N, :N]; t = np.arange(T) / 2
def rise(t0): d = np.clip(t - t0, 0, None); return (1 - np.exp(-d / .8)) * np.exp(-d / 5)
movie = np.zeros((T, N, N), np.float32) + 180 + 40 * np.exp(-((x - 96) ** 2 + (y - 96) ** 2) / 14000)
spots = []
while len(spots) < 9:
    c = rng.uniform(26, N - 26, 2)
    if all(np.hypot(*(c - s)) > 34 for s in spots): spots.append(c)
for i, (cy, cx) in enumerate(spots):
    shape = np.exp(-(((x - cx) / rng.uniform(6, 9)) ** 2 + ((y - cy) / rng.uniform(6, 9)) ** 2) ** 1.5); a, b = (0, 0) if i % 5 == 4 else (rng.uniform(.4, 1.6), rng.uniform(.2, 1.2))
    movie += shape * (rng.uniform(250, 500) * (1 + a * rise(20) + b * rise(45)))[:, None, None]
tifffile.imwrite(here / 'cells_movie.tif', rng.poisson(movie).astype(np.uint16), imagej=True, resolution=(1 / .65, 1 / .65), metadata={'axes': 'TYX', 'unit': 'um', 'finterval': .5}, compression='zlib')

# a two-channel Z stack: branching fibers in one channel, cell bodies (some touching) in the other
Z, M = 48, 200; vol = np.zeros((Z, 2, M, M), np.float32); zz, yy, xx = np.mgrid[:Z, :M, :M]
for _ in range(9):
    p = np.array([rng.uniform(8, 40), rng.uniform(60, 140), 10.]); v = np.array([0, rng.uniform(-.4, .4), 1.])
    while 0 < p[2] < M - 8 and 6 < p[1] < M - 6 and 3 < p[0] < Z - 3:
        k, j, i = p.astype(int); s = np.s_[k - 3:k + 4, 0, j - 5:j + 6, i - 5:i + 6]; g = np.mgrid[-3:4, -5:6, -5:6]; w = vol[s]; vol[s] = np.maximum(w, (900 * np.exp(-(g[0] ** 2 / 1.6 + g[1] ** 2 / 3 + g[2] ** 2 / 3)))[:w.shape[0], :w.shape[1], :w.shape[2]])
        v += rng.normal(0, .09, 3) * [.7, 1, .2]; v[2] = max(v[2], .5); v /= np.linalg.norm(v); p += v
for cz, cy, cx, r in [(20, 60, 60, 13), (22, 60, 82, 12), (28, 140, 70, 14), (18, 120, 140, 12), (30, 60, 150, 15), (26, 78, 168, 11), (24, 150, 130, 10)]:
    d = np.sqrt(((zz - cz) * 2) ** 2 + (yy - cy) ** 2 + (xx - cx) ** 2); vol[:, 1] = np.maximum(vol[:, 1], 700 / (1 + np.exp((d - r) / 1.2)))
tifffile.imwrite(here / 'cells_stack.tif', rng.poisson(vol + 60).astype(np.uint16), imagej=True, resolution=(2, 2), metadata={'axes': 'ZCYX', 'unit': 'um', 'spacing': 1.0}, compression='zlib')
