# Compares the depth map written by seg3d_test.js with SciPy. python3 tests/seg3d_test.py OUT.json
import json, sys, numpy as np
from scipy.ndimage import distance_transform_edt
j = json.load(open(sys.argv[1])); m = np.array(j['mask']).reshape(j['shape']); d = np.array(j['depth']).reshape(j['shape'])
e = np.abs(distance_transform_edt(m, sampling=j['step']) - d).max(); print('largest difference from SciPy:', e); assert e < 1e-4; print('ok depth map equals SciPy')
