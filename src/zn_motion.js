/* ================= motion correction of the whole movie (ZN Viewer 2.8.7) ================= */
// One shift (dx, dy) per time point for the whole picture: rigid, no turning, no bending. This is the first step of suite2p
// (Pachitariu et al. 2016) and of NoRMCorre (Pnevmatikakis & Giovannucci 2017):
//   1. every frame is band-passed (Gaussian of 1 px minus a wide average of about 15 px), so that lamp shading, fixed haze and slow
//      brightness changes drop out, brought to the same contrast, and faded out towards its edges;
//   2. the reference is an average picture, not one frame: the 20 of 300 evenly spaced frames that look most like their average are
//      averaged, the 300 are matched to that, averaged where they fit, and matched again (3 rounds);
//   3. every frame of the movie is matched to that same finished reference by cross-correlation (computed with the Fourier transform),
//      to 0.05 px. Nothing is passed on from frame to frame, so errors cannot add up;
//      Hot pixels of the camera, which stay in place while the tissue moves, are left out before (2.8.8);
//   4. a frame whose best place is hardly better than the second best is not trusted: its shift is taken from its neighbors and it is listed.
//      How much better it can be depends on the tissue: along one long structure the match falls off slowly, also when it is perfect. So the
//      reference is matched to itself first, and a frame is judged by what is possible there.
// The shifts belong to the movie, not to a region. A region sits at (x, y) in the reference picture and at (x + dx[t], y + dy[t]) in
// time point t. Regions are measured on the pixels as recorded; only the pictures used to find cells are shifted (by linear blending).
function mcFFT(re, im, n, inv, tw) {
  // Fourier transform of n = 2^k complex numbers in place (Cooley-Tukey)
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let v = re[i]; re[i] = re[j]; re[j] = v;
      v = im[i]; im[i] = im[j]; im[j] = v;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, step = n / len;
    for (let k = 0; k < half; k++) {
      const c = tw.c[k * step], s = inv ? tw.s[k * step] : -tw.s[k * step];
      for (let i = k; i < n; i += len) {
        const j = i + half, xr = re[j] * c - im[j] * s, xi = re[j] * s + im[j] * c;
        re[j] = re[i] - xr; im[j] = im[i] - xi;
        re[i] += xr; im[i] += xi;
      }
    }
  }
}
function mcTwiddle(n) {
  const c = new Float64Array(n / 2 || 1), s = new Float64Array(n / 2 || 1);
  for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(2 * Math.PI * i / n); s[i] = Math.sin(2 * Math.PI * i / n); }
  return { c, s };
}
function mcFFT2(re, im, W, H, inv, T) {
  // rows, then columns, of a W x H picture
  for (let y = 0; y < H; y++) mcFFT(re.subarray(y * W, y * W + W), im.subarray(y * W, y * W + W), W, inv, T.x);
  const a = T.a, b = T.b;
  for (let x = 0; x < W; x++) {
    for (let y = 0, i = x; y < H; y++, i += W) { a[y] = re[i]; b[y] = im[i]; }
    mcFFT(a, b, H, inv, T.y);
    for (let y = 0, i = x; y < H; y++, i += W) { re[i] = a[y]; im[i] = b[y]; }
  }
}
function mcBox(a, w, h, r) {
  // mean of (2r + 1) x (2r + 1) pixels, edges repeated; the running sum makes the time independent of r
  const t = new Float32Array(a.length), o = new Float32Array(a.length), k = 1 / (2 * r + 1), sum = new Float64Array(w);
  for (let y = 0; y < h; y++) {
    const p = y * w;
    let s = a[p] * (r + 1);
    for (let i = 1; i <= r; i++) s += a[p + Math.min(i, w - 1)];
    for (let x = 0; x < w; x++) {
      t[p + x] = s * k;
      s += a[p + Math.min(x + r + 1, w - 1)] - a[p + Math.max(x - r, 0)];
    }
  }
  for (let i = -r; i <= r; i++) { const p = Math.max(0, Math.min(h - 1, i)) * w; for (let x = 0; x < w; x++) sum[x] += t[p + x]; }
  for (let y = 0; y < h; y++) {
    const p = y * w, q = Math.min(y + r + 1, h - 1) * w, m = Math.max(y - r, 0) * w;
    for (let x = 0; x < w; x++) { o[p + x] = sum[x] * k; sum[x] += t[q + x] - t[m + x]; }
  }
  return o;
}
function mcFilter(a, w, h) {
  // band-pass: Gaussian of 1 px (weights 1 4 6 4 1) minus the local mean (running mean of 25 px, twice: about a Gaussian of 10 px); then mean 0, SD 1,
  // and values beyond 4 SD cut off, so that one bright flash does not decide the match
  const g = new Float32Array(a.length), t = new Float32Array(a.length), n = a.length;
  for (let y = 0; y < h; y++) for (let x = 0, p = y * w; x < w; x++) {
    const l = x > 0 ? x - 1 : 0, l2 = x > 1 ? x - 2 : 0, r = x < w - 1 ? x + 1 : w - 1, r2 = x < w - 2 ? x + 2 : w - 1;
    t[p + x] = (a[p + l2] + a[p + r2] + 4 * (a[p + l] + a[p + r]) + 6 * a[p + x]) / 16;
  }
  for (let y = 0; y < h; y++) {
    const p = y * w, u = Math.max(0, y - 1) * w, u2 = Math.max(0, y - 2) * w, d = Math.min(h - 1, y + 1) * w, d2 = Math.min(h - 1, y + 2) * w;
    for (let x = 0; x < w; x++) g[p + x] = (t[u2 + x] + t[d2 + x] + 4 * (t[u + x] + t[d + x]) + 6 * t[p + x]) / 16;
  }
  // subtracted twice: once takes away slopes, the second time also the bend of a lamp spot or a dark rim
  let s = 0, q = 0;
  for (const from of [a, g]) { const b = mcBox(mcBox(from, w, h, 12), w, h, 12); for (let i = 0; i < n; i++) g[i] -= b[i]; }
  for (let i = 0; i < n; i++) { s += g[i]; q += g[i] * g[i]; }
  s /= n;
  const sd = Math.sqrt(Math.max(0, q / n - s * s)) || 1;
  for (let i = 0; i < n; i++) g[i] = Math.max(-4, Math.min(4, (g[i] - s) / sd));
  return g;
}
function mcSetup(w, h, maxShift) {
  // sizes rounded up to a power of two, and the window: 1 in the middle, falling to 0 over the outer 1/4 on each side
  let W = 2, H = 2;
  while (W < w) W *= 2;
  while (H < h) H *= 2;
  const fade = n => Float32Array.from({ length: n }, (_, i) => { const e = Math.min(i + 0.5, n - i - 0.5) / (n / 4); return e >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * e); });
  return { w, h, W, H, wx: fade(w), wy: fade(h), max: maxShift, T: { x: mcTwiddle(W), y: mcTwiddle(H), a: new Float64Array(H), b: new Float64Array(H) } };
}
function mcSpectrum(m, f, g) {
  // spectrum of one windowed picture, or of two at once as real and imaginary part; and the length of each
  const { w, h, W, H, wx, wy } = m, re = new Float64Array(W * H), im = new Float64Array(W * H);
  let nf = 0, ng = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = wx[x] * wy[y], i = y * W + x, p = y * w + x;
    re[i] = f[p] * k; nf += re[i] * re[i];
    if (g) { im[i] = g[p] * k; ng += im[i] * im[i]; }
  }
  mcFFT2(re, im, W, H, false, m.T);
  return { re, im, n: [Math.sqrt(nf), Math.sqrt(ng)] };
}
function mcPeak(c, m, norm) {
  // best place in the cross-correlation c (shift 0 at index 0, negative shifts wrapped around), refined to 0.05 px
  const { W, H, max } = m, at = (x, y) => c[(y & H - 1) * W + (x & W - 1)], mx = Math.min(max, W / 2 - 6), my = Math.min(max, H / 2 - 6);
  let v = -Infinity, bx = 0, by = 0;
  for (let y = -my; y <= my; y++) for (let x = -mx; x <= mx; x++) { const q = at(x, y); if (q > v) { v = q; bx = x; by = y; } }
  // the best value at least 6 px away: a clear match stands well above it
  let second = 0;
  for (let y = -my; y <= my; y++) for (let x = -mx; x <= mx; x++) if (Math.abs(x - bx) > 6 || Math.abs(y - by) > 6) second = Math.max(second, at(x, y));
  // between pixels: the correlation is smooth, so windowed-sinc (Lanczos-5) interpolation gives its value anywhere; coarse, then fine steps
  const L = d => { const o = new Float64Array(11); for (let i = -5; i <= 5; i++) { const u = d - i; o[i + 5] = Math.abs(u) < 1e-9 ? 1 : Math.abs(u) >= 5 ? 0 : 5 * Math.sin(Math.PI * u) * Math.sin(Math.PI * u / 5) / (Math.PI * Math.PI * u * u); } return o; };
  const val = (dx, dy) => { const kx = L(dx), ky = L(dy); let s = 0; for (let j = 0; j < 11; j++) { let r = 0; for (let i = 0; i < 11; i++) r += kx[i] * at(bx + i - 5, by + j - 5); s += ky[j] * r; } return s; };
  let fx = 0, fy = 0, best = v;
  for (const st of [0.5, 0.25, 0.1, 0.05]) for (let moved = true, k = 0; moved && k < 4; k++) {
    moved = false;
    const ox = fx, oy = fy;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) { const q = val(ox + i * st, oy + j * st); if (q > best) { best = q; fx = ox + i * st; fy = oy + j * st; moved = true; } }
  }
  return { dx: bx + fx, dy: by + fy, score: norm > 0 ? best / norm : 0, second: norm > 0 ? second / norm : 0 };
}
function mcMatch(m, ref, f, g) {
  // where f (and g) lies against the reference: the peak of the cross-correlation, F x conj(R) transformed back
  const s = mcSpectrum(m, f, g), { re, im } = s, R = ref, k = 1 / (m.W * m.H);
  for (let i = 0; i < re.length; i++) {
    const a = re[i], b = im[i];
    re[i] = (a * R.re[i] + b * R.im[i]) * k;
    im[i] = (b * R.re[i] - a * R.im[i]) * k;
  }
  mcFFT2(re, im, m.W, m.H, true, m.T);
  const out = [mcPeak(re, m, s.n[0] * R.n[0])];
  if (g) out.push(mcPeak(im, m, s.n[1] * R.n[0]));
  return out;
}
function mcShift(a, w, h, dx, dy, fill) {
  // the picture as it would look without the shift: out(x, y) = a(x + dx, y + dy), linear blending; outside the frame: fill
  const o = new Float32Array(w * h).fill(fill), ix = Math.floor(dx), iy = Math.floor(dy), fx = dx - ix, fy = dy - iy;
  const y0 = Math.max(0, -iy), y1 = Math.min(h - 1, h - 1 - iy - (fy > 0 ? 1 : 0)), x0 = Math.max(0, -ix), x1 = Math.min(w - 1, w - 1 - ix - (fx > 0 ? 1 : 0));
  const a00 = (1 - fx) * (1 - fy), a10 = fx * (1 - fy), a01 = (1 - fx) * fy, a11 = fx * fy, r = fx > 0 ? 1 : 0, d = fy > 0 ? w : 0;
  for (let y = y0; y <= y1; y++) for (let x = x0, i = (y + iy) * w + x0 + ix; x <= x1; x++, i++) o[y * w + x] = a[i] * a00 + a[i + r] * a10 + a[i + d] * a01 + a[i + d + r] * a11;
  return o;
}

