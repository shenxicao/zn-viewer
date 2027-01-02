/* ZN-ADDON
{
  "id": "nuclear-cytoplasmic-ratio",
  "name": "Nuclear to cytoplasmic ratio",
  "version": "1.2.3",
  "numbersSince": "1.2.3",
  "changes": "Regions ticked bkg are now used as background without changing a setting; without them it is the darkest 2% as before. A note tells which background was used, and warns when it is close to the cytoplasm.",
  "api": 1,
  "purpose": "Compares a channel inside each nucleus with a ring around it, to estimate the nuclear to cytoplasmic (N/C) ratio.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["touching", "nuclear", "nucleus", "nuclei", "cytoplasmic", "cytoplasm", "nucleocytoplasmic", "ratio", "translocation", "localization", "n/c", "ring", "DAPI", "Hoechst", "transcription", "factor"],
  "references": [
    "Otsu N (1979) IEEE Trans Syst Man Cybern 9:62-66 (threshold). doi:10.1109/TSMC.1979.4310076",
    "Li CH, Tam PKS (1998) Pattern Recognit Lett 19:771-776 (Li's threshold). doi:10.1016/S0167-8655(98)00057-9",
    "Regot S, Hughey JJ, Bajar BT, Carrasco S, Covert MW (2014) Cell 157:1724-1734 (nuclear and cytoplasmic intensity of single cells). doi:10.1016/j.cell.2014.04.039",
    "Kumar S et al. (2006) Pattern Recognit 39:1088-1098 (cutting at dents that face each other; here with one simple rule). doi:10.1016/j.patcog.2005.11.014"
  ],
  "method": [
    "Nuclei: smoothed nuclear stain above a threshold (Otsu, Li or typed), holes filled.",
    "Touching nuclei: cut along the line between two dents of the outline (at least 2 pixels and 5% of its diameter deep) when that line is shorter than 1.1 x the diameter of a circle with the area of the smaller part, and the parts are rounder than the whole.",
    "Scale bar: a straight line, 40 pixels or longer and at least 8 times longer than thick, in which every channel has its largest value. It is filled in from its two sides to find the nuclei and is left out of the brightness.",
    "Cytoplasm: a ring around each nucleus; every ring pixel belongs to the nearest nucleus.",
    "Ratio = (mean in the nucleus - background) / (mean in the ring - background)."
  ],
  "tested": "Nuclei, rings, means and ratios against SciPy and scikit-image on a computed image",
  "checked": "independent",
  "needs": { "pixels": "frame", "channels": 2, "regions": 0 },
  "inputs": [
    { "key": "nuc", "label": "Nuclear stain", "type": "channel", "default": 0, "guess": "nuclei" },
    { "key": "sig", "label": "Channel to compare", "type": "channel", "default": 1, "guess": "marker" },
    { "key": "sigma", "label": "Smoothing (pixels)", "type": "number", "slider": [0,8], "more": true, "default": 1.5, "min": 0, "max": 20, "step": 0.5, "help": "Gaussian sigma, used only to find the nuclei. Measurements use the raw pixels." },
    { "key": "method", "label": "Threshold", "type": "choice", "options": ["Otsu", "Li (lower, finds dim ones)", "Typed value"], "default": "Otsu", "help": "Otsu finds a value for each image. Li gives a lower one: take it when dim ones are missed, and check that no background is included. Type a value to use the same one for all." },
    { "key": "level", "label": "Threshold value", "type": "number", "histogram": "nuc", "default": 500, "when": { "key": "method", "is": "Typed value" } },
    { "key": "small", "label": "Smallest nucleus diameter (pixels)", "type": "number", "draw": "diameter", "default": 10, "min": 1, "max": 2000, "step": 1, "help": "Smaller objects are ignored" },
    { "key": "large", "label": "Largest nucleus diameter (pixels, 0 = no limit)", "type": "number", "draw": "diameter", "default": 0, "min": 0, "max": 5000, "step": 1, "help": "Leaves out clumps of touching nuclei. No ring runs through them." },
    { "key": "split", "label": "Divide touching nuclei", "type": "check", "more": true, "default": true, "help": "Cuts an object at its waist, where two dents of its outline face each other. Switch off to measure touching nuclei as one" },
    { "key": "bar", "label": "Ignore a scale bar in the picture", "type": "check", "more": true, "default": true, "help": "A thin white line and its label, burned into the picture, would count as nuclei" },
    { "key": "gap", "label": "Gap around the nucleus (pixels)", "type": "number", "slider": [0,15], "default": 2, "min": 0, "max": 30, "step": 1, "help": "Keeps blurred nuclear light out of the ring" },
    { "key": "ring", "label": "Ring width (pixels)", "type": "number", "slider": [1,25], "default": 5, "min": 1, "max": 50, "step": 1, "help": "The ring must stay inside the cell: check the picture" },
    { "key": "bg", "label": "Background", "type": "choice", "options": ["Automatic", "Darkest 2% of the image", "Regions ticked bkg", "None"], "default": "Automatic", "help": "The ratio depends strongly on this. A region without cells is best. Automatic: the regions ticked bkg; if there are none, the darkest 2% of the image, which is right only where part of the picture is empty" },
    { "key": "edge", "label": "Leave out nuclei cut by the image edge", "type": "check", "more": true, "default": true }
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
// Li's threshold: the value t for which t = (mean above t - mean below t) / (ln(mean above) - ln(mean below)), counted from the smallest value.
// It is found by repeating this from the mean of the image until it no longer changes.
function li(v) {
  let lo = Infinity, sum = 0;
  for (const x of v) if (x < lo) lo = x;
  for (const x of v) sum += x - lo;
  let t = sum / v.length, last = -1;
  for (let k = 0; k < 500 && Math.abs(t - last) > 1e-6 * t; k++) {
    last = t;
    let a = 0, n = 0;
    for (const x of v) if (x - lo > t) {
      a += x - lo;
      n++;
    }
    const above = a / n, below = (sum - a) / (v.length - n);
    if (!n || !(below > 0)) break;
    t = (above - below) / (Math.log(above) - Math.log(below));
  }
  return t + lo;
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
// Divides objects that touch or overlap, from their outline alone. Two round nuclei side by side have a waist: two dents in the outline that face each other.
// The object is cut along the straight line between two dents when that line is short, compared with the width of the smaller part, and both parts are
// rounder than the whole. The parts are tested again, so a row of nuclei is cut more than once. A single oval nucleus has no dents and stays whole.
function outline(w, px) { // the outer edge of a group of pixels, as corners of pixels, clockwise
  const own = new Set(px), first = px.reduce((a, b) => Math.min(a, b)), has = (x, y) => x >= 0 && x < w && own.has(y * w + x), P = [];
  const X = first % w, Y = (first - X) / w;
  let x = X, y = Y, d = 0;
  do {
    P.push([x, y]);
    // walk along the edges with the object on the right; d: 0 right, 1 down, 2 left, 3 up. l and r are the pixels ahead
    const l = [[x, y - 1], [x, y], [x - 1, y], [x - 1, y - 1]][d], r = [[x, y], [x - 1, y], [x - 1, y - 1], [x, y - 1]][d];
    if (has(...l)) d = (d + 3) % 4;
    else if (!has(...r)) d = (d + 1) % 4;
    x += [1, 0, -1, 0][d];
    y += [0, 1, 0, -1][d];
  } while (x !== X || y !== Y || P.length < 4);
  return P;
}
const area = P => { // of a closed outline
  let a = 0;
  P.forEach(([x, y], i) => {
    const [u, v] = P[(i + 1) % P.length];
    a += x * v - u * y;
  });
  return Math.abs(a) / 2;
};
function convex(P) { // places in P of the corners of its convex outline, in the order of P
  const s = P.map((_, i) => i).sort((a, b) => P[a][0] - P[b][0] || P[a][1] - P[b][1]),
    half = l => {
      const o = [];
      for (const i of l) {
        while (o.length > 1) {
          const a = P[o[o.length - 2]], b = P[o[o.length - 1]];
          if ((b[0] - a[0]) * (P[i][1] - a[1]) - (b[1] - a[1]) * (P[i][0] - a[0]) > 0) break;
          o.pop();
        }
        o.push(i);
      }
      o.pop();
      return o;
    };
  return [...half(s), ...half(s.reverse())].sort((a, b) => a - b);
}
const fill = P => area(P) / area(convex(P).map(i => P[i])); // share of its convex outline that an object fills; about 0.95 for a single nucleus
// true when the line from a to b runs inside the outline, not across a bay outside it
function within(P, [x, y], [u, v]) {
  const n = Math.ceil(Math.hypot(u - x, v - y));
  for (let k = 1; k < n; k++) if (!inside(P, x + (u - x) * k / n + 1e-6, y + (v - y) * k / n + 1e-6)) return false;
  return true;
}
function waist(P, limit, least) { // the best cut of the outline P, or null
  const deep = Math.max(2, 0.05 * 2 * Math.sqrt(area(P) / Math.PI)); // a dent counts from 2 pixels and 5% of the diameter
  const H = convex(P), n = P.length, dents = [];
  H.forEach((a, k) => {
    const b = H[(k + 1) % H.length], m = (b - a + n) % n, [x, y] = P[a], [u, v] = P[b], L = Math.hypot(u - x, v - y);
    // the points of this dent that are deeper than their neighbors
    const D = [];
    for (let i = 0; i <= m; i++) {
      const [p, q] = P[(a + i) % n];
      D.push(Math.abs((u - x) * (q - y) - (v - y) * (p - x)) / (L || 1));
    }
    for (let i = 1; i < m; i++) if (D[i] >= deep && D[i] >= Math.max(...D.slice(Math.max(0, i - 4), i + 5))) dents.push((a + i) % n);
  });
  let best = null;
  const whole = fill(P);
  dents.sort((a, b) => a - b);
  for (let i = 0; i < dents.length; i++) for (let j = i + 1; j < dents.length; j++) {
    const a = dents[i], b = dents[j], A = P.slice(a, b + 1), B = [...P.slice(b), ...P.slice(0, a + 1)], s = area(A), t = area(B);
    if (Math.min(s, t) < least) continue;
    // length of the cut / diameter of a circle with the area of the smaller part
    const r = Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]) / (2 * Math.sqrt(Math.min(s, t) / Math.PI));
    if (r > limit || best && r >= best.r || !within(P, P[a], P[b])) continue;
    const f = (fill(A) * s + fill(B) * t) / (s + t);
    if (f > whole) best = { r, A, B };
  }
  return best;
}
function inside(P, x, y) {
  let on = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) on = !on;
  return on;
}
function divide(w, h, objects, limit, least) {
  const out = [];
  for (const o of objects) {
    const todo = [[outline(w, o.px), o.px]], parts = [];
    while (todo.length) {
      const [P, px] = todo.pop(), c = waist(P, limit, least);
      if (!c) { parts.push(px); continue; }
      const one = [], two = [];
      for (const p of px) (inside(c.A, p % w + 0.5, Math.floor(p / w) + 0.5) ? one : two).push(p);
      if (one.length && two.length) todo.push([c.A, one], [c.B, two]);
      else parts.push(px);
    }
    for (const l of parts) out.push({ px: l, of: parts.length, edge: l.some(p => p % w === 0 || p % w === w - 1 || p < w || p >= w * (h - 1)) });
  }
  return out;
}
// A scale bar burned into the picture is no tissue. It is a straight, thin line in which every channel has its largest value: at least 40 pixels
// long, and nearly everywhere at least 8 times longer than thick. Its label is the small white writing within 60 pixels of it.
// The pixels are filled in from both sides of the line, only for finding the cells, and are left out of the brightness of a cell.
function scaleBar(w, h, pixels) {
  const top = pixels.map(P => P.reduce((a, b) => Math.max(a, b), -Infinity)), low = pixels.map(P => P.reduce((a, b) => Math.min(a, b), Infinity)),
    white = i => pixels.every((P, c) => top[c] > low[c] && P[i] === top[c]), found = [], mask = new Uint8Array(w * h);
  // for every white pixel, the number of white pixels in one piece along its row, and along its column
  const runs = (n, m, s, l) => {
      const out = new Int32Array(w * h);
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
        let e = i;
        while (e < n && white(j * l + e * s)) e++;
        for (let k = i; k < e; k++) out[j * l + k * s] = e - i;
        i = e;
      }
      return out;
    },
    rows = runs(w, h, 1, w), columns = runs(h, w, w, 1);
  for (const [n, m, s, l, along, long, thick] of [[w, h, 1, w, 'x', rows, columns], [h, w, w, 1, 'y', columns, rows]]) for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const len = long[j * l + i * s], e = i + len;
    if (len < 40) {
      i += len;
      continue;
    }
    let thin = 0;
    for (let k = i; k < e; k++) if (thick[j * l + k * s] * 8 <= len) thin++;
    if (thin >= 0.9 * len) {
      const near = found.find(o => o.along === along && Math.abs(o.j1 - j) <= 1 && i < o.e && e > o.i);
      if (near) {
        near.i = Math.min(near.i, i);
        near.e = Math.max(near.e, e);
        near.j1 = j;
      } else found.push({ along, i, e, j0: j, j1: j });
    }
    i = e;
  }
  for (const f of found) {
    const x = f.along === 'x', A = Math.max(0, f.i - 8), B = Math.min((x ? w : h) - 1, f.e + 8), C = Math.max(0, f.j0 - 60), D = Math.min((x ? h : w) - 1, f.j1 + 60), at = (i, j) => x ? j * w + i : i * w + j;
    // the ends of the bar and its label: white in every channel, with soft edges; with one or two channels only the brightest pixels can be told from cells
    const pale = p => {
        const v = pixels.map((P, c) => (P[p] - low[c]) / (top[c] - low[c] || 1)), m = Math.min(...v);
        return pixels.length > 2 ? m > 0.25 && m > 0.8 * Math.max(...v) : m === 1;
      },
      // letters have thin strokes; a cell that is white as well does not
      stroke = (i, j) => {
        for (const [a, b] of [[1, 0], [0, 1]]) {
          let n = 1;
          for (const d of [1, -1]) for (let k = d; Math.abs(k) < 8 && i + a * k >= A && i + a * k <= B && j + b * k >= C && j + b * k <= D && pale(at(i + a * k, j + b * k)); k += d) n++;
          if (n < 8) return true;
        }
        return false;
      };
    for (let j = C; j <= D; j++) for (let i = A; i <= B; i++) if (j >= f.j0 && j <= f.j1 && i >= f.i && i < f.e || pale(at(i, j)) && stroke(i, j)) {
      // with 2 pixels around it, where the line and the letters fade out
      for (let b = Math.max(0, j - 2); b <= Math.min((x ? h : w) - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min((x ? w : h) - 1, i + 2); a++) mask[at(a, b)] = 1;
    }
  }
  return { found, mask };
}
// The pixels in the mask replaced by a straight line between the nearest pixels above and below them (or left and right of a vertical bar).
function fillIn(P, w, h, mask, along) {
  const out = Float64Array.from(P), [n, m, s, l] = along === 'x' ? [h, w, w, 1] : [w, h, 1, w];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    if (!mask[j * l + i * s]) continue;
    let e = i;
    while (e < n && mask[j * l + e * s]) e++;
    const a = i ? P[j * l + (i - 1) * s] : e < n ? P[j * l + e * s] : 0, b = e < n ? P[j * l + e * s] : a;
    for (let k = i; k < e; k++) out[j * l + k * s] = a + (b - a) * (k - i + 1) / (e - i + 1);
    i = e;
  }
  return out;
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
  const bar = q.bar === false ? { found: [] } : scaleBar(w, h, input.pixels),
    F = smooth(bar.found.reduce((P, f) => fillIn(P, w, h, bar.mask, f.along), input.pixels[q.nuc]), w, h, q.sigma),
    limit = q.method === 'Otsu' ? otsu(F) : q.method?.startsWith('Li') ? li(F) : q.level,
    on = Uint8Array.from(F, v => v > limit ? 1 : 0);
  for (const g of groups(w, h, i => !on[i], false).list) if (!g.edge) for (const i of g.px) on[i] = 1; // holes
  const area = d => Math.PI * d * d / 4,
    all = groups(w, h, i => on[i], true).list,
    whole = all.filter(n => n.px.length >= area(q.small)),
    apart = divide(w, h, whole, 1.1, area(q.small)),
    joined = whole.length - apart.filter(n => n.of === 1).length,
    nuclei = q.split === false ? whole : apart;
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
  for (let i = 0; i < D.length; i++) if (near[i] && D[i] > q.gap * q.gap && !bar.mask?.[i]) rings[near[i] - 1].push(i);
  const bkg = input.regions.filter(r => r.background && r.pixels.length);
  if (q.bg === 'Regions ticked bkg' && !bkg.length) throw Error('There is no region ticked bkg. Draw one without cells, or choose another background.');
  const drawnBack = q.bg === 'Regions ticked bkg' || q.bg === 'Automatic' && bkg.length > 0;
  const back = q.bg === 'None' ? 0 : drawnBack ? bkg.reduce((s, r) => s + mean(S, r.pixels), 0) / bkg.length : percentile(S, 2);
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
    const seen = bar.found.length ? n.px.filter(i => !bar.mask[i]) : n.px, N = mean(S, seen.length ? seen : n.px) - back, C = rings[k].length ? mean(S, rings[k]) - back : NaN, ratio = C > 0 ? N / C : NaN;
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
  const more = [], rim = rows.map(r => r[8]).filter(Number.isFinite), cyto = rim.length ? percentile(rim, 50) + back : NaN;
  if (q.bg !== 'None') more.push('Background: ' + +back.toPrecision(5) + (drawnBack ? ', from the regions ticked bkg.' : ', the darkest 2% of the image.'));
  if (q.bg !== 'None' && back > 0.6 * cyto) more.push('Careful: the background is ' + Math.round(100 * back / cyto) + '% of the brightness around the nuclei, so the ratio depends almost only on it.' + (drawnBack ? '' : ' If cells fill the whole picture, the darkest 2% are cytoplasm and the ratio is wrong: draw a region without cells and tick bkg.'));
  if (joined) more.push(q.split === false ? 'Look at the picture: ' + joined + ' of the objects look like touching nuclei and are measured as one each. Tick Divide touching nuclei to measure them apart.' : 'Divided: ' + joined + (joined === 1 ? ' object' : ' objects') + ' into ' + apart.filter(n => n.of > 1).length + ' nuclei. Untick Divide touching nuclei to measure each object as one.');
  if (bar.found.length) more.push('A scale bar was found in the picture and ignored, at ' + bar.found.map(f => f.along === 'x' ? 'x ' + f.i + ' to ' + f.e + ', y ' + f.j0 : 'x ' + f.j0 + ', y ' + f.i + ' to ' + f.e).join('; ') + '. Export images without a scale bar when you want to measure them.');
  return {
    used: [{ name: 'Threshold of the smoothed nuclear stain', value: limit }, { name: 'Background subtracted', value: back }, { name: 'Background taken from', value: q.bg === 'None' ? 'none' : drawnBack ? 'regions ticked bkg' : 'darkest 2% of the image' }],
    notes: [drawn.size + ' nuclei measured.' + (left.length ? ' Left out: ' + left.join(', ') + '.' : '') + (bad ? ' ' + bad + ' have no ratio because the ring is empty or not brighter than the background.' : ''), ...more, 'Check the picture: cyan nuclei, yellow rings, red left out. Set a largest diameter to leave out clumps that could not be divided.', 'Ratio = (mean in the nucleus - background) / (mean in the ring - background), raw pixels. The ring stands for the cytoplasm; it is wrong where it leaves the cell. In a widefield image or a projection, cytoplasm above and below the nucleus brings the ratio closer to 1.'],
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
