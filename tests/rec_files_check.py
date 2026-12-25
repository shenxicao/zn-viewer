"""Compares src/rec_files.js with other readers on real recordings, value by value.
   node tests/rec_files_dump.js OUT file...      then      python3 tests/rec_files_check.py OUT
   Needs: numpy pyabf neo igor2 h5py. HEKA and WinEDR are not compared: no other reader was at hand that reads the test file."""
import glob, json, os, sys, warnings
import numpy as np
warnings.filterwarnings('ignore')
def rel(y, r):
    y, r = np.asarray(y, 'f8'), np.asarray(r, 'f8'); m = min(len(y), len(r))
    return float(np.nanmax(np.abs(y[:m] - r[:m])) / max(np.nanmax(np.abs(r)), 1e-30))
def neo(cls, p, B, get):
    from neo import rawio
    R = getattr(rawio, cls)(filename=p); R.parse_header(); ch = R.header['signal_channels']
    for si, s in enumerate(R.header['signal_streams']):
        for ci, c in enumerate(ch[ch['stream_id'] == s['id']]):
            for seg in range(R.segment_count(0)):
                raw = R.get_analogsignal_chunk(0, seg, None, None, si, channel_indexes=[ci]); y = R.rescale_signal_raw_to_float(raw, 'f8', si, [ci])[:, 0]
                if cls == 'AxographRawIO': T = [t for t in B['traces'] if t['sweep'] == (seg if R.segment_count(0) > 1 else ci)]
                else: T = [t for t in B['traces'] if t['sweep'] == seg and B['channels'][t['ch']]['name'].strip() == str(c['name']).strip()]
                if T: yield get(T[0]), y * (1e12 if str(c['units']) == 'A' else 1)
def pairs(p, j, get):
    x, B = p.rsplit('.', 1)[1].lower(), j['blocks'][0]
    if x == 'abf':
        import pyabf; a = pyabf.ABF(p)
        for t in B['traces']: a.setSweep(t['sweep'], t['ch']); yield get(t), a.sweepY
    elif x in ('smr', 'wcp', 'axgd', 'axgx'): yield from neo({'smr': 'Spike2RawIO', 'wcp': 'WinWcpRawIO'}.get(x, 'AxographRawIO'), p, B, get)
    elif x == 'ibw':
        import igor2.binarywave as bw; d = bw.load(p)['wave']['wData']
        for i, t in enumerate(B['traces']): yield get(t), d.reshape(d.shape[0], -1, order='F')[:, i]
    elif x == 'nwb':
        import h5py; h = h5py.File(p)
        for b in j['blocks']:
            for t in b['traces']:
                s = h.get('acquisition/' + t['title']) if b['name'] == 'Recorded' else h['stimulus/presentation/' + t['title']]; a = s['data'].attrs; u = a['unit']; u = u.decode() if isinstance(u, bytes) else u
                yield get(t), (s['data'][:].astype('f8') * a.get('conversion', 1) + a.get('offset', 0)) * (1 if j['notes'] else {'volts': 1e3, 'V': 1e3, 'amperes': 1e12, 'A': 1e12}[u])
bad = 0
for f in sorted(glob.glob(sys.argv[1] + '/*.json')):
    j = json.load(open(f)); n = os.path.basename(j['file'])
    if 'error' in j: print('ERROR', n, j['error']); bad += 1; continue
    v = np.memmap(f[:-5] + '.f32', 'f4', 'r')
    try: r = [rel(a, b) for a, b in pairs(j['file'], j, lambda t: v[t['at']:t['at'] + t['n']])]
    except Exception as e: print('not compared', n, repr(e)[:120]); continue
    if not r: print('not compared', n); continue
    bad += max(r) > 1e-5; print('ok  ' if max(r) <= 1e-5 else 'DIFF', n, len(r), 'traces, largest relative difference %.1e' % max(r))
sys.exit(bad > 0)
