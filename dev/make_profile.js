// Makes a test profile (tests/inherit/vX) with a published version, once per version, right after its release:
//   git worktree add /tmp/znold vX.Y.Z && ln -s "$PWD/node_modules" /tmp/znold/node_modules && node dev/make_profile.js /tmp/znold
// It holds what a user of that version has on disk: settings, own add-ons, an own tab, regions. Existing profiles are never made again.
const { _electron: electron } = require('playwright'), fs = require('fs'), path = require('path');
const src = path.resolve(process.argv[2]), v = require(src + '/package.json').version, out = path.join(__dirname, '../tests/inherit/v' + v), own = require('../tests/inherit/own.js');
if (fs.existsSync(out)) throw Error(out + ' exists already');
(async () => {
  const dir = fs.mkdtempSync('/tmp/znpr-'), set = dir + '/set', img = dir + '/movie.tif'; fs.copyFileSync(path.join(__dirname, '../examples/cells_movie.tif'), img);
  const app = await electron.launch({ executablePath: require('electron'), args: [src, '--user-data-dir=' + set, img] });
  try {
    const p = await app.firstWindow(); p.on('dialog', d => d.accept()); await p.waitForFunction(() => S.h && RI.ready !== false);
    await p.evaluate(() => { const mk = (n, x, y, bg) => Object.assign(riNew('ellipse'), { name: n, cx: x, cy: y, rx: 6, ry: 5, bg }); RI.rois = [mk('A', S.h.nx * .3, S.h.ny * .3), mk('B', S.h.nx * .6, S.h.ny * .55), mk('dark', S.h.nx * .9, S.h.ny * .9, true)]; RI.sel = RI.rois[0]; riChanged(); });
    const folder = await p.evaluate(() => !!dvn.addonFiles);
    await p.evaluate(c => adAdd(c, 'file'), own['own-frame']); if (!folder) for (const k of ['own-curves', 'own-stack']) await p.evaluate(c => adAdd(c, 'ai'), own[k]);
    else { for (const k of ['own-curves', 'own-stack']) await p.evaluate(([n, c]) => dvn.addonFiles('save', n + '.js', c, null), [k, own[k]]); await p.evaluate(() => adFolder()); }
    await p.evaluate(() => { store.set('fints', { 'movie.tif': 0.5 }); if (typeof wsOwn === 'function') { store.set('wsOwn', [{ id: 'u1', name: 'My stain' }]); if (typeof ftOpen === 'function') store.set('tabs', [...ftOpen().filter(x => x !== 'u1'), 'u1']); } }); // as wsAdd does
    const numbers = {}; for (const k of Object.keys(own)) numbers[k] = await p.evaluate(async k => { const a = AD.list.find(a => a.meta.id === k), q = Object.fromEntries(a.meta.inputs.map(i => [i.key, i.default])); return (await adRun(a, await adInput(a.meta, q))).tables; }, k);
    const list = await p.evaluate(() => AD.list.map(a => ({ id: a.meta.id, source: a.source, sha256: a.sha256 }))), tab = await p.evaluate(() => typeof wsOwn === 'function'); await p.evaluate(() => dvn.flush()); await p.waitForTimeout(1500); await app.close();
    fs.mkdirSync(out + '/set', { recursive: true }); fs.cpSync(set + '/Local Storage', out + '/set/Local Storage', { recursive: true, filter: f => !/(^|\/)(LOCK|LOG|LOG\.old)$/.test(f) }); if (folder) fs.cpSync(set + '/addons', out + '/set/addons', { recursive: true });
    fs.writeFileSync(out + '/movie.tif.rois.json', fs.readFileSync(img + '.rois.json', 'utf8').replace(/("saved_by": ?)"[^"]*"/, '$1"A user"')); /* no names of people */ fs.writeFileSync(out + '/expected.json', JSON.stringify({ version: v, tab, list, numbers }, null, 1) + '\n'); console.log('made', out);
  } finally { await app.close().catch(() => { }); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error('FAILED', e.message); process.exit(1); });
