/* ================= marked stimuli, repeated trials, data checks (2.4) ================= */
// Stimuli marked by hand or read from a table become one more signal of the recording, so everything that uses a recorded
// signal (F0 windows, response table, maps, exports) works the same way. They are saved in the .rois.json record.
function stimAttach(h = S.h) {
  if (!h) return;
  const list = RI.stims || [],
    had = (h.signals || []).findIndex(g => g.manual),
    cur = RI.sig >= 0 ? h.signals?.[RI.sig] : null;
  if (had < 0 && !list.length) return;
  h.signals = (h.signals || []).filter(g => !g.manual);
  if (list.length) {
    const codes = [...new Set(list.map(znStimLabel))], v = new Float64Array(h.nt);
    for (const s of list) v.fill(codes.indexOf(znStimLabel(s)) + 1, s.a, s.b + 1);
    h.signals.push({
      id: 'marked',
      name: 'Marked stimuli',
      unit: '',
      v,
      lo: 0,
      hi: 1,
      multi: codes,
      rest: 'rest',
      manual: true
    });
    if (!h.signalAt?.marked) {
      const old = h.signalAt, f = (g, t) => g.manual ? g.v[t] ?? NaN : old ? old(g, t) : NaN;
      f.marked = true;
      h.signalAt = f;
    }
  }
  if (cur) RI.sig = h.signals.findIndex(g => cur.manual ? g.manual : g === cur);
}
function stimRestore(list, h) {
  const s = list.map(o => ({ a: Math.round(+o.first_time_point) - 1, b: Math.round(+o.last_time_point) - 1, name: String(o.stimulus || 'Stimulus').slice(0, 80), conc: String(o.concentration ?? '').slice(0, 40), trial: String(o.trial ?? '').slice(0, 20) })).filter(o => o.a >= 0 && o.b >= o.a && o.b < h.nt);
  try { RI.stims = znCheckStimuli(s); } catch (e) { RI.stims = []; toast('The marked stimuli saved with this image overlap and were not loaded.'); }
  stimAttach(h);
}
function stimSet(list) {
  // throws when two overlap
  const h = S.h, had = RI.stims.length;
  RI.stims = znCheckStimuli(list);
  stimAttach(h);
  if (RI.stims.length && (!had || !riSignal())) RI.sig = h.signals.findIndex(g => g.manual);
  else if (!RI.stims.length && !riSignal()) RI.sig = riDefaultSignal(h);
  RI.window = 'each';
  if (RI.baseAuto) RI.base = riDefaultBase(h);
  RI.missing = false;
  riAnalysisChanged();
}
function riLabelAt() {
  // the name of the stimulus that is on in each time point
  const a = new Array(S.h?.nt || 0).fill('');
  for (const e of riEvents()) for (let t = e.a; t <= e.b; t++) a[t] = e.label;
  return t => a[t] || '';
}
const stimTime = (t, end) => { const ft = pcFileTimes(S.h); if (!ft) return t + 1; const x = end ? t + 1 < ft.t.length ? ft.t[t + 1] : ft.t[t] + (ft.step || 0) : ft.t[t]; return +x.toFixed(3); };

/* ---------- drag on the plot ---------- */
function stimMarkInit(cv, tAt) {
  let from = -1;
  cv.addEventListener('pointerdown', e => { if (!RI.marking) return; from = tAt(e); if (from < 0) return; cv.setPointerCapture(e.pointerId); RI.markSpan = [from, from]; riPlot(); });
  cv.addEventListener('pointermove', e => { if (from < 0) return; const t = tAt(e); if (t >= 0) { RI.markSpan = [Math.min(from, t), Math.max(from, t)]; riPlot(); } });
  cv.addEventListener('pointercancel', () => { from = -1; RI.markSpan = null; riPlot(); });
  cv.addEventListener('pointerup', () => {
    if (from < 0) return; from = -1; const [a, b] = RI.markSpan; RI.markSpan = null;
    const last = RI.stims.at(-1), s = { a, b, name: last?.name || 'Stimulus', conc: last?.conc || '', trial: '' };
    try { stimSet([...RI.stims, s]); toastOk('Marked ' + stimTime(a) + '–' + stimTime(b, true) + (pcFileTimes(S.h) ? ' s' : '') + '. Drag again for the next one, or open Table to name them.', 4000); } catch (e) { toast('This would overlap another stimulus.'); riPlot(); }
  });
}
function stimMarking(on) { RI.marking = on; const b = $('#stimMark'); if (b) { b.classList.toggle('on', on); b.textContent = on ? 'Done marking' : 'Mark on plot'; } $('#riCv').style.cursor = on ? 'col-resize' : ''; if (on) { riPlotShow(true); toast('Drag across the plot from the start to the end of a stimulus.', 5000); } }

