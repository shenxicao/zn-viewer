/* ================= ordinary video files: MP4, MOV and AVI ================= */
// The frames are found from the tables in the file and decoded by the browser engine (WebCodecs), or read directly when an AVI is not
// compressed. Frame n is always the same picture: frames are numbered in the order in which they are shown, never by a time or a rate.
// "gray" is the brightness stored in the video (luma) on the scale 0 to 255; red, green and blue are calculated from it and the color planes.
const vidTag = (d, o) => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3));
const vidNote = 'Convert it to MP4 (H.264) with another program, such as the free HandBrake or Shutter Encoder, and open that file.';
async function vidBytes(file, a, n) { const b = await readBytes(file, a, n); if (b.byteLength < n) throw Error('The video file is not complete.'); return new DataView(b); }

/* ---------- MP4 and MOV ---------- */
function mpKids(d, a, b) { // the boxes between two places -> [{ type, a, b }], a and b: its content
  const out = []; let o = a;
  while (o + 8 <= b) {
    let n = d.getUint32(o), h = 8; const type = vidTag(d, o + 4);
    if (n === 1) { if (o + 16 > b) break; n = Number(d.getBigUint64(o + 8)); h = 16; } else if (n === 0) n = b - o;
    if (n < h || o + n > b) break;
    out.push({ type, a: o + h, b: o + n }); o += n;
  }
  return out;
}
const mpGet = (d, box, ...path) => { for (const p of path) { box = box && mpKids(d, box.a, box.b).find(k => k.type === p); } return box; };
const hex2 = v => v.toString(16).padStart(2, '0').toUpperCase();
function mpCodec(d, e) { // sample description -> what the decoder needs
  const type = vidTag(d, e.a - 4), kids = mpKids(d, e.a + 78, e.b), get = t => kids.find(k => k.type === t), u = (k, i) => d.getUint8(k.a + i), raw = k => new Uint8Array(d.buffer, d.byteOffset + k.a, k.b - k.a).slice();
  let k;
  if ((k = get('avcC'))) return { name: 'H.264', codec: 'avc1.' + hex2(u(k, 1)) + hex2(u(k, 2)) + hex2(u(k, 3)), description: raw(k), nal: (u(k, 4) & 3) + 1 };
  if ((k = get('hvcC'))) {
    let rev = 0; const compat = d.getUint32(k.a + 2); for (let i = 0; i < 32; i++) if (compat & (1 << i)) rev |= 1 << (31 - i);
    const c = []; for (let i = 0; i < 6; i++) c.push(u(k, 6 + i)); while (c.length && !c[c.length - 1]) c.pop();
    const p = u(k, 1);
    return { name: 'HEVC (H.265)', codec: ['hvc1', ['', 'A', 'B', 'C'][p >> 6] + (p & 31), (rev >>> 0).toString(16).toUpperCase(), (p & 32 ? 'H' : 'L') + u(k, 12), ...c.map(v => v.toString(16).toUpperCase())].join('.'), description: raw(k) };
  }
  const two = v => String(v).padStart(2, '0');
  if ((k = get('vpcC'))) return { name: 'VP9', codec: ['vp09', two(u(k, 4)), two(u(k, 5)), two(u(k, 6) >> 4)].join('.') };
  if ((k = get('av1C'))) { const a = u(k, 1), b = u(k, 2); return { name: 'AV1', codec: `av01.${a >> 5}.${two(a & 31)}${b & 128 ? 'H' : 'M'}.${b & 64 ? b & 32 ? 12 : 10 : '08'}` }; }
  if (/^(jpeg|mjpa)$/.test(type)) return { name: 'Motion JPEG', jpeg: true };
  throw Error(`This video is compressed as "${{ mp4v: 'MPEG-4 Part 2', apch: 'ProRes', apcn: 'ProRes', apcs: 'ProRes', apco: 'ProRes', ap4h: 'ProRes' }[type] || type.trim()}", which cannot be opened. ` + vidNote);
}
async function mpOpen(file) {
  let o = 0, d = null;
  while (o + 8 <= file.size) {
    const h = new DataView(await readBytes(file, o, 16)); let n = h.getUint32(0), k = 8; const type = vidTag(h, 4);
    if (n === 1) { n = Number(h.getBigUint64(8)); k = 16; } else if (n === 0) n = file.size - o;
    if (n < k) break;
    if (type === 'moov') { if (n > 4e8) throw Error('The table of frames in this video is too large.'); d = await vidBytes(file, o + k, n - k); break; }
    if (type === 'moof') throw Error('This video was written in pieces (fragmented MP4), which cannot be opened. ' + vidNote);
    o += n;
  }
  if (!d) throw Error('The video file has no table of frames. The recording was probably interrupted.');
  const all = { a: 0, b: d.byteLength }, long = b => d.getUint8(b.a) === 1, u32 = (b, i) => d.getUint32(b.a + i), movie = mpGet(d, all, 'mvhd'), scale = u32(movie, long(movie) ? 20 : 12);
  if (mpGet(d, all, 'mvex') && !mpKids(d, 0, d.byteLength).some(t => t.type === 'trak' && u32(mpGet(d, t, 'mdia', 'minf', 'stbl', 'stts') || all, 4))) throw Error('This video was written in pieces (fragmented MP4), which cannot be opened. ' + vidNote);
  const tracks = mpKids(d, 0, d.byteLength).filter(t => t.type === 'trak' && (h => h && vidTag(d, h.a + 8) === 'vide')(mpGet(d, t, 'mdia', 'hdlr')));
  if (!tracks.length) throw Error('This file holds no video, only sound or other data.');
  const on = t => u32(mpGet(d, t, 'tkhd'), 0) & 1, tr = tracks.find(on) || tracks[0], th = mpGet(d, tr, 'tkhd'), mh = mpGet(d, tr, 'mdia', 'mdhd'), ts = u32(mh, long(mh) ? 20 : 12), st = mpGet(d, tr, 'mdia', 'minf', 'stbl'), box = n => mpGet(d, st, n);
  const m = th.a + (long(th) ? 52 : 40), turn = { '1,0,0,1': 0, '0,1,-1,0': 90, '-1,0,0,-1': 180, '0,-1,1,0': 270 }[[0, 4, 12, 16].map(i => Math.sign(d.getInt32(m + i))).join()]; // as the camera was held
  const sd = box('stsd'), codec = mpCodec(d, mpKids(d, sd.a + 8, sd.b)[0]); if (u32(sd, 4) > 1) throw Error('This video changes its format in the middle, which cannot be opened. ' + vidNote);
  // size, place, time and key frame of every sample, in the order in which they are stored
  const sz = box('stsz'), one = u32(sz, 4), n = u32(sz, 8), size = new Uint32Array(n), at = new Float64Array(n), cts = new Float64Array(n), key = new Uint8Array(n);
  for (let i = 0; i < n; i++) size[i] = one || u32(sz, 12 + 4 * i);
  { const co = box('co64') || box('stco'), wide = co.type === 'co64', nc = u32(co, 4), sc = box('stsc'), ns = u32(sc, 4); let i = 0;
    for (let s = 0; s < ns; s++) { const from = u32(sc, 8 + 12 * s), to = s + 1 < ns ? u32(sc, 20 + 12 * s) : nc + 1, per = u32(sc, 12 + 12 * s); for (let c = from - 1; c < to - 1 && c < nc; c++) { let p = wide ? Number(d.getBigUint64(co.a + 8 + 8 * c)) : u32(co, 8 + 4 * c); for (let q = 0; q < per && i < n; q++) { at[i] = p; p += size[i++]; } } }
    if (i < n) throw Error('The table of frames in this video is damaged.'); }
  { const b = box('stts'); let i = 0, t = 0; for (let k = 0; k < u32(b, 4); k++) { const c = u32(b, 8 + 8 * k), dt = u32(b, 12 + 8 * k); for (let q = 0; q < c && i < n; q++) { cts[i++] = t; t += dt; } } }
  { const b = box('ctts'); let i = 0; if (b) for (let k = 0; k < u32(b, 4); k++) { const c = u32(b, 8 + 8 * k), v = d.getInt32(b.a + 12 + 8 * k); for (let q = 0; q < c && i < n; q++) cts[i++] += v; } }
  { const b = box('stss'); if (!b) key.fill(1); else for (let k = 0; k < u32(b, 4); k++) { const i = u32(b, 8 + 4 * k) - 1; if (i < n) key[i] = 1; } }
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => cts[a] - cts[b] || a - b), notes = []; let first = 0, last = n; // stored frame of every shown one
  const el = mpGet(d, tr, 'edts', 'elst'); if (el) { // the part of the recording that is shown; a phone keeps the rest of a trimmed video in the file
    const w = long(el), step = w ? 20 : 12, list = Array.from({ length: u32(el, 4) }, (_, i) => { const p = el.a + 8 + i * step; return w ? { len: Number(d.getBigUint64(p)), from: Number(d.getBigInt64(p + 8)) } : { len: d.getUint32(p), from: d.getInt32(p + 4) }; }).filter(e => e.from >= 0);
    if (list.length === 1) { const { from, len } = list[0], end = from + len / scale * ts, tol = ts / scale; while (first < n && cts[order[first]] < from) first++; if (len > 0) while (last > first && cts[order[last - 1]] >= end + tol) last--; if (last <= first) { first = 0; last = n; } }
    else if (list.length > 1) notes.push('Put together from ' + list.length + ' parts by an editing program; every stored frame is shown.');
  }
  if (last < 1) throw Error('This video holds no frames.'); if (last - first < n) notes.push((n - last + first) + ' stored frames outside the trimmed part are left out.');
  if (turn === undefined) notes.push('The file asks to mirror or skew the picture; it is shown as stored.');
  const t0 = cts[order[first]];
  return { file, fmt: /\.mov$/i.test(file.name) ? 'QuickTime video' : 'MP4 video', ...codec, turn: turn || 0, ...(codec.nal ? { idr: new Uint8Array(n) } : {}), n: last - first, first, order, size, at, cts, key, times: Float64Array.from({ length: last - first }, (_, i) => (cts[order[first + i]] - t0) / ts), notes };
}

