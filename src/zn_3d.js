/* ================= 3D view ================= */
// Orthographic ray casting of the Z stack on the graphics card (WebGL 2). Maximum: the brightest value along each line of
// sight, so the front view equals the 2D maximum projection. Volume: front-to-back emission and absorption.
const V3 = {
  on: false, mode: store.get('v3Mode', 'max') === 'vol' ? 'vol' : 'max', dens: clamp(+store.get('v3Dens', 50) || 50, 0, 100), shade: store.get('v3Shade', false) === true,
  box: store.get('v3Box', true) !== false, specks: store.get('v3Specks', true) !== false, full: false, tdStyle: ['nat', 'inv', 'raw'].includes(store.get('v3TDStyle')) ? store.get('v3TDStyle') : 'nat', tds: { nat: 95, inv: 40, raw: 40, ...store.get('v3TDs', {}) }, bgs: { none: 0, nat: 80, inv: 0, raw: 0, ...store.get('v3Bgs', {}) }, cut: 0, R: null, zoom: 0, px: 0, py: 0, vol: null, skip: {}, win: null, front: null, key: '', job: 0, busy: false, loading: 0, drag: false, saving: false,
};
const v3I = () => [1, 0, 0, 0, 1, 0, 0, 0, 1]; // rows; volume -> view. Both have x right, y down and z away from the viewer: section 1 is in front
const v3Mul = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]); return o; };
const v3Ry = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; };
const v3Rx = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
const v3App = (R, p) => [0, 1, 2].map(r => R[r * 3] * p[0] + R[r * 3 + 1] * p[1] + R[r * 3 + 2] * p[2]);
const v3Trans = c => c.w < 0 || /^(td|tl|bf|dic|ph\d?|pol|trans\w*|bright\w*)\b/i.test(String(c.label)); // transmitted light: not meaningful in a fluorescence volume, off until asked for
// transmitted light: 'nat' dark specimen on a light background, 'inv' bright on black, 'raw' as recorded; each keeps its own strength and background
const v3BgKey = () => v3Shown().some(c => v3Trans(c) && V3.vol?.ch[c.i]) ? V3.tdStyle : 'none', v3Bg = () => V3.bgs[v3BgKey()] / 100;
const v3Shown = () => S.ch.filter(c => c.on && !V3.skip[c.i]).slice(0, 4);
function v3Voxel(h) {
  const dx = h.dx > 0 ? h.dx : 1, dy = h.dy > 0 ? h.dy : dx;
  return [dx, dy, h.dz > 0 ? h.dz : dx];
}
function v3Size() { const v = V3.vol, d = v3Voxel(v.h); return [v.nx * v.bin * d[0], v.ny * v.bin * d[1], v.nz * d[2]]; } // µm

