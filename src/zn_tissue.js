/* ================= Auto detection: the tissue inside a drawn area ================= */
// Part of Find cells. Without a drawn area nothing changes. With one, the tissue in it is found by contrast and shown, and only cells in that tissue are kept.
//   brightness: log2 of the baseline image (background subtracted), Gaussian of half a cell radius
//   texture:    log2 of the local contrast: (image smoothed by r/4) / (image smoothed by 1.2 r) - 1, root mean square over a Gaussian of r
// Threshold: Li's minimum cross entropy inside the area (skimage.filters.threshold_li), moved by the slider in factors of 2.
// Then the largest connected piece, holes filled. "Whole area" leaves the step out.
const TS = { by: 'auto', off: 0, left: [], gone: [], map: null, m: null, busy: false }; // left: found outside the tissue; gone: found cells that the user deleted
const TS_NAMES = { bright: 'Brightness', texture: 'Texture', all: 'Whole area' }, TS_START = { bright: 0, texture: -1 };
const TS_GAP = 1.15; // factors of 2 between tissue and background from which brightness is proposed; otherwise texture
const tsKey = () => [riStackKey(), RI.ch, SD.revision, RI.base?.join('-'), SD.area ? SD.area.join() : ''].join('|');
const tsFresh = () => !!TS.map && TS.map.h === S.h && TS.map.key === tsKey();
function tsLi(v) { // iterative Li threshold of values
  let lo = Infinity; for (const q of v) if (q < lo) lo = q;
  const n = v.length; let sum = 0; for (const q of v) sum += q - lo; const s = Float64Array.from(v).sort(), tol = Math.max(1e-6, (s[n - 1] - lo) / 1e4); let t = sum / n, was = -1;
  for (let k = 0; k < 200 && Math.abs(t - was) > tol; k++) {
    let a = 0, na = 0, b = 0, nb = 0; for (const q of s) { const u = q - lo; if (u > t) { a += u; na++; } else { b += u; nb++; } }
    was = t; if (!na || !nb || !b) break; const ma = a / na, mb = b / nb; t = (mb - ma) / (Math.log(mb) - Math.log(ma));
  }
  return t + lo;
}
function tsPiece(on, nx, ny) { // the largest connected piece (4 neighbors), holes filled
  const N = nx * ny, L = new Int32Array(N), st = new Int32Array(N); let best = 0, size = 0, k = 0;
  const flood = (i0, test, id, A) => { let p = 0, n = 0; st[p++] = i0; A[i0] = id; while (p) { const i = st[--p], x = i % nx; n++; for (const j of [x ? i - 1 : -1, x < nx - 1 ? i + 1 : -1, i - nx, i + nx]) if (j >= 0 && j < N && !A[j] && test(j)) { A[j] = id; st[p++] = j; } } return n; };
  for (let i = 0; i < N; i++) if (on[i] && !L[i]) { const n = flood(i, j => on[j], ++k, L); if (n > size) { size = n; best = k; } }
  const m = new Uint8Array(N); if (!best) return m; const out = new Int32Array(N), free = j => L[j] !== best;
  for (let x = 0; x < nx; x++) for (const i of [x, N - nx + x]) if (!out[i] && free(i)) flood(i, free, 1, out);
  for (let y = 0; y < ny; y++) for (const i of [y * nx, y * nx + nx - 1]) if (!out[i] && free(i)) flood(i, free, 1, out);
  for (let i = 0; i < N; i++) m[i] = out[i] ? 0 : 1; return m;
}
async function tsMake() { // the two pictures the threshold is set in; read once per area
  if (tsFresh()) return TS.map;
  const h = S.h, key0 = tsKey(), M = await sdMaps('Finding the tissue'), { nx, ny, b: B, ox, oy, px, base } = M, N = nx * ny, r = SD.rUm / px, inA = new Uint8Array(N);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) inA[y * nx + x] = sdInArea(ox + (x + .5) * B, oy + (y + .5) * B) && (!M.valid || M.valid[y * nx + x]) ? 1 : 0;
  // the background level that was subtracted from every frame: needed for true ratios
  const w = clamp(RI.ch, 0, h.nw - 1), t0 = sdFrames(h).bIdx[0] || 0, one = RI.stack && riStackOk() ? RI.stack.p[w][t0] : (await readSections(h, [h.sec(w, S.z, t0)]))[0], bg = sdPct(one, 2, new Uint32Array(65536));
  const raw = Float64Array.from(base, v => Math.max(v + bg, 1)), top = sdPct(base, 99), G = (a, s) => sdSmooth(a, nx, ny, s, M.valid);
  const [bs, rs, fine, wide] = await Promise.all([G(base, r / 2), G(raw, r / 2), G(raw, r / 4), G(raw, 1.2 * r)]), sq = new Float64Array(N);
  for (let i = 0; i < N; i++) { const c = fine[i] / wide[i] - 1; sq[i] = c * c; }
  const rough = await G(sq, r), F = { bright: Float64Array.from(bs, v => Math.log2(Math.max(v, .005 * top, 1e-3))), texture: Float64Array.from(rough, v => Math.log2(Math.sqrt(Math.max(v, 0)) + 1e-5)) }, li = {};
  for (const k in F) li[k] = tsLi(F[k].filter((v, i) => inA[i]));
  let a = 0, na = 0, b = 0, nb = 0; for (let i = 0; i < N; i++) if (inA[i]) { const v = Math.log2(rs[i]); if (F.bright[i] > li.bright) { a += v; na++; } else { b += v; nb++; } }
  if (S.h !== h) throw Error('the image changed');
  return TS.map = { h, key: tsKey(), nx, ny, b: B, ox, oy, inA, F, li, gap: na && nb ? a / na - b / nb : 0 };
}
const tsBy = () => TS.by !== 'auto' ? TS.by : TS.map && TS.map.gap >= TS_GAP ? 'bright' : 'texture';
function tsCut() { // the threshold: runs at every move of the slider
  const M = TS.map; if (!M) return; const by = tsBy(), N = M.nx * M.ny; let n = 0, all = 0;
  if (by === 'all') TS.m = M.inA; else { const f = M.F[by], t = M.li[by] + TS_START[by] + TS.off, on = new Uint8Array(N); for (let i = 0; i < N; i++) on[i] = M.inA[i] && f[i] > t ? 1 : 0; TS.m = tsPiece(on, M.nx, M.ny); }
  const p = new Path2D(), m = TS.m, W = M.nx; for (let i = 0; i < N; i++) { all += M.inA[i]; n += m[i]; }
  for (let y = 0; y <= M.ny; y++) for (let x = 0, s = -1; x <= W; x++) { const e = x < W && (y ? m[(y - 1) * W + x] : 0) !== (y < M.ny ? m[y * W + x] : 0); if (e && s < 0) s = x; if (!e && s >= 0) { p.moveTo(s, y); p.lineTo(x, y); s = -1; } }
  for (let x = 0; x <= W; x++) for (let y = 0, s = -1; y <= M.ny; y++) { const e = y < M.ny && (x ? m[y * W + x - 1] : 0) !== (x < W ? m[y * W + x] : 0); if (e && s < 0) s = y; if (!e && s >= 0) { p.moveTo(x, s); p.lineTo(x, y); s = -1; } }
  TS.path = p; TS.share = all ? n / all : 0;
}
function tsHas(x, y) { const M = TS.map, i = Math.floor((x - M.ox) / M.b), j = Math.floor((y - M.oy) / M.b); return i >= 0 && j >= 0 && i < M.nx && j < M.ny && !!TS.m[j * M.nx + i]; }
const tsNote = () => ({ by: tsBy(), threshold_steps_of_2: TS.off, share_of_area: Math.round(1000 * TS.share) / 1000 });
const tsText = t => t.by === 'all' ? '' : `, only in the tissue found in it by ${t.by === 'bright' ? 'brightness' : 'texture'} (threshold after Li${t.threshold_steps_of_2 ? `, moved by ${t.threshold_steps_of_2} factors of 2` : ''}; ${Math.round(100 * t.share_of_area)} % of the area; ${t.left_out} spots outside it left out)`;
const tsOn = () => !!SD.area && TS.by !== 'all';
async function tsReady() { if (!tsOn()) return null; await tsMake(); tsCut(); return tsNote(); } // for a search: the tissue it has to stay in, or null
async function tsRun() { // after an area was drawn: find the tissue and show it
  if (!tsOn() || TS.busy) return; const h = S.h; TS.busy = true; showBusy(true); tsUI();
  try { while (S.h === h && (RI.busy || PC.busy || SD.busy)) await new Promise(r => setTimeout(r, 100)); if (S.h !== h || !tsOn()) return; await tsMake(); tsCut(); }
  catch (e) { if (!/image changed/.test(e.message)) toast('Could not find the tissue: ' + e.message, 8000); }
  finally { TS.busy = false; showBusy(false); $('#riStatus').textContent = ''; riUI(); draw(); }
}
async function sdAgain() { // a setting was changed: search again when cells were found already, otherwise only show the tissue
  riSave(); const found = RI.rois.some(r => !r.bg && !sdMine(r)); if (!found || !SD.like && RI.rois.some(sdMine)) { sdUI(); draw(); if (tsOn() && !tsFresh()) await tsRun(); return; } // never replace the user's own regions unasked
  const h = S.h, n = SD.waits = (SD.waits || 0) + 1; while (S.h === h && n === SD.waits && (SD.busy || RI.busy || PC.busy || TS.busy)) await new Promise(r => setTimeout(r, 100)); // after a measurement that is running
  if (S.h === h && n === SD.waits) await sdDetect(true);
}
// a found cell that the user deletes does not come back with the next search
function tsGone(r) { if (!r.bg && (!sdMine(r) || r.src?.by.some(b => SD_WAYS.includes(b)))) TS.gone.push([r.cx, r.cy, sdSize(r)].map(v => Math.round(v * 10) / 10)); }
const tsWasGone = (x, y) => TS.gone.some(g => Math.hypot(x - g[0], y - g[1]) < g[2]);
function tsReset() { TS.by = 'auto'; TS.off = 0; TS.left = []; TS.gone = []; }
function tsLoad(st) { // from the record of this image
  const d = st.detection || {}; if (TS_NAMES[d.tissue_by]) TS.by = d.tissue_by; TS.off = clamp(+d.tissue_steps_of_2 || 0, -3, 3);
  if (Array.isArray(st.deleted_spots)) TS.gone = st.deleted_spots.filter(g => Array.isArray(g) && g.length === 3 && g.every(Number.isFinite));
}
function tsPaint(g, k, tx, ty) {
  if (!tsOn() || !tsFresh() || !TS.path || tsBy() === 'all') return; const M = TS.map, [mx, my] = mcAt(S.t), q = new Path2D(); q.addPath(TS.path, new DOMMatrix([M.b * k, 0, 0, M.b * k, (M.ox + mx) * k + tx, (M.oy + my) * k + ty]));
  g.save(); g.lineCap = 'round'; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke(q); g.lineWidth = 2; g.strokeStyle = '#35e0ff'; g.stroke(q);
  g.setLineDash([3, 3]); g.lineWidth = 1.5; g.strokeStyle = '#fff'; for (const [x, y, r] of TS.left) { g.beginPath(); g.arc((x + mx) * k + tx, (y + my) * k + ty, r * k, 0, 7); g.stroke(); } g.restore();
}
function tsUI() {
  const box = $('#tsBox'); if (!box) return; const n = TS.gone.length, ok = tsOn() && tsFresh(), by = SD.area && TS.by === 'auto' && !ok ? '' : tsBy(), wait = TS.busy || SD.busy; box.hidden = !SD.area;
  for (const b of document.querySelectorAll('[data-tissue]')) { const on = b.dataset.tissue === by; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.disabled = wait; }
  $('#tsSlide').hidden = !ok; $('#tsOff').disabled = wait; if (document.activeElement !== $('#tsOff')) $('#tsOff').value = TS.off;
  const t = TS.busy ? 'Finding the tissue…' : ok ? `Blue line: the tissue found, ${Math.round(100 * TS.share)} % of the area.` : ''; $('#tsShare').textContent = t; $('#tsShare').hidden = !t;
  $('#tsLeft').textContent = `Dashed: ${TS.left.length} found outside it, left out.`; $('#tsLeft').hidden = !ok || !TS.left.length;
  { const c = $('#sdC'); if (c) { if (document.activeElement !== c) c.value = SD.cUm || ''; c.disabled = wait; } }
  $('#tsGone').hidden = !n; $('#tsGoneN').textContent = n > 1 ? `${n} deleted cells stay out` : '1 deleted cell stays out'; $('#tsBack').disabled = wait;
}
function tsBuild() { // called by zn_pages.js, when the page is laid out: one panel, in the order in which one gives the program more to go by
  const det = $('#znDetect'), size = $('#sdR').closest('.pcrow'), say = znNew('div', 'dim', 'Not right yet? Tell it more. After every change the search runs again; then delete what is wrong and draw what is missing.'), box = znNew('div'), gone = znNew('div', 'pcrow'); say.id = 'tsSay'; box.id = 'tsBox'; gone.id = 'tsGone';
  box.innerHTML = `<div class="pcrow"><span title="How the tissue is told from what surrounds it, inside the area you drew">Edge by</span><div class="tsBy" role="group" aria-label="Edge by"><button type="button" data-tissue="bright" title="The tissue is brighter than what surrounds it">Brightness</button><button type="button" data-tissue="texture" title="The tissue has more detail than what surrounds it, also when the background is bright">Texture</button><button type="button" data-tissue="all" title="The whole area is tissue">Whole area</button></div></div>
    <div class="pcrow" id="tsSlide"><span>Looser</span><input type="range" id="tsOff" min="-3" max="3" step="0.1" aria-label="Edge of the tissue: looser or tighter" title="Double-click: back to the automatic edge"><span>Tighter</span></div><div class="dim" id="tsShare"></div><div class="dim" id="tsLeft"></div>`;
  gone.innerHTML = '<span id="tsGoneN"></span><button type="button" id="tsBack" title="Let the search find them again">Bring back</button>';
  size.querySelector('span').textContent = 'Search radius'; size.title = 'How large the bright spots are that the search looks for. Glow makes a cell look larger than it is, so a value above its real radius often works better; too small finds noise and the same cell twice.';
  const circ = znNew('div', 'pcrow'); circ.innerHTML = '<span>Circle radius</span><input type="number" id="sdC" min="0.5" max="30" step="0.1" placeholder="auto"><span>µm</span>'; circ.title = 'How large the regions are that are drawn and measured: the real size of a cell. It does not change which cells are found, unless they are far smaller or larger than what is searched for. Automatic: as large as each spot, or like your own regions.'; size.after(circ);
  pdCircle(circ); det.querySelector('h4').after(say, $('#sdRow2'), box, size, circ, document.querySelector('.pdSize'), $('#sdLookRow'), $('#sdSlide'), $('#sdLikeRow'), gone, $('#sdCmpRow'));
  for (const b of box.querySelectorAll('[data-tissue]')) b.onclick = () => { TS.by = b.dataset.tissue; TS.off = 0; TS.left = []; if (tsFresh()) tsCut(); sdAgain(); };
  const o = $('#tsOff'); o.oninput = () => { TS.off = +o.value; TS.left = []; tsCut(); tsUI(); draw(); }; o.onchange = () => { o.blur(); sdAgain(); }; o.ondblclick = () => { TS.off = 0; o.blur(); tsCut(); sdAgain(); };
  $('#tsBack').onclick = () => { TS.gone = []; sdAgain(); };
}
