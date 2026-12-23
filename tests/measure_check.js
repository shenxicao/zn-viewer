// Independent check of measurements, step 1: measure in the viewer and write everything to a JSON file.
// node tests/measure_check.js OUT.json IMAGE... [--exe app executable]; then: python3 tests/measure_check.py OUT.json
// Images are opened read-only, but ROIs are saved beside them: pass copies.
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
const a = process.argv.slice(2), k = a.indexOf('--exe'), exe = k >= 0 ? a.splice(k, 2)[1] : null, [out, ...files] = a, root = path.join(__dirname, '..');
const one = async f => {
  const set = fs.mkdtempSync(path.join(os.tmpdir(), 'znmc-')), app = await electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [root]), '--user-data-dir=' + set, f] });
  try {
    const p = await app.firstWindow(); p.setDefaultTimeout(60000); await p.waitForFunction(() => typeof S !== 'undefined' && S.h && S.planes?.[0]);
    return await p.evaluate(async file => {
      const h = S.h, W = h.nx, H = h.ny, mk = (shape, name, o) => Object.assign(riNew(shape), { name }, o), cases = [];
      const star = Array.from({ length: 11 }, (_, i) => { const t = i * 2 * Math.PI / 11, r = (i % 2 ? 0.05 : 0.11) * W; return [r * Math.cos(t), r * Math.sin(t)]; });
      RI.rois = [mk('ellipse', 'oval', { cx: W * .41, cy: H * .53, rx: W * .07, ry: W * .03, ang: 33 }), mk('rect', 'box', { cx: W * .6, cy: H * .45, rx: W * .04, ry: W * .06, ang: -21 }), mk('poly', 'free', { cx: W * .5, cy: H * .6, pts: star }),
        mk('ellipse', 'edge', { cx: W * .99, cy: H * .02, rx: W * .05, ry: W * .05 }), mk('ellipse', 'bg', { cx: W * .15, cy: H * .85, rx: W * .05, ry: W * .05, bg: true })];
      const plain = v => JSON.parse(JSON.stringify(v, (k, x) => ArrayBuffer.isView(x) ? Array.from(x) : typeof x === 'number' && !isFinite(x) ? null : x));
      do { while (RI.busy) await new Promise(r => setTimeout(r, 30)); await riMeasure(true); } while (RI.stale || RI.res?.rois.length !== 5); // regions saved earlier may still be being measured
      const cfg = [{ bgSub: false }, { bgSub: true, bgMode: 'roi' }, { bgSub: true, bgMode: 'p2' }, { bgSub: true, bgMode: 'roi', bleach: 'linear' }, ...(h.nw > 1 ? [{ bgSub: true, bgMode: 'roi', ref: 1 }] : []), ...(riSignal() ? [{ bgSub: true, bgMode: 'roi', f0Mode: 'each', delay: 1, mark: 'both' }] : [])];
      for (const c of cfg) {
        Object.assign(RI, { bgSub: false, bgMode: 'roi', bleach: 'off', ref: -1, f0Mode: 'first', delay: 0, mark: 'off', ch: 0, matrixTrend: false }, c); RI.detrend = RI.bleach !== 'off';
        cases.push({ c, base: RI.base, dff: RI.res.rois.filter(x => !x.r.bg).map(x => riSeries(x, 'dff', 0)), csv: riSignal() ? riMatrixCSV('f', true, 0) : null });
      }
      return plain({ file, z: S.z, pre: RI.pre, post: RI.post, latency: RI.latency, bin: RI.res.bin, times: RI.res.times, stim: riSignal() ? Array.from({ length: h.nt }, (_, t) => +riStimOn(t)) : null, rois: RI.res.rois.map(x => ({ ...riToFile(x.r), N: x.N, F: x.F })), cases });
    }, f);
  } finally { await app.close(); fs.rmSync(set, { recursive: true, force: true }); }
};
Promise.all(files.map(f => one(path.resolve(f)))).then(r => { fs.writeFileSync(out, JSON.stringify(r)); console.log('measured', r.length, 'files'); }).catch(e => { console.error(e); process.exit(1); });
