/* ================= appearance, signal names, label placement (2.0) ================= */
// Declared with var so code that runs earlier during start-up can test them safely.
var LOOK_DEF = { theme: 'dark', accent: '#4ea1ff', ui: 1, line: 2, roiLine: 2, label: 12, labelColor: 'white', declutter: true, stage: '#000000' };
var LOOK = Object.assign({}, LOOK_DEF, store.get('look') || {});
var LOOK_THEMES = {
  dark: { '--bg': '#111317', '--panel': '#17191e', '--panel2': '#20242a', '--line': '#2a2f36', '--text': '#e1e5ea', '--muted': '#8d96a1', '--hover': '#272c33', '--nav': '#141619', '--dlg': '#171a1f', '--soft': '#1c1f25', '--shade': 'rgba(217,221,227,.12)', '--ok': '#7fd1c7' },
  midnight: { '--bg': '#050607', '--panel': '#0b0c0e', '--panel2': '#131519', '--line': '#1f2227', '--text': '#e6e9ed', '--muted': '#858c96', '--hover': '#1b1e23', '--nav': '#08090b', '--dlg': '#0d0e11', '--soft': '#101215', '--shade': 'rgba(217,221,227,.10)', '--ok': '#7fd1c7' },
  light: { '--bg': '#eceef1', '--panel': '#f7f8fa', '--panel2': '#ffffff', '--line': '#d3d8de', '--text': '#1c222a', '--muted': '#5d6773', '--hover': '#e5e9ef', '--nav': '#eff1f4', '--dlg': '#ffffff', '--soft': '#f0f2f5', '--shade': 'rgba(40,60,90,.09)', '--ok': '#1f7f74' },
};
var LOOK_ACCENTS = [['Blue', '#4ea1ff'], ['Teal', '#2ec4b6'], ['Violet', '#9b7bff'], ['Amber', '#f0a830'], ['Rose', '#ef6f8f'], ['Green', '#5cc46b']];

function lookHex(c, a) { const n = parseInt(c.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; }
function lookApply() {
  const R = document.documentElement.style, T = LOOK_THEMES[LOOK.theme] || LOOK_THEMES.dark;
  for (const k in T) R.setProperty(k, T[k]);
  R.setProperty('--accent', LOOK.accent); R.setProperty('--accent-soft', lookHex(LOOK.accent, .16)); R.setProperty('--accent-line', lookHex(LOOK.accent, .45));
  R.setProperty('--sel', lookHex(LOOK.accent, LOOK.theme === 'light' ? .18 : .24)); R.setProperty('--stage', LOOK.stage);
  document.documentElement.dataset.theme = LOOK.theme;
  if (window.dvn && dvn.zoom) dvn.zoom(LOOK.ui);
  if (typeof S !== 'undefined' && S.h && typeof draw === 'function') { draw(); if (typeof riPlot === 'function') riPlot(); }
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

/* ROI labels that do not cover each other: the selected or highlighted ROI is placed first, then the rest in order;
   a label that cannot be placed beside its ROI without overlapping another is left out (hover the ROI to see it). */
function riPlaceLabels(g, items, f) {
  const placed = [], fits = b => placed.every(p => b.x1 < p.x0 || b.x0 > p.x1 || b.y1 < p.y0 || b.y0 > p.y1);
  items.sort((a, b) => (b.pri || 0) - (a.pri || 0));
  for (const it of items) {
    g.font = annFont(LOOK.label, f); const w = g.measureText(it.s).width, hgt = LOOK.label * f, R = it.R, gap = 4 * f;
    const cand = [[it.x - R * 0.7, it.y - R - gap], [it.x + R + gap, it.y + hgt / 2 - 1], [it.x - R * 0.7, it.y + R + gap + hgt], [it.x - R - gap - w, it.y + hgt / 2 - 1]];
    let pos = null;
    for (const [x, y] of LOOK.declutter ? cand : cand.slice(0, 1)) { const b = { x0: x - 1, x1: x + w + 1, y0: y - hgt, y1: y + 2 }; if (!LOOK.declutter || fits(b) || it.pri) { pos = [x, y]; placed.push(b); break; } }
    if (!pos) continue;
    annOutlined(g, it.s, pos[0], pos[1], LOOK.labelColor === 'roi' ? it.col : '#fff', f);
  }
}

/* the Appearance section in the right panel */
function lookPanel() {
  let sec = document.getElementById('lookSec');
  if (!sec) { sec = document.createElement('div'); sec.className = 'sec'; sec.id = 'lookSec'; const right = document.getElementById('right'); if (!right) return; right.appendChild(sec); }
  const row = (label, el, tip) => { const d = document.createElement('div'); d.className = 'pcrow lookRow'; const s = document.createElement('span'); s.textContent = label; if (tip) d.title = tip; d.append(s, el); return d; };
  const seg = (k, opts) => { const w = document.createElement('div'); w.className = 'lookSeg'; for (const [t, v] of opts) { const b = document.createElement('button'); b.textContent = t; b.className = LOOK[k] === v ? 'on' : ''; b.onclick = () => lookSet(k, v); w.appendChild(b); } return w; };
  const sel = (k, opts) => { const s = document.createElement('select'); for (const [t, v] of opts) { const o = document.createElement('option'); o.textContent = t; o.value = String(v); s.appendChild(o); } s.value = String(LOOK[k]); s.onchange = () => lookSet(k, typeof LOOK_DEF[k] === 'number' ? +s.value : s.value); return s; };
  const rng = (k, a, b, st) => { const w = document.createElement('div'); w.className = 'lookRng'; const r = document.createElement('input'); r.type = 'range'; r.min = a; r.max = b; r.step = st; r.value = LOOK[k]; const o = document.createElement('output'); o.textContent = LOOK[k]; r.oninput = () => { o.textContent = r.value; LOOK[k] = +r.value; store.set('look', LOOK); lookApply(); }; w.append(r, o); return w; };
  sec.innerHTML = '<h3>Appearance</h3>';
  sec.append(row('Theme', seg('theme', [['Dark', 'dark'], ['Midnight', 'midnight'], ['Light', 'light']])));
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
  const dc = document.createElement('label'); dc.className = 'chk'; dc.style.margin = '0'; dc.innerHTML = '<input type="checkbox"> hide labels that would overlap'; dc.firstChild.checked = LOOK.declutter; dc.firstChild.onchange = e => lookSet('declutter', e.target.checked);
  sec.append(row('Crowded labels', dc, 'When ROIs are close together, move labels beside their ROI, and leave out the ones that still overlap (hover an ROI to see its name)'));
  const rs = document.createElement('button'); rs.textContent = 'Reset appearance'; rs.onclick = () => { LOOK = Object.assign({}, LOOK_DEF); store.set('look', LOOK); lookApply(); lookPanel(); };
  const bb = document.createElement('div'); bb.className = 'btns'; bb.style.marginTop = '10px'; bb.append(rs); sec.append(bb);
}
lookApply();
