/* ================= raw ROI curves for further processing (ZN Viewer 1.6) ================= */
// One row per time point: the mean RAW pixel value of every ROI (nothing subtracted or corrected), the frame's
// 2nd-percentile pixel (the pipeline's background), the background ROI if there is one, and the stimulus signal.
// For a whole folder: every image that has saved ROIs is opened, measured and written as <image>_roi_raw.csv,
// plus all_roi_raw_long.csv (all files, one row per ROI and time point, with ΔF/F0 as set) and all_rois.csv (ROI shapes).
const xpCell = v => typeof v === 'number' ? (isFinite(v) ? +v.toPrecision(7) : '') : riCsvCell(v);
function xpWide(){return Array.from(xpWideLines()).join('\r\n')+'\r\n';}
function* xpWideLines() { // the open image
  const res = RI.res, h = S.h, g = riSignal(), live = res.rois.filter(x => RI.rois.includes(x.r)), head = ['time_point'];
  if (res.times) head.push('time_s'); if (g) head.push((g.name + (g.unit ? ' [' + g.unit + ']' : '')).replace(/[,\t]/g, ' ')); head.push('stimulus_on');
  for (let w = 0; w < res.nw; w++) head.push('frame_2nd_percentile' + (res.nw > 1 ? ' ch' + (w + 1) : ''));
  for (const x of live) for (let w = 0; w < res.nw; w++) head.push(x.r.name.replace(/[,\t]/g, ' ') + (x.r.bg ? ' [background ROI]' : '') + ' raw_mean' + (res.nw > 1 ? ' ch' + (w + 1) : ''));
  head.push('bin','position'); const at = riLabelAt(); if (g) head.push('stimulus_label');yield '\uFEFF'+head.map(riCsvCell).join(',');
  for (let t = 0; t < res.nt; t++) {
    const r = [t + 1]; if (res.times) r.push(+res.times[t].toFixed(4)); if (g) r.push(+(+h.signalAt(g, t)).toPrecision(6)); r.push(riStimOn(t) ? 1 : 0);
    for (let w = 0; w < res.nw; w++) r.push(res.p2 ? res.p2[w][t] : NaN);
    for (const x of live) for (let w = 0; w < res.nw; w++) r.push(x.F[w][t]);
    r.push(res.bin,(h.pos||0)+1); if (g) r.push(at(t)); yield r.map(xpCell).join(',');
  }
}
function* xpLong(file,w) { // rows for the combined table
  const res = RI.res, h = S.h, g = riSignal(), bg0 = riBgTrace(w), at = riLabelAt();
  for (const x of res.rois) { if (!RI.rois.includes(x.r)) continue; const d = x.r.bg ? null : riSeries(x, 'dff', w);
    for (let t = 0; t < res.nt; t++) yield [file, x.r.name, x.r.bg ? 1 : 0, t + 1, res.times ? +res.times[t].toFixed(4) : '', g ? +(+h.signalAt(g, t)).toPrecision(6) : '', riStimOn(t) ? 1 : 0, x.F[w][t], bg0 && RI.bgSub && !x.r.bg ? bg0[t] : '', x.F[w][t]-(bg0 && RI.bgSub && !x.r.bg ? bg0[t]:0), d ? d[t] : '', (h.pos||0)+1, w+1, S.ch[w]?.label || '', g?.name || '', res.bin, at(t)].map(xpCell).join(','); }

}
const XP_LONG_HEAD = 'file,roi,is_background_roi,time_point,time_s,stimulus_signal,stimulus_on,raw_mean,background_value,mean_minus_background,dFF0_pct,position,channel,channel_label,stimulus_name,bin,stimulus_label';
function xpRois(file) { const h = S.h, um = h.dx > 0; return RI.rois.map(r => { const x = RI.res && RI.res.rois.find(q => q.r === r), a = riArea(r); return [file, r.name, r.shape === 'ellipse' ? 'oval' : r.shape === 'rect' ? 'box' : 'freehand', riFix1(r.cx), riFix1(r.cy), r.shape === 'poly' ? '' : riFix1(r.rx), r.shape === 'poly' ? '' : riFix1(r.ry), riFix1(r.ang), x && RI.res.bin===1 ? x.N[0] : '', um ? +(a * h.dx * (h.dy || h.dx)).toFixed(2) : '', r.bg ? 1 : 0, riMoves(r) ? 1 : 0, (h.pos||0)+1, RI.res.bin, x && RI.res.bin>1 ? x.N[0]: '', riSource(r)].map(xpCell).join(','); }); }
const XP_ROI_HEAD = 'file,roi,shape,x_px,y_px,half_width_px,half_height_px,angle_deg,pixels,area_um2,is_background_roi,followed,position,bin,blocks,region_source';
const xpBase = node => node.name.replace(/(\.ome)?\.[^.]+$/i, '') + znPosTag().replace('.', '_');
function xpSignature() {
  return JSON.stringify(RI.rois.map(r=>[r.shape,r.cx,r.cy,r.ang,r.rx,r.ry,r.pts,trackId(r),r.fix])) + (RI.mc ? [RI.mc.bg, RI.mc.dx, RI.mc.dy] : '');
}
function xpExact(){return $('#xpQuality')?.value==='full';}
async function xpReady(exact=xpExact()) {
  const h=S.h, epoch=RI.epoch;
  clearTimeout(riAutoMeasure._t);
  const matches=()=>RI.res && !RI.stale && RI.res.key===riStackKey() && RI.res.epoch===epoch &&
    (!exact || RI.res.bin===1) && RI.res.signature===xpSignature() && RI.res.rois.every(x=>RI.rois.includes(x.r));
  for(let n=0;n<3;n++) {
    while(RI.busy) await new Promise(r=>setTimeout(r,50));
    if(XP.cancel || S.h!==h || RI.epoch!==epoch || !RI.rois.length || RI.act) return false;
    clearTimeout(riAutoMeasure._t);
    if(matches()) return true;
    if(!await riMeasure(true,exact)) return false;
  }
  return S.h===h && RI.epoch===epoch && matches();
}

