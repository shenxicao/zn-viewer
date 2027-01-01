/* ================= records of exports, and the hash verification switch ================= */
// Every export has a record of its settings: NAME.EXT_record.txt beside it. It is handed to the main process before the result is written, which
// refuses a result without one (io.js). With hash verification on, the record also holds the SHA-256 of the raw file and of the result, a copy of
// it goes into the file where the format has a place for that, and a file can be recognized later. Off: the settings as plain text, nothing else.
const pvOn = () => NATIVE && store.get('proof', true) !== false;
function pvView() { // how a saved picture was displayed
  const h = S.h; return { section: S.proj ? 'projection of sections ' + (PC.z0 + 1) + '-' + (PC.z1 + 1) + ' (' + PC.mode + ')' : 'section ' + (S.z + 1) + ' of ' + h.nz, time_point: S.t + 1, ...(h.np > 1 ? { position: h.pos + 1 } : {}), channels: S.ch.filter(c => c.on).map(c => chanDesc(c, c.i) + ', ' + c.color + ', display ' + c.min + '-' + c.max + (toneOf(c) ? ', gamma ' + c.gamma : '')) };
}
const pvMeasure = () => S.h && RI.rois.length ? { settings: riSettings(), motion_correction: mcToFile(), regions: RI.rois.map(r => riToFile(r, true)) } : null; // for programs: what a measurement depends on
const pvSaved = () => 'Saved: ' + new Date().toString().replace(/ \(.*$/, '');
function pvSource() { // the image that is open, in words
  const h = S.h; return ['Source: ' + S.openNode.name + (h.np > 1 ? ' (position ' + (h.pos + 1) + ' of ' + h.np + ')' : ''), `Image: ${h.fmt}, ${h.nx} x ${h.ny} px, ${h.nz} Z sections, ${h.nt} time points, ${h.nw} channels`, 'Pixel size (um): ' + (h.dx > 0 ? +h.dx.toPrecision(6) + ' x ' + +(h.dy || h.dx).toPrecision(6) + pxNote(h) : 'not in the file'), ...znStepLines(h)];
}
function pvPicture(whole) { // the record of a picture of the view
  const v = pvView(), g = pngRegion(whole), k = pngK(whole), h = S.h, marks = annVisibleCount();
  return ['ZN Viewer ' + ZN_VERSION + ' - record of a picture', '', pvSaved(), ...pvSource(), '', 'Shown: ' + v.section + ', time point ' + v.time_point + ' of ' + h.nt, 'Region: ' + (g.r ? `crop box ${g.r.w} x ${g.r.h} px, center x ${r1(g.r.cx)}, y ${r1(g.r.cy)}, turned ${g.r.ang} degrees` : 'whole image'),
    'Enlargement: ' + (k > 1 ? k + 'x, ' + (PNGO.smooth ? 'smoothed' : 'pixels repeated') : 'none (original pixels)'), 'Channels (minimum-maximum mapped to 0-255, in a straight line unless a gamma is given):', ...v.channels.map(c => '  ' + c), 'Photobleaching correction: ' + (BC.on && h.nt > 1 && BC.cur ? bcMethodName() : 'none'),
    'Scale bar: ' + (S.scaleBar && h.dx > 0 ? niceBar(h.dx, g.w * 0.18) + ' um' : 'none') + '. Marks on the picture: ' + (marks || 'none') + '.', ...(marks ? A.marks.filter(annVis).map(m => '  ' + JSON.stringify(m)) : []), '', 'The image file was not changed. This is a picture for viewing: measure on the original.'].join('\r\n') + '\r\n';
}
function pvAbout(text, o = {}) { // what the main process gets. o: { sources, addon, name, used, data, also, previous, manual, elsewhere, copies, inputs }
  const h = S.h, a = o.addon, last = h?.recordId ? [h.recordId] : [];
  return {
    text, program: 'ZN Viewer ' + ZN_VERSION, sources: o.sources || recPaths() || [S.openNode?.src?.path, ...(h?.setFiles || [])].filter(Boolean),
    addon: a ? { id: a.meta.id, version: a.meta.version, sha256: a.sha256, from: a.source } : null, code: a?.code ?? null, data: o.data === undefined ? (h && !recOn() ? { view: pvView() } : null) : o.data,
    previous: o.previous || (o.sources && o.sources[0] !== S.openNode?.src?.path ? [] : last), manual: o.manual || [], model: o.model || (a?.meta.files?.length ? a.meta.files.map(f => ({ name: f.name, sha256: f.sha256 })) : null), also: o.also, elsewhere: o.elsewhere, copies: o.copies, inputs: o.inputs, name: o.name, folder: !!o.folder,
    embed: store.get('pvInside', true) !== false, history: store.get('pvHistory', true) !== false
  };
}
// Before a result is written: its files, the text of the settings. Returns { id, inside, file }; inside goes into formats that are built in this page.
async function pvRecord(files, text, o = {}) {
  const none = { id: '', inside: '', file: '' }; if (!NATIVE) return none;
  try { return await dvn.record(files, pvAbout(text, o)) || none; } catch (e) { if (pvOn()) throw Error('the record of the settings could not be made: ' + pvErr(e)); toast('The settings could not be noted beside the result: ' + pvErr(e), 8000); return none; }
}
const pvUtf = s => new TextEncoder().encode(s);
function pvPng(b, text) { // the same place in a PNG as in record.js; for the pictures inside a slide
  if (!text) return b; const d = pvUtf('iTXtZNRecord\0\0\0\0\0' + text), o = new Uint8Array(b.length + d.length + 8), v = new DataView(o.buffer); o.set(b.subarray(0, 33)); v.setUint32(33, d.length - 4); o.set(d, 37); v.setUint32(37 + d.length, fgCrc(d)); o.set(b.subarray(33), 41 + d.length); return o;
}
async function pvTablePath(title, path) { // a table goes into an Excel file with the settings on its second sheet, or into a CSV; the kind used last comes first
  const x = store.get('tableKind', 'xlsx') === 'xlsx', kinds = [{ name: 'Excel table, with the settings', extensions: ['xlsx'] }, { name: 'CSV table', extensions: ['csv'] }];
  let p = await dvn.saveDialog({ title, defaultPath: path.replace(/\.csv$/i, '') + (x ? '.xlsx' : '.csv'), filters: x ? kinds : kinds.reverse() }); if (!p) return null;
  if (!/\.(csv|xlsx)$/i.test(p)) p += x ? '.xlsx' : '.csv'; store.set('tableKind', /xlsx$/i.test(p) ? 'xlsx' : 'csv'); return p;
}
// The clipboard: with the switch on, a copied picture or table is found again by its content. "full" puts the settings below the table.
async function pvCopied(v, text, o) { if (!NATIVE) return ''; try { return await dvn.copied(v, pvAbout(text, o)) || ''; } catch (e) { console.warn(e); return ''; } }
async function pvCopyTable(rows, text, full, o) {
  const t = rows.map(r => r.map(c => typeof c === 'number' && !Number.isFinite(c) ? '' : String(c ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n'), id = await pvCopied(t, text, o);
  await navigator.clipboard.writeText(full ? t + '\n\n' + text.trim().replace(/\r\n/g, '\n') + '\n\nHash verification: ' + (id ? 'on\nRecord ID: ' + id : 'off') + '\n' : t); toastOk(full ? 'Table copied, with the settings below it.' : 'Table copied');
}
// Saved regions, marks and the sample table can be edited after a run. A copy of what was used stays with the results; the hash of the
// original only tells later whether it was edited since.
async function pvUsed(name, { root, files, table }) {
  const copies = [], inputs = [], list = [];
  for (const [p, text] of files) { const sha256 = await adHash(text); let content = text; try { content = JSON.parse(text); } catch { /* kept as text */ } inputs.push({ file: p, size: new TextEncoder().encode(text).length, sha256 }); list.push({ file: dvn.relative(root, p).replace(/\\/g, '/'), sha256, content }); }
  if (list.length) copies.push({ name: name + '_regions_used.json', data: JSON.stringify({ content: 'Saved regions and marks as they were used by ZN Viewer', files: list }, null, 1) + '\n' });
  if (table?.bytes) { copies.push({ name: name + '_sample_table_used' + (/\.(csv|tsv|txt)$/i.exec(table.name)?.[0].toLowerCase() || '.csv'), data: table.bytes }); inputs.push({ file: table.name, size: table.bytes.length, sha256: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', table.bytes)), b => b.toString(16).padStart(2, '0')).join('') }); }
  return { copies, inputs };
}
const pvErr = e => String(e.message).replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '');
const HV = { hash: '', raw: '' };
/* ---------- the switch at the top: a mosaic of the first 48 digits of the hash of the latest export ---------- */
const PV_START = '9f2c41d07ab35e6618c4f0932bd7a15e84c60f3a7719e2d5'; // before the first export
function pvMosaic(hash) {
  let s = '<rect x="4" y="8" width="192" height="72" rx="10" fill="#0d1218" stroke="#46525f" stroke-width="3"/>';
  for (let r = 0; r < 4; r++) for (let c = 0; c < 12; c++) { const v = parseInt(hash[r * 12 + c], 16), at = `x="${(13 + c * 14.7).toFixed(1)}" y="${(16 + r * 14.3).toFixed(1)}" width="12.4" height="12.4" rx="2"`; s += `<rect ${at} fill="#2b333d"/><rect class="lit" style="transition-delay:${c * 22}ms" ${at} fill="${v < 4 ? '#17304a' : v < 8 ? '#2a6fb0' : v < 12 ? '#6bb6ff' : v < 15 ? '#d9eeff' : '#ff8a5c'}"/>`; }
  return '<svg viewBox="0 0 200 88" aria-hidden="true">' + s + '</svg>';
}
function pvSwitch() {
  const b = $('#hashSw'), on = pvOn(), h = /^[0-9a-f]{64}$/.test(HV.hash) ? HV.hash : HV.raw || PV_START; if (!b) return; if (b.dataset.h !== h) { b.dataset.h = h; b.querySelector('.hx').innerHTML = pvMosaic(h); }
  b.setAttribute('aria-checked', on); b.classList.toggle('on', on); document.body.classList.toggle('hashOn', on); b.querySelector('small').textContent = on ? 'On' : 'Off';
  b.title = on ? 'On: exports carry hashes, so a file can be checked and traced back later. The pattern comes from the hash of your latest export.' : 'Off: files are saved as usual, with the settings in a text file beside them. No hashes, nothing inside the files, no history.';
  const o = $('#hcOff'); if (o) { o.textContent = on ? '' : 'Hash check is off, so new exports get no hashes. Files from before can still be checked.'; for (const id of ['#pvIn', '#pvHis']) $(id).disabled = !on; }
}
function pvSet(on) { store.set('proof', on); dvn.mode(on); pvSwitch(); }
async function pvSeen() { // before the first export of all: the pattern of the open raw file, if its hash is known
  if (!NATIVE || HV.hash || !S.openNode?.src?.path) return; HV.raw = await dvn.proof('seen', S.openNode.src.path).catch(() => null) || ''; pvSwitch();
}
(function () {
  if (!NATIVE || !dvn.proof) return; dvn.mode(pvOn()); HV.hash = String(store.get('pvHash', '') || '');
  const sw = znNew('button'); sw.id = 'hashSw'; sw.type = 'button'; sw.setAttribute('role', 'switch'); sw.innerHTML = '<span class="hx"></span><span class="hw"><b>Hash check</b><small></small></span>'; $('#top').append(sw); sw.onclick = () => pvSet(!pvOn());
  window.addEventListener('storage', () => { dvn.mode(pvOn()); HV.hash = String(store.get('pvHash', '') || ''); pvSwitch(); }); // another window of the program
  const chip = znNew('button', '', ''); chip.id = 'pvChip'; chip.hidden = true; chip.title = 'The raw file is read once to get its hash. You can go on working. Click to stop.'; $('#status').append(chip);
  chip.onclick = () => { if (confirm('Stop reading the raw files? The records will then have no hash of them.')) dvn.proof('stop'); };
  dvn.onProof(m => {
    if (m.latest) { HV.hash = m.latest; store.set('pvHash', m.latest); pvSwitch(); return; } if (m.warn) { toast(m.warn, 9000); return; }
    if (m.check) { hcProgress(m); return; } if (m.finished) { if (m.error) toast('The hash of the raw file could not be saved: ' + m.error, 9000); if (!m.left) { chip.hidden = true; pvSeen(); } return; } chip.hidden = false; chip.textContent = 'Hash of ' + m.name + ' ' + Math.floor(100 * m.done / Math.max(1, m.size)) + ' %' + (m.left > 1 ? ' · ' + m.left + ' files' : '');
  });
  dvn.onPlotAsk(id => { try { dvn.plotAbout(id, pvAbout(riRecord('curves, from the plot window') + 'Shown: ' + RI_METRIC[RI.metric] + ', channel ' + (RI.ch + 1) + '\r\n', { data: pvMeasure() })); } catch (e) { console.warn(e); } }); // the plot in its own window is being saved or copied
  const at = $('#smpRow') || $('#znScope')?.closest('.pcrow'); if (at) { const r = znNew('div', 'pcrow'); r.id = 'pvRow'; r.innerHTML = '<button id="pvB" title="Opens the Hash check tab: how a saved file was made, and whether it and the raw file are still the same">Check files or find a record…</button>'; at.after(r); $('#pvB').onclick = () => hcGo(); }
  pvSwitch();
})();
