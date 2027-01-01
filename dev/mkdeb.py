# Build a Debian package from electron-builder's linux-unpacked folder (no fpm needed)
import sys, os, io, tarfile, time
src, icon, out, ver = sys.argv[1:5]
APP='/opt/zn-viewer'; now=int(time.time())  # no space: the engine cannot start its helper chrome-sandbox from a path with one
OLD='/opt/ZN Viewer'  # up to 2.8.8
def ti(name, mode, size=0, typ=tarfile.REGTYPE, link=''):
    t=tarfile.TarInfo(name); t.mode=mode; t.size=size; t.type=typ; t.linkname=link; t.uid=t.gid=0; t.uname=t.gname='root'; t.mtime=now; return t
desktop=f"""[Desktop Entry]
Name=ZN Viewer
Exec="{APP}/zn-viewer" %U
Terminal=false
Type=Application
Icon=zn-viewer
StartupWMClass=ZN Viewer
Comment=Microscope image viewer and fluorescence analysis
Categories=Science;
""".encode()
data=io.BytesIO(); size=0
with tarfile.open(fileobj=data, mode='w:xz') as tf:
    dirs=set()
    def adddir(d):
        parts=d.strip('./').split('/'); 
        for i in range(1,len(parts)+1):
            p='./'+'/'.join(parts[:i])
            if p not in dirs: dirs.add(p); tf.addfile(ti(p,0o755,typ=tarfile.DIRTYPE))
    for root, ds, fs in os.walk(src):
        rel=os.path.relpath(root,src); base='.'+APP+('' if rel=='.' else '/'+rel); adddir(base)
        for f in sorted(fs):
            p=os.path.join(root,f); st=os.lstat(p); name=base+'/'+f
            if os.path.islink(p): tf.addfile(ti(name,0o777,typ=tarfile.SYMTYPE,link=os.readlink(p))); continue
            mode=0o4755 if f=='chrome-sandbox' else (0o755 if st.st_mode&0o111 else 0o644)
            size+=st.st_size
            with open(p,'rb') as fh: tf.addfile(ti(name,mode,st.st_size),fh)
    adddir('./usr/share/applications'); tf.addfile(ti('./usr/share/applications/zn-viewer.desktop',0o644,len(desktop)),io.BytesIO(desktop))
    adddir('./usr/share/icons/hicolor/512x512/apps'); ib=open(icon,'rb').read()
    tf.addfile(ti('./usr/share/icons/hicolor/512x512/apps/zn-viewer.png',0o644,len(ib)),io.BytesIO(ib))
control=f"""Package: zn-viewer
Version: {ver}
Section: science
Priority: optional
Architecture: amd64
Installed-Size: {size//1024}
Depends: libgtk-3-0, libnotify4, libnss3, libxss1, libxtst6, xdg-utils, libatspi2.0-0, libuuid1, libsecret-1-0
Maintainer: Paredez Lab and Laursen Lab, University of Washington <noreply@example.org>
Description: Microscope image viewer and fluorescence analysis
 Opens ND2, CZI, LIF, DeltaVision and TIFF files and measures fluorescence, cells, gel bands and recordings.
""".encode()
postinst=f"""#!/bin/sh
set -e
ln -sf '{APP}/zn-viewer' /usr/bin/zn-viewer
chmod 4755 '{APP}/chrome-sandbox' || true
if [ "$1" = configure ] && [ -n "$2" ] && [ ! -e '{OLD}' ]; then ln -sfn '{APP}' '{OLD}'; fi  # an AI program set up with the old path goes on working
command -v update-desktop-database >/dev/null && update-desktop-database -q || true
""".encode()
postrm=b"#!/bin/sh\nset -e\nif [ \"$1\" = remove ] || [ \"$1\" = purge ]; then rm -f /usr/bin/zn-viewer; if [ -L '/opt/ZN Viewer' ]; then rm -f '/opt/ZN Viewer'; fi; fi\n"
ctl=io.BytesIO()
with tarfile.open(fileobj=ctl, mode='w:xz') as tf:
    tf.addfile(ti('.',0o755,typ=tarfile.DIRTYPE))
    for n,b,m in (('control',control,0o644),('postinst',postinst,0o755),('postrm',postrm,0o755)):
        tf.addfile(ti('./'+n,m,len(b)),io.BytesIO(b))
def member(name,b):
    h=f"{name:<16}{now:<12}{0:<6}{0:<6}{'100644':<8}{len(b):<10}`\n".encode()
    return h+b+(b'\n' if len(b)%2 else b'')
with open(out,'wb') as f:
    f.write(b'!<arch>\n'+member('debian-binary',b'2.0\n')+member('control.tar.xz',ctl.getvalue())+member('data.tar.xz',data.getvalue()))
print(out, os.path.getsize(out))
