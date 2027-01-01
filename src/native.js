/* ================= export ================= */
const PNGO = { k: [1, 2, 3, 4, 6, 8].includes(+store.get('pngScale', 1)) ? +store.get('pngScale', 1) : 1, smooth: store.get('pngSmooth', false) === true };
function pngRegion(whole) { const h = S.h, r = !whole && PC.crop ? (pcRectAt(S.t) || PC.crop) : null; return { r, w: r ? r.w : h.nx, h: r ? r.h : h.ny }; }
function pngK(whole) { const g = pngRegion(whole); let k = PNGO.k; while (k > 1 && (g.w * k > 16000 || g.h * k > 16000 || g.w * k * g.h * k > 1e8)) k--; return k; } // keep the picture a size programs can open
const PNG_MAX = 2.6e8; // pixels of one canvas
function viewBlob(whole) { // the picture as PNG, or a message why there is none
  return new Promise((ok, no) => { try { viewCanvas(whole).toBlob(b => b ? ok(b) : no(Error('This image is too large for one picture. Draw a crop box around the part you need, then save the crop box.')), 'image/png'); } catch (e) { no(e); } });
}
function viewCanvas(whole, kk) {
  // picture of the current composite with scale bar (if enabled) and the scoring marks. One picture pixel per image pixel at size 1;
  // larger sizes repeat (or smooth) the image pixels and draw the marks, text and scale bar finely.
  // When there is a crop box: just the box (turned as the box is turned) unless the whole image is asked for.
  const huge = (w, h) => w * h > PNG_MAX || Math.max(w, h) > 32000, area = pngRegion(whole); if (huge(area.w, area.h)) throw new Error('This image is too large for one picture. Draw a crop box around the part you need, then save the crop box.'); // a larger canvas stays black without a word
  if (PN.on && !V3.on) return pnPicture(kk || pngK(whole), pngRegion(whole).r);
  const h = S.h, reg = pngRegion(whole), r = reg.r, k = kk || pngK(whole), W = reg.w * k, H = reg.h * k;
  const o = document.createElement('canvas'); o.width = W; o.height = H; const q = o.getContext('2d');
  q.fillStyle = '#000'; q.fillRect(0, 0, W, H);
  const exact = !r || (r.ang % 90 === 0 && Number.isInteger(r.cx - r.w / 2) && Number.isInteger(r.cy - r.h / 2));
  q.imageSmoothingEnabled = !exact || (k > 1 && PNGO.smooth); q.imageSmoothingQuality = 'high';
  q.scale(k, k); const part = r && huge(h.nx, h.ny); if (part) { // only the box is composed, because the whole does not fit into a canvas
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = r.w; c.height = r.h; const im = g.createImageData(r.w, r.h); pnCompose(h, r, S.ch.filter(c => c.on).map(c => c.i), w => S.planes[w], im.data); g.putImageData(im, 0, 0); q.drawImage(c, 0, 0);
  }
  if (r) { q.translate(r.w / 2, r.h / 2); q.rotate(-r.ang * Math.PI / 180); q.translate(-r.cx, -r.cy); }
  if (!part) { if (quick.on) recomposite(true); q.drawImage(off, 0, 0); } annDrawExport(q); q.setTransform(1, 0, 0, 1, 0, 0);
  if (S.scaleBar && h.dx > 0) { const um = niceBar(h.dx, reg.w * 0.18), len = um / h.dx * k, bh = Math.max(3, Math.round(H / 170)); barRect(q, Math.round(W - len - W * 0.04), Math.round(H - H * 0.04 - bh), Math.round(len), bh, Math.max(1, Math.round(bh / 4))); }
  return o;
}
let pngWhole = false;
function exportName() { const base = S.openNode.name.replace(/\.[^.]+$/, ''); return `${base}${PC.crop && !pngWhole ? '_crop' : ''}_${S.proj ? pcTag() : 'z' + (S.z + 1)}${S.h.nt > 1 ? '_t' + (S.t + 1) : ''}${annVisibleCount() ? '_scored' : ''}${pngK(pngWhole) > 1 ? '_' + pngK(pngWhole) + 'x' : ''}.png`; }
const pngWord = crop => annVisibleCount() ? crop ? 'Save picture of the crop box, with scoring marks (PNG)…' : 'Save picture with scoring marks (PNG)…' : crop ? 'Save picture of the crop box (PNG)…' : 'Save picture (PNG)…';
function pngDialog(whole) { // choose the size, then save or copy
  if (!S.h) return; if (V3.on) { v3Save(''); return; } pngWhole = whole === true; $('#pngDlg h3').textContent = annVisibleCount() ? 'Save picture with scoring marks (PNG)' : 'Save picture (PNG)';
  const upd = () => { const g = pngRegion(pngWhole), k = pngK(pngWhole); $('#pngReg').textContent = (g.r ? 'Crop box' : 'Whole image') + `, ${g.w} × ${g.h} image pixels`; $('#pngDim').textContent = `picture: ${g.w * k} × ${g.h * k} pixels` + (k < PNGO.k ? ' (largest possible here)' : ''); $('#pngSm').disabled = PNGO.k === 1; };
  $('#pngK').value = String(PNGO.k); $('#pngSm').value = PNGO.smooth ? '1' : '0'; upd();
  $('#pngK').onchange = e => { PNGO.k = +e.target.value || 1; store.set('pngScale', PNGO.k); upd(); };
  $('#pngSm').onchange = e => { PNGO.smooth = e.target.value === '1'; store.set('pngSmooth', PNGO.smooth); };
  const close = () => { $('#pngDlg').style.display = 'none'; };
  $('#pngCancel').onclick = close; $('#pngOk').onclick = () => { close(); savePng(pngWhole); }; $('#pngCopy').onclick = () => { close(); copyPic(pngWhole); };
  $('#pngDlg').style.display = 'flex'; $('#pngOk').focus();
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#pngDlg').style.display !== 'none') { $('#pngDlg').style.display = 'none'; e.stopPropagation(); } }, true);
function savePng(whole) { if (!S.h) return; pngWhole = whole === true; const text = NATIVE ? pvPicture(pngWhole) : ''; viewBlob(pngWhole).then(b => { if (NATIVE) return nativeSavePng(b, text); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = exportName(); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }).catch(e => toast(e.message, 9000)); }
$('#bSave').onclick = e => { // one button for every way of saving
  if (!S.h) return; if (V3.on) { const r = e.currentTarget.getBoundingClientRect(); ctxMenuOpen(v3Items(), r.left, r.bottom + 2); e.stopPropagation(); return; } const items = [], nat = NATIVE && S.openNode && S.openNode.src.path && !PC.busy;
  if (nat) items.push(['Save composite Z stack (TIFF)…', () => pcExport({ what: 'stack', bits: '16', merge: true, sep: 'none', colors: S.ch.map(c => c.color) })], ['Save as TIFF (more options)…', () => pcExportDialog()], ['Save movie…', () => mvDialog()]);
  items.push([pngWord(PC.crop), () => pngDialog()]);
  if (PC.crop) items.push(['Save picture of the whole image (PNG)…', () => pngDialog(true)]);
  const r = e.currentTarget.getBoundingClientRect(); ctxMenuOpen(items, r.left, r.bottom + 2); e.stopPropagation();
};
$('#bCopy').onclick = () => copyPic(false);
function copyPic(whole) {
  if (!S.h) return;
  const text = NATIVE ? pvPicture(whole === true) : ''; viewBlob(whole === true).then(async b => { try { if (NATIVE) await pvCopied(new Uint8Array(await b.arrayBuffer()), text); await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); toastOk('Image copied — paste into PowerPoint, Word, etc.'); } catch (e) { toast('Copy failed: ' + e.message); } }).catch(e => toast(e.message, 9000));
}
function toastOk(m,ms=2500) {toast(m,ms);const t=$('#toast');t.style.background='#1d3b24';t.style.borderColor='#4a8';}

