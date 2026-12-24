/* ZN-ADDON
{
  "id": "line-profile",
  "name": "Line profile",
  "version": "1.0.1",
  "api": 1,
  "purpose": "Intensity along each line you drew with the Measure tool, for every channel, as a plot and a table. The line can be widened to average out noise.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["line", "profile", "linescan", "scan", "plot", "along", "cross", "section", "intensity", "distance", "membrane", "gradient", "edge"],
  "references": ["Schneider CA, Rasband WS, Eliceiri KW (2012) Nat Methods 9:671-675 (ImageJ, Plot Profile). doi:10.1038/nmeth.2089"],
  "method": [
    "Values along the line with bilinear interpolation, one per pixel length.",
    "A wider line is the mean of parallel lines one pixel apart."
  ],
  "tested": "Every value against SciPy map_coordinates (bilinear) on a computed image, with tilted and widened lines",
  "checked": "independent",
  "needs": { "pixels": "frame", "channels": 1, "regions": 0, "lines": 1 },
  "inputs": [
    { "key": "width", "label": "Line width (pixels)", "type": "number", "default": 1, "min": 1, "max": 200, "step": 1, "help": "Averages this many parallel lines, one pixel apart, centred on the line you drew" },
    { "key": "scale", "label": "Plot each channel from 0 to 1", "type": "check", "default": false, "help": "Changes only the plot, to compare shapes. The table keeps the measured values." }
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
function run(input) {
  const lines = input.lines,
    { width: w, height: h, pixelSizeUm: um, channels } = input.image,
    W = Math.round(input.params.width);
  if (!lines) throw Error('This add-on needs ZN Viewer 2.5 or later.');
  if (!lines.length) throw Error('Draw a line with the Measure tool (M) on this section first.');
  const rows = [], sums = [], plots = [], unit = um ? 'um' : 'px';
  let outside = 0;
  for (const l of lines) {
    const dx = l.x2 - l.x1, dy = l.y2 - l.y1, L = Math.hypot(dx, dy);
    if (!(L >= 1)) continue;
    const n = Math.max(1, Math.round(L)),
      length = um ? Math.hypot(dx * um[0], dy * um[1]) : L,
      dist = [],
      val = channels.map(() => []);
    for (let i = 0; i <= n; i++) {
      // point i on the line, then W points across it, one pixel apart; the profile is their mean
      const x = l.x1 + dx * i / n, y = l.y1 + dy * i / n;
      dist.push(length * i / n);
      channels.forEach((c, k) => {
        let s = 0, m = 0;
        for (let j = 0; j < W; j++) {
          const o = j - (W - 1) / 2, v = at(input.pixels[k], w, h, x - dy / L * o, y + dx / L * o);
          if (Number.isFinite(v)) {
            s += v;
            m++;
          } else outside++;
        }
        val[k].push(m ? s / m : NaN);
      });
    }
    dist.forEach((d, i) => rows.push([l.name, i + 1, d, unit, ...val.map(v => v[i])]));
    val.forEach((v, k) => {
      let lo = Infinity, hi = -Infinity, where = NaN, s = 0, m = 0;
      v.forEach((q, i) => {
        if (!Number.isFinite(q)) return;
        s += q;
        m++;
        if (q < lo) lo = q;
        if (q > hi) {
          hi = q;
          where = dist[i];
        }
      });
      sums.push([l.name, channels[k].name, length, unit, l.x1, l.y1, l.x2, l.y2, W, m ? s / m : NaN, m ? lo : NaN, m ? hi : NaN, where]);
      val[k].plot = input.params.scale ? v.map(q => (q - lo) / (hi - lo || 1)) : v;
    });
    plots.push({
      title: l.name,
      xLabel: 'Distance (' + unit + ')',
      yLabel: input.params.scale ? 'Intensity (0 to 1 per channel)' : 'Pixel value',
      kind: 'line',
      series: channels.map((c, k) => ({ name: c.name, x: dist, y: val[k].plot }))
    });
  }
  if (!rows.length) throw Error('The lines are shorter than one pixel.');
  // Picture: first channel in gray, lines in yellow with a dot at the start.
  const P = input.pixels[0],
    s = Float64Array.from(P).sort(),
    lo = s[Math.floor(s.length * 0.005)],
    hi = Math.max(lo + 1e-9, s[Math.floor(s.length * 0.998)]),
    data = new Uint8Array(w * h * 3);
  for (let i = 0; i < P.length; i++) data[3 * i] = data[3 * i + 1] = data[3 * i + 2] = Math.max(0, Math.min(255, 255 * (P[i] - lo) / (hi - lo)));
  const dot = (x, y, r) => {
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const X = Math.floor(x) + a, Y = Math.floor(y) + b;
      if (X >= 0 && Y >= 0 && X < w && Y < h) {
        const j = 3 * (Y * w + X);
        data[j] = 255;
        data[j + 1] = 210;
        data[j + 2] = 0;
      }
    }
  };
  for (const l of lines) {
    const n = Math.ceil(2 * Math.hypot(l.x2 - l.x1, l.y2 - l.y1));
    for (let i = 0; i <= n; i++) dot(l.x1 + (l.x2 - l.x1) * i / n, l.y1 + (l.y2 - l.y1) * i / n, 0);
    dot(l.x1, l.y1, 2);
  }
  return {
    notes: ['Raw pixel values, no background subtracted. One value per pixel length along the line, bilinear interpolation' + (W > 1 ? ', mean of ' + W + ' parallel lines one pixel apart' : '') + '. Distance 0 is where you began the line (the dot in the picture).', ...(outside ? ['Parts of a line outside the image were left out.'] : [])],
    tables: [{
      name: 'Profiles',
      columns: ['line', 'point', 'distance', 'distance_unit', ...channels.map((c, k) => 'ch' + (k + 1))],
      rows
    }, {
      name: 'Lines',
      columns: ['line', 'channel', 'length', 'length_unit', 'x1_px', 'y1_px', 'x2_px', 'y2_px', 'width_px', 'mean', 'min', 'max', 'distance_of_max'],
      rows: sums
    }],
    plots,
    images: [{ name: 'Lines measured', width: w, height: h, data }]
  };
}
// A ramp whose value is 2x + 3y at every pixel centre: bilinear interpolation must return it exactly.
function check() {
  const w = 30, h = 20, P = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) P[y * w + x] = 2 * (x + 0.5) + 3 * (y + 0.5);
  const r = run({
      params: { width: 3, scale: false },
      image: { width: w, height: h, pixelSizeUm: [0.5, 0.5], channels: [{ name: 'c' }] },
      pixels: [P],
      regions: [],
      lines: [{ name: 'Line 1', x1: 5, y1: 4, x2: 17, y2: 9 }]
    }).tables,
    q = r[0].rows;
  return [{ name: 'Points on a line of 13 pixels', got: q.length, expected: 14, tolerance: 0 }, { name: 'First value: 2 x 5 + 3 x 4', got: q[0][4], expected: 22, tolerance: 1e-6 }, { name: 'Last value: 2 x 17 + 3 x 9', got: q[13][4], expected: 61, tolerance: 1e-6 }, { name: 'Length in um: 13 x 0.5', got: r[1].rows[0][2], expected: 6.5, tolerance: 1e-9 }];
}
