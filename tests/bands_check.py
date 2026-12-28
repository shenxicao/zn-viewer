"""Independent check of the band volumes: numbers from the saved table against NumPy, from the picture itself.
KEEP=/tmp/k node tests/bands_test.js, then python3 tests/bands_check.py /tmp/k   (needs numpy, scipy, tifffile)"""
import csv, sys, numpy as np, tifffile
from scipy.ndimage import grey_opening, uniform_filter1d
d = sys.argv[1]; im = tifffile.imread(d + '/in/blot.tif').astype(float); worst = {}
for name in ('blot_bands.csv', 'ball.csv'):
    for r in csv.DictReader(open(d + '/out/' + name, encoding='utf-8-sig')):
        x0, x1, a, b = (int(r[k]) for k in ('left_px', 'right_px', 'top_px', 'bottom_px'))
        p = im[:, x0:x1 + 1].mean(axis=1); w = x1 - x0 + 1; m = np.array([p[max(0, i - 1):i + 2].mean() for i in range(len(p))])
        if r['background_method'] == 'straight line': base = np.interp(np.arange(a, b + 1), [a, b], [m[a], m[b]])
        else:
            R = int(r['ball_radius_px']); h = max(1, R // 4); base = uniform_filter1d(grey_opening(m, 2 * R + 1, mode='nearest'), 2 * h + 1, mode='nearest')[a:b + 1]
        v = (p[a:b + 1] - base).sum() * w; k = r['background_method']; worst[k] = max(worst.get(k, 0), abs(v / float(r['volume']) - 1))
for k, v in worst.items(): print(k, 'largest difference: %.2e' % v)
assert worst['straight line'] < 1e-5 and worst['rolling ball'] < 1e-3; print('ok')
