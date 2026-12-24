"""Files from other programs for tests/regions_test.js, written with tifffile, roifile, scikit-image and the standard library only.
python3 tests/make_masks.py DIR"""
import sys, json, os, zlib, struct, zipfile
import numpy as np, tifffile, roifile
from skimage.draw import polygon2mask
from skimage.measure import label as cc
d = sys.argv[1]; os.makedirs(d, exist_ok=True); r = np.random.default_rng(4); H, W = 96, 128; T = 12
def png(path, a, kind):  # a plain PNG writer with all five line filters
    a = np.asarray(a); h, w = a.shape[:2]; bits, ct = {'g8': (8, 0), 'g16': (16, 0), 'p8': (8, 3), 'rgb': (8, 2), 'g1': (1, 0)}[kind]
    raw = np.packbits(a.astype(bool), axis=1) if bits == 1 else a.astype('>u2' if bits == 16 else 'u1').reshape(h, -1).view('u1').reshape(h, -1); bpp = max(1, {'g8': 1, 'g16': 2, 'p8': 1, 'rgb': 3, 'g1': 1}[kind]); out = b''; prev = np.zeros(raw.shape[1], int)
    for y in range(h):
        c = raw[y].astype(int); left = np.concatenate([np.zeros(bpp, int), c[:-bpp]]); ul = np.concatenate([np.zeros(bpp, int), prev[:-bpp]]); f = y % 5; p = left + prev - ul; pa, pb, pc = abs(p - left), abs(p - prev), abs(p - ul)
        q = [0, left, prev, (left + prev) // 2, np.where((pa <= pb) & (pa <= pc), left, np.where(pb <= pc, prev, ul))][f]; out += bytes([f]) + ((c - q) % 256).astype('u1').tobytes(); prev = c
    ch = lambda t, b: struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t + b)); z = zlib.compress(out); n = len(z) // 2
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, bits, ct, 0, 0, 0)) + (ch(b'PLTE', bytes(range(256)) * 3) if ct == 3 else b'') + ch(b'IDAT', z[:n]) + ch(b'IDAT', z[n:]) + ch(b'IEND', b''))
mov = r.integers(100, 4000, (T, H, W)).astype('u2'); tifffile.imwrite(d + '/movie.tif', mov, imagej=True, metadata={'axes': 'TYX'})
lab = np.zeros((H, W), 'u2'); yy, xx = np.mgrid[:H, :W]
for v, (y, x, a, b) in {1: (15, 15, 9, 6), 2: (15, 34, 10, 7), 7: (50, 30, 14, 12), 300: (70, 100, 11, 15), 301: (20, 90, 8, 8)}.items(): lab[(yy - y) ** 2 / a ** 2 + (xx - x) ** 2 / b ** 2 <= 1] = v
lab[46:54, 26:34] = 0; lab[49:51, 29:31] = 7  # a hole with an island
lab[0:5, 120:128] = 9; lab[80:84, 5:9] = 9; lab[84:88, 9:13] = 9  # two far parts, one of two squares that touch at a corner
lab[90, 60] = 12  # one pixel
def means(m): return {str(k): mov[:, m == k].mean(1).tolist() for k in np.unique(m) if k}
tifffile.imwrite(d + '/label.tif', lab); tifffile.imwrite(d + '/label_f32.tif', lab.astype('f4'), compression='zlib'); png(d + '/label16.png', lab, 'g16'); tifffile.imwrite(d + '/label_t.tif', np.stack([np.roll(lab, i, 1) for i in range(T)]), imagej=True, metadata={'axes': 'TYX'})
small = lab[::2, ::2]; tifffile.imwrite(d + '/label_half.tif', small)
rnd = cc(r.random((H, W)) > .55, connectivity=1).astype('u2'); rnd8 = (r.random((H, W)) > .62)  # ragged shapes with holes and corners
tifffile.imwrite(d + '/ragged.tif', rnd); mask = rnd8.astype('u1') * 255; png(d + '/mask8.png', mask, 'g8'); png(d + '/mask1.png', rnd8, 'g1'); png(d + '/mask_dark.png', 255 - (lab > 0).astype('u1') * 255, 'g8')
pal = np.searchsorted(np.unique(lab), lab); png(d + '/palette.png', pal, 'p8'); png(d + '/rgb.png', np.stack([pal * 30, pal * 7, 255 - pal * 20], -1).astype('u1') * (pal > 0)[..., None], 'rgb')
png(d + '/picture.png', mov[0], 'g16'); tifffile.imwrite(d + '/empty.tif', np.zeros((H, W), 'u1')); tifffile.imwrite(d + '/wrong_size.tif', lab[:50])
# ImageJ regions made with roifile (C. Gohlke)
J = {}; Z = []
def add(name, roi, m): roi.name = name; Z.append((name, roi)); J[name] = mov[:, m].mean(1).tolist()
def box(t, l, b, rr, kind): q = roifile.ImagejRoi(); q.roitype = kind; q.version = 227; q.top, q.left, q.bottom, q.right = t, l, b, rr; return q
def oval(t, l, b, rr): a, c = (rr - l) / 2, (b - t) / 2; return ((xx - l + .5 - a) ** 2 / a ** 2 + (yy - t + .5 - c) ** 2 / c ** 2) <= 1
m = np.zeros((H, W), bool); m[10:20, 5:26] = True; add('box', box(10, 5, 20, 26, roifile.ROI_TYPE.RECT), m)
for i, (t, l, b, rr) in enumerate([(30, 40, 47, 60), (5, 60, 16, 71), (60, 60, 64, 63)]): add(f'oval {i}', box(t, l, b, rr, roifile.ROI_TYPE.OVAL), oval(t, l, b, rr))
def fill(P):  # ImageJ's rule for closed outlines: center inside, ties only on the right
    n = np.zeros((H, W), int); P = np.asarray(P, float); px, py = xx + .5, yy + .5
    for (x1, y1), (x2, y2) in zip(np.roll(P, 1, 0), P):
        if y1 != y2: hit = (py >= min(y1, y2)) & (py < max(y1, y2)); n += hit & (x1 + (py - y1) * (x2 - x1) / (y2 - y1) < px - 1e-9)
    return n % 2 == 1
