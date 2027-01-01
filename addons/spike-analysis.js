/* ZN-ADDON
{
  "id": "spike-analysis",
  "name": "Spike analysis",
  "version": "1.0.1",
  "api": 1,
  "purpose": "Finds spikes in tip and other extracellular recordings, and compares their rate between stimuli, concentrations or groups.",
  "author": "ZN Viewer",
  "license": "MIT",
  "keywords": ["spike", "spikes", "action potential", "firing rate", "raster", "psth", "tip recording", "sensillum", "single unit", "extracellular", "electrode", "count", "taste", "olfactory", "neuron"],
  "references": [
    "Quian Quiroga R, Nadasdy Z, Ben-Shaul Y (2004) Unsupervised spike detection and sorting with wavelets and superparamagnetic clustering. Neural Computation 16:1661-1687. doi:10.1162/089976604774201631",
    "Delventhal R, Kiely A, Carlson JR (2014) Electrophysiological recording from Drosophila labellar taste sensilla. Journal of Visualized Experiments 84:e51355. doi:10.3791/51355",
    "Kessler S, Vlimant M, Guerin PM (2013) The sugar meal of the African malaria mosquito Anopheles gambiae and how deterrent compounds interfere with it. Journal of Experimental Biology 216:1292-1306. doi:10.1242/jeb.076588"
  ],
  "method": [
    "Filter: Butterworth, 2nd order, high-pass and low-pass, run forwards and backwards so that spikes do not move in time.",
    "Noise = median(|filtered signal|) / 0.6745. Threshold = your factor x noise, separately for every trace.",
    "A spike is the largest point of each stretch beyond the threshold. Of two that are closer than the shortest gap, the larger one counts.",
    "Count: spikes from (start of the stimulus + time left out) for the chosen duration. Rate = count / duration that was really recorded.",
    "Rate before = the same in the time just before the stimulus.",
    "Means: first one value per cell, then mean and SEM of the cells."
  ],
  "tested": "Filter and spike times against SciPy (butter, sosfiltfilt); counts on simulated recordings with known spikes",
  "checked": "independent",
  "needs": { "pixels": "none", "recording": true },
  "inputs": [
    { "key": "filter", "label": "Filter", "type": "choice", "options": ["Band-pass", "Off"], "default": "Band-pass", "help": "Off: when the recording was already filtered" },
    { "key": "low", "label": "Lower limit (Hz)", "type": "number", "default": 100, "min": 0.1, "max": 100000, "help": "Slower changes are removed. 100 Hz is usual for tip recordings", "when": { "key": "filter", "is": "Band-pass" } },
    { "key": "high", "label": "Upper limit (Hz)", "type": "number", "default": 3000, "min": 1, "max": 100000, "help": "Faster noise is removed. 3000 Hz is usual for tip recordings", "when": { "key": "filter", "is": "Band-pass" } },
    { "key": "side", "label": "Spike direction", "type": "choice", "options": ["Down", "Up", "Either way"], "default": "Down", "help": "The direction of the larger peak of a spike. It depends on how the electrodes are connected" },
    { "key": "rule", "label": "Threshold", "type": "choice", "options": ["From the noise", "Typed"], "default": "From the noise", "help": "The dashed line. Tick After the filter to see it on the trace" },
    { "key": "k", "label": "Threshold value (x noise)", "type": "number", "default": 4, "min": 1, "max": 50, "help": "Higher: fewer, safer spikes. Usual values are 3 to 5", "when": { "key": "rule", "is": "From the noise" }, "slider": [2, 10], "step": 0.1 },
    { "key": "level", "label": "Threshold value (unit of the trace)", "type": "number", "default": 0.5, "min": 0, "help": "Distance from zero after the filter, without a sign", "when": { "key": "rule", "is": "Typed" } },
    { "key": "gap", "label": "Shortest gap (ms)", "type": "number", "default": 1.5, "min": 0.1, "max": 50, "help": "Two peaks closer than this are one spike", "slider": [0.5, 10], "step": 0.1, "more": true },
    { "key": "skip", "label": "Leave out at the start (ms)", "type": "number", "default": 30, "min": 0, "help": "Touching the hair makes a contact artifact. Spikes in this time after the start are not counted", "slider": [0, 200], "step": 1 },
    { "key": "dur", "label": "Count for (s)", "type": "number", "default": 2, "min": 0.001, "help": "How long spikes are counted after that", "slider": [0.1, 10], "step": 0.1 },
    { "key": "pre", "label": "Time before (s)", "type": "number", "slider": [0, 10], "step": 0.1, "default": 1, "min": 0, "help": "Used for the rate before the stimulus. In a tip recording there is no signal before contact, so ignore it there", "more": true },
    { "key": "bin", "label": "Step of the rate plot (ms)", "type": "number", "default": 100, "min": 1, "help": "Width of a step in the plot of the rate over time", "slider": [10, 500], "step": 10, "more": true },
    { "key": "split", "label": "Count small and large apart", "type": "check", "default": false, "help": "When two neurons fire in one hair with spikes of different size" },
    { "key": "cut", "label": "Large spikes from (unit of the trace)", "type": "number", "default": 1, "min": 0, "help": "Choose it between the two hills in the plot of spike sizes", "when": { "key": "split", "is": true } }
  ]
}
*/

