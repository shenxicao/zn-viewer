// Workspaces: automatic choice, memory, separate layouts, nothing lost. node tests/space_test.js [app executable]
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'znws-')), exe = process.argv[2], root = path.join(__dirname, '..');
fs.copyFileSync(root + '/dev/fixtures/syn_t12_z3_c2.nd2', dir + '/a.nd2'); fs.copyFileSync(root + '/dev/fixtures/syn_t12_z3_c2.nd2', dir + '/b.nd2'); fs.copyFileSync(root + '/dev/fixtures/multi.nd2', dir + '/c.nd2');
const start = f => electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [root]), '--user-data-dir=' + dir + '/set', dir + '/' + f] });
const ok = (n, v) => { assert.ok(v, n); console.log('ok', n); };
(async () => {
  let app; const errs = [], open = async f => { app = await start(f); const p = await app.firstWindow(); p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(20000); await p.waitForFunction(() => typeof S !== 'undefined' && S.h && S.planes?.[0]); return p; };
  const see = (p, id) => p.evaluate(i => !!document.getElementById(i).getClientRects().length, id);
  try {
    let p = await open('a.nd2');
    ok('a time-lapse opens in Calcium', await p.evaluate(() => WS.now) === 'calcium' && await see(p, 'riSec') && !await see(p, 'pcSec') && !await see(p, 'annSec') && !await see(p, 'v3Sec'));
    await p.evaluate(async () => { const r = Object.assign(riNew('ellipse'), { name: 'A', cx: 20, cy: 20, rx: 5, ry: 5 }); RI.rois = [r]; RI.sel = r; await riMeasure(true); riPlotShow(true); }); const roi = () => p.evaluate(() => JSON.stringify([RI.rois.map(r => [r.name, r.cx]), [...RI.res.rois[0].F[0]]])), was = await roi();
    await p.click('#znWs [data-ws=tracking]'); ok('Tracking shows crop and follow, hides regions and plot', await see(p, 'trkGo') && await see(p, 'annSec') && !await see(p, 'riSec') && !await see(p, 'riPanel'));
    await p.evaluate(() => { $('#pnSec').style.display = 'none'; lySave(); });
    await p.click('#znWs [data-ws="3d"]'); await p.waitForFunction(() => V3.on && !V3.busy && V3.key === v3Key()); ok('3D opens the 3D view with its controls in the panel', await see(p, 'v3Max') && !await see(p, 'riSec') && await p.evaluate(() => $('#v3Bar').parentNode.id === 'v3Sec'));
    await p.click('#bRightPanel'); await p.waitForFunction(() => $('#v3Bar').parentNode.id === 'v3Layer'); ok('panel hidden: the controls move over the image', await see(p, 'v3Max')); await p.click('#bRightPanel'); await p.waitForFunction(() => $('#v3Bar').parentNode.id === 'v3Sec');
    await p.click('#znWs [data-ws=all]'); ok('All shows every section and closes 3D', await p.evaluate(() => !V3.on) && await see(p, 'riSec') && await see(p, 'pcSec') && await see(p, 'pnSec') && await see(p, 'annSec'));
    await p.click('#znWs [data-ws=calcium]'); ok('regions, curves and plot are unchanged', await roi() === was && await see(p, 'riPanel'));
    await p.evaluate(() => { RI.rois = []; riSave(); return dvn.flush(); }); await p.click('#znWs [data-ws=tracking]'); ok('each workspace keeps its own layout', !await see(p, 'pnSec')); await p.click('#bLayout'); await p.click('.lyPre button'); ok('layout reset', await see(p, 'pnSec')); await app.close();
    p = await open('b.nd2'); ok('a similar file follows the last choice', await p.evaluate(() => WS.now) === 'tracking'); await p.click('#znWs [data-ws=calcium]'); await app.close();
    p = await open('a.nd2'); ok('the first file keeps its own', await p.evaluate(() => WS.now) === 'tracking'); await app.close(); app = null;
    ok('no uncaught errors', !errs.length || console.log(errs));
  } finally { if (app) await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e.message); process.exit(1); });
