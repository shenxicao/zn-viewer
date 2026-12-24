import sys
cells=open(sys.argv[1]).read()
open(sys.argv[2],'w').write('''// Small demo and download helper. The curves were measured in examples/cells_movie.tif, with the
// regions saved beside it; "a" and "b" are the values that ZN Viewer shows in its response table.
{
const CELLS = '''+cells+''';
const COLORS = ['#5b9bf5','#f0803c','#4fb892','#d9a032','#e8609a','#62b83e','#a68cf0','#f0736a','#6fb6ff'];
const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
let sel = 0, frame = 0, playing = false, last = 0, seen = true;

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
  $('note').textContent = i === 4 ? 'Cell 5 is bright, but it does not respond. The curve shows it at once.' : 'Each peak is compared with the rest just before that stimulus. One table holds the values of every cell.';
  plot();
}
function el(name, at, text) { const e = document.createElementNS(NS, name); for (const k in at) e.setAttribute(k, at[k]); if (text) e.textContent = text; $('plot').append(e); return e; }
function plot() {
  const p = $('plot'), W = p.clientWidth, H = p.clientHeight, l = 44, r = 8, t = 24, b = 40, w = W - l - r, h = H - t - b;
  if (w < 50) return;
  p.setAttribute('viewBox', `0 0 ${W} ${H}`); p.replaceChildren();
  const X = s => l + s / 60 * w, Y = v => t + (80 - v) / 88 * h;
  for (const [n, s] of [['A', 20], ['B', 45]]) {
    el('rect', { x: X(s), y: t, width: X(5) - X(0), height: h, fill: n === 'A' ? '#5a3226' : '#263f6e' });
    el('text', { x: X(s + 2.5), y: t - 7, 'text-anchor': 'middle' }, n);
  }
  for (const v of [0, 20, 40, 60, 80]) { el('line', { x1: l, x2: W - r, y1: Y(v), y2: Y(v), stroke: '#2c3442' }); el('text', { x: l - 8, y: Y(v) + 4, 'text-anchor': 'end' }, String(v)); }
  for (const s of [0, 20, 40, 60]) el('text', { x: X(s), y: H - b + 18, 'text-anchor': s === 60 ? 'end' : 'middle' }, String(s));
  el('text', { x: l, y: H - 4 }, 'Time (s)'); el('text', { x: 0, y: 12 }, '\\u0394F/F0 (%)');
  const line = (i, at) => el('polyline', { points: CELLS[i].v.map((v, k) => X(k / 2).toFixed(1) + ',' + Y(v).toFixed(1)).join(' '), fill: 'none', 'stroke-linejoin': 'round', ...at });
  CELLS.forEach((c, i) => { if (i !== sel) line(i, { stroke: '#596579', 'stroke-width': 1 }); });
  line(sel, { stroke: COLORS[sel], 'stroke-width': 3 });
  el('line', { id: 'head', y1: t, y2: t + h, stroke: '#fff', 'stroke-opacity': .7, 'data-l': l, 'data-w': w });
  show();
}
const setPlay = on => { playing = on; $('pp').textContent = on ? 'Pause' : 'Play'; };
$('pp').onclick = () => setPlay(!playing);
$('t').oninput = e => { setPlay(false); frame = +e.target.value; show(); };
function tick(now) { if (playing && seen && now - last > 120) { last = now; frame = (frame + 1) % 60; show(); } requestAnimationFrame(tick); }
const size = new ResizeObserver(plot); size.observe($('plot'));
const view = new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; }); view.observe($('movie'));
choose(0); setPlay(!matchMedia('(prefers-reduced-motion: reduce)').matches); requestAnimationFrame(tick);

/* download: offer the visitor's own system first, then show its steps */
const ua = navigator.userAgent, phone = /iPhone|iPad|Android/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const os = phone ? '' : /Windows/.test(ua) ? 'win' : /Macintosh/.test(ua) ? 'mac' : /Linux/.test(ua) ? 'linux' : '';
const names = { mac: ['Download for Mac', 'Apple silicon (M1 or newer)', 'Older Mac with Intel, or another system?'], win: ['Download for Windows', 'Windows 10 or 11', 'Not tested on a real PC yet. Another system?'], linux: ['Download for Linux', 'AppImage', 'Not tested on a real computer yet. Another system?'] };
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
} else if (phone) $('getnote').textContent = 'ZN Viewer runs on a computer, not on a phone. Open this page there to download it.';
}
''')
