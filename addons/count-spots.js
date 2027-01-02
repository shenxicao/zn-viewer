/* ZN-ADDON
{
  "id": "count-spots",
  "name": "Count spots",
  "version": "1.2.2",
  "numbersSince": "1.2.2",
  "changes": "Images in which more than half of the pixels are 0, for example after background subtraction or masking, now have a noise level, so the threshold works there. Other images give the same numbers as before.",
  "api": 1,
  "purpose": "Finds and counts small bright dots such as puncta, vesicles or small nuclei, in the whole image and in each region.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["spots", "puncta", "dots", "count", "counting", "cells", "nuclei", "vesicles", "synapses", "FISH", "particles", "blob", "detect"],
  "references": [
    "Lindeberg T (1998) Int J Comput Vis 30:79-116. doi:10.1023/A:1008045108935",
    "Sage D, Neumann FR, Hediger F, Gasser SM, Unser M (2005) IEEE Trans Image Process 14:1372-1383. doi:10.1109/TIP.2005.852787"
  ],
  "method": [
    "Laplacian of Gaussian filter with sigma = diameter / (2 x square root of 2), which answers most strongly to round spots of that diameter.",
    "A spot is a local maximum above median + k x noise SD of the filtered image."
  ],
  "tested": "Filter against SciPy gaussian_laplace; positions on computed images with known spots",
  "checked": "independent",
  "needs": { "pixels": "frame", "channels": 1, "regions": 0 },
  "inputs": [
    { "key": "ch", "label": "Channel", "type": "channel", "default": 0 },
    { "key": "size", "label": "Spot diameter (pixels)", "type": "number", "default": 6, "min": 2, "max": 100, "step": 0.5, "slider": [2, 40], "draw": "diameter", "help": "About the width of a typical spot" },
    { "key": "k", "label": "Threshold (x noise)", "type": "number", "default": 6, "min": 1, "max": 100, "step": 0.5, "slider": [2, 40], "ends": ["More spots", "Fewer spots"], "help": "Raise it to find fewer, clearer spots. Noise is estimated from the filtered image (1.4826 x median absolute deviation)." }
  ]
}
*/
// Convolution along one axis with mirrored edges (d c b a | a b c d | d c b a), as in SciPy "reflect".
function along(src, w, h, k, vertical) {
  const out = new Float64Array(w * h),
    R = (k.length - 1) / 2,
    n = vertical ? h : w,
    m = vertical ? w : h,
    s = vertical ? w : 1,
    l = vertical ? 1 : w;
  const at = Int32Array.from({ length: n + 2 * R }, (_, i) => {
    let p = (i - R) % (2 * n);
    if (p < 0) p += 2 * n;
    return p < n ? p : 2 * n - 1 - p;
  });
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    let v = 0;
    for (let d = 0; d < k.length; d++) v += k[d] * src[j * l + at[i + d] * s];
    out[j * l + i * s] = v;
  }
  return out;
}
function run(input) {
  const { ch, size, k } = input.params, P = input.pixels[ch], { width: w, height: h } = input.image;
  // Laplacian of Gaussian: a round spot of diameter d answers most strongly at sigma = d / (2 sqrt 2)
  const sigma = size / (2 * Math.SQRT2), R = Math.floor(4 * sigma + 0.5), g = [], g2 = [];
  let sum = 0;
  for (let i = -R; i <= R; i++) {
    const v = Math.exp(-i * i / (2 * sigma * sigma));
    g.push(v);
    sum += v;
  }
  for (let i = -R; i <= R; i++) {
    // second derivative of the Gaussian: g(x) (x^2 / sigma^4 - 1 / sigma^2)
    g[i + R] /= sum;
    g2.push(g[i + R] * (i * i / sigma ** 4 - 1 / sigma ** 2));
  }
  const xx = along(along(P, w, h, g2, false), w, h, g, true),
    yy = along(along(P, w, h, g, false), w, h, g2, true),
    L = new Float64Array(w * h);
  // -sigma^2 (d2/dx2 + d2/dy2): bright spots become positive peaks
  for (let i = 0; i < L.length; i++) L[i] = -(sigma ** 2) * (xx[i] + yy[i]);
  const median = a => {
    const v = Float64Array.from(a).sort(), n = v.length;
    return (v[n - 1 >> 1] + v[n >> 1]) / 2;
  };
  // noise SD = 1.4826 x median distance from the median, which the few spots hardly change
  const mid = median(L),
    away = L.map(v => Math.abs(v - mid)),
    usual = 1.4826 * median(away),
    // more than half of the picture is one value, such as 0 after a mask: the noise is then taken from the rest
    rest = usual > 0 ? null : away.filter(v => v > 1e-9),
    noise = rest?.length ? 1.4826 * median(rest) : usual,
    limit = mid + k * noise,
    r = Math.max(1, Math.round(size / 2)),
    spots = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, v = L[i];
    if (!(v > limit)) continue;
    // a spot is a pixel above the limit with no higher one within its radius
    let top = true;
    for (let b = -r; b <= r && top; b++) for (let a = -r; a <= r; a++) {
      if (!a && !b || a * a + b * b > r * r) continue;
      const X = x + a, Y = y + b;
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const u = L[Y * w + X];
      if (u > v || u === v && Y * w + X < i) {
        top = false;
        break;
      }
    }
    if (top) spots.push({ x, y, v, i });
  }
  // a spot belongs to the region that contains its center pixel
  const um = input.image.pixelSizeUm, owner = new Map();
  const regions = input.regions.filter(q => !q.background && q.pixels.length);
  const counts = regions.map(q => {
    const set = new Set(q.pixels);
    let n = 0;
    for (const s of spots) if (set.has(s.i)) {
      n++;
      owner.set(s, [...(owner.get(s) || []), q.name]);
    }
    const area = um ? set.size * um[0] * um[1] : NaN;
    return [q.name, n, area, 100 * n / area];
  });
  const A = um ? w * h * um[0] * um[1] : NaN;
  let lo = Infinity, hi = -Infinity;
  {
    const v = Float64Array.from(P).sort();
    lo = v[Math.floor(v.length * 0.005)];
    hi = v[Math.floor(v.length * 0.998)];
    if (!(hi > lo)) hi = lo + 1;
  }
  const data = new Uint8Array(w * h * 3), c = r + 2;
  for (let i = 0; i < P.length; i++) data[3 * i] = data[3 * i + 1] = data[3 * i + 2] = Math.max(0, Math.min(255, 255 * (P[i] - lo) / (hi - lo)));
  for (const s of spots) for (let q = 0; q < 8 * c; q++) {
    const t = q * Math.PI / (4 * c), X = Math.round(s.x + c * Math.cos(t)), Y = Math.round(s.y + c * Math.sin(t));
    if (X >= 0 && Y >= 0 && X < w && Y < h) {
      const j = 3 * (Y * w + X);
      data[j] = 255;
      data[j + 1] = 210;
      data[j + 2] = 0;
    }
  }
  return {
    used: [{ name: 'Sigma (px)', value: sigma }, { name: 'Noise of the filtered image', value: noise }, { name: 'Smallest filter response accepted', value: limit }],
    notes: [...(rest ? ['More than half of the picture has one and the same value, for example 0 after a mask. The noise is taken from the other pixels.'] : []), spots.length + ' spots in the whole image. Check the circles in the picture, then adjust the diameter and threshold.', 'Method: Laplacian of Gaussian (sigma = diameter / 2.83 = ' + sigma.toFixed(2) + ' px), local maxima above ' + k + ' x noise. Two spots closer than about half a diameter are counted once. Only the section shown is searched. A bright spot is not by itself proof of a synapse or vesicle.'],
    tables: [{
      name: 'Counts',
      columns: ['region', 'spots', 'area_um2', 'spots_per_100_um2'],
      rows: [['Whole image', spots.length, A, 100 * spots.length / A], ...counts]
    }, {
      name: 'Spots',
      columns: ['spot', 'x_px', 'y_px', 'pixel_value', 'filter_response', 'regions'],
      rows: spots.map((s, n) => [n + 1, s.x + 0.5, s.y + 0.5, P[s.i], s.v, (owner.get(s) || []).join('; ')])
    }],
    images: [{ name: 'Spots found', width: w, height: h, data }]
  };
}
// Nine round spots of known position on a flat background with a small, fixed ripple.
function check() {
  const w = 90, h = 90, P = new Float32Array(w * h), at = [];
  for (const y of [15, 45, 75]) for (const x of [15, 45, 75]) at.push([x, y]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 100 + 2 * Math.sin(x * 12.9898 + y * 78.233);
    for (const [a, b] of at) v += 200 * Math.exp(-((x - a) ** 2 + (y - b) ** 2) / 8);
    P[y * w + x] = v;
  }
  const t = run({
      params: { ch: 0, size: 5.7, k: 20 },
      image: { width: w, height: h, pixelSizeUm: null, channels: [{ name: 'c' }] },
      pixels: [P],
      regions: []
    }).tables,
    far = Math.max(...at.map(([a, b]) => Math.min(...t[1].rows.map(r => Math.hypot(r[1] - 0.5 - a, r[2] - 0.5 - b)))));
  return [{ name: 'Spots found', got: t[0].rows[0][1], expected: 9, tolerance: 0 }, { name: 'Largest distance from the true position (px)', got: far, expected: 0, tolerance: 1 }];
}
