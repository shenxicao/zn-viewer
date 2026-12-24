/* ================= side-by-side panels: up to four views of the same region, each with its own choice of channels ================= */
const PN = { on: false, panels: [], sig: '', gray: !!store.get('pnGray', false), labels: store.get('pnLabels', true) !== false };
function pnDefaults() { // each channel alone, then a merge of the fluorescence channels (as many as fit in four panels)
  const all = S.ch.map(c => c.i), fluo = S.ch.filter(c => !(c.w < 0)).map(c => c.i), p = all.slice(0, 4).map(i => [i]);
  if (all.length > 1 && p.length < 4) p.push(fluo.length > 1 ? fluo : all);
  return p;
}
function pnReset() { // called when an image opens: keep the panels if the channels are the same as before
  const sig = S.ch.map(c => c.label).join('|');
  if (sig !== PN.sig || !PN.panels.length) { PN.sig = sig; PN.panels = pnDefaults(); }
  if (S.ch.length < 2) PN.on = false;
  pnUI();
}
const pcViewLocked = () => (PC.lock && !!PC.crop) || (PN.on && !!S.h);
function pnList() { return PN.on ? PN.panels : [null]; } // null = every channel that is switched on
function pnChans(panel) {
  return S.ch.filter(c => c.on && (!panel || panel.includes(c.i)));
}
function pnLabel(panel) { const cs = pnChans(panel); return !cs.length ? '' : cs.length === 1 ? String(cs[0].label) : panel && cs.length === S.ch.filter(c => c.on).length ? 'Merge' : cs.map(c => c.label).join(' + '); }
function pnColor(c, cs) { return PN.on && PN.gray && cs.length === 1 ? 'Gray' : c.color; }
function pnCompose(h, r, panel, getPlane, data) {
  // fill RGBA `data` (r.w × r.h) with one panel
  data.fill(0);
  const cs = pnChans(panel);
  for (const c of cs) {
    const a = getPlane(c.i);
    if (a) pcAddColor(data, 4, cropPlane(h, a, r), c, pnColor(c, cs));
  }
  for (let j = 3; j < data.length; j += 4) data[j] = 255;
}
function pnGrid(n, w, h, W, H, gap) { // rows and columns that show the panels largest in a W × H window
  let best = null; for (let rows = 1; rows <= Math.min(2, n); rows++) { const cols = Math.ceil(n / rows), k = Math.min((W - gap * (cols - 1)) / (cols * w), (H - gap * (rows - 1)) / (rows * h)); if (!best || k > best.k * 1.02) best = { rows, cols, k }; }
  return best;
}
function pnUI() {
  if (!$('#pnSec')) return; const h = S.h, ok = !!h && S.ch.length > 1;
  $('#pnOn').checked = PN.on; $('#pnOn').disabled = !ok; $('#pnGray').checked = PN.gray; $('#pnLabels').checked = PN.labels;
  $('#pnBody').style.display = PN.on && ok ? '' : 'none';
  const box = $('#pnRows'); box.innerHTML = '';
  if (!ok) return;
  PN.panels.forEach((panel, pi) => {
    const row = document.createElement('div'); row.className = 'pnRow';
    const lab = document.createElement('span'); lab.textContent = 'Panel ' + (pi + 1); row.appendChild(lab);
    for (const c of S.ch) {
      const b = document.createElement('button'), inc = panel.includes(c.i); b.textContent = c.label; b.className = 'pnChip' + (inc ? ' on' : ''); b.title = (inc ? 'Shown' : 'Not shown') + ' in panel ' + (pi + 1) + ': ' + chanDesc(c, c.i) + (c.on ? '' : ' (this channel is switched off for the whole image)');
      if (inc) { b.style.background = css(c.color); b.style.color = '#000'; } if (!c.on) b.style.opacity = '.45';
      b.onclick = () => { const k = panel.indexOf(c.i); if (k >= 0) panel.splice(k, 1); else { panel.push(c.i); panel.sort((x, y) => x - y); } pnUI(); draw(); };
      row.appendChild(b);
    }
    const x = document.createElement('button'); x.textContent = '×'; x.className = 'pnX'; x.title = 'Remove this panel'; x.disabled = PN.panels.length < 2; x.onclick = () => { PN.panels.splice(pi, 1); pnUI(); draw(); }; row.appendChild(x);
    box.appendChild(row);
  });
  $('#pnAdd').disabled = PN.panels.length >= 4;
}
(function () {
  $('#pnOn').onchange = e => { PN.on = e.target.checked && !!S.h && S.ch.length > 1; PC.lockZoom = null; pnUI(); pcUI(); if (S.h) draw(); };
  $('#pnGray').onchange = e => { PN.gray = e.target.checked; store.set('pnGray', PN.gray); if (S.h) draw(); };
  $('#pnLabels').onchange = e => { PN.labels = e.target.checked; store.set('pnLabels', PN.labels); if (S.h) draw(); };
  $('#pnAdd').onclick = () => { if (PN.panels.length < 4) { PN.panels.push(S.ch.filter(c => c.on).map(c => c.i)); PC.lockZoom = null; pnUI(); draw(); } };
  $('#pnDef').onclick = () => { PN.panels = pnDefaults(); PC.lockZoom = null; pnUI(); draw(); };
  pnUI();
})();

