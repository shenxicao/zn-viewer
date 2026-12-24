/* ZN-ADDON
{
  "id": "nuclear-cytoplasmic-ratio",
  "name": "Nuclear to cytoplasmic ratio",
  "version": "1.0.2",
  "api": 1,
  "purpose": "Finds nuclei in a nuclear stain and compares another channel inside each nucleus with a ring around it, as an estimate of the nuclear to cytoplasmic (N/C) ratio.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["nuclear", "nucleus", "nuclei", "cytoplasmic", "cytoplasm", "nucleocytoplasmic", "ratio", "translocation", "localization", "n/c", "ring", "DAPI", "Hoechst", "transcription", "factor"],
  "references": [
    "Otsu N (1979) IEEE Trans Syst Man Cybern 9:62-66 (threshold). doi:10.1109/TSMC.1979.4310076",
    "Regot S, Hughey JJ, Bajar BT, Carrasco S, Covert MW (2014) Cell 157:1724-1734 (nuclear and cytoplasmic intensity of single cells). doi:10.1016/j.cell.2014.04.039"
  ],
  "method": [
    "Nuclei: smoothed nuclear stain above a threshold (Otsu or typed), holes filled.",
    "Cytoplasm: a ring around each nucleus; every ring pixel belongs to the nearest nucleus.",
    "Ratio = (mean in the nucleus - background) / (mean in the ring - background)."
  ],
  "tested": "Nuclei, rings, means and ratios against SciPy and scikit-image on a computed image",
  "checked": "independent",
  "needs": { "pixels": "frame", "channels": 2, "regions": 0 },
  "inputs": [
    { "key": "nuc", "label": "Nuclear stain", "type": "channel", "default": 0 },
    { "key": "sig", "label": "Channel to compare", "type": "channel", "default": 1 },
    { "key": "sigma", "label": "Smoothing (pixels)", "type": "number", "default": 1.5, "min": 0, "max": 20, "step": 0.5, "help": "Gaussian sigma, used only to find the nuclei. Measurements use the raw pixels." },
    { "key": "method", "label": "Threshold", "type": "choice", "options": ["Otsu", "Typed value"], "default": "Otsu", "help": "Otsu finds a value for each image. Type a value to use the same one for all." },
    { "key": "level", "label": "Threshold value", "type": "number", "default": 500, "when": { "key": "method", "is": "Typed value" } },
    { "key": "small", "label": "Smallest nucleus (diameter, pixels)", "type": "number", "default": 10, "min": 1, "max": 2000, "step": 1, "help": "Smaller objects are ignored" },
    { "key": "large", "label": "Largest nucleus (diameter, pixels; 0 = any)", "type": "number", "default": 0, "min": 0, "max": 5000, "step": 1, "help": "Leaves out clumps of touching nuclei. No ring runs through them." },
    { "key": "gap", "label": "Gap around the nucleus (pixels)", "type": "number", "default": 2, "min": 0, "max": 30, "step": 1, "help": "Keeps blurred nuclear light out of the ring" },
    { "key": "ring", "label": "Ring width (pixels)", "type": "number", "default": 5, "min": 1, "max": 50, "step": 1, "help": "The ring must stay inside the cell: check the picture" },
    { "key": "bg", "label": "Background to subtract", "type": "choice", "options": ["Darkest 2% of the image", "Regions ticked bkg", "None"], "default": "Darkest 2% of the image", "help": "The ratio depends strongly on this. A region without cells is best." },
    { "key": "edge", "label": "Leave out nuclei cut by the image edge", "type": "check", "default": true }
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
    S = input.pixels[q.sig],
    mean = (P, l) => {
      let s = 0;
      for (const i of l) s += P[i];
      return s / l.length;
    };
  if (q.nuc === q.sig) throw Error('Choose two different channels.');
  // nuclei: smoothed stain above the threshold, holes filled, small pieces dropped
  const F = smooth(input.pixels[q.nuc], w, h, q.sigma),
    limit = q.method === 'Otsu' ? otsu(F) : q.level,
    on = Uint8Array.from(F, v => v > limit ? 1 : 0);
  for (const g of groups(w, h, i => !on[i], false).list) if (!g.edge) for (const i of g.px) on[i] = 1; // holes
  const area = d => Math.PI * d * d / 4,
    all = groups(w, h, i => on[i], true).list,
    nuclei = all.filter(n => n.px.length >= area(q.small));
  // Nearest nucleus of every pixel within gap + ring; the first one if two are equally near.
  const R = q.gap + q.ring,
    D = new Float64Array(w * h).fill(Infinity),
    near = new Int32Array(w * h),
    inside = new Int32Array(w * h),
    disc = [];
  nuclei.forEach((n, k) => { for (const i of n.px) inside[i] = k + 1; });
  for (let b = -Math.floor(R); b <= R; b++) for (let a = -Math.floor(R); a <= R; a++) if (a * a + b * b <= R * R) disc.push([a, b, a * a + b * b]);
  nuclei.forEach((n, k) => {
    for (const i of n.px) {
      const x = i % w, y = (i - x) / w;
      if (x && y && x < w - 1 && y < h - 1 && inside[i - 1] && inside[i + 1] && inside[i - w] && inside[i + w]) continue;
      for (const [a, b, d] of disc) {
        const X = x + a, Y = y + b;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = Y * w + X;
        if (!inside[j] && d < D[j]) {
          D[j] = d;
          near[j] = k + 1;
        }
      }
    }
  });
  const rings = nuclei.map(() => []);
  // ring of a nucleus: pixels farther than gap and not farther than gap + ring from it, and nearer to it than to others
  for (let i = 0; i < D.length; i++) if (near[i] && D[i] > q.gap * q.gap) rings[near[i] - 1].push(i);
  const bkg = input.regions.filter(r => r.background && r.pixels.length);
  if (q.bg === 'Regions ticked bkg' && !bkg.length) throw Error('There is no region ticked bkg. Draw one without cells, or choose another background.');
  const back = q.bg === 'None' ? 0 : q.bg === 'Regions ticked bkg' ? bkg.reduce((s, r) => s + mean(S, r.pixels), 0) / bkg.length : percentile(S, 2);
  const places = input.regions.filter(r => !r.background && r.pixels.length).map((r, k) => ({
      name: r.name,
      k,
      set: new Set(r.pixels)
    })),
    rows = [],
    from = [],
    drawn = new Set();
  let big = 0, cut = 0, away = 0, bad = 0;
  nuclei.forEach((n, k) => {
    if (q.large > 0 && n.px.length > area(q.large)) {
      big++;
      return;
    }
    if (q.edge && n.edge) {
      cut++;
      return;
    }
    let x = 0, y = 0;
    for (const i of n.px) {
      x += i % w;
      y += Math.floor(i / w);
    }
    x /= n.px.length;
    y /= n.px.length;
    const c = Math.round(y) * w + Math.round(x),
      where = places.length ? places.filter(p => p.set.has(c)) : [{ name: 'Whole image', k: 0 }];
    if (!where.length) {
      away++;
      return;
    }
    // ratio = (mean in the nucleus - background) / (mean in the ring - background)
    const N = mean(S, n.px) - back, C = rings[k].length ? mean(S, rings[k]) - back : NaN, ratio = C > 0 ? N / C : NaN;
    if (!Number.isFinite(ratio)) bad++;
    drawn.add(k + 1);
    for (const p of where) {
      from.push(p.k);
      rows.push([p.name, k + 1, x + 0.5, y + 0.5, n.px.length, um ? n.px.length * um[0] * um[1] : NaN, rings[k].length, N, C, ratio]);
    }
  });
  const names = places.length ? places.map(p => p.name) : ['Whole image'],
    sum = names.map((p, k) => {
      const v = rows.filter((_, i) => from[i] === k),
        // by region, not by name: two regions may have the same name
        g = v.map(r => r[9]).filter(Number.isFinite),
        m = g.length ? g.reduce((a, b) => a + b, 0) / g.length : NaN;
      return [p, v.length, g.length, g.length ? percentile(g, 50) : NaN, m, g.length > 1 ? Math.sqrt(g.reduce((a, b) => a + (b - m) ** 2, 0) / (g.length - 1)) : NaN];
    });
  // Picture: compared channel in gray, outline of measured nuclei in cyan, their rings in yellow, nuclei left out in red.
  const lo = percentile(S, 0.5),
    hi = Math.max(lo + 1e-9, percentile(S, 99.8)),
    data = new Uint8Array(w * h * 3),
    paint = (i, c) => { for (let k = 0; k < 3; k++) data[3 * i + k] = c[k]; };
  const part = i => inside[i] || (near[i] && D[i] > q.gap * q.gap ? -near[i] : 0);
  for (let i = 0; i < S.length; i++) {
    const v = Math.max(0, Math.min(255, 255 * (S[i] - lo) / (hi - lo)));
    paint(i, [v, v, v]);
    const t = part(i), x = i % w;
    if (!t) continue;
    if (x && part(i - 1) !== t || x < w - 1 && part(i + 1) !== t || i >= w && part(i - w) !== t || i < w * (h - 1) && part(i + w) !== t) {
      const ok = drawn.has(Math.abs(t));
      if (t > 0) paint(i, ok ? [0, 220, 255] : [255, 60, 60]);
      else if (ok) paint(i, [255, 210, 0]);
    }
  }
  const left = [big && big + ' larger than the largest nucleus', cut && cut + ' cut by the image edge', away && away + ' outside the regions'].filter(Boolean);
  return {
    used: [{ name: 'Threshold of the smoothed nuclear stain', value: limit }, { name: 'Background subtracted', value: back }],
    notes: [drawn.size + ' nuclei measured.' + (left.length ? ' Left out: ' + left.join(', ') + '.' : '') + (bad ? ' ' + bad + ' have no ratio because the ring is empty or not brighter than the background.' : ''), 'Check the picture: cyan nuclei, yellow rings, red left out. Touching nuclei are found as one; set a largest diameter to leave them out.', 'Ratio = (mean in the nucleus - background) / (mean in the ring - background), raw pixels. The ring stands for the cytoplasm; it is wrong where it leaves the cell. In a widefield image or a projection, cytoplasm above and below the nucleus brings the ratio closer to 1.'],
    tables: [{
      name: 'Summary',
      columns: ['region', 'nuclei', 'with_ratio', 'median_ratio', 'mean_ratio', 'sd_ratio'],
      rows: sum
    }, {
      name: 'Nuclei',
      columns: ['region', 'nucleus', 'x_px', 'y_px', 'nucleus_pixels', 'nucleus_area_um2', 'ring_pixels', 'nucleus_minus_background', 'ring_minus_background', 'ratio'],
      rows
    }],
    images: [{ name: 'Nuclei and rings', width: w, height: h, data }]
  };
}
// Two square nuclei, 10 x 10 pixels, in large cells: 300 and 100 over a cytoplasm of 200, background 50.
function check() {
  const w = 120, h = 60, N = new Uint16Array(w * h).fill(10), S = new Uint16Array(w * h).fill(50);
  [[30, 300], [90, 100]].forEach(([cx, v]) => {
    for (let y = 10; y < 50; y++) for (let x = cx - 20; x < cx + 20; x++) S[y * w + x] = 200;
    for (let y = 25; y < 35; y++) for (let x = cx - 5; x < cx + 5; x++) {
      N[y * w + x] = 1000;
      S[y * w + x] = v;
    }
  });
  const go = regions => run({
    params: {
      nuc: 0,
      sig: 1,
      sigma: 0,
      method: 'Otsu',
      small: 5,
      large: 0,
      gap: 2,
      ring: 3,
      bg: 'Darkest 2% of the image',
      edge: true
    },
    image: { width: w, height: h, pixelSizeUm: null, channels: [{ name: 'n' }, { name: 's' }] },
    pixels: [N, S],
    regions
  }).tables;
  const half = right => {
    const l = [];
    for (let i = 0; i < w * h; i++) if (i % w >= 60 === right) l.push(i);
    return { name: 'cell', background: false, pixels: l };
  };
  const go2 = go([half(false), half(true)]), t = go([]), r = t[1].rows;
  return [{ name: 'Nuclei found', got: r.length, expected: 2, tolerance: 0 }, { name: 'Pixels of a nucleus', got: r[0][4], expected: 100, tolerance: 0 }, { name: 'Ratio (300 - 50) / (200 - 50)', got: r[0][9], expected: 5 / 3, tolerance: 1e-9 }, { name: 'Ratio (100 - 50) / (200 - 50)', got: r[1][9], expected: 1 / 3, tolerance: 1e-9 }, {
    name: 'Ring pixels: 4 sides of 10 x 3 and 4 corners of 14',
    got: r[0][6],
    expected: 4 * 10 * 3 + 4 * 14,
    tolerance: 0
  }, {
    name: 'Nuclei in the second of two regions with one name',
    got: go2[0].rows[1][1],
    expected: 1,
    tolerance: 0
  }];
}
