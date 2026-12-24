"""Reads what ZN Viewer saved with roifile and tifffile and measures it independently. python3 tests/check_regions.py MOVIE.tif SAVED.zip LABEL.tif MASK.tif -> JSON"""
import sys, json, csv
import numpy as np, tifffile, roifile
mov = tifffile.imread(sys.argv[1]); H, W = mov.shape[1:]; yy, xx = np.mgrid[:H, :W]
def fill(P):
    n = np.zeros((H, W), int); px, py = xx + .5, yy + .5
    for (x1, y1), (x2, y2) in zip(np.roll(P, 1, 0), P):
        if y1 != y2: n += (py >= min(y1, y2)) & (py < max(y1, y2)) & (x1 + (py - y1) * (x2 - x1) / (y2 - y1) < px - 1e-9)
    return n % 2 == 1
out = {'roi': {}, 'types': {}}
for q in roifile.roiread(sys.argv[2]):
    k = q.roitype.name
    if q.composite: m = np.zeros((H, W), bool); k = 'COMPOSITE'; [m.__ixor__(fill(np.asarray(c, float))) for c in q.coordinates(multi=True)]
    elif k == 'RECT': m = np.zeros((H, W), bool); m[q.top:q.bottom, q.left:q.right] = True
    elif k == 'OVAL': a, c = (q.right - q.left) / 2, (q.bottom - q.top) / 2; m = ((xx - q.left + .5 - a) ** 2 / a ** 2 + (yy - q.top + .5 - c) ** 2 / c ** 2) <= 1
    else: m = fill(np.asarray(q.coordinates(), float))
    out['roi'][q.name] = mov[:, m].mean(1).tolist(); out['types'][q.name] = k
lab = tifffile.imread(sys.argv[3]); out['label'] = {str(i): mov[:, lab == i].mean(1).tolist() for i in np.unique(lab) if i}; out['dtype'] = [str(lab.dtype), str(tifffile.imread(sys.argv[4]).dtype)]
out['mask_same'] = bool(((lab > 0) == (tifffile.imread(sys.argv[4]) == 255)).all()); out['ij'] = tifffile.TiffFile(sys.argv[3]).is_imagej
out['names'] = [r['name'] for r in csv.DictReader(open(sys.argv[3][:-4] + '_names.csv', encoding='utf-8-sig'))]
print(json.dumps(out))
