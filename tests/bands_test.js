// Band intensity in the gel tab, on computed gels with known band amounts.
// node tests/bands_test.js [app executable]     KEEP=folder keeps the pictures and tables for tests/bands_check.py; SHOT=folder saves screenshots
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), exe = process.argv[2], dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'znbands-'))), ok = (n, v) => { assert.ok(v, n); console.log('ok', n); }, near = (a, b, t) => Math.abs(a / b - 1) <= t;
const { core: C, WORDS } = require('../gelbands.js');
let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, noise = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const W = 900, H = 520, X = i => 85 + 104 * i, TARGET = [1, .5, .25, .125, 1.6, .8, 0, 1], LOAD = [1, 1, 1, 1, 1.6, .8, 1, 1];
function gel(o = {}) { // a target band in two-fold steps and a loading control, on a sloping background, a little curved
  const d = new Float64Array(W * H), M = o.max || 65535, k = M / 65535; seed = 11;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = 2600 + 1.5 * y + .8 * x + 90 * noise();
    for (let i = 0; i < 8; i++) { const u = Math.exp(-(((x - X(i)) / 33) ** 8)), c = 5 * ((i - 3.5) / 3.5) ** 2; if (u < 1e-6) continue; v += u * ((o.strong || 1) * 26000 * TARGET[i] * Math.exp(-(((y - 170 - c) / 6) ** 2) / 2) + 17000 * LOAD[i] * Math.exp(-(((y - 390 - c) / 7) ** 2) / 2)); }
    v = Math.max(0, Math.min(M, v * k)); d[y * W + x] = Math.round(o.dark ? M - v : v);
  }
  return d;
}
function tiff(name, d, bits) { // one gray image, no compression
  const n = bits / 8, b = Buffer.alloc(8 + 2 + 9 * 12 + 4 + d.length * n), at = 122, tags = [[256, 4, W], [257, 4, H], [258, 3, bits], [259, 3, 1], [262, 3, 1], [273, 4, at], [277, 3, 1], [278, 4, H], [279, 4, d.length * n]];
  b.write('II*\0', 0, 'latin1'); b.writeUInt32LE(8, 4); b.writeUInt16LE(9, 8); tags.forEach(([t, k, v], i) => { const p = 10 + i * 12; b.writeUInt16LE(t, p); b.writeUInt16LE(k, p + 2); b.writeUInt32LE(1, p + 4); k === 3 ? b.writeUInt16LE(v, p + 8) : b.writeUInt32LE(v, p + 8); });
  d.forEach((v, i) => n === 2 ? b.writeUInt16LE(v, at + i * 2) : b.writeUInt8(v, at + i)); fs.writeFileSync(dir + '/in/' + name, b);
}
fs.mkdirSync(dir + '/in'); fs.mkdirSync(dir + '/out'); tiff('blot.tif', gel(), 16); tiff('dark.tif', gel({ dark: true }), 16); tiff('strong.tif', gel({ strong: 3 }), 16); tiff('eight.tif', gel({ max: 255 }), 8); tiff('twelve.tif', gel({ max: 4095, strong: 3 }), 16);

