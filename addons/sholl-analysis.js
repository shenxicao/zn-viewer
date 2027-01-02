/* ZN-ADDON
{
  "id": "sholl-analysis",
  "name": "Sholl analysis",
  "version": "1.0.3",
  "numbersSince": "1.0.3",
  "changes": "The first circle now lies outside the cell body and its blurred edge. Before, it ran along the outline of the body and could count it as crossings, which could also change the most crossings and the critical radius. The later circles are moved outward by the same distance.",
  "api": 1,
  "purpose": "Counts how often the branches of a cell cross circles of growing size around its cell body. Draw a region on each cell body first.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": [
    "sholl",
    "branching",
    "branch",
    "dendrite",
    "dendrites",
    "neurite",
    "neurites",
    "arbor",
    "arborization",
    "neuron",
    "microglia",
    "astrocyte",
    "morphology",
    "complexity",
    "intersections",
    "circles",
    "radius",
    "process",
    "processes",
    "trachea",
    "vessel"
  ],
  "references": [
    "Sholl DA (1953) J Anat 87:387-406",
    "Ferreira TA, Blackman AV, Oyrer J, et al. (2014) Nat Methods 11:982-984 (Sholl analysis of images). doi:10.1038/nmeth.3125",
    "Otsu N (1979) IEEE Trans Syst Man Cybern 9:62-66 (threshold). doi:10.1109/TSMC.1979.4310076"
  ],
  "method": [
    "The branches are the pixels above a threshold that are connected to the cell body.",
    "Around the center of the cell body, circles of growing radius are walked in steps of about half a pixel. Every unbroken run on a branch is one crossing."
  ],
  "tested": "Every crossing against a separate NumPy and scikit-image version on a computed branching cell, and a star with a known number of arms",
  "checked": "independent",
  "needs": {
    "pixels": "frame",
    "channels": 1,
    "regions": 1
  },
  "inputs": [
    {"key": "ch", "label": "Channel", "type": "channel", "default": 0},
    {"key": "sigma", "label": "Smoothing (pixels)", "type": "number", "slider": [0,8], "more": true, "default": 1, "min": 0, "max": 20, "step": 0.5, "help": "Gaussian sigma, before the threshold"},
    {"key": "method", "label": "Threshold", "type": "choice", "options": ["Otsu", "Typed value"], "default": "Otsu", "help": "Otsu often misses thin, dim branches. Look at the picture and type a lower value if needed; use the same one for all cells you compare."},
    {"key": "level", "label": "Threshold value", "type": "number", "histogram": "ch", "default": 500, "when": {"key": "method", "is": "Typed value"}},
    {"key": "step", "label": "Step between circles (um; pixels if no scale)", "type": "number", "slider": [1,50], "default": 5, "min": 0.1, "max": 10000, "step": 0.1},
    {"key": "start", "label": "First circle (0 = just outside the cell body)", "type": "number", "more": true, "default": 0, "min": 0, "step": 1},
    {"key": "end", "label": "Last circle (0 = up to the image edge)", "type": "number", "more": true, "default": 0, "min": 0, "step": 1},
    {"key": "joined", "label": "Only what is connected to the cell body", "type": "check", "more": true, "default": true, "help": "Leaves out other cells and dirt, but also branches with a gap"}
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
    { width: w, height: h, pixelSizeUm: um } = input.image,
    P = input.pixels[q.ch],
    cells = input.regions.filter(r => !r.background && r.pixels.length),
    u = um ? um[0] : 1,
    unit = um ? 'um' : 'px';
  if (!cells.length) throw Error('Draw a region on the cell body.');
  if (um && Math.abs(um[0] / um[1] - 1) > 0.01) throw Error('The pixels are not square; circles would be wrong.');
  const F = smooth(P, w, h, q.sigma),
    limit = q.method === 'Otsu' ? otsu(F) : q.level,
    on = Uint8Array.from(F, v => v > limit ? 1 : 0),
    G = q.joined ? groups(w, h, i => on[i], true).L : null,
    rows = [],
    sum = [],
    plots = [],
    circles = [];
  const lo = percentile(P, 0.5),
    hi = Math.max(lo + 1e-9, percentile(P, 99.8)),
    data = new Uint8Array(w * h * 3),
    paint = (i, c) => { for (let k = 0; k < 3; k++) data[3 * i + k] = c[k]; };
  for (let i = 0; i < P.length; i++) {
    const v = Math.max(0, Math.min(255, 255 * (P[i] - lo) / (hi - lo)));
    paint(i, [v, v, v]);
  }
  for (let i = 0; i < P.length; i++) if (on[i]) {
    const x = i % w;
    if (!x || x === w - 1 || !on[i - 1] || !on[i + 1] || !on[i - w] || !on[i + w]) paint(i, [0, 150, 180]);
  }
  let empty = 0;
  for (const c of cells) {
    let cx = 0, cy = 0;
    for (const i of c.pixels) {
      cx += i % w;
      cy += Math.floor(i / w);
    }
    cx = cx / c.pixels.length + 0.5;
    cy = cy / c.pixels.length + 0.5;
    const ids = new Set();
    if (G) for (const i of c.pixels) if (G[i]) ids.add(G[i]);
    // only what is connected to the cell body counts, unless switched off
    const mine = i => on[i] && (!G || ids.has(G[i]));
    if (G && !ids.size) empty++;
    let far = 0;
    for (const i of c.pixels) far = Math.max(far, Math.hypot(i % w + 0.5 - cx, Math.floor(i / w) + 0.5 - cy)); // cell body
    const edge = Math.min(cx, cy, w - cx, h - cy),
      // the corners of the outermost pixels lie 0.7 farther out than their centers, and smoothing widens the body by up to about 2 sigma
      first = q.start > 0 ? q.start / u : Math.ceil(far + Math.SQRT1_2 + 2 * q.sigma),
      last = q.end > 0 ? q.end / u : edge,
      R = [],
      N = [];
    let cut = false;
    for (let k = 0; first + k * q.step / u <= last + 1e-9 && k < 5000; k++) {
      const r = first + k * q.step / u, n = Math.max(16, Math.ceil(4 * Math.PI * r)), ring = new Uint8Array(n);
      // walk around the circle in steps of about half a pixel
      if (r > edge + 1e-9) cut = true; // a point every half pixel
      for (let j = 0; j < n; j++) {
        const a = 2 * Math.PI * j / n, x = Math.floor(cx + r * Math.cos(a)), y = Math.floor(cy + r * Math.sin(a));
        if (x >= 0 && y >= 0 && x < w && y < h && mine(y * w + x)) {
          ring[j] = 1;
          paint(y * w + x, [255, 210, 0]);
        }
      }
      // a crossing starts where the circle enters a branch: a point on a branch after one that is not
      let m = 0;
      for (let j = 0; j < n; j++) if (ring[j] && !ring[(j + n - 1) % n]) m++;
      if (!m && ring[0]) m = 1;
      R.push(r * u);
      N.push(m);
      rows.push([c.name, r * u, m, unit]);
    }
    if (!R.length) throw Error(c.name + ' is too close to the image edge for these circles.');
    let best = 0, reach = NaN, total = 0;
    N.forEach((m, i) => {
      total += m;
      if (m > N[best]) best = i;
      if (m) reach = R[i];
    });
    sum.push([c.name, cx, cy, N[best], N[best] ? R[best] : NaN, total, total / (N.filter(Boolean).length || NaN), reach, R.length, unit, cut ? 'yes' : 'no']);
    circles.push({ name: c.name, x: R, y: N });
  }
  return {
    used: [{ name: 'Threshold of the smoothed image', value: limit }],
    plots: [{
      title: 'Crossings',
      xLabel: 'Distance from the center (' + unit + ')',
      yLabel: 'Crossings',
      kind: 'line',
      series: circles
    }],
    images: [{ name: 'Branches and crossings', width: w, height: h, data }],
    notes: [...(empty ? [empty + ' cell bodies lie on nothing brighter than the threshold: no crossings were counted. Lower the threshold.'] : []), 'A crossing is one uninterrupted stretch of a circle that lies on pixels brighter than the threshold. Yellow: counted; blue outline: brighter than the threshold.', 'Branches that touch or run along a circle count once, and a branch that bends back counts again. In a projection, branches that cross at different depths look joined.', 'Critical radius: the first circle with the most crossings. Reach: the last circle with a crossing.' + (sum.some(s => s[10] === 'yes') ? ' Some circles leave the image, so crossings are missing there.' : ' Circles stop at the image edge: a cell cut by the edge is not complete.')],
    tables: [{
      name: 'Summary',
      columns: ['cell', 'center_x_px', 'center_y_px', 'most_crossings', 'critical_radius', 'sum_of_crossings', 'mean_crossings', 'reach', 'circles', 'unit', 'circles_leave_image'],
      rows: sum
    }, { name: 'Crossings', columns: ['cell', 'radius', 'crossings', 'unit'], rows }]
  };
}
// A cross with 4 arms, 40 pixels long and 3 wide; a far spot that is not connected must not count.
function check() {
  const w = 121, h = 121, P = new Uint16Array(w * h), body = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = Math.abs(x - 60), b = Math.abs(y - 60);
    if (a <= 1 && b <= 40 || b <= 1 && a <= 40) P[y * w + x] = 100;
    if (Math.hypot(a, b) <= 5) {
      P[y * w + x] = 100;
      body.push(y * w + x);
    }
    if (Math.abs(x - 85) < 3 && Math.abs(y - 85) < 3) P[y * w + x] = 100;
  }
  const t = run({
      params: { ch: 0, sigma: 0, method: 'Otsu', step: 5, start: 10, end: 55, joined: true },
      image: { width: w, height: h, pixelSizeUm: null },
      pixels: [P],
      regions: [{ name: 'c', background: false, pixels: body }]
    }).tables,
    r = t[1].rows;
  return [{ name: 'Crossings at 10 pixels', got: r[0][2], expected: 4, tolerance: 0 }, { name: 'Crossings at 35 pixels, beside the spot', got: r[5][2], expected: 4, tolerance: 0 }, { name: 'Crossings at 45 pixels', got: r[7][2], expected: 0, tolerance: 0 }, { name: 'Reach', got: t[0].rows[0][7], expected: 40, tolerance: 0 }, { name: 'Sum: 7 circles x 4', got: t[0].rows[0][5], expected: 28, tolerance: 0 }];
}
