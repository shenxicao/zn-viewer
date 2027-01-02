/* ================= TIFF / PNG / JPEG readers ================= */
const DV_EXT = /\.(dv|r3d)$/i, TIFF_EXT = /\.(tif|tiff|btf|tf8)$/i, RASTER_EXT = /\.(png|jpe?g|bmp|gif|webp)$/i, VIDEO_EXT = /\.(mp4|m4v|mov|avi)$/i;
const TEXT_EXT = /\.(log|txt|csv|md|xml|json|ini|cfg|ijm|py|m)$/i;
const cannotOpen = n => /\.(mkv|webm|wmv|mpe?g|flv|3gp)$/i.test(n) ? n + ' is a kind of video ZN Viewer cannot open. It opens MP4, MOV and AVI. ' + vidNote : n + ' is not an image ZN Viewer can open. If another program opens it, save it there as OME-TIFF or TIFF.';
const isImage = n => DV_EXT.test(n) || TIFF_EXT.test(n) || RASTER_EXT.test(n) || VIDEO_EXT.test(n) || /\.(czi|nd2|lif)$/i.test(n);
const fileType = n => /\.czi$/i.test(n) ? 'czi' : /\.nd2$/i.test(n) ? 'nd2' : /\.lif$/i.test(n) ? 'lif' : DV_EXT.test(n) ? 'dv' : TIFF_EXT.test(n) ? 'tiff' : RASTER_EXT.test(n) ? 'raster' : VIDEO_EXT.test(n) ? 'video' : TEXT_EXT.test(n) ? 'text' : 'other';

async function openImage(file) {
  const t = fileType(file.name);
  if (t === 'tiff') return tiffAxis(await seqOpen(await openTIFF(file)));
  if (t === 'raster') return tiffAxis(await seqOpen(await openRaster(file)));
  if (t === 'video') return openVideo(file);
  // sniff: a TIFF saved with an odd extension
  const m = new Uint8Array(await readBytes(file, 0, 10));
  if (t === 'czi' || znAscii(m, 0, 10) === 'ZISRAWFILE') return openCZI(file);
  if (t === 'lif') return openLIF(file);
  if (t === 'nd2' || (m[0] === 0xDA && m[1] === 0xCE && m[2] === 0xBE && m[3] === 0x0A)) return openND2(file);
  if ((m[0] === 0x49 && m[1] === 0x49 && m[2] === 42) || (m[0] === 0x4d && m[1] === 0x4d && m[3] === 42)) return openTIFF(file);
  const h = await openDV(file); h.kind = 'dv'; h.fmt = 'DeltaVision'; h.flipY = true; return h;
}

class BlockReader {
  constructor(file) { this.file = file; this.blocks = new Map(); this.B = 65536; }
  async block(b) {
    let v = this.blocks.get(b);
    if (!v) { v = new Uint8Array(await readBytes(this.file, b * this.B, this.B)); this.blocks.set(b, v); if (this.blocks.size > 512) this.blocks.delete(this.blocks.keys().next().value); }
    return v;
  }
  async bytes(off, len) {
    const B = this.B, b0 = Math.floor(off / B), b1 = Math.floor((off + len - 1) / B);
    if (len > 4 * B) return new Uint8Array(await readBytes(this.file, off, len));
    const out = new Uint8Array(len); let pos = 0;
    for (let b = b0; b <= b1; b++) {
      const blk = await this.block(b);
      const s = b === b0 ? off - b0 * B : 0, e = Math.min(blk.length, b === b1 ? off + len - b * B : B);
      if (e <= s) break;
      out.set(blk.subarray(s, e), pos); pos += e - s;
    }
    if (pos < len) throw new Error('The TIFF file is truncated.');
    return out;
  }
}
const TSZ = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4, 16: 8, 17: 8, 18: 8 };
function decodeVals(u8, o, type, count, le) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = new Array(count);
  for (let i = 0; i < count; i++) {
    switch (type) {
      case 3: out[i] = dv.getUint16(o + i * 2, le); break;
      case 8: out[i] = dv.getInt16(o + i * 2, le); break;
      case 4: case 13: out[i] = dv.getUint32(o + i * 4, le); break;
      case 9: out[i] = dv.getInt32(o + i * 4, le); break;
      case 5: out[i] = dv.getUint32(o + i * 8, le) / (dv.getUint32(o + i * 8 + 4, le) || 1); break;
      case 10: out[i] = dv.getInt32(o + i * 8, le) / (dv.getInt32(o + i * 8 + 4, le) || 1); break;
      case 11: out[i] = dv.getFloat32(o + i * 4, le); break;
      case 12: out[i] = dv.getFloat64(o + i * 8, le); break;
      case 16: case 18: out[i] = Number(dv.getBigUint64(o + i * 8, le)); break;
      case 17: out[i] = Number(dv.getBigInt64(o + i * 8, le)); break;
      default: out[i] = u8[o + i];
    }
  }
  return out;
}
async function readIFD(r, off, le, big) {
  const c = await r.bytes(off, big ? 8 : 2), cdv = new DataView(c.buffer);
  const n = big ? Number(cdv.getBigUint64(0, le)) : cdv.getUint16(0, le);
  if (n <= 0 || n > 4096) throw new Error('Damaged TIFF directory.');
  const es = big ? 20 : 12, inl = big ? 8 : 4;
  const u8 = await r.bytes(off + (big ? 8 : 2), n * es + inl), dv = new DataView(u8.buffer);
  const tags = new Map();
  for (let i = 0; i < n; i++) {
    const o = i * es, tag = dv.getUint16(o, le), type = dv.getUint16(o + 2, le);
    const count = big ? Number(dv.getBigUint64(o + 4, le)) : dv.getUint32(o + 4, le);
    const sz = (TSZ[type] || 1) * count, vo = o + (big ? 12 : 8), v = sz <= inl ? { type, count, raw: u8.slice(vo, vo + sz) } : { type, count, sz, ptr: big ? Number(dv.getBigUint64(vo, le)) : dv.getUint32(vo, le) };
    // Micro-Manager writes two descriptions into one image: OME first, then one for ImageJ. The first of two equal tags counts, the others are kept beside it.
    if (tags.has(tag)) (tags.get(tag).also ||= []).push(v); else tags.set(tag, v);
  }
  const next = big ? Number(dv.getBigUint64(n * es, le)) : dv.getUint32(n * es, le);
  return { tags, next };
}
async function tagRaw(r, t) { if (!t) return null; if (!t.raw) t.raw = await r.bytes(t.ptr, t.sz); return t.raw; }
async function tagVals(r, t, le) { if (!t) return null; if (!t.vals) t.vals = decodeVals(await tagRaw(r, t), 0, t.type, t.count, le); return t.vals; }
async function tagStr(r, t) { const b = await tagRaw(r, t); if (!b) return ''; return new TextDecoder('utf-8').decode(b).replace(/\0+$/, ''); }

