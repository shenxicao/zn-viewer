/* ================= the Recordings tab: electrode recordings in the main area ================= */
// Opens recordings (rec_files.js), shows several channels, sweeps and files above each other or on top of each other, and hands
// them to an add-on that asks for "recording". The recordings are only read. Times are in seconds.
// REC.files: the open recordings. REC.stims: marked stimuli { id, name, conc, a, b, only }; only: one trace row, or null for all.
var REC = { files: [], stims: [], view: null, mode: 'stack', same: true, off: new Set(), gain: 1, mark: false, own: false, id: 0, out: null, shown: null, asUsed: false, job: null, an: null, params: {}, lanes: [], scroll: 0 };
const REC_LANE = 74, REC_LEFT = 58, REC_FOOT = 34; // px: smallest height of a lane, room for the values on the left, time axis
function recIs(name) { const x = recExt(name || ''); return !!REC_TYPES[x] && (REC_TYPES[x] !== 'Text table' || recOn()); } // a table is a recording only while the tab is open
function recOn() { return !!REC && WS.now === 'rec'; } // REC is not there yet while the program starts
const recAddons = () => AD.list.filter(a => a.meta.needs.recording);
const recPaths = () => recOn() && REC.files.length ? REC.files.map(f => f.path).filter(Boolean) : null; // where results go, and what they were made from

/* ---------- opening ---------- */
async function recPick(add) {
  if (NATIVE) {
    const list = await dvn.openDialog({ title: 'Open recordings', recordings: Object.keys(REC_TYPES), many: true, defaultPath: REC.files[0]?.path ? dvn.dirname(REC.files[0].path) : nativeStartDir() });
    if (list?.length) recOpen(await Promise.all(list.map(nativeFile)), add);
  } else {
    const i = znNew('input'); i.type = 'file'; i.multiple = true; i.accept = Object.keys(REC_TYPES).map(x => '.' + x).join(); i.onchange = () => { if (i.files.length) recOpen([...i.files], add); }; i.click();
  }
}
async function recOpen(files, add) { // files: anything with name, size and slice()
  if (!recOn()) { wsPick('rec'); }
  const bad = [], got = [], token = REC.token = {}; showBusy(true); recSay('Opening…');
  for (const f of files) try {
    if (add && REC.files.some(o => o.path && o.path === f.path)) continue;
    const r = await recOpenFile(f), o = recFile(f.name, f.path || '', r); recRecall(o); got.push(o);
  } catch (e) { console.warn(e); bad.push(f.name + ': ' + e.message); }
  showBusy(false); if (token !== REC.token) return;
  if (got.length) {
    if (!add) { REC.files = []; const end = Math.max(...got.flatMap(o => o.rec.blocks.flatMap(b => b.traces.map(t => Number.isFinite(t.rate) ? t.t0 + t.n / t.rate : 0)))); REC.stims = REC.sample || got.some(o => o.stims.length) ? [] : REC.stims.filter(s => !s.only && s.a < end); /* the next recording of the same protocol keeps the marks */ REC.off.clear(); REC.gain = 1; }
    REC.files.push(...got); for (const o of got) for (const q of o.stims.splice(0)) if (!REC.stims.some(x => x.a === q.a && x.b === q.b && x.only === q.only && x.name === q.name && x.conc === q.conc)) REC.stims.push(q); // files saved together hold the same marks
    REC.view = null; REC.scroll = 0; REC.sample = null; REC.mark = false; if (!add) recFirst();
    const notes = [...new Set(got.flatMap(o => o.rec.notes))]; if (notes.length && !bad.length) toast(notes.join(' '), 9000);
  }
  if (bad.length) toast('Could not open ' + bad.join('\n'), 14000); recUI(); recLoad();
}
function recFile(name, path, rec) {
  const o = { key: path || name + '#' + ++REC.id, name, path, rec, part: 0, on: true, sweeps: '', rate: 0, cell: '', group: '', conc: {}, stims: [] };
  for (const b of rec.blocks) b.sweeps = Math.max(...b.traces.map(t => t.sweep)) + 1; return o;
}
function recFirst() { // what is shown at first: every trace while they fit, otherwise laid on top of each other
  const n = recRows().length; REC.mode = n > 8 && recNames().length <= 4 ? 'over' : 'stack'; const names = recNames();
  REC.ch = names[0] || ''; if (names.length > 16) names.slice(16).forEach(x => REC.off.add(x));
}
// What the user typed for a recording is kept on this computer and comes back when the same file is opened again.
function recKeep() {
  const all = store.get('recInfo', []) || [], keys = new Set(REC.files.filter(f => f.path).map(f => f.path));
  const now = REC.files.filter(f => f.path).map(f => [f.path, { cell: f.cell, group: f.group, sweepInfo: f.sweepInfo, conc: f.conc, sweeps: f.sweeps, part: f.part, rate: f.rate, stims: REC.stims.filter(s => s.only ? s.only.startsWith(f.key + '|') : true) }]);
  store.set('recInfo', [...all.filter(x => !keys.has(x[0])), ...now].slice(-300));
}
function recRecall(o) {
  const v = o.path && (store.get('recInfo', []) || []).find(x => x[0] === o.path)?.[1]; if (!v) return;
  for (const k of ['cell', 'group', 'sweeps', 'rate', 'sweepInfo']) if (v[k]) o[k] = v[k]; if (v.conc) o.conc = v.conc; if (o.rec.blocks[v.part]) o.part = v.part;
  o.stims = (v.stims || []).filter(s => Number.isFinite(s.a) && Number.isFinite(s.b)).map(s => ({ ...s, id: 's' + ++REC.id }));
}

