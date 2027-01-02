/* ZN-ADDON
{
  "id": "receptor-currents",
  "name": "Receptor currents and dose-response",
  "version": "1.0.2",
  "changes": "The fit no longer hangs when all concentrations give the same response, and long baselines at a high sampling rate are quick.",
  "api": 1,
  "purpose": "Measures the current each stimulus causes in an oocyte or cell, and fits a dose-response curve with EC50.",
  "author": "ZN Viewer",
  "license": "MIT",
  "keywords": ["oocyte", "xenopus", "tevc", "two-electrode voltage clamp", "current", "currents", "receptor", "odorant receptor", "expression", "patch clamp", "whole cell", "peak", "ec50", "hill", "dose response", "concentration", "ligand", "agonist"],
  "references": [
    "Chen S, Luetje CW (2013) Phenylthiophenecarboxamide antagonists of the olfactory receptor co-receptor subunit from a mosquito. PLoS ONE 8:e84575. doi:10.1371/journal.pone.0084575",
    "Neubig RR, Spedding M, Kenakin T, Christopoulos A (2003) International Union of Pharmacology Committee on Receptor Nomenclature and Drug Classification. XXXVIII. Update on terms and symbols in quantitative pharmacology. Pharmacological Reviews 55:597-606. doi:10.1124/pr.55.4.4"
  ],
  "method": [
    "Baseline = mean of the trace in the chosen time just before each stimulus.",
    "Peak = the point furthest from the baseline, from the start of the stimulus to its end plus the chosen time, after a running mean. Response = peak - baseline.",
    "Area = sum of (trace - baseline) x time step over the same time.",
    "Normalized response = response / response of the reference stimulus of the same cell.",
    "Dose-response: I = Imax / (1 + (EC50 / X)^n), least squares, fitted to each cell and to the means of the cells. n is the Hill coefficient.",
    "EC50 of several cells = mean of log10(EC50), as is usual for values that spread by factors."
  ],
  "tested": "Fit against SciPy curve_fit; dose-response on a simulated recording with a known EC50; currents of 72 published oocytes against the values of the authors (doi:10.5281/zenodo.5790375, median difference 6 nA)",
  "checked": "independent",
  "needs": { "pixels": "none", "recording": true },
  "inputs": [
    { "key": "side", "label": "Current direction", "type": "choice", "options": ["Down (inward)", "Up (outward)"], "default": "Down (inward)", "help": "Inward currents point down when recorded at a negative voltage" },
    { "key": "pre", "label": "Baseline before (s)", "type": "number", "default": 5, "min": 0.001, "help": "This much time just before the stimulus is averaged", "slider": [0.5, 30], "step": 0.5 },
    { "key": "after", "label": "Time after the end (s)", "type": "number", "default": 5, "min": 0, "help": "Solutions arrive late: the peak may come after the end of the stimulus. It never reaches into the next stimulus", "slider": [0, 60], "step": 1 },
    { "key": "smooth", "label": "Smoothing (s, 0 = off)", "type": "number", "default": 0.1, "min": 0, "help": "Running mean before the peak is read, so that noise does not make it larger", "slider": [0, 2], "step": 0.05 },
    { "key": "norm", "label": "Normalize", "type": "choice", "options": ["No", "To a reference stimulus", "To the largest of each cell"], "default": "No", "help": "Cells express different amounts of receptor. Dividing by a reference in the same cell makes them comparable" },
    { "key": "ref", "label": "Number of the reference", "type": "number", "default": 1, "min": 1, "max": 1000, "step": 1, "help": "1: the first stimulus of each cell, in the order of recordings and time", "when": { "key": "norm", "is": "To a reference stimulus" } },
    { "key": "fit", "label": "Fit dose-response", "type": "check", "default": true, "help": "Needs at least four concentrations of the same stimulus" },
    { "key": "hill", "label": "Hill coefficient", "type": "choice", "options": ["Fitted", "Fixed at 1"], "default": "Fitted", "help": "Fix it when there are few concentrations", "when": { "key": "fit", "is": true } }
  ]
}
*/

const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
const sd = a => {
  if (a.length < 2) return NaN;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
};
const sem = a => sd(a) / Math.sqrt(a.length);

// Running mean over an odd number of samples; near the ends over those that exist.
function runningMean(y, n) {
  const h = Math.floor(n / 2), out = new Float64Array(y.length);
  if (h < 1) return Float64Array.from(y);
  let sum = 0, count = 0;
  for (let i = -h; i < y.length; i++) {
    if (i + h < y.length) { sum += y[i + h]; count++; }
    if (i - h - 1 >= 0) { sum -= y[i - h - 1]; count--; }
    if (i >= 0) out[i] = sum / count;
  }
  return out;
}

