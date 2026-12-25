/* ================= fingerprints of raw files and results, and Verify (2.8) ================= */
// Every export gets NAME_fingerprint.json beside it: SHA-256 of the results and of the raw file, with the version of the
// program and of the add-on. It shows later which files were changed after the export, and by the record code whether the record itself was replaced.
const pvOn = () => NATIVE && store.get('proof', true) !== false;
function pvView() { // how a saved picture was displayed; tables and movies have this in their processing record
  const h = S.h; return { section: S.proj ? 'projection of sections ' + (PC.z0 + 1) + '-' + (PC.z1 + 1) + ' (' + PC.mode + ')' : 'section ' + (S.z + 1) + ' of ' + h.nz, time_point: S.t + 1, channels: S.ch.filter(c => c.on).map(c => chanDesc(c, c.i) + ', ' + c.color + ', display ' + c.min + '-' + c.max) };
}
async function pvMake(outputs, o = {}) {
  // o: { sources, addon, name, view, quiet }; never makes an export fail. Returns what went wrong
  if (!pvOn()) return '';
  try {
    const src = o.sources || recPaths() || [S.openNode?.src?.path, ...(S.h?.setFiles || [])].filter(Boolean), a = o.addon;
    const info = {
      program: 'ZN Viewer ' + ZN_VERSION,
      ...(a ? { addon: { id: a.meta.id, version: a.meta.version, sha256: a.sha256, from: a.source } } : {}),
      ...(o.view ? { view: o.view } : {})
    };
    await dvn.proof('make', outputs, src, info, o.name || null);
    return '';
  } catch (e) {
    const t = 'Saved, but without fingerprints: ' + pvErr(e);
    if (!o.quiet) toast(t, 8000);
    return t;
  }
}
const pvBeside = p => p.replace(/\.[^.\\/]+$/, '') + '_processing.txt';
const PV_SAY = { same: 'Unchanged', changed: 'Changed', missing: 'Not found', unknown: 'No fingerprint', stopped: 'Not checked', error: 'Could not be read' };
async function pvVerify() {
  let r; try { r = await dvn.proof('open'); } catch (e) { toast(pvErr(e), 9000); return; } if (!r) return;
  if ($('#znDialog')) $('#znDialog').close(); const dlg = znNew('dialog', 'pvDlg'); dlg.id = 'znDialog'; let halt = false, busy = false; const res = r.items.map(() => null);
  dlg.innerHTML = '<header><h2>Verify results</h2><button id="pvX" title="Close (Esc)">×</button></header><div class="pvBody"><p id="pvSum" role="status"></p><p id="pvInfo" class="znHint"></p><div class="pvList"></div><label class="pvCode">Record code<input id="pvC" readonly></label><label class="pvCode">Code you noted earlier<input id="pvN" spellcheck="false" placeholder="Paste it to compare"></label><p id="pvM" class="znHint"></p><details><summary>What does this show?</summary><p>“Unchanged” means that the file is the same, byte for byte, as when the record was made. Opening a CSV in Excel and saving it changes the file, even if you edit nothing.</p><p>Verify names every raw file and result that was changed after the export, even by one byte. Note the record code in your lab notebook, or send it to someone, on the day of the export: a record that was replaced later has another code, so that shows up too. Changes made to a file before the export are not visible here.</p></details></div><footer><button id="pvCopy">Copy report</button><span style="flex:1"></span><button id="pvGo" class="primary"></button></footer>';
  const q = s => dlg.querySelector(s), list = q('.pvList'), many = r.items.length > 300, rows = [];
  q('#pvInfo').textContent = r.file + ' · made ' + new Date(r.made).toLocaleString() + ' with ' + (r.program || 'an unknown version') + (r.addon ? ', add-on ' + r.addon.id + ' ' + r.addon.version : ''); q('#pvC').value = r.code; q('#pvC').onclick = () => q('#pvC').select();
  r.items.forEach((it, i) => { const d = znNew('div', 'pvRow'), n = znNew('span', 'pvName', it.name), k = znNew('span', 'znHint', it.kind === 'raw' ? 'raw file' : 'result'), s = znNew('b', ''), b = znNew('button', '', 'Find…'); n.title = it.name; b.hidden = true; b.title = 'Choose this file if it was moved or renamed'; b.onclick = () => one(i, true); d.append(n, k, s, b); if (!many || it.kind === 'result') list.append(d); rows.push({ d, s, b }); });
  const put = (i, x) => { res[i] = x; const { d, s, b } = rows[i], c = x.result; s.textContent = PV_SAY[c]; s.className = 'pv_' + c; s.title = x.why || (c === 'unknown' ? r.items[i].note || 'ZN Viewer was closed before this file had been read' : ''); b.hidden = c !== 'missing'; if (many && c !== 'same' && !d.isConnected && list.childElementCount < 400) list.append(d); sum(); };
  const sum = () => {
    const n = k => res.filter(x => x?.result === k).length, bad = n('changed'), open = res.filter(x => !x || !['same', 'changed'].includes(x.result)).length, p = q('#pvSum'), files = k => k + (k === 1 ? ' file' : ' files'); let t, c;
    if (!r.intact) { t = 'The record itself was edited after it was made, so it proves nothing.'; c = 'pv_changed'; }
    else if (bad) { t = files(bad) + (bad === 1 ? ' is' : ' are') + ' not the same as when this record was made.' + (open ? ' ' + files(open) + ' not checked.' : ''); c = 'pv_changed'; }
    else if (busy) { t = 'Checking… ' + n('same') + ' of ' + res.length + ' unchanged so far.'; c = ''; }
    else if (open) { t = files(n('same')) + ' unchanged, ' + open + ' not checked.'; c = 'pv_missing'; }
    else { t = res.length === 1 ? 'The file is unchanged since this record was made.' : 'All ' + res.length + ' files are unchanged since this record was made.'; c = 'pv_same'; }
    p.textContent = t; p.className = c; q('#pvGo').textContent = busy ? 'Stop' : 'Check again';
  };
  const one = async (i, find) => { const { s } = rows[i]; if (!find) { s.className = ''; s.textContent = 'Reading…'; } PV.show = m => { s.textContent = 'Reading… ' + Math.floor(100 * m.done / Math.max(1, m.size)) + ' %'; }; try { const x = await dvn.proof(find ? 'find' : 'check', r.id, i); if (x) put(i, x); } catch (e) { put(i, { result: 'error', why: pvErr(e) }); } PV.show = null; };
  const all = async () => { busy = true; halt = false; res.fill(null); sum(); for (let i = 0; i < res.length && !halt && dlg.isConnected; i++) await one(i); for (let i = 0; i < res.length; i++) if (!res[i]) put(i, { result: 'stopped' }); busy = false; sum(); };
  q('#pvGo').onclick = () => { if (busy) { halt = true; dvn.proof('halt'); } else all(); }; q('#pvX').onclick = () => dlg.close();
  q('#pvN').oninput = e => { const v = e.target.value.replace(/\s/g, '').toLowerCase(), m = q('#pvM'); m.className = !v ? 'znHint' : v === r.code ? 'pv_same' : 'pv_changed'; m.textContent = !v ? '' : v === r.code ? 'The codes are the same: this is the record you noted.' : 'The codes differ: this is not the record you noted.'; };
  q('#pvCopy').onclick = () => adCopy(['ZN Viewer ' + ZN_VERSION + ': check of ' + r.file, 'Record made: ' + r.made + (r.program ? ' with ' + r.program : ''), 'Checked: ' + new Date().toISOString(), 'Record code: ' + r.code, langEn(q('#pvSum')), '', ...r.items.map((it, i) => (PV_SAY[res[i]?.result] || 'Not checked') + '\t' + it.name)].join('\n') + '\n', 'Report copied');
  dlg.onclose = () => { halt = true; dvn.proof('halt'); dvn.proof('close', r.id); dlg.remove(); }; dlg.addEventListener('keydown', e => e.stopPropagation()); document.body.append(dlg); dlg.showModal(); all();
}
const pvErr = e => String(e.message).replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '');
const PVF = { show: null };
(function () {
  if (!NATIVE || !dvn.proof) return;
  const chip = znNew('button', '', ''); chip.id = 'pvChip'; chip.hidden = true; chip.title = 'The raw file is read once to get its fingerprint. You can go on working. Click to stop.'; $('#status').append(chip);
  chip.onclick = () => { if (confirm('Stop reading the raw files? The records will then have no fingerprint of them.')) dvn.proof('stop'); };
  dvn.onProof(m => { if (m.check) { PV.show?.(m); return; } if (m.finished) { if (m.error) toast('The fingerprint of the raw file could not be saved: ' + m.error, 9000); if (!m.left) chip.hidden = true; return; } chip.hidden = false; chip.textContent = 'Fingerprint of ' + m.name + ' ' + Math.floor(100 * m.done / Math.max(1, m.size)) + ' %' + (m.left > 1 ? ' · ' + m.left + ' files' : ''); });
  const at = $('#smpRow') || $('#znScope')?.closest('.pcrow'); if (at) { const r = znNew('div', 'pcrow'); r.id = 'pvRow'; r.innerHTML = '<label class="chk" style="margin:0" title="Saves a small file ending in _fingerprint.json with every export. It holds the SHA-256 of the raw file and of the results, so that you can check later whether they have changed."><input type="checkbox" id="pvOn"> Fingerprints with every export</label><button id="pvB" title="Checks whether results and raw files are the same as when they were exported">Verify…</button>'; at.after(r); $('#pvOn').checked = pvOn(); $('#pvOn').onchange = e => store.set('proof', e.target.checked); $('#pvB').onclick = pvVerify; }
})();
