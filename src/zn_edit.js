/* ================= editing and layout (ZN Viewer 1.4) ================= */
// Undo / redo for ROIs and scoring marks (Cmd/Ctrl+Z, Shift+Cmd+Z or Ctrl+Y), copy / paste / duplicate an ROI,
// nudge it with Option/Alt + arrows; and a Layout menu that shows, hides and reorders the panels.
const ED = { undo: [], redo: [], cur: null, aRedo: [], clip: null, restoring: false };
const trackIds=new WeakMap(),trackCopies=new WeakMap();
let nextTrackId=0;
function trackId(r){
  if(!r.track)return 0;
  if(!trackIds.has(r.track))trackIds.set(r.track,++nextTrackId);
  return trackIds.get(r.track);
}
function edSnap(){
  const rois=RI.rois.map(r=>riToFile(r,true)),sel=RI.sel?.name;
  const key=JSON.stringify([rois,sel,RI.rois.map(trackId)]);
  if(ED.cur?.key===key)return ED.cur;
  RI.rois.forEach((r,i)=>{
    if(!r.track)return;
    const id=trackId(r);
    if(trackCopies.get(r.track)?.id!==id)trackCopies.set(r.track,{id,copy:riToFile(r).followed});
    rois[i].followed=trackCopies.get(r.track).copy;
    if(r.trackPrev)rois[i].followed_before_drift_correction=riToFile(r).followed_before_drift_correction;
  });
  return {key,rois,sel};
}
function edReset(){ED.undo=[];ED.redo=[];ED.aRedo=[];ED.cur=S.h?edSnap():null;edUI();}
function edPush(event){
  ED.undo.push(event);ED.redo=[];
  const seen=new Set();let bytes=0;
  for(let i=ED.undo.length-1;i>=0;i--){
    const s=ED.undo[i].s;
    if(s){
      bytes+=s.key.length*2;
      for(const r of s.rois)if(r.followed&&!seen.has(r.followed)){seen.add(r.followed);bytes+=128*r.followed.positions.length;}
    }
    if(ED.undo.length-i>200||bytes>64*1024*1024&&i<ED.undo.length-1){ED.undo.splice(0,i+1);break;}
  }
  edUI();
}
function edRecord(){
  if(ED.restoring||!S.h)return;
  const now=edSnap();
  if(ED.cur&&now!==ED.cur)edPush({kind:'roi',s:ED.cur});
  ED.cur=now;
}
function edRestoreRois(s) {
  const h = S.h, o = s; ED.restoring = true;
  try { RI.picks.clear(); RI.rois = o.rois.map(x => riFromFile(x, h)).filter(Boolean); RI.sel = RI.rois.find(r => r.name === o.sel) || null; if (!RI.rois.length) { RI.res = null; riPlotShow(false); } riChanged(); }
  finally { ED.restoring = false; } ED.cur = s;
}
function edUndo() {
  if (!S.h) return; let e = ED.undo.pop();
  while (e && e.kind === 'ann' && !A.undo.length) e = ED.undo.pop(); // marks undone with the panel's own Undo button
  if (!e) { if (A.undo.length) { ED.aRedo.push(JSON.stringify(A.marks)); annUndo(); } return; }
  if (e.kind === 'roi') { ED.redo.push({ kind: 'roi', s: ED.cur }); edRestoreRois(e.s); toastOk('Undo: ROIs'); }
  else { ED.aRedo.push(JSON.stringify(A.marks)); ED.redo.push({ kind: 'ann' }); annUndo(); }
  edUI();
}
function edRedo() {
  if (!S.h) return; const e = ED.redo.pop(); if (!e) return;
  if (e.kind === 'roi') { ED.undo.push({ kind: 'roi', s: ED.cur }); edRestoreRois(e.s); toastOk('Redo: ROIs'); }
  else if (ED.aRedo.length) { A.undo.push(JSON.stringify(A.marks)); ED.undo.push({ kind: 'ann' }); A.marks = JSON.parse(ED.aRedo.pop()); A.sel = null; A.act = null; annChanged(); }
  edUI();
}
function edCopy() { if (!RI.sel) return false; ED.clip = riToFile(RI.sel); toastOk('Copied ' + RI.sel.name + ' (Cmd/Ctrl+V pastes it)'); return true; }
function edPaste(o) {
  o = o || ED.clip; const h = S.h; if (!h || !o) return false; const r = riFromFile(o, h); if (!r) return false;
  r.track = null; r.cx = Math.min(h.nx - 1, r.cx + 8); r.cy = Math.min(h.ny - 1, r.cy + 8); // beside the original, not on it
  if (!r.bg) { const used = new Set(RI.rois.filter(q => !q.bg).map(q => q.slot)); let s = 0; while (used.has(s)) s++; r.slot = s; }
  let n = 1, base = r.name.replace(/ copy( \d+)?$/, ''); r.name = base + ' copy'; while (RI.rois.some(q => q.name === r.name)) r.name = base + ' copy ' + (++n);
  RI.rois.push(r); RI.sel = r; if (A.tool !== 'roi') annSetTool('roi'); riChanged(); return true;
}
function edNudge(dx, dy) { const r = RI.sel; if (!r) return false; const p = riPose(r, S.t); riSetPose(r, S.t, { cx: p.cx + dx, cy: p.cy + dy, ang: p.ang }); const ok = riLiveMeasure(r); riChanged(ok && !RI.stale); return true; }
function edUI() { const u = $('#edUndo'), r = $('#edRedo'); if (!u) return; u.disabled = !ED.undo.length && !A.undo.length; r.disabled = !ED.redo.length; }
const edText = el => el && (el.isContentEditable || (el.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(el.type)) || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
document.addEventListener('keydown', e => { // capture phase: runs before the viewer's own shortcuts
  if (e.target.closest?.('dialog') || document.querySelector('dialog[open]') || edText(e.target) || document.querySelector('.modal:not([style*="display:none"]):not([style*="display: none"])')) return; const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
  const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (mod && k === 'z' && !e.shiftKey) { stop(); edUndo(); return; }
  if ((mod && k === 'z' && e.shiftKey) || (e.ctrlKey && !e.metaKey && k === 'y')) { stop(); edRedo(); return; }
  if (!S.h) return;
  if (mod && k === 'c' && RI.sel && A.tool === 'roi' && !window.getSelection().toString()) { stop(); edCopy(); return; }
  if (mod && k === 'x' && RI.sel && A.tool === 'roi') { stop(); edCopy(); riDelete(RI.sel); return; }
  if (mod && k === 'v' && ED.clip) { stop(); edPaste(); return; }
  if (mod && k === 'd' && RI.sel) { stop(); edPaste(riToFile(RI.sel)); return; }
  if (e.altKey && !mod && RI.sel && A.tool === 'roi' && /^Arrow/.test(e.key)) { stop(); const s = e.shiftKey ? 10 : 1; edNudge(e.key === 'ArrowLeft' ? -s : e.key === 'ArrowRight' ? s : 0, e.key === 'ArrowUp' ? -s : e.key === 'ArrowDown' ? s : 0); return; }
}, true);
if (NATIVE && dvn.onMenu) dvn.onMenu(cmd => { // the Mac menu bar's Edit and View items
  const t = edText(document.activeElement);
  if (cmd === 'undo') t ? document.execCommand('undo') : edUndo(); else if (cmd === 'redo') t ? document.execCommand('redo') : edRedo();
  else if (cmd === 'duplicate') { if (RI.sel) edPaste(riToFile(RI.sel)); } else if (cmd === 'layout') lyOpen();
});

/* ---------- layout: which panels are shown, and in what order ---------- */
const LY_ITEMS = () => [
  { id: 'left', name: 'File list (left)', on: () => !$('#main').classList.contains('noL'), set: v => { if (v !== !$('#main').classList.contains('noL')) $('#bLeftPanel').click(); } },
  { id: 'right', name: 'Settings panel (right)', on: () => !$('#main').classList.contains('noR'), set: v => { if (v !== !$('#main').classList.contains('noR')) $('#bRightPanel').click(); } },
  { id: 'plot', name: 'Intensity plot (under the image)', on: () => RI.open, set: v => riPlotShow(v && !!RI.rois.length) },
  { id: 'readout', name: 'Live values on the image', on: () => RI.readout, set: v => { RI.readout = v; store.set('riReadout', v); $('#riReadout').checked = v; draw(); } },
  { id: 'sigstrip', name: 'Signal trace under the plot', on: () => RI.sigStrip, set: v => { RI.sigStrip = v; store.set('riSigStrip', v); $('#riSigStrip').checked = v; riPlot(); } },
  { id: 'status', name: 'Status bar', on: () => $('#status').style.display !== 'none', set: v => { $('#status').style.display = v ? '' : 'none'; } },
];
const lySecs = () => Array.from(document.querySelectorAll('#right > .sec:not(#axSec)')).map(sec => { if (!sec.id) sec.id = (sec.querySelector('h3') ? sec.querySelector('h3').textContent.toLowerCase().replace(/[^a-z]+/g, '') : 'sec') + 'Sec'; return sec; });
function lySave() { store.set(wsKey(), { order: lySecs().map(s => s.id), hidden: lySecs().filter(s => s.style.display === 'none').map(s => s.id), status: $('#status').style.display !== 'none' }); }
function lyApply(L) {
  if (!L) return; const right = $('#right');
  if (Array.isArray(L.order)) for (const id of L.order) { const s = document.getElementById(id); if (s && s.parentNode === right) right.appendChild(s); }
  for (const s of lySecs()) s.style.display = (L.hidden || []).includes(s.id) ? 'none' : '';
  $('#status').style.display = L.status === false ? 'none' : '';
  draw();
}
function lyOpen() {
  let d = $('#lyDlg'); if (d) { d.remove(); return; }
  d = document.createElement('div'); d.id = 'lyDlg'; d.className = 'lyDlg';
  const b = $('#bLayout').getBoundingClientRect(); d.style.left = Math.max(8, Math.min(b.left, innerWidth - 330)) + 'px'; d.style.top = (b.bottom + 6) + 'px';
  const render = () => {
    d.innerHTML = '<div class="lyH">Layout for ' + WS_DEF[WS.now].name + ' <span>— what to show; ▲▼ reorders</span><button class="lyX" title="Close (Esc)">×</button></div>';
    const add = (label, checked, onchange, extra) => { const row = document.createElement('label'); row.className = 'lyRow'; const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = checked; cb.onchange = () => { onchange(cb.checked); lySave(); wsUI(); render(); }; row.append(cb, ' ' + label); if (extra) row.append(extra); d.appendChild(row); };
    for (const it of LY_ITEMS()) add(it.name, it.on(), it.set);
    const h = document.createElement('div'); h.className = 'lySub'; h.textContent = 'Sections of the settings panel'; d.appendChild(h);
    const secs = lySecs();
    secs.forEach((s, i) => {
      const mv = document.createElement('span'); mv.className = 'lyMv';
      for (const [txt, dir] of [['▲', -1], ['▼', 1]]) { const bt = document.createElement('button'); bt.textContent = txt; bt.disabled = i + dir < 0 || i + dir >= secs.length; bt.title = dir < 0 ? 'Move up' : 'Move down'; bt.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); const o = secs[i + dir]; if (dir < 0) s.parentNode.insertBefore(s, o); else s.parentNode.insertBefore(o, s); lySave(); render(); }; mv.appendChild(bt); }
      add(s.querySelector('h3').textContent, s.style.display !== 'none', v => { s.style.display = v ? '' : 'none'; if (v && $('#main').classList.contains('noR')) $('#bRightPanel').click(); }, mv);
    });
    const p = document.createElement('div'); p.className = 'lySub'; p.textContent = 'Each task (Calcium, 3D, Tracking, All) keeps its own layout'; d.appendChild(p);
    const pr = document.createElement('div'); pr.className = 'lyPre';
    { const bt = document.createElement('button'); bt.textContent = 'Reset this layout'; bt.onclick = () => { store.set(wsKey(), null); wsApply(WS.now); render(); }; pr.appendChild(bt); }
    d.appendChild(pr);
    d.querySelector('.lyX').onclick = () => d.remove();
  };
  render(); document.body.appendChild(d);
  setTimeout(() => { const off = ev => { if (!d.isConnected) { document.removeEventListener('pointerdown', off, true); return; } if (!d.contains(ev.target) && ev.target !== $('#bLayout') && !$('#bLayout').contains(ev.target)) { d.remove(); document.removeEventListener('pointerdown', off, true); } }; document.addEventListener('pointerdown', off, true); });
}
(function () {
  if (!$('#bLayout')) return;
  $('#bLayout').onclick = lyOpen; $('#edUndo').onclick = edUndo; $('#edRedo').onclick = edRedo;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#lyDlg')) { $('#lyDlg').remove(); e.stopImmediatePropagation(); } }, true);
  edReset();
})();
/* ================= end of editing and layout ================= */