/* ---------- table ---------- */
// Beside the plot: a change in the table is used at once, and a stimulus that is dragged on the plot changes the table.
function stimTable() {
  if (!S.h || S.h.nt < 2) return; stimMarking(false);
  const h = S.h, ft = pcFileTimes(h), dlg = znNew('div'), u = ft ? ' (s)' : ' (time point)';
  dlg.innerHTML = '<div class="btns"><button id="stAdd">Add row</button><button id="stCsv" title="Read a table with a header line. Columns: onset_s and offset_s (or duration_s), stimulus, concentration, trial. onset_frame and offset_frame also work.">Import CSV…</button><button id="stOut" title="Save this table; it can be edited in Excel and imported again">Export CSV…</button><button id="stUndo" title="Back to the stimuli before the last change in this table" disabled>Undo</button><button id="stClear">Remove all</button></div><div class="znHint meta"></div><div class="sideScroll"><table></table></div><p class="stErr" hidden></p><div class="stPick btns" hidden></div>';
  dlg.querySelector('.meta').textContent = ft ? 'Times count from the first frame, as on the plot. A stimulus covers the frames recorded from its onset up to its offset.' : 'This recording has no frame times, so stimuli are given in time points. Enter the seconds per frame at the top of the settings panel to use seconds.';
  const q = s => dlg.querySelector(s), err = m => { q('.stErr').hidden = !m; q('.stErr').textContent = m || ''; q('.stPick').hidden = true; };
  const text = s => [stimTime(s.a), ft ? stimTime(s.b, true) : s.b + 1, s.name, s.conc, s.trial].map(String);
  // untouched rows keep their exact frames; edited ones are read again
  let rows = [], mine = null; const past = [], load = () => { mine = RI.stims; rows = mine.map(s => ({ s, v: text(s), t: text(s) })); };
  const fields = ['Onset' + u, 'Offset' + u, 'Stimulus', 'Concentration', 'Trial'];
  const render = () => {
    const tb = q('table'); tb.replaceChildren(); const th = tb.createTHead().insertRow(); for (const f of [...fields, '']) th.append(znNew('th', '', f)); const body = tb.createTBody();
    rows.forEach((r, i) => { const tr = body.insertRow(); r.v.forEach((v, k) => { const n = znNew('input'); n.value = v; n.setAttribute('aria-label', fields[k] + ', row ' + (i + 1)); if (k === 4) n.placeholder = 'auto'; n.oninput = () => { r.v[k] = n.value; }; n.onchange = () => use(); n.onkeydown = e => { if (e.key === 'Enter') n.blur(); }; tr.insertCell().append(n); }); const x = znNew('button', '', '×'); x.title = 'Remove this stimulus'; x.onclick = () => { rows.splice(i, 1); render(); use(); }; tr.insertCell().append(x); });
    if (!rows.length) { const c = body.insertRow().insertCell(); c.colSpan = 6; c.textContent = 'No stimuli yet. Add a row, import a table, or click Mark on plot and drag.'; }
  };
  const read = () => {
    const out = [], fresh = [];
    for (const r of rows) { const same = r.s && r.v[0] === r.t[0] && r.v[1] === r.t[1]; if (same) out.push({ ...r.s, name: r.v[2].trim() || 'Stimulus', conc: r.v[3].trim(), trial: r.v[4].trim() }); else if (r.v[0].trim() || r.v[1].trim()) fresh.push(r.v); }
    if (fresh.length) out.push(...znParseStimuli([ft ? 'onset_s,offset_s,stimulus,concentration,trial' : 'onset_frame,offset_frame,stimulus,concentration,trial', ...fresh.map(v => v.map(riCsvCell).join(','))].join('\n'), ft?.t, h.nt));
    return znCheckStimuli(out);
  };
  const use = () => { // a row that is not complete yet only says what is missing
    if (S.h !== h) return; const was = RI.stims, ready = rows.every(r => !r.v[0].trim() === !r.v[1].trim()); if (!ready) return err('Give each stimulus an onset and an offset.');
    try { const list = read(); if (JSON.stringify(list) === JSON.stringify(was)) return err(''); stimSet(list); past.push(was); mine = RI.stims; for (const r of rows) { const s = mine.find(s => String(stimTime(s.a)) === r.v[0].trim() || r.v[0] === r.t[0] && s.a === r.s?.a); if (s) { r.s = s; r.t = [...r.v]; } } q('#stUndo').disabled = false; err(''); } catch (e) { err(e.message); }
  };
  q('#stAdd').onclick = () => { const l = rows.at(-1)?.v; rows.push({ v: ['', '', l?.[2] || '', l?.[3] || '', ''], t: [] }); render(); q('tbody tr:last-child input').focus(); };
  q('#stClear').onclick = () => { rows = []; render(); use(); };
  q('#stUndo').onclick = () => { const s = past.pop(); q('#stUndo').disabled = !past.length; if (s) { stimSet(s); load(); render(); err(''); } };
  q('#stCsv').onclick = () => { const f = znNew('input'); f.type = 'file'; f.accept = '.csv,.tsv,.txt'; f.id = 'stFile'; f.hidden = true; f.onchange = async () => {
    const take = got => { rows = got.map(s => ({ s, v: text(s), t: text(s) })); render(); use(); };
    try { take(znParseStimuli(await f.files[0].text(), ft?.t, h.nt)); } catch (e) {
      err(e.message); const pick = [[e.times, 'Use the times'], [e.frames, 'Use the frame numbers']].filter(x => x[0]); if (pick.length) { q('.stPick').hidden = false; q('.stPick').replaceChildren(...pick.map(([get, label]) => { let l, bad; try { l = get(); } catch (x) { bad = x.message; }
        const b = znNew('button', '', label + (l ? ': first stimulus ' + (ft ? stimTime(l[0].a) + '–' + stimTime(l[0].b, true) + ' s' : 'time points ' + (l[0].a + 1) + '–' + (l[0].b + 1)) : '')); b.disabled = !l; b.title = bad || 'Puts these stimuli into the table. Undo takes them back.'; b.onclick = () => take(l); return b; })); }
    } f.remove(); }; dlg.append(f); f.click(); };
  q('#stOut').onclick = async () => {
    let list; try { list = read(); } catch (e) { return err(e.message); }
    const csv = '\uFEFF' + ['onset_frame,offset_frame,' + (ft ? 'onset_time_s,offset_time_s,' : '') + 'stimulus,concentration,trial', ...list.map(s => [s.a + 1, s.b + 1, ...(ft ? [stimTime(s.a), stimTime(s.b, true)] : []), s.name, s.conc, s.trial].map(xpCell).join(','))].join('\r\n') + '\r\n';
    await znSaveText(xpBase(S.openNode) + '_stimuli.csv', csv, ['ZN Viewer ' + ZN_VERSION + ' - record of a stimulus table', '', pvSaved(), ...pvSource(), '', 'Stimuli: ' + list.length + ', marked by the user. Frames count from 1; the last frame of a stimulus is included.' + (ft ? ' Times: ' + ft.src + '.' : ''), ...list.map(s => '  ' + znStimLabel(s) + ' ' + (s.a + 1) + '-' + (s.b + 1)), '', 'The image file was not changed.'].join('\r\n') + '\r\n', 'Save stimuli');
  };
  load(); render(); sideOpen({ name: 'stim', title: 'Stimuli', cls: 'stimDlg', x: 'stX', toggle: true, draw: b => { if (!dlg.isConnected) b.append(dlg); else if (RI.stims !== mine) { load(); render(); err(''); } } });
}
async function znSaveText(name, csv, record, title, addon, data) { // a table with its record; 'template' is an empty table to fill in, which needs none
  if (!NATIVE) { const a = znNew('a'); a.download = name; a.href = URL.createObjectURL(new Blob([csv])); a.click(); return true; }
  const src = recOn() ? recPaths()?.[0] : S.openNode?.src.path, to = src ? dvn.join(dvn.dirname(src), name) : name, empty = record === 'template', p = empty || /_stimuli\.csv$/.test(name) ? await dvn.saveDialog({ title, defaultPath: to, filters: [{ name: 'CSV', extensions: ['csv'] }] }) : await pvTablePath(title, to); if (!p) return false;
  const path = /\.(csv|xlsx)$/i.test(p) ? p : p + '.csv'; // stimulus and sample tables are read again here, so they stay CSV
  try { if (empty) await dvn.record(path, 'template'); else await pvRecord(path, record.replaceAll(name, dvn.basename(path)), { addon, data: data ?? (addon ? undefined : pvMeasure()) }); await dvn.writeText(path, csv); toastOk('Saved ' + dvn.basename(path)); return true; } catch (e) { toast('Could not save: ' + e.message); return false; }
}
function riStimRecord() {
  const L = [], g = riSignal(), n = Object.entries(RI.names); if (!g) return L;
  if (n.length) L.push('Names typed for recorded signals: ' + n.map(([k, v]) => '"' + k + '" = ' + v).join('; ') + '.');
  if (g.manual) L.push('Stimuli marked by the user (time points): ' + RI.stims.map(s => znStimLabel(s) + ' ' + (s.a + 1) + '-' + (s.b + 1)).join('; ') + '.');
  if (riMismatch()) L.push('Note: ' + riMismatch() + ' Peak values read from the curves can therefore differ from the response table.');
  return L;
}

