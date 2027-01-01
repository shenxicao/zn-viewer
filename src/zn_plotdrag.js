/* ================= settings on the plot, beside it, and as sliders (2.8.9) ================= */
// The same rules as for add-ons (addons/AI_GUIDE.md, "Controls"): what is seen on the plot is set on the plot. The ends of the
// F0 window and of the response window, the threshold and the edges of marked stimuli can be dragged; the number fields follow
// and can still be typed. The curves follow during the drag, everything else (tables, maps, the saved record) when it is let go.
// A double click on a handle, or on the name of a slider, sets it back. Esc during a drag undoes it.
const PD_USUAL = { pre: 5, post: 3, delay: 0, sigma: 3, floor: 0, frames: 2, seconds: 1 };

/* ---------- where the handles are ---------- */
function pdHandles() {
  const G = RI.geom, h = S.h, out = []; if (!G || !h || RI.marking || XP.busy) return out;
  const x = t => G.xs(G.edge(t)), low = G.T + G.ph - 16, bottom = G.T + G.ph + 5, seen = o => { if (o.x >= G.L - 1 && o.x <= G.L + G.pw + 1) out.push(o); };
  if (riSignal()?.manual) RI.stims.forEach((s, i) => { for (const [side, t] of [['a', s.a], ['b', s.b + 1]]) seen({ k: 'stim', i, side, x: x(t), y0: G.T - 2, y1: G.T + 24, in: side === 'a' ? 1 : -1 }); });
  if (!RI.base || G.metric !== 'dff') return out;
  const each = riLocalEvents(), evs = riEvents();
  if (each) each.forEach(e => { if (e.base.length) seen({ k: 'pre', e, x: x(e.base[0]), y0: low, y1: bottom, in: 1 }); });
  else for (const [side, t] of [['a', RI.base[0]], ['b', RI.base[1] + 1]]) seen({ k: 'base', side, x: x(t), y0: low, y1: bottom, in: side === 'a' ? 1 : -1 });
  for (const e of evs) if (e.response.length) { seen({ k: 'delay', e, x: x(e.response[0]), y0: low, y1: bottom, in: 1 }); seen({ k: 'post', e, x: x(e.response.at(-1) + 1), y0: low, y1: bottom, in: -1 }); }
  for (const l of RI.thrG || []) out.push({ k: 'thr', ...l });
  return out;
}
function pdHit(px, py) { // the nearest handle under the pointer; where two meet, the one whose bar the pointer is on
  let best = null, far = 7; for (const o of pdHandles()) {
    const d = o.k === 'thr' ? px >= o.x0 - 2 && px <= o.x1 + 2 ? Math.abs(py - o.y) + 2 : 99 : py >= o.y0 && py <= o.y1 ? Math.abs(px - o.x) + ((px - o.x) * o.in < 0 ? .5 : 0) : 99; if (d < far) { far = d; best = o; }
  } return best;
}
const pdSame = (a, b) => a === b || !!a && !!b && a.k === b.k && a.side === b.side && a.i === b.i && a.e?.a === b.e?.a && a.s === b.s;

