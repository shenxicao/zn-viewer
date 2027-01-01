// Small demo and download helper. The curves were measured in examples/cells_movie.tif, with the
// regions saved beside it; "a" and "b" are the values that ZN Viewer shows in its response table.
{
const CELLS = [{"n":"cell 1","x":59.7,"y":38.5,"r":7,"a":71.24,"b":64.22,"v":[0.5,0.6,-0.2,1.1,1.7,-0.4,0.8,0.7,-0.3,-0.7,-1.8,-0.7,0.6,-0.3,-0.5,-0.6,-1.3,-0.9,1.1,-0.2,1.0,-1.6,1.0,0.1,0.1,-0.3,1.2,0.3,0.3,-1.0,-0.1,-0.8,-0.6,0.4,1.4,0.6,0.6,-1.1,-0.1,-0.3,1.0,48.4,68.0,70.3,71.2,66.5,61.3,55.5,50.8,45.5,40.7,38.0,34.9,29.8,28.5,25.0,22.0,21.3,18.5,16.1,14.7,14.8,12.1,11.3,11.8,8.8,8.3,7.6,6.8,6.4,4.6,5.3,4.8,4.8,3.2,3.2,3.9,3.4,3.0,2.1,3.0,3.7,0.5,4.6,1.5,0.9,0.8,0.5,0.6,1.1,0.8,47.3,64.0,67.0,66.4,63.8,58.9,51.3,49.7,43.5,38.0,37.1,32.7,29.4,26.7,23.9,21.4,20.0,18.0,15.4,15.5,13.9,12.7,10.8,9.7,8.3,5.8,7.9,7.7,7.4]},{"n":"cell 2","x":108,"y":138.7,"r":7,"a":73.53,"b":51.5,"v":[0.4,0.0,0.1,1.2,0.9,0.1,0.9,0.7,0.6,0.8,-0.5,0.3,-1.6,1.1,0.7,-0.9,-1.3,-1.2,-1.0,0.5,-0.0,-0.8,0.2,0.4,0.8,0.3,-0.0,0.5,-0.6,-0.7,-0.4,0.4,0.1,-0.5,0.7,0.6,-0.1,-1.1,0.2,0.1,-1.0,50.0,70.4,73.5,73.4,70.1,64.8,59.8,51.6,48.3,43.9,40.0,36.0,33.2,29.5,27.2,24.0,21.4,21.3,18.0,16.2,13.3,13.8,11.7,10.0,9.2,8.9,8.8,7.1,6.6,5.1,6.1,4.4,4.0,4.3,4.2,3.5,3.0,3.1,2.0,3.1,2.4,0.9,2.2,1.4,1.1,1.3,1.1,2.1,2.0,1.3,39.2,51.3,52.8,54.1,51.2,46.5,42.2,38.4,34.5,32.3,28.8,25.8,24.7,19.9,18.8,19.0,14.8,15.2,12.5,11.3,10.3,10.0,9.0,7.2,6.0,5.4,5.9,5.4,5.3]},{"n":"cell 3","x":48.9,"y":93.6,"r":7,"a":72.26,"b":58.24,"v":[0.3,-0.8,0.7,0.8,-0.5,0.5,1.3,0.2,-0.0,-0.0,0.8,0.8,0.6,-0.5,1.0,-0.2,0.5,0.2,0.5,0.3,-0.1,-0.5,0.9,-0.3,1.2,0.2,-0.2,0.7,-0.1,-0.3,-0.6,-0.0,-0.6,0.6,0.4,0.0,0.9,-0.7,-0.3,0.3,0.7,47.9,67.7,72.3,71.1,66.5,62.2,56.0,50.5,47.7,42.1,37.2,34.8,31.7,29.1,25.5,23.2,20.2,19.0,17.8,14.7,14.6,11.5,12.0,11.3,10.4,8.3,7.4,7.7,6.3,4.9,4.0,4.7,3.9,3.7,3.4,2.9,2.8,2.1,1.5,2.4,2.7,1.3,1.2,1.4,1.0,1.3,1.3,0.8,1.3,1.2,41.3,57.2,60.6,59.7,57.1,52.1,48.2,44.2,38.7,35.9,33.4,30.5,26.7,25.0,22.9,19.7,18.4,17.0,14.0,13.6,12.2,10.7,9.6,9.3,7.8,6.2,6.1,6.8,5.8]},{"n":"cell 4","x":42.4,"y":129.3,"r":7,"a":30.99,"b":61.12,"v":[-0.6,-0.3,0.2,-0.4,-0.4,0.1,0.1,-0.3,-0.1,0.1,0.3,0.1,-1.6,-0.6,-0.8,-1.2,-0.9,0.7,0.6,-0.4,-0.6,-0.3,0.7,-1.0,-0.4,-0.6,0.9,-0.3,-2.0,-0.1,0.7,-0.9,1.0,0.5,0.0,-0.4,-0.4,-0.6,0.1,-0.1,0.2,21.3,29.0,31.0,30.0,30.4,26.3,25.2,21.8,20.8,18.7,16.9,14.9,14.5,13.6,11.8,10.7,9.1,7.5,6.5,6.6,7.1,5.7,5.2,4.5,4.0,3.9,2.9,2.8,3.2,0.8,2.7,0.4,0.7,1.2,1.7,1.1,1.4,-0.5,1.2,1.1,1.2,1.2,0.4,0.3,0.4,0.8,0.4,0.2,1.5,-1.1,41.9,59.5,60.9,62.3,58.0,53.4,49.2,44.7,40.9,35.9,33.5,30.5,27.0,23.9,23.3,19.5,16.5,17.0,15.5,13.7,11.2,11.8,9.3,8.8,7.5,6.0,5.8,5.5,6.7]},{"n":"cell 5","x":98.8,"y":81.3,"r":7,"a":1.49,"b":1.25,"v":[0.1,-0.6,0.3,-0.3,0.7,0.2,-0.3,0.8,-1.0,0.5,-0.7,0.5,0.8,-1.5,0.0,-0.3,0.4,0.2,-0.0,0.2,-0.8,-1.3,-0.5,0.4,0.4,-0.1,0.8,0.4,-0.7,-0.2,0.9,-0.7,1.2,-0.3,0.8,0.3,0.4,-0.6,-1.1,-0.8,-0.5,1.5,-0.5,-0.8,-0.2,0.0,0.1,-1.0,-0.5,0.1,-1.0,0.1,-0.9,-0.0,0.3,0.3,0.3,-0.8,0.6,-0.5,-0.4,-0.0,-0.7,-1.1,1.3,0.9,-1.5,0.3,0.1,-0.6,-1.0,-0.4,-0.1,-0.5,0.4,0.1,-1.0,-0.1,-0.5,0.9,-0.1,-0.3,0.4,-0.1,-0.5,-0.3,0.4,-0.2,-0.1,-0.0,0.8,0.8,-0.3,-0.2,-0.3,0.6,0.1,-0.6,0.1,0.9,-0.4,-0.1,1.2,-0.0,-0.4,0.2,0.1,-0.2,-0.8,-0.8,-0.2,0.4,-1.1,-0.1,0.3,-1.2,0.2,-0.9,0.2,-0.3]},{"n":"cell 6","x":160.4,"y":129.8,"r":7,"a":43.18,"b":44.17,"v":[-0.4,-0.4,-0.4,1.0,-1.0,0.9,0.8,0.6,0.1,-0.9,1.0,0.2,0.2,-0.3,0.1,-0.5,-0.2,-0.0,0.7,0.1,-0.4,0.3,0.2,1.6,1.8,-0.2,0.4,0.2,-0.1,1.0,-0.4,-0.2,-0.6,0.2,0.9,0.9,1.0,-1.1,-0.7,0.2,0.5,30.3,41.0,43.0,43.2,41.9,38.5,35.4,31.0,28.7,26.6,23.1,21.6,18.7,17.8,16.6,13.9,12.2,12.3,11.2,9.0,9.8,8.4,7.7,7.8,6.5,4.8,4.8,4.8,3.8,3.1,3.7,4.1,3.9,3.5,2.3,2.1,1.1,1.9,1.6,1.6,2.6,0.9,1.8,0.9,0.9,0.9,0.9,1.3,1.5,2.3,33.4,43.1,46.1,45.4,43.6,40.3,35.2,33.6,31.6,27.8,24.4,24.1,20.2,18.2,17.0,14.5,13.2,13.5,10.8,9.8,8.2,9.5,8.5,5.8,6.1,5.6,5.1,4.0,4.4]},{"n":"cell 7","x":162.8,"y":26.7,"r":7,"a":38.11,"b":56.95,"v":[-1.1,0.5,-0.1,0.2,-0.2,0.0,0.9,0.3,1.1,-0.3,0.0,-0.3,0.3,-0.1,0.5,0.0,-1.2,0.6,0.4,1.7,-0.8,-0.6,-0.1,0.3,-0.2,-0.4,-0.2,0.3,1.3,0.4,-0.5,-1.4,0.8,0.5,1.5,-0.2,0.7,-1.0,-0.1,-0.2,0.1,25.5,35.8,38.1,37.0,35.8,32.4,29.2,27.2,25.3,22.0,20.1,18.5,16.5,14.8,14.2,12.1,11.6,10.1,9.4,7.8,8.6,6.6,4.5,6.8,5.8,4.4,4.8,3.8,3.9,2.0,3.0,1.9,1.5,1.6,2.4,2.0,2.0,2.1,0.5,0.9,1.1,0.8,1.3,-0.3,1.3,0.1,-0.1,0.5,1.5,0.8,39.0,54.9,58.1,58.0,54.7,49.8,45.0,41.2,38.5,34.5,31.0,28.3,26.2,22.0,21.6,18.3,16.7,15.7,13.4,13.3,10.9,10.4,9.5,9.4,7.2,7.1,6.5,5.8,4.5]},{"n":"cell 8","x":134.8,"y":92.5,"r":7,"a":37.69,"b":59.43,"v":[0.0,-0.1,-0.5,-1.8,0.1,0.7,1.2,-0.2,0.1,0.3,0.5,0.8,0.6,-0.2,0.8,-1.5,0.7,0.1,0.8,0.8,-0.6,0.4,0.5,0.2,1.1,0.4,1.2,0.9,-0.5,0.9,0.1,-1.1,0.9,0.7,0.3,-0.3,1.1,-0.6,-0.3,-0.8,0.9,25.5,34.2,37.7,37.7,34.8,31.6,30.4,27.7,22.8,20.2,21.6,19.0,17.3,14.7,14.7,11.9,12.1,9.7,9.4,8.5,7.0,6.2,6.3,6.1,5.2,3.6,4.1,3.0,4.7,2.0,3.4,2.0,1.9,3.6,2.2,2.6,2.1,0.8,1.1,1.1,1.8,2.0,1.1,0.6,-0.2,0.4,1.0,-0.3,1.9,2.1,41.5,55.8,60.9,60.6,56.2,52.0,47.4,42.8,39.1,35.2,32.6,31.9,27.3,23.7,22.6,19.1,17.6,17.0,15.2,13.5,12.6,10.9,10.0,8.8,7.5,6.4,6.5,6.5,7.0]},{"n":"cell 9","x":125.5,"y":30.7,"r":7,"a":67.8,"b":68.59,"v":[0.5,0.2,0.8,0.2,0.3,0.4,1.1,1.1,-0.4,0.7,-0.5,0.6,0.8,0.9,0.2,1.1,1.2,0.3,0.8,0.9,-0.5,0.2,-0.4,1.1,-0.2,0.1,0.9,0.8,-0.1,-0.0,0.2,1.0,-0.1,0.4,0.3,-0.1,-0.4,0.5,-1.5,-0.3,0.7,46.6,64.9,67.8,67.5,63.2,58.5,55.0,47.8,44.7,41.0,36.3,34.0,30.1,27.3,25.8,23.3,20.0,17.7,16.4,15.5,14.9,11.7,10.7,10.9,10.4,8.3,8.4,7.2,6.0,5.2,5.2,5.1,4.7,5.2,3.1,3.8,3.4,2.3,2.5,3.4,1.4,2.4,1.8,1.3,2.0,1.8,0.4,1.6,1.6,2.6,49.1,67.6,71.6,70.8,68.2,62.1,57.4,52.1,47.2,41.5,38.9,34.7,31.2,29.2,26.7,23.8,20.7,19.6,16.7,14.9,14.4,14.1,12.4,10.2,10.0,9.2,7.2,8.5,7.3]}];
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
  const c = CELLS[sel], r = c.roi, say = v => Number.isFinite(v) ? (Math.abs(v) < 1000 ? v.toFixed(1) : Math.round(v)) + '%' : '\u2013', note = $('note');
  $('va').textContent = say(c.now ? c.now.peaks[0] : c.a); $('vb').textContent = say(c.now ? c.now.peaks[1] : c.b);
  if (still(r)) note.textContent = sel === 4 ? 'This is the one: bright, but its signal hardly changes.' : 'Cell ' + (sel + 1) + ' responds to both. Drag or resize its circle.';
  else {
    const back = document.createElement('button'); back.type = 'button'; back.className = 'link'; back.textContent = 'Put it back';
    back.onclick = () => { c.roi = c.home; c.now = null; choose(sel); };
    note.replaceChildren((failed ? 'The movie could not be loaded, so the curve cannot follow.' : !c.now || c.now.of !== r ? 'Loading this part of the movie\u2026' : c.now.f0 < 25 ? 'Hardly any signal here, so \u0394F/F0 means nothing.' : 'Measured now from ' + c.now.n + ' pixels.') + ' ', back);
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
  el(p, 'text', { x: l, y: H - 4 }, 'Time (s)'); el(p, 'text', { x: 0, y: 12 }, '\u0394F/F0 (%)');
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
    $('cnote').textContent = true_ + ' cells carry the marker: ' + (s || 'all found') + '. For your images, take the cutoff from a control.';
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
    const code = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'cells.js?v=f6af20a9'; s.onload = ok; s.onerror = no; document.head.append(s); });
    const [data] = await Promise.all([fetch('cells.bin?v=e5e3b001').then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }), code]);
    pixels = [new Uint16Array(data, 0, 90000), new Uint16Array(data, 180000, 90000)]; count();
  } catch { $('cnote').textContent = noDemo(); }
  loading = false;
}
const size2 = new ResizeObserver(later); size2.observe($('cplot'));