async function xpOne() { // the open image, to a file you choose
  if (!S.h || !RI.rois.length) { toast('Draw or detect ROIs first.'); return; } if (!await xpReady()) return;
  const node = S.openNode, name = xpBase(node) + '_roi_raw.csv', csv = xpWide();
  if (!NATIVE) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = name; a.click(); return; }
  await qcSaturation(); const record=riRecord(name);
  let p = await dvn.saveDialog({ title: 'Save raw ROI curves', defaultPath: dvn.join(store.get('xpDir', node.src.path ? dvn.dirname(node.src.path) : ''), name), filters: [{ name: 'CSV table', extensions: ['csv'] }] });
  if (!p) return; if (!/\.csv$/i.test(p)) p += '.csv'; store.set('xpDir', dvn.dirname(p));
  try { await dvn.writeText(p, csv); await dvn.writeText(p.replace(/\.csv$/i, '') + '_processing.txt', record.replace(name,dvn.basename(p))); toastOk('Saved ' + dvn.basename(p) + ' and its processing record.'); pvMake([p, pvBeside(p)]); } catch (e) { toast('Could not save: ' + e.message, 8000); }
}
const XP = { busy: false, last: null };
function xpUI() { const a = $('#xpOne'), b = $('#xpAll'); if (!a) return; a.disabled = !S.h || !RI.rois.length || RI.busy || XP.busy; b.disabled = XP.busy || RI.busy || !NATIVE; b.textContent = XP.busy ? 'Exporting…' : 'Batch CSV…'; }
(function () {
  if (!$('#xpOne')) return; $('#xpOne').onclick = () => xpOne(); $('#xpAll').onclick = () => xpFolder();
  xpUI();
})();
/* ================= end of raw ROI curves ================= */
