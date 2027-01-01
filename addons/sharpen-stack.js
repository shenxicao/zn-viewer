/* ZN-ADDON
{
  "id": "sharpen-stack",
  "name": "Sharpen a Z stack (deconvolution)",
  "version": "0.1.2",
  "api": 1,
  "purpose": "Removes the blur of the microscope from a Z stack, calculated from your objective (Richardson-Lucy deconvolution).",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["undo", "deconvolution", "deconvolve", "deblur", "sharpen", "sharper", "blur", "blurry", "out of focus", "haze", "resolution", "richardson lucy", "psf", "point spread function", "restore", "restoration", "widefield", "stack", "gpu", "huygens", "deconvolutionlab"],
  "references": [
    "Richardson WH (1972) J Opt Soc Am 62:55-59. doi:10.1364/JOSA.62.000055",
    "Lucy LB (1974) Astron J 79:745-754. doi:10.1086/111605",
    "Bertero M, Boccacci P (2005) Astron Astrophys 437:369-374. doi:10.1051/0004-6361:20052717",
    "Gibson SF, Lanni F (1992) J Opt Soc Am A 9:154-166. doi:10.1364/JOSAA.9.000154",
    "Sage D et al. (2017) Methods 115:28-41. doi:10.1016/j.ymeth.2016.12.015"
  ],
  "method": [
    "A microscope spreads the light of every point into a small cloud, the point spread function (PSF). Its shape follows from the NA, the wavelength and the immersion medium.",
    "Richardson-Lucy looks for the object that, blurred by this PSF, gives the image that was recorded. Each round compares the two and corrects the object: object = object x blur(image / (blur(object) + background)).",
    "It starts from the recorded image minus the background (at least 5 % of the mean), so fine detail is there from the first round.",
    "Widefield PSF: scalar diffraction (Gibson and Lanni, without aberrations). Confocal PSF: excitation PSF x (emission PSF averaged over the pinhole).",
    "Light from outside the image is allowed for (Bertero and Boccacci), so the edges do not ring.",
    "The graphics card and the processor do the same calculation."
  ],
  "tested": "The same formulas written separately in Python (SciPy, NumPy): largest difference 0.0001 (widefield) and 0.007 (confocal) of the peak on computed stacks, 50 rounds. Blur against psfmodels: within 0.04 of the peak.",
  "checked": "independent",
  "needs": { "pixels": "stack", "channels": 1, "regions": 0 },
  "inputs": [
    { "key": "ch", "label": "Channel", "type": "channel", "default": 0 },
    { "key": "scope", "label": "Microscope", "type": "choice", "options": ["Confocal", "Widefield"], "help": "Confocal: laser scanning or spinning disk, with a pinhole. Widefield: ordinary fluorescence microscope with a camera." },
    { "key": "na", "label": "Objective NA (0 = from the file)", "type": "number", "more": true, "from": "objectiveNA", "default": 0, "min": 0, "max": 1.7, "step": 0.01, "help": "Numerical aperture. It is engraved on the objective after the magnification: 63x/1.4 means 1.4." },
    { "key": "medium", "label": "Immersion", "type": "choice", "more": true, "from": "immersionIndex", "options": ["From the file", "Oil", "Glycerol", "Silicone oil", "Water", "Air"], "help": "What is between the objective and the cover glass." },
    { "key": "em", "label": "Emission (nm, 0 = from the file)", "type": "number", "more": true, "from": "emissionNm", "default": 0, "min": 0, "max": 1200, "step": 1, "help": "Color of the light that is recorded: about 510 for GFP, 460 for DAPI, 580 for tdTomato." },
    { "key": "rounds", "label": "Rounds", "type": "number", "slider": [1,100], "ends": ["Softer","Sharper, more grain"], "default": 50, "min": 1, "max": 200, "step": 1, "help": "More rounds: sharper, but noise turns into grains. Use fewer for noisy images. Use the same number for all images of a study." },
    { "key": "bg", "label": "Background", "type": "choice", "more": true, "options": ["Automatic", "Typed value"], "help": "The pixel value where there is no light. Automatic: the value that 1 % of the pixels lie below." },
    { "key": "level", "label": "Background value", "type": "number", "more": true, "default": 0, "min": 0, "when": { "key": "bg", "is": "Typed value" } },
    { "key": "unit", "label": "Calculate with", "type": "choice", "more": true, "from": "graphicsCard", "options": ["Automatic", "Graphics card", "Processor"], "help": "Automatic takes the graphics card when it can. The result is the same; the processor is much slower." }
  ]
}
*/
const INDEX = { 'Oil': 1.518, 'Glycerol': 1.47, 'Silicone oil': 1.406, 'Water': 1.333, 'Air': 1 };
const PINHOLE = 1; // diameter in Airy units
const LONGEST = 2048; // longest side of a block that fits the shared memory of every graphics card
const BLOCK = 2 ** 25; // voxels in one block, about 1 GB on the graphics card; less when that is not free
const BIGGEST = 2 ** 27; // for a stack that is calculated in one piece (about 3 GB), and for very many sections
const CHUNK = 2 ** 23; // numbers sent to or from the graphics card at once
const LOW = 0.001; // places from which less than 0.1 % of the light reaches the image keep the average brightness
const tell = (part, text) => {
  if (typeof progress === 'function') progress(part, text);
};