/* ---------- graphics ---------- */
function v3GL() {
  if (V3.gl) return V3.gl;
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('this computer has no WebGL 2 graphics');
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); V3.gl = null; V3.vol = null; V3.prog = {}; G3.tex = null; g3Reset(); if (V3.on) { V3.again = !V3.lostAt || Date.now() - V3.lostAt > 60000; V3.back = S.h; V3.lostAt = Date.now(); v3Close(); toast(V3.again ? 'The graphics card was interrupted. The 3D view opens again…' : 'The graphics card ran out of time or memory again, so the 3D view was closed. Try Standard detail.', 8000); } });
  cv.addEventListener('webglcontextrestored', () => { const again = V3.again; V3.again = false; if (!again || V3.on || V3.gl) return; setTimeout(() => { if (S.h && S.h === V3.back && !V3.on) { V3.full = false; v3Open(); } }, 300); }); // once, with Standard detail; a second loss within a minute leaves it closed
  V3.prog = {}; gl.bindVertexArray(gl.createVertexArray()); return V3.gl = gl;
}
function v3Prog(n) {
  if (V3.prog[n]) return V3.prog[n];
  const gl = V3.gl, each = f => Array.from({ length: n }, (_, i) => f(i)).join('');
  const fs = `#version 300 es
precision highp float; precision highp sampler3D;
${each(i => `uniform sampler3D v${i}; uniform sampler2D k${i}; uniform vec2 w${i}; uniform vec3 c${i}; uniform bool g${i}; uniform float e${i};\n`)}uniform highp usampler3D st; uniform bool hasSt; uniform float ghost, bg; uniform bool nat; uniform vec3 pal[10];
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
    ${each(i => `if (!g${i}) { float v = pow(clamp((x${i} - w${i}.x) * w${i}.y, 0., 1.), e${i}); c += v * c${i}; m = max(m, v); }`)}
    if (m <= 0.) continue; if (s0 > 2u) c = pal[s0 - 3u] * m; c /= sqrt(m);
    float al = 1. - exp(-dens * m * step_);
    if (shade) { vec3 g = vec3(sumv(p + vec3(vox.x, 0., 0.)) - sumv(p - vec3(vox.x, 0., 0.)), sumv(p + vec3(0., vox.y, 0.)) - sumv(p - vec3(0., vox.y, 0.)), sumv(p + vec3(0., 0., vox.z)) - sumv(p - vec3(0., 0., vox.z))) / vox;
      float L = length(g); if (L > 1e-5) c *= .3 + .7 * abs(dot(g / L, rd)); }
    acc += (1. - A) * al * min(c, vec3(1.)); A += (1. - A) * al; if (A > .99) break;
  }
  if (nc > 1) { ${each(i => `M${i} += wt * max(m${i}, w${i}.x); `)}BN += wt * max(bn, 0.); if (wt > wb) { wb = wt; TG = tag; } }
  }
  if (nc > 1) { ${each(i => `m${i} = M${i}; `)}bn = BN; tag = TG; }
  if (!vol) { ${each(i => `if (!g${i}) acc += pow(clamp((m${i} - w${i}.x) * w${i}.y, 0., 1.), e${i}) * c${i}; `)}if (tag > 2u) acc = pal[tag - 3u] * clamp(bn, 0., 1.); acc = min(acc, vec3(1.)); A = max(acc.r, max(acc.g, acc.b)); }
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
function v3Dark(a, W, nx, ny, b, out, m) {
  // transmitted light: how far each pixel is below the bright background, so that empty areas become black
  const q = 1 / (b * b);
  for (let y = 0, o = 0; y < ny; y++) for (let x = 0; x < nx; x++, o++) {
    let v = 0;
    for (let j = 0; j < b; j++) {
      let i = (y * b + j) * W + x * b;
      for (let e = i + b; i < e; i++) v += a[i];
    }
    out[o] = v * q;
  }
  // background: a quadratic surface fitted to the bright pixels of this section, refitted four times without the specimen
  const st = Math.max(1, Math.round(Math.max(nx, ny) / 128)), P = [];
  for (let y = st >> 1; y < ny; y += st) for (let x = st >> 1; x < nx; x += st) {
    const X = 2 * x / nx - 1, Y = 2 * y / ny - 1;
    P.push([1, X, Y, X * X, X * Y, Y * Y, out[y * nx + x]]);
  }
  const vals = P.map(p => p[6]).sort((p, r) => p - r), p80 = vals[vals.length * .8 | 0];
  let c = [p80, 0, 0, 0, 0, 0];
  const at = p => {
    let s = 0;
    for (let i = 0; i < 6; i++) s += c[i] * p[i];
    return s;
  };
  for (let k = 0; k < 4; k++) {
    const lo = k ? .93 : .8, M = Array.from({ length: 6 }, () => new Float64Array(7));
    let n = 0;
    for (const p of P) {
      const f = at(p);
      if (p[6] < f * lo || p[6] > f * 1.15) continue;
      n++;
      for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) M[i][j] += p[i] * p[j];
    }
    if (n < P.length * .05) break;
    let bad = false;
    for (let i = 0; i < 6; i++) {
      let r = i;
      for (let j = i + 1; j < 6; j++) if (Math.abs(M[j][i]) > Math.abs(M[r][i])) r = j;
      [M[i], M[r]] = [M[r], M[i]];
      if (Math.abs(M[i][i]) < 1e-9 * n) {
        bad = true;
        break;
      }
      for (let j = 0; j < 6; j++) if (j !== i) {
        const f = M[j][i] / M[i][i];
        for (let e = i; e < 7; e++) M[j][e] -= f * M[i][e];
      }
    }
    if (bad) break;
    c = M.map((r, i) => r[6] / r[i]);
  }
  if (!m.b0) m.b0 = Math.max(p80, 1e-9);
  const lo = p80 * .3;
  for (let y = 0, o = 0; y < ny; y++) {
    const Y = 2 * y / ny - 1, u = c[0] + c[2] * Y + c[5] * Y * Y, v = c[1] + c[4] * Y;
    for (let x = 0; x < nx; x++, o++) {
      const X = 2 * x / nx - 1;
      out[o] = Math.max(0, m.b0 * (1 - out[o] / Math.max(lo, u + (v + c[3] * X) * X)));
    }
  }
}
function v3Specks(m, nx, ny) { // transmitted light: loose dirt in the background, as a mask over x and y (0 where it is hidden). Dirt is in every section, so it turns into streaks when the stack is turned
  const T = m.b0 * .15, L = new Int32Array(nx * ny), size = [0], st = []; let big = 0; for (let i = 0; i < L.length; i++) { if (L[i] || !(m.max[i] >= T)) continue; const id = size.length; let n = 0; L[i] = id; st.push(i); while (st.length) { const c = st.pop(), x = c % nx, y = c / nx | 0; n++; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const X = x + a, Y = y + b, j = Y * nx + X; if (X >= 0 && Y >= 0 && X < nx && Y < ny && !L[j] && m.max[j] >= T) { L[j] = id; st.push(j); } } } size.push(n); if (n > big) big = n; }
  const M = new Uint8Array(nx * ny).fill(255), r = Math.max(2, Math.round(Math.max(nx, ny) / 150)); let any = 0;
  for (let y = 0, i = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) { if (!L[i] || size[L[i]] * 50 >= big) continue; any = 1; for (let b = Math.max(0, y - r); b <= Math.min(ny - 1, y + r); b++) for (let a = Math.max(0, x - r); a <= Math.min(nx - 1, x + r); a++) { const j = b * nx + a; if (!L[j] || size[L[j]] * 50 < big) M[j] = 0; } }
  return any ? M : null;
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
    gl.uniform1f(u['e' + i], c.gamma || 1);
    gl.uniform3fv(u['c' + i], rgbOf(c.color));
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

/* ---------- on screen ---------- */
function v3Fit() { const s = v3Size(), bar = $('#v3Bar').parentNode === $('#v3Layer') ? $('#v3Bar').offsetHeight + 8 : 0; V3.zoom = 0.9 * Math.min(stage.clientWidth / s[0], Math.max(80, stage.clientHeight - bar) / s[1]); V3.px = 0; V3.py = -bar / 2 / V3.zoom; V3.fit = [V3.zoom, V3.px, V3.py].join(); } // screen pixels per µm
function v3Marks(q, W, H, k, view) { // box, axes and scale bar; k = canvas pixels per screen pixel
  const size = v3Size(), n = V3.vol.nz, pt = p => { const v = v3App(view.R, p); return [W / 2 + (v[0] + view.px) / view.um, H / 2 + (v[1] + view.py) / view.um]; };
  const light = v3Bg() > .45, ink = light ? '#000' : '#fff', halo = light ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.7)';
  q.save(); q.lineCap = 'round';
  if (V3.box) {
    const zs = [(PC.z0 / n - .5) * size[2], ((PC.z1 + 1) / n - .5) * size[2]], P = []; for (let i = 0; i < 8; i++) P.push(pt([(i & 1 ? .5 : -.5) * size[0], (i & 2 ? .5 : -.5) * size[1], zs[i >> 2]]));
    q.strokeStyle = light ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.35)'; q.lineWidth = k; q.beginPath(); for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) { q.moveTo(...P[i]); q.lineTo(...P[i | b]); } q.stroke();
    const o = [34 * k, 34 * k]; q.font = `${11 * k}px sans-serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineWidth = 2 * k;
    (light ? [['x', '#b3261e'], ['y', '#1b6e2a'], ['z', '#1a55b0']] : [['x', '#ff7a6a'], ['y', '#7dff8a'], ['z', '#7ab8ff']]).forEach(([nm, col], i) => { const v = v3App(view.R, [i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0]); q.strokeStyle = q.fillStyle = col; q.beginPath(); q.moveTo(...o); q.lineTo(o[0] + v[0] * 18 * k, o[1] + v[1] * 18 * k); q.stroke(); if (Math.hypot(v[0], v[1]) > .3) q.fillText(nm, o[0] + v[0] * 26 * k, o[1] + v[1] * 26 * k); });
  }
  if (S.scaleBar && V3.vol.h.dx > 0) {
    const um = niceBar(view.um * k, 110), len = um / view.um, x = W - len - 16 * k, y = 26 * k; q.fillStyle = ink; q.fillRect(x, y, len, 4 * k); q.font = `${12 * k}px Consolas, monospace`; q.textAlign = 'center'; q.textBaseline = 'alphabetic';
    q.lineWidth = 3 * k; q.strokeStyle = halo; const l = (um >= 1 ? um : um.toPrecision(1)) + ' µm'; q.strokeText(l, x + len / 2, y - 5 * k); q.fillText(l, x + len / 2, y - 5 * k);
  }
  q.restore();
}
const v3View = k => ({ R: V3.R.slice(), um: 1 / (V3.zoom * k), px: V3.px, py: V3.py });
const v3Key = () => JSON.stringify([V3.R, V3.zoom, V3.px, V3.py, V3.mode, V3.dens, V3.shade, V3.cut, V3.full, V3.drag, V3.tdStyle, V3.tds, V3.bgs, V3.specks, G3.rev, PC.z0, PC.z1, S.t, stage.clientWidth, stage.clientHeight, window.devicePixelRatio, v3Shown().map(c => [c.i, c.min, c.max, c.gamma, c.color, !!V3.vol?.ch[c.i]])]);
function v3Draw(W, H, dpr) { // called by draw(): shows the last finished picture and starts a new one when something changed
  if (V3.front && V3.vol) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(V3.front, 0, 0, cv.width, cv.height); v3Marks(ctx, cv.width, cv.height, dpr, v3View(dpr)); if (G3.poly) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.strokeStyle = '#ffe14a'; ctx.fillStyle = 'rgba(255,225,74,.12)'; ctx.lineWidth = 1.5; ctx.beginPath(); G3.poly.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); ctx.fill(); ctx.stroke(); } }
  $('#stZoom').innerHTML = '<b>3D</b>' + (V3.vol ? ` &nbsp;${V3.vol.nx}×${V3.vol.ny}×${V3.vol.nz} voxels` : ''); if (V3.key !== v3Key()) v3Update();
}
async function v3Update() {
  if (V3.busy || V3.saving || !V3.on) return; V3.busy = true;
  try {
    for (let key; V3.on && !V3.saving && key !== v3Key();) {
      if (G3.h && G3.t !== S.t) g3Reset(); key = v3Key(); if (!await v3Load()) { if (V3.on) { key = ''; continue; } break; }
      if (v3Shown().some(c => !V3.vol.ch[c.i])) { key = ''; continue; } // another channel was turned on while loading
      if (!V3.zoom) v3Fit(); key = v3Key(); const dpr = window.devicePixelRatio || 1, k = V3.drag ? Math.min(1, dpr * .5) : dpr, W = Math.max(2, Math.round(stage.clientWidth * k)), H = Math.max(2, Math.round(stage.clientHeight * k)), quick = V3.drag;
      if (await v3Render(W, H, v3View(k), quick, () => V3.on && !V3.saving && (quick || key === v3Key())) && V3.on) { const f = V3.front || (V3.front = document.createElement('canvas')); if (f.width !== W || f.height !== H) { f.width = W; f.height = H; } f.getContext('2d').drawImage(V3.gl.canvas, 0, 0); V3.key = key; draw(); if (!quick) g3Restore(); }
    }
  } catch (e) { console.error(e); if (V3.on && V3.full) { V3.full = false; toast('Full detail is not possible here: ' + e.message, 7000); setTimeout(() => { v3UI(); draw(); }); } else { v3Close(); toast('3D view: ' + e.message, 8000); } }
  finally { V3.busy = false; v3Msg(''); }
}
function v3Msg(m) { const e = $('#v3Msg'); e.textContent = m; e.hidden = !m; }
function v3Swap() { for (const c of S.ch) { const w = V3.win[c.i], now = [c.min, c.max, c.dmin, c.dmax, c.gamma]; if (w.v) [c.min, c.max, c.dmin, c.dmax, c.gamma] = w.v; w.v = now; } syncSliders(); drawHist(); drawLuts(); } // 3D keeps its own display range
function v3Open() {
  const h = S.h; if (!h || h.nz < 2 || V3.on || !imgData) return; try { v3GL(); } catch (e) { toast('3D view: ' + e.message, 7000); return; }
  if (V3.for !== h) { v3Free(); g3Reset(); V3.for = h; V3.win = S.ch.map(() => ({})); V3.skip = {}; if (S.ch.some(c => !v3Trans(c))) for (const c of S.ch) if (v3Trans(c)) V3.skip[c.i] = true; V3.R = v3I(); V3.zoom = 0; V3.cut = 0; V3.front = null; }
  stopPlay(); V3.on = true; document.body.classList.add('v3on'); V3.key = ''; V3.drag = false; v3Swap(); if (!(h.dz > 0)) toast('This file does not record the Z step, so it is taken to be equal to the pixel size. Depth may look wrong.', 7000);
  $('#v3Layer').hidden = false; v3UI(); draw();
}
function v3Close() { if (!V3.on) return; V3.on = false; document.body.classList.remove('v3on'); if (/Z step/.test(langEn($('#toast')))) $('#toast').style.display = 'none'; V3.loading++; V3.drag = false; v3Swap(); $('#v3Layer').hidden = true; v3Msg(''); v3UI(); if (S.h) { recomposite(); draw(); } }
function v3Forget() { v3Close(); v3Free(); g3Reset(); V3.for = null; V3.front = null; } // another image is about to open

