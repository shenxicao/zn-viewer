"""Synthetic test files: CZI written by Zeiss's own library (pylibCZIrw), ND2 written here and checked with the nd2 package."""
import numpy as np, struct, zlib, os, sys
if "--nd2-only" not in sys.argv: from pylibCZIrw import czi as pyczi
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(7)
def cells(t, z, c, H=96, W=128, dtype=np.uint16):
    y, x = np.mgrid[0:H, 0:W]
    img = 200 + 40 * c + rng.integers(0, 30, (H, W))
    for k, (cx, cy) in enumerate([(40, 30), (90, 60)]):
        cx2 = cx + 1.5 * t * (1 if k == 0 else 0)   # the first cell drifts to the right
        amp = (1500 + 600 * c) * (1 + (0.8 if (k == 0 and 4 <= t < 8) else 0)) * np.exp(-0.5 * ((z - 1) / 1.5) ** 2)
        img = img + amp * np.exp(-((x - cx2) ** 2 + (y - cy) ** 2) / (2 * 6.0 ** 2))
    return np.clip(img, 0, np.iinfo(dtype).max).astype(dtype)

# ---- CZI: 2 channels, 3 Z, 12 T, uint16, zstd1 with hi-lo packing; and an uncompressed 2-scene file
def czi(name, comp, scenes=1, nt=12, nz=3, nc=2):
    with pyczi.create_czi(os.path.join(OUT, name), exist_ok=True, compression_options=comp) as d:
        for s in range(scenes):
            for t in range(nt):
                for z in range(nz):
                    for c in range(nc):
                        d.write(data=cells(t, z, c + s)[..., None], plane={"C": c, "Z": z, "T": t}, scene=s, location=(s * 300, s * 10))
        d.write_metadata(document_name=name, channel_names={0: "GCaMP7s", 1: "mScarlet"}, scale_x=0.325e-6, scale_y=0.325e-6, scale_z=0.5e-6)
if "--nd2-only" not in sys.argv: czi('syn_zstd1.czi', "zstd1:ExplicitLevel=2;PreProcess=HiLoByteUnpack")
if "--nd2-only" not in sys.argv: czi('syn_zstd0.czi', "zstd0:ExplicitLevel=1", nt=3)
if "--nd2-only" not in sys.argv: czi('syn_raw_2scenes.czi', "uncompressed:", scenes=2, nt=4)

# ---- ND2 writer (version 3 "lite variant" metadata)
def lv(name, val):
    nm = (name + '\0').encode('utf-16-le'); head = lambda t: struct.pack('BB', t, len(name) + 1) + nm
    if isinstance(val, bool): return head(1) + struct.pack('B', val)
    if isinstance(val, int): return head(3) + struct.pack('<I', val)
    if isinstance(val, float): return head(6) + struct.pack('<d', val)
    if isinstance(val, str): return head(8) + (val + '\0').encode('utf-16-le')
    if isinstance(val, bytes): return head(9) + struct.pack('<Q', len(val)) + val
    if isinstance(val, (dict, list)):
        items = [lv(k, v) for k, v in val.items()] if isinstance(val, dict) else [lv('', v) for v in val]
        body = b''.join(items); h = head(11); total = len(h) + 12 + len(body)
        return h + struct.pack('<IQ', len(items), total) + body + b'\0' * (8 * len(items))
    raise TypeError(type(val))
