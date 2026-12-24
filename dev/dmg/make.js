// Draws background.html as background.tiff, for normal and Retina screens (macOS only).
const { _electron: electron } = require('playwright'), { execFileSync: run } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dmg-')), made = [];
  for (const k of [1, 2]) {
    fs.writeFileSync(d + '/m.js', `const {app,BrowserWindow}=require('electron');app.whenReady().then(()=>new BrowserWindow({width:660,height:500,useContentSize:true,frame:false,show:false,webPreferences:{offscreen:false}}).loadFile(${JSON.stringify(path.join(__dirname, 'background.html'))}))`);
    const a = await electron.launch({ executablePath: require('electron'), args: [d + '/m.js', '--force-device-scale-factor=' + k, '--user-data-dir=' + d + '/u' + k] }), p = await a.firstWindow(); await p.waitForLoadState(); await p.waitForTimeout(300);
    const f = d + '/' + k + '.png'; await p.screenshot({ path: f, clip: { x: 0, y: 0, width: 660, height: 500 } }); await a.close(); run('sips', ['-s', 'dpiWidth', 72 * k, '-s', 'dpiHeight', 72 * k, f], { stdio: 'ignore' }); made.push(f);
  }
  run('tiffutil', ['-cathidpicheck', ...made, '-out', path.join(__dirname, 'background.tiff')], { stdio: 'inherit' }); if (process.argv[2]) fs.copyFileSync(made[1], process.argv[2]); fs.rmSync(d, { recursive: true, force: true });
})();