/* ---------- what is shown ---------- */
function recList(text, n) { // "1-3, 7" gives zero-based numbers; empty: all
  const out = new Set(); if (!text.trim()) return Array.from({ length: n }, (_, i) => i);
  for (const p of text.split(/[,;\s]+/).filter(Boolean)) { const m = /^(\d+)(?:-(\d+))?$/.exec(p); if (!m) continue; for (let i = +m[1]; i <= Math.min(n, +(m[2] || m[1])); i++) if (i) out.add(i - 1); } return [...out].sort((a, b) => a - b);
}
function recRows() { // one row for every sweep that is ticked
  return REC.files.filter(f => f.on).flatMap(f => recList(f.sweeps, f.rec.blocks[f.part].sweeps).map(sweep => ({ f, sweep, key: f.key + '|' + f.part + '|' + sweep })));
}
const recLabel = c => c.name + (c.unit ? ' (' + c.unit + ')' : '');
const recNames = () => [...new Set(REC.files.filter(f => f.on).flatMap(f => f.rec.blocks[f.part].channels.map(recLabel)))];
function recTraces(all) { // the traces of the ticked rows, in the channels shown
  const names = recNames().filter(n => all || !REC.off.has(n)), out = [];
  for (const row of recRows()) { const b = row.f.rec.blocks[row.f.part]; for (const t of b.traces) if (t.sweep === row.sweep) { const c = b.channels[t.ch], label = recLabel(c); if (names.includes(label)) out.push({ row, t, c, label, key: row.key + '|' + t.ch, rate: row.f.rate || (t.rate > 0 ? t.rate : 0) || 1, unknown: !row.f.rate && !(t.rate > 0) }); } }
  return out;
}
const recStims = row => REC.stims.filter(s => !s.only || s.only === row.key).sort((a, b) => a.a - b.a);
const recConc = (row, s) => s?.conc !== '' && s?.conc != null ? s.conc : row.f.conc[row.sweep] ?? row.f.conc.all ?? '';
const recSweep = row => row.f.rec.blocks[row.f.part].traces.find(t => t.sweep === row.sweep)?.title; // a name in the file, as above the columns of a table
const recTitle = row => row.f.name.replace(/\.[^.]+$/, '') + (row.f.rec.blocks[row.f.part].sweeps > 1 ? ' · ' + (recSweep(row) || row.sweep + 1) : '');
const recNum1 = v => { if (v === '' || v == null) return ''; const s = String(v).trim(), x = Number(/^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.')); // 1,000 from a spreadsheet is a thousand, 0,5 is a half
  return Number.isFinite(x) ? x : ''; };
async function recLoad() { // reads what is shown; draws as it goes
  const token = REC.reading = {}, list = recTraces(); let n = 0;
  for (const x of list) n += x.t.n; if (n > 4e8) { recSay('These recordings hold ' + (n / 1e6).toFixed(0) + ' million samples. Show fewer sweeps or channels.'); return; }
  const keep = new Set(list.map(x => x.t)); for (const f of REC.files) for (const b of f.rec.blocks) for (const t of b.traces) if (!keep.has(t)) { t.y = null; t.low = null; }
  for (const x of list) if (!x.t.y) {
    try { const y = await x.t.read(); if (token !== REC.reading) return; x.t.y = y; x.t.low = recLow(y); recDraw(); } catch (e) { if (token !== REC.reading) return; toast('Could not read ' + x.row.f.name + ': ' + adErr(e), 9000); recSay(''); return; }
  }
  REC.range = null; recSay(''); recDraw(); recSoon();
}
function recLow(y) { // smallest and largest value of every 64 samples, so that long recordings draw quickly
  const n = Math.ceil(y.length / 64), lo = new Float32Array(n), hi = new Float32Array(n);
  for (let k = 0, i = 0; k < n; k++) { let a = Infinity, b = -Infinity; for (const e = Math.min(y.length, i + 64); i < e; i++) { const v = y[i]; if (v < a) a = v; if (v > b) b = v; } lo[k] = a; hi[k] = b; } return { lo, hi };
}
function recSpan(list) { const known = list.filter(x => !x.unknown); if (known.length) list = known; let a = Infinity, b = -Infinity; for (const x of list) { a = Math.min(a, x.t.t0); b = Math.max(b, x.t.t0 + (x.t.n - 1) / x.rate); } return b > a ? [a, b] : [0, 1]; }
function recRange(list) { // limits of the value axis: everything, but an artifact that would make the rest much smaller (3.6 times) is cut off
  const lo = [], hi = []; let least = Infinity, most = -Infinity; for (const x of list) { const L = recSeen(x)?.low; if (L) { const st = Math.ceil(L.lo.length / 4000); for (let i = 0; i < L.lo.length; i++) if (L.hi[i] >= L.lo[i]) { if (L.lo[i] < least) least = L.lo[i]; if (L.hi[i] > most) most = L.hi[i]; if (i % st) continue; lo.push(L.lo[i]); hi.push(L.hi[i]); } } }
  if (!lo.length) return [0, 1]; lo.sort((a, b) => a - b); hi.sort((a, b) => a - b); const p = Math.floor(lo.length * 0.005); let a = lo[p], b = hi[hi.length - 1 - p]; const span = b - a; if (b - least <= 3.6 * span) a = least; if (most - a <= 3.6 * span) b = most; const w = (b - a || Math.abs(b) || 1) * 0.12; a -= w; b += w; return [a, b];
}
const recSeen = x => { const u = REC.asUsed && REC.shown?.get(x.key); return u || x.t; }; // the trace as recorded, or as the add-on used it

/* ---------- drawing ---------- */
function recDraw() { if (!REC.frame) REC.frame = requestAnimationFrame(() => { REC.frame = 0; recPaint(); }); }
function recLanes(list) {
  if (REC.mode === 'stack') return list.map(x => ({ list: [x], label: x.label, title: recTitle(x.row) }));
  return [...new Set(list.map(x => x.label))].map(label => ({ list: list.filter(x => x.label === label), label, title: '' }));
}
function recPaint() {
  const box = $('#recView'); if (!box || !recOn()) return; const wrap = $('#recWrap'), cv = $('#recCv'), list = recTraces(), has = REC.files.length > 0;
  $('#recEmpty').hidden = has; wrap.hidden = !has; $('#recHead').classList.toggle('empty', !has); if (!has) return;
  const W = wrap.clientWidth, H = wrap.clientHeight, dpr = devicePixelRatio || 1, g = cv.getContext('2d'), css = getComputedStyle(document.documentElement), col = n => css.getPropertyValue(n).trim();
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.font = '11px ' + getComputedStyle(document.body).fontFamily; g.lineJoin = 'round';
  const lanes = REC.lanes = recLanes(list), room = H - REC_FOOT, h = Math.max(REC_LANE, Math.min(room, room / Math.max(1, lanes.length))), full = h * lanes.length; REC.scroll = clamp(REC.scroll, 0, Math.max(0, full - room));
  const span = REC.span = recSpan(list), v = REC.view || span, xs = t => REC_LEFT + (t - v[0]) / (v[1] - v[0]) * (W - REC_LEFT - 10), at = REC.at = { W, H, h, room, full, v, xs, back: x => v[0] + (x - REC_LEFT) / (W - REC_LEFT - 10) * (v[1] - v[0]) };
  const ink = col('--text'), mut = col('--muted'), line = col('--line'), accent = col('--accent');
  if (!lanes.length) { g.fillStyle = mut; g.fillText('Nothing is ticked. Tick a recording on the right and a channel above.', REC_LEFT, 40); }
  if (!REC.range || REC.range.asUsed !== REC.asUsed) { REC.range = { asUsed: REC.asUsed, by: new Map() }; }
  g.save(); g.beginPath(); g.rect(0, 0, W, room); g.clip();
  lanes.forEach((L, i) => {
    const top = i * h - REC.scroll; if (top > room || top + h < 0) return; L.top = top;
    const key = REC.same ? L.label : L.label + '|' + i; if (!REC.range.by.has(key) && L.list.some(x => x.t.y)) REC.range.by.set(key, recRange(REC.same ? list.filter(x => x.label === L.label) : L.list));
    let [lo, hi] = REC.range.by.get(key) || [0, 1]; const mid = (lo + hi) / 2, half = (hi - lo) / 2 / REC.gain; lo = mid - half; hi = mid + half; const y0 = top + 17, y1 = top + h - 5, ys = L.ys = q => y1 - (q - lo) / (hi - lo) * (y1 - y0);
    // stimuli, and the windows the add-on used
    for (const s of REC.mode === 'stack' ? recStims(L.list[0].row) : REC.stims.filter(s => !s.only || L.list.some(x => x.row.key === s.only))) { const a = Math.max(REC_LEFT, xs(s.a)), b = Math.min(W - 10, xs(s.b)); if (b < REC_LEFT || a > W - 10) continue; g.fillStyle = accent; g.globalAlpha = REC.sel === s.id ? 0.26 : 0.15; g.fillRect(a, top, Math.max(1.5, b - a), h); g.globalAlpha = 1; }
    for (const x of L.list) for (const m of REC.marks?.get(x.key) || []) if (m.kind === 'band') { const a = Math.max(REC_LEFT, xs(m.from)), b = Math.min(W - 10, xs(m.to)); if (b > a) { g.fillStyle = mut; g.globalAlpha = 0.55; g.fillRect(a, top + h - 5, b - a, 3); g.globalAlpha = 1; } }
    g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.moveTo(0, Math.round(top + h) - 0.5); g.lineTo(W, Math.round(top + h) - 0.5); g.stroke();
    const tick = riNice(lo, hi, clamp(Math.floor((y1 - y0) / 34), 1, 6)); g.fillStyle = mut; g.textAlign = 'right'; for (const q of tick.ticks) { const y = ys(q); if (y < y0 - 1 || y > y1 + 1) continue; g.fillText(Math.abs(q) >= 1e5 ? q.toExponential(1).replace('e+', 'e') : riNum(q, tick.step), REC_LEFT - 6, y + 4); g.globalAlpha = 0.5; g.fillRect(REC_LEFT - 3, y, 3, 1); g.globalAlpha = 1; }
    g.save(); g.beginPath(); g.rect(REC_LEFT, top + 1, W - REC_LEFT - 10, h - 6); g.clip();
    L.list.forEach((x, k) => { const c = REC.mode === 'stack' ? recColor(x) : L.list.length > 24 ? ink : PLOT_COL[k % PLOT_COL.length]; recLine(g, x, xs, ys, c, L.list.length > 24 ? 0.3 : L.list.length > 1 ? 0.8 : 1); });
    for (const x of L.list) for (const m of REC.marks?.get(x.key) || []) {
      if (m.kind === 'level' && REC.asUsed === m.used) { g.strokeStyle = mut; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(Math.max(REC_LEFT, xs(m.from)), ys(m.y)); g.lineTo(Math.min(W, xs(m.to)), ys(m.y)); g.stroke(); g.setLineDash([]); }
      if (m.kind === 'points') { g.fillStyle = PLOT_COL[1 + (m.color || 0) % 7]; const a = recFrom(m.x, v[0]), e = recFrom(m.x, v[1]), used = m.used === REC.asUsed && m.y.length, r = e - a > 400 ? 1.6 : 3; let last = -9; for (let q = a; q <= e && q < m.x.length; q++) { const X = xs(m.x[q]), Y = used ? ys(m.y[q]) : y0 - 1 + (m.color || 0) * 5; if (e - a > 4000 && X - last < 0.7) continue; last = X; g.beginPath(); if (used) { g.arc(X, clamp(Y, y0, y1), r, 0, 7); g.fill(); } else g.fillRect(X - 0.6, Y - 1, 1.3, 8); } }
    }
    g.restore();
    g.textAlign = 'left'; const text = [L.title, L.label].filter(Boolean).join('  ·  '), tw = g.measureText(text).width; g.fillStyle = col('--bg'); g.globalAlpha = 0.72; g.fillRect(REC_LEFT + 3, top + 2, tw + 8, 15); g.globalAlpha = 1; g.fillStyle = ink; g.fillText(text, REC_LEFT + 7, top + 13);
    for (const s of recStims(L.list[0].row)) { const n = [s.name, recConc(L.list[0].row, s)].filter(q => q !== '').join(' '), X = Math.max(REC_LEFT, xs(s.a)); if (n && X > REC_LEFT + tw + 18 && X < W - 20) { g.fillStyle = accent; g.fillText(n, X + 3, top + 13); } }
  });
  g.restore(); g.fillStyle = mut; g.textAlign = 'center'; g.fillRect(REC_LEFT, room, W - REC_LEFT - 10, 1); const tk = riNice(v[0], v[1], Math.max(2, Math.floor((W - REC_LEFT) / 90))); for (const t of tk.ticks) if (t >= v[0] && t <= v[1]) { g.fillRect(xs(t), room, 1, 4); g.fillText(riNum(t, tk.step), xs(t), room + 15); }
  g.fillText(list.length && list.every(x => x.unknown) ? 'Samples (the speed is not in the file)' : 'Time (s)', (REC_LEFT + W) / 2, room + 29);
  if (full > room + 1) { const k = room / full; g.fillStyle = mut; g.globalAlpha = 0.5; g.fillRect(W - 6, REC.scroll * k, 4, room * k); g.globalAlpha = 1; }
  if (REC.drag?.kind === 'new') { const a = xs(REC.drag.a), b = xs(REC.drag.b); g.fillStyle = accent; g.globalAlpha = 0.3; g.fillRect(Math.min(a, b), 0, Math.abs(b - a), room); g.globalAlpha = 1; }
}
const recColor = x => PLOT_COL[Math.max(0, recNames().indexOf(x.label)) % PLOT_COL.length];
const recFrom = (a, v) => { let l = 0, r = a.length; while (l < r) { const m = l + r >> 1; a[m] < v ? l = m + 1 : r = m; } return l; };
function recLine(g, x, xs, ys, color, alpha) {
  const s = recSeen(x), y = s.y; if (!y) return; const r = x.rate, t0 = x.t.t0, X0 = REC_LEFT, X1 = REC.at.W - 10, back = REC.at.back, i0 = Math.max(0, Math.floor((back(X0) - t0) * r) - 1), i1 = Math.min(y.length - 1, Math.ceil((back(X1) - t0) * r) + 1); if (i1 <= i0) return;
  g.strokeStyle = color; g.globalAlpha = alpha; g.lineWidth = 1; g.beginPath(); const per = (i1 - i0) / (X1 - X0);
  if (per < 3) { let pen = false; for (let i = i0; i <= i1; i++) { if (y[i] !== y[i]) { pen = false; continue; } const X = xs(t0 + i / r), Y = ys(y[i]); pen ? g.lineTo(X, Y) : g.moveTo(X, Y); pen = true; } }
  else { // for every pixel column a line from the smallest to the largest value, so that no spike is lost
    const low = per > 130 ? s.low : null; let last = null;
    for (let X = Math.floor(xs(t0 + i0 / r)); X <= X1; X++) { let a = Math.max(i0, Math.floor((back(X) - t0) * r)), b = Math.min(i1, Math.floor((back(X + 1) - t0) * r)), lo = Infinity, hi = -Infinity; if (b < i0 || a > i1) continue;
      if (low) for (let k = a >> 6; k <= b >> 6; k++) { if (low.lo[k] < lo) lo = low.lo[k]; if (low.hi[k] > hi) hi = low.hi[k]; } else for (let i = a; i <= b; i++) { const v = y[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
      if (!(hi >= lo)) { last = null; continue; } let p = ys(hi), q = ys(lo); if (q - p < 1) q = p + 1; if (last && (last[0] > q || last[1] < p)) { g.moveTo(X, last[0] > q ? last[0] : last[1]); g.lineTo(X + 0.5, last[0] > q ? q : p); } g.moveTo(X + 0.5, p); g.lineTo(X + 0.5, q); last = [p, q]; } }
  g.stroke(); g.globalAlpha = 1;
}

/* ---------- mouse ---------- */
function recZoom(k, x) { const v = REC.view || REC.span, t = x == null ? (v[0] + v[1]) / 2 : REC.at.back(x), min = 1e-3; let a = t - (t - v[0]) * k, b = t + (v[1] - t) * k; if (b - a < min) return; recView([a, b]); }
function recView([a, b]) { const s = REC.span, w = Math.min(b - a, s[1] - s[0]); a = clamp(a, s[0], s[1] - w); REC.view = w >= (s[1] - s[0]) * 0.9999 ? null : [a, a + w]; recDraw(); }
const recLaneAt = y => REC.lanes[Math.floor((y + REC.scroll) / REC.at.h)];
function recEdge(x, y) { // the start or end of a stimulus near the pointer
  const L = recLaneAt(y); if (!L) return null; for (const s of REC.stims) if (!s.only || L.list.some(q => q.row.key === s.only)) for (const k of ['a', 'b']) if (Math.abs(REC.at.xs(s[k]) - x) < 5) return { s, k }; return null;
}
function recMouse(cv) {
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('wheel', e => { e.preventDefault(); if (!REC.at) return; const [x] = pos(e), v = REC.view || REC.span;
    if (e.altKey) { REC.gain = clamp(REC.gain * Math.exp(-e.deltaY / 400), 0.1, 200); recDraw(); }
    else if (x < REC_LEFT && REC.at.full > REC.at.room) { REC.scroll += e.deltaY; recDraw(); }
    else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) { const d = (e.deltaX || e.deltaY) / (REC.at.W - REC_LEFT) * (v[1] - v[0]); recView([v[0] + d, v[1] + d]); }
    else recZoom(Math.exp(clamp(e.deltaY, -120, 120) / 300), x); }, { passive: false });
  cv.addEventListener('pointerdown', e => { if (!REC.at || e.button) return; const [x, y] = pos(e), edge = recEdge(x, y); cv.setPointerCapture(e.pointerId); $('#recView').focus({ preventScroll: true });
    if (y > REC.at.room || !REC.lanes.length) return; const t = REC.at.back(x); REC.drag = edge ? { kind: 'edge', ...edge } : REC.mark ? { kind: 'new', a: t, b: t, lane: recLaneAt(y) } : { kind: 'pan', x, y, v: (REC.view || REC.span).slice(), scroll: REC.scroll }; if (edge) { REC.sel = edge.s.id; recDraw(); } });
  cv.addEventListener('pointermove', e => { if (!REC.at) return; const [x, y] = pos(e), t = REC.at.back(x), d = REC.drag;
    if (!d) { cv.style.cursor = recEdge(x, y) ? 'ew-resize' : REC.mark ? 'crosshair' : 'grab'; recHover(x, y, t); return; }
    if (d.kind === 'pan') { const k = (d.x - x) / (REC.at.W - REC_LEFT) * (d.v[1] - d.v[0]); REC.scroll = d.scroll + d.y - y; recView([d.v[0] + k, d.v[1] + k]); }
    else { const c = clamp(t, REC.span[0], REC.span[1]); if (d.kind === 'new') d.b = c; else d.s[d.k] = c; recDraw(); } });
  const up = () => { const d = REC.drag; REC.drag = null; if (!d) return;
    if (d.kind === 'new') { const [a, b] = [Math.min(d.a, d.b), Math.max(d.a, d.b)]; if (Math.abs(REC.at.xs(b) - REC.at.xs(a)) >= 3) recStimAdd(a, b, REC.own ? d.lane?.list[0].row : null); else recDraw(); }
    else if (d.kind === 'edge') { if (d.s.a > d.s.b) [d.s.a, d.s.b] = [d.s.b, d.s.a]; recChanged(); } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { REC.drag = null; recDraw(); }); cv.addEventListener('pointerleave', () => { if (!REC.drag) $('#recAt').textContent = ''; });
  cv.addEventListener('dblclick', () => { REC.view = null; REC.gain = 1; REC.range = null; recDraw(); });
}
function recHover(x, y, t) { const L = recLaneAt(y); let s = ''; if (L && x > REC_LEFT && y < REC.at.room) { const q = L.list[0], d = recSeen(q).y, v = d?.[Math.round((t - q.t.t0) * q.rate)]; s = +t.toFixed(4) + ' s' + (L.list.length === 1 && Number.isFinite(v) ? '   ' + +v.toPrecision(4) + ' ' + q.c.unit : ''); } $('#recAt').textContent = s; }

/* ---------- stimuli ---------- */
function recStimAdd(a, b, row) {
  const like = REC.stims.at(-1), s = { id: 's' + ++REC.id, name: like?.name || 'Stimulus', conc: '', a: +a.toFixed(5), b: +b.toFixed(5), only: row?.key || null }; REC.stims.push(s); REC.sel = s.id; recChanged();
}
function recChanged() { recKeep(); recPanel(); recDraw(); recSoon(); }

/* ---------- the view and its bar ---------- */
function recSay(t) { const s = $('#recSay'); if (s) s.textContent = t; }
function recBuild() {
  const v = znNew('div'); v.id = 'recView'; v.tabIndex = -1;
  v.innerHTML = '<div id="recHead"><button id="recOpenB">Open…</button><button id="recAddB" title="Add more recordings to the ones shown, for example repeats or other concentrations">Add…</button><span class="lookSeg" id="recMode"><button data-m="stack" title="Every trace in a row of its own">Stacked</button><button data-m="over" title="All sweeps and recordings of a channel on top of each other">Overlaid</button></span><span id="recCh" translate="no"></span><label class="chk" title="The same value axis for every trace of a channel"><input type="checkbox" id="recSame" checked> Same scale</label><label class="chk" id="recUsedL" hidden title="Shows the trace after the filter of the analysis, with its threshold"><input type="checkbox" id="recUsed"> After the filter</label><span class="recSm"><button id="recYm" title="Smaller (Alt + scroll)">Y −</button><button id="recYp" title="Larger (Alt + scroll)">Y +</button><button id="recAll" title="The whole recording again (double-click)">Show all</button></span><span id="recSay" class="znHint"></span><span id="recAt" translate="no"></span></div>' +
    '<div id="recWrap"><canvas id="recCv" title="Scroll: zoom in time. Drag: move. Shift + scroll: move in time. Alt + scroll: height of the traces. Double-click: show all."></canvas></div>' +
    '<div id="recEmpty"><h2>Electrode recordings</h2><p>Open one or several recordings. Channels, sweeps and repeats are shown together, and an analysis runs on all of them.</p><div class="btns"><button class="big primary" id="recBig">Open recordings…</button></div><p>Opens directly, with no other program: Axon pCLAMP (.abf, .atf), HEKA PatchMaster (.dat), WinWCP (.wcp), WinEDR (.edr), Spike2 (.smr), AxoGraph (.axgd, .axgx), Igor (.ibw, .pxp), Intan (.rhd), NWB, WAV, and tables (.csv, .txt).</p><p>No recording at hand? Try one with a known answer:</p><div class="btns"><button id="recTip">Tip recording (simulated)</button><button id="recOoc">Oocyte currents (simulated)</button></div></div>' +
    '<div id="recGrip" hidden title="Drag to give the results more or less room"></div><div id="recOut" class="adOut" hidden></div>';
  $('#main').append(v); $('#recOpenB').onclick = $('#recBig').onclick = () => recPick(false); $('#recAddB').onclick = () => recPick(true); $('#recTip').onclick = () => recSample('tip'); $('#recOoc').onclick = () => recSample('oocyte');
  v.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => { REC.mode = b.dataset.m; REC.scroll = 0; recUI(); }; });
  $('#recSame').onchange = e => { REC.same = e.target.checked; REC.range = null; recDraw(); }; $('#recUsed').onchange = e => { REC.asUsed = e.target.checked; recDraw(); };
  $('#recYm').onclick = () => { REC.gain /= 1.5; recDraw(); }; $('#recYp').onclick = () => { REC.gain *= 1.5; recDraw(); }; $('#recAll').onclick = () => { REC.view = null; REC.gain = 1; REC.range = null; recDraw(); };
  recMouse($('#recCv')); const place = () => { if (!recOn()) return; const m = $('#main').getBoundingClientRect(), c = $('#center').getBoundingClientRect(); Object.assign(v.style, { left: c.left - m.left + 'px', top: c.top - m.top + 'px', width: c.width + 'px', height: c.height + 'px' }); recDraw(); };
  REC.place = place; new ResizeObserver(place).observe($('#center')); new ResizeObserver(recDraw).observe($('#recWrap')); new MutationObserver(recDraw).observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme'] });
  const grip = $('#recGrip'), out = $('#recOut'); out.style.height = clamp(+store.get('recOut', 300), 120, 900) + 'px';
  grip.addEventListener('pointerdown', e => { grip.setPointerCapture(e.pointerId); const y = e.clientY, h = out.offsetHeight, mv = q => { out.style.height = clamp(h + y - q.clientY, 90, v.clientHeight - 160) + 'px'; }; grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', () => { grip.removeEventListener('pointermove', mv); store.set('recOut', out.offsetHeight); }, { once: true }); });
  window.addEventListener('keydown', e => { // the image behind must not react to keys
    if (!recOn() || e.target.closest?.('input,textarea,select,dialog,#lyDlg,#tree')) return; const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), w = REC.view || REC.span;
    if (k === 'delete' || k === 'backspace') { if (REC.sel) { REC.stims = REC.stims.filter(s => s.id !== REC.sel); REC.sel = null; recChanged(); } } else if (/^arrow(left|right)$/.test(k) && w) { const d = (w[1] - w[0]) * (k === 'arrowleft' ? -0.2 : 0.2); recView([w[0] + d, w[1] + d]); }
    else if (k === 'escape' && REC.mark) { REC.mark = false; recPanel(); } else if (mod && /^[kr/]$/.test(k) || /^(F\d+|Tab|Escape|Enter| )$/.test(e.key)) return; else if (mod && k === 'o') { e.preventDefault(); recPick(false); } else if (mod && /^[cav+=\-0]$/.test(k)) { e.stopImmediatePropagation(); return; }
    if (!/^(tab|enter| )$/.test(k)) e.stopImmediatePropagation();
  }, true);
}
function recSync() { // called whenever the tab changes
  const on = recOn(); document.body.classList.toggle('recOn', on); if (!on) return; if (!$('#recView')) recBuild(); REC.place(); recUI();
}
function recUI() {
  if (!recOn() || !$('#recView')) return; const names = recNames(), box = $('#recCh'), many = names.length > 6;
  $('#recView').querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === REC.mode));
  const chip = n => { const b = znNew('button', 'recChip' + (REC.off.has(n) ? '' : ' on'), n); b.style.setProperty('--c', PLOT_COL[names.indexOf(n) % PLOT_COL.length]); b.title = n; b.onclick = e => { if (e.altKey) names.forEach(x => x === n ? REC.off.delete(x) : REC.off.add(x)); else REC.off.has(n) ? REC.off.delete(n) : REC.off.add(n); recUI(); recLoad(); }; return b; };
  if (names.length < 2) box.replaceChildren(); else if (!many) box.replaceChildren(...names.map(chip));
  else { const b = znNew('button', '', 'Channels: ' + names.filter(n => !REC.off.has(n)).length + ' of ' + names.length + ' ▾'); b.setAttribute('translate', 'yes'); b.onclick = () => recChannels(b, names); box.replaceChildren(b); }
  recPanel(); recDraw();
}
function recChannels(at, names) { // many channels: a list to tick
  $('#lyDlg')?.remove(); const d = znNew('div', 'lyDlg'), r = at.getBoundingClientRect(); d.id = 'lyDlg'; d.dataset.kind = 'rec'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Channels'); d.style.left = r.left + 'px'; d.style.top = r.bottom + 5 + 'px'; d.style.maxHeight = innerHeight - r.bottom - 20 + 'px';
  const set = () => { recUI(); recLoad(); }, row = znNew('div', 'btns'), all = znNew('button', '', 'All'), none = znNew('button', '', 'None'); all.onclick = () => { REC.off.clear(); set(); fill(); }; none.onclick = () => { names.forEach(n => REC.off.add(n)); set(); fill(); }; row.append(all, none); const list = znNew('div');
  const fill = () => list.replaceChildren(...names.map(n => { const l = znNew('label', 'lyRow'), c = znNew('input'), t = znNew('span', 'lyName', n); t.setAttribute('translate', 'no'); c.type = 'checkbox'; c.checked = !REC.off.has(n); c.onchange = () => { c.checked ? REC.off.delete(n) : REC.off.add(n); set(); }; l.append(c, t); return l; })); fill(); d.append(row, list); document.body.append(d); lyAway(d);
}

