"""Second half of lif_test.js: compares every plane with the readlif package."""
import hashlib, json, sys
import numpy as np
from readlif.reader import LifFile

for r in json.load(open(sys.argv[1])):
    im = LifFile(r['file']).get_image(r['pos'])
    d = im.dims
    assert (d.x, d.y, d.z, d.t, im.channels) == (r['nx'], r['ny'], r['nz'], r['nt'], r['nw']), (r['name'], d)
    for key, s in zip(('dx', 'dy', 'dz'), im.scale):
        assert not s or abs(r[key] * abs(s) - 1) < 1e-6 or r['nz'] == 1 and key == 'dz', (key, r[key], s)
    sums = iter(r['sums'])
    for t in range(d.t):
        for z in range(d.z):
            for c in range(im.channels):
                assert hashlib.sha256(np.array(im.get_frame(z=z, t=t, c=c)).tobytes()).hexdigest() == next(sums), (r['name'], t, z, c)
    print('ok', r['name'], len(r['sums']), 'planes identical;', r['colors'], r['objective'], r['acquired'], [round(r[k], 3) for k in ('dx', 'dy', 'dz')])
