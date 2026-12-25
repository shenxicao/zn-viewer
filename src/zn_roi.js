/* ================= fluorescence intensity over time in regions of interest (ROIs) ================= */
// Draw ROIs on the image, optionally let each one follow a moving cell, and measure the mean raw pixel value inside it in every
// time point. Derived traces: background-subtracted, bleaching-corrected (line fitted to the baseline), ΔF/F0 and channel ratio.
// Measurements always use the values stored in the file: display scaling and the "looks only" photobleaching correction never enter.
const RI_COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']; // categorical order, checked for color-blind separation on this dark surface
const RI_BG_COLOR = '#aab1ba';
const RI = {
  rois: [], sel: null, shape: ['ellipse', 'rect', 'poly'].includes(store.get('riShape')) ? store.get('riShape') : 'ellipse', show: true, act: null, path: null, node: null, corrupt: false, warned: false,
  res: null, busy: false, cancel: false, stale: false, token: 0, open: false, hover: -1,
  metric: 'dff', ch: 0, den: 1, bgSub: true, bgMode: 'roi', detrend: false, base: null, baseAuto: true, f0Mode: 'first', ref: -1, delay: 0, mark: 'off', sig: -1, plotH: clamp(+store.get('riPlotH', 300) || 300, 120, 2000), big: false,
  only: store.get('riOnly') !== false, stack: null, filling: null, fullMax: 1.5e9, binMax: 2.2e9, /* stack: the measured movie kept in memory for live re-measuring (1.3) */ sigStrip: store.get('riSigStrip') !== false, view: ['stacked', 'raster'].includes(store.get('riView')) ? store.get('riView') : 'overlay', xr: null, rowsG: null, sigView: store.get('riSigView') === 'values' ? 'values' : 'blocks', sigShow: null, readout: store.get('riReadout') !== false, // live readout (ZN Viewer 1.1)
};
const riFix1 = v => Math.round(v * 100) / 100;
function riColor(r) { return r.bg ? RI_BG_COLOR : RI_COLORS[r.slot % RI_COLORS.length]; }
function riPose(r, t) {
  // where the ROI is in time point t
  if (r.fix && t === r.fix.t) return r.fix;
  const p = r.track && r.track.pos[t];
  return p ? { cx: p[0], cy: p[1], ang: p[2] } : { cx: r.cx, cy: r.cy, ang: r.ang };
}
function riSetPose(r, t, np) { // the user moved or turned the ROI in time point t
  if (r.fix) { r.fix = { t: r.fix.t, cx: np.cx, cy: np.cy, ang: np.ang }; return; }
  if (r.track) { // followed: shift it the same way in every time point (measured in the ROI's own frame, so it stays on the same part of the cell)
    const o = riPose(r, t), dA = np.ang - o.ang, a = -o.ang * Math.PI / 180, dx = np.cx - o.cx, dy = np.cy - o.cy, lu = dx * Math.cos(a) - dy * Math.sin(a), lv = dx * Math.sin(a) + dy * Math.cos(a);
    trackIds.delete(r.track);
    for (const p of r.track.pos) { if (!p) continue; const b = p[2] * Math.PI / 180; p[0] += lu * Math.cos(b) - lv * Math.sin(b); p[1] += lu * Math.sin(b) + lv * Math.cos(b); p[2] += dA; }
  }
  r.cx = np.cx; r.cy = np.cy; r.ang = np.ang;
}
function riRadius(r) {
  if (r.shape === 'poly') {
    let m = 0;
    for (const p of r.pts) m = Math.max(m, Math.hypot(p[0], p[1]));
    return m;
  }
  return r.shape === 'rect' ? Math.hypot(r.rx, r.ry) : Math.max(r.rx, r.ry);
}
function riRings(r) {
  let s = 0;
  return r.rings ? r.rings.map(n => [s, s += n]) : [[0, r.pts.length]];
} // [first, end) in pts of every outline of a freehand region; one from a mask can have holes and separate parts
function riInside(r, u, v) {
  // (u, v): a point in the ROI's own frame (origin at its center, not turned)
  // ellipse: (u / rx)^2 + (v / ry)^2 <= 1
  if (r.shape === 'ellipse') return u * u / (r.rx * r.rx) + v * v / (r.ry * r.ry) <= 1;
  if (r.shape === 'rect') return Math.abs(u) <= r.rx && Math.abs(v) <= r.ry;
  // outline: a ray to one side crosses the edge an odd number of times when the point is inside (even-odd rule)
  let inside = false;
  const P = r.pts;
  for (const [s, e] of riRings(r)) for (let i = s, j = e - 1; i < e; j = i++) {
    const xi = P[i][0], yi = P[i][1], xj = P[j][0], yj = P[j][1];
    if (yi > v !== yj > v && u < (xj - xi) * (v - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function riPixels(r, pose, h) {
  // indexes (into a stored plane) of the pixels whose centers lie inside the ROI
  const R = riRadius(r) + 1, a = -pose.ang * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), out = [];
  const x0 = Math.max(0, Math.floor(pose.cx - R)),
    x1 = Math.min(h.nx - 1, Math.ceil(pose.cx + R)),
    y0 = Math.max(0, Math.floor(pose.cy - R)),
    y1 = Math.min(h.ny - 1, Math.ceil(pose.cy + R));
  // a pixel belongs to the region when its center (x + 0.5, y + 0.5) lies inside it
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - pose.cy, row = (h.flipY ? h.ny - 1 - y : y) * h.nx;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - pose.cx;
      if (riInside(r, dx * cs - dy * sn, dx * sn + dy * cs)) out.push(row + x);
    }
  }
  return out;
}
/* ---------- movie kept in memory; big movies are kept averaged over b x b pixels (1.8) ---------- */
function riBig(h) { return h.nt * h.nw * h.planeBytes >= RI.fullMax; } // too big to keep whole at full size
function riCrop(h) { // the part of a big movie kept in memory: the drawn detection area (and any ROIs), or the whole image
  if (!SD.area) return { x0: 0, y0: 0, x1: h.nx, y1: h.ny };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of SD.area) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  for (const r of RI.rois) { const R = riRadius(r); for (let t = 0; t < (r.track ? h.nt : 1); t++) { const p = riPose(r, t); x0 = Math.min(x0, p.cx - R); y0 = Math.min(y0, p.cy - R); x1 = Math.max(x1, p.cx + R); y1 = Math.max(y1, p.cy + R); } }
  const m = 16; return { x0: clamp(Math.floor(x0) - m, 0, h.nx), y0: clamp(Math.floor(y0) - m, 0, h.ny), x1: clamp(Math.ceil(x1) + m, 0, h.nx), y1: clamp(Math.ceil(y1) + m, 0, h.ny) };
}
function riBinFor(h, c) { // pixels averaged (b x b) so the kept part fits in RI.binMax; 0 when it cannot
  c = c || riCrop(h); const bpp = Math.max(1, h.planeBytes / (h.nx * h.ny)), W = c.x1 - c.x0, H = c.y1 - c.y0;
  for (let b = 1; b <= 16; b++) if (h.nt * h.nw * Math.floor(W / b) * Math.floor(H / b) * bpp <= RI.binMax) return b; return 0;
}
function riBin(a, h, b, nxb, nyb, x0 = 0, y0 = 0) {
  // b x b mean of the part from (x0, y0), stored the right way up (flipY already applied)
  const C = a.BYTES_PER_ELEMENT === 1 ? Uint8Array : a instanceof Uint16Array ? Uint16Array : Float32Array,
    out = new C(nxb * nyb),
    acc = new Float64Array(nxb),
    k = 1 / (b * b),
    rnd = C !== Float32Array;
  // mean of b x b pixels; whole numbers are rounded
  for (let by = 0; by < nyb; by++) {
    acc.fill(0);
    for (let dy = 0; dy < b; dy++) {
      const y = y0 + by * b + dy, src = (h.flipY ? h.ny - 1 - y : y) * h.nx + x0;
      for (let bx = 0, o = src; bx < nxb; bx++, o += b) {
        let s = 0;
        for (let dx = 0; dx < b; dx++) s += a[o + dx];
        acc[bx] += s;
      }
    }
    const row = by * nxb;
    for (let bx = 0; bx < nxb; bx++) {
      const v = acc[bx] * k;
      out[row + bx] = rnd ? Math.round(v) : v;
    }
  }
  return out;
}
function riFS() { return riStackOk() && RI.stack.fill ? RI.stack : null; } // the kept part of a big movie, when there is one
function riCovers(st, r) { // whole ROI (at every time point) inside the kept part
  if (!st || !st.fill) return true; const R = riRadius(r) + 1, X1 = st.ox + st.nx * st.b, Y1 = st.oy + st.ny * st.b;
  for (let t = 0; t < (r.track ? S.h.nt : 1); t++) { const p = riPose(r, t); if (p.cx - R < st.ox || p.cy - R < st.oy || p.cx + R > X1 || p.cy + R > Y1) return false; } return true;
}
/* ---------- decoding big compressed movies on several CPU cores (ZN 1.10) ---------- */
const RI_WORKER = `
${sdPct.toString()}
let cachedMasks;
const histogram = new Uint32Array(65536);
self.onmessage = e => { const m = e.data; try {
  if ('fixed' in m){cachedMasks=m.fixed;return;}
  let d = m.raw; if (m.comp === 5) d = zstd(d); else if (m.comp === 6) { const hs = d[0]; let hilo = false; if (hs === 3 && d[1] === 1) hilo = (d[2] & 1) === 1; else if (hs !== 1) throw new Error('Unknown Zstd header in the CZI file.'); d = zstd(d.subarray(hs), hilo); }
  const bps = m.bps, n = m.W * m.H; if (d.byteOffset % bps) d = d.slice(); if (d.length < n * bps) throw new Error('A CZI sub-block is shorter than expected.');
  const a = bps === 1 ? d : bps === 2 ? new Uint16Array(d.buffer, d.byteOffset, n) : new Float32Array(d.buffer, d.byteOffset, n);
  if (m.full) { // the whole plane, with what is needed to show it: how often each value occurs and, for playback, a b x b mean
    const o = a.byteLength === a.buffer.byteLength ? a : a.slice(), count = bps < 4 ? new Uint32Array(m.lut) : null; if (count) for (let i = 0, k = m.off; i < n; i++) count[o[i] + k]++;
    const q = m.q > 1 && bps < 4 ? m.q : 0, w = q && Math.floor(m.W / q), h = q && Math.floor(m.H / q), small = q ? new o.constructor(w * h) : null, k = 1 / (q * q);
    for (let y = 0, j = 0; y < h; y++) for (let x = 0, r = y * q * m.W; x < w; x++, r += q) { let s = 0; for (let v = 0, e = r; v < q; v++, e += m.W) for (let u = 0; u < q; u++) s += o[e + u]; small[j++] = s * k; }
    self.postMessage({ id: m.id, out: o, count, small, q }, [o.buffer].concat(count ? [count.buffer] : [], small ? [small.buffer] : [])); return; }
  if (m.masks) {
    const means=cachedMasks.map((fixed,index)=>{
      const indices=fixed||m.masks[index];
      let sum=0; for(const i of indices) sum+=a[i];
      return indices.length ? sum/indices.length : NaN;
    });
    self.postMessage({id:m.id,means,p2:sdPct(a,2,histogram)});
    return;
  }
  const b = m.b, nxb = m.nxb, nyb = m.nyb, C = bps === 1 ? Uint8Array : bps === 2 ? Uint16Array : Float32Array, out = new C(nxb * nyb), acc = new Float64Array(nxb), k = 1 / (b * b), rnd = C !== Float32Array;
  for (let by = 0; by < nyb; by++) { acc.fill(0);
    for (let dy = 0; dy < b; dy++) { const src = (m.y0 + by * b + dy) * m.W + m.x0; for (let bx = 0, o = src; bx < nxb; bx++, o += b) { let s = 0; for (let dx = 0; dx < b; dx++) s += a[o + dx]; acc[bx] += s; } }
    const row = by * nxb; for (let bx = 0; bx < nxb; bx++) { const v = acc[bx] * k; out[row + bx] = rnd ? Math.round(v) : v; } }
  self.postMessage({ id: m.id, out, p2: sdPct(a, 2, histogram) }, [out.buffer]);
} catch (err) { self.postMessage({ id: m.id, err: String(err && err.message || err) }); } };`;
let RI_POOL;
function riPool() { // a few workers that decompress and average planes; null when workers cannot be made
  if (RI_POOL !== undefined) return RI_POOL; RI_POOL = null;
  try {
    const sc = [...document.scripts].find(x => x.textContent.includes('/* fzstd 0.1.1')); if (!sc) return null;
    const url = URL.createObjectURL(new Blob([sc.textContent + '\n' + RI_WORKER], { type: 'text/javascript' })), n = clamp((navigator.hardwareConcurrency || 4) - 2, 2, 8);
    const P = { n, ws: [], idle: [], queue: [], cb: new Map(), id: 0 };
    const pump = () => { while (P.idle.length && P.queue.length) { const w = P.idle.pop(), j = P.queue.shift(); w.job = j.msg.id; w.postMessage(j.msg, j.tr); } };
    for (let i = 0; i < n; i++) { const w = new Worker(url); w.onmessage = e => { const f = P.cb.get(e.data.id); P.cb.delete(e.data.id); w.job = null; P.idle.push(w); pump(); if (f) e.data.err ? f.reject(new Error(e.data.err)) : f.resolve(e.data); };
      w.onerror = e => { e.preventDefault(); const f = P.cb.get(w.job); P.cb.delete(w.job); w.job = null; P.idle.push(w); pump(); if (f) f.reject(new Error(e.message || 'worker failed')); }; P.ws.push(w); P.idle.push(w); }
    P.run = (msg, tr, first) => new Promise((resolve, reject) => { msg.id = ++P.id; P.cb.set(msg.id, { resolve, reject }); P.queue[first ? 'unshift' : 'push']({ msg, tr }); pump(); }); // first: what is about to be shown
    P.fixed=fixed=>P.ws.forEach(w=>w.postMessage({fixed}));
    URL.revokeObjectURL(url);
    RI_POOL = P;
  } catch (e) { console.warn('ZN: no workers, decoding on one core', e); }
  return RI_POOL;
}
async function riFillStack(label) {
  // read a big movie once into memory, b x b averaged; shared by measuring, live curves and the maps
  if (riFS()) return RI.stack;
  const h = S.h, c = riCrop(h), b = riBinFor(h, c);
  if (b < 1) return null;
  const key = riStackKey();
  if (RI.filling && RI.filling.h === h && RI.filling.key === key) return RI.filling.p;
  const epoch = RI.epoch;
  const run = async () => {
    const nt = h.nt,
      nw = h.nw,
      nxb = Math.floor((c.x1 - c.x0) / b),
      nyb = Math.floor((c.y1 - c.y0) / b),
      proj = S.proj ? PC.mode : null,
      z = S.z,
      z0 = PC.z0,
      z1 = PC.z1,
      p = Array.from({ length: nw }, () => new Array(nt)),
      ws = [...Array(nw).keys()],
      t0 = performance.now();
    let last = t0;
    const p2 = Array.from({ length: nw }, () => new Float64Array(nt)), hist = new Uint32Array(65536);
    function storeFrame(a, w, t) {
      p2[w][t] = sdPct(a, 2, hist);
      p[w][t] = riBin(a, h, b, nxb, nyb, c.x0, c.y0);
    }
    $('#busy').textContent = 'Reading the movie into memory (once)…';
    $('#busy').style.display = 'block';
    const pool = !proj && h.rawPlane && h.flipY !== true ? riPool() : null;
    let done = 0, next = 0;
    const show = () => {
      if (performance.now() - last < 150) return;
      last = performance.now();
      const el = (last - t0) / 1000, left = done > 4 ? el / done * (nt - done) : NaN;
      $('#busy').style.display = 'block';
      $('#busy').textContent = `Reading the movie into memory (once): ${Math.round(100 * done / nt)}%` + (isFinite(left) ? ` · about ${left > 90 ? Math.round(left / 60) + ' min' : Math.max(1, Math.round(left)) + ' s'} left` : '');
      $('#riStatus').textContent = `${label || 'Loading the movie'}: keeping ${c.x1 - c.x0 < h.nx || c.y1 - c.y0 < h.ny ? 'the drawn area' : 'it'} in memory${b > 1 ? `, ${b}×${b} pixels averaged` : ' at full size'}… ${Math.round(100 * done / nt)}%`;
    };
    const one = async t => {
      if (pool) {
        for (const w of ws) {
          const sec = h.sec(w, z, t), rp = await h.rawPlane(sec);
          if (rp) {
            const result = await pool.run({
              raw: rp.raw,
              comp: rp.comp,
              bps: rp.bps,
              W: rp.W,
              H: rp.H,
              b,
              nxb,
              nyb,
              x0: c.x0,
              y0: c.y0
            }, [rp.raw.buffer]);
            p[w][t] = result.out;
            p2[w][t] = result.p2;
          } else {
            const [a] = await readSections(h, [sec]);
            storeFrame(a, w, t);
          }
        }
      } else {
        let planes;
        if (proj) {
          planes = [];
          for (const w of ws) planes.push(await projectSections(h, w, t, proj, z0, z1));
        } else planes = await readSections(h, ws.map(w => h.sec(w, z, t)));
        planes.forEach((a, w) => { storeFrame(a, w, t); });
      }
      if (epoch !== RI.epoch || S.h !== h || riStackKey() !== key || XP.cancel) throw new Error('the image changed');
      done++;
      show();
    };
    const lanes = pool ? pool.n + 2 : 1;
    await Promise.all(Array.from({ length: lanes }, async () => {
      while (next < nt) {
        const t = next++;
        await one(t);
        if (!pool) await new Promise(r => setTimeout(r));
      }
    }));
    $('#busy').textContent = 'Loading…';
    $('#busy').style.display = 'none';
    RI.stack = {
      h,
      key,
      p,
      p2,
      b,
      nx: nxb,
      ny: nyb,
      ox: c.x0,
      oy: c.y0,
      fill: true,
      part: c.x1 - c.x0 < h.nx || c.y1 - c.y0 < h.ny
    };
    return RI.stack;
  };
  const pr = run().finally(() => {
    if (/^Reading the movie/.test($('#busy').textContent)) {
      $('#busy').textContent = 'Loading…';
      $('#busy').style.display = 'none';
    }
    if (RI.filling && RI.filling.p === pr) RI.filling = null;
  });
  RI.filling = { h, key, p: pr };
  return pr;
}
function riPixelsB(r, pose, st) {
  // like riPixels, on the b x b averaged grid: the bins whose centers lie inside the ROI
  const b = st.b,
    ox = st.ox || 0,
    oy = st.oy || 0,
    R = riRadius(r) + b,
    a = -pose.ang * Math.PI / 180,
    cs = Math.cos(a),
    sn = Math.sin(a),
    out = [];
  const x0 = Math.max(0, Math.floor((pose.cx - ox - R) / b)),
    x1 = Math.min(st.nx - 1, Math.ceil((pose.cx - ox + R) / b)),
    y0 = Math.max(0, Math.floor((pose.cy - oy - R) / b)),
    y1 = Math.min(st.ny - 1, Math.ceil((pose.cy - oy + R) / b));
  for (let y = y0; y <= y1; y++) {
    const dy = oy + (y + 0.5) * b - pose.cy;
    for (let x = x0; x <= x1; x++) {
      const dx = ox + (x + 0.5) * b - pose.cx;
      if (riInside(r, dx * cs - dy * sn, dx * sn + dy * cs)) out.push(y * st.nx + x);
    }
  }
  if (!out.length && b > 1 && pose.cx >= ox && pose.cy >= oy && pose.cx < ox + st.nx * b && pose.cy < oy + st.ny * b) {
    const x = clamp(Math.floor((pose.cx - ox) / b), 0, st.nx - 1),
      y = clamp(Math.floor((pose.cy - oy) / b), 0, st.ny - 1);
    out.push(y * st.nx + x);
  } // an ROI smaller than one bin: its bin
  return out;
}
function riPx(r, pose, h, st) {
  return st && st.fill ? riPixelsB(r, pose, st) : riPixels(r, pose, h);
}
function riArea(r) {
  if (r.shape === 'ellipse') return Math.PI * r.rx * r.ry;
  if (r.shape === 'rect') return 4 * r.rx * r.ry;
  // shoelace formula: area = |sum(x1 y2 - x2 y1)| / 2
  let s = 0;
  const P = r.pts;
  for (const [a, b] of riRings(r)) for (let i = a, j = b - 1; i < b; j = i++) s += P[j][0] * P[i][1] - P[i][0] * P[j][1];
  return Math.abs(s) / 2;
}

