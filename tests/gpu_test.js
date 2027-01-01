// Quick test (one small example image): which card is used, its name before and after a run; integrated graphics and no card are simulated.
// node tests/gpu_test.js [app executable]
const { _electron: E } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
const R = path.join(__dirname, '..'), exe = process.argv[2], { znGpuName } = require('../src/addon_core.js');
let bad = 0;
const ok = (n, v) => { console.log((v ? 'ok   ' : 'FAIL ') + n); if (!v) bad++; };
const D = s => 'ANGLE (' + s + ' (0x00002560) Direct3D11 vs_5_0 ps_5_0, D3D11)';
for (const [r, name, kind] of [
  [D('NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU'), 'NVIDIA GeForce RTX 3060 Laptop GPU', 'dedicated'],
  [D('Intel, Intel(R) UHD Graphics 620'), 'Intel UHD Graphics 620', 'integrated'],
  [D('Intel, Intel(R) Iris(R) Xe Graphics'), 'Intel Iris Xe Graphics', 'integrated'],
  [D('Intel, Intel(R) Arc(TM) A770 Graphics'), 'Intel Arc A770 Graphics', 'dedicated'],
  [D('Intel, Intel(R) Arc(TM) B580 Graphics'), 'Intel Arc B580 Graphics', 'dedicated'],
  [D('Intel, Intel(R) Arc(TM) 140V GPU (16GB)'), 'Intel Arc 140V GPU (16GB)', 'integrated'],
  [D('Intel, Intel(R) Arc(TM) Graphics'), 'Intel Arc Graphics', 'integrated'],
  [D('AMD, AMD Radeon(TM) Graphics'), 'AMD Radeon Graphics', 'integrated'],
  [D('AMD, AMD Radeon 780M Graphics'), 'AMD Radeon 780M Graphics', 'integrated'],
  [D('AMD, AMD Radeon(TM) Vega 8 Graphics'), 'AMD Radeon Vega 8 Graphics', 'integrated'],
  [D('AMD, Radeon RX Vega 64'), 'Radeon RX Vega 64', 'dedicated'],
  [D('AMD, AMD Radeon RX 6600M'), 'AMD Radeon RX 6600M', 'dedicated'],
  [D('AMD, AMD Radeon HD 8670M'), 'AMD Radeon HD 8670M', ''],
  ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)', 'Apple M2 Pro', 'apple'],
  ['ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 3060/PCIe/SSE2, OpenGL 4.5.0)', 'NVIDIA GeForce RTX 3060', 'dedicated'],
  ['ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6)', 'Intel UHD Graphics 620 (KBL GT2)', 'integrated'],
  [D('Qualcomm, Qualcomm(R) Adreno(TM) X1-85 GPU'), 'Qualcomm Adreno X1-85 GPU', 'integrated'],
  [D('Microsoft, Microsoft Basic Render Driver'), 'Microsoft Basic Render Driver', 'software'],
  ['', '', '']
]) {
  const g = znGpuName(r), good = g.name === name && g.kind === kind;
  ok((name || '(no name)') + ' is ' + (kind || 'not known') + (good ? '' : ', got ' + JSON.stringify(g)), good);
}
(async () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'zngp-'))), img = path.join(dir, 'cells.tif');
  fs.mkdirSync(dir + '/u'); fs.writeFileSync(dir + '/u/use-dedicated-graphics', ''); // as left by an earlier start with such an add-on
  fs.copyFileSync(R + '/examples/cells_movie.tif', img);
  const app = await E.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [R]), '--user-data-dir=' + dir + '/u', img] }), p = await app.firstWindow(), errs = [];
  p.setDefaultTimeout(120000); // without a card, the folder at the end takes about a minute on a small computer
  p.on('pageerror', e => errs.push(e.message));
  try {
    await p.waitForFunction(() => typeof S !== 'undefined' && S.h && S.planes?.[0]);
    if (process.platform === 'win32') ok('the program asks Windows for the dedicated card', await app.evaluate(({ app }) => app.commandLine.hasSwitch('force_high_performance_gpu')));
    const g = await p.evaluate(() => znGpu());
    console.log('     this computer: ' + JSON.stringify(g));
    await p.evaluate(async c => { window.realGpu = znGpu; window.A1 = await adAdd(c, 'file'); }, fs.readFileSync(R + '/addons/subtract-background.js', 'utf8'));
    await p.waitForTimeout(200);
    ok('the next start will ask for the dedicated card', fs.existsSync(dir + '/u/use-dedicated-graphics'));
    const text = () => p.evaluate(() => { const s = [...document.querySelectorAll('.adPan small')].find(s => /Runs on|will be used/.test(s.textContent)); return s ? [s.textContent, s.classList.contains('warn')] : ['', false]; });
    const open = async set => { // set: 'real' or a simulated card
      
      await p.evaluate(f => { znGpu = f === 'real' ? realGpu : async () => f; adOpen(A1); }, set);
      await p.waitForFunction(() => /Runs on|will be used/.test(document.querySelector('.adPan form').textContent));
      await p.evaluate(() => { for (let e = document.querySelector('[data-key=unit]'); e; e = e.parentElement) if (e.tagName === 'DETAILS') e.open = true; }); await p.selectOption('[data-key=unit]', 'Automatic');
      return text();
    };
    const run = async () => {
      await p.click('#adGo');
      await p.waitForFunction(() => document.querySelector('.adOut canvas') || document.querySelector('.adSay .stErr'));
      return p.evaluate(() => document.querySelector('.adOut').innerText);
    };
    const a = await open('real');
    if (g.kind !== 'none') {
      ok('the card is named before the run: ' + a[0], !!g.name && a[0].includes(g.name) && a[1] === (g.kind === 'integrated'));
      ok('and in the result', (await run()).includes('(' + g.name + ')'));
    }
    await p.evaluate(() => { for (let e = document.querySelector('[data-key=unit]'); e; e = e.parentElement) if (e.tagName === 'DETAILS') e.open = true; }); await p.selectOption('[data-key=unit]', 'Processor');
    const c = await text();
    ok('choosing the processor warns', /processor.*slower/.test(c[0]) && c[1]);
    const i = await open({ name: 'Intel UHD Graphics 620', kind: 'integrated' });
    ok('integrated graphics warns: ' + i[0], /slower/.test(i[0]) && i[1]);
    if (g.kind !== 'none') {
      const t = await run();
      ok('the result says it was integrated graphics', /integrated graphics \(Intel UHD Graphics 620\)/.test(t) && /A dedicated graphics card is faster/.test(t));
    }
    const n = await open({ name: '', kind: 'none' });
    ok('no card warns: ' + n[0], /processor will be used/.test(n[0]) && n[1]);
    ok('the time left is measured', await p.evaluate(async () => { const f = znTimeLeft(); f(0); await new Promise(r => setTimeout(r, 2100)); return /about \d+ s left/.test(f(0.25)); }));
    // a folder: one new TIFF for every image, the originals untouched
    const src = dir + '/img', out = dir + '/out', was = fs.readFileSync(img);
    fs.mkdirSync(src); fs.mkdirSync(out); for (const n of ['a.tif', 'b.tif']) fs.copyFileSync(img, src + '/' + n);
    const say = d => app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, d);
    await p.evaluate(f => { document.querySelector('#adX')?.click(); znGpu = f || realGpu; }, null);
    await p.evaluate(() => abOpen(A1, { ch: 0, radius: 20, smooth: true, unit: 'Automatic' }));
    await say(src); await p.click('#abDir'); await p.waitForFunction(() => /2 images/.test(document.querySelector('#abGo').textContent));
    await say(out); await p.click('#abGo'); await p.waitForFunction(() => /done, /.test(document.querySelector('.abOut').textContent));
    const res = out + '/' + fs.readdirSync(out)[0], tif = fs.readdirSync(res).filter(f => /\.tif$/.test(f));
    ok('a folder gives one new TIFF for each image: ' + tif.join(', '), tif.length === 2 && !fs.readdirSync(res).some(f => /\.tif.*partial/.test(f)) && ['a.tif', 'b.tif'].every(n => fs.readFileSync(src + '/' + n).equals(was)));
    ok('and it has every image of the time-lapse', await p.evaluate(async ([f, g]) => { const o = async f => openImage(await new Node('s', 'file', null, { path: f }).getFile()), a = await o(f), b = await o(g); return a.nt === b.nt && a.nz === b.nz && a.nx === b.nx; }, [src + '/a.tif', res + '/' + tif[0]]).catch(e => console.log(e.message)));
    ok('no page errors ' + errs.join('; '), !errs.length);
  } catch (e) {
    console.log('FAIL ' + e.message + ' ' + errs.join('; '));
    bad++;
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(bad ? bad + ' failed' : 'all ok');
  process.exitCode = bad ? 1 : 0;
})();
