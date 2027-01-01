/* ================= sensillum auto-detection (ZN Viewer 1.2) ================= */
// Finds sensilla the same way as the lab's Python pipeline (blob detection on the baseline image, then a response map):
//   1. background = the 2nd-percentile pixel of every frame, subtracted from the frame;
//   2. baseline image = mean of the baseline frames (the 5 s before the stimulus); response image = mean from
//      stimulus onset to 3 s after it ends; response z-map = (response - baseline) / per-pixel baseline SD,
//      smoothed with a Gaussian of sigma = radius / 2;
//   3. anatomical candidates: Laplacian-of-Gaussian blobs (as skimage.feature.blob_log, 6 scales for radii
//      4-10 um, threshold 0.15, overlap 0.3) on the band-passed baseline image scaled to its 99.5th percentile;
//   4. functional candidates: local maxima of the z-map above z = 2 (half the responder threshold), at least
//      one ROI diameter apart (as skimage.feature.peak_local_max). A peak closer than one radius to a blob is
//      merged into it; otherwise it becomes its own ROI of the default radius;
//   5. each candidate becomes a disk ROI (blob radius clipped to 4-10 um); disks with fewer than 5 pixels or a
//      baseline not above background are dropped. ROIs are named S01, S02, ... in the pipeline's order.
// Pixel centers are at (x + 0.5, y + 0.5), so the disks contain the same pixels as the pipeline's masks.
// 1.5: a hand-drawn detection area limits the search (blob scaling uses only pixels inside it), and the z-map or
// ΔF/F map can be shown as a heat map over the image to tell responding sensilla from autofluorescent tissue.
const SD = { busy: false, cUm: 0, cHand: false, rUm: +store.get('sdR') || 6.5, thr: +store.get('sdThr') || 0.15, zThr: 4, last: null };
// every way of searching keeps its own threshold and its own spacing
const sdOwn = () => ({ act: 'actThr', corr: 'corrThr' })[SD.from] || 'thr';
const SD_TOP = { thr: 0.8, actThr: 80, corrThr: 40 }; // the slider Fewer – More goes from this threshold down to 1/40 of it
const sdGap = (from = SD.from) => from === 'corr' ? SD.corrGap : SD.gap;
// how a region was found, as it is written in the tables. The maps find only cells that were active
const SD_WAYS = ['bright spots', 'dark centers', 'response map', 'activity map', 'correlation map'], SD_ACTIVE = ['correlation map', 'response map', 'activity map'];
const sdBy = (F, c) => F.fromAct ? ['activity map'] : F.fromCorr ? ['correlation map'] : F.fromMap ? ['response map'] : c.src === 'functional' ? ['response map'] : [F.dark ? 'dark centers' : 'bright spots', ...(c.src === 'anatomical' ? [] : ['response map'])];
// Regions of the user's own (drawn, imported, drawn in ZEN, or found and then changed by hand) are kept by a new search, and are its examples: they say
// how large a cell is in this recording. How clear one must be stays as set: bright examples would make the search miss the dim cells. Files saved before 2.8.7 do not say where a region came from; S01, A01… were found.
const sdMine = r => !r.bg && (r.src ? !r.src.by.some(b => SD_WAYS.includes(b)) || /changed by hand/.test(riSource(r)) : !/^[SRAC]\d\d+$/.test(r.name));
// Two sizes. rUm: the size of the search; blobs of 0.62 to 1.54 times it are found, and it also says how strongly the picture is smoothed. cUm: the radius
// of the circles that are drawn and measured, 0 = as large as each blob. Glow makes a cell look larger than it is and a small search finds noise and doubles, so the
// size of the user's own regions sets the circles. The search follows only when cells of that size would lie outside 0.4 to 1.5 times its own size.
const sdCircle = um => SD.cUm > 0 ? SD.cUm : um;
function sdAim() { if (SD.rHand || !(SD.cUm > 0)) return; const own = clamp(+store.get('sdR') || 6.5, 0.5, 30); SD.rUm = Math.round(10 * clamp(clamp(own, SD.cUm / 1.5, SD.cUm / 0.4), 0.5, 30)) / 10; }
function sdCircleSet(v) { // by hand; 0: automatic. The found regions are changed at once, those changed by hand and the user's own stay
  const r0 = SD.rUm, h = S.h, px = sdPx(h), auto = !(v > 0); SD.cHand = !auto; SD.cUm = auto ? 0 : Math.round(10 * clamp(v, 0.5, 30)) / 10; if (!auto) sdAim(); else if (!SD.rHand) SD.rUm = clamp(+store.get('sdR') || 6.5, 0.5, 30);
  riAnalysisChanged(); if (auto || SD.rUm !== r0 || !(px > 0)) { sdAgain(); return; }
  const list = RI.rois.filter(r => !r.bg && r.shape === 'ellipse' && !sdMine(r)); if (!list.length || SD.busy) { sdAgain(); return; }
  for (const r of list) { r.rx = SD.cUm / px; r.ry = SD.cUm / (h.dy || h.dx || px); if (r.src?.at) { r.src.at[2] = r.rx; r.src.at[3] = r.ry; } } if (RI.provenance) RI.provenance.circle_radius_um = SD.cUm; if (SD.last) SD.last.cUm = SD.cUm; riChanged(); sdUI();
}
function sdForget() { // the size taken from examples belongs to those regions only
  if (!SD.learned) return; SD.learned = false; if (!SD.cHand) SD.cUm = 0; if (!SD.rHand) SD.rUm = clamp(+store.get('sdR') || 6.5, 0.5, 30);
}
const sdLike = () => SD.like ? RI.rois.filter(sdMine) : [];
function sdSize(r) { // radius of the circle with the same area, in image pixels
  if (r.shape === 'poly' && r.pts?.length > 2) { let a = 0; r.pts.forEach(([x, y], i) => { const [u, v] = r.pts[(i + 1) % r.pts.length]; a += x * v - u * y; }); return Math.sqrt(Math.abs(a) / 2 / Math.PI); }
  return Math.sqrt(r.rx * r.ry * (r.shape === 'rect' ? 4 / Math.PI : 1));
}
function sdHolds(r, x, y, grow = 1) { // is the image point (x, y) in the region, made larger by grow?
  const a = -r.ang * Math.PI / 180, dx = x - r.cx, dy = y - r.cy, u = (dx * Math.cos(a) - dy * Math.sin(a)) / grow, v = (dx * Math.sin(a) + dy * Math.cos(a)) / grow;
  if (r.shape === 'rect') return Math.abs(u) <= r.rx && Math.abs(v) <= r.ry;
  if (r.shape !== 'poly') return Math.hypot(u / r.rx, v / r.ry) <= 1;
  let on = false; for (let i = 0, P = r.pts, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > v !== P[j][1] > v && u < (P[j][0] - P[i][0]) * (v - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) on = !on;
  return on;
}
const SD_ROOT2 = 1.414; // the pipeline's sigma -> radius factor

function sdPct(a, p, buf) {
  // numpy.percentile (linear interpolation)
  // position p/100 x (n - 1) in the sorted values, linear between its two neighbors
  const n = a.length;
  if (!n) return NaN;
  const idx = p / 100 * (n - 1), k = Math.floor(idx), f = idx - k;
  let lo, hi;
  if (a instanceof Uint16Array || a instanceof Uint8Array) {
    const H = buf && buf.length >= 65536 ? buf.fill(0) : new Uint32Array(65536);
    for (let i = 0; i < n; i++) H[a[i]]++;
    let c = 0, v = 0;
    while (c + H[v] <= k) {
      c += H[v];
      v++;
    }
    lo = v;
    if (k + 1 >= n || c + H[v] > k + 1) hi = v;
    else {
      v++;
      while (!H[v]) v++;
      hi = v;
    }
  } else {
    const s = Float64Array.from(a).sort();
    lo = s[k];
    hi = s[Math.min(k + 1, n - 1)];
  }
  return lo + (hi - lo) * f;
}
function sdKernel(s, order) {
  // scipy.ndimage._gaussian_kernel1d, truncate 4
  const lw = Math.floor(4 * s + 0.5), k = new Float64Array(2 * lw + 1);
  let sum = 0;
  // Gaussian exp(-x^2 / 2 s^2), sum 1, cut at 4 s; its second derivative is g(x) (x^2 / s^4 - 1 / s^2)
  for (let i = -lw; i <= lw; i++) {
    k[i + lw] = Math.exp(-0.5 * i * i / (s * s));
    sum += k[i + lw];
  }
  for (let i = -lw; i <= lw; i++) {
    k[i + lw] /= sum;
    if (order === 2) k[i + lw] *= i * i / s ** 4 - 1 / (s * s);
  }
  return k;
}
function sdRefl(i, n) {
  const p = 2 * n;
  i %= p;
  if (i < 0) i += p;
  return i < n ? i : p - 1 - i;
} // scipy mode 'reflect'
function sdConv(src, nx, ny, kx, ky) {
  // separable correlation: kx along x, then ky along y
  const tmp = new Float64Array(nx * ny),
    out = new Float64Array(nx * ny),
    rx = (kx.length - 1) / 2,
    ry = (ky.length - 1) / 2;
  const ix = new Int32Array(nx + 2 * rx);
  for (let i = 0; i < ix.length; i++) ix[i] = sdRefl(i - rx, nx);
  const iy = new Int32Array(ny + 2 * ry);
  for (let i = 0; i < iy.length; i++) iy[i] = sdRefl(i - ry, ny) * nx;
  for (let y = 0; y < ny; y++) {
    const row = y * nx;
    for (let x = 0; x < nx; x++) {
      let s = 0;
      for (let k = 0; k < kx.length; k++) s += kx[k] * src[row + ix[x + k]];
      tmp[row + x] = s;
    }
  }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    let s = 0;
    for (let k = 0; k < ky.length; k++) s += ky[k] * tmp[iy[y + k] + x];
    out[y * nx + x] = s;
  }
  return out;
}
const sdGauss = (a, nx, ny, s) => {
  const k = sdKernel(s, 0);
  return sdConv(a, nx, ny, k, k);
};
function sdLoG(a, nx, ny, s) {
  // Laplacian of Gaussian = d2G/dx2 + d2G/dy2
  const g = sdKernel(s, 0), d = sdKernel(s, 2), A = sdConv(a, nx, ny, d, g), B = sdConv(a, nx, ny, g, d);
  for (let i = 0; i < A.length; i++) A[i] += B[i];
  return A;
}
function sdMaxFilter2(a, nx, ny, r) {
  // scipy maximum_filter, square (2r+1), mode 'nearest'
  // largest value in a (2r+1) x (2r+1) square, along x and then along y; the queue makes the time independent of r
  const tmp = new Float64Array(a.length), out = new Float64Array(a.length), queue = new Int32Array(Math.max(nx, ny));
  function pass(src, dst, start, step, n) {
    let l = 0, h = 0, k = 0;
    for (let i = 0; i < n; i++) {
      while (h > l && queue[l] < i - r) l++;
      while (k < n && k <= i + r) {
        const value = src[start + k * step];
        while (h > l && src[start + queue[h - 1] * step] <= value) h--;
        queue[h++] = k++;
      }
      dst[start + i * step] = src[start + queue[l] * step];
    }
  }
  for (let j = 0; j < ny; j++) pass(a, tmp, j * nx, 1, nx);
  for (let i = 0; i < nx; i++) pass(tmp, out, i, nx, ny);
  return out;
}
function sdSpacing(pk, dist) {
  // skimage _ensure_spacing (Chebyshev distance), peaks already sorted strongest first
  // strongest first; a peak closer than dist to one already kept is dropped
  const keep = [];
  for (const p of pk) if (!keep.some(q => Math.max(...p.c.map((v, i) => Math.abs(v - q.c[i]))) < dist)) keep.push(p);
  return keep;
}
function sdPeaks2(a, nx, ny, md, thr) {
  // skimage.feature.peak_local_max(a, min_distance=md, threshold_abs=thr, exclude_border=False)
  // a local maximum equals the largest value in the square around it
  const mx = sdMaxFilter2(a, nx, ny, md), pk = [];
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const v = a[y * nx + x];
    if (v === mx[y * nx + x] && v > thr) pk.push({ c: [y, x], v });
  }
  pk.sort((p, q) => q.v - p.v);
  return sdSpacing(pk, md);
}
function sdBlobLog(img, nx, ny, minS, maxS, num, thr, overlap) {
  // skimage.feature.blob_log for a 2D image
  // scale-normalized response -s^2 LoG at several sizes s; bright round spots give a maximum at s = radius / sqrt(2)
  const sig = Array.from({ length: num }, (_, i) => minS + (maxS - minS) * i / (num - 1)),
    cube = sig.map(s => {
      const L = sdLoG(img, nx, ny, s);
      for (let i = 0; i < L.length; i++) L[i] *= -s * s;
      return L;
    });
  // maxima over position and size at the same time (3 x 3 x 3 neighbors)
  const pk = [];
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (let k = 0; k < num; k++) {
    const v = cube[k][y * nx + x];
    if (!(v > thr)) continue;
    let isMax = true;
    for (let dk = -1; dk <= 1 && isMax; dk++) {
      const kk = clamp(k + dk, 0, num - 1);
      for (let dy = -1; dy <= 1 && isMax; dy++) {
        const yy = clamp(y + dy, 0, ny - 1);
        for (let dx = -1; dx <= 1; dx++) {
          if (cube[kk][yy * nx + clamp(x + dx, 0, nx - 1)] > v) {
            isMax = false;
            break;
          }
        }
      }
    }
    if (isMax) pk.push({ c: [y, x, k], v });
  }
  pk.sort((p, q) => q.v - p.v);
  const blobs = pk.map(p => [p.c[0], p.c[1], sig[p.c[2]]]); // min_distance 1: no spacing step
  // two disks: shared area / area of the smaller disk
  const ov = (b1, b2) => {
    // skimage _blob_overlap: intersection area / area of the smaller disk
    if (!b1[2] || !b2[2]) return 0;
    const r1 = b1[2] * Math.SQRT2, r2 = b2[2] * Math.SQRT2, d = Math.hypot(b1[0] - b2[0], b1[1] - b2[1]);
    if (d > r1 + r2) return 0;
    if (d <= Math.abs(r1 - r2)) return 1;
    const c1 = Math.acos(clamp((d * d + r1 * r1 - r2 * r2) / (2 * d * r1), -1, 1)),
      c2 = Math.acos(clamp((d * d + r2 * r2 - r1 * r1) / (2 * d * r2), -1, 1));
    const area = r1 * r1 * c1 + r2 * r2 * c2 - 0.5 * Math.sqrt(Math.abs((-d + r2 + r1) * (d - r2 + r1) * (d + r2 - r1) * (d + r2 + r1)));
    return area / (Math.PI * Math.min(r1, r2) ** 2);
  };
  // if they share more than `overlap`, the smaller one goes
  for (let i = 0; i < blobs.length; i++) for (let j = i + 1; j < blobs.length; j++) if (ov(blobs[i], blobs[j]) > overlap) {
    if (blobs[i][2] > blobs[j][2]) blobs[j][2] = 0;
    else blobs[i][2] = 0;
  }
  return blobs.filter(b => b[2] > 0); // strongest first, as blob_log returns them: the pipeline's S01, S02... order
}