// I = Imax / (1 + (EC50 / X)^n)
const hill = (x, top, ec50, n) => top / (1 + Math.pow(ec50 / x, n));

// Least squares. For given EC50 and n the best Imax follows directly; those two are searched on a grid that becomes finer.
function fitHill(X, Y, fixed) {
  const lx = X.map(Math.log10), lo = Math.min(...lx), hi = Math.max(...lx);
  const cost = (e, n) => {
    let fy = 0, ff = 0;
    const f = X.map(x => hill(x, 1, 10 ** e, n));
    f.forEach((v, i) => { fy += v * Y[i]; ff += v * v; });
    const top = fy / ff;
    return { e, n, top, q: f.reduce((s, v, i) => s + (Y[i] - top * v) ** 2, 0) };
  };
  let best = null;
  const see = (e, n) => { const c = cost(e, n); if (!best || c.q < best.q) best = c; };
  for (let e = lo - 2; e <= hi + 2; e += 0.1) for (let k = -1.2; k <= 1.0; k += 0.1) see(e, fixed ? 1 : Math.exp(k * Math.LN10 / 1.5));
  for (let de = 0.1, dn = 0.17, left = 20000; de > 1e-10 && left--;) { // walk downhill, halve the step when no neighbour is better; the limit ends the walk in data without a slope, which have no minimum
    const was = best;
    for (const a of [-1, 0, 1]) for (const b of fixed ? [0] : [-1, 0, 1]) see(was.e + a * de, was.n * Math.exp(b * dn));
    if (best === was) { de /= 2; dn /= 2; }
  }
  const m = mean(Y), all = Y.reduce((s, v) => s + (v - m) ** 2, 0);
  return { top: best.top, ec50: 10 ** best.e, logEC50: best.e, n: best.n, r2: 1 - best.q / all, inside: best.e >= lo && best.e <= hi && best.n < 9, points: X.length };
}

