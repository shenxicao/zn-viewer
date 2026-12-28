// Numerical routines shared by the offline app and the Node test suite.
function znEventStats(trace, event, times, config = {}) {
  const T = i => times ? times[i] : i, base = event.base.map(i => trace[i]), resp = event.response;
  const blank = reason => ({
    f0: NaN,
    peak: NaN,
    trough: NaN,
    mean: NaN,
    auc: NaN,
    delay: NaN,
    tPeak: NaN,
    responds: '',
    reason
  });
  // mark: which direction counts as a response (off and up look for a rise); shift: delay added to the onset before timing
  const mark = config.mark || 'off',
    up = mark !== 'down',
    down = mark === 'down' || mark === 'both',
    shift = config.shift || 0;
  if (!base.length || !base.every(Number.isFinite)) return blank('Missing baseline');
  // F0 = mean of the baseline frames before this stimulus
  const f0 = base.reduce((s, x) => s + x, 0) / base.length;
  if (!(f0 > 0)) return blank('Nonpositive baseline');
  if (!resp.length || !resp.every(i => Number.isFinite(trace[i]))) return blank('Missing response');
  // dF/F0 (%) = 100 (F - F0) / F0
  const pct = v => 100 * (v - f0) / f0;
  // sample SD of dF/F0 in the baseline (its mean is 0 by construction): sqrt(sum(v^2) / (n - 1))
  const sd = base.length < 3 ? NaN : Math.sqrt(base.reduce((s, v) => s + pct(v) ** 2, 0) / (base.length - 1));
  // a response must exceed sigma x SD (3 unless changed) and the smallest change the user set
  const limit = Math.max(config.floor ?? 0, (config.sigma ?? 3) * sd);
  const duration = config.seconds || 0, count = config.frames ?? 2;
  const invalid = base.length < 3 ? 'Short baseline' : !config.legacy && !(sd > 1e-12) ? 'Zero baseline SD' : duration && !times ? 'No timestamps' : '';
  let peak = -Infinity,
    trough = Infinity,
    sum = 0,
    side = 0,
    tPeak = NaN,
    auc = 0,
    delay = NaN,
    last,
    prev,
    start = null;
  for (const i of resp) {
    const v = pct(trace[i]), t = T(i) - T(event.a) - shift;
    if (!Number.isFinite(t) || prev != null && T(i) <= T(prev)) return blank('Invalid time axis');
    // peak and time to peak, counted from the onset
    if (v > peak) {
      peak = v;
      tPeak = t;
    }
    if (v < trough) trough = v;
    sum += v;
    // area under the curve by the trapezoid rule: (y1 + y2) / 2 x (t2 - t1), with the real times
    if (prev != null) auc += (v + last) * (T(i) - T(prev)) / 2;
    // latency: the first run of consecutive frames beyond the limit on the same side that lasts long enough; its first frame counts
    const now = up && v > limit ? 1 : down && v < -limit ? -1 : 0;
    if (!invalid && !Number.isFinite(delay) && now) {
      if (start === null || i !== prev + 1 || now !== side) start = i;
      side = now;
      if (duration ? T(i) - T(start) >= duration : i - start + 1 >= count) delay = T(start) - T(event.a) - shift;
    } else start = null;
    prev = i;
    last = v;
  }
  return {
    f0,
    peak,
    trough,
    mean: sum / resp.length,
    responds: mark === 'off' || invalid ? '' : Number.isFinite(delay) ? side < 0 ? 'decrease' : 'increase' : 'no',
    auc: resp.length > 1 ? auc : NaN,
    delay,
    tPeak,
    sd,
    limit,
    reason: invalid || (!Number.isFinite(delay) ? 'No sustained crossing' : '')
  };
}
function znLocalF0(trace, events) {
  // F0 for every frame, taken from the rest before each event. A new F0 starts with its own baseline window, but never
  // inside the previous event's response window, so a curve and the response table agree. Events with no rest keep the last F0.
  const f0 = new Float64Array(trace.length).fill(NaN), windows = [];
  let prevEnd = -1;
  events.forEach((e, k) => {
    if (e.base.length) {
      const v = e.base.map(i => trace[i]),
        m = v.every(Number.isFinite) ? v.reduce((s, x) => s + x, 0) / v.length : NaN;
      const from = windows.length ? Math.max(e.base[0], prevEnd + 1) : 0;
      f0.fill(m > 0 ? m : NaN, from);
      windows.push({ event: k, from, first: e.base[0], last: e.base.at(-1) });
    }
    prevEnd = e.response.length ? e.response.at(-1) : e.b;
  });
  return { f0, windows };
}
// Divide by a reference channel of the same ROI, scaled to its own mean so the units stay those of the signal.
// (F/R)/(F0/R0) - 1 is then the usual dR/R0. Frames where the reference is not above zero are left blank.
function znReference(values, ref) {
  // F' = F x mean(R) / R: whatever scales both channels alike (movement, focus, lamp) cancels.
  // Scaling by mean(R) keeps the units of F, so dF'/F0' is the usual dR/R0 of the ratio F/R.
  let s = 0, n = 0;
  for (const r of ref) if (r > 0 && Number.isFinite(r)) {
    s += r;
    n++;
  }
  const m = s / n;
  return Float64Array.from(values, (v, i) => ref[i] > 0 ? v * m / ref[i] : NaN);
}
function znRestIndices(active, times, post) {
  // frames at rest: no stimulus on, and more than `post` after the last one ended
  const indices = [];
  let until = -Infinity;
  for (let i = 0; i < active.length; i++) {
    const t = times ? times[i] : i;
    if (active[i] !== 0) until = t + post;
    else if (t > until) indices.push(i);
  }
  return indices;
}
function znCorrect(values, times, baseline, mode, rest = []) {
  const n = values.length, X = i => times ? times[i] - times[0] : i;
  const skip = reason => ({ values, trend: null, status: reason });
  if (mode === 'off') return skip('Off');
  if (!baseline || n < 3) return skip('Skipped: insufficient baseline');
  // which frames the trend is fitted to: rest frames, the baseline, or (legacy) everything up to its end
  const [a, b] = baseline, ids = [];
  if (mode === 'rest' || mode === 'exp') {
    for (const i of rest) if (Number.isFinite(values[i])) ids.push(i);
  } else for (let i = mode === 'legacy' ? 0 : a; i <= b; i++) if (Number.isFinite(values[i])) ids.push(i);
  if (ids.length < 3) return skip('Skipped: fewer than 3 fit samples');
  const trend = new Float64Array(n);
  const mean = ids.reduce((s, i) => s + values[i], 0) / ids.length;
  let details = mode + ' n=' + ids.length;
  if (mode === 'rest') {
    // 'rest': the median of every resting interval, joined by straight lines
    const anchors = [];
    for (let l = 0; l < ids.length;) {
      let r = l + 1;
      while (r < ids.length && ids[r] === ids[r - 1] + 1) r++;
      if (r - l >= 3) {
        const y = ids.slice(l, r).map(i => values[i]).sort((u, v) => u - v);
        anchors.push([(X(ids[l]) + X(ids[r - 1])) / 2, (y[y.length - 1 >> 1] + y[y.length >> 1]) / 2]);
      }
      l = r;
    }
    if (anchors.length < 2) return skip('Skipped: need 2 resting intervals with at least 3 frames each');
    details += ' anchors=' + JSON.stringify(anchors);
    let k = 0;
    for (let i = 0; i < n; i++) {
      while (k + 1 < anchors.length && X(i) > anchors[k + 1][0]) k++;
      const [x, y] = anchors[k], next = anchors[k + 1];
      trend[i] = !next || X(i) <= x ? y : y + (next[1] - y) * (X(i) - x) / (next[0] - x);
    }
  } else if (mode === 'exp') {
    // 'exp': F(t) = offset + amp x exp(-t / tau). For each tau (97 values, 0.01 to 100 x the fitted span) the best offset
    // and amp follow from linear least squares; the tau with the smallest sum of squared errors is kept.
    const span = X(ids.at(-1)) - X(ids[0]);
    if (ids.length < 6 || !(span > 0) || span < X(n - 1) * 0.5) return skip('Skipped: need 6 resting samples spanning half the recording');
    let best = Infinity, fit;
    for (let j = 0; j <= 96; j++) {
      const tau = span * Math.pow(10, -2 + 4 * j / 96);
      let sx = 0, sxx = 0, sxy = 0;
      for (const i of ids) {
        const x = Math.exp(-X(i) / tau);
        sx += x;
        sxx += x * x;
        sxy += x * values[i];
      }
      const den = sxx - sx * sx / ids.length;
      if (den <= 1e-12) continue;
      // slope and intercept of the regression of F on x = exp(-t / tau), neither below 0
      let amp = Math.max(0, (sxy - mean * sx) / den), offset = mean - amp * sx / ids.length;
      if (offset < 0) {
        offset = 0;
        amp = Math.max(0, sxy / sxx);
      }
      let err = 0;
      for (const i of ids) err += (offset + amp * Math.exp(-X(i) / tau) - values[i]) ** 2;
      if (err < best) {
        best = err;
        fit = { amp, offset, tau };
      }
    }
    if (!fit) return skip('Skipped: ill-conditioned decay');
    for (let i = 0; i < n; i++) trend[i] = fit.offset + fit.amp * Math.exp(-X(i) / fit.tau);
    details += ' ' + JSON.stringify(fit);
  } else {
    // 'linear': ordinary least squares, slope = sum((t - mean t)(F - mean F)) / sum((t - mean t)^2)
    const center = ids.reduce((s, i) => s + X(i), 0) / ids.length;
    let den = 0, num = 0;
    for (const i of ids) {
      den += (X(i) - center) ** 2;
      num += (X(i) - center) * (values[i] - mean);
    }
    if (!(den > 1e-12)) return skip('Skipped: singular fit');
    const slope = num / den;
    for (let i = 0; i < n; i++) trend[i] = mean + slope * (X(i) - center);
    details += ' slope=' + slope + ' intercept=' + (mean - slope * center);
    if (a > 0 || b < n - 1) details += ' (extrapolated)';
  }
  // corrected F = F / (trend / mean trend in the baseline): the baseline keeps its level, the slope is taken out.
  // A trend that falls to 5 % of its baseline level or less would blow up noise, so such a fit is refused.
  let scale = 0;
  for (let i = a; i <= b; i++) scale += trend[i];
  scale /= b - a + 1;
  if (!(scale > 0) || !Number.isFinite(scale)) return skip('Skipped: invalid fit scale');
  const unsafe = trend.some(v => !Number.isFinite(v) || v / scale <= 0.05);
  if (unsafe && mode !== 'legacy') return skip('Skipped: unsafe extrapolation');
  const corrected = Float64Array.from(values, (v, i) => trend[i] / scale > 0.05 ? v / (trend[i] / scale) : NaN);
  return { values: corrected, trend, status: details + (unsafe ? ' (legacy invalid samples left blank)' : '') };
}
// ----- windows without a stimulus, to see how often the response rule is met by chance or by spontaneous activity -----
function znControlWindows(active, times, events, { post = 0, delay = 0, clear } = {}) {
  // active: 0 at rest, anything else is a stimulus or unknown. Every window is laid out like a real one: the same baseline before
  // the pretended onset, the same length of the stimulus and the same time after it, all of it at rest and with no frame used twice.
  const n = active.length, T = i => times ? times[i] : i, span = e => T(e.response.at(-1)) - T(e.a);
  const real = events.filter(e => e.base.length > 2 && e.response.length).sort((p, q) => span(p) - span(q)), none = { windows: [], shape: null, clear: 0 };
  if (!real.length) return none;
  const e = real[real.length - 1 >> 1], pre = T(e.a) - T(e.base[0]), on = T(e.b) - T(e.a), after = Math.max(0, T(e.response.at(-1)) - T(e.b)); // the event of median length is the pattern
  const wait = clear ?? Math.max(2 * (post + delay), pre), eps = 1e-6 * Math.max(1, Math.abs(T(n - 1) - T(0))), shape = { pre, on, after, seconds: !!times, length: pre + on + after, frames: e.base.length + e.b - e.a + 1 }, windows = [];
  let until = -Infinity, from = -1; // from: first frame that is free, at rest and past the wait after the last stimulus
  for (let i = 0; i < n; i++) {
    if (active[i] !== 0) { until = T(i) + wait; from = -1; continue; }
    if (from < 0) { if (T(i) <= until) continue; from = i; }
    if (T(i) - T(from) < pre - eps) continue; // the baseline is not long enough yet
    const a = i, base = [], response = []; let b = a, k = a;
    for (let j = a - 1; j >= from && T(a) - T(j) <= pre + eps; j--) base.push(j);
    base.reverse(); if (base.length < 3 || base.length < e.base.length - 1) continue;
    while (b + 1 < n && active[b + 1] === 0 && T(b + 1) - T(a) <= on + eps) b++;
    for (k = b; k + 1 < n && active[k + 1] === 0 && T(k + 1) - T(b) <= after + eps;) k++;
    if (T(k) - T(b) < after - 1.01 * (T(a) - T(a - 1))) continue; // cut short by the next stimulus or the end
    for (let j = a; j <= k; j++) if (T(j) - T(a) >= delay - eps) response.push(j);
    if (response.length < e.response.length - 1) continue;
    windows.push({ a, b, base, response }); from = -1; i = k;
  }
  return { windows, shape, clear: wait };
}
function znSlowTrend(values, times, rest) {
  // the slow course of the brightness at rest: exponential decay or a straight line, whichever leaves the smaller error. Fitted to all
  // resting frames together, so a window is never judged by what happened in it alone.
  const n = values.length, X = i => times ? times[i] - times[0] : i, err = f => rest.reduce((s, i) => s + (values[i] - f[i]) ** 2, 0);
  if (rest.length < 6) return null;
  const mx = rest.reduce((s, i) => s + X(i), 0) / rest.length, my = rest.reduce((s, i) => s + values[i], 0) / rest.length;
  let den = 0, num = 0; for (const i of rest) { den += (X(i) - mx) ** 2; num += (X(i) - mx) * (values[i] - my); } if (!(den > 0)) return null;
  const line = Float64Array.from({ length: n }, (_, i) => my + num / den * (X(i) - mx)), exp = znCorrect(values, times, [0, n - 1], 'exp', rest).trend;
  return exp && err(exp) < err(line) ? exp : line;
}
function znShareLimit(share, n) {
  // 95 % upper limit of a share seen in n windows (Clopper and Pearson). The regions of one window can rise together, so windows are counted, not
  // regions x windows. With 0 of n it is 1 - 0.05^(1/n).
  const x = share * n, N = 2000, f = p => p <= 0 ? +(x === 0) : p >= 1 ? +(n - x === 1) : Math.exp(x * Math.log(p) + (n - x - 1) * Math.log(1 - p)), at = x / n;
  if (!(n > 0) || !(share >= 0)) return NaN; if (n - x < 1) return 1;
  const top = at > 0 ? x * Math.log(at) + (n - x) * Math.log(1 - at) : 0, g = p => f(p) * Math.exp(-top), sum = [0]; // scaled by its height, so that many windows do not end in 0
  for (let i = 1; i <= N; i++) sum.push(sum[i - 1] + (g((i - 1) / N) + 4 * g((i - 0.5) / N) + g(i / N)) / 6);
  const want = 0.95 * sum[N], k = sum.findIndex(v => v >= want); return (k - 1 + (want - sum[k - 1]) / (sum[k] - sum[k - 1])) / N;
}
function znControlCheck(traces, times, events, active, rule, { post = 0, delay = 0, clear, need = 5 } = {}) {
  // traces: the curves the response rule is applied to, one per region. Returns the share of windows that pass, with and without a stimulus.
  const c = znControlWindows(active, times, events, { post, delay, clear }), rest = znRestIndices(active, times, c.clear), n = active.length; // rest: past the wait, so that a response dying away is not taken for drift
  // Steady brightening or bleaching: the change of the slow course from the baseline to the end of a window, in units of the noise. Beyond 1 baseline SD it could
  // decide the outcome by itself, so such windows are left out.
  const med = v => { const s = v.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? (s[s.length - 1 >> 1] + s[s.length >> 1]) / 2 : NaN; };
  const rel = traces.map(t => { const m = med(rest.map(i => t[i])); return m > 0 ? Float64Array.from(t, v => v / m) : null; }).filter(Boolean), mean = Float64Array.from({ length: n }, (_, i) => med(rel.map(t => t[i])));
  const trend = rel.length ? znSlowTrend(mean, times, rest.filter(i => Number.isFinite(mean[i]))) : null, avg = (a, ids) => ids.reduce((s, i) => s + a[i], 0) / ids.length;
  const noise = w => med(rel.map(t => { const m = avg(t, w.base); return Math.sqrt(w.base.reduce((s, i) => s + (t[i] - m) ** 2, 0) / (w.base.length - 1)); }));
  const drifts = w => !!trend && w.base.length > 2 && w.response.length > 0 && Math.max(...[w.response[0], w.response.at(-1)].map(i => Math.abs(trend[i] - avg(trend, w.base)))) > noise(w);
  const test = (w, t) => { const r = znEventStats(t, w, times, rule).responds; return r === '' ? null : r !== 'no'; };
  const tally = list => { const each = list.map(w => { const r = traces.map(t => test(w, t)).filter(v => v !== null); return { a: w.a, b: w.b, tests: r.length, pass: r.filter(Boolean).length }; }), tests = each.reduce((s, x) => s + x.tests, 0), pass = each.reduce((s, x) => s + x.pass, 0); return { each, tests, pass, share: tests ? pass / tests : NaN }; };
  const steady = c.windows.filter(w => !drifts(w)), real = tally(events), control = tally(steady), windows = control.each.filter(x => x.tests).length;
  // one: a single window with a quarter of all passes or more, in which half of the regions or more pass, three times the share of the other windows. A change of
  // the whole picture does that. It is named, and stays in the count.
  const one = control.each.find(x => x.tests >= 5 && 2 * x.pass >= x.tests && 4 * x.pass >= control.pass && x.pass / x.tests >= 3 * (control.pass - x.pass) / Math.max(1, control.tests - x.tests)) || null;
  return { real, control, one, windows, need, enough: windows >= need, limit: znShareLimit(control.share, windows), drifting: c.windows.length - steady.length, realDrifting: events.filter(drifts).length, shape: c.shape, clear: c.clear };
}
if(typeof module!=='undefined')module.exports={znShareLimit,znControlWindows,znControlCheck,znSlowTrend,znReference,znCorrect,znLocalF0,znEventStats,znRestIndices};