/* ---------- response maps: baseline image, z-map and ΔF/F map (shared by detection and the heat map) ---------- */
// CPU-bound filters run outside the renderer. Worker lifetime follows a single operation.
const sdJobs=new Set();
function sdCompute(name,...args){
  const filters={sdGauss,sdBlobLog,sdPeaks2};
  const code=['const clamp='+clamp+';','const sdGauss='+sdGauss+';',sdKernel,sdRefl,sdConv,sdLoG,sdMaxFilter2,sdSpacing,sdPeaks2,sdBlobLog,
    'self.onmessage=e=>{const v='+name+'(...e.data);self.postMessage(v,v.buffer?[v.buffer]:[])}'].join('\n');
  return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
    let worker;
    try{worker=new Worker(url);}catch{resolve(filters[name](...args));return;}finally{URL.revokeObjectURL(url);}
    const close=()=>{worker.terminate();sdJobs.delete(cancel);};
    const cancel=()=>{close();reject(Error('the image changed'));};
    sdJobs.add(cancel);
    worker.onmessage=e=>{close();resolve(e.data);};
    worker.onerror=e=>{close();reject(Error(e.message));};
    worker.postMessage(args);
  });
}
function sdInvalidate() {
  for(const stop of sdJobs)stop();
  SD.maps = SD.act = SD.corr = SD.mapCv = null;
  SD.revision = (SD.revision || 0) + 1;
}
function sdFrames(h) {
  const events = riEvents(), time = pcFileTimes(h)?.t, T = i => time ? time[i] : i;
  let bIdx = [], rIdx = [];
  if (events.length && RI.window === 'continuous') {
    const a = events[0].a, end = events[events.length - 1].b;
    for (let i = 0; i < h.nt; i++) {
      if (i < a && T(i) >= T(a) - RI.pre) bIdx.push(i);
      if (i >= a && T(i) <= T(end) + RI.post) rIdx.push(i);
    }
  } else {
    const windows = RI.window === 'each' ? events : [events[Number(RI.window)]].filter(Boolean);
    const valid = windows.filter(x => x.base.length);
    const resp = new Set(valid.flatMap(x => x.response));
    bIdx = [...new Set(valid.flatMap(x => x.base))].filter(i => !resp.has(i));
    rIdx = [...resp];
  }
  if (!bIdx.length) {
    rIdx = [];
    // no stimulus: the average of the whole movie (up to 1000 evenly spaced time points) shows cells far more clearly than the first few
    // frames. A baseline typed by hand, or phases recorded by the microscope, are used as they are.
    if (RI.baseAuto && !(h.phases?.length > 1)) {
      const n = Math.min(h.nt, 1000);
      for (let i = 0; i < n; i++) bIdx.push(Math.round(i * (h.nt - 1) / Math.max(1, n - 1)));
      if (RI.mc) bIdx = bIdx.filter(t => !RI.mc.bad.includes(t));
      return { bIdx, rIdx, whole: true };
    }
    const b = RI.base || riDefaultBase(h);
    for (let i = b[0]; i <= b[1]; i++) bIdx.push(i);
  }
  return { bIdx, rIdx, whole: false };
}
// Pixel size in µm: from the file, or typed by the user when the file holds none. It is never guessed.
const sdPx = h => h.dx > 0 ? h.dx : SD.px || 0;
const sdOneSpot = (n, s) => n === 1 ? s.replace(' spots', ' spot') : s;
function sdPxKnown() {
  if (sdPx(S.h) > 0) return true;
  adGo('calcium', 'sdPxRow');
  toast('This file holds no pixel size, and spots are searched by their size in µm. Type the pixel size first.', 8000);
  return false;
}
// One frame as numbers: right way up, minus its 2nd-percentile pixel, and without the movement of the tissue when "Correct drift" was used.
// Pixels without data are the margins that some frames do not reach after drift correction and, in movies registered by another program,
// the filled margins (whole rows, columns or areas that hold the lowest value). Spots are never searched there.
// A few frames that are mostly margin would hide the whole picture. So the margins are taken from all frames (up to 200 are looked at)
// except single frames that reach much further than the rest (more than 1.5 x the 95th percentile + 5 px). Those frames are left out.
function sdReader(h, w, FS, nx, ny) {
  const proj = S.proj ? PC.mode : null, z = S.z, z0 = PC.z0, z1 = PC.z1, buf = new Uint32Array(65536), st = riStackOk() ? RI.stack : null, N = nx * ny, B = FS ? FS.b : 1, flip = h.flipY && !FS;
  let lo = null, empty = null, raw = [0, 0, 0, 0], cut = [0, 0, 0, 0], off = [false, false, false, false]; // rows and columns to leave out: top, bottom, left, right; raw: as stored, before drift correction
  const flat = (a, from, step, n) => { for (let i = 0, k = from; i < n; i++, k += step) if (a[k] !== lo) return false; return true; };
  const plane = async t => st ? st.p[w][t] : proj ? await projectSections(h, w, t, proj, z0, z1) : (await readSections(h, [h.sec(w, z, t)]))[0];
  const edges = a => { // rows and columns without data on each side of the plane as stored; at most a quarter of the picture is looked at
    if (lo === null) { lo = Infinity; for (let i = 0; i < N; i++) if (a[i] < lo) lo = a[i]; empty = new Uint8Array(N).fill(1); }
    for (let i = 0; i < N; i++) if (a[i] !== lo) empty[i] = 0;
    const e = [[0, 1, nx, nx, ny], [(ny - 1) * nx, 1, nx, -nx, ny], [0, nx, ny, 1, nx], [nx - 1, nx, ny, -1, nx]].map(([from, step, n, next, most]) => { let k = 0; while (k < most / 4 && flat(a, from + k * next, step, n)) k++; return k; });
    return flip ? [e[1], e[0], e[2], e[3]] : e;
  };
  const moved = (e, t) => { if (!RI.mc) return e; const [dx, dy] = mcAt(t); return [e[0] - dy / B, e[1] + dy / B, e[2] - dx / B, e[3] + dx / B].map(v => Math.max(0, Math.ceil(v - 1e-9))); };
  const limit = list => { const v = list.slice().sort((p, q) => p - q), most = v[v.length - 1], p95 = v[Math.floor(0.95 * (v.length - 1))]; return v.length < 20 ? most : v.filter(k => k <= 1.5 * p95 + 5).pop(); };
  const look = async (list, say) => { // before anything is read: finds the margins
    const n = Math.min(list.length, 200), E = [];
    for (let i = 0; i < n; i++) { const t = list[Math.round(i * (list.length - 1) / Math.max(1, n - 1))]; E.push([edges(await plane(t)), t]); await say?.(); }
    if (!n) return;
    raw = [0, 1, 2, 3].map(s => limit(E.map(e => e[0][s])));
    off = raw.map((k, s) => k >= (s < 2 ? ny : nx) / 4); // the darkest value fills a quarter in many frames: a dark picture, no margin
    raw = raw.map((k, s) => off[s] ? 0 : k);
    cut = [0, 1, 2, 3].map(s => limit(E.map(([e, t]) => moved(e.map((k, i) => off[i] ? 0 : k), t)[s])));
  };
  const read = async t => { // null: a frame that is left out
    const a = await plane(t), e = edges(a).map((k, i) => off[i] ? 0 : k);
    if (moved(e, t).some((k, s) => k > cut[s])) return null;
    let bg;
    if (raw.some(k => k)) { // the background level of the part with data
      const [up, down] = flip ? [raw[1], raw[0]] : raw, W = nx - raw[2] - raw[3], H = ny - up - down, part = new a.constructor(W * H);
      for (let y = 0; y < H; y++) part.set(a.subarray((y + up) * nx + raw[2], (y + up) * nx + raw[2] + W), y * W);
      bg = sdPct(part, 2, buf);
    } else bg = st?.p2 ? st.p2[w][t] : sdPct(a, 2, buf);
    const o = new Float64Array(N);
    for (let y = 0; y < ny; y++) {
      const src = (flip ? ny - 1 - y : y) * nx;
      for (let x = 0; x < nx; x++) o[y * nx + x] = a[src + x] - bg;
    }
    if (!RI.mc) return o;
    const [dx, dy] = mcAt(t);
    return dx || dy ? mcShift(o, nx, ny, dx / B, dy / B, 0) : o;
  };
  const mask = () => { // 1 where every frame that is used has data; null when that is everywhere
    const v = new Uint8Array(N).fill(1);
    let any = false;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) if (y < cut[0] || y >= ny - cut[1] || x < cut[2] || x >= nx - cut[3]) { v[y * nx + x] = 0; any = true; }
    // areas of at least 3 x 3 pixels that never change from the lowest value
    if (empty) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
      const i = y * nx + x;
      if (!(empty[i] && empty[i - 1] && empty[i + 1] && empty[i - nx] && empty[i + nx] && empty[i - nx - 1] && empty[i - nx + 1] && empty[i + nx - 1] && empty[i + nx + 1])) continue;
      any = true;
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) v[((flip ? ny - 1 - y : y) + j) * nx + x + k] = 0;
    }
    return any ? v : null;
  };
  return { look, read, mask };
}
async function sdSmooth(a, nx, ny, s, mask) { // Gaussian; beside pixels without data only the pixels with data count
  if (!mask) return sdCompute('sdGauss', a, nx, ny, s);
  const [v, m] = await Promise.all([sdCompute('sdGauss', Float64Array.from(a, (q, i) => mask[i] ? q : 0), nx, ny, s), sdCompute('sdGauss', Float64Array.from(mask), nx, ny, s)]);
  return v.map((q, i) => mask[i] ? q / m[i] : 0);
}
async function sdMaps(label) {
  // cached per image, channel, Z source and radius
  if (riBig(S.h) && !riFS()) await riFillStack(label); // big movie: work on the part kept in memory (b x b averaged)
  const h = S.h,
    FS = riFS(),
    B = FS ? FS.b : 1,
    OX = FS ? FS.ox : 0,
    OY = FS ? FS.oy : 0,
    w = clamp(RI.ch, 0, h.nw - 1),
    px = sdPx(h) * B,
    rUm = SD.rUm,
    key = [w, riStackKey(), B, OX, OY, rUm, px, RI.sig, RI.window, RI.pre, RI.post, RI.base?.join('-'), RI.baseAuto, SD.revision].join('|');
  if (SD.maps && SD.maps.h === h && SD.maps.key === key) return SD.maps;
  const nx = FS ? FS.nx : h.nx,
    ny = FS ? FS.ny : h.ny,
    N = nx * ny,
    { bIdx, rIdx, whole } = sdFrames(h),
    rev = SD.revision,
    { look, read, mask } = sdReader(h, w, FS, nx, ny);
  // mean and variance of the baseline frames, updated frame by frame (Welford)
  const sum = new Float64Array(N), sq = new Float64Array(N), rs = new Float64Array(N);
  let done = 0;
  const tot = bIdx.length + rIdx.length;
  const step = async () => {
    done++;
    if (done % 5 === 0) {
      $('#riStatus').textContent = `${label}… reading frames ${Math.round(100 * done / tot)}%`;
      await new Promise(r => setTimeout(r));
    }
    if (S.h !== h || rev !== SD.revision) throw new Error('the image changed');
  };
  let count = 0, rn = 0, last = performance.now();
  await look([...new Set([...bIdx, ...rIdx])].sort((p, q) => p - q), async () => {
    if (S.h !== h || rev !== SD.revision) throw new Error('the image changed');
    if (performance.now() - last > 120) { $('#riStatus').textContent = `${label}… looking for the edges`; await new Promise(q => setTimeout(q)); last = performance.now(); }
  });
  for (const t of bIdx) {
    const f = await read(t);
    if (!f) { await step(); continue; }
    count++;
    for (let i = 0; i < N; i++) {
      const d = f[i] - sum[i];
      sum[i] += d / count;
      sq[i] += d * (f[i] - sum[i]);
    }
    await step();
  }
  for (const t of rIdx) {
    const f = await read(t);
    if (f) { rn++; for (let i = 0; i < N; i++) rs[i] += f[i]; }
    await step();
  }
  if (!count || rIdx.length && !rn) throw Error('the frames before or during the stimulus are mostly without data');
  const nb = count, base = sum, valid = mask();
  let zmap = null, dmap = null;
  // z = (mean response - mean baseline) / baseline SD, per pixel, then smoothed with a Gaussian of radius / 2
  if (rIdx.length) {
    const zr = new Float64Array(N), dr = new Float64Array(N), floor = 0.05 * sdPct(base, 99);
    for (let i = 0; i < N; i++) {
      const sd = Math.sqrt(Math.max(0, sq[i] / Math.max(1, nb - (SD.population ? 0 : 1)))) + 1e-3,
        d = rs[i] / rn - base[i];
      zr[i] = nb < 2 && !SD.population ? 0 : d / sd;
      dr[i] = base[i] > floor ? 100 * d / base[i] : 0;
    }
    [zmap, dmap] = await Promise.all([zr, dr].map(a => sdSmooth(a, nx, ny, rUm / px / 2, valid)));
    if (rev !== SD.revision) throw Error('the image changed');
  }
  SD.maps = { h, key, b: B, ox: OX, oy: OY, nx, ny, px, base, zmap, dmap, valid, whole, bN: count, rN: rn, w };
  SD.mapCv = null;
  return SD.maps;
}
async function sdActMaps(label) {
  // whole movie: each pixel's peak rise (3-frame mean) above its baseline, as z and as ΔF/F (1.7)
  if (riBig(S.h) && !riFS()) await riFillStack(label);
  const h = S.h,
    FS = riFS(),
    B = FS ? FS.b : 1,
    OX = FS ? FS.ox : 0,
    OY = FS ? FS.oy : 0,
    w = clamp(RI.ch, 0, h.nw - 1),
    px = sdPx(h) * B,
    b = RI.base || riDefaultBase(h),
    key = [w, riStackKey(), B, OX, OY, SD.rUm, px, b.join('-'), SD.revision].join('|');
  if (SD.act && SD.act.h === h && SD.act.key === key) return SD.act;
  const nx = FS ? FS.nx : h.nx,
    ny = FS ? FS.ny : h.ny,
    N = nx * ny,
    nt = h.nt,
    rev = SD.revision,
    R = sdReader(h, w, FS, nx, ny);
  const read = async t => {
    const got = await R.read(t); if (!got) return null;
    const o = new Float32Array(N), r = Float32Array.from(got);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= ny) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= nx) continue;
          s += r[yy * nx + xx];
          n++;
        }
      }
      o[y * nx + x] = s / n;
    } // 3x3 mean: less pixel noise
    return o;
  };
  // largest 3-frame mean of every pixel over the movie, compared with its baseline
  const f0 = new Float64Array(N), pk = new Float64Array(N).fill(-Infinity), d2 = new Float64Array(N), ring = [];
  let nb = 0, nd = 0, prev = null, last = performance.now();
  await R.look(Array.from({ length: nt }, (_, t) => t).filter(t => !RI.mc?.bad.includes(t)), async () => {
    if (S.h !== h || rev !== SD.revision) throw new Error('the image changed');
    if (performance.now() - last > 120) { $('#riStatus').textContent = `${label}… looking for the edges`; await new Promise(q => setTimeout(q)); last = performance.now(); }
  });
  for (let t = 0; t < nt; t++) {
    if (RI.mc?.bad.includes(t)) continue; // no clear picture
    const f = await read(t);
    if (S.h !== h || rev !== SD.revision) throw new Error('the image changed');
    if (!f) continue; // mostly margin
    if (t >= b[0] && t <= b[1]) {
      nb++;
      for (let i = 0; i < N; i++) f0[i] += f[i];
    }
    if (prev && ++nd) for (let i = 0; i < N; i++) {
      const d = f[i] - prev[i];
      d2[i] += d * d;
    }
    prev = f;
    ring.push(f);
    if (ring.length > 3) ring.shift();
    if (ring.length === 3) {
      const [a0, a1, a2] = ring;
      for (let i = 0; i < N; i++) {
        const m = (a0[i] + a1[i] + a2[i]) / 3;
        if (m > pk[i]) pk[i] = m;
      }
    }
    if (performance.now() - last > 120) {
      $('#riStatus').textContent = `${label}… ${Math.round(100 * (t + 1) / nt)}%`;
      await new Promise(r => setTimeout(r));
      last = performance.now();
    }
  }
  if (!nb || ring.length < 3) throw Error('the frames of the baseline are mostly without data');
  const az = new Float64Array(N), ad = new Float64Array(N);
  for (let i = 0; i < N; i++) f0[i] /= nb || 1;
  const floor = 0.05 * sdPct(f0, 99);
  for (let i = 0; i < N; i++) {
    // noise SD from differences between successive frames: sqrt(mean(d^2) / 2), over sqrt(3) for a 3-frame mean
    const noise = Math.sqrt(d2[i] / Math.max(1, nd) / 2) / Math.sqrt(3) + 1e-3, rise = pk[i] - f0[i];
    az[i] = rise / noise;
    ad[i] = f0[i] > floor ? 100 * rise / f0[i] : 0;
  }
  if (rev !== SD.revision) throw new Error('the image changed');
  const sg = SD.rUm / px / 2, valid = R.mask();
  const smooth = await Promise.all([az, ad].map(a => sdSmooth(a, nx, ny, sg, valid)));
  if (rev !== SD.revision) throw Error('the image changed');
  SD.act = { h, key, b: B, ox: OX, oy: OY, nx, ny, px, az: smooth[0], adff: smooth[1], valid, base: b.slice() };
  SD.mapCv = null;
  return SD.act;
}
/* ---------- correlation map: where the pixels of a cell-sized disk go up together ---------- */
// The pixels of one active cell rise together; noise does not. This finds dim cells that are active, and no bright silent ones.
// (Idea: Smith & Hausser 2010, correlation between neighboring pixels; here between all pixels of a disk as large as a cell,
// so that a cell with a dark center gives one maximum in its middle and not a ring.)
//   1. frames are averaged over about 0.5 s; from every pixel its own mean over 30 s around that moment is subtracted;
//   2. in every such frame the local average (about 1.25 radii) is subtracted, which removes out-of-focus light;
//      only rises are kept (values below 0 become 0): the surroundings of a bright cell go down together and would look like a cell;
//   3. what a pixel shares with the brightness of the whole field is removed (regression on its rises and on its falls,
//      because step 2 keeps one side only), so lamp flicker does not count;
//   4. the value of a pixel is: variance over time of the disk's mean / mean variance of the disk's pixels.
//      1 = all pixels do the same; 1 / number of pixels = they have nothing in common. It is the mean correlation of all
//      pairs of pixels in the disk, weighted by how much each pixel changes.
function sdCorrCore(nx, ny, half, r, mask) {
  const N = nx * ny, box = Math.max(1, Math.round(1.1 * r)), R = Math.max(1, Math.round(r));
  const wide = Array.from({ length: 2 * R + 1 }, (_, i) => Math.floor(Math.sqrt(R * R - (i - R) * (i - R)))); // half width of each row of the disk
  const S = () => new Float64Array(N), Sx = S(), Sxx = S(), Sxu = S(), Sxd = S(), Sm = S(), Smm = S(), Smu = S(), Smd = S(), sum = S(), q = [], run = new Float64Array(nx + 1);
  const disk = a => { // sum over the disk, cut off at the edges
    const o = new Float64Array(N);
    for (let y = 0; y < ny; y++) {
      for (let x = 0, i = y * nx; x < nx; x++, i++) run[x + 1] = run[x] + a[i];
      for (let j = -R; j <= R; j++) { const v = y + j, w = wide[j + R]; if (v < 0 || v >= ny) continue; for (let x = 0, i = v * nx; x < nx; x++, i++) o[i] += run[Math.min(nx, x + w + 1)] - run[Math.max(0, x - w)]; }
    }
    return o;
  };
  const cnt = disk(mask ? Float32Array.from(mask, v => v ? 1 : 0) : new Float32Array(N).fill(1));
  const ones = mask && Float32Array.from(mask, v => v ? 1 : 0), in1 = mask && mcBox(ones, nx, ny, 1), in2 = mask && mcBox(mcBox(ones, nx, ny, box), nx, ny, box);
  let n = 0, Su = 0, Suu = 0, Sd = 0, Sdd = 0, first = 0, put = 0, at = 0;
  const one = (f, k) => { // f minus its running mean, then step 2 and the sums
    const a = new Float32Array(N);
    let g = 0, m = 0;
    for (let i = 0; i < N; i++) if (!mask || mask[i]) { a[i] = f[i] - sum[i] / k; g += a[i]; m++; }
    g /= m || 1; const up = Math.max(0, g), dn = Math.max(0, -g);
    const s = mcBox(a, nx, ny, 1), b = mcBox(mcBox(a, nx, ny, box), nx, ny, box); // pixels without data are 0 here and are divided out below
    if (mask) for (let i = 0; i < N; i++) if (mask[i]) { s[i] /= in1[i]; b[i] /= in2[i]; }
    // a 3 x 3 mean is lighter than it looks here: the center counts double
    for (let i = 0; i < N; i++) { const v = a[i] = mask && !mask[i] ? 0 : Math.max(0, 0.5 * (s[i] + a[i]) - b[i]); Sx[i] += v; Sxx[i] += v * v; Sxu[i] += v * up; Sxd[i] += v * dn; }
    const d = disk(a); for (let i = 0; i < N; i++) if (cnt[i]) { const v = d[i] / cnt[i]; Sm[i] += v; Smm[i] += v * v; Smu[i] += v * up; Smd[i] += v * dn; }
    n++; Su += up; Suu += up * up; Sd += dn; Sdd += dn * dn;
  };
  const step = end => { // the frame `at` once the frames around it are there
    while (at < put && (end || at + half < put)) {
      while (first < at - half) { const o = q.shift(); for (let i = 0; i < N; i++) sum[i] -= o[i]; first++; }
      one(q[at - first], q.length); at++;
    }
  };
  return {
    add(f) { q.push(f); for (let i = 0; i < N; i++) sum[i] += f[i]; put++; step(false); },
    end() {
      step(true);
      const U = Suu - Su * Su / n, D = Sdd - Sd * Sd / n, X = -Su * Sd / n, det = U * D - X * X, out = new Float64Array(N);
      const left = (x, xx, xu, xd) => { const a = xu - x * Su / n, b = xd - x * Sd / n; return Math.max(0, xx - x * x / n - (det > 1e-9 * U * D ? (a * a * D - 2 * a * b * X + b * b * U) / det : 0)); }; // variance without the part shared with the whole field
      const all = disk(Float64Array.from(Sx, (v, i) => left(v, Sxx[i], Sxu[i], Sxd[i])));
      for (let i = 0; i < N; i++) if ((!mask || mask[i]) && all[i] > 1e-9) out[i] = left(Sm[i], Smm[i], Smu[i], Smd[i]) * cnt[i] / all[i];
      return out;
    }
  };
}
function sdRim(inv, inA, nx, ny, x, y, r, thr) {
  // Is a dark center closed in by a bright rim? A gap between cells is dark too, but open on some sides.
  // In 12 directions: the brightest pixel at 0.5 to 1.2 radii minus the center. In 9 of the 12 the rim must stand out by
  // 2 x the blob threshold (3 x misses many real cells; texture can reach 2 x, so the spots need a look). A direction
  // that leaves the picture or the detection area counts as open. inv: the inverted picture.
  const at = (u, v) => { u = Math.round(u); v = Math.round(v); return u < 0 || v < 0 || u >= nx || v >= ny || !inA[v * nx + u] ? Infinity : inv[v * nx + u]; }, up = [];
  for (let a = 0; a < 12; a++) { const c = Math.cos(a * Math.PI / 6), s = Math.sin(a * Math.PI / 6); let m = Infinity; for (let d = 0.5 * r; d <= 1.2 * r + 1e-9; d += Math.min(1, 0.1 * r)) m = Math.min(m, at(x + c * d, y + s * d)); up.push(m < Infinity ? at(x, y) - m : 0); }
  return up.sort((a, b) => a - b)[3] >= 2 * thr;
}
async function sdCorrMap(label) {
  // -> corr: how far the correlation stands out from its surroundings, in robust SDs of the whole map (median, 1.4826 x MAD)
  if (riBig(S.h) && !riFS()) await riFillStack(label);
  const h = S.h, FS = riFS(), B = FS ? FS.b : 1, OX = FS ? FS.ox : 0, OY = FS ? FS.oy : 0, w = clamp(RI.ch, 0, h.nw - 1), px = sdPx(h) * B, rUm = SD.rUm, key = [w, riStackKey(), B, OX, OY, rUm, px, SD.revision].join('|');
  if (SD.corr && SD.corr.h === h && SD.corr.key === key) return SD.corr;
  const nx = FS ? FS.nx : h.nx, ny = FS ? FS.ny : h.ny, nt = h.nt, rev = SD.revision, R = sdReader(h, w, FS, nx, ny), ft = pcFileTimes(h)?.t, dt = ft && ft[nt - 1] > ft[0] ? (ft[nt - 1] - ft[0]) / (nt - 1) : 0;
  const bin = clamp(dt ? Math.round(0.5 / dt) : 4, 1, Math.max(1, Math.floor(nt / 100))), half = clamp(dt ? Math.round(15 / (dt * bin)) : 30, 5, 40);
  // cells more than 8 px across the radius: k x k pixels are averaged first
  const k = clamp(Math.floor(rUm / px / 4), 1, 8), mx = Math.floor(nx / k), my = Math.floor(ny / k), M = mx * my, r = rUm / px / k;
  if (nt < 20) throw Error('the correlation map needs at least 20 time points');
  let last = performance.now();
  const say = async (s) => { if (S.h !== h || rev !== SD.revision) throw Error('the image changed'); if (performance.now() - last > 120) { $('#riStatus').textContent = `${label}… ${s}`; await new Promise(q => setTimeout(q)); last = performance.now(); } };
  const use = Array.from({ length: nt }, (_, t) => t).filter(t => !RI.mc?.bad.includes(t)), nu = use.length; // time points without a clear picture are left out
  await R.look(use, () => say('looking for the edges'));
  const valid = R.mask(), small = valid && Uint8Array.from({ length: M }, (_, i) => { const x = i % mx * k, y = Math.floor(i / mx) * k; for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) if (!valid[(y + v) * nx + x + u]) return 0; return 1; });
  const code = ['const clamp=' + clamp + ';', mcBox, sdCorrCore, `const c=sdCorrCore(${mx},${my},${half},${r},${small ? 'Uint8Array.from([' + small.join(',') + '])' : 'null'});self.onmessage=e=>{if(e.data){c.add(e.data);self.postMessage(1);}else{const v=c.end();self.postMessage(v,[v.buffer]);}}`].join('\n');
  let worker = null, ask, fail;
  try { const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); worker = new Worker(url); URL.revokeObjectURL(url); } catch { worker = null; }
  const stop = () => { worker?.terminate(); sdJobs.delete(cancel); }, cancel = () => { stop(); fail?.(Error('the image changed')); };
  if (worker) { sdJobs.add(cancel); ask = m => new Promise((ok, no) => { fail = no; worker.onmessage = e => ok(e.data); worker.onerror = e => { e.preventDefault(); no(Error(e.message)); }; worker.postMessage(m, m ? [m.buffer] : []); }); }
  else { const c = sdCorrCore(mx, my, half, r, small); ask = async m => m ? c.add(m) : c.end(); }
  let raw;
  try {
    let job = Promise.resolve();
    for (let g = 0; g + bin <= nu; g += bin) {
      const o = new Float32Array(M), f = 1 / (k * k); let got = 0;
      for (const t of use.slice(g, g + bin)) { const a = await R.read(t); if (!a) continue; got++; for (let y = 0; y < my * k; y++) for (let x = 0, p = y * nx, q = Math.floor(y / k) * mx; x < mx * k; x++) o[q + (k > 1 ? x / k | 0 : x)] += a[p + x] * f; }
      if (got) { for (let i = 0; i < M; i++) o[i] /= got; await job; job = ask(o); job.catch(() => {}); }
      await say(Math.round(100 * g / nu) + '%');
    }
    await job; raw = await ask(null);
  } finally { stop(); }
  if (rev !== SD.revision || S.h !== h) throw Error('the image changed');
  // band-pass at the size of a cell, then scaled by its own spread
  const [g1, g2] = await Promise.all([r / 2, 1.5 * r].map(s => sdSmooth(raw, mx, my, s, small))), d = g1.map((v, i) => v - g2[i]), ok = small ? d.filter((v, i) => small[i]) : d, med = sdPct(ok, 50), mad = 1.4826 * sdPct(ok.map(v => Math.abs(v - med)), 50) || 1e-9;
  // back to the size of the other maps
  const at = (a, x, y) => { const fx = clamp((x + 0.5) / k - 0.5, 0, mx - 1), fy = clamp((y + 0.5) / k - 0.5, 0, my - 1), ix = Math.min(mx - 2, Math.floor(fx)), iy = Math.min(my - 2, Math.floor(fy)), u = fx - ix, v = fy - iy, i = iy * mx + ix; return (a[i] * (1 - u) + a[i + 1] * u) * (1 - v) + (a[i + mx] * (1 - u) + a[i + mx + 1] * u) * v; };
  const corr = new Float64Array(nx * ny);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = y * nx + x; corr[i] = valid && !valid[i] ? 0 : ((k > 1 ? at(d, x, y) : d[i]) - med) / mad; }
  SD.corr = { h, key, b: B, ox: OX, oy: OY, nx, ny, px, corr, valid, bin, seconds: dt * bin };
  SD.mapCv = null;
  return SD.corr;
}
function sdInArea(x, y) {
  // (x, y) in image pixels; true when no area is set
  const P = SD.area;
  if (!P) return true;
  let inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const xi = P[i][0], yi = P[i][1], xj = P[j][0], yj = P[j][1];
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// The search itself: changes nothing. look: 'bright' or 'dark' (used only when spots are searched in the baseline image)
async function sdFind(M, look, from = SD.from) {
  const { base, zmap, b: B, ox: OX, oy: OY, px, nx, ny } = M, rUm = SD.rUm, N = nx * ny, thr = SD.thr;
  $('#riStatus').textContent = 'Detecting spots… finding blobs';
  await new Promise(r => setTimeout(r));
  // the source map first: it may find margins without data
  const fromAct = from === 'act', fromCorr = from === 'corr', fromMap = from === 'map' || fromAct || fromCorr, dark = look === 'dark' && !fromMap, k0 = rUm / 6.5;
  if (from === 'map' && !zmap) {
    toast('"Response map only" needs a stimulus signal. Choose one under Stimulus.', 8000);
    return null;
  }
  const G = fromAct ? await sdActMaps('Detecting spots: whole-movie activity') : fromCorr ? await sdCorrMap('Detecting spots: correlation map') : M,
    peakMap = fromAct ? G.az : fromCorr ? G.corr : zmap,
    peakThr = fromAct ? SD.actThr : fromCorr ? SD.corrThr : fromMap ? SD.zThr : SD.zThr / 2, valid = G.valid, cut = !!(SD.area || valid); const tissue = await tsReady(), left = []; let gone = 0;
  // with a detection area, only pixels inside it count, also for scaling the blob image; so with margins, 2 px further in
  const inA = new Uint8Array(N);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) inA[y * nx + x] = sdInArea(OX + (x + 0.5) * B, OY + (y + 0.5) * B) ? 1 : 0;
  const near = valid && new Uint8Array(N).fill(1); // 0: without data, or within 2 px of it
  if (valid) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (const [u, v] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) if (!valid[clamp(y + v, 0, ny - 1) * nx + clamp(x + u, 0, nx - 1)]) inA[y * nx + x] = near[y * nx + x] = 0;
  // 1. anatomical: band-passed baseline image (Gaussian of 1 px minus Gaussian of 4 radii; 1.5 radii for dark centers, which are less contrasted than uneven light), scaled to its 99.5th percentile
  const [g1, g2] = await Promise.all([1, (dark ? 1.5 : 4) * rUm / px].map(s => sdSmooth(base, nx, ny, s, valid))),
    hp = new Float64Array(N);
  for (let i = 0; i < N; i++) hp[i] = dark ? g2[i] - g1[i] : g1[i] - g2[i]; // dark centers: the same search on the inverted picture
  const hpA = cut ? hp.filter((v, i) => inA[i]) : hp;
  if (!hpA.length) {
    toast('The detection area holds no pixels of the image.');
    return null;
  }
  const p995 = sdPct(dark ? hpA.map(Math.abs) : hpA, 99.5) + 1e-6; // dark centers: scaled by center and rim alike
  for (let i = 0; i < N; i++) hp[i] = inA[i] ? clamp(hp[i] / p995, dark ? -1 : 0, 1) : 0; // the bright rim of a dark center counts too
  // 2. blobs of 4 to 10 um radius in that image when r is 6.5 um; other radii in proportion
  const sizes = [4 * k0 / px / SD_ROOT2, 10 * k0 / px / SD_ROOT2, 6];
  const blobs = fromMap ? [] : await sdCompute('sdBlobLog', hp, nx, ny, ...sizes, thr, 0.3);
  // blob radius = sqrt(2) x its scale, kept within that range. A dark center is only the nucleus: the region is the whole cell, radius r
  const cands = blobs.filter(b => inA[b[0] * nx + b[1]] && (!dark || sdRim(hp, inA, nx, ny, b[1], b[0], rUm / px, thr))).map(b => ({
    y: b[0],
    x: b[1],
    rUm: dark ? rUm : clamp(b[2] * SD_ROOT2 * px, 4 * k0, 10 * k0),
    src: 'anatomical'
  }));
  // 3. functional: peaks of the response map at least one diameter apart (or closer, if chosen); one within a radius of a blob is the same spot
  if (peakMap) {
    const zA = cut ? peakMap.map((v, i) => inA[i] ? v : -1e9) : peakMap;
    // At the border of the searched area a value can be the largest only because its neighbors outside are not looked at. In the maps of the
    // whole movie such a point is left out: near margins without data and the edge of the picture always, at a hand-drawn border when a pixel outside is higher.
    const atBorder = (y, x) => {
      for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) {
        const q = y + v, p = x + u, i = q * nx + p; if (Math.hypot(u, v) > 3) continue;
        if (q < 0 || p < 0 || q >= ny || p >= nx) return true; // the edge of the picture
        if (inA[i]) continue;
        if (valid && !near[i] || peakMap[i] > peakMap[y * nx + x]) return true;
      }
      return false;
    };
    for (const p of await sdCompute('sdPeaks2', zA, nx, ny, Math.max(1, Math.floor(sdGap(from) * rUm / px)), peakThr)) {
      // map-only modes: peaks must reach the responder threshold (z = 4) or the activity threshold
      const [y, x] = p.c;
      if ((fromAct || fromCorr) && atBorder(y, x)) continue;
      let bi = -1, bd = Infinity;
      cands.forEach((c, i) => {
        const d = Math.hypot(y - c.y, x - c.x) * px;
        if (d < bd) {
          bd = d;
          bi = i;
        }
      });
      if (bi >= 0 && bd < rUm) {
        if (cands[bi].src === 'anatomical') cands[bi].src = 'anatomical+functional';
      } else cands.push({ y, x, rUm, src: 'functional' });
    }
  }
  // 4. drop spots of fewer than 5 pixels or not above background; mark dim ones
  const p99 = sdPct(cut ? base.filter((v, i) => inA[i]) : base, 99), out = [];
  let k = 0;
  for (const c of cands) {
    const r = c.rUm / px, R = Math.ceil(r);
    let n = 0, s = 0, zmax = -Infinity;
    for (let y = Math.max(0, c.y - R); y <= Math.min(ny - 1, c.y + R); y++) for (let x = Math.max(0, c.x - R); x <= Math.min(nx - 1, c.x + R); x++) if (Math.hypot(y - c.y, x - c.x) <= r) {
      n++;
      s += base[y * nx + x];
      if (peakMap) zmax = Math.max(zmax, peakMap[y * nx + x]);
    }
    if (n < 5 || s / n <= 0) continue;
    if (tsWasGone(OX + (c.x + 0.5) * B, OY + (c.y + 0.5) * B)) { gone++; continue; } // the user deleted it
    if (tissue && !tsHas(OX + (c.x + 0.5) * B, OY + (c.y + 0.5) * B)) { left.push([OX + (c.x + 0.5) * B, OY + (c.y + 0.5) * B, c.rUm / px * B]); continue; } // in the drawn area, but not in the tissue found in it
    k++;
    out.push({
      name: (fromAct ? 'A' : fromCorr ? 'C' : fromMap ? 'R' : 'S') + String(k).padStart(2, '0'),
      c,
      dim: s / n < 0.15 * p99,
      z: peakMap ? zmax : NaN
    });
  }
  return { out, dark, fromMap, fromAct, fromCorr, peakThr, tissue: tissue && { ...tissue, left_out: left.length }, left, gone };
}

