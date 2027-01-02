/* ================= projection (max / average over chosen sections) and crop-to-new-file ================= */
const PC = {
  mode: store.get('projMode', 'max') === 'avg' ? 'avg' : 'max', z0: 0, z1: 0,
  crop: null, // { cx, cy, w, h, ang }  center, size (image pixels) and clockwise turn (degrees)
  fixed: store.get('cropFixed', true) !== false, fw: clamp(+store.get('cropW', 150) || 150, 2, 20000), fh: clamp(+store.get('cropH', 250) || 250, 2, 20000),
  ang: 0, busy: false, act: null,
};
function pcReset(h) { PC.z0 = 0; PC.z1 = h.nz - 1; PC.t0 = 0; PC.t1 = h.nt - 1; PC.crop = null; PC.act = null; PC.track = null; PC.fix = false; PC.lock = false; $('#trkCh').dataset.sig = ''; pcTrackRestore(h); pcUI(); }
const pcPartial = () => !!S.h && (PC.z0 > 0 || PC.z1 < S.h.nz - 1);
const pcRangeText = () => `${PC.z0 + 1}–${PC.z1 + 1}`;
const pcProjName = () => (PC.mode === 'avg' ? 'Average' : 'Max') + ' projection' + (pcPartial() ? ' of Z ' + pcRangeText() : '');
const pcTag = () => (PC.mode === 'avg' ? 'AVG' : 'MAX') + (pcPartial() ? `_z${PC.z0 + 1}-${PC.z1 + 1}` : '');
async function projectSections(h, w, t, mode, z0, z1) {
  // average: sum of the sections / their number (rounded for whole numbers); maximum: the largest value at each x, y
  const n = h.nx * h.ny, isInt = h.px.name !== 'float32';
  let out = null, sum = null, cnt = 0;
  const chunk = Math.max(1, Math.floor(96e6 / h.planeBytes));
  for (let za = z0; za <= z1; za += chunk) {
    const zs = [];
    for (let z = za; z <= Math.min(z1, za + chunk - 1); z++) zs.push(h.sec(w, z, t));
    const arrs = await readSections(h, zs);
    for (const a of arrs) {
      cnt++;
      if (mode === 'avg') {
        if (!sum) sum = new Float64Array(n);
        for (let i = 0; i < n; i++) sum[i] += a[i];
      } else if (!out) {
        out = new h.px.arr(n);
        out.set(a);
      } else for (let i = 0; i < n; i++) if (a[i] > out[i]) out[i] = a[i];
    }
  }
  if (mode === 'avg') {
    out = new h.px.arr(n);
    if (isInt) for (let i = 0; i < n; i++) out[i] = Math.round(sum[i] / cnt);
    else for (let i = 0; i < n; i++) out[i] = sum[i] / cnt;
  }
  return out;
}
function pcSetView(v) { // 'off' | 'max' | 'avg'
  if (!S.h) return; v3Close();
  if (v === 'off') S.proj = false;
  else { if (S.h.nz < 2) return; PC.mode = v; store.set('projMode', v); S.proj = true; }
  updateNavUI(); refresh(); riSourceChanged();
}
const pcRangeStr = (a, b) => a === b ? String(a + 1) : `${a + 1}-${b + 1}`;
function pcParseRange(text, n) { // "3-11", "3 to 11", "3:11" or just "7"  ->  [first, last] counting from 0, or null
  const m = String(text).trim().match(/^(\d+)(?:\s*(?:-|–|—|:|,|to|\s)\s*(\d+))?$/i); if (!m) return null;
  let a = +m[1], b = m[2] === undefined ? a : +m[2]; if (a < 1 || b < 1) return null; if (b < a) [a, b] = [b, a];
  return [clamp(a, 1, n) - 1, clamp(b, 1, n) - 1];
}
const pcTPartial = () => !!S.h && S.h.nt > 1 && (PC.t0 > 0 || PC.t1 < S.h.nt - 1);
function pcSetTRange(t0, t1) { // which time points are saved (TIFF stacks and movies)
  const h = S.h; if (!h) return;
  t0 = clamp(Math.round(t0) || 0, 0, h.nt - 1); t1 = clamp(Math.round(t1) || 0, 0, h.nt - 1); if (t1 < t0) [t0, t1] = [t1, t0];
  PC.t0 = t0; PC.t1 = t1;
}
function pcSetRange(z0, z1) {
  const h = S.h; if (!h) return;
  z0 = clamp(Math.round(z0) || 0, 0, h.nz - 1); z1 = clamp(Math.round(z1) || 0, 0, h.nz - 1); if (z1 < z0) [z0, z1] = [z1, z0];
  if (z0 === PC.z0 && z1 === PC.z1) { pcUI(); return; }
  PC.z0 = z0; PC.z1 = z1; updateNavUI(); if (S.proj) { refresh(); riSourceChanged(); } else riSave();
}
/* ---------- crop box geometry ---------- */
const pcNormAng = a => { a = ((a % 360) + 540) % 360 - 180; return Math.round(a * 2) / 2 === -180 ? 180 : Math.round(a * 2) / 2; };
function pcSnap(c) { // keep the center on the image; with no turn, line the box up with whole pixels so values are copied exactly
  const h = S.h; c.cx = clamp(c.cx, 0, h.nx); c.cy = clamp(c.cy, 0, h.ny);
  if (c.ang % 90 === 0) { const q = Math.abs(c.ang) === 90, w = q ? c.h : c.w, hh = q ? c.w : c.h; c.cx = Math.round(c.cx - w / 2) + w / 2; c.cy = Math.round(c.cy - hh / 2) + hh / 2; } // quarter turns stay on whole pixels: exact copy
  return c;
}
function pcCorner(c, u, v) { const t = c.ang * Math.PI / 180, cs = Math.cos(t), sn = Math.sin(t); return [c.cx + u * cs - v * sn, c.cy + u * sn + v * cs]; }
function pcLocal(c, x, y) { const t = c.ang * Math.PI / 180, cs = Math.cos(t), sn = Math.sin(t), dx = x - c.cx, dy = y - c.cy; return [dx * cs + dy * sn, -dx * sn + dy * cs]; }
const pcLive = () => (PC.act && PC.act.rect) || PC.crop;
function pcHandle(c) { const k = S.view.scale, [x, y] = pcCorner(c, 0, -c.h / 2 - 24 / k); return [x * k + S.view.ox, y * k + S.view.oy]; }
function pcGrip(c) { const k = S.view.scale, [x, y] = pcCorner(c, c.w / 2, c.h / 2); return [x * k + S.view.ox, y * k + S.view.oy]; } // bottom right corner: drag to resize
function pcDrawScreen() {
  pcSyncTrack();
  const c = pcLive(); if (!c || !S.h) { pcPreview(); return; }
  const k = S.view.scale, h = S.h, P = (u, v) => { const [x, y] = pcCorner(c, u, v); return [x * k + S.view.ox, y * k + S.view.oy]; };
  const q = [P(-c.w / 2, -c.h / 2), P(c.w / 2, -c.h / 2), P(c.w / 2, c.h / 2), P(-c.w / 2, c.h / 2)];
  const box = () => { ctx.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) ctx.lineTo(q[i][0], q[i][1]); ctx.closePath(); };
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.rect(S.view.ox, S.view.oy, h.nx * k, h.ny * k); box(); ctx.fill('evenodd');
  ctx.beginPath(); box(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.stroke(); ctx.lineWidth = 1; ctx.setLineDash([5, 4]); ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.setLineDash([]);
  // the top edge is solid, with a handle for turning the box
  const top = P(0, -c.h / 2), [hx, hy] = pcHandle(c);
  ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); ctx.lineTo(q[1][0], q[1][1]); ctx.lineWidth = 2.5; ctx.strokeStyle = '#ffe14a'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.lineTo(hx, hy); ctx.lineWidth = 1.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(hx, hy, 6, 0, 7); ctx.fillStyle = '#ffe14a'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = '#000'; ctx.stroke();
  if (!PC.fixed && !(PC.act && PC.act.draw)) { // resize grip (Any size boxes): a small triangle in the bottom right corner
    const s = Math.min(14 / k, c.w / 2, c.h / 2), g0 = P(c.w / 2, c.h / 2), g1 = P(c.w / 2 - s, c.h / 2), g2 = P(c.w / 2, c.h / 2 - s);
    ctx.beginPath(); ctx.moveTo(g0[0], g0[1]); ctx.lineTo(g1[0], g1[1]); ctx.lineTo(g2[0], g2[1]); ctx.closePath(); ctx.fillStyle = '#ffe14a'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = '#000'; ctx.stroke();
  }
  ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif'; ctx.textBaseline = 'alphabetic';
  const lab = `${c.w} × ${c.h} px` + (c.ang ? `  ${c.ang}°` : '') + '   top ▲';
  const lx = Math.min(...q.map(p => p[0])), ly = Math.max(...q.map(p => p[1])) + 16;
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(lab, lx, ly); ctx.fillStyle = '#fff'; ctx.fillText(lab, lx, ly);
  ctx.restore();
  pcPreview();
}
stage.addEventListener('pointermove', e => { // show a resize cursor over the grip
  if (A.tool !== 'crop' || PC.act || !S.h) return; if (!PC.crop || PC.fixed || pcViewLocked()) { if (stage.style.cursor === 'nwse-resize') stage.style.cursor = 'crosshair'; return; }
  const r = stage.getBoundingClientRect(), [gx, gy] = pcGrip(PC.crop), over = Math.hypot(e.clientX - r.left - gx, e.clientY - r.top - gy) <= 12;
  stage.style.cursor = over ? 'nwse-resize' : 'crosshair';
});
/* mouse: called from annDown/annMove/annUp when the crop tool is active */
function pcDown(e, p) {
  const h = S.h, c = PC.crop, inImg = p.x >= 0 && p.y >= 0 && p.x <= h.nx && p.y <= h.ny;
  if (c) {
    const [hx, hy] = pcHandle(c);
    const [gx, gy] = pcGrip(c);
    if (Math.hypot(p.sx - hx, p.sy - hy) <= 10) PC.act = { rot: true, rect: Object.assign({}, c) };
    else if (!PC.fixed && Math.hypot(p.sx - gx, p.sy - gy) <= 12) { const [ax, ay] = pcCorner(c, -c.w / 2, -c.h / 2); PC.act = { size: true, ax, ay, w0: c.w, h0: c.h, rect: Object.assign({}, c) }; }
    else { const [u, v] = pcLocal(c, p.x, p.y); if (Math.abs(u) <= c.w / 2 && Math.abs(v) <= c.h / 2) PC.act = { move: true, x0: p.x, y0: p.y, orig: c, rect: Object.assign({}, c) }; }
  }
  if (!PC.act) {
    if (PC.track && !PC.fix) { toast('This box is following a cell. Drag inside it or turn it to re-frame the cell; use "Stop following" to pick another cell.', 6000); return true; }
    if (!inImg) return false;
    if (PC.fixed) { const r = pcSnap({ cx: p.x, cy: p.y, w: PC.fw, h: PC.fh, ang: PC.ang }); PC.act = { move: true, placed: true, x0: p.x, y0: p.y, orig: r, rect: r }; }
    else { const ix = Math.round(p.x), iy = Math.round(p.y); PC.act = { draw: true, x0: ix, y0: iy, rect: null }; }
  }
  stage.focus(); stage.setPointerCapture(e.pointerId); pcUI(); draw(); return true;
}
function pcMove(e, p) {
  const a = PC.act, h = S.h; if (!a) return false;
  if (a.rot) { let ang = Math.atan2(p.y - a.rect.cy, p.x - a.rect.cx) * 180 / Math.PI + 90; if (e.shiftKey) ang = Math.round(ang / 15) * 15; a.rect.ang = pcNormAng(ang); }
  else if (a.size) { // the top left corner stays where it is; Shift keeps the proportions
    const A0 = { cx: a.ax, cy: a.ay, ang: a.rect.ang }; let [u, v] = pcLocal(A0, p.x, p.y), w, hh;
    if (e.shiftKey) { const sc = Math.max(u / a.w0, v / a.h0, 0); w = Math.round(a.w0 * sc); hh = Math.round(a.h0 * sc); } else { w = Math.round(u); hh = Math.round(v); }
    w = clamp(w, 2, 20000); hh = clamp(hh, 2, 20000); const [cx, cy] = pcCorner(A0, w / 2, hh / 2);
    a.rect = { cx, cy, w, h: hh, ang: a.rect.ang };
  }
  else if (a.move) { const o = a.orig; a.rect = pcSnap({ cx: o.cx + p.x - a.x0, cy: o.cy + p.y - a.y0, w: o.w, h: o.h, ang: o.ang }); }
  else {
    let x1 = clamp(Math.round(p.x), 0, h.nx), y1 = clamp(Math.round(p.y), 0, h.ny);
    if (e.shiftKey) { const s = Math.min(Math.abs(x1 - a.x0), Math.abs(y1 - a.y0)); x1 = a.x0 + Math.sign(x1 - a.x0) * s; y1 = a.y0 + Math.sign(y1 - a.y0) * s; }
    const w = Math.abs(x1 - a.x0), hh = Math.abs(y1 - a.y0);
    a.rect = w >= 2 && hh >= 2 ? { cx: (a.x0 + x1) / 2, cy: (a.y0 + y1) / 2, w, h: hh, ang: 0 } : null;
  }
  pcUI(); draw(); return true;
}
function pcUp() {
  const a = PC.act; if (!a) return false; PC.act = null;
  if (a.rect) { PC.crop = pcSnap(a.rect); PC.ang = PC.crop.ang; pcTrackReframe(); } else if (a.draw) PC.crop = null;
  pcUI(); draw(); return true;
}
function pcSetAngle(a) { PC.ang = pcNormAng(+a || 0); if (PC.crop) { PC.crop.ang = PC.ang; pcSnap(PC.crop); pcTrackReframe(); } pcUI(); draw(); }
function pcSetFixed(w, hh) {
  PC.fw = clamp(Math.round(w) || 150, 2, 20000); PC.fh = clamp(Math.round(hh) || 250, 2, 20000); store.set('cropW', PC.fw); store.set('cropH', PC.fh);
  if (PC.fixed && PC.crop) { PC.crop.w = PC.fw; PC.crop.h = PC.fh; pcSnap(PC.crop); }
  pcUI(); draw();
}
function pcClearCrop() { PC.crop = null; PC.act = null; if (PC.track) { PC.track = null; pcTrackStore(); } PC.fix = false; PC.lock = false; pcUI(); draw(); }
/* ---------- taking the box out of a plane ---------- */
function pcFullRect(h) { return { cx: h.nx / 2, cy: h.ny / 2, w: h.nx, h: h.ny, ang: 0 }; }
function cropPlane(h, a, r, outW, outH) {
  // -> typed array, top row first; outW/outH smaller than the box gives a quick preview
  const W = outW || r.w,
    H = outH || r.h,
    out = new h.px.arr(W * H),
    nx = h.nx,
    ny = h.ny,
    isInt = h.px.name !== 'float32';
  const x0 = r.cx - r.w / 2, y0 = r.cy - r.h / 2;
  if (r.ang === 0 && W === r.w && H === r.h && Number.isInteger(x0) && Number.isInteger(y0)) {
    // exact copy
    for (let y = 0; y < H; y++) {
      const yy = y0 + y;
      if (yy < 0 || yy >= ny) continue;
      const sy = h.flipY ? ny - 1 - yy : yy, xa = Math.max(0, x0), xb = Math.min(nx, x0 + W);
      if (xb <= xa) continue;
      out.set(a.subarray(sy * nx + xa, sy * nx + xb), y * W + (xa - x0));
    }
    return out;
  }
  // turned box: bilinear interpolation between the four pixels around each point
  const t = r.ang * Math.PI / 180,
    cs = Math.cos(t),
    sn = Math.sin(t),
    fx = r.w / W,
    fy = r.h / H,
    quick = W !== r.w || H !== r.h;
  for (let j = 0; j < H; j++) {
    const v = (j + .5) * fy - r.h / 2;
    for (let i = 0; i < W; i++) {
      const u = (i + .5) * fx - r.w / 2, x = r.cx + u * cs - v * sn - .5, y = r.cy + u * sn + v * cs - .5;
      if (x < -.5 || y < -.5 || x > nx - .5 || y > ny - .5) continue;
      if (quick) {
        const xi = clamp(Math.round(x), 0, nx - 1), yi = clamp(Math.round(y), 0, ny - 1);
        out[j * W + i] = a[(h.flipY ? ny - 1 - yi : yi) * nx + xi];
        continue;
      }
      const xa = clamp(Math.floor(x), 0, nx - 1),
        xb = Math.min(nx - 1, xa + 1),
        ya = clamp(Math.floor(y), 0, ny - 1),
        yb = Math.min(ny - 1, ya + 1);
      const wx = clamp(x - xa, 0, 1),
        wy = clamp(y - ya, 0, 1),
        ra = (h.flipY ? ny - 1 - ya : ya) * nx,
        rb = (h.flipY ? ny - 1 - yb : yb) * nx;
      const val = (a[ra + xa] * (1 - wx) + a[ra + xb] * wx) * (1 - wy) + (a[rb + xa] * (1 - wx) + a[rb + xb] * wx) * wy;
      out[j * W + i] = isInt ? Math.round(val) : val;
    }
  }
  return out;
}
/* scale raw values to 0-255 exactly as the screen does, and add them into an RGB buffer (stride 3 or 4) */
function pcAddColor(dst, stride, a, c, colorName) {
  // display only: 255 (value - min) / (max - min), cut to 0-255, times the channel color, colors added
  const [cr, cg, cb] = rgbOf(colorName), tone = toneOf(c), lo = c.min, sc = 255 / Math.max(c.max - c.min, 1e-12);
  for (let i = 0, j = 0; i < a.length; i++, j += stride) {
    let v = (a[i] - lo) * sc;
    if (v <= 0) continue;
    if (v > 255) v = 255; else if (tone) v = tone(v);
    dst[j] = Math.min(255, dst[j] + (v * cr | 0));
    dst[j + 1] = Math.min(255, dst[j + 1] + (v * cg | 0));
    dst[j + 2] = Math.min(255, dst[j + 2] + (v * cb | 0));
  }
}
function pcGray(a, c) {
  const out = new Uint8Array(a.length), tone = toneOf(c), lo = c.min, sc = 255 / Math.max(c.max - c.min, 1e-12);
  for (let i = 0; i < a.length; i++) {
    const v = (a[i] - lo) * sc;
    out[i] = v <= 0 ? 0 : v >= 255 ? 255 : tone ? tone(v) : v;
  }
  return out;
}
function pcPreview() {
  const cv = $('#cropPrev'); if (!cv) return;
  const c = pcLive(), h = S.h;
  if (!c || !h || !S.planes) { cv.style.display = 'none'; return; }
  const f = Math.min(1, 264 / c.w, 220 / c.h), W = Math.max(1, Math.round(c.w * f)), H = Math.max(1, Math.round(c.h * f));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d'), im = g.createImageData(W, H), d = im.data;
  for (const ch of S.ch) { const a = S.planes[ch.i]; if (!ch.on || !a) continue; pcAddColor(d, 4, cropPlane(h, a, c, W, H), ch, ch.color); }
  for (let j = 3; j < d.length; j += 4) d[j] = 255;
  g.putImageData(im, 0, 0); cv.style.display = 'block';
}
function pcUI() {
  if (!$('#pcSec')) return;
  pcSyncTrack(); pcFollowUI();
  const h = S.h, on = !!h;
  document.querySelectorAll('#projBtns button').forEach(b => { const v = b.dataset.proj; b.classList.toggle('on', on && (S.proj ? v === PC.mode : v === 'off')); b.disabled = !on || (v !== 'off' && h.nz < 2); });
  for (const id of ['#pzR', '#pzAll']) $(id).disabled = !on || h.nz < 2;
  $('#cropClear').disabled = $('#cropClear2').disabled = !PC.crop;
  // crop options (shared by the toolbar pop-up)
  document.querySelectorAll('input[name=cropMode]').forEach(r => r.checked = (r.value === 'fixed') === PC.fixed);
  if (document.activeElement !== $('#cfw')) $('#cfw').value = PC.fw; if (document.activeElement !== $('#cfh')) $('#cfh').value = PC.fh;
  $('#cfw').disabled = $('#cfh').disabled = $('#cfSwap').disabled = !PC.fixed;
  const c = pcLive();
  if (document.activeElement !== $('#cAng')) $('#cAng').value = c ? c.ang : PC.ang;
  $('#mvBtn').disabled = $('#expBtn').disabled = $('#cropSave').disabled = !NATIVE || PC.busy || !on || !S.openNode || !S.openNode.src.path;
  if (!on) { $('#cropInfo').textContent = ''; return; }
  if (document.activeElement !== $('#pzR')) $('#pzR').value = pcRangeStr(PC.z0, PC.z1);
  pdSync(); $('#pzN').textContent = 'of ' + h.nz; $('#projBtns').hidden = $('#pzR').parentElement.hidden = h.nz < 2; $('#pcTitle').textContent = document.body.dataset.ws === 'tracking' ? 'Follow a cell' : h.nz > 1 ? 'Projection & crop' : 'Crop';
  $('#cropPut').hidden = !!PC.crop; $('#cropClear').hidden = !PC.crop; $('#cropPut').classList.toggle('primary', document.body.dataset.ws === 'tracking' && A.tool !== 'crop'); $('#cropPut').classList.toggle('on', A.tool === 'crop');
  $('#cropInfo').textContent = c ? `Crop box ${c.w} × ${c.h} px` + (h.dx > 0 ? ` (${(c.w * h.dx).toFixed(1)} × ${(c.h * (h.dy || h.dx)).toFixed(1)} µm)` : '') + (c.ang ? `, turned ${c.ang}°` : '') + '. This is how it will be saved:'
    : PC.fixed ? `${A.tool === 'crop' ? 'Click a cell in the image' : 'Place a crop box on a cell'} (${PC.fw} × ${PC.fh} px).${document.body.dataset.ws === 'tracking' && h.nt > 1 ? ' ZN Viewer can then follow the cell through time and hold it still.' : ''}` : A.tool === 'crop' ? 'Drag a box in the image.' : 'No crop box.';
}
/* ---------- write TIFF files ---------- */
function tiffHeader(o) {
  // o: w,h,bytes,sf,rgb,nc,nz,nt, then either {ij:true,dx,dy,dz,ranges,colors} (ImageJ hyperstack) or {dpi} (plain picture); info: extra description lines
  const N = (o.rgb ? 1 : o.nc) * o.nz * o.nt,
    spp = o.rgb ? 3 : 1,
    planeBytes = o.w * o.h * o.bytes * spp,
    enc = new TextEncoder();
  let d = '';
  if (o.ij) {
    d = 'ImageJ=1.54f\n';
    if (N > 1) d += `images=${N}\n`;
    if (o.nc > 1) d += `channels=${o.nc}\n`;
    if (o.nz > 1) d += `slices=${o.nz}\n`;
    if (o.nt > 1) d += `frames=${o.nt}\n`;
    if (N > 1) d += 'hyperstack=true\n';
    if (o.nc > 1) d += 'mode=composite\n';
    if (o.dx > 0) d += 'unit=micron\n';
    if (o.nz > 1 && o.dz > 0) d += `spacing=${+o.dz.toPrecision(8)}\n`;
    if (o.nt > 1 && o.fint > 0) d += `finterval=${+o.fint.toPrecision(8)}\n`;
    d += 'loop=false\n';
  }
  d += (o.info || []).join('\n') + '\n' + (o.record ? 'ZNRecord=' + o.record + '\n' : ''); // one line of ASCII JSON, see record.js
  const desc = enc.encode(d + '\0');
  let md = null, mdCounts = [];
  if (o.ij && o.colors) {
    // ImageJ metadata: display ranges + one color table per channel
    const it = o.infoText || 'written by ZN Viewer';
    mdCounts = [28, it.length * 2, o.nc * 16, ...o.colors.map(() => 768)];
    md = new DataView(new ArrayBuffer(mdCounts.reduce((a, b) => a + b, 0)));
    md.setUint32(0, 0x494a494a, true);
    md.setUint32(4, 0x696e666f, true);
    md.setUint32(8, 1, true);
    md.setUint32(12, 0x72616e67, true);
    md.setUint32(16, 1, true);
    md.setUint32(20, 0x6c757473, true);
    md.setUint32(24, o.nc, true);
    let q = 28;
    for (let i = 0; i < it.length; i++, q += 2) md.setUint16(q, it.charCodeAt(i), true);
    for (const [a, b] of o.ranges) {
      md.setFloat64(q, a, true);
      md.setFloat64(q + 8, b, true);
      q += 16;
    }
    for (const [k, col] of o.colors.entries()) { const tone = o.tones && o.tones[k]; // ImageJ keeps a gamma in the color table
      for (let ch = 0; ch < 3; ch++) for (let i = 0; i < 256; i++) md.setUint8(q + ch * 256 + i, Math.round((tone ? tone(i) : i) * col[ch]));
      q += 768;
    }
  }
  const res = o.ij ? o.dx > 0 : true, mdLen = md ? md.byteLength : 0;
  const cmap = !!(o.ij && o.colors && o.nc === 1 && !o.rgb); // one channel: ImageJ takes its color from a ColorMap tag, not from the per-channel tables
  const nTags = 11 + (res ? 3 : 0), nTagsFirst = nTags + 1 + (md ? 2 : 0) + (cmap ? 1 : 0);
  const ifdSize = n => 2 + n * 12 + 4, pad = v => v + (v & 1);
  let off = 8 + ifdSize(nTagsFirst);
  const offDesc = off;
  off = pad(off + desc.length);
  const offRes = off;
  off += res ? 16 : 0;
  const offBps = off;
  off += o.rgb ? 6 : 0;
  off = pad(off);
  const offCmap = off;
  off += cmap ? 1536 : 0;
  const offCounts = off;
  off += mdCounts.length * 4;
  const offMd = off;
  off = pad(off + mdLen);
  const offIfds = off;
  off += (N - 1) * ifdSize(nTags);
  const offData = off;
  if (offData + N * planeBytes > 4294967000) throw new Error('the result would be larger than 4 GB, which a TIFF file cannot hold — choose a smaller crop or fewer sections');
  const dv = new DataView(new ArrayBuffer(offData)), u8 = new Uint8Array(dv.buffer);
  dv.setUint16(0, 0x4949, true);
  dv.setUint16(2, 42, true);
  dv.setUint32(4, 8, true);
  u8.set(desc, offDesc);
  if (md) u8.set(new Uint8Array(md.buffer), offMd);
  mdCounts.forEach((c, i) => dv.setUint32(offCounts + i * 4, c, true));
  if (cmap) for (let ch = 0; ch < 3; ch++) for (let i = 0; i < 256; i++) dv.setUint16(offCmap + (ch * 256 + i) * 2, Math.round((o.tones && o.tones[0] ? o.tones[0](i) : i) * o.colors[0][ch]) * 257, true);
  if (o.rgb) for (let i = 0; i < 3; i++) dv.setUint16(offBps + i * 2, 8, true);
  if (res) {
    if (o.ij) {
      dv.setUint32(offRes, Math.round(1e6 / o.dx), true);
      dv.setUint32(offRes + 4, 1e6, true);
      dv.setUint32(offRes + 8, Math.round(1e6 / (o.dy || o.dx)), true);
      dv.setUint32(offRes + 12, 1e6, true);
    } else {
      dv.setUint32(offRes, o.dpi || 300, true);
      dv.setUint32(offRes + 4, 1, true);
      dv.setUint32(offRes + 8, o.dpi || 300, true);
      dv.setUint32(offRes + 12, 1, true);
    }
  }
  for (let i = 0; i < N; i++) {
    const first = i === 0;
    let p = first ? 8 : offIfds + (i - 1) * ifdSize(nTags);
    dv.setUint16(p, first ? nTagsFirst : nTags, true);
    p += 2;
    const tag = (t, type, count, val) => {
      dv.setUint16(p, t, true);
      dv.setUint16(p + 2, type, true);
      dv.setUint32(p + 4, count, true);
      if (type === 3 && count === 1) dv.setUint16(p + 8, val, true);
      else dv.setUint32(p + 8, val, true);
      p += 12;
    };
    tag(256, 4, 1, o.w);
    tag(257, 4, 1, o.h);
    if (o.rgb) tag(258, 3, 3, offBps);
    else tag(258, 3, 1, o.bytes * 8);
    tag(259, 3, 1, 1);
    tag(262, 3, 1, o.rgb ? 2 : 1);
    if (first) tag(270, 2, desc.length, offDesc);
    tag(273, 4, 1, offData + i * planeBytes);
    tag(277, 3, 1, spp);
    tag(278, 4, 1, o.h);
    tag(279, 4, 1, planeBytes);
    if (res) {
      tag(282, 5, 1, offRes);
      tag(283, 5, 1, offRes + 8);
    }
    tag(284, 3, 1, 1);
    if (res) tag(296, 3, 1, o.ij ? 1 : 2);
    if (first && cmap) tag(320, 3, 768, offCmap);
    tag(339, 3, 1, o.sf);
    if (first && md) {
      tag(50838, 4, mdCounts.length, offCounts);
      tag(50839, 1, mdLen, offMd);
    }
    dv.setUint32(p, i < N - 1 ? offIfds + i * ifdSize(nTags) : 0, true);
  }
  return u8;
}
/* ---------- the Save as TIFF dialog ---------- */
const XD = { colors: [] };
function chanDesc(c, i, of) { // e.g. "Ch1 — 523 nm FITC / GFP", "Ch2 — POL (transmitted light)"
  if (c.name && ((of?.kind ? of : S.h)?.named || /^(czi|nd2|lif)$/.test((of?.kind ? of : S.h)?.kind))) return 'Ch' + (i + 1) + ' — ' + c.name + (c.w > 0 && !c.name.includes(String(c.w)) ? ' (' + c.w + ' nm)' : '');
  const what = c.w > 0 ? `${c.w} nm ${dyeName(c.w)}`.trim() : c.w < 0 ? 'POL (transmitted light)' : (/^c(h)?\s*\d+$/i.test(c.label) ? '' : c.label);
  return 'Ch' + (i + 1) + (what ? ' — ' + what : '');
}
function xdDefaultColors() { const mag = $('#xdMag').checked; XD.colors = S.ch.map(c => mag && nearestColor(...rgbOf(c.color).map(v => v * 255)) === 'Red' ? 'Magenta' : c.color); }
function xdUI() {
  const h = S.h; if (!h) return;
  const bEl = document.querySelector('input[name=xdBits]:checked'); if (!bEl) return; // the dialog has not been opened yet
  const bits = bEl.value, what = $('#xdWhat').value, c = PC.crop;
  $('#xd8').style.display = bits === '8' ? '' : 'none';
  $('#xdSecRow').style.display = h.nz < 2 ? 'none' : '';
  $('#xdTRow').style.display = h.nt > 1 && bits !== '8' ? '' : 'none';
  if (document.activeElement !== $('#xdTR')) $('#xdTR').value = pcRangeStr(PC.t0, PC.t1); $('#xdTN').textContent = 'of ' + h.nt;
  if (document.activeElement !== $('#xdZR')) $('#xdZR').value = what === 'current' ? String(S.z + 1) : pcRangeStr(PC.z0, PC.z1); pdSync();
  $('#xdZN').textContent = 'of ' + h.nz + (what === 'current' ? ' — only the section on screen; type a range such as 3-11 to save several' : what === 'stack' ? ' — these sections are saved' : ' — these sections are projected');
  $('#xdRegion').textContent = c ? `Crop box, ${c.w} × ${c.h} px` + (PC.track && !PC.fix ? ', following the cell' : c.ang ? `, turned ${c.ang}°` : '') : `Whole frame, ${h.nx} × ${h.ny} px (no crop box drawn)`;
  const box = $('#xdColors'); box.innerHTML = '';
  S.ch.forEach((ch, i) => {
    const row = document.createElement('div'); row.className = 'xdc';
    const used = ch.on;
    const lab = document.createElement('span'); lab.textContent = chanDesc(ch, i) + (used ? '' : ' — switched off, not saved'); if (!used) lab.style.color = 'var(--muted)';
    const sel = document.createElement('select'); colorOptions(sel, XD.colors[i]); sel.disabled = !used;
    sel.onchange = () => { XD.colors[i] = sel.value; };
    row.append(lab, sel); box.appendChild(row);
  });
  const notes = [];
  if (bits === '8') {
    notes.push('Brightness is exactly what you see on screen now, so set the display scaling first (and tick "Keep scaling when opening the next file" to keep panels comparable). ');
    if (h.nt > 1) notes.push('Only the current time point is saved.');
    if (what === 'stack') notes.push('A Z stack is saved as a multi-page TIFF; Illustrator shows only the first page.');
  } else if (bits === 'c8') {
    notes.push('One file with each channel kept separate (and every chosen section, if Content is Z stack), opening in Fiji as a composite just like after Merge Channels. Values are 8-bit with the brightness you see on screen now, so set the display scaling first. Not for intensity measurements.');
  } else {
    notes.push('One file with each channel kept separate (and every chosen section, if Content is Z stack), opening in Fiji as a composite just like after Merge Channels. Raw pixel values, with pixel size, colors and display range; also opens in ZN Viewer.');
    if (c && (c.ang || PC.track)) notes.push('Because the box is turned or following a cell, pixel values are interpolated.');
  }
  if (BC.on && h.nt > 1) notes.push('Photobleaching correction is on, so the saved values are adjusted, not raw.');
  notes.push('Only the channels that are switched on (the colored buttons beside the image) are saved' + (S.ch.some(c => !c.on) ? ': ' + S.ch.filter(c => c.on).map(c => c.label).join(', ') + '.' : '.'));
  notes.push('Scoring marks are not included. The original image is never changed.');
  $('#xdNote').textContent = notes.join(' ');
}
function pcExportDialog() {
  const h = S.h; if (!h || !NATIVE || !S.openNode || !S.openNode.src.path || PC.busy) return;
  const what = $('#xdWhat'); for (const o of what.options) o.disabled = h.nz < 2 && o.value !== 'current';
  const last = store.get('expWhat', 'stack');
  what.value = h.nz < 2 ? 'current' : S.proj ? PC.mode : (last === 'current' ? 'current' : 'stack');
  const bits = ['16', 'c8', '8'].includes(store.get('expBits')) ? store.get('expBits') : '16'; document.querySelectorAll('input[name=xdBits]').forEach(r => r.checked = r.value === bits);
  $('#xdMerge').checked = store.get('expMerge', true) !== false; $('#xdSep').value = ['none', 'gray', 'color'].includes(store.get('expSep')) ? store.get('expSep') : 'gray';
  $('#xdMag').checked = !!store.get('expMag', false);
  xdDefaultColors(); xdUI();
  $('#expDlg').style.display = 'flex'; $('#xdOk').focus();
}
function xdClose() { $('#expDlg').style.display = 'none'; stage.focus(); }
async function pcExport(opt) {
  // opt: what ('current'|'stack'|'max'|'avg'), bits ('16'|'8'), merge, sep ('none'|'gray'|'color'), colors[]
  const h = S.h, node = S.openNode;
  if (!h || !NATIVE || !node || !node.src.path || PC.busy) return;
  const cropped = !!PC.crop,
    r = Object.assign({}, PC.crop || pcFullRect(h)),
    z0 = PC.z0,
    z1 = PC.z1,
    zc = S.z,
    tc = S.t,
    what = h.nz < 2 ? 'current' : opt.what,
    is8 = opt.bits === '8',
    c8 = opt.bits === 'c8';
  const bcOn = BC.on && h.nt > 1 && !!BC.cur, tracked = cropped && !!PC.track && !PC.fix;
  const partial = pcPartial(),
    zr = partial ? `_z${z0 + 1}-${z1 + 1}` : '';
  const chans = S.ch.filter(c => c.on),
    t0 = is8 ? tc : PC.t0,
    t1 = is8 ? tc : PC.t1,
    tr = !is8 && pcTPartial() ? `_t${t0 + 1}-${t1 + 1}` : '';
  if (!chans.length) {
    toast('Switch on at least one channel first.');
    return;
  }
  if (is8 && !opt.merge && opt.sep === 'none') {
    toast('Tick "Merged color image" or choose how to save the single channels.');
    return;
  }
  const dir = dvn.dirname(node.src.path), base = node.name.replace(/\.[^.]+$/, '');
  const content = h.nz < 2 ? '' : what === 'current' ? `_z${zc + 1}` : what === 'stack' ? zr : (what === 'avg' ? '_AVG' : '_MAX') + zr;
  const chTag = !is8 && chans.length < S.ch.length ? '_' + chans.map(c => String(c.label).replace(/[^\w.-]+/g, '-')).join('+') : '';
  const outputs = main => {
    // which files a given main name produces
    if (!is8) return [{ path: main, kind: 'data' }];
    const stem = main.replace(/\.tiff?$/i, ''), list = [];
    if (opt.merge) list.push({ path: main, kind: 'merge' });
    if (opt.sep !== 'none') for (const c of chans) list.push({
      path: `${stem}_${String(c.label).replace(/[^\w.-]+/g, '-')}.tif`,
      kind: opt.sep,
      c
    });
    return list;
  };
  const nameFor = n => base + (cropped ? '_crop' + n : '') + content + tr + chTag + (is8 ? '_RGB' : c8 ? '_8bit' : '') + (!cropped && !content && !tr && !chTag && !is8 && !c8 ? '_composite' : '') + (tracked && !is8 ? '_followed' : '') + (bcOn ? '_bleachcorr' : '') + '.tif';
  let n = 1;
  if (cropped) while (n < 999 && (await Promise.all(outputs(dvn.join(dir, nameFor(n))).map(o => dvn.stat(o.path)))).some(Boolean)) n++;
  let p = await dvn.saveDialog({
    title: 'Save as TIFF',
    defaultPath: dvn.join(dir, nameFor(n)),
    filters: [{ name: 'TIFF image', extensions: ['tif'] }]
  });
  if (!p) return;
  if (!/\.tiff?$/i.test(p)) p += '.tif';
  const outs = outputs(p);
  if (outs.some(o => o.path.toLowerCase() === node.src.path.toLowerCase())) {
    toast('Choose a different name — ZN Viewer will not overwrite the image that is open.');
    return;
  }
  const clash = [];
  for (const o of outs) if (o.path !== p && (await dvn.stat(o.path))) clash.push(o);
  if (clash.length && !confirm('These files already exist and will be replaced:\n' + clash.map(o => dvn.basename(o.path)).join('\n'))) return;
  const nzOut = what === 'stack' ? z1 - z0 + 1 : 1, nT = t1 - t0 + 1, total = nT * nzOut;
  const ftX = h.nt > 1 ? pcFileTimes(h) : null;
  const info = [h.steps?.length ? 'processed_before=' + h.steps.map(znStepText).join(' > ') + ' (values are not raw)' : '', `region=${cropped ? `crop box center x ${r1(r.cx)} y ${r1(r.cy)} size ${r.w}x${r.h} turned ${r.ang} deg` + (tracked ? ' at time point ' + (tc + 1) + ', following the cell (moved and turned to keep it still in every time point)' : '') : 'whole frame'}`, `content=${what === 'current' ? 'section ' + (zc + 1) : what === 'stack' ? 'sections ' + (z0 + 1) + '-' + (z1 + 1) : (what === 'avg' ? 'average' : 'max') + ' projection of sections ' + (z0 + 1) + '-' + (z1 + 1)}`, h.nt > 1 ? `time_points=${t0 + 1}-${t1 + 1} of ${h.nt}` : '', ftX ? `frame_interval_s=${+ftX.step.toPrecision(6)} (${ftX.src})` : '', h.dx > 0 ? `pixel_size_um=${+h.dx.toFixed(5)}` : '', bcOn ? 'photobleaching_correction=' + bcMethodName() + ' (each time point adjusted to the brightness of the first; values are not raw)' : '', 'written_by=ZN Viewer ' + ZN_VERSION].filter(Boolean);
  PC.busy = true;
  PC.saving = dvn.basename(p);
  pcUI();
  $('#busy').textContent = 'Saving… 0%';
  showBusy(true);
  const tStart = Date.now();
  let prog = 0, how = '';
  try {
    if (new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1) throw new Error('unsupported computer type');
    const colorOf = c => opt.colors[c.i] || c.color, gam = c => toneOf(c) ? ', gamma ' + c.gamma : '';
    const { inside: record } = await pvRecord(outs.map(o => o.path), ['ZN Viewer ' + ZN_VERSION + ' - record of a saved TIFF image', '', pvSaved(), ...pvSource(), '', ...info.map(t => t.replace('=', ': ').replace(/_/g, ' ')), '', ...outs.map(o => dvn.basename(o.path) + ': ' + (o.kind === 'data' ? c8 ? '8-bit, display-scaled (not raw data), one plane per channel' : 'pixel values as in the image that was open' + (bcOn ? ', corrected for photobleaching' : '') + ', one plane per channel' : o.kind === 'merge' ? 'merged color picture, 8-bit, display-scaled' : 'channel ' + o.c.label + ', 8-bit, ' + (o.kind === 'gray' ? 'grayscale' : 'in color') + ', display-scaled')), '', 'Channels (display range):', ...chans.map(c => `  ${chanDesc(c, c.i)}: ${colorOf(c)}, ${c.min}-${c.max}${gam(c)}`), '', 'The original image file was not changed.'].join('\r\n') + '\r\n', { data: { view: pvView(), export: { ...opt } } });
    for (const o of outs) {
      if (o.kind === 'data') o.hdr = tiffHeader({ record,
        w: r.w,
        h: r.h,
        bytes: c8 ? 1 : h.px.bytes,
        sf: c8 ? 1 : h.px.name === 'float32' ? 3 : h.px.name === 'int16' ? 2 : 1,
        rgb: false,
        nc: chans.length,
        nz: nzOut,
        nt: nT,
        ij: true,
        dx: h.dx,
        dy: h.dy,
        dz: h.dz,
        fint: ftX ? ftX.step : 0,
        info,
        infoText: [...info, ...(c8 ? ['values=8-bit, display-scaled (not raw data)', ...chans.map((c, i) => `Channel ${i + 1} display range = ${c.min}-${c.max}${gam(c)}`)] : []), ...chans.map((c, i) => `Wavelength ${i + 1} (in nm) = ${c.w || 0}`), ...chans.map((c, i) => `Channel ${i + 1} = ${chanDesc(c, c.i)} (channel ${c.i + 1} of the original)`), znImageLine(h, chans.map(c => c.i), h.steps, h.nt > 1 && nT > 1 && [t0, t1])].join('\n') + '\n',
        ranges: chans.map(c => c8 ? [0, 255] : [isFinite(c.min) ? c.min : 0, isFinite(c.max) ? c.max : 1]),
        colors: chans.map(c => rgbOf(colorOf(c))), tones: chans.map(c => c8 ? null : toneOf(c))
      });
      else {
        const extra = o.kind === 'merge' ? chans.map(c => `channel ${c.label}=${colorOf(c)}, display ${c.min}-${c.max}${gam(c)}`) : [`channel ${o.c.label}=${o.kind === 'gray' ? 'grayscale' : colorOf(o.c)}, display ${o.c.min}-${o.c.max}${gam(o.c)}`];
        o.hdr = tiffHeader({ record,
          w: r.w,
          h: r.h,
          bytes: 1,
          sf: 1,
          rgb: o.kind !== 'gray',
          nc: 1,
          nz: nzOut,
          nt: 1,
          dpi: 300,
          info: ['8-bit picture for figures (display-scaled, not raw data)', ...info, ...extra]
        });
      }
      o.size = o.hdr.length + (o.kind === 'data' ? chans.length * (c8 ? 1 : h.px.bytes) : o.kind === 'gray' ? 1 : 3) * r.w * r.h * total;
      o.tmp = o.path + '.partial';
      o.fd = await dvn.tOpen(o.tmp);
      await dvn.tWrite(o.fd, o.hdr);
    }
    const put = (o, bytes) => dvn.tWrite(o.fd, bytes);
    const ws = chans.map(c => c.i);
    let done = 0;
    for (let ti = 0; ti < nT; ti++) for (let zi = 0; zi < nzOut; zi++) {
      const t = t0 + ti;
      let planes;
      if (what === 'stack' || what === 'current') planes = await readSections(h, ws.map(w => h.sec(w, what === 'stack' ? z0 + zi : zc, t)));
      else {
        planes = [];
        for (const w of ws) planes.push(await projectSections(h, w, t, what, z0, z1));
      }
      const rt = tracked && pcRectAt(t) || r, cut = planes.map((a, i) => cropPlane(h, bcApply(h, a, ws[i], t), rt));
      for (const o of outs) {
        if (o.kind === 'data') {
          for (const [i, a] of cut.entries()) await put(o, c8 ? pcGray(a, chans[i]) : new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
          continue;
        }
        if (o.kind === 'gray') {
          await put(o, pcGray(cut[chans.indexOf(o.c)], o.c));
          continue;
        }
        const rgb = new Uint8Array(r.w * r.h * 3);
        if (o.kind === 'merge') chans.forEach((c, i) => pcAddColor(rgb, 3, cut[i], c, colorOf(c)));
        else pcAddColor(rgb, 3, cut[chans.indexOf(o.c)], o.c, colorOf(o.c));
        await put(o, rgb);
      }
      done++;
      prog = done;
      if (done === 1) saveLog(`TIFF start: ${p} | ${opt.what}, ${opt.bits}, ${total} steps, ${outs.map(o => fmtSize(o.size)).join(' + ')}`);
      $('#cropInfo').textContent = $('#busy').textContent = `Saving… ${Math.round(100 * done / total)}%`;
      if (S.h !== h) throw new Error('another image was opened before saving finished');
    }
    for (const o of outs) if (o.fd !== undefined) {
      const fd = o.fd;
      o.fd = undefined;
      $('#busy').textContent = 'Finishing the file…';
      await new Promise(r => setTimeout(r, 30));
      how = await dvn.tDone(fd, o.tmp, o.path, o.size);
      o.tmp = null;
    }
    saveLog('TIFF done in ' + ((Date.now() - tStart) / 1000).toFixed(1) + ' s' + (typeof how === 'string' ? ' (' + how + ')' : ''));
    toastOk(outs.length === 1 ? 'Saved ' + dvn.basename(outs[0].path) : `Saved ${outs.length} files: ` + outs.map(o => dvn.basename(o.path)).join(', '));
    if (S.root && S.root.src.path === dvn.dirname(p)) await nativeRefresh();
  } catch (e) {
    console.error(e);
    let gone = !!dvn.tOpen;
    for (const o of outs) if (o.tmp) { try { await dvn.tAbort(o.fd, o.tmp); } catch (e2) { gone = false; } }
    saveLog('TIFF FAILED after ' + ((Date.now() - tStart) / 1000).toFixed(1) + ' s at step ' + prog + ': ' + (e.code ? e.code + ' ' : '') + e.message);
    stickyError('NOT SAVED: ' + e.message + (gone ? '. Nothing was written; please save again.' : '. Any file left behind is incomplete and will not open correctly; delete it and save again.'));
  } finally {
    PC.busy = false;
    PC.saving = '';
    showBusy(false);
    $('#busy').textContent = 'Loading…';
    pcUI();
  }
}
(function () {
  document.querySelectorAll('#projBtns button').forEach(b => b.onclick = () => pcSetView(b.dataset.proj));
  const enterBlur = id => $(id).addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });
  const rangeBox = (id, count, apply) => { $(id).onchange = () => { const h = S.h; if (!h) return; const r = pcParseRange($(id).value, count(h)); if (r) apply(r[0], r[1], h); else toast('Type a range such as 3-11, or a single number.'); pcUI(); xdUI(); }; enterBlur(id); };
  rangeBox('#pzR', h => h.nz, (a, b) => pcSetRange(a, b));
  rangeBox('#xdZR', h => h.nz, (a, b) => { if ($('#xdWhat').value === 'current') { if (a === b) { if (a !== S.z) setZ(a); return; } $('#xdWhat').value = 'stack'; } pcSetRange(a, b); });
  rangeBox('#xdTR', h => h.nt, (a, b) => pcSetTRange(a, b));
  $('#xdZAll').onclick = () => { if (S.h) { if ($('#xdWhat').value === 'current') $('#xdWhat').value = 'stack'; pcSetRange(0, S.h.nz - 1); xdUI(); } };
  $('#xdTAll').onclick = () => { if (S.h) { pcSetTRange(0, S.h.nt - 1); xdUI(); } };
  $('#pzAll').onclick = () => { if (S.h) pcSetRange(0, S.h.nz - 1); };
  // crop options pop-up under the toolbar button
  const pop = $('#cropPop'), tb = $('#bCropTool');
  const popOpen = () => { const r = tb.getBoundingClientRect(); pop.style.left = Math.max(4, Math.min(r.left, window.innerWidth - 330)) + 'px'; pop.style.top = (r.bottom + 6) + 'px'; pop.style.display = 'block'; pcUI(); };
  const popClose = () => { pop.style.display = 'none'; };
  tb.addEventListener('click', () => { if (pop.style.display === 'none') popOpen(); else popClose(); });
  $('#cropPut').onclick = () => annSetTool(A.tool === 'crop' ? 'pan' : 'crop');
  $('#cropOpts').onclick = e => { e.stopPropagation(); annSetTool('crop'); popOpen(); };
  document.addEventListener('pointerdown', e => { if (pop.style.display !== 'none' && !e.target.closest('#cropPop') && !e.target.closest('#bCropTool') && !e.target.closest('#cropOpts')) popClose(); }, true);
  document.querySelectorAll('input[name=cropMode]').forEach(r => r.onchange = () => { PC.fixed = document.querySelector('input[name=cropMode]:checked').value === 'fixed'; store.set('cropFixed', PC.fixed); if (PC.fixed) pcSetFixed(PC.fw, PC.fh); else pcUI(); });
  const fx = () => pcSetFixed(+$('#cfw').value, +$('#cfh').value);
  for (const id of ['#cfw', '#cfh']) { $(id).onchange = fx; enterBlur(id); }
  $('#cfSwap').onclick = () => pcSetFixed(PC.fh, PC.fw);
  $('#cAng').onchange = () => pcSetAngle($('#cAng').value); enterBlur('#cAng');
  $('#cRotL').onclick = () => pcSetAngle((pcLive() ? pcLive().ang : PC.ang) - 90); $('#cRotR').onclick = () => pcSetAngle((pcLive() ? pcLive().ang : PC.ang) + 90);
  $('#cropClear').onclick = $('#cropClear2').onclick = pcClearCrop;
  $('#expBtn').onclick = pcExportDialog; $('#cropSave').onclick = () => { popClose(); pcExportDialog(); };
  // dialog
  document.querySelectorAll('input[name=xdBits]').forEach(r => r.onchange = xdUI);
  $('#xdWhat').onchange = xdUI; $('#xdMag').onchange = () => { xdDefaultColors(); xdUI(); };
  $('#xdCancel').onclick = xdClose;
  $('#xdOk').onclick = () => {
    const opt = { what: $('#xdWhat').value, bits: document.querySelector('input[name=xdBits]:checked').value, merge: $('#xdMerge').checked, sep: $('#xdSep').value, colors: XD.colors.slice() };
    if (opt.what === 'stack' || opt.what === 'current') store.set('expWhat', opt.what);
    store.set('expBits', opt.bits); store.set('expMerge', opt.merge); store.set('expSep', opt.sep); store.set('expMag', $('#xdMag').checked);
    xdClose(); pcExport(opt);
  };
  $('#expDlg').addEventListener('pointerdown', e => { if (e.target.id === 'expDlg') xdClose(); });
  document.addEventListener('keydown', e => {
    if ($('#expDlg').style.display !== 'none') { if (e.key === 'Escape') xdClose(); else if (e.key === 'Enter' && e.target.tagName === 'INPUT' && /^(text|number)$/.test(e.target.type)) { e.preventDefault(); e.target.blur(); /* take the typed value; Enter again saves */ } else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'SELECT') { e.preventDefault(); $('#xdOk').click(); } e.stopPropagation(); return; }
    if (pop.style.display !== 'none' && e.key === 'Escape') { popClose(); e.stopPropagation(); }
  }, true);
  pcUI();
})();