/* ---------- dragging ---------- */
const pdTime = t => pcFileTimes(S.h)?.t[t] ?? t;
function pdRound(from, to, up) { // the shortest number that chooses the same frames: [from, to) upwards or (from, to] downwards
  for (let d = 0; d < 6; d++) { const k = 10 ** d, v = up ? Math.ceil(from * k - 1e-9) / k : Math.floor(to * k + 1e-9) / k; if (up ? v >= from && v < to : v > from && v <= to) return v; } return up ? from : to;
}
function pdCut(px) { // the border between two frames nearest to the pointer: 0 before the first frame, n after the last
  const G = RI.geom, n = G.X.length; let best = 0, far = Infinity; for (let t = 0; t <= n; t++) { const d = Math.abs(G.xs(G.edge(t)) - px); if (d < far) { far = d; best = t; } } return best;
}
function pdMove(px, py) {
  const o = PD.drag.o, G = RI.geom, was = PD.drag.was, h = S.h; if (!G) return;
  if (o.k === 'thr') {
    const v = G.lo + (1 - (clamp(py, G.T, G.T + G.ph) - G.T) / G.ph) * (G.hi - G.lo), limit = o.s * ((v / 100 * o.f0 + o.f0) / o.own - 1) * 100, d = Math.max(0, Math.ceil(-Math.log10((G.hi - G.lo) / G.ph))); // as fine as one pixel
    RI.latency = { ...RI.latency, floor: Math.max(0, +limit.toFixed(Math.min(d, 4))) }; return;
  }
  const c = pdCut(px), n = h.nt;
  if (o.k === 'base') { RI.base = o.side === 'a' ? [Math.min(c, was.base[1]), was.base[1]] : [was.base[0], clamp(c - 1, was.base[0], n - 1)]; RI.baseAuto = false; }
  else if (o.k === 'pre') { const k = Math.min(c, o.e.a - 1), p = pdTime(o.e.a) - pdTime(k); RI.pre = clamp(pdRound(p, k > 0 ? pdTime(o.e.a) - pdTime(k - 1) : p + 1, true), .01, 600); }
  else if (o.k === 'delay') { const k = clamp(c, o.e.a, o.e.response.at(-1)); RI.delay = k === o.e.a ? 0 : clamp(pdRound(pdTime(k - 1) - pdTime(o.e.a), pdTime(k) - pdTime(o.e.a), false), 0, 600); }
  else if (o.k === 'post') { const k = clamp(c - 1, Math.max(o.e.b, o.e.response[0]), n - 1), from = pdTime(k) - pdTime(o.e.b) - RI.delay; RI.post = clamp(pdRound(Math.max(0, from), k + 1 < n ? pdTime(k + 1) - pdTime(o.e.b) - RI.delay : from + 1, true), 0, 600); }
  else if (o.k === 'stim') {
    const s = { ...was.stims[o.i] }, others = was.stims.filter((_, i) => i !== o.i), lo = Math.max(-1, ...others.filter(q => q.b < s.a).map(q => q.b)) + 1, hi = Math.min(n, ...others.filter(q => q.a > s.b).map(q => q.a)) - 1;
    if (o.side === 'a') s.a = clamp(c, lo, s.b); else s.b = clamp(c - 1, s.a, hi); RI.stims = was.stims.map((q, i) => i === o.i ? s : q); stimAttach(h);
  }
}
function pdText(o) { // what is shown beside the handle
  const u = pcFileTimes(S.h) ? ' s' : ' frames', c = RI.latency;
  if (o.k === 'base') return 'F0 ' + riBaseText(); if (o.k === 'pre') return 'F0: ' + RI.pre + u + ' before'; if (o.k === 'delay') return 'Delay ' + RI.delay + u; if (o.k === 'post') return 'After ' + RI.post + u;
  if (o.k === 'stim') { const s = RI.stims[o.i]; return s ? stimTime(s.a) + '–' + stimTime(s.b, true) + (pcFileTimes(S.h) ? ' s' : '') : ''; }
  const l = (RI.thrG || []).find(l => l.e.a === o.e.a && l.s === o.s) || o; return 'Threshold ' + (c.floor >= l.noise ? c.floor : +l.noise.toFixed(1)) + ' %' + (c.floor < l.noise ? ' (' + c.sigma + ' × SD of the baseline)' : '');
}
function pdEnd(keep) {
  const d = PD.drag; PD.drag = null; if (!d) return; if (!keep || !d.moved) { if (d.moved) { const { stims, ...w } = d.was; Object.assign(RI, w); RI.stims = stims; stimAttach(S.h); pdFields(); riPlot(); } return; }
  pdDone(d.o.k, d.was);
}
function pdDone(k, was) {
  if (k === 'stim') { const list = RI.stims; RI.stims = was.stims; try { stimSet(list); } catch (e) { stimAttach(S.h); toast('This would overlap another stimulus.'); riPlot(); } return; }
  if (k === 'thr') { riSave(); riUI(); riPlot(); return; } if (RI.baseAuto) RI.base = riDefaultBase(S.h); riAnalysisChanged();
}
function pdReset(o) {
  if (o.k === 'base') RI.baseAuto = true; else if (o.k === 'thr') RI.latency = { ...RI.latency, sigma: PD_USUAL.sigma, floor: PD_USUAL.floor }; else if (o.k in PD_USUAL) RI[o.k] = PD_USUAL[o.k]; else return; pdDone(o.k);
}
function pdFields() { for (const [id, v] of [['#znPre', RI.pre], ['#znPost', RI.post], ['#znDelay', RI.delay], ['#znFloor', RI.latency.floor], ['#znSigma', RI.latency.sigma], ['#riBase', riBaseText()]]) if ($(id)) $(id).value = v; pdSync(); }
function pdDraw(g) { // small ends on the bars, so that they are seen to be movable, and the value beside the one in hand
  const css = getComputedStyle(document.documentElement), G = RI.geom, all = pdHandles(), now = PD.drag?.o || PD.hot; if (!G) return; g.save(); g.setLineDash([]);
  for (const o of all) { const on = pdSame(o, now); if (o.k === 'thr') { if (on) { g.strokeStyle = css.getPropertyValue('--accent'); g.lineWidth = 3; g.globalAlpha = .8; g.beginPath(); g.moveTo(o.x0, o.y); g.lineTo(o.x1, o.y); g.stroke(); g.globalAlpha = 1; } continue; }
    g.fillStyle = css.getPropertyValue(on || ['delay', 'post'].includes(o.k) ? '--accent' : '--muted'); const w = on ? 4 : 2, [y, hh] = o.k === 'stim' ? [G.T, on ? 18 : 9] : [G.T + G.ph - (on ? 14 : 8), on ? 14 : 8]; g.fillRect(o.x + (o.in > 0 ? 0 : -w), y, w, hh); }
  const o = now && (all.find(q => pdSame(q, now)) || now); if (o) {
    const s = pdText(o); g.font = '600 12px "Segoe UI", Arial, sans-serif'; const w = g.measureText(s).width + 12, mid = o.k === 'thr' ? Math.min(o.x1, G.L + G.pw) - w / 2 : o.x, X = clamp(mid - w / 2, G.L, G.L + G.pw - w), Y = o.k === 'thr' ? clamp(o.y - 26, G.T, G.T + G.ph - 22) : o.k === 'stim' ? G.T + 22 : G.T + G.ph - 38;
    g.fillStyle = css.getPropertyValue('--panel2'); g.strokeStyle = css.getPropertyValue('--accent'); g.lineWidth = 1; g.beginPath(); g.roundRect(X, Y, w, 20, 4); g.fill(); g.stroke(); g.fillStyle = css.getPropertyValue('--text'); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(s, X + 6, Y + 10.5);
  } g.restore();
}
function pdInit(cv) {
  const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, eat = e => { e.stopImmediatePropagation(); e.preventDefault(); }, cursor = o => { if (!RI.marking) cv.style.cursor = o ? o.k === 'thr' ? 'ns-resize' : 'ew-resize' : ''; };
  cv.addEventListener('pointerdown', e => {
    if (e.button || PD.drag) return; const o = pdHit(...at(e)); if (!o) return; eat(e); cv.setPointerCapture(e.pointerId); const { base, baseAuto, pre, post, delay, latency, stims } = RI; PD.drag = { o, from: at(e), moved: false, was: { base, baseAuto, pre, post, delay, latency, stims } }; RI.hover = -1; riPlot();
  }, true);
  cv.addEventListener('pointermove', e => {
    const p = at(e), d = PD.drag; if (d) { eat(e); if (!d.moved && Math.hypot(p[0] - d.from[0], p[1] - d.from[1]) < 3) return; d.moved = true; pdMove(...p); pdFields(); riPlot(); return; }
    if (e.buttons) return; const o = pdHit(...p); if (!pdSame(o, PD.hot)) { PD.hot = o; cursor(o); if (!o) riPlot(); } if (o) { eat(e); RI.hover = -1; riPlot(); }
  }, true);
  cv.addEventListener('pointerup', e => { if (PD.drag) { eat(e); pdEnd(true); } }, true); cv.addEventListener('pointercancel', () => pdEnd(false), true); cv.addEventListener('pointerleave', () => { if (!PD.drag && PD.hot) { PD.hot = null; cursor(null); } }, true);
  cv.addEventListener('dblclick', e => { const o = pdHit(...at(e)); if (o) { eat(e); if (o.k !== 'stim') pdReset(o); } }, true);
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && PD.drag) { eat(e); pdEnd(false); } }, true);
}

