/* ================= the Hash check tab: drop raw files and exports, see their hashes and where they come from ================= */
// Any mix of raw files, results and records. Each gets a card: the mosaic of its hash, whether it is unchanged, what it was made from or
// what was made from it, and the settings. Reading and comparing is done in the main process (proof.js); files are only read.
// HC.cards: { key, path, dir, name, size, state: wait | read | look | done | error | stopped, v: what proof.js found }
// v.rec is shared by all files of one record: { id, items, res: the result of each item }, so that a raw file is compared once.
// More than HC_FEW files are shown as a wall of patterns: files with a problem first and open, the others as tiles that open with a click.
var HC = { cards: [], recs: new Map(), dirs: new Set(), busy: false, halt: false, id: 0, open: new Set(), note: {}, els: new Map(), big: new Map(), show: {}, cut: false, looked: false };
const HC_FEW = 6, HC_FULL = 10, HC_PAGE = 240; // cards before the wall starts, problems that are opened, tiles of a group before "Show more"
const HC_SAY = { same: 'Unchanged', content: 'Same content', changed: 'Changed', missing: 'Not found', unknown: 'No hash', stopped: 'Not checked', error: 'Could not be read' }, HC_USED = { ...HC_SAY, same: 'Same as used', changed: 'Edited since' };
const HC_HOW = { record: '', beside: 'Found beside the file.', content: 'Found by the content of the file.', inside: 'Found inside the file.' };
const HC_ROLE = { lost: 'listed in a record', result: 'exported file', raw: 'raw file', input: 'settings file', record: 'record', none: '' };
const HC_FILE = /\.(csv|xlsx|svg|pptx|pdf|mp4|zip)$|_record(_\d+)?\.txt$|_fingerprint\.json$/i; // dropped on the window in any tab, these are looked up
function hcOn() { return NATIVE && !!HC && WS.now === 'hash'; }
function hcGo(paths) { // from Export, the File menu, Find, or a file dropped on the window
  if (!NATIVE) return; if (!hcOn()) wsPick('hash'); if ($('#main').classList.contains('noR')) $('#bRightPanel').click(); if (paths?.length) hcAdd(paths);
}
async function hcPick(op = 'pick') { try { hcAdd(await dvn.proof(op)); } catch (e) { toast(pvErr(e), 9000); } }
function hcDrop(e) { const l = [...(e.dataTransfer?.files || [])].map(f => dvn.pathForFile(f)).filter(Boolean); if (l.length) hcAdd(l); }
async function hcAdd(paths) { // files and folders
  if (!paths?.length) return; let r; HC.scan = (HC.scan || 0) + 1; hcSum(); try { r = await dvn.proof('scan', paths); } catch (e) { toast(pvErr(e), 9000); return; } finally { HC.scan--; hcSum(); }
  HC.roots = [...new Set([...(HC.roots || []), ...paths.filter(p => r.dirs.includes(p))])];
  const at = new Map(HC.cards.filter(c => c.path && c.v?.role !== 'lost').map(c => [c.path, c])); for (const d of r.dirs) HC.dirs.add(d); if (r.dirs.length) HC.folder = r.dirs[0]; HC.cut = HC.cut || r.cut; HC.looked = false;
  for (const f of r.files) { const old = at.get(f.path); if (old) { Object.assign(old, { state: 'wait', v: null, quick: f.quick && old.quick }); continue; } HC.cards.push({ key: ++HC.id, path: f.path, dir: f.dir, size: f.size, quick: !!f.quick, name: dvn.basename(f.path), state: 'wait' }); }
  if (!r.files.length) toast('There are no files to check in this folder.', 7000);
  for (const q of HC.recs.values()) for (let i = 0; i < q.res.length; i++) if (/missing|changed/.test(q.res[i]?.result) && q.items[i].kind !== 'result') { q.res[i] = null; q.sum = null; } // the file that was missing may be among the new ones
  for (const c of HC.cards) if (c.state === 'done' && c.path && (c.v.role === 'none' && !c.v.unread || c.v.role === 'raw' && c.v.result === 'changed')) c.state = 'look'; HC.cards = HC.cards.filter(c => c.v?.role !== 'lost');
  hcUI(); hcRun();
}
function hcTake(c, v) { // what proof.js found; the files of one record share it
  if (v.rec) { let q = HC.recs.get(v.rec.id); if (!q) { q = { ...v.rec, res: v.rec.items.map(() => null), sum: null }; HC.recs.set(q.id, q); } v.rec = q; if (v.role === 'record') q.all = true; } c.v = v; c.state = 'done';
}
async function hcPaste(v, kind) { try { const c = { key: ++HC.id, path: '', name: kind, state: 'done' }; hcTake(c, await dvn.proof('pasted', v)); HC.cards.push(c); hcUI(); hcRun(); } catch (e) { toast(pvErr(e), 9000); } }
const hcRes = (c, i) => i === c.v.self ? { result: c.v.result } : c.v.rec.res[i];
function hcRaw(q) { // how many raw files of a record are the same, changed, missing; "left" were not compared yet
  if (q.sum) return q.sum; const o = { all: 0, same: 0, changed: 0, missing: 0, other: 0, left: 0 }; q.items.forEach((it, i) => { if (it.kind !== 'raw') return; o.all++; const x = q.res[i]?.result; o[!x ? 'left' : x === 'content' ? 'same' : o[x] == null ? 'other' : x]++; }); return q.sum = o;
}
const hcTodo = c => c.state === 'done' && !!c.v.rec && (hcRaw(c.v.rec).left > 0 || c.v.role === 'record' && c.v.rec.items.some((it, i) => it.kind === 'result' && !c.v.rec.res[i]));
async function hcRun() { // first every file is read, then the files are compared with their records and with each other
  if (HC.busy) return; HC.busy = true; HC.halt = false; const on = c => !c.gone && !HC.halt, list = (...s) => HC.cards.filter(c => s.includes(c.state));
  try {
    for (let again = true; again && !HC.halt;) {
      again = false;
      for (const c of list('wait')) if (on(c) && c.state === 'wait') {
        again = true; c.state = 'read'; c.done = 0; HC.now = c; hcSoon(c);
        try { const t = await dvn.proof('take', c.path, c.quick); if (c.state === 'read') { c.size = t.size; c.v = { ...t, role: '', face: '' }; if (t.unread) { c.v = { ...t, role: 'none', uses: [], why: 'Not read: this file is large, and no record mentions a file of this name or size.' }; c.state = 'done'; } else c.state = 'look'; } } catch (e) { const why = pvErr(e); c.state = why === 'stopped' ? 'stopped' : 'error'; c.why = /ENOENT/.test(why) ? 'This file is no longer there.' : why; } HC.now = null; hcSoon(c);
      }
      for (const c of list('look')) if (on(c) && c.state === 'look') { again = true; try { const v = await dvn.proof('look', c.path); if (c.state === 'look') hcTake(c, v); } catch (e) { c.state = 'error'; c.why = pvErr(e); } hcSoon(c); }
      if (HC.dirs.size && !HC.looked && !HC.halt) { HC.looked = true; for (const x of await dvn.proof('lost', [...HC.dirs])) HC.cards.push({ key: ++HC.id, path: x.path, dir: x.dir, name: x.name, state: 'done', v: { role: 'lost', face: x.face, sha256: '', content: '', uses: [], record: x.record, made: x.made } }); }
      const used = new Set(HC.cards.filter(c => c.state === 'done' && c.v.rec).map(c => c.v.rec));
      for (const q of used) for (let i = 0; i < q.items.length && !HC.halt; i++) if (!q.res[i] && (q.items[i].kind !== 'result' || q.all)) { again = true; await hcOne(q, i, false); }
      if (!HC.halt && list('wait', 'look').length) again = true;
    }
  } finally {
    if (HC.halt) { for (const c of list('wait', 'read', 'look')) c.state = 'stopped'; for (const q of HC.recs.values()) { q.items.forEach((it, i) => { if (!q.res[i] && (it.kind !== 'result' || q.all)) q.res[i] = { result: 'stopped' }; }); q.sum = null; } }
    HC.busy = false; HC.now = null; hcUI();
  }
}
async function hcOne(q, i, find) { // compares one file that a record names
  HC.item = { q, i, done: 0 }; if (!find) hcSoon(); let x; try { x = await dvn.proof(find ? 'find' : 'check', q.id, i); } catch (e) { x = { result: 'error', why: pvErr(e) }; } HC.item = null; if (x) { q.res[i] = x; q.sum = null; } find ? hcUI() : hcSoon();
}
let hcTimer = 0; function hcSoon() { if (!hcTimer) hcTimer = setTimeout(() => { hcTimer = 0; hcUI(); }, HC.cards.length > 60 ? 350 : 60); } // many files: not after each one
function hcSay(c) { // [the answer in one sentence, its kind]
  if (c.state === 'error') return [c.why, 'error']; if (c.state === 'stopped') return ['Not checked', 'stopped']; if (c.v?.role === 'lost') return ['Its record lists this file, but it is not here. It may have been moved or deleted.', 'missing']; if (c.state !== 'done') return [c.state === 'read' ? 'Reading…' : 'Waiting…', '']; const v = c.v, r = v.rec;
  if (v.role === 'none') return [v.why, 'unknown']; if (!r) return v.role === 'input' ? [v.result === 'same' ? 'Same as when it was used for the exports below.' : 'Edited since it was used for the exports below. That is no fault: the copy that was used is kept with them.', v.result === 'same' ? 'same' : 'missing'] : [v.result === 'same' ? 'The same file, byte for byte, as when the exports below were made.' : 'Not the same file as when the exports below were made.', v.result];
  const raw = hcRaw(r), own = v.role === 'record' ? r.items.map((it, i) => it.kind === 'result' ? r.res[i]?.result || 'left' : '').filter(Boolean) : [v.result], k = x => own.filter(y => y === x).length, todo = hcTodo(c), all = own.length + raw.all, n = x => k(x) + (raw[x] || 0), fine = k('same') + k('content') + raw.same, bad = k('changed') + raw.changed, open = all - fine - bad, files = x => x + (x === 1 ? ' file' : ' files');
  if (!r.intact) return ['The record itself was edited after it was made, so do not rely on it.', 'changed'];
  if (bad && v.role === 'result') return [v.result === 'changed' ? 'This file is not the same as when it was exported.' : all === 2 ? 'This file is unchanged, but its raw file is not the same as when it was made.' : 'This file is unchanged, but not all of its raw files are.', 'changed'];
  if (bad) return [files(bad) + (bad === 1 ? ' is' : ' are') + ' not the same as when this record was made.' + (open && !todo ? ' ' + files(open) + ' not checked.' : ''), 'changed'];
  if (todo) return ['Checking… ' + fine + ' of ' + all + ' unchanged so far.', ''];
  if (v.role === 'result' && all > 1 && /same|content/.test(v.result)) { const k = v.result === 'content' ? 'The content of this file is' : 'This file is', raw = all === 2 ? 'raw file' : 'raw files'; if (!open) return [v.result === 'content' ? 'The content of this file and its ' + raw + ' are unchanged since the export.' : 'This file and its ' + raw + ' are unchanged since the export.', 'same']; if (n('missing') === open) return [k + ' unchanged since the export. Its ' + raw + (open === 1 ? ' was' : ' were') + ' not found: drop ' + (open === 1 ? 'it' : 'them') + ' here too.', 'missing']; }
  if (open) return [files(fine) + ' unchanged, ' + open + ' not checked.', 'missing'];
  if (k('content')) return [all === 1 ? 'The content is the same as when this record was made.' : 'All ' + all + ' files have the same content as when this record was made.', 'same'];
  return [all === 1 ? 'The file is unchanged since this record was made.' : 'All ' + all + ' files are unchanged since this record was made.', 'same'];
}
const hcBadge = c => { const v = c.v; return c.state !== 'done' ? '' : v.role === 'lost' ? 'Not found' : v.role === 'record' ? '' : v.role === 'none' ? 'No record' : v.role === 'input' ? HC_USED[v.result] : HC_SAY[v.result] || ''; };
function hcAddon(r) { // which code made it, and whether it is still here
  const a = r.addon, own = a && AD.list.find(x => x.meta.id === a.id); if (!a) return '';
  return 'Add-on ' + a.id + ' ' + a.version + '. ' + (!a.code ? 'Its code was not kept with the results.' : a.kept ? 'The code that ran is kept with the results: ' + a.code + '.' : 'The code kept with the results is not the code that ran.') + ' ' + (!own ? 'It is not installed here.' : own.sha256 === a.sha256 ? 'The same code is installed here.' : 'Version ' + own.meta.version + ' with other code is installed here, so a new run can give other numbers.');
}
function hcUsed(c) { const g = c.v.rec.items.map((it, i) => i).filter(i => c.v.rec.items[i].kind === 'input'), m = k => g.filter(i => c.v.rec.res[i]?.result === k).length; return g.length ? `Regions and sample tables: ${m('same')} of ${g.length} originals are the same as used, ${m('changed')} edited since. The copies that were used are kept with the results.` : ''; }

