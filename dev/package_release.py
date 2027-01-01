"""Build every release package into a new, empty folder (run on an Apple-silicon Mac).

  python3 dev/package_release.py OUTPUT_DIRECTORY

Makes: macOS Apple-silicon and Intel .dmg, Windows installer (.exe) and portable .zip,
Linux AppImage (with the .zsync file for its updates), .deb and .tar.gz, and SHA256SUMS.txt. The names hold no version, so that the links
releases/latest/download/NAME on the home page always give the newest one. GitHub adds the source archive.
Needs: Node/npx (electron-builder 25 is fetched by npx), Homebrew `makensis`, `squashfs` and `zsync`
(electron-builder's own NSIS and fpm helpers are Intel-only and fail without Rosetta).
None of the packages is code-signed with a paid certificate; macOS apps are signed ad hoc.
"""
from pathlib import Path
import hashlib, json, os, plistlib, re, shutil, subprocess, sys, tempfile, urllib.request
import appimage

root = Path(__file__).resolve().parents[1]
if len(sys.argv) != 2: raise SystemExit(__doc__)
out = Path(sys.argv[1]).resolve()
if out.exists() and any(out.iterdir()): raise SystemExit(f'Output folder is not empty: {out}')
out.mkdir(parents=True, exist_ok=True)
for tool in ['npx', 'makensis', 'mksquashfs', 'zsyncmake', 'hdiutil', 'codesign']:
    if not shutil.which(tool): raise SystemExit(f'Missing tool: {tool}')

def run(*cmd, **kw):
    print('$', ' '.join(map(str, cmd)), flush=True); subprocess.run(list(map(str, cmd)), check=True, **kw)

run('node', 'dev/sync.js', cwd=root)
# what people made themselves must work in the new version: no package without these two
run('node', 'tests/inherit_test.js', cwd=root); run('node', 'tests/update_test.js', cwd=root)
pkg = json.loads((root / 'package.json').read_text())
v = pkg['version']; short = '.'.join(v.split('.')[:2]); credit = 'Paredez Lab and Laursen Lab, University of Washington'
methods = f'ZN_Viewer_{short}_Methods_and_References.txt'
files = ['io.js', 'updates.js', 'proof.js','record.js','published.js', 'gelpage.js', 'gelbands.js', 'addon_web.js', 'mcp.js', methods, 'viewer.html', 'main.js', 'preload.js', 'plot_preload.js', 'plot.html', 'plot.js', 'ZN_Viewer.png', 'gel/GelFigure.html', 'gel/LICENSE.txt', 'gel/FONT_LICENSE.txt']
electron = json.loads((root / 'node_modules/electron/package.json').read_text())['version']
work = Path(tempfile.mkdtemp(prefix='znrel-')); stage = work / 'app'; (stage / 'res').mkdir(parents=True); (stage / 'gel').mkdir()
(stage / 'examples').mkdir(); files += ['examples/' + f.name for f in sorted((root / 'examples').iterdir()) if f.suffix != '.py' and not f.name.startswith('.')]  # as in package_mac.py: a sample may be a video too
for s in json.loads((root / 'examples/samples.json').read_text()):
    if f"examples/{s['file']}" not in files: raise SystemExit(f"Sample missing: {s['file']}")