/* --- decompression --- */
async function inflate(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
function unpackBits(src, expected) {
  const out = new Uint8Array(expected); let i = 0, o = 0;
  while (i < src.length && o < expected) {
    const n = (src[i++] << 24) >> 24;
    if (n >= 0) { const c = Math.min(n + 1, expected - o); out.set(src.subarray(i, i + c), o); o += n + 1; i += n + 1; }
    else if (n !== -128) { out.fill(src[i++], o, Math.min(expected, o + 1 - n)); o += 1 - n; }
  }
  return out;
}
function lzwDecode(src, expected) {
  const out = new Uint8Array(expected);
  const prefix = new Int32Array(4096), suffix = new Uint8Array(4096), first = new Uint8Array(4096), len = new Int32Array(4096);
  for (let i = 0; i < 256; i++) { prefix[i] = -1; suffix[i] = i; first[i] = i; len[i] = 1; }
  let next = 258, width = 9, bit = 0, old = -1, op = 0;
  const nbits = src.length * 8;
  const write = c => {
    const L = len[c]; let p = op + L - 1, k = c;
    while (k >= 0) { if (p < expected) out[p] = suffix[k]; p--; k = prefix[k]; }
    op += L;
  };
  const add = (p, ch) => { if (next < 4096) { prefix[next] = p; suffix[next] = ch; first[next] = first[p]; len[next] = len[p] + 1; next++; } };
  while (op < expected && bit + width <= nbits) {
    const b = bit >> 3, v = ((src[b] << 16) | ((src[b + 1] || 0) << 8) | (src[b + 2] || 0)) >>> 0;
    const code = (v >>> (24 - (bit & 7) - width)) & ((1 << width) - 1);
    bit += width;
    if (code === 257) break;
    if (code === 256) { next = 258; width = 9; old = -1; continue; }
    if (old === -1) { if (code > 255) break; write(code); old = code; continue; }
    if (code < next) { write(code); add(old, first[code]); }
    else if (code === next) { add(old, first[old]); write(code); }
    else break;
    old = code;
    if (next >= (1 << width) - 1 && width < 12) width++;
  }
  return out;
}

/* --- ImageJ metadata (tags 50838/50839) --- */
function utf16(u8, o, n, le) { const dv = new DataView(u8.buffer, u8.byteOffset); let s = ''; for (let j = 0; j + 1 < n; j += 2) s += String.fromCharCode(dv.getUint16(o + j, le)); return s; }
function parseIJMeta(u8, counts, le) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), res = {};
  if (!counts || !counts.length || u8.length < 4) return res;
  const nTypes = (counts[0] - 4) / 8; const types = [];
  for (let i = 0; i < nTypes; i++) types.push([dv.getUint32(4 + i * 8, le), dv.getUint32(8 + i * 8, le)]);
  let pos = counts[0], ci = 1;
  for (const [type, n] of types) for (let k = 0; k < n; k++) {
    const L = counts[ci++] || 0;
    if (pos + L > u8.length) return res;
    if (type === 0x6f766572 || type === 0x726f6920) (res.rois = res.rois || []).push(u8.slice(pos, pos + L)); // regions kept in the file: overlay, selection
    else if (type === 0x696e666f) res.info = utf16(u8, pos, L, le);
    else if (type === 0x72616e67) { res.ranges = []; for (let j = 0; j + 8 <= L; j += 8) res.ranges.push(dv.getFloat64(pos + j, le)); }
    else if (type === 0x6c757473) (res.luts = res.luts || []).push(u8.slice(pos, pos + L));
    pos += L;
  }
  return res;
}
function nearestColor(r, g, b) {
  let best = 'Gray', bd = 1e9;
  for (const [k, v] of Object.entries(COLORS)) { const d = (v[0] * 255 - r) ** 2 + (v[1] * 255 - g) ** 2 + (v[2] * 255 - b) ** 2; if (d < bd) { bd = d; best = k; } }
  return best;
}
const UNIT_UM = u => { u = (u || '').toLowerCase().replace(/\\u00b5/g, 'µ'); if (/^(micron|microns|um|µm|µm|μm)$/.test(u)) return 1; return { pm: 1e-6, 'å': 1e-4, angstrom: 1e-4, angstroms: 1e-4, nm: 1e-3, nanometer: 1e-3, micrometer: 1, mm: 1e3, millimeter: 1e3, cm: 1e4, centimeter: 1e4, dm: 1e5, m: 1e6, meter: 1e6, inch: 25400, in: 25400 }[u] || 0; }; // 0: not a length, such as pixel