/* ---------- record beside the image ---------- */
function riToFile(r,omit=false) {
  const o = { name: r.name, shape: r.shape === 'ellipse' ? 'oval' : r.shape === 'rect' ? 'box' : 'freehand', x: r.cx, y: r.cy, angle: r.ang, background: !!r.bg, color_slot: r.slot };
  if (r.shape === 'poly' && r.rings) { const [[, n], ...more] = riRings(r), P = r.pts.map(p => [p[0], p[1]]), a = P[0]; o.points = P.slice(0, n); o.outlines = r.rings.slice(); for (const [s, e] of more) o.points.push(a, ...P.slice(s, e), P[s]); if (more.length) o.points.push(a); } // joined by lines there and back, so that a version before 2.8.2 also reads the right shape
  else if (r.shape === 'poly') o.points = r.pts.map(p => [p[0], p[1]]); else { o.half_width = r.rx; o.half_height = r.ry; }
  const trk = t => ({ by: t.by, positions: t.pos.map(p => [p[0], p[1], p[2]]), match: Array.from(t.score, v => Math.round(v * 100) / 100) });
  if (r.from) o.imported_from = r.from;
  if (r.track&&omit!==true) o.followed = trk(r.track);
  if (r.trackPrev && r.track && omit!==true) o.followed_before_drift_correction = trk(r.trackPrev); // brought back when the drift correction is undone
  return o;
}
function riFromFile(o, h) {
  if (!o || !isFinite(+o.x) || !isFinite(+o.y)) return null;
  const r = { name: String(o.name || 'ROI'), shape: o.shape === 'box' ? 'rect' : o.shape === 'freehand' ? 'poly' : 'ellipse', cx: +o.x, cy: +o.y, ang: +o.angle || 0, bg: !!o.background, slot: +o.color_slot || 0, track: null, fix: null };
  if (r.shape === 'poly') { if (!Array.isArray(o.points) || o.points.length < 3) return null; r.pts = o.points.map(p => [+p[0], +p[1]]); r.rx = r.ry = 0; const g = o.outlines, n = Array.isArray(g) && g.length > 1 && g.every(k => k > 2) ? g.reduce((a, b) => a + b, 0) : 0; if (n && (r.pts.length === n || r.pts.length === n + 2 * g.length - 1)) { if (r.pts.length > n) { const P = r.pts, out = P.slice(0, g[0]); let q = g[0]; for (const k of g.slice(1)) { out.push(...P.slice(q + 1, q + 1 + k)); q += k + 2; } r.pts = out; } r.rings = g.slice(); } } else { r.rx = Math.max(0.5, +o.half_width || 1); r.ry = Math.max(0.5, +o.half_height || 1); }
  const trk = f => f && Array.isArray(f.positions) && f.positions.length === h.nt ? { by: String(f.by || ''), pos: f.positions.map(p => [+p[0], +p[1], +p[2] || 0]), score: Float32Array.from(f.match || new Array(h.nt).fill(1)) } : null;
  if (o.imported_from) r.from = String(o.imported_from);
  r.track = trk(o.followed); if (r.track) r.trackPrev = trk(o.followed_before_drift_correction);
  return r;
}
function riResetCache() {
  RI.epoch = (RI.epoch || 0) + 1;
  RI.stack = RI.filling = null;
  RI.stale = !!RI.res;
  RI.token++;
  sdInvalidate();
}
const riLive = () => RI.readout && !/^(3d|tracking)$/.test(document.body.dataset.ws); // live curve values belong to the Calcium workspace
function riLoad(node) {
  riResetCache(); SD.show=false; RI.picks = new Set(); RI.hot = null; RI.warned = false; RI.missing = false;
  znDefaults(); RI.bgSub = true; RI.bgMode = 'roi'; RI.window = 'each';
  RI.ch = 0; RI.den = 1; RI.pre = 5; RI.post = 3; RI.rest = null; RI.ref = -1; RI.delay = 0; RI.mark = 'off';
  RI.provenance = null; RI.emptySaved=false; RI.names = {}; RI.stims = []; RI.marking = false; RI.qc = null;
  RI.xr = null; SD.px = 0; SD.last = null; SD.area = null; SD.maps = null; SD.act = null; SD.mapCv = null; SD.areaMode = false; RI.stack = null; RI.heatCache = null; RI.filling = null; RI.token++; RI.rois = []; RI.sel = null; RI.act = null; RI.res = null; RI.stale = false; RI.node = node; RI.corrupt = false; RI.path = null; RI.base = null; RI.baseAuto = true; RI.f0Mode = store.get('riF0Mode', 'first') === 'each' ? 'each' : 'first'; RI.sig = -1; RI.hover = -1;
  const h = S.h;
  if (node && h) {
    if(h.setRest) h.setRest();
    RI.nameNo = false; stimAttach(h);
    RI.path = NATIVE && node.src.path ? node.src.path + znPosTag() + '.rois.json' : null;
    if (RI.ch >= h.nw) RI.ch = 0; if (RI.den >= h.nw || RI.den === RI.ch) RI.den = h.nw > 1 ? (RI.ch === 0 ? 1 : 0) : 0;
    { const sv = store.get('riSigShow'); RI.sigShow = Array.isArray(sv) && h.signals && sv.some(n => h.signals.some(g => g.name === n)) ? sv : null; }
    RI.sig = riDefaultSignal(h);
    if (RI.path) {
      const txt = dvn.readText(RI.path);
      if(txt==null && dvn.exists(RI.path)) { RI.corrupt=true; toast('Cannot read saved regions. Changes will not overwrite this record.'); }
      if (txt != null) {
        try {
          const j = JSON.parse(txt); RI.emptySaved=j.empty_regions===true; RI.rois = (j.rois || []).map(o => riFromFile(o, h)).filter(Boolean);
          const st = j.settings || {}; if (typeof st.baseline === 'string' && st.baseline) { RI.base = pcParseRange(st.baseline, h.nt); RI.baseAuto = !RI.base; } if (typeof st.subtract_background === 'boolean') RI.bgSub = st.subtract_background; if (typeof st.remove_bleaching_trend === 'boolean') RI.detrend = st.remove_bleaching_trend; if (Array.isArray(st.detection_area) && st.detection_area.length >= 3) SD.area = st.detection_area.map(q => [+q[0], +q[1]]); RI.bgMode = st.background_method === 'percentile2' ? 'p2' : 'roi';
          riRestoreSettings(st,h); node.rois = RI.rois.length > 0;
        } catch (e) { RI.corrupt = true; toast('The ROI record for this image could not be read, so it is left untouched and new ROIs will not be saved: ' + dvn.basename(RI.path), 9000); }
      }
    }
    if (!RI.rois.length && !RI.corrupt && !RI.emptySaved && h.zenRois && h.zenRois.length) { // no ROIs of ours yet: start from the ones drawn in ZEN (1.9)
      RI.rois = h.zenRois.map((o, i) => riFromFile(Object.assign({ color_slot: i }, o), h)).filter(Boolean);
      if (RI.rois.length) toastOk(`Loaded ${RI.rois.length} ROIs drawn in ZEN (R1–R${RI.rois.length}). They are saved beside the image only once you change them.`);
    }
    if (!RI.base) RI.base = riDefaultBase(h);
    if(RI.window!=='continuous' && RI.window!=='each' && !riEvents()[+RI.window]) RI.window='each';
  }
  if (!RI.rois.length) riPlotShow(false);
  riUI(); riPlot();
  edReset();
  if (RI.rois.length && h && h.nt > 1 && !XP.busy) riAutoMeasure(true);
}
function riSave() {
  if (!RI.path || RI.corrupt || !S.h) return; const h = S.h, node = RI.node;
  try {
    if (!RI.rois.length && !SD.area && !h.zenRois?.length && !RI.stims.length && !Object.keys(RI.names).length) { if (dvn.exists(RI.path)) dvn.remove(RI.path); node.rois = false; return; }
    const doc = {
      app: 'ZN_Viewer', version: ZN_VERSION, format: 1, image: node.name, position: h.np > 1 ? h.pos + 1 : undefined, width: h.nx, height: h.ny, timepoints: h.nt,
      pixel_size_um: h.dx > 0 ? [+h.dx.toFixed(5), +(h.dy || h.dx).toFixed(5)] : null, saved_by: dvn.user, saved: new Date().toISOString(),
      coordinates: 'x and y are the center of the ROI in pixels from the top-left corner of the image as displayed (same as ImageJ); angle is its clockwise turn in degrees; freehand points are relative to the center, before turning. For a followed ROI "positions" lists [x, y, angle] for every time point.',
      settings: riSettings(), empty_regions: !RI.rois.length || undefined, rois: RI.rois.map(r=>riToFile(r)),
    };
    dvn.writeText(RI.path, JSON.stringify(doc)); node.rois = true;
  } catch (e) { if (!RI.warned) { RI.warned = true; toast('Could not save the ROI record next to the image (is the folder read-only?): ' + e.message, 9000); } }
}
function riChanged(keepRes) { edRecord(); if(keepRes && RI.res && !RI.stale) RI.res.signature=xpSignature(); if (RI.busy && !RI.following) { RI.cancel = true; RI.again = true; keepRes = false; } if (!keepRes) RI.stale = !!RI.res; riSave(); riUI(); draw(); if (!keepRes) riAutoMeasure(); else riPlot(); }

/* ---------- stimulus and baseline ---------- */
function riDefaultSignal(h) { // the recorded signal that looks like the stimulus, or -1
  if (!h.signals?.length) return -1; const i = h.signals.findIndex(g => g.multi || g.stim); return i >= 0 ? i : h.signals.findIndex(g => /\b(ao|do|ttl|stim|valve|trig|led|dev\d)/i.test(g.name) && !/coord|drive|temp|pfs|offset/i.test(g.name));
}
function riSignal() { const h = S.h; return h && h.signals && RI.sig >= 0 ? h.signals[RI.sig] || null : null; }
function riStimOn(t) { const g = riSignal(), h = S.h; if (!g) return false; const v = h.signalAt(g, t); return v > (g.lo + g.hi) / 2; }
function riStimSpans() { // [first, last] time points of each stretch where the recorded signal is high
  const h = S.h, out = []; if (!h || !riSignal()) return out; let a = -1;
  for (let t = 0; t < h.nt; t++) { const on = riStimOn(t); if (on && a < 0) a = t; if (!on && a >= 0) { out.push([a, t - 1]); a = -1; } } if (a >= 0) out.push([a, h.nt - 1]);
  return out;
}
function riDefaultBase(h) { // the 5 s before the stimulus starts when the file records one; otherwise the first tenth of the movie
  if (h.nt < 2) return [0, 0];
  const sp = riStimSpans(), ft = pcFileTimes(h);
  if (sp.length && sp[0][0] > 0) { const on = sp[0][0]; let a = 0; if (ft) { while (a < on - 1 && ft.t[on] - ft.t[a] > (RI.pre || 5)) a++; } return [a, on - 1]; }
  if (h.phases && h.phases.length > 1 && h.phases[0] > 1) return [0, h.phases[0] - 1];
  return [0, Math.max(0, Math.min(h.nt - 2, Math.round(h.nt / 10) - 1, 19))];
}
const riBaseText = () => RI.base ? (RI.base[0] + 1) + '-' + (RI.base[1] + 1) : '';