# add-ons and languages: a preview uses these, a release only when GitHub cannot be reached; as in package_mac.py
for d in ['addons', 'lang']: (stage / d).mkdir(); files += [f'{d}/{f.name}' for f in sorted((root / d).iterdir()) if f.suffix in ('.js', '.json', '.md')]
for f in files: shutil.copyfile(root / f, stage / f)
shutil.copyfile(root / 'icon/ZN_Viewer.ico', stage / 'res/icon.ico'); shutil.copyfile(root / 'icon/ZN_Viewer.icns', stage / 'res/icon.icns'); shutil.copyfile(root / 'ZN_Viewer.png', stage / 'res/icon.png')
types = ['czi', 'nd2', 'lif', 'dv', 'r3d', 'tif', 'tiff']
extra = plistlib.loads((root / 'tests/extra.plist').read_bytes())
(stage / 'package.json').write_text(json.dumps({
    'name': 'zn-viewer', 'productName': 'ZN Viewer', 'version': v, 'description': pkg['description'], 'main': 'main.js',
    'author': {'name': credit, 'email': 'noreply@example.org'}, 'homepage': 'https://example.org/zn-viewer',
    'build': {
        'appId': 'edu.washington.paredezlab.znviewer', 'productName': 'ZN Viewer', 'copyright': credit, 'electronVersion': electron,
        'asar': False, 'files': files, 'directories': {'output': 'dist', 'buildResources': 'res'},
        'artifactName': 'ZN-Viewer-${version}-${os}-${arch}.${ext}',
        'mac': {'fileAssociations': [{'ext': types, 'name': 'Microscope image', 'role': 'Viewer', 'rank': 'Alternate'}], 'target': [{'target': 'dir', 'arch': ['x64']}], 'icon': 'res/icon.icns', 'identity': None, 'category': 'public.app-category.education',
                'extendInfo': dict(extra, CFBundleName=f'ZN Viewer {short}', CFBundleDisplayName=f'ZN Viewer {short}')},
        'win': {'fileAssociations': [{'ext': types, 'name': 'ZNViewer.Image', 'description': 'Microscope image'}], 'target': [{'target': 'nsis', 'arch': ['x64']}, {'target': 'zip', 'arch': ['x64']}], 'icon': 'res/icon.ico', 'signAndEditExecutable': False},
        'nsis': {'oneClick': False, 'perMachine': False, 'allowToChangeInstallationDirectory': True, 'createDesktopShortcut': True, 'shortcutName': 'ZN Viewer', 'include': str(root / 'dev/nsis/uninstall.nsh')},
        'linux': {'target': [{'target': 'tar.gz', 'arch': ['x64']}], 'icon': 'res/icon.png', 'category': 'Science', 'maintainer': credit,
                  'executableName': 'zn-viewer', 'synopsis': 'Microscope image viewer and fluorescence analysis'}}}, indent=2))

# electron-builder's bundled makensis is an Intel binary: use a private copy of its NSIS cache whose makensis calls Homebrew's
# (and does not treat newer NSIS's missing-translation warnings as errors). The user's own cache is not changed.
real_cache = Path.home() / 'Library/Caches/electron-builder'; cache = work / 'ebcache'; cache.mkdir()
env = dict(os.environ, ELECTRON_BUILDER_CACHE=str(cache))
if '-' in v:  # a preview: the Mac program and packages without installation for Windows and Linux on ARM64
    run('npx', '-y', 'electron-builder@25.1.8', '--win', 'zip', '--x64', cwd=stage, env=env); run('npx', '-y', 'electron-builder@25.1.8', '--linux', 'tar.gz', '--x64', '--arm64', cwd=stage, env=env)
    for f, g in [('win-x64.zip', 'Windows-no-install.zip'), ('linux-x64.tar.gz', 'Linux.tar.gz'), ('linux-arm64.tar.gz', 'Linux-ARM64.tar.gz')]: shutil.copyfile(stage / f'dist/ZN-Viewer-{v}-{f}', out / f'ZN-Viewer-preview-{g}')
    run(sys.executable, root / 'dev/package_mac.py', out); shutil.rmtree(work, ignore_errors=True)
    for f in sorted(out.glob('ZN-Viewer-*')): print(hashlib.sha256(f.read_bytes()).hexdigest(), f.name)
    raise SystemExit(0)
