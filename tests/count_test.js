// Counting cells in a color picture: starting values, colors on screen, touching nuclei, scale bar. node tests/count_test.js [app executable]
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), exe = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null, dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'zncnt-'))); let bad = 0;
const ok = (n, t, d = '') => { console.log((t ? 'ok ' : 'FAIL ') + n + (d !== '' ? ' — ' + d : '')); if (!t) bad++; };
function tiff(file, w, h, f) { // RGB, 8 bits
  const p = Buffer.alloc(w * h * 3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.set(f(x, y), 3 * (y * w + x)); const tags = [[256, w], [257, h], [258, 8 + p.length, 3, 3], [259, 1], [262, 2], [273, 8], [277, 3], [278, h], [279, p.length]], b = Buffer.alloc(8), t = Buffer.alloc(6 + 2 + tags.length * 12 + 4);
  b.write('II'); b.writeUInt16LE(42, 2); b.writeUInt32LE(8 + p.length + 6, 4); [8, 8, 8].forEach((v, i) => t.writeUInt16LE(v, 2 * i)); t.writeUInt16LE(tags.length, 6); tags.forEach(([k, v, type = 4, n = 1], i) => { const o = 8 + 12 * i; t.writeUInt16LE(k, o); t.writeUInt16LE(type, o + 2); t.writeUInt32LE(n, o + 4); t.writeUInt32LE(v, o + 8); }); fs.writeFileSync(file, Buffer.concat([b, p, t]));
}
(async () => {
  // 12 nuclei: 8 alone, 2 pairs that touch; every third one is pink. The green channel is almost empty.
  const at = []; for (let i = 0; i < 8; i++) at.push([40 + 50 * (i % 4), 40 + 50 * (i >> 2)]); at.push([60, 150], [79, 150], [160, 150], [173, 164]);
  tiff(dir + '/merged.tif', 260, 240, (x, y) => { if (y >= 215 && y < 218 && x >= 20 && x < 120) return [255, 255, 255]; const k = at.findIndex(([a, b]) => Math.hypot(x - a, y - b) <= 11); return k < 0 ? [0, 0, 0] : k % 3 ? [0, 0, 200] : [120, 30, 200]; });
  const app = await electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [root]), '--no-sandbox', '--user-data-dir=' + dir + '/set', dir + '/merged.tif'] }), p = await app.firstWindow(), errs = []; p.setDefaultTimeout(20000); p.on('pageerror', e => errs.push(e.message));
  let r2; try {
    await p.waitForFunction(() => S.openNode?.name === 'merged.tif' && S.planes?.[2]);
    const r = await p.evaluate(() => S.ch.map(c => [c.min, c.max].join())); ok('red, green and blue share one range', new Set(r).size === 1, r.join(' '));
    for (const id of ['positive-cells', 'object-shapes', 'nuclear-cytoplasmic-ratio']) await p.evaluate(async c => { await adAdd(c, 'list'); }, fs.readFileSync(root + '/addons/' + id + '.js', 'utf8'));
    const open = async id => { await p.evaluate(id => { adOpen(AD.list.find(a => a.meta.id === id)); const d = document.querySelector('.adMore'); if (d) d.open = true; }, id); }, val = k => p.inputValue('.adPan [data-key=' + k + ']'), go = async () => { await p.click('#adGo'); await p.waitForSelector('#adDock:not(.busy) .adTable'); return p.textContent('.adOut'); };
    await open('positive-cells'); ok('without regions, nuclei are looked for', await val('cells') === 'Nuclei found in a stain'); ok('in the blue channel, with red as the marker', await val('nuc') === '2' && await val('a') === '0'); ok('and it is said why', /Suggested by its color/.test(await p.textContent('.adPan form')));
    await p.fill('.adPan [data-key=level]', '20'); let t = await go(); ok('4 of 12 cells are positive', /4 of 12 cells are positive/.test(t), t.slice(0, 160)); ok('two objects were divided', /Divided: 2 objects into 4 nuclei/.test(t)); ok('the scale bar is named', /scale bar was found.*x 20 to 120, y 215/.test(t));
    await p.uncheck('.adPan [data-key=split]'); t = await go(); ok('10 cells when not divided, with a message', /of 10 cells/.test(t) && /2 of the objects look like touching nuclei/.test(t)); await p.selectOption('.adPan [data-key=a]', '1'); ok('the reason goes away with another choice', !/brightest/.test(await p.textContent('.adPan form'))); await go(); await p.click('#adX');
    await open('positive-cells'); ok('the last choice is kept', await val('a') === '1' && !await p.isChecked('.adPan [data-key=split]'));
    await open('object-shapes'); await p.selectOption('.adPan [data-key=ch]', '2'); t = await go(); ok('objects: 10, and a word about the two', /10 of 10 objects measured/.test(t) && /2 of them look like several/.test(t)); await p.click('#adX');
    await open('nuclear-cytoplasmic-ratio'); ok('nuclei and marker here too', await val('nuc') === '2' && await val('sig') === '0'); ok('12 nuclei', /12 nuclei measured/.test(await go())); await p.click('#adX');
    // the list on GitHub is older than the copy in the program
    r2 = await p.evaluate(async () => { const id = 'positive-cells', now = AD.list.find(a => a.meta.id === id), old = now.code.replace('"version": "' + now.meta.version + '"', '"version": "1.0.9"'); AD.online = AD_CATALOG.addons.map(m => m.id === id ? { ...m, version: '1.0.9', sha256: 'x' } : m); const none = adUpdateOf(now); await adAdd(old, 'list'); return [now.meta.version, none, AD.list.find(a => a.meta.id === id).meta.version, adUpdateOf(AD.list.find(a => a.meta.id === id))?.version, adShop().find(m => m.id === id).version]; });
    ok('an older version on GitHub is not offered as an update, a newer one in the program is', !r2[1] && r2[2] === '1.0.9' && r2[3] === r2[0] && r2[4] === r2[0], JSON.stringify(r2));
    const said = []; p.once('dialog', d => { said.push(d.message()); d.accept(); }); await open('positive-cells'); await p.click('#adUp'); await p.waitForFunction(v => document.querySelector('.adPan .adTag')?.textContent.startsWith(v), r2[0]); ok('Update in the window of the add-on brings the copy in the program', await p.evaluate(v => AD.list.find(a => a.meta.id === 'positive-cells').meta.version === v, r2[0]));
    // the same picture with its channels in another order: the channel numbers of the last image do not count
    tiff(dir + '/other.tif', 260, 240, (x, y) => { const k = at.findIndex(([a, b]) => Math.hypot(x - a, y - b) <= 11); return k < 0 ? [0, 0, 0] : k % 3 ? [0, 0, 200] : [120, 30, 200]; });
    await p.evaluate(f => nativeOpenPath(f), fs.realpathSync(dir) + '/other.tif'); await p.waitForFunction(() => S.openNode?.name === 'other.tif' && S.planes?.[2]);
    await open('positive-cells'); ok('an image with the same channels keeps the choice', await val('a') === '1');
    await p.evaluate(() => { S.ch[0].name = S.ch[0].label = 'DAPI'; S.ch[2].name = S.ch[2].label = 'RFP'; }); await open('positive-cells'); ok('an image with other channels gets new suggestions, other settings stay', await val('nuc') === '0' && await val('a') !== '0' && !await p.isChecked('.adPan [data-key=split]'));
    ok('no uncaught errors', !errs.length, errs.join(' | '));
  } catch (e) { ok('run', false, e.message.slice(0, 500)); } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  process.exit(bad ? 1 : 0);
})();
