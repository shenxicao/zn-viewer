// addons/frap-recovery.js, version 1.0.0, copied without changes by tools/build_frap.py.
window.frap = (() => {
/* ZN-ADDON
{
  "id": "frap-recovery",
  "name": "FRAP recovery",
  "version": "1.0.0",
  "api": 1,
  "purpose": "Fits the recovery of fluorescence after photobleaching in each bleached region: half-time, mobile fraction and rate, corrected for background and for bleaching during imaging.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": [
    "frap",
    "fluorescence",
    "recovery",
    "after",
    "photobleaching",
    "bleach",
    "half-time",
    "halftime",
    "mobile",
    "immobile",
    "fraction",
    "diffusion",
    "turnover",
    "dynamics",
    "exponential",
    "fit",
    "curve",
    "rate"
  ],
  "references": [
    "Axelrod D, Koppel DE, Schlessinger J, Elson E, Webb WW (1976) Biophys J 16:1055-1069. doi:10.1016/S0006-3495(76)85755-4",
    "Phair RD, Gorski SA, Misteli T (2004) Methods Enzymol 375:393-414 (double normalization). doi:10.1016/S0076-6879(03)75025-3"
  ],
  "method": [
    "Double normalization: (spot / spot before bleaching) x (reference before / reference), after background subtraction.",
    "Least-squares fit of F(t) = a + b (1 - exp(-k t)) from the first image after bleaching.",
    "Half-time = ln 2 / k. Mobile fraction = b / (1 - a)."
  ],
  "tested": "Normalized curves, fitted values and R2 against NumPy and SciPy curve_fit, and known values on computed curves with noise",
  "checked": "independent",
  "needs": {
    "pixels": "none",
    "traces": true,
    "channels": 1,
    "regions": 1
  },
  "inputs": [
    {"key": "ch", "label": "Channel", "type": "channel", "default": 0},
    {"key": "when", "label": "First image after bleaching", "type": "choice", "options": ["Found by the largest drop", "Typed frame"], "default": "Found by the largest drop"},
    {"key": "frame", "label": "Frame number", "type": "number", "default": 10, "min": 2, "step": 1, "help": "Counted from 1", "when": {"key": "when", "is": "Typed frame"}},
    {"key": "pre", "label": "Images before bleaching to average (0 = all)", "type": "number", "default": 0, "min": 0, "step": 1, "help": "Leave out the first images if the brightness was not yet stable"},
    {"key": "last", "label": "Last image to fit (0 = all)", "type": "number", "default": 0, "min": 0, "step": 1, "help": "Counted from 1"},
    {"key": "ref", "label": "Correct bleaching during imaging", "type": "choice", "options": ["With regions named ref...", "No"], "default": "With regions named ref...", "help": "Draw a region over the whole cell, or over an unbleached cell, and give it a name that begins with ref."}
  ]
}
*/
const avg = l => l.reduce((a, b) => a + b, 0) / l.length;
// y = a + b (1 - exp(-k t)) by least squares: for each k the best a and b follow directly, so only k is searched.
function fit(t, y) {
  const n = t.length,
    my = avg(y),
    at = k => {
      // regression of y on e = 1 - exp(-k t): slope b, intercept a, sum of squared errors s
      const e = t.map(x => 1 - Math.exp(-k * x)), m = avg(e);
      let u = 0, v = 0;
      for (let i = 0; i < n; i++) {
        u += (e[i] - m) ** 2;
        v += (e[i] - m) * (y[i] - my);
      }
      const b = u > 0 ? v / u : 0, a = my - b * m;
      let s = 0;
      for (let i = 0; i < n; i++) s += (y[i] - a - b * e[i]) ** 2;
      return { k, a, b, s };
    };
  // 401 values of k, evenly spaced on a log scale
  const span = t[n - 1] - t[0],
    step = span / (n - 1),
    lo = Math.log(0.05 / span),
    hi = Math.log(20 / step),
    N = 400,
    g = i => lo + (hi - lo) * i / N;
  let j = 0, best = Infinity;
  for (let i = 0; i <= N; i++) {
    const s = at(Math.exp(g(i))).s;
    if (s < best) {
      best = s;
      j = i;
    }
  }
  // golden-section search between the neighbors of the best one
  let p = g(Math.max(0, j - 1)), q = g(Math.min(N, j + 1));
  const r = (Math.sqrt(5) - 1) / 2;
  for (let i = 0; i < 80; i++) {
    const c = q - r * (q - p), d = p + r * (q - p);
    if (at(Math.exp(c)).s < at(Math.exp(d)).s) q = d;
    else p = c;
  }
  const f = at(Math.exp((p + q) / 2)), all = y.reduce((s, v) => s + (v - my) ** 2, 0);
  return { ...f, r2: all > 0 ? 1 - f.s / all : NaN, edge: j === 0 || j === N };
}
function run(input) {
  const q = input.params,
    T = input.traces,
    curves = T.curves.filter(c => c.channel === q.ch),
    isRef = c => !c.background && /^ref/i.test(c.region.trim()),
    bkg = curves.filter(c => c.background),
    refs = curves.filter(isRef),
    spots = curves.filter(c => !c.background && !isRef(c)),
    N = T.time.length,
    unit = T.timeUnit === 's' ? 's' : 'frames';
  if (!spots.length) throw Error('Draw a region on the bleached spot. Regions ticked bkg and regions named ref... do not count as spots.');
  const useRef = q.ref !== 'No';
  if (useRef && !refs.length) throw Error('There is no region whose name begins with ref. Draw one over the whole cell or an unbleached cell and name it ref, or choose No.');
  const at = (l, i) => avg(l.map(c => c.raw[i])),
    back = Array.from({ length: N }, (_, i) => bkg.length ? at(bkg, i) : 0),
    S = spots.map(c => Array.from(c.raw, (v, i) => v - back[i])),
    R = Array.from({ length: N }, (_, i) => useRef ? at(refs, i) - back[i] : 1);
  const end = q.last > 0 ? Math.min(N, Math.round(q.last)) : N,
    used = [],
    rows = [],
    table = [],
    plots = [],
    warn = [];
  let b0 = Math.round(q.frame) - 1;
  if (q.when !== 'Typed frame') {
    let worst = 0;
    b0 = -1;
    for (let i = 1; i < N; i++) {
      // the bleach is the largest drop from one image to the next, relative to the brightest value
      const d = avg(S.map(s => (s[i] - s[i - 1]) / Math.max(...s.filter(Number.isFinite))));
      if (d < worst) {
        worst = d;
        b0 = i;
      }
    }
    if (b0 < 1 || worst > -0.1) throw Error('No clear drop was found. Type the number of the first image after bleaching.');
  }
  if (b0 < 1 || b0 >= N) throw Error('The first image after bleaching must be between 2 and ' + N + '.');
  used.push({ name: 'First image after bleaching', value: b0 + 1 });
  const p0 = q.pre > 0 ? Math.max(0, b0 - Math.round(q.pre)) : 0,
    before = Array.from({ length: b0 - p0 }, (_, i) => p0 + i),
    preR = avg(before.map(i => R[i]).filter(Number.isFinite));
  spots.forEach((c, k) => {
    const preS = avg(before.map(i => S[k][i]).filter(Number.isFinite)),
      // double normalization: (spot(t) / spot before) x (reference before / reference(t))
      y = S[k].map((v, i) => v / preS * preR / R[i]),
      ids = [];
    for (let i = b0; i < end; i++) if (Number.isFinite(y[i])) ids.push(i);
    if (!(preS > 0)) throw Error(c.region + ' is not brighter than the background before bleaching.');
    if (ids.length < 5) throw Error('At least 5 images after bleaching are needed.');
    const t = ids.map(i => T.time[i] - T.time[b0]),
      f = fit(t, ids.map(i => y[i])),
      good = !f.edge && f.b > 0 && f.a < 1,
      // half-time: exp(-k t) = 1/2, so t = ln 2 / k
      half = good ? Math.LN2 / f.k : NaN,
      // mobile fraction = (plateau - start) / (1 - start) = b / (1 - a)
      mobile = good ? f.b / (1 - f.a) : NaN,
      model = i => f.a + f.b * (1 - Math.exp(-f.k * (T.time[i] - T.time[b0]))),
      span = t[t.length - 1];
    if (!good) warn.push(c.region + ': this is not a recovery curve that levels off, so no half-time or mobile fraction is given.');else if (span < 3 * half) warn.push(c.region + ': the recording ends before 3 half-times, so the plateau and the mobile fraction are uncertain.');
    else if (f.r2 < 0.8) warn.push(c.region + ': the curve fits poorly (R2 ' + f.r2.toFixed(2) + ').');
    rows.push([c.region, half, unit, mobile, 1 - mobile, f.k, f.a, f.a + f.b, y[b0], f.r2, ids.length]);
    y.forEach((v, i) => table.push([c.region, i + 1, T.time[i] - T.time[b0], S[k][i], R[i], v, i >= b0 && i < end ? model(i) : NaN]));
    if (k < 20) plots.push({
      title: c.region,
      xLabel: 'Time after bleaching (' + unit + ')',
      yLabel: 'Fluorescence (before bleaching = 1)',
      kind: 'line',
      series: [{ name: 'measured', x: T.time.map(v => v - T.time[b0]), y }, { name: 'fit', x: ids.map(i => T.time[i] - T.time[b0]), y: ids.map(model) }]
    });
  });
  return {
    used,
    plots,
    notes: [...warn, 'Each curve: spot minus background, divided by its mean before bleaching' + (useRef ? ', and by the reference treated the same way (double normalization)' : '') + '. ' + (bkg.length ? '' : 'No region is ticked bkg, so no background was subtracted; this makes the mobile fraction wrong. ') + 'Then y = a + b (1 - exp(-k t)) is fitted, t = 0 at the first image after bleaching.', 'Half-time = ln 2 / k. Mobile fraction = b / (1 - a). If the bleached spot is a large part of the cell, the loss of fluorescence itself lowers the plateau' + (useRef ? '; a reference over the whole cell corrects this.' : '.'), 'One exponential is a description, not a proof of the mechanism. A diffusion coefficient also needs the size and shape of the bleached spot and is not calculated.'],
    tables: [{
      name: 'Recovery',
      columns: ['region', 'half_time', 'time_unit', 'mobile_fraction', 'immobile_fraction', 'rate_k', 'fitted_start', 'fitted_plateau', 'first_value_after_bleaching', 'r_squared', 'images_fitted'],
      rows
    }, {
      name: 'Curves',
      columns: ['region', 'image', 'time_after_bleaching', 'spot_minus_background', 'reference_minus_background', 'normalized', 'fit'],
      rows: table
    }]
  };
}
// Exact curve: falls to 0.2, plateau 0.8, k = 0.1 per second, on a cell that also loses 1% in every image.
function check() {
  const N = 80,
    time = Array.from({ length: N }, (_, i) => i),
    fade = i => 0.99 ** i,
    y = i => i < 10 ? 1 : 0.2 + 0.6 * (1 - Math.exp(-0.1 * (i - 10))),
    c = (region, f, background = false) => ({ region, background, channel: 0, raw: time.map(f) });
  const r = run({
      params: { ch: 0, when: 'Found by the largest drop', pre: 0, last: 0, ref: 'With regions named ref...' },
      traces: {
        time,
        timeUnit: 's',
        curves: [c('spot', i => 50 + 400 * y(i) * fade(i)), c('ref cell', i => 50 + 900 * fade(i)), c('b', () => 50, true)]
      }
    }),
    v = r.tables[0].rows[0],
    pre = Array.from({ length: 10 }, (_, i) => fade(i));
  return [{ name: 'First image after bleaching', got: r.used[0].value, expected: 11, tolerance: 0 }, { name: 'Half-time ln 2 / 0.1', got: v[1], expected: Math.LN2 / 0.1, tolerance: 1e-4 }, { name: 'Mobile fraction 0.6 / 0.8', got: v[3], expected: 0.75, tolerance: 1e-5 }, { name: 'Start', got: v[6], expected: 0.2, tolerance: 1e-5 }, { name: 'Plateau', got: v[7], expected: 0.8, tolerance: 1e-5 }];
}

return { run, check };
})();
// the computed spots with their true half-time (s) and mobile fraction, and the two fixed regions
window.frapTruth = [{"name":"A","x":40,"y":47,"r":9,"start":0.22,"half":4,"mobile":0.45},{"name":"B","x":104,"y":60,"r":9,"start":0.22,"half":12,"mobile":0.85}];
window.frapRegions = {"ref":{"x":58,"y":108,"rx":22,"ry":11},"bkg":{"x":126,"y":122,"rx":12,"ry":12}};
