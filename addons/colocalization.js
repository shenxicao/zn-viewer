/* ZN-ADDON
{
  "id": "colocalization",
  "name": "Two-channel colocalization",
  "version": "1.1.3",
  "api": 1,
  "purpose": "Compares two channels pixel by pixel: Pearson correlation and Manders overlap (M1, M2), in the whole image or each region.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["colocalization", "colocalisation", "overlap", "pearson", "manders", "correlation", "two channels", "compare channels", "coexpression", "double labeling", "red green", "signals"],
  "references": [
    "Manders EMM, Verbeek FJ, Aten JA (1993) J Microsc 169:375-382. doi:10.1111/j.1365-2818.1993.tb03313.x",
    "Dunn KW, Kamocka MM, McDonald JH (2011) Am J Physiol Cell Physiol 300:C723-C742. doi:10.1152/ajpcell.00462.2010",
    "Otsu N (1979) IEEE Trans Syst Man Cybern 9:62-66. doi:10.1109/TSMC.1979.4310076"
  ],
  "method": [
    "Pearson r: correlation of the two channels over all pixels, without a threshold.",
    "Manders M1: share of the light of channel A (above its threshold) that lies where channel B is above its threshold. M2: the same for B.",
    "Thresholds: Otsu, or typed."
  ],
  "tested": "Pearson, M1, M2 and Otsu thresholds against NumPy and scikit-image on computed images",
  "checked": "independent",
  "needs": { "pixels": "frame", "channels": 2, "regions": 0 },
  "inputs": [
    { "key": "a", "label": "Channel A", "type": "channel", "default": 0 },
    { "key": "b", "label": "Channel B", "type": "channel", "default": 1 },
    { "key": "method", "label": "Thresholds", "type": "choice", "options": ["Otsu", "Typed values"], "help": "Pixels above the threshold count as labeled. Otsu is calculated from the whole image, once per channel." },
    { "key": "ta", "label": "Threshold A", "type": "number", "histogram": "a", "default": 0, "when": { "key": "method", "is": "Typed values" } },
    { "key": "tb", "label": "Threshold B", "type": "number", "histogram": "b", "default": 0, "when": { "key": "method", "is": "Typed values" } }
  ]
}
*/
// Otsu on 256 equal bins between the smallest and largest value; the threshold is the center of the best bin.
function otsu(v) {
  let lo = Infinity, hi = -Infinity;
  for (const x of v) {
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  if (!(hi > lo)) return lo;
  const n = 256, w = (hi - lo) / n, h = new Float64Array(n);
  for (const x of v) h[Math.min(n - 1, Math.floor((x - lo) / w))]++;
  let total = 0, sum = 0;
  for (let i = 0; i < n; i++) {
    total += h[i];
    sum += h[i] * i;
  }
  let c = 0, s = 0, best = -1, at = 0;
  for (let i = 0; i < n - 1; i++) {
    c += h[i];
    s += h[i] * i;
    if (!c || c === total) continue;
    // between-class variance n1 n2 (mean1 - mean2)^2
    const d = s / c - (sum - s) / (total - c), between = c * (total - c) * d * d;
    if (between > best) {
      best = between;
      at = i;
    }
  }
  return lo + (at + 0.5) * w;
}
function measure(A, B, idx, ta, tb) {
  const n = idx.length;
  let ma = 0, mb = 0;
  for (const i of idx) {
    ma += A[i];
    mb += B[i];
  }
  ma /= n;
  mb /= n;
  let ab = 0, aa = 0, bb = 0, sa = 0, sb = 0, ca = 0, cb = 0, both = 0;
  for (const i of idx) {
    const x = A[i], y = B[i], inA = x > ta, inB = y > tb;
    // sums for Pearson's r = sum((A - mean A)(B - mean B)) / sqrt(sum((A - mean A)^2) sum((B - mean B)^2))
    ab += (x - ma) * (y - mb);
    aa += (x - ma) ** 2;
    bb += (y - mb) ** 2;
    // Manders: M1 = sum of A where B is above its threshold / sum of A (A counted above its own threshold)
    if (inA) {
      sa += x;
      if (inB) ca += x;
    }
    if (inB) {
      sb += y;
      if (inA) cb += y;
    }
    if (inA && inB) both++;
  }
  // pixels, Pearson r, M1, M2, share of pixels above both thresholds
  return [n, aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : NaN, sa > 0 ? ca / sa : NaN, sb > 0 ? cb / sb : NaN, 100 * both / n];
}
function run(input) {
  const { a, b, method } = input.params, A = input.pixels[a], B = input.pixels[b];
  if (a === b) throw Error('Choose two different channels.');
  const typed = method === 'Typed values',
    ta = typed ? input.params.ta : otsu(A),
    tb = typed ? input.params.tb : otsu(B);
  const all = Int32Array.from({ length: A.length }, (_, i) => i),
    regions = input.regions.filter(r => !r.background && r.pixels.length);
  const rows = [['Whole image', ...measure(A, B, all, ta, tb)], ...regions.map(r => [r.name, ...measure(A, B, r.pixels, ta, tb)])];
  const step = Math.max(1, Math.floor(A.length / 5000)), x = [], y = [];
  for (let i = 0; i < A.length; i += step) {
    x.push(A[i]);
    y.push(B[i]);
  }
  // where both channels are above their thresholds
  const { width, height } = input.image, data = new Uint8Array(width * height * 3);
  for (let i = 0; i < A.length; i++) {
    const p = A[i] > ta, q = B[i] > tb;
    data[3 * i] = p ? 255 : 0;
    data[3 * i + 1] = q ? 255 : 0;
    data[3 * i + 2] = p ? 255 : 0;
  }
  const ca = input.image.channels[a].name, cb = input.image.channels[b].name;
  return {
    used: [{ name: 'Threshold A (' + ca + ')', value: ta }, { name: 'Threshold B (' + cb + ')', value: tb }],
    notes: ['A = ' + ca + ', threshold ' + +ta.toPrecision(6) + '. B = ' + cb + ', threshold ' + +tb.toPrecision(6) + '.', 'Picture: magenta = A above its threshold, green = B, white = both.', 'Pearson uses every pixel, without thresholds. M1 is the share of the A intensity that lies where B is above its threshold; M2 the reverse. Both count only pixels above their own threshold.', 'Overlap in one section does not show that molecules interact. Bleed-through between channels and saturated pixels raise these numbers.'],
    tables: [{
      name: 'Colocalization',
      columns: ['region', 'pixels', 'pearson_r', 'M1', 'M2', 'both_above_threshold_pct'],
      rows
    }],
    plots: [{
      title: 'Pixel values (' + (step > 1 ? '1 in ' + step + ' pixels' : 'all pixels') + ')',
      xLabel: ca,
      yLabel: cb,
      kind: 'points',
      series: [{ name: 'pixels', x, y }]
    }],
    images: [{ name: 'Pixels above the thresholds', width, height, data }]
  };
}
// Two 4 x 4 images small enough to work out by hand.
function check() {
  const A = Uint16Array.from([0, 0, 0, 0, 0, 10, 20, 0, 0, 30, 40, 0, 0, 0, 0, 0]),
    B = Uint16Array.from([0, 0, 0, 0, 0, 0, 20, 0, 0, 0, 40, 0, 0, 0, 60, 0]);
  const image = { width: 4, height: 4, channels: [{ name: 'A' }, { name: 'B' }] },
    params = { a: 0, b: 1, method: 'Typed values', ta: 5, tb: 5 };
  const r = run({ params, image, pixels: [A, B], regions: [] }).tables[0].rows[0],
    same = run({ params, image, pixels: [A, A], regions: [] }).tables[0].rows[0];
  // sums: A 100, B 120, A*A 3000, B*B 5600, A*B 2000 over 16 pixels
  const expected = (2000 - 100 * 120 / 16) / Math.sqrt((3000 - 100 * 100 / 16) * (5600 - 120 * 120 / 16));
  return [{ name: 'Pearson, by hand', got: r[2], expected, tolerance: 1e-12 }, { name: 'M1: 60 of 100', got: r[3], expected: 0.6, tolerance: 1e-12 }, { name: 'M2: 60 of 120', got: r[4], expected: 0.5, tolerance: 1e-12 }, { name: 'Pearson of an image with itself', got: same[2], expected: 1, tolerance: 1e-12 }, {
    name: 'Otsu threshold between two values, 0 and 256',
    got: otsu([0, 0, 0, 256, 256]),
    expected: 0.5,
    tolerance: 1e-9
  }];
}
