/* ================= image sequence ================= */
// Some programs save a movie as single numbered images: frame_0001.tif, frame_0002.tif … Whether numbered files belong together cannot be seen
// from their names, so nothing is joined by itself: the user says so once, and it is remembered for these files. They then behave like one movie.
const SEQ_EXT = /\.(tiff?|png|jpe?g|bmp)$/i, SEQ_ASK = 10; // the question is asked from this many files on; the File menu takes two
function seqFind(name, names) { // the files that differ from this one in one number only -> { pre, post, list }, in the order of that number
  if (!SEQ_EXT.test(name)) return null; let best = null; const stem = name.replace(/\.[^.]+$/, '');
  for (const g of stem.matchAll(/\d+/g)) {
    const pre = name.slice(0, g.index), post = name.slice(g.index + g[0].length), list = names.filter(n => n.length > pre.length + post.length && n.startsWith(pre) && n.endsWith(post) && /^\d+$/.test(n.slice(pre.length, n.length - post.length)));
    if (!best || list.length >= best.list.length) best = { pre, post, list };
  }
  if (!best || best.list.length < 2) return null; const num = n => +n.slice(best.pre.length, n.length - best.post.length); best.list.sort((a, b) => num(a) - num(b) || natCmp(a, b));
  best.gaps = num(best.list[best.list.length - 1]) - num(best.list[0]) + 1 - best.list.length; return best;
}
const seqKeys = () => { const l = store.get('seqs', []); return Array.isArray(l) ? l.filter(k => Array.isArray(k) && k.length === 3) : []; }; // [folder, before the number, after it]
const seqIs = (k, dir, name) => k[0] === dir && name.length > k[1].length + k[2].length && name.startsWith(k[1]) && name.endsWith(k[2]) && /^\d+$/.test(name.slice(k[1].length, name.length - k[2].length));
const seqKey = path => { const dir = dvn.dirname(path), name = dvn.basename(path); return seqKeys().find(k => seqIs(k, dir, name)) || null; };
async function seqOpen(h) { // a single image that begins a joined sequence -> the whole movie; anything else is returned as it is
  if (!NATIVE || !h.file.native || h.nz * h.nt !== 1 || (h.np || 1) > 1) return h; const key = seqKey(h.file.path); if (!key) return h;
  const dir = await tiffFolder(h.file), q = seqFind(h.file.name, dir.names().filter(n => seqIs(key, key[0], n))); if (!q || q.list[0] !== h.file.name) return h;
  const one = async n => {
    const f = dir.open(n), g = await (fileType(n) === 'raster' ? openRaster(f) : openTIFF(f));
    if (g.nx !== h.nx || g.ny !== h.ny || g.nw !== h.nw || g.px !== h.px || g.nz * g.nt !== 1) throw Error(n + ' does not have the size, channels or pixel type of the first image of the sequence.'); return g;
  };
  await one(q.list[q.list.length - 1]); // the last file, so that a wrong mixture is noticed at once
  const n = q.list.length, s = { ...h, nt: n, dataOffset: undefined, fint: h.fint || 0, fmt: h.fmt + ' sequence', set: n, seq: q, extFloat: () => NaN, sec: (w, z, t) => t * h.nw + w, setFiles: q.list.slice(1).map(x => dvn.join(key[0], x)) };
  s.read = async idxs => { // several files at a time
    const by = new Map(), out = new Array(idxs.length); idxs.forEach((v, j) => { const t = Math.floor(v / h.nw); by.has(t) ? by.get(t).push(j) : by.set(t, [j]); });
    const todo = [...by], next = async () => { for (let e; (e = todo.shift());) { const [t, js] = e, g = t ? await one(q.list[t]) : h, a = await readSections(g, js.map(j => g.sec(idxs[j] % h.nw, 0, 0))); js.forEach((j, i) => { out[j] = a[i]; }); } };
    await Promise.all(Array.from({ length: Math.min(8, todo.length) }, next)); return out;
  };
  return s;
}
function seqOffer() { // the numbered files beside the open single image, or null
  const h = S.h, n = S.openNode; if (!NATIVE || !h || !n?.src.path || h.nz * h.nt !== 1 || (h.np || 1) > 1 || !SEQ_EXT.test(n.name)) return null;
  if (h.seqOffer === undefined) h.seqOffer = seqFind(n.name, (n.parent?.children || []).filter(k => k.kind === 'file').map(k => k.name)); return h.seqOffer;
}
function seqGroup(kids) { // a joined sequence is one row of the file list, shown by its first file
  if (!NATIVE) return; const f = kids.filter(k => k.kind === 'file' && k.src.path); if (!f.length) return; const dir = dvn.dirname(f[0].src.path);
  for (const k of kids.filter(k => k.set?.seq || k.inSet?.set?.seq)) k.set = k.inSet = null;
  for (const key of seqKeys().filter(k => k[0] === dir)) { const a = f.filter(k => seqIs(key, dir, k.name)), q = a.length > 1 && seqFind(a[0].name, a.map(k => k.name)); if (!q) continue; const at = new Map(a.map(k => [k.name, k])), one = at.get(q.list[0]); one.set = { name: `${q.list[0]} … ${q.list[q.list.length - 1].slice(q.pre.length)}`, n: q.list.length, seq: true }; for (const n of q.list.slice(1)) at.get(n).inSet = one; }
}
async function seqSet(on, node, q) { // joins the files, or takes the joined movie apart
  if (PC.busy || RI.busy || SD.busy || PC.saving) { toast('Wait until the current work has finished.'); return; }
  const dir = dvn.dirname(node.src.path), list = seqKeys().filter(k => !(k[0] === dir && k[1] === q.pre && k[2] === q.post)); if (on) list.push([dir, q.pre, q.post]); store.set('seqs', list.slice(-300));
  const kids = node.parent?.children; if (kids) seqGroup(kids); const first = kids?.find(k => k.name === q.list[0]) || new Node(q.list[0], 'file', null, { path: dvn.join(dir, q.list[0]) });
  await openNode(first); if (on && !(S.openNode === first && S.h?.seq)) { store.set('seqs', seqKeys().filter(k => !(k[0] === dir && k[1] === q.pre && k[2] === q.post))); if (kids) seqGroup(kids); renderTree(); return; } // it could not be joined; openNode has said why
  renderTree(); const i = S.rows.indexOf(first); if (i >= 0) selectRow(i);
  if (on && S.h?.seq) toast(`${q.list.length} files opened as one movie.` + (q.gaps ? ` ${q.gaps} number${q.gaps > 1 ? 's are' : ' is'} missing in between; the images before and after follow each other directly.` : ''), q.gaps ? 12000 : 4000);
}
async function seqPick() { // File menu
  const p = await dvn.openDialog({ title: 'Choose any image of the sequence', defaultPath: nativeStartDir() }); if (!p) return; const dir = dvn.dirname(p), name = dvn.basename(p);
  if (S.root?.src.path !== dir) await nativeSetRoot(dir); const kids = S.root.children || [], q = seqFind(name, kids.filter(k => k.kind === 'file').map(k => k.name));
  if (!q) { toast(SEQ_EXT.test(name) ? 'No other image in this folder has the same name with another number.' : 'An image sequence is made of TIFF, PNG, JPEG or BMP files.', 9000); return; }
  await seqSet(true, kids.find(k => k.name === name), q);
}