// One 2nd-order Butterworth section (bilinear transform): low-pass or high-pass at f Hz.
function section(type, f, rate) {
  const w = Math.tan(Math.PI * f / rate), n = 1 / (1 + Math.SQRT2 * w + w * w);
  const a = [2 * (w * w - 1) * n, (1 - Math.SQRT2 * w + w * w) * n];
  return type === 'low' ? { b: [w * w * n, 2 * w * w * n, w * w * n], a } : { b: [n, -2 * n, n], a };
}

// Runs a section over x in place, starting as if the first value had always been there.
function pass(x, s) {
  const { b, a } = s, first = x[0], gain = (b[0] + b[1] + b[2]) / (1 + a[0] + a[1]);
  let z1 = (gain - b[0]) * first, z2 = (b[2] - a[1] * gain) * first;
  for (let i = 0; i < x.length; i++) {
    const v = x[i], y = b[0] * v + z1;
    z1 = b[1] * v - a[0] * y + z2;
    z2 = b[2] * v - a[1] * y;
    x[i] = y;
  }
}

// Forwards and backwards, with the ends continued by a point reflection.
function filtered(y, sections, pad) {
  const n = y.length, p = Math.min(pad, n - 1), x = new Float64Array(n + 2 * p);
  for (let i = 0; i < n; i++) x[p + i] = y[i];
  for (let i = 0; i < p; i++) {
    x[i] = 2 * y[0] - y[p - i];
    x[p + n + i] = 2 * y[n - 1] - y[n - 2 - i];
  }
  for (const s of sections) {
    pass(x, s);
    x.reverse();
    pass(x, s);
    x.reverse();
  }
  return x.subarray(p, p + n);
}

