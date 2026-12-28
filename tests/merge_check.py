"""Merged channel files against tifffile and the OME schema: python3 tests/merge_check.py FOLDER (made by merge_test.js). Needs tifffile, numpy, ome-types."""
import sys, os
import numpy as np, tifffile
from ome_types import from_xml, validate_xml

d = sys.argv[1]
read = lambda n: tifffile.imread(os.path.join(d, n))
cases = {  # result: (sources in the order of the channels, which color of a colored picture)
    'slide1_merged.ome.tif': (['slide1_GFP.tif', 'slide1_DAPI.tif'], [None, None]),
    'cell3_merged.ome.tif': (['cell3_ch1.tif', 'cell3_ch2.tif'], [None, None]),
    'well_merged.ome.tif': (['well_d0.tif', 'well_d2.tif'], [2, 0]),
    'stack_merged.ome.tif': (['stack_a.tif', 'stack_b.tif'], [None, None]),
    'movie_merged.ome.tif': (['movie_1.tif', 'movie_2.tif'], [None, None]),
    'float_merged.ome.tif': (['float_1.tif', 'float_2.tif'], [None, None]),
    'signed_merged.ome.tif': (['signed_1.tif', 'signed_2.tif'], [None, None]),
}
bad = 0
for name, (sources, keys) in cases.items():
    with tifffile.TiffFile(os.path.join(d, name)) as t:
        xml, axes, a = t.ome_metadata, t.series[0].axes, t.series[0].asarray()
        kind = t.series[0].kind
    validate_xml(xml)
    ome = from_xml(xml)
    a = np.moveaxis(a, axes.index('C'), 0)
    same = all(np.array_equal(a[i], s if k is None else s[..., k], equal_nan=a.dtype.kind == 'f') and a.dtype == s.dtype for i, (s, k) in enumerate(zip(map(read, sources), keys)))
    good = same and kind == 'ome' and len(a) == 2 and len(ome.images[0].pixels.channels) == 2
    bad += not good
    print('ok  ' if good else 'FAIL', name, axes, a.dtype, [c.name for c in ome.images[0].pixels.channels])
sys.exit(bool(bad))
