/* ZN-ADDON
{
  "id": "response-speed",
  "name": "Speed of responses",
  "version": "1.0.0",
  "api": 1,
  "purpose": "How fast each region responds to each stimulus and how fast it returns: rise time from 10 to 90 %, time to half of the peak, half-decay time and width.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["speed", "kinetics", "rise", "time", "decay", "half", "half-life", "recovery", "fast", "slow", "tau", "duration", "width", "FWHM", "response", "stimulus", "calcium", "tonic", "phasic", "adaptation"],
  "references": [
    "Chen TW, Wardill TJ, Sun Y, et al. (2013) Nature 499:295-300 (rise and half-decay times of calcium responses). doi:10.1038/nature12354"
  ],
  "method": [
    "F0 is the mean of the baseline frames before the stimulus; dF/F0 = 100 (F - F0) / F0.",
    "The peak is the largest change in the response window. A response counts if its peak passes the limits below.",
    "Rise time: from 10 % to 90 % of the peak. Half-decay time: from the peak until the curve first falls below 50 % of it. Width: between the two times at 50 %.",
    "Mean curve of each stimulus: dF/F0 of its trials, each with its own F0, averaged frame by frame from the onset. Peak and times are then measured once on this mean.",
    "Times between two frames are found by a straight line between them."
  ],
  "tested": "Every time and peak against a separate NumPy version on noisy curves with uneven frame times, and known values on computed curves",
  "checked": "independent",
  "needs": { "pixels": "none", "traces": true, "channels": 1, "regions": 1 },
  "inputs": [
    { "key": "ch", "label": "Channel", "type": "channel", "default": 0 },
    { "key": "by", "label": "Measure", "type": "choice", "options": ["Each trial", "Mean curve of each stimulus"], "default": "Each trial", "help": "With noisy curves the peak of a single trial is often a spike of noise. The mean of repeated trials is calmer and keeps the speed, if all trials respond alike." },
    { "key": "way", "label": "Response", "type": "choice", "options": ["Increase", "Decrease", "Whichever is larger"], "default": "Increase" },
    { "key": "sd", "label": "Smallest peak (x baseline SD)", "type": "number", "default": 3, "min": 0, "max": 100, "step": 0.5, "help": "No times are given for weaker responses, because noise has no speed." },
    { "key": "least", "label": "Smallest peak (%)", "type": "number", "default": 0, "min": 0, "max": 100000, "step": 1, "help": "The peak must pass this too. 0 switches it off." },
    { "key": "smooth", "label": "Average over frames", "type": "number", "default": 1, "min": 1, "max": 101, "step": 2, "help": "1 uses the curve as it is. 3 or 5 calms a noisy curve, but makes fast rises look slower." }
  ]
}
*/
const mean = v => v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
function median(v) {
  const s = Float64Array.from(v).sort(), n = s.length;
  return n ? (s[n - 1 >> 1] + s[n >> 1]) / 2 : NaN;
}
// sample SD (n - 1)
function spread(v) {
  const m = mean(v);
  return v.length > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)) : NaN;
}
// Mean of n neighbouring frames, fewer at the ends. Missing values stay missing.
function smooth(F, n) {
  const h = n - 1 >> 1;
  if (!h) return F;
  return F.map((v, i) => Number.isFinite(v) ? mean(Array.from(F.slice(Math.max(0, i - h), i + h + 1)).filter(Number.isFinite)) : NaN);
}
// Time at which the straight line between two frames has the value v.
const between = (t, d, i, j, v) => t[i] + (v - d[i]) / (d[j] - d[i]) * (t[j] - t[i]);
// One response. t and d hold usable frames only; from = last frame before the stimulus, win = frames of the response window,
// to = last frame before the next stimulus.
function shape(t, d, from, win, to, usual, ended = to === t.length - 1) {
  let p = win[0];
  for (const i of win) if (d[i] > d[p]) p = i;
  const top = d[p], out = { p, top, t10: NaN, t50: NaN, t90: NaN, down: NaN, why: [] };
  const far = (i, j) => t[j] - t[i] > 3 * usual * (1 + 1e-9);
  const at = (i, j, v) => {
    if (far(i, j)) {
      if (!out.why.includes('Missing frames at a crossing')) out.why.push('Missing frames at a crossing');
      return NaN;
    }
    return between(t, d, i, j, v);
  };
  // 90 %: first time after the onset. 50 % and 10 %: last time before that, so that noise in the baseline does not count.
  let k = from;
  while (k < p && d[k] < 0.9 * top) k++;
  const up = f => {
    for (let i = k; i > from; i--) if (d[i] >= f * top && d[i - 1] < f * top) return at(i - 1, i, f * top);
    if (!out.why.includes('Already above 10 or 50 % at the onset')) out.why.push('Already above 10 or 50 % at the onset');
    return NaN;
  };
  out.t90 = up(0.9);
  out.t50 = up(0.5);
  out.t10 = up(0.1);
  let q = p + 1;
  while (q <= to && d[q] >= 0.5 * top) q++;
  if (q <= to) out.down = at(q - 1, q, 0.5 * top);
  else out.why.push('Did not fall to half before the ' + (ended ? 'recording ended' : 'next stimulus'));
  if (p === win[win.length - 1] && p < to && d[p + 1] > d[p]) out.why.push('Still rising at the end of the response window');
  return out;
}
// Mean dF/F0 of several trials, by frames from the onset. Uses the offsets that all trials share in baseline and response window.
// trials: { first, base, win, end, at } with frame numbers of the recording, at(frame) = dF/F0 or NaN.
function meanCurve(trials, time) {
  const shared = k => trials.map(r => new Set(Array.from(r[k]).map(i => i - r.first))).reduce((a, b) => new Set([...a].filter(o => b.has(o)))), base = shared('base'), win = shared('win');
  const out = { t: [], d: [], base: [], win: [] }, end = Math.min(...trials.map(r => r.end - r.first));
  for (let o = Math.min(...base); o <= end; o++) {
    const v = trials.map(r => r.at(r.first + o)).filter(Number.isFinite);
    if (v.length * 2 < trials.length || !v.length) continue;
    if (base.has(o)) out.base.push(out.t.length);
    if (win.has(o)) out.win.push(out.t.length);
    out.t.push(mean(trials.map(r => time[r.first + o] - time[r.first])));
    out.d.push(mean(v));
  }
  return out;
}
function run(input) {
  const q = input.params, { time, timeUnit, curves, stimuli } = input.traces, u = timeUnit === 's' ? 's' : 'frames';
  const mine = curves.filter(c => c.channel === q.ch && !c.background), n = Math.max(1, 2 * Math.round((q.smooth - 1) / 2) + 1);
  if (!mine.length) throw Error('Draw at least one region that is not background.');
  if (!stimuli.length) throw Error('This needs at least one stimulus. Mark it on the plot, or choose the recorded signal under Stimulus.');
  const usual = median(Array.from(time).slice(1).map((v, i) => v - time[i]).filter(Number.isFinite));
  if (!(usual > 0)) throw Error('The times of the frames are not usable.');
  const name = s => s.name + (s.concentration ? ' ' + s.concentration : ''), rows = [], plots = [];
  const whole = q.by === 'Mean curve of each stimulus', many = whole || stimuli.length > 12;
  let coarse = 0, short = 0, falls = 0;
  for (const c of mine) {
    const idx = [];
    c.corrected.forEach((v, i) => { if (Number.isFinite(v) && Number.isFinite(time[i])) idx.push(i); });
    const t = idx.map(i => time[i]), F = smooth(idx.map(i => c.corrected[i]), n), where = new Map(idx.map((v, i) => [v, i])), series = [], groups = new Map();
    // one curve d (dF/F0 in %) on times t; from the stimulus onset, or from the start of the recording with start = its onset
    const measure = (k, t, d, base, win, to, start, ended) => {
      const sd = spread(base.map(i => d[i])), hi = Math.max(...win.map(i => d[i])), lo = Math.min(...win.map(i => d[i]));
      const sign = q.way === 'Increase' ? 1 : q.way === 'Decrease' ? -1 : hi >= -lo ? 1 : -1, g = d.map(v => sign * v), top = Math.max(...win.map(i => g[i]));
      if (!(top > 0) || !(top >= q.sd * sd) || top < q.least) return rows.push([...k, sign * top, sd, ...Array(7).fill(NaN), u, 'No clear response']);
      const r = shape(t, g, base[base.length - 1], win, to, usual, ended), rise = r.t90 - r.t10, fall = r.down - t[r.p];
      if (rise < 2 * usual) coarse++;
      if (Number.isFinite(fall)) falls++;
      if (fall < 2 * usual) short++;
      rows.push([...k, sign * r.top, sd, t[r.p] - start, rise, r.t50 - start, fall, r.down - r.t50, r.t10 - start, r.down - start, u, r.why.join('; ') || 'ok']);
    };
    stimuli.forEach((s, k) => {
      const use = l => Array.from(l).map(i => where.get(i)).filter(i => i !== undefined), base = use(s.baseline), win = use(s.response), start = time[s.first];
      const id = [c.region, name(s), s.trial], bad = why => whole || rows.push([...id, ...Array(9).fill(NaN), u, why]);
      if (whole && !groups.has(name(s))) groups.set(name(s), []);
      if (base.length < 3) return bad('Fewer than 3 baseline frames');
      if (!win.length) return bad('No frames in the response window');
      const F0 = mean(base.map(i => F[i]));
      if (!(F0 > 0)) return bad('F0 is not above zero: check the background');
      // dF/F0 (%) = 100 (F - F0) / F0
      const dff = F.map(v => 100 * (v - F0) / F0), next = stimuli.reduce((m, x) => x.first > s.last ? Math.min(m, x.first) : m, Infinity);
      let to = t.length - 1;
      while (to > 0 && idx[to] >= next) to--;
      if (many) {
        if (!groups.has(name(s))) groups.set(name(s), []);
        groups.get(name(s)).push({ first: s.first, base: s.baseline, win: s.response, end: Math.min(next - 1, time.length - 1), next, at: i => where.has(i) ? dff[where.get(i)] : NaN });
      } else series.push({ name: name(s) + ', trial ' + s.trial, x: t.slice(base[0], to + 1).map(v => v - start), y: dff.slice(base[0], to + 1) });
      if (!whole) measure(id, t, dff, base, win, to, start);
    });
    for (const [k, trials] of groups) {
      const m = trials.length ? meanCurve(trials, time) : { base: [], win: [] }, id = [c.region, k, 'mean of ' + trials.length];
      if (m.t && series.length < 60) series.push({ name: k, x: m.t, y: m.d });
      if (!whole) continue;
      if (m.base.length < 3 || !m.win.length) rows.push([...id, ...Array(9).fill(NaN), u, 'No usable trials']);
      else measure(id, m.t, m.d, m.base, m.win, m.t.length - 1, 0, !trials.some(r => r.next < Infinity));
    }
    if (plots.length < 12 && series.length) plots.push({
      title: c.region + ': responses lined up at the onset',
      xLabel: 'Time from stimulus onset (' + u + ')',
      yLabel: 'ΔF/F0 (%)',
      kind: 'line',
      series
    });
  }
  // one line per region and stimulus: mean of the trials that have the value
  const groups = new Map(), sums = [];
  for (const r of rows) {
    const k = JSON.stringify([r[0], r[1]]);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  for (const g of groups.values()) {
    const v = i => g.map(r => r[i]).filter(Number.isFinite), yes = g.filter(r => Number.isFinite(r[5])), avg = i => mean(yes.map(r => r[i]).filter(Number.isFinite));
    sums.push([g[0][0], g[0][1], g.length, yes.length, avg(3), avg(6), v(6).length, avg(7), avg(8), v(8).length, avg(9), u]);
  }
  return {
    used: [{ name: 'Usual time between frames (' + u + ')', value: usual }, { name: 'Frames averaged', value: n }],
    notes: [
      sums.reduce((a, r) => a + r[3], 0) + ' of ' + rows.length + ' responses were clear enough to measure. Times start at the first frame of the stimulus. If the stimulus reaches the tissue later, that travel time is part of the time to half of the peak, but not of the rise, decay and width.',
      'These are times of the measured signal. In calcium imaging the indicator and the calcium itself are slower than the electrical activity, so compare only recordings with the same indicator, temperature and frame rate, and do not read them as membrane time constants.',
      ...(coarse ? [coarse + (coarse === 1 ? ' rise is' : ' rises are') + ' shorter than two frames (' + +(2 * usual).toPrecision(3) + ' ' + u + '). The recording is too slow to measure these: read them only as "faster than this".'] : []),
      'Bleaching makes a decay look faster. If the resting signal falls during the recording, correct the trend first.',
      ...(n > 1 ? ['The curves were averaged over ' + n + ' frames. This makes fast rises look slower.'] : []),
      ...(u === 's' ? [] : ['The file has no frame times, so all times are in frames.']),
      ...(short * 2 > falls ? [short + ' of ' + falls + ' half-decays are shorter than two frames. Often the peak is then a spike of noise, not the response. ' + (whole ? 'Average over frames, or use larger regions.' : 'Measure the mean curve of each stimulus, or average over frames.')] : []),
      ...(many ? ['The plots show the mean of the trials of each stimulus, as far as every trial reaches.'] : []),
      ...(mine.length > 12 ? ['Only the first 12 regions are plotted. The tables have all of them.'] : [])
    ],
    tables: [...(whole ? [] : [{
      name: 'Mean of trials',
      columns: ['region', 'stimulus', 'trials', 'clear_responses', 'peak_pct', 'rise_10_90', 'n_rise', 'onset_to_half_peak', 'half_decay', 'n_decay', 'width_at_half_peak', 'time_unit'],
      rows: sums
    }]), {
      name: whole ? 'Mean curve of each stimulus' : 'Every response',
      columns: ['region', 'stimulus', 'trial', 'peak_pct', 'baseline_sd_pct', 'time_to_peak', 'rise_10_90', 'onset_to_half_peak', 'half_decay', 'width_at_half_peak', 'onset_to_10_pct', 'onset_to_half_decay', 'time_unit', 'status'],
      rows
    }],
    plots
  };
}
// Straight ramps: F = 100 at rest, up to 200 within 2 s from the onset at 10 s, down to 100 again within 8 s; 10 frames a second.
function check() {
  const time = Array.from({ length: 400 }, (_, i) => i / 10), ramp = (s, t) => s + 100 * Math.max(0, Math.min((t - 10) / 2, 1 - (t - 12) / 8)), list = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const go = (f, more = {}, last = 400) => run({
    params: { ch: 0, way: 'Increase', sd: 3, least: 0, smooth: 1, ...more },
    traces: { time: time.slice(0, last), timeUnit: 's', stimuli: [{ name: 'a', concentration: '', trial: '1', first: 100, last: 120, baseline: list(50, 99), response: list(100, 150) }], curves: [{ region: 'r', background: false, channel: 0, corrected: Float64Array.from(time.slice(0, last), f) }] }
  }).tables[1].rows[0];
  const r = go(t => ramp(100, t)), d = go(t => 300 - ramp(100, t), { way: 'Decrease' }), cut = go(t => ramp(100, t), {}, 155), no = go(() => 100);
  return [
    { name: 'Peak: 100 above F0 = 100', got: r[3], expected: 100, tolerance: 1e-9 },
    { name: 'Rise 10-90 %: 80 % of 2 s', got: r[6], expected: 1.6, tolerance: 1e-9 },
    { name: 'Onset to half: 1 s', got: r[7], expected: 1, tolerance: 1e-9 },
    { name: 'Half-decay: half of 8 s', got: r[8], expected: 4, tolerance: 1e-9 },
    { name: 'Width: 1 s of rise and 4 s of decay', got: r[9], expected: 5, tolerance: 1e-9 },
    { name: 'A decrease: 100 below F0 = 200', got: d[3], expected: -50, tolerance: 1e-9 },
    { name: 'A decrease has the same half-decay', got: d[8], expected: 4, tolerance: 1e-9 },
    { name: 'No half-decay when the recording ends first (1 = none given)', got: +Number.isNaN(cut[8]), expected: 1, tolerance: 0 },
    { name: 'A flat curve has no response (1 = none given)', got: +(no[13] === 'No clear response'), expected: 1, tolerance: 0 }
  ];
}
