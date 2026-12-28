// A movie kept as numbered single images: node tests/seq_test.js [app executable]. Writes its own files into a temporary folder.
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const exe = process.argv[2], root = path.join(__dirname, '..'), dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'znseq-'))), ok = (n, v) => { assert.ok(v, n); console.log('ok', n); };
const W = 40, H = 30, val = (t, x, y) => 100 + 7 * t + x + 50 * y;
function tif(planes, w = W, h = H) { // 16-bit, little endian, one image after the other, no description
  const size = w * h * 2, b = Buffer.alloc(8 + planes.length * (size + 6 + 9 * 12)); b.write('II', 0); b.writeUInt16LE(42, 2); let o = 8, at = 4;
  for (const f of planes) {
    for (let i = 0; i < w * h; i++) b.writeUInt16LE(f(i % w, Math.floor(i / w)), o + 2 * i); const d = o + size; b.writeUInt32LE(d, at); b.writeUInt16LE(9, d);
    [[256, w], [257, h], [258, 16], [259, 1], [262, 1], [273, o], [277, 1], [278, h], [279, size]].forEach(([t, v], i) => { const e = d + 2 + 12 * i; b.writeUInt16LE(t, e); b.writeUInt16LE(4, e + 2); b.writeUInt32LE(1, e + 4); b.writeUInt32LE(v, e + 8); });
    at = d + 2 + 9 * 12; o = at + 4;
  }
  return b;
}
(async () => {
  const mk = n => { const d = path.join(dir, n); fs.mkdirSync(d); return d; }, a = mk('a'), b = mk('b'), c = mk('c'), N = 25;
  for (let t = 1; t <= N; t++) if (t !== 9) fs.writeFileSync(path.join(a, `day2_frame${t}.tif`), tif([(x, y) => val(t, x, y)])); // no leading zeros, one number missing
  fs.writeFileSync(path.join(a, 'other.tif'), tif([(x, y) => x]));
  for (let t = 0; t < 12; t++) fs.writeFileSync(path.join(b, `im_${String(t).padStart(3, '0')}.tif`), tif([(x, y) => val(t, x, y)], t === 11 ? W + 2 : W));
  for (let t = 1; t < 4; t++) fs.writeFileSync(path.join(c, `cell${t}.tif`), tif([(x, y) => val(t, x, y)]));
  fs.writeFileSync(path.join(dir, 'plain.tif'), tif(Array.from({ length: 120 }, (_, t) => (x, y) => val(t, x, y)))); const before = fs.readdirSync(a).length;
  const errs = []; let app, p; const quiet = () => p.waitForFunction(() => S.h && S.planes?.[0] && !S.openingNode);
  const open = async (f, set = 's') => { app = await electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [root]), '--no-sandbox', '--user-data-dir=' + path.join(dir, set), f] }); p = await app.firstWindow(); p.setDefaultTimeout(15000); p.on('pageerror', e => errs.push(e.message)); await p.waitForFunction(() => typeof S !== 'undefined' && S.h && S.planes?.[0]); };
  const ax = () => p.evaluate(() => [document.querySelector('#axSec').hidden, document.querySelector('#axMsg').textContent]), dims = () => p.evaluate(() => [S.h.nt, S.h.nz, S.h.nw, S.openNode.name]);
  try {
    await open(path.join(a, 'day2_frame12.tif')); assert.deepEqual((await dims()).slice(0, 3), [1, 1, 1]); let q = await ax(); ok('numbered files: the program asks, and joins nothing by itself', !q[0] && /24 numbered files/.test(q[1]));
    await p.click('#axBtn'); await p.waitForFunction(() => S.h.nt === 24); await quiet(); assert.deepEqual(await dims(), [24, 1, 1, 'day2_frame1.tif']); ok('the files are one movie, in the order of their numbers', true);
    const got = await p.evaluate(async () => { const o = []; for (const t of [0, 7, 8, 23]) { const v = await getPlane(S.h, 0, 0, t); o.push([v[0], v[45], v[1199]]); } return o; }), want = [1, 8, 10, 25].map(t => [val(t, 0, 0), val(t, 5, 1), val(t, 39, 29)]); assert.deepEqual(got, want); ok('every pixel value checked is the one in its file', true);
    ok('the missing number is told', await p.evaluate(() => /1 number is missing/.test($('#toast').textContent) && /1 missing/.test($('#info').textContent)));
    ok('one row in the file list', await p.evaluate(() => S.rows.filter(n => /frame/.test(n.name)).length === 1 && /24 files/.test($('#tree').textContent) && S.rows.some(n => n.name === 'other.tif')));
    const mean = await p.evaluate(async () => { RI.rois = [{ name: 'r', shape: 'rect', cx: 10, cy: 10, rx: 5, ry: 5, ang: 0, pts: null, bg: false, slot: 0, track: null, fix: null }]; riChanged(); await xpReady(true); return [...RI.res.rois[0].F[0]]; });
    ok('regions are measured in every file', mean.length === 24 && Math.abs(mean[23] - mean[0] - 7 * 24) < 1e-3 || console.log(mean));
    ok('all files are part of the fingerprint', await p.evaluate(() => S.h.setFiles.length === 23)); await p.evaluate(() => riSave.flush?.()); await app.close();
    await open(path.join(a, 'day2_frame12.tif')); ok('remembered: any of its files opens the movie', (await dims()).join() === '24,1,1,day2_frame1.tif');
    await p.waitForTimeout(600); await p.waitForFunction(() => !RI.busy && !PC.busy); await p.evaluate(() => [...document.querySelectorAll('#info button')].find(b => b.textContent === 'Read as single images').click()); await p.waitForFunction(() => S.h.nt === 1); await quiet(); ok('and it can be taken apart again', await p.evaluate(() => S.rows.filter(n => /frame/.test(n.name)).length === 24));
    await p.click('#axNo'); ok('No is kept', (await ax())[0] && await p.evaluate(async () => { await openNode(S.rows.find(n => n.name === 'day2_frame3.tif')); return $('#axSec').hidden; }));
    await app.close(); await open(path.join(b, 'im_004.tif')); await p.click('#axBtn'); await p.waitForFunction(() => /im_011.tif does not have the size/.test($('#toast').textContent)); ok('a file of another size is named, and nothing is joined', await p.evaluate(() => S.h.nt === 1 && S.openNode.name === 'im_004.tif' && S.rows.length === 12));
    await app.close(); await open(path.join(c, 'cell1.tif')); ok('a few numbered pictures raise no question', (await ax())[0] && await p.evaluate(() => /3 numbered files/.test($('#info').textContent)));
    await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, path.join(c, 'cell2.tif')); await p.click('#bFile'); await p.click('[data-m=seq]'); await p.waitForFunction(() => S.h.nt === 3); ok('File menu: any image of the sequence opens it', true);
    await p.evaluate(() => [...document.querySelectorAll('#info button')].find(b => b.textContent === 'Read as Z sections').click()); await p.waitForFunction(() => S.h.nz === 3 && S.h.nt === 1); await quiet(); ok('the files can also be the sections of a stack', await p.evaluate(async () => (await getPlane(S.h, 0, 2, 0))[0]) === val(3, 0, 0)); await app.close();
    await open(path.join(dir, 'plain.tif'), 't'); q = await ax(); ok('a long plain TIFF asks what its pages are, in every tab', !q[0] && /120 pages/.test(q[1])); await p.click('#axBtn'); await p.waitForFunction(() => S.h.nt === 120 && S.h.nz === 1); ok('and becomes a movie', true); await app.close();
    await open(path.join(dir, 'plain.tif'), 'u'); await p.click('#axNo'); ok('or stays a stack', (await ax())[0] && (await dims())[1] === 120); await app.close(); app = null;
    ok('nothing is written but the regions', fs.readdirSync(a).filter(f => !/\.rois\.json$/.test(f)).length === before); ok('no uncaught errors', !errs.length || console.log(errs));
  } finally { await app?.close().catch(() => { }); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
})().catch(e => { console.error('FAILED', e.message.slice(0, 900)); process.exit(1); });
