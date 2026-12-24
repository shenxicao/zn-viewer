// The 3D view of ZN Viewer 2.8.3: functions copied without changes by tools/build_view3d.py. The lines before the first
// file name stand in for the rest of the program.
window.view3d = (() => {
const none = () => {}, $ = () => ({}), store = { get: (k, d) => d }, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const toast = none, v3Msg = none, syncSliders = none, drawHist = none, drawLuts = none, v3UI = none, g3Find = none, v3Dark = none, v3Specks = none, v3Close = () => { V3.on = false; };
const NX = 128, NY = 128, NZ = 88, PC = { z0: 0, z1: NZ - 1 }; let stack = null;
const S = { t: 0, h: { nx: NX, ny: NY, nz: NZ, dx: 1, dy: 1, dz: 1, px: { name: 'uint8', arr: Uint8Array }, sec: (c, z) => c * NZ + z },
  ch: ['Green', 'Magenta'].map((color, i) => ({ i, on: true, label: 'Channel ' + (i + 1), color, w: 500, min: 0, max: 255, dmin: 0, dmax: 255 })) };
const readSections = async (h, list) => list.map(k => stack.subarray(k * NX * NY, (k + 1) * NX * NY));
// src/state.js
const COLORS = {
  Blue: [0, 0, 1], Green: [0, 1, 0], Red: [1, 0, 0], Magenta: [1, 0, 1], Cyan: [0, 1, 1],
  Yellow: [1, 1, 0], Orange: [1, .55, 0], Gray: [1, 1, 1],
};
// src/display.js
function percentiles(a, px, pLo, pHi) {
  const n = a.length;
  if (px.lut) {
    const cnt = countsOf(a, px), o = px.off;
    const tLo = n * pLo, tHi = n * pHi;
    let acc = 0, lo = null, hi = null;
    for (let v = 0; v < cnt.length; v++) {
      acc += cnt[v];
      if (lo === null && acc > tLo) lo = v - o;
      if (acc >= tHi) {
        hi = v - o;
        break;
      }
    }
    if (hi === null) hi = cnt.length - 1 - o;
    return [lo, hi];
  }
  const step = Math.max(1, Math.floor(n / 250000));
  let s = new Float32Array(Math.ceil(n / step));
  let m = 0;
  for (let i = 0; i < n; i += step) if (Number.isFinite(a[i])) s[m++] = a[i];
  if (!m) return [0, 1];
  s = s.subarray(0, m); // blank (NaN) pixels do not count
  s.sort();
  return [s[Math.floor((s.length - 1) * pLo)], s[Math.floor((s.length - 1) * pHi)]];
}
// src/zn_3d.js
const V3 = {
  on: false, mode: store.get('v3Mode', 'max') === 'vol' ? 'vol' : 'max', dens: clamp(+store.get('v3Dens', 50) || 50, 0, 100), shade: store.get('v3Shade', false) === true,
  box: store.get('v3Box', true) !== false, specks: store.get('v3Specks', true) !== false, full: false, tdStyle: ['nat', 'inv', 'raw'].includes(store.get('v3TDStyle')) ? store.get('v3TDStyle') : 'nat', tds: { nat: 95, inv: 40, raw: 40, ...store.get('v3TDs', {}) }, bgs: { none: 0, nat: 80, inv: 0, raw: 0, ...store.get('v3Bgs', {}) }, cut: 0, R: null, zoom: 0, px: 0, py: 0, vol: null, skip: {}, win: null, front: null, key: '', job: 0, busy: false, loading: 0, drag: false, saving: false,
};
const v3I = () => [1, 0, 0, 0, 1, 0, 0, 0, 1]; // rows; volume -> view. Both have x right, y down and z away from the viewer: section 1 is in front
const v3Mul = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]); return o; };
const v3Ry = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; };
const v3Rx = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
const v3Trans = c => c.w < 0 || /^(td|tl|bf|dic|ph\d?|pol|trans\w*|bright\w*)\b/i.test(String(c.label)); // transmitted light: not meaningful in a fluorescence volume, off until asked for
const v3BgKey = () => v3Shown().some(c => v3Trans(c) && V3.vol?.ch[c.i]) ? V3.tdStyle : 'none', v3Bg = () => V3.bgs[v3BgKey()] / 100;
const v3Shown = () => S.ch.filter(c => c.on && !V3.skip[c.i]).slice(0, 4);
function v3Voxel(h) {
  const dx = h.dx > 0 ? h.dx : 1, dy = h.dy > 0 ? h.dy : dx;
  return [dx, dy, h.dz > 0 ? h.dz : dx];
}
function v3Size() { const v = V3.vol, d = v3Voxel(v.h); return [v.nx * v.bin * d[0], v.ny * v.bin * d[1], v.nz * d[2]]; } // µm
function v3GL() {
  if (V3.gl) return V3.gl;
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('this computer has no WebGL 2 graphics');
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); V3.gl = null; V3.vol = null; V3.prog = {}; G3.tex = null; g3Reset(); if (V3.on) { v3Close(); toast('The graphics card ran out of time or memory, so the 3D view was closed. Try Standard detail.', 8000); } });
  V3.prog = {}; gl.bindVertexArray(gl.createVertexArray()); return V3.gl = gl;
}
function v3Prog(n) {
  if (V3.prog[n]) return V3.prog[n];
  const gl = V3.gl, each = f => Array.from({ length: n }, (_, i) => f(i)).join('');
  const fs = `#version 300 es
precision highp float; precision highp sampler3D;
${each(i => `uniform sampler3D v${i}; uniform sampler2D k${i}; uniform vec2 w${i}; uniform vec3 c${i}; uniform bool g${i};\n`)}uniform highp usampler3D st; uniform bool hasSt; uniform float ghost, bg; uniform bool nat; uniform vec3 pal[10];
uniform mat3 inv; uniform vec3 size, vox; uniform vec2 res, pan, zr, zc; uniform float px, step_, cut, dens; uniform bool vol, shade, flip; uniform int axis;
out vec4 o;
vec3 tc(vec3 p) { vec3 t = p / size + .5; t.z = clamp(t.z, zc.x, zc.y); if (flip) t.y = 1. - t.y; return t; }
float sumv(vec3 p) { vec3 t = tc(p); return 0.${each(i => ` + (g${i} ? 0. : 1.) * clamp((texture(v${i}, t).r - w${i}.x) * w${i}.y, 0., 1.)`)}; }
// Looking straight along x, y or z (axis 1 to 3), Maximum takes the largest stored value of each voxel column first and then blends the four nearest
// columns. Blending first would lower the maxima between voxel centers and lay a regular grid over noisy images.
vec3 corner(vec3 t, int c, out float wt) {
  vec3 S = floor(size / vox + .5), T = t * S - .5, B = floor(T), f = T - B; int a = axis % 3, b = (axis + 1) % 3, l = axis - 1; vec2 e = vec2(c & 1, c >> 1);
  wt = (e.x > .5 ? f[a] : 1. - f[a]) * (e.y > .5 ? f[b] : 1. - f[b]); B[a] += e.x; B[b] += e.y; B[l] = floor(t[l] * S[l]);
  t = (clamp(B, vec3(0.), S - 1.) + .5) / S; t.z = clamp(t.z, zc.x, zc.y); return t;
}
void main() {
  vec2 q = (vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) - res * .5) * px - pan;
  float D = length(size); vec3 rd = inv * vec3(0., 0., 1.), ro = inv * vec3(q, -D);
  vec3 lo = -size * .5, hi = size * .5; lo.z = (zr.x - .5) * size.z; hi.z = (zr.y - .5) * size.z;
  vec3 s = mix(rd, vec3(1e-9), lessThan(abs(rd), vec3(1e-9))), a = (lo - ro) / s, b = (hi - ro) / s, mn = min(a, b), mx = max(a, b);
  float t0 = max(max(mn.x, mn.y), mn.z), t1 = min(min(mx.x, mx.y), mx.z), rad = dot(abs(rd), size * .5);
  t0 = max(t0, D - rad + cut * 2. * rad); o = vec4(vec3(bg), 1.); if (t1 <= t0) return;
  int n = min(int(ceil((t1 - t0) / step_ - 1e-3)), 6000); vec3 acc = vec3(0.); float A = 0.;
  ${each(i => `float m${i} = -1e9; `)}float bn = -1e9, wt = 1., wb = 0.; uint tag = 2u;
  int nc = !vol && axis > 0 ? 4 : 1; ${each(i => `float M${i} = 0.; `)}float BN = 0.; uint TG = 2u;
  for (int c4 = 0; c4 < nc; c4++) {
  ${each(i => `m${i} = -1e9; `)}bn = -1e9; tag = 2u;
  for (int k = 0; k < n; k++) {
    vec3 p = ro + rd * (t0 + (float(k) + .5) * step_), t = tc(p); if (nc > 1) t = corner(t, c4, wt);
    uint s0 = hasSt ? texture(st, t).r : 2u; if (s0 == 0u) continue;
    ${each(i => `float x${i} = texture(v${i}, t).r; if (g${i}) m${i} = max(m${i}, x${i} * texture(k${i}, t.xy).r); `)}if (s0 == 1u) continue;
    if (!vol) { ${each(i => `if (!g${i}) { m${i} = max(m${i}, x${i}); float v = (x${i} - w${i}.x) * w${i}.y; if (v > bn) { bn = v; tag = s0; } } `)}continue; }
    vec3 c = vec3(0.); float m = 0.;
    ${each(i => `if (!g${i}) { float v = clamp((x${i} - w${i}.x) * w${i}.y, 0., 1.); c += v * c${i}; m = max(m, v); }`)}
    if (m <= 0.) continue; if (s0 > 2u) c = pal[s0 - 3u] * m; c /= sqrt(m);
    float al = 1. - exp(-dens * m * step_);
    if (shade) { vec3 g = vec3(sumv(p + vec3(vox.x, 0., 0.)) - sumv(p - vec3(vox.x, 0., 0.)), sumv(p + vec3(0., vox.y, 0.)) - sumv(p - vec3(0., vox.y, 0.)), sumv(p + vec3(0., 0., vox.z)) - sumv(p - vec3(0., 0., vox.z))) / vox;
      float L = length(g); if (L > 1e-5) c *= .3 + .7 * abs(dot(g / L, rd)); }
    acc += (1. - A) * al * min(c, vec3(1.)); A += (1. - A) * al; if (A > .99) break;
  }
  if (nc > 1) { ${each(i => `M${i} += wt * max(m${i}, w${i}.x); `)}BN += wt * max(bn, 0.); if (wt > wb) { wb = wt; TG = tag; } }
  }
  if (nc > 1) { ${each(i => `m${i} = M${i}; `)}bn = BN; tag = TG; }
  if (!vol) { ${each(i => `if (!g${i}) acc += clamp((m${i} - w${i}.x) * w${i}.y, 0., 1.) * c${i}; `)}if (tag > 2u) acc = pal[tag - 3u] * clamp(bn, 0., 1.); acc = min(acc, vec3(1.)); A = max(acc.r, max(acc.g, acc.b)); }
  vec3 back = vec3(bg);
  ${each(i => `if (g${i}) { float d = ghost * clamp((m${i} - w${i}.x) * w${i}.y, 0., 1.); if (nat) back *= 1. - d; else back += d * c${i}; } `)}acc += (1. - A) * min(back, vec3(1.));
  o = vec4(min(acc, vec3(1.)), 1.);
}`;
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('3D shader: ' + gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('3D shader: ' + gl.getProgramInfoLog(p));
  const u = {}, k = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < k; i++) {
    const nm = gl.getActiveUniform(p, i).name;
    u[nm] = gl.getUniformLocation(p, nm);
  }
  return V3.prog[n] = { p, u };
}
function v3Free() { if (V3.vol && V3.gl) for (const c of Object.values(V3.vol.ch)) { V3.gl.deleteTexture(c.tex); if (c.mask) V3.gl.deleteTexture(c.mask); } V3.vol = null; }
function v3Bin(h, full, nch) {
  // pixels averaged in x and y so that the stack fits comfortably in graphics memory
  const mx = V3.gl.getParameter(V3.gl.MAX_3D_TEXTURE_SIZE);
  if (h.nz > mx) throw new Error('more than ' + mx + ' sections');
  const cap = full ? 1e9 / Math.max(1, nch) : 8e7;
  let b = 1;
  while (Math.floor(h.nx / b) > mx || Math.floor(h.ny / b) > mx || Math.floor(h.nx / b) * Math.floor(h.ny / b) * h.nz > cap) b++;
  return b;
}
async function v3Load() {
  // read the shown channels that are not on the graphics card yet
  const h = S.h, t = S.t, gl = v3GL(), want = v3Shown(), bin = v3Bin(h, V3.full, want.length);
  if (V3.vol && (V3.vol.h !== h || V3.vol.t !== t || V3.vol.bin !== bin)) v3Free();
  const need = want.filter(c => !V3.vol?.ch[c.i]);
  const nx = Math.floor(h.nx / bin),
    ny = Math.floor(h.ny / bin),
    nz = h.nz,
    vol = V3.vol || (V3.vol = { h, t, bin, nx, ny, nz, ch: {} }); // also with every channel off: an empty box
  if (!need.length) return true;
  const my = ++V3.loading;
  const made = need.map(c => {
    while (gl.getError());
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, tex);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R16F, nx, ny, nz);
    const bad = gl.getError() === gl.OUT_OF_MEMORY;
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE);
    return {
      c,
      tex,
      bad,
      scale: h.px.name === 'uint8' ? 255 : h.px.name === 'float32' ? Math.max(Math.abs(c.dmax), Math.abs(c.dmin), 1e-12) : 65535,
      max: new Float32Array(nx * ny).fill(-Infinity),
      dark: v3Trans(c) && V3.tdStyle !== 'raw'
    };
  });
  const drop = () => made.forEach(m => gl.deleteTexture(m.tex));
  if (made.some(m => m.bad)) {
    drop();
    throw new Error('not enough graphics memory; try Standard detail or fewer channels');
  }
  const row = new Float32Array(nx * ny), q = 1 / (bin * bin);
  for (let z = 0; z < nz; z++) {
    const arrs = await readSections(h, need.map(c => h.sec(c.i, z, t)));
    if (my !== V3.loading || !V3.on || S.h !== h || V3.gl !== gl) {
      if (V3.gl === gl) drop();
      return false;
    }
    arrs.forEach((a, k) => {
      const m = made[k], f = 1 / m.scale;
      if (m.dark) {
        v3Dark(a, h.nx, nx, ny, bin, row, m);
        for (let o = 0; o < row.length; o++) {
          if (row[o] > m.max[o]) m.max[o] = row[o];
          row[o] *= f;
        }
      } else for (let y = 0, o = 0; y < ny; y++) for (let x = 0; x < nx; x++, o++) {
        let v;
        if (bin === 1) v = a[y * h.nx + x];
        else {
          v = 0;
          for (let j = 0; j < bin; j++) {
            let i = (y * bin + j) * h.nx + x * bin;
            for (let e = i + bin; i < e; i++) v += a[i];
          }
          v *= q;
        }
        if (v > m.max[o]) m.max[o] = v;
        row[o] = v * f;
      }
      gl.bindTexture(gl.TEXTURE_3D, m.tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, z, nx, ny, 1, gl.RED, gl.FLOAT, row);
    });
    if (z % 4 === 0) {
      v3Msg(`Loading the stack… ${Math.round(100 * z / nz)} %`);
      await new Promise(r => setTimeout(r));
    }
  }
  for (const m of made) {
    let mask = null;
    if (m.dark) {
      const M = v3Specks(m, nx, ny);
      if (M) {
        mask = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, mask);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, nx, ny, 0, gl.RED, gl.UNSIGNED_BYTE, M);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        v3Tex2(gl);
      }
    }
    const got = vol.ch[m.c.i] = { tex: m.tex, mask, scale: m.scale, dark: m.dark }, w = V3.win[m.c.i];
    {
      // display range from the maximum projection of the whole stack, the same rule as the 2D view; Auto uses it too
      let [lo, hi] = percentiles(m.max, {}, 0.00175, 0.99825);
      if (m.dark) lo = m.b0 * .15;
      if (!(hi > lo)) hi = lo + (m.c.isF ? 1e-6 : 1);
      let top = hi;
      for (const v of m.max) if (v > top) top = v;
      if (!m.c.isF) {
        lo = Math.round(lo);
        hi = Math.max(lo + 1, Math.round(hi));
      }
      got.auto = [lo, hi];
      if (!w.set) {
        w.set = true;
        m.c.min = lo;
        m.c.max = hi;
      }
      m.c.dmin = Math.min(m.c.dmin, lo);
      m.c.dmax = Math.max(m.c.dmax, top);
    }
  }
  syncSliders();
  drawHist();
  drawLuts();
  v3Msg('');
  v3UI();
  return true;
}
function v3Step() {
  // one voxel or less; an odd division of the Z step so that the front view passes through every section center
  const v = V3.vol, d = v3Voxel(v.h), s = Math.min(d[0] * v.bin, d[1] * v.bin, d[2]);
  if (V3.mode === 'vol') return s;
  let k = Math.ceil(d[2] / s - 1e-3);
  if (k % 2 === 0) k++;
  return d[2] / k;
}
function v3Tex2(gl) { for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
function v3White(gl) { if (!gl._white) { gl._white = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, gl._white); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); v3Tex2(gl); } return gl._white; }
function v3None(gl) { if (!gl._none) { gl._none = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, gl._none); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R8UI, 1, 1, 1); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); } return gl._none; }
async function v3Render(W, H, view, coarse, alive) {
  // W x H pixels; view: {R, um per pixel, pan in um}. Drawn in strips so that no single step keeps the graphics card busy for long
  const gl = V3.gl, vol = V3.vol, size = v3Size(), chs = v3Shown().filter(c => vol.ch[c.i]), out = gl.canvas;
  if (out.width !== W || out.height !== H) {
    out.width = W;
    out.height = H;
  }
  gl.viewport(0, 0, W, H);
  gl.disable(gl.SCISSOR_TEST);
  const bg = v3Bg();
  gl.clearColor(bg, bg, bg, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  if (!chs.length) return true;
  const { p, u } = v3Prog(chs.length),
    d = v3Voxel(vol.h),
    R = view.R,
    st = v3Step() * (coarse ? 2 : 1),
    [z0, z1] = [PC.z0, PC.z1];
  gl.useProgram(p);
  chs.forEach((c, i) => {
    const v = vol.ch[c.i];
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_3D, v.tex);
    gl.uniform1i(u['v' + i], i);
    gl.uniform1i(u['k' + i], chs.length + 1 + i);
    gl.activeTexture(gl.TEXTURE0 + chs.length + 1 + i);
    gl.bindTexture(gl.TEXTURE_2D, V3.specks && v.mask || v3White(gl));
    gl.uniform2f(u['w' + i], c.min / v.scale, v.scale / Math.max(c.max - c.min, 1e-12));
    gl.uniform3fv(u['c' + i], COLORS[c.color]);
    gl.uniform1i(u['g' + i], v3Trans(c) ? 1 : 0);
  });
  const cutOn = !!G3.tex;
  gl.uniform1i(u.hasSt, cutOn ? 1 : 0);
  gl.uniform1i(u.st, chs.length);
  gl.activeTexture(gl.TEXTURE0 + chs.length);
  gl.bindTexture(gl.TEXTURE_3D, cutOn ? G3.tex : v3None(gl));
  gl.uniform1f(u.ghost, V3.tds[V3.tdStyle] / 100);
  gl.uniform1f(u.bg, bg);
  gl.uniform1i(u.nat, V3.tdStyle === 'nat' ? 1 : 0);
  gl.uniform3fv(u['pal[0]'], G3_PAL.flat());
  gl.uniformMatrix3fv(u.inv, false, R); // rows of R read as columns: the transpose, which is the inverse
  gl.uniform3fv(u.size, size);
  gl.uniform3f(u.vox, d[0] * vol.bin, d[1] * vol.bin, d[2]);
  gl.uniform2f(u.res, W, H);
  gl.uniform2f(u.pan, view.px, view.py);
  gl.uniform1f(u.px, view.um);
  gl.uniform2f(u.zr, z0 / vol.nz, (z1 + 1) / vol.nz);
  gl.uniform2f(u.zc, (z0 + .5) / vol.nz, (z1 + .5) / vol.nz);
  gl.uniform1f(u.step_, st);
  gl.uniform1f(u.cut, V3.cut);
  gl.uniform1f(u.dens, v3Density());
  const axis = coarse || V3.mode === 'vol' ? 0 : [R[6], R[7], R[8]].findIndex(v => Math.abs(v) > 1 - 1e-9) + 1;
  gl.uniform1i(u.axis, axis);
  gl.uniform1i(u.vol, V3.mode === 'vol' ? 1 : 0);
  gl.uniform1i(u.shade, V3.shade ? 1 : 0);
  gl.uniform1i(u.flip, vol.h.flipY ? 1 : 0);
  const depth = 2 * (Math.abs(R[6]) * size[0] + Math.abs(R[7]) * size[1] + Math.abs(R[8]) * size[2]) / 2 / st,
    rows = Math.max(8, Math.floor(2.5e8 / (W * depth * chs.length * (axis || V3.shade && V3.mode === 'vol' ? 4 : 1))));
  gl.enable(gl.SCISSOR_TEST);
  for (let y = 0; y < H; y += rows) {
    gl.scissor(0, y, W, rows);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    while (true) {
      await new Promise(r => setTimeout(r));
      if (V3.gl !== gl) return false;
      const s = gl.clientWaitSync(f, 0, 0);
      if (s !== gl.TIMEOUT_EXPIRED) break;
    }
    gl.deleteSync(f);
    if (alive && !alive()) return false;
  }
  return !gl.getError();
}
const v3Density = () => 0.02 * Math.pow(400, V3.dens / 100); // per µm at full intensity
// src/zn_3dseg.js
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
const g3VoxUm = () => {
  const d = v3Voxel(S.h), b = g3Dims().b;
  return [d[0] * b, d[1] * b, d[2]];
};
function g3State() { // 0 cut away, 1 hidden object or background (transmitted light stays), 2 shown, 3+ shown in an object color
  G3.rev++; const gl = V3.gl; if (!gl) return; if (!g3Active()) { if (G3.tex) gl.deleteTexture(G3.tex); G3.tex = null; return; }
  const { nx, ny, nz } = g3Dims(), n = nx * ny, L = G3.lab, E = G3.gone, F = G3.af, only = G3.afshow, v = G3.view, of = new Uint8Array(65536), row = new Uint8Array(n);
  of[0] = L && (v === 'obj' || v === 'sel') ? 1 : 2; for (const o of G3.objs) { const s = G3.sel.has(o.id), c = 3 + (o.id - 1) % G3_PAL.length; of[o.id] = v === 'obj' ? c : v === 'sel' ? (s ? 2 : 1) : v === 'hide' ? (s ? 1 : 2) : s ? c : 2; }
  if (!G3.tex) { while (gl.getError()) ; G3.tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, G3.tex); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R8UI, nx, ny, nz); if (gl.getError()) { gl.deleteTexture(G3.tex); G3.tex = null; throw new Error('not enough graphics memory'); } for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE); }
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, G3.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  for (let z = 0, o = 0; z < nz; z++) { for (let i = 0; i < n; i++, o++) row[i] = E && E[o] ? 0 : F && !F[o] === only ? 1 : only ? 2 : L ? of[L[o]] : 2; gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, z, nx, ny, 1, gl.RED_INTEGER, gl.UNSIGNED_BYTE, row); }
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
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
async function g3Again() { if (G3.gone && !G3.gone.includes(1)) { G3.gone = null; G3.cuts = []; } if (G3.lab) await g3Find(false); else { G3.h = S.h; G3.t = S.t; g3State(); } }
return { S, V3, G3, v3I, v3Mul, v3Rx, v3Ry, v3Load, v3Render, v3Size, g3AF, g3AFOff, g3State, use: d => { stack = d; } };
})();