class MemReader { // a whole small file in memory, with the same interface as BlockReader
  constructor(buf) { this.u = new Uint8Array(buf); }
  async bytes(off, len) { if (off + len > this.u.length) throw new Error('The TIFF file is truncated.'); return this.u.slice(off, off + len); }
}
async function tiffHead(r) {
  const hd = await r.bytes(0, 16), v = new DataView(hd.buffer), bo = String.fromCharCode(hd[0], hd[1]);
  if (bo !== 'II' && bo !== 'MM') throw new Error('Not a TIFF file.');
  const le = bo === 'II', magic = v.getUint16(2, le), big = magic === 43;
  if (magic !== 42 && !big) throw new Error('Not a TIFF file.');
  return { r, le, big, next: big ? Number(v.getBigUint64(8, le)) : v.getUint32(4, le), list: [] };
}
function tiffPage(f, i) { return f.walk = (f.walk || Promise.resolve()).catch(() => { }).then(() => tiffWalk(f, i)); } // one walk through a file at a time
async function tiffWalk(f, i) { // tags of image i of an open TIFF; reduced-resolution copies are passed over
  let guard = 0;
  while (f.list.length <= i && f.next && guard++ < 200000) {
    const at = f.next, d = await readIFD(f.r, at, f.le, f.big), st = d.tags.get(254); f.next = d.next; d.tags.at = at;
    if (st && f.list.length && (await tagVals(f.r, st, f.le))[0] & 1) continue;
    f.list.push(d.tags);
  }
  return f.list[i] || null;
}
const TIFF_COMP = { 1: 'none', 5: 'LZW', 8: 'Deflate', 32946: 'Deflate', 32773: 'PackBits', 50000: 'Zstd' };
async function tiffLayout(f, T) { // how the pixels of one image are stored
  const g1 = async (tag, d) => { const v = await tagVals(f.r, T.get(tag), f.le); return v ? v[0] : d; };
  const L = { W: await g1(256, 0), H: await g1(257, 0), bits: await g1(258, 1), comp: await g1(259, 1), photo: await g1(262, 1), spp: await g1(277, 1), planar: await g1(284, 1), pred: await g1(317, 1), sf: await g1(339, 1), tw: await g1(322, 0), th: await g1(323, 0) };
  if (!L.W || !L.H) throw new Error('TIFF has no image size.');
  if (!TIFF_COMP[L.comp]) throw new Error('Unsupported TIFF compression (' + (L.comp === 7 || L.comp === 6 ? 'JPEG' : L.comp) + ').');
  const { bits, sf } = L; L.conv = null;
  if (bits === 8) L.px = PIXEL[0];
  else if (bits === 16 && sf !== 3) L.px = sf === 2 ? PIXEL[1] : PIXEL[6];
  else if (bits === 32) { L.px = PIXEL[2]; L.conv = sf === 3 ? null : sf === 2 ? Int32Array : Uint32Array; }
  else if (bits === 64 && sf === 3) { L.px = PIXEL[2]; L.conv = Float64Array; }
  else throw new Error('Unsupported TIFF: ' + bits + '-bit ' + (sf === 3 ? 'floating-point ' : '') + 'samples.');
  if (L.pred === 3 && sf !== 3) throw new Error('This TIFF predictor does not fit its pixel type.');
  if (L.photo > 3) throw new Error('Unsupported TIFF color model (' + L.photo + ').');
  L.bps = bits / 8; L.rgb = L.spp >= 3 && L.photo === 2; L.nsamp = L.rgb ? 3 : L.spp;
  return L;
}
async function tiffPixels(f, T, L) { // one image -> its samples as separate planes
  const { W, H, spp, planar, comp, pred, bps, px, conv } = L, le = f.le, raw = conv || px.arr, sp = planar === 2 ? 1 : spp, nPl = planar === 2 ? spp : 1;
  const tile = L.tw > 0 && T.has(324), offs = await tagVals(f.r, T.get(tile ? 324 : 273), le); let cnts = await tagVals(f.r, T.get(tile ? 325 : 279), le);
  if (!offs) throw new Error('TIFF has no image data.');
  const bw = tile ? L.tw : W, bh = tile ? L.th : Math.min(H, (await tagVals(f.r, T.get(278), le) || [H])[0] || H), nx = Math.ceil(W / bw), ny = Math.ceil(H / bh);
  if (!cnts) { if (comp !== 1) throw new Error('This TIFF does not say how long its compressed parts are.'); cnts = offs.map((_, i) => Math.min(bh, H - (i % ny) * bh) * W * sp * bps); }
  const typed = u8 => {
    const n = Math.floor(u8.length / bps); if (bps === 1) return u8;
    if (!le) { for (let i = 0; i + bps <= u8.length; i += bps) for (let a = i, b = i + bps - 1; a < b; a++, b--) { const t = u8[a]; u8[a] = u8[b]; u8[b] = t; } }
    return u8.byteOffset % bps ? new raw(u8.slice().buffer, 0, n) : new raw(u8.buffer, u8.byteOffset, n);
  };
  const block = async (i, rows) => { // decoded samples of one strip or tile
    const need = rows * bw * sp * bps, src = await f.r.bytes(offs[i], comp === 1 ? Math.min(cnts[i], need) : cnts[i]);
    let u = comp === 1 ? src : comp === 5 ? lzwDecode(src, need) : comp === 32773 ? unpackBits(src, need) : comp === 50000 ? zstd(src) : await inflate(src);
    if (u.length < need) { const p = new Uint8Array(need); p.set(u); u = p; } else if (u.length > need) u = u.subarray(0, need);
    const rn = bw * sp;
    if (pred === 3) { // floating-point predictor: byte differences, most significant bytes first
      const rb = rn * bps, o = new Uint8Array(need);
      for (let y = 0; y < rows; y++) { const r = u.subarray(y * rb, (y + 1) * rb); for (let x = sp; x < rb; x++) r[x] += r[x - sp]; for (let x = 0; x < rn; x++) for (let b = 0; b < bps; b++) o[y * rb + x * bps + b] = r[(bps - 1 - b) * rn + x]; }
      return new raw(o.buffer);
    }
    const a = typed(u); if (pred === 2) for (let y = 0; y < rows; y++) { const o = y * rn; for (let x = sp; x < rn; x++) a[o + x] += a[o + x - sp]; }
    return a;
  };
  const n = W * H, out = Array.from({ length: L.nsamp }, () => null), simple = !tile && sp === 1;
  if (simple && comp === 1 && pred === 1) { // plain strips: neighbors are read together
    for (let s = 0; s < L.nsamp; s++) {
      const k0 = s * ny, k1 = Math.min(offs.length, k0 + ny), buf = new Uint8Array(n * bps); let i = k0, pos = 0;
      while (i < k1) { let j = i; while (j + 1 < k1 && offs[j + 1] === offs[j] + cnts[j]) j++; const len = Math.min(offs[j] - offs[i] + cnts[j], buf.length - pos); buf.set(await f.r.bytes(offs[i], len), pos); pos += len; i = j + 1; }
      const a = typed(buf); out[s] = conv ? Float32Array.from(a) : a;
    }
    return out;
  }
  for (let s = 0; s < L.nsamp; s++) out[s] = new px.arr(n);
  for (let q = 0; q < nPl; q++) { if (planar === 2 && q >= L.nsamp) break;
    for (let by = 0; by < ny; by++) for (let bx = 0; bx < nx; bx++) {
      const i = q * nx * ny + by * nx + bx; if (i >= offs.length) continue; const rows = tile ? bh : Math.min(bh, H - by * bh); if (tile && !cnts[i]) continue; // an empty tile
      const a = await block(i, rows), x0 = bx * bw, y0 = by * bh, w = Math.min(bw, W - x0), hh = Math.min(rows, H - y0);
      for (let s = 0; s < (planar === 2 ? 1 : L.nsamp); s++) { const d = out[planar === 2 ? q : s]; for (let y = 0; y < hh; y++) { const di = (y0 + y) * W + x0, si = y * bw * sp + s; if (sp === 1) d.set(a.subarray(si, si + w), di); else for (let x = 0; x < w; x++) d[di + x] = a[si + x * sp]; } }
    } }
  return out;
}
const SEC_PER = u => ({ s: 1, sec: 1, secs: 1, second: 1, seconds: 1, ms: 1e-3, msec: 1e-3, millisecond: 1e-3, milliseconds: 1e-3, 'µs': 1e-6, 'μs': 1e-6, us: 1e-6, usec: 1e-6, ns: 1e-9, min: 60, mins: 60, minute: 60, minutes: 60, h: 3600, hr: 3600, hour: 3600, hours: 3600, d: 86400, day: 86400, days: 86400 }[(u || 's').trim().toLowerCase()] || 0);
function omeRead(xml, name) { // sizes, scales, channels, times and the place of every plane, from the OME-XML text. One text can describe several images (positions): the one kept in the file `name` counts, otherwise the first
  const doc = new DOMParser().parseFromString(xml, 'application/xml'), all = (el, n) => [...el.getElementsByTagNameNS('*', n)], pixs = all(doc, 'Pixels'), own = pixs.find(p => all(p, 'UUID').some(u => (u.getAttribute('FileName') || '').split(/[\\/]/).pop() === name)), pix = own || pixs[0];
  if (!pix) { const b = all(doc, 'BinaryOnly')[0]; return b && b.getAttribute('MetadataFile') ? { elsewhere: b.getAttribute('MetadataFile') } : null; }
  const a = k => pix.getAttribute(k), o = { nc: +a('SizeC') || 1, nz: +a('SizeZ') || 1, nt: +a('SizeT') || 1, order: ['C', 'Z', 'T'], dx: 0, dy: 0, dz: 0, fint: 0, images: pixs.length, own: !!own };
  const ord = (a('DimensionOrder') || '').toUpperCase().replace(/[XY]/g, ''); if (ord.length === 3) o.order = ord.split('');
  for (const [k, d] of [['X', 'dx'], ['Y', 'dy'], ['Z', 'dz']]) { const v = +a('PhysicalSize' + k); if (v > 0) o[d] = v * UNIT_UM(a('PhysicalSize' + k + 'Unit') || 'µm'); }
  if (+a('TimeIncrement') > 0) o.fint = +a('TimeIncrement') * SEC_PER(a('TimeIncrementUnit'));
  o.ch = all(pix, 'Channel').map(c => { const n = c.getAttribute('Color'), v = (+n) >>> 0; return { w: Math.round(+c.getAttribute('EmissionWavelength') || 0), name: c.getAttribute('Name') || '', spp: +c.getAttribute('SamplesPerPixel') || 1, color: n == null || n === '' || n === '-1' ? null : exactColor(v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255) }; });
  const times = new Float64Array(o.nt).fill(NaN);
  for (const p of all(pix, 'Plane')) { if (+p.getAttribute('TheC') || +p.getAttribute('TheZ')) continue; const t = +p.getAttribute('TheT'), d = p.getAttribute('DeltaT'); if (d != null && d !== '' && t < o.nt) times[t] = +d * SEC_PER(p.getAttribute('DeltaTUnit')); }
  if (times.every(Number.isFinite)) o.times = times;
  o.blocks = all(pix, 'TiffData').map(d => { const g = k => d.getAttribute(k), u = all(d, 'UUID')[0]; return { c: +g('FirstC') || 0, z: +g('FirstZ') || 0, t: +g('FirstT') || 0, ifd: +g('IFD') || 0, n: g('PlaneCount') != null ? +g('PlaneCount') : g('IFD') != null ? 1 : 0, file: u && u.getAttribute('FileName') ? u.getAttribute('FileName').split(/[\\/]/).pop() : '' }; });
  return o;
}
function omePlan(o, nc) { // plane number (in the file's dimension order) -> file name and image number; null when the file simply holds all planes in order
  const size = { C: nc, Z: o.nz, T: o.nt }, st = {}; st[o.order[0]] = 1; st[o.order[1]] = size[o.order[0]]; st[o.order[2]] = size[o.order[0]] * size[o.order[1]];
  const N = nc * o.nz * o.nt, plan = new Array(N); let plain = true;
  for (const b of o.blocks) { const p0 = b.c * st.C + b.z * st.Z + b.t * st.T, n = b.n || N - p0; for (let k = 0; k < n && p0 + k < N; k++) { plan[p0 + k] = { file: b.file, ifd: b.ifd + k }; if (b.ifd + k !== p0 + k) plain = false; } }
  const files = new Set(plan.filter(Boolean).map(p => p.file)); return !o.blocks.length || files.size < 2 && plain ? null : { plan, files };
}
async function mmRead(main, file) { // Micro-Manager keeps its own list of planes in every file of a set, so a file can be read without the one that holds the OME description
  const { r, le } = main, hd = await r.bytes(0, 40), v = new DataView(hd.buffer, hd.byteOffset), u = k => v.getUint32(k, le); if (main.big || u(8) !== 54773648 || u(32) !== 2355492) return null;
  const at = u(12), h2 = await r.bytes(at, 8), v2 = new DataView(h2.buffer, h2.byteOffset), n = v2.getUint32(4, le); if (v2.getUint32(0, le) !== 3453623 || !n || at + 8 + 20 * n > file.size) return null;
  const b = await r.bytes(at + 8, 20 * n), q = new DataView(b.buffer, b.byteOffset); let l = Array.from({ length: n }, (_, i) => [0, 4, 8, 12, 16].map(k => q.getUint32(20 * i + k, le))); l = l.filter(e => e[3] === l[0][3]); // channel, section, time, position, place in the file
  await tiffPage(main, Infinity); const t0 = l.reduce((m, e) => Math.min(m, e[2]), Infinity); for (const e of l) e[2] -= t0; /* a later part of a long recording */ const page = new Map(main.list.map((t, i) => [t.at, i])); if (l.some(e => !page.has(e[4]))) return null;
  const top = k => l.reduce((m, e) => Math.max(m, e[k]), 0) + 1, o = { nc: top(0), nz: top(1), nt: top(2), plan: [] }; if (o.nc * o.nz * o.nt > 4 * n + 1000) return null;
  for (const [c, z, t, , p] of l) o.plan[(t * o.nz + z) * o.nc + c] = { file: '', ifd: page.get(p) };
  let s = {}; try { s = JSON.parse(new TextDecoder().decode(await r.bytes(40, u(36))).replace(/\0+$/, '')); } catch { /* sizes are known without it */ }
  o.dz = Math.abs(+s['z-step_um']) || 0; o.fint = (+s.Interval_ms || 0) / 1000; o.names = Array.isArray(s.ChNames) && s.ChNames.length === o.nc ? s.ChNames.map(String) : null;
  const ms = []; for (let t = 0; t < o.nt; t++) { const p = o.plan[t * o.nz * o.nc]; let m; try { m = JSON.parse((await tagStr(r, main.list[p.ifd].get(51123))).replace(/\0+$/, '')); } catch { break; } ms.push(parseFloat(m['ElapsedTime-ms']) / 1000); }
  o.times = ms.length === o.nt && ms.every(Number.isFinite) ? Float64Array.from(ms) : null; return o;
}
async function tiffFolder(file) { // the other files beside this one: name -> { size, mtime }, and how to open them
  if (!file.native) return null; const dir = dvn.dirname(file.path), list = await dvn.readDir(dir).catch(() => []), m = new Map(list.filter(e => !e.dir).map(e => [e.name, e]));
  return { has: n => m.has(n), names: () => [...m.keys()], open: n => makeNativeFile(dvn.join(dir, n), m.get(n)), text: async n => new TextDecoder().decode(await makeNativeFile(dvn.join(dir, n), m.get(n)).slice(0, 2e8).arrayBuffer()).replace(/^\uFEFF/, '') };
}

