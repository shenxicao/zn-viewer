/* ================= the Figure tab: several images in one figure (2.8.9) ================= */
// Every row is one image, every column one channel, the last column the merge. A box drawn in one panel gives the same area of every
// channel enlarged below. The figure is described once, as a list of objects in points (1/72 inch), and that one list is painted on
// the screen and written as PNG, SVG or PowerPoint, so all of them look the same. Files are only read.
// The idea comes from FluoPanel by вoн, https://github.com/Boh04/FluoPanel, with вoн's agreement. No code of FluoPanel is used.
// FG.rows: { id, path, name, label, h, z (0-based, 'max' or 'avg'), t, planes, cx, cy (center of the box, 0 to 1), busy }
// FG.ch: { name, color '#rrggbb', col (own column), mix (part of the merge), min, max, gamma, auto }
var FG = {
  rows: [], ch: [], id: 0, boxW: null, view: null, drag: null, cache: new Map(), frame: 0, warn: [],
  o: { mm: 183, gap: 2, pt: 7, bg: '#ffffff', gray: false, same: true, close: true, line: '#ffffff', bar: 'merge', barText: true, um: '', um2: '', dpi: 300 }
};
const FG_FONT = 'Arial, Helvetica, "Liberation Sans", sans-serif', FG_MAX = 24;
function fgOn() { return NATIVE && !!FG && WS.now === 'fig'; }
const fgHex = color => '#' + rgbOf(color).map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
const fgRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

/* ---------- images ---------- */
async function fgPick() {
  const list = await dvn.openDialog({ title: 'Add images to the figure', many: true, defaultPath: FG.rows[0] ? dvn.dirname(FG.rows[0].path) : nativeStartDir() });
  if (list?.length) await fgAdd(list.sort(natCmp).map(path => ({ path })));
}
async function fgAddOpen() { // the image in the window, with its section, time point, colors and brightness
  const p = S.openNode?.src?.path, h = S.h; if (!h || !p) { toast('Open an image first.'); return; }
  await fgAdd([{ path: p, pos: h.pos || 0, z: S.proj ? PC.mode === 'avg' ? 'avg' : 'max' : S.z, t: S.t, look: S.ch.map(c => ({ min: c.min, max: c.max, gamma: c.gamma || 1, color: fgHex(c.color) })) }]);
}
async function fgAdd(list) { // list: { path, pos, z, t, look, and label, cx, cy of a figure that is opened again }
  const bad = [], order = []; showBusy(true); fgSay('Opening…');
  try {
    for (const a of list) try {
      if (FG.rows.length >= FG_MAX) throw Error('a figure holds up to ' + FG_MAX + ' images');
      const h = await openImage(await nativeFile(a.path)); if (a.pos && h.np > 1) h.setPos(a.pos);
      if (FG.rows.length && h.nw !== FG.ch.length) throw Error('it has ' + h.nw + ' channels, the figure has ' + FG.ch.length);
      const r = { id: ++FG.id, path: a.path, name: dvn.basename(a.path), label: a.label ?? dvn.basename(a.path).replace(/(\.ome)?\.[^.]+$/i, ''), h, z: a.z ?? (h.nz > 1 ? 'max' : 0), t: a.t || 0, planes: null, cx: a.cx ?? 0.5, cy: a.cy ?? 0.5 };
      await fgRead(r); const f0 = FG.rows[0]?.h; if (f0 && h.waves.some((w, i) => { const a = fgChannel(f0, f0.waves[i], i).name, b = fgChannel(h, w, i).name; return a !== b && !/^Channel \d+$/.test(a) && !/^Channel \d+$/.test(b); })) order.push(r.name);
      if (!FG.rows.length) FG.ch = h.waves.map((w, i) => fgChannel(h, w, i, a.look?.[i]));
      FG.rows.push(r);
    } catch (e) { console.warn(e); bad.push(dvn.basename(a.path) + ': ' + e.message); }
  } finally { showBusy(false); fgSay(''); }
  fgRange(); fgUI(); if (bad.length) toast('Not added: ' + bad.join('\n'), 14000); else if (order.length) toast('The channels of ' + order.join(', ') + ' have other names than those of the first image. Check that every column shows the same stain.', 14000);
}
function fgChannel(h, w, i, look) {
  const label = h.labels?.[i] || waveLabel(w), name = h.names?.[i] || (w > 0 && dyeName(w)) || (/^c?\d*$|^\?$/i.test(label) ? 'Channel ' + (i + 1) : label);
  const color = h.colors?.[i], hex = /^#[0-9a-f]{6}$/i.test(color) ? color : fgHex(color || defaultColor(w, i, w ? 'w' + w : 'L' + label));
  return { name, color: look?.color || hex, col: true, mix: !(w < 0) && !znTransmitted(name), min: look ? look.min : 0, max: look ? look.max : 1, gamma: look?.gamma || 1, auto: !look };
}
async function fgRead(r) { // the planes that are shown, upright
  const h = r.h, out = []; pxTyped(h, r.path); if (h.nx * h.ny > 1.2e8) throw Error('the image is too large for a figure (' + h.nx + ' × ' + h.ny + ' pixels)');
  r.z = typeof r.z === 'number' ? clamp(Math.round(r.z), 0, h.nz - 1) : h.nz > 1 ? r.z : 0; r.t = clamp(Math.round(r.t), 0, h.nt - 1);
  for (let w = 0; w < h.nw; w++) out.push(adUpright(typeof r.z === 'string' ? await projectSections(h, w, r.t, r.z, 0, h.nz - 1) : (await readSections(h, [h.sec(w, r.z, r.t)]))[0], h));
  r.planes = out; r.auto = out.map(a => { const [lo, hi] = percentiles(a, h.px, 0.00175, 0.99825); return [lo, hi > lo ? hi : lo + 1]; }); r.rev = (r.rev || 0) + 1;
}
async function fgReread(r, change) { // another section, time point or series
  const old = { z: r.z, t: r.t, pos: r.h.pos || 0 }; showBusy(true);
  try { if (change.pos != null) { r.h.setPos(change.pos); if (r.h.nw !== FG.ch.length) throw Error('this series has ' + r.h.nw + ' channels, the figure has ' + FG.ch.length); r.z = r.h.nz > 1 ? 'max' : 0; r.t = 0; } if (change.z != null) r.z = change.z; if (change.t != null) r.t = change.t; await fgRead(r); }
  catch (e) { if (change.pos != null) r.h.setPos(old.pos); r.z = old.z; r.t = old.t; toast('Could not read ' + r.name + ': ' + e.message, 9000); }
  finally { showBusy(false); } fgRange(); fgUI();
}
function fgRange() { // automatic range of a channel over all images: from the lowest to the highest limit, so no image is cut more than alone
  if (FG.rows.length) FG.ch.forEach((c, i) => { if (c.auto) { c.min = Math.min(...FG.rows.map(r => r.auto[i][0])); c.max = Math.max(...FG.rows.map(r => r.auto[i][1])); } });
}
const fgLimits = (r, i) => FG.o.same ? [FG.ch[i].min, FG.ch[i].max] : r.auto[i];