function run(input) {
  const P = input.params, traces = input.recording.traces, sign = P.side.startsWith('Down') ? -1 : 1;
  const rows = [], marks = [], notes = [], cut = [];
  let less = 0;
  traces.forEach((t, k) => {
    const s = runningMean(t.y, Math.round(P.smooth * t.rate)), at = v => (v - t.t0) * t.rate, end = t.t0 + (t.y.length - 1) / t.rate;
    const events = t.stimuli.slice().sort((a, b) => a.start - b.start);
    events.forEach((e, j) => {
      const free = Math.max(t.t0, ...events.slice(0, j).map(q => q.end)), a0 = Math.max(e.start - P.pre, free), next = events[j + 1]?.start ?? Infinity;
      const b0 = Math.min(e.end + P.after, next, end), i0 = Math.max(0, Math.ceil(at(a0) - 1e-6)), i1 = Math.max(0, Math.ceil(at(e.start) - 1e-6)), i2 = Math.min(t.y.length - 1, Math.floor(at(b0) + 1e-6));
      if (i1 - i0 < 1 || i2 <= i1) { cut.push(t.file + ', ' + e.name + ' at ' + +e.start.toFixed(3) + ' s'); return; }
      if (a0 > e.start - P.pre + 1.5 / t.rate) less++;
      const base = Array.from(t.y.subarray(i0, i1)), b = mean(base);
      let p = i1, area = 0;
      for (let i = i1; i <= i2; i++) {
        if (sign * s[i] > sign * s[p]) p = i;
        area += (t.y[i] - b) / t.rate;
      }
      const response = s[p] - b;
      let back = NaN; // from the peak until half of it is left
      for (let i = p; i < Math.min(t.y.length, Math.floor(at(Math.min(next, end)))); i++) if (sign * (s[i] - b) <= sign * response / 2) { back = (i - p) / t.rate; break; }
      rows.push({ t, e, k, base: b, sd: sd(base), peak: s[p], response, when: t.t0 + p / t.rate - e.start, area, back, rel: NaN, clear: sign * response > 3 * sd(base) / Math.sqrt(Math.max(1, Math.round(P.smooth * t.rate))) });
      marks.push({ kind: 'band', trace: k, from: a0, to: e.start }, { kind: 'level', trace: k, from: a0, to: b0, y: b }, { kind: 'points', trace: k, x: [t.t0 + p / t.rate], y: [s[p]], color: 0 });
    });
  });
  if (!rows.length) throw Error(cut.length ? 'There is no signal before or after the marked stimuli, so there is no baseline.' : 'Mark the stimuli first: press Mark a stimulus, then drag over the trace from the start to the end of each one.');

  // normalised to a stimulus of the same cell, in the same channel
  const cells = new Map();
  for (const r of rows) {
    const key = JSON.stringify([r.t.cell, r.t.channel, r.t.group]);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(r);
  }
  const noRef = [];
  if (P.norm !== 'No') for (const list of cells.values()) {
    const ref = P.norm === 'To a reference stimulus' ? list[Math.round(P.ref) - 1]?.response : sign * Math.max(...list.map(r => sign * r.response));
    if (!(sign * ref > 0)) { noRef.push(list[0].t.cell); continue; }
    for (const r of list) r.rel = r.response / ref;
  }
  const relative = P.norm !== 'No', value = r => relative ? r.rel : sign * r.response, units = [...new Set(traces.map(t => t.unit))].join('/') || 'unit';
  const tables = [{ name: 'Responses', columns: ['cell', 'group', 'stimulus', 'concentration', 'response', ...(relative ? ['normalised'] : []), 'time_to_peak_s', 'back_to_half_s', 'area_x_s', 'baseline', 'baseline_sd', 'peak', 'unit', 'start_s', 'channel', 'sweep', 'file', 'part'],
    rows: rows.map(r => [r.t.cell, r.t.group, r.e.name, r.e.concentration ?? '', r.response, ...(relative ? [r.rel] : []), r.when, r.back, r.area, r.base, r.sd, r.peak, r.t.unit, +r.e.start.toFixed(5), r.t.channel, r.t.sweep, r.t.file, r.t.part]) }];

  // one value per cell and stimulus, then mean and SEM of the cells
  const groups = new Map();
  for (const r of rows) {
    if (!Number.isFinite(value(r))) continue;
    const g = JSON.stringify([r.t.channel, r.t.group, r.e.name]), c = r.e.concentration ?? '';
    if (!groups.has(g)) groups.set(g, { channel: r.t.channel, group: r.t.group, name: r.e.name, doses: new Map() });
    const d = groups.get(g).doses;
    if (!d.has(c)) d.set(c, new Map());
    d.get(c).set(r.t.cell, [...(d.get(c).get(r.t.cell) || []), value(r)]);
  }
  const what = relative ? 'normalised' : 'size_' + units, meansRows = [], fits = [], plots = [], cellFits = [], series = [], points = [];
  const channels = new Set(traces.map(t => t.channel));
  for (const g of groups.values()) {
    const doses = [...g.doses.entries()].sort((a, b) => a[0] - b[0]).map(([c, m]) => ({ c, per: new Map([...m].map(([cell, v]) => [cell, mean(v)])) })), title = [g.name, g.group, channels.size > 1 ? g.channel : ''].filter(Boolean).join(' ') || 'all';
    for (const d of doses) meansRows.push([g.group, g.name, d.c, d.per.size, mean([...d.per.values()]), sem([...d.per.values()]), g.channel]);
    const real = doses.filter(d => d.c > 0);
    if (real.length > 1) points.push({ name: title, x: real.map(d => Math.log10(d.c)), y: real.map(d => mean([...d.per.values()])) });
    if (!P.fit || real.length < 4) continue;
    const fixed = P.hill !== 'Fitted', f = fitHill(real.map(d => d.c), real.map(d => mean([...d.per.values()])), fixed), own = [];
    for (const cell of new Set(real.flatMap(d => [...d.per.keys()]))) {
      const mine = real.filter(d => d.per.has(cell));
      if (mine.length < 4) continue;
      const q = fitHill(mine.map(d => d.c), mine.map(d => d.per.get(cell)), fixed);
      own.push(q);
      cellFits.push([cell, g.group, g.name, q.ec50, q.n, q.top, q.inside ? 'yes' : 'NO', q.r2, q.points, g.channel]);
    }
    const good = own.filter(q => q.inside), L = good.map(q => q.logEC50);
    fits.push([g.group, g.name, f.ec50, f.n, f.top, f.inside ? 'yes' : 'NO', good.length, good.length ? 10 ** mean(L) : NaN, good.length ? mean(L) : NaN, sem(L), good.length ? mean(good.map(q => q.n)) : NaN, sem(good.map(q => q.n)), f.r2, real.length, g.channel]);
    if (!f.inside) notes.push('The EC50 of ' + title + ' lies outside the concentrations tested, so it is not determined.');
    const a = Math.log10(real[0].c) - 0.3, b = Math.log10(real.at(-1).c) + 0.3, x = Array.from({ length: 121 }, (_, i) => a + (b - a) * i / 120);
    series.push({ name: title, x, y: x.map(v => hill(10 ** v, f.top, f.ec50, f.n)) });
  }
  if (rows.length > 1) tables.push({ name: 'Means of the cells', columns: ['group', 'stimulus', 'concentration', 'cells', 'mean_' + what, 'sem_' + what, 'channel'], rows: meansRows });
  if (fits.length) tables.push({ name: 'Dose-response', columns: ['group', 'stimulus', 'EC50', 'hill', 'Imax', 'EC50_inside_range', 'cells_fitted', 'EC50_from_cells', 'log10_EC50_mean', 'log10_EC50_sem', 'hill_mean', 'hill_sem', 'R2', 'concentrations', 'channel'], rows: fits });
  if (cellFits.length) tables.push({ name: 'Dose-response of each cell', columns: ['cell', 'group', 'stimulus', 'EC50', 'hill', 'Imax', 'EC50_inside_range', 'R2', 'concentrations', 'channel'], rows: cellFits });
  if (points.length) {
    // the means are drawn as short crosses on the fitted curves
    const w = 0.035, tall = Math.max(...points.flatMap(p => p.y.map(Math.abs))) * 0.018, cross = p => ({ name: p.name, x: p.x.flatMap(v => [v - w, v + w, NaN, v, v, NaN]), y: p.y.flatMap(v => [v, v, NaN, v - tall, v + tall, NaN]) });
    plots.push({ title: series.length ? 'Dose-response' : 'Response and concentration', xLabel: 'log10 of the concentration', yLabel: relative ? 'Normalized response' : 'Size of the response (' + units + ')', series: points.map(p => { const c = series.find(s => s.name === p.name), m = cross(p); return c ? { name: p.name, x: [...c.x, NaN, ...m.x], y: [...c.y, NaN, ...m.y] } : { name: p.name, x: [...p.x, NaN, ...m.x], y: [...p.y, NaN, ...m.y] }; }) });
  }

  notes.push('Response = peak - baseline, with its sign. In the means and curves ' + (sign < 0 ? 'inward' : 'outward') + ' currents are counted as positive' + (relative ? ', divided by the reference of the same cell' : '') + '.');
  const weak = rows.filter(r => !r.clear).length;
  if (weak) notes.push(weak + ' responses are not larger than 3 times the noise of the baseline. The peak of pure noise is never exactly zero: compare them with a stimulus without ligand.');
  if (cut.length) notes.push('Left out, because there is no signal before or after: ' + cut.slice(0, 5).join('; ') + (cut.length > 5 ? ' and ' + (cut.length - 5) + ' more' : '') + '.');
  if (less) notes.push(less + ' baselines are shorter than asked, because the recording or the stimulus before was too near.');
  if (noRef.length) notes.push('Not normalized, because the reference is missing or has the other sign: ' + noRef.join(', ') + '.');
  if (P.fit && !fits.length && rows.some(r => r.e.concentration != null)) notes.push('No curve was fitted: it takes at least four concentrations above zero of the same stimulus.');
  if (fits.length) notes.push('EC50 has the unit of the concentrations you typed. The curve in the plot is fitted to the means; "EC50_from_cells" averages the cells.');
  return { notes, tables, plots, marks };
}

