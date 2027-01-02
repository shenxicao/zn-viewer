// MUST PASS BEFORE EVERY RELEASE (dev/package_release.py runs it, also on the finished Mac program). What people made themselves, and never put
// online, must work in the next version, also after a complete rewrite: add-ons (settings and folder), own tabs, settings, regions.
// node tests/inherit_test.js [app executable]. The folders in tests/inherit were written by the published versions they are named after.
// A rewrite may change how this test looks into the program, never the files in tests/inherit or the numbers expected from them.
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), crypto = require('crypto');
const root = path.join(__dirname, '..'), exe = process.argv[2], own = require('./inherit/own.js'), sha = t => crypto.createHash('sha256').update(t).digest('hex');
const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'znin-'))), ok = (n, v) => { assert.ok(v, n); console.log('ok', n); };
const near = (a, b) => typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)) : a && b && typeof a === 'object' ? Object.keys(b).every(k => near(a[k], b[k])) && Object.keys(a).length === Object.keys(b).length : a === b;
async function check(name, set, img, want, wiped) {
  const app = await electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [root]), '--no-sandbox', '--user-data-dir=' + set, img] });
  try {
    const p = await app.firstWindow(), errs = []; p.setDefaultTimeout(20000); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.waitForFunction(n => typeof S !== 'undefined' && typeof RI !== 'undefined' && typeof AD !== 'undefined' && S.h && RI.rois.length === 3 && AD.list.length === n, want.list.length);
    const list = await p.evaluate(() => AD.list.map(a => ({ id: a.meta.id, source: a.source, sha256: a.sha256, code: a.code })));
    for (const w of want.list) { const a = list.find(x => x.id === w.id); assert.ok(a, name + ': ' + w.id + ' is missing'); assert.equal(a.code, own[w.id], name + ': ' + w.id + ' was changed'); assert.equal(sha(a.code), w.sha256); assert.equal(a.sha256, w.sha256); assert.equal(a.source, w.source); }
    ok(name + ': own add-ons are there, unchanged', true);
    for (const [id, t] of Object.entries(want.numbers)) {
      const got = await p.evaluate(async id => { const a = AD.list.find(a => a.meta.id === id), q = Object.fromEntries(a.meta.inputs.map(i => [i.key, i.default])); return (await adRun(a, await adInput(a.meta, q))).tables; }, id);
      assert.ok(near(got, t), name + ': ' + id + ' gives ' + JSON.stringify(got) + ', expected ' + JSON.stringify(t));
    }
    ok(name + ': they run and give the same numbers', true);
    await p.evaluate(() => adOpen(AD.list.find(a => a.meta.id === 'own-frame'))); await p.click('#adGo'); await p.waitForSelector('.adOut table'); await p.click('#adX'); ok(name + ': also by hand', true);
    ok(name + ': settings' + (want.tab ? ' and the own tab' : ''), await p.evaluate(tab => store.get('fints', {})['movie.tif'] === 0.5 && (!tab || wsOwn().some(w => w.name === 'My stain') && document.querySelector('#znWs').textContent.includes('My stain')), want.tab));
    const file = set + '/my-setup.json'; for (let i = 0; i < 40 && !fs.existsSync(file); i++) await p.waitForTimeout(250);
    const c = JSON.parse(fs.readFileSync(file, 'utf8')); ok(name + ': the plain copy holds them', c.format === 1 && want.list.filter(w => w.source !== 'folder').every(w => c.addons.some(a => a.code === own[w.id] && a.source === w.source)) && c.settings.fints['movie.tif'] === 0.5 && (!want.tab || c.settings.wsOwn[0].name === 'My stain'));
    for (const w of want.list.filter(w => w.source === 'folder')) assert.equal(fs.readFileSync(set + '/addons/' + w.id + '.js', 'utf8'), own[w.id]);
    ok(name + ': no uncaught errors', !errs.length || console.log(errs));
  } finally { await app.close(); }
}
(async () => {
  try {
    const all = fs.readdirSync(__dirname + '/inherit').filter(f => /^v\d/.test(f)); assert.ok(all.length >= 4, 'profiles are missing');
    const todo = all.slice(), one = async v => {
      const d = path.join(dir, v), src = path.join(__dirname, 'inherit', v), want = JSON.parse(fs.readFileSync(src + '/expected.json', 'utf8')); fs.cpSync(src + '/set', d + '/set', { recursive: true });
      const img = d + '/movie.tif'; fs.copyFileSync(root + '/examples/cells_movie.tif', img); fs.copyFileSync(src + '/movie.tif.rois.json', img + '.rois.json');
      await check(v, d + '/set', img, want);
      fs.rmSync(d + '/set/Local Storage', { recursive: true, force: true }); await check(v + ', settings lost, from the plain copy', d + '/set', img, want); // what a rewrite with another kind of storage meets
    }; // two programs at a time: more fill the memory of a small computer
    await Promise.all([0, 1].map(async () => { while (todo.length) await one(todo.shift()); }));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error('FAILED', e.message.slice(0, 1500)); process.exit(1); });