/* ---------- the app: reading the movie, the matching on several CPU cores, and what is kept ---------- */
// RI.mc = { dx, dy, score, bad, t0, by, bg, ... }: the shifts of the open movie in pixels, 0 in time point t0; null when not corrected
const MC = { hold: false, where: '', ch: null, max: 0, wait: false }; // where: 'all', 'area' or '' (automatic); ch: channel or null; max: largest shift in pixels, 0 = automatic; wait: an area is being drawn for the correction
function mcServe(state, q) { // one job: in a worker, or here when workers are not available
  const pack = f => Int8Array.from(f, v => Math.round(v * 31)); // SD 1 becomes 31: plenty for matching, a quarter of the memory
  if (q.size) state.m = mcSetup(q.size[0], q.size[1], q.size[2]);
  if (q.ref) state.ref = mcSpectrum(state.m, q.ref);
  if (!q.frames) return null;
  const f = q.raw ? q.frames.map(a => pack(mcFilter(a, state.m.w, state.m.h))) : q.frames;
  return { f: q.keep ? f : null, r: q.match ? mcMatch(state.m, state.ref, f[0], f[1]) : null };
}
function mcTeam() { // a few workers, each with its own copy of the reference
  const n = clamp((navigator.hardwareConcurrency || 4) - 2, 1, 6), lanes = [];
  let url;
  try {
    url = URL.createObjectURL(new Blob([[mcFFT, mcTwiddle, mcFFT2, mcBox, mcFilter, mcSetup, mcSpectrum, mcPeak, mcMatch, mcServe].join('\n') + '\nconst state={};self.onmessage=e=>self.postMessage(mcServe(state,e.data));'], { type: 'text/javascript' }));
    for (let i = 0; i < n; i++) {
      const w = new Worker(url);
      lanes.push({ stop: () => w.terminate(), ask: q => new Promise((ok, no) => { w.onmessage = e => ok(e.data); w.onerror = e => { e.preventDefault(); no(Error(e.message || 'worker failed')); }; w.postMessage(q); }) });
    }
  } catch { lanes.forEach(x => x.stop()); const state = {}; return [{ stop() {}, ask: async q => mcServe(state, q) }]; } finally { if (url) URL.revokeObjectURL(url); }
  return lanes;
}
const mcAt = t => RI.mc ? [RI.mc.dx[t] || 0, RI.mc.dy[t] || 0] : [0, 0];
const mcMoves = r => !!RI.mc && !r.track && (!r.bg || RI.mc.bg); // regions that go with the tissue; one that follows its own cell does not
const riMoves = r => !!(r.track || r.fix || mcMoves(r));
function mcRange() { // smallest and largest shift over the movie
  if (!RI.mc) return { x0: 0, x1: 0, y0: 0, y1: 0 };
  const o = { x0: 0, x1: 0, y0: 0, y1: 0 };
  for (let t = 0; t < RI.mc.dx.length; t++) { const [x, y] = mcAt(t); o.x0 = Math.min(o.x0, x); o.x1 = Math.max(o.x1, x); o.y0 = Math.min(o.y0, y); o.y1 = Math.max(o.y1, y); }
  return o;
}
function mcSettle(r) { r.free = false; riSetPose(r, S.t, { cx: r.cx, cy: r.cy, ang: r.ang }); return r; } // drawn or imported on the time point shown: keep it there, and let it go with the tissue
// Hot pixels of a camera stay in place while the tissue moves. In dim movies they would hold the match, and the drift would be missed.
// In the average of the movie such a pixel stands alone: more than 6 SD above the median of its 8 neighbors, and at most one neighbor
// reaches 30% of that. (The microscope spreads the light of real structures over several pixels.) Returns their places.
function mcHot(a, w, h) {
  const d = new Float32Array(a.length), n = new Float32Array(8), hot = [], around = (x, y) => { let k = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) n[k++] = a[Math.max(0, Math.min(h - 1, y + j)) * w + Math.max(0, Math.min(w - 1, x + i))]; return n.sort(); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = around(x, y); d[y * w + x] = a[y * w + x] - (q[3] + q[4]) / 2; }
  const s = Float32Array.from(d, Math.abs).sort()[a.length >> 1] * 1.4826; // SD from the median distance
  if (!(s > 0)) return hot;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * w + x; if (d[p] > 6 * s) { const q = around(x, y); if (q[6] - (q[3] + q[4]) / 2 < 0.3 * d[p]) hot.push(p); } }
  return hot.length > a.length / 50 ? [] : hot; // so many are part of the picture
}
function mcCool(o, w, h, hot) { // each hot pixel gets the median of its neighbors that are not hot
  const is = new Set(hot);
  for (const p of hot) { const x = p % w, y = (p - x) / w, q = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const u = x + i, v = y + j; if (u >= 0 && v >= 0 && u < w && v < h && !is.has(v * w + u)) q.push(o[v * w + u]); } if (q.length) { q.sort((a, b) => a - b); o[p] = (q[q.length - 1 >> 1] + q[q.length >> 1]) / 2; } }
  return o;
}
function mcTrust(list, max, self = 0) { // self: second best / best for the reference on itself. Time points without a clear best place; their shift is taken from the neighbors, in a straight line
  const s = list.map(o => o.score).sort((a, b) => a - b), med = s[s.length >> 1] || 0, lim = Math.max(0.7, (1 + self) / 2);
  const bad = list.map(o => !(o.score > 0) || o.second > lim * o.score || o.score < 0.4 * med || Math.max(Math.abs(o.dx), Math.abs(o.dy)) >= max), good = [];
  bad.forEach((b, t) => { if (!b) good.push(t); });
  if (!good.length) return null;
  let k = 0;
  list.forEach((o, t) => {
    if (!bad[t]) return;
    while (k < good.length && good[k] < t) k++;
    const a = good[Math.max(0, k - 1)], b = good[Math.min(k, good.length - 1)], u = b > a ? clamp((t - a) / (b - a), 0, 1) : 0;
    o.dx = list[a].dx + (list[b].dx - list[a].dx) * u;
    o.dy = list[a].dy + (list[b].dy - list[a].dy) * u;
  });
  return bad.map((b, t) => b ? t : -1).filter(t => t >= 0);
}
function mcChanged() { // the shifts came or went: the pictures for finding cells and the curves are made anew
  if (riFS() && RI.stack.part) riResetCache(); else sdInvalidate();
  SD.last = null; RI.stale = !!RI.res;
  riChanged(); mcUI();
  if (SD.show) sdShowMap(true);
}
function riDrifted() { return !!RI.mc || RI.rois.some(r => r.track && /^Drift correction/.test(r.track.by)); }
function mcUndo() {
  let back = 0;
  for (const r of RI.rois) if (r.track && /^Drift correction/.test(r.track.by)) { // files saved before 2.8.7 keep the shifts with every region
    r.track = r.trackPrev || null;
    if (r.trackPrev) back++;
    r.trackPrev = null;
    r.fix = null;
  }
  RI.mc = null; MC.hold = false;
  toastOk('Drift correction removed; the ROIs stay where they are drawn' + (back ? `, and ${back} ROI${back > 1 ? 's follow their cells' : ' follows its cell'} again.` : '.'));
  mcChanged();
}
// ---------- the settings: a change corrects again, from the pixels as recorded ----------
const mcInArea = () => SD.area?.length > 2 && (MC.where ? MC.where === 'area' : RI.mc ? /, region \d/.test(RI.mc.by) : true);
function mcField(h) { // the whole picture, or the box around the detection area; pictures wider than 512 px are averaged b x b first
  let X0 = 0, Y0 = 0, X1 = h.nx, Y1 = h.ny;
  if (mcInArea()) {
    const xs = SD.area.map(p => p[0]), ys = SD.area.map(p => p[1]), wide = (a, b, n) => { const c = (a + b) / 2, r = Math.max(32, (b - a) / 2 + 12); return [clamp(Math.floor(c - r), 0, n), clamp(Math.ceil(c + r), 0, n)]; };
    [X0, X1] = wide(Math.min(...xs), Math.max(...xs), h.nx); [Y0, Y1] = wide(Math.min(...ys), Math.max(...ys), h.ny);
  }
  const b = Math.ceil(Math.max(X1 - X0, Y1 - Y0) / 512), fw = Math.floor(h.nx / b), fh = Math.floor(h.ny / b), ox = Math.floor(X0 / b), oy = Math.floor(Y0 / b), nx = Math.min(fw - ox, Math.floor((X1 - X0) / b)), ny = Math.min(fh - oy, Math.floor((Y1 - Y0) / b)), side = Math.min(nx, ny);
  return { b, fw, fh, ox, oy, nx, ny, auto: Math.round(Math.max(10, 0.2 * side)), least: 8, most: Math.max(10, Math.round(0.4 * side)) }; // shifts in averaged pixels
}
const mcChan = h => clamp(MC.ch ?? (+$('#riTrkCh').value || 0), 0, h.nw - 1);
async function mcAgain() {
  mcUI(); if (!RI.mc) return; const h = S.h, n = MC.asked = (MC.asked || 0) + 1;
  while (S.h === h && n === MC.asked && (RI.busy || PC.busy || SD.busy || TS.busy)) await new Promise(r => setTimeout(r, 100));
  if (S.h === h && n === MC.asked && RI.mc) await riDriftCorrect(true);
}
function mcReset() { MC.hold = false; MC.where = ''; MC.ch = null; MC.max = 0; MC.wait = false; }
async function riDriftCorrect(again) { // again: a setting was changed; the regions keep their places
  const h = S.h;
  if (!h || h.nt < 2 || RI.busy || PC.busy) return;
  if (riDrifted() && again !== true) { mcUndo(); return; }
  const w = mcChan(h), t0 = again === true && RI.mc ? RI.mc.t0 : S.t, nt = h.nt, proj = S.proj ? PC.mode : null, z = S.z, z0 = PC.z0, z1 = PC.z1, src = riSrcText();
  const { b, fw, fh, ox, oy, nx, ny, auto, least, most } = mcField(h), inArea = mcInArea(), byHand = MC.max > 0;
  if (Math.min(nx, ny) < 24) { toast('This picture is too small to measure its movement.'); return; }
  const max = byHand ? clamp(Math.round(MC.max / b), least, most) : auto, st = riStackOk() && !RI.stack.fill ? RI.stack : null, pool = !st && !proj && h.rawPlane && h.flipY !== true ? riPool() : null;
  let hot = [];
  const load = async t => {
    let f = null;
    if (pool) {
      const rp = await h.rawPlane(h.sec(w, z, t));
      if (rp && rp.W === h.nx && rp.H === h.ny) f = (await pool.run({ raw: rp.raw, comp: rp.comp, bps: rp.bps, W: rp.W, H: rp.H, b, nxb: fw, nyb: fh, x0: 0, y0: 0 }, [rp.raw.buffer])).out;
    }
    if (!f) f = trkImage(st ? st.p[w][t] : proj ? await projectSections(h, w, t, proj, z0, z1) : (await readSections(h, [h.sec(w, z, t)]))[0], h.nx, h.ny, h.flipY, b).d;
    const o = new Float32Array(nx * ny);
    for (let y = 0; y < ny; y++) for (let x = 0, p = (y + oy) * fw + ox; x < nx; x++) o[y * nx + x] = f[p + x];
    return hot.length ? mcCool(o, nx, ny, hot) : o;
  };
  const team = mcTeam();
  PC.busy = true; RI.following = true; RI.cancel = false;
  pcUI(); riUI(); showBusy(true);
  let last = 0;
  const alive = async (s, force) => {
    if (S.h !== h || RI.cancel) throw Error('stopped');
    if (force || performance.now() - last > 120) { last = performance.now(); $('#riStatus').textContent = $('#busy').textContent = s; await new Promise(r => setTimeout(r)); }
  };
  const each = (n, job) => { let next = 0; return Promise.all(team.map(async lane => { while (next < n) { const i = next; next += 2; await job(lane, i, i + 1 < n ? [i, i + 1] : [i]); } })); };
  try {
    await Promise.all(team.map(l => l.ask({ size: [nx, ny, max] })));
    // hot pixels, from the average of up to 40 time points
    { const k = Math.min(nt, 40), sum = new Float32Array(nx * ny); if (k >= 10) { for (let i = 0; i < k; i++) { const f = await load(Math.round(i * (nt - 1) / (k - 1))); for (let j = 0; j < sum.length; j++) sum[j] += f[j] / k; await alive('Correcting drift…'); } hot = mcHot(sum, nx, ny); } }
    // the reference picture
    const n = Math.min(nt, 300), ts = Array.from({ length: n }, (_, i) => Math.round(i * (nt - 1) / (n - 1))), F = new Array(n);
    let done = 0;
    await each(n, async (lane, i, ks) => {
      const r = await lane.ask({ frames: await Promise.all(ks.map(k => load(ts[k]))), raw: true, keep: true });
      ks.forEach((k, j) => { F[k] = r.f[j]; }); done += ks.length;
      await alive(`Correcting drift… making the reference picture ${Math.round(100 * done / n)}%`);
    });
    const mean = async (ids, sh) => {
      const o = new Float32Array(nx * ny);
      for (const i of ids) { const q = sh ? mcShift(F[i], nx, ny, sh[i].dx, sh[i].dy, 0) : F[i]; for (let j = 0; j < o.length; j++) o[j] += q[j]; await alive('Correcting drift… averaging'); }
      for (let j = 0; j < o.length; j++) o[j] /= ids.length;
      return o;
    };
    const ids = F.map((_, i) => i), all = await mean(ids), like = F.map(f => { let s = 0, q = 0; for (let j = 0; j < f.length; j++) { s += f[j] * all[j]; q += f[j] * f[j]; } return q > 0 ? s / Math.sqrt(q) : -Infinity; });
    let ref = await mean(ids.slice().sort((a, c) => like[c] - like[a]).slice(0, 20));
    const alone = async () => { const q = (await team[0].ask({ frames: [ref], match: true })).r[0]; return q.score > 0 ? q.second / q.score : 0; }; // how clear the best place can be at most
    for (let round = 0; round < 3; round++) {
      await Promise.all(team.map(l => l.ask({ ref })));
      const self = await alone();
      const sh = new Array(n);
      await each(n, async (lane, i, ks) => { const r = await lane.ask({ frames: ks.map(k => F[k]), match: true }); ks.forEach((k, j) => { sh[k] = r.r[j]; }); await alive(`Correcting drift… reference, round ${round + 1} of 3`); });
      const lost = new Set(mcTrust(sh, max, self) || ids);
      if (lost.size === n) throw Error('no time point matches the average picture. Try another channel, or draw a detection area around a part with clear structures');
      ref = await mean(ids.filter(i => !lost.has(i)), sh);
    }
    F.length = 0;
    // every time point against the finished reference
    await Promise.all(team.map(l => l.ask({ ref })));
    const self = await alone(), long = self > 0.7, out = new Array(nt);
    done = 0;
    await each(nt, async (lane, i, ks) => {
      const r = await lane.ask({ frames: await Promise.all(ks.map(load)), raw: true, match: true });
      ks.forEach((t, j) => { out[t] = r.r[j]; }); done += ks.length;
      await alive(`Correcting drift… ${Math.round(100 * done / nt)}%`);
    });
    const bad = mcTrust(out, max, self);
    if (!bad) throw Error('no time point matches the average picture. Try another channel, or draw a detection area around a part with clear structures');
    const r2 = v => Math.round(v * 100) / 100, at = k => Float64Array.from(out, o => r2((o[k] - out[t0][k]) * b));
    if (RI.mc) mcView(S.t, t0);
    RI.mc = {
      ch: w, max: byHand ? max * b : 0, dx: at('dx'), dy: at('dy'), score: Float32Array.from(out, o => r2(Math.max(0, o.score))), bad, t0, bg: !!$('#riDriftBg')?.checked,
      by: `whole-field shift, ${chanDesc(S.ch[w], w)}, ${src}, ` + (inArea ? `region ${nx * b} × ${ny * b} px` : 'whole picture') + (b > 1 ? `, ${b}×${b} pixels averaged` : '') + `, reference: average of ${n} time points, matched in 3 rounds` + (byHand ? `, largest shift ${max * b} px` : '') + (hot.length ? `, ${hot.length} hot pixel${hot.length > 1 ? 's' : ''} left out` : '') + (long ? ', long structure: less certain along it than across' : '')
    };
    mcView(t0, S.t);
    if (bad.length) { const mv = $('#znMove'); if (mv.classList.contains('fold')) { mv.classList.remove('fold'); mv.querySelector('h4').setAttribute('aria-expanded', 'true'); } mcUI(); { const see = () => $('#mcRow').scrollIntoView({ block: 'nearest' }); see(); requestAnimationFrame(see); setTimeout(see, 60); } } // time points without a clear match: show the curve; not kept as a setting
    const g = mcRange(), big = Math.max(...RI.mc.dx.map((v, t) => Math.hypot(v, RI.mc.dy[t]))), own = RI.rois.filter(r => r.track).length;
    toastOk((big < 0.5 ? 'The tissue hardly moves: ' : 'Drift corrected: ') + `${riFix1(g.x1 - g.x0)} px sideways and ${riFix1(g.y1 - g.y0)} px up and down.` + (long ? ' The picture is mostly one long structure: the shift along it is less certain than across it.' : '') + (bad.length ? ` No clear match at ${bad.length} time point${bad.length > 1 ? 's' : ''} (red in the curve under Drift correction settings).` : '') + (own ? ` Unchanged: ${own} ROI${own > 1 ? 's that follow their' : ' that follows its'} own cell.` : ''));
    const match = Float32Array.from(RI.mc.score).sort()[nt >> 1];
    if (match < 0.3) toast('The cells are very dim here: a single time point looks little like the average picture, so these shifts can be wrong by several pixels. Look at the curve of the shift, or correct drift with a brighter channel.', 12000);
    else if (bad.length > nt / 5) toast(`Check this drift correction: ${bad.length} of ${nt} time points had no clear match. Try another channel, or draw a detection area around a part with clear structures.`, 10000);
  } catch (e) {
    if (e.message === 'stopped') { if (S.h === h) toast('Drift correction was cancelled.'); } else { console.error(e); toast('Could not correct drift: ' + e.message, 9000); }
  } finally {
    team.forEach(l => l.stop());
    PC.busy = false; RI.following = false; RI.cancel = false;
    showBusy(false); pcUI();
    if (S.h === h && RI.mc) mcChanged(); else riUI();
  }
}
/* ---------- saving, showing ---------- */
function mcToFile() {
  const m = RI.mc; if (!m) return undefined;
  return { method: m.by, channel: m.ch >= 0 ? m.ch + 1 : undefined, largest_shift_px: m.max || undefined, zero_at_time_point: m.t0 + 1, moves_background_region: m.bg, dx_px: Array.from(m.dx), dy_px: Array.from(m.dy), match: Array.from(m.score, v => Math.round(v * 100) / 100), no_clear_match_at_time_points: m.bad.map(t => t + 1), use: 'A region without its own track is at (x + dx, y + dy) in every time point.' };
}
function mcFromFile(o, h) {
  const list = k => Array.isArray(o?.[k]) && o[k].length === h.nt && o[k].every(v => Number.isFinite(v)) ? o[k] : null, dx = list('dx_px'), dy = list('dy_px');
  if (!dx || !dy) return null;
  return { ch: o.channel >= 1 && o.channel <= h.nw ? o.channel - 1 : undefined, max: +o.largest_shift_px > 0 ? +o.largest_shift_px : 0, dx: Float64Array.from(dx), dy: Float64Array.from(dy), score: Float32Array.from(list('match') || dx.map(() => 1)), bad: (Array.isArray(o.no_clear_match_at_time_points) ? o.no_clear_match_at_time_points : []).map(t => t - 1).filter(t => t >= 0 && t < h.nt), t0: clamp((+o.zero_at_time_point || 1) - 1, 0, h.nt - 1), bg: !!o.moves_background_region, by: String(o.method || '') };
}
function mcText() { // for the records and Methods
  const m = RI.mc; if (!m) return ''; const g = mcRange();
  return `Drift correction: ${m.by}. Rigid shift without turning, found by cross-correlation of band-passed pictures. The tissue moved ${riFix1(g.x1 - g.x0)} px in x and ${riFix1(g.y1 - g.y0)} px in y. The ROIs were moved with it; their values come from the pixels as recorded. ROI positions are given for time point ${m.t0 + 1}.` + (m.bad.length ? ` ${m.bad.length} time points without a clear match took their shift from the neighbors: ${m.bad.slice(0, 40).map(t => t + 1).join(', ')}${m.bad.length > 40 ? '…' : ''}.` : '');
}
function mcView(from, to) { // "Hold still": the view goes with the tissue, so the tissue stays in place on the screen
  if (!MC.hold || !RI.mc || PC.lock) return; const [x0, y0] = mcAt(from), [x1, y1] = mcAt(to), v = S.view;
  v.ox -= (x1 - x0) * v.scale; v.oy -= (y1 - y0) * v.scale;
}
function mcSync() { // at every drawing: the time point may have changed
  const t = S.t, from = MC.t; MC.t = t; if (!RI.mc || from === t) return; if (from < S.h.nt) mcView(from, t); mcDraw();
}
function mcUI() {
  const row = $('#mcRow'); if (!row) return; mcSetUI(); const m = RI.mc; row.style.display = m && S.h ? '' : 'none'; if (!m || !S.h) return;
  $('#mcHold').checked = MC.hold; $('#riEdge').checked = !!RI.edge;
  const g = mcRange(), n = m.bad.length;
  $('#mcNote').textContent = `Moved ${riFix1(g.x1 - g.x0)} px in x, ${riFix1(g.y1 - g.y0)} px in y. ` + (n ? `No clear match at time point${n > 1 ? 's' : ''} ${m.bad.slice(0, 8).map(t => t + 1).join(', ')}${n > 8 ? '…' : ''} (red): the shift between the neighbors is used there.` : 'Every time point had a clear match.');
  mcDraw();
}
function mcSetUI() { // the settings above the curve
  const h = S.h; if (!$('#mcSet') || !h || h.nt < 2) return; const area = mcInArea(), wait = RI.busy || PC.busy || SD.busy || TS.busy, F = mcField(h);
  for (const b of document.querySelectorAll('[data-mc]')) { const on = !MC.wait && b.dataset.mc === (area ? 'area' : 'all'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.disabled = wait; }
  document.querySelector('[data-mc=area]').textContent = MC.wait && SD.areaMode ? 'Drag on the image…' : SD.area ? 'Search area' : 'Draw area'; $('#mcRedraw').hidden = !area; $('#mcRedraw').disabled = wait;
  const c = $('#mcCh'), sig = S.ch.map((q, i) => chanDesc(q, i)).join('|'); $('#mcChRow').hidden = h.nw < 2; if (c.dataset.sig !== sig) { c.dataset.sig = sig; c.replaceChildren(...S.ch.map((q, i) => { const o = znNew('option', '', chanDesc(q, i)); o.value = i; return o; })); } if (document.activeElement !== c) c.value = mcChan(h); c.disabled = wait;
  const r = $('#mcMax'); r.min = F.least * F.b; r.max = F.most * F.b; r.step = F.b; if (document.activeElement !== r) r.value = MC.max || F.auto * F.b; r.disabled = wait; const q = $('#mcMaxN'); q.min = r.min; q.max = r.max; q.step = r.step; q.disabled = wait; if (document.activeElement !== q) q.value = MC.max ? r.value : F.auto * F.b;
}
function mcBuild() { // called by zn_pages.js, when the page is laid out
  const g = $('#znMove'), say = znNew('div', 'dim', 'Does it still move? Change a setting; the correction runs again. Regions keep their places.'), box = znNew('div'), one = znNew('details'); say.id = 'mcSay'; box.id = 'mcSet'; one.id = 'mcOne';
  box.innerHTML = `<div class="pcrow"><span title="Where the shift is measured. Choose a part with clear structures that moves as one, without what moves by itself.">Measure in</span><div class="tsBy" role="group" aria-label="Measure in"><button type="button" data-mc="all">Whole picture</button><button type="button" data-mc="area" title="The box around the area you draw. It is the same area as under Auto detection settings."></button><button type="button" id="mcRedraw" title="Draw another area (Esc cancels)">Redraw</button></div></div>
    <div class="pcrow" id="mcChRow"><span title="The channel in which the shift is measured. Pick the one with the clearest structures in every time point; the result is used for all channels.">Channel</span><select id="mcCh"></select></div>
    <div class="pcrow" id="mcMaxRow"><span id="mcMaxName" title="How far the tissue may move from its average place. Smaller: false matches far away are ruled out. Larger: for tissue that moves a lot. Double-click: automatic.">Largest shift</span><input type="range" id="mcMax" aria-label="Largest shift" title="Double-click: automatic, one fifth of the shorter side"><input type="number" id="mcMaxN" aria-label="Largest shift, in pixels"><span>px</span></div>`;
  g.querySelector('h4').after(say, box, $('#riDriftBgL'), $('#mcRow'), one); one.append(znNew('summary', '', 'Follow single cells instead'), $('#riFollowRow'), $('#riTrkOpt'));
  const drawIt = () => { MC.wait = SD.areaMode = !SD.areaMode; if (SD.areaMode) annSetTool('roi'); sdUI(); mcUI(); };
  for (const b of box.querySelectorAll('[data-mc]')) b.onclick = () => { if (b.dataset.mc === 'area' && !SD.area || SD.areaMode) { drawIt(); return; } MC.where = b.dataset.mc; mcAgain(); };
  $('#mcRedraw').onclick = drawIt; $('#mcCh').onchange = e => { MC.ch = +e.target.value; e.target.blur(); mcAgain(); };
  const r = $('#mcMax'); r.oninput = () => { MC.max = +r.value; $('#mcMaxN').value = r.value; }; r.onchange = () => { r.blur(); mcAgain(); }; r.ondblclick = $('#mcMaxName').ondblclick = () => { MC.max = 0; r.blur(); mcAgain(); };
  $('#mcMaxN').onchange = e => { const q = e.target, v = +q.value; if (v > 0) MC.max = clamp(v, +q.min, +q.max); q.blur(); mcAgain(); };
}
function mcDraw() { // the shift curve: x blue, y orange, red where there was no clear match, a line at the time point shown
  const cv = $('#mcCv'), m = RI.mc; if (!cv || !m || !cv.clientWidth) return;
  const r = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight, nt = m.dx.length; cv.width = W * r; cv.height = H * r;
  const g = cv.getContext('2d'), a = mcRange(), lo = Math.min(a.x0, a.y0, -0.5), hi = Math.max(a.x1, a.y1, 0.5), X = t => 26 + (W - 30) * t / Math.max(1, nt - 1), Y = v => 5 + (H - 10) * (hi - v) / (hi - lo), css = getComputedStyle(document.documentElement);
  g.scale(r, r); g.font = '10px system-ui, sans-serif'; g.fillStyle = css.getPropertyValue('--muted') || '#889'; g.textAlign = 'right'; g.textBaseline = 'middle';
  g.fillText(riFix1(hi).toFixed(hi - lo < 4 ? 1 : 0), 22, Y(hi) + 3); g.fillText(riFix1(lo).toFixed(hi - lo < 4 ? 1 : 0), 22, Y(lo) - 3);
  g.strokeStyle = 'rgba(128,140,160,.45)'; g.beginPath(); g.moveTo(26, Y(0)); g.lineTo(W - 4, Y(0)); g.stroke();
  g.fillStyle = 'rgba(235,70,70,.55)'; for (const t of m.bad) g.fillRect(X(t) - 0.75, 3, 1.5, H - 6);
  for (const [d, c] of [[m.dx, '#338ced'], [m.dy, '#e76624']]) { g.strokeStyle = c; g.lineWidth = 1.2; g.beginPath(); d.forEach((v, t) => t ? g.lineTo(X(t), Y(v)) : g.moveTo(X(t), Y(v))); g.stroke(); }
  g.strokeStyle = css.getPropertyValue('--text') || '#ccc'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(S.t), 2); g.lineTo(X(S.t), H - 2); g.stroke();
}
(function () {
  const cv = $('#mcCv'); if (!cv) return; new ResizeObserver(() => mcDraw()).observe(cv); // also when the settings are opened
  const go = e => { if (!RI.mc || !S.h) return; const q = cv.getBoundingClientRect(); setT(Math.round((e.clientX - q.left - 26) / (q.width - 30) * (S.h.nt - 1))); };
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); go(e); }; cv.onpointermove = e => { if (e.buttons & 1) go(e); };
  $('#mcHold').onchange = e => { if (e.target.checked) MC.hold = true; else { mcView(S.t, RI.mc ? RI.mc.t0 : S.t); MC.hold = false; } draw(); };
  $('#riEdge').onchange = e => { RI.edge = e.target.checked; riChanged(); };
  $('#riDriftBg').onchange = e => { // a background region stays where it is in the time point shown
    if (!RI.mc) return; const bg = RI.rois.filter(r => r.bg && !r.track), at = bg.map(r => riPose(r, S.t)); RI.mc.bg = e.target.checked; bg.forEach((r, i) => riSetPose(r, S.t, at[i])); riChanged();
  };
})();
