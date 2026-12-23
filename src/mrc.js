/* ================= DV / MRC reader ================= */
const PIXEL = {
  0: { bytes: 1, name: 'uint8', arr: Uint8Array, lut: 256, off: 0 },
  1: { bytes: 2, name: 'int16', arr: Int16Array, lut: 65536, off: 32768 },
  2: { bytes: 4, name: 'float32', arr: Float32Array, lut: 0, off: 0 },
  6: { bytes: 2, name: 'uint16', arr: Uint16Array, lut: 65536, off: 0 },
};
async function readBytes(file, start, len) { return await file.slice(start, start + len).arrayBuffer(); }

async function openDV(file) {
  const hb = await readBytes(file, 0, 1024);
  if (hb.byteLength < 1024) throw new Error('File is too small to be a DV file.');
  const dv = new DataView(hb);
  let le;
  if (dv.getInt16(96, true) === -16224) le = true;
  else if (dv.getInt16(96, false) === -16224) le = false;
  else { const a = dv.getInt32(0, true); le = a > 0 && a < 65536; }
  const i32 = o => dv.getInt32(o, le), i16 = o => dv.getInt16(o, le), f32 = o => dv.getFloat32(o, le);
  const nx = i32(0), ny = i32(4), ns = i32(8), mode = i32(12);
  const px = PIXEL[mode];
  if (!px) throw new Error('Unsupported pixel type (mode ' + mode + ').');
  if (nx <= 0 || ny <= 0 || ns <= 0 || nx > 65536 || ny > 65536) throw new Error('This does not look like a DV file (bad dimensions).');
  const next = Math.max(0, i32(92));
  const nint = Math.max(0, i16(128)), nflt = Math.max(0, i16(130));
  let nt = Math.max(1, i16(180)), seq = i16(182), nw = clamp(i16(196) || 1, 1, 5);
  let waves = [198, 200, 202, 204, 206].slice(0, nw).map(i16);
  const mmOff = [[76, 80], [136, 140], [144, 148], [152, 156], [172, 176]];
  let mm = mmOff.slice(0, nw).map(([a, b]) => [f32(a), f32(b)]);
  let nz = Math.floor(ns / (nw * nt));
  if (nz < 1 || nz * nw * nt !== ns) { nz = ns; nt = 1; if (nw > 1 && ns % nw === 0) nz = ns / nw; else { nw = 1; waves = waves.slice(0, 1); mm = mm.slice(0, 1); } }
  if (![0, 1, 2].includes(seq)) seq = 0;
  const dataOffset = 1024 + next;
  const planeBytes = nx * ny * px.bytes;
  const truncated = dataOffset + planeBytes * ns > file.size;
  let ext = null;
  const recBytes = (nint + nflt) * 4;
  if (next > 0 && recBytes > 0) {
    const eb = await readBytes(file, 1024, Math.min(next, ns * recBytes));
    ext = new DataView(eb);
  }
  const h = {
    file, le, nx, ny, ns, mode, px, nz, nw, nt, seq, waves, mm, dataOffset, planeBytes, truncated,
    dx: f32(40), dy: f32(44), dz: f32(48), // DeltaVision stores pixel size (µm) here
    nint, nflt, ext,
  };
  if (!(h.dx > 0)) h.dx = 0; if (!(h.dy > 0)) h.dy = h.dx; if (!(h.dz > 0)) h.dz = 0;
  h.extFloat = (sec, k) => {
    if (!ext || k >= nflt) return NaN;
    const o = sec * recBytes + (nint + k) * 4;
    return o + 4 <= ext.byteLength ? ext.getFloat32(o, le) : NaN;
  };
  h.sec = (w, z, t) => seq === 1 ? w + nw * (z + nz * t) : seq === 2 ? z + nz * (w + nw * t) : z + nz * (t + nt * w);
  return h;
}

function viewPlane(h, buf, off) {
  const n = h.nx * h.ny;
  if (h.le || h.px.bytes === 1) return new h.px.arr(buf, off, n);
  const src = new DataView(buf, off, n * h.px.bytes), out = new h.px.arr(n);
  for (let i = 0; i < n; i++) out[i] = h.px.bytes === 2 ? (h.mode === 1 ? src.getInt16(i * 2) : src.getUint16(i * 2)) : src.getFloat32(i * 4);
  return out;
}
async function readSections(h, idxs) { return h.read ? h.read(idxs) : readContiguous(h, idxs); }
async function readContiguous(h, idxs) {
  const order = idxs.map((s, i) => [s, i]).sort((a, b) => a[0] - b[0]);
  const out = new Array(idxs.length);
  const PB = h.planeBytes, maxRun = Math.max(1, Math.floor(128e6 / PB));
  let i = 0;
  while (i < order.length) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[j][0] + 1 && j + 1 - i < maxRun) j++;
    const len = (j - i + 1) * PB;
    const buf = await readBytes(h.file, h.dataOffset + order[i][0] * PB, len);
    if (buf.byteLength < len) throw new Error('The file is truncated (incomplete acquisition?).');
    for (let k = i; k <= j; k++) out[order[k][1]] = viewPlane(h, buf, (k - i) * PB);
    i = j + 1;
  }
  return out;
}
// copy so a cached plane doesn't pin a large shared buffer
const own = (h, a) => a.byteLength === a.buffer.byteLength ? a : a.slice();

