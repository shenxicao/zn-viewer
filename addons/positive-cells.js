/* ZN-ADDON
{
  "id": "positive-cells",
  "name": "Percentage of positive cells",
  "version": "1.3.2",
  "numbersSince": "1.3.2",
  "changes": "Regions ticked bkg are now used as background without changing a setting; without them it is the darkest 2% as before. A note tells which background was used.",
  "api": 1,
  "purpose": "Counts the cells that are positive for one or two markers, from the mean brightness of each cell and a cutoff.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["touching", "imagej", "cellpose", "stardist", 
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
    "Otsu N (1979) IEEE Trans Syst Man Cybern 9:62-66 (threshold). doi:10.1109/TSMC.1979.4310076",
    "Li CH, Tam PKS (1998) Pattern Recognit Lett 19:771-776 (Li's threshold). doi:10.1016/S0167-8655(98)00057-9",
    "Kumar S et al. (2006) Pattern Recognit 39:1088-1098 (cutting at dents that face each other; here with one simple rule). doi:10.1016/j.patcog.2005.11.014"
  ],
  "method": [
    "Nuclei: the smoothed stain above a threshold (Otsu, Li or typed), holes filled. Li's threshold is lower and finds dim nuclei, but joins more of them.",
    "Touching nuclei: cut along the line between two dents of the outline (at least 2 pixels and 5% of its diameter deep) when that line is shorter than 1.1 x the diameter of a circle with the area of the smaller part, and the parts are rounder than the whole.",
    "Scale bar: a straight line, 40 pixels or longer and at least 8 times longer than thick, in which every channel has its largest value. It is filled in from its two sides to find the nuclei and is left out of the brightness.",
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
    {"key": "cells", "label": "Cells", "type": "choice", "options": ["The regions drawn or imported", "Nuclei found in a stain"], "default": "The regions drawn or imported", "withoutRegions": "Nuclei found in a stain"},
    {"key": "nuc", "label": "Nuclear stain", "type": "channel", "default": 0, "guess": "nuclei", "when": {"key": "cells", "is": "Nuclei found in a stain"}},
    {"key": "find", "label": "Threshold for nuclei", "type": "choice", "options": ["Otsu", "Li (lower, finds dim nuclei)", "Typed value"], "default": "Otsu", "help": "How bright a nucleus must be. Take Li when dim nuclei are missed. A message tells you when that may be so", "when": {"key": "cells", "is": "Nuclei found in a stain"}},
    {"key": "nuclevel", "label": "Threshold value for nuclei", "type": "number", "default": 100, "histogram": "nuc", "help": "Only for Typed value above", "when": {"key": "find", "is": "Typed value"}},
    {"key": "sigma", "label": "Smoothing (pixels)", "type": "number", "default": 1.5, "min": 0, "max": 20, "step": 0.5, "more": true, "help": "Used only to find the nuclei", "when": {"key": "cells", "is": "Nuclei found in a stain"}, "slider": [0, 8]},
    {"key": "small", "label": "Smallest nucleus area (pixels)", "type": "number", "default": 50, "min": 1, "step": 1, "draw": "area", "when": {"key": "cells", "is": "Nuclei found in a stain"}},
    {"key": "split", "label": "Divide touching nuclei", "type": "check", "default": true, "more": true, "help": "Cuts an object at its waist, where two dents of its outline face each other. The cuts are drawn in the picture. Switch off to count touching nuclei as one", "when": {"key": "cells", "is": "Nuclei found in a stain"}},
    {"key": "bar", "label": "Ignore a scale bar in the picture", "type": "check", "default": true, "more": true, "help": "A thin white line and its label, burned into the picture, would count as cells", "when": {"key": "cells", "is": "Nuclei found in a stain"}},
    {"key": "a", "label": "Marker", "type": "channel", "default": 0, "guess": "marker"},
    {"key": "cut", "label": "Cutoff", "type": "choice", "options": ["Typed value", "Otsu between cells"], "default": "Typed value", "help": "A cell is positive when its mean minus the background is above the cutoff. Best: take the value from a control without the antibody or the marker and type it for all images. Otsu always makes two groups, even when all cells are alike."},
    {"key": "level", "label": "Cutoff for the marker", "type": "number", "default": null, "min": 0, "histogram": {"table": "Cells", "column": "marker_minus_background"}, "help": "Take it from an image of a control without the antibody or the marker. Mean of the cell minus the background, in raw pixel values", "when": {"key": "cut", "is": "Typed value"}},
    {"key": "two", "label": "Compare with a second marker", "type": "check", "default": false, "help": ""},
    {"key": "b", "label": "Second marker", "type": "channel", "default": 1, "when": {"key": "two", "is": true}},
    {"key": "level2", "label": "Cutoff for the second marker", "type": "number", "default": null, "min": 0, "histogram": {"table": "Cells", "column": "second_minus_background"}, "help": "Used when the cutoff is typed. Take it from a control image", "when": {"key": "two", "is": true}},
    {"key": "bg", "label": "Background", "type": "choice", "options": ["Automatic", "Darkest 2% of the image", "Regions ticked bkg", "None"], "default": "Automatic", "more": true, "help": "Automatic: the regions ticked bkg; if there are none, the darkest 2% of the image, which is right only where part of the picture is empty"}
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
  let cells, cut = 0, tiny = 0, joined = 0, made = 0, dim = 0, odd = [];
  const bar = !own && q.bar !== false ? scaleBar(w, h, input.pixels) : { found: [] };
  // without a cutoff the cells are measured but not divided: this shows where a control image lies
  const open = q.cut === 'Typed value' && !(q.level > 0 && (!q.two || q.level2 > 0));
  if (q.two && !(q.b < input.pixels.length)) throw Error('This image has no second channel to compare with.');
  if (q.two && q.a === q.b) throw Error('Choose two different markers.');
  if (q.bg === 'Regions ticked bkg' && !bkg.length) throw Error('There is no region ticked bkg. Draw one without cells, or choose another background.');
  if (own) {
    if (!regions.length) throw Error('There are no regions. Draw or import the cells, or let nuclei be found in a stain.');
    cells = regions.map(r => ({ name: r.name, px: r.pixels }));
  } else {
    // nuclei: smoothed stain above Otsu's threshold, holes filled, small and cut ones dropped
    const F = smooth(bar.found.reduce((P, f) => fillIn(P, w, h, bar.mask, f.along), input.pixels[q.nuc]), w, h, q.sigma),
      low = q.find === 'Typed value' ? NaN : li(F),
      limit = q.find === 'Typed value' ? q.nuclevel : q.find?.startsWith('Li') ? low : otsu(F),
      on = Uint8Array.from(F, v => v > limit ? 1 : 0);
    used.push({ name: 'Threshold of the smoothed nuclear stain', value: limit });
    for (const g of groups(w, h, i => !on[i], false).list) if (!g.edge) for (const i of g.px) on[i] = 1;
    // objects above Li's lower threshold of even shape in which nothing was found: possibly dim nuclei
    if (low < limit) dim = groups(w, h, i => F[i] > low, true).list.filter(g => g.px.length >= q.small && !g.px.some(i => on[i]) && fill(outline(w, g.px)) >= 0.88).length;
    const parts = groups(w, h, i => on[i], true).list.filter(g => g.px.length >= q.small || (tiny++, false)),
      apart = divide(w, h, parts, 1.1, q.small);
    joined = apart.filter(g => g.of > 1).length && parts.length - apart.filter(g => g.of === 1).length;
    made = apart.filter(g => g.of > 1).length;
    cells = (q.split === false ? parts : apart).filter(g => {
      if (g.edge) {
        cut++;
        return false;
      }
      return true;
    }).map((g, i) => ({ name: 'Nucleus ' + (i + 1), px: g.px, of: g.of || 1 }));
    // a single nucleus fills about 95% of its convex outline; much less points to nuclei that touch
    odd = cells.filter(k => fill(outline(w, k.px)) < 0.88);
    if (!cells.length) throw Error('No nuclei were found.');
  }
  // brightness of a cell: its pixels without those of a scale bar that lies over it
  if (bar.found.length) for (const k of cells) k.seen = k.px.filter(i => !bar.mask[i]);
  const drawnBack = q.bg === 'Regions ticked bkg' || q.bg === 'Automatic' && bkg.length > 0;
  const marks = [[q.a, q.level, 'marker'], ...(q.two ? [[q.b, q.level2, 'second marker']] : [])].map(([c, typed, name]) => {
    const P = input.pixels[c],
      back = q.bg === 'None' ? 0 : drawnBack ? bkg.reduce((s, r) => s + mean(P, r.pixels), 0) / bkg.length : percentile(P, 2),
      // value of a cell = its mean - background; positive when it is above the cutoff
      v = cells.map(k => mean(P, k.seen?.length ? k.seen : k.px) - back);
    if (q.cut !== 'Typed value' && cells.length < 10) throw Error('Otsu needs at least 10 cells. Type a cutoff instead.');
    const limit = q.cut === 'Typed value' ? typed : otsu(v);
    used.push({ name: 'Background of the ' + name, value: back }, { name: 'Background taken from', value: q.bg === 'None' ? 'none' : drawnBack ? 'regions ticked bkg' : 'darkest 2% of the image' }, { name: 'Cutoff of the ' + name, value: limit });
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
  const number = new Int32Array(w * h);
  cells.forEach((k, j) => { for (const i of k.px) number[i] = j + 1; });
  cells.forEach((k, j) => {
    const s = new Set(k.px),
      a = !open && A.pos[j],
      b = B?.pos[j],
      c = open ? [0, 200, 255] : a && b ? [255, 210, 0] : a ? [0, 230, 110] : b ? [255, 70, 220] : [90, 130, 255];
    for (const i of k.px) {
      const x = i % w;
      if (!x || x === w - 1 || !s.has(i - 1) || !s.has(i + 1) || !s.has(i - w) || !s.has(i + w)) paint(i, c);
      // the cut between two parts of a divided object
      if (k.of > 1 && [x < w - 1 ? i + 1 : i, i + w].some(o => number[o] && number[o] !== j + 1)) paint(i, [255, 255, 255]);
    }
    // a frame around an object that may still be more than one nucleus
    if (odd.includes(k)) {
      const xs = k.px.map(i => i % w), ys = k.px.map(i => Math.floor(i / w)), x0 = Math.max(0, xs.reduce((a, b) => Math.min(a, b)) - 4), x1 = Math.min(w - 1, xs.reduce((a, b) => Math.max(a, b)) + 4), y0 = Math.max(0, ys.reduce((a, b) => Math.min(a, b)) - 4), y1 = Math.min(h - 1, ys.reduce((a, b) => Math.max(a, b)) + 4);
      for (let x = x0; x <= x1; x++) for (const y of [y0, y1]) paint(y * w + x, [255, 160, 0]);
      for (let y = y0; y <= y1; y++) for (const x of [x0, x1]) paint(y * w + x, [255, 160, 0]);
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
      series: [{ name: 'cells', x: rank, y: order.map(i => A.v[i]) }, ...(open ? [] : [{ name: 'cutoff', x: [1, n], y: [A.limit, A.limit] }])]
    }];
  const left = [tiny && tiny + ' too small', cut && cut + ' cut by the image edge'].filter(Boolean),
    more = [];
  if (q.bg !== 'None') more.push(drawnBack ? 'Background: from the regions ticked bkg.' : 'Background: the darkest 2% of the image. This is right only where part of the picture is empty. If cells fill the whole picture, positive cells can be missed: draw a region without cells and tick bkg.');
  if (dim) more.push('Not counted: ' + dim + (dim === 1 ? ' dim object' : ' dim objects') + '. If these are nuclei, choose the threshold Li, and check in the picture that it takes no background.');
  if (joined) more.push(q.split === false ? 'Look at the picture: ' + joined + ' of the objects look like touching nuclei and are counted as one each. Tick Divide touching nuclei to count them apart.' : 'Divided: ' + joined + (joined === 1 ? ' object' : ' objects') + ' into ' + made + ' nuclei. The cuts are white in the picture. Untick Divide touching nuclei to count each object as one.');
  if (odd.length && q.split !== false) more.push('Look at the picture: ' + odd.length + (odd.length === 1 ? ' object has' : ' objects have') + ' an uneven shape, framed in orange. This can be nuclei that touch, a nucleus found only in part, or dirt.');
  if (bar.found.length) more.push('A scale bar was found in the picture and ignored, at ' + bar.found.map(f => f.along === 'x' ? 'x ' + f.i + ' to ' + f.e + ', y ' + f.j0 : 'x ' + f.j0 + ', y ' + f.i + ' to ' + f.e).join('; ') + '. Export images without a scale bar when you want to measure them.');
  const cellTable = () => ({
    name: 'Cells',
    columns: ['cell', 'x_px', 'y_px', 'pixels', 'marker_minus_background', 'marker_positive', ...(B ? ['second_minus_background', 'second_positive'] : [])],
    rows: cells.map((k, i) => {
      let x = 0, y = 0;
      for (const p of k.px) {
        x += p % w;
        y += Math.floor(p / w);
      }
      return [k.name, x / k.px.length + 0.5, y / k.px.length + 0.5, k.px.length, A.v[i], open ? '' : A.pos[i] ? 'yes' : 'no', ...(B ? [B.v[i], open ? '' : B.pos[i] ? 'yes' : 'no'] : [])];
    })
  });
  // a value left empty would be compared as 0
  if (open) return {
    used: used.filter(u => !u.name.startsWith('Cutoff')),
    plots,
    notes: [n + ' cells measured. ' + (q.two ? 'A cutoff is still empty' : 'The cutoff is still empty') + ', so no cell is called positive.' + (left.length ? ' Left out: ' + left.join(', ') + '.' : ''), 'Take the cutoff from a control image without the antibody or the marker: open it, run this add-on, and choose a cutoff above most of its cells. Then use the same cutoff for all images.', ...more],
    tables: [cellTable()],
    images: [{ name: 'Cells', width: w, height: h, data }]
  };
  return {
    used,
    plots,
    notes: [sum[0][1] + ' of ' + n + ' cells are positive (' + pct(sum[0][1]).toFixed(1) + '%).' + (left.length ? ' Left out: ' + left.join(', ') + '.' : ''), ...more, 'Positive = mean of the raw pixels of the cell minus the background is above the cutoff.' + (q.cut === 'Typed value' ? '' : ' Otsu always divides the cells into two groups, also when all are positive or all are negative, and gives each image its own cutoff. Look at the plot, and use a typed cutoff to compare images.'), 'Outlines: green positive, blue negative' + (B ? ', magenta second marker only, yellow both' : '') + '. Cells of one animal or dish are not independent: compare percentages per animal or dish.'],
    tables: [{
      name: 'Summary',
      columns: ['group', 'cells', 'of', 'percent'],
      rows: sum.map(([g, k]) => [g, k, n, pct(k)])
    }, cellTable()],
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
  // two discs of radius 10 whose centers are 16 pixels apart, one oval, and a white line of 60 x 2 pixels
  const W = 120, H = 60, C = new Uint16Array(W * H).fill(10), D = new Uint16Array(W * H).fill(10);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (Math.hypot(x - 25, y - 20) <= 10 || Math.hypot(x - 41, y - 20) <= 10 || ((x - 85) / 18) ** 2 + ((y - 20) / 9) ** 2 <= 1) C[y * W + x] = 200;
    if (x >= 20 && x < 80 && (y === 50 || y === 51)) C[y * W + x] = D[y * W + x] = 255;
  }
  const f = p => run({ params: { ...base, cells: 'Nuclei found in a stain', two: false, ...p }, image: { width: W, height: H }, pixels: [C, D], regions: [] }).tables[1].rows.length;
  return [eq('Two touching discs and an oval are three nuclei', f({}), 3), eq('The same without dividing', f({ split: false }), 2), eq('The same with the scale bar counted', f({ bar: false }), 4), eq('Positive', t[0].rows[0][3], 50), eq('Both positive', t[0].rows[3][3], 25), eq('Neither', t[0].rows[6][3], 25), eq('Mean 500 - 50', t[1].rows[0][4], 450), eq('Two bright nuclei found in the stain', u[1].rows.length, 2)];
}
