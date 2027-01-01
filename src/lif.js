/* ================= Leica (.lif) reader ================= */
// A .lif file holds any number of images ("series"), each with its own size, channels, sections and time points. They are listed as positions; choosing
// another one opens the file again at that series. Layout: an XML header (UTF-16), then one block of uncompressed samples per series.
async function openLIF(file) {
  const rd = async (o, n) => new Uint8Array(await readBytes(file, o, n)), bad = m => new Error('This LIF file is damaged or incomplete (' + m + ').');
  const u16 = b => new TextDecoder('utf-16le').decode(b);
  const hd = await rd(0, 13), hv = new DataView(hd.buffer); if (hd.length < 13 || hv.getInt32(0, true) !== 0x70 || hd[8] !== 0x2A) throw new Error('Not a Leica LIF file.');
  const nx0 = hv.getInt32(9, true), xb = await rd(13, nx0 * 2); if (xb.length < nx0 * 2) throw bad('its description is cut short');
  const doc = new DOMParser().parseFromString(u16(xb).replace(/&#x?0*(?:[0-8bBcCeEfF]|1[0-9a-fA-F]);/g, ''), 'application/xml'); if (doc.getElementsByTagName('parsererror').length) throw bad('its description cannot be read');
  const v2 = +doc.documentElement.getAttribute('Version') >= 2, blocks = new Map(), HL = v2 ? 22 : 18;
  for (let p = 13 + nx0 * 2; p + HL <= file.size;) { // the memory blocks
    const b = await rd(p, HL + 512), v = new DataView(b.buffer); if (v.getInt32(0, true) !== 0x70 || b[8] !== 0x2A) break;
    const size = v2 ? znI64(v, 9) : v.getInt32(9, true), n = v.getInt32(HL - 4, true), start = p + HL + n * 2; if (b[HL - 5] !== 0x2A || n < 0 || size < 0) break;
    blocks.set(u16(n * 2 <= 512 ? b.subarray(HL, HL + n * 2) : await rd(p + HL, n * 2)), { start, size }); p = start + size;
  }
  const kids = (el, name) => el ? [...el.children].filter(c => c.tagName === name) : [], kid = (el, name) => kids(el, name)[0] || null, num = (el, a) => +el.getAttribute(a) || 0;
  const series = [], mosaics = [], skipped = [];
  const one = (el, name) => {
    const im = kid(kid(el, 'Data'), 'Image'), ds = kid(im, 'ImageDescription'); if (!ds) return; const mem = kid(el, 'Memory'), blk = mem && blocks.get(mem.getAttribute('MemoryBlockID'));
    const ch = kids(kid(ds, 'Channels'), 'ChannelDescription').map(c => ({ inc: num(c, 'BytesInc'), bits: num(c, 'Resolution'), float: num(c, 'DataType') === 1, lut: c.getAttribute('LUTName') || '' }));
    const dims = kids(kid(ds, 'Dimensions'), 'DimensionDescription').map(d => ({ id: num(d, 'DimID'), n: Math.max(1, num(d, 'NumberOfElements')), inc: num(d, 'BytesInc'), len: Math.abs(num(d, 'Length')), unit: d.getAttribute('Unit') || '' }));
    if (!ch.length || !dims.length) return; if (!blk || !blk.size) { skipped.push(name + ' (no image data)'); return; }
    const take = f => { const i = dims.findIndex(f); return i < 0 ? null : dims.splice(i, 1)[0]; }, none = { n: 1, inc: 0, len: 0, unit: '' };
    const X = take(d => d.id === 1); dims.sort((a, b) => a.inc - b.inc); const Y = take(d => d.id === 2) || take(d => d.id === 3 || d.id === 4) || none; if (!X) { skipped.push(name + ' (not an image)'); return; } // xz and xt scans: the second scanned direction is shown vertically
    const M = take(d => d.id === 10) || none; let Z = take(d => d.id === 3), T = take(d => d.id === 4); const notes = [];
    if (Y.id === 3 || Y.id === 4) notes.push('Scanned as x' + (Y.id === 3 ? 'z' : 't') + ': the vertical direction of the picture is ' + (Y.id === 3 ? 'depth.' : 'time.'));
    for (const d of dims.filter(d => d.n > 1)) { const nm = { 2: 'y', 5: 'wavelength', 6: 'rotation' }[d.id] || 'dimension ' + d.id; if (!Z) { Z = d; notes.push('The Z slider steps through ' + nm + '.'); } else if (!T) { T = d; notes.push('The T slider steps through ' + nm + '.'); } else notes.push('Only the first step of ' + nm + ' is shown.'); }
    Z = Z || none; T = T || none; const bytes = c => c.float ? 4 : c.bits > 8 ? 2 : 1; if (ch.some(c => c.float ? c.bits !== 32 : c.bits > 16)) { skipped.push(name + ' (samples of ' + ch[0].bits + ' bits)'); return; }
    const um = d => d.n > 1 && /^m$/i.test(d.unit) ? d.len / (d.n - 1) * 1e6 : 0, key = ch.some(c => c.float) ? 2 : ch.some(c => c.bits > 8) ? 6 : 0;
    const ts = kid(im, 'TimeStampList'), st = []; // Windows time (100 ns); kept relative to the first one, because the full number does not fit
    if (ts) { if (ts.children.length) for (const s of ts.children) st.push([num(s, 'HighInteger'), num(s, 'LowInteger')]); else for (const s of ts.textContent.trim().split(/\s+/)) if (/^[0-9a-f]{9,16}$/i.test(s)) st.push([parseInt(s.slice(0, -8), 16), parseInt(s.slice(-8), 16)]); }
    let obj = '', soft = ''; for (const r of im.getElementsByTagName('FilterSettingRecord')) if (r.getAttribute('Attribute') === 'Objective') { obj = r.getAttribute('Variant') || ''; break; } if (!obj) for (const a of im.getElementsByTagName('ATLConfocalSettingDefinition')) { obj = a.getAttribute('ObjectiveName') || ''; if (obj) break; }
    const dye = []; for (const c of im.getElementsByTagName('MultiBand')) dye.push(c.getAttribute('DyeName') || '');
    const labels = ch.map((c, i) => dye.length === ch.length && dye[i] ? dye[i] : ''), base = { ch, X, Y, Z, T, blk, key, notes, st, obj: obj.replace(/\s+/g, ' ').trim(), names: labels, dx: um(X), dy: Y.id === 4 ? 0 : um(Y), dz: um(Z), fint: T.id === 4 && T.n > 1 && /^s$/i.test(T.unit) ? T.len / (T.n - 1) : 0 };
    const info = kids(im, 'Attachment').find(a => a.getAttribute('Name') === 'TileScanInfo'), flag = a => info.getAttribute(a) === '1', where = info ? kids(info, 'Tile').map(t => [num(t, 'PosX'), num(t, 'PosY')]) : [];
    if (M.n > 1 && where.length === M.n && base.dx > 0 && Y.id === 2) mosaics.push({ ...base, name, at: 0, tile: 0, tiles: M.n, step: M.inc, where, flags: [flag('SwapXY'), flag('FlipX'), flag('FlipY')] });
    for (let m = 0; m < M.n; m++) series.push({ ...base, name: name + (M.n > 1 ? ' tile ' + (m + 1) : ''), at: m * M.inc, tile: m, tiles: M.n });
  };
  (function walk(el, path) { for (const e of kids(el, 'Element').concat(kids(kid(el, 'Children'), 'Element'))) { const n = (e.getAttribute('Name') || '').trim(), full = path && el !== doc.documentElement ? path + '/' + n : n; one(e, full); walk(e, el === doc.documentElement ? '' : full); } })(doc.documentElement, '');
  if (!series.length) throw new Error('No image that ZN Viewer can read in this LIF file' + (skipped.length ? ': ' + skipped.join(', ') : '') + '.');

  const plane = async (s, w, z, t, m = 0) => { // one section of one tile
    const nx = s.X.n, ny = s.Y.n, px = PIXEL[s.key], c = s.ch[w], bps = c.float ? 4 : c.bits > 8 ? 2 : 1, xi = s.X.inc || bps, yi = s.Y.inc || nx * xi, from = s.at + m * (s.step || 0) + c.inc + z * s.Z.inc + t * s.T.inc, len = (ny - 1) * yi + (nx - 1) * xi + bps;
    const room = Math.max(0, Math.min(len, s.blk.size - from)), raw = room ? await rd(s.blk.start + from, room) : new Uint8Array(0); if (raw.length < len) h.truncated = true;
    if (xi === bps && yi === nx * bps && bps === px.bytes && raw.length === len) return new px.arr(raw.buffer, 0, nx * ny);
    const a = new px.arr(nx * ny), v = new DataView(raw.buffer, 0, raw.length), get = bps === 1 ? o => v.getUint8(o) : bps === 2 ? o => v.getUint16(o, true) : o => v.getFloat32(o, true);
    for (let y = 0; y < ny; y++) for (let x = 0, o = y * yi; x < nx && o + bps <= raw.length; x++, o += xi) a[y * nx + x] = get(o);
    return a;
  };
  /* Tiles that LAS X did not merge are put together from the stage positions stored in the file, without blending. Two things are not in the file and are
     found from the overlap of the tiles, by the correlation (Pearson) of the part that two neighbors share, in the middle section and in the channel
     with the most structure:
     1. Which way the stage runs in the picture. Of the eight possible ways, the one in which the overlaps agree best is taken (up to six pairs side by
        side and six above each other); without a clear winner, the flips stored in the file are used.
     2. Where every tile really lies. A stage misses its position by some micrometers, often by the same amount in a whole row. Every pair of neighbors
        may move against each other by up to 15 % of a tile until the shared part agrees best. The positions that fit all pairs best together are taken
        (least squares, as in Preibisch, Saalfeld and Tomancak 2009, Bioinformatics 25:1463); pairs that contradict the others are left out. */
  const lay = (s, [swap, fx, fy]) => { const p = s.where.map(([a, b]) => [(fx ? -1 : 1) * (swap ? b : a) * 1e6 / s.dx, (fy ? -1 : 1) * (swap ? a : b) * 1e6 / (s.dy || s.dx)]), x = Math.min(...p.map(q => q[0])), y = Math.min(...p.map(q => q[1])); return p.map(q => [Math.round(q[0] - x), Math.round(q[1] - y)]); };
  const pairsOf = (s, at) => { // neighbors: [i, j, dx, dy, above each other?]
    const nx = s.X.n, ny = s.Y.n, side = [], over = []; for (let i = 0; i < at.length; i++) for (let j = 0; j < at.length; j++) { const dx = at[j][0] - at[i][0], dy = at[j][1] - at[i][1], w = nx - Math.abs(dx), h = ny - Math.abs(dy); if (w <= 3 || h <= 3 || w * h < 200 || w * h > .6 * nx * ny) continue; if (h > ny * .6 && dx > 0) side.push([i, j, dx, dy, 0]); else if (w > nx * .6 && dy > 0) over.push([i, j, dx, dy, 1]); }
    return [side, over];
  };
  const corr = (a, b, nx, ny, dx, dy) => { // b lies at dx, dy on a. Less than 4 % of a tile in common says nothing
    const x0 = Math.max(0, dx), y0 = Math.max(0, dy), x1 = Math.min(nx, nx + dx), y1 = Math.min(ny, ny + dy); let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0; if (x1 - x0 < 3 || y1 - y0 < 3 || (x1 - x0) * (y1 - y0) < .04 * nx * ny) return 0;
    const q = Math.max(1, Math.floor(Math.sqrt((x1 - x0) * (y1 - y0) / 20000))); for (let y = y0; y < y1; y += q) for (let x = x0; x < x1; x += q) { const u = a[y * nx + x], v = b[(y - dy) * nx + x - dx]; n++; sa += u; sb += v; aa += u * u; bb += v * v; ab += u * v; }
    const d = Math.sqrt((aa - sa * sa / n) * (bb - sb * sb / n)); return d > 0 ? (ab - sa * sb / n) / d : 0;
  };
  const best = (a, b, nx, ny, dx, dy, r) => { let o = [0, dx, dy]; for (let y = dy - r; y <= dy + r; y++) for (let x = dx - r; x <= dx + r; x++) { const c = corr(a, b, nx, ny, x, y); if (c > o[0]) o = [c, x, y]; } if (Math.max(Math.abs(o[1] - dx), Math.abs(o[2] - dy)) === r && r > 1) o[0] = 0; return o; }; // a best place at the limit of the search is none
  const settle = (at, links) => { // positions from the shifts of the pairs, [i, j, dx, dy, weight]; a weak pull to the stage positions (`at`) holds tiles without a link
    const n = at.length, near = Array.from({ length: n }, () => []); for (const [i, j, dx, dy, w] of links) { near[j].push([i, dx, dy, w]); near[i].push([j, -dx, -dy, w]); }
    const p = at.map(q => [...q]); for (let k = 0; k < 4000; k++) { let most = 0; for (let j = 0; j < n; j++) if (near[j].length) { let x = 0, y = 0, t = 0; for (const [i, dx, dy, w] of near[j]) { x += w * (p[i][0] + dx); y += w * (p[i][1] + dy); t += w; } x /= t; y /= t; most = Math.max(most, Math.abs(x - p[j][0]), Math.abs(y - p[j][1])); p[j][0] += 1.6 * (x - p[j][0]); p[j][1] += 1.6 * (y - p[j][1]); } if (most < .002) break; }
    return p;
  };
  let spent = 0; // bytes read to look at the overlaps, for all tile scans of the file
  const fitTiles = async s => {
    const nx = s.X.n, ny = s.Y.n, z = s.Z.n >> 1, f = Math.max(1, Math.round(Math.min(nx, ny) / 128)), sx = Math.floor(nx / f), sy = Math.floor(ny / f), kept = new Map(), small = new Map(), reach = Math.ceil(.15 * Math.max(nx, ny) / f); let ch = 0;
    const get = async (m, w = ch) => { const k = m + ' ' + w; let a = kept.get(k); if (!a) { if (kept.size > 47) kept.delete(kept.keys().next().value); a = await plane(s, w, z, 0, m); kept.set(k, a); } return a; };
    const less = async (m, w = ch) => { const k = m + ' ' + w; if (!small.has(k)) { const a = await get(m, w), o = new Float32Array(sx * sy); for (let y = 0; y < sy * f; y++) for (let x = 0; x < sx * f; x++) o[(y / f | 0) * sx + (x / f | 0)] += a[y * nx + x]; small.set(k, o); } return small.get(k); }; // sums of f x f pixels: less noise, faster
    const rough = async ([i, j, dx, dy]) => best(await less(i), await less(j), sx, sy, Math.round(dx / f), Math.round(dy / f), reach), some = l => l.length > 6 ? [0, 1, 2, 3, 4, 5].map(k => l[Math.floor((k + .5) * l.length / 6)]) : l;
    if (s.ch.length > 1) { let top = -1; for (let w = 0; w < s.ch.length; w++) { let v = 0; for (const m of new Set([0, s.tiles >> 1, s.tiles - 1])) { const a = await less(m, w); let n = 0, u = 0; for (const q of a) { n += q; u += q * q; } if (n > 0) v += u / n - n / a.length; } if (v > top) { top = v; ch = w; } } }
    const all = []; for (let k = 0; k < 8; k++) { const way = [!!(k & 1), !!(k & 2), !!(k & 4)], P = pairsOf(s, lay(s, way)).flatMap(some); let c = 0; for (const q of P) c += (await rough(q))[0]; all.push({ way, c: P.length ? c / P.length : 0 }); }
    all.sort((a, b) => b.c - a.c); const sure = all[0].c > .2 && all[1].c < .85 * all[0].c, way = sure ? all[0].way : s.flags, bytes = s.tiles * nx * ny * PIXEL[s.key].bytes; s.pos = lay(s, way); let moved = -1;
    if (sure && spent + bytes < 1e9) {
      spent += bytes; const pairs = pairsOf(s, s.pos).flat(), links = []; for (const q of pairs) { const r = await rough(q); if (r[0] < .3) continue; const t = best(await get(q[0]), await get(q[1]), nx, ny, r[1] * f, r[2] * f, f + 1); if (t[0] > .3) links.push([q[0], q[1], t[1], t[2], t[0] ** 2]); else links.push([q[0], q[1], r[1] * f, r[2] * f, .1 * r[0] ** 2]); }
      if (links.length) {
        const weak = pairs.map(([i, j, dx, dy]) => [i, j, dx, dy, .001]); let p;
        for (let cut = Math.ceil(links.length / 3); ; cut--) { p = settle(s.pos, [...links, ...weak]); let far = 3, k = -1; links.forEach(([i, j, dx, dy], n) => { const e = Math.hypot(p[j][0] - p[i][0] - dx, p[j][1] - p[i][1] - dy); if (e > far) { far = e; k = n; } }); if (k < 0 || cut <= 0) break; links.splice(k, 1); } // the pair that fits least goes, and all is settled again
        const x = Math.min(...p.map(q => q[0])), y = Math.min(...p.map(q => q[1])), to = p.map(q => [Math.round(q[0] - x), Math.round(q[1] - y)]); moved = 0; for (const [i, j, dx, dy] of pairs) moved = Math.max(moved, Math.hypot(to[j][0] - to[i][0] - dx, to[j][1] - to[i][1] - dy)); s.pos = to;
      }
    }
    s.W = Math.max(...s.pos.map(q => q[0])) + nx; s.H = Math.max(...s.pos.map(q => q[1])) + ny;
    s.notes = [...s.notes, `Put together from ${s.tiles} tiles without blending, at the stage positions stored in the file. ` + (sure ? `The direction of the stage was found from the overlap of the tiles (correlation ${all[0].c.toFixed(2)}). ` + (moved >= 0 && moved < 1 ? 'The overlaps agree with the positions.' : moved >= 0 ? `The positions were then corrected so that the overlaps agree: neighbors moved against each other by up to ${Math.round(moved)} pixels.` : 'The positions were not corrected, so small steps can remain between tiles.') : 'The tiles overlap too little to check the direction of the stage; the one stored in the file is used.') + ' The single tiles are in the list as well.'];
  };

  const h = { file, kind: 'lif', fmt: 'Leica LIF', le: true, np: 0, pos: 0, posWord: 'Series', posNames: [], flipY: false, compName: 'none', ranges: null, ownDims: true };
  for (const s of mosaics) { // after the series, so that regions saved for a series keep their place
    await fitTiles(s); if (s.W * s.H > 1.5e9 || s.W * s.H > 40 * s.tiles * s.X.n * s.Y.n) { skipped.push(s.name + ' as one picture (' + s.W + ' x ' + s.H + ' pixels)'); continue; }
    s.name += ' (all ' + s.tiles + ' tiles)'; s.first = series.findIndex(q => q.blk === s.blk); series.push(s);
  }
  const sizeOf = q => [(q.W || q.X.n) + ' x ' + (q.H || q.Y.n), q.Z.n > 1 ? q.Z.n + ' Z' : '', q.T.n > 1 ? q.T.n + ' T' : '', q.ch.length > 1 ? q.ch.length + ' ch' : ''].filter(Boolean).join(', ');
  h.np = series.length; h.posNames = series.map(s => s.name); h.posSize = series.map(sizeOf); h.posMissing = skipped;
  h.setPos = p => {
    const s = series[p], nw = s.ch.length, px = PIXEL[s.key], nz = s.Z.n, nt = s.T.n; h.pos = p; delete h._times;
    Object.assign(h, { px, mode: s.key, nw, nz, nt, nx: s.W || s.X.n, ny: s.H || s.Y.n, dx: s.dx, dy: s.dy || s.dx, dz: s.dz, fint: s.fint, objective: s.obj, planeBytes: (s.W || s.X.n) * (s.H || s.Y.n) * px.bytes, waves: [], labels: [], names: [], colors: [], mm: [], extra: [], truncated: s.blk.start + s.blk.size > file.size });
    const auto = ['Green', 'Red', 'Blue', 'Gray', 'Cyan', 'Magenta', 'Yellow'];
    s.ch.forEach((c, i) => { h.waves[i] = 0; h.names[i] = s.names[i]; h.labels[i] = s.names[i] ? znShort(s.names[i], i, 0) : 'C' + (i + 1); h.colors[i] = Object.keys(COLORS).find(k => k.toLowerCase() === c.lut.toLowerCase()) || (nw === 1 ? 'Gray' : auto[i % 7]); h.mm[i] = s.key === 0 ? [0, 255] : [NaN, NaN]; h.extra[i] = c.bits + ' bit'; });
    const per = nz * nt, k = s.st.length >= per * nw ? nw : s.st.length >= per ? 1 : 0, sec = s.st.map(v => (v[0] - s.st[0][0]) * 429.4967296 + (v[1] - s.st[0][1]) / 1e7);
    h.extFloat = (q, f) => { if (f !== 1 || !k || nt < 2 || s.tiles > 1) return NaN; const t = Math.floor(q / (nz * nw)); return sec[t * nz * k]; };
    let when = ''; if (s.st.length) { const d = new Date(s.st[0][0] * 429496.7296 + s.st[0][1] / 1e4 - 11644473600000); if (d.getFullYear() > 1990 && d.getFullYear() < 2100) when = d.toLocaleString(); } h.acquired = when;
    h.info = [...s.notes, s.obj ? 'Objective: ' + s.obj : '', when ? 'Acquired: ' + when : '', 'Series in this file: ' + series.map((q, i) => (i + 1) + ' ' + q.name + ' (' + sizeOf(q) + ')').join('; '), skipped.length ? 'Not shown: ' + skipped.join(', ') : ''].filter(Boolean).join('\n');
  };
  h.sec = (w, z, t) => (t * h.nz + z) * h.nw + w;
  h.read = async idxs => {
    const s = series[h.pos], { nw, nz, nx, ny, px } = h, out = [];
    for (const q of idxs) {
      const w = q % nw, z = Math.floor(q / nw) % nz, t = Math.floor(q / nw / nz); if (!s.pos) { out.push(await plane(s, w, z, t)); continue; }
      const a = new px.arr(nx * ny), tx = s.X.n; for (let m = 0; m < s.tiles; m++) { const b = await plane(s, w, z, t, m), [x, y] = s.pos[m]; for (let k = 0; k < s.Y.n; k++) a.set(b.subarray(k * tx, (k + 1) * tx), (y + k) * nx + x); }
      out.push(a);
    }
    return out;
  };
  let main = Math.max(0, series.findIndex(s => s.tiles > 1 || s.Z.n > 1 || s.T.n > 1)); const whole = series.findIndex(s => s.W && s.first === main); if (whole >= 0) main = whole; h.setPos(main); // previews usually come first: start with the first stack or time-lapse
  return h;
}