/* ---------- the settings panel ---------- */
function recTool(sec) { if (sec.dataset.rec !== '1' || !$('#recPanel')) { sec.dataset.rec = '1'; const p = znNew('div'); p.id = 'recPanel'; sec.replaceChildren(p); } recPanel(); }
function recPanel() {
  const box = $('#recPanel'); if (!box || !recOn()) return; if (box.contains(document.activeElement) && /^(INPUT|SELECT)$/.test(document.activeElement.tagName) && document.activeElement.type !== 'checkbox') { REC.later = true; return; } REC.later = false;
  const h = t => znNew('h3', '', t), btn = (t, tip, f, cls = '') => { const b = znNew('button', cls, t); b.title = tip; b.onclick = f; return b; }, out = [], field = (v, tip, f, o = {}) => { const i = znNew('input'); i.type = o.type || 'text'; i.value = v ?? ''; i.title = tip; i.setAttribute('aria-label', o.label || tip); if (o.hint) i.placeholder = o.hint; if (o.cls) i.className = o.cls; if (o.type === 'number') i.step = 'any'; i.onchange = () => { f(i.value.trim()); }; i.onkeydown = e => { if (e.key === 'Enter') i.blur(); }; return i; };
  out.push(h('Recordings')); if (!REC.files.length) { out.push(znNew('p', 'toolText', 'Open recordings, or drop them on the window. They are only read, never changed.')); box.replaceChildren(...out); return; }
  if (REC.sample) out.push(recSampleCard());
  const list = znNew('div', 'recFiles');
  for (const f of REC.files) {
    const d = znNew('div', 'recFile'), c = znNew('input'), n = znNew('span', 'recName', f.name), x = btn('×', 'Take this recording off the list. The file stays.', () => { REC.files = REC.files.filter(o => o !== f); REC.stims = REC.stims.filter(s => !s.only?.startsWith(f.key + '|')); recUI(); recLoad(); }, 'recX'), b = f.rec.blocks[f.part];
    n.setAttribute('translate', 'no'); n.title = (f.path || f.name) + '\n' + f.rec.format; c.type = 'checkbox'; c.checked = f.on; c.title = 'Show and analyse this recording'; c.onchange = () => { f.on = c.checked; recUI(); recLoad(); }; d.append(c, n, x);
    if (f.rec.blocks.length > 1) { const s = znNew('select'); s.title = 'Part of the file'; s.setAttribute('translate', 'no'); f.rec.blocks.forEach((q, i) => s.append(new Option(q.name || 'Part ' + (i + 1), i))); s.value = f.part; s.onchange = () => { f.part = +s.value; f.sweeps = ''; REC.view = null; REC.off.clear(); recKeep(); s.blur(); recUI(); recLoad(); }; d.append(s); }
    if (b.sweeps > 1) { const l = znNew('label', 'recSw'); l.append('Sweeps ', field(f.sweeps, 'For example 1-3, 7. Empty: all', v => { f.sweeps = v; recKeep(); recUI(); recLoad(); }, { hint: '1-' + b.sweeps }), ' of ' + b.sweeps); d.append(l); }
    if (f.rate || b.traces.some(t => !(t.rate > 0)) || f.rec.format === 'Igor Pro') { const l = znNew('label', 'recSw'); l.append('Samples per second ', field(f.rate || '', 'Only needed when the file does not say it, or says it wrongly', v => { f.rate = Math.max(0, +recNum1(v) || 0); REC.view = null; recKeep(); recUI(); recSoon(); }, { hint: b.traces[0].rate > 0 ? +b.traces[0].rate.toPrecision(6) : 'type it' })); d.append(l); }
    list.append(d);
  }
  const labels = znNew('div', 'btns'); labels.append(btn('Cells, groups, concentrations…', 'Say which cell or animal, group and concentration each recording and sweep belongs to', recLabels)); out.push(list, labels);
  const st = znNew('div', 'recStims'), mk = btn(REC.mark ? 'Marking: drag over a trace' : 'Mark a stimulus', 'Then drag over a trace from the start to the end of the stimulus', () => { REC.mark = !REC.mark; recPanel(); }, REC.mark ? 'on' : ''), many = recRows().length > 1; mk.id = 'recMark';
  for (const s of REC.stims) { const d = znNew('div', 'recStim' + (REC.sel === s.id ? ' sel' : '')), set = (k, num) => v => { const q = num ? recNum1(v) : v; if (k !== 'conc' && num && q === '') { recPanel(); return; } s[k] = q; if (s.a > s.b) [s.a, s.b] = [s.b, s.a]; recChanged(); }; d.onpointerdown = () => { if (REC.sel !== s.id) { REC.sel = s.id; box.querySelectorAll('.recStim.sel').forEach(q => q.classList.remove('sel')); d.classList.add('sel'); recDraw(); } };
    const row = s.only && recRows().find(r => r.key === s.only), who = znNew('small', '', s.only ? 'only ' : ''); if (s.only) { const w = znNew('span', '', row ? recTitle(row) : 'a recording not shown'); w.setAttribute('translate', 'no'); who.append(w); }
    d.append(field(s.name, 'Name of the stimulus', set('name'), { cls: 'recSn' }), field(s.conc, 'Concentration, a number. All in one unit', set('conc', true), { hint: 'conc.', cls: 'recSc' }), field(+s.a.toFixed(4), 'Start (s)', set('a', true), { cls: 'recSt' }), '–', field(+s.b.toFixed(4), 'End (s)', set('b', true), { cls: 'recSt' }), ' s', btn('×', 'Remove this mark', () => { REC.stims = REC.stims.filter(q => q !== s); recChanged(); }, 'recX'), who); st.append(d); }
  out.push(h('Stimuli')); if (REC.stims.length) out.push(st); const row = znNew('div', 'btns'); row.append(mk); if (REC.files.some(f => f.rec.tags.length)) row.append(btn('From the file', 'Uses the comments and events stored in the recording', recTags)); out.push(row);
  if (many) { const l = znNew('label', 'chk'), c = znNew('input'); c.type = 'checkbox'; c.checked = REC.own; c.id = 'recOwn'; c.onchange = () => { REC.own = c.checked; }; l.title = 'Ticked: a new mark counts only for the trace you drag on. Not ticked: it counts for all recordings and sweeps.'; l.append(c, ' New marks only for the trace I drag on'); out.push(l); }
  out.push(h('Analysis'), recAnalysis(field, btn)); box.replaceChildren(...out);
}
function recTags() { // comments and events of the file become marks that end where the next one begins, or after a second
  const dlgFiles = REC.files.filter(f => f.on && f.rec.tags.length); let n = 0; for (const f of dlgFiles) { const row = recRows().find(r => r.f === f); if (!row) continue; const end = recSpan(recTraces(true).filter(x => x.row === row || x.row.key === row.key))[1]; f.rec.tags.slice(0, 200).forEach((t, i, a) => { if (t.t > end) return; REC.stims.push({ id: 's' + ++REC.id, name: t.text || 'Mark ' + (i + 1), conc: '', a: t.t, b: Math.min(end, a[i + 1]?.t ?? Infinity, t.t + 1), only: row.key }); n++; }); }
  toastOk(n + ' marks. Check where each one ends.'); recChanged();
}
function recLabels() { // one line for every sweep; several lines copied from a spreadsheet can be pasted
  if ($('#znDialog')) return; const d = znNew('dialog', 'stimDlg'); d.id = 'znDialog'; const rows = recRows();
  d.innerHTML = '<header><h2>Cells, groups, concentrations</h2><button id="rlX" title="Close (Esc)">×</button></header><div class="meta">Cell: recordings of the same cell or animal get the same name; the statistics count cells, not sweeps. Concentration: a number, all in one unit; a concentration typed at a stimulus goes first. You can paste a column from a spreadsheet.</div><div class="matrixScroll"><table><thead><tr><th>Recording</th><th>Sweep</th><th>Cell</th><th>Group</th><th>Concentration</th></tr></thead><tbody translate="no"></tbody></table></div><footer class="btns"><button id="rlOk" class="primary">Done</button></footer>';
  const tb = d.querySelector('tbody'), info = r => r.f.sweepInfo?.[r.sweep] || {}; for (const r of rows) { const tr = tb.insertRow(); tr.insertCell().textContent = r.f.name; tr.insertCell().textContent = [r.sweep + 1, recSweep(r)].filter(Boolean).join(' · '); for (const [k, v] of [['cell', info(r).cell ?? r.f.cell], ['group', info(r).group ?? r.f.group], ['conc', r.f.conc[r.sweep] ?? r.f.conc.all ?? '']]) { const i = znNew('input'); i.type = 'text'; i.dataset.k = k; i.value = v; if (k === 'cell') i.placeholder = r.f.name.replace(/\.[^.]+$/, ''); tr.insertCell().append(i); } }
  tb.addEventListener('paste', e => { const t = e.clipboardData.getData('text').replace(/\r?\n$/, ''), lines = t.split(/\r?\n/); if (lines.length < 2 && !t.includes('\t')) return; e.preventDefault(); const all = [...tb.rows], r0 = all.indexOf(e.target.closest('tr')), c0 = [...all[r0].querySelectorAll('input')].indexOf(e.target); lines.forEach((l, i) => l.split('\t').forEach((v, j) => { const q = all[r0 + i]?.querySelectorAll('input')[c0 + j]; if (q) q.value = v.trim(); })); });
  const done = () => { [...tb.rows].forEach((tr, i) => { const r = rows[i], v = Object.fromEntries([...tr.querySelectorAll('input')].map(q => [q.dataset.k, q.value.trim()])); (r.f.sweepInfo ||= {})[r.sweep] = { cell: v.cell, group: v.group }; r.f.conc[r.sweep] = recNum1(v.conc); }); for (const f of REC.files) { const s = Object.values(f.sweepInfo || {}); if (s.length) { f.cell = s.every(x => x.cell === s[0].cell) ? s[0].cell : ''; f.group = s.every(x => x.group === s[0].group) ? s[0].group : ''; } } };
  d.querySelector('#rlOk').onclick = () => { done(); d.close(); recChanged(); }; d.querySelector('#rlX').onclick = () => d.close(); d.onclose = () => d.remove(); d.addEventListener('keydown', e => e.stopPropagation()); document.body.append(d); d.showModal();
}