/* ---------- going on after a restart ---------- */
// The main program keeps the last figure: which images, and how they are laid out. It hands back only files that were opened here before.
const fgState = () => JSON.stringify({ rows: FG.rows.map(r => ({ path: r.path, pos: r.h.pos || 0, z: r.z, t: r.t, label: r.label, cx: r.cx, cy: r.cy })), ch: FG.ch, boxW: FG.boxW, o: FG.o });
function fgKeep() {
  if (FG.hold || FG.drag || !FG.rows.length) return; const s = fgState(); if (s === FG.kept) return; FG.kept = s; clearTimeout(FG.timer);
  FG.timer = setTimeout(() => dvn.figure(s).then(() => store.set('fgLast', 1), e => console.warn(e)), 400);
}
async function fgBack() {
  let s = null; try { s = JSON.parse(await dvn.figure()); } catch (e) { console.warn(e); } if (!s?.rows?.length) { store.set('fgLast', 0); toast('The last figure cannot be opened again.'); fgUI(); return; }
  FG.hold = true;
  try {
    for (const k of Object.keys(FG.o)) if (typeof s.o?.[k] === typeof FG.o[k]) FG.o[k] = s.o[k];
    await fgAdd(s.rows); if (FG.rows.length && FG.ch.length === s.ch.length) FG.ch = s.ch; FG.boxW = s.boxW; fgRange();
  } finally { if (FG.rows.length) FG.kept = fgState(); FG.hold = false; } fgUI(); // files that are missing now are not forgotten until something is changed
}

/* ---------- the box ---------- */
const fgCal = () => FG.rows.length > 0 && FG.rows.every(r => r.h.dx > 0); // the box has one size in µm when every image has a scale
const fgBoxW = () => FG.boxW || (FG.rows[0] ? FG.rows[0].h.nx * 0.25 * (fgCal() ? FG.rows[0].h.dx : 1) : 0);
function fgCrop(r) { // whole pixels of the image, in the shape of the image
  const { nx, ny } = r.h, want = Math.round(fgBoxW() / (fgCal() ? r.h.dx : 1)), k = Math.min(nx, Math.max(4, want)), w = Math.min(k, nx), h = clamp(Math.round(w * ny / nx), 1, ny);
  return { x: clamp(Math.round(r.cx * nx - w / 2), 0, nx - w), y: clamp(Math.round(r.cy * ny - h / 2), 0, ny - h), w, h, short: want > nx };
}

