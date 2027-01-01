// Workspaces: automatic choice, memory, separate layouts, nothing lost. node tests/space_test.js [app executable]
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'znws-')), exe = process.argv[2], root = path.join(__dirname, '..');
fs.copyFileSync(root + '/dev/fixtures/syn_t12_z3_c2.nd2', dir + '/a.nd2'); fs.copyFileSync(root + '/dev/fixtures/syn_t12_z3_c2.nd2', dir + '/b.nd2'); fs.copyFileSync(root + '/dev/fixtures/multi.nd2', dir + '/c.nd2');
const start = f => electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [root]), '--user-data-dir=' + dir + '/set', dir + '/' + f] });
const ok = (n, v) => { assert.ok(v, n); console.log('ok', n); };
(async () => {
  let app; const errs = [], open = async f => { app = await start(f); const p = await app.firstWindow(); p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(20000); await p.waitForFunction(() => typeof S !== 'undefined' && S.h && S.planes?.[0]); return p; };
  const see = (p, id) => p.evaluate(i => { const e = document.getElementById(i); pgFor(e); return !!e.getClientRects().length; }, id); // on any page of the tab
  try {
    let p = await open('a.nd2');
    ok('a time-lapse opens in Calcium', await p.evaluate(() => WS.now) === 'calcium' && await see(p, 'riSec') && !await see(p, 'pcSec') && !await see(p, 'annSec') && !await see(p, 'v3Sec'));
    await p.evaluate(async () => { const r = Object.assign(riNew('ellipse'), { name: 'A', cx: 20, cy: 20, rx: 5, ry: 5 }); RI.rois = [r]; RI.sel = r; await riMeasure(true); riPlotShow(true); }); const roi = () => p.evaluate(() => JSON.stringify([RI.rois.map(r => [r.name, r.cx]), [...RI.res.rois[0].F[0]]])), was = await roi();
    await p.evaluate(() => wsPick('tracking')); ok('Tracking shows crop and follow, hides regions and plot', await see(p, 'trkGo') && await see(p, 'annSec') && !await see(p, 'riSec') && !await see(p, 'riPanel'));
    await p.evaluate(() => { $('#pnSec').style.display = 'none'; lySave(); });
    await p.evaluate(() => wsPick('3d')); await p.waitForFunction(() => V3.on && !V3.busy && V3.key === v3Key()); ok('3D opens the 3D view with its controls in the panel', await see(p, 'v3Max') && !await see(p, 'riSec') && await p.evaluate(() => $('#v3Bar').parentNode.id === 'v3Sec'));
    await p.click('#bRightPanel'); await p.waitForFunction(() => $('#v3Bar').parentNode.id === 'v3Layer'); ok('panel hidden: the controls move over the image', await see(p, 'v3Max')); await p.click('#bRightPanel'); await p.waitForFunction(() => $('#v3Bar').parentNode.id === 'v3Sec');
    await p.evaluate(() => wsPick('all')); ok('Image: display, crop, panels, marks and regions, no 3D', await p.evaluate(() => !V3.on) && await see(p, 'riSec') && await see(p, 'pcSec') && await see(p, 'pnSec') && await see(p, 'annSec'));
    await p.evaluate(() => wsPick('calcium')); ok('regions, curves and plot are unchanged', await roi() === was && await see(p, 'riPanel'));
    await p.evaluate(() => { RI.rois = []; riSave(); return dvn.flush(); }); await p.evaluate(() => wsPick('tracking')); ok('each workspace keeps its own layout', !await see(p, 'pnSec')); await p.click('#bLayout'); await p.click('.lyPre button'); ok('layout reset', await see(p, 'pnSec')); await app.close();
    /* ---- Image replaces All: nothing gets lost ---- */
    p = await open('b.nd2'); await p.evaluate(() => wsApply('all')); ok('Image leaves out what belongs to a recording', !await see(p, 'znMatrix') && !await see(p, 'riDrift') && await see(p, 'riMeasure') && await see(p, 'annTools'));
    const goes = () => p.evaluate(async () => { const bad = [], h = S.h; let n = 0; for (const b of AD_BUILTIN) { const m = /adGo\('(\w+)', '(\w+)'\)/.exec(b.go); if (!m || b.fits && !b.fits(h)) continue; wsApply('all'); await new Promise(r => setTimeout(r, 30)); b.go(); await new Promise(r => setTimeout(r, 150)); n++; const e = document.getElementById(m[2]); if (!e.getClientRects().length) bad.push(b.name + ' ' + m[2] + ' ' + WS.now); } return [n, bad]; });
    await p.evaluate(async () => { const r = Object.assign(riNew('ellipse'), { name: 'A', cx: 20, cy: 20, rx: 5, ry: 5 }); RI.rois = [r]; RI.sel = r; await riMeasure(true); });    let g = await goes(); ok('Find a function reaches everything from Image: ' + g[0] + ' ' + g[1], g[0] > 15 && !g[1].length); const every = await p.evaluate(() => { const l = new Set(); for (const id of Object.keys(WS_DEF)) if (!WS_DEF[id].own) { const d = WS_DEF[id]; for (const s of WS_REST) if (!(d.hidden || []).includes(s)) l.add(s); } return WS_REST.filter(s => !l.has(s)); }); ok('every section has a tab; the shortcuts are in Help', every.join() === 'shortcutsSec' && await p.evaluate(() => !!document.querySelector('h4.keys')));
    await p.evaluate(() => { store.set('layout', { order: WS_REST, hidden: [], off: [], status: true }); return dvn.flush(); }); await app.close(); p = await open('b.nd2'); ok('an untouched layout of All becomes Image', await p.evaluate(() => !store.get('layout'))); await p.evaluate(() => { store.set('layout', { order: ['annSec', ...WS_REST.filter(x => x !== 'annSec')], hidden: ['pnSec'], off: [], status: true }); return dvn.flush(); }); await app.close();
    p = await open('b.nd2'); await p.evaluate(() => wsPick('all')); ok('one that was arranged by hand stays', await see(p, 'znMatrix') && await see(p, 'riDrift') && !await see(p, 'pnSec') && await p.evaluate(() => lySecs()[0].id === 'annSec')); await p.evaluate(() => wsPick('tracking')); await app.close();
    p = await open('b.nd2'); ok('a similar file follows the last choice', await p.evaluate(() => WS.now) === 'tracking'); await p.evaluate(() => wsPick('calcium')); await app.close();
    p = await open('a.nd2'); ok('the first file keeps its own', await p.evaluate(() => WS.now) === 'tracking'); await app.close(); app = null;
    ok('no uncaught errors', !errs.length || console.log(errs));
  } finally { if (app) await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e.message); process.exit(1); });
