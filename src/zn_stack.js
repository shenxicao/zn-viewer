/* ================= add-ons that return a new Z stack (2.8.6) ================= */
// What the file says about the optics. Only what is written there; nothing is guessed.
function znOptics(h) {
  const name = String(h?.objective || ''), na = /\bNA\s*=?\s*([01][.,]\d+)/i.exec(name) || /\d\s*x?\s*\/\s*([01][.,]\d+)/i.exec(name) || /\d\s*x\s+([01][.,]\d+)/i.exec(name);
  const media = [[/silicone?|\bsil\b/i, 1.406], [/glyc/i, 1.47], [/\boil\b|[öo]l\b/i, 1.518], [/water|\bW(ater)?\b|\bWI\b/, 1.333], [/\bdry\b|\bair\b/i, 1]], hit = media.filter(([r]) => r.test(name));
  return { objectiveNA: na ? +na[1].replace(',', '.') : null, immersionIndex: hit.length === 1 ? hit[0][1] : null, channels: Array.from({ length: h?.nw || 0 }, (_, i) => ({ emissionNm: h.waves?.[i] > 300 ? h.waves[i] : null, excitationNm: +(/\bex (\d{3,4})\b/.exec(h.extra?.[i] || '')?.[1] || 0) || null })) };
}
function znFromFile(what, ch) { // shown beside the setting, so that nobody has to look it up
  const o = znOptics(S.h), v = /^(emission|excitation)Nm$/.test(what) ? o.channels[ch]?.[what] : o[what], media = { 1.518: 'oil', 1.47: 'glycerol', 1.406: 'silicone oil', 1.333: 'water', 1: 'air' };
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

/* ---------- whole images (2.8.9): an add-on works on one channel, and the new image keeps all of them ---------- */
// Everything that has to survive in the new file, so that it can be processed and measured like the original: names, wavelengths, objective,
// times, recorded signals and the steps so far. timed: the time points kept, as [first, last], or true for all. It is one line of the text that ImageJ shows under Image > Show Info.
function znImageLine(h, src, steps, timed) {
  const pick = a => src.map(i => a?.[i] ?? ''), o = { names: pick(h.names).map(String), labels: pick(h.labels).map(String), waves: src.map(i => +h.waves?.[i] || 0), extra: pick(h.extra).map(String) };
  if (h.objective) o.objective = String(h.objective); if (steps?.length) o.steps = steps;
  if (timed && h.nt > 1) {
    const [a, b] = timed === true ? [0, h.nt - 1] : timed, n = b - a + 1;
    const f = pcFileTimes(h), sig = n <= 20000 && h.signalAt ? (h.signals || []).filter(g => !g.manual).slice(0, 40) : []; if (f) o.times = Array.from(f.t.slice(a, b + 1), v => +(v - f.t[a]).toFixed(6));
    if (sig.length) o.signals = sig.map(g => ({ id: String(g.id), name: String(g.name), unit: String(g.unit || ''), lo: g.lo, hi: g.hi, ...(g.multi ? { multi: g.multi, rest: g.rest ?? null } : {}), ...(g.stim ? { stim: true } : {}), ...(g.zen ? { zen: true } : {}), v: Array.from({ length: n }, (_, t) => { const v = h.signalAt(g, a + t); return Number.isFinite(v) ? +v.toPrecision(7) : null; }) }));
  }
  return 'zn_image=' + JSON.stringify(o);
}
const znRecordId = t => /^ZNRecord=\{.*?"id":"([\w-]{10,60})"/m.exec(t || '')?.[1] || /zn-viewer\/record"[^>]*>\s*<Value>.*?id&quot;:&quot;([\w-]{10,60})/s.exec(t || '')?.[1] || ''; // the export this image comes from
function znImageRead(h, info, desc) { // the same line, read from a file; anything that does not fit is left out
  h.recordId = znRecordId(desc || info); let o = null; const m = /^zn_image=(\{.*\})\s*$/m.exec(info || ''); if (m) try { o = JSON.parse(m[1]); } catch { /* an ordinary TIFF */ }
  const old = !o && /^calculated_by=(.{1,200}?); values are not raw\s*$/m.exec(info || ''); if (old) { h.steps = [{ name: old[1], settings: [], channels: [], source: (/^source=(.{1,300})$/m.exec(info) || [])[1] || '' }]; return; } // written by 2.8.6 to 2.8.8
  if (!o || typeof o !== 'object') return; const str = v => typeof v === 'string' ? v.slice(0, 300) : '', all = (a, ok) => Array.isArray(a) && a.length === h.nw && a.every(ok);
  if (all(o.names, v => typeof v === 'string')) { h.names = o.names.map(str); h.named = true; } if (all(o.labels, v => typeof v === 'string' && v)) h.labels = o.labels.map(str);
  if (all(o.waves, Number.isFinite)) h.waves = o.waves.slice(); if (all(o.extra, v => typeof v === 'string')) h.extra = o.extra.map(str); if (o.objective) h.objective = str(o.objective);
  if (Array.isArray(o.steps)) h.steps = o.steps.filter(s => s && typeof s.name === 'string').slice(0, 100).map(s => ({ name: str(s.name), id: str(s.id), version: str(s.version), sha256: str(s.sha256), at: str(s.at), source: str(s.source), range: str(s.range), channels: (Array.isArray(s.channels) ? s.channels : []).slice(0, 100).map(str), settings: (Array.isArray(s.settings) ? s.settings : []).slice(0, 100).filter(Array.isArray).map(q => [str(q[0]), str(String(q[1]))]) }));
  if (h.nt > 1 && Array.isArray(o.times) && o.times.length === h.nt && o.times.every((v, i, a) => Number.isFinite(v) && (!i || v >= a[i - 1]))) { const t = o.times, at = h.extFloat; h.extFloat = (sec, k) => k === 1 ? t[Math.floor(sec / (h.nw * h.nz)) % h.nt] : at(sec, k); } // ImageJ order: channels, sections, times
  const sig = (Array.isArray(o.signals) ? o.signals : []).slice(0, 40).filter(g => g && typeof g.name === 'string' && Array.isArray(g.v) && g.v.length === h.nt && g.v.every(v => v === null || Number.isFinite(v)) && Number.isFinite(g.lo) && Number.isFinite(g.hi));
  if (sig.length) { h.signals = sig.map(g => ({ id: str(g.id), name: str(g.name), unit: str(g.unit), lo: g.lo, hi: g.hi, v: Float64Array.from(g.v, v => v ?? NaN), ...(Array.isArray(g.multi) ? { multi: g.multi.map(str), rest: g.rest === null ? null : str(g.rest) } : {}), ...(g.stim ? { stim: true } : {}), ...(g.zen ? { zen: true } : {}) })); h.signalAt = (g, t) => t < g.v.length ? g.v[t] : NaN; }
}
const znStepText = s => s.name + (s.version ? ' ' + s.version : '') + (s.channels.length ? ' (' + s.channels.join('; ') + (s.range ? '; ' + s.range : '') + ')' : '');
const znStepLines = (h, title = 'Processing of this image before this step, in order:') => h?.steps?.length ? [title, ...h.steps.flatMap((s, i) => ['  ' + (i + 1) + '. ' + znStepText(s) + (s.source ? ', from ' + s.source : '') + (s.at ? ', ' + s.at : ''), ...(s.settings.length ? ['     ' + s.settings.map(q => q[0] + ' = ' + q[1]).join('; ')] : [])])] : [];
const ZN_PROC_NOTE = 'The values are calculated, not recorded. For brightness, ratios and calcium signals, measure the original image, or treat all images in the same way and report the steps.';
function znProcShow() { // says in the main view and beside the measurements that this is not the recording itself
  const s = S.h?.steps || [], f = $('#fname'), sec = $('#riSec'); f.querySelector('#procTag')?.remove(); let p = $('#procNote');
  if (s.length) { const b = znNew('span', '', 'Processed'); b.id = 'procTag'; b.title = s.map((x, i) => (i + 1) + '. ' + znStepText(x)).join('\n'); f.append(' ', b); }
  if (!p && sec) { p = znNew('p', 'znHint'); p.id = 'procNote'; sec.querySelector('h3').after(p); } if (p) { p.hidden = !s.length; p.replaceChildren(znNew('b', '', 'Processed image.'), ' ', ZN_PROC_NOTE); }
  pvSeen();
}

// Which add-ons are offered for whole images: they return a stack and work on one channel. No change in the add-on is needed.
const znWholeKey = a => /\bstacks\b/.test(a.code) && !a.meta.needs.traces && !['none', 'frames'].includes(a.meta.needs.pixels) && a.meta.inputs.filter(i => i.type === 'channel').length === 1 ? a.meta.inputs.find(i => i.type === 'channel').key : '';
const znPerChannel = i => i.type === 'number' && (i.from === 'emissionNm' || i.from === 'excitationNm'); // settings that belong to one channel
const znWholeRest = (m, h, proj) => { const k = adPixels(m, h); return { z: k !== 'stack' && !(k === 'frame' && proj) && h.nz > 1, t: k !== 'movie' && h.nt > 1 }; }; // what one run does not cover
const znWholeChans = h => { const l = h.waves.map((w, i) => i), f = l.filter(i => !(h.waves[i] < 0) && !znTransmitted(h.names?.[i] || h.labels?.[i] || '')); return f.length ? f : l; };
const znWholeText = (w, h) => (w.chs.length === h.nw ? 'all' : w.chs.map(c => c + 1).join(', ')) + ' of ' + h.nw;
// w: { chs, all, per: { setting: { channel: value } } }. io: { h, z, t, proj, input({z, t}), run(input, tell), tell(part, text), name(c) }
async function znWhole(a, params, w, io) {
  const m = a.meta, { h, proj } = io, key = znWholeKey(a), kind = adPixels(m, h), rest = znWholeRest(m, h, proj), range = n => Array.from({ length: n }, (_, i) => i);
  const zs = w.all && rest.z ? range(h.nz) : [io.z], ts = w.all && rest.t ? range(h.nt) : [io.t], n = zs.length * ts.length * w.chs.length, length = kind === 'stack' ? h.nz : kind === 'movie' ? h.nt : 1;
  const bytes = 4 * h.nx * h.ny * length * n; if (bytes > 3e9) throw Error('The new image would need ' + (bytes / 1e9).toFixed(1) + ' GB of memory (up to 3 GB). Choose fewer channels, sections or time points, or save a smaller part of the image first.');
  const got = [], names = [], out = { notes: [], tables: [], plots: [], images: [], used: [], stacks: [], marks: [], traces: [] }, notes = new Map(), tables = new Map(); let kept = null, k = 0, first = null;
  const at = (c, z, t) => c + ',' + (kind === 'stack' ? 0 : z) + ',' + (kind === 'movie' ? 0 : t);
  for (const t of ts) for (const z of zs) {
    const input = await io.input({ z, t }), here = z === (zs.includes(io.z) ? io.z : zs[0]) && t === (ts.includes(io.t) ? io.t : ts[0]); if (here) first = input; if (n === w.chs.length && kind === 'frame') kept = input.pixels;
    for (const c of w.chs) {
      const mine = { ...params, [key]: c }; for (const q in w.per || {}) if (w.per[q][c] !== undefined) mine[q] = w.per[q][c]; const who = io.name(c), where = (zs.length > 1 ? ', section ' + (z + 1) : '') + (ts.length > 1 ? ', time point ' + (t + 1) : ''), label = w.chs.length > 1 ? who + where : where.slice(2);
      let r; try { r = await io.run({ ...input, params: mine }, (f, text) => io.tell?.((k + f) / n, (n > 1 ? label + ' · ' : '') + (text || 'Working…'))); } catch (e) { throw n > 1 && e.message !== 'Stopped' ? Error(label + ': ' + e.message) : e; }
      k++; io.tell?.(k / n, 'Working…');
      if (here && w.chs.length === 1) Object.assign(out, r.labels && { labels: r.labels }, r.outlines && { outlines: r.outlines }); // regions: for the section and time point shown
      if (here) { for (const x of r.notes) notes.set(x, [...(notes.get(x) || []), who]); for (const q of ['plots', 'images']) for (const p of r[q]) { if (w.chs.length > 1) p[q === 'plots' ? 'title' : 'name'] = who + ' · ' + (p.title || p.name); out[q].push(p); } }
      for (const u of r.used) out.used.push({ name: n > 1 ? label + ': ' + u.name : u.name, value: u.value });
      for (const x of r.tables) { const id = JSON.stringify([x.name, x.columns]); if (!tables.has(id)) tables.set(id, { name: x.name, columns: [...(w.chs.length > 1 ? ['channel'] : []), ...(zs.length > 1 ? ['section'] : []), ...(ts.length > 1 ? ['time_point'] : []), ...x.columns], rows: [] }); for (const q of x.rows) tables.get(id).rows.push([...(w.chs.length > 1 ? [who] : []), ...(zs.length > 1 ? [z + 1] : []), ...(ts.length > 1 ? [t + 1] : []), ...q]); }
      r.stacks.forEach((s, i) => {
        if (s.width === h.nx && s.height === h.ny && s.planes.length === length) { (got[i] ||= new Map()).set(at(c, z, t), s.planes); names[i] ||= s.name; }
        else if (n === 1) out.stacks.push(s); else throw Error('This add-on returns an image of another size, so channels, sections and time points cannot be put together. Choose one channel and only what is shown.');
      });
    }
  }
  for (const [x, who] of notes) out.notes.push(w.chs.length > 1 && who.length < w.chs.length ? who.join(', ') + ' · ' + x : x); out.tables.push(...tables.values());
  const nz = kind === 'stack' ? h.nz : zs.length, nt = kind === 'movie' ? h.nt : ts.length, asFloat = p => p instanceof Float32Array ? p : Float32Array.from(p);
  got.forEach((map, i) => out.stacks.push({ name: names[i], width: h.nx, height: h.ny, time: nt > 1, planes: { length: nz * nt }, whole: { nz, nt, done: w.chs, src: range(h.nw), timed: nt === h.nt && nt > 1, get: async (c, zi, ti) => {
    const z = kind === 'stack' ? zi : zs[zi], t = kind === 'movie' ? ti : ts[ti], p = map.get(at(c, z, t)); if (p) return p[kind === 'stack' ? zi : kind === 'movie' ? ti : 0]; return asFloat(kept ? kept[c] : adUpright((await readSections(h, [h.sec(c, z, t)]))[0], h));
  } } }));
  io.sat?.(first, out); return out;
}
const znWholeAllText = r => r.z && r.t ? 'Every section and time point' : r.z ? 'Every section' : 'Every time point';
function znStep(a, params, w, h, file, name) { // one line of the history kept in the new file
  const m = a.meta, key = znWholeKey(a), rest = w ? znWholeRest(m, h, false) : null, per = q => w?.per?.[q.key] && Object.keys(w.per[q.key]).length ? w.chs.map(c => name(c) + ': ' + (w.per[q.key][c] ?? params[q.key])).join(', ') : null;
  return { name: m.name, id: m.id, version: m.version, sha256: a.sha256, at: new Date().toISOString().slice(0, 19) + 'Z', source: file, range: w && (rest.z || rest.t) && !w.all ? 'only the section or time point shown' : '', channels: w ? w.chs.map(name) : [],
    settings: m.inputs.filter(q => q.key !== key && adShown(q, params)).map(q => [q.label, String(per(q) ?? (q.type === 'channel' ? name(params[q.key]) : q.type === 'file' ? params[q.key]?.name || 'none' : params[q.key] ?? 'left empty'))]) };
}
// Written as 32-bit TIFF with pixel size and section distance, exactly the numbers the add-on returned. Channels that were not processed keep their values. Opens here and in Fiji.
async function znWriteStack(path, m, h, about, step, record) {
  const k = m.whole || { nz: m.time ? 1 : m.planes.length, nt: m.time ? m.planes.length : 1, done: [m.channel], src: [m.channel], timed: m.time && m.planes.length === h.nt, get: (c, z, t) => m.planes[m.time ? t : z] };
  const times = k.nt === h.nt ? pcFileTimes(h)?.t : null, fint = times?.length > 1 ? (times[times.length - 1] - times[0]) / (times.length - 1) : 0, ranges = [];
  for (const c of k.src) { // contrast to start with in Fiji: all values of a new channel, the middle image of one that was kept
    let lo = Infinity, hi = -Infinity; const all = k.done.includes(c); for (let t = 0; t < k.nt; t++) for (let z = 0; z < k.nz; z++) if (all || t === k.nt >> 1 && z === k.nz >> 1) { const p = await k.get(c, z, t); for (let i = 0; i < p.length; i++) { if (p[i] < lo) lo = p[i]; if (p[i] > hi) hi = p[i]; } } ranges.push(hi > lo ? [lo, hi] : [0, 1]);
  }
  const color = c => S.h === h && S.ch[c] ? S.ch[c].color : h.colors?.[c] || defaultColor(h.waves?.[c] || 0, c, ''), info = [...about, 'written_by=ZN Viewer ' + ZN_VERSION], N = k.src.length * k.nz * k.nt;
  const text = [...info, ...k.src.map((c, i) => 'Wavelength ' + (i + 1) + ' (in nm) = ' + (h.waves?.[c] || 0)), ...k.src.map((c, i) => 'Channel ' + (i + 1) + ' = ' + (h.names?.[c] || h.labels?.[c] || '') + (k.done.includes(c) ? ' (processed)' : ' (as in the source)')), znImageLine(h, k.src, [...(h.steps || []), ...(step ? [step] : [])].map(s => ({ ...s, source: undefined })), k.timed)];
  const head = tiffHeader({ record, w: m.width, h: m.height, bytes: 4, sf: 3, rgb: false, nc: k.src.length, nz: k.nz, nt: k.nt, ij: true, dx: h.dx, dy: h.dy, dz: h.dz, fint, info, infoText: text.join('\n') + '\n', ranges, colors: k.src.map(c => rgbOf(color(c))) });
  const tmp = path + '.partial', id = await dvn.tOpen(tmp);
  try { await dvn.tWrite(id, head); for (let t = 0; t < k.nt; t++) for (let z = 0; z < k.nz; z++) for (const c of k.src) { const p = await k.get(c, z, t); await dvn.tWrite(id, new Uint8Array(p.buffer, p.byteOffset, p.byteLength)); } await dvn.tDone(id, tmp, path, head.length + 4 * m.width * m.height * N); }
  catch (e) { await dvn.tAbort(id).catch(() => {}); throw e; }
}
const znStackAbout = a => ['calculated_by=' + a.meta.name + ' ' + a.meta.version + ' (' + a.meta.id + '); values are not raw'];
function znStackSize(m) { // what is in the new image, in words
  const k = m.whole, n = k ? k.nz * k.nt : m.planes.length, list = [k && k.src.length > 1 ? k.src.length + ' channels' : '', (k ? k.nz : m.time ? 1 : n) > 1 ? (k ? k.nz : n) + ' sections' : '', (k ? k.nt : m.time ? n : 1) > 1 ? (k ? k.nt : n) + ' time points' : ''].filter(Boolean); return list.join(' · ') || '1 image';
}
function znStackRow(out, a, m, rec, step, setup) { // the line with the buttons, above the other results
  const h = S.h, node = S.openNode, d = znNew('div', 'adBar'), b = znNew('button', 'primary', 'Save and open…'); b.id = 'adStack'; b.title = 'Saves the new image as a TIFF file beside the original and opens it in the main view, with all channels. The next step can then be done on it. The original is not changed.';
  b.onclick = async () => {
    const src = node.src.path, name = xpBase(node) + '_' + adName(m.name) + '.tif'; let p = await dvn.saveDialog({ title: 'Save the new image', defaultPath: src ? dvn.join(dvn.dirname(src), name) : name, filters: [{ name: 'TIFF image', extensions: ['tif'] }] }); if (!p) return;
    if (!/\.tiff?$/i.test(p)) p += '.tif'; if (src && p.toLowerCase() === src.toLowerCase()) { toast('Choose a different name. ZN Viewer does not overwrite the image that is open.'); return; }
    b.disabled = true; b.textContent = 'Saving…';
    try { const { inside } = await pvRecord(p, rec, { addon: a, data: setup, sources: [src, ...(h.setFiles || [])].filter(Boolean) }); await znWriteStack(p, m, h, znStackAbout(a), step, inside); $('#znDialog')?.close(); if (S.root?.src.path !== dvn.dirname(p)) { toastOk('Saved ' + dvn.basename(p) + ' in another folder. Open it with File > Open image.', 8000); return; } /* saving there does not allow reading there */ toastOk('Saved ' + dvn.basename(p)); await nativeRefresh(); await nativeOpenPath(p); }
    catch (e) { toast('Could not save: ' + e.message, 8000); b.disabled = false; b.textContent = 'Save and open…'; }
  };
  d.append(znNew('b', '', m.name + ' · ' + znStackSize(m)), ...(NATIVE ? [b] : [])); out.append(d);
}

// The part of the form that chooses channels, in place of the list with one channel. Returns read() -> w, or null when there is nothing to choose.
function znWholeForm(a, saved) {
  const m = a.meta, h = S.h, key = h && znWholeKey(a); if (!key) return null; const rest = znWholeRest(m, h, S.proj), input = m.inputs.find(i => i.key === key), old = AD.whole?.[m.id]; const have = old && old.of === adChans() ? old : null;
  const box = znNew('div', 'adRow adChs'), on = new Set((have ? have.chs : saved[key] != null ? [saved[key]] : znWholeChans(h)).filter(c => c < h.nw)), per = {}; let all = have ? have.all : true, tell = () => {};
  if (h.nw > 1) { box.append(znNew('span', '', input.label === 'Channel' ? 'Channels to process' : input.label)); box.title = 'Each ticked channel is calculated by itself. The new image has all channels; those that are not ticked keep their values.'; S.ch.forEach((c, i) => { const l = znNew('label', 'chk'), n = znNew('input'); n.type = 'checkbox'; n.checked = on.has(i); n.dataset.ch = i; n.onchange = () => { n.checked ? on.add(i) : on.delete(i); tell(); }; l.append(n, ' ' + chanDesc(c, i)); box.append(l); }); }
  if (rest.z || rest.t) { const l = znNew('label', 'chk'), n = znNew('input'); n.type = 'checkbox'; n.id = 'adAll'; n.checked = all; n.onchange = () => { all = n.checked; }; l.append(n, ' ' + znWholeAllText(rest)); l.title = 'Unticked, only what is shown now is calculated, and the new image holds only that.'; box.append(l); }
  return { key, box, on: c => on.has(c), change: f => { tell = f; }, first: () => Math.min(...on), field(i, row) { // one number for each channel instead of one for all
      if (h.nw < 2 || !znPerChannel(i)) return false; row.replaceChildren(znNew('span', '', i.label)); per[i.key] = {};
      S.ch.forEach((c, k) => { const l = znNew('label', 'adPer'), n = znNew('input'), s = znNew('small', 'znHint', znFromFile(i.from, k)); n.type = 'number'; n.dataset.per = i.key + k; for (const q of ['min', 'max']) if (i[q] != null) n[q] = i[q]; n.step = i.step ?? 'any'; n.value = have?.per?.[i.key]?.[k] ?? i.default ?? ''; per[i.key][k] = () => { const x = n.valueAsNumber; if (i.default === null && n.value === '' && !n.validity.badInput) return null; if (!Number.isFinite(x)) throw Error(i.label + ' needs a number.'); return clamp(x, i.min ?? -Infinity, i.max ?? Infinity); }; per[i.key][k].row = l; l.append(znNew('span', '', chanDesc(c, k)), n, s); row.append(l); }); return true;
    }, seen() { for (const q in per) for (const c in per[q]) per[q][c].row.hidden = !on.has(+c); }, perKey: k => per[k],
    read() { if (!on.size) throw Error('Tick at least one channel.'); const w = { chs: [...on].sort((x, y) => x - y), all: !!(all && (rest.z || rest.t)), per: {} }; for (const q in per) { w.per[q] = {}; for (const c of w.chs) w.per[q][c] = per[q][c](); } (AD.whole ||= {})[m.id] = { ...w, all, of: adChans() }; return w; } };
}