/* ---------- the table and the curves may be calculated differently ---------- */
function riMismatch() {
  if (!RI.res || !riEvents().length) return ''; const p = [];
  if (RI.f0Mode !== 'each') p.push('The response table takes F₀ just before each stimulus, but the curves use one F₀ (time points ' + riBaseText() + ').');
  if (RI.detrend && !RI.matrixTrend) p.push('The curves are corrected for the trend, but the table is not.');
  return p.join(' ');
}
function riMatch() { RI.f0Mode = 'each'; if (RI.detrend) RI.matrixTrend = true; riAnalysisChanged(); }

/* ---------- plots as SVG: used for trials and by add-ons ---------- */
const znEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const PLOT_COL = ['#4e79d7', '#e0703c', '#2f9e86', '#c79a1b', '#8a63c9', '#d0567f', '#4aa3c7', '#7a8b3a'];
// panels: [{ title, x0, x1, bands: [[a, b]], series: [{ x, y, lo, hi, color, width, alpha, points, name }] }]
function znSvgPlot(panels, { cols = 3, w = 250, h = 190, xLabel = '', yLabel = '', dark = false, y0, y1 } = {}) {
  const ink = dark ? '#e1e5ea' : '#1c222a', mut = dark ? '#9aa3ae' : '#5d6773', grid = dark ? '#343a43' : '#dfe3e8', bg = dark ? '#17191e' : '#ffffff';
  let lo = Infinity, hi = -Infinity; const see = v => { if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } };
  for (const p of panels) for (const s of p.series) { for (const v of s.y) see(v); for (const v of s.lo || []) see(v); for (const v of s.hi || []) see(v); }
  if (!(hi >= lo)) { lo = 0; hi = 1; } const pad = (hi - lo || 1) * 0.06; lo = y0 ?? lo - pad; hi = y1 ?? hi + pad;
  const n = panels.length, C = Math.min(cols, n), R = Math.ceil(n / C), L = 52, T = 26, B = 24, W = L + C * w + 8, H = R * (h + T + B) + 20, o = [], f = v => +v.toFixed(2);
  const yt = riNice(lo, hi, Math.max(3, Math.floor(h / 38)));
  panels.forEach((p, i) => {
    const X0 = L + (i % C) * w, Y0 = T + Math.floor(i / C) * (h + T + B), pw = w - 18; let a = p.x0, b = p.x1;
    if (a == null) { a = Infinity; b = -Infinity; for (const s of p.series) for (const v of s.x) if (Number.isFinite(v)) { a = Math.min(a, v); b = Math.max(b, v); } } if (!(b > a)) { a = (Number.isFinite(a) ? a : 0) - 0.5; b = a + 1; }
    const xs = v => f(X0 + (v - a) / (b - a) * pw), ys = v => f(Y0 + (1 - (v - lo) / (hi - lo)) * h), xt = riNice(a, b, Math.max(2, Math.floor(pw / 60)));
    for (const v of yt.ticks) { o.push(`<line x1="${X0}" x2="${X0 + pw}" y1="${ys(v)}" y2="${ys(v)}" stroke="${grid}"/>`); if (i % C === 0) o.push(`<text x="${X0 - 6}" y="${ys(v) + 4}" text-anchor="end" fill="${mut}">${riNum(v, yt.step)}</text>`); }
    for (const v of xt.ticks) if (v >= a - 1e-9 && v <= b + 1e-9) o.push(`<text x="${xs(v)}" y="${Y0 + h + 14}" text-anchor="middle" fill="${mut}">${riNum(v, xt.step)}</text>`);
    for (const [u, v] of p.bands || []) o.push(`<rect x="${xs(u)}" y="${Y0}" width="${f(Math.max(1, xs(v) - xs(u)))}" height="${h}" fill="${mut}" fill-opacity="0.16"/>`);
    for (const s of p.series) {
      const seg = (Y, cmd = '') => { let pen = false; s.x.forEach((x, k) => { const v = Y[k]; if (!Number.isFinite(x) || !Number.isFinite(v)) { pen = false; return; } cmd += (pen ? 'L' : 'M') + xs(x) + ' ' + ys(v); pen = true; }); return cmd; };
      if (s.lo) { let run = []; const flush = () => { if (run.length > 1) o.push(`<path d="M${run.map(k => xs(s.x[k]) + ' ' + ys(s.hi[k])).join('L')}L${run.slice().reverse().map(k => xs(s.x[k]) + ' ' + ys(s.lo[k])).join('L')}Z" fill="${s.color}" fill-opacity="0.25"/>`); run = []; }; s.x.forEach((_, k) => { if (Number.isFinite(s.lo[k])) run.push(k); else flush(); }); flush(); }
      if (s.points) s.x.forEach((x, k) => { if (Number.isFinite(x) && Number.isFinite(s.y[k])) o.push(`<circle cx="${xs(x)}" cy="${ys(s.y[k])}" r="1.6" fill="${s.color}" fill-opacity="${s.alpha ?? 0.5}"/>`); });
      else o.push(`<path d="${seg(s.y)}" fill="none" stroke="${s.color}" stroke-width="${s.width || 1.5}" stroke-opacity="${s.alpha ?? 1}" stroke-linejoin="round"/>`);
    }
    o.push(`<text x="${X0}" y="${Y0 - 9}" fill="${ink}" font-weight="600">${znEsc(p.title || '')}</text>`);
  });
  o.push(`<text x="${L + (W - L) / 2}" y="${H - 5}" text-anchor="middle" fill="${ink}">${znEsc(xLabel)}</text>`, `<text transform="translate(12 ${H / 2}) rotate(-90)" text-anchor="middle" fill="${ink}">${znEsc(yLabel)}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial, Helvetica, sans-serif" font-size="11"><rect width="${W}" height="${H}" fill="${bg}"/>${o.join('')}</svg>`;
}
const znSvgUrl = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
async function znSavePlot(name, svg, record, addon, data) {
  if (!NATIVE) { const a = znNew('a'); a.download = name + '.svg'; a.href = znSvgUrl(svg); a.click(); return; }
  const src = recOn() ? recPaths()?.[0] : S.openNode?.src.path, p = await dvn.saveDialog({ title: 'Save plot', defaultPath: src ? dvn.join(dvn.dirname(src), name + '.svg') : name + '.svg', filters: [{ name: 'SVG drawing (editable)', extensions: ['svg'] }, { name: 'PNG picture', extensions: ['png'] }] }); if (!p) return;
  try {
    const path = /\.(png|svg)$/i.test(p) ? p : p + '.svg'; await pvRecord(path, record, { addon, data: data ?? (addon ? undefined : pvMeasure()) });
    if (/\.png$/i.test(p)) { const im = new Image(); im.src = znSvgUrl(svg); await im.decode(); const c = document.createElement('canvas'); c.width = im.width * 3; c.height = im.height * 3; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); await dvn.writeBytes(p, new Uint8Array(await (await new Promise(r => c.toBlob(r))).arrayBuffer())); }
    else await dvn.writeText(path, svg);
    toastOk('Saved ' + dvn.basename(path));
  } catch (e) { toast('Could not save: ' + e.message); }
}