/* ---------- the figure as a list of objects, in points ---------- */
function fgCols() {
  const one = FG.ch.map((c, i) => ({ name: c.name, ch: [i], gray: FG.o.gray })).filter(c => FG.ch[c.ch[0]].col), mix = FG.ch.map((c, i) => i).filter(i => FG.ch[i].mix);
  if (mix.length > 1) one.push({ name: 'Merge', ch: mix, merge: true }); return one;
}
const fgTextW = (() => { const g = document.createElement('canvas').getContext('2d'); return (t, pt) => { g.font = `${pt * 10}px ${FG_FONT}`; return g.measureText(t).width / 10; }; })();
function fgScene() {
  const o = FG.o, cols = fgCols(), W = o.mm / 25.4 * 72, ink = o.bg === '#000000' ? '#ffffff' : '#000000', L = [], warn = [], hit = []; if (!cols.length || !FG.rows.length) return null;
  const lab = Math.max(0, ...FG.rows.map(r => r.label ? fgTextW(r.label, o.pt) : 0)), left = lab ? lab + o.pt * 0.8 : 0, pw = (W - left - o.gap * (cols.length - 1)) / cols.length;
  if (pw < 12) return { W, H: 40, L: [], hit, warn: ['The figure is too narrow for these columns and names.'] };
  let y = cols.some(c => c.name) ? o.pt * 1.6 : 0; const xs = i => left + i * (pw + o.gap);
  cols.forEach((c, i) => c.name && L.push({ k: 'text', name: 'Column ' + c.name, text: c.name, x: xs(i) + pw / 2, y: o.pt * 1.05, pt: o.pt, at: 'middle', fill: ink }));
  const bars = (r, x, y, w, h, umPt, typed, which) => {
    const um = +typed > 0 ? +typed : niceBar(umPt, w * 0.2), len = um / umPt, th = Math.max(1, o.pt * 0.17), m = Math.min(w, h) * 0.05; if (len > w - 2 * m) { warn.push('The scale bar of ' + um + ' µm does not fit into the ' + which + ' of ' + r.name + '.'); return; }
    L.push({ k: 'fill', name: 'Scale bar ' + um + ' µm', x: x + w - m - len, y: y + h - m - th, w: len, h: th, fill: '#ffffff', um });
    if (o.barText) L.push({ k: 'text', name: 'Scale bar text', text: fgUm(um), x: x + w - m - len / 2, y: y + h - m - th - o.pt * 0.35, pt: o.pt * 0.9, at: 'middle', fill: '#ffffff' });
  };
  FG.rows.forEach((r, ri) => {
    if (ri) y += o.gap; const { nx, ny, dx } = r.h, ph = pw * ny / nx, c = fgCrop(r), y0 = y, ch = pw * c.h / c.w, y2 = y + ph + o.gap;
    if (dx > 0 && r.h.dy > 0 && Math.abs(r.h.dy / dx - 1) > 0.01) warn.push(r.name + ' has pixels that are not square. The scale bar is right only from left to right.');
    if (o.close && c.short) warn.push('The box is larger than ' + r.name + ', so its enlarged area is smaller than the others.');
    if (!(dx > 0) && o.bar !== 'none') warn.push(r.name + ' has no scale, so it gets no scale bar.');
    cols.forEach((col, i) => {
      const x = xs(i), bar = dx > 0 && (o.bar === 'all' || o.bar === 'last' && i === cols.length - 1 || o.bar === 'merge' && (col.merge || !cols.at(-1).merge && i === cols.length - 1)); hit.push({ r, x, y: y0, w: pw, h: ph });
      L.push({ k: 'img', name: (r.label || r.name) + ' ' + col.name, r, col, crop: { x: 0, y: 0, w: nx, h: ny }, x, y: y0, w: pw, h: ph });
      if (o.close) L.push({ k: 'box', name: 'Box', x: x + c.x / nx * pw, y: y0 + c.y / ny * ph, w: c.w / nx * pw, h: c.h / ny * ph, stroke: o.line, sw: 0.75 });
      if (bar) bars(r, x, y0, pw, ph, dx * nx / pw, o.um, 'overview');
      if (o.close) { L.push({ k: 'img', name: (r.label || r.name) + ' ' + col.name + ' enlarged', r, col, crop: c, x, y: y2, w: pw, h: ch }); if (bar) bars(r, x, y2, pw, ch, dx * c.w / pw, o.um2, 'enlarged area'); }
    });
    y = o.close ? y2 + ch : y0 + ph; if (r.label) L.push({ k: 'text', name: 'Row ' + r.label, text: r.label, x: 0, y: y0 + ph / 2 + o.pt * 0.35, pt: o.pt, at: 'start', fill: ink });
  });
  const dx = FG.rows.map(r => r.h.dx); if (fgCal() && Math.max(...dx.map((d, i) => d * FG.rows[i].h.nx)) > 1.01 * Math.min(...dx.map((d, i) => d * FG.rows[i].h.nx))) warn.push('The images do not show areas of the same width, so rows have different magnifications. Compare sizes with the scale bars.');
  if (o.same && new Set(FG.rows.map(r => r.h.px.name)).size > 1) warn.push('The images have different bit depths. One brightness range does not make them comparable.');
  if (!o.same) warn.push('Every image has its own brightness, so intensities cannot be compared between rows.');
  return { W, H: y, L, hit, warn };
}
const fgUm = um => um >= 1000 ? +(um / 1000).toPrecision(4) + ' mm' : um < 1 ? +(um * 1000).toPrecision(4) + ' nm' : +um.toPrecision(4) + ' µm';

/* ---------- pixels ---------- */
function fgPicture(q, dpi) { // one panel: one picture pixel per image pixel, or fewer when the image has more than the resolution asked for
  const { r, col, crop: c } = q, most = Math.max(1, Math.round(q.w / 72 * dpi)), look = col.ch.map(i => [FG.ch[i].color, ...fgLimits(r, i), FG.ch[i].gamma]), key = JSON.stringify([r.id, r.rev, c.x, c.y, c.w, c.h, col.ch, !!col.gray, look, Math.min(most, c.w)]);
  let o = FG.cache.get(key); if (o) { FG.cache.delete(key); FG.cache.set(key, o); return o; }
  o = document.createElement('canvas'); o.width = c.w; o.height = c.h; const g = o.getContext('2d'), im = g.createImageData(c.w, c.h), d = im.data;
  col.ch.forEach((i, k) => { // shown = 255 ((value - min) / (max - min)) ^ gamma, cut at 0 and 255, times the color; colors are added
    const a = r.planes[i], [hex, lo, hi] = look[k], [R, G, B] = col.gray ? [1, 1, 1] : fgRgb(hex), sc = 255 / Math.max(hi - lo, 1e-12), tone = toneOf(FG.ch[i]);
    for (let y = 0, j = 0; y < c.h; y++) for (let x = 0, s = (c.y + y) * r.h.nx + c.x; x < c.w; x++, s++, j += 4) { let v = (a[s] - lo) * sc; if (!(v > 0)) continue; if (v > 255) v = 255; else if (tone) v = tone(v); d[j] += v * R; d[j + 1] += v * G; d[j + 2] += v * B; } // a clamped array: sums stop at 255
  });
  for (let j = 3; j < d.length; j += 4) d[j] = 255; g.putImageData(im, 0, 0);
  if (c.w > most) { const s = document.createElement('canvas'); s.width = most; s.height = Math.max(1, Math.round(c.h * most / c.w)); const t = s.getContext('2d'); t.imageSmoothingQuality = 'high'; t.drawImage(o, 0, 0, s.width, s.height); o = s; }
  FG.cache.set(key, o); let sum = 0; for (const v of FG.cache.values()) sum += v.width * v.height; for (const [k, v] of FG.cache) { if (sum < 6e7 || k === key) break; sum -= v.width * v.height; FG.cache.delete(k); }
  return o;
}
function fgPaint(g, s, k, dpi) { // k: pixels per point
  const R = Math.round; g.fillStyle = FG.o.bg; g.fillRect(0, 0, R(s.W * k), R(s.H * k));
  for (const q of s.L) {
    const x = R(q.x * k), y = R(q.y * k);
    if (q.k === 'img') { const c = fgPicture(q, dpi), w = R((q.x + q.w) * k) - x, h = R((q.y + q.h) * k) - y; g.imageSmoothingEnabled = c.width > w; g.imageSmoothingQuality = 'high'; g.drawImage(c, x, y, w, h); }
    else if (q.k === 'fill') { g.fillStyle = q.fill; g.fillRect(q.x * k, y, q.w * k, Math.max(1, R(q.h * k))); }
    else if (q.k === 'box') { g.strokeStyle = q.stroke; g.lineWidth = Math.max(1, q.sw * k); g.strokeRect(q.x * k, q.y * k, q.w * k, q.h * k); }
    else { g.fillStyle = q.fill; g.font = `${q.pt * k}px ${FG_FONT}`; g.textAlign = { start: 'left', middle: 'center' }[q.at]; g.textBaseline = 'alphabetic'; g.fillText(q.text, q.x * k, q.y * k); }
  }
}

