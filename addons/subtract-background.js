/* ZN-ADDON
{
  "id": "subtract-background",
  "name": "Subtract background (rolling ball)",
  "version": "0.1.0",
  "api": 1,
  "purpose": "Remove haze and uneven illumination: a ball rolls below the brightness landscape of the image, and what it cannot reach is kept. Uses the graphics card when there is one.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["background", "subtract", "rolling ball", "haze", "uneven", "illumination", "shading", "flatten", "flat", "baseline", "imagej", "fiji", "gpu", "movie", "time-lapse", "stack"],
  "references": [
    "Sternberg SR (1983) Computer 16:22-34. doi:10.1109/MC.1983.1654163"
  ],
  "method": [
    "The image is seen as a landscape, with brightness as height. A ball of the chosen radius rolls along its underside.",
    "Height of the ball center: e(p) = min over q of image(q) - sqrt(R^2 - |p - q|^2) + R, for all pixels q within R. Background: b(p) = max over q of e(q) + sqrt(R^2 - |p - q|^2) - R.",
    "Before that, the landscape is averaged over 3 x 3 pixels, as in ImageJ, so that single dark pixels do not pull the background down. The original is not smoothed.",
    "Result = original - background. Values below 0 are kept, because cutting them off would make dark areas too bright on average.",
    "Every pixel is calculated in full, without the shrunken copy that ImageJ uses for large radii. The graphics card and the processor do the same calculation."
  ],
  "tested": "scikit-image 0.25 rolling_ball, applied twice (below the image, then back up): largest difference 1e-7 of the range on three images of a published EB3 movie (Zenodo 4501412), radius 20.",
  "checked": "independent",
  "needs": { "pixels": "series", "channels": 1, "regions": 0 },
  "inputs": [
    { "key": "ch", "label": "Channel", "type": "channel", "default": 0 },
    { "key": "radius", "label": "Radius, pixels", "type": "number", "default": 50, "min": 2, "max": 500, "step": 1, "help": "Larger than the radius of the largest thing you want to keep. If the middle of your cells turns dark, choose a larger radius." },
    { "key": "smooth", "label": "Average 3 x 3 pixels to find the background", "type": "check", "default": true, "help": "Recommended for ordinary, noisy images. The result itself is not smoothed." },
    { "key": "unit", "label": "Calculate with", "type": "choice", "from": "graphicsCard", "options": ["Automatic", "Graphics card", "Processor"], "help": "Automatic takes the graphics card when it can. The result is the same; the processor is much slower." }
  ]
}
*/
const tell = (part, text) => {
  if (typeof progress === 'function') progress(part, text);
};

