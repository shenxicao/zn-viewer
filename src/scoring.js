/* ================= scoring overlay: numbered cells, circles, text, measurements ================= */
const ANN_COLORS = { Yellow: '#ffe14a', White: '#ffffff', Cyan: '#4ae3ff', Magenta: '#ff5ad6', Red: '#ff5a4a', Green: '#5dff6e', Orange: '#ffa63d' };
const CAT_COLORS = ['#ffe14a', '#ff5ad6', '#4ae3ff', '#ffa63d', '#b8ff5a', '#ffffff', '#ff7a6a', '#b08cff', '#5dffc8'];
const ANN_DEF_CATS = ['Category 1', 'Category 2'];
const A = {
  marks: [], cats: store.get('annCats', ANN_DEF_CATS), cat: 0, tool: 'pan', sel: null, show: true,
  allZ: store.get('annAllZ', false), color: store.get('annColor', 'Yellow'),
  undo: [], node: null, path: null, act: null, warned: false, corrupt: false, textAt: null,
};
if (!Array.isArray(A.cats) || !A.cats.length) A.cats = ANN_DEF_CATS.slice();
if (!ANN_COLORS[A.color]) A.color = 'Yellow';
const catColor = name => CAT_COLORS[Math.max(0, A.cats.indexOf(name)) % CAT_COLORS.length];
const r1 = v => Math.round(v * 10) / 10, r4 = v => Math.round(v * 1e4) / 1e4; // r4: for the ends of a line, which are measured