/* 3D: the functions of the program's 3D view (view3d.js), on a computed stack */
const c3 = $('c3'), pic3 = c3.getContext('2d'), still3 = matchMedia('(prefers-reduced-motion:reduce)').matches;
let v3 = null, busy3 = false, off3 = true, told3 = false, dirty3 = false, drawing3 = false, turn3 = 0, last3 = 0, held3 = null, bars3 = null, drawn3 = 0, slow3 = 0;
const say3 = t => { $('s3').textContent = t; };
const mono = n => Math.round(n / 1000) * 1000;
let hid3 = false, alone3 = false, line3 = Promise.resolve(), bad3 = 0, wait3 = 0, fine3 = 1, tries3 = 0; // what the visitor chose is kept here, so that it outlives the graphics card
const one3 = f => { const r = line3.then(f); line3 = r.catch(() => {}); return r; }; // one job at a time: hiding must not change the stack while a picture is being drawn from it
const watch3 = V => V.gl.canvas.addEventListener('webglcontextlost', () => { if (v3) setTimeout(again3); }, { once: true }); // bring it back at once, also when nothing moves
const alive3 = () => { const V = v3.V3; return V.on && V.gl && V.vol && !V.gl.isContextLost(); };
async function ready3() { // after the graphics card dropped the view: a new one with the same angle, switch and tick
  if (alive3()) return;
  const V = v3.V3, G = v3.G3; if (V.gl) throw Error('lost'); // the browser has not reported the loss yet
  V.on = true; V.vol = null; await v3.g3AFOff(); Object.assign(G, { afa: 0, afb: 1 });
  if (!await v3.v3Load() || !alive3()) throw Error('lost');
  watch3(V);
  if (hid3) { await v3.g3AF(); if (alone3) { G.afshow = true; v3.g3State(); } }
}
function retry3() { // the last picture stays; try again soon, then less often
  const ms = Math.min(20000, 250 * 2 ** tries3++); if (tries3 > 3) say3(tries3 > 6 ? 'The browser has paused 3D graphics. The view comes back once it allows them again.' : 'Restarting the 3D view…');
  dirty3 = true; clearTimeout(wait3); wait3 = setTimeout(() => { wait3 = 0; draw3(); }, ms);
}
async function frame3() {
  const moving = turn3 > 0 || !!held3, W = Math.round(Math.min(640, c3.clientWidth * Math.min(2, devicePixelRatio || 1)) * (moving ? fine3 : 1));
  if (!W) return true;
  let ok = false, had = false; const coarse = moving && slow3 > 2; // coarser while turning only where the graphics card is slow
  try {
    await ready3(); had = true; const t0 = performance.now();
    ok = await v3.v3Render(W, W, { R: v3.V3.R, um: 131 / W, px: 0, py: 0 }, coarse) && alive3();
    const ms = performance.now() - t0;
    if (ok && drawn3++ && ms > 45) { if (!coarse) slow3++; else fine3 = Math.max(.5, fine3 * .9); } // the first picture also builds the shader
  } catch { ok = false; }
  if (ok) { bad3 = tries3 = 0; say3(''); if (c3.width !== W) c3.width = c3.height = W; pic3.drawImage(v3.V3.gl.canvas, 0, 0); return true; }
  if (had && !alive3()) { slow3 = 3; fine3 = Math.max(.5, fine3 * .8); } // lost while drawing: ask less of it from now on
  else if (++bad3 > 2 && v3.V3.gl) { bad3 = 0; v3.V3.gl.getExtension('WEBGL_lose_context')?.loseContext(); } // errors that stay: start afresh
  return false;
}
async function draw3() {
  if (drawing3 || wait3 || !v3 || shown !== '3d' || off3 || document.hidden) return;
  drawing3 = true;
  try { while (dirty3 && shown === '3d' && !off3) { dirty3 = false; if (!await one3(frame3)) { retry3(); break; } } }
  finally { drawing3 = false; }
}
const again3 = () => { dirty3 = true; draw3(); };
const seen3 = new IntersectionObserver(e => { off3 = !e[e.length - 1].isIntersecting; if (!off3 && dirty3) draw3(); }); seen3.observe(c3);
document.addEventListener('visibilitychange', () => { if (!document.hidden && v3) { clearTimeout(wait3); wait3 = tries3 = 0; again3(); } }); // back from another tab or from sleep
function spin3(now) { // one slow turn by itself, until someone takes over
  if (!turn3 || !v3) return;
  if (now - last3 < 30) return requestAnimationFrame(spin3); // 30 pictures a second are enough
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
  const X = v => l + (v + 6) / 12 * (W - l - r), top = Math.log10(Math.max(...bars3) + 1), Y = v => H - b - Math.log10(v + 1) / top * (H - b - t), on = hid3, lo = ratio3 - v3.G3.afw, hi = ratio3 + v3.G3.afw;
  let o = on ? `<rect x="${X(lo)}" y="${t}" width="${X(hi) - X(lo)}" height="${H - b - t}" fill="#6ea3ff" opacity=".28"/>` : '';
  bars3.forEach((v, i) => { if (v) o += `<rect x="${X(i / 5 - 6) + .5}" y="${Y(v)}" width="${Math.max(1, (W - l - r) / n - 1)}" height="${H - b - Y(v)}" fill="${i < 22 ? '#e86be0' : i > 38 ? '#5fd35f' : '#c9ced8'}"/>`; });
  o += `<path d="M${l} ${H - b}H${W - r}" stroke="#5a6a84"/>`;
  for (const [v, s] of [[-4, '1:16'], [-2, '1:4'], [0, '1:1'], [2, '4:1'], [4, '16:1']]) o += `<text x="${X(v)}" y="${H - b + 16}" text-anchor="middle">${s}</text>`;
  o += `<text x="${X(-4)}" y="13" text-anchor="middle">nuclei</text><text x="${X(ratio3)}" y="13" text-anchor="middle">${on ? 'scales, hidden' : 'scales'}</text><text x="${X(4.3)}" y="13" text-anchor="middle">cells</text><text x="${W / 2}" y="${H - 6}" text-anchor="middle">Bright voxels by green to magenta ratio (log scale)</text>`;
  g.innerHTML = o;
}
let ratio3 = 0, volume3 = 0;
function tell3() {
  const on = hid3, n = $('n3'), k = $('only3');
  $('hide3').textContent = on ? 'Bring it back' : 'Hide autofluorescence'; $('hide3').setAttribute('aria-pressed', on);
  k.disabled = !on; k.checked = alone3; $('m3').textContent = on ? mono(volume3).toLocaleString('en-US') : '0';
  if (!on) n.textContent = 'The scales glow in both channels.';
  else if (told3) n.textContent = '7 green cells. Only the view changed, not the image.';
  else { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn2'; b.textContent = 'Check my count'; b.onclick = () => { told3 = true; tell3(); }; n.replaceChildren(b); }
  plot3();
}
$('hide3').onclick = async () => {
  if (!v3 || busy3) return; busy3 = true;
  hid3 = !hid3; alone3 = false;
  try { await one3(async () => { if (alive3()) await (hid3 ? v3.g3AF() : v3.g3AFOff()); }); } catch {} // if the card is gone, the next picture brings it back as chosen
  finally { busy3 = false; }
  if (hid3 && (turn3 || !touched3)) start3(); tell3(); again3();
};
let touched3 = false; c3.addEventListener('pointerdown', () => { touched3 = true; });
$('only3').onchange = e => { if (!v3 || !hid3) return; alone3 = e.target.checked; one3(() => { if (alive3() && v3.G3.af) { v3.G3.afshow = alone3; v3.g3State(); } }).catch(() => {}); again3(); };
async function load3() {
  if (v3) { plot3(); return again3(); }
  if (busy3) return;
  busy3 = true; say3('Loading the stack…');
  try {
    const code = window.view3d ? 0 : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'view3d.js?v=053a037d'; s.onload = ok; s.onerror = no; document.head.append(s); });
    const [data] = await Promise.all([fetch('stack.bin?v=c8ea8ca0').then(r => { if (!r.ok) throw Error(r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }), code]);
    const p = window.view3d, V = p.V3; p.use(new Uint8Array(data));
    Object.assign(V, { on: true, win: { 0: {}, 1: {} }, mode: 'vol', shade: true, dens: 62, R: p.v3Mul(p.v3Rx(-.12), p.v3Ry(.3)) }); Object.assign(p.G3, { afa: 0, afb: 1 });
    for (let k = 0; ; k++) {
      try {
        V.on = true; if (!await p.v3Load()) throw Error('lost');
        await p.g3AF(); ratio3 = p.G3.afr; volume3 = p.G3.afum; await p.g3AFOff(); // measured once for the diagram, then shown as recorded
        if (!V.gl || V.gl.isContextLost()) throw Error('lost'); break;
      } catch { if (k > 3) { say3('This browser cannot show 3D graphics. The program itself can.'); return; } await new Promise(r => setTimeout(r, 200 * 2 ** k)); Object.assign(p.G3, { afa: 0, afb: 1 }); }
    }
    v3 = p; watch3(V); say3(''); $('hide3').disabled = false; tell3(); start3(); again3();
  } catch { say3(noDemo()); }
  finally { busy3 = false; }
}
new ResizeObserver(() => { if (v3 && shown === '3d') { plot3(); again3(); } }).observe($('plot3'));