/* ---------- measuring ---------- */
function riSrcText() { const h = S.h; return S.proj ? (PC.mode === 'avg' ? 'average' : 'maximum') + `-intensity projection of Z sections ${PC.z0 + 1}-${PC.z1 + 1}` : h.nz > 1 ? 'Z section ' + (S.z + 1) + ' of ' + h.nz : 'the single Z section'; }
function riAutoMeasure(force) { // small movies are re-measured by themselves after every change; big ones wait for the Measure button
  clearTimeout(riAutoMeasure._t); if(XP.busy)return; const h = S.h; if (!h || !RI.rois.length) { RI.res = null; riPlot(); riUI(); return; }
  const cost = h.nt * h.nw * h.planeBytes * (S.proj ? PC.z1 - PC.z0 + 1 : 1);
  const cached = riStackOk();
  if (cost > 400e6 && !force && !cached) { riUI(); riPlot(); return; }
  if (cost > 400e6 && force && !RI.res && !cached) { riUI(); return; }
  riAutoMeasure._t = setTimeout(() => riMeasure(true), force ? 0 : 350);
}
async function riMeasure(quiet, exact = false) {
  const h = S.h;
  if (!h || !RI.rois.length) return;
  if (RI.busy) {
    RI.again = true;
    RI.cancel = true;
    return;
  }
  const signature = xpSignature(),
    my = ++RI.token,
    rois = RI.rois.slice(),
    nt = h.nt,
    nw = h.nw,
    proj = S.proj ? PC.mode : null,
    z = S.z,
    z0 = PC.z0,
    z1 = PC.z1,
    src = riSrcText();
  const P2 = Array.from({ length: nw }, () => new Float64Array(nt)),
    p2buf = new Uint32Array(65536); // 2nd-percentile pixel of each frame (pipeline background)
  const F = rois.map(() => Array.from({ length: nw }, () => new Float64Array(nt))),
    N = rois.map(() => new Int32Array(nt)),
    fixed = [];
  let cache = riStackOk() ? RI.stack : null;
  if (cache && cache.fill && !rois.every(r => riCovers(cache, r))) {
    cache = null;
    RI.stack = null;
  } // an ROI left the part kept in memory: read it again
  if (exact && cache && cache.b > 1) cache = null;
  const streaming = exact && !cache && riBig(h);
  const keep = !cache && !riBig(h) ? Array.from({ length: nw }, () => new Array(nt)) : null, key = riStackKey();
  RI.busy = true;
  RI.cancel = false;
  RI.again = false;
  RI.streaming = streaming;
  riUI();
  if (streaming) {
    $('#busy').textContent = 'Measuring full resolution…';
    $('#busy').style.display = 'block';
  }
  if (!quiet && !cache) showBusy(true);
  let ok = false, last = performance.now();
  try {
    if (!cache && !streaming && riBig(h)) {
      cache = await riFillStack('Measuring');
      if (S.h !== h || my !== RI.token || RI.cancel) return;
    }
    rois.forEach((r, i) => { fixed[i] = r.track || r.fix ? null : riPx(r, riPose(r, 0), h, cache); });
    const ws = [];
    for (let w = 0; w < nw; w++) ws.push(w);
    const exactPool = streaming && !proj && h.rawPlane && !h.flipY ? riPool() : null;
    if (exactPool) {
      exactPool.fixed(fixed.map(v => v ? Int32Array.from(v) : null));
      let next = 0, done = 0, failed = false;
      const valid = () => !failed && S.h === h && my === RI.token && !RI.cancel;
      const lane = async () => {
        try {
          while (next < nt && valid()) {
            const t = next++;
            const masks = rois.map((r, i) => fixed[i] || riPixels(r, riPose(r, t), h));
            masks.forEach((px, i) => N[i][t] = px.length);
            for (const w of ws) {
              const sec = h.sec(w, z, t), rp = await h.rawPlane(sec);
              if (!valid()) return;
              if (rp) {
                const dynamic = masks.map((v, i) => fixed[i] ? null : Int32Array.from(v));
                const q = await exactPool.run({ ...rp, masks: dynamic }, [rp.raw.buffer]);
                P2[w][t] = q.p2;
                q.means.forEach((v, i) => F[i][w][t] = v);
              } else {
                const [a] = await readSections(h, [sec]);
                P2[w][t] = sdPct(a, 2, p2buf);
                masks.forEach((px, i) => F[i][w][t] = px.length ? px.reduce((sum, k) => sum + a[k], 0) / px.length : NaN);
              }
            }
            done++;
            if (valid()) $('#busy').textContent = $('#riStatus').textContent = 'Full resolution · ' + done + ' / ' + nt;
          }
        } catch (e) {
          failed = true;
          throw e;
        }
      };
      try { await Promise.all(Array.from({ length: exactPool.n }, lane)); } finally { exactPool.fixed(null); }
      if (!valid()) return;
    } else for (let t = 0; t < nt; t++) {
      let planes;
      if (cache) planes = cache.p.map(a => a[t]);
      else {
        if (proj) {
          planes = [];
          for (const w of ws) planes.push(await projectSections(h, w, t, proj, z0, z1));
        } else planes = await readSections(h, ws.map(w => h.sec(w, z, t)));
        if (keep) planes.forEach((a, w) => { keep[w][t] = a.slice(); });
      }
      if (S.h !== h || my !== RI.token || RI.cancel) return;
      for (let w = 0; w < nw; w++) P2[w][t] = cache?.p2 ? cache.p2[w][t] : sdPct(planes[w], 2, p2buf);
      rois.forEach((r, i) => {
        const px = fixed[i] || riPx(r, riPose(r, t), h, cache), n = px.length;
        N[i][t] = n;
        for (let w = 0; w < nw; w++) {
          const a = planes[w];
          // mean of the raw pixel values inside the region: F = sum / number of pixels
          let s = 0;
          for (let k = 0; k < n; k++) s += a[px[k]];
          F[i][w][t] = n ? s / n : NaN;
        }
      });
      if (performance.now() - last > 120) {
        $('#riStatus').textContent = `Measuring… ${Math.round(100 * (t + 1) / nt)}%`;
        if (streaming) $('#busy').textContent = $('#riStatus').textContent;
        await new Promise(r => setTimeout(r));
        last = performance.now();
        if (S.h !== h || my !== RI.token || RI.cancel) return;
      }
    }
    const ft = pcFileTimes(h);
    if (signature !== xpSignature() || key !== riStackKey()) return;
    RI.res = {
      nt,
      nw,
      key,
      signature,
      epoch: RI.epoch,
      src: src + (cache && cache.fill ? (cache.b > 1 ? `, averaged over ${cache.b}×${cache.b} pixels` : '') + ` (the movie is too big to keep in memory whole at full size${cache.part ? '; only the drawn detection area is kept' : ''})` : ''),
      bin: cache ? cache.b || 1 : 1,
      proj: !!proj,
      z,
      times: ft ? ft.t.slice() : null,
      timeSrc: ft ? ft.src : '',
      p2: P2,
      rois: rois.map((r, i) => ({ r, F: F[i], N: N[i] }))
    };
    if (keep) RI.stack = { h, key, p: keep, p2: P2 };
    RI.stale = false;
    ok = true;
    if (!RI.open && nt > 1) riPlotShow(true);
  } catch (e) {
    if (RI.cancel || XP.cancel) return false;
    console.error(e);
    toast('Could not measure: ' + e.message, 8000);
  } finally {
    if (streaming) $('#busy').textContent = 'Loading…';
    RI.streaming = false;
    RI.busy = false;
    RI.cancel = false;
    showBusy(false);
    riUI();
    riPlot();
    if (S.h === h) draw(); /* the values on the image */
    if (RI.again && S.h === h) {
      RI.again = false;
      riAutoMeasure(true);
    }
  }
  return ok;
}
function riStackKey() { return (S.h?.pos || 0) + '/' + (S.proj ? PC.mode + ':' + PC.z0 + '-' + PC.z1 : 'z' + S.z); }
function riStackOk() { const st = RI.stack; return !!(st && st.h === S.h && st.key === riStackKey()); }
function riLiveMeasure(r) { // re-measure one ROI from the movie kept in memory: fast enough to follow the mouse
  const h = S.h, res = RI.res; if (!h || !res || RI.stale || res.bin !== (RI.stack?.b || 1) || !riStackOk() || !RI.rois.includes(r) || !riCovers(RI.stack, r)) return false; const st = RI.stack, nt = res.nt, nw = res.nw;
  let x = res.rois.find(q => q.r === r); if (!x) { x = { r, F: Array.from({ length: nw }, () => new Float64Array(nt)), N: new Int32Array(nt) }; res.rois.push(x); }
  const fixed = r.track || r.fix ? null : riPx(r, riPose(r, 0), h, st);
  for (let t = 0; t < nt; t++) { const px = fixed || riPx(r, riPose(r, t), h, st), n = px.length; x.N[t] = n; for (let w = 0; w < nw; w++) { const a = st.p[w][t]; let s = 0; for (let k = 0; k < n; k++) s += a[px[k]]; x.F[w][t] = n ? s / n : NaN; } }
  res.signature=xpSignature(); return true;
}
function riLiveSched(r) { // at most once per screen refresh
  const first = !riLiveSched.r; riLiveSched.r = r; if (!first) return;
  requestAnimationFrame(() => { const q = riLiveSched.r; riLiveSched.r = null; if (riLiveMeasure(q)) { q.live = true; if (!RI.open) riPlotShow(true); riPlot(); draw(); } });
}
function riBgTrace(w) {
  // mean of the background ROI(s) in channel w, per time point (or the 2nd-percentile pixel of each frame); null when there is none
  if (RI.bgMode === 'p2') return RI.res && RI.res.p2 ? RI.res.p2[w] : null;
  const res = RI.res, bgs = res ? res.rois.filter(x => x.r.bg && RI.rois.includes(x.r)) : [];
  if (!bgs.length) return null;
  // background B(t) = mean of the regions ticked bkg, frame by frame
  const out = new Float64Array(res.nt);
  for (let t = 0; t < res.nt; t++) {
    let s = 0;
    for (const b of bgs) s += b.F[w][t];
    out[t] = s / bgs.length;
  }
  return out;
}
// The order is fixed: background, reference channel, trend. Then F0. Steps that are off do nothing.
function riRefOn(w){return RI.ref>=0&&RI.ref<(RI.res?.nw||0)&&RI.ref!==w;}
function riProcess(x, w, apply = true, useRef = true) {
  const less = c => {
    const bg = RI.bgSub && !x.r.bg ? riBgTrace(c) : null;
    return Float64Array.from(x.F[c], (v, i) => v - (bg ? bg[i] : 0));
  };
  const plain = less(w),
    ref = useRef && riRefOn(w) && !x.r.bg ? less(RI.ref) : null,
    input = ref ? znReference(plain, ref) : plain;
  const mode = apply ? riMode() : 'off';
  return {
    plain,
    ref,
    ...znCorrect(input, RI.res.times, RI.base, mode, ['rest', 'exp'].includes(mode) ? riRest() : []),
    input
  };
}
function riCorrected(x, w) {
  return riProcess(x, w).values;
}
function riF0(tr) {
  if (!RI.base) return NaN;
  // F0 = mean of the baseline frames
  let s = 0, n = 0;
  for (let t = RI.base[0]; t <= Math.min(RI.base[1], tr.length - 1); t++) if (isFinite(tr[t])) {
    s += tr[t];
    n++;
  }
  return n ? s / n : NaN;
}
function riSeries(x, metric, w, den) {
  // the numbers plotted or saved for one ROI
  const res = RI.res, nt = res.nt;
  if (metric === 'raw') return x.F[w];
  const c = riCorrected(x, w);
  if (metric === 'bgsub') return c;
  const out = new Float64Array(nt);
  // ratio = F1 / F2, both after background subtraction
  if (metric === 'ratio') {
    const c = riProcess(x, w, true, false).values, d = riProcess(x, den, true, false).values;
    for (let t = 0; t < nt; t++) out[t] = d[t] !== 0 ? c[t] / d[t] : NaN;
    return out;
  }
  // dF/F0 (%) = 100 (F - F0) / F0, with a new F0 before every stimulus, or one F0 for the whole recording
  const ev = riLocalEvents();
  if (ev) {
    const f = znLocalF0(c, ev).f0;
    for (let t = 0; t < nt; t++) out[t] = f[t] > 0 ? 100 * (c[t] - f[t]) / f[t] : NaN;
    return out;
  }
  const f0 = riF0(c);
  for (let t = 0; t < nt; t++) out[t] = f0 > 0 ? 100 * (c[t] - f0) / f0 : NaN;
  return out;
}
const RI_METRIC = { dff: 'ΔF/F0 (%)', bgsub: 'Mean, corrected', raw: 'Mean, raw', ratio: 'Ratio' };
function riMetricNote() {
  const hasBg = !!(RI.res && riBgTrace(0)), parts = [];
  if (RI.metric === 'raw') return 'mean raw pixel value in the ROI';
  if (RI.bgSub && hasBg) parts.push(RI.bgMode === 'p2' ? '2nd-percentile pixel of each frame subtracted' : 'background ROI subtracted'); if(riRefOn(RI.ch)&&RI.metric!=='ratio')parts.push('divided by '+chanDesc(S.ch[RI.ref],RI.ref)+' (ΔR/R0)'); if(RI.detrend){
    const target=RI.res?.rois.find(x=>x.r===RI.sel)||RI.res?.rois[0];
    const note=target&&riProcess(target,RI.ch).status;
    parts.push(note?.startsWith('Skipped')?note:'trend '+riMode());
  }
  if (RI.metric === 'dff') parts.push(riF0Text());
  return parts.join('; ') || 'mean raw pixel value in the ROI (no background subtracted)';
}

