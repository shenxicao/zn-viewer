/* ================= add-ons that return a new Z stack (2.8.6) ================= */
// What the file says about the optics. Only what is written there; nothing is guessed.
function znOptics(h) {
  const name = String(h?.objective || ''), na = /\bNA\s*=?\s*([01][.,]\d+)/i.exec(name) || /\d\s*x?\s*\/\s*([01][.,]\d+)/i.exec(name) || /\d\s*x\s+([01][.,]\d+)/i.exec(name);
  const media = [[/silicone?|\bsil\b/i, 1.406], [/glyc/i, 1.47], [/\boil\b|[öo]l\b/i, 1.518], [/water|\bW(ater)?\b|\bWI\b/, 1.333], [/\bdry\b|\bair\b/i, 1]], hit = media.filter(([r]) => r.test(name));
  return { objectiveNA: na ? +na[1].replace(',', '.') : null, immersionIndex: hit.length === 1 ? hit[0][1] : null, channels: Array.from({ length: h?.nw || 0 }, (_, i) => ({ emissionNm: h.waves?.[i] > 300 ? h.waves[i] : null, excitationNm: +(/\bex (\d{3,4})\b/.exec(h.extra?.[i] || '')?.[1] || 0) || null })) };
}
function znFromFile(what, ch) { // shown beside the setting, so that nobody has to look it up
  const o = znOptics(S.h), v = what === 'emissionNm' ? o.channels[ch]?.emissionNm : o[what], media = { 1.518: 'oil', 1.47: 'glycerol', 1.406: 'silicone oil', 1.333: 'water', 1: 'air' };
  return v ? 'In the file: ' + (what === 'immersionIndex' ? media[v] : v) : 'Not in the file';
}
// The graphics card that calculations get. On Windows the whole program has one card (chosen in main.js), so the name that WebGL
// gives is that of the WebGPU adapter; if the makers differ, only what WebGPU itself says is shown.
async function znGpu() {
  const a = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null), i = a?.info || {}, none = { name: '', kind: 'none' };
  if (!a || a.isFallbackAdapter || i.isFallbackAdapter || /swiftshader|basic render/i.test(i.architecture + ' ' + i.description)) return none;
  const gl = document.createElement('canvas').getContext('webgl', { powerPreference: 'high-performance' }), x = gl?.getExtension('WEBGL_debug_renderer_info'), g = znGpuName(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''); gl?.getExtension('WEBGL_lose_context')?.loseContext();
  const maker = { nvidia: /nvidia|geforce|quadro/i, amd: /amd|radeon/i, intel: /intel/i, apple: /apple/i, qualcomm: /qualcomm|adreno/i }[i.vendor];
  return maker?.test(g.name) ? g : { name: i.description || [i.vendor, i.architecture].filter(Boolean).join(' '), kind: '' };
}
function znGpuText(g, choice) { // [what a calculation will use, should the user be warned]
  if (choice === 'Processor') return ['Runs on the processor. This is much slower. The time left is shown after the first seconds.', true];
  if (g.kind === 'none') return ['No usable graphics card was found, so the processor will be used. This is much slower. The time left is shown after the first seconds.', true];
  if (g.kind !== 'integrated') return ['Runs on: ' + (g.name || 'graphics card'), false];
  return ['Integrated graphics will be used: ' + g.name + '. This is slower.' + (/win/i.test(navigator.platform) ? ' If this computer also has a dedicated card, close ZN Viewer and start it again. If it is still not used, choose it for ZN Viewer in the Windows settings under System > Display > Graphics.' : ''), true];
}
const znUsesGpu = m => m.inputs.some(i => i.from === 'graphicsCard');
const znTimeLeft = () => { // measured while it runs, so it is right for every computer
  let t0 = 0, f0 = 0; return f => { const now = performance.now(); if (!t0 || f < f0) { t0 = now; f0 = f; return ''; } const s = (now - t0) / 1000, left = s * (1 - f) / (f - f0); return s < 2 || f - f0 < 0.02 || left < 1 ? '' : ' · about ' + (left < 90 ? Math.ceil(left) + ' s' : Math.round(left / 60) + ' min') + ' left'; };
};
function znAddOptics(image, h) { // puts it into the input of an add-on
  const o = znOptics(h); image.objectiveNA = o.objectiveNA; image.immersionIndex = o.immersionIndex; image.channels.forEach((c, i) => Object.assign(c, o.channels[i])); return image;
}
// Written as 32-bit TIFF with pixel size and section distance, exactly the numbers the add-on returned. Opens here and in Fiji.
async function znWriteStack(path, m, h, about) {
  const times = m.time ? pcFileTimes(h)?.t : null, fint = times?.length === m.planes.length && times.length > 1 ? (times[times.length - 1] - times[0]) / (times.length - 1) : 0, c = S.h === h ? S.ch[m.channel] : null, w = h.waves?.[m.channel] || 0; let lo = Infinity, hi = -Infinity;
  for (const p of m.planes) for (let i = 0; i < p.length; i++) { if (p[i] < lo) lo = p[i]; if (p[i] > hi) hi = p[i]; }
  const info = [...about, 'written_by=ZN Viewer ' + ZN_VERSION], head = tiffHeader({ w: m.width, h: m.height, bytes: 4, sf: 3, rgb: false, nc: 1, nz: m.time ? 1 : m.planes.length, nt: m.time ? m.planes.length : 1, ij: true, dx: h.dx, dy: h.dy, dz: h.dz, fint, info, infoText: [...info, 'Wavelength 1 (in nm) = ' + w].join('\n') + '\n', ranges: [[lo, hi]], colors: [COLORS[c?.color] || [1, 1, 1]] });
  const tmp = path + '.partial', id = await dvn.tOpen(tmp);
  try { await dvn.tWrite(id, head); for (const p of m.planes) await dvn.tWrite(id, new Uint8Array(p.buffer, p.byteOffset, p.byteLength)); await dvn.tDone(id, tmp, path, head.length + 4 * m.width * m.height * m.planes.length); }
  catch (e) { await dvn.tAbort(id).catch(() => {}); throw e; }
}
const znStackAbout = (a, file) => ['source=' + file, 'calculated_by=' + a.meta.name + ' ' + a.meta.version + ' (' + a.meta.id + '); values are not raw'];
function znStackRow(out, a, m, rec, base) { // the line with the buttons, above the other results
  const h = S.h, node = S.openNode, d = znNew('div', 'adBar'), b = znNew('button', 'primary', 'Save and open…'); b.id = 'adStack'; b.title = 'Saves the new stack as a TIFF file beside the original and opens it. The original is not changed.';
  b.onclick = async () => {
    const src = node.src.path, name = base + '.tif'; let p = await dvn.saveDialog({ title: 'Save the new stack', defaultPath: src ? dvn.join(dvn.dirname(src), name) : name, filters: [{ name: 'TIFF image', extensions: ['tif'] }] }); if (!p) return;
    if (!/\.tiff?$/i.test(p)) p += '.tif'; if (src && p.toLowerCase() === src.toLowerCase()) { toast('Choose a different name. ZN Viewer does not overwrite the image that is open.'); return; }
    b.disabled = true; b.textContent = 'Saving…';
    try { await znWriteStack(p, m, h, znStackAbout(a, node.name)); await dvn.writeText(pvBeside(p), rec); await pvMake([p, pvBeside(p)], { addon: a, sources: [src, ...(h.setFiles || [])].filter(Boolean) }); $('#znDialog')?.close(); if (S.root?.src.path !== dvn.dirname(p)) { toastOk('Saved ' + dvn.basename(p) + ' in another folder. Open it with File > Open image.', 8000); return; } /* saving there does not allow reading there */ toastOk('Saved ' + dvn.basename(p)); await nativeRefresh(); await nativeOpenPath(p); }
    catch (e) { toast('Could not save: ' + e.message, 8000); b.disabled = false; b.textContent = 'Save and open…'; }
  };
  d.append(znNew('b', '', m.name + ': ' + m.planes.length + (m.time ? ' time points' : m.planes.length > 1 ? ' sections' : ' image')), ...(NATIVE ? [b] : [])); out.append(d);
}
