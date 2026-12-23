// Line profile and nuclear to cytoplasmic ratio in the app: a line drawn by hand, one image, a folder.
// python3 tests/addon_check.py DIR, then: node tests/addon_line_test.js DIR/nuclei.tif [app executable]
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), exe = process.argv[3], dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'znal-'))), src = dir + '/img', out = dir + '/out', ok = (n, v) => { assert.ok(v, n); console.log('ok', n); }, { znCsvRows } = require('../src/stim.js');
fs.mkdirSync(src); fs.mkdirSync(out); for (const f of ['a.tif', 'b.tif']) fs.copyFileSync(process.argv[2], src + '/' + f);
const csv = f => { const r = znCsvRows(fs.readFileSync(f, 'utf8')); return r.slice(1).map(l => Object.fromEntries(r[0].map((h, i) => [h, l[i]]))); };
(async () => {
  const app = await electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [root]), '--user-data-dir=' + dir + '/set', src + '/a.tif'] }), p = await app.firstWindow(), errs = []; p.setDefaultTimeout(9000); p.on('pageerror', e => errs.push(e.message));
  const say = d => app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, d), shot = n => process.env.SHOT && p.screenshot({ path: process.env.SHOT + '/' + n + '.png' });
  try {
    await p.waitForFunction(() => typeof S !== 'undefined' && S.h && S.planes?.[0]); await p.setViewportSize({ width: 1440, height: 900 });
    for (const id of ['line-profile', 'nuclear-cytoplasmic-ratio']) await p.evaluate(async c => { await adAdd(c, 'list'); }, fs.readFileSync(root + '/addons/' + id + '.js', 'utf8'));
    const open = n => p.evaluate(n => adOpen(AD.list.find(a => a.meta.name === n)), n);
    await open('Line profile'); ok('it says that a line is missing', /Draw a line/.test(await p.locator('.adOut').textContent()) && await p.locator('#adGo').isDisabled()); await p.click('#adX');
    await p.locator('button[data-tool="line"]').first().click(); const pt = (x, y) => p.evaluate(([x, y]) => { const r = stage.getBoundingClientRect(); return [r.left + S.view.ox + x * S.view.scale, r.top + S.view.oy + y * S.view.scale]; }, [x, y]);
    await p.mouse.move(...await pt(10, 30)); await p.mouse.down(); await p.mouse.move(...await pt(80, 60), { steps: 4 }); await p.mouse.move(...await pt(150, 30), { steps: 4 }); await p.mouse.up(); await p.waitForFunction(() => A.marks.length === 1);
    await open('Line profile'); await p.click('#adGo'); await p.waitForSelector('.adOut table'); await shot('l1');
    ok('the profile runs along the drawn line and crosses both nuclei', await p.evaluate(async () => { const i = await adInput(AD.list[0].meta, { width: 1, scale: false }), r = (await adRun(AD.list[0], i)).tables[0].rows, l = i.lines[0], near = d => r.reduce((a, b) => Math.abs(b[2] - d) < Math.abs(a[2] - d) ? b : a); return Math.abs(l.x1 - 10) < 1 && Math.abs(l.x2 - 150) < 1 && near(30 * .25)[4] > 500 && near(100 * .25)[4] > 500 && near(65 * .25)[4] < 200 && r.every(q => { const k = Math.round((q[2] / .25)), x = Math.min(S.h.nx - 1, Math.floor(l.x1 + k)), v = i.pixels[0][30 * S.h.nx + x]; return Number.isFinite(v); }); }));
    ok('the record gives the line', await p.evaluate(async () => { const a = AD.list[0], i = await adInput(a.meta, { width: 1, scale: false }); return /Lines \(px[^]*"x1":/.test(adRecord(a, i, await adRun(a, i))); }));
    await p.click('#adFolder'); await say(src); await p.click('#abDir'); await p.waitForFunction(() => document.querySelectorAll('.abList tbody tr').length === 2); await say(out); await p.click('#abGo'); await p.waitForFunction(() => /done, /.test(document.querySelector('.abOut').textContent));
    let d = out + '/' + fs.readdirSync(out)[0], im = csv(d + '/images.csv'), one = await p.evaluate(async () => (await adRun(AD.list[0], await adInput(AD.list[0].meta, { width: 1, scale: false }))).tables[0].rows), t = csv(d + '/profiles.csv');
    ok('on a folder the saved line is used', im[0].status === 'done' && t.length === one.length && t.every((r, i) => Math.abs(r.ch1 - one[i][4]) < 1e-3 * Math.abs(one[i][4]))); ok('an image without a line is skipped with the reason', im[1].status === 'skipped' && /no line/.test(im[1].reason)); await p.click('#abX');
    await open('Nuclear to cytoplasmic ratio'); await p.click('#adGo'); await p.waitForSelector('.adOut canvas'); await shot('l2'); ok('nuclei are measured in the app', /10 nuclei measured\. Left out: 1 cut/.test(await p.locator('.adOut').textContent()));
    for (const id of [0, 1]) ok('own check ' + id, await p.evaluate(async i => (await adRun(AD.list[i], { selfCheck: true }, znAddonCases)).every(c => c.ok), id));
    ok('no uncaught errors', !errs.length || console.log(errs));
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error('FAILED', e.message); process.exit(1); });
