"""Published microscope files for public_files_test.js: writes public_files.json with the values that separate readers give.
Needed only when a file is added to LIST: pip install nd2 czifile liffile imagecodecs, then python3 tests/public_files.py CACHE_DIR
The files stay on Zenodo; the repository holds only their addresses, licenses and expected values."""
import hashlib, json, os, subprocess, sys, urllib.parse, urllib.request
import numpy as np

# (Zenodo record, file name)
LIST = [
    (23325144, 'Feng_Transcription_Coacervation_SI_Fig04C.nd2'), (20503086, 'popcpopg2_AX_001.nd2'), (24089867, '12 well_AR_4x.nd2'),
    (24363428, 'ZC.nd2'), (15679243, 'leadingstrand_noATP_001.nd2'),
    (19688024, '20mM_Claurdan_DMSO_control.czi'), (19890985, 'Figure 4 B - LooPINS.czi'), (19047136, 'xt-scan-lsm980.czi'),
    (23982854, 'Source_Data_Figure_5g_scs2 atg13_1.czi'), (24732454, '20250630 02.czi'),
    (18174107, 'confocal_NZ67_H+A_sl.lif'), (15105505, 'Figure5D.lif'), (25316947, '161.lif'),
]


def read(path):
    """First image of the file: values, axis names, pixel size in um, and the reader used."""
    if path.endswith('.nd2'):
        import nd2
        with nd2.ND2File(path) as f:
            return f.asarray(), list(f.sizes), f.voxel_size().x, 'nd2 ' + nd2.__version__
    if path.endswith('.czi'):
        import czifile
        with czifile.CziFile(path) as f:
            s = f.scenes[0]
            return s.asarray(), list(s.sizes), float(s.coords['X'][1] - s.coords['X'][0]) * 1e6, 'czifile ' + czifile.__version__
    import liffile
    with liffile.LifFile(path) as f:
        s = f.images[0]
        return s.asarray(), list(s.sizes), float(s.coords['X'][1] - s.coords['X'][0]) * 1e6, 'liffile ' + liffile.__version__


def expected(path):
    a, ax, um, reader = read(path)
    assert a.dtype in (np.uint8, np.uint16), a.dtype
    if 'S' in ax:  # color picture: its three colors count as channels
        if path.endswith('.nd2'):  # Nikon stores blue, green, red and nd2 returns them so; seen on the red stain (Alizarin Red) of 24089867
            a = np.flip(a, ax.index('S'))
        ax[ax.index('S')] = 'C'
    for x in 'TZCY':  # a line scan has no Y: each line is one time point
        if x not in ax:
            a, ax = a[None], [x] + ax
    a = a.transpose([ax.index(x) for x in 'TZCYX'])
    nt, nz, nc, ny, nx = a.shape
    planes = a.reshape(-1, ny, nx)
    return dict(reader=reader, nx=nx, ny=ny, nz=nz, nt=nt, channels=nc, um_per_pixel=round(um, 6),
                first_plane=[[int(p.min()), int(p.max()), int(p.sum(dtype=np.int64))] for p in planes[:nc]],
                planes=[hashlib.sha256(p.astype('<u2').tobytes()).hexdigest()[:16] for p in planes])


if __name__ == '__main__':
    cache, out = sys.argv[1], []
    os.makedirs(cache, exist_ok=True)
    for rec, name in LIST:
        r = json.load(urllib.request.urlopen(f'https://zenodo.org/api/records/{rec}'))
        m, f = r['metadata'], next(f for f in r['files'] if f['key'] == name)
        url = f'https://zenodo.org/api/records/{rec}/files/{urllib.parse.quote(name)}/content'
        path = os.path.join(cache, f'{rec}{os.path.splitext(name)[1]}')
        if not os.path.exists(path):
            subprocess.run(['curl', '-fsSL', '--retry', '3', '-o', path, url], check=True)
        md5 = hashlib.md5(open(path, 'rb').read()).hexdigest()
        assert 'md5:' + md5 == f['checksum'], path
        out.append(dict(record=rec, name=name, source=f'https://zenodo.org/records/{rec}', title=m['title'],
                        creators=[c['name'] for c in m['creators']], license=m['license']['id'], url=url, bytes=f['size'], md5=md5,
                        expected=expected(path)))
        print(rec, name, {k: v for k, v in out[-1]['expected'].items() if k != 'planes'})
    json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'public_files.json'), 'w'), indent=1, ensure_ascii=False)
