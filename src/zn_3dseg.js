/* ================= 3D segmentation ================= */
// Objects are voxels above a threshold that touch each other (26 neighbors), found on the stack at Standard detail.
// A lasso removes what is in the way. Both only change what is shown and what the object table lists, never the image.
const G3 = { open: false, tool: '', h: null, t: 0, ch: -1, thr: NaN, max: 1, smooth: store.get('g3Smooth', true) !== false, min: store.get('g3Min', null), split: clamp(+store.get('g3Split', 0) || 0, 0, 95), cuts: [], tried: null, triedT: -1, view: 'all', data: null, lab: null, objs: [], sel: new Map(), gone: null, undo: [], tex: null, rev: 0, busy: false, poly: null, af: null, afv: null, afa: -1, afb: -1, afr: NaN, aft: 10, afw: 0.6, afshow: false };
const G3_PAL = [[1, .45, .2], [.25, .65, 1], [.3, .9, .45], [1, .4, .75], [1, .85, .25], [.6, .5, 1], [.2, .9, .9], [1, .6, .6], [.7, .95, .3], [.85, .6, 1]];
function g3Dims() { const h = S.h; if (!G3.bin) { G3.bin = v3Bin(h, false, 1); } return { nx: Math.floor(h.nx / G3.bin), ny: Math.floor(h.ny / G3.bin), nz: h.nz, b: G3.bin }; }
function g3Reset() { if (G3.tex && V3.gl) V3.gl.deleteTexture(G3.tex); Object.assign(G3, { h: null, tried: null, cuts: [], min: store.get('g3Min', null), minAuto: null, smooth: store.get('g3Smooth', true) !== false, split: clamp(+store.get('g3Split', 0) || 0, 0, 95), bin: 0, ch: -1, thr: NaN, data: null, raw: null, lab: null, objs: [], sel: new Map(), gone: null, undo: [], tex: null, view: 'all', tool: '', poly: null, af: null, afv: null, afa: -1, afb: -1, afr: NaN, aft: 10, afw: 0.6, afshow: false }); G3.rev++; }
const g3Active = () => !!G3.gone || !!G3.af || (!!G3.lab && (G3.view !== 'all' || G3.sel.size > 0));
const g3Tick = () => new Promise(r => setTimeout(r));
async function g3Read(ch, forAF) { // the channel at Standard detail; lightly smoothed (1-2-1 in x, y and z) if asked
  const keepRaw = G3.raw; if (forAF) G3.raw = null;
  try { const d = await g3Read1(ch, forAF || G3.smooth); return d; } finally { if (forAF) G3.raw = keepRaw; }
}
async function g3Read1(ch, smooth) {
  const h = S.h,
    t = S.t,
    { nx, ny, nz, b } = g3Dims(),
    n = nx * ny,
    A = h.px.name === 'uint8' || h.px.name === 'uint16' ? Uint16Array : Float32Array,
    int = A === Uint16Array,
    live = () => { if (S.h !== h || S.t !== t || !V3.on) throw new Error('stopped'); };
  if (!S.ch[ch]) throw new Error('stopped'); // another image was opened between two channels
  if (!G3.raw || G3.raw.ch !== ch || G3.raw.t !== t) {
    const d = new A(n * nz), q = 1 / (b * b);
    for (let z = 0; z < nz; z++) {
      const [a] = await readSections(h, [h.sec(ch, z, t)]);
      live();
      for (let y = 0, o = z * n; y < ny; y++) for (let x = 0; x < nx; x++, o++) {
        if (b === 1) {
          d[o] = a[y * h.nx + x];
          continue;
        }
        let v = 0;
        for (let j = 0; j < b; j++) {
          let i = (y * b + j) * h.nx + x * b;
          for (let e = i + b; i < e; i++) v += a[i];
        }
        d[o] = int ? v * q + .5 : v * q;
      }
      if (z % 8 === 0) {
        v3Msg(`Reading ${S.ch[ch].label}… ${Math.round(100 * z / nz)} %`);
        await g3Tick();
        live();
      }
    }
    G3.raw = { ch, t, d, smooth: false };
  }
  const R = G3.raw;
  if (!smooth) return R.d;
  if (R.s) return R.s;
  // 1-2-1 smoothing: (previous + 2 x this + next) / 4 along x, y and z
  const s = new A(n * nz),
    r = int ? .5 : 0,
    two = [new Float32Array(n), new Float32Array(n), new Float32Array(n)],
    w = new Float32Array(n);
  const plane = (z, out) => {
    const o = z * n, d = R.d;
    for (let y = 0; y < ny; y++) for (let x = 0, i = y * nx; x < nx; x++, i++) w[i] = (d[o + i - (x ? 1 : 0)] + 2 * d[o + i] + d[o + i + (x < nx - 1 ? 1 : 0)]) / 4;
    for (let i = 0; i < n; i++) out[i] = (w[i < nx ? i : i - nx] + 2 * w[i] + w[i >= n - nx ? i : i + nx]) / 4;
    return out;
  };
  let p = plane(0, two[0]), c = p, f = nz > 1 ? plane(1, two[1]) : p, spare = two[2];
  for (let z = 0; z < nz; z++) {
    const o = z * n;
    for (let i = 0; i < n; i++) s[o + i] = (p[i] + 2 * c[i] + f[i]) / 4 + r;
    const old = p !== c ? p : spare;
    p = c;
    c = f;
    if (z + 2 < nz) f = plane(z + 2, old);
    if (z % 8 === 0) {
      v3Msg(`Smoothing… ${Math.round(100 * z / nz)} %`);
      await g3Tick();
      live();
    }
  }
  R.s = s;
  return s;
}
function g3Otsu(d) {
  // Otsu 1979: the threshold that best separates two classes of voxels
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < d.length; i++) {
    const v = d[i];
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  G3.max = hi;
  if (!(hi > lo)) return hi;
  const N = d instanceof Uint16Array ? Math.min(4096, hi - lo + 1) : 4096,
    k = N / (hi - lo + (d instanceof Uint16Array ? 1 : 0)),
    H = new Float64Array(N);
  for (let i = 0; i < d.length; i++) H[Math.min(N - 1, (d[i] - lo) * k | 0)]++;
  // for every cut: between-class variance = n1 n2 (mean1 - mean2)^2; the threshold is the cut where it is largest
  let sum = 0;
  for (let i = 0; i < N; i++) sum += i * H[i];
  let w = 0, s = 0, best = -1, at = 0;
  for (let i = 0; i < N - 1; i++) {
    w += H[i];
    s += i * H[i];
    const u = d.length - w;
    if (!w || !u) continue;
    const m = s / w - (sum - s) / u, v = w * u * m * m;
    if (v > best) {
      best = v;
      at = i;
    }
  }
  return lo + (at + 1) / k;
}
async function g3Label(d, thr, minVox, gone, nx, ny, nz) {
  // runs along x joined with union-find; objects are numbered from the largest
  // voxels at or above the threshold that touch, also at edges and corners (26 neighbors), are one object
  let cap = 1 << 20, X0 = new Int32Array(cap), X1 = new Int32Array(cap), P = new Int32Array(cap), n = 0;
  const rows = new Int32Array(ny * nz + 1);
  const find = i => {
    while (P[i] !== i) {
      P[i] = P[P[i]];
      i = P[i];
    }
    return i;
  };
  for (let z = 0, r = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++, r++) {
      rows[r] = n;
      const o = r * nx;
      for (let x = 0; x < nx;) {
        if (!(d[o + x] >= thr) || gone && gone[o + x]) {
          x++;
          continue;
        }
        const a = x;
        while (x < nx && d[o + x] >= thr && !(gone && gone[o + x])) x++;
        if (n === cap) {
          if (cap >= 1 << 25) throw new Error('too many separate pieces; raise the threshold');
          cap *= 2;
          const g = v => {
            const w = new Int32Array(cap);
            w.set(v);
            return w;
          };
          X0 = g(X0);
          X1 = g(X1);
          P = g(P);
        }
        X0[n] = a;
        X1[n] = x - 1;
        P[n] = n;
        n++;
      }
      rows[r + 1] = n;
      // join each run along x with the runs it touches in the rows before it (union-find)
      for (const [dz, dy] of [[0, -1], [-1, -1], [-1, 0], [-1, 1]]) {
        if (z + dz < 0 || y + dy < 0 || y + dy >= ny) continue;
        const q = r + dz * ny + dy;
        let i = rows[r], j = rows[q];
        const ie = n, je = rows[q + 1];
        while (i < ie && j < je) {
          if (X1[j] < X0[i] - 1) j++;else if (X0[j] > X1[i] + 1) i++;
          else {
            const a = find(i), b = find(j);
            if (a !== b) { if (a < b) P[b] = a;
            else P[a] = b; }
            if (X1[j] < X1[i]) j++;
            else i++;
          }
        }
      }
    }
    if (z % 8 === 0) {
      v3Msg(`Finding objects… ${Math.round(100 * z / nz)} %`);
      await g3Tick();
    }
  }
  const size = new Float64Array(n);
  for (let i = 0; i < n; i++) size[find(i)] += X1[i] - X0[i] + 1;
  const roots = [];
  for (let i = 0; i < n; i++) if (P[i] === i && size[i] >= minVox) roots.push(i);
  roots.sort((a, b) => size[b] - size[a]);
  const total = roots.length;
  roots.length = Math.min(total, 65535);
  const id = new Map(roots.map((r, i) => [r, i + 1])),
    lab = new Uint16Array(nx * ny * nz),
    objs = roots.map((r, i) => ({ id: i + 1, n: 0, sx: 0, sy: 0, sz: 0, b: [nx, ny, nz, 0, 0, 0] }));
  for (let r = 0; r < ny * nz; r++) for (let i = rows[r]; i < rows[r + 1]; i++) {
    const k = id.get(find(i));
    if (!k) continue;
    const o = objs[k - 1], y = r % ny, z = (r - y) / ny, a = X0[i], e = X1[i], m = e - a + 1;
    lab.fill(k, r * nx + a, r * nx + e + 1);
    o.n += m;
    o.sx += m * (a + e) / 2;
    o.sy += m * y;
    o.sz += m * z;
    const b = o.b;
    b[0] = Math.min(b[0], a);
    b[1] = Math.min(b[1], y);
    b[2] = Math.min(b[2], z);
    b[3] = Math.max(b[3], e);
    b[4] = Math.max(b[4], y);
    b[5] = Math.max(b[5], z);
  }
  return { lab, objs, total };
}
/* ---------- touching objects ---------- */
// Watershed on the distance to the edge (Euclidean, in um). Voxels join from the deepest outwards; where two parts meet, they stay
// apart if the neck is narrower than the chosen share of the smaller part's depth, and are one object otherwise.
async function g3Depth(lab, nx, ny, nz, u) {
  // distance of every object voxel to the nearest voxel outside (Felzenszwalb & Huttenlocher 2012); the border of the stack is not an edge
  // exact Euclidean distance to the nearest voxel outside: D(x) = min over q of (x - q)^2 + D(q), along x, y and z in turn
  const n = nx * ny,
    N = n * nz,
    D = new Float32Array(N),
    INF = 1e20,
    L = Math.max(nx, ny, nz),
    f = new Float64Array(L),
    v = new Int32Array(L),
    e = new Float64Array(L + 1);
  for (let i = 0; i < N; i++) D[i] = lab[i] ? INF : 0;
  for (const [len, s, w, name] of [[nx, 1, u[0], 'x'], [ny, nx, u[1], 'y'], [nz, n, u[2], 'z']]) {
    const lines = N / len, w2 = w * w;
    for (let l = 0; l < lines; l++) {
      const o = s === 1 ? l * nx : s === nx ? (l / nx | 0) * n + l % nx : l;
      let any = false, k = -1;
      for (let i = 0; i < len; i++) {
        f[i] = D[o + i * s];
        if (f[i] > 0) any = true;
      }
      // the minimum is the lower envelope of parabolas, one per voxel; x = where two parabolas meet
      if (any) {
        for (let i = 0; i < len; i++) {
          if (f[i] >= INF) continue;
          let x = -Infinity;
          while (k >= 0) {
            const j = v[k];
            x = (f[i] - f[j] + w2 * (i * i - j * j)) / (2 * w2 * (i - j));
            if (x > e[k]) break;
            k--;
            x = -Infinity;
          }
          k++;
          v[k] = i;
          e[k] = x;
        }
        if (k >= 0) {
          e[k + 1] = Infinity;
          for (let i = 0, j = 0; i < len; i++) {
            while (e[j + 1] < i) j++;
            const a = i - v[j];
            D[o + i * s] = w2 * a * a + f[v[j]];
          }
        }
      }
      if (l % 40000 === 39999) {
        v3Msg(`Measuring depth (${name})… ${Math.round(100 * l / lines)} %`);
        await g3Tick();
      }
    }
  }
  for (let i = 0; i < N; i++) D[i] = D[i] >= INF ? L * Math.max(...u) : Math.sqrt(D[i]);
  return D;
}
async function g3Split(lab, nx, ny, nz, u, neck, minVox) {
  const n = nx * ny, N = n * nz, D = await g3Depth(lab, nx, ny, nz, u);
  let mx = 0, cnt = 0;
  for (let i = 0; i < N; i++) if (lab[i]) {
    cnt++;
    if (D[i] > mx) mx = D[i];
  }
  // voxels sorted from the deepest to the shallowest (counting sort)
  const Q = 65535 / (mx || 1), at = new Int32Array(65537), order = new Int32Array(cnt);
  for (let i = 0; i < N; i++) if (lab[i]) at[65536 - (D[i] * Q | 0)]++;
  for (let i = 1; i < 65537; i++) at[i] += at[i - 1];
  for (let i = N - 1; i >= 0; i--) if (lab[i]) order[--at[65536 - (D[i] * Q | 0)]] = i;
  const B = new Int32Array(N);
  let cap = 1 << 16, m = 1, P = new Int32Array(cap), top = new Float32Array(cap), size = new Float64Array(cap);
  const find = i => {
      while (P[i] !== i) {
        P[i] = P[P[i]];
        i = P[i];
      }
      return i;
    },
    near = new Int32Array(26);
  // flooding from the deepest voxels: a voxel without a labeled neighbor starts a part, others join their deepest neighbor
  for (let k = 0; k < cnt; k++) {
    const i = order[k], x = i % nx, y = (i / nx | 0) % ny, z = i / n | 0, d = D[i];
    let c = 0, best = 0, bd = -1;
    for (let dz = z ? -1 : 0; dz <= (z < nz - 1 ? 1 : 0); dz++) for (let dy = y ? -1 : 0; dy <= (y < ny - 1 ? 1 : 0); dy++) for (let dx = x ? -1 : 0; dx <= (x < nx - 1 ? 1 : 0); dx++) {
      const j = i + dz * n + dy * nx + dx, b = B[j];
      if (!b) continue;
      const r = find(b);
      if (D[j] > bd) {
        bd = D[j];
        best = r;
      }
      let q = 0;
      while (q < c && near[q] !== r) q++;
      if (q === c) near[c++] = r;
    }
    if (!best) {
      if (m === cap) {
        cap *= 2;
        const g = (a, T) => {
          const w = new T(cap);
          w.set(a);
          return w;
        };
        P = g(P, Int32Array);
        top = g(top, Float32Array);
        size = g(size, Float64Array);
      }
      P[m] = m;
      top[m] = d;
      size[m] = 1;
      B[i] = m++;
    } else {
      B[i] = best;
      size[best]++;
      // two parts meet here at depth d: they are one object if d >= neck x the depth of the shallower part, or if one is too small
      if (c > 1) for (let q = 0; q < c; q++) {
        let a = find(best), b = find(near[q]);
        if (a === b) continue;
        if (top[a] < top[b]) {
          const t = a;
          a = b;
          b = t;
        }
        if (d >= neck * top[b] || size[b] < minVox || size[a] < minVox) {
          P[b] = a;
          size[a] += size[b];
        }
      }
    }
    if (k % 2000000 === 1999999) {
      v3Msg(`Splitting touching objects… ${Math.round(100 * k / cnt)} %`);
      await g3Tick();
    }
  }
  const roots = [];
  for (let i = 1; i < m; i++) if (P[i] === i && size[i] >= minVox) roots.push(i);
  roots.sort((a, b) => size[b] - size[a]);
  const total = roots.length;
  roots.length = Math.min(total, 65535);
  const id = new Int32Array(m);
  roots.forEach((r, i) => { id[r] = i + 1; });
  for (let i = 1; i < m; i++) if (P[i] !== i) id[i] = id[find(i)];
  const objs = roots.map((r, i) => ({ id: i + 1, n: 0, sx: 0, sy: 0, sz: 0, b: [nx, ny, nz, 0, 0, 0] }));
  for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) {
    if (!lab[i]) continue;
    const k = lab[i] = id[B[i]];
    if (!k) continue;
    const o = objs[k - 1], b = o.b;
    o.n++;
    o.sx += x;
    o.sy += y;
    o.sz += z;
    if (x < b[0]) b[0] = x;
    if (y < b[1]) b[1] = y;
    if (z < b[2]) b[2] = z;
    if (x > b[3]) b[3] = x;
    if (y > b[4]) b[4] = y;
    if (z > b[5]) b[5] = z;
  }
  return { lab, objs, total };
}
const g3VoxUm = () => {
  const d = v3Voxel(S.h), b = g3Dims().b;
  return [d[0] * b, d[1] * b, d[2]];
};
async function g3Job(fn) { // one task at a time; the newest request wins
  if (G3.busy) { G3.next = fn; return; } G3.busy = true; g3UI();
  try { for (G3.next = fn; G3.next;) { const f = G3.next; G3.next = null; await f(); } g3Keep(); } catch (e) { if (e.message !== 'stopped') { console.error(e); toast('3D segmentation: ' + (e instanceof RangeError ? 'not enough memory' : e.message), 7000); } }
  finally { G3.busy = false; v3Msg(''); g3UI(); if (V3.on) draw(); }
}
async function g3Find(auto) {
  const { nx, ny, nz } = g3Dims(), h = S.h, d = await g3Read(G3.ch), u = g3VoxUm();
  G3.h = h;
  G3.t = S.t;
  if (store.get('g3Min', null) === null && (G3.min === null || G3.min === G3.minAuto)) G3.min = G3.minAuto = Math.max(20, +(60 * u[0] * u[1] * u[2]).toPrecision(1)); // until the user types one: about 60 voxels, so that single noisy voxels are not objects
  if (auto || !isFinite(G3.thr)) {
    const v = g3Otsu(d);
    G3.thr = d instanceof Uint16Array ? Math.ceil(v) : +v.toPrecision(5);
  }
  const least = Math.max(1, G3.min / (u[0] * u[1] * u[2]));
  let r = await g3Label(d, G3.thr, least, g3Hidden(), nx, ny, nz);
  if (S.h !== h) return;
  if (G3.split && r.objs.length) r = await g3Split(r.lab, nx, ny, nz, u, G3.split / 100, least);
  if (S.h !== h) return;
  G3.lab = r.lab;
  G3.objs = r.objs;
  G3.total = r.total;
  const old = [...G3.sel.values()];
  G3.sel = new Map();
  for (const s of old) if (r.lab[s]) G3.sel.set(r.lab[s], s);
  g3State();
}
function g3State() { // 0 cut away, 1 hidden object or background (transmitted light stays), 2 shown, 3+ shown in an object color
  G3.rev++; const gl = V3.gl; if (!gl) return; if (!g3Active()) { if (G3.tex) gl.deleteTexture(G3.tex); G3.tex = null; return; }
  const { nx, ny, nz } = g3Dims(), n = nx * ny, L = G3.lab, E = G3.gone, F = G3.af, only = G3.afshow, v = G3.view, of = new Uint8Array(65536), row = new Uint8Array(n);
  of[0] = L && (v === 'obj' || v === 'sel') ? 1 : 2; for (const o of G3.objs) { const s = G3.sel.has(o.id), c = 3 + (o.id - 1) % G3_PAL.length; of[o.id] = v === 'obj' ? c : v === 'sel' ? (s ? 2 : 1) : v === 'hide' ? (s ? 1 : 2) : s ? c : 2; }
  if (!G3.tex) { while (gl.getError()) ; G3.tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, G3.tex); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R8UI, nx, ny, nz); if (gl.getError()) { gl.deleteTexture(G3.tex); G3.tex = null; throw new Error('not enough graphics memory'); } for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE); }
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, G3.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  for (let z = 0, o = 0; z < nz; z++) { for (let i = 0; i < n; i++, o++) row[i] = E && E[o] ? 0 : F && !F[o] === only ? 1 : only ? 2 : L ? of[L[o]] : 2; gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, z, nx, ny, 1, gl.RED_INTEGER, gl.UNSIGNED_BYTE, row); }
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
}
/* ---------- autofluorescence ---------- */
// Pigment and cuticle such as scales glow in several channels at a nearly fixed ratio; a labeled cell has another ratio.
// Voxels with the ratio of the chosen material that are bright and form large pieces are hidden. Nothing is subtracted, so
// what stays has its original values.
function g3Hidden() {
  if (!G3.af) return G3.gone;
  if (!G3.gone) return G3.af;
  const o = G3.af.slice();
  for (let i = 0; i < o.length; i++) if (G3.gone[i]) o[i] = 1;
  return o;
}
function g3Med(d) {
  const s = new Float32Array(Math.min(200000, d.length)), k = d.length / s.length;
  for (let i = 0; i < s.length; i++) s[i] = d[Math.floor(i * k)];
  s.sort();
  return s;
}
async function g3AF(pick) {
  // pick: [sx, sy] on screen, the material to hide; otherwise its ratio is the commonest among bright voxels
  const h = S.h, { nx, ny, nz } = g3Dims(), n = nx * ny, N = n * nz, u = g3VoxUm();
  G3.h = h;
  G3.t = S.t;
  if (!G3.afv || G3.afv.a !== G3.afa || G3.afv.b !== G3.afb) {
    G3.afv = null;
    const A = await g3Read(G3.afa, true), B = await g3Read(G3.afb, true);
    if (S.h !== h) return;
    G3.afv = {
      a: G3.afa,
      b: G3.afb,
      A,
      B,
      ba: g3Med(A)[100000 * Math.min(1, A.length / 200000) | 0],
      bb: g3Med(B)[100000 * Math.min(1, B.length / 200000) | 0]
    };
  }
  // ratio of the two channels above background, as log2((A - bg) / (B - bg))
  const V = G3.afv,
    { A, B, ba, bb } = V,
    lr = i => Math.log2(Math.max(1e-6, A[i] - ba, V.eps || 0) / Math.max(1e-6, B[i] - bb, V.eps || 0));
  if (!V.top) {
    const s = new Float32Array(Math.min(2e6, N)), k = N / s.length;
    for (let i = 0; i < s.length; i++) {
      const q = Math.floor(i * k);
      s[i] = Math.min(A[q] - ba, B[q] - bb);
    }
    s.sort();
    V.top = Math.max(1e-6, s[Math.floor(s.length * .999)]);
    V.eps = V.top * 1e-3;
  }
  if (pick) {
    const g = g3Geom(),
      qx = (pick[0] - stage.clientWidth / 2) / V3.zoom - V3.px,
      qy = (pick[1] - stage.clientHeight / 2) / V3.zoom - V3.py,
      st = Math.min(...g.u) / 2;
    let bi = -1, bv = V.top * .02;
    for (let w = g.near + st / 2; w < g.rad; w += st) {
      const p = [0, 1, 2].map(c => Math.floor((g.R[c] * qx + g.R[3 + c] * qy + g.R[6 + c] * w + g.s[c] / 2) / g.u[c]));
      if (g.flip) p[1] = ny - 1 - p[1];
      if (p[0] < 0 || p[1] < 0 || p[0] >= nx || p[1] >= ny || p[2] < PC.z0 || p[2] > PC.z1) continue;
      const i = (p[2] * ny + p[1]) * nx + p[0], v = Math.min(A[i] - ba, B[i] - bb);
      if (!(G3.gone && G3.gone[i]) && v > bv) {
        bv = v;
        bi = i;
      }
    }
    if (bi < 0) {
      toast('Nothing there is bright in both channels.', 4000);
      if (!isFinite(G3.afr)) return;
    } else {
      const x = bi % nx, y = (bi / nx | 0) % ny, z = bi / n | 0, r = [];
      for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (x + a >= 0 && y + b >= 0 && z + c >= 0 && x + a < nx && y + b < ny && z + c < nz) r.push(lr(bi + (c * ny + b) * nx + a));
      r.sort((p, q) => p - q);
      G3.afr = r[r.length >> 1];
    }
  } else if (!isFinite(G3.afr)) {
    // no material was picked: the commonest ratio among bright voxels
    const H = new Float64Array(120);
    for (let i = 0; i < N; i++) if (Math.min(A[i] - ba, B[i] - bb) > V.top * .1) {
      const b = Math.floor((lr(i) + 6) * 10);
      if (b >= 0 && b < 120) H[b]++;
    }
    let at = 60, best = -1;
    for (let i = 2; i < 118; i++) {
      const v = H[i - 2] + 2 * H[i - 1] + 3 * H[i] + 2 * H[i + 1] + H[i + 2];
      if (v > best) {
        best = v;
        at = i;
      }
    }
    G3.afr = -6 + (at + .5) / 10;
  }
  const r0 = G3.afr,
    T = V.top * G3.aft / 100,
    q = new Uint8Array(N),
    k = Math.pow(2, r0),
    f1 = Math.pow(2, r0 - G3.afw),
    f2 = Math.pow(2, r0 + G3.afw),
    w1 = Math.pow(2, r0 - G3.afw - .4),
    w2 = Math.pow(2, r0 + G3.afw + .4);
  // keep voxels bright in both channels whose ratio lies within the tolerance of the chosen one
  for (let i = 0; i < N; i++) {
    const a = A[i] - ba, b = B[i] - bb;
    if (a > 0 && b > 0 && Math.min(a, b * k) >= T && a >= b * f1 && a <= b * f2) q[i] = 1;
  }
  const { lab } = await g3Label(q, 1, Math.max(1, 200 / (u[0] * u[1] * u[2])), null, nx, ny, nz);
  if (S.h !== h) return;
  for (let i = 0; i < N; i++) q[i] = lab[i] ? 1 : 0;
  // the blurred rim: up to 2 um further along each axis where the ratio still roughly fits
  const near = q.slice();
  [[1, nx, u[0]], [nx, ny, u[1]], [n, nz, u[2]]].forEach(([s, len, um], ax) => {
    const r = Math.round(2 / um);
    if (!r) return;
    const src = near.slice(), out = near;
    for (let l = 0; l < N / len; l++) {
      const o = ax === 0 ? l * nx : ax === 1 ? (l / nx | 0) * n + l % nx : l;
      let last = -1e9;
      for (let i = 0; i < len; i++) {
        if (src[o + i * s]) last = i;
        if (i - last <= r) out[o + i * s] = 1;
      }
      last = 1e9;
      for (let i = len - 1; i >= 0; i--) {
        if (src[o + i * s]) last = i;
        if (last - i <= r) out[o + i * s] = 1;
      }
    }
  });
  for (let i = 0; i < N; i++) if (near[i] && !q[i]) {
    const a = A[i] - ba, b = B[i] - bb;
    if (a > 0 && b > 0 && a >= b * w1 && a <= b * w2) q[i] = 1;
  }
  G3.af = q;
  let m = 0;
  for (let i = 0; i < N; i++) m += q[i];
  G3.afum = m * u[0] * u[1] * u[2];
  g3AFRange();
  await g3Again();
}
function g3AFRange() { // the display range of both channels, from what is still shown
  const { nx, ny, nz } = g3Dims(), n = nx * ny; for (const [ch, D] of [[G3.afa, G3.afv.A], [G3.afb, G3.afv.B]]) {
    const c = S.ch[ch], v = V3.vol?.ch[ch], M = new Float32Array(n); if (!G3.afold) G3.afold = {}; if (!G3.afold[ch]) G3.afold[ch] = { v: [c.min, c.max], auto: v?.auto };
    for (let z = 0, o = 0; z < nz; z++) for (let i = 0; i < n; i++, o++) if (!G3.af[o] && D[o] > M[i]) M[i] = D[o]; let [lo, hi] = percentiles(M, {}, 0.00175, 0.998); if (!(hi > lo)) hi = lo + 1; if (!c.isF) { lo = Math.round(lo); hi = Math.max(lo + 1, Math.round(hi)); } c.min = lo; c.max = hi; if (v) v.auto = [lo, hi];
  } syncSliders(); drawHist(); drawLuts();
}
async function g3AFOff() { G3.af = null; G3.afshow = false; for (const [ch, o] of Object.entries(G3.afold || {})) { const c = S.ch[ch]; [c.min, c.max] = o.v; const v = V3.vol?.ch[ch]; if (v && o.auto) v.auto = o.auto; } G3.afold = null; G3.afr = NaN; syncSliders(); drawHist(); drawLuts(); await g3Again(); }
/* ---------- picking and cutting ---------- */
function g3Geom(o) { const { nx, ny, nz } = g3Dims(), s = o ? o.box_um : v3Size(), R = o ? o.rotation : V3.R, cut = o ? o.front_cut : V3.cut, h = S.h, rad = (Math.abs(R[6]) * s[0] + Math.abs(R[7]) * s[1] + Math.abs(R[8]) * s[2]) / 2; return { nx, ny, nz, s, R, flip: h.flipY, near: -rad + cut * 2 * rad, rad, u: [s[0] / nx, s[1] / ny, s[2] / nz] }; }
function g3Pick(sx, sy) { // the object under the cursor: the nearest in Volume, the one with the brightest voxel in Maximum
  const g = g3Geom(), qx = (sx - stage.clientWidth / 2) / V3.zoom - V3.px, qy = (sy - stage.clientHeight / 2) / V3.zoom - V3.py, st = Math.min(...g.u) / 2, d = G3.raw && (G3.smooth ? G3.raw.s : G3.raw.d), E = G3.gone; let best = null, bv = -Infinity;
  for (let w = g.near + st / 2; w < g.rad; w += st) {
    const p = [0, 1, 2].map(c => Math.floor((g.R[c] * qx + g.R[3 + c] * qy + g.R[6 + c] * w + g.s[c] / 2) / g.u[c])); if (g.flip) p[1] = g.ny - 1 - p[1];
    if (p[0] < 0 || p[1] < 0 || p[0] >= g.nx || p[1] >= g.ny || p[2] < PC.z0 || p[2] > PC.z1) continue; const i = (p[2] * g.ny + p[1]) * g.nx + p[0], l = G3.lab[i]; if (!l || (E && E[i]) || (G3.view === 'sel' && !G3.sel.has(l)) || (G3.view === 'hide' && G3.sel.has(l))) continue;
    if (V3.mode === 'vol') return [l, i]; if (d[i] > bv) { bv = d[i]; best = [l, i]; }
  }
  return best;
}
async function g3Cut(poly, keep, o) { // remove (or keep only) what lies inside the outline, through the part of the depth that is shown
  if (!o) o = { outline: poly.map(p => p.map(Math.round)), keep_inside: keep, screen: [stage.clientWidth, stage.clientHeight], zoom: V3.zoom, pan_um: [V3.px, V3.py], rotation: V3.R.slice(), box_um: v3Size(), front_cut: V3.cut, sections: [PC.z0 + 1, PC.z1 + 1] }; poly = o.outline;
  const g = g3Geom(o), [W, H] = o.screen, [ox, oy] = o.pan_um, [z0, z1] = o.sections.map(v => v - 1), c = document.createElement('canvas'); c.width = W; c.height = H; const q = c.getContext('2d', { willReadFrequently: true }); q.fillStyle = '#fff'; q.beginPath(); poly.forEach((p, i) => i ? q.lineTo(...p) : q.moveTo(...p)); q.fill();
  const im = q.getImageData(0, 0, W, H).data, M = new Uint8Array(W * H); for (let i = 0; i < M.length; i++) M[i] = im[i * 4 + 3] > 127 ? 1 : 0;
  const { nx, ny, nz, R, u, s } = g, E = G3.gone || (G3.gone = new Uint8Array(nx * ny * nz)), runs = [], k = o.zoom, ax = R[0] * u[0] * k, ay = R[3] * u[0] * k, aw = R[6] * u[0];
  for (let z = z0; z <= z1; z++) {
    const pz = (z + .5) * u[2] - s[2] / 2;
    for (let y = 0; y < ny; y++) {
      const py = ((g.flip ? ny - 1 - y : y) + .5) * u[1] - s[1] / 2, p0 = .5 * u[0] - s[0] / 2, at = (z * ny + y) * nx; let X = (R[0] * p0 + R[1] * py + R[2] * pz + ox) * k + W / 2, Y = (R[3] * p0 + R[4] * py + R[5] * pz + oy) * k + H / 2, D = R[6] * p0 + R[7] * py + R[8] * pz, from = -1;
      for (let x = 0; x < nx; x++, X += ax, Y += ay, D += aw) { const xi = Math.floor(X), yi = Math.floor(Y), hit = !E[at + x] && D >= g.near && ((xi >= 0 && yi >= 0 && xi < W && yi < H && M[yi * W + xi] === 1) !== keep); if (hit) { E[at + x] = 1; if (from < 0) from = x; } else if (from >= 0) { runs.push(at + from, at + x); from = -1; } }
      if (from >= 0) runs.push(at + from, at + nx);
    }
    if (z % 8 === 0) { v3Msg('Cutting…'); await g3Tick(); if (S.h !== V3.for) return; }
  }
  if (runs.length) { G3.cuts.push(o); G3.undo.push(Int32Array.from(runs)); if (G3.undo.length > 20) G3.undo.shift(); } await g3Again();
}
async function g3Again() { if (G3.gone && !G3.gone.includes(1)) { G3.gone = null; G3.cuts = []; } if (G3.lab) await g3Find(false); else { G3.h = S.h; G3.t = S.t; g3State(); } }
/* ---------- record beside the image ---------- */
// <image>.3d.json holds the settings and steps, not the voxels: opening the image repeats them and gives the same objects.
function g3Load() { // once per image; a record that cannot be used is never overwritten
  const h = S.h; if (G3.recFor === h) return; Object.assign(G3, { recFor: h, rec: {}, recBad: false, recPath: NATIVE && S.openNode?.src.path ? S.openNode.src.path + znPosTag() + '.3d.json' : null }); const txt = G3.recPath && dvn.readText(G3.recPath); if (txt == null) return;
  try { const j = JSON.parse(txt); if (j.format !== 1 || j.width !== h.nx || j.height !== h.ny || j.sections !== h.nz || !j.time_points) throw new Error('it belongs to another image or a newer version'); G3.rec = j.time_points; } catch (e) { console.warn(e); G3.recBad = true; toast('The saved 3D segmentation of this image could not be read, so it is left untouched and new changes will not be saved: ' + dvn.basename(G3.recPath), 9000); }
}
function g3Keep() {
  const h = S.h; if (!h || G3.h !== h || G3.t !== S.t || G3.recFor !== h || G3.recBad || !G3.recPath || G3.triedT !== S.t || G3.tried !== h) return;
  const { nx, ny, b } = g3Dims(), o = {}, key = String(S.t + 1);
  if (G3.cuts.length) o.cuts = G3.cuts; if (G3.af) o.autofluorescence = { channel_a: G3.afa, channel_b: G3.afb, log2_ratio: G3.afr, reach_percent: G3.aft, range_log2: G3.afw, shown_alone: G3.afshow };
  if (G3.lab) o.objects = { channel: G3.ch, threshold: G3.thr, smooth: G3.smooth, minimum_volume_um3: G3.min, split_neck_percent: G3.split, found: G3.total, show: G3.view, selected_voxels: [...G3.sel.values()].map(i => [i % nx, (i / nx | 0) % ny, i / (nx * ny) | 0]) };
  const had = Object.keys(G3.rec).length > 0; if (Object.keys(o).length) G3.rec[key] = o; else delete G3.rec[key];
  if (!Object.keys(G3.rec).length) { if (had) dvn.remove(G3.recPath); return; }
  dvn.writeText(G3.recPath, JSON.stringify({ app: 'ZN_Viewer', version: ZN_VERSION, format: 1, content: '3D segmentation: settings and steps. ZN Viewer repeats them when the image is opened. Channels count from 0, voxels from 0 on the averaged grid.', image: S.openNode.name, position: h.np > 1 ? h.pos + 1 : undefined, width: h.nx, height: h.ny, sections: h.nz, pixels_averaged: b, voxel_um: g3VoxUm(), saved_by: dvn.user, saved: new Date().toISOString(), time_points: G3.rec }));
}
function g3Restore() { // after the first picture of an image or time point
  const h = S.h, t = S.t; if (!V3.on || (G3.tried === h && G3.triedT === t) || XP.busy) return; g3Load(); G3.tried = h; G3.triedT = t; const o = G3.rec[String(t + 1)]; if (!o || G3.h) return;
  g3Job(async () => {
    const num = (v, d) => typeof v === 'number' && isFinite(v) ? v : d, ch = c => Number.isInteger(c) && c >= 0 && c < S.ch.length, a = o.autofluorescence, q = o.objects;
    try {
      for (const c of Array.isArray(o.cuts) ? o.cuts : []) { await g3Cut(c.outline, c.keep_inside === true, c); if (S.h !== h || S.t !== t || !V3.on) throw new Error('stopped'); }
      if (a && ch(a.channel_a) && ch(a.channel_b)) { Object.assign(G3, { afa: a.channel_a, afb: a.channel_b, afr: num(a.log2_ratio, NaN), aft: num(a.reach_percent, 10), afw: num(a.range_log2, .6), afshow: a.shown_alone === true }); await g3AF(); }
      if (q && ch(q.channel)) {
        Object.assign(G3, { open: true, ch: q.channel, thr: num(q.threshold, NaN), smooth: q.smooth !== false, min: num(q.minimum_volume_um3, 20), split: clamp(num(q.split_neck_percent, 0), 0, 95), view: ['all', 'obj', 'sel', 'hide'].includes(q.show) ? q.show : 'obj' });
        const { nx, ny } = g3Dims(); G3.sel = new Map((q.selected_voxels || []).map((p, i) => [-1 - i, (p[2] * ny + p[1]) * nx + p[0]])); await g3Find(false);
      }
    } catch (e) { if (S.h === h) { if (e.message === 'stopped') g3Reset(); else G3.recBad = true; } /* half-restored work is never saved over the record */ throw e; }
  });
}
/* ---------- saving ---------- */
function g3Text() { const u = g3VoxUm(), b = g3Dims().b, c = S.ch[G3.ch]; return [...(G3.lab ? [`Objects: channel ${chanDesc(c, c.i)}, threshold ${G3.thr} (voxels at or above it)${G3.smooth ? ', after 1-2-1 smoothing in x, y and z' : ''}; touching voxels joined (26 neighbors); ${G3.split ? `touching objects split by a watershed on the distance to the edge where the neck is narrower than ${G3.split} % of the smaller part; ` : ''}at least ${G3.min} µm³; ${G3.objs.length} found` + (G3.af ? ' (outside the hidden autofluorescence)' : ''), `Objects found on voxels of ${u.map(x => +x.toFixed(4)).join(' x ')} µm` + (b > 1 ? ` (${b} x ${b} pixels averaged)` : '')] : []), ...(G3.af ? [`Autofluorescence ${G3.afshow ? 'shown alone' : 'hidden'}: voxels whose ratio ${S.ch[G3.afa].label} / ${S.ch[G3.afb].label} is ${+Math.pow(2, G3.afr).toPrecision(3)} within a factor of ${+Math.pow(2, G3.afw).toPrecision(3)}, brighter than ${+(G3.afv.top * G3.aft / 100).toPrecision(3)} counts above background (${G3.aft} % of the bright level), in pieces of at least 200 µm³, plus the rim within 2 µm; ${Math.round(G3.afum)} µm³ in all. Nothing was subtracted from the other voxels`] : []), ...(G3.gone ? ['Some parts were cut away by hand with the lasso'] : [])]; }
const g3ViewText = () => ({ all: G3.sel.size ? 'everything, selected objects in color' : 'everything', obj: 'objects only, one color each', sel: 'selected objects only', hide: 'selected objects hidden' })[G3.view];
async function g3Save(kind) {
  // 'csv': table of objects; 'tif': label stack
  if (!G3.lab || !G3.objs.length || G3.busy || V3.saving || PC.busy) return;
  const h = S.h,
    base = S.openNode.name.replace(/\.[^.]+$/, '') + (h.nt > 1 ? '_t' + (S.t + 1) : '') + (kind === 'csv' ? '_3D_objects.csv' : '_3D_labels.tif'),
    dir = NATIVE && S.openNode.src.path ? dvn.dirname(S.openNode.src.path) : '';
  let p = kind === 'csv' ? await pvTablePath('Save table of 3D objects', dvn.join(dir, base)) : await dvn.saveDialog({ title: 'Save label stack', defaultPath: dvn.join(dir, base), filters: [{ name: 'TIFF stack', extensions: ['tif'] }] });
  if (!p || S.h !== h || !G3.lab) return;
  if (kind === 'tif' && !p.toLowerCase().endsWith('.tif')) p += '.tif';
  V3.saving = true;
  PC.busy = true;
  PC.saving = dvn.basename(p);
  pcUI();
  v3UI();
  let fd = null;
  const tmp = p + '.partial';
  try {
    const { nx, ny, nz, b } = g3Dims(), u = g3VoxUm(), n = nx * ny;
    const { inside: record } = await pvRecord(p, [`ZN Viewer ${ZN_VERSION}: ${kind === 'csv' ? 'table of 3D objects' : '3D label stack, 16-bit, values are object numbers'}`, 'Source image: ' + (S.openNode.path || S.openNode.name), ...(h.nt > 1 ? ['Time point: ' + (G3.t + 1)] : []), ...(h.dx > 0 ? [] : ['Pixel size not recorded: 1 pixel is taken as 1 µm']), ...(h.dz > 0 ? [] : ['Z step not recorded: taken as the pixel size']), ...g3Text(), 'Volume = number of voxels x voxel volume. It depends on the threshold and on the resolution along Z.', 'Intensities: original pixel values inside each object, no background subtraction.', 'The original image file was not changed.'].join('\r\n') + '\r\n', { data: { view: pvView(), objects: g3Text() } });
    if (kind === 'tif') {
      const hdr = tiffHeader({ record,
        w: nx,
        h: ny,
        bytes: 2,
        sf: 1,
        rgb: false,
        nc: 1,
        nz,
        nt: 1,
        ij: true,
        dx: h.dx > 0 ? u[0] : 0,
        dy: h.dx > 0 ? u[1] : 0,
        dz: h.dz,
        info: ['values=object numbers (0 = none)', ...g3Text()]
      });
      fd = await dvn.tOpen(tmp);
      await dvn.tWrite(fd, hdr);
      let size = hdr.length;
      const out = new Uint16Array(n);
      for (let z = 0; z < nz; z++) {
        for (let y = 0; y < ny; y++) {
          const s = (z * ny + (h.flipY ? ny - 1 - y : y)) * nx;
          out.set(G3.lab.subarray(s, s + nx), y * nx);
        }
        await dvn.tWrite(fd, new Uint8Array(out.buffer.slice(0)));
        size += n * 2;
      }
      await dvn.tDone(fd, tmp, p, size);
      fd = null;
    } else {
      const chs = S.ch.filter(c => !v3Trans(c)),
        N = G3.objs.length + 1,
        sum = chs.map(() => new Float64Array(N)),
        top = chs.map(() => new Float64Array(N).fill(-Infinity)),
        cnt = new Float64Array(N);
      for (let z = 0; z < nz; z++) {
        // intensities come from the original pixels
        const arrs = await readSections(h, chs.map(c => h.sec(c.i, z, G3.t)));
        for (let y = 0; y < ny * b; y++) {
          const lr = (z * ny + (y / b | 0)) * nx;
          for (let x = 0; x < nx * b; x++) {
            const l = G3.lab[lr + (x / b | 0)];
            if (!l) continue;
            cnt[l]++;
            for (let k = 0; k < chs.length; k++) {
              const v = arrs[k][y * h.nx + x];
              sum[k][l] += v;
              if (v > top[k][l]) top[k][l] = v;
            }
          }
        }
        if (z % 4 === 0) v3Msg(`Measuring objects… ${Math.round(100 * z / nz)} %`);
      }
      const q = s => '"' + String(s).replaceAll('"', '""') + '"',
        f = v => String(+v.toPrecision(7)),
        L = [['object', 'selected', 'volume_um3', 'voxels', 'center_x_um', 'center_y_um', 'center_section', 'size_x_um', 'size_y_um', 'size_z_um', ...chs.flatMap(c => [q('mean_' + c.label), q('max_' + c.label)])].join(',')];
      for (const o of G3.objs) {
        // volume = voxels x voxel volume; center = mean position of the voxels
        const cy = o.sy / o.n;
        L.push([o.id, G3.sel.has(o.id) ? 1 : 0, f(o.n * u[0] * u[1] * u[2]), o.n, f((o.sx / o.n + .5) * u[0]), f((h.flipY ? ny - cy - .5 : cy + .5) * u[1]), f(o.sz / o.n + 1), f((o.b[3] - o.b[0] + 1) * u[0]), f((o.b[4] - o.b[1] + 1) * u[1]), f((o.b[5] - o.b[2] + 1) * u[2]), ...chs.flatMap((c, k) => [f(sum[k][o.id] / cnt[o.id]), f(top[k][o.id])])].join(','));
      }
      await dvn.writeText(p, '\uFEFF' + L.join('\r\n') + '\r\n');
    }
    toastOk('Saved ' + dvn.basename(p), 4000);
  } catch (e) {
    console.error(e);
    if (fd) await dvn.tAbort(fd, tmp).catch(() => {});
    toast('Could not save: ' + e.message, 9000);
  } finally {
    V3.saving = false;
    PC.busy = false;
    PC.saving = '';
    v3Msg('');
    pcUI();
    v3UI();
    if (S.h) draw();
  }
}
/* ---------- controls ---------- */
function g3UI() {
  const box = $('#g3Bar'); if (!box || !S.h || !V3.on) return; const fl = S.ch.filter(c => !v3Trans(c));
  $('#g3AFp').classList.toggle('on', G3.tool === 'af'); const two = fl.length > 1; $('#g3AFrow').classList.toggle('busy', G3.busy); $('#g3AFno').hidden = two; $('#g3AFgo').disabled = $('#g3AFp').disabled = !two; $('#g3AFch').hidden = true; if (fl.length > 1) { if (!fl.some(c => c.i === G3.afa)) G3.afa = fl[0].i; if (!fl.some(c => c.i === G3.afb) || G3.afb === G3.afa) G3.afb = fl.find(c => c.i !== G3.afa).i; for (const [id, v] of [['#g3AFa', G3.afa], ['#g3AFb', G3.afb]]) { $(id).replaceChildren(...fl.map(c => new Option(c.label, c.i))); $(id).value = v; } $('#g3AFch').hidden = fl.length < 3; } $('#g3AFon').hidden = !G3.af; $('#g3AFgo').hidden = !!G3.af; $('#g3AFt').value = -Math.log10(G3.aft); $('#g3AFw').value = G3.afw; $('#g3AFs').checked = G3.afshow;
  $('#v3Layer').classList.toggle('lasso', !!G3.tool); box.hidden = !G3.open; $('#v3Seg').classList.toggle('on', G3.open); if (!G3.open) return;
  const list = fl.length ? fl : S.ch; if (!list.some(c => c.i === G3.ch)) G3.ch = (list.find(c => c.on && !V3.skip[c.i]) || list[0]).i;
  $('#g3Ch').replaceChildren(...list.map(c => new Option(c.label, c.i))); $('#g3Ch').value = G3.ch; const has = !!G3.lab; box.classList.toggle('busy', G3.busy); $('#g3Obj').hidden = !has; $('#g3Find').hidden = has; $('#g3Thr').max = G3.max; $('#g3Thr').step = G3.max > 100 ? 1 : 'any'; $('#g3Thr').value = G3.thr; if (document.activeElement !== $('#g3ThrN')) $('#g3ThrN').value = isFinite(G3.thr) ? G3.thr : ''; if (document.activeElement !== $('#g3Min')) $('#g3Min').value = G3.min; $('#g3Smooth').checked = G3.smooth; $('#g3Sp').checked = G3.split > 0; $('#g3Neck').hidden = !G3.split; if (G3.split) $('#g3Neck').value = G3.split; $('#g3View').value = G3.view;
  $('#g3N').textContent = has ? `${G3.total} object${G3.total === 1 ? '' : 's'}${G3.sel.size ? `, ${G3.sel.size} selected` : ' · click one to select'}` : ''; $('#g3None').hidden = !G3.sel.size;
  $('#g3Cut').classList.toggle('on', G3.tool === 'cut'); $('#g3Keep').classList.toggle('on', G3.tool === 'keep'); 
  $('#g3Undo').disabled = !G3.undo.length; $('#g3All').disabled = !G3.gone; $('#v3Layer').classList.toggle('lasso', !!G3.tool);
}
(function () {
  const seg = znNew('button', '', 'Segment'); seg.id = 'v3Seg'; seg.title = 'Find objects in 3D, or cut away what is in the way'; $('#v3Save').before(seg); const box = znNew('div'); box.id = 'g3Bar'; box.hidden = true;
  box.innerHTML = `<span id="g3AFrow"><label title="Hide material that glows in both channels at a fixed ratio, such as scales. Labeled cells have another ratio and stay."><span class="k">Autofluorescence</span></label><span id="g3AFch"><select id="g3AFa"></select> / <select id="g3AFb"></select></span><button id="g3AFgo" title="Find the scales by their color ratio and hide them">Hide</button><button id="g3AFp" title="Click a scale (or other autofluorescent part) in the picture to take its color ratio">Pick by click</button><span id="g3AFon"><label title="Further right hides dimmer material too"><span class="k">Reach</span><input type="range" id="g3AFt" min="-1.7" max="0" step="0.02"></label><label title="How far the color ratio may differ. Further right hides more."><span class="k">Color range</span><input type="range" id="g3AFw" min="0.2" max="1.6" step="0.05"></label><label title="Check what is being hidden"><input type="checkbox" id="g3AFs"> Show hidden part only</label><button id="g3AFx">Bring back</button></span><span id="g3AFno" class="kbd">Needs two fluorescence channels.</span></span>
    <label title="Remove or keep a part by drawing around it in the current view"><span class="k">Lasso</span><button id="g3Cut" title="Draw around a part to remove it">Cut out</button><button id="g3Keep" title="Draw around a part to remove everything else">Keep only</button></label><button id="g3Undo">Undo</button><button id="g3All" title="Bring back everything that was cut away">Restore</button><span class="g3sep"></span>
    <label><span class="k">Objects in</span><select id="g3Ch"></select></label><button id="g3Find" title="Separate the stack into objects brighter than a threshold">Find objects</button>
    <span id="g3Obj"><label title="Voxels at or above this value belong to an object"><span class="k">Threshold</span><input type="range" id="g3Thr" min="0" max="1"><input type="text" id="g3ThrN" size="5"></label><button id="g3Auto" title="Otsu's method">Auto</button><label title="Ignore smaller objects"><span class="k">Min µm³</span><input type="text" id="g3Min" size="4"></label><label title="Average each voxel lightly with its neighbors first; fewer specks"><input type="checkbox" id="g3Smooth"> Smooth</label><label title="Cut objects apart where they are joined by a narrow neck. Works for rounded parts; long or branched ones may break into pieces."><input type="checkbox" id="g3Sp"> Split touching</label><input type="range" id="g3Neck" min="20" max="95" step="1" title="How narrow the neck must be. Further right splits more." aria-label="How much to split">
    <label><span class="k">Show</span><select id="g3View"><option value="all">Everything</option><option value="obj">Objects in color</option><option value="sel">Selected only</option><option value="hide">Hide selected</option></select></label><span id="g3N"></span><button id="g3None">Clear selection</button><button id="g3Off" title="Remove the objects; nothing else changes">Remove</button></span>`;
  $('#v3Bar').prepend(box); $('#v3Bg').parentElement.after($('#g3AFrow')); seg.onclick = () => { G3.open = !G3.open; if (!G3.open) G3.tool = ''; const fit = V3.vol && V3.fit === [V3.zoom, V3.px, V3.py].join(); g3UI(); if (fit) v3Fit(); draw(); };
  const find = a => g3Job(() => g3Find(a)), tool = t => () => { G3.tool = G3.tool === t ? '' : t; g3UI(); }; $('#g3Cut').onclick = tool('cut'); $('#g3Keep').onclick = tool('keep');
  $('#g3Find').onclick = () => { G3.view = 'obj'; find(true); }; /* colored, so that the effect of the threshold is seen */ $('#g3Auto').onclick = () => find(true); $('#g3Ch').onchange = e => { G3.ch = +e.target.value; G3.raw = null; if (G3.lab) { G3.sel = new Map(); find(true); } };
  $('#g3AFgo').onclick = () => g3Job(() => g3AF()); $('#g3AFp').onclick = tool('af'); $('#g3AFx').onclick = () => g3Job(g3AFOff); $('#g3AFs').onchange = e => { G3.afshow = e.target.checked; g3Job(async () => g3State()); };
  let aw = 0; const afLater = () => { clearTimeout(aw); aw = setTimeout(() => g3Job(() => g3AF()), 250); }; $('#g3AFt').oninput = e => { G3.aft = +Math.pow(10, -e.target.value).toPrecision(3); afLater(); }; $('#g3AFw').oninput = e => { G3.afw = +e.target.value; afLater(); };
  for (const [id, k] of [['#g3AFa', 'afa'], ['#g3AFb', 'afb']]) $(id).onchange = e => { const v = +e.target.value, o = k === 'afa' ? 'afb' : 'afa'; if (G3[o] === v) G3[o] = G3[k]; G3[k] = v; G3.afr = NaN; if (G3.af) g3Job(async () => { const s = G3.afa, t = G3.afb; await g3AFOff(); G3.afa = s; G3.afb = t; await g3AF(); }); else g3UI(); };
  let wait = 0; $('#g3Thr').oninput = e => { G3.thr = +(+e.target.value).toPrecision(5); $('#g3ThrN').value = G3.thr; clearTimeout(wait); wait = setTimeout(() => find(false), 250); };
  const num = (id, set) => { $(id).addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }); $(id).onchange = e => { const v = parseFloat(e.target.value); if (isFinite(v) && v >= 0) { set(v); find(false); } else g3UI(); }; }; num('#g3ThrN', v => { G3.thr = v; }); num('#g3Min', v => { G3.min = v; store.set('g3Min', v); });
  $('#g3Smooth').onchange = e => { G3.smooth = e.target.checked; store.set('g3Smooth', G3.smooth); find(false); }; $('#g3Sp').onchange = e => { G3.split = e.target.checked ? store.get('g3Neck', 70) : 0; store.set('g3Split', G3.split); find(false); }; $('#g3Neck').oninput = e => { G3.split = +e.target.value; store.set('g3Neck', G3.split); store.set('g3Split', G3.split); clearTimeout(wait); wait = setTimeout(() => find(false), 250); }; const show = () => g3Job(async () => g3State());
  $('#g3View').onchange = e => { G3.view = e.target.value; if ((G3.view === 'sel' || G3.view === 'hide') && !G3.sel.size) toast('Click objects to select them first.', 4000); show(); }; $('#g3None').onclick = () => { G3.sel.clear(); show(); }; $('#g3Off').onclick = () => g3Job(async () => { G3.lab = null; G3.objs = []; G3.sel.clear(); G3.view = 'all'; g3State(); });
  $('#g3Undo').onclick = () => g3Job(async () => { const r = G3.undo.pop(); if (!r || !G3.gone) return; G3.cuts.pop(); for (let i = 0; i < r.length; i += 2) G3.gone.fill(0, r[i], r[i + 1]); await g3Again(); }); $('#g3All').onclick = () => g3Job(async () => { G3.gone = null; G3.undo = []; G3.cuts = []; await g3Again(); });
})();
