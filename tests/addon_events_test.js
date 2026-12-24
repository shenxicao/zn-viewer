// Spontaneous calcium events in the app, on a computed movie with events of known time.
// python3 tests/addon_check.py DIR, then: node tests/addon_events_test.js DIR/events.tif [app executable]
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), exe = process.argv[3], dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'znae-'))), ok = (n, v) => { assert.ok(v, n); console.log('ok', n); };
(async () => {
  fs.copyFileSync(process.argv[2], dir + '/m.tif'); fs.writeFileSync(dir + '/m.tif.rois.json', JSON.stringify({ rois: [{ name: 'cell', shape: 'ellipse', x: 27, y: 20, half_width: 8, half_height: 7, angle: 0 }, { name: 'bg', shape: 'ellipse', x: 52, y: 20, half_width: 5, half_height: 12, angle: 0, background: true }] }));
  const app = await electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [root]), '--user-data-dir=' + dir + '/set', dir + '/m.tif'] }), p = await app.firstWindow(), errs = []; p.setDefaultTimeout(15000); p.on('pageerror', e => errs.push(e.message));
  try {
    await p.waitForFunction(() => typeof S !== 'undefined' && S.h && RI.rois.length === 2); await p.setViewportSize({ width: 1440, height: 1000 });
    await p.evaluate(async c => { adOpen(await adAdd(c, 'list')); }, fs.readFileSync(root + '/addons/calcium-events.js', 'utf8')); await p.click('#adGo'); await p.waitForSelector('.adOut table'); if (process.env.SHOT) { await p.locator('.adOut img').first().scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.SHOT + '/ev.png' }); }
    const r = await p.evaluate(async () => { const a = AD.list[0], i = await adInput(a.meta, AD.last[a.meta.id]), r = await adRun(a, i); return { t: r.tables, unit: i.traces.timeUnit, rec: adRecord(a, i, r), own: (await adRun(a, { selfCheck: true }, znAddonCases)).every(c => c.ok) }; }), k = r.unit === 's' ? .1 : 1;
    console.log('  ', r.unit, JSON.stringify(r.t[0].rows)); ok('the three events are found at their times', r.t[0].rows[0][1] === 3 && r.t[1].rows.every((q, i) => Math.abs(q[2] - [100, 220, 400][i] * k) <= k * 1.01) && r.t[0].rows[0][11] <= 1); /* column 11: dips of the noise that pass the limit; one in 600 frames can happen by chance and is reported */ ok('the background region is not counted', r.t[0].rows.length === 1);
    ok('the record has the settings', /Baseline window[^\n]* = 20/.test(r.rec) && /Curves were measured with/.test(r.rec)); ok('its own check runs', r.own); ok('it is not offered for folders', !(await p.locator('#adFolder').count())); ok('no uncaught errors', !errs.length || console.log(errs));
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error('FAILED', e.message); process.exit(1); });