const noDemo = () => window.DecompressionStream ? 'The demo could not be loaded. Please reload the page.' : 'This browser is too old for the demo. Please update it, or use Chrome, Edge, Firefox or Safari 16.4 or newer.';
/* tracking: the functions with which the program follows a cell (track.js), on a computed movie */
const ct = $('ct'), picT = ct.getContext('2d'), cl = $('cl'), picL = cl.getContext('2d'), TN = 240, TT = 60, TB = 48, UM = .5;
let film = null, frames = [], box = null, path = null, atT = 0, runT = 0, playT = false, holdT = null, busyT = false, toldT = false, lastT = 0;
const load1 = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
const poseT = t => path && path[t] ? path[t] : box;
function drawT() {
  if (!film || shown !== 'track') return;
  const W = Math.min(720, Math.round(ct.clientWidth * Math.min(2, devicePixelRatio || 1))); if (!W) return;
  if (ct.width !== W) ct.width = ct.height = W;
  const k = W / TN, p = poseT(atT); picT.imageSmoothingEnabled = true; picT.drawImage(frames[atT], 0, 0, W, W);
  if (path) { picT.beginPath(); for (let t = 0; t <= atT && path[t]; t++) picT[t ? 'lineTo' : 'moveTo'](path[t].cx * k, path[t].cy * k); picT.strokeStyle = '#f2b632'; picT.lineWidth = 1.6 * W / 320; picT.stroke(); }
  const side = q => { picT.save(); picT.translate(q.cx * k, q.cy * k); picT.rotate(q.ang * Math.PI / 180); picT.strokeStyle = '#6ea3ff'; picT.lineWidth = 2.2 * W / 320; picT.strokeRect(-TB / 2 * k, -TB / 2 * k, TB * k, TB * k); picT.restore(); };
  side(p);
  const V = 420; if (cl.width !== V) cl.width = cl.height = V; // what is inside the box, upright
  picL.save(); picL.fillStyle = '#000'; picL.fillRect(0, 0, V, V); picL.scale(V / TB, V / TB); picL.translate(TB / 2, TB / 2); picL.rotate(-p.ang * Math.PI / 180); picL.translate(-p.cx, -p.cy); picL.drawImage(frames[atT], 0, 0); picL.restore();
  $('st').textContent = atT + ' s'; $('tt').value = atT; plotT();
}
function plotT() { // the direction of the box, and of the computed cell once the answer is shown
  const g = $('plott'), W = g.clientWidth, H = g.clientHeight; if (!W) return;
  const l = 46, r = 8, t = 20, b = 36, own = toldT && path ? truthT().turn : null, all = [0, 90, ...(path || []).filter(Boolean).map(p => p.ang), ...(own || [])];
  const lo = Math.floor(Math.min(...all) / 90) * 90, hi = Math.ceil(Math.max(...all) / 90) * 90, X = v => l + v / (TT - 1) * (W - l - r), Y = v => H - b - (v - lo) / (hi - lo) * (H - b - t), step = hi - lo > 270 ? 180 : 90;
  let o = `<text x="0" y="11">Turned (degrees)</text>`;
  for (let v = lo; v <= hi; v += step) o += `<path d="M${l} ${Y(v)}H${W - r}" stroke="#2c3442"/><text x="${l - 7}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
  for (let v = 0; v < TT; v += 20) o += `<text x="${X(v)}" y="${H - b + 16}" text-anchor="middle">${v}</text>`;
  o += `<text x="${(l + W - r) / 2}" y="${H - 3}" text-anchor="middle">Time (s)</text><path d="M${X(atT)} ${t}V${H - b}" stroke="#a9b4c4"/>`;
  const line = v => v.map((a, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(a).toFixed(1)).join('');
  if (path) o += `<path d="${line(path.filter(Boolean).map(p => p.ang))}" fill="none" stroke="#6ea3ff" stroke-width="3"/>`;
  if (own) o += `<path d="${line(own)}" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="4 4"/>`;
  g.innerHTML = o;
}
const nearT = () => { let best = null; window.trackTruth.forEach((c, i) => { const d = Math.hypot(c[0][0] - box.cx, c[0][1] - box.cy); if (!best || d < best.d) best = { d, i }; }); return best; };
function truthT() { // where a box that is fixed to the computed cell would be
  const c = window.trackTruth[nearT().i], s = c[0], ox = box.cx - s[0], oy = box.cy - s[1]; let off = 0; const turn = [];
  for (let t = 0; t < TT; t++) { const a = (c[t][2] - s[2]) * Math.PI / 180, x = c[t][0] + ox * Math.cos(a) - oy * Math.sin(a), y = c[t][1] + ox * Math.sin(a) + oy * Math.cos(a); turn.push(c[t][2] - s[2]); if (path[t]) off = Math.max(off, Math.hypot(path[t].cx - x, path[t].cy - y)); }
  return { off, turn };
}
function tellT() {
  const n = $('nt'), done = path && path.length === TT && !busyT, on = nearT().d < 14;
  $('follow').textContent = busyT ? 'Following…' : !done ? 'Follow cell' : playT ? 'Pause' : 'Play'; $('follow').disabled = busyT; $('tt').disabled = !done;
  let L = 0; if (path) for (let t = 1; t < path.length; t++) L += Math.hypot(path[t].cx - path[t - 1].cx, path[t].cy - path[t - 1].cy);
  $('dt').textContent = path ? Math.round(L * UM) + ' µm' : '0 µm'; $('rt').textContent = path ? Math.round(path[path.length - 1].ang) + '°' : '0°';
  if (busyT) n.textContent = 'Searching in every image.';
  else if (!done) n.textContent = on ? 'The box is on a cell.' : 'Drag the box onto a whole cell.';
  else if (!on) n.textContent = 'There was no whole cell in the box, so this path means nothing.';
  else if (toldT) n.textContent = `Never more than ${(truthT().off * UM).toFixed(1)} µm off. Dashed: the true direction.`;
  else { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn2'; b.textContent = 'Compare with the true path'; b.onclick = () => { toldT = true; tellT(); drawT(); }; n.replaceChildren(b); }
}
const resetT = () => { path = null; toldT = false; playT = false; atT = 0; runT++; busyT = false; };
function loopT(now) { if (!playT || shown !== 'track') { if (playT) { playT = false; tellT(); } return; } if (now - lastT > 90) { lastT = now; atT = (atT + 1) % TT; drawT(); } requestAnimationFrame(loopT); }
const goT = () => { playT = true; lastT = 0; tellT(); requestAnimationFrame(loopT); };
$('follow').onclick = async () => {
  if (!film || busyT) return;
  if (path && path.length === TT) { if (playT) { playT = false; tellT(); } else goT(); return; }
  resetT(); const my = runT, K = window.track, o = K.trkDefaults(box); busyT = true; path = [box]; tellT();
  const seen = new Map();
  const get = async t => { await new Promise(r => setTimeout(r)); if (my !== runT) return null; const a = film.subarray(t * TN * TN, (t + 1) * TN * TN), i = K.trkImage(a, TN, TN, false, o.ds); i.fine = K.trkImage(a, TN, TN, false, o.dsFine); return i; };
  const r = await K.trkFollow(get, box, 0, TT - 1, o, i => { const p = seen.get(i); if (my !== runT) return false; atT = i - 1; if (p) path[i] = p; drawT(); });
  if (my !== runT) return;
  path = Array.from({ length: TT }, (_, t) => r.poses.get(t)); busyT = false; atT = 0; tellT(); drawT(); if (!still3) goT();
};
$('tt').oninput = e => { playT = false; atT = +e.target.value; tellT(); drawT(); };
const placeT = (x, y) => { resetT(); const m = TB / 2; box = { cx: Math.max(m, Math.min(TN - m, x)), cy: Math.max(m, Math.min(TN - m, y)), w: TB, h: TB, ang: 0 }; tellT(); drawT(); };
const spotT = e => { const b = ct.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * TN, (e.clientY - b.top) / b.height * TN]; };
ct.onpointerdown = e => { if (!film || e.button) return; const [x, y] = spotT(e), p = poseT(atT); holdT = !path && Math.abs(x - p.cx) < TB / 2 && Math.abs(y - p.cy) < TB / 2 ? [p.cx - x, p.cy - y] : [0, 0]; ct.setPointerCapture(e.pointerId); placeT(x + holdT[0], y + holdT[1]); };
ct.onpointermove = e => { if (holdT) { const [x, y] = spotT(e); placeT(x + holdT[0], y + holdT[1]); } };
ct.onpointerup = ct.onpointercancel = () => { holdT = null; };
ct.onkeydown = e => { const d = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key]; if (d && film) { e.preventDefault(); placeT(box.cx + d[0], box.cy + d[1]); } };
async function loadT() {
  if (film) { tellT(); return drawT(); }
  if (busyT) return; busyT = true; $('st').textContent = 'Loading the movie…';
  try {
    const [data] = await Promise.all([fetch('track.bin?v=22208431').then(r => { if (!r.ok) throw Error(r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }), load1('track.js?v=22f7ea56')]);
    const a = new Uint8Array(data);
    for (let t = 0; t < TT; t++) { const c = document.createElement('canvas'); c.width = c.height = TN; const im = new ImageData(TN, TN); for (let i = 0; i < TN * TN; i++) { const v = Math.min(255, Math.max(0, (a[t * TN * TN + i] - 6) * 1.7)); im.data[4 * i] = im.data[4 * i + 1] = im.data[4 * i + 2] = v; im.data[4 * i + 3] = 255; } c.getContext('2d').putImageData(im, 0, 0); frames.push(c); }
    film = a; busyT = false; const p = window.trackTruth[0][0]; placeT(p[0], p[1]);
  } catch { busyT = false; $('st').textContent = noDemo(); }
}
new ResizeObserver(() => drawT()).observe($('plott'));

/* gel: the modules of GelFigure (gel.js), on a computed picture */
const cg = $('cg'), picG = cg.getContext('2d');
let gel = null, rawG = null, madeG = false, busyG = false, pickG = null, moveG = 0, toldG = false;
const App = () => gel.App;
function drawG(k = madeG ? 1 : 0) { // k: from the picture as it came (0) to straight and cropped (1)
  if (!rawG || shown !== 'gel') return;
  const W = Math.min(720, Math.round(cg.clientWidth * Math.min(2, devicePixelRatio || 1))); if (!W) return;
  if (cg.width !== W) cg.width = cg.height = W;
  const N = rawG.width, f = W / N; picG.setTransform(1, 0, 0, 1, 0, 0); picG.fillStyle = '#000'; picG.fillRect(0, 0, W, W);
  picG.save(); picG.translate(W / 2, W / 2); if (madeG) picG.rotate(App().S.rotation * k * Math.PI / 180); picG.drawImage(rawG, -W / 2, -W / 2, W, W); picG.restore();
  if (!madeG) return;
  const S = App().S, c = S.crop, u = W / 320; picG.globalAlpha = k;
  picG.fillStyle = 'rgba(14,18,24,.72)'; picG.beginPath(); picG.rect(0, 0, W, W); picG.rect(c.x * f, c.y * f, c.w * f, c.h * f); picG.fill('evenodd');
  picG.strokeStyle = '#6ea3ff'; picG.lineWidth = 2 * u; picG.strokeRect(c.x * f, c.y * f, c.w * f, c.h * f);
  picG.font = `600 ${13 * u}px system-ui,sans-serif`; picG.textAlign = 'center'; picG.fillStyle = '#fff';
  S.lanes.forEach((l, i) => { if (l.x > c.x && l.x < c.x + c.w) picG.fillText(i + 1, l.x * f, c.y * f - 6 * u); });
  if (pickG) { picG.strokeStyle = '#f2b632'; picG.lineWidth = 2.4 * u; const h = S.laneHalfW * 1.25; picG.strokeRect((S.lanes[pickG.i].x - h) * f, (pickG.y - 8) * f, 2 * h * f, 16 * f); }
  picG.globalAlpha = 1;
}
function figureG() {
  const A = App(), S = A.S, names = $('names').value.split(','); let j = 0;
  const m = new Set(S.markers.map(q => q.lane)); S.lanes.forEach((l, i) => { if (!m.has(i)) l.name = (names[j++] || '').trim(); });
  S.arrows = pickG ? [{ y: pickG.y, text: '', size: true }] : [];
  const o = A.buildFigure(false), im = new Image(); im.alt = 'Finished gel figure with lane names and marker sizes'; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(o.svg); $('figure').replaceChildren(im);
}
function tellG() {
  const n = $('ng'), p = pickG; $('make').textContent = madeG ? 'Start over' : 'Make the figure'; $('names').disabled = !madeG;
  $('bg').textContent = p && p.bp ? Math.round(p.bp / 10) * 10 + ' bp' : 'no band'; $('lg').textContent = p ? 'chosen band, lane ' + (p.i + 1) : 'chosen yet';
  if (!madeG) n.textContent = '';
  else if (!p) n.textContent = 'Click a band to read its size.';
  else {
    const own = window.gelTruth[p.i].filter(b => Math.abs(Math.log(b / p.bp)) < .12)[0];
    if (toldG && own) n.textContent = `Computed as ${own.toLocaleString('en-US')} bp.`;
    else { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn2'; b.textContent = 'Check the size'; b.onclick = () => { toldG = true; tellG(); }; n.replaceChildren(b); }
  }
}
$('make').onclick = () => {
  if (!gel || busyG) return; const my = ++moveG; pickG = null; toldG = false;
  if (madeG) { madeG = false; $('figure').replaceChildren(Object.assign(document.createElement('p'), { textContent: 'Your figure appears here.' })); tellG(); return drawG(); }
  madeG = true; tellG(); const t0 = performance.now();
  const step = now => { if (my !== moveG) return; const k = still3 ? 1 : Math.min(1, Math.max(0, (now - t0) / 900)); drawG(k * k * (3 - 2 * k)); if (k < 1) requestAnimationFrame(step); else figureG(); };
  requestAnimationFrame(step);
};
$('names').oninput = () => { if (madeG) figureG(); };
function takeG(i, near) { // the band of a lane that is nearest to a height in the picture
  const A = App(), S = A.S, q = A.lanePeaks(i).map(p => ({ i, y: p.y + S.crop.y, v: p.v })), top = Math.max(...S.lanes.map((l, j) => Math.max(0, ...A.lanePeaks(j).map(p => p.v)))); let b = null;
  for (const p of q) if (p.v > top * .15 && (!b || Math.abs(p.y - near) < Math.abs(b.y - near))) b = p;
  if (!b || Math.abs(b.y - near) > 26) return false;
  const e = A.estimateInfo(b.y); b.bp = e && e.bp; pickG = b; tellG(); drawG(); figureG(); return true;
}
cg.onclick = e => {
  if (!madeG) return; const b = cg.getBoundingClientRect(), N = rawG.width, x = (e.clientX - b.left) / b.width * N, y = (e.clientY - b.top) / b.height * N, L = App().S.lanes; let i = 0;
  L.forEach((l, j) => { if (Math.abs(l.x - x) < Math.abs(L[i].x - x)) i = j; });
  if (!takeG(i, y)) $('ng').textContent = 'No band there. Click a bright band.';
};
cg.onkeydown = e => { // lanes with left and right, bands with up and down
  if (!madeG || !/^Arrow/.test(e.key)) return; e.preventDefault(); const A = App(), S = A.S, now = pickG || { i: 0, y: S.crop.y + S.crop.h / 2 };
  if (/Left|Right/.test(e.key)) { const d = e.key === 'ArrowRight' ? 1 : -1; for (let i = now.i + d; S.lanes[i]; i += d) { const q = A.lanePeaks(i).map(p => p.y + S.crop.y).sort((a, b) => Math.abs(a - now.y) - Math.abs(b - now.y)); if (q.length && takeG(i, q[0])) return; } }
  else { const q = A.lanePeaks(now.i).map(p => p.y + S.crop.y).filter(y => e.key === 'ArrowDown' ? y > now.y + 1 : y < now.y - 1).sort((a, b) => Math.abs(a - now.y) - Math.abs(b - now.y)); for (const y of q) if (takeG(now.i, y) && Math.abs(pickG.y - now.y) > 1) return; }
};
async function loadG() {
  if (gel) { tellG(); return drawG(); }
  if (busyG) return; busyG = true; $('sg').textContent = 'Loading the gel…';
  try {
    const [buffer] = await Promise.all([fetch('gel.tif?v=37a5fcef').then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }), load1('gel.js?v=a7184342')]);
    const g = window.gelfigure; if (!await g.App.load({ name: 'gel', buffer })) throw Error('gel');
    const s = g.App.src, c = document.createElement('canvas'), im = new ImageData(s.w, s.h); c.width = s.w; c.height = s.h;
    for (let i = 0; i < s.data.length; i++) { im.data[4 * i] = im.data[4 * i + 1] = im.data[4 * i + 2] = s.data[i] * 255; im.data[4 * i + 3] = 255; } c.getContext('2d').putImageData(im, 0, 0);
    gel = g; rawG = c; $('sg').textContent = ''; $('make').disabled = false; tellG(); drawG();
  } catch { $('sg').textContent = noDemo(); }
  busyG = false;
}
new ResizeObserver(() => drawG()).observe(cg);

/* FRAP: the program's own add-on (frap.js) on a computed movie */
const cf = $('cf'), picF = cf.getContext('2d'), FN = 144, FT = 90;
let filmF = null, framesF = [], spotF = null, fitF = null, atF = 0, playF = false, holdF = false, busyF = false, toldF = false, lastF = 0;
const meanF = r => { // mean of the pixels whose center lies inside, in every image
  const p = [], out = new Float64Array(FT);
  for (let y = Math.max(0, Math.floor(r.y - r.ry)); y < Math.min(FN, r.y + r.ry + 1); y++) for (let x = Math.max(0, Math.floor(r.x - r.rx)); x < Math.min(FN, r.x + r.rx + 1); x++) if (((x + .5 - r.x) / r.rx) ** 2 + ((y + .5 - r.y) / r.ry) ** 2 <= 1) p.push(y * FN + x);
  for (let t = 0; t < FT; t++) { let s = 0; for (const i of p) s += filmF[t * FN * FN + i]; out[t] = s / p.length; }
  return out;
};
function calcF() {
  const c = (region, r, background = false) => ({ region, background, channel: 0, raw: r.raw || (r.raw = meanF(r)) }), R = window.frapRegions, ref = $('reff').checked;
  try {
    const r = window.frap.run({ params: { ch: 0, when: 'Found by the largest drop', pre: 0, last: 0, ref: ref ? 'With regions named ref...' : 'No' }, traces: { time: Array.from({ length: FT }, (_, i) => i), timeUnit: 's', curves: [c('spot', spotF), c('ref', R.ref), c('background', R.bkg, true)] } }), v = r.tables[0].rows[0];
    fitF = { half: v[1], mobile: v[3], measured: r.plots[0].series[0], line: r.plots[0].series[1] };
  } catch { fitF = null; }
  tellF(); plotF(); drawF();
}
const nearF = () => window.frapTruth.find(s => Math.hypot(s.x - spotF.x, s.y - spotF.y) < 5);
function tellF() {
  const n = $('nf'), s = nearF(), ok = fitF && Number.isFinite(fitF.half);
  $('hf').textContent = ok ? fitF.half.toFixed(1) + ' s' : '–'; $('mf').textContent = ok ? Math.round(fitF.mobile * 100) + '%' : '–';
  if (!ok) n.textContent = 'No bleached spot here.';
  else if (!$('reff').checked) n.textContent = 'Fading during imaging now looks like lost signal.';
  else if (!s) n.textContent = 'Center the circle on a spot.';
  else if (toldF) n.textContent = `True values of ${s.name}: ${s.half} s and ${Math.round(s.mobile * 100)}%.`;
  else { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn2'; b.textContent = 'Show the true values'; b.onclick = () => { toldF = true; tellF(); }; n.replaceChildren(b); }
}
function drawF() {
  if (!filmF || shown !== 'frap') return;
  const W = Math.min(720, Math.round(cf.clientWidth * Math.min(2, devicePixelRatio || 1))); if (!W) return;
  if (cf.width !== W) cf.width = cf.height = W;
  const k = W / FN, u = W / 320, R = window.frapRegions; picF.imageSmoothingEnabled = true; picF.drawImage(framesF[atF], 0, 0, W, W);
  const ring = (r, color, dash, text) => { picF.beginPath(); picF.ellipse(r.x * k, r.y * k, r.rx * k, r.ry * k, 0, 0, 7); picF.setLineDash(dash.map(d => d * u)); picF.strokeStyle = color; picF.lineWidth = (dash.length ? 1.3 : 2.6) * u; picF.stroke(); picF.setLineDash([]); if (text) { picF.fillStyle = '#fff'; picF.fillText(text, r.x * k, r.y * k + 4 * u); } };
  picF.textAlign = 'center'; picF.font = `${12 * u}px system-ui,sans-serif`; ring(R.ref, '#cdd6e4', [4, 4], 'reference'); ring(R.bkg, '#cdd6e4', [4, 4]); picF.fillText('background', R.bkg.x * k, (R.bkg.y - 15) * k);
  picF.font = `650 ${15 * u}px system-ui,sans-serif`; for (const s of window.frapTruth) picF.fillText(s.name, s.x * k, (s.y - 14) * k);
  ring(spotF, '#f5a34a', []); $('sf').textContent = atF < 10 ? 10 - atF + ' s before bleaching' : atF - 10 + ' s'; $('tf').value = atF;
  const h = $('headf'); if (h) { const x = h.dataset.l * 1 + atF / (FT - 1) * h.dataset.w; h.setAttribute('x1', x); h.setAttribute('x2', x); }
}
function plotF() {
  const p = $('plotf'), W = p.clientWidth, H = p.clientHeight, l = 44, r = 8, t = 22, b = 38; if (W < 50 || !filmF) return;
  const X = v => l + (v + 10) / (FT - 1) * (W - l - r), Y = v => H - b - v / 1.1 * (H - b - t);
  p.setAttribute('viewBox', `0 0 ${W} ${H}`); p.replaceChildren();
  for (const v of [0, .5, 1]) { el(p, 'line', { x1: l, x2: W - r, y1: Y(v), y2: Y(v), stroke: '#2c3442' }); el(p, 'text', { x: l - 8, y: Y(v) + 4, 'text-anchor': 'end' }, 100 * v + ''); }
  for (const v of [0, 20, 40, 60]) el(p, 'text', { x: X(v), y: H - b + 17, 'text-anchor': 'middle' }, v + '');
  el(p, 'text', { x: 0, y: 11 }, 'Brightness (% of before)'); el(p, 'text', { x: l, y: H - 3 }, 'Time after bleaching (s)');
  if (fitF) {
    fitF.measured.y.forEach((v, i) => { if (v >= 0 && v < 1.15) el(p, 'circle', { cx: X(fitF.measured.x[i]), cy: Y(v), r: 2.6, fill: '#8fa0ba' }); });
    if (Number.isFinite(fitF.half)) {
      el(p, 'polyline', { points: fitF.line.x.map((v, i) => X(v).toFixed(1) + ',' + Y(fitF.line.y[i]).toFixed(1)).join(' '), fill: 'none', stroke: '#f5a34a', 'stroke-width': 3 });
      const y = fitF.line.y[0] + (fitF.line.y[fitF.line.y.length - 1] - fitF.line.y[0]) / 2; // where half of the recovery is reached
      el(p, 'path', { d: `M${X(fitF.half)} ${H - b}V${Y(y)}`, stroke: '#f5a34a', 'stroke-dasharray': '4 4' }); el(p, 'text', { x: X(fitF.half) + 7, y: H - b - 8 }, 'half-time');
    }
  }
  el(p, 'line', { id: 'headf', y1: t, y2: H - b, stroke: '#fff', 'stroke-opacity': .6, 'data-l': l, 'data-w': W - l - r });
}
const setF = on => { playF = on; $('pf').textContent = on ? 'Pause' : 'Play'; if (on) requestAnimationFrame(loopF); };
function loopF(now) { if (!playF) return; if (shown !== 'frap') return setF(false); if (now - lastF > 90) { lastF = now; atF = (atF + 1) % FT; drawF(); } requestAnimationFrame(loopF); }
$('pf').onclick = () => setF(!playF); $('tf').oninput = e => { setF(false); atF = +e.target.value; drawF(); }; $('reff').onchange = () => calcF();
const placeF = (x, y) => { spotF = { x: Math.max(6, Math.min(FN - 6, x)), y: Math.max(6, Math.min(FN - 6, y)), rx: 6, ry: 6 }; calcF(); };
const spotOf = e => { const b = cf.getBoundingClientRect(); placeF((e.clientX - b.left) / b.width * FN, (e.clientY - b.top) / b.height * FN); };
cf.onpointerdown = e => { if (!filmF || e.button) return; holdF = true; cf.setPointerCapture(e.pointerId); spotOf(e); };
cf.onpointermove = e => { if (holdF) spotOf(e); };
cf.onpointerup = cf.onpointercancel = () => { if (holdF) { holdF = false; const s = window.frapTruth.find(s => Math.hypot(s.x - spotF.x, s.y - spotF.y) < 9); if (s) placeF(s.x, s.y); } }; // near a spot: take its center
cf.onkeydown = e => { const d = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -3], ArrowDown: [0, 3] }[e.key]; if (d && filmF) { e.preventDefault(); placeF(spotF.x + d[0], spotF.y + d[1]); } };
async function loadF() {
  if (filmF) { plotF(); return drawF(); }
  if (busyF) return; busyF = true; $('sf').textContent = 'Loading the movie…';
  try {
    const [data] = await Promise.all([fetch('frap.bin?v=65d31044').then(r => { if (!r.ok) throw Error(r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }), load1('frap.js?v=5cde7d62')]);
    const a = new Uint8Array(data);
    for (let t = 0; t < FT; t++) { const c = document.createElement('canvas'); c.width = c.height = FN; const im = new ImageData(FN, FN); for (let i = 0; i < FN * FN; i++) { const v = Math.max(0, (a[t * FN * FN + i] - 8) * 1.45); im.data[4 * i] = v * .25; im.data[4 * i + 1] = v; im.data[4 * i + 2] = v * .55; im.data[4 * i + 3] = 255; } c.getContext('2d').putImageData(im, 0, 0); framesF.push(c); }
    filmF = a; for (const k of ['pf', 'tf', 'reff']) $(k).disabled = false; const s = window.frapTruth[0]; atF = 10; placeF(s.x, s.y); if (!still3) setF(true);
  } catch { $('sf').textContent = noDemo(); }
  busyF = false;
}
new ResizeObserver(() => { plotF(); drawF(); }).observe($('plotf'));

/* research integrity: SHA-256 fingerprints as in the program's Verify, on two tables with the values of the calcium demo */
const values = CELLS.map(c => [c.a.toFixed(1), c.b.toFixed(1)]), table1 = v => 'cell,peak A (%),peak B (%)\n' + v.map((r, i) => i + 1 + ',' + r.join(',')).join('\n') + '\n';
const table2 = () => 'time (s),' + CELLS.map((c, i) => 'cell ' + (i + 1)).join(',') + '\n' + CELLS[0].v.map((_, k) => [k / 2, ...CELLS.map(c => c.v[k])].join(',')).join('\n') + '\n';
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const fields = []; let saved = null, nowV = null, askedV = 0;
values.forEach((r, i) => {
  const tr = document.createElement('tr'); tr.append(Object.assign(document.createElement('td'), { textContent: i + 1 }));
  r.forEach((v, j) => { const td = document.createElement('td'), f = document.createElement('input'); f.value = v; f.inputMode = 'decimal'; f.maxLength = 7; f.autocomplete = 'off'; f.setAttribute('aria-label', `Cell ${i + 1}, peak ${'AB'[j]}`); f.dataset.was = v; f.oninput = checkV; fields.push(f); td.append(f); tr.append(td); });
  $('rows').append(tr);
});
async function checkV() {
  if (!saved) return; const my = ++askedV, v = values.map((_, i) => [fields[2 * i].value, fields[2 * i + 1].value]), a = await sha(table1(v)), b = await sha(table2()); if (my !== askedV) return;
  nowV = a; const put = (id, same) => { $(id).textContent = same ? 'Unchanged' : 'Changed'; $(id).className = same ? '' : 'bad'; }; put('v1', a === saved[0]); put('v2', b === saved[1]);
  const other = fields.filter(f => { const c = f.value !== f.dataset.was; f.classList.toggle('now', c); return c; }), f = other[0];
  $('edit').textContent = f ? 'Put it back' : 'Change one digit';
  $('nv').textContent = !f ? 'Both files are the same as at export.' : (other.length > 1 ? `You changed ${other.length} values.` : `You changed ${f.dataset.was} to ${f.value || 'nothing'}.`) + ' The fingerprint no longer fits.';
  plotV();
}
function plotV() { // 64 characters of each fingerprint, a bar for each
  const p = $('plotv'), W = p.clientWidth, H = p.clientHeight; if (W < 50 || !saved) return; const w = W / 64, h = H / 2 - 26;
  p.setAttribute('viewBox', `0 0 ${W} ${H}`); p.replaceChildren();
  [['Fingerprint at export', saved[0]], ['Fingerprint now', nowV]].forEach(([name, s], k) => {
    const y = k * (H / 2 + 4); el(p, 'text', { x: 0, y: y + 12 }, name); el(p, 'text', { x: W, y: y + 12, 'text-anchor': 'end', 'font-family': 'ui-monospace,Menlo,Consolas,monospace' }, s.slice(0, W > 420 ? 24 : 12) + '…');
    for (let i = 0; i < 64; i++) { const q = 3 + parseInt(s[i], 16) / 15 * (h - 3); el(p, 'rect', { x: i * w, y: y + 20 + h - q, width: Math.max(1, w - 2), height: q, rx: 1, fill: k && s[i] !== saved[0][i] ? '#ff8a7a' : '#6f86ab' }); }
  });
}
$('edit').onclick = () => {
  if (fields.some(f => f.value !== f.dataset.was)) fields.forEach(f => { f.value = f.dataset.was; });
  else { const f = fields[Math.floor(Math.random() * fields.length)], d = +f.value.slice(-1); f.value = f.value.slice(0, -1) + (d + 1) % 10; }
  checkV();
};
async function loadV() {
  if (saved) return plotV();
  try { saved = [await sha(table1(values)), await sha(table2())]; $('edit').disabled = false; checkV(); } catch { $('nv').textContent = noDemo(); }
}
new ResizeObserver(plotV).observe($('plotv'));

/* the last card: put a tab together */
const parts = [['Response curves', 'peak, latency and area'], ['Count spots', 'number in each region'], ['FRAP recovery', 'half-time, mobile fraction'], ['Colocalization', 'Pearson, Manders'], ['Kymograph', 'position over time'], ['Sholl analysis', 'crossings per circle'], ['Your own function', 'whatever your question needs']], mine = [0, 2, 6];
const pickers = parts.map(([name], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.onclick = () => { const k = mine.indexOf(i); if (k < 0) mine.push(i); else mine.splice(k, 1); tab(); }; $('parts').append(b); return b; });
const rowsP = parts.map(([name, what], i) => { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = name; li.append(b, what); if (i === 6) li.className = 'own'; return li; });
function tab() {
  pickers.forEach((b, i) => b.setAttribute('aria-pressed', mine.includes(i))); $('mine').classList.toggle('many', mine.length > 4);
  rowsP.forEach((r, i) => { if (!mine.includes(i)) r.remove(); }); mine.forEach((i, k) => { if ($('mine').children[k] !== rowsP[i]) $('mine').insertBefore(rowsP[i], $('mine').children[k] || null); });
  $('count').textContent = mine.length ? mine.length + (mine.length > 1 ? ' functions' : ' function') : 'empty';
}
tab();

/* the cards: scrolled or swiped sideways, one runs at a time; each has its own link to share */
const SITE = 'https://shenxicao.github.io/zn-viewer/', deck = $('deck'), cards = [...deck.children], demos = cards.map(c => c.id), title = i => cards[i].querySelector('.tag b').textContent;
const run = { calcium: plot, cells: load, '3d': load3, frap: loadF, track: loadT, gel: loadG, verify: loadV, own() {} };
let cur = -1, aim = null, wake = 0, moved = false;
const segs = demos.map((d, i) => { const b = document.createElement('button'); b.type = 'button'; b.title = title(i); b.setAttribute('aria-label', `Demo ${i + 1} of ${demos.length}: ${title(i)}`); b.textContent = title(i); b.style.setProperty('--a', getComputedStyle(cards[i]).getPropertyValue('--a')); b.onclick = () => go(i); $('segs').append(b); return b; });
function mark(i) {
  if (i === cur) return; cur = i; shown = demos[i];
  cards.forEach((c, k) => { c.inert = k !== i; }); segs.forEach((b, k) => { if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  $('nr').innerHTML = `<b>${i + 1}</b> / ${demos.length}`; $('prev').disabled = !i; const n = i + 1 < demos.length; $('next').disabled = !n; $('next').setAttribute('aria-label', n ? 'Next demo: ' + title(i + 1) : 'This is the last demo');
  const g = $('segs'), b = segs[i]; g.scrollTo({ left: b.offsetLeft - (g.clientWidth - b.offsetWidth) / 2, behavior: still3 || !moved ? 'instant' : 'smooth' });
  clearTimeout(wake); wake = setTimeout(() => { run[shown](); if (moved) history.replaceState(null, '', '#' + shown); }, 140); // not the cards that only pass by
}
const leftOf = i => cards[i].offsetLeft - (deck.clientWidth - cards[i].offsetWidth) / 2;
function go(i, smooth = !still3) { if (i < 0 || i >= demos.length) return; moved ||= smooth; aim = i; mark(i); deck.scrollTo({ left: leftOf(i), behavior: smooth ? 'smooth' : 'instant' }); clearTimeout(go.t); go.t = setTimeout(() => { aim = null; }, 1200); }
deck.addEventListener('scroll', () => { let n = 0; cards.forEach((c, i) => { if (Math.abs(leftOf(i) - deck.scrollLeft) < Math.abs(leftOf(n) - deck.scrollLeft)) n = i; }); if (aim !== null) { if (n === aim && Math.abs(leftOf(n) - deck.scrollLeft) < 2) aim = null; return; } if (n !== cur) { moved = true; mark(n); } }, { passive: true });
for (const n of ['wheel', 'touchstart']) deck.addEventListener(n, () => { aim = null; }, { passive: true });
deck.addEventListener('click', e => { if (e.target !== deck) return; const b = cards[cur].getBoundingClientRect(); if (e.clientX > b.right) go(cur + 1); else if (e.clientX < b.left) go(cur - 1); }); // a card at the side was clicked
const arrows = e => { const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (s) { e.preventDefault(); go(cur + s); } };
$('bar').onkeydown = arrows; deck.addEventListener('keydown', e => { if (e.target === deck) arrows(e); });
$('prev').onclick = () => go(cur - 1); $('next').onclick = () => go(cur + 1); $('bar').hidden = false;
let wide = 0; new ResizeObserver(() => { if (deck.clientWidth !== wide) { wide = deck.clientWidth; if (aim === null) deck.scrollTo({ left: leftOf(cur), behavior: 'instant' }); } }).observe(deck);
const fromLink = () => { const i = demos.indexOf(location.hash.slice(1)); if (i < 0) return; go(i, false); const b = $('demo').getBoundingClientRect(), h = getComputedStyle($('bartop')).position === 'sticky' ? $('bartop').offsetHeight + 10 : 0; if (b.top < h || b.bottom > innerHeight) scrollTo({ top: scrollY + b.top - h - 4, behavior: 'instant' }); };
mark(0); fromLink(); if (document.readyState !== 'complete') addEventListener('load', () => setTimeout(fromLink)); window.demoReady = true;
if (location.search.startsWith('?v=')) history.replaceState(null, '', location.pathname + location.hash); addEventListener('hashchange', fromLink);
const lang = document.querySelector('#langs details');
document.addEventListener('click', e => { if (!lang.contains(e.target)) lang.open = false; });
lang.addEventListener('keydown', e => { if (e.key === 'Escape' && lang.open) { lang.open = false; lang.firstChild.focus(); } });
document.querySelectorAll('#langs a').forEach(a => { a.addEventListener('click', () => { a.hash = location.hash; }); });
/* the bar at the top marks the part of the page that is on screen */
const areas = [...document.querySelectorAll('#bartop nav > a')].map(a => [a, $(a.hash.slice(1))]);
let lit = null;
function light() { const y = innerHeight * .4; let a = null; for (const [k, e] of areas) { const r = e.getBoundingClientRect(); if (r.top < y && r.bottom > 80) a = k; } if (scrollY < 80) a = null; if (a !== lit) { lit?.removeAttribute('aria-current'); a?.setAttribute('aria-current', 'location'); lit = a; } $('bartop').classList.toggle('past', $('get').getBoundingClientRect().bottom < 60); }
let dueL = false; addEventListener('scroll', () => { if (!dueL) { dueL = true; requestAnimationFrame(() => { dueL = false; light(); }); } }, { passive: true }); light();
async function copy(button, url) {
  const old = button.dataset.t || (button.dataset.t = button.textContent);
  try { await navigator.clipboard.writeText(url); button.textContent = 'Link copied'; setTimeout(() => { button.textContent = old; }, 2500); }
  catch { prompt('Copy this link:', url); }
}
$('ask').onclick = $('ask2').onclick = e => copy(e.currentTarget, `Please write an add-on for ZN Viewer, a free program for microscope images.
First read its add-on format: https://raw.githubusercontent.com/shenxicao/zn-viewer/main/addons/FORMAT.md

What I want to measure: [write it here]
My images: [channels, single picture, stack or movie]

Give me one complete JavaScript file in a code block, with the ZN-ADDON header and run(input). Use a published method and name it in "references". Add check() with a small computed image whose answer is known. Ask me first if a definition is unclear.`);
$('copydemo').hidden = false; $('copydemo').onclick = e => copy(e.currentTarget, SITE + (/calcium|own/.test(shown) ? '#' + shown : shown + '/'));

/* download: offer the visitor's own system first, then show its steps */
const ua = navigator.userAgent, phone = /iPhone|iPad|Android/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const os = phone ? '' : /Windows/.test(ua) ? 'win' : /Macintosh/.test(ua) ? 'mac' : /Linux/.test(ua) ? 'linux' : '';
const names = { mac: ['Download for Mac', 'Apple silicon (M1 or newer)', 'Intel Mac, or another system?'], win: ['Download for Windows', 'Windows 10 or 11', 'Another system?'], linux: ['Download for Linux', 'AppImage', 'Another system?'] };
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
