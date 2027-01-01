// Measure bands on real gels, compared with values that others published for the same gels. Prints a comparison, not a pass or fail.
// node tests/gel_real.js FOLDER_WITH_TIF_FILES REFERENCE.csv [app executable]
// The CSV needs the columns gel (file name without .tif), lane (1, 2, ...), y0, y1 (rows of the band in the picture) and authors (share of the lane in %).
// Lanes and bands are the ones found by the program; nothing is added or corrected by hand. Only copies of the pictures are opened.
const { _electron: E } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
const [folder, csv, exe] = process.argv.slice(2), R = path.join(__dirname, '..'); if (!csv) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(0, 5).join('\n')); process.exit(2); }
const [head, ...lines] = fs.readFileSync(csv, 'utf8').trim().split(/\r?\n/).map(l => l.split(',')), rows = lines.map(l => Object.fromEntries(head.map((h, i) => [h, l[i]]))), med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; }, f1 = v => Number.isFinite(v) ? v.toFixed(1) : '-';
const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'zngr-'))), names = fs.readdirSync(folder).filter(n => /\.tiff?$/i.test(n)), gels = [...new Set(rows.map(r => r.gel))].map(g => [g, names.find(n => n.replace(/\.tiff?$/i, '') === g)]).filter(x => x[1]);
(async () => {
  if (!gels.length) throw Error('No picture in this folder has a name of the CSV.'); fs.mkdirSync(dir + '/in'); for (const [, n] of gels) fs.copyFileSync(path.join(folder, n), path.join(dir, 'in', n));
  const app = await E.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [R]), '--user-data-dir=' + dir + '/u', path.join(dir, 'in', gels[0][1])] }), diff = { line: [], ball: [] }; let found = 0, listed = 0, extra = 0, g;
  try {
    const p = await app.firstWindow(); p.setDefaultTimeout(60000); await p.waitForFunction(() => typeof S !== 'undefined' && S.planes?.[0]); await p.evaluate(() => gelBands());
    for (const [gel, file] of gels) {
      if (gel !== gels[0][0]) await p.locator('#tree .row', { hasText: file }).first().click();
      for (let i = 0; ; i++) { g = p.frames().find(f => f.url().startsWith('zn-gel:')); if (g && await g.evaluate(n => !!window.ZNBands && App.S?.file.name === n && document.querySelector('#busy').classList.contains('hidden') && !!ZNBands.R, file).catch(() => false)) break; if (i > 400) throw Error('not opened: ' + file); await p.waitForTimeout(100); }
      await p.waitForTimeout(400); const got = {}; for (const bg of ['ball', 'line']) got[bg] = await g.evaluate(async bg => { App.S.znBands.bg = bg; App.commit(); await new Promise(r => setTimeout(r, 300)); const R = ZNBands.R; return { n: R.L.length, turned: !!App.S.rotation, all: R.all.map(q => ({ lane: R.L.indexOf(q.lane) + 1, y0: q.a + q.lane.y0, y1: q.e + q.lane.y0, v: q.volume })) }; }, bg);
      const mine = rows.filter(r => r.gel === gel), want = Math.max(...mine.map(r => +r.lane)); console.log(`\n${gel}\n  lanes found ${got.line.n}, listed ${want}${got.line.turned ? ', picture was turned' : ''}`); if (got.line.n < want) { console.log('  fewer lanes than listed, so the bands are not compared'); listed += mine.length; continue; }
      // a picture can also show a ladder or a border: the listed lanes are the run of neighboring lanes in which most listed bands are found
      const fits = s => { const used = new Set(); for (const r of mine) { const mid = (+r.y0 + +r.y1) / 2, q = got.line.all.find(q => !used.has(q) && q.lane === +r.lane + s && mid >= q.y0 && mid <= q.y1); if (q) used.add(q); } return used.size; }; // one box counts for one band
      let from = 0; for (let s = 1; s <= got.line.n - want; s++) if (fits(s) > fits(from)) from = s; if (got.line.n > want) console.log(`  listed lane 1 is lane ${from + 1} of the picture`);
      for (let l = 1; l <= want; l++) {
        const refs = mine.filter(r => +r.lane === l), pair = {}; for (const bg of ['ball', 'line']) { const have = got[bg].all.filter(q => q.lane === l + from), used = new Set(); pair[bg] = refs.map(r => { const mid = (+r.y0 + +r.y1) / 2, c = have.filter(q => !used.has(q) && mid >= q.y0 && mid <= q.y1).sort((x, y) => Math.abs((x.y0 + x.y1) / 2 - mid) - Math.abs((y.y0 + y.y1) / 2 - mid))[0]; if (c) used.add(c); return c; }); pair[bg].extra = have.length - used.size; }
        const hit = pair.line.filter(Boolean).length, all = hit === refs.length; found += hit; listed += refs.length; extra += pair.line.extra; const share = bg => { const s = pair[bg].reduce((a, q) => a + Math.max(0, q?.v || 0), 0); return pair[bg].map(q => q ? 100 * q.v / s : NaN); }, A = share('ball'), L = share('line');
        if (all) refs.forEach((r, i) => { diff.ball.push(Math.abs(A[i] - r.authors)); diff.line.push(Math.abs(L[i] - r.authors)); });
        console.log(`  lane ${l}: ${hit} of ${refs.length} bands found, ${pair.line.extra} more | published ${refs.map(r => f1(+r.authors)).join(' ')} | rolling ball ${A.map(f1).join(' ')} | line ${L.map(f1).join(' ')}${all ? '' : ' (not all found: shares not comparable)'}`);
      }
    }
    console.log(`\nALL: ${found} of ${listed} listed bands found without help, ${extra} more. Difference from the published share in lanes with every band found, in percentage points:`); for (const k of ['ball', 'line']) console.log(`  ${k === 'ball' ? 'rolling ball' : 'line'}: median ${f1(med(diff[k]))}, largest ${f1(Math.max(...diff[k]))} (${diff[k].length} bands)`);
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e.stack.slice(0, 600)); process.exitCode = 1; });