/* ---------- repeated trials ---------- */
function trialData(w = RI.ch) {
  // per stimulus name: every ROI's aligned trials, their mean, and the mean over ROIs
  const groups = new Map();
  for (const e of riEvents()) (groups.get(e.label) || groups.set(e.label, []).get(e.label)).push(e);
  const list = RI.res.rois.filter(x => !x.r.bg && RI.rois.includes(x.r)).map(x => ({
    r: x.r,
    v: riProcess(x, w, RI.matrixTrend).values
  }));
  return [...groups].map(([label, events]) => {
    const rois = list.map(({ r, v }) => {
      const al = znAlign(v, RI.res.times, events), good = al.trials.filter(t => t.f0 > 0);
      return { r, al, good, m: znMeanSem(good.map(t => t.y)) };
    });
    const time = rois[0]?.al.time || [],
      T = i => RI.res.times ? RI.res.times[i] : i,
      len = events.map(e => T(Math.min(e.b + 1, RI.res.nt - 1)) - T(e.a));
    return {
      label,
      events,
      rois,
      time,
      on: Math.max(...len),
      varied: Math.max(...len) - Math.min(...len) > 1.5 * (rois[0]?.al.dt || 1),
      all: znMeanSem(rois.filter(x => x.good.length).map(x => x.m.mean))
    };
  });
}
// Beside the plot; follows the selected region and every setting. Saving takes what is shown.
async function znTrialsOpen() {
  if (PD.side?.name === 'trials') { sideClose(); return; } if (!await xpReady() || !riEvents().length) return;
  const what = znNew('select'), csv = znNew('button', '', 'Save table…'), plot = znNew('button', '', 'Save plot…'), meta = znNew('div', 'znHint meta'), img = znNew('img'), foot = znNew('div', 'znHint'); img.alt = ''; what.id = 'trWhat'; what.title = 'The region selected on the image, one region, or the mean of all'; csv.id = 'trCsv'; csv.title = 'Save every aligned trial, the means and SEM of all regions'; plot.id = 'trPlot'; plot.title = 'Save this figure (SVG or PNG)'; csv.type = plot.type = 'button'; let data = [], pick = 'sel';
  const unit = () => RI.res.times ? 's' : 'frames', one = () => pick === 'all' ? null : Math.max(0, pick === 'sel' ? data[0].rois.findIndex(x => x.r === RI.sel) : data[0].rois.findIndex(x => x.r === pick));
  const svg = dark => {
    const k = one();
    return znSvgPlot(data.map(g => {
      const x = k == null ? null : g.rois[k], m = x ? x.m : g.all, thin = x ? x.good.map(t => t.y) : g.rois.filter(r => r.good.length).map(r => r.m.mean), c = x ? riColor(x.r) : PLOT_COL[0];
      return { title: g.label + '  (n = ' + thin.length + (x ? thin.length === 1 ? ' trial' : ' trials' : thin.length === 1 ? ' region' : ' regions') + ')', x0: g.time[0], x1: g.time.at(-1), bands: [[0, Math.min(g.on, g.time.at(-1) ?? 0)]],
        series: [...(thin.length > 1 ? thin.map(y => ({ x: g.time, y, color: dark ? '#9aa3ae' : '#8d96a1', width: 0.8, alpha: 0.7 })) : []), { x: g.time, y: m.mean, lo: m.mean.map((v, i) => v - m.sem[i]), hi: m.mean.map((v, i) => v + m.sem[i]), color: c, width: 2.2 }] };
    }), { xLabel: 'Time from stimulus onset (' + unit() + ')', yLabel: riRefOn(RI.ch) ? 'ΔR/R₀ (%)' : 'ΔF/F₀ (%)', dark, ...(data.length === 1 ? { w: 520, h: 280 } : data.length === 2 ? { w: 360, h: 230 } : {}) });
  };
  const draw = b => {
    if (!img.isConnected) b.append(meta, img, foot); if (!RI.res || RI.stale || !riEvents().length) { data = []; img.hidden = true; csv.disabled = plot.disabled = true; meta.textContent = riEvents().length ? 'Measuring…' : 'No stimulus is marked.'; foot.textContent = ''; return; }
    data = trialData(); const rois = data[0].rois.map(x => x.r); csv.disabled = plot.disabled = img.hidden = !rois.length; if (!rois.length) { meta.textContent = 'Draw or detect a region first'; return; } if (pick !== 'sel' && pick !== 'all' && !rois.includes(pick)) pick = 'sel';
    znOptions(what, [['sel', 'Selected region: ' + rois[Math.max(0, rois.indexOf(RI.sel))].name], ...(rois.length > 1 ? [['all', 'All regions (mean)'], ...rois.map((r, i) => [String(i), r.name])] : [])], pick === 'sel' || pick === 'all' ? pick : String(rois.indexOf(pick)));
    const all = pick === 'all'; (img.znDraw = () => { img.src = znSvgUrl(svg(lookTheme() !== 'light')); })();
    meta.textContent = 'Thin lines: ' + (all ? 'each region, averaged over its own trials' : 'single trials') + '. Thick line: mean. Band: ± SEM (' + (all ? 'n = regions' : 'n = trials') + '). F₀: just before each stimulus. Trend: ' + (RI.matrixTrend ? riMode() : 'off') + '.';
    foot.textContent = [all ? 'Regions from one animal are not independent animals: report n for animals separately.' : '', data.some(g => g.varied) ? 'Some repeated stimuli differ in length; the shaded box shows the longest.' : '', data.some(g => g.events.some(e => !e.base.length)) ? 'Stimuli with no rest before them are left out.' : ''].filter(Boolean).join(' ') || 'Stimuli with the same name are averaged. Rename them under Signals or in the stimulus table.';
  };
  what.onchange = () => { const v = what.value; pick = v === 'sel' || v === 'all' ? v : data[0].rois[+v].r; draw(); };
  const base = xpBase(S.openNode), record = () => riRecord(base + '_trials.csv') + '\r\nAligned trials: dF/F0 with the F0 of each trial\'s own baseline; time 0 is the first frame of the stimulus; linear interpolation between frames onto steps of the median frame interval; no extrapolation. SEM = sample SD / sqrt(n). Rows "mean" have n = trials within one region. Rows "mean_of_regions" have n = regions, each averaged over its own trials first. Trend: ' + (RI.matrixTrend ? riMode() : 'off') + '.\r\n';
  csv.onclick = async () => { const text = trialCsv(S.openNode.name), rec = record(); await qcSaturation(); await znSaveText(base + '_trials.csv', text, rec, 'Save aligned trials'); };
  plot.onclick = async () => { const k = one(), rec = record() + 'Shown: ' + (k == null ? 'mean of all regions' : data[0].rois[k].r.name) + '\r\n'; await znSavePlot(base + '_trials', svg(false), rec); };
  sideOpen({ name: 'trials', title: 'Average trials', cls: 'trialDlg', x: 'trX', tools: [what, csv, plot], draw });
}
const TRIAL_HEAD = 'file,position,channel,stimulus,kind,roi,trial,on_frame,time_from_onset,time_unit,dFF0_pct,sem_pct,n';
function trialCsv(file) {
  const L = [TRIAL_HEAD], u = RI.res.times ? 's' : 'frames', pos = (S.h.pos || 0) + 1, put = (...a) => L.push(a.map(xpCell).join(','));
  for (const w of xpChannels()) for (const g of trialData(w)) {
    for (const x of g.rois) {
      for (const t of x.good) g.time.forEach((s, k) => { if (Number.isFinite(t.y[k])) put(file, pos, w + 1, g.label, 'trial', x.r.name, t.event.trial, t.event.a + 1, s, u, t.y[k], '', ''); });
      g.time.forEach((s, k) => { if (x.m.n[k]) put(file, pos, w + 1, g.label, 'mean', x.r.name, '', '', s, u, x.m.mean[k], x.m.sem[k], x.m.n[k]); });
    }
    g.time.forEach((s, k) => { if (g.all.n[k]) put(file, pos, w + 1, g.label, 'mean_of_regions', '', '', '', s, u, g.all.mean[k], g.all.sem[k], g.all.n[k]); });
  }
  return '\uFEFF' + L.join('\r\n') + '\r\n';
}

