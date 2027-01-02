/* ZN-ADDON
{
  "id": "object-shapes",
  "name": "Count and measure objects",
  "version": "1.2.3",
  "changes": "Says so when objects that are cut by the image edge make the number per area and the area covered too low. The numbers are the same as before.",
  "api": 1,
  "purpose": "Finds separate objects by a threshold, or takes your regions, and measures number, area, shape and brightness.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["touching", "stained area", "area covered", 
    "object",
    "objects",
    "count",
    "area",
    "size",
    "shape",
    "particle",
    "particles",
    "analyze",
    "measure",
    "morphology",
    "circularity",
    "roundness",
    "perimeter",
    "feret",
    "diameter",
    "length",
    "width",
    "aspect",
    "solidity",
    "colony",
    "colonies",
    "seed",
    "droplet",
    "stained",
    "covered",
    "coverage",
    "percent",
    "confluence",
    "fibrosis",
    "nuclei",
    "cells",
    "grain",
    "leaf"
  ],
  "references": [
    "Otsu N (1979) IEEE Trans Syst Man Cybern 9:62-66 (threshold). doi:10.1109/TSMC.1979.4310076",
    "Li CH, Tam PKS (1998) Pattern Recognit Lett 19:771-776 (Li's threshold). doi:10.1016/S0167-8655(98)00057-9",
    "Benkrid K, Crookes D (2000) Design and FPGA implementation of a perimeter estimator. Queen's University of Belfast (perimeter, as in scikit-image)",
    "Schneider CA, Rasband WS, Eliceiri KW (2012) Nat Methods 9:671-675 (ImageJ, Analyze Particles). doi:10.1038/nmeth.2089",
    "Kumar S et al. (2006) Pattern Recognit 39:1088-1098 (cutting at dents that face each other; here with one simple rule). doi:10.1016/j.patcog.2005.11.014"
  ],
  "method": [
    "Objects are groups of touching pixels above (or below) a threshold (Otsu, Li or typed), or your regions.",
    "Touching objects, when chosen: cut along the line between two dents of the outline (at least 2 pixels and 5% of its diameter deep) when that line is shorter than 1.1 x the diameter of a circle with the area of the smaller part, and the parts are rounder than the whole.",
    "Scale bar: a straight line, 40 pixels or longer and at least 8 times longer than thick, in which every channel has its largest value. It is filled in from its two sides to find the objects and is left out of the brightness.",
    "Length and width: axes of the ellipse with the same second moments. Circularity = 4 pi area / perimeter squared. Solidity = area / area of the convex hull.",
    "Feret diameter: the largest distance between two points of the outline."
  ],
  "tested": "Objects, area, perimeter, ellipse axes, angle, Feret diameter, solidity and brightness against scikit-image and SciPy on a computed image",
  "checked": "independent",
  "needs": {
    "pixels": "frame",
    "channels": 1,
    "regions": 0
  },
  "inputs": [
    {"key": "ch", "label": "Channel", "type": "channel", "default": 0},
    {"key": "what", "label": "Objects", "type": "choice", "options": ["Brighter than a threshold", "Darker than a threshold", "The regions drawn or imported"], "default": "Brighter than a threshold", "help": "Darker suits stained tissue or colonies on a white background. Regions can come from Cellpose, StarDist or ImageJ."},
    {"key": "sigma", "label": "Smoothing (pixels)", "type": "number", "slider": [0,8], "more": true, "default": 1, "min": 0, "max": 20, "step": 0.5, "help": "Gaussian sigma, used only to find the objects. Brightness is measured in the raw pixels."},
    {"key": "method", "label": "Threshold", "type": "choice", "options": ["Otsu", "Li (lower, finds dim ones)", "Typed value"], "default": "Otsu", "help": "Otsu finds a value for each image. Li gives a lower one: take it when dim ones are missed, and check that no background is included. Type a value to use the same one for all images you compare."},
    {"key": "level", "label": "Threshold value", "type": "number", "histogram": "ch", "default": 500, "when": {"key": "method", "is": "Typed value"}},
    {"key": "small", "label": "Smallest object area (pixels)", "type": "number", "draw": "area", "default": 20, "min": 1, "step": 1},
    {"key": "large", "label": "Largest object area (pixels, 0 = no limit)", "type": "number", "draw": "area", "default": 0, "min": 0, "step": 1},
    {"key": "holes", "label": "Fill holes", "type": "check", "more": true, "default": true, "help": ""},
    {"key": "split", "label": "Divide touching objects", "type": "check", "default": false, "help": "For round objects such as nuclei, seeds or colonies: cuts an object at its waist, where two dents of its outline face each other. Leave it off for branched or irregular objects"},
    {"key": "bar", "label": "Ignore a scale bar in the picture", "type": "check", "more": true, "default": true, "help": "A thin white line and its label, burned into the picture, would count as an object", "when": {"key": "what", "is": "Brighter than a threshold"}},
    {"key": "edge", "label": "Leave out objects cut by the image edge", "type": "check", "more": true, "default": true, "help": "Their size and shape are not known. Switch off to measure the area covered."}
  ]
}
*/
// Finds objects, then describes each one from its pixels.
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
// Perimeter from the pattern of border pixels (Benkrid & Crookes); a pixel outside the object or the image is background.
function perimeter(set, px, w, h) {
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && set.has(y * w + x), border = new Set();
  for (const i of px) {
    const x = i % w, y = (i - x) / w;
    if (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) border.add(i);
  }
  let sum = 0;
  for (const i of border) {
    const x = i % w,
      y = (i - x) / w,
      on = (a, b) => x + a >= 0 && y + b >= 0 && x + a < w && y + b < h && border.has(i + b * w + a) ? 1 : 0;
    // each border pixel adds 1, sqrt 2 or (1 + sqrt 2) / 2, depending on how it continues to its neighbors
    const s = on(1, 0) + on(-1, 0) + on(0, 1) + on(0, -1),
      d = on(1, 1) + on(-1, 1) + on(1, -1) + on(-1, -1),
      c = 1 + 2 * s + 10 * d;
    if ([5, 7, 15, 17, 25, 27].includes(c)) sum += 1;else if (c === 21 || c === 33) sum += Math.SQRT2;
    else if (c === 13 || c === 23) sum += (1 + Math.SQRT2) / 2;
  }
  return sum;
}
// Convex hull of the pixel corners, in units of length.
function hull(px, w, ux, uy) {
  const row = new Map();
  for (const i of px) {
    const x = i % w, y = (i - x) / w;
    for (const v of [y, y + 1]) {
      const r = row.get(v);
      if (!r) row.set(v, [x, x + 1]);
      else {
        r[0] = Math.min(r[0], x);
        r[1] = Math.max(r[1], x + 1);
      }
    }
  }
  const pts = [...row].flatMap(([y, [a, b]]) => [[a * ux, y * uy], [b * ux, y * uy]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  // monotone chain: walk along the sorted points and drop every one that would make a right turn
  const half = l => {
    const r = [];
    for (const p of l) {
      while (r.length > 1 && cross(r[r.length - 2], r[r.length - 1], p) <= 0) r.pop();
      r.push(p);
    }
    r.pop();
    return r;
  };
  return [...half(pts), ...half(pts.slice().reverse())];
}
function describe(px, P, w, h, ux, uy) {
  const n = px.length, set = new Set(px);
  let x = 0, y = 0, s = 0;
  for (const i of px) {
    x += i % w;
    y += Math.floor(i / w);
    s += P[i];
  }
  x /= n;
  y /= n;
  // second moments (variances and covariance) of the pixel positions
  let a = 0, b = 0, c = 0;
  for (const i of px) {
    const dx = (i % w - x) * ux, dy = (Math.floor(i / w) - y) * uy;
    a += dx * dx;
    b += dy * dy;
    c += dx * dy;
  }
  a = a / n + ux * ux / 12;
  b = b / n + uy * uy / 12;
  c /= n; // a pixel is a square, not a point
  // axes of the ellipse with the same moments: 4 sqrt(eigenvalue)
  const d = Math.sqrt((a - b) ** 2 + 4 * c * c),
    major = 4 * Math.sqrt((a + b + d) / 2),
    minor = 4 * Math.sqrt(Math.max(0, (a + b - d) / 2)),
    H = hull(px, w, ux, uy);
  // direction of the long axis: 1/2 atan2(2 cov, var x - var y), counted counterclockwise
  let angle = d > 1e-9 * (a + b) ? -0.5 * Math.atan2(2 * c, a - b) * 180 / Math.PI + 0 : NaN;
  if (angle < 0) angle += 180;
  if (angle >= 180) angle -= 180;
  // Feret diameter: largest distance between two hull points; ha: twice the hull area (shoelace formula)
  let feret = 0, ha = 0;
  H.forEach((p, i) => {
    const q = H[(i + 1) % H.length];
    ha += p[0] * q[1] - q[0] * p[1];
    for (const r of H) feret = Math.max(feret, Math.hypot(p[0] - r[0], p[1] - r[1]));
  });
  // circularity = 4 pi area / perimeter^2; solidity = area / hull area
  const area = n * ux * uy, per = Math.abs(ux / uy - 1) < 0.01 ? perimeter(set, px, w, h) * ux : NaN;
  return {
    x,
    y,
    n,
    area,
    per,
    circ: per > 0 ? 4 * Math.PI * area / (per * per) : NaN,
    major,
    minor,
    ratio: major / minor,
    angle,
    feret,
    solidity: area / (Math.abs(ha) / 2),
    mean: s / n,
    sum: s
  };
}
function run(input) {
  const q = input.params,
    { width: w, height: h, pixelSizeUm: um } = input.image,
    P = input.pixels[q.ch],
    drawn = q.what === 'The regions drawn or imported',
    ux = um ? um[0] : 1,
    uy = um ? um[1] : 1,
    unit = um ? 'um' : 'px',
    used = [];
  const regions = input.regions.filter(r => !r.background && r.pixels.length);
  const bar = drawn || q.bar === false || q.what === 'Darker than a threshold' ? { found: [] } : scaleBar(w, h, input.pixels);
  let joined = 0, made = 0;
  let objects, all = 0, cut = 0, tiny = 0, big = 0, away = 0, places;
  if (drawn) {
    if (!regions.length) throw Error('There are no regions. Draw or import some, or let the objects be found by a threshold.');
    objects = regions.map(r => ({
      px: Array.from(r.pixels),
      name: r.name,
      edge: r.pixels.some(i => i % w === 0 || i % w === w - 1 || i < w || i >= w * (h - 1))
    }));
    places = [{ name: 'Whole image', size: w * h }];
  } else {
    const F = smooth(bar.found.reduce((A, f) => fillIn(A, w, h, bar.mask, f.along), P), w, h, q.sigma),
      limit = q.method === 'Otsu' ? otsu(F) : q.method?.startsWith('Li') ? li(F) : q.level,
      dark = q.what === 'Darker than a threshold',
      on = Uint8Array.from(F, v => (dark ? v < limit : v > limit) ? 1 : 0);
    used.push({ name: 'Threshold of the smoothed image', value: limit });
    if (q.holes) for (const g of groups(w, h, i => !on[i], false).list) if (!g.edge) for (const i of g.px) on[i] = 1;
    objects = groups(w, h, i => on[i], true).list;
    const apart = divide(w, h, objects.filter(o => o.px.length >= q.small), 1.1, q.small);
    joined = objects.filter(o => o.px.length >= q.small).length - apart.filter(o => o.of === 1).length;
    made = apart.filter(o => o.of > 1).length;
    if (q.split) objects = [...apart, ...objects.filter(o => o.px.length < q.small)];
    places = regions.length ? regions.map(r => ({ name: r.name, size: r.pixels.length, set: new Set(r.pixels) })) : [{ name: 'Whole image', size: w * h }];
  }
  all = objects.length;
  const rows = [], from = [], kept = [], covered = places.map(() => new Set());
  for (const o of objects) {
    if (o.px.length < q.small) {
      tiny++;
      continue;
    }
    if (q.large > 0 && o.px.length > q.large) {
      big++;
      continue;
    }
    if (q.edge && o.edge) {
      cut++;
      continue;
    }
    const s = describe(o.px, P, w, h, ux, uy),
      c = Math.round(s.y) * w + Math.round(s.x),
      where = places.map((p, k) => k).filter(k => !places[k].set || places[k].set.has(c));
    places.forEach((p, k) => { for (const i of o.px) if (!p.set || p.set.has(i)) covered[k].add(i); });
    if (!where.length) {
      away++;
      continue;
    }
    kept.push(o);
    for (const k of where) {
      from.push(k);
      rows.push([places[k].name, o.name || String(kept.length), s.x + 0.5, s.y + 0.5, s.n, s.area, s.per, s.circ, s.major, s.minor, s.ratio, s.angle, s.feret, s.solidity, s.mean, s.sum, unit]);
    }
  }
  const sum = places.map((p, k) => {
    const v = rows.filter((_, i) => from[i] === k),
      col = c => v.map(r => r[c]).filter(Number.isFinite),
      med = c => col(c).length ? percentile(col(c), 50) : NaN,
      a = col(5),
      m = a.reduce((x, y) => x + y, 0) / a.length;
    return [p.name, v.length, v.length / (p.size * ux * uy), covered[k].size * ux * uy, 100 * covered[k].size / p.size, a.length ? m : NaN, med(5), a.length > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)) : NaN, med(7), med(10), med(14), unit];
  });
  const lo = percentile(P, 0.5),
    hi = Math.max(lo + 1e-9, percentile(P, 99.8)),
    data = new Uint8Array(w * h * 3),
    paint = (i, c) => { for (let k = 0; k < 3; k++) data[3 * i + k] = c[k]; };
  for (let i = 0; i < P.length; i++) {
    const v = Math.max(0, Math.min(255, 255 * (P[i] - lo) / (hi - lo)));
    paint(i, [v, v, v]);
  }
  const mark = (o, c) => {
      const s = new Set(o.px);
      for (const i of o.px) {
        const x = i % w;
        if (!x || x === w - 1 || !s.has(i - 1) || !s.has(i + 1) || !s.has(i - w) || !s.has(i + w)) paint(i, c);
      }
    },
    good = new Set(kept);
  for (const o of objects) if (!good.has(o) && o.px.length >= q.small) mark(o, [255, 60, 60]);
  for (const o of kept) mark(o, [0, 220, 255]);
  const left = [tiny && tiny + ' smaller than the smallest', big && big + ' larger than the largest', cut && cut + ' cut by the image edge', away && away + ' outside the regions'].filter(Boolean);
  const more = [];
  if (cut) more.push('Objects per area and area covered are too low here, because objects cut by the image edge are left out while the whole area is counted. Untick Leave out objects cut by the image edge for these two.');
  if (joined) more.push(q.split ? 'Divided: ' + joined + (joined === 1 ? ' object' : ' objects') + ' into ' + made + '. Untick Divide touching objects to count each as one.' : 'Objects that touch count as one: ' + joined + ' of them look like several. If they are round, such as nuclei or seeds, tick Divide touching objects.');
  if (bar.found.length) more.push('A scale bar was found in the picture and ignored, at ' + bar.found.map(f => f.along === 'x' ? 'x ' + f.i + ' to ' + f.e + ', y ' + f.j0 : 'x ' + f.j0 + ', y ' + f.i + ' to ' + f.e).join('; ') + '. Export images without a scale bar when you want to measure them.');
  return {
    used,
    notes: [kept.length + ' of ' + all + ' objects measured.' + (left.length ? ' Left out: ' + left.join(', ') + '.' : ''), drawn ? 'Each region counts as one object.' : 'Check the picture: cyan measured, red left out. For crowded cells, segment them in Cellpose or StarDist and import the regions.', ...more, 'Length and width: axes of the ellipse with the same second moments, each pixel taken as a small square (scikit-image takes it as a point, which gives slightly smaller values for tiny objects). Angle: 0 is horizontal, counted counterclockwise. Circularity = 4 pi area / perimeter^2; it can exceed 1 for objects of a few pixels. Feret: largest distance between two pixel corners. Solidity = area / area of the convex hull.', 'Area covered counts the pixels of measured objects' + (regions.length && !drawn ? ' inside each region' : '') + '. An object belongs to a region when its center lies in it.' + (um ? '' : ' The file holds no pixel size: all lengths are in pixels.') + (Math.abs(ux / uy - 1) < 0.01 ? '' : ' Pixels are not square: no perimeter is given.')],
    tables: [{
      name: 'Summary',
      columns: ['region', 'objects', 'objects_per_unit_area', 'area_covered', 'area_covered_pct', 'mean_area', 'median_area', 'sd_area', 'median_circularity', 'median_length_to_width', 'median_brightness', 'unit'],
      rows: sum
    }, {
      name: 'Objects',
      columns: ['region', 'object', 'x_px', 'y_px', 'pixels', 'area', 'perimeter', 'circularity', 'length', 'width', 'length_to_width', 'angle_deg', 'feret_diameter', 'solidity', 'mean_brightness', 'summed_brightness', 'unit'],
      rows
    }],
    images: [{ name: 'Objects', width: w, height: h, data }]
  };
}
// A rectangle of 20 x 10 pixels and one of 4 x 4, value 100 on 0; the answers follow from the definitions.
function check() {
  const w = 60, h = 40, P = new Uint16Array(w * h);
  for (let y = 10; y < 20; y++) for (let x = 5; x < 25; x++) P[y * w + x] = 100;
  for (let y = 30; y < 34; y++) for (let x = 40; x < 44; x++) P[y * w + x] = 100;
  const t = run({
      params: {
        ch: 0,
        what: 'Brighter than a threshold',
        sigma: 0,
        method: 'Otsu',
        small: 1,
        large: 0,
        holes: true,
        edge: true
      },
      image: { width: w, height: h, pixelSizeUm: [0.5, 0.5] },
      pixels: [P],
      regions: []
    }).tables,
    r = t[1].rows,
    near = (name, got, expected) => ({ name, got, expected, tolerance: 1e-9 });
  return [near('Objects', r.length, 2), near('Area 200 x 0.25', r[0][5], 50), near('Perimeter of the border pixels, 2 x (19 + 9) x 0.5', r[0][6], 28), near('Length 20 x 0.5 x 4 / sqrt(12)', r[0][8], 40 / Math.sqrt(12)), near('Width 10 x 0.5 x 4 / sqrt(12)', r[0][9], 20 / Math.sqrt(12)), near('Angle', r[0][11], 0), near('Feret: diagonal', r[0][12], Math.hypot(10, 5)), near('Solidity', r[0][13], 1), near('Area covered in percent', t[0].rows[0][4], 9)];
}