/* ---------- table ---------- */
function riTable() {
  const res = RI.res, h = S.h; if (!res) return null; const g = riSignal(), cols = [], rows = [], name = c => chanDesc(c, c.i).replace(/ — /, ' ').replace(/[,\t]/g, ' ');
  cols.push({ k: 'time_point', f: t => t + 1 }); if (res.times) cols.push({ k: 'time_s', f: t => +res.times[t].toFixed(4) });
  if (g) cols.push({ k: (g.name + (g.unit ? ' [' + g.unit + ']' : '')).replace(/[,\t]/g, ' '), f: t => +(+h.signalAt(g, t)).toPrecision(6) });
  if (g) { const at = riLabelAt(); cols.push({ k: 'stimulus_label', f: t => riCsvCell(at(t)) }); }
  const hasBg = !!riBgTrace(0), multi = res.nw > 1, live = res.rois.filter(x => RI.rois.includes(x.r)), num = v => isFinite(v) ? +v.toPrecision(7) : '';
  for (const x of live) for (const c of S.ch) {
    const w = c.i, tag = x.r.name.replace(/[,\t]/g, ' ') + (multi ? ' | ' + name(c) : '');
    cols.push({ k: tag + ' | mean', f: t => num(x.F[w][t]) });
    if (x.r.bg) continue;
    if ((RI.bgSub && hasBg) || RI.detrend || riRefOn(w)) { const cr = riCorrected(x, w); cols.push({ k: tag + ' | ' + [RI.bgSub && hasBg ? 'minus background' : '', riRefOn(w) ? 'divided by reference ch' + (RI.ref + 1) : '', RI.detrend ? 'trend mode '+riMode() : ''].filter(Boolean).join(', '), f: t => num(cr[t]) }); }
    if (res.nt > 1) { const d = riSeries(x, 'dff', w); cols.push({ k: tag + ' | dF/F0 (%)', f: t => num(d[t]) }); }
  }
  if (multi && RI.metric === 'ratio') for (const x of live) { if (x.r.bg) continue; const q = riSeries(x, 'ratio', RI.ch, RI.den); cols.push({ k: x.r.name.replace(/[,\t]/g, ' ') + ' | ratio ' + name(S.ch[RI.ch]) + ' / ' + name(S.ch[RI.den]), f: t => num(q[t]) }); }
  for (const x of live) { if (!x.r.track) continue; cols.push({ k: x.r.name + ' | x', f: t => riFix1(riPose(x.r, t).cx) }, { k: x.r.name + ' | y', f: t => riFix1(riPose(x.r, t).cy) }); }
  for (let t = 0; t < res.nt; t++) rows.push(cols.map(c => c.f(t)));
  return { head: cols.map(c => c.k), rows };
}
function riRecord(file) { // what was measured and how, for the lab notebook and for Methods
  const name = c => chanDesc(c, c.i).replace(/ — /, ' '), h = S.h, res = RI.res, node = S.openNode, L = [], g = riSignal(), hasBg = !!riBgTrace(0), um = h.dx > 0;
  L.push('ZN Viewer ' + ZN_VERSION + ' - record of an intensity measurement', '', 'Table:  ' + file, 'Saved:  ' + new Date().toString().replace(/ \(.*$/, ''), 'Source: ' + node.name + (h.np > 1 ? ' (' + h.posWord.toLowerCase() + ' ' + (h.pos + 1) + ' of ' + h.np + ')' : '') + `  (${h.fmt}; ${h.nx} x ${h.ny} px, ${h.nz} Z sections, ${h.nt} time points, ${h.nw} channels` + (um ? `; pixel size ${+h.dx.toFixed(4)} um` : '') + ')', '');
  L.push('Measured on: ' + res.src + '.', res.bin > 1 ? 'Fast preview: means of rounded integer blocks (unrounded for floats), selected by block center.' : 'Full resolution: pixel centers inside the ROI. No display adjustments.',
    'Analysis settings: ' + JSON.stringify(riSettings()), 'Raw columns never include background or bleaching corrections. The following settings describe derived values.');
  L.push('Time: ' + (res.times ? res.timeSrc + ' (seconds from the first time point).' : 'the file records no times; rows are numbered by time point.'));
  if (g) L.push((g.manual ? 'Stimulus column: marked by the user, not recorded by the microscope' : 'Stimulus column: the signal "' + g.name + '" recorded by the acquisition software with every frame') + (riStimSpans().length ? '; high during time points ' + riStimSpans().map(s => (s[0] + 1) + '-' + (s[1] + 1)).join(', ') : '') + '.');
  L.push(...riStimRecord());
  L.push('', 'Background: ' + (RI.bgSub && hasBg && RI.bgMode === 'p2' ? 'the 2nd-percentile pixel value of the whole frame (same channel and time point; camera offset plus diffuse light) was subtracted.' : RI.bgSub && hasBg ? 'the mean of the background ROI in the same channel and time point was subtracted.' : hasBg ? 'a background ROI was drawn but NOT subtracted.' : 'none subtracted (no background ROI).'));
  L.push('Reference channel: ' + (RI.ref >= 0 && RI.ref < h.nw ? name(S.ch[RI.ref]) + '. After background subtraction, every other channel was divided by the reference trace of the same ROI (scaled to its own mean), so dF/F0 below is dR/R0.' : 'none.'));
  L.push('Response windows: from ' + RI.delay + ' to ' + (RI.delay + RI.post) + (res.times ? ' s' : ' frames') + ' after stimulus onset and end, respectively. Onset times count from stimulus onset + ' + RI.delay + '.',
    'Marked responses: ' + riMarkText() + '.');
  L.push('Trace trend mode = '+riMode(), 'Event matrix trend mode = '+(RI.matrixTrend?riMode():'off'),
    'Onset = '+riLatencyText()+'. Sample SD from at least three baseline frames.',
    'Map SD = '+(SD.population?'population':'sample'), 'Settings = '+JSON.stringify(riSettings()));
  if(RI.detrend)for(const x of res.rois)if(RI.rois.includes(x.r))for(let w=0;w<res.nw;w++)
    L.push(x.r.name+' ch'+(w+1)+' trend fit = '+riProcess(x,w).status);
  if (res.nt > 1) L.push('dF/F0: 100 x (F - F0) / F0, after the steps above. ' + riF0Text() + '.' + (riLocalEvents() ? ' Each F0 applies from the start of its own window (or the end of the previous response window, if later) until the next one; frames before the first window use the first F0.' : ''));
  if (RI.provenance) L.push('Last detection: ' + JSON.stringify(RI.provenance));
  L.push(...qcRecord());
  L.push('', 'ROIs (center x, y in pixels from the top-left corner of the image as displayed):');
  for (const x of res.rois) {
    if (!RI.rois.includes(x.r)) continue; const r = x.r, a = riArea(r);
    L.push(`  ${r.name}${r.bg ? ' [background]' : ''}: ${r.shape === 'ellipse' ? 'oval' : r.shape === 'rect' ? 'box' : 'freehand outline'}` + (r.shape === 'poly' ? `, ${r.pts.length} points` : `, ${riFix1(r.rx * 2)} x ${riFix1(r.ry * 2)} px`) + `, center ${riFix1(r.cx)}, ${riFix1(r.cy)}` + (r.ang ? `, turned ${riFix1(r.ang)} deg` : '') + `; ${x.N[0]} ${res.bin > 1 ? 'blocks' : 'pixels'}` + (um ? ` (${(a * h.dx * (h.dy || h.dx)).toFixed(2)} um2)` : ''));
    if (r.from) L.push('      imported from ' + r.from + '.');
    if (r.track) L.push('      followed through time (rigid template matching by normalized cross-correlation, as for the crop box): ' + r.track.by + '. Its position in every time point is in the x and y columns' + (RI.path ? ' and in ' + dvn.basename(RI.path) : '') + '.');
  }
  L.push('', 'The image file was not changed. Processing must be reported when these numbers are published; see ZN_Viewer_2.8_Methods_and_References.txt.');
  return L.join('\r\n') + '\r\n';
}
const riCsvCell = v => { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
async function riSaveCsv() {
  if (!S.h || !RI.rois.length) return; if (!await xpReady()) return;
  const tb = riTable(); if (!tb) return;
  const node = S.openNode, base = node.name.replace(/\.[^.]+$/, '') + znPosTag().replace('.', '_') + '_intensity.csv';
  const csv = '﻿' + [tb.head.map(riCsvCell).join(','), ...tb.rows.map(r => r.join(','))].join('\r\n') + '\r\n';
  if (!NATIVE) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = base; a.click(); return; }
  const dir = node.src.path ? dvn.dirname(node.src.path) : '';
  await qcSaturation(); const record=riRecord(base);
  let p = await dvn.saveDialog({ title: 'Save intensity table', defaultPath: dir ? dvn.join(dir, base) : base, filters: [{ name: 'CSV table (opens in Excel)', extensions: ['csv'] }] });
  if (!p) return; if (!/\.csv$/i.test(p)) p += '.csv';
  try { await dvn.writeText(p, csv); await dvn.writeText(p.replace(/\.csv$/i, '') + '_processing.txt', record.replace(base,dvn.basename(p))); toastOk('Saved ' + dvn.basename(p) + ' and its processing record.'); pvMake([p, pvBeside(p)]); } catch (e) { toast('Could not save: ' + e.message, 8000); }
}
async function riCopy() {
  if (!S.h || !RI.rois.length) return; if (!await xpReady()) return;
  const tb = riTable(); try { await navigator.clipboard.writeText([tb.head.join('\t'), ...tb.rows.map(r => r.join('\t'))].join('\n')); toastOk('Table copied — paste into Excel.'); } catch (e) { toast('Copy failed: ' + e.message); }
}

/* ---------- following a moving cell ---------- */
async function riFollow(all) {
  const h = S.h;
  if (!h || h.nt < 2 || RI.busy || PC.busy) return;
  const list = all ? RI.rois.filter(r => !r.bg) : RI.sel ? [RI.sel] : [];
  if (!list.length) {
    toast('Click an ROI first (or draw one), then follow it.');
    return;
  }
  const w = clamp(+$('#riTrkCh').value || 0, 0, h.nw - 1),
    t0 = S.t,
    proj = S.proj ? PC.mode : null,
    z = S.z,
    z0 = PC.z0,
    z1 = PC.z1,
    rotate = $('#riRot').checked;
  const plane = trkPlanes(h, w, z, proj, z0, z1), cacheImg = new Map();
  let room = list.length > 1 ? 6e8 : 0; // frames are kept for the next region, up to 600 MB
  PC.busy = true;
  RI.following = true;
  RI.cancel = false;
  pcUI();
  riUI();
  showBusy(true);
  try {
    for (let li = 0; li < list.length; li++) {
      const r = list[li],
        p0 = riPose(r, t0),
        R = riRadius(r),
        side = Math.max(32, Math.min(Math.min(h.nx, h.ny), 2 * R * 1.6 + 8));
      const box = { cx: p0.cx, cy: p0.cy, ang: p0.ang, w: side, h: side }, opt = trkDefaults(box);
      opt.rotate = rotate;
      if (!rotate) opt.maxTurn = 0;
      const getImg = async t => {
        if (S.h !== h || RI.cancel) return null;
        const k = t + ',' + opt.ds + ',' + opt.dsFine;
        let im = cacheImg.get(k);
        if (!im) {
          const a = await plane(t);
          im = trkImage(a, h.nx, h.ny, h.flipY, opt.ds);
          im.fine = trkImage(a, h.nx, h.ny, h.flipY, opt.dsFine);
          const b = im.d.byteLength + im.fine.d.byteLength;
          if (b < room) {
            room -= b;
            cacheImg.set(k, im);
          }
        }
        return im;
      };
      const fromFix = !!r.fix && !!r.track, total = fromFix ? h.nt - 1 - t0 : h.nt - 1;
      let done = 0, lastP = performance.now();
      const prog = () => {
        done++;
        if (performance.now() - lastP > 150) {
          lastP = performance.now();
          $('#riStatus').textContent = `Following ${r.name}… ${Math.round(100 * done / Math.max(1, total))}%`;
        }
        return !RI.cancel && S.h === h;
      };
      const fwd = await trkFollow(getImg, box, t0, h.nt - 1, opt, prog),
        back = fromFix || t0 === 0 ? null : await trkFollow(getImg, box, t0, 0, opt, prog);
      if (S.h !== h || RI.cancel) {
        if (S.h === h) toast('Following was cancelled.');
        return;
      }
      const pos = new Array(h.nt), score = new Float32Array(h.nt).fill(1);
      if (fromFix) for (let t = 0; t < t0; t++) {
        pos[t] = r.track.pos[t];
        score[t] = r.track.score[t];
      }
      for (const res of [fwd, back]) if (res) for (const [t, p] of res.poses) {
        pos[t] = [p.cx, p.cy, p.ang];
        score[t] = res.scores.get(t);
      }
      for (let t = 0; t < h.nt; t++) if (!pos[t]) {
        toast('Following stopped early; try again.');
        return;
      }
      pos[t0] = [p0.cx, p0.cy, p0.ang];
      r.track = {
        pos,
        score,
        by: chanDesc(S.ch[w], w) + ', ' + (proj ? (proj === 'avg' ? 'average' : 'maximum') + `-intensity projection of Z sections ${z0 + 1}-${z1 + 1}` : `Z section ${z + 1}`) + (rotate ? '; shifts and turns' : '; shifts only') + `; search area ${Math.round(side)} px square around the ROI` + (fromFix ? `; repositioned by hand at time point ${t0 + 1} and followed again from there` : '')
      };
      r.fix = null;
      r.cx = p0.cx;
      r.cy = p0.cy;
      r.ang = p0.ang;
    }
    toastOk(list.length > 1 ? `Followed ${list.length} ROIs through ${h.nt} time points.` : `Followed ${list[0].name} through ${h.nt} time points.`);
  } catch (e) {
    console.error(e);
    toast('Could not follow: ' + e.message, 8000);
  } finally {
    PC.busy = false;
    RI.following = false;
    RI.cancel = false;
    showBusy(false);
    pcUI();
    riChanged();
  }
}
function riDrifted() { return RI.rois.some(r => r.track && /^Drift correction/.test(r.track.by)); }
async function riDriftCorrect() {
  // motion correction: one shift per time point for the whole tissue (rigid, no turning), applied to the ROIs
  const h = S.h;
  if (!h || h.nt < 2 || RI.busy || PC.busy || !RI.rois.length) return;
  if (riDrifted()) {
    let back = 0;
    for (const r of RI.rois) if (r.track && /^Drift correction/.test(r.track.by)) {
      r.track = r.trackPrev || null;
      if (r.trackPrev) back++;
      r.trackPrev = null;
      r.fix = null;
    }
    toastOk('Drift correction removed; the ROIs stay where they are drawn' + (back ? `, and ${back} ROI${back > 1 ? 's follow their cells' : ' follows its cell'} again.` : '.'));
    riChanged();
    return;
  }
  const withBg = !!$('#riDriftBg')?.checked, mine = r => r.track && !/^Drift correction/.test(r.track.by);
  const own = RI.rois.filter(r => mine(r) && (withBg || !r.bg));
  let replace = false;
  if (own.length) replace = confirm(`${own.length} ROI${own.length > 1 ? 's already follow their cells' : ' already follows its cell'} ("Follow moving cell").\n\nOK: replace ${own.length > 1 ? 'those tracks' : 'that track'} with the drift correction as well (undoing the drift correction brings ${own.length > 1 ? 'them' : 'it'} back).\nCancel: keep ${own.length > 1 ? 'them' : 'it'}; only the other ROIs are corrected.`);
  const targets = RI.rois.filter(r => (withBg || !r.bg) && (replace || !mine(r)));
  if (!targets.length) {
    toast('Every ROI already follows its own cell; nothing to correct.');
    return;
  }
  // One rigid shift for the whole field per time point: the region that holds the ROIs is matched to the reference time
  // point by normalized cross-correlation (trkFollow, turning switched off). The ROIs move; no pixel is resampled.
  const w = clamp(+$('#riTrkCh').value || 0, 0, h.nw - 1),
    t0 = S.t,
    proj = S.proj ? PC.mode : null,
    z = S.z,
    z0 = PC.z0,
    z1 = PC.z1;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const tissue = RI.rois.filter(r => !r.bg).length ? RI.rois.filter(r => !r.bg) : RI.rois; // the background ROI does not widen the region that is matched
  if (SD.area && SD.area.length > 2) for (const [x, y] of SD.area) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  } else for (const r of tissue) {
    const p = riPose(r, t0), R = riRadius(r) + 24;
    x0 = Math.min(x0, p.cx - R);
    y0 = Math.min(y0, p.cy - R);
    x1 = Math.max(x1, p.cx + R);
    y1 = Math.max(y1, p.cy + R);
  }
  x0 = clamp(x0, 0, h.nx - 1);
  x1 = clamp(x1, 1, h.nx);
  y0 = clamp(y0, 0, h.ny - 1);
  y1 = clamp(y1, 1, h.ny);
  const box = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, ang: 0, w: Math.max(48, x1 - x0), h: Math.max(48, y1 - y0) },
    opt = trkDefaults(box);
  opt.rotate = false;
  opt.maxTurn = 0;
  opt.update = 0.1;
  // The fine picture (dsFine x dsFine means) is decoded and averaged in the worker pool when the file allows it;
  // the coarse picture is k x k means of the fine one, so each plane is decoded once.
  const k = Math.max(1, Math.round(opt.ds / opt.dsFine)), dsF = opt.dsFine;
  opt.ds = dsF * k;
  const fw = Math.floor(h.nx / dsF),
    fh = Math.floor(h.ny / dsF),
    pool = !proj && h.rawPlane && h.flipY !== true ? riPool() : null;
  const coarse = f => {
    const cw = Math.floor(f.w / k), ch = Math.floor(f.h / k), out = new Float32Array(cw * ch), inv = 1 / (k * k);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      let s = 0;
      for (let j = 0; j < k; j++) {
        const row = (y * k + j) * f.w + x * k;
        for (let i = 0; i < k; i++) s += f.d[row + i];
      }
      out[y * cw + x] = s * inv;
    }
    return { d: out, w: cw, h: ch, ds: opt.ds };
  };
  const load = async t => {
    if (S.h !== h || RI.cancel) return null;
    let fine = null;
    const sec = proj ? -1 : h.sec(w, z, t);
    if (pool) {
      const rp = await h.rawPlane(sec);
      if (rp && rp.W === h.nx && rp.H === h.ny) {
        const res = await pool.run({
          raw: rp.raw,
          comp: rp.comp,
          bps: rp.bps,
          W: rp.W,
          H: rp.H,
          b: dsF,
          nxb: fw,
          nyb: fh,
          x0: 0,
          y0: 0
        }, [rp.raw.buffer]);
        fine = { d: Float32Array.from(res.out), w: fw, h: fh, ds: dsF };
      }
    }
    if (!fine) {
      const a = proj ? await projectSections(h, w, t, proj, z0, z1) : (await readSections(h, [sec]))[0];
      fine = trkImage(a, h.nx, h.ny, h.flipY, dsF);
    }
    const im = coarse(fine);
    im.fine = fine;
    return im;
  };
  const lanes = pool ? pool.n + 2 : 3;
  PC.busy = true;
  RI.following = true;
  RI.cancel = false;
  pcUI();
  riUI();
  showBusy(true);
  try {
    const im0 = await load(t0);
    if (!im0) return;
    const getter = dir => {
      // reads ahead in the direction of the pass, several planes at once; each plane is used once and dropped
      const q = new Map();
      let next = t0 + dir;
      return async t => {
        if (t === t0) return im0;
        while ((next - t) * dir < lanes && next >= 0 && next < h.nt) {
          const p = load(next);
          p.catch(() => {});
          q.set(next, p);
          next += dir;
        }
        const p = q.get(t) || load(t);
        q.delete(t);
        return p;
      };
    };
    let done = 0, lastP = performance.now();
    const prog = () => {
      done++;
      if (performance.now() - lastP > 150) {
        lastP = performance.now();
        $('#riStatus').textContent = $('#busy').textContent = `Correcting drift… ${Math.round(100 * done / Math.max(1, h.nt - 1))}%`;
      }
      return !RI.cancel && S.h === h;
    };
    const fwd = await trkFollow(getter(1), box, t0, h.nt - 1, opt, prog),
      back = t0 === 0 ? null : await trkFollow(getter(-1), box, t0, 0, opt, prog);
    if (S.h !== h || RI.cancel) {
      if (S.h === h) toast('Drift correction was cancelled.');
      return;
    }
    const dx = new Float64Array(h.nt), dy = new Float64Array(h.nt), score = new Float32Array(h.nt).fill(1);
    // shift(t) = where the region matches best at t minus where it was in the reference time point
    for (const res of [fwd, back]) if (res) for (const [t, p] of res.poses) {
      dx[t] = p.cx - box.cx;
      dy[t] = p.cy - box.cy;
      score[t] = res.scores.get(t);
    }
    let big = 0;
    for (let t = 0; t < h.nt; t++) big = Math.max(big, Math.hypot(dx[t], dy[t]));
    const by = 'Drift correction: whole-field shift, ' + chanDesc(S.ch[w], w) + ', reference time point ' + (t0 + 1) + `, region ${Math.round(box.w)} × ${Math.round(box.h)} px`;
    for (const r of targets) {
      const p0 = riPose(r, t0);
      r.trackPrev = mine(r) ? r.track : null;
      r.track = {
        pos: Array.from({ length: h.nt }, (_, t) => [p0.cx + dx[t], p0.cy + dy[t], p0.ang]),
        score: Float32Array.from(score),
        by
      };
      r.fix = null;
      r.cx = p0.cx;
      r.cy = p0.cy;
      r.ang = p0.ang;
    }
    const kept = [];
    if (RI.rois.some(r => r.bg && !targets.includes(r))) kept.push('the background ROI');
    if (own.length && !replace) kept.push(own.length > 1 ? 'ROIs with their own tracks' : 'the ROI with its own track');
    toastOk(`Drift corrected: the tissue moved up to ${big.toFixed(1)} px; ${targets.length} ROI${targets.length > 1 ? 's follow' : ' follows'} it` + (kept.length ? ` (${kept.join(' and ')} left as before).` : '.'));
  } catch (e) {
    console.error(e);
    toast('Could not correct drift: ' + e.message, 8000);
  } finally {
    PC.busy = false;
    RI.following = false;
    RI.cancel = false;
    showBusy(false);
    pcUI();
    riChanged();
  }
}
function riTrackNote(r) {
  if (!r.track) return ''; const sc = Array.from(r.track.score), sorted = sc.slice().sort((a, b) => a - b), med = sorted[sorted.length >> 1] || 1, lim = Math.min(0.8, med - 0.15), low = [];
  sc.forEach((v, t) => { if (v < lim && (!low.length || t - low[low.length - 1] > 3)) low.push(t); });
  return low.length ? `The match was weak at time point${low.length > 1 ? 's' : ''} ${low.slice(0, 8).map(t => t + 1).join(', ')}${low.length > 8 ? '…' : ''} — check there; if the ROI is off the cell, go to that time point and use "Fix from here".` : 'The match stayed good throughout.';
}