/* ---------- graphics card (WebGPU) ---------- */
// Runs a shader over a picture. The work is sent in strips of about 60 ms, so that the screen stays responsive and
// Windows does not stop it on a slow card. Null when there is no usable graphics card.
let CARD = null; // what ZN Viewer says about the graphics card: { name, kind }
const cardName = info => (CARD?.kind === 'integrated' ? 'integrated graphics (' : 'graphics card (') + (CARD?.name || [info.vendor, info.architecture || info.description].filter(Boolean).join(' ') || 'unnamed') + ')';
async function graphicsCard(o) { // o: code, size (numbers in a buffer), rows (rows of workgroups), columns, sets (Uint32 values of every pass), table
  const adapter = await (typeof navigator !== 'undefined' && navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }));
  const info = adapter?.info || {};
  if (!adapter || adapter.isFallbackAdapter || info.isFallbackAdapter || /swiftshader|basic render/i.test(info.architecture + ' ' + info.description)) return null;
  const bytes = 4 * o.size, L = adapter.limits;
  if (Math.min(L.maxStorageBufferBindingSize, L.maxBufferSize) < bytes) throw Error('the image is too large for its memory');
  const gpu = await adapter.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: Math.max(bytes, 2 ** 27), maxBufferSize: Math.max(bytes, 2 ** 28) } });
  let lost = '', strip = 1;
  gpu.lost.then(x => { lost = x.message || 'the connection to it was lost'; });
  const U = GPUBufferUsage, safe = async f => { // runs f and reports what went wrong on the card
    gpu.pushErrorScope('validation');
    gpu.pushErrorScope('out-of-memory');
    const r = await f(), memory = await gpu.popErrorScope(), other = await gpu.popErrorScope();
    if (memory) throw Error('it has too little free memory');
    if (other) throw Error(other.message);
    if (lost) throw Error(lost);
    return r;
  };
  try {
    return await safe(async () => {
      const make = (size, usage) => gpu.createBuffer({ size, usage }), store = U.STORAGE | U.COPY_DST | U.COPY_SRC;
      const two = [make(bytes, store), make(bytes, store)], set = make(32, U.UNIFORM | U.COPY_DST), read = make(bytes, U.MAP_READ | U.COPY_DST), table = o.table && make(o.table.byteLength, store);
      if (table) gpu.queue.writeBuffer(table, 0, o.table);
      const p = await gpu.createComputePipelineAsync({ layout: 'auto', compute: { module: gpu.createShaderModule({ code: o.code }), entryPoint: 'main' } });
      // every pass reads one buffer and writes the other
      const bind = [0, 1].map(k => gpu.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [two[k], two[1 - k], set, table].filter(Boolean).map((buffer, binding) => ({ binding, resource: { buffer } })) }));
      return {
        name: cardName(info),
        run: data => safe(async () => {
          gpu.queue.writeBuffer(two[0], 0, data);
          for (const [k, values] of o.sets.entries()) for (let row = 0; row < o.rows;) {
            const n = Math.min(strip, o.rows - row), t = Date.now(), e = gpu.createCommandEncoder(), c = e.beginComputePass();
            gpu.queue.writeBuffer(set, 0, new Uint32Array([row, ...values]));
            c.setPipeline(p);
            c.setBindGroup(0, bind[k % 2]);
            c.dispatchWorkgroups(o.columns, n);
            c.end();
            gpu.queue.submit([e.finish()]);
            await gpu.queue.onSubmittedWorkDone();
            if (lost) throw Error(lost);
            const ms = Date.now() - t;
            if (ms < 30) strip = Math.min(o.rows, strip * 2);
            else if (ms > 120) strip = Math.max(1, strip >> 1);
            row += n;
          }
          const e = gpu.createCommandEncoder();
          e.copyBufferToBuffer(two[o.sets.length % 2], 0, read, 0, bytes);
          gpu.queue.submit([e.finish()]);
          await read.mapAsync(GPUMapMode.READ);
          const out = new Float32Array(read.getMappedRange().slice(0));
          read.unmap();
          return out;
        }),
        end: () => gpu.destroy()
      };
    });
  } catch (e) {
    gpu.destroy();
    throw e;
  }
}
// Every picture through the graphics card, or through the processor when that is not possible.
async function through(count, unit, card, processor, one, minutes) { // one(engine, i) calculates picture i
  const all = async engine => {
    for (let i = 0; i < count; i++) {
      tell(i / count, count > 1 ? 'Image ' + (i + 1) + ' of ' + count + '…' : engine.name === 'processor' && minutes >= 1 ? 'Calculating on the processor, roughly ' + Math.round(minutes) + ' min…' : 'Calculating…');
      await one(engine, i);
    }
    return engine.name;
  };
  let why = '';
  if (unit !== 'Processor') {
    let engine = null;
    try {
      engine = await card();
      if (engine) return { unit: await all(engine), why };
      why = 'no graphics card was found that can calculate';
    } catch (e) {
      why = 'the graphics card could not be used: ' + e.message;
    } finally { engine?.end(); }
    if (unit === 'Graphics card') throw Error('Not calculated: ' + why + '. Choose Automatic or Processor.');
    if (minutes > 10) throw Error('Not started: ' + why + '. The processor would need roughly ' + Math.round(minutes) + ' minutes. Use a smaller image or fewer time points, or choose Processor to run it anyway.');
  }
  return { unit: await all(processor()), why };
}