/* ---------- analysis by an add-on ---------- */
function recAnalysis(field, btn) {
  const box = znNew('div', 'adPan'), have = recAddons(), shop = adShop().filter(m => m.needs.recording && !have.some(a => a.meta.id === m.id)), sel = znNew('select'); sel.id = 'recAn'; sel.setAttribute('aria-label', 'Analysis');
  sel.append(new Option('Only look at the traces', '')); for (const a of have) sel.append(new Option(a.meta.name, a.meta.id)); for (const m of shop) sel.append(new Option(m.name + ' (get)', '+' + m.id)); sel.value = have.some(a => a.meta.id === REC.an) ? REC.an : ''; box.append(sel);
  sel.onchange = async () => { const v = sel.value; sel.blur(); if (v[0] === '+') { sel.disabled = true; try { await adInstall(v.slice(1)); await recUse(v.slice(1)); } catch (e) { toast(adErr(e), 9000); recPanel(); } } else recUse(v); };
  const a = have.find(a => a.meta.id === REC.an); if (!a) { box.append(znNew('p', 'toolText', 'Choose an analysis. It runs on every trace shown and follows your settings.')); return box; }
  const m = a.meta, names = recNames(), p = REC.params[m.id] ||= { ...store.get('recSet:' + m.id, {}) }; const top = znNew('div', 'adHead'), tag = znNew('span', 'adTag', m.version); tag.title = adSource[a.source]; top.append(adBadge(a), tag); box.append(top, znNew('p', 'toolText', m.purpose)); const form = znNew('div', 'adForm'), fold = znNew('details', 'adMore'); let folded = 0; box.append(form);
  const lab = (name, tip, n, cls) => { const l = znNew('label', 'adRow ' + cls); l.title = tip; l.append(name, n); return l; }, unit = recTraces().find(x => REC.ch === '*' || names.length < 2 || x.label === REC.ch)?.c.unit;
  if (names.length > 1) { const s = znNew('select'); s.id = 'recAnCh'; s.setAttribute('translate', 'no'); for (const n of names) s.append(new Option(n, n)); const all = new Option('All channels shown', '*'); all.setAttribute('translate', 'yes'); s.append(all); if (REC.ch !== '*' && !names.includes(REC.ch)) REC.ch = names[0]; s.value = REC.ch; s.onchange = () => { REC.ch = s.value; s.blur(); recPanel(); recSoon(); }; form.append(lab(znNew('span', '', 'Channel'), 'Which signal is analysed', s, 'channel')); }
  for (const i of m.inputs) { if (!(i.key in p)) p[i.key] = i.default; if (!adShown(i, p)) continue; let n; const put = v => { p[i.key] = v; store.set('recSet:' + m.id, p); n.blur(); recPanel(); recSoon(); };
    if (i.type === 'choice') { n = znNew('select'); n.append(...i.options.map(o => new Option(o, o))); n.value = i.options.includes(p[i.key]) ? p[i.key] : i.default; n.onchange = () => put(n.value); } else if (i.type === 'check') { n = znNew('input'); n.type = 'checkbox'; n.checked = !!p[i.key]; n.onchange = () => put(n.checked); }
    else n = field(p[i.key], i.help, v => { const x = recNum1(v); put(x === '' ? i.default : clamp(x, i.min ?? -Infinity, i.max ?? Infinity)); }); n.dataset.key = i.key; const [name, zero] = adName1(i, { unit, times: true }), row = lab(name, i.help, n, i.type); (i.more ? fold : form).append(row); if (i.more) folded++;
    if (i.type === 'number' && i.slider) { // the result follows while it is dragged
      const r = znNew('input'), d = znNew('div', 'adSlide'); r.type = 'range'; [r.min, r.max] = i.slider; r.step = i.step || (i.slider[1] - i.slider[0]) / 200; r.value = p[i.key]; r.dataset.slide = i.key; r.setAttribute('aria-label', i.label); d.append(r); if (i.ends) { const e = znNew('div', 'adEnds'); e.append(...i.ends.map(t => znNew('small', '', t))); d.append(e); } row.append(d); row.classList.add('slid');
      r.oninput = () => { p[i.key] = +(+r.value).toPrecision(6); n.value = p[i.key]; recSoon(); }; r.onchange = () => put(p[i.key]);
    }
    if (i.type === 'number') { name.title = 'Double-click to set it back'; name.ondblclick = e => { e.preventDefault(); put(i.default); }; } if (zero) row.append(zero); }
  if (folded) { fold.prepend(znNew('summary', '', 'More settings (' + folded + ')')); fold.open = !!REC.more; fold.ontoggle = () => { REC.more = fold.open; }; form.append(fold); }
  const row = znNew('div', 'btns'); row.append(btn('Reset settings', 'Puts the settings of this add-on back to its starting values', () => { REC.params[m.id] = {}; store.set('recSet:' + m.id, {}); recPanel(); recSoon(); })); const code = znNew('div', 'btns adBtns'); code.append(srcButton(a)); box.append(row, adAbout(m), code); return box;
}
async function recUse(id) { // chosen in the list, or from Find a function
  if (!recOn()) { wsPick('rec'); } REC.an = id || null; REC.marks = null; REC.shown = null; REC.asUsed = false; if (!id) recResult(null); recPanel(); recDraw(); recSoon();
}
function recSoon() { clearTimeout(REC.timer); REC.job?.stop(); if (REC.an) REC.timer = setTimeout(recRun, 180); }
function recInput(params) {
  const list = recTraces().filter(x => REC.ch === '*' || recNames().length < 2 || x.label === REC.ch), one = x => { const s = x.row.f.sweepInfo?.[x.row.sweep], cell = s?.cell || x.row.f.cell || x.row.f.name.replace(/\.[^.]+$/, ''); return { file: x.row.f.name, part: x.row.f.rec.blocks[x.row.f.part].name, sweep: x.row.sweep + 1, channel: x.c.name, unit: x.c.unit, rate: x.rate, t0: x.t.t0, y: x.t.y, cell, group: s?.group || x.row.f.group || '', stimuli: recStims(x.row).map(q => ({ name: q.name, concentration: recConc(x.row, q) === '' ? null : recConc(x.row, q), start: q.a, end: q.b })) }; };
  return { list, input: { params, recording: { traces: list.map(one) } } };
}
async function recRun() {
  const a = recAddons().find(a => a.meta.id === REC.an); if (!a || !REC.files.length) return; await adOwn(a); if (REC.an !== a.meta.id || !REC.files.length) return; const params = Object.fromEntries(a.meta.inputs.map(i => [i.key, REC.params[a.meta.id]?.[i.key] ?? i.default])), { list, input } = recInput(params), say = t => { REC.marks = null; REC.shown = null; recResult(null, t); recDraw(); };
  if (!list.length) return say('No trace of this channel is shown.'); if (list.some(x => !x.t.y)) return; // still being read; runs again afterwards
  if (list.some(x => x.unknown)) return say('The file does not say how fast it was sampled. Type the samples per second on the right.'); if (list.reduce((s, x) => s + x.t.n, 0) > 1.5e8) return say('This is too much for one run. Show fewer sweeps or channels.');
  recSay('Working…'); const job = REC.job = adRun(a, input); REC.wait = job;
  try {
    const r = await job; if (REC.wait !== job) return; REC.shown = new Map(r.traces.map(t => [list[t.trace]?.key, { y: t.y, low: recLow(t.y) }])); REC.marks = new Map(); for (const m of r.marks) { const k = list[m.trace]?.key; if (k) REC.marks.set(k, [...(REC.marks.get(k) || []), m]); }
    $('#recUsedL').hidden = !r.traces.length; if (!r.traces.length) REC.asUsed = false; $('#recUsed').checked = REC.asUsed; REC.range = null; recSay(''); r.setup = { params, recordings: input.recording.traces.map(({ y, ...t }) => ({ ...t, samples: y.length })) }; recResult(r, '', a, recRecord(a, input, r)); recDraw(); REC.last = r;
  } catch (e) { if (REC.wait === job && e.message !== 'Stopped') { recSay(''); say(e.message); } }
}
function recResult(r, text, a, rec) { const out = $('#recOut'), had = out.scrollTop; out.hidden = !r && !text; $('#recGrip').hidden = out.hidden; if (r) { const two = [znNew('div'), znNew('div')]; out.replaceChildren(...two); if (r.plots.length) adShow(two[0], a, { ...r, tables: [], images: [], notes: [] }, rec); adShow(two[1], a, { ...r, plots: [] }, rec); two[0].hidden = !r.plots.length; out.scrollTop = had; } else out.replaceChildren(...(text ? [znNew('p', 'toolText', text)] : [])); }
const recBase = () => REC.files[0].name.replace(/\.[^.]+$/, '') + (REC.files.filter(f => f.on).length > 1 ? '_and_others' : '');
function recRecord(a, input, r) {
  const m = a.meta, L = ['ZN Viewer ' + ZN_VERSION + ' - record of an analysis of electrode recordings', '', 'Add-on: ' + m.name + ' ' + m.version + ' (' + m.id + '), by ' + (m.author || 'unknown'), 'Obtained: ' + adFrom(a) + ', ' + a.added, 'SHA-256 of its code: ' + a.sha256, 'Purpose: ' + m.purpose, 'Verification: ' + adChecked(a) + adOwnText(a) + '. Stated by its author: ' + (m.tested || 'nothing'), 'Saved: ' + new Date().toString().replace(/ \(.*$/, ''), ''];
  for (const q of m.inputs) if (adShown(q, input.params)) L.push('Setting: ' + q.label + ' = ' + input.params[q.key]); for (const u of r.used) L.push('Calculated and used: ' + u.name + ' = ' + u.value); if (r.notes.length) L.push('', 'Notes from the add-on:', ...r.notes.map(n => '  ' + n.replace(/\s+/g, ' ')));
  L.push('', 'Recordings:'); for (const f of REC.files.filter(f => f.on)) L.push('  ' + f.name + ' (' + f.rec.format + (REC.sample ? ', SIMULATED SAMPLE' : '') + ')' + (f.rate ? ', samples per second typed by the user: ' + f.rate : ''), ...f.rec.notes.map(n => '    ' + n));
  L.push('Traces analysed:'); for (const t of input.recording.traces) L.push('  ' + [t.file, t.part, 'sweep ' + t.sweep, t.channel, t.unit, t.y.length + ' samples', +t.rate.toPrecision(8) + ' per second', 'cell ' + t.cell, t.group && 'group ' + t.group].filter(Boolean).join(', ')); L.push('Stimuli (s):'); const seen = new Set(); for (const t of input.recording.traces) { const s = t.stimuli.map(q => q.name + ' ' + (q.concentration ?? '') + ' ' + +q.start.toFixed(5) + '-' + +q.end.toFixed(5)).join('; '), k = '  ' + t.file + ' sweep ' + t.sweep + ': ' + (s || 'none'); if (!seen.has(k)) { seen.add(k); L.push(k); } }
  if (m.references.length) L.push('', 'References given by the add-on:', ...m.references.map(q => '  ' + q)); L.push('', 'The recordings were not changed. Check the numbers before you publish them.'); return L.join('\r\n') + '\r\n';
}

/* ---------- simulated recordings with a known answer ---------- */
function recNoise(seed) { let s = seed >>> 0, spare = null; const u = () => { s = s + 0x6D2B79F5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; return { u, n: () => { if (spare != null) { const v = spare; spare = null; return v; } const r = Math.sqrt(-2 * Math.log(1 - u())), a = 2 * Math.PI * u(); spare = r * Math.sin(a); return r * Math.cos(a); } }; }
const REC_SAMPLES = {
  tip: { name: 'Tip recording (simulated)', an: 'spike-analysis', what: 'Four contacts with rising sugar concentration, with a contact artifact and a slow drift', answer: 'Spikes after the first 30 ms, within 2 s: 10, 24, 48 and 80 at 1, 10, 100 and 1000 mM.', make() {
    const rate = 10000, out = [], add = [[1, 10], [10, 24], [100, 48], [1000, 80]]; add.forEach(([conc, n], i) => { const R = recNoise(11 + i), N = rate * 3, y = new Float32Array(N), on = 0.5; for (let k = 0; k < N; k++) { const t = k / rate; y[k] = 0.05 * R.n() + 0.15 * Math.sin(2 * Math.PI * 1.3 * t) + (t >= on ? 6 * Math.exp(-(t - on) / 0.004) : 0); }
      for (let q = 0; q < n; q++) { const at = on + 0.05 + (q + 0.25 + 0.4 * R.u()) * 1.93 / n, c = Math.round(at * rate); for (let k = -15; k < 30; k++) { const s = k / rate * 1000; y[c + k] += -1.0 * Math.exp(-s * s / 0.08) + 0.4 * Math.exp(-((s - 0.7) ** 2) / 0.2); } }
      out.push({ name: 'simulated_sugar_' + conc + '_mM', conc, rate, y, unit: 'mV', ch: 'Tip electrode', stims: i ? [] : [[on, 2.6, 'Sugar', '']] }); }); return out; } },
  oocyte: { name: 'Oocyte currents (simulated)', an: 'receptor-currents', what: 'Three oocytes, seven concentrations each', answer: 'EC50 = 10 µM, Hill coefficient 1.2, for all three cells.', make() {
    const rate = 100, conc = [0.1, 1, 3, 10, 30, 100, 1000]; return [-800, -1400, -500].map((top, i) => { const R = recNoise(31 + i), step = 60, N = rate * (step * conc.length + 20), y = new Float32Array(N), stims = []; conc.forEach((c, k) => { const a = 20 + k * step, peak = top / (1 + Math.pow(10 / c, 1.2)); stims.push([a, a + 8, 'Odor', c]); for (let q = Math.round(a * rate); q < Math.min(N, (a + step) * rate); q++) { const t = q / rate - a; y[q] += peak * (t < 8 ? (1 - Math.exp(-t / 1.2)) / (1 - Math.exp(-8 / 1.2)) : Math.exp(-(t - 8) / 6)); } }); for (let q = 0; q < N; q++) y[q] += -40 - 5 * i + 0.8 * R.n(); return { name: 'simulated_oocyte_' + (i + 1), rate, y, unit: 'nA', ch: 'Current', stims: i ? [] : stims }; }); } },
};
async function recSample(kind) {
  const x = REC_SAMPLES[kind]; REC.files = []; REC.stims = []; REC.off.clear(); REC.view = null; REC.gain = 1; REC.scroll = 0; REC.an = null; REC.mark = false; REC.mode = 'stack'; REC.token = {}; REC.sample = x;
  for (const s of x.make()) { const f = recFile(s.name, '', { format: 'simulated', notes: [], tags: [], blocks: [{ name: '', channels: [{ name: s.ch, unit: s.unit }], traces: [{ ch: 0, sweep: 0, rate: s.rate, t0: 0, n: s.y.length, read: async () => s.y }] }] }); if (s.conc != null) f.conc.all = s.conc; f.cell = kind === 'tip' ? 'hair 1' : s.name; REC.files.push(f); for (const [a, b, name, conc] of s.stims) REC.stims.push({ id: 's' + ++REC.id, name, conc, a, b, only: null }); }
  REC.ch = recNames()[0]; if (recAddons().some(a => a.meta.id === x.an)) REC.an = x.an; recResult(null); recUI(); await recLoad();
}
function recSampleCard() { // what it is, and the answer to compare with
  const d = znNew('div', 'recCard'), x = REC.sample, p = (a, b) => { const q = znNew('p', 'toolText'); q.append(znNew('b', '', a + ' '), b); return q; }; d.append(p(x.name + '.', 'Made by the program, not measured.'), p('Known answer:', x.answer));
  if (REC.an !== x.an) { const b = znNew('button', 'primary', 'Analyse it'); b.id = 'recGo'; b.onclick = async () => { b.disabled = true; try { if (!recAddons().some(a => a.meta.id === x.an)) await adInstall(x.an); recUse(x.an); } catch (e) { toast(adErr(e), 9000); b.disabled = false; } }; d.append(b); } return d;
}