/* ---------- data checks ---------- */
function qcNotes() { // what a reader should know about these numbers; nothing is changed or left out because of it
  const h = S.h; if (!h || h.nt < 2 || !RI.res || RI.stale) return [];
  const key = JSON.stringify([RI.ch, RI.base, RI.bgSub, RI.bgMode, RI.ref, RI.detrend, riMode(), RI.sig, RI.pre, RI.post, RI.delay, RI.stims, RI.rois.map(r => [r.name, r.bg])]);
  if (RI.qc?.res !== RI.res) RI.qc = { res: RI.res, sat: null }; if (RI.qc.key === key && RI.qc.satUsed === RI.qc.sat) return RI.qc.notes;
  const events = riEvents(), out = [], base = RI.base ? Array.from({ length: RI.base[1] - RI.base[0] + 1 }, (_, i) => RI.base[0] + i) : [], rest = riSignal() ? riRest() : [], low = [], none = [], drift = [];
  const some = a => a.slice(0, 4).join(', ') + (a.length > 4 ? ' and ' + (a.length - 4) + ' more' : ''), pct = v => Math.round(Math.abs(v) * 100) + ' %';
  for (const x of RI.res.rois) { if (x.r.bg || !RI.rois.includes(x.r)) continue; const p = riProcess(x, RI.ch, true, false);
    for (const c of znTraceChecks({ raw: x.F[RI.ch], corrected: p.plain, events, base, rest, trend: RI.detrend })) if (c.kind === 'drift') drift.push(x.r.name + ' (' + (c.value > 0 ? '+' : '−') + pct(c.value) + ')'); else if (c.value > 0) low.push(x.r.name + ' (' + pct(c.value) + ')'); else none.push(x.r.name); }
  const list = a => a.slice(0, 6).map(t => t + 1).join(', ') + (a.length > 6 ? ' and ' + (a.length - 6) + ' more' : '');
  if (h.gaps) { const [z0, z1] = S.proj ? [PC.z0, PC.z1] : [S.z, S.z], gone = []; for (let t = 0; t < h.nt; t++) for (let z = z0; z <= z1; z++) if (h.gapAt(RI.ch, z, t)) { gone.push(t); break; } if (gone.length) out.push('Images are missing in the file at time point' + (gone.length > 1 ? 's ' : ' ') + list(gone) + '. They count as 0, so leave ' + (gone.length > 1 ? 'these time points' : 'this time point') + ' out.'); }
  const left = [], jumped = []; for (const x of RI.res.rois) { if (!RI.rois.includes(x.r)) continue; // part of a moving region outside the picture: the mean is then of other pixels than before
    let most = 0, least = Infinity, at = 0; for (let t = 0; t < RI.res.nt; t++) { const n = x.N[t]; if (n > most) most = n; if (n < least) { least = n; at = t; } } if ((x.r.track || mcMoves(x.r)) && least < 0.9 * most) left.push(x.r.name + ' (' + pct(1 - least / most) + ' at time point ' + (at + 1) + ')'); const j = x.r.track ? pcJumps(x.r.track.pos, riRadius(x.r)) : []; if (j.length) jumped.push(x.r.name + ' (time point ' + list(j) + ')'); }
  if (left.length) out.push('Part of a region leaves the picture: ' + some(left) + '. The mean is then taken from the pixels that are left, which can look like a change in brightness.');
  if (jumped.length) out.push('A followed region moved unusually far in one step: ' + some(jumped) + '. Check that it is still on the same cell.');
  const sat = RI.qc.sat || []; if (sat.length) out.push('Saturated pixels: ' + some(sat.map(s => s.name + ' ch' + (s.w + 1) + ' (' + (s.f >= 0.995 ? 100 : (s.f * 100).toFixed(s.f < 0.1 ? 1 : 0)) + ' %)')) + '. Values that hit the camera limit make responses look smaller than they are.');
  const short = events.map((e, i) => e.base.length < ZN_QC.base ? i + 1 : 0).filter(Boolean); if (short.length) out.push('Fewer than ' + ZN_QC.base + ' baseline frames before stimulus ' + some(short) + '. F₀ there is uncertain or missing.');
  if (none.length) out.push('F₀ is not above the background: ' + some(none) + '. ΔF/F₀ cannot be calculated. Check the background region.');
  if (RI.res.rois.some(x => !x.r.bg && RI.rois.includes(x.r)) && !(RI.bgSub && (RI.bgMode === 'p2' || RI.rois.some(r => r.bg)))) out.push('No background is subtracted. Camera offset and stray light then count as F₀, so ΔF/F₀ is usually too small. Draw a region without cells and tick bkg.');
  if (low.length) out.push('F₀ is a small part of the raw signal: ' + some(low) + '. Small background errors then change ΔF/F₀ a lot.');
  if (drift.length) out.push('The resting signal changes during the recording: ' + some(drift) + '. Look at the curves, and consider F₀ before each stimulus or a trend correction.');
  Object.assign(RI.qc, { key, satUsed: RI.qc.sat, notes: out }); return out;
}
async function qcSaturation() { // reads the brightest frames of every region again, at full resolution (at most six per channel)
  const h = S.h, res = RI.res; if (!h || !res || RI.stale || S.proj || h.nt < 2 || res.src !== riSrcText()) return; if (RI.qc?.res !== res) RI.qc = { res, sat: null }; const qc = RI.qc; if (qc.sat) return; if (qc.job) return qc.job;
  const z = S.z; return qc.job = (async () => {
    const worst = new Map(), live = res.rois.filter(x => !x.r.bg);
    for (let w = 0; w < res.nw; w++) {
      const best = live.map(x => { let k = 0; const F = x.F[w]; for (let t = 1; t < F.length; t++) if (F[t] > F[k] || !Number.isFinite(F[k])) k = t; return [F[k], k]; }).sort((a, b) => b[0] - a[0]);
      for (const t of [...new Set(best.map(b => b[1]))].slice(0, 6)) {
        const [plane] = await readSections(h, [h.sec(w, z, t)]); if (S.h !== h || RI.res !== res) return;
        for (const x of live) { const s = znSaturated(plane, riPixels(x.r, riPose(x.r, t), h)); if (s.fraction > ZN_QC.sat) { const k = x.r.name + '|' + w, o = worst.get(k); if (!o || o.f < s.fraction) worst.set(k, { name: x.r.name, w, f: s.fraction }); } }
      }
    }
    qc.sat = [...worst.values()]; if (RI.qc === qc && !XP.busy) riUI();
  })().catch(e => { console.warn('ZN: saturation check', e); qc.sat = null; });
}
function qcRecord() {
  if (!S.h || S.h.nt < 2) return []; const n = qcNotes();
  return ['', 'Data checks (hints only; nothing was changed or left out): ' + (n.length ? '' : 'nothing noticed.'), ...n.map(s => '  - ' + s), ...(RI.qc?.sat ? [] : ['  Saturated pixels were not checked' + (S.proj ? ' (projection).' : '.')])];
}
function stimUI() { // called with every refresh of the settings panel
  const h = S.h, time = h?.nt > 1, box = $('#znQC'); if (!box) return;
  $('#stimRow').hidden = !time;
  const last = store.get('sigAlias', {}) || {}, names = (h?.signals || []).flatMap(g => g.multi && !g.manual ? [g.name, ...g.multi, g.rest] : [g.name]).filter(n => n && last[n]), offer = time && names.length && !Object.keys(RI.names).length && !RI.nameNo;
  $('#nameRow').hidden = !offer; if (offer) $('#nameText').textContent = 'Names used last time: ' + [...new Set(names)].map(n => n.replace(/^valvelink\s*/i, '') + ' = ' + last[n]).slice(0, 5).join(', ') + '.';
  const notes = time && !RI.busy && !XP.busy ? qcNotes() : RI.qc?.notes || []; box.hidden = !notes.length || !time;
  const ul = box.querySelector('ul'), k = notes.join('|'); if (ul.dataset.k !== k) { ul.dataset.k = k; ul.replaceChildren(...notes.map(n => znNew('li', '', n))); }
  $('#znTrials').disabled = $('#znMatrix').disabled;
  if (time && RI.res && !RI.stale && !RI.busy && !XP.busy && !RI.qc?.sat && !RI.qc?.job) { clearTimeout(stimUI.t); stimUI.t = setTimeout(() => { if (!RI.busy && !XP.busy && !S.playing) qcSaturation(); }, 700); }
}