/* ---------- the blur (PSF) ---------- */
// Bessel function J0, from its power series for small x and its asymptotic series for large x.
function besselJ0(x) {
  x = Math.abs(x);
  if (x < 12) {
    let term = 1, sum = 1;
    for (let k = 1; k < 60; k++) {
      term *= -(x * x) / (4 * k * k);
      sum += term;
      if (Math.abs(term) < 1e-17) break;
    }
    return sum;
  }
  let p = 1, q = 0, a = 1;
  for (let k = 1; k <= 12; k++) {
    a *= -((2 * k - 1) ** 2) / (k * 8 * x);
    const s = (k >> 1) % 2 ? -1 : 1;
    if (k % 2) q += s * a;
    else p += s * a;
  }
  const c = x - Math.PI / 4;
  return Math.sqrt(2 / (Math.PI * x)) * (p * Math.cos(c) - q * Math.sin(c));
}
// Brightness at distance r from the axis and z from the focus, for r = 0, step, 2 step ... and z = 0, dz, 2 dz ...
// h(r, z) = | integral from 0 to 1 of J0(k NA r p) exp(i k z sqrt(n^2 - NA^2 p^2)) p dp |^2, k = 2 pi / wavelength
function radialPSF(na, n, um, step, nr, dz, nz) {
  const k = 2 * Math.PI / um,
    turn = k * na * step * (nr - 1) + k * dz * (nz - 1) * (n - Math.sqrt(n * n - na * na)),
    m = 2 * Math.ceil(Math.max(64, turn * 8 / Math.PI) / 2); // at least 16 steps per oscillation
  const weight = new Float64Array(m + 1), path = new Float64Array(m + 1);
  for (let i = 0; i <= m; i++) {
    const p = i / m;
    // Simpson's rule: 1 4 2 4 ... 2 4 1
    weight[i] = p * (i === 0 || i === m ? 1 : i % 2 ? 4 : 2) / (3 * m);
    path[i] = k * (Math.sqrt(n * n - na * na * p * p) - n);
  }
  const out = Array.from({ length: nz }, () => new Float64Array(nr)),
    re = Array.from({ length: nz }, () => new Float64Array(m + 1)),
    im = Array.from({ length: nz }, () => new Float64Array(m + 1));
  for (let z = 0; z < nz; z++) for (let i = 0; i <= m; i++) {
    re[z][i] = weight[i] * Math.cos(path[i] * z * dz);
    im[z][i] = weight[i] * Math.sin(path[i] * z * dz);
  }
  const wave = new Float64Array(m + 1);
  for (let j = 0; j < nr; j++) {
    for (let i = 0; i <= m; i++) wave[i] = besselJ0(k * na * j * step * i / m);
    for (let z = 0; z < nz; z++) {
      const a = re[z], b = im[z];
      let x = 0, y = 0;
      for (let i = 0; i <= m; i++) {
        x += wave[i] * a[i];
        y += wave[i] * b[i];
      }
      out[z][j] = x * x + y * y;
    }
  }
  return out;
}
function at(table, x) { // linear interpolation
  const i = Math.floor(x);
  return i + 1 >= table.length ? 0 : table[i] + (x - i) * (table[i + 1] - table[i]);
}
// The PSF of the microscope as profiles over r, one for each distance from the focus.
function profiles(o, nr, step, nz) {
  const em = radialPSF(o.na, o.n, o.em / 1000, step, nr, o.dz, nz);
  if (o.scope !== 'Confocal') return em;
  // confocal: h = h_excitation x (h_emission averaged over the pinhole); 1 Airy unit = 1.22 wavelength / NA
  const ex = radialPSF(o.na, o.n, o.ex / 1000, step, nr, o.dz, nz),
    radius = PINHOLE * 0.61 * o.em / 1000 / o.na / step, spots = [];
  for (let i = 0; i < 10; i++) for (let j = 0; j < 24; j++) {
    // rings of equal area
    const r = radius * Math.sqrt((i + 0.5) / 10), a = 2 * Math.PI * (j + 0.5) / 24;
    spots.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  return ex.map((e, z) => e.map((v, j) => {
    let s = 0;
    for (const [x, y] of spots) s += at(em[z], Math.hypot(j + x, y));
    return v * s / spots.length;
  }));
}
// On the grid of a block, centered on voxel 0 and wrapped around; its sum is 1.
function psfGrid(o, [nx, ny, nz]) {
  const step = Math.min(o.dx / 8, o.em / 1000 / o.na / 64),
    hx = nx >> 1, hy = ny >> 1, hz = nz >> 1,
    far = Math.hypot(hx * o.dx, hy * o.dy),
    p = profiles(o, Math.min(6000, Math.ceil(far / step) + 2), step, hz + 1),
    out = new Float32Array(nx * ny * nz);
  let sum = 0;
  for (let z = 0; z < nz; z++) {
    const line = p[Math.min(z, nz - z)];
    for (let y = 0; y < ny; y++) {
      const b = Math.min(y, ny - y) * o.dy, row = nx * (y + ny * z);
      for (let x = 0; x <= hx; x++) {
        const v = at(line, Math.hypot(x * o.dx, b) / step);
        out[row + x] = v;
        sum += v;
        if (x && x < nx - x) {
          out[row + nx - x] = v;
          sum += v;
        }
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
function halfWidth(line) { // distance at which the PSF has fallen to one half, in steps
  for (let i = 1; i < line.length; i++) if (line[i] < line[0] / 2) return i - 1 + (line[i - 1] - line[0] / 2) / (line[i - 1] - line[i]);
  return NaN;
}

/* ---------- blocks ---------- */
function factors(n) { // 4 x 4 x ... x 2, 3 or 5; null when another number is needed
  const f = [];
  for (const r of [4, 2, 3, 5]) while (n % r === 0) {
    f.push(r);
    n /= r;
  }
  return n === 1 ? f : null;
}
function goodSize(n) {
  while (!factors(n)) n++;
  return n;
}
// An image that fits is calculated as a whole. A larger one is cut into blocks that span all sections and overlap.
// reach: empty space around a block, for light from outside the image. overlap: how far neighboring blocks see into each other.
function plan(w, h, nz, reach, overlap, most) {
  const z = goodSize(nz + reach.z);
  if (z > LONGEST) throw Error('The stack has too many sections (' + nz + '). Save a smaller part of it as TIFF first.');
  const side = (n, parts, r, over) => {
    const data = parts === 1 ? n : Math.min(n, Math.ceil(n / parts) + 2 * over);
    return { parts, data, size: goodSize(data + r) };
  };
  let best = null;
  for (let a = 1; a <= 64; a++) for (let b = 1; b <= 64 && best?.blocks !== 1; b++) {
    const x = side(w, a, reach.x, overlap.x), y = side(h, b, reach.y, overlap.y), n = x.size * y.size * z;
    if (x.size > LONGEST || y.size > LONGEST || n > most) continue;
    const cost = Math.ceil(a * b / 2) * n * Math.log2(n);
    if (!best || cost < best.cost) best = { x, y, z, n, cost, blocks: a * b, dims: [x.size, y.size, z] };
  }
  if (!best) return null;
  const cut = (n, s) => Array.from({ length: s.parts }, (_, i) => {
    const from = Math.floor(n * i / s.parts), to = Math.floor(n * (i + 1) / s.parts),
      start = Math.max(0, Math.min(n - s.data, from - Math.floor((s.data - (to - from)) / 2)));
    return { from, to, start };
  });
  const xs = cut(w, best.x), ys = cut(h, best.y);
  best.blocks = ys.flatMap(y => xs.map(x => ({ x, y })));
  return best;
}

/* ---------- on the processor ---------- */
// Fourier transform of one line in place. Forward leaves the result in a mixed order; backward expects that same order,
// so nothing has to be sorted. Backward is not divided by n.
function lineFFT(n) {
  const f = factors(n), cos = new Float64Array(n), sin = new Float64Array(n), re = new Float64Array(n), im = new Float64Array(n), ar = new Float64Array(5), ai = new Float64Array(5);
  for (let i = 0; i < n; i++) {
    cos[i] = Math.cos(2 * Math.PI * i / n);
    sin[i] = -Math.sin(2 * Math.PI * i / n);
  }
  const stage = (r, len, back) => {
    const m = len / r, every = n / len, sign = back ? -1 : 1;
    if (r === 4) { // the same as below, written out, because most of the time is spent here
      for (let j = 0; j < m; j++) {
        const c1 = cos[j * every], s1 = sign * sin[j * every], c2 = cos[2 * j * every], s2 = sign * sin[2 * j * every], c3 = cos[3 * j * every], s3 = sign * sin[3 * j * every];
        for (let i = j; i < n; i += len) {
          const i1 = i + m, i2 = i1 + m, i3 = i2 + m;
          let x1 = re[i1], y1 = im[i1], x2 = re[i2], y2 = im[i2], x3 = re[i3], y3 = im[i3], t;
          if (back) {
            t = x1 * c1 - y1 * s1;
            y1 = x1 * s1 + y1 * c1;
            x1 = t;
            t = x2 * c2 - y2 * s2;
            y2 = x2 * s2 + y2 * c2;
            x2 = t;
            t = x3 * c3 - y3 * s3;
            y3 = x3 * s3 + y3 * c3;
            x3 = t;
          }
          const ax = re[i] + x2, ay = im[i] + y2, bx = re[i] - x2, by = im[i] - y2, cx = x1 + x3, cy = y1 + y3, dx = sign * (y1 - y3), dy = sign * (x3 - x1);
          re[i] = ax + cx;
          im[i] = ay + cy;
          x1 = bx + dx;
          y1 = by + dy;
          x2 = ax - cx;
          y2 = ay - cy;
          x3 = bx - dx;
          y3 = by - dy;
          re[i1] = back ? x1 : x1 * c1 - y1 * s1;
          im[i1] = back ? y1 : x1 * s1 + y1 * c1;
          re[i2] = back ? x2 : x2 * c2 - y2 * s2;
          im[i2] = back ? y2 : x2 * s2 + y2 * c2;
          re[i3] = back ? x3 : x3 * c3 - y3 * s3;
          im[i3] = back ? y3 : x3 * s3 + y3 * c3;
        }
      }
      return;
    }
    for (let q = 0; q < n; q += len) for (let j = 0; j < m; j++) {
      for (let p = 0; p < r; p++) {
        const i = q + j + p * m;
        let x = re[i], y = im[i];
        if (back && p) {
          const c = cos[j * p * every], s = -sin[j * p * every], t = x * c - y * s;
          y = x * s + y * c;
          x = t;
        }
        ar[p] = x;
        ai[p] = y;
      }
      for (let k = 0; k < r; k++) {
        // X_k = sum of x_p exp(-2 pi i p k / r), then times exp(-2 pi i j k / len)
        let x = ar[0], y = ai[0];
        for (let p = 1; p < r; p++) {
          const w = p * k % r * (n / r), c = cos[w], s = sign * sin[w];
          x += ar[p] * c - ai[p] * s;
          y += ar[p] * s + ai[p] * c;
        }
        if (!back && k) {
          const c = cos[j * k * every], s = sin[j * k * every], t = x * c - y * s;
          y = x * s + y * c;
          x = t;
        }
        re[q + j + k * m] = x;
        im[q + j + k * m] = y;
      }
    }
  };
  return {
    re, im,
    run(back) {
      let len = back ? 1 : n;
      if (back) for (let i = f.length - 1; i >= 0; i--) stage(f[i], len *= f[i], true);
      else for (const r of f) {
        stage(r, len, false);
        len /= r;
      }
    }
  };
}
function processor(dims) {
  const [nx, ny, nz] = dims, n = nx * ny * nz, lines = dims.map(lineFFT);
  let otf, weight, d, u;
  const axis = (a, k, back) => {
    const len = dims[k], stride = [1, nx, nx * ny][k], F = lines[k], { re, im } = F;
    for (let hi = 0; hi < n; hi += stride * len) for (let lo = 0; lo < stride; lo++) {
      for (let i = 0, p = hi + lo; i < len; i++, p += stride) {
        re[i] = a[2 * p];
        im[i] = a[2 * p + 1];
      }
      F.run(back);
      for (let i = 0, p = hi + lo; i < len; i++, p += stride) {
        a[2 * p] = re[i];
        a[2 * p + 1] = im[i];
      }
    }
  };
  const blur = a => {
    for (const k of [0, 1, 2]) axis(a, k, false);
    for (let i = 0; i < n; i++) {
      a[2 * i] *= otf[i] / n;
      a[2 * i + 1] *= otf[i] / n;
    }
    for (const k of [2, 1, 0]) axis(a, k, true);
  };
  return {
    name: 'processor',
    async start(psf) {
      const a = new Float32Array(2 * n);
      for (let i = 0; i < n; i++) a[2 * i] = psf[i];
      for (const k of [0, 1, 2]) axis(a, k, false);
      otf = Float32Array.from({ length: n }, (_, i) => a[2 * i]);
    },
    async block(data, first, bg, tiny, rounds, step) {
      const alone = data.length === n; // one block: the imaginary part stays empty
      d = data;
      if (alone) {
        d = new Float32Array(2 * n).fill(-1);
        for (let i = 0; i < n; i++) d[2 * i] = data[i];
      }
      u = d.map(v => v >= 0 ? Math.max(v - bg, 0.05 * first) : first);
      weight = Float32Array.from(d, v => v >= 0 ? 1 : 0);
      blur(weight);
      const a = new Float32Array(2 * n);
      for (let r = 0; r < rounds; r++) {
        a.set(u);
        blur(a);
        for (let i = 0; i < 2 * n; i++) a[i] = d[i] >= 0 ? d[i] / Math.max(Math.max(a[i], 0) + bg, tiny) : 0;
        blur(a);
        for (let i = 0; i < 2 * n; i++) if (weight[i] > LOW) u[i] *= Math.max(a[i], 0) / weight[i];
        await step(r + 1);
      }
      return alone ? Float32Array.from({ length: n }, (_, i) => u[2 * i]) : u;
    },
    end() {}
  };
}

/* ---------- on the graphics card (WebGPU) ---------- */
// The same steps as above. One workgroup transforms a few whole lines in its shared memory.
function shaderFFT(dims, k, back) {
  const n = dims[k], f = factors(n), lines = Math.max(1, Math.floor(1024 / n)), all = lines * n, sign = back ? 1 : -1,
    [nx, ny] = dims, num = v => {
      const s = v.toPrecision(10);
      return /[.e]/.test(s) ? s : s + '.0';
    };
  const start = [`line * ${nx}u`, `line % ${nx}u + (line / ${nx}u) * ${nx * ny}u`, 'line'][k], stride = [1, nx, nx * ny][k], count = dims[0] * dims[1] * dims[2] / n;
  let body = '', len = back ? 1 : n;
  for (const r of back ? [...f].reverse() : f) {
    if (back) len *= r;
    const m = len / r, get = [], put = [];
    for (let p = 0; p < r; p++) get.push(`  ${p && back ? `let x${p} = mul(s[i + ${p * m}u], conj(tw[j * ${p * n / len}u]));` : `let x${p} = s[i + ${p * m}u];`}`);
    for (let q = 0; q < r; q++) {
      const sum = ['x0'];
      for (let p = 1; p < r; p++) {
        const a = 2 * Math.PI * (p * q % r) / r, c = Math.round(Math.cos(a) * 1e12) / 1e12, s = Math.round(sign * Math.sin(a) * 1e12) / 1e12;
        sum.push(c === 1 ? `x${p}` : c === -1 ? `-x${p}` : c === 0 ? `vec2f(${s > 0 ? '-' : ''}x${p}.y, ${s > 0 ? '' : '-'}x${p}.x)` : `mul(x${p}, vec2f(${num(c)}, ${num(s)}))`);
      }
      const v = '(' + sum.join(' + ').replaceAll('+ -x', '- x') + ')';
      put.push(`  s[i + ${q * m}u] = ${q && !back ? `mul(${v}, tw[j * ${q * n / len}u])` : v};`);
    }
    body += ` for (var t = id; t < ${all / r}u; t += 256u) {\n  let j = t % ${m}u;\n  let i = (t / ${m}u) * ${len}u + j;\n${get.join('\n')}\n${put.join('\n')}\n }\n workgroupBarrier();\n`;
    if (!back) len = m;
  }
  const place = `let line = first + t / ${n}u;\n  let i = ${start} + (t % ${n}u) * ${stride}u;`;
  const code = `
@group(0) @binding(0) var<storage, read_write> a: array<vec2f>;
@group(0) @binding(1) var<storage, read> tw: array<vec2f>;
var<workgroup> s: array<vec2f, ${all}>;
fn mul(p: vec2f, q: vec2f) -> vec2f { return vec2f(p.x * q.x - p.y * q.y, p.x * q.y + p.y * q.x); }
fn conj(p: vec2f) -> vec2f { return vec2f(p.x, -p.y); }
@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) id: u32, @builtin(workgroup_id) g: vec3u) {
 let first = (g.x + g.y * 32768u) * ${lines}u;
 for (var t = id; t < ${all}u; t += 256u) {
  ${place}
  if (line < ${count}u) { s[t] = a[i]; } else { s[t] = vec2f(0.0); }
 }
 workgroupBarrier();
${body} for (var t = id; t < ${all}u; t += 256u) {
  ${place}
  if (line < ${count}u) { a[i] = s[t]; }
 }
}`;
  return { code, groups: Math.ceil(count / lines) };
}
// alone: one block only, so image and result need one number per voxel instead of two.
let CARD = null; // what ZN Viewer says about the graphics card: { name, kind }
const cardName = info => (CARD?.kind === 'integrated' ? 'integrated graphics (' : 'graphics card (') + (CARD?.name || [info.vendor, info.architecture || info.description].filter(Boolean).join(' ') || 'unnamed') + ')';
async function graphicsCard(dims, alone) { // null when there is no usable graphics card
  const adapter = await (typeof navigator !== 'undefined' && navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }));
  const info = adapter?.info || {};
  if (!adapter || adapter.isFallbackAdapter || info.isFallbackAdapter || /swiftshader|basic render/i.test(info.architecture + ' ' + info.description)) return null;
  const n = dims[0] * dims[1] * dims[2], bytes = 8 * n, L = adapter.limits;
  if (Math.min(L.maxStorageBufferBindingSize, L.maxBufferSize) < bytes) throw Error('memory');
  const gpu = await adapter.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: Math.max(bytes, 2 ** 27), maxBufferSize: Math.max(bytes, 2 ** 28) } });
  let lost = '';
  gpu.lost.then(x => { lost = x.message || 'lost'; });
  const U = GPUBufferUsage, safe = async f => { // runs f and reports a lack of memory
    gpu.pushErrorScope('validation');
    gpu.pushErrorScope('out-of-memory');
    const r = await f(), memory = await gpu.popErrorScope(), other = await gpu.popErrorScope();
    if (memory) throw Error('memory');
    if (other) throw Error(other.message);
    if (lost) throw Error('memory');
    return r;
  };
  const make = (size, usage) => gpu.createBuffer({ size, usage }), store = U.STORAGE | U.COPY_DST | U.COPY_SRC;
  const pipe = async code => gpu.createComputePipelineAsync({ layout: 'auto', compute: { module: gpu.createShaderModule({ code }), entryPoint: 'main' } });
  try {
    return await safe(async () => {
      const part = alone ? bytes / 2 : bytes, T = alone ? 'f32' : 'vec2f', d = make(part, store), u = make(part, store), a = make(bytes, store), weight = make(bytes / 2, store), otf = make(bytes / 2, store), set = make(16, U.UNIFORM | U.COPY_DST);
      const bind = (p, list) => gpu.createBindGroup({ layout: p.getBindGroupLayout(0), entries: list.map((buffer, binding) => ({ binding, resource: { buffer } })) });
      const steps = await Promise.all([[0, false], [1, false], [2, false], [2, true], [1, true], [0, true]].map(async ([k, back]) => {
        const q = shaderFFT(dims, k, back), p = await pipe(q.code), len = dims[k], tw = make(8 * len, store), t = new Float32Array(2 * len);
        for (let i = 0; i < len; i++) {
          t[2 * i] = Math.cos(2 * Math.PI * i / len);
          t[2 * i + 1] = -Math.sin(2 * Math.PI * i / len);
        }
        gpu.queue.writeBuffer(tw, 0, t);
        return { p, b: bind(p, [a, tw]), groups: q.groups };
      }));
      const each = async (vars, line, list) => { // one short calculation for every voxel
        const p = await pipe(vars + `
@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) id: u32, @builtin(workgroup_id) g: vec3u) {
 let i = (g.x + g.y * 32768u) * 256u + id;
 if (i >= ${n}u) { return; }
 ${line}
}`);
        return { p, b: bind(p, list), groups: Math.ceil(n / 256) };
      };
      const io = (i, name, type = 'vec2f', mode = 'read') => `@group(0) @binding(${i}) var<storage, ${mode}> ${name}: array<${type}>;\n`,
        uni = i => `struct Set { bg: f32, tiny: f32, first: f32, low: f32 }\n@group(0) @binding(${i}) var<uniform> o: Set;\n`;
      const S = {
        times: await each(io(0, 'a', 'vec2f', 'read_write') + io(1, 'otf', 'f32'), `a[i] = a[i] * (otf[i] / ${n}.0);`, [a, otf]),
        keepOtf: await each(io(0, 'a') + io(1, 'otf', 'f32', 'read_write'), 'otf[i] = a[i].x;', [a, otf]),
        // weight is the same for both blocks that are calculated together, so one number per voxel is enough
        inside: await each(io(0, 'a', 'vec2f', 'read_write') + io(1, 'd', T) + io(2, 'u', T, 'read_write') + uni(3), `a[i] = select(vec2f(0.0), vec2f(1.0, 0.0), d[i]${alone ? '' : '.x'} >= 0.0);\n u[i] = select(${T}(o.first), max(d[i] - o.bg, ${T}(0.05 * o.first)), d[i] >= ${T}(0.0));`, [a, d, u, set]),
        load: alone && await each(io(0, 'a', 'vec2f', 'read_write') + io(1, 'u', T), 'a[i] = vec2f(u[i], 0.0);', [a, u]),
        keepWeight: await each(io(0, 'a') + io(1, 'weight', 'f32', 'read_write'), 'weight[i] = a[i].x;', [a, weight]),
        ratio: await each(io(0, 'a', 'vec2f', 'read_write') + io(1, 'd', T) + uni(2), alone ? 'a[i] = vec2f(select(0.0, d[i] / max(max(a[i].x, 0.0) + o.bg, o.tiny), d[i] >= 0.0), 0.0);' : 'a[i] = select(vec2f(0.0), d[i] / max(max(a[i], vec2f(0.0)) + o.bg, vec2f(o.tiny)), d[i] >= vec2f(0.0));', [a, d, set]),
        correct: await each(io(0, 'a') + io(1, 'u', T, 'read_write') + io(2, 'weight', 'f32') + uni(3), `if (weight[i] > o.low) { u[i] = u[i] * ${alone ? 'max(a[i].x, 0.0)' : 'max(a[i], vec2f(0.0))'} / weight[i]; }`, [a, u, weight, set])
      };
      const add = (e, q) => {
        if (q === 'copy') {
          e.copyBufferToBuffer(u, 0, a, 0, bytes);
          return;
        }
        const p = e.beginComputePass();
        p.setPipeline(q.p);
        p.setBindGroup(0, q.b);
        if (q.groups <= 32768) p.dispatchWorkgroups(q.groups);
        else p.dispatchWorkgroups(32768, Math.ceil(q.groups / 32768));
        p.end();
      };
      // Sent one by one on a slow card, so that the screen stays responsive and Windows does not stop the work after 2 s.
      const send = async (list, together) => {
        for (const part of together ? [list] : list.map(q => [q])) {
          const e = gpu.createCommandEncoder();
          for (const q of part) add(e, q);
          gpu.queue.submit([e.finish()]);
        }
        await gpu.queue.onSubmittedWorkDone();
        if (lost) throw Error('memory');
      };
      const forward = steps.slice(0, 3), blur = [...forward, S.times, ...steps.slice(3)], round = [alone ? S.load : 'copy', ...blur, S.ratio, ...blur, S.correct];
      return {
        name: cardName(info),
        start: psf => safe(async () => {
          for (let k = 0; k < n; k += CHUNK) {
            const c = new Float32Array(2 * Math.min(CHUNK, n - k));
            for (let i = 0; i < c.length / 2; i++) c[2 * i] = psf[k + i];
            gpu.queue.writeBuffer(a, 8 * k, c);
            await gpu.queue.onSubmittedWorkDone();
          }
          await send([...forward, S.keepOtf]);
        }),
        block: (data, first, bg, tiny, rounds, step) => safe(async () => {
          gpu.queue.writeBuffer(set, 0, new Float32Array([bg, tiny, first, LOW]));
          for (let k = 0; k < data.length; k += CHUNK) {
            gpu.queue.writeBuffer(d, 4 * k, data, k, Math.min(CHUNK, data.length - k));
            await gpu.queue.onSubmittedWorkDone();
          }
          await send([S.inside, ...blur, S.keepWeight]);
          let fast = false;
          for (let r = 0; r < rounds; r++) {
            const t = Date.now();
            await send(round, fast);
            fast = Date.now() - t < 800;
            await step(r + 1);
          }
          const out = new Float32Array(data.length), read = make(4 * Math.min(CHUNK, out.length), U.MAP_READ | U.COPY_DST);
          for (let k = 0; k < out.length; k += CHUNK) {
            const size = 4 * Math.min(CHUNK, out.length - k), e = gpu.createCommandEncoder();
            e.copyBufferToBuffer(u, 4 * k, read, 0, size);
            gpu.queue.submit([e.finish()]);
            await read.mapAsync(GPUMapMode.READ, 0, size);
            out.set(new Float32Array(read.getMappedRange(0, size)), k);
            read.unmap();
          }
          read.destroy();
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

/* ---------- the whole stack ---------- */
// planes: one typed array per section. o: na, n, em, ex (nm), scope, dx, dy, dz (um), rounds, bg, unit, most
async function deconvolve(planes, w, h, o) {
  const nz = planes.length;
  // How far the blur reaches: to 1/1000 of the peak for a confocal, over the whole stack in depth for a widefield.
  const step = o.em / 1000 / o.na / 64, deep = nz, prof = profiles(o, 64 * 24, step, deep);
  const low = prof[0][0] / 1000;
  let rz = 0, rr = 0;
  prof.forEach((line, z) => {
    if (z && line[0] > low) rz = z;
    for (let j = 0; j < line.length; j++) if (line[j] > low) rr = Math.max(rr, j);
  });
  const wide = o.scope !== 'Confocal';
  if (wide) rz = nz - 1;
  const reach = { x: Math.min(64, Math.max(8, Math.ceil(rr * step / o.dx))), y: Math.min(64, Math.max(8, Math.ceil(rr * step / o.dy))), z: Math.max(2, rz) };
  // Widefield: out of focus light spreads as a cone, so blocks overlap by 0.6 of its radius at the far end of the stack.
  const cone = 0.6 * nz * o.dz * o.na / Math.sqrt(o.n * o.n - o.na * o.na),
    overlap = { x: 2 * reach.x, y: 2 * reach.y };
  if (wide) for (const [k, d] of [['x', o.dx], ['y', o.dy]]) overlap[k] = Math.min(128, Math.max(overlap[k], Math.ceil(cone / d)));
  let size = o.most || BLOCK;
  while (!plan(w, h, nz, reach, overlap, size)) {
    size *= 2;
    if (size > BIGGEST) throw Error('The stack is too large for this calculation. Save a smaller part of it as TIFF first.');
  }
  let sum = 0;
  for (const p of planes) for (let i = 0; i < p.length; i++) sum += Math.max(0, p[i] - o.bg);
  const first = sum / (w * h * nz);
  if (!(first > 0)) throw Error('The stack is empty: no pixel is brighter than the background.');
  const work = async (engine, P) => {
    const [nx, ny, mz] = P.dims, n = nx * ny * mz, out = Array.from({ length: nz }, () => new Float32Array(w * h));
    tell(0, 'Calculating the blur…');
    await engine.start(psfGrid(o, P.dims));
    const pairs = Math.ceil(P.blocks.length / 2);
    for (let q = 0; q < pairs; q++) {
      // Two blocks are calculated at once, as the real and the imaginary part: the PSF is real, so they do not mix.
      const m = P.blocks.length === 1 ? 1 : 2, two = P.blocks.slice(2 * q, 2 * q + 2), data = new Float32Array(m * n).fill(-1); // -1: outside the image
      for (let c = 0; c < m; c++) {
        const b = two[c] || two[0];
        for (let z = 0; z < nz; z++) for (let y = 0; y < P.y.data; y++) {
          const from = (b.y.start + y) * w + b.x.start, to = nx * (y + ny * z);
          for (let x = 0; x < P.x.data; x++) data[m * (to + x) + c] = Math.max(0, planes[z][from + x]);
        }
      }
      const u = await engine.block(data, first, o.bg, first * 1e-6, o.rounds, async r => tell((q + r / o.rounds) / pairs, 'Round ' + r + ' of ' + o.rounds + (pairs > 1 ? ', part ' + (q + 1) + ' of ' + pairs : '') + '…'));
      two.forEach((b, c) => {
        for (let z = 0; z < nz; z++) for (let y = b.y.from; y < b.y.to; y++) {
          const from = nx * (y - b.y.start + ny * z) - b.x.start;
          for (let x = b.x.from; x < b.x.to; x++) out[z][y * w + x] = u[m * (from + x) + c];
        }
      });
    }
    return { out, reach, prof, step, unit: engine.name, plan: P };
  };
  // In one piece when that is possible: no borders between blocks, and faster.
  const x = goodSize(w + reach.x), y = goodSize(h + reach.y), z = goodSize(nz + reach.z), whole = !o.most && x * y * z <= BIGGEST && Math.max(x, y, z) <= LONGEST && !(CARD?.kind === 'integrated' && x * y * z > 2 ** 25) ? x * y * z : 0; // integrated graphics take the memory of the computer: at most 0.8 GB there
  let why = '';
  if (o.unit !== 'Processor') for (let most = Math.max(whole, size); most >= 2 ** 20; most = most > size ? size : most / 2) {
    let engine = null;
    try {
      const P = plan(w, h, nz, reach, overlap, most);
      if (!P) break; // smaller blocks would be nothing but overlap
      engine = await graphicsCard(P.dims, P.blocks.length === 1);
      if (!engine) {
        why = 'no graphics card was found that can calculate';
        break;
      }
      return await work(engine, P);
    } catch (e) {
      why = e.message === 'memory' ? 'the graphics card has too little free memory' : e.message;
      if (e.message !== 'memory') break;
    } finally { engine?.end(); }
  }
  if (o.unit === 'Graphics card') throw Error('The graphics card could not be used: ' + why + '. Choose Automatic or Processor.');
  const P = plan(w, h, nz, reach, overlap, size),
    minutes = Math.ceil(P.blocks.length / 2) * P.n * Math.log2(P.n) * (4 * o.rounds + 3) * 7e-9 / 60;
  if (o.unit !== 'Processor' && minutes > 10) throw Error('Not started, because ' + why + '. The processor would need roughly ' + Math.round(minutes) + ' minutes. Save a smaller part of the stack as TIFF, use fewer rounds, or choose Processor to run it anyway.');
  const r = await work(processor(P.dims), P);
  r.why = why;
  return r;
}

/* ---------- pictures ---------- */
function percentile(planes, share) { // from about a million evenly spaced pixels
  const all = planes.length * planes[0].length, step = Math.max(1, Math.floor(all / 1e6)), v = [];
  for (let i = 0, n = planes[0].length; i < all; i += step) v.push(planes[Math.floor(i / n)][i % n]);
  const s = Float64Array.from(v).sort();
  return s[Math.min(s.length - 1, Math.floor(share * s.length))];
}
function gray(a, w, h) { // black to white from the smallest value to the 99.8th percentile
  const s = Float64Array.from(a).sort(), lo = s[0], hi = s[Math.floor(0.998 * (s.length - 1))] || 1, out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, 255 * (a[i] - lo) / (hi - lo || 1)));
  return out;
}
function pair(name, a, b, w, h) { // before and after, side by side with a white line between
  const W = 2 * w + 4, data = new Uint8Array(3 * W * h).fill(255), p = gray(a, w, h), q = gray(b, w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    data[3 * (y * W + x) + c] = p[y * w + x];
    data[3 * (y * W + w + 4 + x) + c] = q[y * w + x];
  }
  return { name, width: W, height: h, data };
}
const fromAbove = (planes, w, h) => {
  const m = new Float32Array(w * h);
  for (const p of planes) for (let i = 0; i < m.length; i++) if (p[i] > m[i]) m[i] = p[i];
  return m;
};
const fromSide = (planes, w, y, tall, scale) => { // the row y of every section, with depth to scale
  const m = new Float32Array(w * tall);
  for (let v = 0; v < tall; v++) {
    const p = planes[Math.min(planes.length - 1, Math.floor(v / scale))];
    for (let x = 0; x < w; x++) m[v * w + x] = p[y * w + x];
  }
  return m;
};

async function run(input) {
  CARD = input.graphicsCard || null;
  const P = input.params, I = input.image, C = I.channels[P.ch] || {}, planes = input.pixels[P.ch], w = I.width, h = I.height, nz = planes.length;
  if (nz < 3) throw Error('This needs a Z stack with at least 3 sections.');
  if (!I.pixelSizeUm || !I.zStepUm) throw Error('The file does not say the ' + (I.pixelSizeUm ? 'distance between sections' : 'pixel size') + ', so the blur cannot be calculated.');
  // Values typed in the form win; otherwise those in the file are used. Nothing is guessed.
  const missing = [], na = P.na || I.objectiveNA || 0, n = INDEX[P.medium] || I.immersionIndex || 0,
    em = P.em || C.emissionNm || +(/\b([4-9]\d\d) ?nm\b/.exec(C.name)?.[1] || 0);
  if (!na) missing.push('Objective NA (engraved on the objective, for example 1.4 in 63x/1.4)');
  if (!n) missing.push('Immersion');
  if (!em) missing.push('Emission (about 510 for GFP, 460 for DAPI)');
  if (missing.length) throw Error('The file does not say everything about the microscope. Please fill in: ' + missing.join('; ') + '.');
  if (na >= n) throw Error('An NA of ' + na + ' is not possible with this immersion (refractive index ' + n + '). Check both.');
  if (em < 300 || em > 1200) throw Error('The emission wavelength should be between 300 and 1200 nm.');
  const confocal = P.scope === 'Confocal', known = C.excitationNm > 300 && C.excitationNm < em, ex = known ? C.excitationNm : em - 30,
    bg = P.bg === 'Typed value' ? P.level : Math.max(0, percentile(planes, 0.01)),
    [dx, dy] = I.pixelSizeUm, dz = I.zStepUm, rounds = Math.round(P.rounds);
  const t0 = Date.now(), r = await deconvolve(planes, w, h, { na, n, em, ex, scope: P.scope, dx, dy, dz, rounds, bg, unit: P.unit }), seconds = (Date.now() - t0) / 1000, out = r.out;
  // the brightest point after sharpening
  let top = -1, tz = 0, ti = 0, sat = 0, limit = -Infinity;
  out.forEach((p, z) => p.forEach((v, i) => {
    if (v > top) [top, tz, ti] = [v, z, i];
  }));
  for (const p of planes) for (let i = 0; i < p.length; i++) if (p[i] > limit) {
    limit = p[i];
    sat = 1;
  } else if (p[i] === limit) sat++;
  const ty = Math.floor(ti / w);
  const lateral = 2 * halfWidth(r.prof[0]) * r.step, axial = 2 * halfWidth(r.prof.map(p => p[0])) * dz,
    needXY = em / 1000 / (4 * na) / (confocal ? 1.4 : 1), needZ = em / 1000 / (2 * (n - Math.sqrt(n * n - na * na))) / (confocal ? 1.4 : 1);
  const notes = [
    'The blur was calculated for a perfect ' + P.scope.toLowerCase() + ' microscope: NA ' + na + ', refractive index ' + n + ', emission ' + em + ' nm' + (confocal ? ', excitation ' + ex + ' nm' + (known ? '' : ' (not in the file; taken as 30 nm below the emission)') + ', pinhole ' + PINHOLE + ' Airy unit' : '') + '. Deep inside tissue the real blur is wider.',
    'Use the result to see shape and position. Measure brightness, ratios and calcium signals in the original image: sharpening changes how bright small things look compared with large ones.',
    'Pictures: from above, the brightest value of all sections; from the side, a cut through the brightest point. Original on the left, sharpened on the right.',
    'Structures smaller than the blur, and single bright grains, may be noise. Check that what matters is also visible in the original.'
  ];
  if (dx > 1.15 * needXY || dz > 1.15 * needZ) notes.push('The pixels are larger than this objective needs for sharpening (' + dx.toFixed(3) + ' µm, ' + dz.toFixed(3) + ' µm between sections; recommended at most ' + needXY.toFixed(3) + ' and ' + needZ.toFixed(3) + ' µm), so less can be gained.');
  if ([255, 1023, 4095, 16383, 65535].includes(limit) && sat > 0.0001 * w * h * nz) notes.push('Some pixels are at the limit of the detector (' + limit + '). The method needs unsaturated images; do not trust the result there.');
  if (r.plan.blocks.length > 1 && !confocal) notes.push('The stack was calculated in ' + r.plan.blocks.length + ' overlapping parts. In a test, single bright points differed by up to about 7 % of the peak from a calculation in one piece (0.01 % on average); check single points near the middle lines of the image, or save a smaller part.');
  if (r.why) notes.push('Calculated on the processor, because ' + r.why + '.');
  if (r.unit.startsWith('integrated')) notes.push('Calculated on integrated graphics (' + CARD.name + '). A dedicated graphics card is faster.');
  if (typeof progress !== 'function') notes.push('This version of ZN Viewer shows pictures only. A newer version can save the sharpened stack.');
  const scale = dz / dx, tall = Math.max(1, Math.round(nz * scale)), s = r.plan;
  return {
    used: [
      { name: 'NA', value: na }, { name: 'Refractive index', value: n }, { name: 'Emission (nm)', value: em },
      ...(confocal ? [{ name: 'Excitation (nm)', value: ex }, { name: 'Pinhole (Airy units)', value: PINHOLE }] : []),
      { name: 'Background', value: bg }, { name: 'Rounds', value: rounds },
      { name: 'Calculated with', value: r.unit }, { name: 'Blocks', value: s.blocks.length + ', transform size ' + s.dims.join(' x ') }
    ],
    notes,
    tables: [{
      name: 'Summary',
      columns: ['blur_width_xy_um', 'blur_width_z_um', 'rounds', 'background', 'calculated_with', 'seconds'],
      rows: [[lateral, axial, rounds, bg, r.unit, seconds]]
    }],
    images: [
      pair('From above: original, sharpened', fromAbove(planes, w, h), fromAbove(out, w, h), w, h),
      pair('From the side: original, sharpened', fromSide(planes, w, ty, tall, scale), fromSide(out, w, ty, tall, scale), w, tall)
    ],
    stacks: [{ name: 'Sharpened', width: w, height: h, channel: P.ch, planes: out }]
  };
}

// Tests with answers that follow from formulas, not from this code.
async function check() {
  const cases = [], o = { na: 1.2, n: 1.333, em: 520, ex: 488, scope: 'Widefield', dx: 0.1, dy: 0.1, dz: 0.25, rounds: 10, bg: 0, unit: 'Processor' };
  // In focus the PSF is the Airy pattern: half brightness at 0.2572 wavelength / NA, dark at 0.6098 wavelength / NA.
  const airy = radialPSF(1.2, 1.333, 0.52, 0.001, 400, 0.25, 1)[0];
  cases.push({ name: 'Blur width in focus (um), Airy pattern', got: 2 * halfWidth(airy) * 0.001, expected: 2 * 0.25724 * 0.52 / 1.2, tolerance: 1e-4 });
  cases.push({ name: 'First dark ring (um), Airy pattern', got: airy.indexOf(Math.min(...airy.slice(0, 350))) * 0.001, expected: 0.60984 * 0.52 / 1.2, tolerance: 1.1e-3 });
  // On the axis the integral can be solved: with c = sqrt(n^2 - NA^2 p^2), p dp = -c dc / NA^2.
  const k = 2 * Math.PI / 0.52, z = 0.75, F = c => [c * Math.sin(k * z * c) / (k * z) + Math.cos(k * z * c) / (k * z) ** 2, -c * Math.cos(k * z * c) / (k * z) + Math.sin(k * z * c) / (k * z) ** 2],
    A = F(1.333), B = F(Math.sqrt(1.333 ** 2 - 1.44));
  cases.push({ name: 'Brightness 0.75 um out of focus, solved integral', got: radialPSF(1.2, 1.333, 0.52, 0.01, 2, 0.25, 4)[3][0], expected: ((A[0] - B[0]) ** 2 + (A[1] - B[1]) ** 2) / 1.44 ** 2, tolerance: 1e-6 });
  // An even image has nothing to sharpen: 100 above a background of 20 must stay 100, up to the edges.
  const even = Array.from({ length: 6 }, () => new Uint16Array(24 * 20).fill(120)), units = ['Processor'];
  if (typeof navigator !== 'undefined' && await navigator.gpu?.requestAdapter().catch(() => null)) units.push('Graphics card');
  for (const unit of units) {
    const e = (await deconvolve(even, 24, 20, { ...o, bg: 20, unit })).out;
    cases.push({ name: 'Even image stays even: darkest pixel, ' + unit, got: Math.min(...e.map(p => Math.min(...p))), expected: 100, tolerance: 0.05 });
    cases.push({ name: 'Even image stays even: brightest pixel, ' + unit, got: Math.max(...e.map(p => Math.max(...p))), expected: 100, tolerance: 0.05 });
  }
  // One point of light, 1,000,000 units, blurred by adding up the formula directly: the light has to return to that point.
  const w = 33, nz = 13, prof = radialPSF(1.2, 1.333, 0.52, 0.005, 700, 0.25, 7), point = [];
  let sum = 0;
  for (let q = 0; q < nz; q++) point.push(Float32Array.from({ length: w * w }, (_, i) => {
    const v = at(prof[Math.abs(q - 6)], Math.hypot(i % w - 16, Math.floor(i / w) - 16) * 0.1 / 0.005);
    sum += v;
    return v;
  }));
  for (const p of point) for (let i = 0; i < p.length; i++) p[i] *= 1e6 / sum;
  const got = [];
  for (const unit of units) {
    const r = (await deconvolve(point, w, w, { ...o, rounds: 40, unit })).out;
    got.push(r);
    let near = 0, all = 0;
    r.forEach((p, q) => p.forEach((v, i) => {
      all += v;
      if (Math.abs(q - 6) < 2 && Math.abs(i % w - 16) < 2 && Math.abs(Math.floor(i / w) - 16) < 2) near += v;
    }));
    cases.push({ name: 'Point of light: share that is back within one pixel, ' + unit, got: near / all, expected: 1, tolerance: 0.05 });
  }
  if (got.length > 1) {
    let far = 0, top = 0;
    got[0].forEach((p, q) => p.forEach((v, i) => {
      far = Math.max(far, Math.abs(v - got[1][q][i]));
      top = Math.max(top, v);
    }));
    cases.push({ name: 'Graphics card against processor: largest difference / peak', got: far / top, expected: 0, tolerance: 1e-3 });
  }
  return cases;
}