/* ---------- saving ---------- */
function v3Record(what, W, H) {
  const v = V3.vol, d = v3Voxel(v.h), L = [`ZN Viewer ${ZN_VERSION}: ${what}`, 'Source image: ' + (S.openNode.path || S.openNode.name), v.h.nt > 1 ? 'Time point: ' + (S.t + 1) : '', `Picture: ${W} x ${H} pixels, orthographic projection`,
    `Voxel size (x, y, z): ${d.map(x => +x.toFixed(4)).join(' x ')} µm` + pxNote(v.h) + (v.h.dz > 0 ? '' : ' (Z step not recorded in the file; assumed equal to the pixel size)'), v.bin > 1 ? `Averaged ${v.bin} x ${v.bin} pixels in x and y before rendering` : 'Full pixel resolution', `Sections: ${pcRangeStr(PC.z0, PC.z1)} of ${v.nz}`,
    V3.mode === 'max' ? 'Rendering: maximum intensity along each line of sight' : `Rendering: emission-absorption volume rendering, front to back; absorption ${+v3Density().toPrecision(3)} per µm at the display maximum; color divided by the square root of brightness` + (V3.shade ? '; gradient shading, light from the viewer' : ''),
    `Sampling: trilinear, every ${+v3Step().toFixed(4)} µm`, V3.cut ? `Front ${Math.round(V3.cut * 100)} % of the depth cut away` : '', 'Rotation (rows, volume to view; x right, y down, z away from the viewer): ' + V3.R.map(x => +x.toFixed(4)).join(', '),
    'Channels (display scaling: minimum-maximum, in a straight line unless a gamma is given):', ...v3Shown().map(c => `  ${chanDesc(c, c.i)}: ${c.color}, ${c.min}-${c.max}` + (toneOf(c) ? ', gamma ' + c.gamma : '') + (v3Trans(c) ? `; transmitted light, maximum along the line of sight at ${V3.tds[V3.tdStyle]} % strength behind the fluorescence, ${{ nat: 'drawn dark on the light background', inv: 'inverted (absorbing parts bright)', raw: 'as recorded' }[V3.tdStyle]}` + (V3.vol.ch[c.i]?.dark ? '; background removed (values are counts below a quadratic background fitted to each section)' : '') + (V3.specks && V3.vol.ch[c.i]?.mask ? '; loose specks hidden (dark patches smaller than 1/50 of the largest in the projection)' : '') : '')), `Picture background: ${V3.bgs[v3BgKey()]} % gray level (0 black, 100 white)`, ...g3Text(), ...(g3Active() ? ['Shown: ' + g3ViewText()] : []), '', 'For illustration only: do not measure intensities on this picture. The original image file was not changed.'];
  return L.filter((x, i) => x || i > 12).join('\r\n') + '\r\n';
}
async function v3Shot(W, H, view, k) { if (!await v3Render(W, H, view, false)) throw new Error('the graphics card could not draw the picture'); const o = document.createElement('canvas'); o.width = W; o.height = H; const q = o.getContext('2d'); q.drawImage(V3.gl.canvas, 0, 0); v3Marks(q, W, H, k, view); return o; }
async function v3Save(movie) { // movie: '' (picture), 'y' (turn left-right) or 'x' (turn over the top)
  if (!V3.on || !V3.vol || V3.saving || PC.busy) return;
  const sw = stage.clientWidth, sh = stage.clientHeight, long = movie ? 1280 : 2400, k = Math.max(1, long / Math.max(sw, sh)), even = x => Math.round(x / 2) * 2, W = even(sw * k), H = even(sh * k), base = S.openNode.name.replace(/\.[^.]+$/, '') + (V3.vol.h.nt > 1 ? '_t' + (S.t + 1) : '') + '_3D';
  const dir = NATIVE && S.openNode.src.path ? dvn.dirname(S.openNode.src.path) : '', view = v3View(k), N = 180, h = S.h;
  let p = await dvn.saveDialog({ title: movie ? 'Save rotation movie' : 'Save 3D picture', defaultPath: dvn.join(dir, base + (movie ? '_rotation' + (mvMp4 ? '.mp4' : '.avi') : '.png')), filters: [movie ? (mvMp4 ? { name: 'MP4 movie', extensions: ['mp4'] } : { name: 'AVI movie', extensions: ['avi'] }) : { name: 'PNG picture', extensions: ['png'] }] }); if (!p || S.h !== h || !V3.on) return;
  const mp4 = !!movie && mvMp4 && !/\.avi$/i.test(p), ext = movie ? (mp4 ? '.mp4' : '.avi') : '.png'; if (!p.toLowerCase().endsWith(ext)) p += ext; let avi = null;
  V3.saving = true; PC.busy = true; PC.saving = dvn.basename(p); pcUI(); v3UI();
  try {
    while (V3.busy) await new Promise(r => setTimeout(r, 10)); if (!await v3Load()) throw new Error('the stack is not loaded');
    const { inside } = await pvRecord(p, v3Record(movie ? `rotation movie, 360 degrees about the ${movie === 'y' ? 'vertical' : 'horizontal'} screen axis in ${N} frames at 30 frames per second (${mp4 ? 'MP4, H.264' : 'AVI, Motion-JPEG'}); the rotation below is the first frame` : '3D picture', W, H), { data: { view: pvView(), rotation: view.R, zoom: view.um, mode: V3.mode, density: V3.dens, shading: V3.shade, cut: V3.cut, objects: G3.lab ? g3Text() : null } });
    if (!movie) { const o = await v3Shot(W, H, view, k), b = await new Promise(r => o.toBlob(r, 'image/png')); await dvn.writeBytes(p, new Uint8Array(await b.arrayBuffer())); }
    else {
      avi = mp4 ? await mp4Writer(p, W, H, 30, inside) : await aviWriter(p, W, H, 30, true, N);
      for (let i = 0; i < N; i++) { const a = 2 * Math.PI * i / N; const o = await v3Shot(W, H, { ...view, R: v3Mul(movie === 'y' ? v3Ry(a) : v3Rx(a), view.R) }, k); if (mp4) await avi.add(o); else { const b = await new Promise(r => o.toBlob(r, 'image/jpeg', 0.93)); await avi.add(new Uint8Array(await b.arrayBuffer())); } v3Msg(`Saving movie… ${Math.round(100 * (i + 1) / N)} %`); }
      await avi.finish(); avi = null;
    }
    toastOk('Saved ' + dvn.basename(p), 4000);
  } catch (e) { console.error(e); if (avi) await avi.abort(); toast('Could not save: ' + e.message, 9000); }
  finally { V3.saving = false; PC.busy = false; PC.saving = ''; v3Msg(''); pcUI(); v3UI(); V3.key = ''; if (S.h) draw(); }
}
const v3Items = () => [['Save 3D picture (PNG)…', () => v3Save('')], ['Save rotation movie, left to right…', () => v3Save('y')], ['Save rotation movie, over the top…', () => v3Save('x')], ...(G3.lab && G3.objs.length ? [['Save table of 3D objects…', () => g3Save('csv')], ['Save object labels (TIFF stack)…', () => g3Save('tif')]] : [])];