/* ---------- one card ---------- */
const hcFace = (hash, cls = '', title = '') => { const s = znNew('span', 'hcFace ' + cls); s.innerHTML = pvMosaic(/^[0-9a-f]{48}/.test(hash || '') ? hash : '0'.repeat(64)); if (title) s.title = title; return s; };
function hcHash(label, hash) { const b = znNew('button', 'hcHash'); b.title = 'Click to copy'; const k = znNew('code', '', hash); k.translate = false; b.append(znNew('span', '', label), k); b.onclick = () => adCopy(hash, 'Copied'); return b; }
function hcRow(c, i) { // a file that belongs to the record of this card
  const q = c.v.rec, it = q.items[i], x = q.res[i], input = it.kind === 'input', d = znNew('div', 'hcRow'), now = HC.item?.q === q && HC.item.i === i, s = znNew('b', x ? 'pv_' + (input && x.result === 'changed' ? 'missing' : x.result) : '', x ? (input ? HC_USED : HC_SAY)[x.result] : now ? 'Reading… ' + HC.item.done + ' %' : HC.busy && (it.kind !== 'result' || q.all) ? 'Waiting…' : ''); if (now) s.dataset.now = '';
  s.title = x?.why || (x?.result === 'unknown' ? it.note || 'ZN Viewer was closed before this file had been read' : ''); const n = znNew('span', 'pvName', it.name); n.title = it.name; n.translate = false; d.append(hcFace(it.hash, it.hash ? 'sm' : 'sm none', it.hash ? 'SHA-256 when this was made: ' + it.hash : ''));
  if (x?.now) d.append(znNew('span', 'hcTo', '→'), hcFace(x.now, 'sm', 'SHA-256 now: ' + x.now)); d.append(n, s);
  if (x?.result === 'missing') { const b = znNew('button', '', 'Find…'); b.title = 'Choose this file, or drop it here, if it was moved or renamed'; b.onclick = () => hcOne(q, i, true); d.append(b); } return d;
}
function hcFold(c, id, title, ...body) { const d = znNew('details'), k = c.key + id; d.className = 'hcFold'; d.dataset.k = id; d.open = HC.open.has(k); d.append(znNew('summary', '', title), ...body); d.ontoggle = () => { HC.open[d.open ? 'add' : 'delete'](k); }; return d; }
function hcCard(c) {
  let el = HC.els.get(c.key); if (!el || el.tagName !== 'ARTICLE') { el = znNew('article', 'hcCard'); el.dataset.key = c.key; HC.els.set(c.key, el); }
  const v = c.v, r = v?.rec, [text, kind] = hcSay(c), done = c.state === 'done', face = v?.face || '', body = znNew('div', 'hcBody'), head = znNew('div', 'hcHead'), name = znNew('b', 'pvName', c.name), x = znNew('button', 'hcX', '×'), badge = hcBadge(c), scroll = el.querySelector('pre')?.scrollTop || 0;
  let left = el.querySelector('.hcLeft'); if (!left || left.dataset.h !== face) { const old = !!left; if (!old) left = znNew('div', 'hcLeft'); left.dataset.h = face; left.replaceChildren(hcFace(face)); if (face) requestAnimationFrame(() => requestAnimationFrame(() => left.classList.add('lit'))); } left.classList.toggle('reading', !face && /read|wait|look/.test(c.state)); left.querySelector('.hcWas')?.remove();
  const was = v?.result === 'changed' ? v.was || (r && r.items[v.self]?.hash) : ''; if (was) { const w = znNew('div', 'hcWas'); w.append(hcFace(was, 'sm', 'SHA-256 when this was made: ' + was), znNew('span', '', v.role === 'result' ? 'when it was exported' : 'when it was used')); left.append(w); }
  name.title = c.path || c.name; name.translate = !c.path; if (hcWall()) { name.tabIndex = 0; name.classList.add('hcShut'); name.onclick = () => hcFlip(c); } x.title = 'Take this file off the list'; x.setAttribute('aria-label', x.title); x.onclick = () => { c.gone = true; HC.cards = HC.cards.filter(o => o !== c); if (HC.now === c) dvn.proof('halt'); hcUI(); };
  head.append(name); if (badge) head.append(znNew('span', 'hcBadge pv_' + (v.role === 'none' ? 'unknown' : v.role === 'input' && v.result === 'changed' ? 'missing' : v.result), badge)); head.append(x); body.append(head);
  const meta = [v?.role ? HC_ROLE[v.role] : '', c.size != null || v?.size != null ? fmtSize(c.size ?? v.size) : ''].filter(Boolean); if (meta.length) { const m = znNew('p', 'hcMeta'); meta.forEach((t, i) => m.append(...(i ? [' · '] : []), znNew('span', '', t))); if (c.dir) { const d = znNew('span', '', c.dir); d.translate = false; m.append(' · ', d); } body.append(m); }
  const say = znNew('p', 'hcSay' + (kind ? ' pv_' + kind : ''), text); say.setAttribute('role', 'status'); if (c.state === 'read') { say.dataset.now = ''; say.textContent = 'Reading… ' + (c.done || 0) + ' %'; } body.append(say);
  if (v?.sha256) body.append(hcHash('SHA-256', v.sha256)); if (v?.content && v.role !== 'record' && v.role !== 'raw') body.append(hcHash(/\.(csv|xlsx|tsv|txt)$/i.test(c.name) || c.name === 'Pasted table' ? 'Cell values' : 'Pixels', v.content));
  if (r && done) {
    const ids = r.items.map((it, i) => i), raw = ids.filter(i => r.items[i].kind === 'raw'), given = ids.filter(i => r.items[i].kind === 'input'), rest = ids.filter(i => r.items[i].kind === 'result' && i !== v.self), part = (t, l) => { if (!l.length) return; const d = znNew('div', 'hcPart'); d.append(znNew('h4', '', t), ...l.slice(0, 200).map(i => hcRow(c, i))); if (l.length > 200) d.append(znNew('p', 'znHint', 'and ' + (l.length - 200) + ' more')); body.append(d); }, bad = i => +(r.res[i]?.result === 'changed' || r.res[i]?.result === 'missing');
    if (v.role === 'record') part('Exported files', rest.sort((a, b) => bad(b) - bad(a))); part('Made from', raw.sort((a, b) => bad(b) - bad(a)));
    const info = znNew('p', 'hcInfo', 'made ' + new Date(r.made).toLocaleString() + ' with ' + (r.program || 'an unknown version')); if (HC_HOW[v.how]) info.append(' · ', znNew('span', '', HC_HOW[v.how])); body.append(info);
    const a = hcAddon(r); if (a) body.append(znNew('p', 'hcInfo hcAdd', a)); const u = hcUsed(c); if (u) body.append(znNew('p', 'hcInfo hcUse', u));
    if (r.settings.length) { const pre = znNew('pre', '', r.settings.join('\n').trim()); body.append(hcFold(c, 'set', 'Settings', pre)); }
    if (given.length || v.role === 'result' && rest.length) { const l = [...given, ...(v.role === 'result' ? rest : [])]; body.append(hcFold(c, 'more', 'Other files of this record: ' + l.length, ...l.slice(0, 200).map(i => { const d = hcRow(c, i); if (!r.res[i] && !HC.busy) { const b = znNew('button', '', 'Check'); b.onclick = () => hcOne(r, i, false); d.append(b); } return d; }))); }
    if (r.code) { const i = znNew('input'), m = znNew('p', 'znHint'), test = () => { const t = i.value.replace(/\s/g, '').toLowerCase(); HC.note[c.key] = i.value; m.className = !t ? 'znHint' : t === r.code ? 'pv_same' : 'pv_changed'; m.textContent = !t ? 'Note this code in your lab notebook on the day of the export. A record that was replaced later has another code.' : t === r.code ? 'The codes are the same: this is the record you noted.' : 'The codes differ: this is not the record you noted.'; }; i.className = 'hcNote'; i.placeholder = 'Code you noted earlier'; i.setAttribute('aria-label', i.placeholder); i.spellcheck = false; i.value = HC.note[c.key] || ''; i.oninput = test; i.onkeydown = e => e.stopPropagation(); test(); body.append(hcFold(c, 'code', 'Record code', hcHash('Record code', r.code), i, m)); }
  }
  if (done && v.role === 'lost') body.append(znNew('p', 'hcInfo', 'Record: ' + v.record));
  if (done && v.uses.length) { // a raw file, or a result that was the raw file of a later step
    const d = znNew('div', 'hcPart'), n = v.n_uses || v.uses.length; d.append(znNew('h4', '', 'Exports made from it: ' + n), ...v.uses.slice(0, 8).map(u => { const w = znNew('div', 'hcRow'), t = znNew('span', 'pvName', u.results.map(q => q.name).join(', ') + (u.n > u.results.length ? ' …' : '')); t.title = t.textContent; t.translate = false; w.append(hcFace(u.results[0]?.face, 'sm', u.results[0] ? 'SHA-256 when this was made: ' + u.results[0].face : ''), t, znNew('small', '', new Date(u.made).toLocaleString())); return w; })); if (n > 8) d.append(znNew('p', 'znHint', 'and ' + (n - 8) + ' more')); body.append(d);
  }
  const focus = document.activeElement; if (el.contains(focus) && focus.className === 'hcNote' && done) return el; el.className = 'hcCard' + (kind ? ' k_' + kind : ''); if (left.parentNode !== el) el.replaceChildren(left, body); else { while (left.nextSibling) left.nextSibling.remove(); el.append(body); } const pre = el.querySelector('pre'); if (pre) pre.scrollTop = scroll; return el;
}
/* ---------- many files: a wall of patterns, problems first ---------- */
const HC_GROUPS = [['changed', 'Changed', 'changed'], ['lost', 'Not found', 'missing'], ['error', 'Could not be checked', 'error'], ['rawchanged', 'Unchanged, but the raw file has changed', 'changed'], ['noraw', 'Unchanged, raw file not here', 'missing'], ['none', 'No record', 'unknown'], ['work', 'Still to do', ''], ['same', 'Unchanged', 'same']];
const hcWall = () => HC.cards.length > HC_FEW;
function hcGroup(c) {
  if (c.state === 'error' || c.state === 'stopped') return 'error'; if (c.state !== 'done') return 'work'; const v = c.v; if (v.role === 'lost' || v.role === 'none') return v.role; if (!v.rec) return v.result === 'changed' && v.role === 'raw' ? 'changed' : 'same'; if (!v.rec.intact || v.result === 'changed') return 'changed';
  const k = hcSay(c)[1]; return k === '' ? 'work' : k === 'changed' ? v.role === 'record' ? 'changed' : 'rawchanged' : k === 'same' ? 'same' : v.role === 'record' ? 'lost' : 'noraw';
}
const hcSvg = new Map(); function hcImg(hash) { let u = hcSvg.get(hash); if (!u) { if (hcSvg.size > 3000) hcSvg.clear(); u = 'url("data:image/svg+xml,' + encodeURIComponent(pvMosaic(hash).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')) + '")'; hcSvg.set(hash, u); } return u; }
function hcFlip(c) { HC.big.set(c.key, !hcBig(c)); hcUI(); HC.els.get(c.key)?.scrollIntoView({ block: 'nearest' }); }
const hcBig = c => HC.big.get(c.key) ?? !!HC.auto?.has(c.key);
function hcTile(c, g, kind) {
  const face = c.v?.face || '', sig = [g, face, c.state].join(); let el = HC.els.get(c.key); if (el?.dataset.sig === sig) return el; el = znNew('button', 'hcTile' + (kind ? ' k_' + kind : '')); el.dataset.key = c.key; el.dataset.sig = sig; const p = znNew('span', 'hcPic'), n = znNew('span', 'hcName', c.name); n.translate = !c.path; p.style.backgroundImage = hcImg(face || '0'.repeat(64)); if (!face) p.classList.add('none'); if (c.state === 'read') p.classList.add('now');
  el.title = (c.dir ? c.dir + '/' : '') + c.name; el.append(p, n); if (g !== 'same' && g !== 'work') el.append(znNew('span', 'hcMark', g === 'none' ? '?' : '!')); el.onclick = () => hcFlip(c); HC.els.set(c.key, el); return el;
}
function hcHead(g, title, kind, n) { const k = 'g_' + g, sig = title + n; let el = HC.els.get(k); if (el?.dataset.sig === sig) return el; el = znNew('h3', 'hcGroup' + (kind ? ' pv_' + kind : '')); el.dataset.sig = sig; el.dataset.group = g; el.append(znNew('span', '', title), znNew('small', '', String(n))); HC.els.set(k, el); return el; }
function hcUI() {
  const list = $('#hcList'); if (!list || !hcOn()) return; const wall = hcWall(), out = [], by = Object.fromEntries(HC_GROUPS.map(g => [g[0], []])); for (const c of HC.cards) by[c.group = hcGroup(c)].push(c); list.classList.toggle('wall', wall);
  if (!wall) for (const c of HC.cards) out.push(hcCard(c));
  else {
    HC.auto = new Set([...by.changed, ...by.lost, ...by.error].slice(0, HC_FULL).map(c => c.key));
    for (const [g, title, kind] of HC_GROUPS) { const l = by[g], max = HC.show[g] || HC_PAGE; if (!l.length) continue; out.push(hcHead(g, title, kind, l.length)); for (const c of l.slice(0, max)) out.push(hcBig(c) ? hcCard(c) : hcTile(c, g, kind)); if (l.length > max) { const b = znNew('button', 'hcMore', 'Show ' + Math.min(HC_PAGE, l.length - max) + ' more'); b.onclick = () => { HC.show[g] = max + HC_PAGE; hcUI(); }; out.push(b); } }
  }
  const now = [...list.children]; if (now.length !== out.length || now.some((e, i) => e !== out[i])) { const s = $('#hcScroll').scrollTop; list.replaceChildren(...out); $('#hcScroll').scrollTop = s; } if (HC.els.size > HC.cards.length + 20) { const keys = new Set(HC.cards.map(c => c.key)); for (const k of HC.els.keys()) if (typeof k === 'number' && !keys.has(k)) HC.els.delete(k); } hcSum();
}
function hcAnswer() { // about all files together: { kind, title, notes }
  const n = {}, N = HC.cards.length, f = k => k + (k === 1 ? ' file' : ' files'), notes = []; for (const [g] of HC_GROUPS) n[g] = 0; for (const c of HC.cards) n[c.group || hcGroup(c)]++; const work = n.work, bad = n.changed + n.rawchanged, told = N - n.none; let kind, title;
  if (HC.scan) return { kind: 'busy', title: 'Looking through the folder…', notes, n, N }; if (HC.busy || work) { kind = 'busy'; const wait = HC.cards.filter(c => /wait|read/.test(c.state)).length; title = wait ? 'Reading ' + (N - wait) + ' of ' + f(N) : 'Comparing ' + f(N) + '…'; if (bad) notes.push(f(bad) + ' changed so far.'); return { kind, title, notes, n, N }; }
  if (n.changed) { kind = 'changed'; title = n.changed === 1 ? '1 file has changed' : n.changed + ' files have changed'; } else if (n.rawchanged) { kind = 'changed'; title = 'A raw file has changed'; } else if (n.lost || n.error) { kind = 'missing'; title = 'Nothing changed, but not everything could be checked'; } else if (n.noraw) { kind = 'missing'; title = 'Nothing changed, but raw files are missing'; } else if (!n.same) { kind = 'unknown'; title = 'No records found'; } else { kind = 'same'; title = n.none ? 'All ' + told + ' files with a record passed' : 'All ' + N + ' files passed'; }
  const wall = hcWall(); if (kind === 'same') notes.push(n.none ? 'None of them has changed since the export.' : 'Nothing has changed since the export.'); if (!wall && kind !== 'same' && n.same) notes.push(f(n.same) + ' unchanged.'); if (!wall && n.lost) notes.push(f(n.lost) + ' listed in a record but not found.'); if (!wall && n.error) notes.push(f(n.error) + ' could not be checked.'); if (!wall && n.rawchanged) notes.push(f(n.rawchanged) + ' unchanged, but the raw file has changed.'); if (n.noraw) notes.push(f(n.noraw) + ' unchanged, but not compared with the raw file. Drop the raw files here too.'); if (n.none) notes.push(f(n.none) + ' without a record: nothing can be said about ' + (n.none === 1 ? 'it' : 'them') + '.'); if (HC.cut) notes.push('Only the first 5000 files of a folder are checked.');
  return { kind, title, notes, n, N };
}
const HC_ICON = { same: 'M9 21l8 8 16-18', changed: 'M12 12l18 18M30 12L12 30', missing: 'M21 9v16M21 32v1', unknown: 'M21 9v16M21 32v1' };
function hcSum() { // the answer for all files, and the buttons
  const box = $('#hcSum'); if (!box) return; const some = !!HC.cards.length || !!HC.scan, a = hcAnswer(), sig = JSON.stringify([a.kind, a.title, a.notes, hcWall() && a.n]);
  box.hidden = HC.cards.length < 2 && !HC.scan; if (box.dataset.sig !== sig) {
    const was = box.dataset.kind; box.dataset.sig = sig; box.dataset.kind = a.kind; box.className = 'k_' + a.kind + (a.kind === 'same' && was !== 'same' ? ' won' : ''); const icon = znNew('span', 'hcIcon'), say = znNew('div', 'hcTell'), chips = znNew('div', 'hcChips'); icon.innerHTML = a.kind === 'busy' ? '' : '<svg viewBox="0 0 42 42" aria-hidden="true"><circle cx="21" cy="21" r="19"/><path pathLength="1" d="' + HC_ICON[a.kind] + '"/></svg>'; say.append(znNew('b', '', a.title), ...a.notes.map(t => znNew('p', '', t)));
    if (hcWall() && a.kind !== 'busy' && a.n.same < a.N) for (const [g, t, k] of HC_GROUPS) if (a.n[g]) { const b = znNew('button', k ? 'pv_' + k : ''); b.append(znNew('strong', '', String(a.n[g])), znNew('span', '', t)); b.title = 'Go to these files'; b.dataset.go = g; b.onclick = () => { const h = $('#hcList [data-group=' + g + ']'); if (h) $('#hcScroll').scrollTo({ top: h.offsetTop - $('#hcSum').offsetHeight - 18, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }; chips.append(b); }
    const bar = znNew('span', 'hcBar'); bar.append(znNew('i')); box.replaceChildren(icon, say, ...(chips.children.length ? [chips] : []), ...(a.kind === 'busy' ? [bar] : []));
  } hcBar();
  $('#hcEmpty').hidden = some; $('#hcScroll').hidden = !some; for (const id of ['#hcAgain', '#hcCopy', '#hcClear']) if ($(id)) $(id).disabled = !HC.cards.length; if ($('#hcAgain')) $('#hcAgain').textContent = HC.busy ? 'Stop' : 'Check again';
}
function hcBar() { const i = $('#hcSum .hcBar i'); if (!i) return; let all = 0, done = 0; for (const c of HC.cards) { const s = (c.size || 0) + 20000; all += s; if (!/wait|read/.test(c.state)) done += s; else if (c.state === 'read') done += s * (c.done || 0) / 100; } i.style.width = (all ? 100 * done / all : 0).toFixed(1) + '%'; } // by size: one raw file can be larger than all others together
async function hcAgain() { if (HC.busy) { HC.halt = true; dvn.proof('halt'); return; } await dvn.proof('again'); HC.cards = HC.cards.filter(c => c.v?.role !== 'lost'); HC.recs.clear(); const l = HC.cards.filter(c => c.path && !c.dir).map(c => c.path), dirs = HC.roots || []; for (const c of HC.cards) if (c.path) { c.state = 'wait'; c.v = null; } for (const c of HC.cards) if (c.dir) c.gone = true; HC.cards = HC.cards.filter(c => c.path && !c.dir); HC.dirs.clear(); HC.looked = false; HC.els.clear(); hcUI(); await hcAdd([...dirs, ...l]); }
function hcReport() { // English, as every record
  const L = ['ZN Viewer ' + ZN_VERSION + ': hash check', 'Checked: ' + new Date().toISOString(), '', hcAnswer().title, ...hcAnswer().notes];
  for (const c of HC_GROUPS.flatMap(([g]) => HC.cards.filter(c => hcGroup(c) === g))) { const v = c.v, r = v?.rec; L.push('', (c.dir ? c.dir + '/' : '') + c.name + (v?.role && HC_ROLE[v.role] ? ' (' + HC_ROLE[v.role] + ')' : ''), '  ' + hcSay(c)[0]); if (v?.sha256) L.push('  SHA-256: ' + v.sha256); if (v?.content) L.push('  SHA-256 of its content: ' + v.content);
    if (r) { L.push('  Record made: ' + r.made + (r.program ? ' with ' + r.program : '')); if (r.code) L.push('  Record code: ' + r.code); for (const t of [hcAddon(r), hcUsed(c)]) if (t) L.push('  ' + t); r.items.forEach((it, i) => { if (i !== v.self && r.res[i] && (v.role === 'record' || it.kind !== 'result')) L.push('  ' + (it.kind === 'input' ? HC_USED : HC_SAY)[r.res[i].result] + '\t' + it.name); }); }
    for (const u of v?.uses || []) L.push('  Used for: ' + u.results.map(q => q.name).join(', ') + ', ' + u.made); }
  return L.join('\n') + '\n';
}

/* ---------- the tab ---------- */
function hcBuild() {
  const v = znNew('div'); v.id = 'hcView'; v.innerHTML = '<div id="hcScroll" hidden><div id="hcSum" role="status"></div><div id="hcList"></div></div><button id="hcEmpty"><span class="hcBig"></span><b>Drop raw files, exported files or whole folders here</b><span>ZN Viewer shows the hash of each file as a pattern, which raw file a result was made from, with which settings, and whether anything has changed since.</span><span>You can also paste a picture or a table copied from a slide or a sheet.</span></button>';
  $('#main').append(v); $('#hcEmpty').onclick = () => hcPick(); const h = v.querySelector('.hcBig'); h.append(hcFace(/^[0-9a-f]{64}$/.test(HV.hash) ? HV.hash : PV_START));
  const place = () => { if (!hcOn()) return; const m = $('#main').getBoundingClientRect(), c = $('#center').getBoundingClientRect(); Object.assign(v.style, { left: c.left - m.left + 'px', top: c.top - m.top + 'px', width: c.width + 'px', height: c.height + 'px' }); }; HC.place = place; new ResizeObserver(place).observe($('#center'));
  let over = 0; const mark = on => { document.body.classList.toggle('hcOver', on); }; window.addEventListener('dragover', () => { if (!hcOn()) return; mark(true); clearTimeout(over); over = setTimeout(() => mark(false), 180); }); // the whole window takes files while the tab is open
  window.addEventListener('paste', e => { if (!hcOn() || e.target.closest?.('input,textarea,dialog')) return; e.preventDefault(); const im = [...e.clipboardData.files].find(f => f.type === 'image/png'), t = e.clipboardData.getData('text'); if (im) im.arrayBuffer().then(b => hcPaste(new Uint8Array(b), 'Pasted picture')); else if (t) hcPaste(t, 'Pasted table'); else toast('There is no picture or table on the clipboard.'); });
  window.addEventListener('keydown', e => { // the image behind must not react to keys
    if (!hcOn() || e.target.closest?.('input,textarea,select,dialog,#lyDlg,#tree')) return; const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(); if (mod && /^[krvc/]$/.test(k) || /^(F\d+|Tab|Escape|Enter| |Arrow.*|Page.*|Home|End)$/.test(e.key)) { if (/^(Arrow|Page|Home|End)/.test(e.key)) e.stopImmediatePropagation(); return; } if (mod && k === 'o') { e.preventDefault(); hcPick(); } e.stopImmediatePropagation();
  }, true);
}
function hcSync() { const on = hcOn(); document.body.classList.toggle('hcOn', on); if (!on) return; if (!$('#hcView')) hcBuild(); HC.place(); hcUI(); }
function hcTool(sec) {
  if ($('#hcPanel')) return; const p = znNew('div'); p.id = 'hcPanel'; sec.replaceChildren(p); sec.dataset.rec = '';
  p.innerHTML = '<h3>Hash check</h3><p class="hcMeta">Drop files anywhere in this window. They are only read, and nothing leaves this computer.</p><div class="btns"><button id="hcDir" class="primary" title="Checks every file in a folder and in the folders inside it">Check a folder…</button><button id="hcPick">Choose files…</button></div><div class="btns"><button id="hcAgain" title="Reads every file again">Check again</button><button id="hcCopy" title="The result for every file as text">Copy report</button><button id="hcClear" title="Empties the list. The files stay as they are.">Clear list</button></div><details><summary>What does this show?</summary><p>Every file has a hash, a number that changes completely when a single byte changes. The pattern is drawn from it: the same pattern means the same file.</p><p>“Unchanged” means that the file is the same, byte for byte, as when the record was made. “Same content” means that another program saved the file again, but every pixel or every value in the table is still the same.</p><p>Changes made to a file before the export are not visible here.</p><p>Regions and sample tables are yours to edit, so “Edited since” is no fault: the copies that were used are kept with the results and are checked like them. The code of an add-on is kept in the same way.</p></details><h3>Records of new exports</h3><label class="chk" title="Where the format has a place for it: PNG, TIFF, SVG, MP4, PowerPoint, PDF and ImageJ regions. Folders, user names and names of raw files are never in it. Turn it off for a file that should tell nothing about how it was made."><input type="checkbox" id="pvIn"> Also keep the record inside the file</label><label class="chk" title="Records and hashes, no pixels, in the folder of ZN Viewer on this computer. A picture that was copied or renamed can then still be recognized."><input type="checkbox" id="pvHis"> Remember exports on this computer</label><div class="btns"><button id="pvClear">Clear what is remembered…</button></div><p class="znHint" id="hcOff"></p>';
  $('#hcPick').onclick = () => hcPick(); $('#hcDir').onclick = () => hcPick('pickdir'); $('#hcAgain').onclick = hcAgain; $('#hcCopy').onclick = () => adCopy(hcReport(), 'Report copied'); $('#hcClear').onclick = () => { if (HC.busy) { HC.halt = true; dvn.proof('halt'); } for (const c of HC.cards) c.gone = true; dvn.proof('again'); Object.assign(HC, { cards: [], roots: [], show: {}, cut: false, looked: false, auto: null }); HC.recs.clear(); HC.dirs.clear(); HC.els.clear(); HC.big.clear(); HC.open.clear(); HC.note = {}; hcUI(); };
  for (const [id, k] of [['#pvIn', 'pvInside'], ['#pvHis', 'pvHistory']]) { $(id).checked = store.get(k, true) !== false; $(id).onchange = e => store.set(k, e.target.checked); }
  $('#pvClear').onclick = async () => { const s = await dvn.proof('history'); if (!s.n) { toast('Nothing is remembered.'); return; } if (confirm('Clear the records of ' + s.n + ' exports from this computer? The files and the records beside them stay. Copied or renamed pictures can then no longer be recognized.')) { await dvn.proof('clear'); toastOk('Cleared'); } }; pvSwitch(); hcSum();
}
function hcProgress(m) { // from the main process, while a file is read
  const k = Math.floor(100 * m.done / Math.max(1, m.size)); if (HC.now) HC.now.done = k; else if (HC.item) HC.item.done = k; for (const e of document.querySelectorAll('#hcList [data-now]')) e.textContent = 'Reading… ' + k + ' %'; hcBar();
}
