/* ZN-ADDON
{
  "id": "fiber-orientation",
  "name": "Fiber direction and alignment",
  "version": "1.0.0",
  "api": 1,
  "purpose": "Main direction of fibers or stripes and how well they are aligned, for the whole image or each region. For actin, microtubules, collagen, muscle, plant walls, textiles or any striped texture.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": [
    "fiber",
    "fibre",
    "fibers",
    "orientation",
    "direction",
    "alignment",
    "aligned",
    "anisotropy",
    "coherency",
    "actin",
    "stress",
    "collagen",
    "microtubule",
    "muscle",
    "sarcomere",
    "cytoskeleton",
    "stripes",
    "texture",
    "angle",
    "structure",
    "tensor",
    "material",
    "polarity"
  ],
  "references": [
    "Rezakhaniha R, Agianniotis A, Schrauwen JTC, et al. (2012) Biomech Model Mechanobiol 11:461-473 (structure tensor, coherency). doi:10.1007/s10237-011-0325-z",
    "Puspoki Z, Storath M, Sage D, Unser M (2016) Adv Anat Embryol Cell Biol 219:69-93 (OrientationJ). doi:10.1007/978-3-319-28549-8_3"
  ],
  "method": [
    "Structure tensor: the products of the brightness slopes along x and y, averaged over the region.",
    "Its main axis gives the steepest direction; fibers run at a right angle to it.",
    "Coherency = (l1 - l2) / (l1 + l2) of its two eigenvalues: 1 aligned, 0 no direction."
  ],
  "tested": "Directions, coherency and histogram against a separate NumPy and SciPy version, and stripes of known direction",
  "checked": "independent",
  "needs": {
    "pixels": "frame",
    "channels": 1,
    "regions": 0
  },
  "inputs": [
    {"key": "ch", "label": "Channel", "type": "channel", "default": 0},
    {"key": "sigma", "label": "Fine scale (pixels)", "type": "number", "default": 1.5, "min": 0.5, "max": 50, "step": 0.5, "help": "Gaussian sigma of the smoothing before slopes are measured. About half the thickness of a fiber."},
    {"key": "window", "label": "Neighborhood (pixels)", "type": "number", "default": 5, "min": 1, "max": 200, "step": 1, "help": "Gaussian sigma over which the local direction is averaged, for the histogram and the picture. Does not change the summary."}
  ]
}
*/
// Gaussian filter with mirrored edges, cut at 4 sigma, as in SciPy.
function smooth(P, w, h, sigma, slope = 0) {
  // slope 1: change along x, 2: along y (derivative of the Gaussian)
  if (!(sigma > 0)) return Float64Array.from(P);
  // weights exp(-x^2 / (2 sigma^2)), divided by their sum; a 2D Gaussian is one pass along y, then one along x
  const R = Math.floor(4 * sigma + 0.5), g = [];
  let sum = 0;
  for (let i = -R; i <= R; i++) {
    const v = Math.exp(-i * i / (2 * sigma * sigma));
    g.push(v);
    sum += v;
  }
  const D = g.map((v, i) => v * (i - R) / (sigma * sigma)),
    along = (src, vertical) => {
      const out = new Float64Array(w * h),
        n = vertical ? h : w,
        m = vertical ? w : h,
        s = vertical ? w : 1,
        l = vertical ? 1 : w;
      const k = slope === (vertical ? 2 : 1) ? D : g,
        at = Int32Array.from({ length: n + 2 * R }, (_, i) => {
          // mirrored edges: d c b a | a b c d | d c b a
          let p = (i - R) % (2 * n);
          if (p < 0) p += 2 * n;
          return p < n ? p : 2 * n - 1 - p;
        });
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
        let v = 0;
        for (let d = 0; d < k.length; d++) v += k[d] * src[j * l + at[i + d] * s];
        out[j * l + i * s] = v / sum;
      }
      return out;
    };
  return along(along(P, true), false);
}
function percentile(v, p) {
  // position p/100 x (n - 1) in the sorted values, linear between its two neighbors
  const s = Float64Array.from(v).sort(), k = (s.length - 1) * p / 100, i = Math.floor(k);
  return s[i] + (k - i) * (s[Math.min(s.length - 1, i + 1)] - s[i]);
}
function run(input) {
  const q = input.params, { width: w, height: h, pixelSizeUm: um } = input.image, P = input.pixels[q.ch], n = w * h;
  if (w < 3 || h < 3) throw Error('The image is too small.');
  if (um && Math.abs(um[0] / um[1] - 1) > 0.01) throw Error('The pixels are not square; directions would be wrong.');
  // Slopes by derivatives of a Gaussian: differences between neighboring pixels would turn fine stripes by a degree or more.
  const GX = smooth(P, w, h, q.sigma, 1),
    GY = smooth(P, w, h, q.sigma, 2),
    xx = new Float64Array(n),
    yy = new Float64Array(n),
    xy = new Float64Array(n);
  // structure tensor: products of the slopes, J = [[Gx Gx, Gx Gy], [Gx Gy, Gy Gy]], averaged over a Gaussian window
  for (let i = 0; i < n; i++) {
    xx[i] = GX[i] * GX[i];
    yy[i] = GY[i] * GY[i];
    xy[i] = GX[i] * GY[i];
  }
  const XX = smooth(xx, w, h, q.window), YY = smooth(yy, w, h, q.window), XY = smooth(xy, w, h, q.window);
  // The fibers run across the steepest slope. 0 is horizontal, counted counterclockwise, 0 to 180.
  const direction = (a, b, c) => {
      // angle of the strongest slope = 1/2 atan2(2 Jxy, Jxx - Jyy); the fibers are at a right angle to it
      let t = 90 - 0.5 * Math.atan2(2 * c, a - b) * 180 / Math.PI;
      while (t < 0) t += 180;
      while (t >= 180) t -= 180;
      return t;
    },
    // (l1 - l2) / (l1 + l2) for the eigenvalues l1, l2 of J = sqrt((Jxx - Jyy)^2 + 4 Jxy^2) / (Jxx + Jyy)
    coherency = (a, b, c) => a + b > 0 ? Math.sqrt((a - b) ** 2 + 4 * c * c) / (a + b) : NaN;
  const parts = input.regions.filter(r => !r.background && r.pixels.length).map(r => ({
    name: r.name,
    px: r.pixels
  }));
  if (!parts.length) parts.push({ name: 'Whole image', px: Int32Array.from({ length: n }, (_, i) => i) });
  const B = 36, sum = [], hist = [], series = [];
  for (const p of parts) {
    let a = 0, b = 0, c = 0;
    const H = new Float64Array(B);
    let all = 0;
    for (const i of p.px) {
      a += xx[i];
      b += yy[i];
      c += xy[i];
      const e = XX[i] + YY[i], k = coherency(XX[i], YY[i], XY[i]);
      if (e > 0) {
        const v = e * k;
        H[Math.floor(direction(XX[i], YY[i], XY[i]) / (180 / B)) % B] += v;
        all += v;
      }
    }
    const m = p.px.length, flat = !(a + b > 0);
    sum.push([p.name, m, flat ? NaN : direction(a, b, c), coherency(a, b, c), (a + b) / m]);
    const share = Array.from(H, v => all > 0 ? 100 * v / all : NaN);
    share.forEach((v, i) => hist.push([p.name, i * 5, i * 5 + 5, v]));
    series.push({ name: p.name, x: share.map((_, i) => i * 5 + 2.5), y: share });
  }
  // Picture: color = local direction, brightness = the image, paler where there is no clear direction.
  const lo = percentile(P, 0.5),
    hi = Math.max(lo + 1e-9, percentile(P, 99.8)),
    data = new Uint8Array(n * 3),
    hue = (t, k) => {
      const f = (k + t / 30) % 12;
      return 0.5 - 0.5 * Math.max(-1, Math.min(f - 3, 9 - f, 1));
    };
  for (let i = 0; i < n; i++) {
    const v = Math.max(0, Math.min(1, (P[i] - lo) / (hi - lo))),
      s = coherency(XX[i], YY[i], XY[i]) || 0,
      t = 2 * direction(XX[i], YY[i], XY[i]);
    [0, 8, 4].forEach((k, j) => { data[3 * i + j] = 255 * v * (1 - s + s * hue(t, k)); });
  }
  return {
    notes: ['Direction: 0 is horizontal, counted counterclockwise from 0 to 180 degrees, so 1 and 179 are almost the same. Do not take a plain average of directions near 0 and 180.', 'Coherency: 1 when everything runs in one direction, 0 when there is no preferred direction. It also falls with noise, blur and crossing fibers: compare only images taken in the same way, with the same fine scale.', 'Summary: structure tensor summed over the region, so strong edges count more. Histogram: local directions, weighted by the strength of the edges times the local coherency.', 'Colors in the picture: red horizontal, green 60, blue 120 degrees; pale where no direction is clear.'],
    tables: [{
      name: 'Summary',
      columns: ['region', 'pixels', 'main_direction_deg', 'coherency', 'mean_squared_slope'],
      rows: sum
    }, { name: 'Histogram', columns: ['region', 'from_deg', 'to_deg', 'share_pct'], rows: hist }],
    plots: [{
      title: 'Directions',
      xLabel: 'Direction (degrees)',
      yLabel: 'Share (%)',
      kind: 'line',
      series: series.slice(0, 20)
    }],
    images: [{ name: 'Local direction', width: w, height: h, data }]
  };
}
// Straight stripes: lines that rise to the right at 45 degrees, and horizontal ones.
function check() {
  const w = 80,
    h = 80,
    make = f => {
      const P = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) P[y * w + x] = 100 + 50 * Math.sin(f(x, y));
      return P;
    },
    mid = [];
  for (let y = 20; y < 60; y++) for (let x = 20; x < 60; x++) mid.push(y * w + x);
  const go = P => run({
      params: { ch: 0, sigma: 1, window: 3 },
      image: { width: w, height: h, pixelSizeUm: null },
      pixels: [P],
      regions: [{ name: 'r', background: false, pixels: mid }]
    }).tables[0].rows[0],
    a = go(make((x, y) => (x + y) * 0.5)),
    b = go(make((x, y) => y * 0.6));
  return [{ name: 'Rising to the right', got: a[2], expected: 45, tolerance: 1e-6 }, { name: 'Fully aligned', got: a[3], expected: 1, tolerance: 1e-6 }, { name: 'Horizontal stripes', got: Math.min(b[2], 180 - b[2]), expected: 0, tolerance: 1e-6 }];
}
