/* ================= processing steps ================= */
// One list describes what is done to a curve, in order. It is shown above the plot (or in the Regions section while the
// plot is hidden), so what is on is always visible; a click opens the settings of that step.
function znSteps() {
  const h = S.h; if (!h || h.nt < 2) return [];
  const u = pcFileTimes(h) ? ' s' : ' fr', ev = riEvents(), sg = riSignal(), bgOn = RI.bgSub && (RI.bgMode === 'p2' || RI.rois.some(r => r.bg));
  const out = [
    { g: 'znStim', name: 'Stimulus', on: !!sg, v: sg ? (sg.manual ? 'marked' : sg.multi ? sg.multi.length + ' valves' : riSigName(sg)) + ' · ' + ev.length + '×' : 'none' },
    { g: 'znCorr', name: 'Background', on: bgOn, v: !RI.bgSub ? 'off' : RI.bgMode === 'p2' ? '2nd percentile' : bgOn ? 'region' : 'no region', warn: RI.bgSub && !bgOn && RI.rois.length > 0 },
  ];
  if (h.nw > 1) out.push({ g: 'znCorr', name: 'Reference', on: riRefOn(RI.ch), v: RI.ref >= 0 ? S.ch[RI.ref]?.label || 'Ch ' + (RI.ref + 1) : 'off' });
  out.push({ g: 'znCorr', name: 'Trend', on: RI.detrend, v: RI.detrend ? langEn($('#znBleach').selectedOptions[0]) || riMode() : 'off' });
  out.push({ g: 'znStim', name: 'F₀', on: true, v: riLocalEvents() ? 'each · ' + RI.pre + u : riBaseText() });
  if (ev.length) out.push({ g: 'znResp', name: 'Responses', on: RI.mark !== 'off' || RI.delay > 0, v: [RI.delay > 0 ? '+' + RI.delay + u : '', RI.mark === 'off' ? '' : ({ up: '▲', down: '▼', both: '▲▼' })[RI.mark] + ' ≥ ' + (RI.latency.floor > 0 ? RI.latency.floor + ' % & ' : '') + RI.latency.sigma + ' SD'].filter(Boolean).join(' · ') || 'not marked' });
  const qc = RI.qc?.res === RI.res && RI.qc?.notes?.length; if (qc) out.push({ g: 'znQC', name: 'Data check', on: false, warn: true, v: qc + (qc === 1 ? ' note' : ' notes') });
  return out;
}
function znGroups() { return ['znRegions', 'znMove', 'znDetect', 'znStim', 'znCorr', 'znResp', 'znQC', 'znExport'].map(id => document.getElementById(id)); }
function znFold(g, v) { g.classList.toggle('fold', v); const f = store.get('folds', {}) || {}; f[g.id] = v; store.set('folds', f); g.querySelector('h4').setAttribute('aria-expanded', String(!v)); }
function znOpenStep(id, at) {
  const g = document.getElementById(id), pop = $('#znPopover'); if (!g) return;
  if (pgFull() && g.closest('#riSec') && !$('#main').classList.contains('noR') && $('#riSec').style.display !== 'none' && !g.hidden) { pgFor(g); if (g.classList.contains('fold')) znFold(g, false); if (g.getClientRects().length) { g.scrollIntoView({ block: 'nearest' }); g.classList.remove('znFlash'); void g.offsetWidth; g.classList.add('znFlash'); setTimeout(() => g.classList.remove('znFlash'), 2600); return; } }
  const same = !pop.hidden && at.classList.contains('open'); znPopClose(); if (same) return;
  pop.append(g); pop.hidden = false; at.classList.add('open');
  const r = at.getBoundingClientRect(), up = r.top > innerHeight / 2;
  pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + 'px';
  pop.style.bottom = up ? innerHeight - r.top + 6 + 'px' : ''; pop.style.top = up ? '' : r.bottom + 6 + 'px';
  pop.style.maxHeight = (up ? r.top : innerHeight - r.bottom) - 20 + 'px';
}
function znPopClose() {
  const pop = $('#znPopover'); if (!pop || pop.hidden) return; pop.hidden = true;
  const sec = $('#riSec'), gs = znGroups(); for (const g of gs) if (g.parentNode !== sec) sec.insertBefore(g, gs[gs.indexOf(g) + 1]?.parentNode === sec ? gs[gs.indexOf(g) + 1] : null);
  document.querySelectorAll('#znPipe .open').forEach(b => b.classList.remove('open'));
}
function znLayoutUI() {
  const bar = $('#znPipe'); if (!bar) return;
  if (RI.open) { if (bar.previousElementSibling !== $('#riHead')) $('#riHead').after(bar); } else { const at = $('#rgRow'); if (bar.previousElementSibling !== at) at.after(bar); bar.dataset.pg = 'regions'; }
  const st = znSteps(), own = st.length && (RI.marking || RI.stims.length || !S.h.signals?.length), key = JSON.stringify([st, own, RI.marking]);
  if (bar.dataset.key !== key) {
    bar.dataset.key = key;
    bar.replaceChildren(...st.map(s => { const b = znNew('button', 'znStep' + (s.on ? ' act' : '') + (s.warn ? ' warn' : '')); b.append(znNew('span', '', s.name), znNew('b', '', s.v)); b.title = s.name + ': ' + s.v + '. Click to change.'; b.dataset.g = s.g; b.onclick = () => znOpenStep(s.g, b); return b; }));
    if (own) { const b = znNew('button', 'znStep znMark' + (RI.marking ? ' act' : ''), RI.marking ? 'Done marking' : '+ Mark stimulus'); b.title = RI.marking ? 'Stop marking; dragging on the plot moves through time again' : 'Then drag across the plot from the start to the end of each stimulus. Names and exact times: Stimulus, then Table / CSV.'; b.onclick = () => { stimMarking(!RI.marking); znLayoutUI(); }; bar.append(b); }
  }
  for (const g of znGroups()) {
    let sum = g.querySelector('h4 .sum'); if (!sum) continue; const mine = st.filter(s => s.g === g.id);
    sum.textContent = g.id === 'znRegions' ? RI.rois.length + '' : g.id === 'znDetect' ? `r ${SD.rUm} µm` + (SD.area ? ', in the area' : '') : g.id === 'znMove' ? (riDrifted() ? 'corrected' + (RI.mc?.bad.length ? ', please check' : '') : S.h && mcInArea() ? 'in the area' : 'whole picture') : g.id === 'znExport' ? '' : mine.filter(s => s.on || s.warn).map(s => s.name === 'Responses' || s.name === 'Stimulus' || s.name === 'Data check' ? s.v : s.name + ' ' + s.v).join(' · ') || 'none';
  }
}
(function () {
  if (!$('#riSec') || !$('#riHead')) return;
  const bar = znNew('div'); bar.id = 'znPipe'; $('#riHead').after(bar);
  const pop = znNew('div'); pop.id = 'znPopover'; pop.hidden = true; document.body.append(pop);
  document.addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('#znPipe')) znPopClose(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { znPopClose(); e.stopPropagation(); } }, true);
  const folds = store.get('folds', {}) || {};
  for (const g of znGroups()) {
    const h = g.querySelector('h4'); h.append(znNew('span', 'sum')); h.tabIndex = 0; h.setAttribute('role', 'button'); h.title = 'Show or hide these settings';
    znFold(g, folds[g.id] ?? ['znDetect', 'znMove'].includes(g.id));
    h.onclick = () => znFold(g, !g.classList.contains('fold')); h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); h.click(); } };
  }
  riUI();
})();