async function sdDetect(again, turn = 0) { // again: the slider was moved, the regions found before are replaced without a question
  const h = S.h;
  if (!h || SD.busy || RI.busy || PC.busy) return;
  if (h.nt < 2) {
    toast('Sensillum detection needs a time-lapse (it uses the baseline and the response to the stimulus).');
    return;
  }
  const like = sdLike(), mine = SD.like ? RI.rois.filter(r => r.bg || sdMine(r)) : [];
  if (SD.learned && !like.length) { sdForget(); sdUI(); } // no examples any more: back to the user's settings
  if (like.length) SD.learned = true;
  if (like.length && !SD.cHand && sdPx(h) > 0) { const s = like.map(sdSize).sort((a, b) => a - b), n = s.length; SD.cUm = Math.round(10 * clamp((s[n - 1 >> 1] + s[n >> 1]) / 2 * sdPx(h), 0.5, 30)) / 10; sdAim(); }
  const revision = SD.revision,
    rUm = SD.rUm,
    pxF = sdPx(h),
    w = clamp(RI.ch, 0, h.nw - 1),
    my = RI.token;
  if (!sdPxKnown()) return;
  if (RI.rois.length && !like.length && again !== true && !confirm(`Replace the ${RI.rois.length} ROI${RI.rois.length > 1 ? 's' : ''} on this image with the detected spots?`)) return;
  let retry = false;
  SD.busy = true;
  sdUI();
  showBusy(true);
  try {
    const M = await sdMaps('Detecting spots'), B = M.b, OX = M.ox, OY = M.oy, F = await sdFind(M, SD.look, SD.from);
    if (!F) return;
    TS.left = F.tissue ? F.left : []; const thr = SD.thr, all = F.out; if (like.length) F.out = all.filter(o => { const x = OX + (o.c.x + 0.5) * B, y = OY + (o.c.y + 0.5) * B; return !like.some(r => sdHolds(r, x, y, 1.2) || Math.hypot(x - r.cx, y - r.cy) < Math.min(rUm, sdCircle(rUm)) / pxF); }); // a cell that has a region already
    const { out, dark, fromMap, fromAct, fromCorr, peakThr } = F, k0 = rUm / 6.5;
    if (revision !== SD.revision || S.h !== h) return;
    if (my !== RI.token) { retry = turn < 3; return; } // the automatic measurement of the regions before began meanwhile: search again after it
    if (!out.length) {
      if (like.length) { RI.rois = RI.rois.filter(r => mine.includes(r)); riChanged(); }
      toast((like.length ? 'No more cells found' : 'No spots found') + (SD.area ? ' inside the detection area' : '') + '. Try a lower blob threshold.', 7000);
      return;
    }
    // the detected disks become ordinary ROIs; measure them the way the pipeline does
    RI.picks.clear();
    RI.rois = out.map((o, i) => ({
      name: o.name,
      shape: 'ellipse',
      cx: OX + (o.c.x + 0.5) * B,
      cy: OY + (o.c.y + 0.5) * B,
      rx: sdCircle(o.c.rUm) / pxF,
      ry: sdCircle(o.c.rUm) / ((h.dy || h.dx) > 0 ? h.dy || h.dx : pxF),
      ang: 0,
      pts: null,
      bg: false,
      slot: i,
      track: null,
      fix: null
    }));
    RI.rois.forEach((r, i) => riSrc(r, ...sdBy(F, out[i].c)));
    const found = RI.rois;
    if (like.length) { const used = new Set(mine.map(r => r.name)); let k = 0; found.forEach((r, i) => { r.slot = mine.length + i; while (used.has(r.name)) r.name = r.name[0] + String(++k + found.length).padStart(2, '0'); used.add(r.name); }); RI.rois = [...mine, ...found]; }
    if (RI.baseAuto) RI.base = riDefaultBase(h);
    let best = -1;
    out.forEach((o, i) => { if (isFinite(o.z) && (best < 0 || o.z > out[best].z)) best = i; });
    RI.sel = best >= 0 ? found[best] : null;
    if (RI.sel) RI.only = true;
    $('#riOnly').checked = RI.only;
    SD.last = {
      n: out.length,
      fn: out.filter(o => o.c.src !== 'anatomical').length,
      dim: out.filter(o => o.dim).map(o => o.name),
      best: best >= 0 ? out[best] : null,
      rUm,
      cUm: SD.cUm,
      thr,
      src: riSrcText(),
      w,
      bN: M.bN,
      rN: M.rN,
      area: !!SD.area,
      tissue: F.tissue,
      fromMap,
      fromAct,
      fromCorr,
      dark,
      whole: M.whole,
      gap: sdGap(),
      thrMap: peakThr
    };
    RI.provenance = {
      map_sd: SD.population ? 'population' : 'sample',
      method: SD.from,
      radius_um: rUm,
      circle_radius_um: SD.cUm || undefined,
      pixel_um: h.dx > 0 && !h.pxTyped ? undefined : pxF,
      threshold: thr,
      map_threshold: peakThr,
      cells_look: fromMap ? undefined : SD.look,
      spacing_radii: sdGap(),
      examples: like.length ? { regions: like.length, size: SD.cHand ? undefined : 'median, for the circles' } : undefined,
      blob_radius_um: fromMap ? undefined : [+(4 * k0).toFixed(2), +(10 * k0).toFixed(2)],
      drift_corrected: !!RI.mc,
      whole_movie_average: M.whole || undefined,
      channel: w + 1,
      source: riSrcText(),
      bin: B,
      signal: riSignal()?.name || null,
      window: RI.window,
      pre: RI.pre,
      post: RI.post,
      area: SD.area,
      tissue: F.tissue || undefined,
      deleted_by_hand: F.gone || undefined,
      count: out.length,
      frames: [M.bN, M.rN]
    };
    SD.lastDetail = out.map(o => ({
      name: o.name,
      x: OX + (o.c.x + 0.5) * B - 0.5,
      y: OY + (o.c.y + 0.5) * B - 0.5,
      radius_um: +sdCircle(o.c.rUm).toFixed(2),
      source: o.c.src,
      dim: o.dim,
      z: o.z
    }));
    if (A.tool !== 'roi') annSetTool('roi');
    riChanged();
    if (like.length) toastOk(`${out.length} more found. Your own regions are kept and served as examples (circles of r ${SD.cUm || rUm} µm). Check the new ones; if cells are missing, move Fewer – More under Auto detection settings.`, 9000);
    else toastOk(sdOneSpot(out.length, (fromAct ? `Found ${out.length} active spots from the whole-movie activity map (exploration only)` : fromCorr ? `Found ${out.length} active spots from the correlation map (exploration only)` : fromMap ? `Found ${out.length} responding spots from the response map (exploration only)` : `Found ${out.length} spots`) + `${SD.area ? ' inside the detection area' : ''}` + (fromMap || !M.zmap ? '' : ` (${SD.last.fn} respond in the z-map)`) + (SD.last.best ? `; strongest response: ${SD.last.best.name}, plotted alone.` : '.')));
  } catch (e) {
    if (!/image changed/.test(e.message)) {
      console.error(e);
      toast('Could not detect spots: ' + e.message, 8000);
    }
  } finally {
    SD.busy = false;
    showBusy(false);
    sdUI();
    riUI();
    if (retry) { for (let k = 0; k < 600 && S.h === h && (RI.busy || PC.busy); k++) await new Promise(r => setTimeout(r, 100)); if (S.h === h && !SD.busy) await sdDetect(true, turn + 1); }
  }
}
/* ---------- bright cells, dark centers or the correlation map: the results on the user's own picture ---------- */
// The choice decides whether the search works at all, and it is easier to see than to describe. The searches run as they would with Find cells;
// the program recommends nothing, it only counts and draws.
const sdSetLook = v => { SD.look = v; store.set('sdLook', v); riSave(); sdUI(); }, sdSetFrom = v => { SD.from = v; store.set('sdFrom', v); riSave(); sdUI(); };
const sdCmpOff = () => { if (!SD.cmp) return; SD.cmp = null; sdUI(); draw(); };
const sdCmpKey = () => [SD.revision, SD.rUm, SD.thr, SD.corrThr, SD.gap, SD.corrGap, RI.ch, riStackKey(), SD.area ? SD.area.join() : '', RI.sig, RI.base?.join('-')].join('|');
async function sdCompare() {
  const h = S.h; if (!h || h.nt < 2 || SD.busy || RI.busy || PC.busy || !sdPxKnown()) return; const rev = SD.revision;
  SD.cmp = null; SD.busy = true; sdUI(); showBusy(true);
  try {
    const M = await sdMaps('Comparing'), two = {};
    for (const look of ['bright', 'dark']) { const F = await sdFind(M, look, 'both'); if (!F) return; two[look] = sdCmpRings(M, F); }
    if (rev !== SD.revision || S.h !== h) return; SD.cmp = { h, M, two, key: sdCmpKey(), show: '' }; SD.cmp.at = sdCmpPlace(SD.cmp);
  } catch (e) { if (!/image changed/.test(e.message)) { console.error(e); toast('Could not detect spots: ' + e.message, 8000); } }
  finally { SD.busy = false; showBusy(false); sdUI(); riUI(); }
  if (SD.cmp && h.nt >= 20 && (h.nt * h.nw * h.planeBytes <= 400e6 || riStackOk())) await sdCmpCorr();
}
const sdCmpRings = (M, F) => F.out.map(o => ({ x: M.ox + (o.c.x + 0.5) * M.b, y: M.oy + (o.c.y + 0.5) * M.b, r: sdCircle(o.c.rUm) / M.px * M.b, um: sdCircle(o.c.rUm), by: sdBy(F, o.c) }));
// regions picked just before may still be being measured: wait for that. False when the comparison is gone meanwhile
async function sdCmpFree(C) { while (C && SD.cmp === C && S.h === C.h && (RI.busy || PC.busy)) await new Promise(r => setTimeout(r, 100)); return !!C && SD.cmp === C && S.h === C.h && !SD.busy; }
async function sdCmpCorr() { // the third result. The correlation map reads every time point, so in a big movie it waits for a click
  const C = SD.cmp, h = S.h; if (!await sdCmpFree(C) || C.two.corr) return; SD.busy = true; sdUI(); showBusy(true);
  try { const F = await sdFind(C.M, 'bright', 'corr'); if (F && SD.cmp === C && S.h === h) { C.two.corr = sdCmpRings(C.M, F); C.box = false; } }
  catch (e) { if (!/image changed/.test(e.message)) { console.error(e); toast('Could not detect spots: ' + e.message, 8000); } }
  finally { SD.busy = false; showBusy(false); sdUI(); riUI(); }
}
/* ---------- the results put together: every cell once, with the searches that found it ---------- */
const SD_MIX = { own: ['Regions on the image', '#ffffff'], bright: ['Bright', '#ffb000'], dark: ['Dark in the center', '#4db8ff'], corr: ['Correlation map', '#59d98c'] };
function sdMerge(lists, reach) { // lists: [key, [{x, y, by}]] in order. One closer than reach to a cell of an earlier list is the same cell: it keeps the earlier place and size, and both names
  const out = [];
  for (const [key, list] of lists) {
    const before = out.length; let same = 0;
    for (const p of list) {
      let best = null, d = reach; for (let i = 0; i < before; i++) { const e = Math.hypot(out[i].x - p.x, out[i].y - p.y); if (e < d) { d = e; best = out[i]; } }
      if (best) { best.by = SD_WAYS.filter(s => best.by.includes(s) || p.by.includes(s)); same++; } else out.push({ ...p, by: p.by.slice(), key });
    }
    out[key] = { added: out.length - before, same };
  }
  return out;
}
function sdMixNow(C) {
  const at = RI.rois.filter(r => !r.bg).map(r => { const p = riPose(r, 0), [mx, my] = mcAt(0); return { x: p.cx - mx, y: p.cy - my, r: riRadius(r), by: [], own: r }; });
  return sdMerge(['own', 'bright', 'dark', 'corr'].filter(k => C.mix.has(k) && (k === 'own' || C.two[k])).map(k => [k, k === 'own' ? at : C.two[k]]), SD.rUm / C.M.px * C.M.b);
}
function sdMixUI(C) {
  if (!C.mix) { const b = znNew('button', '', 'Combine them…'); b.id = 'sdMixGo'; b.title = 'Puts the results together, each cell once, and shows what every search adds. No region is changed until you accept.'; b.onclick = () => { C.mix = new Set([SD.look === 'dark' ? 'dark' : 'bright', 'corr', ...(RI.rois.some(r => !r.bg) ? ['own'] : [])]); C.box = false; sdUI(); draw(); }; return b; }
  const box = znNew('div', 'sdMix'), M = sdMixNow(C), fresh = M.filter(o => !o.own); C.mixed = M; box.append(znNew('b', '', 'Combined, each cell once'));
  for (const k of ['own', 'bright', 'dark', 'corr']) {
    if (k === 'own' ? !RI.rois.some(r => !r.bg) : !C.two[k]) continue; const l = znNew('label'), c = znNew('input'), dot = znNew('i'), n = M[k]; c.type = 'checkbox'; c.checked = C.mix.has(k); c.dataset.mix = k; dot.style.background = SD_MIX[k][1];
    l.title = k === 'own' ? 'Keep the regions that are there now. Off: they are replaced.' : 'Point here to see on the image only what this search adds.'; c.onchange = () => { c.checked ? C.mix.add(k) : C.mix.delete(k); C.show = ''; C.box = false; sdUI(); draw(); };
    l.append(c, dot, znNew('span', '', SD_MIX[k][0]), znNew('span', '', !n ? '' : k === 'own' ? String(n.added) : '+' + n.added + (n.same ? ' (' + n.same + ' same)' : ''))); box.append(l);
    if (k !== 'own') { const show = on => { if (SD.cmp === C) { C.show = on ? '+' + k : ''; draw(); } }; l.onmouseenter = () => show(true); l.onmouseleave = () => show(false); }
  }
  if (C.mix.has('corr') && C.two.corr) box.append(znNew('p', 'znHint', 'The correlation map adds only active cells. Leave it out when you want the share of cells that respond.'));
  const b = znNew('div', 'btns'), go = znNew('button', '', fresh.length === 1 ? 'Accept 1 region' : 'Accept ' + fresh.length + ' regions'), no = znNew('button', '', 'Cancel'); go.id = 'sdMixUse'; no.id = 'sdMixNo'; go.disabled = !fresh.length; go.title = 'Makes them ordinary regions. Afterwards you can tick and delete them by where they were found. Undo brings the old ones back.';
  go.onclick = () => sdMixUse(C); no.onclick = () => { C.mix = null; C.show = ''; C.box = false; sdUI(); draw(); }; b.append(go, no); box.append(b); return box;
}
async function sdMixUse(C) {
  if (!await sdCmpFree(C) || !C.mix) return; const h = S.h, all = sdMixNow(C), fresh = all.filter(o => !o.own), keep = C.mix.has('own') ? RI.rois : RI.rois.filter(r => r.bg), gone = RI.rois.length - keep.length;
  if (!fresh.length || gone && !confirm(`Replace the ${gone} ROI${gone > 1 ? 's' : ''} on this image with the detected spots?`)) return;
  const used = new Set(keep.map(r => r.name)), no = {}, name = o => { const c = { bright: 'S', dark: 'D', corr: 'C' }[o.key]; let s; do s = c + String(no[c] = (no[c] || 0) + 1).padStart(2, '0'); while (used.has(s)); used.add(s); return s; }, pxF = sdPx(h), ry = (h.dy || h.dx) > 0 ? h.dy || h.dx : pxF, slot = keep.reduce((m, r) => Math.max(m, r.slot + 1), 0);
  RI.picks.clear(); RI.rois = [...keep, ...fresh.map((o, i) => riSrc({ name: name(o), shape: 'ellipse', cx: o.x, cy: o.y, rx: o.um / pxF, ry: o.um / ry, ang: 0, pts: null, bg: false, slot: slot + i, track: null, fix: null }, ...o.by))]; RI.sel = null;
  if (RI.baseAuto) RI.base = riDefaultBase(h); const add = ['bright', 'dark', 'corr'].filter(k => all[k]).map(k => [k, all[k].added]);
  SD.last = { mix: add, n: fresh.length, kept: keep.filter(r => !r.bg).length, rUm: SD.rUm, cUm: SD.cUm, thr: SD.thr, corrThr: SD.corrThr, src: riSrcText(), w: clamp(RI.ch, 0, h.nw - 1), area: !!SD.area };
  RI.provenance = { method: 'combined', order: add.map(a => a[0]), added: Object.fromEntries(add), kept: SD.last.kept, same_cell_within_um: SD.rUm, radius_um: SD.rUm, circle_radius_um: SD.cUm || undefined, threshold: SD.thr, map_threshold: SD.corrThr, spacing_radii: { bright_and_dark: SD.gap, correlation_map: SD.corrGap }, drift_corrected: !!RI.mc, channel: SD.last.w + 1, source: riSrcText(), bin: C.M.b, area: SD.area, count: fresh.length };
  sdCmpOff(); if (A.tool !== 'roi') annSetTool('roi'); riChanged(); toastOk(`Added ${fresh.length} regions. Under Regions you can tick and delete them by where they were found.`);
}
function sdSrcUI() { // under Regions: tick all regions found in one way
  const by = new Map(); for (const r of RI.rois) if (!r.bg) { const s = riSource(r).replace(', changed by hand', ''); by.set(s, (by.get(s) || 0) + 1); }
  const row = $('#fromRow'), sel = $('#fromPick'); if (!row) return; row.hidden = by.size < 2 && !RI.picks?.size; if (row.hidden) return;
  znOptions(sel, [['', 'by where found…'], ...[...by].sort().map(([s, n]) => [s, 'Source: ' + s + ' (' + n + ')'])], ''); $('#fromDel').disabled = !RI.picks.size;
  sel.onchange = () => { const s = sel.value; if (!s) return; RI.picks.clear(); for (const r of RI.rois) if (!r.bg && riSource(r).replace(', changed by hand', '') === s) RI.picks.add(r); riUI(); riPlot(); draw(); };
  $('#fromDel').onclick = () => { const P = RI.picks; if (!P.size) return; const n = P.size; P.forEach(tsGone); RI.rois = RI.rois.filter(r => !P.has(r)); if (P.has(RI.sel)) RI.sel = null; if (RI.res) RI.res.rois = RI.res.rois.filter(x => !P.has(x.r)); P.clear(); if (!RI.rois.length) { RI.res = null; riPlotShow(false); } riChanged(true); toastOk(`Deleted ${n} regions. Undo brings them back.`); };
}
function sdCmpPlace(C) { // the part of the picture that is shown: where both searches found the most, each counted as a share of its own total
  const { M, two } = C, side = Math.min(M.nx * M.b, M.ny * M.b, Math.max(48, 13 * SD.rUm / M.px * M.b)), all = [...two.bright, ...two.dark]; let best = null, most = -1;
  const x0 = M.ox, y0 = M.oy, x1 = M.ox + M.nx * M.b - side, y1 = M.oy + M.ny * M.b - side;
  for (const c of all.length ? all.filter((_, i) => i % Math.ceil(all.length / 400) === 0) : [{ x: x0 + M.nx * M.b / 2, y: y0 + M.ny * M.b / 2 }]) {
    const x = clamp(c.x - side / 2, x0, x1), y = clamp(c.y - side / 2, y0, y1), n = l => l.filter(p => p.x > x && p.x < x + side && p.y > y && p.y < y + side).length / Math.max(1, l.length), s = n(two.bright) + n(two.dark);
    if (s > most) { most = s; best = { x, y, side }; }
  }
  return best;
}
function sdCmpDraw(cv, C, look, at) { // the average picture, stretched to the part shown, with the regions as rings
  const { M } = C, k = Math.round(160 * (window.devicePixelRatio || 1)), g = cv.getContext('2d'), a = Math.max(0, Math.floor((at.x - M.ox) / M.b)), b = Math.max(0, Math.floor((at.y - M.oy) / M.b)), n = Math.max(1, Math.min(M.nx - a, M.ny - b, Math.round(at.side / M.b)));
  cv.width = cv.height = k; const v = new Float64Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) v[y * n + x] = M.base[(b + y) * M.nx + a + x];
  const lo = sdPct(v, 1), hi = Math.max(sdPct(v, 99.7), lo + 1e-9), t = document.createElement('canvas'), q = t.getContext('2d'); t.width = t.height = n; const im = q.createImageData(n, n);
  for (let i = 0; i < v.length; i++) { const u = 255 * clamp((v[i] - lo) / (hi - lo), 0, 1); im.data[4 * i] = im.data[4 * i + 1] = im.data[4 * i + 2] = u; im.data[4 * i + 3] = 255; }
  q.putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(t, 0, 0, k, k);
  const s = k / (n * M.b), ox = M.ox + a * M.b, oy = M.oy + b * M.b; g.lineWidth = k / 90; g.strokeStyle = '#ffb000'; for (const p of C.two[look]) { g.beginPath(); g.arc((p.x - ox) * s, (p.y - oy) * s, p.r * s, 0, 7); g.stroke(); }
}
function sdCmpUI(off) {
  let C = SD.cmp; const box = $('#sdCmp'); if (C && (C.h !== S.h || C.key !== sdCmpKey())) C = SD.cmp = null; $('#sdCmpGo').disabled = off; $('#sdCmpGo').hidden = !!C; box.hidden = !C; if (!C) { box.replaceChildren(); return; }
  if (C.box) return; C.box = true; const two = znNew('div', 'sdTwo'), x = znNew('button', '', 'Close'); x.id = 'sdCmpX'; x.onclick = sdCmpOff;
  for (const look of C.two.corr ? ['bright', 'dark', 'corr'] : ['bright', 'dark']) {
    const b = znNew('button'), cv = znNew('canvas'), n = C.two[look].length; b.dataset.use = look; b.title = 'Point here to see all of them on the image. Click to use them as regions.'; b.append(cv, znNew('b', '', look === 'corr' ? 'correlation map' : look === 'dark' ? 'dark in the center' : 'bright'), znNew('span', '', n === 1 ? '1 region' : n + ' regions')); two.append(b); sdCmpDraw(cv, C, look, C.at);
    if (look === 'corr') b.append(znNew('small', '', 'Only cells that were active, also dim ones. Not for counting how many cells respond.'));
    const show = on => { if (SD.cmp === C) { C.show = on ? look : ''; draw(); } }; b.onmouseenter = b.onfocus = () => show(true); b.onmouseleave = b.onblur = () => show(false);
    b.onclick = async () => { if (!await sdCmpFree(C)) return; const old = RI.rois, from = SD.from; if (look !== 'corr') sdSetLook(look); sdSetFrom(look === 'corr' ? 'corr' : 'both'); await sdDetect(); if (RI.rois !== old) sdCmpOff(); else sdSetFrom(from); };
  }
  if (!C.two.corr && S.h.nt >= 20) { const b = znNew('button', '', 'Add the correlation map'); b.id = 'sdCmpCorr'; b.title = 'Finds cells whose pixels rise together, also cells too dim to see. Reads the whole movie.'; b.onclick = sdCmpCorr; two.append(b); }
  const mix = sdMixUI(C);
  box.replaceChildren(znNew('p', '', 'In which picture do the rings sit on your cells? Click that picture.'), two, ...(RI.mc ? [] : [znNew('p', 'znHint', 'Cells look blurred here? Correct the drift first.')]), ...(mix ? [mix] : []), x);
}
function sdNote() { const t = sdNoteFound(), c = SD.last?.cUm; return t && c ? t + ` Circles drawn with a radius of ${c} µm.` : t; } // added to the ROI status line and to the processing record
function sdNoteFound() {
  const L = SD.last; if (!L) return '';
  if (L.mix) return `Combined from several searches on ${L.src} (channel ${L.w + 1})${L.area ? ', inside a hand-drawn detection area' : ''}${L.tissue ? tsText(L.tissue) : ''}: ${L.mix.map(([k, n]) => `${SD_MIX[k][0].toLowerCase()} added ${n}`).join(', ')}${L.kept ? `; ${L.kept} regions were there before` : ''}. Closer than ${L.rUm} µm counts as the same cell. Blob threshold ${L.thr}${L.mix.some(a => a[0] === 'corr') ? `, correlation map at least ${L.corrThr} robust SDs above the rest of the map. Regions found only by the correlation map are active by selection: not for responder rates` : ''}.`;
  if (L.fromAct) return `Found from the whole-movie activity map only (exploration, not for responder rates): ${L.n} spots whose peak rise anywhere in the movie reaches z ≥ ${SD.actThr} on ${L.src} (channel ${L.w + 1})${L.area ? ', inside a hand-drawn detection area' : ''}${L.tissue ? tsText(L.tissue) : ''}, radius ${L.rUm} µm.`;
  if (L.fromCorr) return `Found from the correlation map only (exploration, not for responder rates): ${L.n} spots whose pixels change together, at least ${L.thrMap} robust SDs above the rest of the map, on ${L.src} (channel ${L.w + 1})${L.area ? ', inside a hand-drawn detection area' : ''}${L.tissue ? tsText(L.tissue) : ''}, radius ${L.rUm} µm.`;
  if (L.fromMap) return `Found from the response map only (exploration, not for responder rates): ${L.n} spots with z ≥ ${SD.zThr} on ${L.src} (channel ${L.w + 1})${L.area ? ', inside a hand-drawn detection area' : ''}${L.tissue ? tsText(L.tissue) : ''}, radius ${L.rUm} µm.`;
  return `Detected automatically: ${L.n} spots on ${L.src} (channel ${L.w + 1})${L.area ? ', inside a hand-drawn detection area' : ''}${L.tissue ? tsText(L.tissue) : ''}, radius ${L.rUm} µm, blob threshold ${L.thr}` + (L.dark ? ', cells with dark centers' : '') + (L.whole ? ', in the average of the whole movie' : `; ${L.fn} with a response peak (z ≥ ${SD.zThr / 2})`) + (L.dim.length ? `; dim (ΔF/F0 unreliable): ${L.dim.join(', ')}` : '') + '.';
}