/* ---------- pictures ---------- */
function gray(a, [lo, hi]) {
  const out = new Uint8Array(a.length);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, 255 * (a[i] - lo) / (hi - lo || 1)));
  return out;
}
function range(a, low, high) { // the values that a share low and high of the pixels lie below, from up to 200,000 evenly spaced pixels
  const step = Math.ceil(a.length / 2e5), s = Float64Array.from({ length: Math.ceil(a.length / step) }, (_, i) => a[i * step]).sort(), at = q => s[Math.floor(q * (s.length - 1))];
  return [at(low), at(high)];
}
function row(name, pictures, w, h) { // side by side with white lines between
  const n = pictures.length, W = n * w + 4 * (n - 1), data = new Uint8Array(3 * W * h).fill(255);
  pictures.forEach((p, k) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) data[3 * (y * W + k * (w + 4) + x) + c] = p[y * w + x];
  });
  return { name, width: W, height: h, data };
}
const mean = a => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s / a.length;
};
/* ---------- rolling ball ---------- */
function ball(radius) { // how far the surface of the ball lies above its lowest point, R - sqrt(R^2 - d^2); -1 outside the ball
  const r = Math.floor(radius), n = 2 * r + 1, half = new Int32Array(n), depth = new Float32Array(n * n).fill(-1);
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const d = radius * radius - x * x - y * y;
    if (d < 0) continue;
    depth[(y + r) * n + x + r] = radius - Math.sqrt(d);
    half[y + r] = Math.max(half[y + r], x);
  }
  return { r, n, half, depth };
}
function smoothed(p, w, h) { // mean of 3 x 3 pixels; at the border, of those that exist
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) {
      s += p[v * w + u];
      n++;
    }
    out[y * w + x] = s / n;
  }
  return out;
}
function processor(w, h, B) {
  const lowest = a => { // min over q of a(q) + depth(p - q)
    const out = new Float32Array(w * h).fill(Infinity);
    for (let y = 0; y < h; y++) for (let v = Math.max(-B.r, -y); v <= Math.min(B.r, h - 1 - y); v++) {
      const to = y * w, from = (y + v) * w, m = B.half[v + B.r];
      for (let u = -m; u <= m; u++) {
        const d = B.depth[(v + B.r) * B.n + u + B.r], end = Math.min(w, w - u);
        for (let x = Math.max(0, -u); x < end; x++) {
          const t = a[from + x + u] + d;
          if (t < out[to + x]) out[to + x] = t;
        }
      }
    }
    return out;
  };
  return {
    name: 'processor',
    run(p) {
      const e = lowest(p);
      return lowest(e.map(v => -v)).map(v => -v); // max(e - depth) = -min(-e + depth)
    },
    end() {}
  };
}
// The same on the graphics card: pass 1 finds e, pass 2 the background.
const shader = (w, h, B) => `
struct Set { row: u32, second: u32 }
@group(0) @binding(0) var<storage, read> a: array<f32>;
@group(0) @binding(1) var<storage, read_write> b: array<f32>;
@group(0) @binding(2) var<uniform> o: Set;
@group(0) @binding(3) var<storage, read> depth: array<f32>;
@compute @workgroup_size(16, 16)
fn main(@builtin(global_invocation_id) g: vec3u) {
 let p = vec2i(i32(g.x), i32(g.y + o.row * 16u));
 if (p.x >= ${w} || p.y >= ${h}) { return; }
 let sign = select(1.0, -1.0, o.second == 1u);
 var low = 1e38;
 for (var v = max(-${B.r}, -p.y); v <= min(${B.r}, ${h - 1} - p.y); v++) {
  let m = i32(sqrt(${(B.r2).toFixed(6)} - f32(v * v)) + 0.001);
  let line = (p.y + v) * ${w} + p.x;
  let ball = (v + ${B.r}) * ${B.n} + ${B.r};
  for (var u = max(-m, -p.x); u <= min(m, ${w - 1} - p.x); u++) {
   low = min(low, sign * a[line + u] + depth[ball + u]);
  }
 }
 b[p.y * ${w} + p.x] = sign * low;
}`;
async function backgrounds(planes, w, h, radius, smooth, unit) {
  const B = ball(radius), out = [], area = B.half.reduce((s, m) => s + 2 * m + 1, 0);
  B.r2 = radius * radius;
  const r = await through(planes.length, unit,
    () => graphicsCard({ code: shader(w, h, B), size: w * h, rows: Math.ceil(h / 16), columns: Math.ceil(w / 16), sets: [[0], [1]], table: B.depth }),
    () => processor(w, h, B),
    async (engine, i) => { out[i] = await engine.run(smooth ? smoothed(planes[i], w, h) : Float32Array.from(planes[i])); },
    planes.length * w * h * 2 * area * 1.2e-9 / 60);
  return { ...r, out };
}

