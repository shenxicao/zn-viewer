"""The update information of the AppImage, on a small ELF file made here. python3 tests/appimage_test.py
The real runtime and zsyncmake are checked in every release by dev/package_release.py (dev/appimage.py, check)."""
import hashlib, pathlib, struct, sys, tempfile
sys.dont_write_bytecode = True; sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'dev')); import appimage as A
bad = 0
def ok(n, c):
    global bad; print(('ok ' if c else 'FAIL ') + n); bad += not c
def fails(f):
    try: f()
    except SystemExit: return True
def elf(size=1024, fill=b'\0', name=b'.upd_info'):
    names = b'\0.shstrtab\0' + name + b'\0.sha256_sig\0'; code = b'CODE' * 50; at = [64, 64 + len(code), 64 + len(code) + size]; sig = at[2]; text = sig + 1024; table = text + len(names)
    head = b'\x7fELF\x02\x01\x01'.ljust(16, b'\0') + struct.pack('<HHIQQQIHHHHHH', 2, 62, 1, 0, 0, table, 0, 64, 0, 0, 64, 4, 1)
    row = lambda n, o, s: struct.pack('<IIQQQQIIQQ', n, 1, 0, 0, o, s, 0, 0, 1, 0)
    return head + code + fill * size + b'\0' * 1024 + names + row(0, 0, 0) + row(1, text, len(names)) + row(11, at[1], size) + row(12 + len(name), sig, 1024)
e = elf(); w = A.with_info(e); at, size = A.section(e, '.upd_info'); b = A.INFO.encode()
ok('the section is found', (at, size) == (264, 1024)); ok('the text is there, ended by zeros', w[at:at + size] == b + b'\0' * (size - len(b)))
ok('nothing else changes', len(w) == len(e) and w[:at] == e[:at] and w[at + size:] == e[at + size:])
ok('the newest release of the public repository, without a version in the name', A.INFO == 'gh-releases-zsync|shenxicao|zn-viewer|latest|ZN-Viewer-Linux.AppImage.zsync')
ok('too small, filled, missing, or another kind of file: the release stops', all(fails(lambda x=x: A.with_info(x)) for x in [elf(40), elf(fill=b'x'), elf(name=b'.other'), b'MZ' + e]))
with tempfile.TemporaryDirectory() as d:
    i = pathlib.Path(d, A.NAME); i.write_bytes(w + b'hsqs' * 1000); z = pathlib.Path(d, A.NAME + '.zsync')
    def write(n=A.NAME, sha=None): z.write_bytes(f'zsync: 0.6.2\nFilename: {A.NAME}\nBlocksize: 2048\nLength: {i.stat().st_size}\nHash-Lengths: 1,2,4\nURL: {n}\nSHA-1: {sha or hashlib.sha1(i.read_bytes()).hexdigest()}\n\n'.encode() + b'\x01\n\n\xff')
    write(); A.check(i, z); ok('a right .zsync file passes', True); write('other'); a = fails(lambda: A.check(i, z)); write(sha='0' * 40); ok('a wrong address or a changed image does not', a and fails(lambda: A.check(i, z)))
p = (pathlib.Path(A.__file__).parent / 'package_release.py').read_text(); u = (pathlib.Path(A.__file__).parents[1] / 'updates.js').read_text()
ok('the release script uses it, and the program knows the same name', 'appimage.with_info(' in p and 'appimage.zsync(ai)' in p and A.NAME in u)
sys.exit(bool(bad))
