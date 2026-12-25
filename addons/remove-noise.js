/* ZN-ADDON
{
  "id": "remove-noise",
  "name": "Remove noise (non-local means)",
  "version": "0.1.0",
  "api": 1,
  "purpose": "Take the grain out of dim fluorescence images without blurring edges: every pixel becomes the average of places in the same image that look alike. Uses the graphics card when there is one.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["noise", "noisy", "denoise", "denoising", "grain", "grainy", "dim", "smooth", "clean", "photon", "shot noise", "non-local means", "nlm", "gpu", "movie", "time-lapse", "stack"],
  "references": [
    "Buades A, Coll B, Morel JM (2005) CVPR 2:60-65. doi:10.1109/CVPR.2005.38",
    "Makitalo M, Foi A (2013) IEEE Trans Image Process 22:91-103. doi:10.1109/TIP.2012.2202675",
    "Zhang Y et al. (2019) CVPR (noise model and benchmark for fluorescence images). arXiv:1812.10366"
  ],
  "method": [
    "Noise is measured in the image itself: variance = gain x brightness + constant, because bright pixels carry more photon noise.",
    "To compare places fairly, a copy is made in which the noise is the same everywhere (generalized Anscombe transform), f = 2 sqrt(x / gain + 3/8 + constant / gain^2), lightly smoothed (Gaussian, 0.7 pixels).",
    "Non-local means: new value = sum of w x original value over a 21 x 21 neighborhood, w = exp(-max(0, D - 2 s^2) / (h s)^2), where D is the mean squared difference between the 5 x 5 patches around both pixels in the copy, s^2 the noise left in the copy, and h = 1.2 x strength.",
    "Every image is treated by itself: nothing is carried over from other time points or sections.",
    "The graphics card and the processor do the same calculation."
  ],
  "tested": "The same formulas written separately in NumPy: largest difference 0.0001 of the range on 12 published images. 24 other images of the FMD set (Zhang 2019) against their averages of 50 recordings: 34.3 dB, noisy images 27.2, Gaussian blur of 1 pixel 33.1.",
  "checked": "independent",
  "needs": { "pixels": "series", "channels": 1, "regions": 0 },
  "inputs": [
    { "key": "ch", "label": "Channel", "type": "channel", "default": 0 },
    { "key": "strength", "label": "Strength", "type": "number", "default": 1, "min": 0.2, "max": 3, "step": 0.1, "help": "1 suits the noise that was measured in the image. Lower keeps more fine detail and more grain. Use the same value for all images of a study." },
    { "key": "grain", "label": "Grain size", "type": "choice", "options": ["One pixel", "Larger than one pixel"], "help": "One pixel: ordinary microscope files. Larger: images that were resized or smoothed before, or some color cameras, where the noise forms small blobs. Choose it when almost nothing is removed." },
    { "key": "unit", "label": "Calculate with", "type": "choice", "from": "graphicsCard", "options": ["Automatic", "Graphics card", "Processor"], "help": "Automatic takes the graphics card when it can. The result is the same; the processor is slower." }
  ]
}
*/
const HALF = 2; // patches of 5 x 5 pixels
const FAR = 10; // compared within 10 pixels in every direction
const EDGE = FAR + HALF; // the image is mirrored this far beyond its border
const CUT = 5; // weights below exp(-5) count as 0, as in scikit-image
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
/* ---------- the noise of the image ---------- */
// The residual r = x * [1 -2 1; -2 4 -2; 1 -2 1] / 6, taken from pixels "far" apart, has the variance of the noise and hardly
// sees smooth structure. Its spread is measured for 30 classes of brightness; a line through them gives gain and constant.
function residual(p, i, w, far) { // [mean of the 9 pixels, |r|, brightest of them]
  const v = far * w, a = p[i - v - far], b = p[i - v], c = p[i - v + far], d = p[i - far], e = p[i], f = p[i + far], g = p[i + v - far], k = p[i + v], l = p[i + v + far];
  return [(a + b + c + d + e + f + g + k + l) / 9, Math.abs(a - 2 * b + c - 2 * d + 4 * e - 2 * f + g - 2 * k + l) / 6, Math.max(a, b, c, d, e, f, g, k, l)];
}
const some = (planes, n) => planes.length <= n ? planes : Array.from({ length: n }, (_, i) => planes[Math.floor((i + 0.5) * planes.length / n)]);
function measureNoise(planes, w, h, far) {
  const used = some(planes, 12), step = Math.max(1, Math.ceil(used.length * w * h / 1.5e6)), m = [], r = [];
  let top = -Infinity;
  for (const p of used) for (let i = 0; i < p.length; i++) if (p[i] > top) top = p[i];
  for (const p of used) for (let i = w * far; i < w * (h - far); i += step) {
    if (i % w < far || i % w >= w - far) continue;
    const [average, size, most] = residual(p, i, w, far);
    if (most >= top) continue; // saturated pixels have no noise
    m.push(average);
    r.push(size);
  }
  const order = Uint32Array.from(m.keys()).sort((a, b) => m[a] - m[b]), n = 30, x = [], y = [];
  for (let q = 0; q < n; q++) {
    const part = order.subarray(Math.floor(order.length * q / n), Math.floor(order.length * (q + 1) / n));
    if (part.length < 50) continue;
    const s = Float64Array.from(part, i => r[i]).sort();
    x.push(part.reduce((t, i) => t + m[i], 0) / part.length);
    y.push((1.4826 * s[s.length >> 1]) ** 2); // median of |r| = 0.6745 sigma
  }
  // Straight line, fitted repeatedly with less weight for classes far above it: structure can only add to the noise.
  let gain = 0, constant = y.reduce((s, v) => s + v, 0) / (y.length || 1);
  const floor = Math.max(...y) * 1e-3 || 1e-12;
  for (let round = 0; round < 50 && x.length > 2; round++) {
    let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    x.forEach((v, i) => {
      const fit = Math.max(floor, gain * v + constant), off = (y[i] - fit) / fit, u = 1 / fit ** 2 * (off > 0.1 ? 0.1 / off : 1);
      sw += u;
      sx += u * v;
      sy += u * y[i];
      sxx += u * v * v;
      sxy += u * v * y[i];
    });
    const det = sw * sxx - sx * sx;
    gain = det > 0 ? Math.max(0, (sw * sxy - sx * sy) / det) : 0;
    constant = (sy - gain * sx) / sw;
  }
  return { gain, constant, x, y };
}
// Does the noise reach over several pixels? Compares r from pixels 4 apart with r from neighbors, in the calmest quarter of the image.
function grainRatio(p, w, h) {
  const all = [];
  for (let y = 8; y + 24 <= h; y += 16) for (let x = 8; x + 24 <= w; x += 16) {
    let near = 0, wide = 0;
    for (let v = y; v < y + 16; v++) for (let u = x; u < x + 16; u++) {
      near += residual(p, v * w + u, w, 1)[1] ** 2;
      wide += residual(p, v * w + u, w, 4)[1] ** 2;
    }
    if (near > 0) all.push(wide / near);
  }
  return all.sort((a, b) => a - b)[all.length >> 2] || 1;
}
// Makes the noise 1 everywhere. For pure photon noise this is the Anscombe transform.
function stabilizer({ gain, constant, x }) {
  const most = x.length ? Math.max(...x) : 1;
  if (!(gain * most > 1e-3 * Math.abs(constant))) { // the same noise at every brightness
    const s = Math.sqrt(constant);
    return v => v / s;
  }
  const c = constant / gain ** 2;
  return v => 2 * Math.sqrt(Math.max(0, v / gain + 0.375 + c));
}
// The copy in which places are compared: stabilized, then smoothed with a Gaussian of 0.7 pixels.
const bell = [-3, -2, -1, 0, 1, 2, 3].map(i => Math.exp(-i * i / (2 * 0.7 ** 2))), whole = bell.reduce((s, v) => s + v, 0), BELL = bell.map(v => v / whole);
const inside = (i, n) => { // mirrored around the border pixels
  i = Math.abs(i);
  return i < n ? i : 2 * n - 2 - i;
};
function guide(p, w, h, f) {
  const a = Float32Array.from(p, f), b = new Float32Array(w * h), c = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let k = -3; k <= 3; k++) s += BELL[k + 3] * a[y * w + inside(x + k, w)];
    b[y * w + x] = s;
  }
  for (let y = 0; y < h; y++) {
    const rows = BELL.map((_, k) => w * inside(y + k - 3, h));
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = 0; k < 7; k++) s += BELL[k] * b[rows[k] + x];
      c[y * w + x] = s;
    }
  }
  return c;
}
// Variance of the noise left in the copy: known for noise of single pixels, measured (from pixels 4 apart) for larger grain.
function noiseLeft(planes, w, h, f, large) {
  if (!large) return BELL.reduce((s, v) => s + v * v, 0) ** 2;
  const r = [], used = some(planes, 4), step = Math.max(1, Math.ceil(used.length * w * h / 4e5));
  for (const p of used) {
    const g = guide(p, w, h, f);
    for (let i = 4 * w; i < w * (h - 4); i += step) if (i % w >= 4 && i % w < w - 4) r.push(residual(g, i, w, 4)[1]);
  }
  r.sort((a, b) => a - b);
  return Math.min(1, Math.max(1e-3, (1.4826 * r[r.length >> 1]) ** 2));
}

