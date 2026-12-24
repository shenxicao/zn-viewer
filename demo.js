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

const buttons = CELLS.map((c, i) => {
  const b = document.createElement('button'), s = document.createElement('span');
  b.type = 'button'; b.className = 'cell'; b.style.cssText = `left:${c.x / 1.92}%;top:${c.y / 1.92}%;--c:${COLORS[i]}`;
  b.setAttribute('aria-label', c.n); s.textContent = i + 1; b.append(s); b.onclick = () => choose(i);
  $('movie').append(b); return b;
});
function choose(i) {
  sel = i; buttons.forEach((b, j) => b.setAttribute('aria-pressed', j === i));
  $('va').textContent = CELLS[i].a.toFixed(1) + '%'; $('vb').textContent = CELLS[i].b.toFixed(1) + '%';
  $('note').textContent = i === 4 ? 'This is the one. Cell 5 is brighter than most, but its signal hardly changes. That is why you measure the change (\u0394F/F0), not the brightness.' : 'Cell ' + (i + 1) + ' responds to both. Each peak is compared with the rest just before that stimulus.';
  plot();
}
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
  const line = (i, at) => el(p, 'polyline', { points: CELLS[i].v.map((v, k) => X(k / 2).toFixed(1) + ',' + Y(v).toFixed(1)).join(' '), fill: 'none', 'stroke-linejoin': 'round', ...at });
  CELLS.forEach((c, i) => { if (i !== sel) line(i, { stroke: '#596579', 'stroke-width': 1 }); });
  line(sel, { stroke: COLORS[sel], 'stroke-width': 3 });
  el(p, 'line', { id: 'head', y1: t, y2: t + h, stroke: '#fff', 'stroke-opacity': .7, 'data-l': l, 'data-w': w });
  show();
}
const setPlay = on => { playing = on; $('pp').textContent = on ? 'Pause' : 'Play'; };
$('pp').onclick = () => setPlay(!playing);
$('t').oninput = e => { setPlay(false); frame = +e.target.value; show(); };
function tick(now) { if (playing && seen && shown === 'calcium' && now - last > 120) { last = now; frame = (frame + 1) % 60; show(); } requestAnimationFrame(tick); }
const size = new ResizeObserver(plot); size.observe($('plot'));
const view = new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; }); view.observe($('movie'));
choose(0); setPlay(!matchMedia('(prefers-reduced-motion: reduce)').matches); requestAnimationFrame(tick);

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

/* choose a demo; each has its own link to share */
const SITE = 'https://shenxicao.github.io/zn-viewer/', demos = ['calcium', 'cells'];
function open(d, link) {
  shown = d;
  for (const k of demos) { $(k).hidden = k !== d; $('pick-' + k).setAttribute('aria-selected', k === d); $('pick-' + k).tabIndex = k === d ? 0 : -1; }
  if (d === 'cells') load(); else plot();
  if (link) history.replaceState(null, '', '#' + d);
}
document.querySelector('.pick').hidden = false;
demos.forEach((d, i) => { const b = $('pick-' + d); b.onclick = () => open(d, true); b.onkeydown = e => { if (/^Arrow(Left|Right)$/.test(e.key)) { const n = demos[1 - i]; open(n, true); $('pick-' + n).focus(); } }; });
const fromLink = () => { const d = location.hash.slice(1); if (demos.includes(d)) { open(d); $('demo').scrollIntoView({ block: 'nearest' }); } };
open('calcium'); fromLink(); addEventListener('hashchange', fromLink);
async function copy(button, url) {
  const old = button.dataset.t || (button.dataset.t = button.textContent);
  try { await navigator.clipboard.writeText(url); button.textContent = 'Link copied'; setTimeout(() => { button.textContent = old; }, 2500); }
  catch { prompt('Copy this link:', url); }
}
$('copydemo').hidden = false; $('copydemo').onclick = e => copy(e.currentTarget, SITE + (shown === 'cells' ? 'cells/' : '#calcium'));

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
