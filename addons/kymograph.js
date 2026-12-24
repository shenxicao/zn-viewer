/* ZN-ADDON
{
  "id": "kymograph",
  "name": "Kymograph",
  "version": "1.0.0",
  "api": 1,
  "purpose": "Intensity along a line you drew, at every time point, as one picture: position from left to right, time from top to bottom. Moving things become slanted lines.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": [
    "kymograph",
    "kymogram",
    "line",
    "time",
    "space-time",
    "axonal",
    "transport",
    "vesicle",
    "moving",
    "velocity",
    "speed",
    "trafficking",
    "cilia",
    "flagellum",
    "wave",
    "propagation",
    "scan"
  ],
  "references": [
    "Schneider CA, Rasband WS, Eliceiri KW (2012) Nat Methods 9:671-675 (ImageJ, Reslice). doi:10.1038/nmeth.2089"
  ],
  "method": [
    "For every time point, the values along the line are read with bilinear interpolation, one per pixel length, and stacked from top to bottom.",
    "The speed is the slope of a straight line through the brightest position at each time point."
  ],
  "tested": "Every value against SciPy map_coordinates (bilinear) on a computed movie, and the speed of a spot moving at a known speed",
  "checked": "independent",
  "needs": {
    "pixels": "movie",
    "channels": 1,
    "regions": 0,
    "lines": 1
  },
  "inputs": [
    {"key": "ch", "label": "Channel", "type": "channel", "default": 0},
    {"key": "width", "label": "Line width (pixels)", "type": "number", "default": 3, "min": 1, "max": 200, "step": 1, "help": "Uses this many parallel lines, one pixel apart, centred on the line you drew"},
    {"key": "join", "label": "Across the width take the", "type": "choice", "options": ["Mean", "Maximum"], "default": "Mean", "help": "Maximum shows small bright particles better; the mean is the choice for measuring brightness"},
    {"key": "level", "label": "Remove the still background from the picture", "type": "check", "default": false, "help": "Subtracts the median over time at each position, so that moving things stand out. The table keeps the measured values."},
    {"key": "speed", "label": "Speed of the brightest spot", "type": "check", "default": false, "help": "Follows the brightest position in each time point and fits a straight line. Only for one bright thing moving at a steady speed."}
  ]
}
*/
// Bilinear value at (x, y), where the centre of the first pixel is (0.5, 0.5). NaN outside the image.
function at(P, w, h, x, y) {
  if (x < 0 || y < 0 || x > w || y > h) return NaN;
  // the four pixels around the point, weighted by how near they are
  const X = Math.min(w - 1, Math.max(0, x - 0.5)),
    Y = Math.min(h - 1, Math.max(0, y - 0.5)),
    x0 = Math.floor(X),
    y0 = Math.floor(Y),
    x1 = Math.min(w - 1, x0 + 1),
    y1 = Math.min(h - 1, y0 + 1),
    a = X - x0,
    b = Y - y0;
  return (1 - b) * ((1 - a) * P[y0 * w + x0] + a * P[y0 * w + x1]) + b * ((1 - a) * P[y1 * w + x0] + a * P[y1 * w + x1]);
}
const median = v => { const s = Float64Array.from(v.filter(Number.isFinite)).sort(), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : NaN; };
function run(input) {
  const q = input.params,
    { width: w, height: h, pixelSizeUm: um } = input.image,
    M = input.pixels[q.ch],
    W = Math.round(q.width);
  if (!Array.isArray(M)) throw Error('This add-on needs ZN Viewer 2.8.3 or later.');
  if (M.length < 2) throw Error('This needs a time-lapse.');
  if (!input.lines.length) throw Error('Draw a line with the Measure tool (M) first.');
  const T = input.time.values,
    tu = input.time.unit,
    unit = um ? 'um' : 'px',
    values = [],
    speeds = [],
    images = [],
    used = [],
    plots = [];
  let outside = 0;
  for (const l of input.lines.slice(0, 8)) {
    const dx = l.x2 - l.x1, dy = l.y2 - l.y1, L = Math.hypot(dx, dy);
    if (!(L >= 1)) continue;
    const n = Math.max(1, Math.round(L)),
      len = um ? Math.hypot(dx * um[0], dy * um[1]) : L,
      K = M.map(P => Array.from({ length: n + 1 }, (_, i) => {
        // point i on the line, then W points across it, one pixel apart
        const x = l.x1 + dx * i / n, y = l.y1 + dy * i / n;
        let s = 0, m = 0, top = -Infinity;
        for (let j = 0; j < W; j++) {
          const o = j - (W - 1) / 2, v = at(P, w, h, x - dy / L * o, y + dx / L * o);
          if (Number.isFinite(v)) {
            s += v;
            m++;
            if (v > top) top = v;
          } else outside++;
        }
        return m ? q.join === 'Maximum' ? top : s / m : NaN;
      }));
    K.forEach((r, t) => values.push([l.name, t + 1, T[t], ...[r]]));
    // what does not move is the median over time at each position; it can be subtracted
    const still = q.level ? Array.from({ length: n + 1 }, (_, i) => median(K.map(r => r[i]))) : null,
      D = still ? K.map(r => r.map((v, i) => v - still[i])) : K,
      sorted = Float64Array.from(D.flat().filter(Number.isFinite)).sort(),
      lo = sorted[Math.floor(sorted.length * 0.005)],
      hi = Math.max(lo + 1e-9, sorted[Math.ceil(sorted.length * 0.998) - 1]);
    const zx = Math.max(1, Math.min(8, Math.floor(600 / (n + 1)))),
      zy = Math.max(1, Math.min(8, Math.floor(600 / M.length))),
      iw = (n + 1) * zx,
      ih = M.length * zy,
      data = new Uint8Array(iw * ih * 3);
    for (let y = 0; y < ih; y++) for (let x = 0; x < iw; x++) {
      const v = Math.max(0, Math.min(255, 255 * (D[Math.floor(y / zy)][Math.floor(x / zx)] - lo) / (hi - lo))) || 0,
        i = 3 * (y * iw + x);
      data[i] = data[i + 1] = data[i + 2] = v;
    }
    images.push({ name: 'Kymograph ' + l.name, width: iw, height: ih, data });
    used.push({
      name: l.name + ': black and white of the picture',
      value: +lo.toPrecision(6) + ' and ' + +hi.toPrecision(6)
    }, { name: l.name + ': picture enlarged', value: zx + ' x along the line, ' + zy + ' x in time' });
    let v = NaN, r2 = NaN;
    if (q.speed) {
      const src = still ? D : K,
        pos = src.map(r => {
          let b = -1;
          r.forEach((x, i) => { if (Number.isFinite(x) && (b < 0 || x > r[b])) b = i; });
          return b < 0 ? NaN : len * b / n;
        }),
        ok = pos.map((p, i) => i).filter(i => Number.isFinite(pos[i])),
        mt = ok.reduce((s, i) => s + T[i], 0) / ok.length,
        mp = ok.reduce((s, i) => s + pos[i], 0) / ok.length;
      let a = 0, b = 0, c = 0;
      for (const i of ok) {
        // regression of the brightest position on time: speed = sum(dt dp) / sum(dt^2), R2 = r squared
        a += (T[i] - mt) ** 2;
        b += (T[i] - mt) * (pos[i] - mp);
        c += (pos[i] - mp) ** 2;
      }
      v = b / a;
      r2 = c > 0 ? b * b / (a * c) : NaN;
      plots.push({
        title: 'Brightest position, ' + l.name,
        xLabel: 'Time (' + tu + ')',
        yLabel: 'Position (' + unit + ')',
        kind: 'line',
        series: [{ name: 'brightest position', x: ok.map(i => T[i]), y: ok.map(i => pos[i]) }, { name: 'straight line', x: ok.map(i => T[i]), y: ok.map(i => mp + v * (T[i] - mt)) }]
      });
    }
    speeds.push([l.name, len, unit, n + 1, M.length, T[T.length - 1] - T[0], tu, l.x1, l.y1, l.x2, l.y2, W, v, unit + '/' + (tu === 's' ? 's' : 'frame'), r2]);
  }
  if (!speeds.length) throw Error('The lines are shorter than one pixel.');
  const count = values.reduce((s, r) => s + r[3].length, 0), rows = [];
  if (count <= 300000) for (const [name, t, time, r] of values) {
    const s = speeds.find(x => x[0] === name);
    r.forEach((v, i) => rows.push([name, t, time, s[1] * i / (s[3] - 1), v]));
  }
  return {
    used,
    images,
    plots,
    notes: ['Left to right: from the start to the end of the line. Top to bottom: time. Raw pixel values, one per pixel length, bilinear interpolation, ' + q.join.toLowerCase() + ' of ' + W + ' parallel line' + (W > 1 ? 's' : '') + '.', 'The line stays where it is: if the tissue drifts, still things look as if they move. Things that leave the line are lost.' + (tu === 's' ? '' : ' The file holds no times: type the seconds per frame in ZN Viewer to get them.'), ...(q.speed ? ['Speed: slope of a straight line through the brightest position in every time point; positive from the start towards the end of the line. Look at the plot: with several moving things, or when R2 is low, the number means nothing.'] : []), ...(count > 300000 ? ['More than 300,000 values: only the picture is given. Use a shorter line for the table.'] : []), ...(input.lines.length > 8 ? ['Only the first 8 lines were used.'] : []), ...(outside ? ['Parts of a line outside the image were left out.'] : [])],
    tables: [{
      name: 'Lines',
      columns: ['line', 'length', 'length_unit', 'positions', 'time_points', 'duration', 'time_unit', 'x1_px', 'y1_px', 'x2_px', 'y2_px', 'width_px', 'speed_of_brightest', 'speed_unit', 'r_squared'],
      rows: speeds
    }, ...(rows.length ? [{
      name: 'Values',
      columns: ['line', 'time_point', 'time', 'position', 'value'],
      rows
    }] : [])]
  };
}
// One bright pixel that moves 2 pixels per image; 0.5 um pixels, 0.1 s per image: 10 um/s.
function check() {
  const w = 60,
    h = 9,
    M = Array.from({ length: 20 }, (_, t) => {
      const P = new Uint16Array(w * h).fill(10);
      P[4 * w + 5 + 2 * t] = 500;
      return P;
    });
  const r = run({
    params: { ch: 0, width: 1, join: 'Mean', level: false, speed: true },
    image: { width: w, height: h, pixelSizeUm: [0.5, 0.5] },
    time: { values: M.map((_, i) => i * 0.1), unit: 's' },
    pixels: [M],
    lines: [{ name: 'Line 1', x1: 2.5, y1: 4.5, x2: 52.5, y2: 4.5 }]
  }).tables;
  return [{ name: 'Speed 2 x 0.5 / 0.1', got: r[0].rows[0][12], expected: 10, tolerance: 1e-9 }, { name: 'Straight line', got: r[0].rows[0][14], expected: 1, tolerance: 1e-9 }, { name: 'Values: 51 positions x 20 images', got: r[1].rows.length, expected: 1020, tolerance: 0 }, {
    name: 'Spot in the first image, 3 pixels from the start',
    got: r[1].rows[3][4],
    expected: 500,
    tolerance: 1e-9
  }];
}