/* ---------- files ---------- */
const fgXml = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fgPngOf = async c => new Uint8Array(await (await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(Error('the picture is too large')), 'image/png'))).arrayBuffer());
function fgCrc(b) { const t = fgCrc.t ||= Uint32Array.from({ length: 256 }, (_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1; return i; }); let c = -1; for (let i = 0; i < b.length; i++) c = t[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; }
async function fgPNG(s, dpi) { // with the resolution written into the file, so that it is placed at its real size
  const k = dpi / 72, c = document.createElement('canvas'); c.width = Math.round(s.W * k); c.height = Math.round(s.H * k); if (c.width > 16000 || c.height > 16000 || c.width * c.height > 1.6e8) throw Error('the picture would be too large. Choose a lower resolution or fewer images');
  fgPaint(c.getContext('2d'), s, k, dpi); const p = await fgPngOf(c), h = new Uint8Array(21), v = new DataView(h.buffer); v.setUint32(0, 9); h.set([112, 72, 89, 115], 4); v.setUint32(8, Math.round(dpi / 0.0254)); v.setUint32(12, Math.round(dpi / 0.0254)); h[16] = 1; v.setUint32(17, fgCrc(h.subarray(4, 17)));
  const out = new Uint8Array(p.length + 21); out.set(p.subarray(0, 33)); out.set(h, 33); out.set(p.subarray(33), 54); return out;
}
async function fgSVG(s, dpi) {
  const n = v => +v.toFixed(3), L = [`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${n(s.W / 72 * 25.4)}mm" height="${n(s.H / 72 * 25.4)}mm" viewBox="0 0 ${n(s.W)} ${n(s.H)}">`, `<rect width="100%" height="100%" fill="${FG.o.bg}"/>`];
  for (const q of s.L) {
    const at = `x="${n(q.x)}" y="${n(q.y)}"`, size = q.k === 'text' ? '' : `width="${n(q.w)}" height="${n(q.h)}"`;
    if (q.k === 'img') { const b = await fgPngOf(fgPicture(q, dpi)); let t = ''; for (let i = 0; i < b.length; i += 24576) t += String.fromCharCode(...b.subarray(i, i + 24576)); L.push(`<image ${at} ${size} preserveAspectRatio="none" style="image-rendering:pixelated" xlink:href="data:image/png;base64,${btoa(t)}"><title>${fgXml(q.name)}</title></image>`); }
    else if (q.k === 'fill') L.push(`<rect ${at} ${size} fill="${q.fill}"/>`);
    else if (q.k === 'box') L.push(`<rect ${at} ${size} fill="none" stroke="${q.stroke}" stroke-width="${q.sw}"/>`);
    else L.push(`<text ${at} font-family="Arial, Helvetica, sans-serif" font-size="${n(q.pt)}" text-anchor="${q.at}" fill="${q.fill}">${fgXml(q.text)}</text>`);
  }
  return L.join('\n') + '\n</svg>\n';
}
async function fgPPTX(s, dpi, about) { // one slide of the size of the figure; every panel, name, box and bar is an object of its own
  const E = v => Math.round(v * 12700), W = Math.max(72, s.W), H = Math.max(72, s.H); if (W > 4032 || H > 4032) throw Error('the figure is larger than a PowerPoint slide can be (142 cm)');
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', O = 'http://schemas.openxmlformats.org/', T = O + 'officeDocument/2006/relationships', ns = `xmlns:a="${O}drawingml/2006/main" xmlns:r="${T}" xmlns:p="${O}presentationml/2006/main"`, hex = c => `<a:solidFill><a:srgbClr val="${c.slice(1).toUpperCase()}"/></a:solidFill>`, files = [], pics = [];
  const rels = l => X + `<Relationships xmlns="${O}package/2006/relationships">` + l.map(([id, type, to]) => `<Relationship Id="${id}" Type="${/^http/.test(type) ? type : T + '/' + type}" Target="${to}"/>`).join('') + '</Relationships>';
  const frame = q => `<a:xfrm><a:off x="${E(q.x)}" y="${E(q.y)}"/><a:ext cx="${E(q.w)}" cy="${E(q.h)}"/></a:xfrm>`, rect = '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>', shapes = [];
  for (const [i, q] of s.L.entries()) {
    const id = `<p:cNvPr id="${i + 2}" name="${fgXml(q.name)}"/>`;
    if (q.k === 'img') { const n = pics.length + 1; pics.push(['ppt/media/panel' + n + '.png', pvPng(await fgPngOf(fgPicture(q, dpi)), about)]); shapes.push(`<p:pic><p:nvPicPr>${id}<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId${n + 1}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${frame(q)}${rect}</p:spPr></p:pic>`); }
    else if (q.k === 'text') {
      const w = fgTextW(q.text, q.pt) + q.pt * 0.3, at = { x: q.at === 'middle' ? q.x - w / 2 : q.x, y: q.y - q.pt * 0.93, w, h: q.pt * 1.25 };
      shapes.push(`<p:sp><p:nvSpPr>${id}<p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${frame(at)}${rect}<a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr algn="${q.at === 'middle' ? 'ctr' : 'l'}"/><a:r><a:rPr lang="en-US" sz="${Math.round(q.pt * 100)}" dirty="0">${hex(q.fill)}<a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:rPr><a:t>${fgXml(q.text)}</a:t></a:r></a:p></p:txBody></p:sp>`);
    } else shapes.push(`<p:sp><p:nvSpPr>${id}<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${frame(q)}${rect}${q.k === 'fill' ? hex(q.fill) + '<a:ln><a:noFill/></a:ln>' : `<a:noFill/><a:ln w="${E(q.sw)}">${hex(q.stroke)}<a:miter lim="800000"/></a:ln>`}</p:spPr></p:sp>`);
  }
  const tree = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>', P = 'application/vnd.openxmlformats-officedocument.presentationml.', scheme = ['dk1 000000', 'lt1 FFFFFF', 'dk2 44546A', 'lt2 E7E6E6', 'accent1 4472C4', 'accent2 ED7D31', 'accent3 A5A5A5', 'accent4 FFC000', 'accent5 5B9BD5', 'accent6 70AD47', 'hlink 0563C1', 'folHlink 954F72'].map(c => { const [n, v] = c.split(' '); return `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`; }).join(''), font = '<a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/>', any = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  files.push(['[Content_Types].xml', X + `<Types xmlns="${O}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${about ? '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' : ''}<Override PartName="/ppt/presentation.xml" ContentType="${P}presentation.main+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="${P}slide+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${P}slideLayout+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${P}slideMaster+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>`],
    ['_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml']]).replace('</Relationships>', about ? `<Relationship Id="rId2" Type="${O}package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` : '</Relationships>')],
    ...(about ? [['docProps/core.xml', X + `<cp:coreProperties xmlns:cp="${O}package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>ZN Viewer ${ZN_VERSION}</dc:creator><dc:description>${znEsc(about)}</dc:description></cp:coreProperties>`]] : []),
    ['ppt/presentation.xml', X + `<p:presentation ${ns} autoCompressPictures="0"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst><p:sldSz cx="${E(W)}" cy="${E(H)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`],
    ['ppt/_rels/presentation.xml.rels', rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'slide', 'slides/slide1.xml'], ['rId3', 'theme', 'theme/theme1.xml']])],
    ['ppt/slideMasters/slideMaster1.xml', X + `<p:sldMaster ${ns}><p:cSld><p:bg><p:bgPr>${hex('#ffffff')}<a:effectLst/></p:bgPr></p:bg><p:spTree>${tree}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`],
    ['ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']])],
    ['ppt/slideLayouts/slideLayout1.xml', X + `<p:sldLayout ${ns} type="blank"><p:cSld name="Blank"><p:spTree>${tree}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`],
    ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']])],
    ['ppt/theme/theme1.xml', X + `<a:theme xmlns:a="${O}drawingml/2006/main" name="Figure"><a:themeElements><a:clrScheme name="Figure">${scheme}</a:clrScheme><a:fontScheme name="Figure"><a:majorFont>${font}</a:majorFont><a:minorFont>${font}</a:minorFont></a:fontScheme><a:fmtScheme name="Figure"><a:fillStyleLst>${any.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${`<a:ln w="9525">${any}</a:ln>`.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${any.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`],
    ['ppt/slides/slide1.xml', X + `<p:sld ${ns}><p:cSld><p:bg><p:bgPr>${hex(FG.o.bg)}<a:effectLst/></p:bgPr></p:bg><p:spTree>${tree}${shapes.join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`],
    ['ppt/slides/_rels/slide1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ...pics.map((p, i) => ['rId' + (i + 2), 'image', '../media/panel' + (i + 1) + '.png'])])], ...pics);
  return fgZip(files);
}
function fgZip(files) { // stored, not compressed: the pictures already are
  const enc = new TextEncoder(), head = [], dir = []; let at = 0, size = 0;
  for (const [name, data] of files) {
    const n = enc.encode(name), b = typeof data === 'string' ? enc.encode(data) : data, crc = fgCrc(b), a = new Uint8Array(30 + n.length), d = new Uint8Array(46 + n.length), v = new DataView(a.buffer), w = new DataView(d.buffer);
    v.setUint32(0, 0x04034b50, true); w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true);
    for (const [q, o] of [[v, 4], [w, 6]]) { q.setUint16(o, 20, true); q.setUint16(o + 8, 33, true); q.setUint32(o + 10, crc, true); q.setUint32(o + 14, b.length, true); q.setUint32(o + 18, b.length, true); q.setUint16(o + 22, n.length, true); }
    w.setUint32(42, at, true); a.set(n, 30); d.set(n, 46); head.push(a, b); dir.push(d); at += a.length + b.length; size += d.length;
  }
  const e = new Uint8Array(22), v = new DataView(e.buffer); v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true);
  const all = [...head, ...dir, e], out = new Uint8Array(all.reduce((s, b) => s + b.length, 0)); let p = 0; for (const b of all) { out.set(b, p); p += b.length; } return out;
}
function fgRecord(name, s) { // everything needed to make the figure again
  const o = FG.o, u = fgCal() ? 'um' : 'px', L = ['ZN Viewer ' + ZN_VERSION + ' (Figure tab)', 'Figure: ' + name, `Size: ${(s.W / 72 * 25.4).toFixed(1)} x ${(s.H / 72 * 25.4).toFixed(1)} mm, ${o.dpi} dpi at most`, '', 'Shown = 255 ((value - min) / (max - min)) ^ gamma, cut at 0 and 255, times the channel color; the colors of a merge are added. The image files were not changed.', o.same ? 'Brightness: one range per channel for all images.' : 'Brightness: every image has its own range. Intensities cannot be compared between images.', '', 'Channels'];
  FG.ch.forEach((c, i) => L.push(`  ${i + 1} ${c.name}: color ${c.color}${o.gray ? ' (gray in its own column)' : ''}, ${[c.col && 'own column', c.mix && 'in the merge'].filter(Boolean).join(', ') || 'not shown'}${o.same ? `, display ${+c.min.toPrecision(7)} to ${+c.max.toPrecision(7)}${c.auto ? ' (automatic: percentiles 0.175 and 99.825 of every image, lowest and highest)' : ''}` : ''}${c.gamma !== 1 ? ', gamma ' + c.gamma : ''}`));
  L.push('', 'Images'); for (const r of FG.rows) {
    const c = fgCrop(r), h = r.h; L.push(`  ${r.label || '(no name)'}: ${r.name}`, `    ${h.np > 1 ? 'position ' + ((h.pos || 0) + 1) + ', ' : ''}${typeof r.z === 'string' ? (r.z === 'max' ? 'maximum' : 'average') + ' projection of ' + h.nz + ' sections' : 'section ' + (r.z + 1) + ' of ' + h.nz}, time point ${r.t + 1} of ${h.nt}, ${h.nx} x ${h.ny} px, ${h.dx > 0 ? +h.dx.toPrecision(6) + ' um per px' + pxNote(h) : 'no scale in the file'}`); if (h.steps?.length) L.push('    processed before: ' + h.steps.map(znStepText).join('; '));
    if (o.close) L.push(`    enlarged: x ${c.x} to ${c.x + c.w - 1}, y ${c.y} to ${c.y + c.h - 1} px (from 0, top left)`); if (!o.same) L.push('    display ' + r.auto.map((a, i) => `${i + 1}: ${+a[0].toPrecision(7)} to ${+a[1].toPrecision(7)}`).join('; '));
  }
  if (o.close) L.push('', 'Width of the box: ' + +fgBoxW().toPrecision(5) + ' ' + u); if (s.warn.length) L.push('', 'Notes', ...s.warn.map(w => '  ' + w)); return L.join('\r\n') + '\r\n';
}
async function fgSave(ext) {
  const s = fgScene(); if (!s?.L.length) return; const type = { png: 'PNG picture', svg: 'SVG drawing (editable)', pptx: 'PowerPoint slide (editable)' }[ext];
  let p = await dvn.saveDialog({ title: 'Save figure', defaultPath: dvn.join(store.get('fgDir', dvn.dirname(FG.rows[0].path)), 'figure.' + ext), filters: [{ name: type, extensions: [ext] }] }); if (!p) return; if (!p.toLowerCase().endsWith('.' + ext)) p += '.' + ext;
  store.set('fgDir', dvn.dirname(p)); showBusy(true); fgSay('Saving…');
  try {
    const { inside } = await pvRecord(p, fgRecord(dvn.basename(p), s), { sources: [...new Set(FG.rows.flatMap(r => [r.path, ...(r.h.setFiles || [])]))], previous: [...new Set(FG.rows.map(r => r.h.recordId).filter(Boolean))], data: { figure: { ...JSON.parse(fgState()), rows: JSON.parse(fgState()).rows.map(({ path, ...r }) => ({ file: dvn.basename(path), ...r })) } } });
    if (ext === 'svg') await dvn.writeText(p, await fgSVG(s, FG.o.dpi)); else await dvn.writeBytes(p, ext === 'png' ? await fgPNG(s, FG.o.dpi) : await fgPPTX(s, FG.o.dpi, inside));
    toastOk('Saved ' + dvn.basename(p) + ' and its record.');
  } catch (e) { toast('Could not save: ' + e.message, 9000); } finally { showBusy(false); fgSay(''); }
}