/* ---------- controls ---------- */
const v3UIbg = () => { $('#v3Bg').value = V3.bgs[v3BgKey()]; };
function v3UI() {
  wsHome();
  const b = $('#b3D'); if (!b) return; b.disabled = !S.h || S.h.nz < 2 || V3.saving; b.classList.toggle('on', V3.on); if (!V3.on) return;
  $('#v3Bar').inert = V3.saving; $('#v3Max').classList.toggle('on', V3.mode === 'max'); $('#v3Vol').classList.toggle('on', V3.mode === 'vol'); v3UIbg(); $('#v3VolOpt').hidden = V3.mode !== 'vol'; $('#v3TDOpt').hidden = !v3Shown().some(v3Trans); $('#v3TD').value = V3.tds[V3.tdStyle]; $('#v3TDStyle').value = V3.tdStyle; $('#v3Sp').checked = V3.specks; $('#v3SpL').hidden = V3.tdStyle === 'raw'; g3UI();
  $('#v3Dens').value = V3.dens; $('#v3Shade').checked = V3.shade; $('#v3BoxOn').checked = V3.box; $('#v3Cut').value = V3.cut * 100; $('#v3Full').value = V3.full ? '1' : '0'; if (document.activeElement !== $('#v3Z')) $('#v3Z').value = pcRangeStr(PC.z0, PC.z1); pdSync();
  $('#v3Ch').replaceChildren(...S.ch.map(c => { const e = znNew('button', 'v3c' + (c.on && !V3.skip[c.i] ? ' on' : ''), c.label); e.style.setProperty('--c', css(c.color)); e.title = 'Show or hide this channel in 3D'; e.onclick = () => { if (!c.on) { c.on = true; delete V3.skip[c.i]; buildChannelUI(); refresh(); } else if (V3.skip[c.i]) delete V3.skip[c.i]; else V3.skip[c.i] = true; v3UI(); draw(); }; return e; }));
}
(function () {
  const btn = znNew('button', 'ib'); btn.id = 'b3D'; btn.title = '3D view of the Z stack: drag to turn, scroll to zoom'; btn.disabled = true; btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/></svg>';
  $('#bProj').after(btn); btn.onclick = () => V3.on ? v3Close() : v3Open();
  const L = znNew('div'); L.id = 'v3Layer'; L.hidden = true;
  L.innerHTML = `<div id="v3Msg" hidden></div><div id="v3Bar">
    <span id="v3Ch"></span>
    <span class="seg"><button id="v3Max" title="Brightest value along each line of sight. From the front it equals the 2D maximum projection.">Maximum</button><button id="v3Vol" title="Nearer structures cover those behind them">Volume</button></span>
    <span id="v3VolOpt"><label title="How strongly bright voxels hide what is behind them"><span class="k">Opacity</span><input type="range" id="v3Dens" min="0" max="100"></label><label title="Light from the viewer, using the local brightness gradient"><input type="checkbox" id="v3Shade"> Shading</label></span>
    <span id="v3TDOpt"><label title="Strength of the transmitted-light picture, which is drawn behind the fluorescence"><span class="k">Transmitted</span><input type="range" id="v3TD" min="5" max="100"></label><label><span class="k">Style</span><select id="v3TDStyle" title="Natural: the specimen is dark on an even light background. Inverted: bright on black. As recorded: no background correction."><option value="nat">Natural (dark)</option><option value="inv">Inverted (bright)</option><option value="raw">As recorded</option></select></label><label id="v3SpL" title="Hide small loose dirt in the background, which would turn into gray streaks when the stack is turned. Only the picture changes."><input type="checkbox" id="v3Sp"> Hide loose specks</label></span>
    <label title="Background of the picture, from black to white"><span class="k">Background</span><input type="range" id="v3Bg" min="0" max="100"></label>
    <label title="Cut away the front, along the line of sight"><span class="k">Cut front</span><input type="range" id="v3Cut" min="0" max="99" step="0.5"></label>
    <label title="Sections to include, for example 20-80. The same range as Projection &amp; crop."><span class="k">Z sections</span><input type="text" id="v3Z" size="6"></label>
    <span class="seg" id="v3From"><span class="k">View from</span><button data-v="f" title="As in the 2D view, section 1 nearest">Front</button><button data-v="s">Side</button><button data-v="t">Top</button></span>
    <span id="v3Mis"><label title="Outline of the stack and the x, y, z directions"><input type="checkbox" id="v3BoxOn"> Box</label><select id="v3Full" title="Standard averages neighboring pixels in large stacks so that turning stays smooth. Full uses every pixel if the graphics memory allows."><option value="0">Standard detail</option><option value="1">Full detail</option></select></span>
    <button id="v3Save">Save ▾</button><button id="v3X" title="Back to the 2D view (Esc)">Close 3D</button></div>`;
  stage.append(L); const bar = $('#v3Bar'); for (const t of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'dblclick', 'contextmenu']) bar.addEventListener(t, e => e.stopPropagation());
  const keep = (k, v) => { store.set(k, v); v3UI(); draw(); };
  $('#v3Sp').onchange = e => { V3.specks = e.target.checked; keep('v3Specks', V3.specks); }; $('#v3Max').onclick = () => { V3.mode = 'max'; keep('v3Mode', 'max'); }; $('#v3Vol').onclick = () => { V3.mode = 'vol'; keep('v3Mode', 'vol'); };
  let calm = 0; const quick = () => { V3.drag = true; clearTimeout(calm); calm = setTimeout(() => { if (drag3) return; V3.drag = false; if (V3.on) draw(); }, 180); };
  $('#v3Dens').oninput = e => { V3.dens = +e.target.value; quick(); keep('v3Dens', V3.dens); }; $('#v3Cut').oninput = e => { V3.cut = e.target.value / 100; quick(); draw(); };
  $('#v3TD').oninput = e => { V3.tds[V3.tdStyle] = +e.target.value; quick(); keep('v3TDs', V3.tds); }; $('#v3Bg').oninput = e => { V3.bgs[v3BgKey()] = +e.target.value; quick(); keep('v3Bgs', V3.bgs); };
  for (const id of ['#v3Dens', '#v3TD', '#v3Bg', '#v3Cut']) slNum($(id));
  $('#v3TDStyle').onchange = e => { const was = V3.tdStyle; V3.tdStyle = e.target.value; if ((was === 'raw') !== (V3.tdStyle === 'raw')) for (const c of S.ch) if (v3Trans(c)) { const v = V3.vol?.ch[c.i]; if (v) { V3.gl.deleteTexture(v.tex); delete V3.vol.ch[c.i]; } V3.win[c.i].set = false; } keep('v3TDStyle', V3.tdStyle); };
  $('#v3Shade').onchange = e => { V3.shade = e.target.checked; keep('v3Shade', V3.shade); }; $('#v3BoxOn').onchange = e => { V3.box = e.target.checked; keep('v3Box', V3.box); };
  $('#v3Full').onchange = e => { V3.full = e.target.value === '1'; v3UI(); draw(); };
  $('#v3Z').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }); $('#v3Z').onchange = e => { const r = pcParseRange(e.target.value, S.h.nz); if (r) pcSetRange(...r); e.target.value = pcRangeStr(PC.z0, PC.z1); draw(); };
  bar.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { V3.R = { f: v3I(), s: v3Ry(Math.PI / 2), t: v3Rx(-Math.PI / 2) }[b.dataset.v]; if (V3.vol) v3Fit(); draw(); });
  $('#v3Save').onclick = e => { const r = e.currentTarget.getBoundingClientRect(); ctxMenuOpen(v3Items(), r.left, r.top - 12 - 28 * v3Items().length); e.stopPropagation(); }; $('#v3X').onclick = v3Close;
  let drag3 = null;
  L.addEventListener('pointerdown', e => { e.stopPropagation(); if (V3.saving || !V3.vol || (e.button !== 0 && e.button !== 2)) return; stage.focus(); L.setPointerCapture(e.pointerId); if (G3.tool === 'af' && e.button === 0 && !e.shiftKey && !G3.busy) { const r = stage.getBoundingClientRect(), q = [e.clientX - r.left, e.clientY - r.top]; G3.tool = ''; g3Job(() => g3AF(q)); return; }
    if (G3.tool && e.button === 0 && !e.shiftKey && !G3.busy) { const r = stage.getBoundingClientRect(); G3.poly = [[e.clientX - r.left, e.clientY - r.top]]; return; } drag3 = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey }; });
  L.addEventListener('pointermove', e => { e.stopPropagation(); if (G3.poly) { const r = stage.getBoundingClientRect(); G3.poly.push([e.clientX - r.left, e.clientY - r.top]); draw(); return; } if (!drag3) return; const dx = e.clientX - drag3.x, dy = e.clientY - drag3.y; if (!dx && !dy) return; drag3.x = e.clientX; drag3.y = e.clientY; if (drag3.pan) { V3.px += dx / V3.zoom; V3.py += dy / V3.zoom; } else V3.R = v3Mul(v3Mul(v3Rx(dy * .008), v3Ry(dx * .008)), V3.R); quick(); draw(); });
  for (const t of ['pointerup', 'pointercancel']) L.addEventListener(t, e => { e.stopPropagation(); if (G3.poly) { const p = G3.poly, keep = G3.tool === 'keep'; G3.poly = null; if (t === 'pointerup' && p.length > 5) g3Job(() => g3Cut(p, keep)); draw(); return; } if (!drag3) return; const d = drag3; drag3 = null; V3.drag = false; if (t === 'pointerup' && !d.pan && G3.open && G3.lab && !G3.busy && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 3) { const r = stage.getBoundingClientRect(), k = g3Pick(e.clientX - r.left, e.clientY - r.top); if (k) { if (G3.sel.has(k[0])) G3.sel.delete(k[0]); else G3.sel.set(...k); g3Job(async () => g3State()); } } draw(); });
  L.addEventListener('wheel', e => { e.preventDefault(); e.stopPropagation(); if (V3.saving || !V3.vol) return; const r = stage.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, z = clamp(V3.zoom * Math.pow(1.0015, -clamp(e.deltaY * (e.deltaMode === 1 ? 33 : 1), -300, 300)), 1e-3, 1e3); V3.px += x / z - x / V3.zoom; V3.py += y / z - y / V3.zoom; V3.zoom = z; quick(); draw(); }, { passive: false });
  L.addEventListener('dblclick', e => { e.stopPropagation(); if (V3.vol && !V3.saving && !(G3.open && G3.lab) && !G3.tool) { v3Fit(); draw(); } }); L.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && V3.on && G3.tool) { G3.tool = ''; G3.poly = null; g3UI(); draw(); e.stopPropagation(); return; } if (e.key === 'Escape' && V3.on && !V3.saving && !document.querySelector('dialog[open]') && !e.target.closest('input[type=text]')) { v3Close(); e.stopPropagation(); } });
})();