const znPosTag = () => S.h && S.h.np > 1 && S.h.pos > 0 ? '.pos' + (S.h.pos + 1) : ''; // records of the 2nd, 3rd… position of a multi-position file get their own name
function annToFile(m) {
  const o = { type: m.type };
  if (m.type === 'cell') { o.number = m.n; o.category = m.cat; }
  if (m.type === 'line') { o.x1 = r4(m.x1); o.y1 = r4(m.y1); o.x2 = r4(m.x2); o.y2 = r4(m.y2); const L = annLen(m); o.length = +L.v.toFixed(3); o.length_unit = L.u === 'µm' ? 'um' : 'px'; }
  else { o.x = r1(m.x); o.y = r1(m.y); }
  if (m.type === 'ellipse') { o.rx = r1(m.rx); o.ry = r1(m.ry); }
  if (m.type === 'text') o.text = m.text;
  o.z = m.z < 0 ? 'MAX' : m.z + 1; o.t = m.t + 1;
  if (m.type !== 'cell') o.color = m.color;
  return o;
}
function annFromFile(o) {
  if (!o || !['cell', 'ellipse', 'text', 'line'].includes(o.type)) return null;
  const m = { type: o.type, z: o.z === 'MAX' ? -1 : (+o.z || 1) - 1, t: (+o.t || 1) - 1 };
  if (o.type === 'line') { m.x1 = +o.x1; m.y1 = +o.y1; m.x2 = +o.x2; m.y2 = +o.y2; if (![m.x1, m.y1, m.x2, m.y2].every(isFinite)) return null; }
  else { m.x = +o.x; m.y = +o.y; if (!isFinite(m.x) || !isFinite(m.y)) return null; }
  if (o.type === 'cell') { m.n = +o.number || 0; m.cat = String(o.category == null ? '' : o.category); }
  if (o.type === 'ellipse') { m.rx = +o.rx || 1; m.ry = +o.ry || 1; }
  if (o.type === 'text') m.text = String(o.text || '');
  if (o.type !== 'cell') m.color = ANN_COLORS[o.color] ? o.color : 'Yellow';
  return m;
}
function annLoad(node) {
  annCancelText();
  A.marks = []; A.sel = null; A.undo = []; A.act = null; A.node = node; A.corrupt = false;
  A.path = NATIVE && node.src.path ? node.src.path + znPosTag() + '.scoring.json' : null;
  A.cats = store.get('annCats', ANN_DEF_CATS); if (!Array.isArray(A.cats) || !A.cats.length) A.cats = ANN_DEF_CATS.slice();
  if (A.path) {
    const txt = dvn.readText(A.path);
    if (txt != null) {
      try {
        const j = JSON.parse(txt);
        if (Array.isArray(j.categories) && j.categories.length) A.cats = j.categories.map(String);
        A.marks = (j.marks || []).map(annFromFile).filter(Boolean);
        for (const m of A.marks) if (m.type === 'cell' && !A.cats.includes(m.cat)) A.cats.push(m.cat);
        node.scored = A.marks.length > 0;
      } catch (e) { A.corrupt = true; toast('The scoring record for this image could not be read, so it is left untouched and new marks will not be saved: ' + dvn.basename(A.path), 9000); }
    }
  }
  if (A.cat >= A.cats.length) A.cat = 0;
  annUI();
}
function annCounts() {
  // number of marks in every category
  const c = {};
  for (const n of A.cats) c[n] = 0;
  for (const m of A.marks) if (m.type === 'cell') c[m.cat] = (c[m.cat] || 0) + 1;
  return c;
}
function annSave() {
  if (!A.path || A.corrupt || !S.h) return;
  const h = S.h, node = A.node, had = !!node.scored;
  try {
    if (!A.marks.length) { if (had || dvn.exists(A.path)) dvn.remove(A.path); node.scored = false; }
    else {
      const doc = {
        app: 'ZN_Viewer', format: 1, image: node.name, width: h.nx, height: h.ny, sections: h.nz, timepoints: h.nt,
        pixel_size_um: h.dx > 0 ? [+h.dx.toFixed(5), +(h.dy || h.dx).toFixed(5)] : null, z_step_um: h.dz > 0 ? +h.dz.toFixed(4) : null,
        scored_by: dvn.user, saved: new Date().toISOString(),
        coordinates: 'x and y are in pixels from the top-left corner of the image as displayed (same as ImageJ). z and t count from 1; z "MAX" means the mark was drawn on the maximum projection.',
        categories: A.cats, counts: annCounts(), marks: A.marks.map(annToFile),
      };
      dvn.writeText(A.path, JSON.stringify(doc, null, 1)); node.scored = true;
    }
    if (had !== node.scored) renderTree();
  } catch (e) { if (!A.warned) { A.warned = true; toast('Could not save the scoring record next to the image (is the folder read-only?): ' + e.message, 9000); } }
}
function annPushUndo() { A.undo.push(JSON.stringify(A.marks)); if (A.undo.length > 100) A.undo.shift(); ED.aRedo=[];edPush({kind:'ann'}); }
function annChanged() { annSave(); annUI(); draw(); }
function annUndo() { if (!S.h || !A.undo.length) return; annCancelText(); A.marks = JSON.parse(A.undo.pop()); A.sel = null; A.act = null; annChanged(); }
function annNextN() {
  let n = 0;
  for (const m of A.marks) if (m.type === 'cell' && m.n > n) n = m.n;
  return n + 1;
}
function annVis(m) {
  const h = S.h; if (!h) return 0;
  if (h.nt > 1 && m.t !== S.t) return 0;
  if (S.proj || m.z === S.z) return 1;
  return A.allZ && m.z >= 0 ? 0.4 : 0;
}
function annVisibleCount() { if (!A.show) return 0; let n = 0; for (const m of A.marks) if (annVis(m)) n++; return n; }
function annLen(m) {
  // length = sqrt((dx x pixel width)^2 + (dy x pixel height)^2)
  const h = S.h, dx = m.x2 - m.x1, dy = m.y2 - m.y1;
  return h && h.dx > 0 ? { v: Math.hypot(dx * h.dx, dy * (h.dy || h.dx)), u: 'µm' } : { v: Math.hypot(dx, dy), u: 'px' };
}
const annLenLabel = m => {
  const L = annLen(m);
  return L.v.toFixed(L.u === 'px' ? 1 : 2) + ' ' + L.u;
};

