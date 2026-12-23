"""A synthetic swimming cell with known path: python3 tests/make_track.py DIR (needs numpy and tifffile)."""
import json, sys, pathlib
import numpy as np, tifffile
d = pathlib.Path(sys.argv[1]); d.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(3); N, nt = 256, 60
yy, xx = np.mgrid[:N, :N] + 0.5
def cell(cx, cy, deg, a=22, b=11, spots=((12, 0, 4, 900), (-9, 3, 3, 500), (-2, -5, 2.5, 700))):
    t = np.radians(deg); u = (xx - cx) * np.cos(t) + (yy - cy) * np.sin(t); v = -(xx - cx) * np.sin(t) + (yy - cy) * np.cos(t)
    im = 400 / (1 + np.exp(4 * (np.hypot(u / a, v / b) - 1) * 4))
    for su, sv, s, h in spots: im = im + h * np.exp(-((u - su) ** 2 + (v - sv) ** 2) / (2 * s * s))
    return im
truth, out = [], []
for t in range(nt):
    cx, cy, ang = 70 + 2 * t + 6 * np.sin(t / 5), 80 + 1.2 * t + 5 * np.cos(t / 7), 3.0 * t  # up to about 3 pixels and 3 degrees a frame
    im = 200 + cell(cx, cy, ang) * 0.99 ** t + cell(200, 70, 40, spots=((8, 2, 3, 600), (-8, -2, 4, 400)))  # fades; a second cell stays put
    out.append(rng.poisson(im).astype('u2')); truth.append([cx, cy, ang])
tifffile.imwrite(d / 'swim.tif', np.array(out), imagej=True, resolution=(5, 5), metadata={'axes': 'TYX', 'finterval': 0.5, 'unit': 'um'})
(d / 'swim.json').write_text(json.dumps(truth)); print('wrote', d / 'swim.tif')