/* ---------- sliders for number fields that are there already ---------- */
// PD_SLIDES (state.js) holds what brings each of them up to date
function pdSlide(id, { range, step, live, usual }) { // range: () => [least, most]; live: what follows during the drag; the field's own change event does the rest
  const n = $(id), r = znNew('input', 'pdSl'); if (!n) return; r.type = 'range'; r.dataset.for = id.slice(1); r.setAttribute('aria-label', n.previousElementSibling?.textContent || n.title); r.title = n.title;
  const sync = () => { const [lo, hi] = range(), v = +n.value; r.min = lo; r.max = Math.max(hi, v || 0); r.step = typeof step === 'function' ? step() : step; r.value = v; r.disabled = n.disabled; };
  r.oninput = () => { n.value = r.value; live?.(+r.value); }; r.onchange = () => { n.dispatchEvent(new Event('change', { bubbles: true })); r.blur(); }; n.addEventListener('input', () => { if (Number.isFinite(n.valueAsNumber)) r.value = n.value; });
  const name = n.previousElementSibling, back = () => { n.value = usual(); n.dispatchEvent(new Event('change', { bubbles: true })); }; if (name?.tagName === 'SPAN') { name.addEventListener('dblclick', back); name.title = 'Double-click for the usual value'; } r.addEventListener('dblclick', back);
  n.closest('.pcrow').classList.add('slRow'); n.before(r); PD_SLIDES.push(sync); sync(); return r;
}
function pdSync() { for (const f of PD_SLIDES) f(); }
function pdRangeSlide(id, count, get) { // two handles for a range that is typed as 3-11
  const n = $(id); if (!n) return; const box = znNew('div', 'pdTwo'), a = znNew('input'), b = znNew('input'); for (const [r, t] of [[a, 'First'], [b, 'Last']]) { r.type = 'range'; r.min = 1; r.step = 1; r.setAttribute('aria-label', t); box.append(r); } box.dataset.for = id.slice(1); n.closest('.pcrow,.drow,label').after(box);
  const paint = () => { const m = Math.max(1, a.max - 1); box.style.setProperty('--a', (a.value - 1) / m); box.style.setProperty('--b', (b.value - 1) / m); a.style.zIndex = +a.value > a.max / 2 ? 2 : 1; };
  const sync = () => { const c = S.h ? count(S.h) : 1; box.hidden = c < 2 || n.closest('.pcrow,.drow,label').style.display === 'none'; if (document.activeElement === a || document.activeElement === b) return; a.max = b.max = c; [a.value, b.value] = get().map(v => v + 1); a.disabled = b.disabled = n.disabled; paint(); };
  for (const r of [a, b]) { r.oninput = () => { if (+a.value > +b.value) { if (r === a) a.value = b.value; else b.value = a.value; } n.value = a.value === b.value ? a.value : a.value + '-' + b.value; paint(); }; r.onchange = () => { r.blur(); n.dispatchEvent(new Event('change', { bubbles: true })); sync(); }; r.ondblclick = () => { [a.value, b.value] = [1, b.max]; n.value = '1-' + b.max; r.blur(); n.dispatchEvent(new Event('change', { bubbles: true })); sync(); }; r.title = 'Drag either end. Double-click for all.'; }
  PD_SLIDES.push(sync); sync();
}

