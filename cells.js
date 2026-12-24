// addons/positive-cells.js, version 1.0.0, copied without changes by tools/build_cells.py.
window.positiveCells = (() => {
/* ZN-ADDON
{
  "id": "positive-cells",
  "name": "Percentage of positive cells",
  "version": "1.0.0",
  "api": 1,
  "purpose": "Counts how many cells are positive for a marker, or for two markers, from the mean brightness of each cell and a cutoff. Cells are your regions (drawn, or imported from Cellpose, StarDist or ImageJ) or nuclei found in a stain.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": [
    "positive",
    "cells",
    "percentage",
    "percent",
    "fraction",
    "labeled",
    "labelled",
    "marker",
    "classify",
    "double",
    "colabeled",
    "co-labeled",
    "proliferation",
    "ki67",
    "edu",
    "c-fos",
    "cfos",
    "antibody",
    "staining",
    "immunofluorescence",
    "transfection",
    "efficiency",
    "count",
    "nuclei"
  ],
  "references": [
    "Otsu N (1979) IEEE Trans Syst Man Cybern 9:62-66 (threshold). doi:10.1109/TSMC.1979.4310076"
  ],
  "method": [
    "Value of a cell = mean brightness inside it - background.",
    "A cell is positive when this value is above the cutoff, typed or found by Otsu's method over all cells.",
    "Percentage = positive cells / all cells."
  ],
  "tested": "Cells, means, cutoffs and percentages against SciPy and scikit-image on a computed image",
  "checked": "independent",
  "needs": {
    "pixels": "frame",
    "channels": 1,
    "regions": 0
  },
  "inputs": [
    {"key": "cells", "label": "Cells are", "type": "choice", "options": ["The regions drawn or imported", "Nuclei found in a stain"], "default": "The regions drawn or imported"},
    {"key": "nuc", "label": "Nuclear stain", "type": "channel", "default": 0, "when": {"key": "cells", "is": "Nuclei found in a stain"}},
    {"key": "sigma", "label": "Smoothing (pixels)", "type": "number", "default": 1.5, "min": 0, "max": 20, "step": 0.5, "help": "Used only to find the nuclei", "when": {"key": "cells", "is": "Nuclei found in a stain"}},
    {"key": "small", "label": "Smallest nucleus (pixels)", "type": "number", "default": 50, "min": 1, "step": 1, "when": {"key": "cells", "is": "Nuclei found in a stain"}},
    {"key": "a", "label": "Marker", "type": "channel", "default": 0},
    {"key": "cut", "label": "Cutoff", "type": "choice", "options": ["Typed value", "Otsu between cells"], "default": "Typed value", "help": "A cell is positive when its mean minus the background is above the cutoff. Best: take the value from a control without the antibody or the marker and type it for all images. Otsu always makes two groups, even when all cells are alike."},
    {"key": "level", "label": "Cutoff for the marker", "type": "number", "default": 200, "help": "Mean of the cell minus the background, in raw pixel values", "when": {"key": "cut", "is": "Typed value"}},
    {"key": "two", "label": "Compare with a second marker", "type": "check", "default": false, "help": ""},
    {"key": "b", "label": "Second marker", "type": "channel", "default": 1, "when": {"key": "two", "is": true}},
    {"key": "level2", "label": "Cutoff for the second marker", "type": "number", "default": 200, "help": "Used when the cutoff is typed", "when": {"key": "two", "is": true}},
    {"key": "bg", "label": "Background", "type": "choice", "options": ["Darkest 2% of the image", "Regions ticked bkg", "None"], "default": "Darkest 2% of the image"}
  ]
}
*/
// Gaussian filter with mirrored edges, cut at 4 sigma, as in SciPy.
function smooth(P, w, h, sigma) {
  if (!(sigma > 0)) return Float64Array.from(P);
  // weights exp(-x^2 / (2 sigma^2)), divided by their sum; a Gaussian in 2D is one pass along y, then one along x
  const R = Math.floor(4 * sigma + 0.5), g = [];
  let sum = 0;
  for (let i = -R; i <= R; i++) {
    const v = Math.exp(-i * i / (2 * sigma * sigma));
    g.push(v);
    sum += v;
  }
  const along = (src, vertical) => {
    const out = new Float64Array(w * h),
      n = vertical ? h : w,
      m = vertical ? w : h,
      s = vertical ? w : 1,
      l = vertical ? 1 : w;
    const at = Int32Array.from({ length: n + 2 * R }, (_, i) => {
      // mirrored edges: d c b a | a b c d | d c b a
      let p = (i - R) % (2 * n);
      if (p < 0) p += 2 * n;
      return p < n ? p : 2 * n - 1 - p;
    });
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      let v = 0;
      for (let d = 0; d < g.length; d++) v += g[d] * src[j * l + at[i + d] * s];
      out[j * l + i * s] = v / sum;
    }
    return out;
  };
  return along(along(P, true), false);
}
// Otsu's threshold on 256 equal bins between the smallest and largest value; the centre of the best bin.
function otsu(v) {
  let lo = Infinity, hi = -Infinity;
  for (const x of v) {
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  if (!(hi > lo)) return lo;
  // histogram; c(i) is the value at the center of bin i
  const n = 256, H = new Float64Array(n), s = (hi - lo) / n, c = i => lo + (i + 0.5) * s;
  for (const x of v) H[Math.min(n - 1, Math.floor((x - lo) / s))]++;
  let all = 0;
  for (let i = 0; i < n; i++) all += H[i] * c(i);
  let a = 0, m = 0, best = -1, at = 0;
  for (let i = 0; i < n - 1; i++) {
    a += H[i];
    m += H[i] * c(i);
    const b = v.length - a;
    if (!a || !b) continue;
    // between-class variance n1 n2 (mean1 - mean2)^2; the threshold is the bin where it is largest
    const d = a * b * (m / a - (all - m) / b) ** 2;
    if (d > best) {
      best = d;
      at = i;
    }
  }
  return c(at);
}
// Connected groups of pixels for which test(i) is true, numbered from 1 in reading order.
function groups(w, h, test, eight) {
  const L = new Int32Array(w * h), list = [], stack = [];
  for (let i = 0; i < L.length; i++) {
    if (L[i] || !test(i)) continue;
    // flood fill: take a pixel, add its neighbors that also pass the test, until none is left
    const id = list.length + 1, px = [];
    let edge = false;
    L[i] = id;
    stack.push(i);
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p - x) / w;
      px.push(p);
      if (!x || !y || x === w - 1 || y === h - 1) edge = true;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if (!eight && a && b) continue;
        const X = x + a, Y = y + b;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const q = Y * w + X;
        if (!L[q] && test(q)) {
          L[q] = id;
          stack.push(q);
        }
      }
    }
    list.push({ px, edge });
  }
  return { L, list };
}
function percentile(v, p) {
  // position p/100 x (n - 1) in the sorted values, linear between its two neighbors
  const s = Float64Array.from(v).sort(), k = (s.length - 1) * p / 100, i = Math.floor(k);
  return s[i] + (k - i) * (s[Math.min(s.length - 1, i + 1)] - s[i]);
}
function run(input) {
  const q = input.params,
    { width: w, height: h } = input.image,
    mean = (P, l) => {
      let s = 0;
      for (const i of l) s += P[i];
      return s / l.length;
    },
    own = q.cells === 'The regions drawn or imported',
    used = [],
    regions = input.regions.filter(r => !r.background && r.pixels.length),
    bkg = input.regions.filter(r => r.background && r.pixels.length);
  let cells, cut = 0, tiny = 0;
  if (q.two && !(q.b < input.pixels.length)) throw Error('This image has no second channel to compare with.');
  if (q.two && q.a === q.b) throw Error('Choose two different markers.');
  if (q.bg === 'Regions ticked bkg' && !bkg.length) throw Error('There is no region ticked bkg. Draw one without cells, or choose another background.');
  if (own) {
    if (!regions.length) throw Error('There are no regions. Draw or import the cells, or let nuclei be found in a stain.');
    cells = regions.map(r => ({ name: r.name, px: r.pixels }));
  } else {
    // nuclei: smoothed stain above Otsu's threshold, holes filled, small and cut ones dropped
    const F = smooth(input.pixels[q.nuc], w, h, q.sigma),
      limit = otsu(F),
      on = Uint8Array.from(F, v => v > limit ? 1 : 0);
    used.push({ name: 'Threshold of the smoothed nuclear stain', value: limit });
    for (const g of groups(w, h, i => !on[i], false).list) if (!g.edge) for (const i of g.px) on[i] = 1;
    cells = groups(w, h, i => on[i], true).list.filter(g => {
      if (g.px.length < q.small) {
        tiny++;
        return false;
      }
      if (g.edge) {
        cut++;
        return false;
      }
      return true;
    }).map((g, i) => ({ name: 'Nucleus ' + (i + 1), px: g.px }));
    if (!cells.length) throw Error('No nuclei were found.');
  }
  const marks = [[q.a, q.level, 'marker'], ...(q.two ? [[q.b, q.level2, 'second marker']] : [])].map(([c, typed, name]) => {
    const P = input.pixels[c],
      back = q.bg === 'None' ? 0 : q.bg === 'Regions ticked bkg' ? bkg.reduce((s, r) => s + mean(P, r.pixels), 0) / bkg.length : percentile(P, 2),
      // value of a cell = its mean - background; positive when it is above the cutoff
      v = cells.map(k => mean(P, k.px) - back);
    if (q.cut !== 'Typed value' && cells.length < 10) throw Error('Otsu needs at least 10 cells. Type a cutoff instead.');
    const limit = q.cut === 'Typed value' ? typed : otsu(v);
    used.push({ name: 'Background of the ' + name, value: back }, { name: 'Cutoff of the ' + name, value: limit });
    return { v, limit, pos: v.map(x => x > limit) };
  });
  const [A, B] = marks,
    n = cells.length,
    pct = k => 100 * k / n,
    count = f => cells.filter((_, i) => f(i)).length,
    sum = [['Marker positive', count(i => A.pos[i])], ['Marker negative', count(i => !A.pos[i])]];
  if (B) sum.push(['Second marker positive', count(i => B.pos[i])], ['Both positive', count(i => A.pos[i] && B.pos[i])], ['Marker only', count(i => A.pos[i] && !B.pos[i])], ['Second marker only', count(i => !A.pos[i] && B.pos[i])], ['Neither', count(i => !A.pos[i] && !B.pos[i])]);
  const P = input.pixels[q.a];
  const lo = percentile(P, 0.5),
    hi = Math.max(lo + 1e-9, percentile(P, 99.8)),
    data = new Uint8Array(w * h * 3),
    paint = (i, c) => { for (let k = 0; k < 3; k++) data[3 * i + k] = c[k]; };
  for (let i = 0; i < P.length; i++) {
    const v = Math.max(0, Math.min(255, 255 * (P[i] - lo) / (hi - lo)));
    paint(i, [v, v, v]);
  }
  cells.forEach((k, j) => {
    const s = new Set(k.px),
      a = A.pos[j],
      b = B?.pos[j],
      c = a && b ? [255, 210, 0] : a ? [0, 230, 110] : b ? [255, 70, 220] : [90, 130, 255];
    for (const i of k.px) {
      const x = i % w;
      if (!x || x === w - 1 || !s.has(i - 1) || !s.has(i + 1) || !s.has(i - w) || !s.has(i + w)) paint(i, c);
    }
  });
  const order = A.v.map((x, i) => i).sort((x, y) => A.v[x] - A.v[y]),
    rank = order.map((_, i) => i + 1),
    plots = B ? [{
      title: 'Every cell',
      xLabel: 'Marker',
      yLabel: 'Second marker',
      kind: 'points',
      series: [{ name: 'cells', x: A.v, y: B.v }]
    }] : [{
      title: 'Cells from dim to bright',
      xLabel: 'Cell',
      yLabel: 'Mean minus background',
      kind: 'line',
      series: [{ name: 'cells', x: rank, y: order.map(i => A.v[i]) }, { name: 'cutoff', x: [1, n], y: [A.limit, A.limit] }]
    }];
  const left = [tiny && tiny + ' too small', cut && cut + ' cut by the image edge'].filter(Boolean);
  return {
    used,
    plots,
    notes: [sum[0][1] + ' of ' + n + ' cells are positive (' + pct(sum[0][1]).toFixed(1) + '%).' + (left.length ? ' Left out: ' + left.join(', ') + '.' : ''), 'Positive = mean of the raw pixels of the cell minus the background is above the cutoff.' + (q.cut === 'Typed value' ? '' : ' Otsu always divides the cells into two groups, also when all are positive or all are negative, and gives each image its own cutoff. Look at the plot, and use a typed cutoff to compare images.'), 'Outlines: green positive, blue negative' + (B ? ', magenta second marker only, yellow both' : '') + '. Cells of one animal or dish are not independent: compare percentages per animal or dish.'],
    tables: [{
      name: 'Summary',
      columns: ['group', 'cells', 'of', 'percent'],
      rows: sum.map(([g, k]) => [g, k, n, pct(k)])
    }, {
      name: 'Cells',
      columns: ['cell', 'x_px', 'y_px', 'pixels', 'marker_minus_background', 'marker_positive', ...(B ? ['second_minus_background', 'second_positive'] : [])],
      rows: cells.map((k, i) => {
        let x = 0, y = 0;
        for (const p of k.px) {
          x += p % w;
          y += Math.floor(p / w);
        }
        return [k.name, x / k.px.length + 0.5, y / k.px.length + 0.5, k.px.length, A.v[i], A.pos[i] ? 'yes' : 'no', ...(B ? [B.v[i], B.pos[i] ? 'yes' : 'no'] : [])];
      })
    }],
    images: [{ name: 'Positive and negative cells', width: w, height: h, data }]
  };
}
// Four square cells; marker 500, 500, 100, 100 and second marker 500, 100, 500, 100 over a background of 50.
function check() {
  const w = 80,
    h = 20,
    A = new Uint16Array(w * h).fill(50),
    B = new Uint16Array(w * h).fill(50),
    regions = [[500, 500], [500, 100], [100, 500], [100, 100]].map(([a, b], k) => {
      const px = [];
      for (let y = 5; y < 13; y++) for (let x = 5 + 20 * k; x < 13 + 20 * k; x++) {
        const i = y * w + x;
        A[i] = a;
        B[i] = b;
        px.push(i);
      }
      return { name: 'c' + k, background: false, pixels: px };
    });
  const base = {
      nuc: 0,
      sigma: 0,
      small: 10,
      a: 0,
      b: 1,
      cut: 'Typed value',
      level: 200,
      level2: 200,
      two: true,
      bg: 'Darkest 2% of the image'
    },
    go = p => run({ params: { ...base, ...p }, image: { width: w, height: h }, pixels: [A, B], regions }).tables,
    t = go({ cells: 'The regions drawn or imported' }),
    u = go({ cells: 'Nuclei found in a stain', two: false }),
    eq = (name, got, expected) => ({ name, got, expected, tolerance: 1e-9 });
  return [eq('Positive', t[0].rows[0][3], 50), eq('Both positive', t[0].rows[3][3], 25), eq('Neither', t[0].rows[6][3], 25), eq('Mean 500 - 50', t[1].rows[0][4], 450), eq('Two bright nuclei found in the stain', u[1].rows.length, 2)];
}

