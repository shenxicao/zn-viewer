"""TIFF variants with known pixels for tests/tiff_test.js: python3 tests/make_tiffs.py OUTDIR (needs numpy, tifffile, imagecodecs for LZW/Zstd)."""
import json, os, sys, numpy as np, tifffile
out = sys.argv[1]; os.makedirs(out, exist_ok=True); rng = np.random.default_rng(3); exp = {}
def note(name, a, **k):  # a: C Z T Y X
    a = np.asarray(a); y, x = np.mgrid[0:a.shape[3], 0:a.shape[4]]; w = (y * 31 + x * 7) % 101 + 1
    exp[name] = dict(shape=list(a.shape), sums=[[[float((a[c, z, t].astype('f8') * w).sum()) for t in range(a.shape[2])] for z in range(a.shape[1])] for c in range(a.shape[0])], **k)
u16 = rng.integers(0, 60000, (3, 4, 5, 70, 90), dtype='u2'); czt = lambda a, order: np.transpose(a, ['CZTYX'.index(o) for o in order])
W = tifffile.imwrite
for comp in (None, 'zlib', 'lzw', 'zstd', 'packbits'):
    for tile in (None, (32, 48)):
        for pred in ((None, True) if comp in ('zlib', 'lzw', 'zstd') else (None,)):
            n = f"z_{comp}_{'tile' if tile else 'strip'}_{'pred' if pred else 'nopred'}.tif"; W(f'{out}/{n}', u16[0, :, 0], compression=comp, tile=tile, predictor=pred, photometric='minisblack', metadata=None); note(n, u16[:1, :, :1])
f32 = rng.normal(0, 5, (1, 3, 1, 70, 90)).astype('f4'); W(f'{out}/f32_pred.tif', f32[0, :, 0], compression='zlib', predictor=True, tile=(32, 32), photometric='minisblack', metadata=None); note('f32_pred.tif', f32)
f64 = rng.integers(-5000, 5000, (1, 2, 1, 70, 90)).astype('f8') / 8; W(f'{out}/f64.tif', f64[0, :, 0], photometric='minisblack', metadata=None); note('f64.tif', f64)
W(f'{out}/big_endian.tif', u16[0, :, 0], byteorder='>', compression='zlib', predictor=True, photometric='minisblack', metadata=None); note('big_endian.tif', u16[:1, :, :1])
W(f'{out}/bigtiff_i16.tif', (u16[0, :, 0] // 2).astype('i2') - 9000, bigtiff=True, photometric='minisblack', metadata=None); note('bigtiff_i16.tif', (u16[:1, :, :1] // 2).astype('i4') - 9000)
for pl in ('contig', 'separate'):
    a = u16[:2, 0, 0]; W(f'{out}/samples_{pl}.tif', a if pl == 'separate' else np.moveaxis(a, 0, -1), planarconfig=pl, photometric='minisblack', metadata=None, tile=(32, 32), compression='zlib', extrasamples=['unspecified']); note(f'samples_{pl}.tif', u16[:2, :1, :1])
W(f'{out}/ij_hyper.tif', czt(u16, 'TZCYX'), imagej=True, metadata={'axes': 'TZCYX', 'finterval': 0.25, 'spacing': 2.0, 'unit': 'um'}, resolution=(2, 2)); note('ij_hyper.tif', u16, step=0.25, dz=2.0, dx=0.5)
for order in ('TZCYX', 'CTZYX', 'ZCTYX'):
    n = f'ome_{order}.ome.tif'; T, Z, C = u16.shape[2], u16.shape[1], u16.shape[0]
    W(f'{out}/{n}', czt(u16, order), ome=True, photometric='minisblack', metadata={'axes': order, 'PhysicalSizeX': 0.3, 'PhysicalSizeXUnit': 'µm', 'TimeIncrement': 200., 'TimeIncrementUnit': 'ms', 'Channel': {'Name': ['GCaMP7s', 'tdTomato', 'TD']}}); note(n, u16, step=0.2, dx=0.3, colors=['Green', 'Red', 'Gray'])
# one data set over several files, the description only in the first; the planes of one channel are out of order
d = f'{out}/set'; os.makedirs(d, exist_ok=True); C, T = 2, 5; name = lambda c, t: f'set_Cycle00001_Ch{c+1}_{t+1:06d}.ome.tif'
td = ''.join(f'<TiffData FirstC="{c}" FirstT="{t}" FirstZ="0" IFD="0" PlaneCount="1"><UUID FileName="{name(c,t)}">urn:uuid:{c}{t}</UUID></TiffData>' for t in range(T) for c in range(C))
xml = f'<?xml version="1.0"?><OME xmlns="http://www.openmicroscopy.org/Schemas/OME/2012-06"><Image ID="Image:1"><Pixels ID="Pixels:1" DimensionOrder="XYZCT" SizeX="90" SizeY="70" SizeC="{C}" SizeZ="1" SizeT="{T}" Type="uint16" PhysicalSizeX="0.45"><Channel ID="Channel:1:0" Name="Ch1"/><Channel ID="Channel:1:1" Name="Ch2"/>{td}</Pixels></Image></OME>'
rest = f'<?xml version="1.0"?><OME xmlns="http://www.openmicroscopy.org/Schemas/OME/2012-06"><BinaryOnly MetadataFile="{name(0,0)}" UUID="urn:uuid:00"/></OME>'
for c in range(C):
    for t in range(T): W(f'{d}/{name(c,t)}', u16[c, 0, t], photometric='minisblack', description=xml if c == t == 0 else rest, metadata=None)
frames = ''.join(f'<Frame relativeTime="{t*.2:.3f}" absoluteTime="{t*.2+.1:.3f}" index="{t+1}">' + ''.join(f'<File channel="{c+1}" filename="{name(c,t)}"/>' for c in range(C)) + '</Frame>' for t in range(T))
open(f'{d}/set.xml', 'w', encoding='utf-8-sig').write(f'<?xml version="1.0" encoding="utf-8"?><PVScan><Sequence cycle="1">{frames}</Sequence></PVScan>')
open(f'{d}/set_Cycle00001_VoltageRecording_001.csv', 'w').write('Time(ms), Input 3, Input 4\n' + ''.join(f'{m}, {4.9 if 450 <= m < 500 else 0.01}, {0.01 * (m % 3)}\n' for m in range(0, 1000, 10)))
for f in (name(0, 0), name(1, 3)): note('set/' + f, u16[:2, :1], step=0.2, signal=[0.01, 0.01, 4.9, 0.01, 0.01])
json.dump(exp, open(f'{out}/expected.json', 'w'))
