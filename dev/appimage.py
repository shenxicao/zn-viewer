"""Update information for the Linux AppImage, so that AppImageUpdate and programs built on it can update ZN Viewer.

The AppImage says where new versions are (section .upd_info of its runtime), and the .zsync file published beside it lists
the pieces of the newest one: only the pieces that changed are fetched.
https://docs.appimage.org/packaging-guide/optional/updates.html
"""
import hashlib, struct, subprocess

NAME = 'ZN-Viewer-Linux.AppImage'  # without a version: the links on the home page and on the website depend on it
INFO = f'gh-releases-zsync|shenxicao|zn-viewer|latest|{NAME}.zsync'

def section(elf, name):
    """Offset and size of a section of a 64-bit little-endian ELF file."""
    if elf[:6] != b'\x7fELF\x02\x01': raise SystemExit('The AppImage runtime is not a 64-bit ELF file')
    table, = struct.unpack_from('<Q', elf, 40); size, count, names = struct.unpack_from('<HHH', elf, 58)
    heads = [struct.unpack_from('<IIQQQQ', elf, table + i * size) for i in range(count)]; text = heads[names][4]
    for h in heads:
        at = text + h[0]
        if elf[at:elf.index(b'\0', at)] == name.encode(): return h[4], h[5]
    raise SystemExit(f'The AppImage runtime has no section {name}')

def with_info(runtime, info=INFO):
    """The runtime with the update information written into it; its length stays the same."""
    at, size = section(runtime, '.upd_info'); b = info.encode('ascii')
    if len(b) >= size: raise SystemExit('The update information does not fit into the AppImage runtime')
    if runtime[at:at + size].strip(b'\0'): raise SystemExit('The AppImage runtime holds update information already')
    return runtime[:at] + b.ljust(size, b'\0') + runtime[at + size:]

def zsync(image):
    """Makes IMAGE.zsync beside the image (zsyncmake, from Homebrew's zsync) and checks it against the image."""
    out = image.with_name(image.name + '.zsync')
    # the address is only the name: the image is fetched from the release in which the .zsync file is
    subprocess.run(['zsyncmake', '-u', image.name, '-f', image.name, '-o', str(out), str(image)], check=True)
    made = out.read_bytes(); head, blocks = made.split(b'\n\n', 1)
    if b'\nSHA-1: ' not in head:  # zsync 0.8 writes SHA-256 only; AppImageUpdate compares the finished file by SHA-1
        out.write_bytes(head + b'\nSHA-1: ' + hashlib.sha1(image.read_bytes()).hexdigest().encode() + b'\n\n' + blocks)
    check(image, out); return out

def check(image, made):
    head = dict(l.split(': ', 1) for l in made.read_bytes().split(b'\n\n', 1)[0].decode('latin-1').split('\n')); data = image.read_bytes()
    want = {'Filename': image.name, 'URL': image.name, 'Length': str(len(data)), 'SHA-1': hashlib.sha1(data).hexdigest()}
    for k, v in want.items():
        if head.get(k) != v: raise SystemExit(f'{made.name}: {k} is {head.get(k)}, not {v}')
    at, size = section(data, '.upd_info')
    if data[at:at + size].rstrip(b'\0').decode() != INFO: raise SystemExit('The AppImage holds no update information')
