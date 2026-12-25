// The add-ons for region curves in the app, on a computed movie of four cells and ten stimuli in turn.
// python3 tests/addon_check3.py DIR, then: node tests/addon_traces_test.js DIR [app executable]
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), exe = process.argv[3], dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'znat-'))), ok = (n, v) => { assert.ok(v, n); console.log('ok', n); };
const ids = ['response-speed', 'region-correlation', 'tell-stimuli-apart'];
(async () => {
  fs.copyFileSync(process.argv[2] + '/traces.tif', dir + '/m.tif');
  const oval = (name, x, more = {}) => ({ name, shape: 'ellipse', x, y: 12, half_width: 5, half_height: 5, angle: 0, ...more });
  fs.writeFileSync(dir + '/m.tif.rois.json', JSON.stringify({ rois: [oval('one', 12), oval('two', 34), oval('three', 56), oval('slow', 78), oval('bg', 45, { y: 25, half_width: 30, half_height: 3, background: true })] }));
  const app = await electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [root]), '--no-sandbox', '--user-data-dir=' + dir + '/set', dir + '/m.tif'] }), p = await app.firstWindow(), errs = []; p.setDefaultTimeout(20000); p.on('pageerror', e => errs.push(e.message));
  const out = async (id, params = {}) => { await p.evaluate(id => adOpen(AD.list.find(a => a.meta.id === id)), id); for (const [k, v] of Object.entries(params)) { const e = p.locator('[data-key="' + k + '"]').first(); if (await e.evaluate(n => n.tagName) === 'SELECT') await e.selectOption(v); else await e.fill(String(v)); }
    await p.click('#adGo'); await p.waitForSelector('.adOut table'); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/' + id + '.png' });
    const r = await p.evaluate(async id => { const a = AD.list.find(a => a.meta.id === id), i = await adInput(a.meta, AD.last[id]), r = await adRun(a, i); return { t: r.tables, unit: i.traces.timeUnit, rec: adRecord(a, i, r), own: (await adRun(a, { selfCheck: true }, znAddonCases)).every(c => c.ok) }; }, id); ok(id + ': its own check runs', r.own); ok(id + ': the record says how the curves were measured', /Curves were measured with/.test(r.rec)); await p.click('#adX'); return r; };
  try {
    await p.waitForFunction(() => typeof S !== 'undefined' && S.h && RI.rois.length === 5); await p.setViewportSize({ width: 1440, height: 1000 });
    for (const id of ids) await p.evaluate(async c => { await adAdd(c, 'list'); }, fs.readFileSync(root + '/addons/' + id + '.js', 'utf8'));
    await p.evaluate(id => adOpen(AD.list.find(a => a.meta.id === id)), ids[0]); await p.click('#adGo'); await p.waitForFunction(() => /at least one stimulus/.test(document.body.textContent)); ok('without a stimulus it says what to do', true); await p.click('#adX');
    await p.evaluate(csv => stimSet(znParseStimuli(csv, pcFileTimes(S.h)?.t, S.h.nt)), fs.readFileSync(process.argv[2] + '/traces.csv', 'utf8'));
    const s = await out('response-speed'), m = Object.fromEntries(s.t[0].rows.map(r => [r[0] + r[1], r])); console.log('  ', s.unit, JSON.stringify(s.t[0].rows.map(r => r.map(v => typeof v === 'number' ? +v.toFixed(2) : v))));
    ok('times are in seconds', s.unit === 's'); ok('eight lines, background left out', s.t[0].rows.length === 8); ok('half-decay of 2 s and 4 s', ['one', 'two', 'three'].every(k => Math.abs(m[k + 'a'][8] - 2) < .1) && Math.abs(m.slowa[8] - 4) < .2); ok('rise from 10 to 90 % of a 1 s ramp', Math.abs(m.threea[5] - .8) < .25);
    const c = await out('region-correlation', { part: 'Without stimuli and responses', tail: 15 }), pair = c.t[1].rows; console.log('  ', JSON.stringify(pair.map(r => r.map(v => typeof v === 'number' ? +v.toFixed(3) : v)))); ok('cells one and two share activity', pair[0].slice(0, 2).join() === 'one,two' && pair[0][2] > .5 && pair[0][4] <= .05); ok('the slow end of the responses is left out', pair.slice(1).every(r => Math.abs(r[2]) < .5));
    const d = await out('tell-stimuli-apart'), a = Object.fromEntries(d.t[0].rows.map(r => [r[0], r])); console.log('  ', JSON.stringify(d.t[0].rows)); ok('cell three tells a from b', a.three[7] === 1 && a.three[8] === 'a' && Math.abs(a.three[9] - 2 / 252) < 1e-9 && a.three[10] <= .05); ok('the others do not', ['one', 'two', 'slow'].every(k => a[k][10] > .05));
    ok('no uncaught errors', !errs.length || console.log(errs));
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error('FAILED', e.message); process.exit(1); });
