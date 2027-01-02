/* ================= file tree ================= */
class Node {
  constructor(name, kind, parent, src) { this.type = kind === 'file' ? fileType(name) : 'dir'; this.name = name; this.kind = kind; this.parent = parent; this.src = src; this.children = null; this.open = false; this.size = null; this.others = new Map(); this.depth = parent ? parent.depth + 1 : -1; }
  get path() { const p = []; let n = this; while (n && n.parent) { p.unshift(n.name); n = n.parent; } return p.join('\\'); }
  async getFile() { if (this.src.path) return nativeFile(this.src.path); return this.src.file || await this.src.handle.getFile(); }
}
const SORT = { key: 'name', dir: 1 }; // how files are ordered inside each folder; folders always come first, by name
function kidCmp(a, b) {
  const stem = n => n.replace(/\.[^.]+$/, ''), byName = natCmp(stem(a.name), stem(b.name));
  if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1;
  if (a.kind === 'dir' || SORT.key === 'name') return a.kind === 'dir' ? byName : SORT.dir * byName;
  const va = SORT.key === 'date' ? a.mtime : a.size, vb = SORT.key === 'date' ? b.mtime : b.size;
  if (va == null || vb == null) return va == null && vb == null ? byName : va == null ? 1 : -1;
  return SORT.dir * (va - vb) || byName;
}
function sortTree() { (function walk(n) { if (!n || !n.children) return; n.children.sort(kidCmp); n.children.forEach(walk); })(S.root); }
function sortHeadUI() {
  const hd = $('#colhead'); if (!hd) return; hd.style.display = S.root ? 'flex' : 'none';
  const tr = $('#tree'); hd.style.paddingRight = (8 + tr.offsetWidth - tr.clientWidth) + 'px';
  hd.querySelectorAll('span').forEach(sp => { const on = sp.dataset.k === SORT.key; sp.classList.toggle('on', on); sp.textContent = { name: 'Name', date: 'Date', size: 'Size' }[sp.dataset.k] + (on ? (SORT.dir > 0 ? ' \u25B4' : ' \u25BE') : ''); });
}
function fmtDate(ms) { if (!ms) return ''; const d = new Date(ms); return (d.getMonth() + 1) + '/' + d.getDate() + '/' + String(d.getFullYear()).slice(2); }
function groupSets(kids) { // microscopes that write one file per image (Bruker / Prairie View): the set is one row, shown by its first file
  const sets = new Map(); for (const k of kids) { const m = k.kind === 'file' && /^(.*_Cycle\d+)_Ch\d+_\d+\.ome\.tiff?$/i.exec(k.name); if (!m) continue; const a = sets.get(m[1]); a ? a.push(k) : sets.set(m[1], [k]); }
  for (const [name, a] of sets) if (a.length > 1) { a.sort((x, y) => natCmp(x.name, y.name)); a[0].set = { name, n: a.length }; for (const k of a.slice(1)) k.inSet = a[0]; }
  seqGroup(kids);
}
async function listChildren(node) {
  if (node.children) return node.children;
  const kids = [];
  if (node.src.path) {
    const ents = await dvn.readDir(node.src.path);
    const rec = new Set(ents.filter(e => /\.scoring\.json$/i.test(e.name)).map(e => e.name.toLowerCase()));
    for (const e of ents) {
      if (e.name.startsWith('.') || e.name.startsWith('$')) continue;
      const p = dvn.join(node.src.path, e.name);
      if (e.dir) kids.push(new Node(e.name, 'dir', node, { path: p }));
      else {
        const k = new Node(e.name, 'file', node, { path: p }); k.size = e.size; k.mtime = e.mtime; k.scored = rec.has(e.name.toLowerCase() + '.scoring.json'); kids.push(k);
        if (/(\.log|_log\.txt)$/i.test(e.name)) node.others.set(e.name.toLowerCase(), { path: p });
      }
    }
  } else if (node.src.handle) {
    for await (const [name, h] of node.src.handle.entries()) {
      if (name.startsWith('.') || name.startsWith('$')) continue;
      if (h.kind === 'directory') kids.push(new Node(name, 'dir', node, { handle: h }));
      else {
        kids.push(new Node(name, 'file', node, { handle: h }));
        if (/(\.log|_log\.txt)$/i.test(name)) node.others.set(name.toLowerCase(), { handle: h });
      }
    }
  } else {
    for (const k of node.src.kids.values()) kids.push(k);
  }
  kids.sort(kidCmp); groupSets(kids);
  node.children = kids;
  // fill in file sizes lazily
  const files = kids.filter(k => k.kind === 'file' && k.size == null && (isImage(k.name) || $('#showAll').checked));
  if (files.length) Promise.all(files.map(async k => { try { const f = await k.getFile(); k.size = f.size; k.mtime = f.lastModified; } catch (e) { } })).then(() => { if (SORT.key !== 'name') sortTree(); renderTree(); });
  return kids;
}
function buildFromFileList(fileList) {
  const root = new Node('', 'dir', null, { kids: new Map() });
  for (const f of fileList) {
    const parts = (f.webkitRelativePath || f.name).split('/');
    let n = root;
    if (!root.name) root.name = parts.length > 1 ? parts[0] : 'Files';
    for (let i = 1; i < parts.length - 1; i++) {
      let c = n.src.kids.get(parts[i]);
      if (!c) { c = new Node(parts[i], 'dir', n, { kids: new Map() }); n.src.kids.set(parts[i], c); }
      n = c;
    }
    const name = parts[parts.length - 1];
    const c = new Node(name, 'file', n, { file: f }); c.size = f.size; n.src.kids.set(name, c);
    if (/(\.log|_log\.txt)$/i.test(name)) n.others.set(name.toLowerCase(), { file: f });
  }
  return root;
}
async function setRoot(root) {
  S.root = root; root.open = true;
  $('#rootname').textContent = root.name; $('#rootname').title = root.src.path || root.name; if (root.src.path) store.set('lastDir', root.src.path);
  await listChildren(root);
  S.selRow = -1; renderTree();
  $('#tree').focus();
}
function visibleRows() {
  const rows = [], f = $('#filter').value.trim().toLowerCase(), hideD = $('#hideD3D').checked, hideR = $('#hideRaw').checked, all = $('#showAll').checked;
  (function walk(node) {
    for (const k of node.children || []) {
      if (k.kind === 'file') {
        if (!all && (!isImage(k.name) && !recIs(k.name) || k.inSet && k !== S.openNode)) continue;
        const d3d = /_d3d\.dv$/i.test(k.name);
        if ((hideD && d3d) || (hideR && k.type === 'dv' && !d3d)) continue;
        if (f && !k.name.toLowerCase().includes(f)) continue;
      }
      rows.push(k);
      if (k.kind === 'dir' && k.open) walk(k);
    }
  })(S.root);
  return rows;
}
const ICON_DIR = '<svg class="ic" viewBox="0 0 16 16"><path d="M1.5 4h5l1.5 1.5h6.5v8h-13z" fill="#c9a24a"/></svg>';
const ICON_DIR_O = '<svg class="ic" viewBox="0 0 16 16"><path d="M1.5 4h5l1.5 1.5h6.5v2H4l-2.5 6z" fill="#c9a24a"/><path d="M4 7.5h11l-2.5 6h-11z" fill="#e0bb63"/></svg>';
const ICON_TIF = '<svg class="ic" viewBox="0 0 16 16"><rect x="2" y="2" width="12" height="12" rx="1.5" fill="#2d2440" stroke="#b58cff"/><path d="M4 11l3-4 2 2.5L11 7l1.5 4z" fill="#d7c2ff"/></svg>';
const ICON_IMG = '<svg class="ic" viewBox="0 0 16 16"><rect x="2" y="2" width="12" height="12" rx="1.5" fill="#33291c" stroke="#d9a25b"/><circle cx="6" cy="6" r="1.6" fill="#f1c27d"/><path d="M3.5 12l3.5-4 2 2.3 1.5-1.6 2 3.3z" fill="#f1c27d"/></svg>';
const ICON_VID = '<svg class="ic" viewBox="0 0 16 16"><rect x="1.5" y="3" width="13" height="10" rx="1.5" fill="#1b3030" stroke="#4fb3a5"/><path d="M6.5 5.5v5l4-2.5z" fill="#8fe0d2"/></svg>';
const ICON_FILE = '<svg class="ic" viewBox="0 0 16 16"><path d="M4 1.5h5.5L13 5v9.5H4z" fill="none" stroke="#7d8590"/><path d="M9.5 1.5V5H13" fill="none" stroke="#7d8590"/></svg>';
const ICON_REC = '<svg class="ic" viewBox="0 0 16 16"><path d="M1.5 9h3l1.5-6 2.5 11 1.8-7 1 2h3.2" fill="none" stroke="#2f9e86" stroke-width="1.3" stroke-linejoin="round"/></svg>';
const ICON_DV = '<svg class="ic" viewBox="0 0 16 16"><rect x="2" y="2" width="12" height="12" rx="1.5" fill="#1d2c44" stroke="#4ea1ff"/><circle cx="6" cy="7" r="2" fill="#4a7dff"/><circle cx="10" cy="9" r="2" fill="#3ccf5a"/></svg>';
const rowName = s => { const e = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), n = s.length > 16 ? 9 : 0; return n ? `<span class="nm"><i>${e(s.slice(0, -n))}</i><i>${e(s.slice(-n))}</i></span>` : `<span class="nm">${e(s)}</span>`; }; // a long name is shortened in the middle: recordings of one day differ at the end
function renderTree() {
  if (!S.root) return;
  { let dv = $('#hideD3D').checked || $('#hideRaw').checked; if (!dv) (function walk(n) { for (const k of n.children || []) if (k.type === 'dv') { dv = true; return; } else if (k.children) walk(k); })(S.root); for (const e of document.querySelectorAll('.dvonly')) e.hidden = !dv; }
  const tree = $('#tree');
  const keep = S.rows[S.selRow];
  S.rows = visibleRows();
  S.selRow = keep ? S.rows.indexOf(keep) : -1;
  if (!S.rows.length) { tree.innerHTML = '<div id="treeempty">No image files or folders here. Tick “Show other file types too” to see everything.</div>'; return; }
  const html = S.rows.map((n, i) => {
    const pad = 8 + n.depth * 14;
    const cls = ['row']; if (i === S.selRow) cls.push('sel'); if (n === S.openNode) cls.push('open-file'); if (/_d3d\.dv$/i.test(n.name)) cls.push('d3d'); if (n.kind === 'file' && !isImage(n.name) && !recIs(n.name)) cls.push('other');
    const car = n.kind === 'dir' ? (n.open ? '▾' : '▸') : '';
    const ic = n.kind === 'dir' ? (n.open ? ICON_DIR_O : ICON_DIR) : n.type === 'dv' ? ICON_DV : n.type === 'tiff' ? ICON_TIF : n.type === 'raster' ? ICON_IMG : n.type === 'video' ? ICON_VID : recIs(n.name) ? ICON_REC : ICON_FILE;
    const nm = n.name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
    return `<div class="${cls.join(' ')}" data-i="${i}" style="padding-left:${pad}px" title="${nm}${n.set ? '&#10;' + n.set.n + ' files, one per image' : ''}${n.kind === 'file' && n.mtime ? '&#10;Modified ' + new Date(n.mtime).toLocaleString() : ''}"><span class="car">${car}</span>${ic}${rowName(n.set && !$('#showAll').checked ? n.set.name : n.name)}${n.scored ? '<span class="scb" title="This image has a scoring record">&#9998;</span>' : ''}<span class="dt">${n.kind === 'file' ? fmtDate(n.mtime) : ''}</span><span class="sz">${n.set && !$('#showAll').checked ? n.set.n + ' files' : n.kind === 'file' ? fmtSize(n.size) : ''}</span></div>`;
  }).join('');
  tree.innerHTML = html; znPosRows();
  scrollSelIntoView(); sortHeadUI();
}
(function () { // sort by clicking a column heading, as in File Explorer; the Date column shows only when the panel is wide enough
  try { const k = store.get('sortKey', 'name'), d = store.get('sortDir', 1); if (['name', 'date', 'size'].includes(k)) SORT.key = k; SORT.dir = d < 0 ? -1 : 1; } catch (e) { }
  $('#colhead').addEventListener('click', e => {
    const sp = e.target.closest('span'); if (!sp) return; const k = sp.dataset.k;
    if (SORT.key === k) SORT.dir = -SORT.dir; else { SORT.key = k; SORT.dir = k === 'name' ? 1 : -1; } // newest / largest first
    store.set('sortKey', SORT.key); store.set('sortDir', SORT.dir); sortTree(); renderTree(); if (typeof updateNavUI === 'function' && S.h) updateNavUI();
  });
  const left = $('#left'); new ResizeObserver(() => { left.classList.toggle('wide', left.clientWidth >= 330); sortHeadUI(); }).observe(left);
})();
function scrollSelIntoView() { const el = $('#tree').querySelector('.row.sel'); if (el) el.scrollIntoView({ block: 'nearest' }); }
function selectRow(i) {
  const tree = $('#tree');
  tree.querySelectorAll('.row.sel').forEach(e => e.classList.remove('sel'));
  S.selRow = i; const el = tree.querySelector(`.row[data-i="${i}"]`); if (el) { el.classList.add('sel'); el.scrollIntoView({ block: 'nearest' }); }
}
async function toggleDir(n, open) {
  n.open = open == null ? !n.open : open;
  if (n.open) { try { await listChildren(n); } catch (e) { toast('Could not read folder: ' + e.message); n.open = false; } }
  renderTree();
}
$('#tree').addEventListener('click', e => {
  { const q = e.target.closest('.posRow'); if (q) { znSetPos(+q.dataset.p); return; } }
  const r = e.target.closest('.row'); if (!r) return;
  const i = +r.dataset.i; selectRow(i);
  const n = S.rows[i];
  if ((e.ctrlKey || e.metaKey || e.shiftKey) && n.kind === 'file' && recIs(n.name)) { activateFile(n, true); return; }
  if ((e.ctrlKey || e.metaKey) && NATIVE && dvn.newWindow && n.kind === 'file' && isImage(n.name) && n.src.path) { dvn.newWindow(n.src.path, true); return; }
  if (n.kind === 'dir') toggleDir(n); else activateFile(n);
});
$('#tree').addEventListener('contextmenu', e => {
  const r = e.target.closest('.row'); if (!r || !NATIVE) return; e.preventDefault();
  const n = S.rows[+r.dataset.i]; if (!n || !n.src.path) return;
  const items = [];
  if (n.kind === 'file' && isImage(n.name)) { items.push(['Open', () => { selectRow(S.rows.indexOf(n)); activateFile(n); }]); if (dvn.newWindow) items.push(['Open in a new window (side by side)', () => dvn.newWindow(n.src.path, true)]); }
  if (n.kind === 'dir' && dvn.newWindow) items.push(['Open this folder in a new window', () => dvn.newWindow(n.src.path, true)]);
  items.push([MAC ? 'Show in Finder' : 'Show in File Explorer', () => dvn.showItem(n.src.path)]);
  if (n.kind === 'file' && dvn.trash) items.push([MAC ? 'Delete (move to Trash)\u2026' : 'Delete (move to Recycle Bin)\u2026', () => treeDelete(n)]);
  ctxMenuOpen(items, e.clientX, e.clientY);
});
async function treeDelete(n) { // asks first (the question is put by the main program), then moves the file to the Recycle Bin; never deletes outright
  if (!NATIVE || !dvn.trash || !n || n.kind !== 'file' || !n.src.path) return;
  if (PC.busy) { toast('Wait until the current save or tracking has finished.'); return; }
  if (n.set) { toast(`This row stands for ${n.set.n} files. Delete them in File Explorer.`, 8000); return; }
  const wasOpen = n === S.openNode; let next = null;
  if (wasOpen) { stopPlay(); const sib = siblingFiles(), i = sib.indexOf(n); next = sib[i + 1] || sib[i - 1] || null; }
  try { await dvn.release(n.src.path); } catch (e) { }
  let r; try { r = await dvn.trash(n.src.path); } catch (e) { r = { ok: false, error: e.message }; }
  if (!r || r.canceled) return;
  if (!r.ok) { toast('Could not delete ' + n.name + ': ' + (r.error || 'unknown error') + '. It may be open in another window or program.', 9000); return; }
  const par = n.parent; if (par && par.children) par.children = par.children.filter(k => k !== n);
  if (wasOpen) { if (next) { renderTree(); await openNode(next); const ri = S.rows.indexOf(next); if (ri >= 0) selectRow(ri); } else closeImage(); }
  renderTree(); if (S.h) updateNavUI();
  toastOk('Moved to the Recycle Bin: ' + n.name + (r.extra ? ' (and its scoring record)' : ''));
}
function closeImage() { // nothing left to show (the open image was deleted)
  v3Forget(); openToken++; stopPlay(); cacheClear(); S.h?.closeVideo?.(); S.h = null; S.openNode = null; S.ch = []; S.planes = null; imgData = null; riLoad(null);
  document.title = 'ZN Viewer'; $('#fname').textContent = ''; $('#welcome').style.display = ''; document.body.classList.add('noImg');
  try { buildChannelUI(); updateNavUI(); pcUI(); drawHist(); } catch (e) { console.warn(e); }
  renderTree(); draw();
}
let arrowOpenT = 0;
function activateFile(n, add) { // add: next to the recordings already shown
  if (recIs(n.name)) { n.getFile().then(f => recOpen([f], add)).catch(e => toast('Could not open ' + n.name + ': ' + e.message)); return; }
  if (isImage(n.name)) { if (n !== S.openNode && n !== S.openingNode) openNode(n); }
  else if (n.type === 'text') showText(n);
  else toast(cannotOpen(n.name), 12000);
}
function openSelectedSoon() { clearTimeout(arrowOpenT); arrowOpenT = setTimeout(() => { const n = S.rows[S.selRow]; if (n && n.kind === 'file') activateFile(n); }, 300); }
async function showText(n) {
  try {
    const f = await n.getFile(); const txt = await f.slice(0, 500000).text();
    $('#logSum').textContent = n.name; $('#log').textContent = txt; $('#logBox').style.display = ''; $('#logBox').open = true;
    $('#logBox').scrollIntoView({ block: 'nearest' });
  } catch (e) { toast('Could not read ' + n.name + ': ' + e.message); }
}
$('#tree').addEventListener('keydown', e => {
  if (!S.rows.length) return;
  const n = S.rows[S.selRow];
  if (e.key === 'ArrowDown') { selectRow(Math.min(S.rows.length - 1, S.selRow + 1)); openSelectedSoon(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { selectRow(Math.max(0, S.selRow - 1)); openSelectedSoon(); e.preventDefault(); }
  else if (e.key === 'Delete') { if (n && n.kind === 'file') treeDelete(n); e.preventDefault(); }
  else if (e.key === 'Home') { selectRow(0); e.preventDefault(); }
  else if (e.key === 'End') { selectRow(S.rows.length - 1); e.preventDefault(); }
  else if (e.key === 'ArrowRight' && n && n.kind === 'dir') { if (!n.open) toggleDir(n, true); e.preventDefault(); }
  else if (e.key === 'ArrowLeft' && n) { if (n.kind === 'dir' && n.open) toggleDir(n, false); else if (n.parent && n.parent !== S.root) { selectRow(S.rows.indexOf(n.parent)); } e.preventDefault(); }
  else if (e.key === 'Enter' && n) { if (n.kind === 'file') activateFile(n); else toggleDir(n); e.preventDefault(); }
  else return;
  e.stopPropagation();
});
['input', 'change'].forEach(ev => { $('#filter').addEventListener(ev, renderTree); });
$('#hideD3D').addEventListener('change', () => { if ($('#hideD3D').checked) $('#hideRaw').checked = false; renderTree(); });
$('#hideRaw').addEventListener('change', () => { if ($('#hideRaw').checked) $('#hideD3D').checked = false; renderTree(); });
$('#showAll').checked = store.get('showAll', false);
$('#showAll').addEventListener('change', () => { store.set('showAll', $('#showAll').checked); (function fill(n) { for (const k of n.children || []) { if (k.kind === 'dir') fill(k); else if (k.size == null) k.getFile().then(f => { k.size = f.size; renderTree(); }).catch(() => { }); } })(S.root || {}); renderTree(); });

/* ---------- folder handles: open / remember ---------- */
const idb = {
  db() { return new Promise((res, rej) => { const r = indexedDB.open('dvbrowser', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async get(k) { try { const db = await this.db(); return await new Promise(res => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); } catch (e) { return undefined; } },
  async set(k, v) { try { const db = await this.db(); db.transaction('kv', 'readwrite').objectStore('kv').put(v, k); } catch (e) { } },
};
async function openDirHandle(h) {
  await setRoot(new Node(h.name, 'dir', null, { handle: h }));
  idb.set('lastDir', h); showReopen(h);
}
async function pickFolder() {
  if (NATIVE) return nativePickFolder();
  if (window.showDirectoryPicker) {
    try { const h = await window.showDirectoryPicker({ id: 'dvbrowser', mode: 'read' }); await openDirHandle(h); }
    catch (e) { if (e.name !== 'AbortError') toast('Could not open folder: ' + e.message); }
  } else $('#dirInput').click();
}
$('#dirInput').addEventListener('change', async e => { if (e.target.files.length) await setRoot(buildFromFileList(e.target.files)); e.target.value = ''; });
$('#fileInput').addEventListener('change', async e => { const f = e.target.files[0]; if (f) openNode(new Node(f.name, 'file', null, { file: f })); e.target.value = ''; });
$('#bOpenDir').onclick = pickFolder; $('#wOpen').onclick = pickFolder;
$('#bOpenFile').onclick = () => hcOn() ? hcPick() : fgOn() ? fgPick() : recOn() ? recPick(false) : NATIVE ? nativePickFile() : $('#fileInput').click();
let lastHandle = null;
function showReopen(h) {
  lastHandle = h;
  for (const b of [$('#bReopen'), $('#wReopen')]) { b.textContent = 'Reopen “' + h.name + '”'; b.style.display = ''; }
  $('#bReopen').style.display = S.root ? 'none' : '';
}
async function reopen() {
  if (!lastHandle) return;
  try {
    let p = await lastHandle.queryPermission({ mode: 'read' });
    if (p !== 'granted') p = await lastHandle.requestPermission({ mode: 'read' });
    if (p === 'granted') await openDirHandle(lastHandle); else toast('Permission to read the folder was not granted.');
  } catch (e) { toast('Could not reopen folder: ' + e.message); }
}
$('#bReopen').onclick = reopen; $('#wReopen').onclick = reopen;
idb.get('lastDir').then(h => { if (h && h.kind === 'directory') showReopen(h); });

// drag & drop folder or file
window.addEventListener('dragover', e => { e.preventDefault(); });
window.addEventListener('drop', async e => {
  e.preventDefault();
  if (hcOn()) { hcDrop(e); return; }
  if (fgOn() && e.dataTransfer.files.length) { fgAdd([...e.dataTransfer.files].map(f => dvn.pathForFile(f)).filter(p => p && isImage(p)).map(path => ({ path }))); return; }
  { const all = [...e.dataTransfer.files], rec = all.filter(f => recIs(f.name) || all.length > 1 && REC_TYPES[recExt(f.name)]); if (rec.length) { recOpen(NATIVE ? await Promise.all(rec.map(f => nativeFile(dvn.pathForFile(f)))) : rec, recOn() && REC.files.length && e.shiftKey); return; } }
  if (NATIVE) { const f = e.dataTransfer.files[0]; if (f && HC_FILE.test(f.name) && !isImage(f.name)) { hcGo(); hcDrop(e); return; } if (f) nativeOpenPath(dvn.pathForFile(f) || f.path || ''); return; }
  const items = [...e.dataTransfer.items];
  for (const it of items) {
    if (it.kind !== 'file') continue;
    if (it.getAsFileSystemHandle) {
      const h = await it.getAsFileSystemHandle();
      if (h.kind === 'directory') { await openDirHandle(h); return; }
      if (isImage(h.name)) { openNode(new Node(h.name, 'file', null, { handle: h })); return; }
      toast(cannotOpen(h.name), 12000); return;
    } else { const f = it.getAsFile(); if (f && isImage(f.name)) { openNode(new Node(f.name, 'file', null, { file: f })); return; } if (f) { toast(cannotOpen(f.name), 12000); return; } }
  }
});

/* ================= opening a file ================= */
let openToken = 0;
/* One channel of one section has to fit into one block of memory. The browser engine allows 2 GB less 2 MB for a block (measured in Electron); the channels are
   all in memory together, and beyond about 70 % of the memory the computer would only swap. */
const PLANE_MAX = 2 ** 31 - 2 ** 21;
function tooLarge(h, mem = NATIVE && dvn.memory || Infinity) {
  const one = h.nx * h.ny * h.px.bytes, all = one * h.nw, size = `The image is too large to show (${h.nx} x ${h.ny} pixels, `, then = ' Export a smaller copy or a part of it from the microscope software and open that.';
  return one > PLANE_MAX ? size + `${fmtSize(one)} per channel). One channel can have up to ${fmtSize(PLANE_MAX)}.` + then
    : all > .7 * mem ? size + `${fmtSize(all)} for all channels). This computer has ${fmtSize(mem)} of memory.` + then : '';
}
async function openNode(node, pos) { // pos: the series to show, in formats where each has its own size
  if (PC.saving) { toast('A file is still being saved (' + PC.saving + '). Wait until it finishes before opening another image.', 6000); return; }
  v3Forget();
  const my = ++openToken;
  S.openingNode = node;
  showBusy(true);
  try {
    const file = await node.getFile();
    const h = await openImage(file); if (pos != null && h.ownDims && pos < h.np) h.setPos(pos);
    let big = tooLarge(h); if (big && pos == null && h.ownDims) { const first = h.pos; for (let p = 0; p < h.np && tooLarge(h); p++) h.setPos(p); if (tooLarge(h)) h.setPos(first); else { toast(big + ' Another image of this file is shown.', 15000); big = ''; } }
    if (big) throw Error(big); pxTyped(h, node.src.path);
    if(NATIVE&&node.src.path)await dvn.prepare(node.src.path+(h.pos>0?'.pos'+(h.pos+1):''));
    if (my !== openToken) return;
    v3Forget(); stopPlay(); // 3D may have been opened again while this file was being read
    const prev = S.h, prevCh = S.ch;
    cacheClear(); prev?.closeVideo?.();
    S.h = h; S.openNode = node;
    S.z = Math.min(prev && prev.nz === h.nz ? S.z : Math.floor(h.nz / 2), h.nz - 1); S.t = 0;
    if (h.nz === 1) S.proj = false;
    const lock = $('#lockDisp').checked;
    S.ch = h.waves.map((w, i) => {
      let [lo, hi] = h.mm[i] || [0, 0];
      const isF = h.px.name === 'float32';
      if (!(isFinite(lo) && isFinite(hi) && hi > lo)) { lo = NaN; hi = NaN; }
      const label = (h.labels && h.labels[i]) || waveLabel(w);
      const key = w ? 'w' + w : 'L' + label;
      const saved = store.get('colors', {})[key];
      const color = isColor(saved) ? saved : (h.colors && h.colors[i]) || defaultColor(w, i, key);
      const c = { w, i, label, name: (h.names && h.names[i]) || '', key, color, on: true, dmin: lo, dmax: hi, min: lo, max: hi, needAuto: true, isF, gamma: 1 };
      fileRange(c, h);
      const old = prevCh.find(p => p.key === key);
      if (old) { c.on = old.on; if (lock) { c.min = old.min; c.max = old.max; c.gamma = old.gamma; c.needAuto = false; c.fromFile = false; } }
      return c;
    });
    if (S.selCh >= S.ch.length) S.selCh = 0;
    imgData = null;
    const sameDims = prev && prev.nx === h.nx && prev.ny === h.ny;
    annLoad(node); pcReset(h); bcReset();
    buildChannelUI(); pnReset(); updateNavUI(); fillInfo(); loadLog(node); znPosUI(); riLoad(node); wsOpen(node, h);
    $('#welcome').style.display = 'none'; document.body.classList.remove('noImg');
    document.title = node.name + ' — ZN Viewer ' + ZN_VERSION;
    $('#fname').innerHTML = '<b></b>'; $('#fname b').textContent = node.name; $('#fname').title = node.path || node.name; znProcShow();
    if (!sameDims) needFit = true;
    renderTree();
    if (h.gaps) toast(h.gaps + ' of ' + h.gapsOf + ' images are not in this file, for example because the recording was stopped. They are shown black and count as 0: leave their time points and sections out of measurements and projections.', 15000);
    else if (h.truncated) toast('Note: this file is shorter than its header says (incomplete acquisition?). Missing sections cannot be shown.');
    await refresh(); if (my === openToken) wsShow3D();
  } catch (e) {
    console.error(e); toast('Could not open ' + node.name + ': ' + e.message, 12000);
  } finally { if (my === openToken) { showBusy(false); S.openingNode = null; } }
}
function siblingFiles() { const n = S.openNode; if (!n || !n.parent || !n.parent.children) return []; const rows = visibleRows(); return rows.filter(r => r.kind === 'file' && isImage(r.name) && r.parent === n.parent); }
function stepFile(d) {
  const sib = siblingFiles(); const i = sib.indexOf(S.openNode);
  if (i < 0) return; const n = sib[i + d]; if (!n) return;
  openNode(n); const ri = S.rows.indexOf(n); if (ri >= 0) selectRow(ri);
}
$('#bPrev').onclick = () => stepFile(-1); $('#bNext').onclick = () => stepFile(1);
$('#posSel').onchange = e => { znSetPos(+e.target.value); e.target.blur(); };

async function loadLog(node) {
  const box = $('#logBox'); box.style.display = 'none'; box.open = false; $('#log').textContent = ''; $('#logSum').textContent = 'Acquisition log';
  if (S.h && S.h.kind !== 'dv' && S.h.info) { $('#logSum').textContent = 'Metadata'; $('#log').textContent = S.h.info; box.style.display = ''; return; }
  if (!node.parent || (S.h && S.h.kind !== 'dv')) return;
  const base = node.name.toLowerCase();
  const cands = [base + '.log', base.replace(/\.dv$/, '_log.txt'), base.replace(/\.dv$/, '.log')];
  for (const c of cands) {
    const src = node.parent.others.get(c);
    if (!src) continue;
    try {
      const f = src.path ? await nativeFile(src.path) : src.file || await src.handle.getFile();
      const txt = await f.slice(0, 300000).text();
      if (node !== S.openNode) return;
      $('#log').textContent = txt; box.style.display = '';
      const obj = txt.match(/Objective:\s*(.+)/); if (obj) addInfoRow('Objective', obj[1].trim());
      const cam = txt.match(/Camera:\s*\n\s*Type:\s*(.+)/); if (cam) addInfoRow('Camera', cam[1].trim());
      const created = txt.match(/Created\s+(.+)/); if (created) addInfoRow('Acquired', created[1].trim());
      return;
    } catch (e) { }
  }
}