const tiffAsTime = h => (store.get('tiffTime', []) || []).includes(h.file.path || h.file.name);
function tiffAxis(h) { // many programs save a movie as a plain stack of pages; the user can say that the pages are time points (or sections)
  if (/^(OME|Bruker)/.test(h.fmt) && !h.seq) return h; // these files say what their pages are
  h.axis = h.nz > 1 && h.nt === 1 ? 't' : h.nt > 1 && h.nz === 1 ? 'z' : ''; if (!h.axis || !tiffAsTime(h)) return h;
  const sec = h.sec; [h.nz, h.nt] = [h.nt, h.nz]; h.sec = (w, z, t) => sec(w, t, z); h.extFloat = () => NaN; h.swapped = true; h.axis = h.axis === 't' ? 'z' : 't'; return h;
}
function tiffSetAxis() { // the other reading of the open file, remembered for it
  const h = S.h, n = S.openNode; if (!h?.axis || !n || PC.busy || RI.busy) return; const k = h.file.path || h.file.name, l = (store.get('tiffTime', []) || []).filter(x => x !== k); if (!h.swapped) l.push(k); store.set('tiffTime', l.slice(-500)); openNode(n);
}
async function openTIFF(file) {
  const main = await tiffHead(new BlockReader(file)), { r, le } = main, T = await tiffPage(main, 0), L = await tiffLayout(main, T), { W, H, rgb, nsamp, comp } = L; let { px } = L;
  const g1 = async (tag, d) => { const v = await tagVals(r, T.get(tag), le); return v ? v[0] : d; };
  let desc = await tagStr(r, T.get(270)); for (const t of T.get(270)?.also || []) { const d = await tagStr(r, t); if (/<OME[\s>:]/.test(d) && !/<OME[\s>:]/.test(desc)) desc = d; } // the OME description says where every image is
  let signed = false, fmt = 'TIFF', nc = 1, nz = 1, nt = 1, order = ['C', 'Z', 'T'], nImages = 0, plan = null, folder = null, times = null, missing = 0, ijRois = null;
  let waves = null, colors = null, labels = null, ranges = null, dx = 0, dy = 0, dz = 0, info = '', unitIJ = null, fint = 0;
  if (desc.startsWith('ImageJ=')) {
    fmt = 'ImageJ TIFF';
    const kv = {}; desc.split('\n').forEach(l => { const m = l.match(/^(\w+)=(.*)$/); if (m) kv[m[1]] = m[2].trim(); });
    nc = +kv.channels || 1; nz = +kv.slices || 1; nt = +kv.frames || 1; nImages = +kv.images || nc * nz * nt;
    if (nsamp > 1) nc = Math.max(1, Math.round(nc / nsamp));
    if (nc * nz * nt !== nImages) { nz = nImages; nc = 1; nt = 1; }
    if (nc > 1 || nt > 1) fmt = 'ImageJ hyperstack'; else if (nz > 1) fmt = 'ImageJ stack';
    unitIJ = kv.unit || null; if (kv.spacing) dz = (Math.abs(+kv.spacing) || 0) * (kv.zunit || unitIJ ? UNIT_UM(kv.zunit || unitIJ) : 1); if (+kv.finterval > 0) fint = +kv.finterval * (SEC_PER(kv.tunit) || 1);
    signed = px === PIXEL[6] && !rgb && kv.cf === '0' && +kv.c0 === -32768 && +kv.c1 === 1; // ImageJ keeps signed 16-bit values as value + 32768 and says so with this calibration
    if (nc === 1 && isFinite(+kv.min) && isFinite(+kv.max) && kv.max !== undefined) ranges = [[+kv.min, +kv.max]];
    const bc = await tagVals(r, T.get(50838), le), md = await tagRaw(r, T.get(50839));
    if (bc && md) {
      const meta = parseIJMeta(md, bc, le);
      if (meta.info) info = meta.info; ijRois = meta.rois || null;
      if (meta.ranges && meta.ranges.length >= 2 * nc && nc > 1) { ranges = []; for (let i = 0; i < nc; i++) ranges.push([meta.ranges[2 * i], meta.ranges[2 * i + 1]]); }
      if (meta.luts && meta.luts.length === nc) colors = meta.luts.map(l => l.length >= 768 ? exactColor(l[255], l[511], l[767]) || 'Gray' : 'Gray');
    }
    // wavelengths recorded by Bio-Formats when a DV file was imported into Fiji
    const wl = []; for (const m of info.matchAll(/Wavelength (\d+) \(in nm\)\s*=\s*(-?[\d.]+)/g)) wl[+m[1] - 1] = Math.round(+m[2]);
    if (wl.length === nc && wl.every(v => v != null)) waves = wl;
  } else if (/<OME[\s>:]/.test(desc)) {
    fmt = 'OME-TIFF'; info = desc; let o = null;
    try {
      o = omeRead(desc, file.name);
      if (o && o.elsewhere) { // the description is kept in another file of the set
        folder = await tiffFolder(file); const n = o.elsewhere.split(/[\\/]/).pop(); o = null;
        if (folder && folder.has(n)) { let x; if (/\.(ome|xml)$/i.test(n)) x = await folder.text(n); else { const f = await tiffHead(new BlockReader(folder.open(n))); x = await tagStr(f.r, (await tiffPage(f, 0)).get(270)); } o = omeRead(x, file.name); if (o && o.elsewhere) o = null; if (o && !o.own && (o.images > 1 || await mmRead(main, file).catch(() => null))) o = null; /* the text does not say which image is this file's: the file's own list counts */ if (o) info = x; }
      }
    } catch (e) { console.warn(e); o = null; }
    if (o) {
      nc = Math.max(1, Math.round(o.nc / nsamp)); nz = o.nz; nt = o.nt; order = o.order; ({ dx, dy, dz, fint } = o); times = o.times || null; nImages = nc * nz * nt;
      const chs = o.ch.length === nc * nsamp ? o.ch : o.ch.length === nc && nsamp === 1 ? o.ch : null;
      if (chs) { waves = chs.map(c => c.w); labels = chs.map(c => c.name || null); if (chs.every(c => c.color)) colors = chs.map(c => c.color); }
      const pl = omePlan(o, nc);
      if (pl && pl.files.size > 1) { // one data set spread over several files
        folder = folder || await tiffFolder(file); missing = folder ? [...pl.files].filter(n => n && !folder.has(n)).length : pl.files.size;
        if (folder && missing < pl.files.size - 1) plan = pl.plan;
        else { nc = nz = nt = 1; nImages = 0; times = null; waves = labels = colors = null; missing = 0; } // only this file is here: show it by itself
      } else if (pl) plan = pl.plan;
    }
  }
  if (fmt === 'OME-TIFF' && !plan && !nImages) { const m = await mmRead(main, file).catch(e => { console.warn(e); return null; }); if (m) { ({ nc, nz, nt, plan, dz, fint, times } = m); order = ['C', 'Z', 'T']; nImages = nc * nz * nt; labels = m.names; folder = null; } }
  // pixel size from the resolution tags
  const xr = await g1(282, 0), yr = await g1(283, 0), ru = await g1(296, 2);
  if (!dx && xr > 0) { const f = unitIJ ? UNIT_UM(unitIJ) : (ru === 3 ? 1e4 : 0); if (f) { dx = f / xr; dy = yr > 0 ? f / yr : dx; } }
  if (!dy) dy = dx;

  if (signed) { px = L.px = PIXEL[1]; ranges = ranges && ranges.map(q => q.map(v => v - 32768)); }
  const h = {
    file, kind: 'tiff', ijRois, fmt, le, nx: W, ny: H, px, nsamp, rgb, comp, nw: nc * nsamp, nz, nt, dx, dy, dz, fint, info, flipY: false, truncated: missing > 0, fileColors: !!colors, // false: the colors below are only the usual order
   
    planeBytes: W * H * px.bytes, mm: [], waves: [], labels: [], names: [], colors: [], ranges: null, compName: TIFF_COMP[comp],
  };
  h.mode = px === PIXEL[1] ? 1 : px === PIXEL[2] ? 2 : px === PIXEL[0] ? 0 : 6;
  // fast path: uncompressed ImageJ stacks are stored contiguously
  const o0 = await tagVals(r, T.get(273), le), c0 = await tagVals(r, T.get(279), le);
  const contiguous = comp === 1 && nsamp === 1 && !L.conv && !L.tw && o0 && c0 && o0.every((o, i, a) => i === 0 || o === a[i - 1] + c0[i - 1]);
  // and the second image, when the file lists it, has to follow the first without a gap; ImageJ lists only the first one in files above 4 GB
  const second = fmt.startsWith('ImageJ') && contiguous && nImages > 1 ? await tiffPage(main, 1).catch(() => null) : null, o1 = second && await tagVals(r, second.get(273), le);
  if (fmt.startsWith('ImageJ') && contiguous && (!second || o1?.[0] === o0[0] + h.planeBytes) && o0[0] + h.planeBytes * Math.max(1, nImages) <= file.size) h.dataOffset = o0[0];
  else if (!plan || !folder) {
    await tiffPage(main, (nImages || Infinity) - 1); const n = main.list.length;
    if (!nImages) { h.nz = nz = n; } else if (!plan && n < nImages) h.truncated = true;
  }
  // plane order
  const size = { C: nc, Z: nz, T: nt }, stride = {};
  stride[order[0]] = 1; stride[order[1]] = size[order[0]]; stride[order[2]] = size[order[0]] * size[order[1]];
  h.sec = (w, z, t) => (Math.floor(w / nsamp) * stride.C + z * stride.Z + t * stride.T) * nsamp + w % nsamp;
  h.extFloat = (sec, k) => k === 1 && times ? times[Math.floor(sec / nsamp / stride.T) % nt] : NaN;
  // reading: several planes at a time, which matters when every plane is a file of its own
  const parts = new Map();
  const part = async name => {
    let p = parts.get(name); if (p) return p;
    p = (async () => { const f = folder.open(name); return tiffHead(f.size < 4 * h.planeBytes * nsamp + 2e6 ? new MemReader(await readBytes(f, 0, f.size)) : new BlockReader(f)); })();
    parts.set(name, p); if (parts.size > 24) parts.delete(parts.keys().next().value); p.catch(() => parts.delete(name)); return p;
  };
  const image = async i => {
    const pl = plan ? plan[i] : { file: '', ifd: i }, blank = () => { h.truncated = true; return Array.from({ length: nsamp }, () => new px.arr(W * H)); };
    if (!pl || pl.file && folder && !folder.has(pl.file)) return blank();
    const f = pl.file && folder ? await part(pl.file) : main, t = await tiffPage(f, pl.ifd);
    if (!t) { if (plan) return blank(); throw new Error('The TIFF file has fewer images than its metadata says.'); }
    if (f === main) return tiffPixels(f, t, L);
    const l = await tiffLayout(f, t); if (l.W !== W || l.H !== H || l.px !== px || l.nsamp !== nsamp) throw new Error(pl.file + ' does not have the size or pixel type of the rest of the set.');
    return tiffPixels(f, t, l);
  };
  if (!h.dataOffset) h.read = async idxs => {
    const out = new Array(idxs.length), todo = [...new Set(idxs.map(i => Math.floor(i / nsamp)))]; let k = 0;
    await Promise.all(Array.from({ length: Math.min(8, todo.length) }, async () => { while (k < todo.length) { const q = todo[k++], pl = await image(q); idxs.forEach((v, j) => { if (Math.floor(v / nsamp) === q) out[j] = pl[v % nsamp]; }); } }));
    return out;
  };
  if (signed) { // back to the values that were recorded
    const at = h.dataOffset, back = a => { const o = new Int16Array(a.length); for (let i = 0; i < o.length; i++) o[i] = a[i] - 32768; return o; }, one = h.read;
    const plane = async i => { const u = await r.bytes(at + i * h.planeBytes, h.planeBytes), v = new DataView(u.buffer, u.byteOffset), a = new Uint16Array(W * H); for (let k = 0; k < a.length; k++) a[k] = v.getUint16(2 * k, le); return a; };
    h.dataOffset = undefined; h.read = async idxs => { const l = at ? [] : await one(idxs); if (at) for (const i of idxs) l.push(await plane(i)); return l.map(a => back(new Uint16Array(a.buffer, a.byteOffset, a.length))); };
  }
  // channel metadata
  const seq = ['Red', 'Green', 'Blue', 'Gray', 'Cyan', 'Magenta', 'Yellow'];
  for (let i = 0; i < h.nw; i++) {
    const nm = labels && labels[i] || '', w = waves && waves[i] || 0; h.waves[i] = rgb ? 0 : w; h.names[i] = nm;
    h.labels[i] = rgb && nc === 1 ? 'RGB'[i] : nm ? znShort(nm, i, w) : w ? waveLabel(w) : h.nw > 1 ? 'C' + (i + 1) : 'Gray';
    h.colors[i] = rgb ? seq[i % 3] : colors ? colors[i % colors.length] : w ? null : dyeColor(nm) || (h.nw === 1 ? 'Gray' : seq[i % 7]);
    h.mm[i] = L.bits === 8 ? [0, 255] : [NaN, NaN];
  }
  if (fmt.startsWith('ImageJ') && nsamp === 1) znImageRead(h, info, desc); else h.recordId = znRecordId(desc); // names, times and processing steps of an image made here
  h.ranges = ranges;
  if (plan && folder && file.native) h.setFiles = [...new Set(plan.filter(p => p && p.file).map(p => p.file))].filter(n => folder.has(n) && n !== file.name).map(n => dvn.join(dvn.dirname(file.path), n));
  if (plan && folder) { h.set = plan.filter(p => p && p.file).length; if (/_Cycle\d+_/.test(file.name)) await prairieRead(h, folder, plan, stride, t => { times = t; }).catch(e => console.warn(e)); }
  return h;
}
async function prairieRead(h, folder, plan, stride, setTimes) { // Bruker / Prairie View: frame times (.xml) and the voltage recording (.csv) saved beside the images
  const pre = plan.find(p => p && p.file).file.match(/^(.*)_Cycle\d+_/); if (!pre || !folder.has(pre[1] + '.xml')) return;
  const xml = await folder.text(pre[1] + '.xml'), doc = new DOMParser().parseFromString(xml, 'application/xml'), at = new Map(), start = new Map();
  for (const f of doc.getElementsByTagName('Frame')) { const rel = +f.getAttribute('relativeTime'), abs = +f.getAttribute('absoluteTime'), cy = f.parentNode.getAttribute('cycle') || '1'; if (!start.has(cy)) start.set(cy, abs - rel); for (const i of f.getElementsByTagName('File')) at.set(i.getAttribute('filename'), abs); }
  const t = Float64Array.from({ length: h.nt }, (_, k) => { const p = plan[k * stride.T]; return p ? at.get(p.file) ?? NaN : NaN; });
  if (!t.every((v, i) => Number.isFinite(v) && (i === 0 || v > t[i - 1]))) return; setTimes(t);
  const sig = new Map(), end = i => i + 1 < h.nt ? t[i + 1] : t[i] + (h.nt > 1 ? t[i] - t[i - 1] : 1);
  for (const name of folder.names().filter(n => n.startsWith(pre[1] + '_Cycle') && /_VoltageRecording_\d+\.csv$/i.test(n)).sort()) {
    const cy = String(+name.match(/_Cycle(\d+)_/)[1]), t0 = start.get(cy); if (t0 == null) continue;
    const lines = (await folder.text(name)).split(/\r?\n/).filter(Boolean), head = lines[0].split(',').map(s => s.trim()), rows = lines.slice(1).map(l => l.split(',').map(Number));
    for (let c = 1; c < head.length; c++) {
      const vals = rows.map(r => r[c]).filter(Number.isFinite).sort((a, b) => a - b), rest = vals[vals.length >> 1]; if (!vals.length) continue;
      let g = sig.get(head[c]); if (!g) sig.set(head[c], g = { id: head[c], name: head[c], unit: 'V', v: new Float64Array(h.nt).fill(NaN), lo: Infinity, hi: -Infinity, stim: true });
      let k = 0; for (const r of rows) { const s = t0 + r[0] / 1000; while (k < h.nt && s >= end(k)) k++; if (k >= h.nt) break; if (s < t[k] || !Number.isFinite(r[c])) continue; if (!(Math.abs(g.v[k] - rest) >= Math.abs(r[c] - rest))) g.v[k] = r[c]; } // the value farthest from rest, so that a pulse shorter than a frame is kept
    }
  }
  h.signals = []; for (const g of sig.values()) { for (const v of g.v) { if (v < g.lo) g.lo = v; if (v > g.hi) g.hi = v; } if (g.hi - g.lo > 0.5) h.signals.push(g); } // smaller changes are noise of an unused input
  h.signalAt = (g, i) => i < g.v.length ? g.v[i] : NaN; h.fmt = 'Bruker OME-TIFF series';
}

