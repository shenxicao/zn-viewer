/* ================= painting big images and channels side by side: only what the screen shows is worked out ================= */
// Zoomed out, each screen pixel shows the mean of the q x q image pixels under it; zoomed in, only the part in the window is painted.
// So changing the brightness of a very large picture takes no longer than that of a small one. Saved pictures always use every pixel.
const VP = { big: 4e6, mean: new WeakMap(), part: new WeakMap(), cut: new WeakMap(), cv: document.createElement('canvas'), im: null };
const vpBig = h => h.nx * h.ny > VP.big;
function vpMean(a, nx, ny, flip, q, x0, y0, w, h) { // top row first; blocks at the right and lower edge average the pixels they have
  const out = new a.constructor(w * h), round = !(a instanceof Float32Array), sum = new Float64Array(w), cnt = new Float64Array(w), X1 = Math.min(nx, x0 + w * q);
  for (let y = 0; y < h; y++) {
    if (q === 1) { const r = (flip ? ny - 1 - y0 - y : y0 + y) * nx; out.set(a.subarray(r + x0, r + x0 + w), y * w); continue; }
    sum.fill(0); cnt.fill(0);
    for (let yy = y0 + y * q, e = Math.min(ny, yy + q); yy < e; yy++) {
      const r = (flip ? ny - 1 - yy : yy) * nx;
      for (let x = 0, i = r + x0, end = r + X1; i < end; x++) { const m = Math.min(end, i + q); cnt[x] += m - i; let s = 0; for (; i < m; i++) s += a[i]; sum[x] += s; }
    }
    for (let x = 0, o = y * w; x < w; x++, o++) { const v = sum[x] / cnt[x]; out[o] = round ? Math.round(v) : v; }
  }
  return out;
}
function vpPart(a, nx, ny, flip, q, x0, y0, w, h) { // the pixels of one plane that a view needs, kept until the view changes
  const key = [q, x0, y0, w, h].join(), old = VP.part.get(a); if (old && old.key === key) return old.a; let out;
  if (q >= 4) { // small enough to keep for the whole plane, so that moving about costs nothing
    let m = VP.mean.get(a); const W = Math.ceil(nx / q), H = Math.ceil(ny / q); if (!m || m.q !== q) VP.mean.set(a, m = { q, a: vpMean(a, nx, ny, flip, q, 0, 0, W, H) });
    out = w === W && h === H ? m.a : vpMean(m.a, W, H, false, 1, x0 / q, y0 / q, w, h);
  } else out = vpMean(a, nx, ny, flip, q, x0, y0, w, h);
  VP.part.set(a, { key, a: out }); return out;
}
// src: { nx, ny, flip, plane(channel) }; v: where the picture lies on the stage; X, Y, W, H: the part of the stage it may cover (CSS pixels)
function vpDraw(src, chs, colorOf, v, X, Y, W, H) {
  const q = clamp(Math.floor(1 / (v.scale * (window.devicePixelRatio || 1))), 1, 64), at = (p, o) => (p - o) / v.scale, { nx, ny } = src;
  let x0 = Math.floor(Math.max(0, at(X, v.ox)) / q) * q, y0 = Math.floor(Math.max(0, at(Y, v.oy)) / q) * q, w = Math.ceil((Math.min(nx, at(X + W, v.ox)) - x0) / q), h = Math.ceil((Math.min(ny, at(Y + H, v.oy)) - y0) / q);
  chs = chs.filter(c => src.plane(c.i)); if (w < 1 || h < 1 || !chs.length) return;
  const small = chs.map(c => planeSmall.get(src.plane(c.i))), ready = q > 1 && !src.flip && small.every(s => s && s.q === q); // already averaged while it was decoded
  if (ready) { x0 = y0 = 0; w = Math.floor(nx / q); h = Math.floor(ny / q); }
  const parts = ready ? small.map(s => s.a) : chs.map(c => vpPart(src.plane(c.i), nx, ny, src.flip, q, x0, y0, w, h)), px = S.h.px;
  if (!VP.im || VP.im.width !== w || VP.im.height !== h) { VP.cv.width = w; VP.cv.height = h; VP.im = new ImageData(w, h); }
  if (px.lut) paintLUT(new Uint32Array(VP.im.data.buffer), parts, chs.map(c => buildLUT(c, px, colorOf(c))), w, h, false, px.off);
  else { VP.im.data.fill(0); chs.forEach((c, i) => pcAddColor(VP.im.data, 4, parts[i], c, colorOf(c))); for (let j = 3, d = VP.im.data; j < d.length; j += 4) d[j] = 255; }
  VP.cv.getContext('2d').putImageData(VP.im, 0, 0);
  ctx.save(); ctx.beginPath(); ctx.rect(X, Y, W, H); ctx.clip(); ctx.drawImage(VP.cv, v.ox + x0 * v.scale, v.oy + y0 * v.scale, w * q * v.scale, h * q * v.scale); ctx.restore();
}
/* ---------- side by side on the screen: every panel shows the same place at the same zoom ---------- */
function pnSource() { // the whole frame, or the crop box when only that is shown
  const h = S.h, c = PC.lock && PC.crop; if (!c) return { nx: h.nx, ny: h.ny, flip: h.flipY, plane: i => S.planes[i], c: null };
  const r = pcRectAt(S.t) || c, key = JSON.stringify([r.cx, r.cy, r.w, r.h, r.ang]);
  return { nx: c.w, ny: c.h, flip: false, c, plane: i => { const a = S.planes[i]; if (!a) return null; let k = VP.cut.get(a); if (!k || k.key !== key) VP.cut.set(a, k = { key, a: cropPlane(h, a, r) }); return k.a; } };
}
function pnTiles(src, W, H) { // where the panels lie, and the view they share
  const n = PN.panels.length, gap = n > 1 ? 6 : 0, g = pnGrid(n, src.nx, src.ny, W, H, gap), tw = (W - gap * (g.cols - 1)) / g.cols, th = (H - gap * (g.rows - 1)) / g.rows;
  const s = Math.min(tw / src.nx, th / src.ny) * .97, v = PN.view || { scale: s, ox: (tw - src.nx * s) / 2, oy: (th - src.ny * s) / 2 };
  return { ...g, gap, tw, th, v, fit: s, at: i => [(i % g.cols) * (tw + gap), Math.floor(i / g.cols) * (th + gap)], hit: (x, y) => { const c = clamp(Math.floor(x / (tw + gap)), 0, g.cols - 1), r = clamp(Math.floor(y / (th + gap)), 0, g.rows - 1); return [x - c * (tw + gap), y - r * (th + gap)]; } };
}
const pnNow = () => pnTiles(pnSource(), stage.clientWidth, stage.clientHeight);
function pnDraw(W, H) {
  const h = S.h, src = pnSource(), T = pnTiles(src, W, H), v = T.v, n = PN.panels.length;
  ctx.fillStyle = '#3a3f47'; for (let c = 1; c < T.cols; c++) ctx.fillRect(c * (T.tw + T.gap) - T.gap / 2 - .5, 0, 1, H); for (let r = 1; r < T.rows; r++) ctx.fillRect(0, r * (T.th + T.gap) - T.gap / 2 - .5, W, 1);
  ctx.imageSmoothingEnabled = v.scale < 1 || PC.smooth; ctx.imageSmoothingQuality = 'high'; ctx.lineJoin = 'round'; ctx.textBaseline = 'alphabetic';
  PN.panels.forEach((panel, i) => {
    const [x, y] = T.at(i), cs = pnChans(panel); vpDraw(src, cs, c => pnColor(c, cs), { scale: v.scale, ox: x + v.ox, oy: y + v.oy }, x, y, T.tw, T.th);
    if (n > 1 && PN.labels) { const s = pnLabel(panel); ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif'; ctx.textAlign = 'left'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(s, x + 9, y + T.th - 10); ctx.fillStyle = '#fff'; ctx.fillText(s, x + 9, y + T.th - 10); }
  });
  ctx.font = '12px Consolas, monospace';
  if (S.scaleBar && h.dx > 0) { // on the last panel
    const [x, y] = T.at(n - 1), um = niceBar(h.dx / v.scale, Math.min(110, T.tw * .4)), len = um / h.dx * v.scale, bx = Math.min(x + T.tw, x + v.ox + src.nx * v.scale) - len - 12, by = Math.min(y + T.th, y + v.oy + src.ny * v.scale) - 14, lab = (um >= 1 ? um : um.toPrecision(1)) + ' µm';
    barRect(ctx, bx, by, len, 4, 1); ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(lab, bx + len / 2, by - 5); ctx.fillText(lab, bx + len / 2, by - 5); ctx.textAlign = 'left';
  }
  pcDrawStamp(Math.max(0, v.ox), Math.max(0, v.oy));
  $('#stZoom').innerHTML = `<b>${src.nx}×${src.ny}</b>${src.c ? ' crop' : ''}${n > 1 ? ' × ' + n + ' panels' : ''} &nbsp;zoom <b>${Math.round(v.scale * 100)}%</b>`;
  pcPreview();
}
function pnZoom(f, sx, sy) { const T = pnNow(), v = T.v, [x, y] = T.hit(sx, sy), ns = clamp(v.scale * f, Math.min(.05, T.fit / 2), 64), k = ns / v.scale; PN.view = { scale: ns, ox: x - (x - v.ox) * k, oy: y - (y - v.oy) * k }; draw(); }
function pnPos(sx, sy) { const T = pnNow(), [x, y] = T.hit(sx, sy); return [(x - T.v.ox) / T.v.scale, (y - T.v.oy) / T.v.scale]; } // image pixel under the mouse
function pnSet(on) { PN.on = !!on && !!S.h && S.ch.length > 1; PN.view = PC.lockZoom = null; pnUI(); pcUI(); if (S.h) draw(); }
function pnPicture(k, r) { // the panels as one picture, for saving and copying
  const h = S.h, n = PN.panels.length, gap = Math.max(2, 2 * k), box = r || pcFullRect(h), g = pnGrid(n, box.w, box.h, stage.clientWidth, stage.clientHeight, 6), W = box.w * k, H = box.h * k;
  const o = document.createElement('canvas'), one = document.createElement('canvas'); o.width = g.cols * W + gap * (g.cols - 1); o.height = g.rows * H + gap * (g.rows - 1); one.width = box.w; one.height = box.h;
  const q = o.getContext('2d'), s = one.getContext('2d'), im = s.createImageData(box.w, box.h), fs = Math.max(12, Math.round(H / 24)), pad = Math.max(6, Math.round(H / 40)); q.fillStyle = '#000'; q.fillRect(0, 0, o.width, o.height);
  q.imageSmoothingEnabled = k > 1 && PNGO.smooth; q.imageSmoothingQuality = 'high'; q.font = `bold ${fs}px "Segoe UI", Arial, sans-serif`; q.lineJoin = 'round';
  PN.panels.forEach((panel, i) => {
    const x = (i % g.cols) * (W + gap), y = Math.floor(i / g.cols) * (H + gap); pnCompose(h, box, panel, w => S.planes[w], im.data); s.putImageData(im, 0, 0); q.drawImage(one, x, y, W, H);
    if (n > 1 && PN.labels) { const t = pnLabel(panel); q.lineWidth = Math.max(2, fs / 6); q.strokeStyle = 'rgba(0,0,0,.8)'; q.strokeText(t, x + pad, y + H - pad); q.fillStyle = '#fff'; q.fillText(t, x + pad, y + H - pad); }
    if (i === n - 1 && S.scaleBar && h.dx > 0) { const um = niceBar(h.dx, box.w * .18), len = um / h.dx * k, bh = Math.max(3, Math.round(H / 170)); barRect(q, Math.round(x + W - len - W * .04), Math.round(y + H - H * .04 - bh), Math.round(len), bh, Math.max(1, Math.round(bh / 4))); }
  });
  return o;
}
