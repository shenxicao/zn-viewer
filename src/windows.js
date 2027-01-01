/* ================= several windows ================= */
const PV = { left: null, right: null }; // null = decide from the window width
function pvShown() { const w = window.innerWidth, part = w < (screen.availWidth || w) * 0.75; /* only a window sharing the screen hides panels by itself */ return { L: PV.left == null ? !(part && w < 1150) : PV.left, R: PV.right == null ? !(part && w < 820) : PV.right }; }
function pvApply() {
  const { L, R } = pvShown(), m = $('#main'), changed = m.classList.contains('noL') === L || m.classList.contains('noR') === R;
  m.classList.toggle('noL', !L); m.classList.toggle('noR', !R); $('#bLeftPanel').classList.toggle('on', L); $('#bRightPanel').classList.toggle('on', R);
  $('#bBoth').classList.toggle('on', !L && !R); $('#xLeft').textContent = L ? '\u00AB' : '\u00BB'; $('#xRight').textContent = R ? '\u00BB' : '\u00AB';
  if (changed) requestAnimationFrame(() => { if (typeof PG === 'object' && PG) pgUI(); if (S.h) fit(); }); // the bar with Measure is sized for the panel that is seen
}
$('#bLeftPanel').onclick = () => { PV.left = !pvShown().L; pvApply(); };
$('#bRightPanel').onclick = () => { PV.right = !pvShown().R; pvApply(); };
$('#xLeft').onclick = e => { $('#bLeftPanel').click(); e.currentTarget.blur(); }; $('#xRight').onclick = e => { $('#bRightPanel').click(); e.currentTarget.blur(); };
function pvBoth() { const s = pvShown(), show = !(s.L || s.R); PV.left = PV.right = show; pvApply(); }
$('#bBoth').onclick = pvBoth;
window.addEventListener('resize', pvApply);
document.addEventListener('keydown', e => {
  if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) return;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector('.modal:not([style*="display: none"]):not([style*="display:none"])')) return;
  e.preventDefault(); pvBoth();
});
pvApply();

function ctxMenuOpen(items, x, y) { // items: [label, fn]
  const m = $('#chMenu'); m.innerHTML = '';
  for (const [label, fn] of items) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { m.style.display = 'none'; fn(); }; m.appendChild(b); }
  m.style.display = ''; m.style.left = Math.min(x, window.innerWidth - m.offsetWidth - 6) + 'px'; m.style.top = Math.min(y, window.innerHeight - m.offsetHeight - 6) + 'px';
}
function mwNew() { if (NATIVE && dvn.newWindow) dvn.newWindow(S.root && S.root.src.path ? S.root.src.path : null, true); }
const mwChan = typeof BroadcastChannel === 'function' ? new BroadcastChannel('zn-viewer') : null;
function mwSendScale() {
  if (!S.h || !mwChan) return;
  mwChan.postMessage({ t: 'scale', ch: S.ch.map(c => ({ key: c.key, min: c.min, max: c.max, gamma: c.gamma, color: c.color })) });
  toastOk('Display scaling sent to the other ZN Viewer windows.');
}
if (mwChan) mwChan.onmessage = e => {
  const d = e.data; if (!d || d.t !== 'scale' || !S.h) return;
  let n = 0;
  S.ch.forEach((c, i) => {
    const src = d.ch.find(x => x.key === c.key) || (d.ch.length === S.ch.length ? d.ch[i] : null); if (!src || !(src.max > src.min)) return;
    c.min = src.min; c.max = src.max; c.gamma = src.gamma > 0 ? src.gamma : 1; c.fromFile = false; if (isColor(src.color)) c.color = src.color; n++;
  });
  if (!n) { toast('Scaling from the other window was not applied: no matching channels.'); return; }
  colorUI(); syncSliders(); updateChannelStyles(); recomposite(); drawHist(); drawLuts();
  toastOk('Display scaling matched to the other window.');
};
$('#bSyncScale').onclick = mwSendScale;