async function run(input) {
  CARD = input.graphicsCard || null;
  const P = input.params, I = input.image, w = I.width, h = I.height, given = input.pixels[P.ch], planes = Array.isArray(given) ? given : [given], movie = Array.isArray(given) && I.timePoints > 1;
  const t0 = Date.now(), r = await backgrounds(planes, w, h, P.radius, P.smooth, P.unit), seconds = (Date.now() - t0) / 1000,
    out = planes.map((p, k) => Float32Array.from(p, (v, i) => v - r.out[k][i])),
    mid = movie ? I.timePoint - 1 : planes.length > 1 ? I.section - 1 : 0, before = range(planes[mid], 0.002, 0.998), after = range(out[mid], 0.002, 0.998),
    all = a => a.reduce((s, p) => s + mean(p), 0) / a.length;
  const notes = [
    'Look at the background in the middle picture: it should show haze and shading only. If you can recognize your cells in it, choose a larger radius.',
    'The background of every image is found by itself, and part of a wide, even signal counts as background. Use the same radius for all images that you compare, and do not measure the brightness of things wider than the ball in the result.',
    'Do not subtract a background region again afterwards. For dF/F0 and ratios of a time-lapse, prefer the original with a background region.',
    'Values below 0 are noise in dark areas. They are kept in the saved file.'
  ];
  if (2 * P.radius >= Math.min(w, h)) notes.push('The ball is wider than the image, so little more than a constant is subtracted.');
  if (r.why) notes.push('Calculated on the processor, because ' + r.why + '.');
  if (r.unit.startsWith('integrated')) notes.push('Calculated on integrated graphics (' + CARD.name + '). A dedicated graphics card is faster.');
  if (typeof progress !== 'function') notes.push('This version of ZN Viewer shows pictures only. A newer version can save the result and treat whole movies.');
  return {
    used: [{ name: 'Calculated with', value: r.unit }],
    notes,
    tables: [{
      name: 'Summary',
      columns: ['images', 'mean_original', 'mean_background', 'mean_result', 'radius_px', 'calculated_with', 'seconds'],
      rows: [[planes.length, all(planes), all(r.out), all(out), P.radius, r.unit, seconds]]
    }],
    images: [row('Original, background, result', [gray(planes[mid], before), gray(r.out[mid], before), gray(out[mid], [Math.max(0, after[0]), after[1]])], w, h)],
    stacks: [{ name: 'Background subtracted', width: w, height: h, channel: P.ch, time: movie, planes: out }]
  };
}

// Tests with answers that are known without this code.
async function check() {
  const cases = [], w = 70, h = 60, units = ['Processor'], got = [];
  if (typeof navigator !== 'undefined' && await navigator.gpu?.requestAdapter().catch(() => null)) units.push('Graphics card');
  const at = (x, y) => y * w + x;
  // An even image with one bright pixel: a ball of radius 10 centered there rests on the neighbors 1 pixel away,
  // so its lowest point is 10 - sqrt(10^2 - 1^2) above them.
  const spot = new Float32Array(w * h).fill(100);
  spot[at(30, 30)] = 1100;
  // One dark pixel of depth 30 in an even image: only the tip of the ball (radius 10) fits into it.
  const hole = new Float32Array(w * h).fill(100);
  hole[at(30, 30)] = 70;
  let seed = 7;
  const rough = Float32Array.from({ length: w * h }, () => (seed = seed * 48271 % 2147483647) % 200);
  for (const unit of units) {
    const [a, b, c] = (await backgrounds([spot, hole, rough], w, h, 10, false, unit)).out;
    cases.push({ name: 'Bright pixel on an even image of 100: background below it, ' + unit, got: a[at(30, 30)], expected: 100 + 10 - Math.sqrt(99), tolerance: 1e-4 });
    cases.push({ name: 'Even image: background in the corner, ' + unit, got: a[0], expected: 100, tolerance: 1e-4 });
    cases.push({ name: 'Dark pixel of 70: background there, ' + unit, got: b[at(30, 30)], expected: 70, tolerance: 1e-4 });
    // Balls that do not cover the hole have their center more than 10 pixels away from it. Next to the hole, at 1 pixel, the
    // nearest such center is (-10, 1) from the hole, 9.0554 pixels away: 100 - (10 - sqrt(100 - 82)) = 94.2426.
    cases.push({ name: 'One pixel beside it, ' + unit, got: b[at(29, 30)], expected: 100 - (10 - Math.sqrt(100 - 82)), tolerance: 1e-4 });
    cases.push({ name: 'Random image: highest background minus image (never above 0), ' + unit, got: Math.max(...c.map((v, i) => v - rough[i])), expected: 0, tolerance: 1e-4 });
    got.push(c);
  }
  if (got.length > 1) cases.push({ name: 'Graphics card against processor, random image: largest difference', got: got[0].reduce((s, v, i) => Math.max(s, Math.abs(v - got[1][i])), 0), expected: 0, tolerance: 1e-3 });
  return cases;
}