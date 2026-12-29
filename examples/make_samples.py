"""Makes the other sample images in this folder. Everything in them is computed; nothing comes from an experiment.
python3 examples/make_samples.py   (needs what tests/addon_check.py needs)
Most are the images that the add-ons are tested with, so their answers are known: see samples.json."""
import subprocess, sys, tempfile
from pathlib import Path
import numpy as np, tifffile
here = Path(__file__).resolve().parent; tests = here.parent / 'tests'

with tempfile.TemporaryDirectory() as t:
    for s in ('addon_check.py', 'addon_check2.py', 'addon_check3.py'): subprocess.run([sys.executable, str(tests / s), t], check=True, stdout=subprocess.DEVNULL)
    for a, b, axes, extra in [('two', 'spots', 'CYX', {}), ('nuclei', 'nuclei', 'CYX', {}), ('objects', 'objects', 'YX', {}), ('marker', 'positive_cells', 'CYX', {}), ('moving', 'moving_spot', 'TYX', {'finterval': .2}),
                              ('frap', 'frap', 'TYX', None), ('neuron', 'branching_cells', 'YX', {}), ('fibers', 'fibers', 'YX', {}), ('traces', 'four_cells', 'TYX', {'finterval': .25})]:
        with tifffile.TiffFile(Path(t) / (a + '.tif')) as f: im = f.asarray(); old = f.imagej_metadata or {}
        if extra is None: extra = {'finterval': old['finterval']}
        tifffile.imwrite(here / (b + '.tif'), im, imagej=True, resolution=(4, 4), metadata={'axes': axes, 'unit': 'um', **extra}, compression='zlib')

# a cell that swims along a curve and turns with it: a bent body with one bright end, 60 frames, 1 frame per second
rng = np.random.default_rng(5); T, N = 60, 220; y, x = np.mgrid[:N, :N]; film = []; path = []
for t in range(T):
    s = t / (T - 1); cx, cy = 45 + 130 * s, 110 + 50 * np.sin(2 * np.pi * s * .8); a = np.arctan2(50 * 2 * np.pi * .8 * np.cos(2 * np.pi * s * .8), 130); path.append((cx, cy))
    u, v = (x - cx) * np.cos(a) + (y - cy) * np.sin(a), -(x - cx) * np.sin(a) + (y - cy) * np.cos(a); v = v - .012 * u ** 2
    f = 500 * np.exp(-((u / 17) ** 2 + (v / 6) ** 2) ** 2) + 900 * np.exp(-((u - 11) ** 2 + v ** 2) / 14) + 500 * np.exp(-((u + 9) ** 2 + (v - 2) ** 2) / 8)
    film.append(rng.poisson(100 + f))
tifffile.imwrite(here / 'swimming_cell.tif', np.array(film).astype(np.uint16), imagej=True, resolution=(4, 4), metadata={'axes': 'TYX', 'unit': 'um', 'finterval': 1.}, compression='zlib')

# for the add-ons that make a clearer picture ---------------------------------------------------------------------------
# cells on an uneven background, with camera noise: background 200 at the left edge to 800 at the right edge, every cell 300 above it
rng = np.random.default_rng(11); H, W = 220, 300; y, x = np.mgrid[:H, :W]; back = 200 + 600 * x / (W - 1); light = np.zeros((H, W))
for cy in (45, 110, 175):
    for cx in range(40, 290, 55): light = np.maximum(light, 300 * ((x - cx) ** 2 + (y - cy) ** 2 <= 9 ** 2))
tifffile.imwrite(here / 'uneven_background.tif', np.clip(rng.poisson(back + light), 0, 65535).astype(np.uint16), imagej=True, resolution=(4, 4), metadata={'axes': 'YX', 'unit': 'um'}, compression='zlib')
# six points in a stack, blurred about as much as by an objective of NA 0.9 in water (SD 2.1 pixels = 0.126 um across, 1.9 sections = 0.57 um in depth)
def ball(n, s): k = np.exp(-(np.arange(n) - n // 2) ** 2 / (2 * s * s)); return k / k.sum()
Z, N = 25, 96; vol = np.zeros((Z, N, N))
for cz, cy, cx in ((12, 24, 24), (12, 24, 70), (8, 48, 48), (16, 48, 60), (12, 74, 30), (12, 74, 35)): vol[cz, cy, cx] = 1
for ax, s in ((0, 1.9), (1, 2.1), (2, 2.1)): vol = np.apply_along_axis(lambda v: np.convolve(v, ball(25, s), 'same'), ax, vol)
tifffile.imwrite(here / 'blurred_points.tif', rng.poisson(60 + vol / vol.max() * 900).astype(np.uint16), imagej=True, resolution=(1 / .06, 1 / .06), metadata={'axes': 'ZYX', 'unit': 'um', 'spacing': .3}, compression='zlib')
