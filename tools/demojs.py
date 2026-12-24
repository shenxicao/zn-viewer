import sys
cells=open(sys.argv[1]).read()
open(sys.argv[2],'w').write('''// Small demo and download helper. The curves were measured in examples/cells_movie.tif, with the
// regions saved beside it; "a" and "b" are the values that ZN Viewer shows in its response table.
{
const CELLS = '''+cells+''';
const COLORS = ['#5b9bf5','#f0803c','#4fb892','#d9a032','#e8609a','#62b83e','#a68cf0','#f0736a','#6fb6ff'];
const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
let shown = 'calcium', sel = 0, frame = 0, playing = false, last = 0, seen = true;

/* movie: 60 frames of 192 x 192 pixels, 10 in a row, one per second of the recording */
const sheet = new Image(), ctx = $('cv').getContext('2d');
function show() {
  if (sheet.complete && sheet.naturalWidth) ctx.drawImage(sheet, frame % 10 * 192, Math.floor(frame / 10) * 192, 192, 192, 0, 0, 384, 384);
  const s = frame >= 20 && frame < 25 ? 'Stimulus A' : frame >= 45 && frame < 50 ? 'Stimulus B' : '';
  $('stim').textContent = frame + ' s' + (s ? '   ' + s : '');
  $('t').value = frame;
  const h = $('head'); if (h) { const x = h.dataset.l * 1 + frame / 60 * h.dataset.w; h.setAttribute('x1', x); h.setAttribute('x2', x); }
}
sheet.onload = show; sheet.src = 'img/movie.webp';

/* every cell has a circle that can be dragged and resized; measure.js then measures it in the movie's pixels */
for (const c of CELLS) c.roi = c.home = { x: c.x, y: c.y, rx: c.r, ry: c.r };
const buttons = CELLS.map((c, i) => {
  const b = document.createElement('button'), ring = document.createElement('i'), s = document.createElement('span');
  b.type = 'button'; b.className = 'cell'; b.style.setProperty('--c', COLORS[i]); s.textContent = i + 1; b.append(ring, s);
  b.setAttribute('aria-label', c.n + ', arrow keys move its circle'); $('movie').append(b); return b;
});
const grip = document.createElement('button'); grip.type = 'button'; grip.className = 'grip'; grip.setAttribute('aria-label', 'Resize the circle, with the arrow keys or by dragging'); $('movie').append(grip);
const still = r => r === CELLS[sel].home;
function place(i) {
  const r = CELLS[i].roi, b = buttons[i], pc = v => v / 1.92 + '%';
  // the button is at least a finger wide, the ring inside has the true size
  const w = Math.max(26, 2 * r.rx + 6), h = Math.max(26, 2 * r.ry + 6);
  b.style.left = pc(r.x); b.style.top = pc(r.y); b.style.width = pc(w); b.style.height = pc(h);
  b.style.setProperty('--w', 200 * r.rx / w + '%'); b.style.setProperty('--h', 200 * r.ry / h + '%');
  if (i === sel) {
    const L = r.x + r.rx > 168, T = r.y + r.ry > 168; grip.dataset.x = L ? -1 : 1; grip.dataset.y = T ? -1 : 1;
    grip.style.left = pc(r.x + (L ? -1 : 1) * r.rx * .85); grip.style.top = pc(r.y + (T ? -1 : 1) * r.ry * .85);
  }
}
function choose(i) {
  sel = i; buttons.forEach((b, j) => b.setAttribute('aria-pressed', j === i)); place(i); tell(); plot();
}
function tell() {
  const c = CELLS[sel], r = c.roi, say = v => Number.isFinite(v) ? (Math.abs(v) < 1000 ? v.toFixed(1) : Math.round(v)) + '%' : '\\u2013', note = $('note');
  $('va').textContent = say(c.now ? c.now.peaks[0] : c.a); $('vb').textContent = say(c.now ? c.now.peaks[1] : c.b);
  if (still(r)) note.textContent = sel === 4 ? 'This is the one. Cell 5 is brighter than most, but its signal hardly changes. That is why you measure the change (\\u0394F/F0), not the brightness.' : 'Cell ' + (sel + 1) + ' responds to both. Now drag its circle, or pull the corner to resize it.';
  else {
    const back = document.createElement('button'); back.type = 'button'; back.className = 'link'; back.textContent = 'Put it back';
    back.onclick = () => { c.roi = c.home; c.now = null; choose(sel); };
    note.replaceChildren((failed ? 'The movie could not be loaded, so the curve cannot follow.' : !c.now || c.now.of !== r ? 'Loading this part of the movie\\u2026' : c.now.f0 < 25 ? 'Hardly any signal above the background here. F0 is close to zero, so \\u0394F/F0 means nothing.' : 'Measured now from ' + c.now.n + ' pixels, by the same rules as in ZN Viewer.') + ' ', back);
  }
}

/* the movie without loss, in 16 squares: only those that the circle needs, then its neighbors */
const tiles = [], asked = []; let background = null, failed = false;
async function get(name) {
  const r = await fetch('movie/' + name + '.bin'); if (!r.ok) throw Error(r.status);
  return r;
}
function need(i) {
  return asked[i] ||= get(i).then(r => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).then(b => { tiles[i] = window.znMeasure.unpack(b); follow(); }).catch(() => { asked[i] = null; failed = true; follow(); });
}
function around(r) { // the squares under the circle first, then those next to it
  const x = Math.min(3, r.x / 48 | 0), y = Math.min(3, r.y / 48 | 0);
  window.znMeasure.tilesOf(r).forEach(need);
  for (const [a, b] of [[Math.round(r.x / 48) * 2 - 1 - 2 * x, 0], [0, Math.round(r.y / 48) * 2 - 1 - 2 * y]]) if (x + a >= 0 && x + a < 4 && y + b >= 0 && y + b < 4) need((y + b) * 4 + x + a);
}
function start() { background ||= get('background').then(r => r.arrayBuffer()).then(b => { background = new Float64Array(b); follow(); }).catch(() => { background = null; failed = true; follow(); }); }
let due = false;
function follow() { if (!due) { due = true; requestAnimationFrame(update); } }
function update() {
  due = false; const c = CELLS[sel], r = c.roi; if (still(r)) return;
  if (background instanceof Float64Array && window.znMeasure.tilesOf(r).every(i => tiles[i])) { c.now = window.znMeasure.measure(r, tiles, background); c.now.of = r; failed = false; }
  tell(); plot();
}
function change(r) {
  const c = CELLS[sel], fit = (v, a, b) => Math.min(b, Math.max(a, v));
  c.roi = { x: fit(r.x, 3, 189), y: fit(r.y, 3, 189), rx: fit(r.rx, 2, 40), ry: fit(r.ry, 2, 40) };
  place(sel); start(); around(c.roi); follow();
}
function drag(node, i, step) { // mouse, pen and finger
  let from = null;
  node.addEventListener('pointerdown', e => {
    if (e.button) return;
    if (i !== null) choose(i);
    start(); around(CELLS[sel].roi);
    from = { x: e.clientX, y: e.clientY, r: CELLS[sel].roi, on: false }; node.setPointerCapture(e.pointerId);
  });
  node.addEventListener('pointermove', e => {
    if (!from) return;
    const k = 192 / $('movie').clientWidth, dx = (e.clientX - from.x) * k, dy = (e.clientY - from.y) * k;
    if (!from.on && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 4) return; // a click, not a drag
    from.on = true; change(step(from.r, dx, dy));
  });
  for (const n of ['pointerup', 'pointercancel']) node.addEventListener(n, () => { from = null; });
  node.addEventListener('keydown', e => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return;
    e.preventDefault(); if (i !== null && sel !== i) choose(i); change(step(CELLS[sel].roi, ...d));
  });
}
const canDrag = 'DecompressionStream' in window && 'PointerEvent' in window && window.znMeasure;
buttons.forEach((b, i) => { b.onclick = () => { if (sel !== i) choose(i); }; if (canDrag) drag(b, i, (r, dx, dy) => ({ ...r, x: r.x + dx, y: r.y + dy })); });
if (canDrag) drag(grip, null, (r, dx, dy) => ({ ...r, rx: r.rx + dx * grip.dataset.x, ry: r.ry + dy * grip.dataset.y })); else grip.hidden = true;
function el(p, name, at, text) { const e = document.createElementNS(NS, name); for (const k in at) e.setAttribute(k, at[k]); if (text) e.textContent = text; p.append(e); return e; }
function plot() {
  const p = $('plot'), W = p.clientWidth, H = p.clientHeight, l = 44, r = 8, t = 24, b = 40, w = W - l - r, h = H - t - b;
  if (w < 50) return;
  p.setAttribute('viewBox', `0 0 ${W} ${H}`); p.replaceChildren();
  const X = s => l + s / 60 * w, Y = v => t + (80 - v) / 88 * h;
  for (const [n, s] of [['A', 20], ['B', 45]]) {
    el(p, 'rect', { x: X(s), y: t, width: X(5) - X(0), height: h, fill: n === 'A' ? '#5a3226' : '#263f6e' });
    el(p, 'text', { x: X(s + 2.5), y: t - 7, 'text-anchor': 'middle' }, n);
  }
  for (const v of [0, 20, 40, 60, 80]) { el(p, 'line', { x1: l, x2: W - r, y1: Y(v), y2: Y(v), stroke: '#2c3442' }); el(p, 'text', { x: l - 8, y: Y(v) + 4, 'text-anchor': 'end' }, String(v)); }
  for (const s of [0, 20, 40, 60]) el(p, 'text', { x: X(s), y: H - b + 18, 'text-anchor': s === 60 ? 'end' : 'middle' }, String(s));
  el(p, 'text', { x: l, y: H - 4 }, 'Time (s)'); el(p, 'text', { x: 0, y: 12 }, '\\u0394F/F0 (%)');
  el(p, 'clipPath', { id: 'inside' }).append(el(p, 'rect', { x: l, y: t, width: w, height: h }));
  const far = v => Math.max(-400, Math.min(800, v)); // the clip path hides what does not fit
  const line = (i, at, v = CELLS[i].v) => { if (v.every(Number.isFinite)) el(p, 'polyline', { points: v.map((v, k) => X(k / 2).toFixed(1) + ',' + Y(far(v)).toFixed(1)).join(' '), fill: 'none', 'stroke-linejoin': 'round', 'clip-path': 'url(#inside)', ...at }); };
  CELLS.forEach((c, i) => { if (i !== sel) line(i, { stroke: '#596579', 'stroke-width': 1 }); });
  const now = CELLS[sel].now; if (now) line(sel, { stroke: '#8494ab', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }); // before it was moved
  line(sel, { stroke: COLORS[sel], 'stroke-width': 3 }, now ? now.curve : undefined);
  el(p, 'line', { id: 'head', y1: t, y2: t + h, stroke: '#fff', 'stroke-opacity': .7, 'data-l': l, 'data-w': w });
  show();
}
const setPlay = on => { playing = on; $('pp').textContent = on ? 'Pause' : 'Play'; };
$('pp').onclick = () => setPlay(!playing);
$('t').oninput = e => { setPlay(false); frame = +e.target.value; show(); };
function tick(now) { if (playing && seen && shown === 'calcium' && now - last > 120) { last = now; frame = (frame + 1) % 60; show(); } requestAnimationFrame(tick); }
const size = new ResizeObserver(plot); size.observe($('plot'));
const view = new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; }); view.observe($('movie'));
CELLS.forEach((c, i) => place(i)); choose(0); setPlay(!matchMedia('(prefers-reduced-motion: reduce)').matches); requestAnimationFrame(tick);

/* counting: the program's own add-on runs here, in cells.js, on a computed image in cells.bin */
let pixels = null, checked = false, wait = false;
function count() {
  wait = false; if (!pixels) return;
  const level = +$('cut').value, r = window.positiveCells({ params: { cells: 'Nuclei found in a stain', nuc: 0, sigma: 1.5, small: 50, a: 1, cut: 'Typed value', level, two: false, bg: 'Darkest 2% of the image' }, image: { width: 300, height: 300 }, pixels, regions: [] });
  const [, n, all, pct] = r.tables[0].rows[0], im = r.images[0].data, out = new ImageData(300, 300);
  for (let i = 0; i < 90000; i++) { for (let k = 0; k < 3; k++) out.data[4 * i + k] = im[3 * i + k]; out.data[4 * i + 3] = 255; }
  $('cc').getContext('2d').putImageData(out, 0, 0);
  $('cutv').textContent = level; $('cn').textContent = n + ' of ' + all; $('cp').textContent = Math.round(pct) + '%';
  if (checked) {
    let miss = 0, extra = 0;
    for (const c of r.tables[1].rows) { // the computed cell whose center is nearest
      let best = null, d = 1e9;
      for (const t of window.cellTruth) { const q = Math.hypot(t[0] - c[1], t[1] - c[2]); if (q < d) { d = q; best = t; } }
      if (best[2] && c[5] === 'no') miss++; if (!best[2] && c[5] === 'yes') extra++;
    }
    const true_ = window.cellTruth.filter(t => t[2]).length, s = [miss && miss + ' of them missed', extra && extra + (extra > 1 ? ' others' : ' other') + ' counted by mistake'].filter(Boolean).join(', ');
    $('cnote').textContent = true_ + ' cells carry the marker. At this cutoff: ' + s + '. No cutoff gets every cell right. With your own images, take it from a control and use the same one for all of them.';
  }
  const p = $('cplot'), W = p.clientWidth, H = p.clientHeight, l = 44, b = 24, t = 22, h = H - t - b, w = W - l - 8; if (w < 50) return;
  const v = r.plots[0].series[0].y, X = i => l + (i + .5) / v.length * w, Y = q => t + h - Math.min(q, 750) / 750 * h;
  p.setAttribute('viewBox', `0 0 ${W} ${H}`); p.replaceChildren();
  for (const q of [0, 250, 500, 750]) { el(p, 'line', { x1: l, x2: W - 8, y1: Y(q), y2: Y(q), stroke: '#2c3442' }); el(p, 'text', { x: l - 8, y: Y(q) + 4, 'text-anchor': 'end' }, String(q)); }
  el(p, 'text', { x: 0, y: 11 }, 'Brightness of the marker, minus background'); el(p, 'text', { x: l, y: H - 4 }, 'Every cell, from dim to bright');
  v.forEach((q, i) => el(p, 'circle', { cx: X(i), cy: Y(q), r: 4, fill: q > level ? '#23d17c' : '#7f9cff' }));
  el(p, 'line', { x1: l, x2: W - 8, y1: Y(level), y2: Y(level), stroke: '#fff', 'stroke-width': 2, 'stroke-dasharray': '6 5' });
}
const later = () => { if (!wait) { wait = true; requestAnimationFrame(count); } };
$('cut').oninput = later; $('check').onclick = () => { checked = true; count(); };
let loading = false;
async function load() {
  if (pixels || loading) return later();
  loading = true;
  try {
    const code = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'cells.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    const [data] = await Promise.all([fetch('cells.bin').then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }), code]);
    pixels = [new Uint16Array(data, 0, 90000), new Uint16Array(data, 180000, 90000)]; count();
  } catch { $('cnote').textContent = 'The demo could not be loaded. Please reload the page.'; }
  loading = false;
}
const size2 = new ResizeObserver(later); size2.observe($('cplot'));

/* 3D: the functions of the program's 3D view (view3d.js), on a computed stack */
const c3 = $('c3'), pic3 = c3.getContext('2d'), still3 = matchMedia('(prefers-reduced-motion:reduce)').matches;
let v3 = null, busy3 = false, off3 = true, told3 = false, dirty3 = false, drawing3 = false, turn3 = 0, last3 = 0, held3 = null, bars3 = null, drawn3 = 0, slow3 = 0;
const say3 = t => { $('s3').textContent = t; };
const mono = n => Math.round(n / 1000) * 1000;
async function draw3() {
  if (drawing3 || !v3 || shown !== '3d') return;
  drawing3 = true;
  try {
    while (dirty3 && shown === '3d') {
      dirty3 = false;
      const W = Math.min(640, Math.round(c3.clientWidth * Math.min(2, devicePixelRatio || 1))), moving = (turn3 > 0 || held3) && slow3 > 2, t0 = performance.now(); // coarser while turning only where the graphics card is slow
      if (!W) break;
      if (!v3.V3.on || !await v3.v3Render(W, W, { R: v3.V3.R, um: 131 / W, px: 0, py: 0 }, !!moving)) { say3('The graphics card stopped. Please reload the page.'); v3 = null; break; }
      if (!moving && drawn3++ && performance.now() - t0 > 45) slow3++; // the first picture also builds the shader
      if (c3.width !== W) c3.width = c3.height = W;
      pic3.drawImage(v3.V3.gl.canvas, 0, 0);
    }
  } finally { drawing3 = false; }
}
const again3 = () => { dirty3 = true; draw3(); };
const seen3 = new IntersectionObserver(e => { off3 = !e[e.length - 1].isIntersecting; }); seen3.observe(c3);
function spin3(now) { // one slow turn by itself, until someone takes over
  if (!turn3 || !v3) return;
  const d = Math.min(.05, (now - last3) / 1000 || 0) * .45; last3 = now;
  if (shown === '3d' && !off3 && !held3) { turn3 = Math.max(0, turn3 - d); v3.V3.R = v3.v3Mul(v3.V3.R, v3.v3Ry(d)); again3(); }
  if (turn3) requestAnimationFrame(spin3);
}
const start3 = () => { if (still3) return; const go = !turn3; turn3 = 2 * Math.PI; if (go) { last3 = 0; requestAnimationFrame(spin3); } };
const rotate3 = (dx, dy) => { turn3 = 0; v3.V3.R = v3.v3Mul(v3.v3Mul(v3.v3Rx(dy * .008), v3.v3Ry(dx * .008)), v3.V3.R); again3(); };
c3.onpointerdown = e => { if (!v3 || e.button) return; held3 = [e.clientX, e.clientY]; c3.setPointerCapture(e.pointerId); };
c3.onpointermove = e => { if (!held3 || !v3) return; const [x, y] = held3; held3 = [e.clientX, e.clientY]; if (e.clientX !== x || e.clientY !== y) rotate3(e.clientX - x, e.clientY - y); };
c3.onpointerup = c3.onpointercancel = () => { if (held3) { held3 = null; again3(); } };
c3.onkeydown = e => { const d = { ArrowLeft: [-14, 0], ArrowRight: [14, 0], ArrowUp: [0, -14], ArrowDown: [0, 14] }[e.key]; if (d && v3) { e.preventDefault(); rotate3(...d); } };
function plot3() { // how many bright voxels have which color ratio; the hidden range is marked
  const g = $('plot3'), W = g.clientWidth, H = g.clientHeight; if (!W || !v3) return;
  const V = v3.G3.afv, n = 60, l = 8, r = 8, t = 22, b = 40;
  if (!bars3) {
    bars3 = new Float64Array(n);
    for (let i = 0; i < V.A.length; i++) { const p = V.A[i] - V.ba, q = V.B[i] - V.bb; if (Math.max(p, q) < V.top * .25) continue; const x = Math.log2(Math.max(p, V.eps) / Math.max(q, V.eps)); bars3[Math.max(0, Math.min(n - 1, Math.floor((x + 6) * 5)))]++; }
  }
  const X = v => l + (v + 6) / 12 * (W - l - r), top = Math.log10(Math.max(...bars3) + 1), Y = v => H - b - Math.log10(v + 1) / top * (H - b - t), on = !!v3.G3.af, lo = ratio3 - v3.G3.afw, hi = ratio3 + v3.G3.afw;
  let o = on ? `<rect x="${X(lo)}" y="${t}" width="${X(hi) - X(lo)}" height="${H - b - t}" fill="#6ea3ff" opacity=".28"/>` : '';
  bars3.forEach((v, i) => { if (v) o += `<rect x="${X(i / 5 - 6) + .5}" y="${Y(v)}" width="${Math.max(1, (W - l - r) / n - 1)}" height="${H - b - Y(v)}" fill="${i < 22 ? '#e86be0' : i > 38 ? '#5fd35f' : '#c9ced8'}"/>`; });
  o += `<path d="M${l} ${H - b}H${W - r}" stroke="#5a6a84"/>`;
  for (const [v, s] of [[-4, '1:16'], [-2, '1:4'], [0, '1:1'], [2, '4:1'], [4, '16:1']]) o += `<text x="${X(v)}" y="${H - b + 16}" text-anchor="middle">${s}</text>`;
  o += `<text x="${X(-4)}" y="13" text-anchor="middle">nuclei</text><text x="${X(ratio3)}" y="13" text-anchor="middle">${on ? 'scales, hidden' : 'scales'}</text><text x="${X(4.3)}" y="13" text-anchor="middle">cells</text><text x="${W / 2}" y="${H - 6}" text-anchor="middle">Bright voxels by green to magenta ratio (log scale)</text>`;
  g.innerHTML = o;
}
let ratio3 = 0, volume3 = 0;
function tell3() {
  const on = !!v3.G3.af, n = $('n3'), k = $('only3');
  $('hide3').textContent = on ? 'Bring it back' : 'Hide autofluorescence'; $('hide3').setAttribute('aria-pressed', on);
  k.disabled = !on; k.checked = v3.G3.afshow; $('m3').textContent = on ? mono(volume3).toLocaleString('en-US') : '0';
  if (!on) n.textContent = 'The scales glow in both channels and cover what is inside.';
  else if (told3) n.textContent = 'Seven green cells, and 16 magenta nuclei. Only the view changes: nothing is subtracted from the image.';
  else { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn2'; b.textContent = 'Check my count'; b.onclick = () => { told3 = true; tell3(); }; n.replaceChildren(b); }
  plot3();
}
$('hide3').onclick = async () => {
  if (!v3 || busy3) return; busy3 = true;
  try { if (v3.G3.af) await v3.g3AFOff(); else { await v3.g3AF(); if (turn3 || !touched3) start3(); } tell3(); again3(); } finally { busy3 = false; }
};
let touched3 = false; c3.addEventListener('pointerdown', () => { touched3 = true; });
$('only3').onchange = e => { if (!v3 || !v3.G3.af) return; v3.G3.afshow = e.target.checked; v3.g3State(); again3(); };
async function load3() {
  if (v3) { plot3(); return again3(); }
  if (busy3) return;
  busy3 = true; say3('Loading the stack…');
  try {
    const code = window.view3d ? 0 : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'view3d.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    const [data] = await Promise.all([fetch('stack.bin').then(r => { if (!r.ok) throw Error(r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }), code]);
    const p = window.view3d, V = p.V3; p.use(new Uint8Array(data));
    Object.assign(V, { on: true, win: { 0: {}, 1: {} }, mode: 'vol', shade: true, dens: 62, R: p.v3Mul(p.v3Rx(-.12), p.v3Ry(.3)) }); Object.assign(p.G3, { afa: 0, afb: 1 });
    try { V.gl || await p.v3Load(); } catch (e) { say3('This browser cannot show 3D graphics. The program itself can.'); return; }
    await p.g3AF(); ratio3 = p.G3.afr; volume3 = p.G3.afum; await p.g3AFOff(); // measured once for the diagram, then shown as recorded
    v3 = p; say3(''); $('hide3').disabled = false; tell3(); start3(); again3();
  } catch { say3('The demo could not be loaded. Please reload the page.'); }
  finally { busy3 = false; }
}
new ResizeObserver(() => { if (v3 && shown === '3d') { plot3(); again3(); } }).observe($('plot3'));

/* choose a demo; each has its own link to share */
const SITE = 'https://shenxicao.github.io/zn-viewer/', demos = ['calcium', '3d', 'cells'];
function open(d, link) {
  shown = d;
  for (const k of demos) { $(k).hidden = k !== d; $('pick-' + k).setAttribute('aria-selected', k === d); $('pick-' + k).tabIndex = k === d ? 0 : -1; }
  if (d === 'cells') load(); else if (d === '3d') load3(); else plot();
  if (link) history.replaceState(null, '', '#' + d);
}
document.querySelector('.pick').hidden = false;
demos.forEach((d, i) => { const b = $('pick-' + d); b.onclick = () => open(d, true); b.onkeydown = e => { const s = { ArrowRight: 1, ArrowLeft: 2 }[e.key]; if (s) { const n = demos[(i + s) % 3]; open(n, true); $('pick-' + n).focus(); } }; });
const fromLink = () => { const d = location.hash.slice(1); if (demos.includes(d)) { open(d); $('demo').scrollIntoView({ block: 'nearest' }); } };
open('calcium'); fromLink(); addEventListener('hashchange', fromLink);
async function copy(button, url) {
  const old = button.dataset.t || (button.dataset.t = button.textContent);
  try { await navigator.clipboard.writeText(url); button.textContent = 'Link copied'; setTimeout(() => { button.textContent = old; }, 2500); }
  catch { prompt('Copy this link:', url); }
}
$('copydemo').hidden = false; $('copydemo').onclick = e => copy(e.currentTarget, SITE + (shown === 'calcium' ? '#calcium' : shown + '/'));

/* download: offer the visitor's own system first, then show its steps */
const ua = navigator.userAgent, phone = /iPhone|iPad|Android/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const os = phone ? '' : /Windows/.test(ua) ? 'win' : /Macintosh/.test(ua) ? 'mac' : /Linux/.test(ua) ? 'linux' : '';
const names = { mac: ['Download for Mac', 'Apple silicon (M1 or newer)', 'Intel Mac, or another system?'], win: ['Download for Windows', 'Windows 10 or 11', 'Not tested on a real PC yet. Another system?'], linux: ['Download for Linux', 'AppImage', 'Not tested on a real computer yet. Another system?'] };
const tabs = ['mac', 'win', 'linux'];
function steps(o) { for (const k of tabs) { $('os-' + k).hidden = k !== o; const b = $('tab-' + k); b.setAttribute('aria-selected', k === o); b.tabIndex = k === o ? 0 : -1; } }
document.querySelector('.tabs').hidden = false; steps(os || 'mac');
tabs.forEach((k, i) => { const b = $('tab-' + k); b.onclick = () => steps(k); b.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: 2 }[e.key]; if (d) { const n = tabs[(i + d) % 3]; steps(n); $('tab-' + n).focus(); } }; });
const started = o => { steps(o); $('started').hidden = false; setTimeout(() => $('started').scrollIntoView({ block: 'start' }), 600); };
document.querySelectorAll('#files a').forEach(a => a.addEventListener('click', () => started(a.dataset.os)));
if (os) {
  const file = document.querySelector(`#files a[data-os=${os}]`), g = $('get'), small = document.createElement('small'), more = document.createElement('a');
  file.classList.add('main'); g.href = file.href; small.textContent = names[os][1]; g.replaceChildren(names[os][0], small);
  g.addEventListener('click', () => started(os));
  more.href = '#download'; more.textContent = 'All downloads'; $('getnote').replaceChildren(names[os][2] + ' ', more);
} else if (phone) {
  const g = $('get'); g.textContent = 'Try the demo'; g.href = '#demo'; $('copy').hidden = false; $('copy').onclick = e => copy(e.currentTarget, SITE);
  $('getnote').textContent = 'The program runs on Mac, Windows and Linux. Send yourself the link and open it there.';
}
}
''')