/* ---------- painting (used for the screen and for saved pictures) ---------- */
function annOutlined(g, s, x, y, col, f) { g.lineWidth = 3 * f; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); }
const annFont = (px, f) => `bold ${Math.round(px * f)}px "Segoe UI", Arial, sans-serif`;
function annPaintMark(g, m, k, tx, ty, f, sel) {
  const X = x => x * k + tx, Y = y => y * k + ty;
  const col = m.type === 'cell' ? catColor(m.cat) : (ANN_COLORS[m.color] || ANN_COLORS.Yellow);
  const handle = (x, y) => { g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 1; g.fillRect(x - 3.5, y - 3.5, 7, 7); g.strokeRect(x - 3.5, y - 3.5, 7, 7); };
  g.setLineDash([]); g.textAlign = 'left';
  if (m.type === 'cell') {
    const x = X(m.x), y = Y(m.y);
    g.beginPath(); g.arc(x, y, 3 * f, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = f; g.strokeStyle = '#000'; g.stroke();
    g.font = annFont(13, f); annOutlined(g, String(m.n), x + 5 * f, y - 4 * f, col, f);
    if (sel) { g.beginPath(); g.arc(x, y, 8, 0, 7); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]); }
  } else if (m.type === 'ellipse') {
    const x = X(m.x), y = Y(m.y), rx = Math.max(0.5, m.rx * k), ry = Math.max(0.5, m.ry * k);
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7);
    g.lineWidth = 4 * f; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke(); g.lineWidth = 2 * f; g.strokeStyle = col; g.stroke();
    if (sel) { handle(x + rx, y); handle(x - rx, y); handle(x, y + ry); handle(x, y - ry); }
  } else if (m.type === 'line') {
    const x1 = X(m.x1), y1 = Y(m.y1), x2 = X(m.x2), y2 = Y(m.y2);
    const L = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / L * 5 * f, ny = (x2 - x1) / L * 5 * f;
    const path = () => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.moveTo(x1 - nx, y1 - ny); g.lineTo(x1 + nx, y1 + ny); g.moveTo(x2 - nx, y2 - ny); g.lineTo(x2 + nx, y2 + ny); };
    path(); g.lineWidth = 4 * f; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke(); path(); g.lineWidth = 2 * f; g.strokeStyle = col; g.stroke();
    g.font = annFont(12, f); g.textAlign = 'center';
    const off = (ny < 0 ? 1 : -1) * 2.2; annOutlined(g, annLenLabel(m), (x1 + x2) / 2 + nx * off, (y1 + y2) / 2 + ny * off + 4 * f, col, f); g.textAlign = 'left';
    if (sel) { handle(x1, y1); handle(x2, y2); }
  } else if (m.type === 'text') {
    const x = X(m.x), y = Y(m.y); g.font = annFont(14, f); annOutlined(g, m.text, x, y, col, f);
    if (sel) { const w = g.measureText(m.text).width; g.lineWidth = 1; g.strokeStyle = '#fff'; g.setLineDash([3, 3]); g.strokeRect(x - 3, y - 15 * f, w + 6, 20 * f); g.setLineDash([]); }
  }
}
function annPaint(g, k, tx, ty, f, live) {
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.textBaseline = 'alphabetic';
  for (const m of A.marks) { const a = annVis(m); if (!a) continue; g.globalAlpha = a; annPaintMark(g, m, k, tx, ty, f, live && m === A.sel); }
  if (live && A.act && A.act.draft) { g.globalAlpha = 1; annPaintMark(g, A.act.draft, k, tx, ty, f, false); }
  g.restore();
}
function annDrawScreen() { if (A.show && S.h) annPaint(ctx, S.view.scale, S.view.ox, S.view.oy, 1, true); riPaint(ctx, S.view.scale, S.view.ox, S.view.oy, 1, A.tool === 'roi'); pcDrawScreen(); }
function annDrawExport(g) { if (A.show && S.h) annPaint(g, 1, 0, 0, Math.max(1, S.h.nx / 700), false); if (S.h) riPaint(g, 1, 0, 0, Math.max(1, S.h.nx / 700), false); }