/* ---------- non-local means ---------- */
function mirrored(two, w, h) { // the copy and then the original, both mirrored around their border pixels
  const W = w + 2 * EDGE, H = h + 2 * EDGE, out = new Float32Array(2 * W * H), at = Int32Array.from({ length: W }, (_, x) => inside(x - EDGE, w));
  two.forEach((p, k) => {
    for (let y = 0; y < H; y++) for (let x = 0, r = w * inside(y - EDGE, h), to = (k * H + y) * W; x < W; x++) out[to + x] = p[r + at[x]];
  });
  return out;
}
const cropped = (a, w, h) => {
  const out = new Float32Array(w * h), W = w + 2 * EDGE;
  for (let y = 0; y < h; y++) out.set(a.subarray((y + EDGE) * W + EDGE, (y + EDGE) * W + EDGE + w), y * w);
  return out;
};
function processor(w, h, strength, left) { // left: noise left in the copy
  const W = w + 2 * EDGE, H = h + 2 * EDGE, size = (2 * HALF + 1) ** 2, scale = 1 / (size * left * (1.2 * strength) ** 2);
  return {
    name: 'processor',
    run(both) {
      const p = both.subarray(0, W * H), q = both.subarray(W * H);
      const sum = new Float64Array(W * H), all = new Float64Array(W * H), column = new Float64Array(W);
      // A pair of pixels has the same weight in both directions, so half of the shifts are enough.
      for (let dy = 0; dy <= FAR; dy++) for (let dx = dy ? -FAR : 0; dx <= FAR; dx++) {
        const shift = dy * W + dx, y0 = EDGE - dy, y1 = EDGE + h, x0 = EDGE - Math.max(0, dx), x1 = EDGE + w - Math.min(0, dx), own = !shift;
        const add = (y, sign) => {
          for (let x = x0 - HALF, i = y * W + x; x < x1 + HALF; x++, i++) {
            const d = p[i] - p[i + shift];
            column[x] += sign * d * d;
          }
        };
        column.fill(0);
        for (let y = y0 - HALF; y < y0 + HALF; y++) add(y, 1);
        for (let y = y0; y < y1; y++) {
          add(y + HALF, 1);
          let d = 0;
          for (let x = x0 - HALF; x < x0 + HALF; x++) d += column[x];
          for (let x = x0, i = y * W + x; x < x1; x++, i++) {
            d += column[x + HALF];
            const far = Math.max(0, d - 2 * size * left) * scale; // two noisy patches of the same thing differ by 2 s^2
            if (far <= CUT) {
              const v = Math.exp(-far);
              sum[i] += v * q[i + shift];
              all[i] += v;
              if (!own) {
                sum[i + shift] += v * q[i];
                all[i + shift] += v;
              }
            }
            d -= column[x - HALF];
          }
          add(y - HALF, -1);
        }
      }
      return Float32Array.from(sum, (v, i) => v / (all[i] || 1));
    },
    end() {}
  };
}
// The same on the graphics card. A workgroup calculates 16 x 16 pixels from a copy of their surroundings in its fast memory.
function shader(w, h, strength, left) {
  const T = 16, S = T + 2 * EDGE, N = T + 2 * HALF, size = (2 * HALF + 1) ** 2, scale = 1 / (size * left * (1.2 * strength) ** 2), W = w + 2 * EDGE, H = h + 2 * EDGE;
  return `
struct Set { row: u32 }
@group(0) @binding(0) var<storage, read> a: array<f32>;
@group(0) @binding(1) var<storage, read_write> b: array<f32>;
@group(0) @binding(2) var<uniform> o: Set;
var<workgroup> v: array<f32, ${S * S}>;
var<workgroup> q: array<f32, ${S * S}>;
var<workgroup> e: array<f32, ${N * N}>;
var<workgroup> s: array<f32, ${T * N}>;
@compute @workgroup_size(16, 16)
fn main(@builtin(local_invocation_index) id: u32, @builtin(local_invocation_id) l: vec3u, @builtin(workgroup_id) g: vec3u) {
 let corner = vec2u(g.x, g.y + o.row) * ${T}u;
 for (var i = id; i < ${S * S}u; i += 256u) {
  let p = corner + vec2u(i % ${S}u, i / ${S}u);
  let k = min(p.y, ${H - 1}u) * ${W}u + min(p.x, ${W - 1}u);
  v[i] = a[k];
  q[i] = a[k + ${W * H}u];
 }
 workgroupBarrier();
 let own = (l.y + ${EDGE}u) * ${S}u + l.x + ${EDGE}u;
 var sum = 0.0;
 var all = 0.0;
 for (var dy = 0u; dy <= ${2 * FAR}u; dy++) { for (var dx = 0u; dx <= ${2 * FAR}u; dx++) {
  for (var i = id; i < ${N * N}u; i += 256u) {
   let x = i % ${N}u;
   let y = i / ${N}u;
   let d = v[(y + ${FAR}u) * ${S}u + x + ${FAR}u] - v[(y + dy) * ${S}u + x + dx];
   e[i] = d * d;
  }
  workgroupBarrier();
  for (var i = id; i < ${T * N}u; i += 256u) {
   let k = (i / ${T}u) * ${N}u + i % ${T}u;
   s[i] = ${Array.from({ length: 2 * HALF + 1 }, (_, k) => `e[k + ${k}u]`).join(' + ')};
  }
  workgroupBarrier();
  let far = max(0.0, ${Array.from({ length: 2 * HALF + 1 }, (_, k) => `s[id + ${k * T}u]`).join(' + ')} - ${(2 * size * left).toExponential(9)}) * ${scale.toExponential(9)};
  if (far <= ${CUT}.0) {
   let w = exp(-far);
   sum += w * q[own + dy * ${S}u + dx - ${FAR * S + FAR}u];
   all += w;
  }
 } }
 let p = corner + l.xy;
 if (p.x < ${w}u && p.y < ${h}u) { b[(p.y + ${EDGE}u) * ${W}u + p.x + ${EDGE}u] = sum / all; }
}`;
}
async function denoise(planes, w, h, noise, strength, unit, large) {
  const f = stabilizer(noise), left = noiseLeft(planes, w, h, f, large), out = [], size = (w + 2 * EDGE) * (h + 2 * EDGE);
  const r = await through(planes.length, unit,
    () => graphicsCard({ code: shader(w, h, strength, left), size: 2 * size, rows: Math.ceil(h / 16), columns: Math.ceil(w / 16), sets: [[]] }),
    () => processor(w, h, strength, left),
    async (engine, i) => { out[i] = cropped(await engine.run(mirrored([guide(planes[i], w, h, f), planes[i]], w, h)), w, h); },
    planes.length * size * 221 * 9e-9 / 60);
  return { ...r, out };
}