// Known answers: a current made of simple shapes, and a curve whose EC50 is chosen.
function check() {
  const rate = 100, y = new Float32Array(10000).fill(-50);
  for (let i = 2000; i < 3000; i++) y[i] = -50 - 200 * Math.min(1, (i - 2000) / 500);
  const stim = { name: 'a', concentration: 1, start: 20, end: 30 }, base = { side: 'Down (inward)', pre: 5, after: 0, smooth: 0, norm: 'No', ref: 1, fit: true, hill: 'Fitted' };
  const r = run({ params: base, recording: { traces: [{ file: 'a', part: '', sweep: 1, channel: 'I', unit: 'nA', rate, t0: 0, y, cell: 'a', group: '', stimuli: [stim] }] } }).tables[0].rows[0];
  const X = [0.1, 1, 3, 10, 30, 100, 1000], f = fitHill(X, X.map(x => hill(x, 300, 12, 1.4)), false), g = fitHill([1, 3, 10, 30, 100], [8, 30, 48, 85, 91], false);
  return [
    { name: 'Baseline', got: r[8], expected: -50, tolerance: 1e-9 },
    { name: 'Response', got: r[4], expected: -200, tolerance: 1e-9 },
    { name: 'Time to peak (s)', got: r[5], expected: 5, tolerance: 1e-9 },
    { name: 'Area (nA x s)', got: r[7], expected: -1499, tolerance: 0.001 },
    { name: 'EC50 of an exact curve', got: f.ec50, expected: 12, tolerance: 1e-5 },
    { name: 'Hill coefficient of an exact curve', got: f.n, expected: 1.4, tolerance: 1e-5 },
    { name: 'EC50 of scattered points, as in SciPy', got: g.ec50, expected: 8.6054957, tolerance: 1e-4 },
    { name: 'Hill coefficient of scattered points, as in SciPy', got: g.n, expected: 1.0377752, tolerance: 1e-4 },
    { name: 'Imax of scattered points, as in SciPy', got: g.top, expected: 100.7536095, tolerance: 1e-3 }
  ];
}