/* ================= native (desktop app) file access ================= */
const NATIVE = !!window.dvn;
const MAC = NATIVE ? dvn.platform === 'darwin' : /Mac/i.test(navigator.platform || '');
if (MAC) (function () { // say things the Mac way: Command instead of Ctrl, Finder, Trash
  document.documentElement.classList.add('mac');
  const fix = t => t.replace(/Ctrl\+/g, '\u2318').replace(/File Explorer/g, 'Finder').replace(/Recycle Bin/g, 'Trash').replace(/\bAlt\+F\b/g, 'click File').replace(/Right-drag/g, 'Option-drag or right-drag').replace(/right-drag always pans/g, 'Option-drag (or right-drag) always pans');
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
  for (const n of nodes) { if (n.parentNode && /^(SCRIPT|STYLE)$/.test(n.parentNode.tagName)) continue; const t = fix(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
  document.querySelectorAll('[title]').forEach(el => { const t = fix(el.title); if (t !== el.title) el.title = t; });
  const ex = document.querySelector('#fileMenu [data-m=exit] span'); if (ex) ex.textContent = 'Quit ZN Viewer';
  document.querySelectorAll('#fileMenu kbd').forEach(k => { if (k.textContent === 'F5') k.textContent = '⌘R'; if (k.textContent === 'F1') k.textContent = '⌘/'; });
})();
const READ_MAX = 2 ** 28; // one request to the file system; a plane of a very large image is read in several
async function nativeRead(p, a, len, most = READ_MAX) {
  if (len <= most) return len ? dvn.read(p, a, len) : new ArrayBuffer(0);
  const out = new Uint8Array(len); let n = 0;
  while (n < len) { const b = new Uint8Array(await dvn.read(p, a + n, Math.min(most, len - n))); if (!b.length) break; out.set(b, n); n += b.length; }
  return n === len ? out.buffer : out.buffer.slice(0, n);
}
function makeNativeFile(p, st) {
  return {
    native: true, path: p, name: dvn.basename(p), size: st.size, lastModified: st.mtime,
    slice(a, b) {
      a = a || 0; b = Math.min(b == null ? st.size : b, st.size); const len = Math.max(0, b - a);
      return { arrayBuffer: () => nativeRead(p, a, len), text: async () => new TextDecoder().decode(len ? await dvn.read(p, a, len) : new ArrayBuffer(0)) };
    },
  };
}
async function nativeFile(p) { const st = await dvn.stat(p); if (!st) throw new Error('file not found'); return makeNativeFile(p, st); }
async function nativeSetRoot(dir) { await setRoot(new Node(dvn.basename(dir) || dir, 'dir', null, { path: dir })); await dvn.rememberRoot(dir).catch(()=>{}); }
async function nativeOpenPath(p) {
  if (!p) return;
  const st = await dvn.stat(p); if (!st) { toast('Not found: ' + p); return; }
  try {
    if (st.dir) { await nativeSetRoot(p); return; }
    const dir = dvn.dirname(p), name = dvn.basename(p);
    if (!S.root || S.root.src.path !== dir) await nativeSetRoot(dir);
    let n = (S.root.children || []).find(k => k.kind === 'file' && k.name === name); if (n && n.inSet) n = n.inSet; // any file of a set opens the set
    if (!isImage(name) && !recIs(name)) { toast(cannotOpen(name), 12000); return; }
    if (!n) { openNode(new Node(name, 'file', null, { path: p })); return; }
    if (recIs(name)) { const ri = S.rows.indexOf(n); if (ri >= 0) selectRow(ri); recOpen([await nativeFile(p)]); return; }
    const ri = S.rows.indexOf(n); if (ri >= 0) selectRow(ri);
    openNode(n);
  } catch (e) { toast('Could not open ' + p + ': ' + e.message); }
}
function nativeStartDir() { return (S.root && S.root.src.path) || store.get('lastDir', undefined); }
async function nativePickFile() { const p = await dvn.openDialog({ title: 'Open image', defaultPath: nativeStartDir() }); if (p) nativeOpenPath(p); }
async function nativePickFolder() { const p = await dvn.openDialog({ title: 'Open folder', folder: true, defaultPath: nativeStartDir() }); if (p) nativeOpenPath(p); }
async function nativeUp() {
  if (!S.root || !S.root.src.path) return;
  const p = S.root.src.path, up = dvn.dirname(p); if (!up || up === p) return;
  try {
    const old = S.root;
    if(!await dvn.stat(up)){const selected=await dvn.openDialog({folder:true,defaultPath:up,title:'Open parent folder'}); if(selected!==up){if(selected)await nativeSetRoot(selected);return;}}
    await nativeSetRoot(up);
    // keep the folder we came from open, so nothing is lost from view
    const k = (S.root.children || []).find(c => c.kind === 'dir' && c.src.path === p);
    if (k) { k.children = old.children; for (const c of k.children || []) { c.parent = k; (function fix(n) { n.depth = n.parent.depth + 1; for (const x of n.children || []) fix(x); })(c); } k.others = old.others; k.open = true; renderTree(); const ri = S.rows.indexOf(k); if (ri >= 0) selectRow(ri); }
  } catch (e) { toast('Could not read folder: ' + e.message); }
}
async function nativeRefresh() {
  if (!S.root || !S.root.src.path) return;
  const cur = S.openNode;
  try {
    await nativeSetRoot(S.root.src.path);
    if (cur && cur.src.path) { const n = (S.root.children || []).find(k => k.src.path === cur.src.path); if (n) { S.openNode = n; A.node = n; renderTree(); const ri = S.rows.indexOf(n); if (ri >= 0) selectRow(ri); updateNavUI(); } }
  } catch (e) { toast('Could not read folder: ' + e.message); }
}
async function nativeSavePng(blob, text = pvPicture()) {
  const data = { view: pvView() };
  const dir = S.openNode && S.openNode.src.path ? dvn.dirname(S.openNode.src.path) : '';
  let p = await dvn.saveDialog({ title: 'Save picture', defaultPath: dir ? dvn.join(dir, exportName()) : exportName(), filters: [{ name: 'PNG image', extensions: ['png'] }] });
  if (!p) return; if (!/\.png$/i.test(p)) p += '.png';
  try { await pvRecord(p, text, { data }); await dvn.writeBytes(p, new Uint8Array(await blob.arrayBuffer())); toastOk('Saved ' + dvn.basename(p)); } catch (e) { toast('Could not save: ' + e.message); }
}


window.addEventListener('zn-save-error',e=>stickyError('Record not saved. '+e.detail));
