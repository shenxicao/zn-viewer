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
  const gone=TS.gone.slice(),key=JSON.stringify([rois,sel,RI.rois.map(trackId),gone]);
  if(ED.cur?.key===key)return ED.cur;
  RI.rois.forEach((r,i)=>{
    if(!r.track)return;
    const id=trackId(r);
    if(trackCopies.get(r.track)?.id!==id)trackCopies.set(r.track,{id,copy:riToFile(r).followed});
    rois[i].followed=trackCopies.get(r.track).copy;
    if(r.trackPrev)rois[i].followed_before_drift_correction=riToFile(r).followed_before_drift_correction;
  });
  return {key,rois,sel,gone};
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
  try { RI.picks.clear(); RI.rois = o.rois.map(x => riFromFile(x, h)).filter(Boolean); TS.gone = o.gone.slice(); RI.sel = RI.rois.find(r => r.name === o.sel) || null; if (!RI.rois.length) { RI.res = null; riPlotShow(false); } riChanged(); }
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
  const t = edText(document.activeElement); if (gelOn() && (cmd === 'undo' || cmd === 'redo')) { gelSay({ cmd }); return; }
  if (cmd === 'undo') t ? document.execCommand('undo') : edUndo(); else if (cmd === 'redo') t ? document.execCommand('redo') : edRedo();
  else if (cmd === 'duplicate') { if (RI.sel) edPaste(riToFile(RI.sel)); } else if (cmd === 'layout') lyOpen(); else if (cmd === 'look') lookOpen();
});

