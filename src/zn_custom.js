/* ================= customize the settings panel (2.7); the list of functions is in zn_edit.js ================= */
/* ---------- tabs of your own ---------- */
function wsOwn() { return (store.get('wsOwn', []) || []).filter(w => /^u\d+$/.test(w.id) && w.name); }
function wsOwnDef(w) { return { name: w.name, own: true, tip: 'Your own tab', order: [...WS_REST], hidden: [] }; }
function wsHidden() { return store.get('wsHide', []) || []; }
function wsShown(id) { return !!WS_DEF[id] && (id === 'all' || !wsHidden().includes(id)); }
function wsToolDef(name, tip, tool, ...show) { return { name, tip, tool, ...wsDef(...show, 'dispSec', 'infoSec', 'lookSec') }; }
function wsTabs() { // the row of tabs: tasks, gel figure, add-ons, the user's own, All, and + to choose among them
  const box = $('#znWs'); if (!box) return; for (const k of Object.keys(WS_DEF)) if (WS_DEF[k].own || WS_DEF[k].tool) delete WS_DEF[k];
  if (NATIVE) WS_DEF.gel = wsToolDef('Gel', 'Pictures of DNA and protein gels', 'gel');
  for (const a of AD.list) WS_DEF['a_' + a.meta.id] = wsToolDef(a.meta.name, a.meta.purpose, a, ...(a.meta.needs.regions || a.meta.needs.traces ? ['riSec'] : []));
  for (const w of wsOwn()) WS_DEF[w.id] = wsOwnDef(w);
  const add = znNew('button', '', '+'); add.id = 'wsPlus'; add.title = 'Add or remove tabs: tasks, gel figure, add-ons and your own'; add.setAttribute('aria-label', 'Add or remove tabs'); add.onclick = () => { add.blur(); wsManage(); };
  box.replaceChildren(...wsOrder().filter(wsShown).map(k => { const d = WS_DEF[k], b = znNew('button', '', d.name); b.dataset.ws = k; if (d.own) b.dataset.own = ''; b.title = (d.tool || d.own ? d.name + '. ' : '') + d.tip + (/\.$/.test(d.tip) ? '' : '.') + ' The choice is remembered for this file and similar files.'; b.onclick = () => { wsPick(k); b.blur(); }; return b; }), add);
  if (!WS_DEF[WS.now]) wsApply('all'); else wsUI();
}
function wsOrder() { return [...Object.keys(WS_DEF).filter(k => k !== 'all'), 'all']; }
function wsShow(id, on) { store.set('wsHide', [...wsHidden().filter(x => x !== id), ...(on ? [] : [id])]); if (!on && WS.now === id) wsPick('all'); wsTabs(); }
function wsTool() { // the tab of a gel figure or an add-on starts with the tool itself
  const sec = $('#toolSec'), t = WS_DEF[WS.now].tool; if (!sec) return; sec.hidden = !t; if (!t) { sec.replaceChildren(); return; }
  const btns = znNew('div', 'btns'), go = znNew('button', 'primary'), p = x => znNew('p', 'toolText', x); go.id = 'toolGo'; btns.append(go);
  if (t === 'gel') {
    const one = gelFile(); go.textContent = one ? 'Make a figure from this image' : 'Open an empty gel window'; go.onclick = () => gelOpen();
    sec.replaceChildren(znNew('h3', '', 'Gel or blot figure'), p('Straighten, crop, name the lanes, label the marker, and save a picture or a slide.'), btns, p((one ? '' : S.h ? 'The open file is not a single picture, so it is not handed over. ' : '') + 'Opens GelFigure (BiosickQiuence and poplarity, MIT License) in its own window, without internet. Choose your own marker there before you read sizes.')); return;
  }
  const no = S.h ? adProblem(t.meta) : 'Open an image first.', b = znNew('span', 'adBadge' + (adChecked(t) === 'Unverified' ? ' no' : ''), adChecked(t)); go.textContent = 'Settings and run…'; go.onclick = () => adOpen(t); if (NATIVE) { const ed = znNew('button', '', t.source === 'list' ? 'Make my own version…' : 'Edit code…'); ed.onclick = () => adEdit(t); btns.append(ed); }
  sec.replaceChildren(znNew('h3', '', t.meta.name), p(t.meta.purpose), btns, ...(no ? [p(no)] : []), b);
}
function wsManage() { // everything that can have a tab, in one list
  let d = $('#lyDlg'); const again = d?.dataset.kind === 'tabs'; d?.remove(); if (again) return; d = znNew('div', 'lyDlg'); d.id = 'lyDlg'; d.dataset.kind = 'tabs'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Tabs');
  d.style.right = innerWidth - $('#right').getBoundingClientRect().left + 8 + 'px'; d.style.top = $('#znWs').getBoundingClientRect().top + 'px';
  const err = znNew('p', 'stErr'); err.hidden = true; const fail = x => { err.textContent = adErr(x); err.hidden = false; };
  const render = () => {
    const top = d.scrollTop, head = znNew('div', 'lyH'), x = znNew('button', 'lyX', '×'); x.title = 'Close (Esc)'; x.onclick = () => d.remove(); head.append('Tabs', znNew('span', '', 'Tick the ones you want'), x); d.replaceChildren(head);
    const part = (title, ids) => { if (!ids.length) return; d.append(znNew('div', 'lySub', title)); for (const k of ids) {
      const def = WS_DEF[k], l = znNew('label', 'lyRow'), c = znNew('input'); c.type = 'checkbox'; c.checked = wsShown(k); c.disabled = k === 'all'; c.onchange = () => { wsShow(k, c.checked); render(); }; l.append(c, znNew('span', 'lyName', def.name)); l.title = def.tip; l.dataset.id = k;
      if (def.own || def.tool?.meta) { const r = znNew('button', 'lyDel', def.own ? 'Delete' : 'Remove'); r.title = def.own ? 'Delete this tab. Images, regions and settings stay.' : 'Remove this add-on from ZN Viewer. Results already saved stay.'; r.onclick = async ev => { ev.preventDefault(); err.hidden = true; try { if (def.own) { if (confirm('Delete the tab "' + def.name + '"? Images, regions and settings stay.')) wsRemove(k); } else await adRemove(def.tool); } catch (x) { fail(x); } if (d.isConnected) render(); }; l.append(r); }
      d.append(l); } };
    const all = wsOrder(), is = f => all.filter(k => f(WS_DEF[k])); part('Built in', is(v => !v.own && !v.tool?.meta)); part('Add-ons', is(v => v.tool?.meta)); part('Your own', is(v => v.own));
    const more = znNew('div', 'btns'), bt = (id, text, tip, f) => { const b = znNew('button', '', text); b.id = id; b.title = tip; b.onclick = f; return b; }; more.append(bt('wsGet', 'Get add-ons…', 'More functions, from the ZN Viewer list or from a file', () => { d.remove(); adFind(); }), ...(NATIVE ? [bt('wsWrite', 'Write an add-on…', 'Write a function of your own', () => { d.remove(); adEdit(); })] : [])); d.append(znNew('div', 'lySub', 'Add'), more);
    const own = znNew('div', 'lyOwn'), name = znNew('input'); name.id = 'wsName'; name.maxLength = 14; name.placeholder = 'New tab, e.g. Staining'; name.setAttribute('aria-label', 'Name of the new tab'); const mk = bt('wsMake', 'Create', 'A tab that starts with what is shown now. Customize changes what it shows.', () => { err.hidden = true; const n = name.value.trim(); if (!n) { name.focus(); return; } try { wsAdd(n); render(); } catch (x) { fail(x); } }); name.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') mk.click(); else if (ev.key === 'Escape') d.remove(); }; own.append(name, mk); d.append(own, err, znNew('p', 'lyNote', 'Unticking only takes the tab away. The function and its settings stay, and you can tick it again here.')); d.scrollTop = top;
  };
  render(); document.body.append(d); d.style.maxHeight = innerHeight - parseFloat(d.style.top) - 12 + 'px'; lyAway(d);
}
function wsAdd(name) { // a tab that starts with what is shown now
  const own = wsOwn(); if (own.length >= 6) throw Error('Six tabs of your own are the most that fit.'); if (Object.values(WS_DEF).some(d => d.name.toLowerCase() === name.toLowerCase())) throw Error('There is already a tab with this name.');
  const id = 'u' + (Math.max(0, ...own.map(w => +w.id.slice(1))) + 1); lySave(); store.set('layout:' + id, store.get(wsKey())); store.set('wsOwn', [...own, { id, name }]); wsTabs(); wsPick(id);
}
function wsRename(name) { if (Object.entries(WS_DEF).some(([k, d]) => k !== WS.now && d.name.toLowerCase() === name.toLowerCase())) throw Error('There is already a tab with this name.'); store.set('wsOwn', wsOwn().map(w => w.id === WS.now ? { ...w, name } : w)); wsTabs(); }
function wsRemove(id = WS.now) { const here = WS.now === id; store.set('wsOwn', wsOwn().filter(w => w.id !== id)); store.set('layout:' + id, null); if (here) wsPick('all'); wsTabs(); }
/* ---------- the window for choosing ---------- */
function lyAway(d) { // a click elsewhere closes it
  setTimeout(() => { const off = ev => { if (!d.isConnected) { document.removeEventListener('pointerdown', off, true); return; } if (!d.contains(ev.target) && !ev.target.closest('#bLayout,#znCust,#znWs,#znDialog')) { d.remove(); document.removeEventListener('pointerdown', off, true); } }; document.addEventListener('pointerdown', off, true); });
}
function lyOpen(e) {
  let d = $('#lyDlg'); const again = d && d.dataset.kind !== 'tabs'; d?.remove(); if (again) return; d = znNew('div', 'lyDlg'); d.id = 'lyDlg'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Customize');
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
    d.append(znNew('p', 'lyNote', 'Hiding a function changes no setting and no result. Corrections that are on stay visible above the plot. Each tab keeps its own choice, and Find a function brings anything back.')); d.scrollTop = top;
  };
  render(); document.body.append(d); d.style.maxHeight = innerHeight - parseFloat(d.style.top) - 12 + 'px';
  lyAway(d);
}
(function () {
  const b = znNew('button', '', 'Customize'); b.id = 'znCust'; b.title = 'Choose which functions this panel shows, put them in your order, or make a tab of your own'; b.onclick = lyOpen; $('#znWs').after(b); $('#bLayout').onclick = lyOpen; const ts = znNew('div', 'sec'); ts.id = 'toolSec'; ts.hidden = true; $('#axSec').before(ts);
  wsTabs(); const last = store.get('wsLast'); wsApply(WS_DEF[last] ? last : WS.now);
})();
