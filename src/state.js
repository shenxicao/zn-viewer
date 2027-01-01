/* ================= channels & colors ================= */
const COLORS = {
  Blue: [0, 0, 1], Green: [0, 1, 0], Red: [1, 0, 0], Magenta: [1, 0, 1], Cyan: [0, 1, 1],
  Yellow: [1, 1, 0], Orange: [1, .55, 0], Gray: [1, 1, 1],
};
// A channel's color is one of these names, or any other color as '#rrggbb'
function isColor(c) { return typeof c === 'string' && (Object.hasOwn(COLORS, c) || /^#[0-9a-f]{6}$/.test(c)); }
function rgbOf(c) { return COLORS[c] || (isColor(c) ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255) : COLORS.Gray); }
function hexOf(c) { return '#' + rgbOf(c).map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); }
function colorOfHex(s) { // what a person types: FF1800, #ff1800, #f10 -> the color as the app writes it; null when it is none
  let m = String(s).trim().replace(/^#/, '').toLowerCase(); if (/^[0-9a-f]{3}$/.test(m)) m = m.replace(/./g, '$&$&'); if (!/^[0-9a-f]{6}$/.test(m)) return null; m = '#' + m; return Object.keys(COLORS).find(k => hexOf(k) === m) || m;
}
function exactColor(r, g, b) { return r + g + b > 0 ? colorOfHex([r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')) : null; } // the color a file gives a channel (0-255); black would hide it
function colorOptions(sel, now) { sel.innerHTML = Object.keys(COLORS).concat(isColor(now) && !COLORS[now] ? [now] : []).map(k => `<option>${k}</option>`).join(''); sel.value = now; }
/* gamma: the brightness between the minimum (0) and the maximum (1) is raised to this power. Display only */
const toneOf = c => c.gamma > 0 && c.gamma !== 1 ? v => 255 * Math.pow(v / 255, c.gamma) : null;
function defaultColor(w, i, key) {
  const saved = store.get('colors', {});
  if (key && isColor(saved[key])) return saved[key];
  if (w && isColor(saved[w])) return saved[w];
  if (!(w > 0)) return 'Gray';
  if (w < 480) return 'Blue';
  if (w < 560) return 'Green';
  if (w < 640) return 'Red';
  if (w < 750) return 'Magenta';
  return ['Gray', 'Cyan', 'Yellow'][i % 3];
}
function dyeColor(name) { // a usual display color for a channel that is only known by the name of its dye
  const s = String(name || ''); if (!s) return null; if (znTransmitted(s)) return 'Gray';
  for (const [k, re] of [['Magenta', /cy-?5|\b6[34]\d|(af|alexa ?(fluor)? ?)6[3-9]\d|far.?red|draq5|sir\b|irfp/i], ['Red', /tritc|rfp|tomato|cherry|scarlet|ds-?red|cy-?3|rhod|texas|geco1a|rcamp|\b5[5-9]\d|(af|alexa ?(fluor)? ?)5[4-9]\d|orange/i], ['Green', /fitc|gfp|gcamp|cy-?2\b|fluo-?[348]|cal-?520|neongreen|venus|yfp|citrine|\b4[789]\d|(af|alexa ?(fluor)? ?)(488|5[0-3]\d)/i], ['Cyan', /cfp|cerulean|turquoise|\b4[45]\d/i], ['Blue', /dapi|hoechst|bfp|\b40\d|(af|alexa ?(fluor)? ?)40\d|pacific ?blue|fura/i]]) if (re.test(s)) return k;
  return null;
}
function waveLabel(w) { return w > 0 ? String(w) : (w < 0 ? 'TL' : '?'); }
function dyeName(w) { if (w < 0) return 'POL (transmitted light)'; if (!w) return ''; if (w < 400) return ''; if (w < 453) return 'DAPI'; if (w < 495) return 'CFP'; if (w < 536) return 'FITC'; if (w < 562) return 'YFP'; if (w < 610) return 'TRITC'; if (w < 650) return 'A594'; if (w < 750) return 'CY5'; return ''; }
const css = c => `rgb(${rgbOf(c).map(v => Math.round(v * 255)).join(',')})`;

/* ================= app state ================= */
const S = {
  root: null, rows: [], selRow: -1, openNode: null,
  h: null, z: 0, t: 0, proj: false, ch: [], selCh: 0, planes: [], hist: null,
  view: { scale: 1, ox: 0, oy: 0 }, scaleBar: store.get('scaleBar', true), playing: false,
};
const off = document.createElement('canvas'); const offCtx = off.getContext('2d');
let imgData = null, accR, accG, accB;
const PD = { hot: null, drag: null, side: null }, PD_SLIDES = []; // zn_plotdrag.js; here because the panels are drawn while the program is still loading