/* ================= the settings panel, as each person needs it (2.7) ================= */
// A list of functions that can be shown or hidden one by one, for each task separately. Hiding only takes a control out of
// sight: no setting, region or result changes. Functions that are changing the data right now are never hidden.
const FN = [ // section, id, name, what it covers
  ['riSec', 'draw', 'Draw regions', '#riSec > #riShapes,#riSec > #drawHead'],
  ['riSec', 'files', 'Import and save regions', '#riSec > #rgRow'],
  ['riSec', 'labels', 'Outlines, names, live values', '.znLayers'],
  ['riSec', 'matrix', 'Response matrix', '#riSec #znMatrix'],
  ['riSec', 'trials', 'Average trials', '#riSec #znTrials'],
  ['riSec', 'move', 'Correct movement, follow cells', '#riSec > #znMove,#goDrift'],
  ['riSec', 'detect', 'Auto detection', '#riSec > #znDetect,#goFind'],
  ['riSec', 'export', 'Export tables', '#riSec > #znExport'],
  ['dispSec', 'hist', 'Histogram', '#dispSec > #hist,#dispSec > .hlab,#dispSec > label:has(#logHist)'],
  ['dispSec', 'sliders', 'Minimum, maximum, brightness, contrast sliders', '#dispSec > .sl > input[type=range]'],
  ['dispSec', 'numbers', 'Minimum and maximum as numbers', '#dispSec > .sl > input[type=number]'],
  ['dispSec', 'color', 'Channel color', '#dispSec > .colorsel:not(#bcMethodRow)'],
  ['dispSec', 'auto', 'Options for automatic scaling', '#dispSec > label:has(#lockDisp),#dispSec > label:has(#histStack)'],
  ['dispSec', 'fade', 'Correct photobleaching of the picture', '#dispSec > label:has(#bcOn:not(:checked))'],
  ['pcSec', 'proj', 'Projection of Z sections', '#pcSec > #projBtns,#pcSec > .pcrow:has(#pzR)'],
  ['pcSec', 'crop', 'Crop box', '#pcSec:has(#cropClear[hidden]) > .btns:has(#cropPut),#pcSec:has(#cropClear[hidden]) > #cropInfo,#pcSec:has(#cropClear[hidden]) > label'],
  ['pcSec', 'follow', 'Follow a cell', '#pcSec:not(.znFollowing) > .btns:has(#trkGo),#pcSec:not(.znFollowing) > #trkOpt,#pcSec:not(.znFollowing) > #trkInfo'],
  ['pcSec', 'save', 'Save TIFF or movie', '#pcSec > .btns:has(#expBtn)'],
  ['annSec', 'tools', 'Count, circle, text, measure', '#annSec > #annTools'],
  ['annSec', 'cats', 'Categories for counting', '#annSec > .annHead,#annSec > #annCatEdit,#annSec > #annCats'],
  ['annSec', 'style', 'Color and display of marks', '#annSec > .colorsel,#annSec > label'],
  ['annSec', 'edit', 'Undo, delete, renumber', '#annSec > .btns:has(#annUndo)'],
  ['annSec', 'counts', 'Copy or save counts', '#annSec > .btns:has(#annCopy)'],
  ['infoSec', 'info', 'File details', '#infoSec > table'],
  ['infoSec', 'log', 'Metadata', '#infoSec > #logBox'],
];
const fnOff = new Set(), fnStyle = document.head.appendChild(document.createElement('style'));
function fnApply() { $('#riSec').classList.toggle('noAct', fnOff.has('matrix') && fnOff.has('trials')); fnStyle.textContent = FN.filter(f => fnOff.has(f[1])).map(f => f[3] + '{display:none!important}').join('\n') + (fnOff.has('sliders') && fnOff.has('numbers') ? '\n#dispSec > .sl{display:none!important}' : ''); }
function fnHidden(el) { const sec = el.closest('.sec'); return sec?.style.display === 'none' || FN.some(f => fnOff.has(f[1]) && f[3].split(/,(?=#)/).some(s => el.closest(s))); }
function fnReveal(el) { // someone asked for a function that is hidden here: show it again and say so
  const sec = el.closest('.sec'); let name = ''; if (sec?.style.display === 'none') { sec.style.display = ''; name = sec.querySelector('h3').firstChild.textContent.trim(); }
  for (const f of FN) if (fnOff.has(f[1]) && f[3].split(/,(?=#)/).some(s => el.closest(s) || el.querySelector(s))) { fnOff.delete(f[1]); name = f[2]; }
  if (name) { fnApply(); lySave(); wsUI(); toastOk('"' + name + '" is back in the settings panel.'); }
  pgFor(el);
}
/* ---------- layout: which panels are shown, and in what order ---------- */
const LY_ITEMS = () => [
  { id: 'left', name: 'File list (left)', on: () => !$('#main').classList.contains('noL'), set: v => { if (v !== !$('#main').classList.contains('noL')) $('#bLeftPanel').click(); } },
  { id: 'right', name: 'Settings panel (right)', on: () => !$('#main').classList.contains('noR'), set: v => { if (v !== !$('#main').classList.contains('noR')) $('#bRightPanel').click(); } },
  { id: 'plot', name: 'Intensity plot (under the image)', on: () => RI.open, set: v => riPlotShow(v && !!RI.rois.length) },
  { id: 'readout', name: 'Live values on the image', on: () => RI.readout, set: v => { RI.readout = v; store.set('riReadout', v); $('#riReadout').checked = v; draw(); } },
  { id: 'sigstrip', name: 'Signal trace under the plot', on: () => RI.sigStrip, set: v => { RI.sigStrip = v; store.set('riSigStrip', v); $('#riSigStrip').checked = v; riPlot(); } },
  { id: 'status', name: 'Status bar', on: () => $('#status').style.display !== 'none', set: v => { $('#status').style.display = v ? '' : 'none'; } },
];
const lySecs = () => Array.from(document.querySelectorAll('#right > .sec:not(#axSec):not(#toolSec)')).map(sec => { if (!sec.id) sec.id = (sec.querySelector('h3') ? sec.querySelector('h3').textContent.toLowerCase().replace(/[^a-z]+/g, '') : 'sec') + 'Sec'; return sec; });
function lySave() { store.set(wsKey(), { order: lySecs().map(s => s.id), hidden: lySecs().filter(s => s.style.display === 'none').map(s => s.id), off: [...fnOff], status: $('#status').style.display !== 'none' }); }
function lyApply(L) {
  if (!L) return; const right = $('#right'); lySecs(); // gives every section its id
  if (Array.isArray(L.order)) for (const id of L.order) { const s = document.getElementById(id); if (s && s.parentNode === right) right.appendChild(s); }
  for (const s of lySecs()) s.style.display = (L.hidden || []).includes(s.id) ? 'none' : '';
  fnOff.clear(); for (const i of L.off || []) fnOff.add(i); fnApply();
  $('#status').style.display = L.status === false ? 'none' : '';
  draw();
}
(function () {
  if (!$('#bLayout')) return;
  $('#edUndo').onclick = edUndo; $('#edRedo').onclick = edRedo;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#lyDlg')) { $('#lyDlg').remove(); e.stopImmediatePropagation(); } }, true);
  edReset();
})();
/* ================= end of editing and layout ================= */
