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
const SD = { busy: false, rUm: +store.get('sdR') || 6.5, thr: +store.get('sdThr') || 0.15, zThr: 4, last: null };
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
  SD.maps = SD.act = SD.mapCv = null;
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
    const b = RI.base || riDefaultBase(h);
    for (let i = b[0]; i <= b[1]; i++) bIdx.push(i);
  }
  return { bIdx, rIdx };
}
// Pixel size in µm: from the file, or typed by the user when the file holds none. It is never guessed.
const sdPx = h => h.dx > 0 ? h.dx : SD.px || 0;
function sdPxKnown() {
  if (sdPx(S.h) > 0) return true;
  adGo('calcium', 'sdPxRow');
  toast('This file holds no pixel size, and spots are searched by their size in µm. Type the pixel size first.', 8000);
  return false;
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
    key = [w, riStackKey(), B, OX, OY, rUm, px, RI.sig, RI.window, RI.pre, RI.post, RI.base?.join('-'), SD.revision].join('|');
  if (SD.maps && SD.maps.h === h && SD.maps.key === key) return SD.maps;
  const nx = FS ? FS.nx : h.nx,
    ny = FS ? FS.ny : h.ny,
    N = nx * ny,
    { bIdx, rIdx } = sdFrames(h),
    proj = S.proj ? PC.mode : null,
    z = S.z,
    z0 = PC.z0,
    z1 = PC.z1,
    rev = SD.revision,
    buf = new Uint32Array(65536),
    st = riStackOk() ? RI.stack : null;
  const read = async t => {
    const a = st ? st.p[w][t] : proj ? await projectSections(h, w, t, proj, z0, z1) : (await readSections(h, [h.sec(w, z, t)]))[0];
    const bg = st?.p2 ? st.p2[w][t] : sdPct(a, 2, buf), o = new Float64Array(N);
    for (let y = 0; y < ny; y++) {
      const src = (h.flipY && !FS ? ny - 1 - y : y) * nx;
      for (let x = 0; x < nx; x++) o[y * nx + x] = a[src + x] - bg;
    }
    return o;
  };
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
  let count = 0;
  for (const t of bIdx) {
    const f = await read(t);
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
    for (let i = 0; i < N; i++) rs[i] += f[i];
    await step();
  }
  const nb = bIdx.length, base = sum;
  let zmap = null, dmap = null;
  // z = (mean response - mean baseline) / baseline SD, per pixel, then smoothed with a Gaussian of radius / 2
  if (rIdx.length) {
    const zr = new Float64Array(N), dr = new Float64Array(N), floor = 0.05 * sdPct(base, 99);
    for (let i = 0; i < N; i++) {
      const sd = Math.sqrt(Math.max(0, sq[i] / Math.max(1, nb - (SD.population ? 0 : 1)))) + 1e-3,
        d = rs[i] / rIdx.length - base[i];
      zr[i] = nb < 2 && !SD.population ? 0 : d / sd;
      dr[i] = base[i] > floor ? 100 * d / base[i] : 0;
    }
    [zmap, dmap] = await Promise.all([zr, dr].map(a => sdCompute('sdGauss', a, nx, ny, rUm / px / 2)));
    if (rev !== SD.revision) throw Error('the image changed');
  }
  SD.maps = { h, key, b: B, ox: OX, oy: OY, nx, ny, px, base, zmap, dmap, bN: bIdx.length, rN: rIdx.length, w };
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
    proj = S.proj ? PC.mode : null,
    z = S.z,
    z0 = PC.z0,
    z1 = PC.z1,
    rev = SD.revision,
    buf = new Uint32Array(65536),
    st = riStackOk() ? RI.stack : null;
  const read = async t => {
    const a = st ? st.p[w][t] : proj ? await projectSections(h, w, t, proj, z0, z1) : (await readSections(h, [h.sec(w, z, t)]))[0],
      bg = st?.p2 ? st.p2[w][t] : sdPct(a, 2, buf),
      o = new Float32Array(N),
      r = new Float32Array(N);
    for (let y = 0; y < ny; y++) {
      const src = (h.flipY && !FS ? ny - 1 - y : y) * nx;
      for (let x = 0; x < nx; x++) r[y * nx + x] = a[src + x] - bg;
    }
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
  let nb = 0, prev = null, last = performance.now();
  for (let t = 0; t < nt; t++) {
    const f = await read(t);
    if (S.h !== h || rev !== SD.revision) throw new Error('the image changed');
    if (t >= b[0] && t <= b[1]) {
      nb++;
      for (let i = 0; i < N; i++) f0[i] += f[i];
    }
    if (prev) for (let i = 0; i < N; i++) {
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
  const az = new Float64Array(N), ad = new Float64Array(N);
  for (let i = 0; i < N; i++) f0[i] /= nb || 1;
  const floor = 0.05 * sdPct(f0, 99);
  for (let i = 0; i < N; i++) {
    // noise SD from differences between successive frames: sqrt(mean(d^2) / 2), over sqrt(3) for a 3-frame mean
    const noise = Math.sqrt(d2[i] / Math.max(1, nt - 1) / 2) / Math.sqrt(3) + 1e-3, rise = pk[i] - f0[i];
    az[i] = rise / noise;
    ad[i] = f0[i] > floor ? 100 * rise / f0[i] : 0;
  }
  if (rev !== SD.revision) throw new Error('the image changed');
  const sg = SD.rUm / px / 2;
  const smooth = await Promise.all([az, ad].map(a => sdCompute('sdGauss', a, nx, ny, sg)));
  if (rev !== SD.revision) throw Error('the image changed');
  SD.act = { h, key, b: B, ox: OX, oy: OY, nx, ny, px, az: smooth[0], adff: smooth[1], base: b.slice() };
  SD.mapCv = null;
  return SD.act;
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

async function sdDetect() {
  const h = S.h;
  if (!h || SD.busy || RI.busy || PC.busy) return;
  if (h.nt < 2) {
    toast('Sensillum detection needs a time-lapse (it uses the baseline and the response to the stimulus).');
    return;
  }
  const revision = SD.revision,
    rUm = SD.rUm,
    thr = SD.thr,
    pxF = sdPx(h),
    w = clamp(RI.ch, 0, h.nw - 1),
    my = RI.token;
  if (!sdPxKnown()) return;
  if (RI.rois.length && !confirm(`Replace the ${RI.rois.length} ROI${RI.rois.length > 1 ? 's' : ''} on this image with the detected spots?`)) return;
  SD.busy = true;
  sdUI();
  showBusy(true);
  try {
    const M = await sdMaps('Detecting spots'),
      base = M.base,
      zmap = M.zmap,
      B = M.b,
      OX = M.ox,
      OY = M.oy,
      px = M.px,
      nx = M.nx,
      ny = M.ny,
      N = nx * ny;
    $('#riStatus').textContent = 'Detecting spots… finding blobs';
    await new Promise(r => setTimeout(r));
    // with a detection area, only pixels inside it count, also for scaling the blob image
    const inA = new Uint8Array(N);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) inA[y * nx + x] = sdInArea(OX + (x + 0.5) * B, OY + (y + 0.5) * B) ? 1 : 0;
    // 1. anatomical: band-passed baseline image (Gaussian of 1 px minus Gaussian of 4 radii), scaled to its 99.5th percentile
    const [g1, g2] = await Promise.all([1, 4 * rUm / px].map(s => sdCompute('sdGauss', base, nx, ny, s))),
      hp = new Float64Array(N);
    for (let i = 0; i < N; i++) hp[i] = g1[i] - g2[i];
    const hpA = SD.area ? hp.filter((v, i) => inA[i]) : hp;
    if (!hpA.length) {
      toast('The detection area holds no pixels of the image.');
      return;
    }
    const p995 = sdPct(hpA, 99.5) + 1e-6;
    for (let i = 0; i < N; i++) hp[i] = inA[i] ? clamp(hp[i] / p995, 0, 1) : 0;
    const fromAct = SD.from === 'act', fromMap = SD.from === 'map' || fromAct;
    if (SD.from === 'map' && !zmap) {
      toast('"Response map only" needs a stimulus signal. Choose one under Stimulus.', 8000);
      return;
    }
    const peakMap = fromAct ? (await sdActMaps('Detecting spots: whole-movie activity')).az : zmap,
      peakThr = fromAct ? SD.actThr : fromMap ? SD.zThr : SD.zThr / 2;
    // 2. blobs of 4 to 10 um radius in that image
    const blobs = fromMap ? [] : await sdCompute('sdBlobLog', hp, nx, ny, 4 / px / SD_ROOT2, 10 / px / SD_ROOT2, 6, thr, 0.3);
    // blob radius = sqrt(2) x its scale, kept within 4 to 10 um
    const cands = blobs.filter(b => inA[b[0] * nx + b[1]]).map(b => ({
      y: b[0],
      x: b[1],
      rUm: clamp(b[2] * SD_ROOT2 * px, 4, 10),
      src: 'anatomical'
    }));
    // 3. functional: peaks of the response map at least one diameter apart; one within a radius of a blob is the same spot
    if (peakMap) {
      const zA = SD.area ? peakMap.map((v, i) => inA[i] ? v : -1e9) : peakMap;
      for (const p of await sdCompute('sdPeaks2', zA, nx, ny, Math.floor(2 * rUm / px), peakThr)) {
        // map-only modes: peaks must reach the responder threshold (z = 4) or the activity threshold
        const [y, x] = p.c;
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
    const p99 = sdPct(SD.area ? base.filter((v, i) => inA[i]) : base, 99), out = [];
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
      k++;
      out.push({
        name: (fromAct ? 'A' : fromMap ? 'R' : 'S') + String(k).padStart(2, '0'),
        c,
        dim: s / n < 0.15 * p99,
        z: peakMap ? zmax : NaN
      });
    }
    if (revision !== SD.revision || S.h !== h || my !== RI.token) return;
    if (!out.length) {
      toast('No spots found' + (SD.area ? ' inside the detection area' : '') + '. Try a lower blob threshold.', 7000);
      return;
    }
    // the detected disks become ordinary ROIs; measure them the way the pipeline does
    RI.picks.clear();
    RI.rois = out.map((o, i) => ({
      name: o.name,
      shape: 'ellipse',
      cx: OX + (o.c.x + 0.5) * B,
      cy: OY + (o.c.y + 0.5) * B,
      rx: o.c.rUm / pxF,
      ry: o.c.rUm / ((h.dy || h.dx) > 0 ? h.dy || h.dx : pxF),
      ang: 0,
      pts: null,
      bg: false,
      slot: i,
      track: null,
      fix: null
    }));
    if (RI.baseAuto) RI.base = riDefaultBase(h);
    let best = -1;
    out.forEach((o, i) => { if (isFinite(o.z) && (best < 0 || o.z > out[best].z)) best = i; });
    RI.sel = best >= 0 ? RI.rois[best] : null;
    if (RI.sel) RI.only = true;
    $('#riOnly').checked = RI.only;
    SD.last = {
      n: out.length,
      fn: out.filter(o => o.c.src !== 'anatomical').length,
      dim: out.filter(o => o.dim).map(o => o.name),
      best: best >= 0 ? out[best] : null,
      rUm,
      thr,
      src: riSrcText(),
      w,
      bN: M.bN,
      rN: M.rN,
      area: !!SD.area,
      fromMap,
      fromAct
    };
    RI.provenance = {
      map_sd: SD.population ? 'population' : 'sample',
      method: SD.from,
      radius_um: rUm,
      pixel_um: h.dx > 0 ? undefined : pxF,
      threshold: thr,
      channel: w + 1,
      source: riSrcText(),
      bin: B,
      signal: riSignal()?.name || null,
      window: RI.window,
      pre: RI.pre,
      post: RI.post,
      area: SD.area,
      count: out.length,
      frames: [M.bN, M.rN]
    };
    SD.lastDetail = out.map(o => ({
      name: o.name,
      x: OX + (o.c.x + 0.5) * B - 0.5,
      y: OY + (o.c.y + 0.5) * B - 0.5,
      radius_um: +o.c.rUm.toFixed(2),
      source: o.c.src,
      dim: o.dim,
      z: o.z
    }));
    if (A.tool !== 'roi') annSetTool('roi');
    riChanged();
    toastOk((fromAct ? `Found ${out.length} active spots from the whole-movie activity map (exploration only)` : fromMap ? `Found ${out.length} responding spots from the response map (exploration only)` : `Found ${out.length} spots`) + `${SD.area ? ' inside the detection area' : ''}` + (fromMap ? '' : ` (${SD.last.fn} respond in the z-map)`) + (SD.last.best ? `; strongest response: ${SD.last.best.name}, plotted alone.` : '.'));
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
  }
}
function sdNote() { // added to the ROI status line and to the processing record
  const L = SD.last; if (!L) return '';
  if (L.fromAct) return `Found from the whole-movie activity map only (exploration, not for responder rates): ${L.n} spots whose peak rise anywhere in the movie reaches z ≥ ${SD.actThr} on ${L.src} (channel ${L.w + 1})${L.area ? ', inside a hand-drawn detection area' : ''}, radius ${L.rUm} µm.`;
  if (L.fromMap) return `Found from the response map only (exploration, not for responder rates): ${L.n} spots with z ≥ ${SD.zThr} on ${L.src} (channel ${L.w + 1})${L.area ? ', inside a hand-drawn detection area' : ''}, radius ${L.rUm} µm.`;
  return `Detected automatically: ${L.n} spots on ${L.src} (channel ${L.w + 1})${L.area ? ', inside a hand-drawn detection area' : ''}, radius ${L.rUm} µm, blob threshold ${L.thr}; ${L.fn} with a response peak (z ≥ ${SD.zThr / 2})` + (L.dim.length ? `; dim (ΔF/F0 unreliable): ${L.dim.join(', ')}` : '') + '.';
}

/* ---------- detection area, drawn by hand on the image ---------- */
function sdAreaStart(e, p) { RI.act = { kind: 'area', pts: [[p.x, p.y]] }; stage.setPointerCapture(e.pointerId); return true; }
function sdAreaMove(p) { const P = RI.act.pts, l = P[P.length - 1]; if (Math.hypot(p.x - l[0], p.y - l[1]) * S.view.scale >= 3) P.push([clamp(p.x, 0, S.h.nx), clamp(p.y, 0, S.h.ny)]); draw(); return true; }
function sdAreaEnd() {
  const P = RI.act.pts; RI.act = null; SD.areaMode = false; let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += P[j][0] * P[i][1] - P[i][0] * P[j][1];
  if (P.length >= 3 && Math.abs(a) / 2 * S.view.scale ** 2 > 400) { SD.area = P.map(q => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]); riAreaChanged(); toastOk('Detection area set. "Detect spots" now looks only inside it.'); }
  else toast('That area was too small. Click "Draw area" and drag around the palp.');
  sdUI(); draw(); return true;
}
function sdPaint(g, k, tx, ty) { // screen only: the heat map under the ROIs, and the outline of the detection area
  if (!S.h) return;
  if (SD.show) { const cv = sdMapCanvas(); if (cv) { g.save(); g.imageSmoothingEnabled = true; g.drawImage(cv, tx + cv.ox * k, ty + cv.oy * k, cv.width * cv.b * k, cv.height * cv.b * k); g.restore(); } }
  const P = RI.act && RI.act.kind === 'area' ? RI.act.pts : SD.area; if (!P || P.length < 2) return;
  g.save(); g.beginPath(); P.forEach((q, i) => i ? g.lineTo(q[0] * k + tx, q[1] * k + ty) : g.moveTo(q[0] * k + tx, q[1] * k + ty)); g.closePath();
  g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke(); g.setLineDash([7, 5]); g.lineWidth = 1.8; g.strokeStyle = '#ffd23f'; g.stroke(); g.setLineDash([]);
  g.font = annFont(12, 1); annOutlined(g, 'detection area', P[0][0] * k + tx + 4, P[0][1] * k + ty - 6, '#ffd23f', 1); g.restore();
}

/* ---------- heat map of the response ---------- */
const SD_CMAP = [[0, 0, 4], [87, 16, 110], [188, 55, 84], [249, 142, 9], [252, 255, 164]]; // inferno, sampled
function sdMapSrc() { // the array shown for the chosen kind, or null when it has not been computed for this image
  const k = SD.kind, M = k[0] === 'a' ? SD.act : SD.maps; if (!M || M.h !== S.h) return null;
  return k === 'z' ? M.zmap : k === 'dff' ? M.dmap : k === 'az' ? M.az : M.adff;
}
function sdMapRange() {
  const src = sdMapSrc(); if (!src) return null; const k = SD.kind; if (k === 'z') return [2, 8, 'z'];
  const M0 = SD.kind[0] === 'a' ? SD.act : SD.maps, mb = M0.b || 1, mnx = M0.nx || S.h.nx, mox = M0.ox || 0, moy = M0.oy || 0, v = src.filter((q, i) => sdInArea(mox + (i % mnx + 0.5) * mb, moy + (Math.floor(i / mnx) + 0.5) * mb)), p = v.length ? sdPct(v, 99.5) : 0;
  return k === 'dff' ? [5, Math.max(20, p), '% ΔF/F'] : k === 'az' ? [SD.actThr * 0.6, Math.max(SD.actThr * 2, p), 'z (peak)'] : [10, Math.max(30, p), '% ΔF/F (peak)'];
}
function sdMapCanvas() {
  const h = S.h, src0 = sdMapSrc(); if (!src0) return null; const key = SD.kind + SD.alpha + (SD.area ? SD.area.length : 0) + (SD.kind[0] === 'a' ? SD.act.key : SD.maps.key);
  if (SD.mapCv && SD.mapCv.key === key) return SD.mapCv.cv;
  const [lo, hi] = sdMapRange(), src = src0, cv = document.createElement('canvas'), M0 = SD.kind[0] === 'a' ? SD.act : SD.maps; cv.width = M0.nx || h.nx; cv.height = M0.ny || h.ny; cv.b = M0.b || 1; cv.ox = M0.ox || 0; cv.oy = M0.oy || 0;
  const g = cv.getContext('2d'), im = g.createImageData(cv.width, cv.height), d = im.data;
  for (let i = 0; i < src.length; i++) {
    const f = (src[i] - lo) / (hi - lo); if (!(f > 0)) continue; const u = Math.min(1, f) * (SD_CMAP.length - 1), j = Math.min(SD_CMAP.length - 2, Math.floor(u)), r = u - j, a = SD_CMAP[j], b = SD_CMAP[j + 1];
    d[4 * i] = a[0] + (b[0] - a[0]) * r; d[4 * i + 1] = a[1] + (b[1] - a[1]) * r; d[4 * i + 2] = a[2] + (b[2] - a[2]) * r; d[4 * i + 3] = 255 * SD.alpha * (0.35 + 0.65 * Math.min(1, f));
  }
  g.putImageData(im, 0, 0); SD.mapCv = { key, cv }; return cv;
}
async function sdShowMap(on) {
  SD.show = on; store.set('sdShow', on); $('#sdMap').checked = on; if (!on || !S.h) { sdUI(); draw(); return; }
  if (S.h.nt < 2) return; const whole = SD.kind[0] === 'a'; if (!whole && (!riSignal() || !sdFrames(S.h).rIdx.length)) { SD.show=false; sdUI(); draw(); toast('No stimulus signal is chosen, so there is no response to map. Choose one under Stimulus, or pick a whole-movie map.', 8000); return; }
  if (!sdPxKnown()) { SD.show = false; sdUI(); draw(); return; }
  try { SD.busy = true; sdUI(); if (whole) await sdActMaps('Whole-movie activity map'); else await sdMaps('Response map'); } catch (e) { if (!/image changed/.test(e.message)) toast('Could not make the response map: ' + e.message, 8000); } finally { SD.busy = false; sdUI(); riUI(); draw(); }
}
function sdUI() {
  const b = $('#sdDetect'); if (!b) return; const h = S.h, multi = !!h && h.nt > 1;
  b.disabled = !h || h.nt < 2 || SD.busy || RI.busy || PC.busy; b.textContent = SD.busy ? 'Working…' : 'Detect spots'; $('#sdFrom').value = SD.from; $('#sdThr').disabled = SD.from !== 'both';
  $('#sdRow').style.display = $('#sdRow4').style.display = $('#sdRow2').style.display = $('#sdRow3').style.display = multi ? '' : 'none';
  $('#sdPxRow').hidden = !multi || h.dx > 0; if (document.activeElement !== $('#sdPx')) $('#sdPx').value = SD.px || '';
  $('#sdArea').textContent = SD.areaMode ? 'Drag on the image…' : SD.area ? 'Redraw area' : 'Draw area'; $('#sdArea').classList.toggle('on', SD.areaMode); $('#sdAreaClr').style.display = SD.area ? '' : 'none';
  $('#sdMap').checked = SD.show; $('#sdKind').value = SD.kind; $('#sdAlpha').value = Math.round(SD.alpha * 100);
  const rg = SD.show && h ? sdMapRange() : null; $('#sdLegend').style.display = rg ? '' : 'none'; if (rg) $('#sdLegend').innerHTML = `<span>${+rg[0].toFixed(1)}</span><i></i><span>${+rg[1].toFixed(rg[2] === 'z' ? 0 : 1)} ${rg[2]}</span>`;
}
(function () {
  if (!$('#sdDetect')) return;
  Object.assign(SD, { from: ['map', 'act'].includes(store.get('sdFrom')) ? store.get('sdFrom') : 'both', act: null, actThr: 8, area: null, areaMode: false, show: store.get('sdShow') === true, kind: ['dff', 'az', 'adff'].includes(store.get('sdKind')) ? store.get('sdKind') : 'z', alpha: clamp(+store.get('sdAlpha', 0.6) || 0.6, 0.1, 1), maps: null, mapCv: null });
  $('#sdDetect').onclick = sdDetect; $('#sdFrom').onchange = e => { SD.from = e.target.value; store.set('sdFrom', SD.from); riSave(); sdUI(); };
  $('#sdR').value = SD.rUm; $('#sdThr').value = SD.thr;
  $('#sdR').onchange = e => { const v = +e.target.value; if (v >= 2 && v <= 30) { SD.rUm = v; store.set('sdR', v); riAnalysisChanged(); } e.target.value = SD.rUm; };
  $('#sdThr').onchange = e => { const v = +e.target.value; if (v > 0 && v < 1) { SD.thr = v; store.set('sdThr', v); riSave(); } e.target.value = SD.thr; };
  $('#sdPx').onchange = e => { const v = +e.target.value; SD.px = v > 0 && v < 1000 ? v : 0; e.target.value = SD.px || ''; riAnalysisChanged(); };
  for (const id of ['#sdR', '#sdThr', '#sdPx']) $(id).addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });
  $('#sdArea').onclick = () => { SD.areaMode = !SD.areaMode; if (SD.areaMode) annSetTool('roi'); sdUI(); };
  $('#sdAreaClr').onclick = () => { SD.area = null; riAreaChanged(); };
  $('#sdMap').onchange = e => sdShowMap(e.target.checked);
  $('#sdKind').onchange = e => { SD.kind = e.target.value; store.set('sdKind', SD.kind); SD.mapCv = null; if (SD.show) sdShowMap(true); else { sdUI(); draw(); } };
  $('#sdAlpha').oninput = e => { SD.alpha = +e.target.value / 100; store.set('sdAlpha', SD.alpha); SD.mapCv = null; draw(); };
  // sdUI() runs from riUI(); this file is placed before zn_roi.js, so RI does not exist yet here
})();
/* ================= end of sensillum auto-detection ================= */