/* ---------- AVI ---------- */
async function aviOpen(file) {
  const kids = async (a, b) => { const out = []; for (let o = a; o + 8 <= b;) { const h = new DataView(await readBytes(file, o, 12)); if (h.byteLength < 8) break; const n = h.getUint32(4, true), type = vidTag(h, 0); out.push({ type, sub: h.byteLength > 11 && /^(LIST|RIFF)$/.test(type) ? vidTag(h, 8) : '', a: o + 8, n }); o += 8 + n + (n & 1); } return out; };
  const riff = await kids(0, file.size), main = await kids(riff[0].a + 4, Math.min(file.size, riff[0].a + riff[0].n)), hdrl = main.find(k => k.sub === 'hdrl'), movi = main.find(k => k.sub === 'movi'); if (!hdrl || !movi) throw Error('This AVI file is damaged: it has no list of frames.');
  let no = -1, v = null, i = -1;
  for (const l of await kids(hdrl.a + 4, hdrl.a + hdrl.n)) if (l.sub === 'strl') { i++; const c = await kids(l.a + 4, l.a + l.n), sh = c.find(k => k.type === 'strh'), sf = c.find(k => k.type === 'strf'); if (v || !sh || !sf) continue; const h = await vidBytes(file, sh.a, 32); if (vidTag(h, 0) !== 'vids') continue; no = i; v = { h, f: await vidBytes(file, sf.a, sf.n), indx: c.find(k => k.type === 'indx') }; }
  if (!v) throw Error('This file holds no video, only sound or other data.');
  const f = v.f, w = f.getInt32(4, true), hh = f.getInt32(8, true), bits = f.getUint16(14, true), four = f.getUint32(16, true) ? vidTag(f, 16).toUpperCase() : 'RGB', scale = v.h.getUint32(20, true), rate = v.h.getUint32(24, true), tag = String(no).padStart(2, '0'), at = [], size = [];
  if (v.indx) { // files over 1 GB: an index of indexes
    const x = await vidBytes(file, v.indx.a, v.indx.n), std = async p => { const b = await vidBytes(file, p + 8, (await vidBytes(file, p, 8)).getUint32(4, true)), base = Number(b.getBigUint64(12, true)); for (let q = 0; q < b.getUint32(4, true); q++) { at.push(base + b.getUint32(24 + 8 * q, true)); size.push(b.getUint32(28 + 8 * q, true) & 0x7fffffff); } };
    if (x.getUint8(3) === 0) for (let q = 0; q < x.getUint32(4, true); q++) await std(Number(x.getBigUint64(24 + 16 * q, true))); else await std(v.indx.a - 8);
  } else {
    const ix = main.find(k => k.type === 'idx1');
    if (ix) { const b = await vidBytes(file, ix.a, ix.n), N = ix.n >> 4; let base = null; for (let q = 0; q < N; q++) { if (!new RegExp('^' + tag + 'd[bc]$', 'i').test(vidTag(b, 16 * q))) continue; const p = b.getUint32(16 * q + 8, true); if (base === null) { base = movi.a; if (vidTag(await vidBytes(file, base + p, 8), 0) !== vidTag(b, 16 * q)) base = 0; } at.push(base + p + 8); size.push(b.getUint32(16 * q + 12, true)); } }
    else for (const k of await kids(movi.a + 4, Math.min(file.size, movi.a + movi.n))) if (new RegExp('^' + tag + 'd[bc]$', 'i').test(k.type)) { at.push(k.a); size.push(k.n); } // written without an index
  }
  const n = at.length; if (!n) throw Error('This video holds no frames.');
  const yuv = { I420: 'I420', IYUV: 'I420', YV12: 'YV12', NV12: 'NV12', YUY2: 'YUY2', YUYV: 'YUY2', UYVY: 'UYVY', Y800: 'Y8', GREY: 'Y8', Y8: 'Y8', 'Y8  ': 'Y8' }[four], jpeg = /^(MJPG|JPEG|AVRN|LJPG|DMB1)$/.test(four), rgb = four === 'RGB' || four === 'DIB ';
  if (!yuv && !jpeg && !(rgb && [8, 24, 32].includes(bits))) throw Error(`This video is compressed as "${rgb ? bits + '-bit RGB' : four.trim()}", which cannot be opened. ` + vidNote);
  const repeated = size.filter(s => !s).length, from = Int32Array.from(size); let prev = 0; size.forEach((s, q) => { if (s) prev = q; from[q] = prev; }); // an empty entry repeats the frame before it
  const pal = rgb && bits === 8 ? Uint8Array.from({ length: 1024 }, (_, q) => { const p = f.getUint32(0, true) + q; return p < f.byteLength ? f.getUint8(p) : q % 4 === 3 ? 0 : q >> 2; }) : null;
  return { file, fmt: 'AVI video', name: jpeg ? 'Motion JPEG' : 'none', jpeg, plain: jpeg ? null : { w, h: Math.abs(hh), up: rgb && hh > 0, kind: yuv || 'RGB' + bits, pal }, turn: 0, n, at, size, from, times: Float64Array.from({ length: n }, (_, q) => rate > 0 && scale > 0 ? q * scale / rate : NaN), notes: repeated ? [repeated + ' frames were not recorded; the file repeats the frame before each of them.'] : [] };
}

