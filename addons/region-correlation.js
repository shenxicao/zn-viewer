/* ZN-ADDON
{
  "id": "region-correlation",
  "name": "Regions active together",
  "version": "1.0.0",
  "api": 1,
  "purpose": "Compares the curves of every two regions over time and shows which ones go up and down together, as a heat map and a table of Pearson correlations.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["correlation", "correlated", "synchrony", "synchronous", "together", "coactive", "network", "functional", "connectivity", "pearson", "matrix", "heatmap", "similar", "regions", "cells", "population", "calcium"],
  "references": [
    "Cohen MR, Kohn A (2011) Nat Neurosci 14:811-819 (measuring and interpreting correlations). doi:10.1038/nn.2842",
    "Harris KD (2020) bioRxiv 2020.11.29.402719 (why slow curves correlate by chance, and time shifts). doi:10.1101/2020.11.29.402719",
    "Benjamini Y, Hochberg Y (1995) J R Stat Soc B 57:289-300 (q values). doi:10.1111/j.2517-6161.1995.tb02031.x"
  ],
  "method": [
    "Slow drift is removed from each curve by a straight line, unless switched off.",
    "Pearson r of the two curves over all frames used.",
    "Chance level: one curve is shifted in time against the other, with its end moved to the front, and r is calculated again for up to 500 shifts. p = (1 + shifts with an r at least as far from 0) / (1 + shifts).",
    "q is p corrected for the number of pairs (Benjamini-Hochberg)."
  ],
  "tested": "r, p and q against NumPy and SciPy on computed curves with drift, noise and missing frames",
  "checked": "independent",
  "needs": { "pixels": "none", "traces": true, "channels": 1, "regions": 2 },
  "inputs": [
    { "key": "ch", "label": "Channel", "type": "channel", "default": 0 },
    { "key": "part", "label": "Frames used", "type": "choice", "options": ["Whole recording", "Without stimuli and responses", "Only stimuli and responses"], "default": "Whole recording", "help": "Regions that answer the same stimulus correlate even when they are not connected. Leave these times out to look at activity without a stimulus." },
    { "key": "tail", "label": "Also leave out after each response (s)", "type": "number", "default": 10, "min": 0, "max": 100000, "step": 1, "when": { "key": "part", "is": "Without stimuli and responses" }, "help": "Responses often fall slowly after the response window. What is left of them would make regions look correlated. Without frame times this is a number of frames." },
    { "key": "drift", "label": "Slow drift", "type": "choice", "options": ["Remove a straight line", "Leave as it is"], "default": "Remove a straight line", "help": "Bleaching lowers all regions together and would make them look correlated." },
    { "key": "away", "label": "Smallest time shift (s; frames if no times)", "type": "number", "default": 10, "min": 0, "max": 100000, "step": 1, "help": "For the chance level. Longer than one response lasts, so that a shifted curve no longer overlaps with itself." }
  ]
}
*/
function median(v) {
  const s = Float64Array.from(v).sort(), n = s.length;
  return n ? (s[n - 1 >> 1] + s[n >> 1]) / 2 : NaN;
}
// Residuals of the least-squares line y = a + b t, or y minus its mean; then scaled to length 1.
function ready(t, y, line) {
  const n = y.length;
  let mt = 0, my = 0, tt = 0, ty = 0, s = 0;
  for (let i = 0; i < n; i++) {
    mt += t[i] / n;
    my += y[i] / n;
  }
  for (let i = 0; i < n; i++) {
    tt += (t[i] - mt) ** 2;
    ty += (t[i] - mt) * (y[i] - my);
  }
  const b = line && tt > 0 ? ty / tt : 0, z = new Float64Array(n);
  let size = 0;
  for (let i = 0; i < n; i++) {
    z[i] = y[i] - my - b * (t[i] - mt);
    s += z[i] * z[i];
    size += y[i] * y[i];
  }
  // what is left of a constant curve is only rounding error
  if (!(s > 1e-20 * size)) return null;
  s = Math.sqrt(s);
  for (let i = 0; i < n; i++) z[i] /= s;
  return z;
}
// With both curves centred and of length 1, Pearson r is the sum of the products. The second curve is shifted by k frames, in a circle.
function product(a, b, k) {
  const n = a.length;
  let s = 0;
  for (let i = 0, m = n - k; i < m; i++) s += a[i] * b[i + k];
  for (let i = n - k; i < n; i++) s += a[i] * b[i + k - n];
  return s;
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
// r = -1 blue, 0 white, 1 red
const color = r => !Number.isFinite(r) ? [150, 150, 150] : r >= 0 ? [255 - 77 * r, 255 - 231 * r, 255 - 212 * r] : [255 + 222 * r, 255 + 153 * r, 255 + 83 * r];
function run(input) {
  const q = input.params, { time, timeUnit, curves, stimuli } = input.traces, u = timeUnit === 's' ? 's' : 'frames', mine = curves.filter(c => c.channel === q.ch && !c.background);
  if (mine.length < 2) throw Error('Draw at least two regions that are not background.');
  if (mine.length > 300) throw Error('This add-on compares up to 300 regions.');
  if (q.part !== 'Whole recording' && !stimuli.length) throw Error('There is no stimulus. Choose "Whole recording", or mark the stimuli first.');
  const on = new Uint8Array(time.length);
  for (const s of stimuli) {
    for (let i = s.first; i <= s.last; i++) on[i] = 1;
    let end = s.last;
    for (const i of s.response) {
      on[i] = 1;
      end = Math.max(end, i);
    }
    // the slow end of the response
    if (q.part[0] === 'W' && q.part !== 'Whole recording') for (let i = end + 1; i < time.length && time[i] - time[end] <= q.tail; i++) on[i] = 1;
  }
  const pick = Array.from(time, (_, i) => i).filter(i => q.part === 'Whole recording' || (q.part[0] === 'O') === !!on[i]);
  // the same frames for all pairs: only those in which every region has a value
  const empty = mine.filter(c => pick.filter(i => Number.isFinite(c.corrected[i])).length < pick.length / 2), live = mine.filter(c => !empty.includes(c));
  if (live.length < 2) throw Error('Fewer than two regions have values in at least half of the frames used.');
  const idx = pick.filter(i => Number.isFinite(time[i]) && live.every(c => Number.isFinite(c.corrected[i]))), n = idx.length, t = idx.map(i => time[i]);
  if (n < 20) throw Error('Only ' + n + ' frames can be used. At least 20 are needed.');
  const usual = median(Array.from(time).slice(1).map((v, i) => v - time[i]).filter(Number.isFinite));
  if (!(usual > 0)) throw Error('The times of the frames are not usable.');
  const z = live.map(c => ready(t, idx.map(i => c.corrected[i]), q.drift !== 'Leave as it is')), N = live.length, pairs = N * (N - 1) / 2;
  // shifts from the smallest one to its mirror image, evenly spread, fewer when there are very many regions
  const first = Math.max(1, Math.ceil(q.away / usual - 1e-9)), room = n - 2 * first + 1, most = Math.max(99, Math.min(500, Math.floor(5e9 / (pairs * n)))), shifts = [];
  if (room > 0) for (let i = 0, m = Math.min(room, most); i < m; i++) shifts.push(first + Math.floor(i * room / m));
  const chance = shifts.length >= 19, list = [], R = Array.from({ length: N }, () => Array(N).fill(NaN));
  for (let i = 0; i < N; i++) {
    if (z[i]) R[i][i] = 1;
    for (let j = i + 1; j < N; j++) {
      let r = NaN, p = NaN;
      if (z[i] && z[j]) {
        r = Math.max(-1, Math.min(1, product(z[i], z[j], 0)));
        if (chance) {
          let far = 1;
          for (const k of shifts) if (Math.abs(product(z[i], z[j], k)) >= Math.abs(r) - 1e-12) far++;
          p = far / (shifts.length + 1);
        }
      }
      R[i][j] = R[j][i] = r;
      list.push([live[i].region, live[j].region, r, p]);
    }
  }
  const Q = adjust(list.map(l => l[3])), rows = list.map((l, i) => [...l, Q[i], n]).sort((a, b) => (Number.isFinite(b[2]) ? b[2] : -9) - (Number.isFinite(a[2]) ? a[2] : -9)), few = rows.filter(r => r[4] <= 0.05).length;
  const size = Math.max(4, Math.min(48, Math.floor(480 / N))), W = N * size, data = new Uint8Array(W * W * 3);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) data.set(color(R[Math.floor(y / size)][Math.floor(x / size)]).map(Math.round), 3 * (y * W + x));
  const avg = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : NaN;
  return {
    used: [{ name: 'Frames used', value: n }, { name: 'Smallest time shift (frames)', value: first }, { name: 'Time shifts tried', value: chance ? shifts.length : 0 }],
    notes: [
      'Heat map: red = go up and down together (r = 1), white = unrelated (0), blue = opposite (-1), gray = no value. Regions are in the order of the table "Matrix", from the top and from the left.',
      chance ? few + ' of ' + rows.length + ' pairs differ from what time shifts give by chance (q up to 0.05). This level is approximate: it assumes that activity is alike throughout the recording. A shared stimulus that comes only once or twice breaks this assumption.' : 'The recording is too short for a chance level, so p and q are empty. Record longer or choose a smaller time shift.',
      'Correlated does not mean connected. A shared stimulus, movement, focus changes, light from neighbouring regions and bleaching also make curves go together. Correct movement first and subtract the background.',
      'Calcium signals last much longer than spikes, so this shows activity that is shared over seconds, not spikes at the same moment.',
      ...(n < pick.length ? [pick.length - n + ' frames were left out because a region has no value there.'] : []),
      ...(q.part === 'Without stimuli and responses' ? ['If responses last longer than the time left out after them, their slow end still makes regions look correlated. Look at the curves and leave out more if needed.'] : []),
      ...(q.part !== 'Whole recording' ? ['The frames used are not one unbroken stretch. The pieces were joined for the straight line and the time shifts.'] : []),
      ...(empty.length ? ['Left out, because more than half of their frames have no value: ' + empty.map(c => c.region).join(', ') + '.'] : []),
      ...(z.some(v => !v) ? ['Without r, because the curve does not change: ' + live.filter((_, i) => !z[i]).map(c => c.region).join(', ') + '.'] : [])
    ],
    images: [{ name: 'Correlation of the regions', width: W, height: W, data }],
    tables: [{
      name: 'Mean for each region',
      columns: ['region', 'mean_r_with_others', 'most_similar_region', 'its_r'],
      rows: live.map((c, i) => {
        const o = R[i].map((r, j) => [r, j]).filter(x => x[1] !== i && Number.isFinite(x[0])), best = o.reduce((a, b) => !a || b[0] > a[0] ? b : a, null);
        return [c.region, avg(o.map(x => x[0])), best ? live[best[1]].region : '', best ? best[0] : NaN];
      })
    }, {
      name: 'Pairs',
      columns: ['region_1', 'region_2', 'pearson_r', 'p_time_shift', 'q', 'frames'],
      rows
    }, ...(N < 200 ? [{ name: 'Matrix', columns: ['region', ...live.map(c => c.region)], rows: live.map((c, i) => [c.region, ...R[i]]) }] : [])]
  };
}
// Short curves with an r worked out by hand, and sines whose correlation is known.
function check() {
  const go = (list, more = {}) => run({
    params: { ch: 0, part: 'Whole recording', tail: 0, drift: 'Leave as it is', away: 3, ...more },
    traces: { time: list[0].map((_, i) => i), timeUnit: 's', stimuli: [], curves: list.map((y, i) => ({ region: 'r' + i, background: false, channel: 0, corrected: Float64Array.from(y) })) }
  }).tables[1].rows;
  const find = (rows, a, b) => rows.find(r => r[0] === a && r[1] === b), wave = (shift, slope = 0) => Array.from({ length: 200 }, (_, i) => 100 + slope * i + 10 * Math.sin(2 * Math.PI * (i / 40 - shift)));
  // x = 1 2 3 4, y = 1 3 2 4, repeated: covariance 1, variances 1.25, so r = 0.8
  const four = [1, 2, 3, 4], other = [1, 3, 2, 4], five = l => [...l, ...l, ...l, ...l, ...l], a = go([five(four), five(other)]);
  const s = go([wave(0), wave(1 / 6), wave(0.5), wave(0.25)]), d = go([wave(0, -1), wave(0.25, -1)]);
  const q = adjust([0.01, 0.04, 0.03, 0.005]);
  return [
    { name: 'r of 1 2 3 4 with 1 3 2 4', got: a[0][2], expected: 0.8, tolerance: 1e-12 },
    { name: 'Sines a sixth of a period apart: cos 60', got: find(s, 'r0', 'r1')[2], expected: 0.5, tolerance: 1e-9 },
    { name: 'Opposite sines', got: find(s, 'r0', 'r2')[2], expected: -1, tolerance: 1e-9 },
    { name: 'Sines a quarter of a period apart', got: find(s, 'r0', 'r3')[2], expected: 0, tolerance: 1e-9 },
    { name: 'A shared fall alone gives a high r (1 = above 0.9)', got: +(d[0][2] > 0.9), expected: 1, tolerance: 0 },
    { name: 'q of 0.01 among 0.005, 0.01, 0.03, 0.04', got: q[0], expected: 0.02, tolerance: 1e-12 },
    { name: 'q of 0.03 among them', got: q[2], expected: 0.04, tolerance: 1e-12 }
  ];
}