/* ---------- detection area, drawn by hand on the image ---------- */
function sdAreaStart(e, p) { RI.act = { kind: 'area', pts: [[p.x, p.y]] }; stage.setPointerCapture(e.pointerId); return true; }
function sdAreaMove(p) { const P = RI.act.pts, l = P[P.length - 1]; if (Math.hypot(p.x - l[0], p.y - l[1]) * S.view.scale >= 3) P.push([clamp(p.x, 0, S.h.nx), clamp(p.y, 0, S.h.ny)]); draw(); return true; }
function sdAreaEnd() {
  const P = RI.act.pts; RI.act = null; SD.areaMode = false; let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += P[j][0] * P[i][1] - P[i][0] * P[j][1];
  const [mx, my] = mcAt(S.t); if (P.length >= 3 && Math.abs(a) / 2 * S.view.scale ** 2 > 400) { SD.area = P.map(q => [Math.round((q[0] - mx) * 10) / 10, Math.round((q[1] - my) * 10) / 10]); TS.off = 0; TS.left = []; const drift = MC.wait; MC.wait = false; if (drift) MC.where = 'area'; riAreaChanged(); toastOk('Detection area set. "Find cells" now looks only inside it.'); if (drift && RI.mc) mcAgain().then(sdAgain); else sdAgain(); }
  else MC.wait = false, toast('That area was too small. Click "Draw area" and drag around the palp.');
  sdUI(); draw(); return true;
}
function sdPaint(g, k, tx, ty) { // screen only: the heat map under the ROIs, and the outline of the detection area
  if (!S.h) return;
  const [mx, my] = mcAt(S.t); // the maps and the area belong to the tissue and move with it
  if (SD.show) { const cv = sdMapCanvas(); if (cv) { g.save(); g.translate(mx * k, my * k); g.imageSmoothingEnabled = true; g.drawImage(cv, tx + cv.ox * k, ty + cv.oy * k, cv.width * cv.b * k, cv.height * cv.b * k); g.restore(); } }
  if (SD.cmp?.mix && SD.cmp.mixed && SD.cmp.h === S.h && !/^[a-z]/.test(SD.cmp.show)) { g.save(); g.translate(mx * k + tx, my * k + ty); g.lineWidth = 1.8; for (const p of SD.cmp.mixed) { if (p.own || SD.cmp.show && SD.cmp.show !== '+' + p.key) continue; g.strokeStyle = SD_MIX[p.key][1]; g.beginPath(); g.arc(p.x * k, p.y * k, p.r * k, 0, 7); g.stroke(); } g.restore(); }
  if (/^[a-z]/.test(SD.cmp?.show || '') && SD.cmp.h === S.h) { g.save(); g.translate(mx * k + tx, my * k + ty); g.lineWidth = 1.8; g.strokeStyle = '#ffb000'; for (const p of SD.cmp.two[SD.cmp.show]) { g.beginPath(); g.arc(p.x * k, p.y * k, p.r * k, 0, 7); g.stroke(); } g.restore(); }
  tsPaint(g, k, tx, ty); const P = RI.act && RI.act.kind === 'area' ? RI.act.pts : SD.area; if (!P || P.length < 2) return;
  g.save(); if (P === SD.area) g.translate(mx * k, my * k); g.beginPath(); P.forEach((q, i) => i ? g.lineTo(q[0] * k + tx, q[1] * k + ty) : g.moveTo(q[0] * k + tx, q[1] * k + ty)); g.closePath();
  g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke(); g.setLineDash([7, 5]); g.lineWidth = 1.8; g.strokeStyle = '#ffd23f'; g.stroke(); g.setLineDash([]);
  g.font = annFont(12, 1); annOutlined(g, 'detection area', P[0][0] * k + tx + 4, P[0][1] * k + ty - 6, '#ffd23f', 1); g.restore();
}

