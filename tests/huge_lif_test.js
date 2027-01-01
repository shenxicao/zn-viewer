// Very large merged Leica images, made here (up to 2.2 GB of disk, removed afterwards). Not part of the usual run.
// node tests/huge_lif_test.js [app executable]      SIZE=32700 for one channel just below the limit (2 GB)
const { _electron: E } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
const R = path.join(__dirname, '..'), exe = process.argv[2], N = +process.env.SIZE || 24000, dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'znhl-'))); let bad = 0;
const ok = (n, v, more = '') => { console.log((v ? 'ok   ' : 'FAIL ') + n + (more ? ' — ' + more : '')); if (!v) bad++; };
const val = (x, y) => 500 + (x >> 4) + 2 * (y >> 4), s16 = v => Buffer.from(v, 'utf16le');
function lif(file, images) { // images: { name, n, c, data }; without data only the description is written, as in a file whose copy was cut short
  const xml = `<LMSDataContainerHeader Version="2"><Element Name="t"><Memory Size="0" MemoryBlockID="M0"/><Children>${images.map((m, k) => `<Element Name="${m.name}"><Data><Image><ImageDescription><Channels>${Array.from({ length: m.c }, (_, c) => `<ChannelDescription DataType="0" Resolution="16" LUTName="Gray" BytesInc="${c * m.n * m.n * 2}"/>`).join('')}</Channels><Dimensions><DimensionDescription DimID="1" NumberOfElements="${m.n}" Length="0.01" Unit="m" BytesInc="2"/><DimensionDescription DimID="2" NumberOfElements="${m.n}" Length="0.01" Unit="m" BytesInc="${m.n * 2}"/></Dimensions></ImageDescription></Image></Data><Memory Size="${m.n * m.n * 2 * m.c}" MemoryBlockID="M${k + 1}"/></Element>`).join('')}</Children></Element></LMSDataContainerHeader>`;
  const head = (id, n) => { const b = Buffer.alloc(22); b.writeInt32LE(0x70, 0); b.writeInt32LE(id.length * 2 + 14, 4); b[8] = 0x2A; b.writeBigInt64LE(BigInt(n), 9); b[17] = 0x2A; b.writeInt32LE(id.length, 18); return Buffer.concat([b, s16(id)]); }, hd = Buffer.alloc(13); hd.writeInt32LE(0x70, 0); hd.writeInt32LE(xml.length * 2 + 5, 4); hd[8] = 0x2A; hd.writeInt32LE(xml.length, 9);
  const fd = fs.openSync(file, 'w'), put = b => { for (let i = 0; i < b.length;) i += fs.writeSync(fd, b, i); }; put(hd); put(s16(xml)); put(head('M0', 0));
  images.forEach((m, k) => { put(head('M' + (k + 1), m.n * m.n * 2 * m.c)); if (m.data) for (let c = 0; c < m.c; c++) for (let y = 0; y < m.n; y += 16) { const a = new Uint16Array(m.n); for (let x = 0; x < m.n; x++) a[x] = val(x, y); put(Buffer.concat(Array(Math.min(16, m.n - y)).fill(Buffer.from(a.buffer)))); } }); fs.closeSync(fd);
}
(async () => {
  let app; try {
    fs.copyFileSync(R + '/examples/nuclei.tif', dir + '/start.tif'); lif(dir + '/big.lif', [{ name: 'merged', n: N, c: 1, data: true }]); lif(dir + '/toobig.lif', [{ name: 'merged', n: 38700, c: 4 }]); lif(dir + '/two.lif', [{ name: 'small', n: 300, c: 1, data: true }, { name: 'merged', n: 38700, c: 4 }]); lif(dir + '/two2.lif', [{ name: 'small', n: 300, c: 1, data: true }, { name: 'small 2', n: 200, c: 1, data: true }]);
    app = await E.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [R]), '--no-sandbox', '--user-data-dir=' + dir + '/u', dir + '/start.tif'] }); const p = await app.firstWindow(), errs = []; p.setDefaultTimeout(180000); p.on('pageerror', e => errs.push(e.message)); await p.waitForFunction(() => typeof S !== 'undefined' && S.planes?.[0]);
    const open = (f, pos) => p.evaluate(async ([f, pos]) => { $('#toast').textContent = ''; await openNode(new Node(dvn.basename(f), 'file', null, { path: f }), pos); return { name: S.openNode.name, n: S.h.nx, pos: S.h.pos, there: !!S.planes?.[0], toast: $('#toast').textContent }; }, [f, pos]);
    ok('the memory of the computer is known', await p.evaluate(() => dvn.memory > 1e9), await p.evaluate(() => fmtSize(dvn.memory)));
    ok('reading in parts gives the same bytes', await p.evaluate(async f => { const a = new Uint8Array(await nativeRead(f, 7, 90001)), b = new Uint8Array(await nativeRead(f, 7, 90001, 1000)); return a.length === 90001 && b.length === a.length && a.every((v, i) => v === b[i]); }, dir + '/start.tif'));
    ok('and stops at the end of a file that is too short', await p.evaluate(async f => { const n = (await dvn.stat(f)).size; return (await nativeRead(f, n - 2500, 9000, 1000)).byteLength === 2500; }, dir + '/start.tif'));
    const t = Date.now(); let r = await open(dir + '/big.lif'); ok(`a channel of ${N} x ${N} pixels (${(N * N * 2 / 2 ** 30).toFixed(2)} GB) opens`, r.name === 'big.lif' && r.there, ((Date.now() - t) / 1000).toFixed(1) + ' s ' + r.toast);
    const at = [[0, 0], [N - 1, 0], [7777, 11001], [100, N - 1], [N - 1, N - 1], [N >> 1, N - 3000]], got = await p.evaluate(([at, n]) => at.map(([x, y]) => S.planes[0][y * n + x]), [at, N]); ok('every part of it has the right values', at.every(([x, y], i) => got[i] === val(x, y)), got.join());
    ok('it is visible', await p.evaluate(() => { const d = window.devicePixelRatio || 1, v = S.view, g = [.2, .5, .8].map(u => ctx.getImageData(Math.round((v.ox + u * S.h.nx * v.scale) * d), Math.round((v.oy + u * S.h.ny * v.scale) * d), 1, 1).data[0]); return g[0] > 10 && g[1] > g[0] + 20 && g[2] > g[1] + 20; }));
    if (N === 24000) {
      r = await open(dir + '/start.tif'); r = await open(dir + '/toobig.lif'); ok('one that is too large says so, and the image before stays', r.name === 'start.tif' && r.there && /38700 x 38700 pixels, 2.79 GB per channel.*up to 2.00 GB.*Export a smaller copy/.test(r.toast), r.toast);
      r = await open(dir + '/two.lif'); ok('another image of the same file is shown instead', r.name === 'two.lif' && r.n === 300 && r.pos === 0 && r.there, r.toast);
      r = await p.evaluate(async () => { $('#toast').textContent = ''; await znSetPos(1); return { n: S.h.nx, sel: $('#posSel').value, toast: $('#toast').textContent }; }); ok('choosing the large one says why it cannot be shown', r.n === 300 && r.sel === '0' && /too large to show/.test(r.toast), JSON.stringify(r));
      r = await open(dir + '/two2.lif'); await p.evaluate(() => znSetPos(1)); ok('images of one file can still be changed', await p.evaluate(() => S.h.nx === 200 && S.h.pos === 1 && $('#posSel').value === '1'));
      ok('too much for the memory of the computer is named too', await p.evaluate(() => { const h = { nx: 20000, ny: 20000, nw: 4, px: { bytes: 2 } }; return /2.98 GB for all channels.*4.00 GB of memory/.test(tooLarge(h, 2 ** 32)) && !tooLarge(h, 2 ** 33) && !tooLarge(h, Infinity); }));
    }
    ok('no page errors', !errs.length, errs.join('; '));
  } catch (e) { bad++; console.log('FAIL ' + e.stack.slice(0, 600)); } finally { await app?.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(bad ? bad + ' failed' : 'all ok'); process.exitCode = bad ? 1 : 0;
})();