/* ---------- pictures ---------- */
// One decoded picture: { w, h, y, u, v, cw: width of a color row, sx, sy: image pixels per color pixel, full, m } or { w, h, rgba }.
const VID_M = { bt709: [.2126, .0722], bt470bg: [.299, .114], smpte170m: [.299, .114], 'bt2020-ncl': [.2627, .0593] };
const vidLuma = full => { const l = new Uint8Array(256); for (let i = 0; i < 256; i++) l[i] = full ? i : clamp(Math.round((i - 16) * 255 / 219), 0, 255); return l; }, VID_L = [vidLuma(false), vidLuma(true)];
function vidGray(p) {
  const n = p.w * p.h, o = new Uint8Array(n);
  if (p.y) { const l = VID_L[+p.full]; for (let i = 0; i < n; i++) o[i] = l[p.y[i]]; }
  else { const d = p.rgba; for (let i = 0, j = 0; i < n; i++, j += 4) o[i] = (d[j] * 299 + d[j + 1] * 587 + d[j + 2] * 114 + 500) / 1000; } // ITU-R BT.601
  return o;
}
function vidRgb(p) {
  const { w, h } = p, n = w * h, R = new Uint8ClampedArray(n), G = new Uint8ClampedArray(n), B = new Uint8ClampedArray(n);
  if (p.rgba) { const d = p.rgba; for (let i = 0, j = 0; i < n; i++, j += 4) { R[i] = d[j]; G[i] = d[j + 1]; B[i] = d[j + 2]; } }
  else {
    // R = Y + 2(1 - kr) V, B = Y + 2(1 - kb) U, G from Y = kr R + kg G + kb B; a color sample holds for all the pixels it covers
    const [kr, kb] = VID_M[p.m], kg = 1 - kr - kb, ys = p.full ? 1 : 255 / 219, y0 = p.full ? 0 : 16, cs = p.full ? 1 : 255 / 224, rv = 2 * (1 - kr) * cs, bu = 2 * (1 - kb) * cs, gv = rv * kr / kg, gu = bu * kb / kg, { y, u, v, cw, sx, sy } = p, hx = sx - 1, hy = sy - 1;
    for (let r = 0, i = 0; r < h; r++) { const c0 = (r >> hy) * cw; for (let x = 0; x < w; x++, i++) { const c = c0 + (x >> hx), Y = (y[i] - y0) * ys, U = u[c] - 128, V = v[c] - 128; R[i] = Y + rv * V; G[i] = Y - gu * U - gv * V; B[i] = Y + bu * U; } }
  }
  return [R, G, B].map(a => new Uint8Array(a.buffer));
}
const vidPlainGray = p => { if (p.rgba) { const d = p.rgba; for (let j = 0; j < d.length; j += 4) if (d[j] !== d[j + 1] || d[j] !== d[j + 2]) return false; return true; } return !p.u || p.u.every(v => v > 126 && v < 130) && p.v.every(v => v > 126 && v < 130); };
function vidTurn(a, w, h, deg) { // clockwise
  if (!deg) return a; const o = new Uint8Array(a.length); let i = 0;
  if (deg === 180) { for (let k = a.length - 1; k >= 0; k--) o[i++] = a[k]; return o; }
  for (let r = 0; r < w; r++) for (let c = 0; c < h; c++) o[i++] = deg === 90 ? a[(h - 1 - c) * w + r] : a[c * w + w - 1 - r]; return o;
}
async function vidCopy(f) { // the pixels of a decoded frame, taken out before the decoder uses its memory again
  const r = f.visibleRect, w = r.width, h = r.height, c = f.colorSpace || {}, m = VID_M[c.matrix] ? c.matrix : h >= 720 ? 'bt709' : 'smpte170m', full = c.fullRange === true;
  const k = { I420: [2, 2], I422: [2, 1], I444: [1, 1], NV12: [2, 2] }[f.format];
  if (k) {
    const [sx, sy] = k, cw = Math.ceil(w / sx), ch = Math.ceil(h / sy), nv = f.format === 'NV12', n = w * h, buf = new Uint8Array(n + 2 * cw * ch);
    await f.copyTo(buf, { layout: nv ? [{ offset: 0, stride: w }, { offset: n, stride: 2 * cw }] : [{ offset: 0, stride: w }, { offset: n, stride: cw }, { offset: n + cw * ch, stride: cw }] });
    let u = buf.subarray(n, n + cw * ch), v = buf.subarray(n + cw * ch);
    if (nv) { const uv = buf.subarray(n); u = new Uint8Array(cw * ch); v = new Uint8Array(cw * ch); for (let i = 0; i < u.length; i++) { u[i] = uv[2 * i]; v[i] = uv[2 * i + 1]; } }
    return { w, h, y: buf.subarray(0, n), u, v, cw, sx, sy, full, m };
  }
  const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); g.drawImage(f, 0, 0, w, h); return { w, h, rgba: g.getImageData(0, 0, w, h).data, converted: true }; // 10-bit video: brought to 8 bits by the browser engine
}
function vidUnpack(d, q) { // one frame of an AVI that is not compressed
  const { w, h, kind } = q, n = w * h, need = l => { if (d.length < l) throw Error('A frame of the video is not complete.'); }, m = 'smpte170m', full = false;
  if (/^RGB/.test(kind)) {
    const by = +kind.slice(3) / 8, row = (w * by + 3) & ~3, o = new Uint8ClampedArray(4 * n); need(row * h);
    for (let y = 0, j = 0; y < h; y++) { let i = (q.up ? h - 1 - y : y) * row; for (let x = 0; x < w; x++, j += 4, i += by) { let b = d[i], g = d[i + 1], r = d[i + 2]; if (q.pal) { const k = 4 * b; b = q.pal[k]; g = q.pal[k + 1]; r = q.pal[k + 2]; } o[j] = r; o[j + 1] = g; o[j + 2] = b; o[j + 3] = 255; } }
    return { w, h, rgba: o };
  }
  if (kind === 'Y8') { need(n); return { w, h, y: d.subarray(0, n), full: true }; }
  const cw = Math.ceil(w / 2);
  if (kind === 'YUY2' || kind === 'UYVY') { need(4 * cw * h); const a = kind === 'YUY2' ? 0 : 1, y = new Uint8Array(n), u = new Uint8Array(cw * h), v = new Uint8Array(cw * h); for (let r = 0; r < h; r++) { const s = r * 4 * cw; for (let x = 0; x < w; x++) y[r * w + x] = d[s + 2 * x + a]; for (let x = 0; x < cw; x++) { u[r * cw + x] = d[s + 4 * x + 1 - a]; v[r * cw + x] = d[s + 4 * x + 3 - a]; } } return { w, h, y, u, v, cw, sx: 2, sy: 1, full, m }; }
  const c = cw * Math.ceil(h / 2); need(n + 2 * c); let u = d.subarray(n, n + c), v = d.subarray(n + c, n + 2 * c);
  if (kind === 'YV12') [u, v] = [v, u]; if (kind === 'NV12') { const uv = d.subarray(n); u = new Uint8Array(c); v = new Uint8Array(c); for (let i = 0; i < c; i++) { u[i] = uv[2 * i]; v[i] = uv[2 * i + 1]; } }
  return { w, h, y: d.subarray(0, n), u, v, cw, sx: 2, sy: 2, full, m };
}