/* ---------- heat map of the response ---------- */
const SD_CMAP = [[0, 0, 4], [87, 16, 110], [188, 55, 84], [249, 142, 9], [252, 255, 164]]; // inferno, sampled
const sdMapSet = () => SD.kind === 'corr' ? SD.corr : SD.kind[0] === 'a' ? SD.act : SD.maps;
function sdMapSrc() { // the array shown for the chosen kind, or null when it has not been computed for this image
  const k = SD.kind, M = sdMapSet(); if (!M || M.h !== S.h) return null;
  return k === 'corr' ? M.corr : k === 'z' ? M.zmap : k === 'dff' ? M.dmap : k === 'az' ? M.az : M.adff;
}
function sdMapRange() {
  const src = sdMapSrc(); if (!src) return null; const k = SD.kind; if (k === 'z') return [2, 8, 'z'];
  if (k === 'corr') return [SD.corrThr * 0.5, SD.corrThr * 3, 'SD'];
  const M0 = sdMapSet(), mb = M0.b || 1, mnx = M0.nx || S.h.nx, mox = M0.ox || 0, moy = M0.oy || 0, v = src.filter((q, i) => sdInArea(mox + (i % mnx + 0.5) * mb, moy + (Math.floor(i / mnx) + 0.5) * mb)), p = v.length ? sdPct(v, 99.5) : 0;
  return k === 'dff' ? [5, Math.max(20, p), '% ΔF/F'] : k === 'az' ? [SD.actThr * 0.6, Math.max(SD.actThr * 2, p), 'z (peak)'] : [10, Math.max(30, p), '% ΔF/F (peak)'];
}
function sdMapCanvas() {
  const h = S.h, src0 = sdMapSrc(); if (!src0) return null; const key = SD.kind + SD.alpha + (SD.area ? SD.area.length : 0) + sdMapSet().key;
  if (SD.mapCv && SD.mapCv.key === key) return SD.mapCv.cv;
  const [lo, hi] = sdMapRange(), src = src0, cv = document.createElement('canvas'), M0 = sdMapSet(); cv.width = M0.nx || h.nx; cv.height = M0.ny || h.ny; cv.b = M0.b || 1; cv.ox = M0.ox || 0; cv.oy = M0.oy || 0;
  const g = cv.getContext('2d'), im = g.createImageData(cv.width, cv.height), d = im.data;
  for (let i = 0; i < src.length; i++) {
    const f = (src[i] - lo) / (hi - lo); if (!(f > 0)) continue; const u = Math.min(1, f) * (SD_CMAP.length - 1), j = Math.min(SD_CMAP.length - 2, Math.floor(u)), r = u - j, a = SD_CMAP[j], b = SD_CMAP[j + 1];
    d[4 * i] = a[0] + (b[0] - a[0]) * r; d[4 * i + 1] = a[1] + (b[1] - a[1]) * r; d[4 * i + 2] = a[2] + (b[2] - a[2]) * r; d[4 * i + 3] = 255 * SD.alpha * (0.35 + 0.65 * Math.min(1, f));
  }
  g.putImageData(im, 0, 0); SD.mapCv = { key, cv }; return cv;
}
async function sdShowMap(on) {
  SD.show = on; store.set('sdShow', on); $('#sdMap').checked = on; if (!on || !S.h) { sdUI(); draw(); return; }
  if (S.h.nt < 2) return; const whole = SD.kind[0] === 'a' || SD.kind === 'corr'; if (!whole && (!riSignal() || !sdFrames(S.h).rIdx.length)) { SD.show=false; sdUI(); draw(); toast('No stimulus signal is chosen, so there is no response to map. Choose one under Stimulus, or pick a whole-movie map.', 8000); return; }
  if (!sdPxKnown()) { SD.show = false; sdUI(); draw(); return; }
  try { SD.busy = true; sdUI(); if (SD.kind === 'corr') await sdCorrMap('Correlation map'); else if (whole) await sdActMaps('Whole-movie activity map'); else await sdMaps('Response map'); } catch (e) { if (!/image changed/.test(e.message)) toast('Could not make the response map: ' + e.message, 8000); } finally { SD.busy = false; sdUI(); riUI(); draw(); }
}
function sdUI() {
  const b = $('#sdDetect'); if (!b) return; const h = S.h, multi = !!h && h.nt > 1;
  b.disabled = !h || h.nt < 2 || SD.busy || RI.busy || PC.busy; b.textContent = SD.busy ? 'Working…' : 'Find cells'; $('#sdFrom').value = SD.from; { const key = sdOwn(), own = key === 'actThr' || key === 'corrThr', i = $('#sdThr'); i.disabled = SD.from === 'map'; i.min = own ? 1 : 0.01; i.max = own ? 100 : 0.99; i.step = own ? 0.5 : 0.01; if (document.activeElement !== i) i.value = SD[key]; }
  for (const e of document.querySelectorAll('[data-look]')) { const on = e.dataset.look === SD.look; e.classList.toggle('on', on); e.setAttribute('aria-pressed', String(on)); } $('#sdLookRow').style.display = multi && SD.from === 'both' ? '' : 'none'; $('#sdCmpRow').style.display = multi && ['both', 'corr'].includes(SD.from) ? '' : 'none'; sdCmpUI(b.disabled); $('#sdGap').value = String(sdGap()); $('#sdGapRow').style.display = multi ? '' : 'none';
  $('#sdRow').style.display = $('#sdRow4').style.display = $('#sdRow2').style.display = $('#sdRow3').style.display = multi ? '' : 'none';
  { const n = h ? RI.rois.filter(sdMine).length : 0; $('#sdLikeRow').hidden = !multi || !n; $('#sdLike').checked = SD.like; $('#sdLikeN').textContent = n > 1 ? `Like my ${n} regions, and keep them` : 'Like my region, and keep it'; }
  $('#sdSlide').hidden = !multi || SD.from === 'map'; if (document.activeElement !== $('#sdFew')) { const top = SD_TOP[sdOwn()]; $('#sdFew').value = 100 * Math.log(top / clamp(SD[sdOwn()], top / 40, top)) / Math.log(40); }
  if (document.activeElement !== $('#sdR')) $('#sdR').value = SD.rUm; $('#sdPxRow').hidden = !multi || h.dx > 0; if (document.activeElement !== $('#sdPx')) $('#sdPx').value = SD.px || '';
  $('#sdArea').textContent = SD.areaMode ? 'Drag on the image…' : SD.area ? 'Redraw area' : 'Draw area'; $('#sdArea').classList.toggle('on', SD.areaMode); $('#sdAreaClr').style.display = SD.area ? '' : 'none';
  $('#sdMap').checked = SD.show; $('#sdKind').value = SD.kind; $('#sdAlpha').value = Math.round(SD.alpha * 100);
  const rg = SD.show && h ? sdMapRange() : null; $('#sdLegend').style.display = rg ? '' : 'none'; if (rg) $('#sdLegend').innerHTML = `<span>${+rg[0].toFixed(1)}</span><i></i><span>${+rg[1].toFixed(rg[2] === 'z' ? 0 : 1)} ${rg[2]}</span>`;
  tsUI(); if (typeof PG === 'object' && PG) pgCards();
}
(function () {
  if (!$('#sdDetect')) return;
  Object.assign(SD, { from: ['map', 'act', 'corr'].includes(store.get('sdFrom')) ? store.get('sdFrom') : 'both', act: null, corr: null, actThr: clamp(+store.get('sdActThr') || 8, 1, 100), corrThr: clamp(+store.get('sdCorrThr') || 4, 1, 100), corrGap: +store.get('sdCorrGap') === 2 ? 2 : 1.2, look: store.get('sdLook') === 'dark' ? 'dark' : 'bright', gap: +store.get('sdGap') === 1.2 ? 1.2 : 2, area: null, areaMode: false, show: store.get('sdShow') === true, kind: ['dff', 'az', 'adff', 'corr'].includes(store.get('sdKind')) ? store.get('sdKind') : 'z', alpha: clamp(+store.get('sdAlpha', 0.6) || 0.6, 0.1, 1), maps: null, mapCv: null });
  { const row = znNew('div', 'pcrow'), l = znNew('label', 'chk'), c = znNew('input'), t = znNew('span'); row.id = 'sdLikeRow'; c.type = 'checkbox'; c.id = 'sdLike'; t.id = 'sdLikeN'; l.title = 'The circles get the size of the regions you drew, imported or changed by hand; three to five typical ones are enough. How clear a cell must be is set with Fewer – More. Your regions stay; only regions found by an earlier search are replaced. Off: the circles are as large as each spot, and all regions are replaced.'; l.append(c, t); row.append(l); $('#sdCmpRow').before(row); c.onchange = () => { SD.like = c.checked; SD.thrHand = SD.rHand = SD.cHand = false; if (!SD.like) { sdForget(); $('#sdR').value = SD.rUm; } sdUI(); }; }
  { const row = znNew('div', 'pcrow'), i = znNew('input'); row.id = 'sdSlide'; i.type = 'range'; i.id = 'sdFew'; i.min = 0; i.max = 100; i.step = 1; i.setAttribute('aria-label', 'Find fewer or more'); i.title = 'How clear a cell must be. Left: only the clearest. Right: weak ones too. When cells were found already, the search runs again as soon as you let go.'; row.append(znNew('span', '', 'Fewer'), i, znNew('span', '', 'More')); $('#sdCmpRow').before(row);
    i.onchange = async () => { const own = sdOwn(), v = SD_TOP[own] / 40 ** (i.value / 100); SD[own] = own === 'thr' ? Math.round(1000 * v) / 1000 : Math.round(10 * Math.max(1, v)) / 10; if (own === 'thr') SD.thrHand = true; store.set('sd' + own[0].toUpperCase() + own.slice(1), SD[own]); i.blur(); sdAgain(); }; }
  SD.like = true; $('#sdDetect').onclick = () => sdDetect(); $('#sdFrom').onchange = e => { SD.from = e.target.value; store.set('sdFrom', SD.from); riSave(); sdUI(); };
  $('#sdR').value = SD.rUm; $('#sdThr').value = SD[sdOwn()];
  $('#sdR').onchange = e => { const v = +e.target.value; if (v >= 0.5 && v <= 30) { SD.rUm = v; SD.rHand = true; store.set('sdR', v); riAnalysisChanged(); sdAgain(); } e.target.value = SD.rUm; };
  for (const e of document.querySelectorAll('[data-look]')) e.onclick = () => { sdSetLook(e.dataset.look); sdAgain(); }; $('#sdCmpGo').onclick = sdCompare;
  $('#sdGap').onchange = e => { const c = SD.from === 'corr'; SD[c ? 'corrGap' : 'gap'] = +e.target.value; store.set(c ? 'sdCorrGap' : 'sdGap', sdGap()); riSave(); };
  $('#sdThr').onchange = e => { const v = +e.target.value, own = sdOwn(), map = own === 'actThr' || own === 'corrThr'; if (map ? v >= 1 && v <= 100 : v > 0 && v < 1) { SD[own] = v; if (own === 'thr') SD.thrHand = true; store.set('sd' + own[0].toUpperCase() + own.slice(1), v); riSave(); } e.target.value = SD[own]; };
  $('#sdPx').onchange = e => { const v = +e.target.value; SD.px = v > 0 && v < 1000 ? v : 0; e.target.value = SD.px || ''; pxType(SD.px); sdUI(); };
  for (const id of ['#sdR', '#sdThr', '#sdPx']) $(id).addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });
  $('#sdArea').onclick = () => { MC.wait = false; SD.areaMode = !SD.areaMode; if (SD.areaMode) annSetTool('roi'); sdUI(); };
  $('#sdAreaClr').onclick = () => { SD.area = null; TS.left = []; riAreaChanged(); sdAgain(); };
  $('#sdMap').onchange = e => sdShowMap(e.target.checked);
  $('#sdKind').onchange = e => { SD.kind = e.target.value; store.set('sdKind', SD.kind); SD.mapCv = null; if (SD.show) sdShowMap(true); else { sdUI(); draw(); } };
  $('#sdAlpha').oninput = e => { SD.alpha = +e.target.value / 100; store.set('sdAlpha', SD.alpha); SD.mapCv = null; draw(); };
  // sdUI() runs from riUI(); this file is placed before zn_roi.js, so RI does not exist yet here
})();
/* ================= end of sensillum auto-detection ================= */