for nm, P in {'diamond': [(80, 40), (100, 60), (80, 80), (60, 60)], 'poly': [(3, 60), (30, 63), (22, 90), (9, 71)]}.items(): add(nm, roifile.ImagejRoi.frompoints(np.array(P, 'i4')), fill(P))
P = [(100.3, 10.2), (120.9, 14.7), (110.1, 40.6), (99.8, 30.4)]; add('subpixel', roifile.ImagejRoi.frompoints(np.array(P, 'f4')), fill(np.array(P, 'f4')))
s = roifile.ImagejRoi(); s.roitype = roifile.ROI_TYPE.RECT; s.version = 227; s.top, s.left, s.bottom, s.right = 50, 90, 90, 125
rings = [[(90, 50), (125, 50), (125, 90), (90, 90)], [(100, 60), (110, 60), (110, 75), (100, 75)]]; c = []
for q in rings:
    for i, p in enumerate(q): c += [1. if i else 0., *map(float, p)]
    c.append(4.)
s.multi_coordinates = np.array(c, 'f4'); s.shape_roi_size = len(c); m = fill(rings[0]) ^ fill(rings[1]); add('composite', s, m)
bg = box(85, 100, 95, 120, roifile.ROI_TYPE.RECT); m = np.zeros((H, W), bool); m[85:95, 100:120] = True; add('Background', bg, m)
def tob(q): return q.tobytes()
pt = roifile.ImagejRoi.frompoints(np.array([(5, 5), (9, 9)], 'i4')); pt.roitype = roifile.ROI_TYPE.POINT; ln = box(5, 5, 20, 20, roifile.ROI_TYPE.LINE); far = box(500, 500, 520, 520, roifile.ROI_TYPE.RECT)
with zipfile.ZipFile(d + '/RoiSet.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for n, q in Z: z.writestr(n + '.roi', tob(q))
    z.writestr('points.roi', tob(pt)); z.writestr('line.roi', tob(ln)); z.writestr('far.roi', tob(far)); z.writestr('readme.txt', 'x')
open(d + '/box.roi', 'wb').write(tob(Z[0][1])); open(d + '/diamond.roi', 'wb').write(tob(Z[4][1])); open(d + '/cut.zip', 'wb').write(open(d + '/RoiSet.zip', 'rb').read()[:900])
tifffile.imwrite(d + '/overlay.tif', mov[0], imagej=True, metadata={'Overlays': [tob(Z[0][1]), tob(Z[4][1])]})
json.dump({'label': means(lab), 'ragged': means(rnd), 'mask8': [mov[:, q == k].mean(1).tolist() for q in [cc(rnd8, connectivity=2)] for k in range(1, q.max() + 1)], 'dark': int(cc(lab > 0, connectivity=2).max()), 'half': means(np.kron(small, np.ones((2, 2), 'u2'))), 'roi': J}, open(d + '/ref.json', 'w'))