run('npx', '-y', 'electron-builder@25.1.8', '--win', 'zip', '--linux', 'tar.gz', '--mac', 'dir', '--x64', cwd=stage, env=env)
nsis_dirs = sorted(cache.glob('nsis/nsis-*/mac')) or sorted(real_cache.glob('nsis/nsis-*/mac'))
if not nsis_dirs or not (cache / 'nsis').exists():
    # first run: let electron-builder fetch its NSIS bundle (the build then fails on the Intel makensis), then wrap it
    subprocess.run(['npx', '-y', 'electron-builder@25.1.8', '--win', 'nsis', '--x64', '--prepackaged', 'dist/win-unpacked'], cwd=stage, env=env)
for mac in cache.glob('nsis/nsis-*/mac'):
    mk = mac / 'makensis'
    if mk.exists() and not mk.read_bytes().startswith(b'#!'): mk.rename(mac / 'makensis.intel')
    mk.write_text('#!/bin/bash\nunset NSISDIR NSISCONFDIR\na=(); for x in "$@"; do [[ "$x" == "-WX" ]] || a+=("$x"); done\nexec ' + shutil.which('makensis') + ' "${a[@]}"\n'); mk.chmod(0o755)
# Two corrections to electron-builder's installer script, made in a private copy of the package:
# 1. setInstallModePerUser copied 2048 bytes out of a much shorter string that Windows had returned. Depending on where that
#    string lay in memory, the installer crashed in System.dll (seen once with 2.8.3). The copy was never used: it is left out.
# 2. File types: see dev/nsis/FileAssociation.nsh.
builder = max((p for p in Path.home().glob('.npm/_npx/*/node_modules/electron-builder/package.json') if json.loads(p.read_text())['version'] == '25.1.8'), key=lambda p: p.stat().st_mtime).parents[1]
own = work / 'builder/node_modules'; own.parent.mkdir(); run('cp', '-Rc' if sys.platform == 'darwin' else '-R', builder, own)
nsis = own / 'app-builder-lib/templates/nsis'; mu = nsis / 'multiUser.nsh'; text = mu.read_text(encoding='utf-8')
fixed, n = re.subn(r'      System::Store S\n.*?SHGetKnownFolderPath.*?      System::Store L\n', '', text, flags=re.S)
if n != 1 or 'System::' in fixed: raise SystemExit('multiUser.nsh is not the expected version')
mu.write_text(fixed, encoding='utf-8'); shutil.copyfile(root / 'dev/nsis/FileAssociation.nsh', nsis / 'include/FileAssociation.nsh')
run('node', own / 'electron-builder/cli.js', '--win', 'nsis', '--x64', '--prepackaged', 'dist/win-unpacked', cwd=stage, env=env)
dist = stage / 'dist'

# Linux .deb (no fpm) and AppImage (squashfs + the official type-2 runtime)
run(sys.executable, root / 'dev/mkdeb.py', dist / 'linux-unpacked', stage / 'res/icon.png', out / 'ZN-Viewer-Linux.deb', v)
runtime = work / 'runtime-x86_64'
urllib.request.urlretrieve('https://github.com/AppImage/type2-runtime/releases/download/continuous/runtime-x86_64', runtime)
if not runtime.read_bytes()[:4] == b'\x7fELF': raise SystemExit('AppImage runtime download is not an ELF file')
print('AppImage runtime sha256', hashlib.sha256(runtime.read_bytes()).hexdigest())
appdir = work / 'AppDir'; shutil.copytree(dist / 'linux-unpacked', appdir, symlinks=True)
shutil.copyfile(stage / 'res/icon.png', appdir / 'zn-viewer.png'); os.symlink('zn-viewer.png', appdir / '.DirIcon')
(appdir / 'zn-viewer.desktop').write_text('[Desktop Entry]\nName=ZN Viewer\nExec=zn-viewer %U\nTerminal=false\nType=Application\nIcon=zn-viewer\nStartupWMClass=ZN Viewer\nComment=Microscope image viewer and fluorescence analysis\nCategories=Science;\n')
(appdir / 'AppRun').write_text('#!/bin/sh\nHERE="$(dirname "$(readlink -f "$0")")"\nexec "$HERE/zn-viewer" --no-sandbox "$@"\n'); (appdir / 'AppRun').chmod(0o755)
run('mksquashfs', appdir, work / 'app.sqfs', '-root-owned', '-noappend', '-no-xattrs', '-comp', 'zstd', '-quiet', '-no-progress')
ai = out / appimage.NAME; ai.write_bytes(appimage.with_info(runtime.read_bytes()) + (work / 'app.sqfs').read_bytes()); ai.chmod(0o755); appimage.zsync(ai)
run('npx', '-y', 'electron-builder@25.1.8', '--linux', 'tar.gz', '--arm64', cwd=stage, env=env)
for f, g in [('win-x64.exe', 'Windows.exe'), ('win-x64.zip', 'Windows-no-install.zip'), ('linux-x64.tar.gz', 'Linux.tar.gz'), ('linux-arm64.tar.gz', 'Linux-ARM64.tar.gz')]: shutil.copyfile(dist / f'ZN-Viewer-{v}-{f}', out / f'ZN-Viewer-{g}')

