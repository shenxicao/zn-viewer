/* ================= add-ons on the image (2.8.9) ================= */
// What an add-on asks for in its header, and what every add-on gets: its result picture as a layer on the image, table
// rows that lead to their object, sliders, a threshold in a histogram with a preview, and sizes measured on the image.
// A slider works as in a photo program: number and slider are linked, the picture follows while it is dragged, a double
// click on the name sets it back, and the original is never changed. The result is always calculated by the add-on on the
// whole image: during the drag when it takes less than AT_LIVE ms, otherwise when the slider is let go. What is shown
// before that is called a preview. Built-in functions use the same parts: adSlider needs s.drag(key) and s.live.
const AT = { on: true, alpha: 1, pick: null, draw: null, show: null, down: null, held: null, before: false }, AT_LIVE = 1000;

/* ---------- the result picture as a layer ---------- */
function adLayerOf(m) { // only what is colored: the gray picture under the outlines would hide the image
  const n = m.width * m.height, c = adCanvas(m), x = c.getContext('2d'), d = x.getImageData(0, 0, m.width, m.height), p = d.data; let gray = 0;
  const plain = k => Math.max(p[k], p[k + 1], p[k + 2]) - Math.min(p[k], p[k + 1], p[k + 2]) < 24; for (let k = 0; k < p.length; k += 4) if (plain(k)) gray++;
  const outlines = gray > n * .5; if (outlines) { for (let k = 0; k < p.length; k += 4) if (plain(k)) p[k + 3] = 0; x.putImageData(d, 0, 0); } return { c, outlines };
}
function adLayerSet(s, r) { // after a calculation
  s.res = r; s.view = s.made.split(AP_VIEW)[1]; AT.pick = null; const h = S.h; s.layers = r.images.map(m => m.width === h.nx && m.height === h.ny ? m : null); const first = s.layers.findIndex(Boolean); s.layer = first < 0 ? null : adLayerOf(s.layers[first]); $('#adBefore').hidden = !s.layer;
  const cards = [...s.out.querySelectorAll('.adCard')].filter(c => c.querySelector('canvas')), ticks = [];
  s.layers.forEach((m, i) => {
    if (!m || !cards[i]) return; const l = znNew('label', 'chk adLay'), t = znNew('input'), a = znNew('input'); t.type = 'checkbox'; t.checked = i === first && AT.on; l.title = 'Shows this result on the image itself'; l.append(t, ' On the image'); ticks.push(t);
    a.type = 'range'; a.min = .1; a.max = 1; a.step = .05; a.value = AT.alpha; a.className = 'adAlpha'; a.title = 'How strongly it covers the image'; a.setAttribute('aria-label', a.title); a.oninput = () => { AT.alpha = +a.value; draw(); };
    t.onchange = () => { AT.on = t.checked; if (t.checked) { for (const o of ticks) o.checked = o === t; s.layer = adLayerOf(m); } draw(); }; cards[i].querySelector('.adBar b').after(l, a);
  });
  if (first >= 0) cards[first]?.parentElement.prepend(cards[first]); // its switch in sight
  for (const b of s.out.querySelectorAll('.adTable')) if (adXY(b.znTable)) { b.classList.add('jump'); b.before(znNew('small', 'znHint', 'Click a row to see it on the image.')); }
}
function adOnImage(g, v) { // called while the image is drawn
  const s = AP.now, h = S.h; if (!h || AT.before) return; g.save();
  if (s?.live && AP.h === h && s.has && s.view === s.state().split(AP_VIEW)[1]) {
    if (s.layer && AT.on) { g.globalAlpha = AT.alpha * (s.layer.outlines ? 1 : .6) * (AT.held === s || adWanted(s) === s.made.split(AP_VIEW)[0] ? 1 : .4); g.imageSmoothingEnabled = v.scale < 1; g.drawImage(s.layer.c, v.ox, v.oy, h.nx * v.scale, h.ny * v.scale); g.globalAlpha = 1; }
    const p = AT.pick; if (p) { const x = v.ox + p.x * v.scale, y = v.oy + p.y * v.scale, r = Math.max(12, p.r * v.scale + 5); for (const [w, c] of [[4, 'rgba(0,0,0,.7)'], [2, '#fff']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); } g.font = '600 12px system-ui, sans-serif'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.8)'; g.fillStyle = '#fff'; g.strokeText(p.name, x + r + 4, y + 4); g.fillText(p.name, x + r + 4, y + 4); }
  }
  const e = s?.live && AP.h === h && s.seen1; if (e && AT.on && (AT.held === s || e.at === s.peekKey())) { g.globalAlpha = AT.alpha; g.imageSmoothingEnabled = v.scale < 1; g.drawImage(e.layer.c, v.ox, v.oy, h.nx * v.scale, h.ny * v.scale); g.globalAlpha = 1; }
  if (AT.show) AT.show(g, v);
  const d = AT.draw; if (d?.a) { const X = q => [v.ox + q.x * v.scale, v.oy + q.y * v.scale], [a, b] = [X(d.a), X(d.b)], r = Math.hypot(a[0] - b[0], a[1] - b[1]) / 2, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], t = adDrawText(d); for (const [w, c] of [[4, 'rgba(0,0,0,.6)'], [2, '#ffd200']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); if (d.i.draw !== 'length') g.arc(...m, r, 0, 7); g.moveTo(...a); g.lineTo(...b); g.stroke(); } g.font = '600 13px system-ui, sans-serif'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.8)'; g.fillStyle = '#ffd200'; g.strokeText(t, m[0] + r + 6, m[1] + 4); g.fillText(t, m[0] + r + 6, m[1] + 4); }
  g.restore();
}

