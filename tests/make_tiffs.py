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
# as Micro-Manager writes it: two descriptions in the first image (OME, then ImageJ), a gap with its own metadata between the images, pixel size per cm
import struct
def mm(name, a, alone=False, ms=250, dz=1.5, chs=('GFP', 'mCherry', 'BF'), xml=None):  # a: T Z C Y X; alone: the OME description is in another file of the set, which is not here
    T, Z, C, Y, X = a.shape; n = T * Z * C; px = f'<Pixels ID="Pixels:0" DimensionOrder="XYCZT" Type="uint16" SizeX="{X}" SizeY="{Y}" SizeC="{C}" SizeZ="{Z}" SizeT="{T}" PhysicalSizeX="2.0" PhysicalSizeY="2.0" PhysicalSizeZ="1.5" TimeIncrement="250" TimeIncrementUnit="ms">'
    ome = ('<?xml version="1.0" encoding="UTF-8"?><OME xmlns="http://www.openmicroscopy.org/Schemas/OME/2013-06"><Image ID="Image:0">' + px + ''.join(f'<Channel ID="Channel:0:{c}" Name="c{c}"/>' for c in range(C))
           + ''.join(f'<TiffData IFD="{(t * Z + z) * C + c}" FirstC="{c}" FirstT="{t}" FirstZ="{z}" PlaneCount="1"/>' for t in range(T) for z in range(Z) for c in range(C)) + '</Pixels></Image></OME>').encode() + b'\0'
    if alone: ome = b'<?xml version="1.0" encoding="UTF-8"?><OME xmlns="http://www.openmicroscopy.org/Schemas/OME/2013-06"><BinaryOnly MetadataFile="not_here_Pos000.ome.tif" UUID="urn:uuid:1"/></OME>\0'
    if xml: ome = xml.encode() + b'\0'
    ij = f'ImageJ=1.51s\nimages={n}\nchannels={C}\nslices={Z}\nframes={T}\nhyperstack=true\nmode=composite\nunit=um\nspacing=1.5\nloop=false\n'.encode() + b'\0'
    own = json.dumps({'Frames': T, 'Slices': Z, 'Channels': C, 'z-step_um': dz, 'Interval_ms': 0, 'ChNames': list(chs)[:C]}).encode(); own += b' ' * (len(own) % 2); places = []
    buf = bytearray(b'II*\0' + struct.pack('<I', 40 + len(own)) + bytes(24) + struct.pack('<II', 2355492, len(own)) + own)  # its own header: where the list of planes is, and a summary
    size = X * Y * 2
    for k, p in enumerate(a.reshape(n, Y, X)):
        tags = [(256, 4, 1, X), (257, 4, 1, Y), (258, 3, 1, 16), (259, 3, 1, 1), (262, 3, 1, 1)] + ([(270, 2, len(ome), ome), (270, 2, len(ij), ij)] if k == 0 else []) + [(273, 4, 1, 'px'), (277, 3, 1, 1), (278, 4, 1, Y), (279, 4, 1, size), (282, 5, 1, struct.pack('<II', 5000, 1)), (283, 5, 1, struct.pack('<II', 5000, 1)), (296, 3, 1, 3), (51123, 2, 200, (b'{"Frame":%d,"ElapsedTime-ms":%d}' % (k // C // Z, ms * (k // C // Z))).ljust(200, b' '))]
        at = len(buf); places.append(at); ptr = at + 2 + 12 * len(tags) + 4; rest = b''; rows = b''; where = ptr  # directory, pixels, then the long values
        for tag, typ, cnt, v in tags:
            if v == 'px': v = where
            if isinstance(v, bytes): rows += struct.pack('<HHII', tag, typ, cnt, where + size + len(rest)); rest += v + b'\0' * (len(v) % 2)
            else: rows += struct.pack('<HHI', tag, typ, cnt) + struct.pack('<HH' if typ == 3 else '<I', *((v, 0) if typ == 3 else (v,)))
        end = where + size + len(rest); buf += struct.pack('<H', len(tags)) + rows + struct.pack('<I', 0 if k == n - 1 else end) + p.astype('<u2').tobytes() + rest
    if alone: struct.pack_into('<II', buf, 8, 54773648, len(buf)); buf += struct.pack('<II', 3453623, n) + b''.join(struct.pack('<5I', k % C, k // C % Z, k // C // Z, 1, places[k]) for k in range(n))
    open(f'{out}/{name}', 'wb').write(buf)
mm('micromanager.ome.tif', czt(u16, 'TZCYX')); note('micromanager.ome.tif', u16, step=0.25, dz=1.5, dx=2.0)
mm('micromanager_alone.ome.tif', czt(u16, 'TZCYX'), alone=True); note('micromanager_alone.ome.tif', u16, step=0.25, dz=1.5, dx=2.0)
# two positions, each in its own file, described together in the first one: every file has its own times, section distance and channel names. Without the names of the files in the text, the file's own list counts
def position(i, files, a, ms, dz, chs):
    T, Z, C, Y, X = a.shape; tif = lambda k: f'IFD="{k}" PlaneCount="1">' + (f'<UUID FileName="{files[i]}">urn:uuid:{i}</UUID>' if files else '') + '</TiffData>'
    return (f'<Image ID="Image:{i}" Name="Pos{i}"><Pixels ID="Pixels:{i}" DimensionOrder="XYCZT" Type="uint16" SizeX="{X}" SizeY="{Y}" SizeC="{C}" SizeZ="{Z}" SizeT="{T}" PhysicalSizeX="2.0" PhysicalSizeY="2.0" PhysicalSizeZ="{dz}">'
            + ''.join(f'<Channel ID="Channel:{i}:{c}" Name="{chs[c]}"/>' for c in range(C)) + ''.join(f'<TiffData FirstC="{c}" FirstT="{t}" FirstZ="{z}" ' + tif((t * Z + z) * C + c) for t in range(T) for z in range(Z) for c in range(C))
            + ''.join(f'<Plane TheC="{c}" TheZ="{z}" TheT="{t}" DeltaT="{t * ms}" DeltaTUnit="ms"/>' for t in range(T) for z in range(Z) for c in range(C)) + '</Pixels></Image>')
for d, named in (('mmset', True), ('mmset_unnamed', False)):
    os.makedirs(f'{out}/{d}', exist_ok=True); files = [f'two_MMStack_Pos{i}.ome.tif' for i in (0, 1)]; kinds = [dict(ms=250, dz=1.5, chs=('GFP', 'mCherry', 'BF')), dict(ms=300, dz=2.5, chs=('Cy5', 'DAPI', 'FITC'))]; data = [u16, u16[:, :, ::-1]]
    xml = '<?xml version="1.0"?><OME xmlns="http://www.openmicroscopy.org/Schemas/OME/2013-06">' + ''.join(position(i, files if named else None, czt(data[i], 'TZCYX'), **kinds[i]) for i in (0, 1)) + '</OME>'
    for i in (0, 1): mm(f'{d}/{files[i]}', czt(data[i], 'TZCYX'), alone=True, xml=xml if i == 0 else f'<?xml version="1.0"?><OME xmlns="http://www.openmicroscopy.org/Schemas/OME/2013-06"><BinaryOnly MetadataFile="{files[0]}" UUID="urn:uuid:0"/></OME>', **kinds[i]); note(f'{d}/{files[i]}', data[i], step=kinds[i]['ms'] / 1000, dz=kinds[i]['dz'], dx=2.0, names=list(kinds[i]['chs'])[:data[i].shape[0]])
# ImageJ: units of the section distance and of time, and signed values, which ImageJ stores as value + 32768
W(f'{out}/ij_nm.tif', czt(u16, 'TZCYX'), imagej=True, metadata={'axes': 'TZCYX', 'finterval': 2.0, 'tunit': 'minutes', 'spacing': 300.0, 'unit': 'nm'}, resolution=(1 / 65, 1 / 65)); note('ij_nm.tif', u16, step=120, dz=0.3, dx=0.065)
i16 = (u16[:1] // 2).astype('i4') - 9000
W(f'{out}/ij_signed.tif', (czt(i16, 'TZCYX') + 32768).astype('u2'), imagej=True, metadata={'axes': 'TZCYX', 'cf': 0, 'c0': -32768, 'c1': 1, 'vunit': 'Gray Value'}); note('ij_signed.tif', i16)
W(f'{out}/ij_signed_zip.tif', (czt(i16, 'TZCYX') + 32768).astype('u2'), imagej=True, compression='zlib', metadata={'axes': 'TZCYX', 'cf': 0, 'c0': -32768, 'c1': 1, 'vunit': 'Gray Value'}); note('ij_signed_zip.tif', i16)
# OME with sizes that are not lengths in micrometers
for unit, v, dx in (('pixel', 1.0, None), ('Å', 2.5, 2.5e-4)):
    n = f'ome_{"px" if dx is None else "angstrom"}.ome.tif'; W(f'{out}/{n}', u16[0, :, 0], ome=True, photometric='minisblack', metadata={'axes': 'ZYX', 'PhysicalSizeX': v, 'PhysicalSizeXUnit': unit, 'PhysicalSizeY': v, 'PhysicalSizeYUnit': unit}); note(n, u16[:1, :, :1], **({'nodx': True} if dx is None else {'dx': dx}))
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
