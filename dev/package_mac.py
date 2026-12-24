"""Package the installed macOS Electron runtime. Does not overwrite existing builds."""
from pathlib import Path
import json, plistlib, shutil, subprocess, sys, platform, tempfile
root=Path(__file__).resolve().parents[1]
subprocess.run(['node','dev/sync.js'],cwd=root,check=True)
v=json.loads((root/'package.json').read_text())['version']
name='ZN Viewer '+'.'.join(v.split('.')[:2])+(' preview' if '-' in v else '')
dest=(Path(sys.argv[1]) if len(sys.argv)>1 else root/'dist')/(name+'.app')
if dest.exists(): raise SystemExit(f'Build already exists: {dest}')
dest.parent.mkdir(exist_ok=True,parents=True)
with tempfile.TemporaryDirectory(dir=dest.parent) as staging:
    bundle=Path(staging)/(name+'.app')
    shutil.copytree(root/'node_modules/electron/dist/Electron.app',bundle,symlinks=True,ignore=shutil.ignore_patterns('default_app.asar'))
    contents=bundle/'Contents'
    info=contents/'Info.plist'
    data=plistlib.loads(info.read_bytes())
    data.update(plistlib.loads((root/'tests/extra.plist').read_bytes()))
    data.pop('ElectronAsarIntegrity',None)
    data.update(CFBundleExecutable='ZN_Viewer',CFBundleIdentifier='edu.washington.paredezlab.znviewer',CFBundleDisplayName=name,CFBundleName=name,CFBundleShortVersionString=v,CFBundleVersion=v,LSApplicationCategoryType='public.app-category.education')
    info.write_bytes(plistlib.dumps(data))
    (contents/'MacOS/Electron').rename(contents/'MacOS/ZN_Viewer')
    shutil.copyfile(root/'icon/ZN_Viewer.icns',contents/'Resources/electron.icns')
    app=contents/'Resources/app'
    app.mkdir()
    config=json.loads((root/'package.json').read_text())
    (app/'package.json').write_text(json.dumps({k:config[k] for k in ['name','productName','version','description','author','main']},indent=2))
    for f in ['io.js','proof.js','published.js','gelpage.js','ZN_Viewer_2.8_Methods_and_References.txt','viewer.html','main.js','preload.js','plot_preload.js','plot.html','plot.js','ZN_Viewer.png','gel/GelFigure.html','gel/LICENSE.txt','gel/FONT_LICENSE.txt']:
        (app/f).parent.mkdir(exist_ok=True)
        shutil.copyfile(root/f,app/f)
    shutil.copytree(root/'examples',app/'examples',ignore=shutil.ignore_patterns('*.py','.*'))
    if '-' in v: shutil.copytree(root/'addons',app/'addons'); shutil.copytree(root/'lang',app/'lang') # a preview brings its own add-ons
    else: (app/'lang').mkdir(); shutil.copyfile(root/'lang/zh-CN.json',app/'lang/zh-CN.json') # used when GitHub cannot be reached
    subprocess.run(['codesign','--force','--deep','--sign','-',str(bundle)],check=True)
    subprocess.run(['codesign','--verify','--deep','--strict',str(bundle)],check=True)
    bundle.rename(dest)
print(dest)