/* ---------- one frame by its number ---------- */
class VideoFrames {
  constructor(v) { this.v = v; this.ready = new Map(); this.line = Promise.resolve(); this.win = null; }
  get(list, use) { const p = this.line.then(async () => { clearTimeout(this.idle); try { for (let i = 0; i < list.length; i++) await use(await this.frame(list[i], list, i), i); } finally { this.idle = setTimeout(() => this.close(), 15000); } }); this.line = p.catch(() => {}); return p; } // one request after the other
  close() { clearTimeout(this.idle); const d = this.dec; this.dec = null; this.ready.clear(); this.win = null; if (d && d.state !== 'closed') d.close(); }
  async bytes(a, n) { // read in larger pieces: frames follow each other in the file
    const w = this.win; if (!w || a < w.a || a + n > w.a + w.d.length) { const len = Math.min(Math.max(n, 4 * 2 ** 20), this.v.file.size - a), d = new Uint8Array(await readBytes(this.v.file, a, len)); if (d.length < n) throw Error('The video file is not complete.'); this.win = { a, d }; }
    return this.win.d.subarray(a - this.win.a, a - this.win.a + n);
  }
  async frame(n, list, i) {
    const v = this.v;
    if (v.codec) try { return await this.decode(n, list, i); } catch (e) { this.close(); try { return await this.decode(n, [n], 0); } catch (x) { this.close(); throw Error(/key frame is required/i.test(x.message) ? 'This video does not begin with a complete picture; it was probably cut out of a longer one. ' + vidNote : `Frame ${n + 1} could not be decoded: ` + x.message); } } // also when the system took the decoder away in the meantime
    const s = v.order ? v.order[v.first + n] : v.from[n], d = await this.bytes(v.at[s], v.size[s]);
    if (v.plain) return vidUnpack(d.slice(), v.plain);
    const j = new ImageDecoder({ type: 'image/jpeg', data: d.slice(), colorSpaceConversion: 'none' });
    try { const f = (await j.decode({ completeFramesOnly: true })).image; try { return { ...await vidCopy(f), converted: false }; } finally { f.close(); } } catch (e) { throw Error(`Frame ${n + 1} could not be decoded.`); } finally { j.close(); }
  }
  async start(n) { // the stored key frame from which frame n can be decoded: before it in the file, and not shown after it
    const v = this.v, s = v.order[v.first + n]; let k = s; while (k > 0 && !(v.key[k] && v.cts[k] <= v.cts[s] && await this.whole(k))) k--; return k;
  }
  async whole(k) { // H.264: the table of key frames also lists pictures that later frames look back across; the decoder starts at an IDR picture only
    const v = this.v; if (!v.idr || v.idr[k]) return true; const d = await this.bytes(v.at[k], v.size[k]);
    for (let o = 0; o + v.nal < d.length;) { let n = 0; for (let i = 0; i < v.nal; i++) n = n * 256 + d[o + i]; const t = d[o + v.nal] & 31; if (t === 5) { v.idr[k] = 1; return true; } if (t > 0 && t < 5) break; o += v.nal + n; }
    v.key[k] = 0; return false;
  }
  open(k) {
    this.close(); const me = this.dec = new VideoDecoder({ output: f => { if (this.dec !== me) { f.close(); return; } const n = this.rank[f.timestamp / 1000] - this.v.first; this.out = n; if (n < this.from || this.want && n < this.top && !this.want.has(n)) f.close(); else { const p = vidCopy(f).finally(() => f.close()); p.catch(() => {}); this.ready.set(n, p); } this.wake?.(); }, error: e => { if (this.dec === me) { this.err = e; this.wake?.(); } } });
    if (!this.rank) { this.rank = new Int32Array(this.v.order.length); this.v.order.forEach((s, r) => { this.rank[s] = r; }); }
    me.ondequeue = () => this.wake?.(); this.err = null; this.next = k; this.out = -1e9; this.done = false; me.configure(vidConfig(this.v));
  }
  async decode(n, list, i) {
    const v = this.v, k = await this.start(n), last = v.order.length;
    this.from = n; this.want = new Set(list.slice(i)); this.top = Math.max(...this.want); for (const q of this.ready.keys()) if (q < n) this.ready.delete(q);
    if (!this.dec || this.dec.state !== 'configured' || !this.ready.has(n) && (n <= this.out || k > this.next || this.done)) this.open(k);
    const me = this.dec;
    while (!this.ready.has(n)) {
      if (this.err) throw this.err; if (this.dec !== me || me.state === 'closed') throw Error('The decoder was closed.');
      if (this.out > n) throw Error('The decoder left it out.');
      const wait = new Promise(r => { this.wake = r; });
      if (this.next < last && me.decodeQueueSize < 6) { const s = this.next++, d = await this.bytes(v.at[s], v.size[s]); if (this.dec !== me) continue; me.decode(new EncodedVideoChunk({ type: v.key[s] ? 'key' : 'delta', timestamp: s * 1000, data: d })); continue; }
      if (this.next >= last && !this.done) { this.done = true; await me.flush(); if (!this.ready.has(n)) throw this.err || Error('The decoder left it out.'); continue; }
      let t; const slow = new Promise((_, no) => { t = setTimeout(() => no(Error('The decoder does not answer.')), 20000); }); try { await Promise.race([wait, slow]); } finally { clearTimeout(t); }
    }
    const p = await this.ready.get(n); this.ready.delete(n); return p;
  }
}
const vidConfig = v => ({ codec: v.codec, ...(v.description ? { description: v.description } : {}) });
async function openVideo(file) {
  const m = new DataView(await readBytes(file, 0, 12)); if (m.byteLength < 12) throw Error('The file is empty or not complete.');
  const v = vidTag(m, 0) === 'RIFF' && vidTag(m, 8) === 'AVI ' ? await aviOpen(file) : /^(ftyp|moov|mdat|wide|free|skip|pnot)$/.test(vidTag(m, 4)) ? await mpOpen(file) : null; if (!v) throw Error('This is not an MP4, MOV or AVI file, whatever its name says.');
  if (v.codec) {
    if (typeof VideoDecoder === 'undefined') throw Error('This browser cannot read videos frame by frame. Use the ZN Viewer program.');
    const ok = await VideoDecoder.isConfigSupported(vidConfig(v)).catch(() => null); if (!ok?.supported) throw Error(`This computer cannot decode ${v.name} video. ` + (/HEVC/.test(v.name) ? 'An iPhone records H.264 with Settings > Camera > Formats > Most Compatible. ' : '') + vidNote);
  }
  const fr = new VideoFrames(v); let one, color = false; for (const n of new Set([0, v.n >> 1])) await fr.get([n], p => { one ||= p; if (!vidPlainGray(p)) color = true; }).catch(e => { if (!n) throw e; }); // a color video may begin black
  const side = v.turn % 180 !== 0, nx = side ? one.h : one.w, ny = side ? one.w : one.h, nw = color ? 3 : 1, names = color ? ['Red', 'Green', 'Blue'] : ['Gray'], kept = new Map();
  const check = p => { if (p.w !== one.w || p.h !== one.h) throw Error('The frames of this video do not all have the same size.'); return p; }, up = (p, a) => vidTurn(a, p.w, p.h, v.turn);
  const planes = t => { // the channels of one frame; asked for one by one, but decoded once
    let k = kept.get(t); if (k) { kept.delete(t); kept.set(t, k); return k; }
    k = new Promise((ok, no) => fr.get([t], p => ok((color ? vidRgb(check(p)) : [vidGray(check(p))]).map(a => up(p, a)))).catch(no)); kept.set(t, k); k.catch(() => kept.delete(t)); while (kept.size > 6) kept.delete(kept.keys().next().value); return k;
  };
  if (one.converted) v.notes.push('Recorded with more than 8 bits per color; the numbers are the 8-bit picture made from it.');
  const step = v.n > 1 ? v.times[v.n - 1] / (v.n - 1) : 0;
  return {
    file, kind: 'video', fmt: v.fmt, compName: v.name, nx, ny, nz: 1, nt: v.n, nw, px: PIXEL[0], mode: 0, le: true, flipY: false, dx: 0, dy: 0, dz: 0, truncated: false, rgb: color, planeBytes: nx * ny,
    waves: names.map(() => 0), labels: color ? ['R', 'G', 'B'] : ['Gray'], colors: names, mm: names.map(() => [0, 255]), ranges: names.map(() => [0, 255]),
    extFloat: (s, i) => i === 1 ? v.times[Math.floor(s / nw)] : NaN, sec: (w, z, t) => t * nw + w, video: v,
    info: [v.fmt + (v.name === 'none' ? ', not compressed' : ', ' + v.name + (v.codec ? ' (' + v.codec + ')' : '')), `${v.n} frames, ${nx} x ${ny} pixels` + (step > 0 ? `, ${+(1 / step).toFixed(3)} frames per second on average` : ''), ...(v.turn ? ['Turned by ' + v.turn + ' degrees, as the file says.'] : []), ...v.notes, 'Video is compressed for the eye' + (v.name === 'none' ? ' by most cameras' : '') + ': use it for positions and movement, not for exact intensities.'].join('\n'),
    read: async idxs => Promise.all(idxs.map(async i => (await planes(Math.floor(i / nw)))[i % nw].slice())),
    readGray: async list => { const out = []; await fr.get(list, p => { out.push(up(p, vidGray(check(p)))); }); return out; },
    readColor: async (list, w) => { const out = []; await fr.get(list, p => { out.push(up(p, color ? vidRgb(check(p))[w] : vidGray(check(p)))); }); return out; },
    closeVideo: () => fr.close(),
  };
}
