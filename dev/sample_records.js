// Draws the regions, stimuli and lines of the sample images in the app and stores them beside the images in examples/,
// without the name of the person who ran it. node dev/sample_records.js   (after examples/make_examples.py and make_samples.py)
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), ex = root + '/examples/', dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'znsmp-')));
const cells = [[59.2, 38], [107.5, 138.2], [48.4, 93.1], [41.9, 128.8], [98.3, 80.8], [159.9, 129.3], [162.3, 26.2], [134.3, 92], [125, 30.2]]; // centers used by make_examples.py
const regions = {
  'cells_movie.tif': [...cells.map(([x, y], i) => ['cell ' + (i + 1), 'ellipse', x + .5 - 7, y + .5 - 7, 14, 14]), ['background', 'rect', 170, 160, 16, 24, 1]],
  'frap.tif': [['spot', 'rect', 31, 26, 10, 10], ['reference', 'rect', 50, 10, 20, 40], ['background', 'rect', 78, 20, 10, 20, 1]],
  'four_cells.tif': [...[12, 34, 56, 78].map((x, i) => ['cell ' + (i + 1), 'ellipse', x + .5 - 5, 7.5, 10, 10]), ['background', 'rect', 10, 22, 70, 6, 1]],
  'branching_cells.tif': [['cell 1', 'ellipse', 112, 102, 17, 17], ['cell 2', 'ellipse', 223, 213, 13, 13]],
  'fibers.tif': [['left', 'rect', 5, 5, 105, 190], ['right', 'rect', 150, 5, 105, 190]]
};
const stimuli = { 'cells_movie.tif': [[40, 49, 'A'], [90, 99, 'B']], 'four_cells.tif': Array.from({ length: 10 }, (_, k) => [40 + 112 * k, 43 + 112 * k, k % 2 ? 'B' : 'A']) }; // first and last frame, name
(async () => {
  for (const f of [...Object.keys(regions), 'moving_spot.tif']) fs.copyFileSync(ex + f, dir + '/' + f);
  const app = await electron.launch({ executablePath: require('electron'), args: [root, '--user-data-dir=' + dir + '/set', dir + '/fibers.tif'] }), p = await app.firstWindow(); p.setDefaultTimeout(15000);
  const show = async f => { await p.evaluate(f => nativeOpenPath(f), dir + '/' + f); await p.waitForFunction(f => S.openNode?.name === f && S.planes?.[0] && RI.path?.includes(f), f); await p.waitForTimeout(300); };
  const keep = async side => { for (let i = 0; i < 80 && !fs.existsSync(dir + '/' + side); i++) await p.waitForTimeout(100); await p.waitForTimeout(1000); const j = JSON.parse(fs.readFileSync(dir + '/' + side)); for (const k of ['saved_by', 'scored_by']) if (k in j) j[k] = 'ZN Viewer sample'; fs.writeFileSync(ex + side, JSON.stringify(j, null, 1) + '\n'); console.log(side); };
  try {
    await p.waitForFunction(() => S.h && S.planes?.[0]); await p.setViewportSize({ width: 1440, height: 900 });
    for (const f in regions) { await show(f); await p.evaluate(([l, stims]) => { for (const [name, shape, a, b, c, d, bg] of l) RI.rois.push(Object.assign(riNew(shape), { name, bg: !!bg, cx: a + c / 2, cy: S.h.flipY ? S.h.ny - b - d / 2 : b + d / 2, rx: c / 2, ry: d / 2 })); if (stims) stimSet(stims.map(([a, b, name]) => ({ a, b, name, conc: '', trial: '' }))); riChanged(); }, [regions[f], stimuli[f]]); await keep(f + '.rois.json'); }
    await show('moving_spot.tif'); await p.locator('button[data-tool="line"]').first().click(); const at = (x, y) => p.evaluate(([x, y]) => { const r = stage.getBoundingClientRect(); return [r.left + S.view.ox + x * S.view.scale, r.top + S.view.oy + y * S.view.scale]; }, [x, y]);
    await p.mouse.move(...await at(15.5, 12.5)); await p.mouse.down(); await p.mouse.move(...await at(60, 32), { steps: 4 }); await p.mouse.move(...await at(111.7, 54.6), { steps: 4 }); await p.mouse.up(); await keep('moving_spot.tif.scoring.json');
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error('FAILED', e.message); process.exit(1); });
