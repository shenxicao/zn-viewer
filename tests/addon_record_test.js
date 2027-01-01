// Saved results tell every setting: for each listed add-on every input is set to another value than its default, and the record of a single image and of a
// folder must name it. Values the add-on worked out, sizes measured on the image, regions and lines must be there too.   node tests/addon_record_test.js
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'znrec-')), ok = (n, v) => { assert.ok(v, n); console.log('ok', n); };
(async () => {
  fs.copyFileSync(root + '/examples/positive_cells.tif', dir + '/a.tif'); const list = JSON.parse(fs.readFileSync(root + '/addons/index.json')).addons.map(a => a.id).map(id => [id, fs.readFileSync(root + '/addons/' + id + '.js', 'utf8')]);
  const app = await electron.launch({ args: [root, '--user-data-dir=' + dir + '/set', dir + '/a.tif'] }), p = await app.firstWindow();
  try {
    await p.waitForFunction(() => S.h && S.planes?.every(Boolean));
    const res = await p.evaluate(list => list.map(([id, code]) => {
      const m = znAddonMeta(code), a = { code, meta: m, source: 'list', sha256: 'c0de', added: 'today' }, params = {}, want = [], miss = [];
      const other = q => q.type === 'channel' ? 1 : q.type === 'check' ? !q.default : q.type === 'choice' ? q.options.at(-1) : q.type === 'file' ? { name: 'mine.csv', sha256: 'abc123' } : q.default === null ? 7.25 : q.default + (q.default + 1.25 <= (q.max ?? Infinity) ? 1.25 : -1.25);
      for (const q of m.inputs) params[q.key] = q.type === 'channel' || q.type === 'file' ? other(q) : m.inputs.some(x => x.when?.key === q.key) ? m.inputs.find(x => x.when?.key === q.key).when.is : other(q);
      const shown = m.inputs.filter(q => adShown(q, params)), text = q => 'Setting: ' + q.label + ' = ' + (q.type === 'channel' ? 'channel 2' : q.type === 'file' ? 'mine.csv (SHA-256 abc123)' : params[q.key]);
      const used = { notes: [], used: [{ name: 'Automatic limit', value: 412.5 }] }, number = shown.find(q => q.type === 'number');
      const input = { params, image: { width: 9, height: 9, section: 1, sections: 1, timePoint: 1, timePoints: 1, channels: [{ name: 'A' }, { name: 'B' }] }, regions: [1], lines: [{ name: 'my line' }], was: { rois: [{ name: 'my region' }], curves: {}, drawn: number ? [number.key] : [] } };
      const one = adRecord(a, input, used, null), many = abRecord(a, params, [], { src: '/x', sub: false, z: 'max', drawn: input.was.drawn }, null);
      for (const q of shown) for (const [n, t] of [['image', one], ['folder', many]]) if (!t.includes(text(q))) miss.push(n + ': ' + text(q));
      for (const t of ['Automatic limit = 412.5', 'my region', 'my line', 'SHA-256 of its code: c0de', m.name + ' ' + m.version]) if (!one.includes(t)) miss.push('image: ' + t);
      if (number) for (const [n, t] of [['image', one], ['folder', many]]) if (!t.includes(text(number) + ' (measured on the image')) miss.push(n + ': measured');
      const empty = { ...params }; for (const q of shown) if (q.type === 'number' && q.default === null) { empty[q.key] = null; for (const t of [adRecord(a, { ...input, params: empty }, used, null), abRecord(a, empty, [], { src: '/x' }, null)]) if (!t.includes(q.label + ' = left empty')) miss.push('empty: ' + q.label); }
      return { id, n: shown.length, miss };
    }), list);
    for (const r of res) ok(r.id + ': ' + r.n + ' settings in both records' + (r.miss.length ? '. MISSING ' + r.miss.join(' | ') : ''), !r.miss.length); ok('all listed add-ons were tried', res.length === list.length);
    // the record is enough to calculate the same again; an add-on that uses something else is told so
    const again = await p.evaluate(async list => { const r = Object.assign(riNew('ellipse'), { name: 'A', cx: 60, cy: 50, rx: 20, ry: 15, ang: 30 }); RI.rois = [r]; await riMeasure(true); const o = []; for (const [id, code] of list) { const q = await adHeadless({ code }); o.push([id, q.ok, q.failed_at || '', q.error || '']); } return o; }, list);
    ok('calculated again from the record: ' + again.filter(a => a[1]).map(a => a[0]).join(', '), again.filter(a => a[1]).length >= 8 && !again.some(a => a[2] === 'record') || console.log(again));
    const odd = await p.evaluate(async c => { const q = await adHeadless({ code: c }); return [q.failed_at, q.error]; }, list.find(l => l[0] === 'region-statistics')[1].replace(/tables:/g, 'used: [{ name: "r", value: Math.random() }], tables:')); ok('random numbers are found', odd[0] === 'record' && /calculated again/.test(odd[1]) || console.log(odd));
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