/* ---------- a place beside the plot, instead of a window over it ---------- */
// one at a time: { name, title, cls, x, tools, draw(body) }. draw() is called again whenever the curves, the settings or the selected region change.
function sideOpen(o) {
  const same = PD.side?.name === o.name; sideClose(); if (same && o.toggle) return null; if (!RI.open) riPlotShow(true);
  const el = znNew('div', o.cls || ''), head = znNew('header'), x = znNew('button', '', '×'), body = znNew('div', 'sideBody'); el.id = 'riSide'; x.type = 'button'; x.id = o.x || 'sideX'; x.title = 'Close (Esc)'; x.onclick = () => sideClose(); head.append(znNew('b', '', o.title), ...(o.tools || []), x); el.append(head, body);
  el.addEventListener('keydown', e => { if (e.key === 'Escape') sideClose(); e.stopPropagation(); }); $('#riBody').append(el); PD.side = { ...o, el, body, h: S.h, key: '' }; sideUpdate(); riPlot(); return PD.side; // the plot is narrower now
}
function sideClose() { const s = PD.side; if (!s) return; PD.side = null; clearTimeout(sideUpdate.t); s.el.remove(); s.end?.(); if (RI.open && S.h) riPlot(); }
function sideKey() { const s = PD.side; return JSON.stringify([riSettings(), RI.stims, RI.names, RI.rois.map(r => [r.name, r.bg, r.slot]), RI.rois.indexOf(RI.sel), RI.ch, RI.stale, lookTheme(), s.more?.()]); }
function sideUpdate() {
  const s = PD.side; if (!s) return; if (s.h !== S.h || !RI.open) { sideClose(); return; } const k = sideKey(); if (k === s.key && RI.res === s.res) return; s.key = k; s.res = RI.res;
  try { s.draw(s.body, s.el); } catch (e) { console.error(e); s.body.replaceChildren(znNew('p', 'stErr', String(e.message || e))); }
}
function sideSoon() { if (!PD.side) return; if (PD.side.h !== S.h) { sideClose(); return; } clearTimeout(sideUpdate.t); sideUpdate.t = setTimeout(sideUpdate, PD.drag ? 60 : 30); }