/* ---------- drawing on the image ---------- */
function riPath(g, r, pose, k, tx, ty) {
  g.save(); g.translate(pose.cx * k + tx, pose.cy * k + ty); g.rotate(pose.ang * Math.PI / 180); g.beginPath();
  if (r.shape === 'ellipse') g.ellipse(0, 0, Math.max(0.5, r.rx * k), Math.max(0.5, r.ry * k), 0, 0, 7);
  else if (r.shape === 'rect') g.rect(-r.rx * k, -r.ry * k, 2 * r.rx * k, 2 * r.ry * k);
  else if (r.pts) for (const [s, e] of riRings(r)) { for (let i = s; i < e; i++) g[i > s ? 'lineTo' : 'moveTo'](r.pts[i][0] * k, r.pts[i][1] * k); g.closePath(); }
  g.restore();
}
function riPaint(g, k, tx, ty, f, live) {
  if (g === ctx) sdPaint(g, k, tx, ty); // heat map and detection area: on screen only
  if (!S.h || !RI.show) return; g.save(); g.lineJoin = 'round'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  const list = RI.rois.slice(), labs = []; if (live && RI.act && RI.act.draft) list.push(RI.act.draft);
  for (const r of list) {
    const pose = riPose(r, S.t), col = riColor(r), sel = live && r === RI.sel;
    riPath(g, r, pose, k, tx, ty); g.setLineDash([]); g.lineWidth = ((sel ? 3 : 2) + LOOK.roiLine) * f; g.strokeStyle = 'rgba(0,0,0,.65)'; g.stroke();
    if (r.bg) g.setLineDash([6 * f, 4 * f]); g.lineWidth = (sel ? LOOK.roiLine + 0.5 : LOOK.roiLine) * f; g.strokeStyle = col; g.stroke(); g.setLineDash([]);
    if (g === ctx && (RI.hot === r || RI.picks?.has(r))) {
      g.strokeStyle = RI.hot === r ? '#fff' : '#58ead4'; g.lineWidth = 3*f; g.stroke();
      g.fillStyle = RI.hot === r ? '#ffffff55' : '#58ead41c'; g.fill('evenodd');
    }
    if (r.name && (RI.labels !== false || (g === ctx && RI.hot === r))) labs.push({ s: r.name + (r.fix ? ' (fixing)' : ''), x: pose.cx * k + tx, y: pose.cy * k + ty, R: riRadius(r) * k, col, pri: (sel || RI.hot === r) ? 2 : RI.picks?.has(r) ? 1 : 0 });
    if (sel && r.shape !== 'poly') { const a = pose.ang * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a); for (const [u, v] of [[r.rx, 0], [-r.rx, 0], [0, r.ry], [0, -r.ry]]) { const x = (pose.cx + u * cs - v * sn) * k + tx, y = (pose.cy + u * sn + v * cs) * k + ty; g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 1; g.fillRect(x - 3.5, y - 3.5, 7, 7); g.strokeRect(x - 3.5, y - 3.5, 7, 7); } }
  }
  riPlaceLabels(g, labs, f);
  g.restore();
}
function riHit(p) { // which ROI (and which part) is under the pointer
  const k = S.view.scale;
  for (let i = RI.rois.length - 1; i >= 0; i--) {
    const r = RI.rois[i], pose = riPose(r, S.t), a = -pose.ang * Math.PI / 180, dx = p.x - pose.cx, dy = p.y - pose.cy, u = dx * Math.cos(a) - dy * Math.sin(a), v = dx * Math.sin(a) + dy * Math.cos(a);
    if (r === RI.sel && r.shape !== 'poly') { if (Math.hypot(Math.abs(u) - r.rx, v) * k <= 8) return { r, part: 'rx' }; if (Math.hypot(u, Math.abs(v) - r.ry) * k <= 8) return { r, part: 'ry' }; }
    if (riInside(r, u, v)) return { r, part: 'move' };
  }
  return null;
}
function riNew(shape) {
  const used = new Set(RI.rois.filter(r => !r.bg).map(r => r.slot)); let slot = 0; while (used.has(slot)) slot++;
  let n = 1; while (RI.rois.some(r => r.name === 'ROI ' + n)) n++;
  return { name: 'ROI ' + n, shape, cx: 0, cy: 0, rx: 0, ry: 0, ang: 0, pts: null, bg: false, slot, track: null, fix: null };
}
function riDown(e, p) {
  if (SD.areaMode) return sdAreaStart(e, p);
  const h = S.h, hit = riHit(p);
  if (hit) { stage.focus(); if (RI.sel !== hit.r) requestAnimationFrame(() => { if (!RI.open && RI.res) riPlotShow(true); riPlot(); }); RI.sel = hit.r; const o = riPose(hit.r, S.t); RI.act = { kind: 'drag', r: hit.r, part: hit.part, x0: p.x, y0: p.y, o: { cx: o.cx, cy: o.cy, ang: o.ang }, rx: hit.r.rx, ry: hit.r.ry, moved: false }; stage.setPointerCapture(e.pointerId); riUI(); draw(); return true; }
  if (p.x < 0 || p.y < 0 || p.x > h.nx || p.y > h.ny) { if (RI.sel) { RI.sel = null; riUI(); draw(); } return false; }
  stage.focus(); RI.sel = null; const d = riNew(RI.shape); d.cx = p.x; d.cy = p.y; if (d.shape === 'poly') { d.raw = [[p.x, p.y]]; d.pts = [[0, 0]]; }
  RI.act = { kind: 'new', x0: p.x, y0: p.y, draft: d }; stage.setPointerCapture(e.pointerId); return true;
}
function riMove(e, p) {
  const a = RI.act; if (!a) return false; if (a.kind === 'area') return sdAreaMove(p); const dx = p.x - a.x0, dy = p.y - a.y0;
  if (a.kind === 'drag') {
    if (!a.moved && Math.hypot(dx, dy) * S.view.scale < 2) return true; a.moved = true; const r = a.r;
    if (a.part === 'move') riSetPose(r, S.t, { cx: a.o.cx + dx, cy: a.o.cy + dy, ang: a.o.ang });
    else { const an = -a.o.ang * Math.PI / 180, ux = p.x - a.o.cx, uy = p.y - a.o.cy, u = ux * Math.cos(an) - uy * Math.sin(an), v = ux * Math.sin(an) + uy * Math.cos(an); if (a.part === 'rx') r.rx = Math.max(1, Math.abs(u)); else r.ry = Math.max(1, Math.abs(v)); }
    riLiveSched(r); // the curve follows the ROI while it moves
  } else {
    const d = a.draft;
    if (d.shape === 'poly') { const l = d.raw[d.raw.length - 1]; if (Math.hypot(p.x - l[0], p.y - l[1]) * S.view.scale >= 2) d.raw.push([clamp(p.x, 0, S.h.nx), clamp(p.y, 0, S.h.ny)]); let sx = 0, sy = 0; for (const q of d.raw) { sx += q[0]; sy += q[1]; } d.cx = sx / d.raw.length; d.cy = sy / d.raw.length; d.pts = d.raw.map(q => [q[0] - d.cx, q[1] - d.cy]); }
    else { let w = dx, hh = dy; if (e.shiftKey) { const s = Math.max(Math.abs(w), Math.abs(hh)); w = Math.sign(w || 1) * s; hh = Math.sign(hh || 1) * s; } d.cx = a.x0 + w / 2; d.cy = a.y0 + hh / 2; d.rx = Math.abs(w) / 2; d.ry = Math.abs(hh) / 2; }
  }
  draw(); return true;
}
function riUp() {
  const a = RI.act; if (!a) return false; if (a.kind === 'area') return sdAreaEnd(); RI.act = null;
  if (a.kind === 'drag') { if (a.moved) { const live = riLiveMeasure(a.r); riChanged(live && !RI.stale); } else { riUI(); draw(); riPlot(); } return true; }
  const d = a.draft, k = S.view.scale; let ok;
  if (d.shape === 'poly') { ok = d.pts && d.pts.length >= 3 && riArea(d) * k * k > 16; delete d.raw; } else ok = d.rx * k > 2 && d.ry * k > 2;
  if (ok) { RI.rois.push(d); RI.sel = d; riChanged(); } else { riUI(); draw(); }
  return true;
}
function riDelete(r) { const i = RI.rois.indexOf(r); if (i < 0) return; RI.rois.splice(i, 1); RI.picks.delete(r); if (RI.sel === r) RI.sel = null; if (RI.res) RI.res.rois = RI.res.rois.filter(x => x.r !== r); if (!RI.rois.length) { RI.res = null; riPlotShow(false); } riChanged(true); }
function riKey(e) { // keys while the ROI tool is chosen
  const k = e.key; if ((k === 'Delete' || k === 'Backspace') && RI.sel) { riDelete(RI.sel); return true; }
  if ('[]{}'.includes(k) && RI.sel) { const r = RI.sel, o = riPose(r, S.t); riSetPose(r, S.t, { cx: o.cx, cy: o.cy, ang: o.ang + ('[{'.includes(k) ? -1 : 1) * (e.shiftKey ? 15 : 2) }); riChanged(); return true; }
  if (k === 'Escape' && SD.areaMode) { SD.areaMode = false; sdUI(); return true; }
  if (k === 'Escape' && RI.sel) { RI.sel = null; riUI(); draw(); return true; }
  return false;
}

/* ---------- side panel ---------- */
function riUI(){
  riRefreshControls();
  if(RI.ready){xpUI();znUpdate();znSettingsUI();}
}
function riRefreshControls() {
  if (!$('#riSec')) return; const h = S.h, on = !!h, multiT = on && h.nt > 1, sel = RI.sel, nReal = RI.rois.filter(r => !r.bg).length;
  document.querySelectorAll('#riShapes button').forEach(b => b.classList.toggle('on', A.tool === 'roi' && b.dataset.shape === RI.shape));
  const box = $('#riList'); box.innerHTML = '';
  riSortedRois().forEach(r => {
    const row = document.createElement('div'); row.className = 'riRow' + (r === sel ? ' on' : '');
    const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = riColor(r);
    const nm = document.createElement('input'); nm.type = 'text'; nm.value = r.name; nm.spellcheck = false; nm.title = 'Name of this ROI (used in the plot and in the saved table). Click to rename.';
    nm.onchange = () => { r.name = nm.value.trim().slice(0, 40) || r.name; riChanged(true); }; nm.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') nm.blur(); }); nm.onfocus = () => { if (RI.sel !== r) { RI.sel = r; draw(); document.querySelectorAll('.riRow').forEach(x => x.classList.remove('on')); row.classList.add('on'); riButtons(); riPlot(); } };
    const st = document.createElement('span'); st.className = 'st'; st.textContent = (r.track ? 'followed' : '') + (r.fix ? ' · fixing' : ''); st.title = r.track ? riTrackNote(r) : '';
    const bg = document.createElement('label'); bg.className = 'bg'; bg.title = 'Use this ROI as the background: its mean is subtracted from the other ROIs. Draw it where there is no tissue or cell.'; const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = r.bg;
    cb.onchange = () => { r.bg = cb.checked; if (r.bg) { if (/^ROI \d+$/.test(r.name)) r.name = 'Background'; } else { if (r.name === 'Background') { let n = 1; while (RI.rois.some(q => q.name === 'ROI ' + n)) n++; r.name = 'ROI ' + n; } const used = new Set(RI.rois.filter(q => !q.bg && q !== r).map(q => q.slot)); let s = 0; while (used.has(s)) s++; r.slot = s; } riChanged(true); };
    bg.append(cb, ' bkg');
    const del = document.createElement('button'); del.textContent = '×'; del.title = 'Delete this ROI'; del.onclick = e => { e.stopPropagation(); riDelete(r); };
    const pick = document.createElement('input'); pick.type='checkbox'; pick.checked=!!RI.picks?.has(r);
    pick.title='Compare checked regions on the plot'; pick.onpointerdown=e=>e.stopPropagation();
    pick.onchange=()=>{if(pick.checked) RI.picks.add(r); else RI.picks.delete(r); riUI(); riPlot(); draw();};
    row.append(pick, sw, nm, st, bg, del); row.addEventListener('pointerdown', e => { if (e.target === nm || e.target === cb || e.target === del) return; RI.sel = r; riUI(); draw(); riPlot(); });
    box.appendChild(row);
  });
  const tc = $('#riTrkCh'), sig = on ? S.ch.map((c, i) => chanDesc(c, i)).join('|') : '';
  if (on && tc.dataset.sig !== sig) { tc.dataset.sig = sig; tc.innerHTML = ''; S.ch.forEach((c, i) => { const o = document.createElement('option'); o.value = i; o.textContent = chanDesc(c, i); tc.appendChild(o); }); tc.value = String(clamp(S.selCh || 0, 0, S.ch.length - 1)); }
  $('#riFollowRow').style.display = multiT ? '' : 'none'; $('#riTrkOpt').style.display = multiT && RI.rois.length ? '' : 'none';
  $('#riBaseRow').style.display = multiT ? '' : 'none'; $('#riDetrendRow').style.display = multiT ? '' : 'none';
  if (document.activeElement !== $('#riBase')) $('#riBase').value = riBaseText(); $('#riBaseN').textContent = multiT ? 'of ' + h.nt : '';
  $('#riBg').checked = RI.bgSub; $('#riBgMode').value = RI.bgMode; $('#riDetrend').checked = RI.detrend; if (typeof sdUI === 'function') sdUI(); $('#riShow').checked = RI.show;
  const ss = $('#riSig'), hasSig = on && h.signals && h.signals.length > 0; $('#riSigRow').style.display = hasSig && multiT ? '' : 'none';
  if (hasSig) { const sg = h.signals.map(g => g.name + '=' + riSigName(g)).join('|'); if (ss.dataset.sig !== sg) { ss.dataset.sig = sg; ss.innerHTML = '<option value="-1">none</option>'; h.signals.forEach((g, i) => { const o = document.createElement('option'); o.value = i; o.textContent = riSigName(g) + (g.unit ? ' [' + g.unit + ']' : ''); ss.appendChild(o); }); } ss.value = String(RI.sig); }
  riButtons();
  const st = $('#riStatus'); if (RI.busy && !RI.following) return;
  if (!on) st.textContent = 'Open an image, choose a shape, then drag on the image to draw an ROI.';
  else if (!RI.rois.length) st.textContent = 'Choose a shape above, then drag on the image to draw an ROI around a cell. ' + (multiT ? 'Its mean intensity is measured in every time point and plotted under the image.' : 'This image has one time point, so each ROI gives one value per channel.');
  else { const big = h.nt * h.nw * h.planeBytes * (S.proj ? PC.z1 - PC.z0 + 1 : 1) > 400e6; st.textContent = (RI.stale || !RI.res ? (big ? 'ROIs changed — click Measure to update the plot. ' : '') : `Measured on ${RI.res.src}. `) + (sel && sel.track ? 'Followed: ' + riTrackNote(sel) + ' ' : '') + (sel && sel.fix ? 'Fixing: move the ROI back onto the cell in this time point, then click "Follow from here". Earlier time points are kept. ' : '') + (SD.last && SD.last.n === RI.rois.length ? sdNote() + ' ' : '') + (!RI.rois.some(r => r.bg) && RI.bgMode !== 'p2' ? 'Tip: draw one more ROI where there is no cell and tick "bkg" to subtract the background. ' : '') + (RI.corrupt ? 'NOT saved. ' : RI.path ? 'ROIs are saved as ' + dvn.basename(RI.path) + '.' : ''); }
}
function riButtons() {
  const h = S.h, on = !!h, multiT = on && h.nt > 1, sel = RI.sel, idle = !RI.busy && !PC.busy;
  $('#riFollow').disabled = !(multiT && sel && idle) && !RI.following; $('#riFollow').textContent = RI.following ? 'Cancel' : sel && sel.fix ? 'Follow from here' : sel && sel.track ? 'Follow again' : 'Follow moving cell';
  if ($('#riDrift')) { $('#riDrift').textContent = riDrifted() ? 'Undo drift correction' : 'Correct drift'; $('#riDrift').disabled = !(multiT && idle && RI.rois.length) && !RI.following; }
  $('#riFollowAll').style.display = RI.rois.filter(r => !r.bg).length > 1 && !RI.following ? '' : 'none'; $('#riFollowAll').disabled = !(multiT && idle);
  $('#riFixBtn').style.display = sel && sel.track && !sel.fix && !RI.following ? '' : 'none'; $('#riUnfollow').style.display = sel && (sel.track || sel.fix) && !RI.following ? '' : 'none'; $('#riUnfollow').textContent = sel && sel.fix ? 'Cancel fix' : 'Stop following';
  $('#riMeasure').disabled = !on || !RI.rois.length || RI.busy; $('#riMeasure').textContent = RI.busy && !RI.following ? 'Measuring…' : 'Measure'; $('#riCsv').disabled = $('#riCopy').disabled = !on || !RI.rois.length || RI.busy; $('#riClear').disabled = !RI.rois.length || RI.busy;
  $('#riPlotBtn').disabled = !on || !RI.rois.length; $('#riPlotBtn').textContent = RI.open ? 'Hide plot' : 'Show plot';
}