/* ---------- mouse ---------- */
function annPt(e) { const r = stage.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top; return { sx, sy, x: (sx - S.view.ox) / S.view.scale, y: (sy - S.view.oy) / S.view.scale }; }
function annHit(sx, sy) {
  const k = S.view.scale, X = x => x * k + S.view.ox, Y = y => y * k + S.view.oy, near = (x, y, d) => Math.hypot(sx - x, sy - y) <= d;
  for (let i = A.marks.length - 1; i >= 0; i--) {
    const m = A.marks[i]; if (annVis(m) !== 1) continue;
    if (m.type === 'cell') {
      const x = X(m.x), y = Y(m.y); if (near(x, y, 9)) return { m, part: 'move' };
      ctx.font = annFont(13, 1); const w = ctx.measureText(String(m.n)).width; if (sx >= x + 3 && sx <= x + 7 + w && sy >= y - 17 && sy <= y - 1) return { m, part: 'move' };
    } else if (m.type === 'text') {
      const x = X(m.x), y = Y(m.y); ctx.font = annFont(14, 1); const w = ctx.measureText(m.text).width; if (sx >= x - 3 && sx <= x + w + 3 && sy >= y - 16 && sy <= y + 5) return { m, part: 'move' };
    } else if (m.type === 'line') {
      const x1 = X(m.x1), y1 = Y(m.y1), x2 = X(m.x2), y2 = Y(m.y2);
      if (near(x1, y1, 8)) return { m, part: 'p1' }; if (near(x2, y2, 8)) return { m, part: 'p2' };
      const L2 = (x2 - x1) ** 2 + (y2 - y1) ** 2 || 1, u = clamp(((sx - x1) * (x2 - x1) + (sy - y1) * (y2 - y1)) / L2, 0, 1);
      if (near(x1 + u * (x2 - x1), y1 + u * (y2 - y1), 6)) return { m, part: 'move' };
    } else if (m.type === 'ellipse') {
      const x = X(m.x), y = Y(m.y), rx = Math.max(1, m.rx * k), ry = Math.max(1, m.ry * k);
      if (m === A.sel) { if (near(x + rx, y, 8) || near(x - rx, y, 8)) return { m, part: 'rx' }; if (near(x, y + ry, 8) || near(x, y - ry, 8)) return { m, part: 'ry' }; }
      const v = Math.hypot((sx - x) / rx, (sy - y) / ry); if (Math.abs(v - 1) * Math.min(rx, ry) <= 7) return { m, part: 'move' };
    }
  }
  return null;
}
function annDown(e) {
  if (e.button !== 0 || e.altKey) return false; // Option/Alt + drag always pans, like right-drag
  annCommitText();
  if (pcViewLocked()) return true; // only the crop box or the panels are shown: nothing to draw on
  if (A.tool === 'crop') return pcDown(e, annPt(e));
  if (A.tool === 'roi') return riDown(e, annPt(e));
  if (!A.show) { if (A.tool === 'pan') return false; A.show = true; }
  const p = annPt(e), hit = annHit(p.sx, p.sy), h = S.h;
  if (hit && (A.tool === 'pan' || hit.m === A.sel || hit.m.type === A.tool)) {
    stage.focus(); A.sel = hit.m; annPushUndo();
    A.act = { kind: 'drag', m: hit.m, part: hit.part, x0: p.x, y0: p.y, orig: Object.assign({}, hit.m), moved: false };
    stage.setPointerCapture(e.pointerId); annUI(); draw(); return true;
  }
  if (A.tool === 'pan') { if (A.sel) { A.sel = null; annUI(); draw(); } return false; }
  if (p.x < 0 || p.y < 0 || p.x > h.nx || p.y > h.ny) return false;
  stage.focus();
  const base = { z: S.proj ? -1 : S.z, t: S.t };
  if (A.tool === 'cell') {
    annPushUndo();
    const m = Object.assign({ type: 'cell', x: p.x, y: p.y, n: annNextN(), cat: A.cats[A.cat] || A.cats[0] }, base);
    A.marks.push(m); A.sel = m; A.act = { kind: 'drag', m, part: 'move', x0: p.x, y0: p.y, orig: Object.assign({}, m), moved: false, fresh: true };
    stage.setPointerCapture(e.pointerId); annChanged(); return true;
  }
  if (A.tool === 'ellipse') { A.sel = null; A.act = { kind: 'new', x0: p.x, y0: p.y, draft: Object.assign({ type: 'ellipse', x: p.x, y: p.y, rx: 0, ry: 0, color: A.color }, base) }; stage.setPointerCapture(e.pointerId); return true; }
  if (A.tool === 'line') { A.sel = null; A.act = { kind: 'new', x0: p.x, y0: p.y, draft: Object.assign({ type: 'line', x1: p.x, y1: p.y, x2: p.x, y2: p.y, color: A.color }, base) }; stage.setPointerCapture(e.pointerId); return true; }
  if (A.tool === 'text') { e.preventDefault(); annStartText(p, null); return true; }
  return false;
}
function annMove(e) {
  if (PC.act) return pcMove(e, annPt(e));
  if (RI.act) return riMove(e, annPt(e));
  const a = A.act; if (!a) return false;
  const p = annPt(e), dx = p.x - a.x0, dy = p.y - a.y0;
  if (a.kind === 'drag') {
    const m = a.m, o = a.orig;
    if (!a.moved && Math.hypot(dx, dy) * S.view.scale < 2) return true;
    a.moved = true;
    if (a.part === 'p1') { m.x1 = p.x; m.y1 = p.y; }
    else if (a.part === 'p2') { m.x2 = p.x; m.y2 = p.y; }
    else if (a.part === 'rx') m.rx = Math.max(1, Math.abs(p.x - m.x));
    else if (a.part === 'ry') m.ry = Math.max(1, Math.abs(p.y - m.y));
    else if (m.type === 'line') { m.x1 = o.x1 + dx; m.y1 = o.y1 + dy; m.x2 = o.x2 + dx; m.y2 = o.y2 + dy; }
    else { m.x = o.x + dx; m.y = o.y + dy; }
  } else {
    const d = a.draft;
    if (d.type === 'ellipse') {
      let w = dx, hh = dy; if (e.shiftKey) { const s = Math.max(Math.abs(w), Math.abs(hh)); w = Math.sign(w || 1) * s; hh = Math.sign(hh || 1) * s; }
      d.x = a.x0 + w / 2; d.y = a.y0 + hh / 2; d.rx = Math.abs(w) / 2; d.ry = Math.abs(hh) / 2;
    } else { d.x2 = p.x; d.y2 = p.y; }
  }
  draw(); if (A.sel || a.draft) annSelInfo(a.draft || A.sel);
  return true;
}
function annUp(e) {
  if (pcUp()) return;
  if (riUp()) return;
  const a = A.act; if (!a) return; A.act = null;
  if (a.kind === 'drag') { if (a.moved) annChanged(); else if (!a.fresh) A.undo.pop(); return; }
  const d = a.draft, k = S.view.scale;
  const ok = d.type === 'ellipse' ? d.rx * k > 2 && d.ry * k > 2 : Math.hypot(d.x2 - d.x1, d.y2 - d.y1) * k > 3;
  if (ok) { annPushUndo(); A.marks.push(d); A.sel = d; annChanged(); } else { annUI(); draw(); }
}
function annDbl(e) {
  const p = annPt(e), hit = annHit(p.sx, p.sy);
  if (hit && hit.m.type === 'text') { annStartText(p, hit.m); return true; }
  return A.tool !== 'pan' || !!hit;
}
/* ---------- typing text on the image ---------- */
function annStartText(p, m) {
  const inp = $('#annText'), k = S.view.scale;
  A.textAt = { x: m ? m.x : p.x, y: m ? m.y : p.y, m, z: S.proj ? -1 : S.z, t: S.t };
  inp.value = m ? m.text : '';
  inp.style.left = Math.round(A.textAt.x * k + S.view.ox - 4) + 'px'; inp.style.top = Math.round(A.textAt.y * k + S.view.oy - 17) + 'px';
  inp.style.display = 'block'; setTimeout(() => { inp.focus(); inp.select(); }, 0);
}
function annCancelText() { A.textAt = null; const i = $('#annText'); if (i) i.style.display = 'none'; }
function annCommitText() {
  const a = A.textAt; if (!a) return; const val = $('#annText').value.trim(); annCancelText();
  if (a.m) { if (val === a.m.text) return; annPushUndo(); if (val) a.m.text = val; else { A.marks.splice(A.marks.indexOf(a.m), 1); A.sel = null; } annChanged(); }
  else if (val) { annPushUndo(); const m = { type: 'text', x: a.x, y: a.y, text: val, color: A.color, z: a.z, t: a.t }; A.marks.push(m); A.sel = m; annChanged(); }
}
/* ---------- keyboard ---------- */
function annSetTool(t) { annCommitText(); A.tool = t; if (t !== 'pan' && t !== 'roi') A.show = true; if (t === 'roi') { RI.show = true; const sec = $('#riSec'); if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: 'nearest' }); } annUI(); riUI(); pcUI(); draw(); }
function annDeleteSel() { if (!A.sel) return; annPushUndo(); A.marks.splice(A.marks.indexOf(A.sel), 1); A.sel = null; annChanged(); }
function annKey(e) {
  const k = e.key.toLowerCase();
  if (A.tool === 'roi' && riKey(e)) return true;
  if (k === 'r') { annSetTool('roi'); return true; }
  if (A.tool === 'cell' && /^[1-9]$/.test(k) && +k <= A.cats.length) { annPickCat(+k - 1); return true; }
  if (k === 'escape') { if (A.sel) { A.sel = null; annUI(); draw(); } else annSetTool('pan'); return true; }
  if (k === 'v') { annSetTool('pan'); return true; }
  if (k === 'c') { annSetTool('cell'); return true; }
  if (k === 'e') { annSetTool('ellipse'); return true; }
  if (k === 't') { annSetTool('text'); return true; }
  if (k === 'm') { annSetTool('line'); return true; }
  if (k === 'x') { annSetTool('crop'); return true; }
  if (k === 'l') { if (PC.crop) pcSetLock(!PC.lock); return true; }
  if (A.tool === 'crop' && '[]{}'.includes(e.key)) { const c = pcLive(); pcSetAngle((c ? c.ang : PC.ang) + ('[{'.includes(e.key) ? -1 : 1) * (e.shiftKey ? 15 : 1)); return true; }
  if (k === 'h') { A.show = !A.show; annUI(); draw(); return true; }
  if ((k === 'delete' || k === 'backspace') && A.sel) { annDeleteSel(); return true; }
  return false;
}
/* ---------- side panel ---------- */
function annPickCat(i) {
  A.cat = i;
  if (A.sel && A.sel.type === 'cell' && A.sel.cat !== A.cats[i]) { annPushUndo(); A.sel.cat = A.cats[i]; annChanged(); } else annUI();
}
function annSelInfo(m) {
  const el = $('#annSel'); if (!m) { el.textContent = ''; return; }
  const h = S.h, um = h && h.dx > 0, zt = m.z < 0 ? 'max projection' : 'Z ' + (m.z + 1);
  if (m.type === 'cell') el.textContent = `Selected: cell ${m.n} — ${m.cat} (${zt}). Click a category to change it.`;
  else if (m.type === 'line') el.textContent = `Selected: measurement ${annLenLabel(m)} (${zt})`;
  else if (m.type === 'ellipse') el.textContent = `Selected: circle ${um ? (m.rx * 2 * h.dx).toFixed(2) + ' × ' + (m.ry * 2 * (h.dy || h.dx)).toFixed(2) + ' µm' : (m.rx * 2).toFixed(0) + ' × ' + (m.ry * 2).toFixed(0) + ' px'} (${zt})`;
  else el.textContent = `Selected: text (${zt}). Double-click it to edit.`;
}
function annUI() {
  if (!$('#annSec')) return;
  document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === A.tool));
  stage.style.cursor = A.tool === 'pan' ? '' : 'crosshair';
  const counts = annCounts(), box = $('#annCats'); box.innerHTML = '';
  A.cats.forEach((name, i) => {
    const b = document.createElement('button'); b.className = 'annCat' + (i === A.cat ? ' on' : ''); b.title = 'Cells you click with the Count tool get this category' + (i < 9 ? ` (key ${i + 1} while counting)` : '');
    const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = CAT_COLORS[i % CAT_COLORS.length];
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = name;
    const ct = document.createElement('span'); ct.className = 'ct'; ct.textContent = counts[name] || 0;
    b.append(sw, nm, ct); b.onclick = () => annPickCat(i); box.appendChild(b);
  });
  $('#annShow').checked = A.show; $('#annAllZ').checked = A.allZ; $('#annColor').value = A.color;
  const nCell = A.marks.filter(m => m.type === 'cell').length, nEl = A.marks.filter(m => m.type === 'ellipse').length, nTx = A.marks.filter(m => m.type === 'text').length, nLn = A.marks.filter(m => m.type === 'line').length;
  const parts = []; if (nCell) parts.push(nCell + (nCell === 1 ? ' cell' : ' cells')); if (nEl) parts.push(nEl + (nEl === 1 ? ' circle' : ' circles')); if (nTx) parts.push(nTx + ' text'); if (nLn) parts.push(nLn + (nLn === 1 ? ' measurement' : ' measurements'));
  const st = $('#annStatus');
  if (!S.h) st.textContent = 'Open an image, pick a tool, then click or drag on the image.';
  else if (!A.marks.length) st.textContent = 'No marks on this image yet.';
  else st.textContent = parts.join(' · ') + (A.corrupt ? ' — NOT saved' : A.path ? ' — saved as ' + dvn.basename(A.path) : ' — not saved to disk');
  st.title = A.path || '';
  annSelInfo(A.sel);
  const has = !!S.h;
  $('#annUndo').disabled = !A.undo.length; $('#annDel').disabled = !A.sel; $('#annRenum').disabled = !nCell; $('#annClear').disabled = !A.marks.length;
  $('#annCopy').disabled = !has; $('#annCsv').disabled = !(NATIVE && S.root && S.root.src.path);
}
function annApplyCats(text) {
  const names = []; for (let s of text.split(',')) { s = s.trim().slice(0, 40); if (s && !names.includes(s)) names.push(s); }
  if (!names.length) return;
  const used = A.marks.some(m => m.type === 'cell');
  if (used) annPushUndo();
  if (names.length === A.cats.length) { const map = {}; A.cats.forEach((o, i) => map[o] = names[i]); for (const m of A.marks) if (m.type === 'cell' && map[m.cat]) m.cat = map[m.cat]; } // same number of names = rename
  A.cats = names.slice(0, 9);
  for (const m of A.marks) if (m.type === 'cell' && !A.cats.includes(m.cat)) A.cats.push(m.cat);
  if (A.cat >= A.cats.length) A.cat = 0;
  store.set('annCats', A.cats);
  if (used) annChanged(); else annUI();
}
/* ---------- tables for Excel ---------- */
const csvCell = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
const csvText = rows => '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
async function annCopyCounts() {
  if (!S.h) return; const c = annCounts(), names = Object.keys(c), total = names.reduce((s, n) => s + c[n], 0);
  try { await pvCopyTable([['Image', ...names, 'Total'], [S.openNode.name, ...names.map(n => c[n]), total]], ['ZN Viewer ' + ZN_VERSION + ' - cells counted by hand', '', pvSaved(), ...pvSource(), 'Marks: ' + JSON.stringify(A.marks.filter(m => m.type === 'cell'))].join('\r\n')); toastOk('Counts copied — paste into Excel.'); } catch (e) { toast('Copy failed: ' + e.message); }
}
async function annFolderCsv() {
  if (!NATIVE || !S.root || !S.root.src.path) { toast('Open a folder first.'); return; }
  const root = S.root.src.path, recs = [];
  async function walk(dir, depth) {
    let ents; try { ents = await dvn.readDir(dir); } catch (e) { return; }
    ents.sort((a, b) => natCmp(a.name, b.name));
    for (const e of ents) {
      const p = dvn.join(dir, e.name);
      if (e.dir) { if (depth < 6 && !/^[.$]/.test(e.name)) await walk(p, depth + 1); }
      else if (/\.scoring\.json$/i.test(e.name)) { try { const j = JSON.parse(await dvn.readRecord(p)); if (j && Array.isArray(j.marks)) { const own = e.name.replace(/(\.pos\d+)?\.scoring\.json$/i, ''); recs.push({ folder: dvn.relative(root, dir) || '.', j, from: [p, ...(ents.some(x => x.name === own) ? [dvn.join(dir, own)] : [])] }); } } catch (err) { } }
    }
  }
  showBusy(true); await walk(root, 0); showBusy(false);
  if (!recs.length) { toast('No scoring records were found in this folder or its subfolders.'); return; }
  const cats = []; for (const r of recs) { for (const n of r.j.categories || []) if (!cats.includes(n)) cats.push(n); for (const m of r.j.marks) if (m.type === 'cell' && !cats.includes(m.category)) cats.push(m.category); }
  const counts = [['Folder', 'Image', 'Scored by', 'Saved', 'Total cells', ...cats, 'Circles', 'Text notes', 'Measurements']];
  const marks = [['Folder', 'Image', 'Type', 'Number', 'Category', 'Text', 'Z', 'T', 'X (px)', 'Y (px)', 'X (um)', 'Y (um)', 'Length', 'Length unit', 'Width (um)', 'Height (um)']];
  for (const { folder, j } of recs) {
    const c = {}; let cells = 0, el = 0, tx = 0, ln = 0; const ps = j.pixel_size_um;
    for (const m of j.marks) {
      if (m.type === 'cell') { cells++; c[m.category] = (c[m.category] || 0) + 1; } else if (m.type === 'ellipse') el++; else if (m.type === 'text') tx++; else if (m.type === 'line') ln++;
      const x = m.type === 'line' ? (m.x1 + m.x2) / 2 : m.x, y = m.type === 'line' ? (m.y1 + m.y2) / 2 : m.y;
      marks.push([folder, j.image, m.type === 'ellipse' ? 'circle' : m.type === 'line' ? 'measurement' : m.type, m.number, m.category, m.text, m.z, m.t, r1(x), r1(y),
        ps ? (x * ps[0]).toFixed(3) : '', ps ? (y * ps[1]).toFixed(3) : '', m.length, m.length_unit,
        m.type === 'ellipse' && ps ? (2 * m.rx * ps[0]).toFixed(3) : '', m.type === 'ellipse' && ps ? (2 * m.ry * ps[1]).toFixed(3) : '']);
    }
    counts.push([folder, j.image, j.scored_by, (j.saved || '').replace('T', ' ').slice(0, 16), cells, ...cats.map(n => c[n] || 0), el, tx, ln]);
  }
  const p = await pvTablePath('Save scoring table', dvn.join(root, (dvn.basename(root) || 'folder') + '_scoring_counts.csv')); if (!p) return;
  const p2 = p.replace(/(_counts)?(\.\w+)$/i, '_marks$2'), text = ['ZN Viewer ' + ZN_VERSION + ' - record of scoring tables for a folder', '', pvSaved(), 'Folder: ' + dvn.basename(root) + ' (with subfolders)', 'Images: ' + recs.length, 'Categories: ' + (cats.join(', ') || 'none'), '', 'The marks were set by hand and saved beside each image (.scoring.json). The first table counts them for each image, the second lists every mark: positions in pixels from the top left, and in um where the pixel size is known.', ...recs.map(r => '  ' + (r.folder === '.' ? '' : r.folder + '/') + r.j.image + ': ' + r.j.marks.length + ' marks' + (r.j.scored_by ? ', scored by ' + r.j.scored_by : '') + (r.j.saved ? ', ' + r.j.saved : '')), '', 'The image files were not changed.'].join('\r\n') + '\r\n';
  try { await pvRecord([p, p2], text, { sources: [...new Set(recs.flatMap(r => r.from))], data: null, previous: [] }); await dvn.writeText(p, csvText(counts)); await dvn.writeText(p2, csvText(marks)); toastOk(`Saved ${recs.length} scored image${recs.length === 1 ? '' : 's'}: ${dvn.basename(p)} and ${dvn.basename(p2)}`); dvn.showItem(p); }
  catch (e) { toast('Could not save the table (is it open in Excel?): ' + e.message, 8000); }
}
/* ---------- wiring ---------- */
(function () {
  const inp = document.createElement('input'); inp.id = 'annText'; inp.spellcheck = false; inp.placeholder = 'type, then Enter'; stage.appendChild(inp);
  inp.addEventListener('pointerdown', e => e.stopPropagation()); inp.addEventListener('dblclick', e => e.stopPropagation());
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { annCommitText(); stage.focus(); } else if (e.key === 'Escape') { annCancelText(); stage.focus(); } });
  inp.addEventListener('blur', () => annCommitText());
  stage.addEventListener('contextmenu', e => e.preventDefault());
  document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => annSetTool(b.dataset.tool));
  $('#annColor').innerHTML = Object.keys(ANN_COLORS).map(k => `<option>${k}</option>`).join('');
  $('#annColor').onchange = e => { A.color = e.target.value; store.set('annColor', A.color); if (A.sel && A.sel.type !== 'cell') { annPushUndo(); A.sel.color = A.color; annChanged(); } };
  $('#annShow').onchange = e => { A.show = e.target.checked; annUI(); draw(); };
  $('#annAllZ').onchange = e => { A.allZ = e.target.checked; store.set('annAllZ', A.allZ); draw(); };
  $('#annUndo').onclick = annUndo; $('#annDel').onclick = annDeleteSel;
  $('#annRenum').onclick = () => { const cells = A.marks.filter(m => m.type === 'cell').sort((a, b) => a.n - b.n); if (!cells.length) return; annPushUndo(); cells.forEach((m, i) => m.n = i + 1); annChanged(); };
  $('#annClear').onclick = () => { if (!A.marks.length || !confirm('Remove all marks from this image? (Undo can bring them back until you open another image.)')) return; annPushUndo(); A.marks = []; A.sel = null; annChanged(); };
  $('#annCopy').onclick = annCopyCounts; $('#annCsv').onclick = annFolderCsv;
  $('#annCatBtn').onclick = () => { const box = $('#annCatEdit'), on = box.style.display === 'none'; box.style.display = on ? '' : 'none'; if (on) { $('#annCatInput').value = A.cats.join(', '); $('#annCatInput').focus(); } };
  $('#annCatInput').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { annApplyCats(e.target.value); $('#annCatEdit').style.display = 'none'; } else if (e.key === 'Escape') $('#annCatEdit').style.display = 'none'; });
  annUI();
  if (NATIVE) {
    document.querySelectorAll('.nat').forEach(el => el.style.display = '');
    $('#bOpenFile').title = 'Open an image… (Ctrl+O). The dialog shows the files; the rest of its folder is then listed on the left.';
    $('#bUp').onclick = nativeUp; $('#bRefresh').onclick = nativeRefresh; $('#wOpenFile').onclick = nativePickFile;
    document.addEventListener('keydown', e => { if (e.key === 'F5') { e.preventDefault(); nativeRefresh(); } });
    (async () => {
      if (dvn.openArg) await nativeOpenPath(dvn.openArg);
      else { const d = await dvn.recent(); if (d) { try { await nativeSetRoot(d); } catch (e) { } } }
    })();
  } else { $('#annCsv').title = 'Available in the ZN Viewer desktop program'; }
})();


const ZN_VERSION = 'VERSION_TOKEN'; // ZN Viewer version; built on DV Viewer 3.9 // keep in step with ZN_Viewer_2.8_Methods_and_References.txt and the Help title
