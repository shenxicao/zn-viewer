/* ================= new versions, and a plain copy of the user's setup ================= */
// Check for updates (File menu, start page). What is fetched, and how it is checked: updates.js. Nothing is sent but the question itself.
const UP = { found: null };
const upErr = e => netWords(e).replace(/\.?$/, '.');
async function upLook(quiet, only) { // the program and the add-ons together; only: the add-ons were read already
  store.set('upLast', Date.now());
  try { UP.found = await dvn.update('check'); } catch (e) { if (quiet) return null; throw e; }
  if (!only) await shopLook(!quiet).then(bad => { UP.bad = bad; }, e => { UP.bad = [upErr(e)]; });
  upBadge(); return UP.found;
}
function upBadge() { // a small button in the top bar; no window opens by itself
  const r = UP.found, app = !!r?.isNew && r.next !== r.latest.version, n = adNewer().length + AD.list.filter(a => adGone(a) && !adUpdateOf(a)).length, on = app || n > 0; let b = $('#bUpdate');
  if (!on) { b?.remove(); return; }
  if (!b) { b = znNew('button'); b.id = 'bUpdate'; b.type = 'button'; b.onclick = () => upOpen(); $('#bFind')?.after(b); }
  b.textContent = app ? 'New version ' + r.latest.version + (n ? ' +' + n : '') : 'Add-on updates (' + n + ')'; b.title = 'See what is new, and update when you like';
}
async function upOpen() {
  if (!NATIVE || !dvn.update) return; if ($('#znDialog')) $('#znDialog').close();
  const dlg = znNew('dialog', 'upDlg'); dlg.id = 'znDialog';
  dlg.innerHTML = '<header><h2>Updates</h2><button id="upX" title="Close (Esc)">×</button></header><div id="upMain" aria-live="polite"></div><div id="upAdd"></div><p id="upErr" class="stErr" role="alert" hidden></p><label class="chk"><input type="checkbox" id="upAuto"> Look for a new version and add-on updates once a day</label><p class="znHint">GitHub is asked for the list of versions and the list of add-ons. Nothing about you, your files or your results is sent.</p><details id="upOld"><summary>Other versions</summary><div class="upList"></div><p class="znHint">Every version stays on GitHub. An older version does not know newer settings: before you save regions in it, keep a copy of the .rois.json files.</p></details>';
  const q = s => dlg.querySelector(s), main = q('#upMain'); let busy = false;
  const err = m => { q('#upErr').hidden = !m; q('#upErr').textContent = m || ''; };
  const act = async (b, f) => { if (busy) return; busy = true; b.disabled = true; err(''); try { await f(); } catch (e) { err(upErr(e)); } busy = false; b.disabled = false; };
  const button = (text, f, first) => { const b = znNew('button', first ? 'primary' : '', text); b.type = 'button'; b.onclick = () => act(b, f); return b; };
  const row = (...x) => { const d = znNew('div', 'btns'); d.append(...x); return d; };
  const next = st => { UP.found = UP.found && { ...UP.found, ...st }; upBadge(); render(st); };
  const addons = () => { // the add-ons have their part in the same window, so that nobody has to look in two places
    const box = q('#upAdd'), list = adNewer(); box.replaceChildren(); if (!UP.found && !AD.online && !list.length) return; box.append(znNew('h4', '', 'Add-ons'));
    if (!list.length) box.append(znNew('p', '', AD.list.length ? 'Your add-ons are up to date.' : 'No add-ons are installed.')); else { if (list.some(a => !adOther(a))) box.append(row(button('Update all add-ons', async () => { try { await adUpdateAll(); } finally { addons(); } }, !UP.found?.isNew))); for (const a of list) { const n = adUpdateOf(a), d = znNew('div', 'upRow'); d.append(znNew('b', '', a.meta.name), znNew('small', '', a.meta.version + ' → ' + n.version + (adOther(a) ? '. Can give other numbers' : '') + (n.changes ? '. ' + n.changes : '')), button('Update', async () => { await adUpdate(a); addons(); })); box.append(d); } }
    for (const a of AD.list) if (adGone(a)) box.append(znNew('p', 'stErr', a.meta.name + ' ' + a.meta.version + ' was withdrawn: ' + adGone(a))); if (UP.bad?.length) box.append(znNew('p', 'znHint', UP.bad.join(' '))); box.append(row(button('All add-ons…', () => { dlg.close(); shopOpen(); })));
  };
  const render = st => {
    addons(); const r = UP.found, cur = st.using || st.program, will = st.next || st.program; main.replaceChildren();
    if (st.failed) main.append(znNew('p', 'stErr', 'Version ' + st.failed + ' did not start properly last time, so the installed version is used.'));
    if (will !== cur) main.append(znNew('p', '', 'Version ' + will + ' is used from the next start.'), row(button('Restart now', async () => { await dvn.flush(); await dvn.update('restart', S.openNode?.src?.path || null); }, true)));
    else if (!r) main.append(znNew('p', '', 'This is version ' + cur + '.'), row(button('Check now', async () => { await upLook(); render(await dvn.update('state')); }, true)));
    else if (!r.isNew) main.append(znNew('p', '', 'Version ' + cur + ' is the newest one.'));
    else {
      const l = r.latest, notes = znNew('div', 'upNotes', l.notes.replace(/\r/g, '').replace(/\*\*|`/g, '').replace(/^#+ /gm, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim()); notes.setAttribute('translate', 'no');
      main.append(znNew('p', '', 'Version ' + l.version + ' is out (' + l.date + '). You have ' + cur + '.'), notes);
      if (r.quick) main.append(row(button('Update', async () => next(await dvn.update('quick', l.version)), true)), znNew('p', 'znHint', 'A quick update of about ' + r.kb + ' kB. The installed version stays, and you can go back to it here.'));
      else main.append(row(button('Download', () => dvn.web(l.file || l.page), true), button('All files', () => dvn.web(l.page))), znNew('p', 'znHint', 'Your browser downloads it' + (l.mb ? ' (' + l.mb + ' MB)' : '') + '. Quit ZN Viewer, then install it like the first time. Your add-ons, tabs, settings and regions stay.'));
    }
    const L = [], one = (v, note, ...b) => { const d = znNew('div', 'upRow'); d.append(znNew('b', '', v), znNew('small', '', note), ...b); L.push(d); };
    for (const v of [...st.kept, st.program]) one(v, v === cur ? 'in use' : v === st.program ? 'installed' : 'on this computer', ...(v === will ? [] : [button('Use', async () => next(await dvn.update('use', v === st.program ? null : v)))]));
    for (const o of r ? [...(r.isNew ? [] : [r.latest]), ...r.older] : []) if (o.version !== st.program && !st.kept.includes(o.version)) one(o.version, o.date, button('Download page', () => dvn.web(o.page)));
    q('.upList').replaceChildren(...L);
  };
  const auto = q('#upAuto'); auto.checked = store.get('upAuto', null) === true; auto.onchange = () => { store.set('upAuto', auto.checked); upStart(); };
  q('#upX').onclick = () => dlg.close(); dlg.onclose = () => dlg.remove(); dlg.addEventListener('keydown', e => e.stopPropagation());
  document.body.append(dlg); render(await dvn.update('state')); dlg.showModal();
}
function upStart() { // on the start page: one question, once, then only the link
  let d = $('#upStart'); if (!d) { d = znNew('div', 'lgStart'); d.id = 'upStart'; $('#welcome')?.append(d); } d.replaceChildren();
  const b = (t, f) => { const x = znNew('button', '', t); x.type = 'button'; x.onclick = f; return x; };
  if (store.get('upAuto', null) == null) d.append(znNew('span', '', 'Look for new versions and add-on updates once a day?'), b('Yes', () => { store.set('upAuto', true); upStart(); upLook(true); }), b('No', () => { store.set('upAuto', false); upStart(); }));
  else d.append(b('Check for updates', () => upOpen()));
}
/* ---- the plain copy: my-setup.json (add-ons that are no plain files yet, tabs, settings), written when something changed ---- */
const SETUP = { last: '', timer: null };
function setupText() {
  const settings = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('zn.') && !/^zn\.(addons|upLast)$/.test(k)) try { settings[k.slice(3)] = JSON.parse(localStorage.getItem(k)); } catch { /* not one of ours */ } }
  return { addons: store.get('addons', []), settings: Object.fromEntries(Object.entries(settings).sort(([a], [b]) => a < b ? -1 : 1)) };
}
function setupSave(now) {
  clearTimeout(SETUP.timer); SETUP.timer = setTimeout(() => {
    const v = setupText(), s = JSON.stringify(v); if (s === SETUP.last) return; SETUP.last = s;
    dvn.setup(JSON.stringify({ content: 'ZN Viewer setup', format: 1, written_by: 'ZN Viewer ' + ZN_VERSION, saved: new Date().toISOString(), note: 'A copy for later versions of ZN Viewer. Each add-on is complete in "code". Your own add-on files are in the folder "addons" beside this file.', ...v }, null, 1)).catch(e => { SETUP.last = ''; console.warn('ZN: setup copy', e); });
  }, now ? 0 : 1500);
}
if (NATIVE && dvn.update) {
  upStart(); setupSave(); addEventListener('visibilitychange', () => { if (document.hidden) setupSave(true); }); setInterval(setupSave, 60000);
  dvn.update('started').then(st => { if (st.failed) toast('Version ' + st.failed + ' did not start properly last time, so the installed version is used.', 9000); if (store.get('upAuto', null) === true && Date.now() - store.get('upLast', 0) > 22 * 3600e3) upLook(true); }).catch(e => console.warn('ZN: updates', e));
}