function median(a) {
  const s = Float64Array.from(a).sort(), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Noise of a trace that holds spikes: median(|x|) / 0.6745 (Quian Quiroga et al. 2004)
function noise(x) {
  return median(x.map(Math.abs)) / 0.6745;
}

// Peaks beyond the threshold; of two peaks closer than gap samples the larger one stays.
function findSpikes(x, threshold, side, gap) {
  const size = side === 'Down' ? v => -v : side === 'Up' ? v => v : Math.abs;
  const out = [];
  for (let i = 0; i < x.length; i++) {
    if (!(size(x[i]) > threshold)) continue;
    let best = i;
    for (; i < x.length && size(x[i]) > threshold; i++) if (size(x[i]) > size(x[best])) best = i;
    const last = out.at(-1);
    if (last !== undefined && best - last < gap) {
      if (size(x[best]) > size(x[last])) out[out.length - 1] = best;
    } else out.push(best);
  }
  return out;
}

const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
const sem = a => a.length > 1 ? Math.sqrt(a.reduce((s, v) => s + (v - mean(a)) ** 2, 0) / (a.length - 1) / a.length) : NaN;
const label = r => [r.stimulus, r.conc, r.group].filter(v => v !== '' && v != null).join(' ');

function run(input) {
  const P = input.params, traces = input.recording.traces, notes = [], used = [], marks = [], shown = [];
  const counts = [], all = [], trials = [], sizes = [], ends = new Set();
  let short = 0, artefact = 0, noLow = 0;

  traces.forEach((t, k) => {
    if (t.rate < 2000) throw Error('This was sampled ' + Math.round(t.rate) + ' times per second. Spikes need at least 2000, better 10000.');
    let x = Float64Array.from(t.y);
    if (P.filter === 'Band-pass') {
      if (P.low >= P.high) throw Error('The filter must go from a lower to a higher frequency.');
      const s = [section('high', P.low, t.rate)];
      if (P.high < t.rate * 0.45) s.push(section('low', P.high, t.rate)); else noLow++;
      x = filtered(t.y, s, Math.round(3 * t.rate / P.low));
      shown.push({ trace: k, y: Float32Array.from(x) });
    }
    const sd = noise(x), threshold = P.rule === 'Typed' ? P.level : P.k * sd;
    if (!(threshold > 0)) throw Error('The threshold is zero: ' + t.file + ' has no noise, or the typed size is 0.');
    const at = findSpikes(x, threshold, P.side, P.gap / 1000 * t.rate), time = at.map(i => t.t0 + i / t.rate), end = t.t0 + (t.y.length - 1) / t.rate;
    const name = t.file + (t.sweep > 1 ? ' sweep ' + t.sweep : '') + (t.part ? ' ' + t.part : '');
    used.push({ name: 'Threshold, ' + name + ', ' + t.channel, value: +threshold.toPrecision(5) + ' ' + t.unit + ' (noise ' + +sd.toPrecision(4) + ')' });
    const large = at.map(i => P.split && Math.abs(x[i]) >= P.cut);
    for (const c of P.split ? [0, 1] : [0]) {
      const pick = at.map((i, q) => q).filter(q => !P.split || +large[q] === c);
      marks.push({ kind: 'points', trace: k, x: pick.map(q => time[q]), y: pick.map(q => x[at[q]]), color: c, used: P.filter === 'Band-pass' });
    }
    for (const s of P.side === 'Down' ? [-1] : P.side === 'Up' ? [1] : [-1, 1]) marks.push({ kind: 'level', trace: k, from: t.t0, to: end, y: s * threshold, used: P.filter === 'Band-pass' });

    // one line for every stimulus; without a stimulus one line for the whole trace
    const events = t.stimuli.length ? t.stimuli : [{ name: '', concentration: null, start: t.t0, end, whole: true }];
    events.forEach(e => {
      const from = e.whole ? t.t0 : e.start + P.skip / 1000, wish = e.whole ? end : from + P.dur, to = Math.min(wish, end);
      const next = Math.min(...t.stimuli.filter(q => q.start > e.start).map(q => q.start));
      const stop = Math.min(to, next), length = stop - from;
      if (length <= 0) return;
      if (!e.whole && stop < wish - 1 / t.rate) short++;
      const inside = q => time[q] >= from && time[q] < stop || e.whole && time[q] === stop, idx = at.map((i, q) => q).filter(inside);
      const start0 = Math.max(t.t0, e.start - P.pre, ...t.stimuli.filter(q => q.end <= e.start).map(q => q.end)), before = e.whole ? 0 : e.start - start0;
      const n0 = time.filter(v => v >= start0 && v < e.start).length, rate0 = before > 0.01 ? n0 / before : NaN;
      artefact += e.whole ? 0 : time.filter(v => v >= e.start && v < from).length;
      const row = { file: t.file, part: t.part, sweep: t.sweep, channel: t.channel, cell: t.cell, group: t.group, stimulus: e.name, conc: e.concentration ?? '', start: e.start, n: idx.length, length, rate: idx.length / length, rate0, first: !e.whole && idx.length ? (time[idx[0]] - e.start) * 1000 : NaN, small: idx.filter(q => !large[q]).length, large: idx.filter(q => large[q]).length, noise: sd, threshold, unit: t.unit };
      counts.push(row);
      if (!e.whole) {
        marks.push({ kind: 'band', trace: k, from, to: stop });
        trials.push({ row, rel: time.filter(v => v >= e.start - P.pre && v < Math.min(next, e.start + P.skip / 1000 + P.dur)).map(v => v - e.start), a: Math.max(-P.pre, t.t0 - e.start), b: Math.min(next, end) - e.start });
      }
    });
    at.forEach((i, q) => {
      all.push([t.file, t.part, t.sweep, t.channel, q + 1, +time[q].toFixed(6), +x[i].toPrecision(5), q ? +((time[q] - time[q - 1]) * 1000).toFixed(3) : NaN, ...(P.split ? [large[q] ? 'large' : 'small'] : [])]);
      sizes.push(Math.abs(x[i]));
    });
    ends.add(t.unit);
  });

  if (!counts.length) throw Error('No part of the traces lies after a stimulus.');
  const unit = [...ends].join('/') || 'unit', tables = [];
  tables.push({ name: 'Spikes per stimulus', columns: ['cell', 'group', 'stimulus', 'concentration', 'spikes', 'rate_per_s', 'rate_before_per_s', 'first_spike_ms', ...(P.split ? ['small_spikes', 'large_spikes'] : []), 'start_s', 'counted_for_s', 'noise', 'threshold', 'unit', 'channel', 'sweep', 'file', 'part'],
    rows: counts.map(r => [r.cell, r.group, r.stimulus, r.conc, r.n, r.rate, r.rate0, r.first, ...(P.split ? [r.small, r.large] : []), +r.start.toFixed(5), +r.length.toFixed(5), r.noise, r.threshold, r.unit, r.channel, r.sweep, r.file, r.part]) });

  // means: one value per cell first, then over the cells
  const groups = new Map();
  for (const r of counts) {
    const key = JSON.stringify([r.channel, r.group, r.stimulus, r.conc]);
    if (!groups.has(key)) groups.set(key, { r, cells: new Map() });
    const c = groups.get(key).cells;
    c.set(r.cell, [...(c.get(r.cell) || []), r]);
  }
  const means = [...groups.values()].map(g => {
    const per = f => [...g.cells.values()].map(l => mean(l.map(f)));
    return { r: g.r, label: label(g.r), cells: g.cells.size, trials: [...g.cells.values()].reduce((s, l) => s + l.length, 0), n: per(r => r.n), rate: per(r => r.rate) };
  });
  means.sort((a, b) => a.r.group < b.r.group ? -1 : a.r.group > b.r.group ? 1 : a.r.stimulus < b.r.stimulus ? -1 : a.r.stimulus > b.r.stimulus ? 1 : a.r.conc - b.r.conc);
  if (counts.length > 1) tables.push({ name: 'Means of the cells', columns: ['group', 'stimulus', 'concentration', 'cells', 'trials', 'mean_spikes', 'sem_spikes', 'mean_rate_per_s', 'sem_rate_per_s', 'channel'], rows: means.map(m => [m.r.group, m.r.stimulus, m.r.conc, m.cells, m.trials, mean(m.n), sem(m.n), mean(m.rate), sem(m.rate), m.r.channel]) });
  tables.push({ name: 'All spikes', columns: ['file', 'part', 'sweep', 'channel', 'spike', 'time_s', 'size_' + unit, 'since_last_ms', ...(P.split ? ['kind'] : [])], rows: all.slice(0, 300000) });

  const plots = [];
  if (trials.length) {
    plots.push({ title: 'Raster: every line is one trial', xLabel: 'Time after the start (s)', yLabel: 'Trial', series: rasterSeries(trials, means) });
    const step = P.bin / 1000, series = means.slice(0, 12).map(m => {
      const mine = trials.filter(q => q.row.channel === m.r.channel && q.row.group === m.r.group && q.row.stimulus === m.r.stimulus && q.row.conc === m.r.conc), x = [], y = [];
      for (let i = -Math.floor(P.pre / step); i * step < P.dur + P.skip / 1000 - 1e-9; i++) {
        const a = i * step, b = a + step, on = mine.filter(q => q.a <= a + 1e-9 && q.b >= b - 1e-9);
        if (!on.length) continue;
        x.push(a + step / 2);
        y.push(on.reduce((s, q) => s + q.rel.filter(v => v >= a && v < b).length, 0) / on.length / step);
      }
      return { name: m.label || 'all', x, y };
    });
    plots.push({ title: 'Rate over time', xLabel: 'Time after the start (s)', yLabel: 'Spikes per second', series });
  }
  const dose = new Map();
  for (const m of means) if (m.r.conc > 0) {
    const key = [m.r.stimulus, m.r.group, traces.some(t => t.channel !== m.r.channel) ? m.r.channel : ''].filter(Boolean).join(' ');
    if (!dose.has(key)) dose.set(key, { name: key, x: [], y: [] });
    dose.get(key).x.push(Math.log10(m.r.conc));
    dose.get(key).y.push(mean(m.rate));
  }
  const curves = [...dose.values()].filter(s => s.x.length > 1);
  if (curves.length) plots.push({ title: 'Rate and concentration', xLabel: 'log10 of the concentration', yLabel: 'Spikes per second', series: curves });
  if (sizes.length > 4) {
    const top = Math.max(...sizes.slice(0, 1e5)), bins = 40, h = new Array(bins).fill(0);
    for (const s of sizes) h[Math.min(bins - 1, Math.floor(s / top * bins))]++;
    plots.push({ title: 'Size of the spikes', xLabel: 'Size (' + unit + ')', yLabel: 'Number', series: [{ name: 'spikes', x: h.flatMap((_, i) => [i * top / bins, (i + 1) * top / bins]), y: h.flatMap(v => [v, v]) }] });
  }

  if (!trials.length) notes.push('No stimulus is marked, so spikes were counted over the whole trace. Mark the stimulus to count from its start.');
  else notes.push('Counted from ' + P.skip + ' ms after the start of the stimulus, for ' + P.dur + ' s (the gray bar under each trace).');
  if (artefact) notes.push(artefact + ' peaks in the first ' + P.skip + ' ms after a start were left out as possible contact artifacts.');
  if (short) notes.push(short + ' counts are shorter than asked, because the recording ended or the next stimulus began. The rate uses the time that was there.');
  if (noLow) notes.push('The upper limit of the filter is too high for the sampling speed of ' + noLow + ' traces, so only slow changes were removed there.');
  if (means.some(m => m.cells < 2) && counts.length > 1) notes.push('Means of a single cell have no SEM. Say which recordings belong to the same cell under "Cells, groups, concentrations".');
  notes.push('Look at the marks on the traces before you use the numbers: when spikes are not much larger than the noise, some are missed and some are noise.');
  if (P.split) notes.push('Small and large spikes are told apart by size only. Spikes of two neurons that overlap are counted once.');
  if (all.length > 300000) notes.push('The list of all spikes stops at 300,000 lines.');
  return { notes, used, tables, plots, marks, traces: shown };
}

function rasterSeries(trials, means) { // trials of the same stimulus next to each other
  let line = 0;
  return means.map(m => {
    const x = [], y = [];
    for (const q of trials.filter(q => q.row.channel === m.r.channel && q.row.group === m.r.group && q.row.stimulus === m.r.stimulus && q.row.conc === m.r.conc)) {
      line++;
      for (const v of q.rel) { x.push(v, v, NaN); y.push(line - 0.4, line + 0.4, NaN); }
    }
    return { name: m.label || 'all', x, y };
  });
}

// Known answers: spikes put into noise at chosen times; filter values worked out with SciPy 1.x.
function check() {
  let s = 7;
  const rnd = () => { s = Math.imul(s, 48271) % 2147483647; return (s & 0x7fffffff) / 2147483647 - 0.5; };
  const rate = 10000, y = new Float32Array(30000), put = [1.1, 1.2, 1.35, 1.5, 1.9, 2.4];
  for (let i = 0; i < y.length; i++) y[i] = 0.1 * rnd() + 0.3 * Math.sin(i / 4000);
  for (const t of put) for (let k = -10; k <= 10; k++) y[Math.round(t * rate) + k] -= Math.exp(-k * k / 12);
  const P = { filter: 'Band-pass', low: 100, high: 3000, side: 'Down', rule: 'From the noise', k: 5, level: 1, gap: 1.5, skip: 30, dur: 1, pre: 1, bin: 100, split: false, cut: 1 };
  const go = more => run({ params: { ...P, ...more }, recording: { traces: [{ file: 'a', part: '', sweep: 1, channel: 'x', unit: 'mV', rate, t0: 0, y, cell: 'a', group: '', stimuli: [{ name: 's', concentration: 1, start: 1, end: 2 }] }] } });
  const r = go({}), row = r.tables[0].rows[0], times = r.tables.at(-1).rows.map(q => q[5]);
  const step = filtered(Float64Array.from({ length: 200 }, (_, i) => i >= 100 ? 1 : 0), [section('high', 100, 10000)], 50);
  return [
    { name: 'All spikes found', got: times.length, expected: 6, tolerance: 0 },
    { name: 'Largest error in time (ms)', got: Math.max(...times.map((t, i) => Math.abs(t - put[i]))) * 1000, expected: 0, tolerance: 0.11 },
    { name: 'Spikes from 1.03 to 2.03 s', got: row[4], expected: 5, tolerance: 0 },
    { name: 'Rate per second', got: row[5], expected: 5, tolerance: 1e-9 },
    { name: 'First spike after the start (ms)', got: row[7], expected: 100, tolerance: 0.11 },
    { name: 'Typed threshold above every spike', got: go({ rule: 'Typed', level: 3 }).tables[0].rows[0][4], expected: 0, tolerance: 0 },
    { name: 'High-pass of a step, as in SciPy', got: step[100], expected: 0.488899307889, tolerance: 1e-9 }
  ];
}
