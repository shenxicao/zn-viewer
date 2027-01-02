// Every kind of TIFF against known pixels: python3 tests/make_tiffs.py DIR; node tests/tiff_test.js DIR [app executable]
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const dir = path.resolve(process.argv[2]), exe = process.argv[3], root = path.join(__dirname, '..'), want = JSON.parse(fs.readFileSync(dir + '/expected.json', 'utf8')), names = Object.keys(want);
(async () => {
  const set = fs.mkdtempSync(path.join(os.tmpdir(), 'zntif-')), app = await electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [root]), '--user-data-dir=' + set, dir + '/' + names[0]] });
  try {
    const p = await app.firstWindow(); p.setDefaultTimeout(20000); await p.waitForFunction(() => typeof S !== 'undefined' && S.h && S.planes?.[0]);
    for (const n of names) {
      const w = want[n], [C, Z, T] = w.shape, r = await p.evaluate(async ([f, C, Z, T]) => {
        const st = await dvn.stat(f), h = await openImage(makeNativeFile(f, st)), got = [h.nw, h.nz, h.nt, h.ny, h.nx]; if (got.slice(0, 3).join() !== [C, Z, T].join()) return { got };
        const idx = []; for (let c = 0; c < C; c++) for (let z = 0; z < Z; z++) for (let t = 0; t < T; t++) idx.push(h.sec(c, z, t)); const A = await readSections(h, idx);
        const sums = A.map(a => { let s = 0; for (let y = 0, i = 0; y < h.ny; y++) for (let x = 0; x < h.nx; x++, i++) s += a[i] * ((y * 31 + x * 7) % 101 + 1); return s; }); const ft = pcFileTimes(h);
        return { got, sums, step: ft && ft.step, dx: h.dx, dz: h.dz, colors: h.colors, names: h.names, signal: h.signals && h.signals.map(g => [...g.v]), truncated: h.truncated, bytes: h.planeBytes === h.nx * h.ny * h.px.bytes };
      }, [dir + '/' + n, C, Z, T]);
      assert.deepStrictEqual(r.got, w.shape, n + ' size'); const e = w.sums.flat(2); e.forEach((v, i) => assert.ok(Math.abs(v - r.sums[i]) <= Math.abs(v) * 1e-6 + .5, `${n} plane ${i}: ${r.sums[i]} instead of ${v}`)); assert.ok(!r.truncated && r.bytes, n);
      if (w.step) assert.ok(Math.abs(r.step - w.step) < 1e-9, n + ' interval ' + r.step); if (w.dx) assert.ok(Math.abs(r.dx - w.dx) < 1e-6 && Math.abs(r.dx / w.dx - 1) < 1e-3, n + ' dx ' + r.dx); if (w.nodx) assert.ok(!r.dx, n + ' has no pixel size, not ' + r.dx); if (w.dz) assert.ok(Math.abs(r.dz - w.dz) < 1e-9, n + ' dz ' + r.dz); if (w.names) assert.deepStrictEqual(r.names, w.names, n + ' channel names'); if (w.colors) assert.deepStrictEqual(r.colors, w.colors); if (w.signal) assert.deepStrictEqual(r.signal, [w.signal]);
      console.log('ok', n);
    }
  } finally { await app.close(); fs.rmSync(set, { recursive: true, force: true }); }
})().catch(e => { console.error(e.message); process.exit(1); });