return run;
})();
// centers of the computed cells, and whether each one carries the marker (1) or not (0)
window.cellTruth = [[85.2,267.5,1],[66.5,111.2,1],[195.2,49.7,1],[244.3,20.2,1],[47.5,87.1,1],[138.3,142.2,1],[87.3,68.7,1],[267.5,261.3,1],[36.4,264.9,1],[247.8,126.4,1],[227.3,192.8,1],[176.7,129.3,1],[64.1,224.0,1],[160.0,165.8,1],[214.2,268.2,1],[254.8,150.5,1],[199.4,181.0,1],[253.1,201.6,1],[199.6,100.8,1],[156.1,51.3,1],[227.7,244.7,0],[69.0,21.4,0],[208.4,223.2,0],[125.6,21.2,0],[146.5,243.2,0],[40.0,38.8,0],[142.5,280.4,0],[221.1,133.0,0],[167.4,30.8,0],[30.2,124.6,0],[29.4,190.6,0],[170.4,276.5,0],[72.4,177.4,0],[238.6,268.8,0],[280.4,199.3,0],[96.9,230.7,0],[235.6,94.4,0],[182.9,206.9,0],[174.8,84.7,0],[142.6,194.0,0],[275.8,98.5,0],[99.2,121.7,0],[92.7,154.7,0],[34.5,234.4,0],[223.5,47.4,0],[126.5,76.4,0],[274.3,40.8,0],[61.8,143.4,0],[21.3,61.8,0],[117.0,212.0,0],[209.6,25.8,0],[26.5,163.3,0]];