/* ---------- table rows and objects ---------- */
const adXY = t => { const x = t?.columns.indexOf('x_px'), y = t?.columns.indexOf('y_px'); return x >= 0 && y >= 0 ? [x, y] : null; };
function adPoint(t, k) { const [x, y] = adXY(t), q = t.rows[k], n = t.columns.findIndex(c => /^(pixels|nucleus_pixels)$/.test(c)); return { t, k, x: q[x], y: q[y], r: n >= 0 && q[n] > 0 ? Math.sqrt(q[n] / Math.PI) : 0, name: String(q[Math.max(0, x - 1)]) }; }
function adPick(p, move) { // a row of a table, or an object on the image
  AT.pick = p; const s = AP.now; for (const b of s.out.querySelectorAll('.adTable.jump')) { b.querySelector('tr.on')?.classList.remove('on'); const tr = p && b.znTable === p.t && b.querySelector('tbody').rows[p.k]; if (tr) { tr.classList.add('on'); if (!move) tr.scrollIntoView({ block: 'nearest' }); } }
  if (p && move) { const v = S.view, W = stage.clientWidth, H = stage.clientHeight, x = v.ox + p.x * v.scale, y = v.oy + p.y * v.scale; if (x < W * .08 || y < H * .08 || x > W * .92 || y > H * .92) { v.ox += W / 2 - x; v.oy += H / 2 - y; } } draw();
}
function adHit(q) { // the object at a place of the image
  const s = AP.now; if (!s?.has || !s.res || s.view !== s.state().split(AP_VIEW)[1]) return null; let best = null, far = Infinity;
  for (const t of s.res.tables) if (adXY(t)) for (let k = 0; k < t.rows.length; k++) { const p = adPoint(t, k), d = Math.hypot(p.x - q.x, p.y - q.y); if (d < far && d <= Math.max(p.r * 1.2, 14 / S.view.scale)) { best = p; far = d; } } return best;
}

/* ---------- sizes measured on the image ---------- */
function adDrawValue(d) { const l = Math.hypot(d.a.x - d.b.x, d.a.y - d.b.y), i = d.i, v = i.draw === 'area' ? Math.PI * l * l / 4 : l, st = i.step > 0 ? i.step : i.draw === 'area' ? 1 : .1; return clamp(+(Math.round(v / st) * st).toFixed(6), i.min ?? -Infinity, i.max ?? Infinity); }
function adDrawText(d) { if (d.i.draw === 'length') return d.i.text(Math.hypot(d.a.x - d.b.x, d.a.y - d.b.y)); const l = Math.hypot(d.a.x - d.b.x, d.a.y - d.b.y), dx = S.h.dx; return adDrawValue(d) + ' px' + (dx > 0 && d.i.draw !== 'area' ? ' · ' + (l * dx).toPrecision(3) + ' µm' : ''); }
function adDrawButton(s, i, n) {
  const b = znNew('button', 'adOn', 'Measure on the image'); b.type = 'button'; b.dataset.draw = i.key; b.title = i.draw === 'length' ? 'Drag along the line, from one end to the other' : 'Drag across one typical object. The size goes into the field.';
  b.onclick = () => { b.blur(); const was = AT.draw?.b0 === b; adDrawEnd(); if (was) return; if (!S.h || V3.on || PN.on || pcViewLocked()) { toast('Show the single image first.'); return; } AT.draw = { s, i, n, b0: b, a: null, b: null }; b.classList.add('on'); stage.classList.add('adCross'); toastOk(i.draw === 'length' ? 'Drag along the scale bar on the image. Esc cancels.' : 'Drag across one typical object on the image. Esc cancels.'); }; return b;
}
function adDrawEnd() { if (!AT.draw) return; AT.draw.b0.classList.remove('on'); AT.draw = null; stage.classList.remove('adCross'); draw(); }

