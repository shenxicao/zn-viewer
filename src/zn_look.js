/* ================= appearance, signal names, label placement (2.0) ================= */
// Declared with var so code that runs earlier during start-up can test them safely.
var LOOK_DEF = { theme: 'auto', accent: '#4ea1ff', ui: 1, line: 2, roiLine: 2, label: 12, labelColor: 'white', declutter: true, stage: '#000000' };
var LOOK = Object.assign({}, LOOK_DEF, store.get('look') || {});
// 'auto' follows the light or dark setting of the computer, also while the program is open. Settings saved before 2.8.9 name a theme and keep it.
var LOOK_SYS = matchMedia('(prefers-color-scheme: light)');
function lookTheme() { return LOOK.theme === 'auto' ? LOOK_SYS.matches ? 'light' : 'dark' : LOOK_THEMES[LOOK.theme] ? LOOK.theme : 'dark'; }
var LOOK_THEMES = {
  dark: { '--bg': '#111317', '--panel': '#17191e', '--panel2': '#20242a', '--line': '#2a2f36', '--text': '#e1e5ea', '--muted': '#8d96a1', '--hover': '#272c33', '--nav': '#141619', '--dlg': '#171a1f', '--soft': '#1c1f25', '--shade': 'rgba(217,221,227,.12)', '--ok': '#7fd1c7' },
  midnight: { '--bg': '#050607', '--panel': '#0b0c0e', '--panel2': '#131519', '--line': '#1f2227', '--text': '#e6e9ed', '--muted': '#858c96', '--hover': '#1b1e23', '--nav': '#08090b', '--dlg': '#0d0e11', '--soft': '#101215', '--shade': 'rgba(217,221,227,.10)', '--ok': '#7fd1c7' },
  light: { '--bg': '#eceef1', '--panel': '#f7f8fa', '--panel2': '#ffffff', '--line': '#d3d8de', '--text': '#1c222a', '--muted': '#5d6773', '--hover': '#e5e9ef', '--nav': '#eff1f4', '--dlg': '#ffffff', '--soft': '#f0f2f5', '--shade': 'rgba(40,60,90,.09)', '--ok': '#1f7f74' },
};
var LOOK_ACCENTS = [['Blue', '#4ea1ff'], ['Teal', '#2ec4b6'], ['Violet', '#9b7bff'], ['Amber', '#f0a830'], ['Rose', '#ef6f8f'], ['Green', '#5cc46b']];