async function run(input) {
  CARD = input.graphicsCard || null;
  const P = input.params, I = input.image, w = I.width, h = I.height, given = input.pixels[P.ch], planes = Array.isArray(given) ? given : [given], movie = Array.isArray(given) && I.timePoints > 1;
  if (w < 32 || h < 32) throw Error('The image is too small: at least 32 x 32 pixels are needed.');
  const large = P.grain === 'Larger than one pixel', noise = measureNoise(planes, w, h, large ? 4 : 1);
  if (!noise.x.length || !(Math.max(...noise.y) > 0)) throw Error('No noise was found in this image, so there is nothing to remove.');
  const t0 = Date.now(), r = await denoise(planes, w, h, noise, P.strength, P.unit, large), seconds = (Date.now() - t0) / 1000,
    mid = movie ? I.timePoint - 1 : planes.length > 1 ? I.section - 1 : 0, a = planes[mid], b = r.out[mid], show = range(b, 0.002, 0.998),
    before = planes.reduce((s, p) => s + mean(p), 0) / planes.length, after = r.out.reduce((s, p) => s + mean(p), 0) / planes.length,
    gone = Float32Array.from(a, (v, i) => v - b[i]), wide = Math.max(1e-9, range(gone.map(Math.abs), 0, 0.99)[1]);
  const notes = [
    'Look at "What was removed": it should be even grain. If you can recognize cells or fibers in it, detail was removed too; lower the strength.',
    'Use the result to look at images and to find outlines. For brightness, ratios and calcium signals of regions, measure the original: averaging over a region already removes the noise there, and very small or dim spots can lose brightness here.',
    'Noise was measured in the image: variance = ' + noise.gain.toPrecision(3) + ' x brightness ' + (noise.constant < 0 ? '- ' : '+ ') + Math.abs(noise.constant).toPrecision(3) + '. Images that were already smoothed, averaged or saved as JPEG do not follow this rule.'
  ];
  if (!large && grainRatio(a, w, h) > 3) notes.unshift('The grain in this image may be larger than one pixel. If "What was removed" is almost empty or grain is left, choose Grain size: Larger than one pixel, and check that no detail disappears.');
  if (r.why) notes.push('Calculated on the processor, because ' + r.why + '.');
  if (r.unit.startsWith('integrated')) notes.push('Calculated on integrated graphics (' + CARD.name + '). A dedicated graphics card is faster.');
  if (typeof progress !== 'function') notes.push('This version of ZN Viewer shows pictures only. A newer version can save the result and treat whole movies.');
  const ends = [Math.min(...noise.x), Math.max(...noise.x)];
  return {
    used: [{ name: 'Noise gain', value: noise.gain }, { name: 'Noise constant', value: noise.constant }, { name: 'Calculated with', value: r.unit }],
    notes,
    tables: [{
      name: 'Summary',
      columns: ['images', 'mean_before', 'mean_after', 'noise_gain', 'noise_constant', 'strength', 'calculated_with', 'seconds'],
      rows: [[planes.length, before, after, noise.gain, noise.constant, P.strength, r.unit, seconds]]
    }],
    plots: [{ title: 'Noise measured in the image', xLabel: 'Brightness (pixel value)', yLabel: 'Variance of the noise', kind: 'line', series: [{ name: 'Measured', x: noise.x, y: noise.y }, { name: 'Used', x: ends, y: ends.map(v => Math.max(0, noise.gain * v + noise.constant)) }] }],
    images: [
      row('Original left, noise removed right', [gray(a, show), gray(b, show)], w, h),
      row('What was removed', [gray(gone, [-wide, wide])], w, h)
    ],
    stacks: [{ name: 'Noise removed', width: w, height: h, channel: P.ch, time: movie, planes: r.out }]
  };
}