{ // the calculation alone
  const p = Float64Array.from({ length: 200 }, (_, i) => 100 + 2 * i + 1000 * Math.exp(-(((i - 90) / 5) ** 2) / 2)), sum = 1000 * 5 * Math.sqrt(2 * Math.PI);
  ok('a band on a slope: straight line', near(C.volume(p, 65, 115, 10, 'line').volume, sum * 10, .002)); ok('without background everything is counted', near(C.volume(p, 65, 115, 10, 'none').volume, p.slice(65, 116).reduce((s, v) => s + v, 0) * 10, 1e-12));
  const flat = p.map((v, i) => v - 2 * i); ok('rolling ball', near(C.volume(flat, 65, 115, 10, 'ball', C.ball(flat, 40)).volume, sum * 10, .002)); ok('an empty lane has no bands', C.find([{ p: Float64Array.from({ length: 300 }, () => 500 + 9 * noise()) }], .05)[0].length === 0);
  { // ten lanes with narrow gaps, two of them weak, a line across the gel and specks
    const W = 1100, H = 700, d = new Float32Array(W * H).fill(.95), x0 = Array.from({ length: 10 }, (_, i) => 50 + 100 * i); x0.forEach((x, i) => { for (const y of [200, 330 + 40 * (i % 2)]) for (let v = -9; v < 10; v++) for (let u = 6; u < 94; u++) d[(y + v) * W + x + u] -= (i === 3 || i === 8 ? .06 : .5) * Math.exp(-v * v / 18); });
    for (let x = 0; x < W; x++) for (let y = 660; y < 668; y++) d[y * W + x] = .2; for (let i = 0; i < 40; i++) d[(50 + 13 * i) * W + 20 + 26 * i] = .1; for (let i = 0; i < d.length; i++) d[i] += .002 * noise();
    const L = C.columns(d, W, H, false); ok('lanes with narrow gaps are told apart', L.length === 10 && L.every((l, i) => Math.abs(l.x - x0[i] - 50) < 8)); ok('no lanes in an empty picture', C.columns(d.map(() => .9 + .002 * noise()), W, H, false).length === 0);
  }
  const img = { w: 3, h: 2, data: Float32Array.from([0, .5, 1, .25, .25, .25]) }; ok('a profile is the mean of each row', near(C.profile(img, 0, 2, 0, 2, 100, 'bright')[0], 50, 1e-6) && near(C.profile(img, 0, 2, 0, 2, 100, 'dark')[1], 75, 1e-6) && near(C.profile(img, 0, 0, 1, 2, 100, 'od')[0], Math.log10(4), 1e-6));
}
(async () => {
  const errs = [], start = () => electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [root]), '--user-data-dir=' + dir + '/set', dir + '/in/blot.tif'] }); let app = await start(), p, g;
  const view = async () => { p = await app.firstWindow(); p.setDefaultTimeout(12000); p.on('pageerror', e => errs.push(e.message)); await p.waitForFunction(() => typeof S !== 'undefined' && S.h && S.planes?.[0]); await p.setViewportSize({ width: 1440, height: 900 }); await app.evaluate(({ session }, d) => session.defaultSession.on('will-download', (e, i) => i.setSavePath(d + i.getFilename())), path.join(dir, 'out') + path.sep); };
  const page = async () => { for (let i = 0; i < 120; i++) { g = p.frames().find(f => f.url().startsWith('zn-gel:')); if (g && await g.evaluate(() => !!window.ZNBands && !!App.S && document.querySelector('#busy').classList.contains('hidden')).catch(() => false)) return; await p.waitForTimeout(80); } throw Error('no gel page'); };
  const open = async n => { await p.locator('#tree .row', { hasText: n }).first().click(); await g.waitForFunction(n => App.S?.file.name === n && document.querySelector('#busy').classList.contains('hidden') && ZNBands.R?.all.length, n); await p.waitForTimeout(150); };
  const all = () => g.evaluate(() => ZNBands.R.all.map(q => ({ lane: q.lane.i, no: q.no, v: q.volume, rel: q.rel, sat: q.sat, a: q.a, e: q.e, hand: q.hand, i: q.i }))), row = async n => (await all()).filter(q => q.no === n), wait = () => p.waitForTimeout(150), warns = () => g.evaluate(() => [...document.querySelectorAll('#znBP .w')].map(e => e.textContent).join('\n'));
  const spot = async (lane, y) => { const b = await g.evaluate(([l, y]) => { const R = ZNBands.R, c = document.querySelector('#znBG canvas').getBoundingClientRect(), q = ZNBands.at(R.L.find(o => o.i === l).x, y); return [q[0] + c.left, q[1] + c.top]; }, [lane, y]), f = await p.evaluate(() => { const r = $('#gelFrame').getBoundingClientRect(); return [r.left, r.top, r.width / $('#gelFrame').offsetWidth]; }); return [f[0] + b[0] * f[2], f[1] + b[1] * f[2]]; };
  const shot = async n => { if (process.env.SHOT) { await p.waitForTimeout(3200); await p.screenshot({ path: process.env.SHOT + '/' + n + '.png' }); } }, steps = async (n, t) => { const l = await row(n); return l.length >= 7 && l.every(q => near(q.rel, TARGET[q.lane], t)); };
  const save = async (id, name) => { for (const e of ['', '_fingerprint.json']) fs.rmSync(dir + '/out/' + name + e, { force: true }); await g.click(id); for (let i = 0; i < 100 && !fs.existsSync(dir + '/out/' + name + '_fingerprint.json'); i++) await p.waitForTimeout(100); return fs.readFileSync(dir + '/out/' + name); };
  try {
    await view(); await p.evaluate(() => { adFind(); }); await p.fill('#fdQ', 'densitometry'); ok('Find a function knows it', await p.locator('.fdRow:has-text("Measure gel bands")').first().isVisible()); await p.click('#fdX');
    await p.evaluate(() => gelBands()); await page(); await g.waitForFunction(() => ZNBands.on && ZNBands.R?.all.length); await wait();
    ok('the bands of both rows are found, and none in the empty place', (await row(1)).length === 7 && (await row(2)).length === 8 && (await all()).length === 15); ok('two-fold steps within 3 %', await steps(1, .03)); { const v = (await row(2)).find(b => b.lane === 6).v; await g.evaluate(() => { App.S.lanes[6].x = 709; App.commit(); }); await wait(); ok('the numbers follow a lane that is moved: lane 7 was found 6 pixels beside its band', (await row(2)).find(b => b.lane === 6).v > v); } ok('the loading control within 3 %', (await row(2)).every(q => near(q.rel, LOAD[q.lane], .03))); await shot('bands1');
    const kept = await g.evaluate(() => JSON.stringify([App.S.lanes, App.S.crop, App.S.levels]));
    // by hand
    let q = await spot(6, 173); await p.mouse.dblclick(...q); await wait(); const none = (await all()).find(b => b.lane === 6 && b.hand); ok('a double-click adds a band, and an absent band measures about nothing', none && none.no === 1 && Math.abs(none.rel) < .01);
    await p.keyboard.press('Delete'); await wait(); ok('Delete removes it, and no lane', (await all()).length === 15 && await g.evaluate(() => App.S.lanes.length === 8)); await p.keyboard.press('ControlOrMeta+z'); await wait(); ok('undo brings it back', (await all()).length === 16); await p.keyboard.press('ControlOrMeta+Shift+z'); await wait();
    const one = (await all()).find(b => b.lane === 3 && b.no === 1), y0 = await g.evaluate(() => ZNBands.R.L[0].y0); q = await spot(3, one.e + y0 + 1); await p.mouse.move(...q); await p.mouse.down(); await p.mouse.move(q[0], q[1] + 12, { steps: 4 }); await p.mouse.up(); await wait(); const moved = (await all()).find(b => b.lane === 3 && b.no === 1); ok('an edge can be dragged', moved.a === one.a && moved.e > one.e + 5 && moved.hand && near(moved.v, one.v, .03));
    await g.click('#znBP button:has-text("Find bands again")'); await wait(); ok('finding again keeps it', (await all()).find(b => b.lane === 3 && b.no === 1).e === moved.e);
    await p.mouse.dblclick(...await spot(0, 280)); await wait(); const lone = (await all()).find(b => b.lane === 0 && b.hand); ok('a band of its own row', lone.no === 2 && (await row(2)).length === 1); await g.click('#znBP button:has-text("Same band in every lane")'); await wait(); ok('the same band in every lane', (await row(2)).length === 8); for (let i = 0; i < 2; i++) await p.keyboard.press('ControlOrMeta+z'); await wait(); ok('and undone', (await all()).length === 15);
    // comparing
    await g.selectOption('#znBc', { label: 'Band row 2' }); await wait(); ok('with the loading control lanes 5 and 6 are like lane 1', (await row(1)).filter(b => b.lane === 4 || b.lane === 5).every(b => near(b.rel, 1, .03)));
    await g.selectOption('#znBf', { value: '1' }); await wait(); ok('another reference lane', near((await row(1)).find(b => b.lane === 0).rel, 2, .03)); await g.selectOption('#znBf', { value: '0' }); const csv = (await save('#znBcsv', 'blot_bands.csv')).toString('utf8'), lines = csv.trim().split('\r\n').map(l => l.split(','));
    ok('the table is saved with a fingerprint', lines.length === 16 && lines[0].length === lines[1].length && lines[1][0] === 'blot.tif' && JSON.parse(fs.readFileSync(dir + '/out/blot_bands.csv_fingerprint.json', 'utf8')).raw[0].name === 'blot.tif'); ok('the picture is saved', (await save('#znBpng', 'blot_bands.png')).subarray(1, 4).toString() === 'PNG');
    for (const [b, t] of [['ball', .05], ['line', .03]]) { await g.selectOption('#znBb', b); await g.selectOption('#znBc', '0'); await wait(); ok('steps with ' + b, await steps(1, t)); if (b === 'ball') await save('#znBcsv', 'blot_bands.csv').then(x => fs.writeFileSync(dir + '/out/ball.csv', x)); }
    ok('nothing in the figure was changed', kept === await g.evaluate(() => JSON.stringify([App.S.lanes, App.S.crop, App.S.levels])));
    // the display of the figure plays no part
    const was = JSON.stringify((await all()).map(b => b.v)); await g.evaluate(() => { App.S.displayMode = 'gray'; App.S.levels = { black: .1, white: .3, gamma: 2, invert: true }; App.commit(); }); await wait(); ok('contrast, gamma and inversion change no number', was === JSON.stringify((await all()).map(b => b.v)));
    await g.click('[data-stage-view=fig]'); await wait(); ok('the figure comes back', await g.evaluate(() => !ZNBands.on && document.querySelector('#preview').checkVisibility({ visibilityProperty: true }) && !document.querySelector('#znB').offsetParent)); await g.click('#znBtab');
    // other pictures
    const blot = (await row(1)).map(b => b.v); await open('dark.tif'); ok('dark bands on light give the same volumes', (await row(1)).every((b, i) => near(b.v, blot[i], .01)));
    await open('strong.tif'); ok('saturated bands are marked and not compared', (await row(1)).filter(b => [0, 4, 5, 7].includes(b.lane)).every(b => b.sat > 0 && b.rel == null) && (await row(1)).filter(b => [1, 2, 3].includes(b.lane)).every(b => !b.sat) && /4 measured bands contain saturated/.test(await warns())); await shot('bands2');
    await open('twelve.tif'); ok('also when 12-bit values stand in a 16-bit file', (await row(1)).filter(b => [0, 4, 5, 7].includes(b.lane)).every(b => b.sat > 0)); await open('eight.tif'); ok('8 bits: a warning, and the steps within 6 %', /8 bits/.test(await warns()) && await steps(1, .06));
    // wrong lanes
    ok('right lanes: no word about them', !(await g.locator('#znBu').count())); await g.evaluate(() => { App.S.laneLinked = false; App.S.lanes[1].name = 'dose 2'; App.removeLane(4); App.removeLane(2); App.commit(); }); await wait(); ok('lanes that do not fit the bands are pointed out', /has 6 lanes, but the bands look like 8/.test(await warns()));
    await g.click('#znBu'); await wait(); ok('and put right with one click, names kept', await steps(1, .06) && await g.evaluate(() => App.S.lanes.length === 8 && App.S.lanes[1].name === 'dose 2' && !document.querySelector('#znBu'))); await p.keyboard.press('ControlOrMeta+z'); await wait(); ok('which can be undone', await g.evaluate(() => App.S.lanes.length === 6));
    // languages
    const zh = JSON.parse(fs.readFileSync(root + '/lang/zh-CN.json', 'utf8')); ok('every text has a translation', Object.values(WORDS).every(w => zh.text[w])); await p.evaluate(z => langSet(z), zh); await wait(); ok('Chinese', await g.evaluate(() => document.querySelector('#znBtab').textContent === '测量条带' && /积分灰度/.test(document.querySelector('#znBT').textContent) && !/[A-Za-z]{5}/.test(document.querySelector('#znBP h3+p').textContent))); await open('blot.tif'); await shot('bands3'); await g.click('#znBcsv'); await p.waitForTimeout(900); ok('the table stays in English', /^\uFEFF?[\x00-\x7f]+$/.test(fs.readFileSync(dir + '/out/blot_bands.csv', 'utf8'))); await p.evaluate(() => langSet(null)); await wait(); ok('and back', await g.evaluate(() => document.querySelector('#znBtab').textContent === 'Measure bands'));
    // sizes, turning, restart
    ok('no sizes from a ladder that was only guessed', !/Size/.test(await g.textContent('#znBT tr'))); const state = await g.evaluate(() => JSON.stringify(App.S.znBands)); await p.waitForTimeout(1600); await app.close(); app = await start(); await view(); if (await p.evaluate(() => WS.now !== 'gel')) await p.click('#znWs [data-ws=gel]'); await page(); ok('the bands are still there after a restart', state === await g.evaluate(() => JSON.stringify(App.S.znBands)));
    await g.click('#znBtab'); await g.evaluate(() => { App.S.rotation = 1; App.commit(); }); await wait(); ok('after turning the picture the bands are found again, with a word about it', /found again/.test(await warns()) && await steps(1, .04));
    ok('no uncaught errors', !errs.length || console.log(errs));
    if (process.env.KEEP) fs.cpSync(dir, process.env.KEEP, { recursive: true, filter: f => !f.startsWith(dir + '/set') });
  } finally { await app.close().catch(() => { }); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error('FAILED', e.message.slice(0, 700)); process.exit(1); });