async function openRaster(file) {
  const bmp = await createImageBitmap(file.native ? new Blob([await file.slice(0, file.size).arrayBuffer()]) : file);
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data, n = c.width * c.height;
  const R = new Uint8Array(n), G = new Uint8Array(n), B = new Uint8Array(n); let gray = true;
  for (let i = 0, j = 0; i < n; i++, j += 4) { R[i] = d[j]; G[i] = d[j + 1]; B[i] = d[j + 2]; if (gray && (d[j] !== d[j + 1] || d[j + 1] !== d[j + 2])) gray = false; }
  const planes = gray ? [R] : [R, G, B];
  return {
    file, kind: 'raster', fmt: file.name.split('.').pop().toUpperCase(), nx: c.width, ny: c.height, nz: 1, nt: 1, nw: planes.length,
    px: PIXEL[0], mode: 0, le: true, flipY: false, dx: 0, dy: 0, dz: 0, truncated: false, rgb: !gray, planeBytes: n,
    waves: planes.map(() => 0), labels: gray ? ['Gray'] : ['R', 'G', 'B'], colors: gray ? ['Gray'] : ['Red', 'Green', 'Blue'],
    mm: planes.map(() => [0, 255]), ranges: planes.map(() => [0, 255]), extFloat: () => NaN,
    sec: w => w, read: async idxs => idxs.map(i => planes[i]),
  };
}


