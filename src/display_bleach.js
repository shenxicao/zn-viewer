/* ================= photobleaching correction (for looks only) ================= */
// Each time point of each channel is rescaled so its brightness above background matches the first time point. Applied on the fly to what is shown and saved; the file on disk is never touched.
const BC = { on: false, m: null, cur: null, busy: false, method: ['ratio', 'exp', 'hist'].includes(store.get('bcMethod')) ? store.get('bcMethod') : 'ratio' };
const BC_K = 513; // quantiles kept per time point for histogram matching
function bcReset() { BC.on = false; BC.m = null; BC.cur = null; bcUI(); }
function bcUI() {
  const el = $('#bcOn'); if (!el) return; const h = S.h, ok = !!h && h.nt > 1;
  el.checked = BC.on || BC.busy; el.disabled = !ok || BC.busy; el.parentNode.style.opacity = ok ? '' : '.45';
  $('#bcMethod').value = BC.method; $('#bcMethod').disabled = !ok || BC.busy; $('#bcMethodRow').style.display = ok ? '' : 'none';
  const info = $('#bcInfo');
  if (BC.busy) return;
  if (!ok) info.textContent = h ? 'Only for images with several time points.' : '';
  else if (BC.on && BC.cur) {
    const tail = ' For appearance only — do not measure intensities with this on.';
    if (BC.method === 'hist') info.textContent = 'Every time point is given the same spread of brightness values as the first one (histogram matching). Amplifies noise the least, but changes relative brightness the most.' + tail;
    else info.textContent = (BC.method === 'exp' ? 'Exponential fit: ' + S.ch.map((c, i) => `${c.label} ${BC.cur.half[i]}`).join(', ') + '. ' : '') + 'Signal in the last time point is brightened ' + S.ch.map((c, i) => `×${BC.cur.f[i][h.nt - 1].toFixed(2)} (${c.label})`).join(', ') + '.' + tail;
  } else info.textContent = '';
}
async function bcMeasure(h) {
  // For every time point of every channel: the background (5th percentile), the signal (mean of the brightest 5% of pixels,
  // above that background) and the spread of values (quantiles). Background fluorescence fades too, so nothing is assumed constant.
  const nw = h.nw, nt = h.nt, n = h.nx * h.ny;
  const zPer = clamp(Math.floor(900 / (nt * nw)), 1, h.nz), zs = [];
  for (let i = 0; i < zPer; i++) zs.push(Math.min(h.nz - 1, Math.floor((i + .5) * h.nz / zPer)));
  const step = Math.max(1, Math.floor(n * zs.length / 120000)), m = Math.ceil(n / step) * zs.length;
  const bg = [], sig = [], q = [];
  for (let w = 0; w < nw; w++) {
    bg.push(new Float64Array(nt));
    sig.push(new Float64Array(nt));
    q.push([]);
  }
  const smp = new Float32Array(m);
  for (let t = 0; t < nt; t++) {
    for (let w = 0; w < nw; w++) {
      const arrs = await readSections(h, zs.map(z => h.sec(w, z, t)));
      let k = 0;
      for (const a of arrs) for (let i = 0; i < n; i += step) smp[k++] = a[i];
      const v = smp.subarray(0, k).sort(), lo = v[Math.floor(k * 0.05)], top = Math.floor(k * 0.95);
      let s = 0;
      for (let i = top; i < k; i++) s += v[i];
      bg[w][t] = lo;
      sig[w][t] = s / (k - top) - lo;
      const qq = new Float32Array(BC_K);
      for (let i = 0; i < BC_K; i++) qq[i] = v[Math.min(k - 1, Math.round(i * (k - 1) / (BC_K - 1)))];
      q[w].push(qq);
    }
    if (S.h !== h) return null;
    $('#bcInfo').textContent = `Measuring brightness… ${Math.round(100 * (t + 1) / nt)}%`;
  }
  return { bg, sig, q };
}
function bcFitExp(y) {
  // least-squares fit of a·exp(−b·t) + c; returns the fitted curve and b (per frame)
  // y(t) = a exp(-b t) + c: for a given b, a and c follow from linear regression, so only b is searched
  const n = y.length, my = y.reduce((s, v) => s + v, 0) / n;
  const tryB = b => {
    let mu = 0;
    const u = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      u[i] = Math.exp(-b * i);
      mu += u[i];
    }
    mu /= n;
    let suy = 0, suu = 0;
    for (let i = 0; i < n; i++) {
      suy += (u[i] - mu) * (y[i] - my);
      suu += (u[i] - mu) ** 2;
    }
    const a = suu > 0 ? suy / suu : 0, c = my - a * mu;
    let sse = 0;
    for (let i = 0; i < n; i++) sse += (a * u[i] + c - y[i]) ** 2;
    return { a, b, c, sse };
  };
  let best = null;
  for (let e = -4; e <= 0.5; e += 0.05) {
    const r = tryB(10 ** e / Math.max(1, n / 100));
    if (!best || r.sse < best.sse) best = r;
  }
  // then closer and closer around the best b
  let stepF = 1.12;
  for (let it = 0; it < 40; it++) {
    const lo = tryB(best.b / stepF), hi = tryB(best.b * stepF);
    if (lo.sse < best.sse) best = lo;else if (hi.sse < best.sse) best = hi;
    else stepF = 1 + (stepF - 1) / 2;
  }
  return {
    curve: Float64Array.from(y, (_, i) => best.a * Math.exp(-best.b * i) + best.c),
    a: best.a,
    b: best.b,
    c: best.c
  };
}
function bcDerive(h) {
  // turn the measurements into the correction for the chosen method
  const M = BC.m;
  if (!M) return null;
  if (BC.method === 'hist') return { hist: true };
  const smooth = a => {
    // median of 5, then mean of 5, so one odd frame does not make the movie flicker (short series are left as measured)
    if (a.length < 20) return Float64Array.from(a);
    const med = Float64Array.from(a, (_, i) => {
      const w = Array.from(a.slice(Math.max(0, i - 2), i + 3)).sort((x, y) => x - y);
      return w[Math.floor(w.length / 2)];
    });
    return Float64Array.from(med, (_, i) => {
      const w = med.slice(Math.max(0, i - 2), i + 3);
      return w.reduce((x, y) => x + y, 0) / w.length;
    });
  };
  const half = [];
  const curve = (a, w, isSig) => {
    if (BC.method !== 'exp') return smooth(a);
    const r = bcFitExp(a);
    if (isSig) {
      const end = r.curve[a.length - 1] / r.curve[0];
      half[w] = r.curve[0] > 0 && end < 0.98 ? 'falls to ' + Math.round(100 * Math.max(end, 0)) + '% by the end' : 'no clear decay';
    }
    return r.curve;
  };
  const bgt = M.bg.map((a, w) => curve(a, w, false));
  // gain(t) = signal(0) / signal(t), kept between 0.2 and 10
  const f = M.sig.map((a, w) => {
    const sm = curve(a, w, true), floor = sm[0] * 0.1;
    return Array.from(sm, v => sm[0] > 0 ? clamp(sm[0] / Math.max(v, floor), 0.2, 10) : 1);
  });
  return { f, bgt, bg0: bgt.map(b => b[0]), half };
}
function bcMapQ(v, qt, q0) {
  // where does v sit among this time point's values? return the value sitting there in the first time point
  // The darkest and brightest 1% of pixels are too few to match one-to-one: a bright speck in the first time point would
  // stretch the brightest pixels of every later one and saturate them. Beyond those limits the neighboring gain is continued.
  const K = BC_K,
    iL = Math.round((K - 1) * 0.01),
    iH = Math.round((K - 1) * 0.99),
    jL = Math.round((K - 1) * 0.05),
    jH = Math.round((K - 1) * 0.95);
  if (v >= qt[iH]) {
    const d = qt[iH] - qt[jH], g = d > 0 ? clamp((q0[iH] - q0[jH]) / d, 0.2, 10) : 1;
    return q0[iH] + (v - qt[iH]) * g;
  }
  if (v <= qt[iL]) {
    const d = qt[jL] - qt[iL], g = d > 0 ? clamp((q0[jL] - q0[iL]) / d, 0.2, 10) : 1;
    return q0[iL] + (v - qt[iL]) * g;
  }
  let lo = 0, hi = K - 1;
  while (hi - lo > 1) {
    const mid = lo + hi >> 1;
    if (qt[mid] <= v) lo = mid;
    else hi = mid;
  }
  let a = lo, b = hi;
  while (a > 0 && qt[a - 1] === qt[lo]) a--;
  while (b < K - 1 && qt[b + 1] === qt[hi]) b++; // flat stretches (many equal values) map to their middle
  const pos = qt[hi] > qt[lo] ? lo + (v - qt[lo]) / (qt[hi] - qt[lo]) : (a + b) / 2,
    i = Math.floor(pos),
    fr = pos - i;
  return i >= K - 1 ? q0[K - 1] : q0[i] * (1 - fr) + q0[i + 1] * fr;
}
function bcApply(h, a, w, t) {
  // -> a new array; never changes the cached raw plane
  const C = BC.cur;
  if (!BC.on || !C || !BC.m || !a || w >= BC.m.q.length) return a;
  const out = new h.px.arr(a.length), nm = h.px.name;
  const lo = nm === 'int16' ? -32768 : 0, hi = nm === 'uint8' ? 255 : nm === 'int16' ? 32767 : 65535;
  // histogram matching: every value becomes the value at the same quantile of the first time point
  if (C.hist) {
    if (t === 0) return a;
    const qt = BC.m.q[w][t], q0 = BC.m.q[w][0];
    if (nm === 'float32') {
      for (let i = 0; i < a.length; i++) out[i] = bcMapQ(a[i], qt, q0);
      return out;
    }
    const size = hi - lo + 1, lut = new h.px.arr(size);
    for (let v = 0; v < size; v++) lut[v] = clamp(Math.round(bcMapQ(v + lo, qt, q0)), lo, hi);
    for (let i = 0; i < a.length; i++) out[i] = lut[a[i] - lo];
    return out;
  }
  // shown value = (value - background(t)) x gain(t) + background(0). For the look only: never used for measurements.
  const f = C.f[w][t], bg = C.bgt[w][t], b0 = C.bg0[w];
  if (!(f > 0) || Math.abs(f - 1) < 1e-4 && Math.abs(bg - b0) < 0.5) return a;
  if (nm === 'float32') {
    for (let i = 0; i < a.length; i++) out[i] = (a[i] - bg) * f + b0;
    return out;
  }
  for (let i = 0; i < a.length; i++) {
    const v = Math.round((a[i] - bg) * f + b0);
    out[i] = v < lo ? lo : v > hi ? hi : v;
  }
  return out;
}
async function bcToggle(on) {
  const h = S.h; if (!h || h.nt < 2 || BC.busy) { bcUI(); return; }
  if (on && !BC.m) {
    BC.busy = true; bcUI(); showBusy(true);
    try { const r = await bcMeasure(h); if (!r) return; BC.m = r; }
    catch (e) { console.error(e); toast('Could not measure the image for bleach correction: ' + e.message); BC.busy = false; showBusy(false); bcUI(); return; }
    finally { BC.busy = false; showBusy(false); }
  }
  if (S.h !== h) return;
  BC.on = on; BC.cur = on ? bcDerive(h) : null; bcUI(); refresh();
}
function bcSetMethod(m) { BC.method = m; store.set('bcMethod', m); if (BC.on && S.h) { BC.cur = bcDerive(S.h); bcUI(); refresh(); } else bcUI(); }
const bcMethodName = () => ({ ratio: 'ratio per time point', exp: 'exponential fit', hist: 'histogram matching' })[BC.method];