/* ---------- on the screen ---------- */
function fgSay(t) { const s = $('#fgSay'); if (s) s.textContent = t; }
function fgDraw() { if (!FG.frame) FG.frame = requestAnimationFrame(() => { FG.frame = 0; fgShow(); }); }
function fgShow() {
  if (!fgOn() || !$('#fgView')) return; const s = fgScene(), wrap = $('#fgWrap'), cv = $('#fgCv'), has = FG.rows.length > 0; $('#fgEmpty').hidden = has; $('#fgLast').hidden = !store.get('fgLast', 0); wrap.hidden = !has; if (!has) return;
  const warn = $('#fgWarn'), list = s ? [...new Set(s.warn)] : ['Tick at least one column.'], sig = list.join('|'); if (warn && warn.dataset.sig !== sig) { warn.dataset.sig = sig; warn.replaceChildren(...list.map(w => znNew('p', '', w))); warn.hidden = !list.length; }
  cv.hidden = !s; if (!s) return; const dpr = devicePixelRatio || 1, W = Math.max(200, wrap.clientWidth - 40), fit = Math.min(W / s.W, Math.max(200, wrap.clientHeight - 40) / s.H), css = Math.max(fit, Math.min(W / s.W, 1.6)), k = Math.min(css * dpr, 15000 / s.H); // tall figures scroll
  const w = Math.round(s.W * k), h = Math.round(s.H * k); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } cv.style.width = w / dpr + 'px'; cv.style.height = h / dpr + 'px'; FG.view = { s, css: k / dpr }; fgPaint(cv.getContext('2d'), s, k, Math.min(FG.o.dpi, k * 72));
  fgKeep(); const e = $('#fgSize'); if (e) e.textContent = `${(s.W / 72 * 25.4).toFixed(0)} × ${(s.H / 72 * 25.4).toFixed(0)} mm`;
}
function fgBuild() {
  const v = znNew('div'); v.id = 'fgView';
  v.innerHTML = '<div id="fgWrap"><canvas id="fgCv" title="Drag the box to choose the enlarged area. Drag its lower right corner to change its size in every image."></canvas></div><div id="fgEmpty"><h2>Figure from several images</h2><p>One row for each image, one column for each channel, and the merge. The same area of every channel can be shown enlarged below.</p><div class="btns"><button class="big primary" id="fgBig">Add images…</button><button class="big" id="fgLast" hidden>Continue the last figure</button></div><p>The images need the same number of channels in the same order.</p></div><div id="fgSay" class="znHint"></div>';
  $('#main').append(v); $('#fgBig').onclick = fgPick; $('#fgLast').onclick = fgBack; const cv = $('#fgCv'), at = e => { const b = cv.getBoundingClientRect(), k = FG.view.css; return [(e.clientX - b.left) / k, (e.clientY - b.top) / k]; };
  const find = e => { if (!FG.view || !FG.o.close) return null; const [x, y] = at(e), p = FG.view.s.hit.find(q => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h); if (!p) return null; const c = fgCrop(p.r), nx = p.r.h.nx, ny = p.r.h.ny, bx = p.x + (c.x + c.w) / nx * p.w, by = p.y + (c.y + c.h) / ny * p.h, near = 6 / FG.view.css; return { p, x, y, c, size: Math.hypot(x - bx, y - by) < near, inside: x > p.x + c.x / nx * p.w && x < bx && y > p.y + c.y / ny * p.h && y < by }; };
  cv.addEventListener('pointerdown', e => { if (e.button) return; const f = find(e); if (!f) return; cv.setPointerCapture(e.pointerId); const { p, c } = f, r = p.r; if (!f.size && !f.inside) { r.cx = (f.x - p.x) / p.w; r.cy = (f.y - p.y) / p.h; } const k = fgCrop(r); r.cx = (k.x + k.w / 2) / r.h.nx; r.cy = (k.y + k.h / 2) / r.h.ny; FG.drag = { p, size: f.size, x: f.x, y: f.y, cx: r.cx, cy: r.cy, left: c.x / r.h.nx, top: c.y / r.h.ny }; fgDraw(); });
  cv.addEventListener('pointermove', e => {
    const d = FG.drag; if (!d) { const f = find(e); cv.style.cursor = !f ? '' : f.size ? 'nwse-resize' : f.inside ? 'move' : 'crosshair'; return; } const [x, y] = at(e), r = d.p.r;
    if (d.size) { const w = clamp((x - d.p.x) / d.p.w - d.left, 4 / r.h.nx, Math.min(1 - d.left, 1 - d.top)); FG.boxW = +(w * r.h.nx * (fgCal() ? r.h.dx : 1)).toPrecision(4); r.cx = d.left + w / 2; r.cy = d.top + w / 2; }
    else { const c = fgCrop(r), hw = c.w / r.h.nx / 2, hh = c.h / r.h.ny / 2; r.cx = clamp(d.cx + (x - d.x) / d.p.w, hw, 1 - hw); r.cy = clamp(d.cy + (y - d.y) / d.p.h, hh, 1 - hh); } fgDraw();
  });
  const end = () => { if (FG.drag) { FG.drag = null; fgPanel(); } }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  const place = () => { if (!fgOn()) return; const m = $('#main').getBoundingClientRect(), c = $('#center').getBoundingClientRect(); Object.assign(v.style, { left: c.left - m.left + 'px', top: c.top - m.top + 'px', width: c.width + 'px', height: c.height + 'px' }); fgDraw(); }; FG.place = place; new ResizeObserver(place).observe($('#center'));
  window.addEventListener('keydown', e => { // the image behind must not react to keys
    if (!fgOn() || e.target.closest?.('input,textarea,select,dialog,#lyDlg,#tree')) return; const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(); if (mod && /^[kr/]$/.test(k) || /^(F\d+|Tab|Escape|Enter| )$/.test(e.key)) return;
    if (mod && k === 'o') { e.preventDefault(); fgPick(); } else if (mod && k === 's') { e.preventDefault(); if (FG.rows.length) fgSave('png'); } e.stopImmediatePropagation();
  }, true);
}
function fgSync() { // called whenever the tab changes
  const on = fgOn(); document.body.classList.toggle('fgOn', on); if (!on) return; if (!$('#fgView')) fgBuild(); FG.place(); fgPanel();
}
function fgUI() { fgPanel(); fgDraw(); }
function fgTool(sec) { if (!$('#fgPanel')) { const p = znNew('div'); p.id = 'fgPanel'; sec.replaceChildren(p); } sec.dataset.rec = ''; fgPanel(); }
function fgPanel() {
  const box = $('#fgPanel'); if (!box || !fgOn()) return; const a = document.activeElement, focus = box.contains(a) ? a.dataset.k : null, o = FG.o, out = [], h = t => out.push(znNew('h3', '', t));
  const btn = (t, tip, f, cls = '') => { const b = znNew('button', cls, t); b.title = tip; b.onclick = f; return b; };
  const input = (k, type, v, tip, f) => { const i = znNew('input'); i.type = type; i.dataset.k = k; if (type === 'checkbox') i.checked = v; else i.value = v ?? ''; if (type === 'number') i.step = 'any'; i.title = tip; i.setAttribute('aria-label', tip); i[type === 'color' ? 'oninput' : 'onchange'] = () => { f(type === 'checkbox' ? i.checked : i.value.trim()); type === 'color' ? fgDraw() : fgUI(); }; i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); }; return i; };
  const select = (k, list, v, tip, f) => { const s = znNew('select'); s.dataset.k = k; s.title = tip; s.setAttribute('aria-label', tip); for (const [x, t] of list) { const p = znNew('option', '', t); p.value = x; s.append(p); } s.value = String(v); s.onchange = () => { f(s.value); fgUI(); }; return s; };
  const row = (t, ...e) => { const l = znNew('label', 'recSet'); l.append(znNew('span', '', t), ...e); out.push(l); }, tick = (k, t, tip, v, f) => { const l = znNew('label', 'chk'); l.title = tip; l.append(input(k, 'checkbox', v, tip, f), ' ' + t); out.push(l); }, num = (v, lo, hi, d) => { const x = parseFloat(String(v).replace(',', '.')); return Number.isFinite(x) ? clamp(x, lo, hi) : d; };
  h('Images'); const add = znNew('div', 'btns'), open = btn('Add the open image', 'With the section, colors and brightness you chose for it', fgAddOpen); open.id = 'fgOpen'; open.disabled = !S.openNode?.src?.path || !S.h; add.append(btn('Add images…', 'One row for each image', fgPick, 'primary'), open); if (FG.rows.length) add.append(btn('New figure', 'Empties the figure. The images stay, and Continue the last figure brings it back until you add images.', () => { FG.rows = []; FG.boxW = null; fgUI(); })); out.push(add);
  FG.rows.forEach((r, i) => {
    const d = znNew('div', 'fgRow'), f = znNew('small', '', r.name), l = input('l' + r.id, 'text', r.label, 'Name of the row', v => { r.label = v; }), set = znNew('div', 'fgSet'), hh = r.h; f.title = r.path; f.setAttribute('translate', 'no'); l.setAttribute('translate', 'no');
    const up = btn('↑', 'Move up', () => { FG.rows.splice(i - 1, 0, FG.rows.splice(i, 1)[0]); fgUI(); }, 'recX'); up.disabled = !i; d.append(l, up, btn('×', 'Take this image out of the figure. The file stays.', () => { FG.rows = FG.rows.filter(x => x !== r); fgRange(); fgUI(); }, 'recX'), f);
    if (hh.np > 1) { const s = select('p' + r.id, Array.from({ length: hh.np }, (_, k) => [k, hh.posNames?.[k] || 'Position ' + (k + 1)]), hh.pos || 0, 'Which image of the file', v => fgReread(r, { pos: +v })); s.setAttribute('translate', 'no'); set.append(s); }
    if (hh.nz > 1) set.append(select('z' + r.id, [['max', 'Maximum projection'], ['avg', 'Average projection'], ...Array.from({ length: hh.nz }, (_, k) => [k, 'Section ' + (k + 1)])], r.z, 'Section or projection', v => fgReread(r, { z: /^\d/.test(v) ? +v : v })));
    if (hh.nt > 1) set.append(input('t' + r.id, 'number', r.t + 1, 'Time point, 1 to ' + hh.nt, v => fgReread(r, { t: num(v, 1, hh.nt, r.t + 1) - 1 }))); if (set.childElementCount) d.append(set); out.push(d);
  });
  if (FG.rows.length) {
    h('Channels'); const t = znNew('div', 'fgCh'); t.append(...['', 'Name', 'Column', 'Merge'].map(x => znNew('small', '', x)));
    FG.ch.forEach((c, i) => {
      const n = input('n' + i, 'text', c.name, 'Name above the column', v => { c.name = v; }); n.setAttribute('translate', 'no'); t.append(input('c' + i, 'color', c.color, 'Color of ' + c.name, v => { c.color = v; }), n, input('k' + i, 'checkbox', c.col, 'Show this channel in a column of its own', v => { c.col = v; }), input('m' + i, 'checkbox', c.mix, 'Add this channel to the merge', v => { c.mix = v; }));
      if (o.same) { const d = znNew('div', 'fgLim'), lim = k => input(k + i, 'number', +c[k].toPrecision(6), k === 'min' ? 'Value shown as black' : 'Value shown at full brightness', v => { const x = num(v, -1e12, 1e12, c[k]); if (k === 'min' ? x < c.max : x > c.min) { c[k] = x; c.auto = false; } }); const b = btn('Auto', 'Range from the pixel values of all images', () => { c.auto = true; fgRange(); fgUI(); }); b.disabled = c.auto; d.append(lim('min'), '–', lim('max'), b); t.append(d); }
    }); out.push(t);
    tick('same', 'Same brightness in every image', 'Needed to compare intensities between rows', o.same, v => { o.same = v; }); tick('gray', 'Single channels in gray', 'The merge keeps its colors', o.gray, v => { o.gray = v; });
    h('Enlarged area'); tick('close', 'Show the area in the box enlarged', 'Below every panel, at the same place in every channel', o.close, v => { o.close = v; });
    if (o.close) { row(fgCal() ? 'Width of the box, µm' : 'Width of the box, pixels', input('box', 'number', +fgBoxW().toPrecision(4), 'The same width in every image', v => { FG.boxW = num(v, 1e-6, 1e9, null); })); row('Color of the box', input('line', 'color', o.line, 'Color of the box', v => { o.line = v; })); }
    h('Scale bars'); row('Where', select('bar', [['merge', 'Last column'], ['all', 'Every panel'], ['none', 'None']], o.bar, 'Panels with a scale bar', v => { o.bar = v; }));
    if (o.bar !== 'none') { const um = (k, t) => row(t, (() => { const i = input(k, 'number', o[k], 'Length in µm. Empty: chosen for every image', v => { o[k] = v && num(v, 1e-6, 1e9, ''); }); i.placeholder = 'auto'; return i; })()); um('um', 'Overview, µm'); if (o.close) um('um2', 'Enlarged area, µm'); tick('barText', 'Length above the bar', 'Without it, write the length into the legend', o.barText, v => { o.barText = v; }); }
    h('Size'); const wide = [85, 89, 114, 174, 183]; row('Width, mm', select('mmS', [...wide.map(x => [x, x + ' mm']), ['', 'Other']], wide.includes(o.mm) ? o.mm : '', 'Common widths of journal columns. Check the guide of your journal.', v => { o.mm = +v || 150; }), ...(wide.includes(o.mm) ? [] : [input('mm', 'number', o.mm, 'Width in mm', v => { o.mm = num(v, 20, 1000, o.mm); })]));
    row('Text, pt', input('pt', 'number', o.pt, 'Size of the text in points', v => { o.pt = num(v, 3, 40, o.pt); })); row('Space between panels, pt', input('gap', 'number', o.gap, 'Space between panels in points', v => { o.gap = num(v, 0, 40, o.gap); })); row('Background', select('bg', [['#ffffff', 'White'], ['#000000', 'Black']], o.bg, 'Background of the figure', v => { o.bg = v; })); row('Resolution, dpi', select('dpi', [[300, '300'], [600, '600'], [1200, '1200']], o.dpi, 'Pixels per inch of a PNG, and the most a panel gets in SVG and PowerPoint', v => { o.dpi = +v; }));
    const w = znNew('div', 'fgWarn'); w.id = 'fgWarn'; w.hidden = true; out.push(w); h('Save'); const s = znNew('span', 'znHint'); s.id = 'fgSize'; const b = znNew('div', 'btns'); b.append(btn('PowerPoint…', 'A slide in which names, boxes, scale bars and panels are separate objects', () => fgSave('pptx'), 'primary'), btn('PNG…', 'One picture', () => fgSave('png')), btn('SVG…', 'For Illustrator or Inkscape', () => fgSave('svg'))); out.push(b, s);
  }
  { const c = znNew('p', 'znHint fgBy', 'Idea: '), b = btn('FluoPanel by вoн', 'Opens the page of FluoPanel in the browser', () => dvn.web('https://github.com/Boh04/FluoPanel'), 'linkish'); c.append(b); out.push(c); }
  const top = $('#right').scrollTop; box.replaceChildren(...out); $('#right').scrollTop = top; if (focus) box.querySelector(`[data-k="${focus}"]`)?.focus(); fgDraw();
}