/* ---------- the settings that get one ---------- */
function pdLongest(after) { // the longest rest before a stimulus, or after one: the useful end of the slider
  const e = S.h && S.h.nt > 1 ? riEvents() : []; if (!e.length) return 30; let m = 0; e.forEach((q, i) => { const [a, b] = after ? [q.b, (e[i + 1]?.a ?? S.h.nt) - 1] : [(e[i - 1]?.b ?? -1) + 1, q.a]; m = Math.max(m, pdTime(b) - pdTime(a)); }); return clamp(Math.ceil(m), 1, 600);
}
const pdStep = () => { const s = S.h && pcFileTimes(S.h)?.step; return s > 0 ? s < .2 ? .1 : s < 1 ? .5 : 1 : 1; };
(function () {
  if (!$('#znPre') || !$('#riCv')) return; const curve = () => riPlot(), F = (k, v) => { RI[k] = v; if (RI.baseAuto && k !== 'delay') RI.base = riDefaultBase(S.h); curve(); };
  pdSlide('#znPre', { range: () => [pdStep(), pdLongest(false)], step: pdStep, live: v => F('pre', v), usual: () => PD_USUAL.pre }); pdSlide('#znPost', { range: () => [0, pdLongest(true)], step: pdStep, live: v => F('post', v), usual: () => PD_USUAL.post });
  pdSlide('#znDelay', { range: () => [0, Math.min(60, pdLongest(true))], step: pdStep, live: v => F('delay', v), usual: () => PD_USUAL.delay });
  const L = (k, v) => { if (RI.latency.legacy) return; RI.latency = { ...RI.latency, [k]: v }; curve(); };
  pdSlide('#znFloor', { range: () => [0, 50], step: .5, live: v => L('floor', v), usual: () => PD_USUAL.floor }); pdSlide('#znSigma', { range: () => [1, 10], step: .1, live: v => L('sigma', v), usual: () => PD_USUAL.sigma });
  pdSlide('#znHold', { range: () => RI.latency.seconds ? [.1, 10] : [1, 20], step: () => RI.latency.seconds ? .1 : 1, live: v => L(RI.latency.seconds ? 'seconds' : 'frames', v), usual: () => RI.latency.seconds ? PD_USUAL.seconds : PD_USUAL.frames });
  pdRangeSlide('#pzR', h => h.nz, () => [PC.z0, PC.z1]); pdRangeSlide('#xdZR', h => h.nz, () => $('#xdWhat').value === 'current' ? [S.z, S.z] : [PC.z0, PC.z1]); pdRangeSlide('#xdTR', h => h.nt, () => [PC.t0, PC.t1]); if ($('#mvTR')) pdRangeSlide('#mvTR', h => h.nt, () => [PC.t0, PC.t1]); if ($('#v3Z')) pdRangeSlide('#v3Z', h => h.nz, () => [PC.z0, PC.z1]);
})();