/* ---------- sliders and thresholds ---------- */
function adSlider(s, i, n, row) { // the number field stays, so that a value can be typed and repeated
  const box = znNew('div', 'adSlide'), r = znNew('input'), cv = i.histogram ? znNew('canvas') : null, hint = znNew('small', 'znHint'); r.type = 'range'; r.dataset.slide = i.key; r.setAttribute('aria-label', i.label); if (cv) { cv.height = 44; box.append(cv); } box.append(r);
  if (i.ends) { const e = znNew('div', 'adEnds'); e.append(znNew('small', '', i.ends[0]), znNew('small', '', i.ends[1])); box.append(e); } box.append(hint); row.append(box); row.classList.add('slid');
  let data = null, key = '', lo = 0, hi = 1; const col = i.histogram?.column, chan = () => +row.closest('form').querySelector('[data-key="' + i.histogram + '"]').value;
  const load = () => { // what the threshold divides: the pixels of a channel, or the objects of the last result
    const k = col ? s.res : JSON.stringify([chan(), S.z, S.t, S.proj ? [PC.mode, PC.z0, PC.z1] : 0]) + !!imgData; if (k === key) return; key = k; data = null;
    if (col) { const t = s.res?.tables.find(t => t.name === i.histogram.table), c = t?.columns.indexOf(col) ?? -1; if (c >= 0) data = { v: Float64Array.from(t.rows, q => typeof q[c] === 'number' ? q[c] : NaN), at: adXY(t) && t }; }
    else { const p = S.planes?.[chan()]; if (p && imgData) { const st = Math.max(1, Math.floor(p.length / 2e5)); data = { v: Float64Array.from({ length: Math.floor(p.length / st) }, (_, k) => p[k * st]) }; } }
    const v = data && data.v.filter(Number.isFinite).sort(); if (!v?.length) { data = null; return; } lo = col ? Math.min(0, v[0]) : v[Math.floor(v.length * .001)]; hi = col ? v[v.length - 1] * 1.05 : v[Math.floor(v.length * .9995)]; if (!(hi > lo)) hi = lo + 1;
    data.bins = new Array(80).fill(0); for (const x of v) data.bins[clamp(Math.floor((x - lo) / (hi - lo) * 80), 0, 79)]++;
  };
  const paint = () => {
    const w = cv.width = Math.max(120, Math.round(cv.clientWidth || 280)), g = cv.getContext('2d'), css = getComputedStyle(cv), x = (n.valueAsNumber - lo) / (hi - lo) * w, top = Math.sqrt(Math.max(...data.bins)), set = Number.isFinite(x); g.clearRect(0, 0, w, 44);
    data.bins.forEach((b, k) => { const y = b ? Math.max(2, Math.sqrt(b) / top * 42) : 0; g.fillStyle = set && (k + .5) / 80 * w > x ? css.getPropertyValue('--accent') : css.getPropertyValue('--muted'); g.globalAlpha = .8; g.fillRect(k * w / 80, 44 - y, w / 80 - 1, y); }); if (set) { g.globalAlpha = 1; g.fillStyle = css.getPropertyValue('--text'); g.fillRect(clamp(x, 0, w - 2), 0, 2, 44); }
  };
  if (cv) cv.znDraw = () => { if (data) paint(); };
  const sync = () => {
    if (i.slider) [lo, hi] = i.slider; if (AT.held !== s) hint.textContent = ''; if (cv) { if (AT.held !== s || !data) load(); cv.hidden = !data; r.hidden = !data && !i.slider; if (!data && col) hint.textContent = 'After the first run, every object is shown here and the cutoff can be dragged.'; } hint.hidden = !hint.textContent;
    const st = i.slider ? i.step || (hi - lo) / 200 : 10 ** Math.floor(Math.log10((hi - lo) / 100)); r.min = i.slider ? lo : Math.floor(lo / st) * st; r.max = i.slider ? hi : Math.ceil(hi / st) * st; r.step = st; r.value = Number.isFinite(n.valueAsNumber) ? n.valueAsNumber : r.min; if (cv && data) paint();
  };
  const free = () => { AT.show = null; if (AT.held === s) AT.held = null; };
  r.oninput = () => {
    n.value = +(+r.value).toPrecision(6); AT.held = s; const live = adLive(s); if (cv && data) { paint(); AT.show = adPreview(i, n.valueAsNumber, data, col ? -1 : chan()); }
    hint.textContent = AT.show && !col ? 'Preview: pixels above this value. The add-on calculates the result.' : live || s.a?.meta.preview ? '' : 'The result follows when you let go.'; hint.hidden = !hint.textContent; s.drag(i.key); draw();
  };
  n.addEventListener('input', () => { if (Number.isFinite(n.valueAsNumber)) sync(); });
  r.addEventListener('change', e => { e.stopPropagation(); free(); s.slid = true; n.dispatchEvent(new Event('change', { bubbles: true })); draw(); }); r.addEventListener('pointerup', () => setTimeout(() => { if (AT.held === s) { free(); s.sync(); draw(); } })); return sync;
}
const adLive = s => !s.whole && !s.a.meta.files && !adProblem(s.a.meta) && (s.ms ? s.ms < AT_LIVE : s.a.meta.needs.pixels === 'frame' && S.h.nx * S.h.ny <= 2e6); // fast enough to follow the slider
function adPreview(i, level, data, c) { // only while the slider is held; the add-on's own result follows
  const h = S.h; if (c < 0) { const t = data.at; if (!t) return null; const [x, y] = adXY(t); return (g, v) => { t.rows.forEach((q, k) => { g.beginPath(); g.arc(v.ox + q[x] * v.scale, v.oy + q[y] * v.scale, 6, 0, 7); g.fillStyle = data.v[k] > level ? '#00e66e' : '#5a82ff'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#000'; g.stroke(); }); }; }
  const p = S.planes[c], o = document.createElement('canvas'); o.width = h.nx; o.height = h.ny; const g = o.getContext('2d'), d = g.createImageData(h.nx, h.ny), u = new Uint32Array(d.data.buffer); for (let y = 0; y < h.ny; y++) { const from = (h.flipY ? h.ny - 1 - y : y) * h.nx; for (let x = 0; x < h.nx; x++) if (p[from + x] > level) u[y * h.nx + x] = 0x8c00d2ff; } g.putImageData(d, 0, 0);
  return (g, v) => { g.imageSmoothingEnabled = false; g.drawImage(o, v.ox, v.oy, h.nx * v.scale, h.ny * v.scale); };
}
function adHold(cmp) { // while it is pressed, the image is shown as it was
  const see = on => { if (AT.before === on) return; AT.before = on; cmp.classList.toggle('on', on); draw(); }; cmp.addEventListener('pointerdown', e => { cmp.setPointerCapture(e.pointerId); see(true); }); for (const t of ['pointerup', 'pointercancel', 'blur']) cmp.addEventListener(t, () => see(false)); cmp.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); see(true); } }); cmp.addEventListener('keyup', () => see(false));
}
(function () {
  adHold($('#adBefore'));
  $('#adDock .adHold').addEventListener('click', e => { const tr = e.target.closest('.adTable.jump tbody tr'); if (!tr) return; const t = tr.closest('.adTable').znTable, k = tr.sectionRowIndex; if (AT.pick?.t === t && AT.pick.k === k) adPick(null); else if (AP.now.view !== AP.now.state().split(AP_VIEW)[1]) toast('These results belong to another section or time point.'); else adPick(adPoint(t, k), true); });
  const eat = e => { e.stopImmediatePropagation(); e.preventDefault(); };
  stage.addEventListener('pointerdown', e => { const d = AT.draw; if (d && e.button === 0) { eat(e); d.a = d.b = annPt(e); stage.setPointerCapture(e.pointerId); return; } AT.down = e.button === 0 && A.tool === 'pan' && !V3.on && !PN.on ? [e.clientX, e.clientY] : null; }, true);
  stage.addEventListener('pointermove', e => { const d = AT.draw; if (d?.a) { eat(e); d.b = annPt(e); draw(); } }, true);
  stage.addEventListener('pointerup', e => {
    const d = AT.draw; if (d?.a) { eat(e); d.b = annPt(e); if (Math.hypot(d.a.x - d.b.x, d.a.y - d.b.y) < 1) { d.a = null; draw(); return; } const { s, n, i } = d; n.value = i.draw === 'length' ? Math.hypot(d.a.x - d.b.x, d.a.y - d.b.y) : adDrawValue(d); adDrawEnd(); if (!s.live) return; n.dispatchEvent(new Event('change', { bubbles: true })); s.drawn.add(i.key); return; }
    const w = AT.down; AT.down = null; if (!w || Math.hypot(e.clientX - w[0], e.clientY - w[1]) > 3 || !AP.now?.has) return; const p = adHit(annPt(e)); if (p || AT.pick) adPick(p);
  }, true);
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && AT.draw) { eat(e); adDrawEnd(); } }, true);
})();