/* ================= File menu, Help, channel color menu ================= */
function setChColor(i, color, trying) {
  const c = S.ch[i]; if (!c || !isColor(color)) return; c.color = color;
  const saved = store.get('colors', {}); saved[c.key] = c.color; if (c.w) saved[c.w] = c.color; if (!trying) store.set('colors', saved);
  if (i === S.selCh) colorUI();
  updateChannelStyles(); if (PN.on) pnUI(); recomposite(); drawHist(); drawLuts();
}
function chMenuOpen(i, x, y) {
  const c = S.ch[i], m = $('#chMenu'); if (!c) return; m.innerHTML = '';
  const hd = document.createElement('div'); hd.className = 'hd'; hd.textContent = 'Color for ' + chanDesc(c, i); m.appendChild(hd);
  for (const name of Object.keys(COLORS)) {
    const b = document.createElement('button'), sw = document.createElement('span'), tx = document.createElement('span');
    sw.className = 'sw'; sw.style.background = css(name); tx.textContent = name === 'Gray' ? 'Gray (white)' : name; b.append(sw, tx);
    if (name === c.color) { const t = document.createElement('span'); t.className = 'tick'; t.textContent = '✓'; b.appendChild(t); }
    b.onclick = () => { m.style.display = 'none'; setChColor(i, name); }; m.appendChild(b);
  }
  { const b = document.createElement('button'); b.textContent = 'Another color…'; b.onclick = () => { m.style.display = 'none'; selectCh(i); const p = $('#colorPick'); if (p.showPicker) { try { p.showPicker(); return; } catch (e) { } } p.click(); }; m.appendChild(b); }
  const own = S.h?.colors?.[i]; if (own && own !== c.color) { const b = document.createElement('button'), sw = document.createElement('span'), tx = document.createElement('span'); sw.className = 'sw'; sw.style.background = css(own); tx.textContent = 'Color stored in the file'; b.append(sw, tx); b.onclick = () => { m.style.display = 'none'; setChColor(i, own); const s = store.get('colors', {}); delete s[c.key]; if (c.w) delete s[c.w]; store.set('colors', s); }; m.appendChild(b); }
  m.appendChild(document.createElement('hr'));
  const solo = document.createElement('button'); solo.textContent = 'Show only this channel'; solo.onclick = () => { m.style.display = 'none'; soloCh(i); }; m.appendChild(solo);
  const all = document.createElement('button'); all.textContent = 'Show all channels'; all.onclick = () => { m.style.display = 'none'; S.ch.forEach(k => k.on = true); updateChannelStyles(); refresh(); }; m.appendChild(all);
  m.style.display = ''; m.style.left = Math.min(x, window.innerWidth - m.offsetWidth - 6) + 'px'; m.style.top = Math.min(y, window.innerHeight - m.offsetHeight - 6) + 'px';
}
(function () {
  const menu = $('#fileMenu'), btn = $('#bFile'), help = $('#helpDlg'), chm = $('#chMenu');
  const close = () => { menu.style.display = 'none'; btn.classList.remove('on'); };
  const open = () => {
    const has = !!S.h, nat = NATIVE && has && S.openNode && !!S.openNode.src.path;
    menu.querySelectorAll('button').forEach(b => {
      const m = b.dataset.m; let ok = true;
      if (b.classList.contains('need')) ok = has;
      if (m === 'tiff' || m === 'comp' || m === 'movie' || m === 'show') ok = nat && !(m !== 'show' && PC.busy);
      if (m === 'csv' || m === 'refresh') ok = NATIVE && !!S.root && !!S.root.src.path;
      b.disabled = !ok;
    });
    menu.querySelector('[data-m=png] span').textContent = pngWord();
    more(false); menu.style.display = ''; btn.classList.add('on');
  };
  const helpOpen = () => { help.style.display = 'flex'; help.querySelector('.dlg').scrollTop = 0; }, helpClose = () => { help.style.display = 'none'; stage.focus(); };
  btn.onclick = e => { e.stopPropagation(); if (menu.style.display === 'none') open(); else close(); };
  $('#helpFind').oninput = e => { const w = e.target.value.toLowerCase().split(/\s+/).filter(Boolean); for (const dl of help.querySelectorAll('dl')) { let any = false; for (const dt of dl.querySelectorAll('dt')) { const dd = dt.nextElementSibling, t = (dt.textContent + ' ' + dd.textContent).toLowerCase(), ok = w.every(x => t.includes(x)); dt.hidden = dd.hidden = !ok; any = any || ok; } dl.hidden = !any; if (dl.previousElementSibling?.tagName === 'H4') dl.previousElementSibling.hidden = !any; } for (const x of help.querySelectorAll('.keys')) x.hidden = w.length > 0; $('#helpNone').hidden = [...help.querySelectorAll('dl')].some(d => !d.hidden); };
  $('#bHelp').onclick = helpOpen; $('#helpClose').onclick = helpClose;
  help.addEventListener('pointerdown', e => { if (e.target === help) helpClose(); });
  document.addEventListener('pointerdown', e => { if (menu.style.display !== 'none' && !e.target.closest('#fileWrap')) close(); if (chm.style.display !== 'none' && !e.target.closest('#chMenu')) chm.style.display = 'none'; }, true);
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n' && NATIVE) { e.preventDefault(); e.stopPropagation(); mwNew(); return; }
    if (e.key === 'F1' || ((e.metaKey || e.ctrlKey) && e.key === '/')) { e.preventDefault(); e.stopPropagation(); if (help.style.display === 'none') helpOpen(); else helpClose(); return; }
    if (help.style.display !== 'none') { if (e.key === 'Escape') helpClose(); if (e.target.id !== 'helpFind' && !/^(Arrow|Page|Home|End| )/.test(e.key)) e.preventDefault(); e.stopPropagation(); return; }
    if (e.key === 'Escape' && chm.style.display !== 'none') { chm.style.display = 'none'; e.stopPropagation(); return; }
    if (e.key === 'Escape' && menu.style.display !== 'none') { close(); e.stopPropagation(); }
    else if (e.altKey && e.key.toLowerCase() === 'f') { e.preventDefault(); if (menu.style.display === 'none') open(); else close(); }
  }, true);
  const act = {
    open: () => NATIVE ? nativePickFile() : $('#fileInput').click(), folder: () => pickFolder(), seq: () => seqPick(), merge: () => cmPick(),
    movie: () => mvDialog(), tiff: () => pcExportDialog(), comp: () => pcExport({ what: 'stack', bits: '16', merge: true, sep: 'none', colors: S.ch.map(c => c.color) }), png: () => pngDialog(), copy: () => $('#bCopy').click(),
    csv: () => annFolderCsv(), counts: () => annCopyCounts(), ricsv: () => riSaveCsv(), rgin: () => rgPick(), rgout: () => RI.rois.length ? rgSaveOpen() : toast('There are no regions on this image yet.'), xpone: () => xpOne(), xpall: () => xpFolder(),
    newwin: () => mwNew(), tile: () => dvn.tileWindows(), syncscale: () => mwSendScale(),
    verify: () => hcGo(), show: () => dvn.showItem(S.openNode.src.path), refresh: () => nativeRefresh(), help: helpOpen, lang: () => langOpen(), look: () => lookOpen(), update: () => upOpen(), exit: () => window.close(),
  };
  menu.querySelectorAll('button').forEach(b => b.onclick = () => { close(); act[b.dataset.m](); });
  const more = on => { $('#fmMoreList').hidden = !on; $('#fmMore').setAttribute('aria-expanded', String(on)); $('#fmMore kbd').textContent = on ? '▾' : '▸'; };
  $('#fmMore').onclick = () => more($('#fmMoreList').hidden);
})();

