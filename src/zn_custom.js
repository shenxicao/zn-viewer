/* ================= customize the settings panel (2.7); the list of functions is in zn_edit.js ================= */
/* ---------- tabs of your own ---------- */
function wsOwn() { return (store.get('wsOwn', []) || []).filter(w => /^u\d+$/.test(w.id) && w.name); }
function wsOwnDef(w) { return { name: w.name, own: true, tip: 'Your own tab', order: [...WS_REST], hidden: [] }; }
const wsShown = id => !!WS_DEF[id];
function wsToolDef(name, tip, tool, ...show) { return { name, tip, tool, ...wsDef(...show, 'dispSec', 'infoSec') }; }
function wsTabs() { // what can have a tab; the row itself is in zn_functions.js
  const box = $('#znWs'); if (!box) return; for (const k of Object.keys(WS_DEF)) if (WS_DEF[k].own || WS_DEF[k].tool) delete WS_DEF[k];
  if (NATIVE) WS_DEF.gel = wsToolDef('Gel', 'Pictures of DNA and protein gels', 'gel');
  if (NATIVE) WS_DEF.fig = wsToolDef('Figure', 'Several images in one figure: channels, merge, enlarged areas and scale bars', 'fig');
  if (NATIVE) WS_DEF.hash = wsToolDef('Hash check', 'Raw files and exports: their hashes, where a result comes from, and whether anything has changed', 'hash');
  WS_DEF.adds = wsToolDef('Functions', 'Everything ZN Viewer can do, in one list', 'adds');
  WS_DEF.rec = wsToolDef('Recordings', 'Electrode recordings: spikes and currents', 'rec');
  const short = m => { const n = m.name.replace(/\s*\([^()]*\)$/, ''); if (n === m.name || AD.list.some(b => b.meta.id !== m.id && b.meta.name.startsWith(n))) return m.name; AD_PART.set(n, m.name); return n; }; // the tab leaves out what stands in brackets
  for (const a of AD.list) if (!a.meta.needs.recording) WS_DEF['a_' + a.meta.id] = wsToolDef(short(a.meta), a.meta.purpose, a, ...(a.meta.needs.regions || a.meta.needs.traces || a.meta.inputs.some(i => i.withoutRegions) ? ['riSec'] : []));
  for (const w of wsOwn()) WS_DEF[w.id] = wsOwnDef(w);
  ftTabs(box);
  if (!WS_DEF[WS.now]) wsApply('all'); else wsUI();
}
function wsTool() { // the tab of a gel figure or an add-on starts with the tool itself
  const sec = $('#toolSec'), t = WS_DEF[WS.now].tool; if (!sec) return; sec.hidden = !t; if (t?.meta) { adPanelTab(sec, t); return; } adPanelOff(); if (t === 'adds') { ftList(sec); return; } if (t === 'rec') { recTool(sec); return; } if (t === 'fig') { fgTool(sec); return; } if (t === 'hash') { hcTool(sec); return; } if (!t) { sec.replaceChildren(); return; }
  const btns = znNew('div', 'btns'), go = znNew('button', 'primary'), p = x => znNew('p', 'toolText', x); go.id = 'toolGo'; btns.append(go);
  gelTool(sec, p, btns, go);
}
function wsAdd(name) { // a tab that starts with what is shown now
  const own = wsOwn(); if (own.length >= 6) throw Error('Six tabs of your own are the most that fit.'); if (Object.values(WS_DEF).some(d => d.name.toLowerCase() === name.toLowerCase())) throw Error('There is already a tab with this name.');
  const id = 'u' + (Math.max(0, ...own.map(w => +w.id.slice(1))) + 1); if (WS.now === 'adds') store.set('layout:' + id, store.get('layout')); else { lySave(); store.set('layout:' + id, store.get(wsKey())); } store.set('wsOwn', [...own, { id, name }]); store.set('tabs', [...ftOpen().filter(x => x !== id), id]); wsTabs(); wsPick(id);
}
function wsRename(name) { if (Object.entries(WS_DEF).some(([k, d]) => k !== WS.now && d.name.toLowerCase() === name.toLowerCase())) throw Error('There is already a tab with this name.'); store.set('wsOwn', wsOwn().map(w => w.id === WS.now ? { ...w, name } : w)); wsTabs(); }
function wsRemove(id = WS.now) { const here = WS.now === id; store.set('wsOwn', wsOwn().filter(w => w.id !== id)); store.set('layout:' + id, null); if (here) wsPick('all'); wsTabs(); }
/* ---------- the window for choosing ---------- */
function lyAway(d) { // a click elsewhere closes it
  setTimeout(() => { const off = ev => { if (!d.isConnected) { document.removeEventListener('pointerdown', off, true); return; } if (!d.contains(ev.target) && !ev.target.closest('#bLayout,#znCust,#znWs,#znDialog')) { d.remove(); document.removeEventListener('pointerdown', off, true); } }; document.addEventListener('pointerdown', off, true); });
}
function lyOpen(e) {
  let d = $('#lyDlg'); d?.remove(); if (d) return; d = znNew('div', 'lyDlg'); d.id = 'lyDlg'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Customize');
  const side = e?.currentTarget?.id === 'znCust', b = $(side ? '#znCust' : '#bLayout').getBoundingClientRect(); if (side) { d.style.right = innerWidth - $('#right').getBoundingClientRect().left + 8 + 'px'; d.style.top = b.top + 'px'; } else { d.style.left = Math.max(8, Math.min(b.left, innerWidth - 350)) + 'px'; d.style.top = b.bottom + 6 + 'px'; }
  const open = new Set(), done = () => { lySave(); wsUI(); render(); };
  const row = (label, on, change, ...extra) => { const l = znNew('label', 'lyRow'), c = znNew('input'); c.type = 'checkbox'; c.checked = on; c.onchange = () => { change(c.checked); done(); }; l.append(c, znNew('span', 'lyName', label), ...extra); return l; };
  const render = () => {
    const top = d.scrollTop, def = WS_DEF[WS.now], secs = lySecs(), list = FN, head = znNew('div', 'lyH'), x = znNew('button', 'lyX', '×'); x.title = 'Close (Esc)'; x.onclick = () => d.remove(); head.append('Customize ' + def.name, znNew('span', '', 'Tick what you use'), x); d.replaceChildren(head);
    secs.forEach((s, i) => {
      const mv = znNew('span', 'lyMv'), fs = list.filter(f => f[0] === s.id), shown = s.style.display !== 'none', off = fs.filter(f => fnOff.has(f[1])).length;
      if (fs.length > 1 && shown) { const m = znNew('button', 'lyMore', (open.has(s.id) ? '▾ ' : '▸ ') + (off ? fs.length - off + ' of ' + fs.length : 'all ' + fs.length)); m.title = 'Choose single functions'; m.setAttribute('aria-expanded', String(open.has(s.id))); m.onclick = ev => { ev.preventDefault(); open.has(s.id) ? open.delete(s.id) : open.add(s.id); render(); }; mv.append(m); }
      for (const [txt, dir] of [['▲', -1], ['▼', 1]]) { const bt = znNew('button', '', txt), o = secs[i + dir]; bt.disabled = !o; bt.title = dir < 0 ? 'Move up' : 'Move down'; bt.onclick = ev => { ev.preventDefault(); if (dir < 0) s.parentNode.insertBefore(s, o); else s.parentNode.insertBefore(o, s); done(); }; mv.append(bt); }
      d.append(row(s.querySelector('h3').firstChild.textContent.trim(), shown, v => { s.style.display = v ? '' : 'none'; if (v && $('#main').classList.contains('noR')) $('#bRightPanel').click(); }, mv));
      if (shown && open.has(s.id)) for (const f of fs) { const r = row(f[2], !fnOff.has(f[1]), v => { v ? fnOff.delete(f[1]) : fnOff.add(f[1]); fnApply(); }); r.classList.add('lyFn'); d.append(r); }
    });
    d.append(znNew('div', 'lySub', 'Rest of the window')); for (const it of LY_ITEMS()) d.append(row(it.name, it.on(), it.set));
    const own = znNew('div', 'lyOwn'), name = znNew('input'), err = znNew('p', 'stErr'); err.hidden = true; name.maxLength = 14; name.id = 'lyName'; name.placeholder = 'Name, e.g. Staining'; name.setAttribute('aria-label', 'Name of the tab'); if (def.own) name.value = def.name;
    const act = (id, text, tip, f) => { const bt = znNew('button', '', text); bt.id = id; bt.title = tip; bt.onclick = () => { err.hidden = true; try { f(); render(); } catch (x) { err.textContent = x.message; err.hidden = false; } }; return bt; }, need = () => { const n = name.value.trim(); if (!n) { name.focus(); throw Error('Type a name first.'); } return n; };
    name.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') (def.own ? $('#lyRen') : $('#lyNew')).click(); else if (ev.key === 'Escape') d.remove(); };
    own.append(name, ...(def.own ? [act('lyRen', 'Rename', 'Change the name of this tab', () => wsRename(need()))] : []), act('lyNew', def.own ? 'Copy as new tab' : 'Save as my own tab', 'Adds a tab that starts with what is shown now', () => wsAdd(need())));
    d.append(znNew('div', 'lySub', def.own ? 'This tab' : 'A tab of your own'), own, err);
    const pr = znNew('div', 'lyPre'); pr.append(act('lyReset', def.own ? 'Show everything' : 'Reset this layout', 'Back to how this tab was at first', () => { store.set(wsKey(), null); wsApply(WS.now); })); if (def.own) pr.append(act('lyDel', 'Delete this tab', 'Images, regions and settings stay', () => { if (confirm('Delete the tab "' + def.name + '"? Images, regions and settings stay.')) wsRemove(); })); d.append(pr);
    d.append(znNew('p', 'lyNote', 'Hiding a function changes no setting and no result. Corrections that are on stay visible above the plot. Each tab keeps its own choice, and the search under + Functions brings anything back.')); d.scrollTop = top;
  };
  render(); document.body.append(d); d.style.maxHeight = innerHeight - parseFloat(d.style.top) - 12 + 'px';
  lyAway(d);
}
(function () {
  const b = znNew('button'); b.id = 'znCust'; b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>'; b.setAttribute('aria-label', 'Customize'); b.title = 'Customize: choose which functions this panel shows, put them in your order, or make a tab of your own'; b.onclick = lyOpen; $('#znWs').after(b); $('#bLayout').onclick = lyOpen; const ts = znNew('div', 'sec'); ts.id = 'toolSec'; ts.hidden = true; $('#axSec').before(ts);
  const was = store.get('layout'); if (was && !(was.hidden || []).length && !(was.off || []).length && (was.order || []).join() === WS_REST.join()) store.set('layout', null); // up to 2.8.8 this tab was "All"; one that was arranged by hand stays as it is
  wsTabs(); const last = store.get('wsLast'), first = WS_DEF[last] && last !== 'adds' ? last : 'all'; if (first !== 'all' && !ftOpen().includes(first)) FT.auto = [first]; wsApply(first);
})();