// Tests with answers that are known without this code.
async function check() {
  const cases = [], w = 160, h = 160;
  let seed = 12345;
  const uniform = () => { // Park and Miller
    seed = seed * 48271 % 2147483647;
    return seed / 2147483647;
  }, normal = () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
  const poisson = m => {
    let k = 0, p = uniform();
    const end = Math.exp(-m);
    while (p > end) {
      p *= uniform();
      k++;
    }
    return k;
  };
  // Stripes of 10, 20, 40 and 80 photons, gain 3, offset 100, read noise 5: variance = 3 x value - 300 + 25.
  const truth = Float32Array.from({ length: w * h }, (_, i) => 100 + 3 * [10, 20, 40, 80][Math.floor(i % w / 40)]),
    image = truth.map(v => 100 + 3 * poisson((v - 100) / 3) + 5 * normal()), noise = measureNoise([image], w, h, 1);
  cases.push({ name: 'Noise gain (made with 3)', got: noise.gain, expected: 3, tolerance: 0.3 });
  cases.push({ name: 'Noise variance at brightness 160', got: noise.gain * 160 + noise.constant, expected: 205, tolerance: 25 });
  const units = ['Processor'], got = [];
  if (typeof navigator !== 'undefined' && await navigator.gpu?.requestAdapter().catch(() => null)) units.push('Graphics card');
  const rms = a => Math.sqrt(a.reduce((s, v, i) => s + (v - truth[i]) ** 2, 0) / a.length);
  for (const unit of units) {
    const r = (await denoise([image], w, h, noise, 1, unit)).out[0];
    got.push(r);
    cases.push({ name: 'Error left, compared with the noisy image (0 = perfect, 1 = no gain), ' + unit, got: rms(r) / rms(image), expected: 0.15, tolerance: 0.1 });
    for (const [k, v] of [[0, 130], [3, 340]]) cases.push({ name: 'Mean of the stripe with brightness ' + v + ', ' + unit, got: mean(r.filter((_, i) => i % w >= 40 * k + 5 && i % w < 40 * k + 35)), expected: v, tolerance: 0.015 * v });
  }
  if (got.length > 1) cases.push({ name: 'Graphics card against processor: largest difference', got: got[0].reduce((s, v, i) => Math.max(s, Math.abs(v - got[1][i])), 0), expected: 0, tolerance: 0.05 });
  return cases;
}