if (NATIVE && dvn.onMenu) dvn.onMenu(cmd => {
  if (cmd === 'open') nativePickFile(); else if (cmd === 'folder') nativePickFolder(); else if (cmd === 'help') $('#bHelp').click(); else if (cmd === 'newwin') mwNew(); else if (cmd === 'tile') dvn.tileWindows();
  else if (cmd === 'verify') hcGo();
  else if (cmd === 'update') upOpen();
  else if (typeof cmd === 'string' && cmd.startsWith('openPath:')) nativeOpenPath(cmd.slice(9));
  else if (typeof cmd === 'string' && cmd.startsWith('keep:')) { const n = +cmd.slice(5); if (n > 0) cache.max = n; }
});
/* ================= keyboard ================= */
document.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'select' || e.target.closest('dialog')) return;
  if (tag === 'input' && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); pngDialog(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && !window.getSelection().toString()) { e.preventDefault(); $('#bCopy').click(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r' && NATIVE) { e.preventDefault(); nativeRefresh(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); if (NATIVE) nativePickFile(); else pickFolder(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); annUndo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!S.h) return;
  const k = e.key;
  if (tag === 'select' || e.target.closest('dialog')) return;
  if (tag === 'input' && e.target.type === 'range' && /^Arrow|^Page|^Home$|^End$/.test(k)) e.preventDefault();
  if (annKey(e)) { e.preventDefault(); return; }
  if (/^[1-9]$/.test(k)) toggleCh(+k - 1);
  else if (k === 'ArrowUp') setZ(S.z - 1);
  else if (k === 'ArrowDown') setZ(S.z + 1);
  else if (k === 'ArrowLeft') setT(S.t - 1);
  else if (k === 'ArrowRight') setT(S.t + 1);
  else if (e.shiftKey && (k === 'PageUp' || k === 'PageDown') && S.h.np > 1) znSetPos(S.h.pos + (k === 'PageUp' ? -1 : 1));
  else if (k === 'PageUp') stepFile(-1);
  else if (k === 'PageDown') stepFile(1);
  else if (k === 'p' || k === 'P') $('#bProj').click();
  else if (k === 'f' || k === 'F') fit();
  else if (k === '+' || k === '=') zoomCenter(1.5);
  else if (k === '-' || k === '_') zoomCenter(1 / 1.5);
  else if (k === 'a' || k === 'A') autoAll();
  else if (k === 'b' || k === 'B') $('#bScale').click();
  else if (k === 'd' || k === 'D') $('#bSplit').click();
  else if (k === ' ') $('#bPlay').click();
  else return;
  e.preventDefault();
});
(function () {
  const sp = $('#split'), main = $('#main');
  const setW = w => main.style.setProperty('--lw', clamp(w, 180, window.innerWidth * 0.6) + 'px');
  setW(store.get('treeW', 248));
  sp.addEventListener('pointerdown', e => { sp.setPointerCapture(e.pointerId); sp.classList.add('drag'); });
  sp.addEventListener('pointermove', e => { if (sp.classList.contains('drag')) { setW(e.clientX); draw(); drawHist(); } });
  sp.addEventListener('pointerup', e => { sp.classList.remove('drag'); store.set('treeW', $('#left').getBoundingClientRect().width); });
})();
draw();