function lookHex(c, a) { const n = parseInt(c.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; }
// the accent color, darker where needed, so that it can be read on white or carry white text (WCAG contrast c)
function lookInk(hex, c) {
  const n = parseInt(hex.slice(1), 16), lum = f => [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => (v *= f / 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  let f = 1; while (f > .1 && 1.05 / (lum(f) + .05) < c) f -= .02; return '#' + [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => Math.round(v * f).toString(16).padStart(2, '0')).join('');
}
function lookApply() {
  const R = document.documentElement.style, now = lookTheme(), T = LOOK_THEMES[now];
  for (const k in T) R.setProperty(k, T[k]);
  R.setProperty('--accent', now === 'light' ? lookInk(LOOK.accent, 4.6) : LOOK.accent); R.setProperty('--accent-fill', lookInk(LOOK.accent, now === 'light' ? 4.6 : 3.1)); R.setProperty('--accent-soft', lookHex(LOOK.accent, .16)); R.setProperty('--accent-line', lookHex(LOOK.accent, .45));
  R.setProperty('--sel', lookHex(LOOK.accent, now === 'light' ? .18 : .24)); R.setProperty('--stage', LOOK.stage);
  document.documentElement.dataset.theme = now; R.colorScheme = now === 'light' ? 'light' : 'dark';
  if (window.dvn && dvn.zoom) dvn.zoom(LOOK.ui);
  if (lookApply.now && lookApply.now !== now) { for (const i of document.querySelectorAll('img,canvas')) i.znDraw?.(); if (typeof mcDraw === 'function') mcDraw(); } lookApply.now = now; // graphs that are pictures have their own colors
  if (typeof S !== 'undefined' && S.h && typeof draw === 'function') { draw(); drawHist(); if (typeof riPlot === 'function') riPlot(); }
}
function lookSet(k, v) { LOOK[k] = v; store.set('look', LOOK); lookApply(); lookPanel(); }

/* custom names for recorded signals (valves, voltages): shown everywhere a signal is named and saved with this recording (2.4).
   The last names typed are kept on this computer only to offer them again; they are never applied by themselves. */
function riAlias(name) { return RI.names?.[name] || ''; }
function riSigName(sg) { return sg ? riAlias(sg.name) || sg.name : ''; }
function riSigAliasSet(name, v) {
  v = String(v || '').trim(); if (v && v !== name) RI.names[name] = v; else delete RI.names[name];
  store.set('sigAlias', { ...store.get('sigAlias', {}), ...RI.names }); riSave(); if (typeof riUI === 'function') riUI(); if (typeof riPlot === 'function') riPlot(); if (typeof draw === 'function' && S.h) draw();
}

function riRingGrid(items) { // answers whether a box lies on the outline of another ROI; ROIs are taken as circles and looked up by place, so thousands stay quick
  const C = 64, grid = new Map(), wide = [], at = (v) => Math.floor(v / C);
  const on = (b, q) => { const dx = Math.max(b.x0 - q.x, 0, q.x - b.x1), dy = Math.max(b.y0 - q.y, 0, q.y - b.y1), fx = Math.max(Math.abs(b.x0 - q.x), Math.abs(b.x1 - q.x)), fy = Math.max(Math.abs(b.y0 - q.y), Math.abs(b.y1 - q.y)); return dx * dx + dy * dy < q.R * q.R && fx * fx + fy * fy > q.R * q.R; };
  for (const q of items) { if (q.R > 2 * C) { wide.push(q); continue; } for (let i = at(q.x - q.R); i <= at(q.x + q.R); i++) for (let j = at(q.y - q.R); j <= at(q.y + q.R); j++) { const k = i + ',' + j; grid.has(k) ? grid.get(k).push(q) : grid.set(k, [q]); } }
  return (b, own) => { if (wide.some(q => q !== own && on(b, q))) return true; for (let i = at(b.x0); i <= at(b.x1); i++) for (let j = at(b.y0); j <= at(b.y1); j++) if (grid.get(i + ',' + j)?.some(q => q !== own && on(b, q))) return true; return false; };
}
/* ROI labels that do not cover each other: the selected or highlighted ROI is placed first, then the rest in order;
   a label that cannot be placed beside its ROI without covering another label or the outline of another ROI is left out
   (hover the ROI to see it). */
function riPlaceLabels(g, items, f) {
  const placed = [], rings = LOOK.declutter ? riRingGrid(items) : null, fits = (b, it) => placed.every(p => b.x1 < p.x0 || b.x0 > p.x1 || b.y1 < p.y0 || b.y0 > p.y1) && !rings(b, it);
  items.sort((a, b) => (b.pri || 0) - (a.pri || 0));
  for (const it of items) {
    g.font = annFont(LOOK.label, f); const w = g.measureText(it.s).width, hgt = LOOK.label * f, R = it.R, gap = 4 * f;
    const cand = [[it.x - R * 0.7, it.y - R - gap], [it.x + R + gap, it.y + hgt / 2 - 1], [it.x - R * 0.7, it.y + R + gap + hgt], [it.x - R - gap - w, it.y + hgt / 2 - 1],
      [it.x + R * 0.7 + gap, it.y - R * 0.7 - gap], [it.x + R * 0.7 + gap, it.y + R * 0.7 + gap + hgt], [it.x - R * 0.7 - gap - w, it.y - R * 0.7 - gap], [it.x - R * 0.7 - gap - w, it.y + R * 0.7 + gap + hgt]];
    let pos = null;
    const box = ([x, y]) => ({ x0: x - 1, x1: x + w + 1, y0: y - hgt, y1: y + 2 });
    pos = LOOK.declutter ? cand.find(q => fits(box(q), it)) || (it.pri ? cand[0] : null) : cand[0]; if (pos) placed.push(box(pos));
    if (!pos) continue;
    annOutlined(g, it.s, pos[0], pos[1], LOOK.labelColor === 'roi' ? it.col : '#fff', f);
  }
}

/* Appearance belongs to the whole program, not to one task: it opens from the toolbar and from the File and View menus */
function lookOpen() {
  let d = $('#lookDlg'); if (d) { lookClose(); return; } d = document.createElement('div'); d.id = 'lookDlg'; d.className = 'lyDlg'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Appearance'); document.body.append(d); lookPanel();
  const r = $('#bLook').getBoundingClientRect(); d.style.left = Math.max(8, Math.min(r.left, innerWidth - d.offsetWidth - 8)) + 'px'; d.style.top = r.bottom + 6 + 'px'; d.style.maxHeight = innerHeight - r.bottom - 18 + 'px'; $('#bLook').classList.add('on');
}
function lookClose() { $('#lookDlg')?.remove(); $('#bLook')?.classList.remove('on'); }
document.addEventListener('pointerdown', e => { const d = document.getElementById('lookDlg'); if (d && !d.contains(e.target) && !e.target.closest('#bLook')) lookClose(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('lookDlg')) { lookClose(); e.stopPropagation(); } }, true);
function lookPanel() {
  const dlg = document.getElementById('lookDlg'); if (!dlg) return; let sec = document.getElementById('lookSec');
  if (!sec) { sec = document.createElement('div'); sec.id = 'lookSec'; dlg.append(sec); }
  const row = (label, el, tip) => { const d = document.createElement('div'); d.className = 'pcrow'; const s = document.createElement('span'); s.textContent = label; if (tip) d.title = tip; d.append(s, el); return d; };
  const seg = (k, opts) => { const w = document.createElement('div'); w.className = 'lookSeg'; for (const [t, v] of opts) { const b = document.createElement('button'); b.textContent = t; b.className = LOOK[k] === v ? 'on' : ''; b.onclick = () => lookSet(k, v); w.appendChild(b); } return w; };
  const sel = (k, opts) => { const s = document.createElement('select'); for (const [t, v] of opts) { const o = document.createElement('option'); o.textContent = t; o.value = String(v); s.appendChild(o); } s.value = String(LOOK[k]); s.onchange = () => lookSet(k, typeof LOOK_DEF[k] === 'number' ? +s.value : s.value); return s; };
  const rng = (k, a, b, st) => { const w = document.createDocumentFragment(), r = document.createElement('input'), n = document.createElement('input'); r.type = 'range'; n.type = 'number'; for (const e of [r, n]) { e.min = a; e.max = b; e.step = st; e.value = LOOK[k]; } const set = v => { LOOK[k] = v; r.value = n.value = v; store.set('look', LOOK); lookApply(); }; r.oninput = () => set(+r.value); r.ondblclick = () => set(LOOK_DEF[k]); n.onkeydown = e => { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === 'Enter') n.blur(); }; n.onchange = () => { const v = +n.value; set(n.value !== '' && v >= a && v <= b ? v : LOOK[k]); }; w.append(r, n); return w; };
  const head = document.createElement('div'), x = document.createElement('button'); head.className = 'lyH'; x.className = 'lyX'; x.textContent = '×'; x.title = 'Close (Esc)'; x.onclick = lookClose; head.append('Appearance', Object.assign(document.createElement('span'), { textContent: 'For the whole program' }), x); sec.replaceChildren(head);
  const th = row('Theme', seg('theme', [['Follow system', 'auto'], ['Light', 'light'], ['Dark', 'dark'], ['Midnight', 'midnight']]), 'Follow system: light or dark as this computer is set, and it changes with it. Images and measured values stay the same.'); th.classList.add('lookTheme'); sec.append(th);
  const acc = document.createElement('div'); acc.className = 'lookSw';
  for (const [n, c] of LOOK_ACCENTS) { const b = document.createElement('button'); b.title = n; b.style.background = c; b.className = LOOK.accent === c ? 'on' : ''; b.onclick = () => lookSet('accent', c); acc.appendChild(b); }
  const ci = document.createElement('input'); ci.type = 'color'; ci.value = LOOK.accent; ci.title = 'Any color'; ci.onchange = () => lookSet('accent', ci.value); acc.appendChild(ci);
  sec.append(row('Accent', acc));
  sec.append(row('Interface size', sel('ui', [['90 %', 0.9], ['100 %', 1], ['110 %', 1.1], ['125 %', 1.25]]), 'Size of all text and controls in this window'));
  sec.append(row('Image background', sel('stage', [['Black', '#000000'], ['Dark gray', '#1a1c20'], ['Mid gray', '#555a61'], ['White', '#ffffff']]), 'Color around the image'));
  const h = document.createElement('h4'); h.textContent = 'Curves and ROIs'; sec.append(h);
  sec.append(row('Curve width', rng('line', 1, 4, 0.5), 'Thickness of the curves in the plot (the selected ROI is drawn a little thicker)'));
  sec.append(row('ROI outline', rng('roiLine', 1, 4, 0.5), 'Thickness of ROI outlines on the image'));
  sec.append(row('Label size', rng('label', 9, 20, 1), 'Size of ROI names on the image'));
  sec.append(row('Label color', seg('labelColor', [['White', 'white'], ['ROI color', 'roi']])));
  const dc = document.createElement('label'); dc.className = 'chk'; dc.innerHTML = '<input type="checkbox"> hide labels that would overlap'; dc.firstChild.checked = LOOK.declutter; dc.firstChild.onchange = e => lookSet('declutter', e.target.checked);
  sec.append(row('Crowded labels', dc, 'When ROIs are close together, move labels beside their ROI, and leave out the ones that still overlap (hover an ROI to see its name)'));
  const rs = document.createElement('button'); rs.textContent = 'Reset appearance'; rs.onclick = () => { LOOK = Object.assign({}, LOOK_DEF); store.set('look', LOOK); lookApply(); lookPanel(); };
  const bb = document.createElement('div'); bb.className = 'btns'; bb.append(rs); sec.append(bb);
}
LOOK_SYS.addEventListener('change', () => { if (LOOK.theme === 'auto') lookApply(); });
if ($('#bLook')) $('#bLook').onclick = lookOpen;
lookApply();