/* ---------- the plot under the image ---------- */
function riPlotShow(on) { RI.open = !!on; const p = $('#riPanel'); if (!p) return; p.style.display = RI.open ? '' : 'none'; p.style.height = RI.plotH + 'px'; riButtons(); if (typeof znLayoutUI === 'function' && RI.ready) { znPopClose(); znLayoutUI(); } if (S.h) requestAnimationFrame(() => { draw(); riPlot(); }); }
function riNice(lo, hi, n) { const span = hi - lo || 1, raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p, step = (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p, out = []; for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v); return { step, ticks: out }; }
const riNum = (v, step) => { const d = step >= 1 ? 0 : Math.min(6, Math.ceil(-Math.log10(step) + 1e-9)); return v.toFixed(d); };
function riPlotData() {
  const res = RI.res, h = S.h; if (!res || !h || RI.stale) return null; const metric = RI.metric === 'ratio' && h.nw < 2 ? 'dff' : RI.metric;
  let live = res.rois.filter(x => RI.rois.includes(x.r) && (metric === 'raw' || !x.r.bg));
  if (RI.picks?.size && live.some(x=>RI.picks.has(x.r))) live = live.filter(x=>RI.picks.has(x.r));
  else if (RI.only && RI.sel && live.some(x => x.r === RI.sel)) live = live.filter(x => x.r === RI.sel); // "Selected only"
  const series = live.map(x => ({ r: x.r, v: riSeries(x, metric, RI.ch, RI.den) }));
  const X = res.times ? res.times : Array.from({ length: res.nt }, (_, i) => i + 1);
  return { res, metric, series, X, xLabel: res.times ? 'Time (s)' : 'Time point' };
}
function riPlot() {
  if(RI.popped) znPublishPlot();
  const cvp = $('#riCv'); if (!cvp || !RI.open) return; const wrap = cvp.parentNode, W = wrap.clientWidth, H = wrap.clientHeight, dpr = window.devicePixelRatio || 1;
  if (cvp.width !== Math.round(W * dpr) || cvp.height !== Math.round(H * dpr)) { cvp.width = Math.round(W * dpr); cvp.height = Math.round(H * dpr); }
  const g = cvp.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const cs = getComputedStyle(document.documentElement), ink = cs.getPropertyValue('--text').trim() || '#d9dde3', muted = cs.getPropertyValue('--muted').trim() || '#8a929d', line = cs.getPropertyValue('--line').trim() || '#2e333a';
  const d = riPlotData(), h = S.h; RI.geom = null; riLegend(d);
  $('#riMetric').value = d ? d.metric : RI.metric; const multi = !!h && h.nw > 1; $('#riChWrap').style.display = multi ? '' : 'none'; $('#riDenWrap').style.display = multi && RI.metric === 'ratio' ? '' : 'none';
  $('#riMetric').querySelector('option[value=ratio]').disabled = !multi;
  if (multi) for (const [id, val] of [['#riCh', RI.ch], ['#riDen', RI.den]]) { const s = $(id), sig = S.ch.map((c, i) => chanDesc(c, i)).join('|'); if (s.dataset.sig !== sig) { s.dataset.sig = sig; s.innerHTML = ''; S.ch.forEach((c, i) => { const o = document.createElement('option'); o.value = i; o.textContent = chanDesc(c, i); s.appendChild(o); }); } s.value = String(val); }
  $('#riNote').textContent = d ? riMetricNote() + ' · ' + d.res.src + (RI.stale ? ' · ROIs changed since this was measured' : '') + (d.metric === 'dff' && d.series.some(q => !q.v.some(isFinite)) ? ' · "–" = baseline not above background (hover over it)' : '') : '';
  $('#riNote').title = $('#riNote').textContent;
  g.font = '12px "Segoe UI", Arial, sans-serif'; g.textBaseline = 'middle';
  if (!d || !d.series.length || d.res.nt < 2) { g.fillStyle = muted; g.textAlign = 'center'; g.fillText(!h ? '' : !RI.rois.length ? 'Draw an ROI on the image to plot its intensity over time.' : RI.busy ? 'Measuring…' : h.nt < 2 ? 'This image has a single time point. Use "Copy table" or "Save table" for the values.' : !RI.res || RI.stale ? 'Click Measure (right panel) to plot the ROIs.' : 'Only a background ROI so far — draw an ROI on a cell.', W / 2, H / 2); return; }
  const NT = d.X.length; let i0 = 0, i1 = NT - 1; if (RI.xr) { i0 = clamp(Math.floor(RI.xr[0]), 0, NT - 2); i1 = clamp(Math.ceil(RI.xr[1]), i0 + 1, NT - 1); } // time window shown (wheel to zoom)
  let vis = d.series; const rowMode0 = RI.view !== 'overlay'; if (rowMode0 && typeof riSortedRois === 'function') { const ord = riSortedRois(), ix = new Map(ord.map((r, i) => [r, i])); vis = vis.slice().sort((a, b) => (ix.get(a.r) ?? 1e9) - (ix.get(b.r) ?? 1e9)); }
  const rowMode = RI.view !== 'overlay' && vis.length > 0 ? RI.view : null;
  let lo = Infinity, hi = -Infinity; for (const s of vis) for (let t = i0; t <= i1; t++) { const v = s.v[t]; if (isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } }
  if (!(hi > lo)) { hi = (isFinite(lo) ? lo : 0) + 1; lo = (isFinite(lo) ? lo : 0) - 1; } const pad = (hi - lo) * 0.08; lo -= pad; hi += pad; if (d.metric === 'dff' && lo > 0) lo = 0;
  const yt = riNice(lo, hi, Math.max(2, Math.floor(H / 44))), x0v = d.X[i0], x1v = d.X[i1], xt = riNice(x0v, x1v, Math.max(2, Math.floor(W / 110)));
  const SL = RI.sigStrip ? riShownSignals() : [], sg0 = SL[0] || null, SH = SL.length ? clamp(SL.length * (RI.sigView === 'values' ? 34 : 20) + 2, 24, Math.max(24, Math.round(H * 0.45))) : 0, GAP = SL.length ? 10 : 0; // recorded signals under the traces, one lane each
  const lab = yt.ticks.map(v => riNum(v, yt.step)), L = Math.max(...(rowMode ? vis.map(q => g.measureText(q.r.name).width - 16) : lab.map(s => g.measureText(s).width)), sg0 ? 34 : 0) + 30, R = rowMode === 'raster' ? 58 : 14, T = 12, B = 34, pw = W - L - R, ph = H - T - B - SH - GAP;
  if (pw < 40 || ph < 30) return;
  const xs = v => L + (v - x0v) / (x1v - x0v || 1) * pw, ys = v => T + (1 - (v - lo) / (hi - lo)) * ph, edge = t => t <= 0 ? d.X[0] : t >= d.X.length ? d.X[d.X.length - 1] : (d.X[t - 1] + d.X[t]) / 2;
  // stimulus: shaded while the recorded signal is high (not a second axis)
  const sg = riSignal(), spans = riStimSpans();
  g.save(); g.beginPath(); g.rect(L, T - 2, pw, ph + 4); g.clip();
  if (spans.length && sg.multi) riMultiSpans(g, sg, { xs, edge, T, ph, L, pw, label: true });
  else if (spans.length) { g.fillStyle = cs.getPropertyValue('--shade').trim() || 'rgba(217,221,227,.13)'; for (const [a, b] of spans) { const xa = xs(edge(a)), xb = xs(edge(b + 1)); g.fillRect(xa, T, Math.max(1, xb - xa), ph); } g.fillStyle = muted; g.textAlign = 'left'; g.textBaseline = 'top'; g.font = '11px "Segoe UI", Arial, sans-serif'; if (!SL.includes(sg)) g.fillText(riSigName(sg) + ' on', Math.min(xs(edge(spans[0][0])) + 4, L + pw - 70), T + 3); g.font = '12px "Segoe UI", Arial, sans-serif'; g.textBaseline = 'middle'; }
  // baseline window used for F0
  if (RI.base && d.metric === 'dff') {
    const ev = riLocalEvents(), wins = ev ? ev.filter(e => e.base.length).map(e => [e.base[0], e.base.at(-1)]) : [RI.base]; let free = -Infinity;
    g.textAlign = 'left'; g.textBaseline = 'bottom'; g.font = '11px "Segoe UI", Arial, sans-serif'; g.fillStyle = muted;
    for (const [a, b] of wins) { const xa = xs(edge(a)), xb = xs(edge(b + 1)); g.fillRect(xa, T + ph - 3, Math.max(1, xb - xa), 3); if (xa > free) { g.fillText('F0', xa + 2, T + ph - 5); free = xa + 20; } }
    // response windows, and the threshold for the selected ROI when responses are marked
    const evs = riEvents(); g.fillStyle = cs.getPropertyValue('--accent').trim() || '#4ea1ff';
    for (const e of evs) if (e.response.length) { const xa = xs(edge(e.response[0])), xb = xs(edge(e.response.at(-1) + 1)); g.fillRect(xa, T + ph - 3, Math.max(1, xb - xa), 3); }
    const one = vis.length === 1 ? vis[0] : vis.find(q => q.r === RI.sel), x1 = one && d.res.rois.find(q => q.r === one.r);
    if (RI.mark !== 'off' && !rowMode && x1 && !x1.r.bg && RI.detrend === (RI.matrixTrend && RI.detrend)) {
      const c = riProcess(x1, RI.ch).values, lf = riLocalEvents(), ft = lf ? znLocalF0(c, lf).f0 : null, f1 = riF0(c);
      g.strokeStyle = riColor(x1.r); g.fillStyle = riColor(x1.r); g.lineWidth = 1.5;
      for (const e of evs) { const st = riEventStats(c, e, d.res.times), f0 = ft ? ft[e.a] : f1; if (!isFinite(st.limit) || !(f0 > 0)) continue;
        const y = s => ys(100 * (st.f0 * (1 + s * st.limit / 100) - f0) / f0), xa = xs(edge(e.response[0])), xb = xs(edge(e.response.at(-1) + 1));
        g.setLineDash([4, 3]); for (const s of RI.mark === 'both' ? [1, -1] : RI.mark === 'down' ? [-1] : [1]) { g.beginPath(); g.moveTo(xa, y(s)); g.lineTo(xb, y(s)); g.stroke(); } g.setLineDash([]);
        if (st.responds && st.responds !== 'no') { const at = (d.res.times ? d.res.times[e.a] : e.a + 1) + RI.delay + st.delay, x = xs(at); g.beginPath(); g.moveTo(x, T + 18); g.lineTo(x - 4, T + 11); g.lineTo(x + 4, T + 11); g.fill(); } }
    }
    g.font = '12px "Segoe UI", Arial, sans-serif'; g.textBaseline = 'middle';
  }
  g.restore();
  g.lineWidth = 1; g.strokeStyle = line; g.fillStyle = muted; g.textAlign = 'right';
  if (!rowMode) yt.ticks.forEach((v, i) => { const y = Math.round(ys(v)) + 0.5; g.beginPath(); g.moveTo(L, y); g.lineTo(L + pw, y); g.stroke(); g.fillText(lab[i], L - 6, y); });
  if (!rowMode && lo < 0 && hi > 0) { g.strokeStyle = muted; const y = Math.round(ys(0)) + 0.5; g.beginPath(); g.moveTo(L, y); g.lineTo(L + pw, y); g.stroke(); }
  const xb0 = T + ph + GAP + SH; // bottom of the plotted area (traces + strip)
  g.textAlign = 'center'; g.textBaseline = 'top'; xt.ticks.forEach(v => { if (v < x0v - 1e-9 || v > x1v + 1e-9) return; const x = xs(v); g.fillText(riNum(v, xt.step), x, xb0 + 5); });
  g.fillText(d.xLabel, L + pw / 2, xb0 + 19);
  g.save(); g.translate(11, T + ph / 2); g.rotate(-Math.PI / 2); g.textBaseline = 'middle'; if (!rowMode) g.fillText(d.metric === 'ratio' ? 'Ratio' : d.metric === 'dff' && riRefOn(RI.ch) ? 'ΔR/R0 (%)' : RI_METRIC[d.metric], 0, 0); g.restore();
  RI.rowsG = null; if (rowMode) riPlotRows(g, d, vis, rowMode, { L, T, pw, ph, W, xs, edge, i0, i1, lo, hi, muted, ink, line });
  // traces
  g.save(); g.beginPath(); g.rect(L, T - 2, pw, ph + 4); g.clip(); g.lineJoin = 'round'; g.lineCap = 'round';
  if (!rowMode) for (const s of vis) { const sel = s.r === (RI.hot || RI.sel); g.strokeStyle = riColor(s.r); g.lineWidth = sel ? LOOK.line + 1 : LOOK.line; g.setLineDash(s.r.bg ? [5, 4] : []); g.beginPath(); let pen = false; for (let t = 0; t < s.v.length; t++) { const v = s.v[t]; if (!isFinite(v)) { pen = false; continue; } const x = xs(d.X[t]), y = ys(v); if (pen) g.lineTo(x, y); else { g.moveTo(x, y); pen = true; } } g.stroke(); }
  g.setLineDash([]);
  // the time point shown in the image, and the one under the pointer
  const cur = clamp(S.t, 0, d.X.length - 1); g.strokeStyle = ink; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(xs(d.X[cur])) + 0.5, T); g.lineTo(Math.round(xs(d.X[cur])) + 0.5, T + ph); g.stroke();
  if (!rowMode) for (const s of vis) { const v = s.v[cur]; if (!isFinite(v)) continue; g.beginPath(); g.arc(xs(d.X[cur]), ys(v), 4, 0, 7); g.fillStyle = riColor(s.r); g.fill(); g.lineWidth = 2; g.strokeStyle = cs.getPropertyValue('--bg').trim() || '#121417'; g.stroke(); }
  if (RI.hover >= 0 && RI.hover !== cur && RI.hover < d.X.length) { g.strokeStyle = muted; g.setLineDash([3, 3]); g.lineWidth = 1; const x = Math.round(xs(d.X[RI.hover])) + 0.5; g.beginPath(); g.moveTo(x, T); g.lineTo(x, T + ph + GAP + SH); g.stroke(); g.setLineDash([]); }
  g.restore();
  if (SL.length) riDrawSignals(g, SL, { L, pw, top: T + ph + GAP, sh: SH, xs, X: d.X, cur, ink, muted, line, edge, spans }); // outside the traces' clip
  if (RI.markSpan) { const [a, b] = RI.markSpan, xa = xs(edge(a)), xb = xs(edge(b + 1)); g.fillStyle = cs.getPropertyValue('--accent').trim() || '#4ea1ff'; g.globalAlpha = 0.3; g.fillRect(xa, T, Math.max(1, xb - xa), ph); g.globalAlpha = 1; }
  if (RI.xr) { g.fillStyle = muted; g.font = '11px "Segoe UI", Arial, sans-serif'; g.textAlign = 'right'; g.textBaseline = 'top'; g.fillText('zoomed · double-click to show all', L + pw - 4, T + 2); }
  RI.geom = { L, T, pw, ph, xs, ys, X: d.X, series:d.series, i0, i1, rowMode };
}
const RI_INFERNO = [[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]];
function riInferno(f) { f = clamp(f, 0, 1) * (RI_INFERNO.length - 1); const i = Math.min(RI_INFERNO.length - 2, Math.floor(f)), u = f - i, a = RI_INFERNO[i], b = RI_INFERNO[i + 1]; return `rgb(${a[0] + (b[0] - a[0]) * u | 0},${a[1] + (b[1] - a[1]) * u | 0},${a[2] + (b[2] - a[2]) * u | 0})`; }
function riPct(arr, p) { const a = arr.filter(isFinite).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.max(0, Math.round(p * (a.length - 1))))] : NaN; }
function riPlotRows(g, d, vis, mode, o) { // one row per ROI: stacked traces (common scale, with a scale bar) or a heat map (ROI x time) (ZN 1.13)
  const n = vis.length, bh = o.ph / n, nm = d.metric === 'dff' ? '%' : d.metric === 'ratio' ? '' : '';
  g.save(); g.font = '11px "Segoe UI", Arial, sans-serif'; g.textBaseline = 'middle';
  if (mode === 'raster') {
    // The colored cells are drawn once into an off-screen picture and reused until the data, row order, time window or size change,
    // so playback and hovering only copy it (2.0)
    const dpr = window.devicePixelRatio || 1; let fp = '';
    for (const q of vis) { let s1 = 0, s2 = 0; for (let t = o.i0; t <= o.i1; t++) { const v = q.v[t]; if (isFinite(v)) { s1 += v * (t % 13 + 1); s2 += v * v; } else s1 += 0.123; } fp += q.r.name + ':' + s1.toPrecision(12) + ':' + s2.toPrecision(12) + '|'; }
    const key = [fp, d.metric, o.i0, o.i1, d.X.length, d.X[o.i0], d.X[o.i1], o.L, o.T, o.pw, o.ph, dpr].join(',');
    let hc = RI.heatCache;
    if (!hc || hc.key !== key) {
      const all = []; for (const q of vis) for (let t = o.i0; t <= o.i1; t++) all.push(q.v[t]); let a = d.metric === 'dff' ? Math.min(0, riPct(all, 0.01)) : riPct(all, 0.01), b = riPct(all, 0.995); if (!(b > a)) b = a + 1;
      const off = document.createElement('canvas'); off.width = Math.max(1, Math.ceil(o.pw * dpr)); off.height = Math.max(1, Math.ceil(o.ph * dpr));
      const og = off.getContext('2d'); og.setTransform(dpr, 0, 0, dpr, -o.L * dpr, -o.T * dpr);
      vis.forEach((q, k) => { const y = o.T + k * bh; for (let t = o.i0; t <= o.i1; t++) { const v = q.v[t], xa = o.xs(o.edge(t)), xb = o.xs(o.edge(t + 1)); og.fillStyle = isFinite(v) ? riInferno((v - a) / (b - a)) : '#333'; og.fillRect(xa, y, Math.max(1, xb - xa) + 0.5, Math.ceil(bh) + 0.5); } });
      hc = RI.heatCache = { key, off, a, b };
    }
    const a = hc.a, b = hc.b; g.drawImage(hc.off, o.L, o.T, hc.off.width / dpr, hc.off.height / dpr);
    const cx = o.L + o.pw + 12, ch = Math.min(o.ph, 160), cy = o.T; for (let i = 0; i < ch; i++) { g.fillStyle = riInferno(1 - i / ch); g.fillRect(cx, cy + i, 10, 1.5); }
    g.strokeStyle = o.line; g.strokeRect(cx + 0.5, cy + 0.5, 10, ch); g.fillStyle = o.muted; g.textAlign = 'left'; const f = v => riNum(v, Math.abs(b - a) / 10) + (d.metric === 'dff' ? '%' : '');
    g.fillText(f(b), cx + 13, cy + 5); g.fillText(f(a), cx + 13, cy + ch - 5); if (a < 0 && b > 0) { const y0 = cy + ch * b / (b - a); g.fillText('0', cx + 13, y0); }
  } else {
    const rng = vis.map(q => { const w = []; for (let t = o.i0; t <= o.i1; t++) w.push(q.v[t]); return riPct(w, 0.99) - riPct(w, 0.01); }).filter(v => v > 0), amp = riPct(rng, 0.75) || 1, k = bh * 1.3 / amp;
    g.beginPath(); g.rect(o.L, o.T - 2, o.pw, o.ph + 4); g.clip(); g.lineJoin = 'round';
    vis.forEach((q, i) => { const base = o.T + (i + 1) * bh - bh * 0.18, w = []; for (let t = o.i0; t <= o.i1; t++) w.push(q.v[t]); const v0 = d.metric === 'dff' ? 0 : riPct(w, 0.05);
      g.strokeStyle = o.line; g.lineWidth = 1; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(o.L, Math.round(base) + 0.5); g.lineTo(o.L + o.pw, Math.round(base) + 0.5); g.stroke(); g.setLineDash(q.r.bg ? [5, 4] : []);
      g.strokeStyle = riColor(q.r); g.lineWidth = q.r === (RI.hot || RI.sel) ? LOOK.line * 0.75 + 1 : LOOK.line * 0.75; g.beginPath(); let pen = false; for (let t = Math.max(0, o.i0 - 1); t <= Math.min(q.v.length - 1, o.i1 + 1); t++) { const v = q.v[t]; if (!isFinite(v)) { pen = false; continue; } const x = o.xs(d.X[t]), y = base - (v - v0) * k; if (pen) g.lineTo(x, y); else { g.moveTo(x, y); pen = true; } } g.stroke(); g.setLineDash([]); });
    g.restore(); g.save(); g.font = '11px "Segoe UI", Arial, sans-serif'; g.textBaseline = 'middle';
    let sb = Math.pow(10, Math.floor(Math.log10(amp))); for (const m of [5, 2, 1]) if (m * sb <= amp * 1.05) { sb *= m; break; } const sh = sb * k, sx = o.L + o.pw - 8, sy = o.T + o.ph - 4;
    g.strokeStyle = o.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx, sy - sh); g.stroke(); g.fillStyle = o.ink; g.textAlign = 'right'; g.fillText(riNum(sb, sb) + (d.metric === 'dff' ? ' % ΔF/F0' : d.metric === 'ratio' ? ' ratio' : ''), sx - 5, sy - sh / 2);
  }
  vis.forEach((q, k) => { const y = o.T + (k + 0.5) * bh, sel = q.r === (RI.hot || RI.sel); if (sel) { g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--sel').trim() || 'rgba(255,255,255,.08)'; g.fillRect(4, o.T + k * bh, o.L - 8, bh); } if (bh >= 9 || sel || k % Math.ceil(9 / bh) === 0) { g.fillStyle = riColor(q.r); g.textAlign = 'right'; g.font = (sel ? '600 ' : '') + (bh < 9 ? '9px' : bh < 13 ? '10px' : '11px') + ' "Segoe UI", Arial, sans-serif'; g.fillText(q.r.name, o.L - 6, mode === 'stacked' ? o.T + (k + 1) * bh - bh * 0.18 : y); } });
  g.restore(); RI.rowsG = { T: o.T, bh, list: vis };
}
function riSigFmt(g, v) { if (g.multi) { const n = v >= 1 ? g.multi[Math.round(v) - 1] : g.rest || 'rest'; return riAlias(n) || n; } return isFinite(v) ? (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2)) + (g.unit ? ' ' + g.unit : '') : '–'; }
const RI_SETCOL = ['#e8684a', '#5b8ff9', '#5ad8a6', '#f6bd16', '#9270ca', '#ff9d4d', '#6dc8ec', '#ff99c3'];
function riSetShort(name) { const a = riAlias(name); if (a) return a; return name.replace(/^valvelink\s*/i, '').replace(/^valve\s*/i, ''); }
function riMultiSpans(g, sg, o) { // each setting of a multi-setting signal as its own colored block, labelled at its start
  const h = S.h, n = h.nt; let a = -1, k = 0;
  const put = (a, b, k) => { const xa = o.xs(o.edge(a)), xb = o.xs(o.edge(b + 1)), c = RI_SETCOL[(k - 1) % RI_SETCOL.length]; g.globalAlpha = o.alpha || 0.16; g.fillStyle = c; g.fillRect(xa, o.T, Math.max(1, xb - xa), o.ph); g.globalAlpha = 1;
    if (o.label) { g.fillStyle = c; g.font = '11px "Segoe UI", Arial, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top'; const s = riSetShort(sg.multi[k - 1]); if (xb - xa > 4) g.fillText(s, Math.min(xa + 3, o.L + o.pw - g.measureText(s).width - 2), o.T + (o.row || 3)); } };
  for (let t = 0; t <= n; t++) { const v = t < n ? Math.round(+h.signalAt(sg, t)) || 0 : 0; if (v !== k) { if (k > 0) put(a, t - 1, k); a = t; k = v; } }
  g.font = '12px "Segoe UI", Arial, sans-serif'; g.textBaseline = 'middle';
}
function riSigColor(sg) { const L = (S.h && S.h.signals || []).filter(x => !x.multi); const k = L.indexOf(sg); return sg.multi ? null : RI_SETCOL[(k < 0 ? 0 : k) % RI_SETCOL.length]; }
function riShownSignals() { // the recorded signals drawn under the plot, in file order (ZN 1.12)
  const h = S.h; if (!h || !h.signals || !h.signals.length) return []; const want = RI.sigShow; let L = want ? h.signals.filter(g => want.includes(g.name)) : [];
  if (!want) { const a = riSignal(); L = a ? [a] : []; } return L;
}
function riDrawSignals(g, list, o) { const n = list.length, lh = o.sh / n; list.forEach((sg, i) => riDrawStrip(g, sg, Object.assign({}, o, { top: o.top + i * lh, sh: lh, one: n === 1 }))); }
function riDrawStrip(g, sg, o) { // one recorded signal in its own lane, same time axis as the traces: on/off blocks, or its real values
  const h = S.h, n = o.X.length, v = new Float64Array(n); for (let t = 0; t < n; t++) v[t] = +h.signalAt(sg, t);
  const col = riSigColor(sg) || '#f0b429', blocks = RI.sigView !== 'values' || sg.multi, small = o.sh < 26;
  g.save(); g.strokeStyle = o.line; g.lineWidth = 1; g.strokeRect(o.L + 0.5, Math.round(o.top) + 0.5, o.pw - 1, Math.max(1, Math.round(o.sh) - 1));
  g.beginPath(); g.rect(o.L, o.top, o.pw, o.sh); g.clip(); g.font = '11px "Segoe UI", Arial, sans-serif';
  if (sg.multi) riMultiSpans(g, sg, { xs: o.xs, edge: o.edge, T: o.top + 1, ph: o.sh - 2, L: o.L, pw: o.pw, label: true, alpha: 0.55, row: Math.max(1, o.sh / 2 - 7) });
  else if (blocks) { // stretches where the signal is high, each labelled
    const thr = (sg.lo + sg.hi) / 2, short = riSetShort(sg.name); let a = -1;
    for (let t = 0; t <= n; t++) { const on = t < n && v[t] > thr; if (on && a < 0) a = t; if (!on && a >= 0) { const xa = o.xs(o.edge(a)), xb = o.xs(o.edge(t)); g.globalAlpha = 0.55; g.fillStyle = col; g.fillRect(xa, o.top + 1, Math.max(1, xb - xa), o.sh - 2); g.globalAlpha = 1; g.fillStyle = col; g.textAlign = 'left'; g.textBaseline = 'middle'; if (xb - xa > 18) g.fillText(short, xa + 3, o.top + o.sh / 2); a = -1; } }
    g.fillStyle = o.muted; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(short, o.L + o.pw - 4, o.top + o.sh / 2);
  } else { // the values themselves, on the lane's own scale
    let lo = isFinite(sg.lo) ? sg.lo : Infinity, hi = isFinite(sg.hi) ? sg.hi : -Infinity; for (const a of v) if (isFinite(a)) { if (a < lo) lo = a; if (a > hi) hi = a; }
    if (!(hi > lo)) { hi = (isFinite(lo) ? lo : 0) + 1; lo = hi - 2; } const pad = (hi - lo) * 0.12, y0 = lo - pad, y1 = hi + pad, ys = a => o.top + (1 - (a - y0) / (y1 - y0)) * o.sh;
    if (sg === riSignal()) { g.fillStyle = 'rgba(217,221,227,.13)'; for (const [a, b] of o.spans) { const xa = o.xs(o.edge(a)), xb = o.xs(o.edge(b + 1)); g.fillRect(xa, o.top, Math.max(1, xb - xa), o.sh); } }
    g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); let pen = false; // step plot: the value holds until the next frame
    for (let t = 0; t < n; t++) { if (!isFinite(v[t])) { pen = false; continue; } const xa = o.xs(o.edge(t)), xb = o.xs(o.edge(t + 1)), y = ys(v[t]); if (pen) g.lineTo(xa, y); else { g.moveTo(xa, y); pen = true; } g.lineTo(xb, y); }
    g.stroke(); g.fillStyle = o.muted; const nm = (small ? riSetShort(sg.name) : riSigName(sg)) + (sg.unit ? ' [' + sg.unit + ']' : ''); if (small) { g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(nm, o.L + o.pw - 4, o.top + o.sh / 2); } else { g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(nm, o.L + 4, o.top + 2); }
    g.restore(); g.save(); g.fillStyle = o.muted; g.font = '10px "Segoe UI", Arial, sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle';
    if (!small) for (const a of [lo, hi]) g.fillText(riSigFmt(sg, a), o.L - 6, clamp(ys(a), o.top + 5, o.top + o.sh - 5)); else g.fillText(riSigFmt(sg, hi), o.L - 6, o.top + o.sh / 2);
    if (isFinite(v[o.cur])) { g.beginPath(); g.rect(o.L, o.top, o.pw, o.sh); g.clip(); g.beginPath(); g.arc(o.xs(o.X[o.cur]), ys(v[o.cur]), 3, 0, 7); g.fillStyle = col; g.fill(); }
  }
  g.restore(); g.save();
  if (o.one && !sg.multi && RI.sigView === 'values') { g.fillStyle = o.muted; g.font = '11px "Segoe UI", Arial, sans-serif'; g.translate(11, o.top + o.sh / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText(sg.unit ? sg.unit : 'signal', 0, 0); }
  g.restore(); g.save(); const xc = Math.round(o.xs(o.X[o.cur])) + 0.5; g.strokeStyle = o.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(xc, o.top); g.lineTo(xc, o.top + o.sh); g.stroke(); g.restore();
}
function riSigOpen() { // which signals to draw, and how
  let d = $('#sigDlg'); if (d) { d.remove(); return; } const h = S.h; if (!h) return;
  d = document.createElement('div'); d.id = 'sigDlg'; d.className = 'lyDlg'; const b = $('#riSigPick').getBoundingClientRect(); d.style.left = Math.max(8, Math.min(b.left, innerWidth - 330)) + 'px'; d.style.top = Math.max(8, b.top - 8) + 'px'; d.style.transform = 'translateY(-100%)';
  const render = () => {
    const shown = riShownSignals(), sigs = h.signals || [];
    d.innerHTML = '<div class="lyH">Signals <span>— recorded with the movie, drawn under the plot</span><button class="lyX" title="Close (Esc)">×</button></div>';
    const vw = document.createElement('div'); vw.className = 'lyRow'; vw.innerHTML = '<span style="flex:1">Show as</span>'; for (const [k, t] of [['blocks', 'On/off blocks'], ['values', 'Real values']]) { const bt = document.createElement('button'); bt.textContent = t; bt.className = RI.sigView === k ? 'on' : ''; bt.onclick = () => { RI.sigView = k; store.set('riSigView', k); render(); riPlot(); }; vw.appendChild(bt); } d.appendChild(vw);
    if (!sigs.length) { const p = document.createElement('div'); p.className = 'lySub'; p.textContent = 'This file has no recorded signals.'; d.appendChild(p); }
    for (const sg of sigs) { const row = document.createElement('label'); row.className = 'lyRow'; const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = shown.includes(sg);
      cb.onchange = () => { const now = riShownSignals().map(x => x.name).filter(n => n !== sg.name); if (cb.checked) now.push(sg.name); RI.sigShow = sigs.map(x => x.name).filter(n => now.includes(n)); store.set('riSigShow', RI.sigShow); if (!RI.sigStrip && cb.checked) { RI.sigStrip = true; store.set('riSigStrip', true); $('#riSigStrip').checked = true; } riPlot(); };
      const sw = document.createElement('i'); sw.style.cssText = 'display:inline-block;width:10px;height:10px;border-radius:2px;margin:0 6px 0 2px;background:' + (sg.multi ? 'linear-gradient(90deg,' + RI_SETCOL.slice(0, 4).join(',') + ')' : riSigColor(sg));
      const tx = document.createElement('span'); tx.style.flex = '1'; tx.textContent = riSigName(sg) + (riAlias(sg.name) ? ' (' + sg.name + ')' : '') + (sg.unit ? ' [' + sg.unit + ']' : '') + (sg === riSignal() ? '  (stimulus used for F0 and maps)' : '');
      const ren = document.createElement('input'); ren.className = 'sigRen'; ren.placeholder = 'name…'; ren.value = riAlias(sg.name) || ''; ren.title = 'Your own name for this signal, e.g. the solution in this valve (NaCl). Shown in the plot, the readout and the response matrix; saved with this recording and written into its tables.';
      ren.onclick = e => { e.preventDefault(); e.stopPropagation(); }; ren.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') ren.blur(); }; ren.onchange = () => { riSigAliasSet(sg.name, ren.value); render(); };
      row.append(cb, sw, tx, ren); d.appendChild(row); }
    const mu = sigs.find(x => x.multi); if (mu && mu.rest) { const row = document.createElement('div'); row.className = 'lyRow'; const tx = document.createElement('span'); tx.style.flex = '1'; tx.style.color = 'var(--muted)'; tx.textContent = (riAlias(mu.rest) || mu.rest) + ' (rest)'; const ren = document.createElement('input'); ren.className = 'sigRen'; ren.placeholder = 'name…'; ren.value = riAlias(mu.rest) || ''; ren.title = 'Name for the rest setting, e.g. water'; ren.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') ren.blur(); }; ren.onchange = () => { riSigAliasSet(mu.rest, ren.value); render(); }; row.append(tx, ren); d.appendChild(row); }
    const all = document.createElement('div'); all.className = 'lyRow'; for (const [t, f] of [['All', () => sigs.map(x => x.name)], ['None', () => []], ['Stimulus only', () => riSignal() ? [riSignal().name] : []]]) { const bt = document.createElement('button'); bt.textContent = t; bt.onclick = () => { RI.sigShow = f(); store.set('riSigShow', RI.sigShow); render(); riPlot(); }; all.appendChild(bt); } d.appendChild(all);
    d.querySelector('.lyX').onclick = () => d.remove();
  };
  render(); document.body.appendChild(d);
  const off = e => { if (!d.isConnected) { removeEventListener('pointerdown', off, true); return; } if (!d.contains(e.target) && e.target !== $('#riSigPick')) { d.remove(); removeEventListener('pointerdown', off, true); } }; addEventListener('pointerdown', off, true);
}
function riReadoutLines() { // what the corner of the image says at the time point shown
  const h = S.h, d = RI.res && !RI.stale ? riPlotData() : null; if (!h || h.nt < 2) return null; const t = clamp(S.t, 0, h.nt - 1), L = [], sg = riSignal();
  const tm = d?.res.times?.[t] ?? pcFileTimes(h)?.t[t]; L.push({ s: (tm != null ? 't = ' + tm.toFixed(2) + ' s · ' : '') + 'frame ' + (t + 1) + ' of ' + h.nt + (sg && riStimOn(t) ? '  ● STIMULUS ON' : ''), c: sg && riStimOn(t) ? '#f0b429' : '#fff' });
  if (sg) L.push({ s: riSigName(sg) + ': ' + riSigFmt(sg, +h.signalAt(sg, t)), c: '#f0b429' });
  if (!d || !d.series.length) { if (RI.rois.length) L.push({ s: RI.busy || h.nt * h.nw * h.planeBytes * (S.proj ? PC.z1 - PC.z0 + 1 : 1) <= 400e6 ? 'measuring…' : 'ROIs changed: click Measure', c: '#aab1ba' }); return L; }
  if (RI.open && $('#riLegend')?.offsetWidth && !d.series.some(q => q.r === RI.sel)) return L; // the values stand beside the plot; here they would lie over the cells
  let list = RI.sel && d.series.some(q => q.r === RI.sel) ? d.series.filter(q => q.r === RI.sel) : d.series, more = 0;
  if (list.length > 6) { more = list.length - 5; list = list.slice().sort((p, q) => (isFinite(q.v[t]) ? q.v[t] : -Infinity) - (isFinite(p.v[t]) ? p.v[t] : -Infinity)).slice(0, 5); } // many ROIs: the 5 highest now
  for (const q of list) { const v = q.v[t]; L.push({ s: q.r.name + '  ' + (d.metric === 'ratio' ? 'ratio ' : RI_METRIC[d.metric].replace(' (%)', '') + ' ') + (isFinite(v) ? (d.metric === 'dff' ? v.toFixed(1) + ' %' : d.metric === 'ratio' ? v.toFixed(3) : fmtVal(v, true)) : '–'), c: riColor(q.r) }); }
  if (more) L.push({ s: `+ ${more} more`, c: '#aab1ba' });
  return L;
}
function riPaintReadout(g, f) { // screen only: a small box in the top-left corner of the image area
  if (!riLive() || !RI.show || !S.h || !RI.rois.length && !riSignal()) return; const L = riReadoutLines(); if (!L || !L.length) return;
  g.save(); g.font = annFont(13, f); g.textAlign = 'left'; g.textBaseline = 'top'; const lh = 18 * f, pad = 8 * f, w = Math.max(...L.map(l => g.measureText(l.s).width)) + 2 * pad, x = 10 * f, y = 10 * f;
  g.fillStyle = 'rgba(0,0,0,.62)'; g.fillRect(x, y, w, L.length * lh + 2 * pad - 4 * f);
  L.forEach((l, i) => { g.fillStyle = l.c; g.fillText(l.s, x + pad, y + pad + i * lh); }); g.restore();
}
function riLegend(d) { // names with the value at the time point under the pointer (or the one shown); identity is never by color alone
  const el = $('#riLegend'); if (!el) return; el.innerHTML = ''; if (!d || !d.series.length) return;
  const t = clamp(RI.hover >= 0 ? RI.hover : S.t, 0, d.res.nt - 1), head = document.createElement('div'); head.className = 'lh';
  const sgl = riSignal(); head.textContent = (d.res.times ? 't = ' + (+d.res.times[t].toFixed(2)) + ' s · ' : '') + 'time point ' + (t + 1) + (sgl ? ' · ' + riSigName(sgl) + ' ' + riSigFmt(sgl, +S.h.signalAt(sgl, t)) : '') + (riStimOn(t) ? ' · stimulus on' : ''); el.appendChild(head);
  for (const s of d.series) {
    const row = document.createElement('div'); row.className = 'lr' + (s.r === RI.sel ? ' on' : ''); const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = riColor(s.r); if (s.r.bg) sw.style.background = `repeating-linear-gradient(90deg, ${riColor(s.r)} 0 4px, transparent 4px 7px)`;
    const nm = document.createElement('span'); nm.className = 'nm'; { const n = s.r.name, k = n.length - n.match(/[^\s_-]*$/)[0].slice(-6).length; for (const t of [n.slice(0, k), n.slice(k)]) { const e = document.createElement('span'); e.textContent = t; nm.append(e); } } /* a long name is cut in the middle: its number stays readable */ const val = document.createElement('span'); val.className = 'vl'; const v = s.v[t]; val.textContent = isFinite(v) ? (d.metric === 'dff' ? v.toFixed(1) + '%' : d.metric === 'ratio' ? v.toFixed(3) : fmtVal(v, true)) : '–';
    row.append(sw, nm, val); row.onclick = () => { RI.sel = RI.only && RI.sel === s.r ? RI.sel : s.r; riUI(); draw(); riPlot(); };
    row.title = s.r.name + '\n' + (!isFinite(v) && d.metric === 'dff' ? 'No ΔF/F0 for this ROI: after subtracting the background its baseline F0 is not above zero. Move the background ROI to a darker place, or set Background to off in the bar above the plot.' : 'Click to select this ROI'); el.appendChild(row);
  }
}
(function () {
  const sec = $('#riSec'); if (!sec) return;
  document.querySelectorAll('#riShapes button').forEach(b => b.onclick = () => { RI.shape = b.dataset.shape; store.set('riShape', RI.shape); annSetTool('roi'); });
  $('#riFollow').onclick = () => { if (RI.following) { RI.cancel = true; return; } riFollow(false); };
  $('#riFollowAll').onclick = () => riFollow(true);
  $('#riFixBtn').onclick = () => { const r = RI.sel; if (!r || !r.track) return; const o = riPose(r, S.t); r.fix = { t: S.t, cx: o.cx, cy: o.cy, ang: o.ang }; annSetTool('roi'); riUI(); draw(); };
  $('#riUnfollow').onclick = () => { const r = RI.sel; if (!r) return; if (r.fix) { r.fix = null; riUI(); draw(); return; } const o = riPose(r, S.t); r.track = null; r.cx = o.cx; r.cy = o.cy; r.ang = o.ang; riChanged(); };
  $('#riBase').onchange = e => { const h = S.h; if (!h) return; const r = pcParseRange(e.target.value, h.nt); if (r) { RI.base = r; RI.baseAuto = false; } else toast('Type the baseline as a range of time points, for example 1-20.'); e.target.value = riBaseText(); riAnalysisChanged(); };
  $('#riBase').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });
  $('#riBg').onchange = e => { RI.bgSub = e.target.checked; riSave(); riUI(); riPlot(); draw(); }; $('#riBgMode').onchange = e => { RI.bgMode = e.target.value; riSave(); riUI(); riPlot(); draw(); }; $('#riDetrend').onchange = e => { RI.detrend = e.target.checked; riSave(); riUI(); riPlot(); draw(); };
  $('#riShow').onchange = e => { RI.show = e.target.checked; draw(); };
  $('#riSig').onchange = e => { RI.sig = +e.target.value; RI.window='each'; RI.missing=false; if (RI.baseAuto && S.h) RI.base = riDefaultBase(S.h); riAnalysisChanged(); };
  $('#riMeasure').onclick = () => riMeasure(); $('#riCsv').onclick = riSaveCsv; $('#riCopy').onclick = riCopy;
  $('#riClear').onclick = () => { if (!RI.rois.length) return; RI.rois = []; RI.picks.clear(); RI.sel = null; RI.res = null; riPlotShow(false); riChanged(true); };
  $('#riPlotBtn').onclick = () => riPlotShow(!RI.open); $('#riClose').onclick = () => riPlotShow(false);
  $('#riMetric').onchange = e => { RI.metric = e.target.value; riSave(); riPlot(); draw(); };
  $('#riOnly').checked = RI.only; $('#riOnly').onchange = e => { RI.picks.clear(); RI.only = e.target.checked; riUI(); store.set('riOnly', RI.only); riPlot(); };
  if ($('#riSigPick')) $('#riSigPick').onclick = riSigOpen;
  $('#riSigStrip').checked = RI.sigStrip; $('#riSigStrip').onchange = e => { RI.sigStrip = e.target.checked; store.set('riSigStrip', RI.sigStrip); riPlot(); };
  $('#riReadout').checked = RI.readout; $('#riReadout').onchange = e => { RI.readout = e.target.checked; store.set('riReadout', RI.readout); draw(); }; $('#riCh').onchange = e => { RI.ch = +e.target.value; if (RI.den === RI.ch && S.h) RI.den = RI.ch === 0 ? 1 : 0; riAnalysisChanged(); }; $('#riDen').onchange = e => { RI.den = +e.target.value; riSave(); riPlot(); };
  const cvp = $('#riCv'), tAt = e => { const G = RI.geom; if (!G) return -1; const r = cvp.getBoundingClientRect(), x = e.clientX - r.left; if (x < G.L - 6 || x > G.L + G.pw + 6) return -1; let best = 0, bd = Infinity; for (let t = 0; t < G.X.length; t++) { const dd = Math.abs(G.xs(G.X[t]) - x); if (dd < bd) { bd = dd; best = t; } } return best; };
  let down = false; stimMarkInit(cvp, tAt);
  cvp.addEventListener('pointermove', e => { const t = tAt(e); if (down && t >= 0) setT(t); if (t !== RI.hover) { RI.hover = t; riPlot(); } });
  cvp.addEventListener('pointerleave', () => { if (RI.hover !== -1) { RI.hover = -1; riPlot(); } });
  cvp.addEventListener('pointerdown', e => { const t = tAt(e); if (t < 0 || RI.marking) return; down = true; cvp.setPointerCapture(e.pointerId); setT(t); });
  cvp.addEventListener('pointerup', () => { down = false; });
  cvp.addEventListener('wheel', e => { const G = RI.geom; if (!G) return; e.preventDefault(); const n = G.X.length, r = cvp.getBoundingClientRect(); let [a, b] = RI.xr || [0, n - 1], sp = b - a;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) { const dx = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / G.pw * sp; a += dx; b += dx; if (a < 0) { b -= a; a = 0; } if (b > n - 1) { a -= b - (n - 1); b = n - 1; } }
    else { const fx = clamp((e.clientX - r.left - G.L) / G.pw, 0, 1), c = a + fx * sp, ns = clamp(sp * Math.exp(clamp(e.deltaY, -60, 60) * (e.ctrlKey ? 0.01 : 0.003)), Math.min(8, n - 1), n - 1); a = c - fx * ns; b = a + ns; if (a < 0) { b -= a; a = 0; } if (b > n - 1) { a -= b - (n - 1); b = n - 1; } a = Math.max(0, a); }
    RI.xr = b - a >= n - 1.01 ? null : [a, b]; riPlot(); }, { passive: false });
  cvp.addEventListener('dblclick', () => { if (RI.xr) { RI.xr = null; riPlot(); } });
  cvp.addEventListener('pointerdown', e => { const R = RI.rowsG, G = RI.geom; if (!R || !G || RI.marking) return; const y = e.clientY - cvp.getBoundingClientRect().top, k = Math.floor((y - R.T) / R.bh); if (k >= 0 && k < R.list.length && y <= G.T + G.ph) { RI.sel = R.list[k].r; riUI(); draw(); riPlot(); } });
  if ($('#riDrift')) $('#riDrift').onclick = () => { if (RI.following) { RI.cancel = true; return; } riDriftCorrect(); };
  if ($('#riView')) { $('#riView').value = RI.view; $('#riView').onchange = e => { RI.view = e.target.value; store.set('riView', RI.view); riPlot(); }; }
  // drag the top edge of the plot to resize it
  const grip = $('#riGrip'); let gy = null;
  grip.addEventListener('pointerdown', e => { gy = { y: e.clientY, h: RI.plotH }; grip.setPointerCapture(e.pointerId); });
  grip.addEventListener('pointermove', e => { if (!gy) return; RI.plotH = clamp(gy.h + gy.y - e.clientY, 120, Math.max(160, window.innerHeight - 260)); $('#riPanel').style.height = RI.plotH + 'px'; draw(); riPlot(); });
  grip.addEventListener('pointerup', () => { if (gy) { gy = null; store.set('riPlotH', RI.plotH); } });
  new ResizeObserver(() => riPlot()).observe(cvp.parentNode);
  riUI();
})();