MAGIC = 0x0ABECEDA
def nd2(name, nt, npos, nz, nc, order, compress=False, pad=0):
    path = os.path.join(OUT, name); H, W = 96, 128; chunks = []; f = open(path, 'wb')
    def chunk(nm, data, namelen=None):
        nmb = nm.encode(); nl = namelen or (4072 if nm.startswith('ImageDataSeq') else len(nmb))
        chunks.append((nm, f.tell())); f.write(struct.pack('<IIQ', MAGIC, nl, len(data)) + nmb.ljust(nl, b'\0') + data)
    f.write(struct.pack('<IIQ', MAGIC, 32, 64) + b'ND2 FILE SIGNATURE CHUNK NAME01!' + b'Ver3.0'.ljust(64, b'\0'))
    rowbytes = W * nc * 2 + pad
    chunk('ImageAttributesLV!', lv('SLxImageAttributes', {'uiWidth': W, 'uiWidthBytes': rowbytes, 'uiHeight': H, 'uiComp': nc, 'uiBpcInMemory': 16, 'uiBpcSignificant': 16, 'uiSequenceCount': nt * npos * nz, 'uiTileWidth': W, 'uiTileHeight': H, 'eCompression': 0 if compress else 2, 'dCompressionParam': -1.0}))
    planes = {f'a{c}': {'uiCompCount': 1, 'uiSampleIndex': c, 'sDescription': ['GCaMP7s', 'mScarlet-3I', 'DIC'][c], 'uiColor': [0x00FF00, 0x0000FF, 0xFFFFFF][c],
              'pFluorescentProbe': {'m_EmissionSpectrum': {'uiCount': 1, 'pPoint': {'Point0': {'eType': 2, 'dWavelength': [515.0, 594.0, 0.0][c], 'dTValue': 1.0}}}}} for c in range(nc)}
    chunk('ImageMetadataSeqLV|0!', lv('SLxPictureMetadata', {'dCalibration': 0.108, 'bCalibrated': True, 'wsObjectiveName': 'Plan Apo 60x Oil', 'dObjectiveNA': 1.4, 'sPicturePlanes': {'uiCount': nc, 'uiCompCount': nc, 'sPlaneNew': planes}}))
    loopdef = {'T': (1, {'uiCount': nt, 'dStart': 0.0, 'dPeriod': 2000.0, 'dDuration': 0.0}), 'P': (2, {'uiCount': npos, 'Points': [{'dPosX': 10.0 * i, 'dPosY': 0.0, 'dPosZ': 0.0, 'dPosName': f'well{i+1}'} for i in range(npos)]}), 'Z': (4, {'uiCount': nz, 'dZLow': 0.0, 'dZHigh': 0.3 * (nz - 1), 'dZStep': 0.3, 'dZHome': 0.0, 'iType': 2})}
    counts = {'T': nt, 'P': npos, 'Z': nz}; order = [a for a in order if counts[a] > 1]
    exp = None
    for a in reversed(order):
        et, pars = loopdef[a]; e = {'eType': et, 'uLoopPars': pars, 'uiNextLevelCount': 1 if exp else 0}
        if a == 'P': e['pItemValid'] = bytes([1] * npos)
        if exp: e['ppNextLevelEx'] = [exp]
        exp = e
    if exp: chunk('ImageMetadataLV!', lv('SLxExperiment', exp))
    chunk('ImageTextInfoLV!', lv('SLxImageTextInfo', {'TextInfoItem_9': '12/8/2026  1:00:00 PM', 'TextInfoItem_13': 'Plan Apo 60x Oil'}))
    ref = {}; times = []; seq = 0
    import itertools
    for idx in itertools.product(*[range(counts[a]) for a in order]):
        co = dict(zip(order, idx)); t, p, z = co.get('T', 0), co.get('P', 0), co.get('Z', 0)
        fr = np.stack([cells(t, z, c + p) for c in range(nc)], -1)   # Y, X, C
        for c in range(nc): ref[(p, t, z, c)] = fr[..., c]
        rows = fr.reshape(H, -1).astype('<u2').tobytes()
        if pad: rows = b''.join(rows[r * W * nc * 2:(r + 1) * W * nc * 2] + b'\0' * pad for r in range(H))
        tm = 2000.0 * t + 37.0 * z + 5.0 * p; times.append(tm)
        chunk(f'ImageDataSeq|{seq}!', struct.pack('<d', tm) + (zlib.compress(rows) if compress else rows)); seq += 1
    chunk('CustomData|AcqTimesCache!', struct.pack(f'<{len(times)}d', *times))
    stim = [5.0 if 4 <= (i // (len(times) // nt)) < 8 else 0.0 for i in range(len(times))] if order and order[0] == 'T' else [0.0] * len(times)
    chunk('CustomDataVar|CustomDataV2_0!', lv('CustomTagDescription_v1.0', {'Tag0': {'ID': 'Dev1/ao0', 'Type': 3, 'Group': 1, 'Size': len(times), 'Desc': 'Dev1/ao0', 'Unit': 'V'}}))
    chunk('CustomData|Dev1/ao0!', struct.pack(f'<{len(times)}d', *stim))
    mpos = f.tell(); body = b''.join(nm.encode() + struct.pack('<QQ', off, 0) for nm, off in chunks) + b'ND2 CHUNK MAP SIGNATURE 0000001!' + struct.pack('<Q', mpos)
    f.write(struct.pack('<IIQ', MAGIC, 32, len(body)) + b'ND2 FILEMAP SIGNATURE NAME 0001!' + body)
    f.write(b'ND2 CHUNK MAP SIGNATURE 0000001!' + struct.pack('<Q', mpos)); f.close()
    np.savez(path + '.ref.npz', **{f'{p}_{t}_{z}_{c}': v for (p, t, z, c), v in ref.items()})
nd2('multi.nd2', 12, 2, 3, 2, 'TPZ')
nd2('syn_t12_z3_c2.nd2', 12, 1, 3, 2, 'TZ')
nd2('syn_p2_t4_z3_c3_pad.nd2', 4, 2, 3, 3, 'PTZ', pad=4)
nd2('syn_t5_p2_c2_zlib.nd2', 5, 2, 1, 2, 'TP', compress=True)
print('ok')