# macOS: Apple silicon from the installed Electron (dev/package_mac.py), Intel from electron-builder; both signed ad hoc, as .dmg
def dmg(app, arch):
    d = work / ('dmg-' + arch); d.mkdir(); target = d / f'ZN Viewer {short}.app'
    run('ditto', app, target); run('codesign', '--force', '--deep', '--sign', '-', target); run('codesign', '--verify', '--deep', '--strict', target)
    os.symlink('/Applications', d / 'Applications'); (d / '.background').mkdir(); shutil.copyfile(root / 'dev/dmg/background.tiff', d / '.background/background.tiff')
    # the look of the window is written by the dmgbuild copy that electron-builder brings along
    tool = max(Path.home().glob('.npm/_npx/*/node_modules/dmg-builder/vendor/dmgbuild/core.py'), key=lambda p: p.stat().st_mtime); vol = f'ZN Viewer {v}'
    if Path('/Volumes', vol).exists(): raise SystemExit(f'Eject {vol} first')
    run('hdiutil', 'create', '-quiet', '-volname', vol, '-srcfolder', d, '-ov', '-format', 'UDRW', '-fs', 'HFS+', work / f'{arch}.dmg')
    run('hdiutil', 'attach', '-quiet', '-nobrowse', '-noautoopen', work / f'{arch}.dmg')
    try:
        run(sys.executable, tool, env=dict(os.environ, PYTHONDONTWRITEBYTECODE='1', volumePath=f'/Volumes/{vol}', iconTextSize='13', iconSize='112', windowX='240', windowY='160', windowWidth='660', windowHeight='528',
            backgroundFile=f'/Volumes/{vol}/.background/background.tiff', iconLocations=f"'{target.name}': (165, 142), 'Applications': (495, 142)"))
    finally: run('hdiutil', 'detach', '-quiet', f'/Volumes/{vol}')
    run('hdiutil', 'convert', '-quiet', work / f'{arch}.dmg', '-format', 'UDZO', '-o', out / f'ZN-Viewer-Mac-{arch}.dmg')
arm = work / 'arm'; run(sys.executable, root / 'dev/package_mac.py', arm)
run('node', root / 'tests/inherit_test.js', next((arm / f'ZN Viewer {short}.app/Contents/MacOS').iterdir()), cwd=root)
dmg(arm / f'ZN Viewer {short}.app', 'Apple-silicon'); dmg(dist / 'mac' / 'ZN Viewer.app', 'Intel')

with open(out / 'SHA256SUMS.txt', 'w') as fh:
    for f in sorted(out.glob('ZN-Viewer-*')): fh.write(hashlib.sha256(f.read_bytes()).hexdigest() + '  ' + f.name + '\n')
shutil.rmtree(work, ignore_errors=True)
print('Release in', out)
print('update.json and viewer.html must be committed at the tag: installed programs read them there. After the release: node dev/make_profile.js (see that file), and commit tests/inherit/v' + v)
