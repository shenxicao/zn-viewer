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