/* ---------- sizes on the image: the radius of a cell, and the pixel size from a scale bar ---------- */
function pdRing(g, v) { // a circle of the chosen size on the selected region, or in the middle of what is shown
  const um = +$(AT.ring || '#sdR').value, px = sdPx(S.h); if (!(um > 0) || !(px > 0)) return; const r = um / px, o = RI.sel && riPose(RI.sel, S.t), x = o ? v.ox + o.cx * v.scale : stage.clientWidth / 2, y = o ? v.oy + o.cy * v.scale : stage.clientHeight / 2, R = r * v.scale, t = um + ' µm';
  for (const [w, c] of [[4, 'rgba(0,0,0,.6)'], [2, '#ffd200']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke(); } g.font = '600 13px system-ui, sans-serif'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.8)'; g.fillStyle = '#ffd200'; g.strokeText(t, x + R + 6, y + 4); g.fillText(t, x + R + 6, y + 4);
}
(function () {
  const n = $('#sdR'); if (!n) return; const see = on => { if (on ? AT.show === pdRing : AT.show !== pdRing) { if (on) draw(); return; } if (on && AT.show) return; AT.ring = ''; AT.show = on ? pdRing : null; draw(); };
  const px = znNew('input'), tools = { live: true, drawn: new Set() }; px.type = 'number'; px.hidden = true; px.onchange = () => { const c = $('#sdC') || n; c.value = Math.round(px.value / 2 * sdPx(S.h) * 10) / 10; c.dispatchEvent(new Event('change', { bubbles: true })); }; // a cell measured on the image: its real size
  const row = znNew('div', 'pdSize'), r = pdSlide('#sdR', { range: () => [.5, 30], step: .1, live: () => see(true), usual: () => 6.5 }), b = adDrawButton(tools, { key: 'sdR', draw: 'diameter', step: .1, min: .1, max: 1e5 }, px); n.closest('.pcrow').after(row); row.append(px, b); const was = b.onclick; b.onclick = () => { if (S.h && !(sdPx(S.h) > 0)) { toast('The pixel size is not known. Type it first.'); return; } was(); };
  n.addEventListener('focus', () => see(true)); n.addEventListener('blur', () => see(false)); n.addEventListener('input', () => see(true)); r.addEventListener('change', () => see(false)); r.addEventListener('pointerup', () => setTimeout(() => see(false)));
})();
function pdCircle(row) { // the size of the circles: called by tsBuild
  const n = row.querySelector('#sdC'), see = on => { if (on) { if (AT.show && AT.show !== pdRing) return; AT.ring = '#sdC'; AT.show = pdRing; draw(); } else if (AT.show === pdRing) { AT.show = null; AT.ring = ''; draw(); } };
  n.onchange = () => { sdCircleSet(n.valueAsNumber || 0); see(false); }; n.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') n.blur(); });
  document.body.append(row); const r = pdSlide('#sdC', { range: () => [.5, 30], step: .1, live: () => see(true), usual: () => '' }); r.title = 'Double-click: automatic'; r.addEventListener('pointerup', () => setTimeout(() => see(false)));
}
function pdBar(done) { // "a line of [10] µm: drag along it"
  const box = znNew('span', 'pdBar'), um = znNew('input'), len = znNew('input'); um.type = len.type = 'number'; len.hidden = true; um.min = 0; um.step = 'any'; um.value = store.get('barUm', 10) || 10; um.title = 'Length written at the scale bar'; um.onkeydown = e => e.stopPropagation(); um.setAttribute('aria-label', um.title);
  len.onchange = () => { const v = um.valueAsNumber, l = len.valueAsNumber; if (!(v > 0) || !(l > 0)) { toast('Type the length of the scale bar first.'); return; } store.set('barUm', v); done(+(v / l).toPrecision(4)); };
  const b = adDrawButton({ live: true, drawn: new Set() }, { key: 'bar', draw: 'length', text: l => l.toFixed(1) + ' px' + (um.valueAsNumber > 0 ? ' = ' + um.valueAsNumber + ' µm · ' + +(um.valueAsNumber / l).toPrecision(4) + ' µm/px' : '') }, len); b.textContent = 'Drag along it'; box.append(znNew('span', '', 'or a scale bar of'), um, znNew('span', '', 'µm'), b, len); return box;
}
if ($('#sdPxRow')) { const r = znNew('div', 'pcrow'); r.id = 'sdBarRow'; r.append(pdBar(v => pxType(v))); $('#sdPxRow').append(r); }
