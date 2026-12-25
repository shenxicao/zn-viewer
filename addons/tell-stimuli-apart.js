/* ZN-ADDON
{
  "id": "tell-stimuli-apart",
  "name": "Tell two stimuli apart (ROC)",
  "version": "1.0.0",
  "api": 1,
  "purpose": "Can one response of a region tell which of two stimuli was given? Compares all trials of the two stimuli and gives the area under the ROC curve.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["ROC", "AUC", "discriminate", "discrimination", "distinguish", "tell", "apart", "selectivity", "selective", "tuning", "decode", "decoding", "stimulus", "stimuli", "odor", "compare", "trials", "preference"],
  "references": [
    "Hanley JA, McNeil BJ (1982) Radiology 143:29-36 (area under the ROC curve). doi:10.1148/radiology.143.1.7063747",
    "Britten KH, Shadlen MN, Newsome WT, Movshon JA (1992) J Neurosci 12:4745-4765 (ROC of single neurons). doi:10.1523/JNEUROSCI.12-12-04745.1992",
    "Benjamini Y, Hochberg Y (1995) J R Stat Soc B 57:289-300 (q values). doi:10.1111/j.2517-6161.1995.tb02031.x"
  ],
  "method": [
    "Each trial gives one number: the mean or the peak dF/F0 in its response window, with F0 = mean of its own baseline.",
    "AUC = share of all pairs of trials (one of each stimulus) in which stimulus 1 gave the larger number; equal numbers count half. 0.5 = cannot be told apart, 1 or 0 = always.",
    "p: the trials are divided between the two stimuli in every possible way, or in 10,000 random ways when there are more, and AUCs at least as far from 0.5 are counted.",
    "q is p corrected for the number of regions and stimulus pairs (Benjamini-Hochberg)."
  ],
  "tested": "AUC against scikit-learn, exact p against SciPy, q against SciPy, on computed trials with and without equal values",
  "checked": "independent",
  "needs": { "pixels": "none", "traces": true, "channels": 1, "regions": 1 },
  "inputs": [
    { "key": "ch", "label": "Channel", "type": "channel", "default": 0 },
    { "key": "value", "label": "Number for each trial", "type": "choice", "options": ["Mean of the response window", "Peak in the response window"], "default": "Mean of the response window", "help": "The mean is calmer with noisy curves. The peak is the largest change, up or down." },
    { "key": "conc", "label": "Concentrations are different stimuli", "type": "check", "default": true, "help": "Off: all trials with the same name are one stimulus." },
    { "key": "least", "label": "Fewest trials of each stimulus", "type": "number", "default": 4, "min": 2, "max": 1000, "step": 1, "help": "With 3 trials each, p cannot be below 0.1, however clear the difference. With 4 it can reach 0.029." }
  ]
}
*/
const mean = v => v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
// Ranks from 1; equal values share the mean of their ranks. Doubled, so that they are whole numbers.
function ranks(v) {
  const o = v.map((_, i) => i).sort((a, b) => v[a] - v[b]), r = Array(v.length);
  for (let i = 0; i < o.length;) {
    let j = i;
    while (j + 1 < o.length && v[o[j + 1]] === v[o[i]]) j++;
    for (let k = i; k <= j; k++) r[o[k]] = i + j + 2;
    i = j + 1;
  }
  return r;
}
// Random numbers that are the same on every computer and in every run (mulberry32).
function random(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function ways(n, k) {
  let c = 1;
  for (let i = 1; i <= k; i++) c = c * (n - k + i) / i;
  return Math.round(c);
}
// AUC and the p value of dividing the trials in another way.
function compare(a, b) {
  const n = a.length, m = b.length, R = ranks([...a, ...b]), S = R.slice(0, n).reduce((x, y) => x + y, 0);
  // Mann-Whitney: U = rank sum - n (n + 1) / 2, AUC = U / (n m); S is twice the rank sum
  const auc = (S / 2 - n * (n + 1) / 2) / (n * m), middle = n * (n + m + 1), far = Math.abs(S - middle), total = ways(n + m, n);
  let hit = 0, all = 0;
  if (total <= 200000) {
    const go = (i, left, s) => {
      if (!left) {
        all++;
        if (Math.abs(s - middle) >= far) hit++;
        return;
      }
      for (let k = i; k <= n + m - left; k++) go(k + 1, left - 1, s + R[k]);
    };
    go(0, n, 0);
    return { auc, p: hit / all, exact: true };
  }
  const rnd = random(1), pool = R.slice();
  for (all = 0; all < 10000; all++) {
    let s = 0;
    for (let i = 0; i < n; i++) {
      const j = i + Math.floor(rnd() * (pool.length - i)), v = pool[j];
      pool[j] = pool[i];
      pool[i] = v;
      s += v;
    }
    if (Math.abs(s - middle) >= far) hit++;
  }
  return { auc, p: (hit + 1) / (all + 1), exact: false };
}
// Benjamini-Hochberg: q = smallest p x m / rank among this and all larger p values.
function adjust(p) {
  const order = p.map((_, i) => i).filter(i => Number.isFinite(p[i])).sort((a, b) => p[b] - p[a]), m = order.length, q = p.map(() => NaN);
  let low = 1;
  order.forEach((i, k) => {
    low = Math.min(low, p[i] * m / (m - k));
    q[i] = low;
  });
  return q;
}
// ROC curve: for every limit, the share of trials at or above it, for stimulus 2 (x) and stimulus 1 (y).
function roc(a, b) {
  const x = [0], y = [0];
  for (const v of [...new Set([...a, ...b])].sort((p, q) => q - p)) {
    x.push(b.filter(w => w >= v).length / b.length);
    y.push(a.filter(w => w >= v).length / a.length);
  }
  return { x, y };
}
// The image area with every region in the color of its AUC: 1 red, 0.5 white, 0 blue.
function map(name, { width, height }, found, places) {
  const data = new Uint8Array(3 * width * height).fill(60);
  for (const [region, auc] of found) {
    const d = 2 * auc - 1, far = d > 0 ? [178, 24, 43] : [33, 102, 172];
    for (const p of places.get(region) || []) data.set(far.map(v => Math.round(255 + (v - 255) * Math.abs(d))), 3 * p);
  }
  return { name, width, height, data };
}
function run(input) {
  const q = input.params, { curves, stimuli } = input.traces, mine = curves.filter(c => c.channel === q.ch && !c.background), least = Math.max(2, Math.round(q.least));
  if (!mine.length) throw Error('Draw at least one region that is not background.');
  const name = s => s.name + (q.conc && s.concentration ? ' ' + s.concentration : ''), kinds = [...new Set(stimuli.map(name))];
  if (kinds.length < 2) throw Error('This compares two stimuli, but ' + (kinds.length ? 'all stimuli here have the same name.' : 'there is none here.') + ' Mark them on the plot, or name them under Stimulus.');
  if (kinds.length > 12) throw Error('There are ' + kinds.length + ' different stimuli. This add-on compares up to 12.');
  const trials = [], rows = [], plots = [], images = [], places = new Map((input.regions || []).map(r => [r.name, r.pixels]));
  for (const c of mine) for (const s of stimuli) {
    const good = l => Array.from(l).map(i => c.corrected[i]).filter(Number.isFinite), base = good(s.baseline), win = good(s.response), F0 = mean(base);
    // dF/F0 (%) = 100 (F - F0) / F0
    const d = win.map(v => 100 * (v - F0) / F0), ok = base.length >= 3 && win.length && F0 > 0;
    const v = !ok ? NaN : q.value[0] === 'M' ? mean(d) : d.reduce((a, b) => Math.abs(b) > Math.abs(a) ? b : a, 0);
    trials.push([c.region, name(s), s.trial, v, ok ? 'ok' : base.length < 3 ? 'Fewer than 3 baseline frames' : !win.length ? 'No frames in the response window' : 'F0 is not above zero: check the background']);
  }
  const of = (r, k) => trials.filter(t => t[0] === r && t[1] === k && Number.isFinite(t[3])).map(t => t[3]);
  let sampled = 0, smallest = Infinity;
  for (let i = 0; i < kinds.length; i++) for (let j = i + 1; j < kinds.length; j++) {
    const series = [], found = [];
    for (const c of mine) {
      const a = of(c.region, kinds[i]), b = of(c.region, kinds[j]), row = [c.region, kinds[i], kinds[j], a.length, b.length, mean(a), mean(b)];
      if (Math.min(a.length, b.length) < least) {
        rows.push([...row, NaN, '', NaN, 'Too few trials']);
        continue;
      }
      const r = compare(a, b);
      if (!r.exact) sampled++;
      smallest = Math.min(smallest, a.length, b.length);
      found.push([c.region, r.auc]);
      rows.push([...row, r.auc, r.auc === 0.5 ? 'neither' : r.auc > 0.5 ? kinds[i] : kinds[j], r.p, 'ok']);
      if (series.length < 12) series.push({ name: c.region, ...roc(a, b) });
    }
    if (found.length && places.size && images.length < 8) images.push(map(kinds[i] + ' or ' + kinds[j] + ': where they are told apart', input.image, found, places));
    if (series.length && plots.length < 12 && !(mine.length > 12 && places.size)) plots.push({
      title: 'ROC curves: ' + kinds[i] + ' or ' + kinds[j],
      xLabel: 'Share of ' + kinds[j] + ' trials above the limit',
      yLabel: 'Share of ' + kinds[i] + ' trials above the limit',
      kind: 'line',
      series: [...series, { name: 'Chance', x: [0, 1], y: [0, 1] }]
    });
  }
  const Q = adjust(rows.map(r => r[9])), done = rows.filter(r => r[10] === 'ok').length, few = Q.filter(v => v <= 0.05).length;
  return {
    used: [{ name: 'Number for each trial', value: q.value }, { name: 'Fewest trials of each stimulus', value: least }],
    notes: [
      done ? few + ' of ' + done + ' comparisons can be told apart (q up to 0.05). AUC 0.5 = like tossing a coin; 1 = stimulus 1 always gave the larger response; 0 = stimulus 2 always did.' : 'No comparison was made: every stimulus needs at least ' + least + ' trials in this recording. Trials in other files are not included.',
      'The two stimuli should alternate or come in random order. If one was always given first, bleaching or tiredness of the cells can look like a difference between stimuli.',
      'Trials of one recording show what this region can do in this animal. They are not independent animals.',
      ...(rows.length - done && done ? [rows.length - done + ' comparisons have fewer than ' + least + ' usable trials and were left out.'] : []),
      ...(smallest < 10 ? ['With fewer than about 10 trials of each stimulus the AUC is rough: one trial more can change it clearly.'] : []),
      ...(sampled ? ['For ' + sampled + ' comparisons p comes from 10,000 random divisions of the trials (fixed start value, so it is the same every time).'] : []),
      ...(images.length ? ['Maps: each region has the color of its AUC. Red = larger response to stimulus 1 (the first name), blue = to stimulus 2, white = cannot be told apart, gray = no value. The colors do not show whether q is small enough.'] : []),
      ...(mine.length > 12 ? [plots.length ? 'Only the first 12 regions are plotted. The tables have all of them.' : 'With more than 12 regions there are maps in place of ROC curves.'] : [])
    ],
    tables: [{
      name: 'Comparisons',
      columns: ['region', 'stimulus_1', 'stimulus_2', 'trials_1', 'trials_2', 'mean_1_pct', 'mean_2_pct', 'auc', 'larger_response_to', 'p', 'q', 'status'],
      rows: rows.map((r, i) => [...r.slice(0, 10), Q[i], r[10]])
    }, {
      name: 'Every trial',
      columns: ['region', 'stimulus', 'trial', q.value[0] === 'M' ? 'mean_dff_pct' : 'peak_dff_pct', 'status'],
      rows: trials
    }],
    plots,
    images
  };
}
function check() {
  // 1 to 4 against 5 to 8: every pair is won, 2 of 70 divisions are as extreme. 1 3 5 7 against 2 4 6 8: 6 of 16 pairs are won.
  const all = compare([5, 6, 7, 8], [1, 2, 3, 4]), mix = compare([1, 3, 5, 7], [2, 4, 6, 8]), same = compare([2, 2, 2], [2, 2, 2]), tie = compare([1, 2], [2, 3]);
  const stimuli = Array.from({ length: 8 }, (_, k) => ({ name: k % 2 ? 'b' : 'a', concentration: '', trial: String(k), first: 10 * k + 5, last: 10 * k + 9, baseline: [10 * k, 10 * k + 1, 10 * k + 2, 10 * k + 3], response: [10 * k + 5, 10 * k + 6] }));
  const y = Float64Array.from({ length: 80 }, (_, i) => i % 10 < 5 ? 200 : Math.floor(i / 10) % 2 ? 250 : 300);
  const r = run({ params: { ch: 0, value: 'Mean of the response window', conc: true, least: 4 }, traces: { time: Array.from(y, (_, i) => i), timeUnit: 's', stimuli, curves: [{ region: 'r', background: false, channel: 0, corrected: y }] } }).tables[0].rows[0];
  return [
    { name: 'AUC when all pairs are won', got: all.auc, expected: 1, tolerance: 0 },
    { name: 'p: 2 of 70 divisions', got: all.p, expected: 2 / 70, tolerance: 1e-12 },
    { name: 'AUC of 1 3 5 7 with 2 4 6 8: 6 of 16 pairs', got: mix.auc, expected: 6 / 16, tolerance: 1e-12 },
    { name: 'AUC of equal values', got: same.auc, expected: 0.5, tolerance: 0 },
    { name: 'AUC of 1 2 with 2 3: half a pair of 4', got: tie.auc, expected: 0.125, tolerance: 1e-12 },
    { name: 'Mean response to a: 100 on 200', got: r[5], expected: 50, tolerance: 1e-9 },
    { name: 'Mean response to b: 50 on 200', got: r[6], expected: 25, tolerance: 1e-9 },
    { name: 'AUC of a and b in curves', got: r[7], expected: 1, tolerance: 0 }
  ];
}
