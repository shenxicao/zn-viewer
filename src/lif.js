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
  const series = [], skipped = [];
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
    for (let m = 0; m < M.n; m++) series.push({ ...base, name: name + (M.n > 1 ? ' tile ' + (m + 1) : ''), at: m * M.inc, tile: m, tiles: M.n });
  };
  (function walk(el, path) { for (const e of kids(el, 'Element').concat(kids(kid(el, 'Children'), 'Element'))) { const n = (e.getAttribute('Name') || '').trim(), full = path && el !== doc.documentElement ? path + '/' + n : n; one(e, full); walk(e, el === doc.documentElement ? '' : full); } })(doc.documentElement, '');
  if (!series.length) throw new Error('No image that ZN Viewer can read in this LIF file' + (skipped.length ? ': ' + skipped.join(', ') : '') + '.');

  const h = { file, kind: 'lif', fmt: 'Leica LIF', le: true, np: series.length, pos: 0, posWord: 'Series', posNames: series.map(s => s.name), flipY: false, compName: 'none', ranges: null, ownDims: true };
  h.setPos = p => {
    const s = series[p], nw = s.ch.length, px = PIXEL[s.key], nz = s.Z.n, nt = s.T.n; h.pos = p; delete h._times;
    Object.assign(h, { px, mode: s.key, nw, nz, nt, nx: s.X.n, ny: s.Y.n, dx: s.dx, dy: s.dy || s.dx, dz: s.dz, fint: s.fint, objective: s.obj, planeBytes: s.X.n * s.Y.n * px.bytes, waves: [], labels: [], names: [], colors: [], mm: [], extra: [], truncated: s.blk.start + s.blk.size > file.size });
    const auto = ['Green', 'Red', 'Blue', 'Gray', 'Cyan', 'Magenta', 'Yellow'];
    s.ch.forEach((c, i) => { h.waves[i] = 0; h.names[i] = s.names[i]; h.labels[i] = s.names[i] ? znShort(s.names[i], i, 0) : 'C' + (i + 1); h.colors[i] = Object.keys(COLORS).find(k => k.toLowerCase() === c.lut.toLowerCase()) || (nw === 1 ? 'Gray' : auto[i % 7]); h.mm[i] = s.key === 0 ? [0, 255] : [NaN, NaN]; h.extra[i] = c.bits + ' bit'; });
    const per = nz * nt, k = s.st.length >= per * nw ? nw : s.st.length >= per ? 1 : 0, sec = s.st.map(v => (v[0] - s.st[0][0]) * 429.4967296 + (v[1] - s.st[0][1]) / 1e7);
    h.extFloat = (q, f) => { if (f !== 1 || !k || nt < 2 || s.tiles > 1) return NaN; const t = Math.floor(q / (nz * nw)); return sec[t * nz * k]; };
    let when = ''; if (s.st.length) { const d = new Date(s.st[0][0] * 429496.7296 + s.st[0][1] / 1e4 - 11644473600000); if (d.getFullYear() > 1990 && d.getFullYear() < 2100) when = d.toLocaleString(); } h.acquired = when;
    h.info = [...s.notes, s.obj ? 'Objective: ' + s.obj : '', when ? 'Acquired: ' + when : '', 'Series in this file: ' + series.map((q, i) => (i + 1) + ' ' + q.name + ' (' + [q.X.n + ' x ' + q.Y.n, q.Z.n > 1 ? q.Z.n + ' Z' : '', q.T.n > 1 ? q.T.n + ' T' : '', q.ch.length > 1 ? q.ch.length + ' ch' : ''].filter(Boolean).join(', ') + ')').join('; '), skipped.length ? 'Not shown: ' + skipped.join(', ') : ''].filter(Boolean).join('\n');
  };
  h.sec = (w, z, t) => (t * h.nz + z) * h.nw + w;
  h.read = async idxs => {
    const s = series[h.pos], { nw, nz, nx, ny, px } = h, out = [];
    for (const q of idxs) {
      const w = q % nw, z = Math.floor(q / nw) % nz, t = Math.floor(q / nw / nz), c = s.ch[w], bps = c.float ? 4 : c.bits > 8 ? 2 : 1, xi = s.X.inc || bps, yi = s.Y.inc || nx * xi, from = s.at + c.inc + z * s.Z.inc + t * s.T.inc, len = (ny - 1) * yi + (nx - 1) * xi + bps;
      const room = Math.max(0, Math.min(len, s.blk.size - from)), raw = room ? await rd(s.blk.start + from, room) : new Uint8Array(0); if (raw.length < len) h.truncated = true;
      if (xi === bps && yi === nx * bps && bps === px.bytes && raw.length === len) { out.push(new px.arr(raw.buffer, 0, nx * ny)); continue; }
      const a = new px.arr(nx * ny), v = new DataView(raw.buffer, 0, raw.length), get = bps === 1 ? o => v.getUint8(o) : bps === 2 ? o => v.getUint16(o, true) : o => v.getFloat32(o, true);
      for (let y = 0; y < ny; y++) for (let x = 0, o = y * yi; x < nx && o + bps <= raw.length; x++, o += xi) a[y * nx + x] = get(o);
      out.push(a);
    }
    return out;
  };
  const main = series.findIndex(s => s.Z.n > 1 || s.T.n > 1); h.setPos(Math.max(0, main)); // previews usually come first: start with the first stack or time-lapse
  return h;
}
