// Regions from and for other programs: ImageJ/Fiji ROI files, ZIP, PNG and label images. Pure functions, shared by the app and the tests.
// Outlines run along pixel edges, so a region read from a mask holds exactly the pixels of the mask.
async function rgInflate(u8, kind) {
  const r = new Blob([u8]).stream().pipeThrough(new DecompressionStream(kind)).getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    n += value.length;
    if (n > 1.5e9) throw Error('The file is too large.');
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let q = 0;
  for (const p of parts) {
    out.set(p, q);
    q += p.length;
  }
  return out;
}
/* ---------- ZIP ---------- */
async function rgUnzip(u8) {
  // [{name, data}] of the .roi files inside
  const d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength),
    bad = () => Error('This ZIP file is damaged or incomplete.');
  let e = u8.length - 22;
  for (const stop = Math.max(0, u8.length - 65557); e >= stop && d.getUint32(e, true) !== 0x06054b50;) e--;
  if (e < 0 || d.getUint32(e, true) !== 0x06054b50) throw bad();
  const n = d.getUint16(e + 10, true), out = [];
  let p = d.getUint32(e + 16, true);
  try {
    for (let i = 0; i < n; i++) {
      if (d.getUint32(p, true) !== 0x02014b50) throw bad();
      const how = d.getUint16(p + 10, true),
        len = d.getUint32(p + 20, true),
        nl = d.getUint16(p + 28, true),
        at = d.getUint32(p + 42, true),
        name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
      if (!/\.roi$/i.test(name) || /(^|\/)(__MACOSX\/|\._)/.test(name)) continue;
      const s = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true), raw = u8.subarray(s, s + len);
      if (how !== 0 && how !== 8) throw Error('This ZIP file uses a compression that ZN Viewer does not read.');
      out.push({
        name: name.replace(/^.*\//, '').replace(/\.roi$/i, ''),
        data: how ? await rgInflate(raw, 'deflate-raw') : raw
      });
    }
  } catch (x) { throw x instanceof RangeError ? bad() : x; }
  return out;
}
const RG_CRC=Uint32Array.from({length:256},(_,i)=>{for(let k=0;k<8;k++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i;});
function rgZip(files) {
  // [{name, data}] -> a ZIP file without compression
  const enc = new TextEncoder(), parts = [], dir = [];
  let at = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    let c = ~0;
    for (const b of f.data) c = RG_CRC[(c ^ b) & 255] ^ c >>> 8;
    c = ~c >>> 0;
    const h = new DataView(new ArrayBuffer(30)), g = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x04034b50, true);
    g.setUint32(0, 0x02014b50, true);
    g.setUint16(4, 20, true);
    for (const [v, o] of [[h, 4], [g, 6]]) {
      v.setUint16(o, 20, true);
      v.setUint16(o + 2, 0x800, true);
      v.setUint16(o + 8, 0x21, true);
      v.setUint32(o + 10, c, true);
      v.setUint32(o + 14, f.data.length, true);
      v.setUint32(o + 18, f.data.length, true);
      v.setUint16(o + 22, name.length, true);
    }
    g.setUint32(42, at, true);
    parts.push(new Uint8Array(h.buffer), name, f.data);
    dir.push(new Uint8Array(g.buffer), name);
    at += 30 + name.length + f.data.length;
  }
  const size = dir.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, files.length, true);
  e.setUint16(10, files.length, true);
  e.setUint32(12, size, true);
  e.setUint32(16, at, true);
  const all = [...parts, ...dir, new Uint8Array(e.buffer)], out = new Uint8Array(at + size + 22);
  let q = 0;
  for (const p of all) {
    out.set(p, q);
    q += p.length;
  }
  return out;
}
/* ---------- PNG: the stored numbers, which a browser would turn into 8-bit colors ---------- */
async function rgPng(u8) {
  const d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength),
    bad = () => Error('This PNG file is damaged or incomplete.');
  if (u8.length < 33 || d.getUint32(0) !== 0x89504e47) throw bad();
  const w = d.getUint32(16), h = d.getUint32(20), bits = u8[24], type = u8[25], idat = [];
  if (u8[28]) throw Error('Interlaced PNG files cannot be read. Save the mask as TIFF.');
  if (!w || !h || w * h > 4e8) throw bad();
  for (let p = 8; p + 12 <= u8.length;) {
    const n = d.getUint32(p), t = d.getUint32(p + 4);
    if (p + 12 + n > u8.length) throw bad();
    if (t === 0x49444154) idat.push(u8.subarray(p + 8, p + 8 + n));
    if (t === 0x49454e44) break;
    p += 12 + n;
  }
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (!ch || !idat.length) throw bad();
  const joined = new Uint8Array(idat.reduce((a, b) => a + b.length, 0));
  let q = 0;
  for (const b of idat) {
    joined.set(b, q);
    q += b.length;
  }
  const raw = await rgInflate(joined, 'deflate'),
    bpp = Math.max(1, ch * bits >> 3),
    row = Math.ceil(w * ch * bits / 8);
  if (raw.length < (row + 1) * h) throw bad();
  for (let y = 0; y < h; y++) {
    const o = y * (row + 1) + 1, f = raw[o - 1], up = o - row - 1;
    if (f) for (let x = 0; x < row; x++) {
      const a = x >= bpp ? raw[o + x - bpp] : 0, b = y ? raw[up + x] : 0, c = x >= bpp && y ? raw[up + x - bpp] : 0;
      let v = 0;
      if (f === 1) v = a;else if (f === 2) v = b;else if (f === 3) v = a + b >> 1;
      else if (f === 4) {
        const s = a + b - c, pa = Math.abs(s - a), pb = Math.abs(s - b), pc = Math.abs(s - c);
        v = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else throw bad();
      raw[o + x] += v;
    }
  }
  const out = new Uint32Array(w * h), color = type === 2 || type === 6, step = bits >> 3;
  for (let y = 0; y < h; y++) {
    const o = y * (row + 1) + 1;
    for (let x = 0; x < w; x++) {
      let v;
      if (bits < 8) v = raw[o + (x * bits >> 3)] >> 8 - bits - (x * bits & 7) & (1 << bits) - 1;
      else {
        const p = o + x * ch * step;
        v = color ? raw[p] << 16 | raw[p + step] << 8 | raw[p + 2 * step] : bits === 16 ? raw[p] << 8 | raw[p + 1] : raw[p];
        if (type === 6 && !raw[p + 3 * step]) v = 0;
      }
      out[y * w + x] = v;
    }
  }
  return { w, h, data: out, color };
}
/* ---------- outlines along pixel edges ---------- */
function rgTrace(inside, x0, y0, x1, y1) {
  // closed outlines of the pixels for which inside(x,y) is true; holes run the other way round
  // every side between a pixel inside and one outside is an edge of the outline; the edges are chained to closed rings
  const W = x1 - x0 + 2,
    next = new Map(),
    add = (ax, ay, bx, by) => {
      const k = (ay - y0) * W + ax - x0, l = next.get(k);
      if (l) l.push([bx, by]);
      else next.set(k, [[bx, by]]);
    };
  const on = (x, y) => x >= x0 && y >= y0 && x <= x1 && y <= y1 && inside(x, y);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inside(x, y)) {
    if (!on(x, y - 1)) add(x, y, x + 1, y);
    if (!on(x + 1, y)) add(x + 1, y, x + 1, y + 1);
    if (!on(x, y + 1)) add(x + 1, y + 1, x, y + 1);
    if (!on(x - 1, y)) add(x, y + 1, x, y);
  }
  const rings = [];
  for (const [k, l] of next) while (l.length) {
    const sx = k % W + x0, sy = Math.floor(k / W) + y0, ring = [[sx, sy]];
    let [x, y] = l.pop(), px = sx, py = sy;
    while (x !== sx || y !== sy) {
      const m = next.get((y - y0) * W + x - x0), dx = x - px, dy = y - py;
      let i = 0;
      if (m.length > 1) i = Math.max(0, m.findIndex(([a, b]) => a - x === -dy && b - y === dx)); // pixels that touch at a corner only: keep them apart
      const [a, b] = m.splice(i, 1)[0];
      if ((a - x) * dy !== (b - y) * dx) ring.push([x, y]);
      px = x;
      py = y;
      x = a;
      y = b;
    }
    if ((ring[0][0] - px) * (ring[1][1] - ring[0][1]) === (ring[0][1] - py) * (ring[1][0] - ring[0][0])) ring.shift(); // the start lies on a straight edge
    rings.push(ring);
  }
  return rings;
}
function rgShape(name, rings) {
  // outlines in image pixels -> a region as in the record beside the image
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const r of rings) for (const [x, y] of r) {
    a = Math.min(a, x);
    c = Math.max(c, x);
    b = Math.min(b, y);
    d = Math.max(d, y);
  }
  const x = (a + c) / 2, y = (b + d) / 2, o = { name, shape: 'freehand', x, y, angle: 0 };
  o.points = rings.flat().map(p => [p[0] - x, p[1] - y]);
  if (rings.length > 1) o.outlines = rings.map(r => r.length);
  return o;
}
/* ---------- label images and masks ---------- */
function rgParts(id, w, h) {
  // connected parts (8 neighbors) of equal numbers above 0: the part of every pixel (from 1) and how many there are
  // connected-component labeling in two passes with union-find
  const lab = new Int32Array(id.length),
    up = [0],
    find = i => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const v = id[i];
    if (!v) continue;
    let m = 0;
    for (const [j, ok] of [[i - 1, x > 0], [i - w - 1, x > 0 && y > 0], [i - w, y > 0], [i - w + 1, y > 0 && x < w - 1]]) if (ok && id[j] === v) {
      const r = find(lab[j]);
      if (!m) m = r;
      else if (r !== m) {
        const s = Math.min(r, m);
        up[Math.max(r, m)] = s;
        m = s;
      }
    }
    if (!m) {
      m = up.length;
      up.push(m);
    }
    lab[i] = m;
  }
  const no = new Int32Array(up.length);
  let n = 0;
  for (let i = 0; i < lab.length; i++) if (lab[i]) {
    const r = find(lab[i]);
    lab[i] = no[r] || (no[r] = ++n);
  }
  return { lab, n };
}
const RG_MAX=5000;
function rgMask(img, as) {
  // what an image of numbers holds: {kind:'mask'|'label', dark, find(options)}. as: the kind, when it is known and need not be guessed
  const { w, h, data, color } = img, ids = new Map(), count = [], vals = [], id = new Int32Array(w * h);
  for (let i = 0; i < id.length; i++) {
    const v = data[i];
    let k = ids.get(v);
    if (k === undefined) {
      k = vals.length;
      if (k > 65536 || !Number.isInteger(v)) throw Error('This looks like an ordinary picture, not a mask or label image.');
      ids.set(v, k);
      vals.push(v);
      count.push(0);
    }
    id[i] = k;
    count[k]++;
  }
  if (vals.length < 2) throw Error('This mask is empty: every pixel has the value ' + vals[0] + '.');
  const back = ids.has(0) ? ids.get(0) : color ? count.indexOf(Math.max(...count)) : vals.length === 2 ? ids.get(Math.min(...vals)) : -1;
  if (!as && back < 0 && vals.length > 50) throw Error('This looks like an ordinary picture, not a mask or label image.');
  if (back < 0) throw Error('This image has no pixels with the value 0, which marks what lies outside the regions.');
  const kind = as || (vals.length === 2 ? 'mask' : 'label'),
    order = vals.map((v, k) => k).filter(k => k !== back).sort((a, b) => vals[a] - vals[b]),
    to = new Int32Array(vals.length);
  order.forEach((k, i) => to[k] = i + 1);
  for (let i = 0; i < id.length; i++) id[i] = to[id[i]];
  const parts = kind === 'label' ? rgParts(id, w, h).n : 0; // in a picture nearly every pixel is a patch of its own
  if (!as && (parts > 4 * order.length + 50 || parts > 50 && id.length - count[back] < 3 * parts)) throw Error('This looks like an ordinary picture, not a mask or label image. In a label image each cell has one number.');
  let edge = 0, m = 0;
  for (let x = 0; x < w; x++) {
    m += 2;
    edge += !!id[x] + !!id[(h - 1) * w + x];
  }
  for (let y = 0; y < h; y++) {
    m += 2;
    edge += !!id[y * w] + !!id[y * w + w - 1];
  }
  const find = o => {
    // o: {dark: the regions are the pixels of the lower value, min: smallest size in pixels}
    let src = id, n = order.length;
    if (kind === 'mask') ({ lab: src, n } = rgParts(o.dark ? Int32Array.from(id, v => v ? 0 : 1) : id, w, h));
    const box = Array.from({ length: n + 1 }, () => [w, h, -1, -1, 0]);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const v = src[i];
      if (v) {
        const b = box[v];
        if (x < b[0]) b[0] = x;
        if (x > b[2]) b[2] = x;
        if (y < b[1]) b[1] = y;
        b[3] = y;
        b[4]++;
      }
    }
    const keep = [];
    for (let v = 1; v <= n; v++) if (box[v][4] >= (o.min || 1)) keep.push(v);
    return {
      n: keep.length,
      small: n - keep.length,
      largest: box.reduce((m, b) => Math.max(m, b[4]), 0),
      regions: () => {
        if (keep.length > RG_MAX) throw Error(keep.length + ' regions are more than ZN Viewer can handle (' + RG_MAX + '). Leave out small ones, or check that this is the right file.');
        return keep.map((v, i) => {
          const b = box[v];
          return rgShape(kind === 'mask' ? 'Mask ' + (i + 1) : color ? 'Color ' + (i + 1) : 'Label ' + vals[order[v - 1]], rgTrace((x, y) => src[y * w + x] === v, b[0], b[1], b[2], b[3]));
        });
      }
    };
  };
  return { kind, color: !!color, dark: kind === 'mask' && edge > m / 2, find };
}
/* ---------- ImageJ / Fiji ROI files ---------- */
function rgFill(rings) {
  // the pixels inside closed outlines, by ImageJ's rule: a pixel counts when its center is inside; on the edge, only at the right
  // scan lines through the pixel centers (y + 0.5): between the 1st and 2nd crossing is inside, and so on
  const row = new Map();
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [x1, y1] = r[j], [x2, y2] = r[i], lo = Math.min(y1, y2), hi = Math.max(y1, y2);
    for (let y = Math.ceil(lo - .5); y + .5 < hi; y++) {
      if (y + .5 < lo) continue;
      const x = x1 + (y + .5 - y1) * (x2 - x1) / (y2 - y1) + 1e-8, l = row.get(y);
      if (l) l.push(x);
      else row.set(y, [x]);
    }
  }
  const on = new Map();
  for (const [y, l] of row) {
    l.sort((p, q) => p - q);
    const s = new Set();
    for (let i = 0; i + 1 < l.length; i += 2) for (let x = Math.floor(l[i] + .5), e = Math.floor(l[i + 1] + .5); x < e; x++) s.add(x);
    if (s.size) {
      on.set(y, s);
      b = Math.min(b, y);
      d = Math.max(d, y);
      for (const x of s) {
        a = Math.min(a, x);
        c = Math.max(c, x);
      }
    }
  }
  return on.size ? { has: (x, y) => !!on.get(y)?.has(x), box: [a, b, c, d] } : null;
}
function rgFlat(s) {
  // the path of a composite ROI -> closed outlines; curves become short lines
  const rings = [];
  let r = null, x = 0, y = 0;
  const curve = (n, f) => {
    for (let k = 1; k <= n; k++) r.push(f(k / n));
    [x, y] = r.at(-1);
  };
  for (let i = 0; i < s.length;) {
    const t = s[i++];
    if (t === 0) {
      r = [[x, y] = [s[i], s[i + 1]]];
      rings.push(r);
      i += 2;
    } else if (t === 4) { if (r) [x, y] = r[0]; } else if (!r) throw Error('damaged');
    else if (t === 1) {
      r.push([x, y] = [s[i], s[i + 1]]);
      i += 2;
    } else if (t === 2) {
      const [a, b, c, d] = s.slice(i, i + 4), p = x, q = y;
      i += 4;
      curve(16, k => [(1 - k) ** 2 * p + 2 * k * (1 - k) * a + k * k * c, (1 - k) ** 2 * q + 2 * k * (1 - k) * b + k * k * d]);
    } else if (t === 3) {
      const [a, b, c, d, e, f] = s.slice(i, i + 6), p = x, q = y;
      i += 6;
      curve(24, k => [(1 - k) ** 3 * p + 3 * k * (1 - k) ** 2 * a + 3 * k * k * (1 - k) * c + k ** 3 * e, (1 - k) ** 3 * q + 3 * k * (1 - k) ** 2 * b + 3 * k * k * (1 - k) * d + k ** 3 * f]);
    } else throw Error('damaged');
  }
  return rings.filter(q => q.length > 2);
}
const RG_SKIP={3:'line',4:'line',5:'line',6:'empty',9:'angle',10:'point'};
function rgRoi(u8, name) {
  // one ImageJ ROI -> {region} or {skip: why}
  const d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8.length < 64 || d.getUint32(0) !== 0x496f7574) return { skip: 'damaged' };
  try {
    const ver = d.getInt16(4),
      type = u8[6],
      sh = o => {
        const v = d.getInt16(o);
        return v < -5000 ? v + 65536 : v;
      },
      top = sh(8),
      left = sh(10),
      bottom = sh(12),
      right = sh(14),
      sub = d.getInt16(48),
      opt = d.getInt16(50),
      h2 = d.getInt32(60),
      path = d.getInt32(36);
    if (h2 > 0 && h2 + 24 <= u8.length) {
      const at = d.getInt32(h2 + 16), n = d.getInt32(h2 + 20);
      if (!name && at > 0 && n > 0 && n < 1000 && at + 2 * n <= u8.length) {
        name = '';
        for (let i = 0; i < n; i++) name += String.fromCharCode(d.getUint16(at + 2 * i));
      }
    }
    name = (name || 'ROI').trim().slice(0, 40) || 'ROI';
    const pos = h2 > 0 && h2 + 16 <= u8.length && [d.getInt32(h2 + 4), d.getInt32(h2 + 8), d.getInt32(h2 + 12)].some(v => v > 0) || d.getInt32(56) > 0;
    if (RG_SKIP[type]) return { skip: RG_SKIP[type] };
    if (type === 1 && (sub === 1 || sub === 4)) return { skip: sub === 1 ? 'text' : 'picture' };
    if (path > 0) {
      const s = Array.from({ length: path }, (_, i) => d.getFloat32(64 + 4 * i)), f = rgFill(rgFlat(s));
      return f ? { region: rgShape(name, rgTrace(f.has, ...f.box)), pos } : { skip: 'empty' };
    }
    if (type === 1 || type === 2) {
      const w = right - left, h = bottom - top;
      return w > 0 && h > 0 ? {
        region: {
          name,
          shape: type === 1 ? 'box' : 'oval',
          x: left + w / 2,
          y: top + h / 2,
          half_width: w / 2,
          half_height: h / 2,
          angle: 0
        },
        pos,
        round: type === 1 && d.getInt16(54) > 0
      } : { skip: 'empty' };
    }
    if (![0, 7, 8].includes(type)) return { skip: 'unknown' };
    let n = d.getUint16(16);
    if (!n) n = d.getInt32(18);
    if (n < 3 || 64 + 4 * n > u8.length) return { skip: n < 3 ? 'empty' : 'damaged' };
    const fine = opt & 128 && ver >= 222 && 64 + 12 * n <= u8.length,
      P = Array.from({
        length: n
      }, (_, i) => fine ? [d.getFloat32(64 + 4 * n + 4 * i), d.getFloat32(64 + 8 * n + 4 * i)] : [left + Math.max(0, sh(64 + 2 * i)), top + Math.max(0, sh(64 + 2 * n + 2 * i))]);
    const slant = P.some((p, i) => {
        const q = P[(i || n) - 1];
        return p[0] !== q[0] && p[1] !== q[1];
      }),
      r = rgShape(name, [P]);
    if (slant) r.x += 1e-6; // a pixel center exactly on the outline counts as in ImageJ: inside at the right edge, outside at the left
    return { region: r, pos, spline: !!(opt & 1) };
  } catch (e) { return { skip: 'damaged' }; }
}
function rgRoiFile(o) {
  // {name, box:[left,top,right,bottom], oval} or {name, rings} -> an ImageJ ROI file
  const rings = o.rings,
    one = rings && rings.length === 1 && rings[0].length < 65536 ? rings[0] : null,
    path = rings && !one ? rings.reduce((a, r) => a + 3 * r.length + 1, 0) : 0;
  let b = o.box;
  if (rings) {
    b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const r of rings) for (const [x, y] of r) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  }
  const at = 64 + (one ? 4 * one.length : 4 * path),
    name = o.name,
    u8 = new Uint8Array(at + 64 + 2 * name.length),
    d = new DataView(u8.buffer);
  d.setUint32(0, 0x496f7574);
  d.setInt16(4, 227);
  u8[6] = one ? 8 : o.oval ? 2 : 1;
  [b[1], b[0], b[3], b[2]].forEach((v, i) => d.setInt16(8 + 2 * i, v));
  if (one) {
    d.setUint16(16, one.length);
    one.forEach(([x, y], i) => {
      d.setInt16(64 + 2 * i, x - b[0]);
      d.setInt16(64 + 2 * one.length + 2 * i, y - b[1]);
    });
  }
  if (path) {
    d.setInt32(36, path);
    let q = 64;
    const put = v => {
      d.setFloat32(q, v);
      q += 4;
    };
    for (const r of rings) {
      r.forEach(([x, y], i) => {
        put(i ? 1 : 0);
        put(x);
        put(y);
      });
      put(4);
    }
  }
  d.setInt32(60, at);
  d.setInt32(at + 16, at + 64);
  d.setInt32(at + 20, name.length);
  for (let i = 0; i < name.length; i++) d.setUint16(at + 64 + 2 * i, name.charCodeAt(i));
  return u8;
}
if(typeof module!=='undefined')module.exports={rgUnzip,rgZip,rgPng,rgTrace,rgShape,rgMask,rgFill,rgRoi,rgRoiFile,RG_MAX};
