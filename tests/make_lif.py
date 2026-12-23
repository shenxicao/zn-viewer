"""Synthetic Leica files for the cases the lab files do not have.
python3 make_lif.py DIR writes them; after node lif_test.js OUT.json DIR/*.lif, python3 make_lif.py DIR OUT.json compares."""
import hashlib, json, os, struct, sys
import numpy as np

rng = np.random.default_rng(3)
FT = 133_000_000_000_000_000  # a Windows time in 2022


def series(name, dims, bits, chans, dtype, block, order, pad=0, times=None, hexed=False):
    """dims: {id: n}; order: dimension ids from the fastest, 'c' for channels; pad: extra bytes after each line."""
    b, inc, n = np.dtype(dtype).itemsize, {}, 0
    step = b
    for k in order:
        inc[k] = step
        step *= chans if k == 'c' else dims[k]
        if k == 1:
            step += pad
    raw = np.zeros(step, np.uint8)
    shape = [dims.get(k, 1) for k in (10, 4, 3)] + [chans, dims.get(2, 1), dims[1]]
    if 2 not in dims:  # xz or xt scan: the second scanned direction is vertical
        y = next(k for k in order if k not in (1, 'c'))
        shape = [1, dims.get(4, 1) if y != 4 else 1, dims.get(3, 1) if y != 3 else 1, chans, dims[y], dims[1]]
    else:
        y = 2
    a = rng.random(shape).astype(dtype) if dtype == 'f4' else rng.integers(0, 2 ** bits, shape).astype(dtype)
    m, t, z, c, yy, x = np.indices(shape)
    off = m * inc.get(10, 0) + t * (inc.get(4, 0) if y != 4 else 0) + z * (inc.get(3, 0) if y != 3 else 0) + c * inc['c'] + yy * inc[y] + x * inc[1]
    src = a.astype('<' + np.dtype(dtype).str[1:]).tobytes()
    src = np.frombuffer(src, np.uint8).reshape(-1, b)
    for i in range(b):
        raw[off.ravel() + i] = src[:, i]
    unit = {1: 'm', 2: 'm', 3: 'm', 4: 's', 10: ''}
    size = {1: 5e-7 * (dims[1] - 1), 2: 5e-7 * (dims.get(2, 1) - 1), 3: 2e-6 * (dims.get(3, 1) - 1), 4: .25 * (dims.get(4, 1) - 1), 10: 0}
    ch = ''.join(f'<ChannelDescription DataType="{int(dtype == "f4")}" ChannelTag="0" Resolution="{bits}" LUTName="{["Red", "Cyan", "Gray"][i]}" BytesInc="{i * inc["c"]}" BitInc="0"/>' for i in range(chans))
    dd = ''.join(f'<DimensionDescription DimID="{k}" NumberOfElements="{n}" Origin="0" Length="{size[k]:e}" Unit="{unit[k]}" BitInc="0" BytesInc="{inc[k]}"/>' for k, n in dims.items())
    ts = ''
    if times is not None:
        q = [FT + int(round(v * 1e7)) for v in np.repeat(times, dims.get(3, 1) * chans)]
        ts = f'<TimeStampList NumberOfTimeStamps="{len(q)}">' + (' '.join(f'{v:x}' for v in q) if hexed else ''.join(f'<TimeStamp HighInteger="{v >> 32}" LowInteger="{v & 0xffffffff}"/>' for v in q)) + '</TimeStampList>'
    xml = f'<Element Name="{name}"><Data><Image><ImageDescription><Channels>{ch}</Channels><Dimensions>{dd}</Dimensions></ImageDescription>{ts}</Image></Data><Memory Size="{len(raw)}" MemoryBlockID="{block}"/></Element>'
    sums = [[hashlib.sha256(p.astype(dtype).tobytes()).hexdigest() for p in tile.reshape(-1, *shape[4:])] for tile in a]
    return xml, block, raw.tobytes(), sums, None if times is None else list(np.array(times) - times[0])


def write(path, version, items):
    xml = f'<LMSDataContainerHeader Version="{version}"><Element Name="test"><Memory Size="0" MemoryBlockID="MemBlock_0"/><Children>' + ''.join(i[0] for i in items) + '</Children></Element></LMSDataContainerHeader>'
    with open(path, 'wb') as f:
        t = xml.encode('utf-16le')
        f.write(struct.pack('<iiBi', 0x70, len(t) + 5, 0x2A, len(xml)) + t)
        for block, raw in [('MemBlock_0', b'')] + [i[1:3] for i in items]:
            d = block.encode('utf-16le')
            f.write(struct.pack('<iiB', 0x70, len(d) + (14 if version == 2 else 10), 0x2A) + struct.pack('<q' if version == 2 else '<i', len(raw)) + struct.pack('<Bi', 0x2A, len(block)) + d + raw)


T = [0, .25, .5, .8, 1.1]
FILES = {
    'v2.lif': (2, [
        series('preview', {1: 9, 2: 7}, 8, 1, 'u1', 'MemBlock_1', [1, 2, 'c']),
        series('time 12 bit', {1: 20, 2: 16, 3: 3, 4: 5}, 12, 2, 'u2', 'MemBlock_2', [1, 2, 'c', 3, 4], times=T),
        series('hex times', {1: 20, 2: 16, 4: 5}, 16, 1, 'u2', 'MemBlock_3', [1, 2, 'c', 4], times=T, hexed=True),
        series('tiles', {1: 12, 2: 10, 3: 2, 10: 3}, 8, 2, 'u1', 'MemBlock_4', [1, 2, 'c', 3, 10]),
        series('padded', {1: 11, 2: 6, 3: 4}, 8, 1, 'u1', 'MemBlock_5', [1, 2, 'c', 3], pad=5),
        series('channels by line', {1: 12, 2: 8, 3: 2}, 16, 3, 'u2', 'MemBlock_6', [1, 'c', 2, 3]),
        series('channels by pixel', {1: 12, 2: 8}, 8, 3, 'u1', 'MemBlock_7', ['c', 1, 2]),
        series('float', {1: 12, 2: 8, 3: 2}, 32, 1, 'f4', 'MemBlock_8', [1, 2, 'c', 3]),
        series('xz scan', {1: 12, 3: 9, 4: 3}, 8, 2, 'u1', 'MemBlock_9', [1, 3, 'c', 4]),
    ]),
    'v1.lif': (1, [series('old', {1: 12, 2: 8, 3: 3}, 8, 2, 'u1', 'MemBlock_1', [1, 2, 'c', 3])]),
}
if len(sys.argv) == 2:
    os.makedirs(sys.argv[1], exist_ok=True)
    for n, (v, items) in FILES.items():
        write(os.path.join(sys.argv[1], n), v, items)
else:
    got = json.load(open(sys.argv[2]))
    for n, (v, items) in FILES.items():
        mine = [g for g in got if os.path.basename(g['file']) == n]
        want = [(tile, i[4]) for i in items for tile in i[3]]
        assert len(mine) == len(want), (n, len(mine), len(want))
        for g, (sums, times) in zip(mine, want):
            assert g['sums'] == sums, (n, g['name'])
            if times:
                assert np.allclose(g['times'], times, atol=1e-6), (g['name'], g['times'])
            print('ok', n, g['name'], g['nx'], g['ny'], 'z', g['nz'], 't', g['nt'], 'ch', g['nw'], 'times' if times else '')
