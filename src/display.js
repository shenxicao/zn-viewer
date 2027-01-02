/* ================= UI for channels ================= */
function isDark(color) { if (COLORS[color]) return ['Blue', 'Red', 'Magenta'].includes(color); const [r, g, b] = rgbOf(color); return .3 * r + .59 * g + .11 * b < .5; }
function buildChannelUI() {
  const btns = $('#chbtns'); btns.innerHTML = '';
  const tabs = $('#chtabs'); tabs.innerHTML = '';
  const luts = $('#luts'); luts.innerHTML = '';
  S.ch.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'chb'; b.textContent = c.label; if (c.label.length > 4) b.style.fontSize = c.label.length > 6 ? '8.5px' : '10px';
    b.title = `${S.h.kind === 'dv' || !c.name ? c.label + (c.w > 0 ? ' nm' : '') + ' ' + dyeName(c.w) : c.name + (c.w > 0 ? ' (emission ' + c.w + ' nm)' : '')} — click to show/hide (key ${i + 1}); Shift+click to show only this channel`;
    b.onclick = e => { if (e.shiftKey) soloCh(i); else toggleCh(i); };
    btns.appendChild(b); c.btn = b;
    const t = document.createElement('button'); t.textContent = c.label; t.onclick = () => selectCh(i); tabs.appendChild(t); c.tab = t;
    const l = document.createElement('canvas'); l.className = 'lut'; l.width = 128; l.height = 60; l.width = 152; l.title = `${c.label} display scaling. Drag the lower end (min) or the upper end (max) for a quick adjustment, or drag the middle of the slope to shift both. Double-click for Auto. Finer control is in the settings panel on the right.`; lutDragInit(l, i); luts.appendChild(l); c.lut = l;
    for (const el of [b, t, l]) { el.title += ' · right-click to choose its color'; el.addEventListener('contextmenu', e => { e.preventDefault(); chMenuOpen(i, e.clientX, e.clientY); }); }
  });
  updateChannelStyles();
  selectCh(S.selCh, true);
}
function updateChannelStyles() {
  S.ch.forEach((c, i) => {
    c.btn.style.setProperty('--c', css(c.color)); c.btn.classList.toggle('off', !c.on); c.btn.classList.toggle('dark', isDark(c.color));
    c.tab.style.setProperty('--c', css(c.color)); c.tab.classList.toggle('on', i === S.selCh);
    c.lut.classList.toggle('sel', i === S.selCh);
  });
}
function toggleCh(i) { if (!S.ch[i]) return; S.ch[i].on = !S.ch[i].on; updateChannelStyles(); refresh(); }
function soloCh(i) { S.ch.forEach((c, j) => c.on = j === i); updateChannelStyles(); selectCh(i); refresh(); }
function selectCh(i, quiet) {
  if (!S.ch[i]) return; S.selCh = i; updateChannelStyles();
  colorUI();
  syncSliders(); if (!quiet) { if (!S.planes[i]) refresh(); else { computeHist(); drawHist(); } }
}
$('#colorSel').onchange = e => {
  setChColor(S.selCh, e.target.value);
};
function colorUI() { const c = S.ch[S.selCh]; if (!c) return; colorOptions($('#colorSel'), c.color); $('#colorPick').value = hexOf(c.color); if (document.activeElement !== $('#colorHex')) $('#colorHex').value = hexOf(c.color).toUpperCase(); }
$('#colorPick').oninput = e => setChColor(S.selCh, colorOfHex(e.target.value), true); $('#colorPick').onchange = e => setChColor(S.selCh, colorOfHex(e.target.value));
$('#colorHex').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); };
$('#colorHex').onchange = e => { const v = colorOfHex(e.target.value); if (v) setChColor(S.selCh, v); else toast('Type a color as six digits, for example #FF8000.'); e.target.blur(); colorUI(); };
/* the brightness a file brings along (ZEN, ImageJ): used when it opens, and offered again after another one was chosen */
function fileRange(c, h) {
  const r = h.ranges && h.ranges[c.i]; if (!r || !isFinite(r[0]) || !isFinite(r[1]) || !(r[1] > r[0])) return false;
  c.min = r[0]; c.max = r[1]; c.gamma = h.gammas && h.gammas[c.i] > 0 ? h.gammas[c.i] : 1; c.needAuto = false; c.savedRange = c.fromFile = true; return true;
}
/* A picture that would open almost black with the file's own brightness (every channel shown stays below a fifth of full
   brightness, and fewer than 1 pixel in 2000 reaches half) is scaled automatically instead. Only the display changes. A choice made
   by hand for this file is kept. */
function fileTooDark(h, planes) {
  if (h.keepSaved || !h.ranges) return false; const on = S.ch.filter(c => c.on && planes[c.i]); if (!on.length || !on.every(c => c.fromFile)) return false;
  let some = false;
  for (const c of on) {
    const a = planes[c.i], [lo, hi] = percentiles(a, h.px, 0.00175, 0.99825), top = percentiles(a, h.px, 0, 0.9995)[1], shown = v => Math.pow(clamp((v - c.min) / (c.max - c.min), 0, 1), c.gamma || 1);
    if (hi > lo) some = true; if (shown(hi) >= 0.2 || shown(top) >= 0.5) return false;
  }
  return some;
}
async function useSavedRange() { if (!S.h) return; S.h.keepSaved = true; for (const k of S.ch) fileRange(k, S.h); await refresh(); }
function fileDarkNote(h, tries = 0) {
  if (h.darkTold || S.h !== h || h.keepSaved) return; if ($('#toast').style.display === 'block') { if (tries < 30) setTimeout(() => fileDarkNote(h, tries + 1), 500); return; } // another message is being read: this one follows it
  h.darkTold = true;
  toastOk('Brightened: with the brightness saved in the file the picture was almost black. Only the display changed, no measured value.', 14000);
  const b = document.createElement('button'); b.id = 'darkBack'; b.textContent = 'Use the saved one'; b.style.marginLeft = '10px'; b.onclick = () => { $('#toast').style.display = 'none'; if (S.h === h) useSavedRange(); }; $('#toast').append(b);
}
function fileRangeUI() {
  const c = S.ch[S.selCh], has = !!c && !!S.h?.ranges?.some(r => r && r[1] > r[0]), on = has && S.ch.some(k => k.fromFile); $('#fileRange').style.display = has ? '' : 'none'; if (!has) return;
  $('#frText').textContent = on ? 'Shown with the brightness saved in the file.' : S.h.fileDark && !S.h.keepSaved ? 'Set automatically: the brightness saved in the file is almost black here.' : 'The file holds its own brightness.'; $('#frGo').textContent = on ? 'Use automatic' : 'Use the saved one';
  $('#frGo').onclick = async () => { if (on) await autoAll(); else await useSavedRange(); };
}

/* ================= Z / T navigation ================= */
function updateNavUI() {
  const h = S.h; if (!h) return;
  const zs = $('#zs'); zs.max = h.nz - 1; zs.value = S.z; zs.disabled = h.nz < 2 || S.proj;
  $('#zn').textContent = S.proj ? (PC.mode === 'avg' ? 'AVG' : 'MAX') + (pcPartial() ? '\n' + pcRangeText() : '') : `${S.z + 1}/${h.nz}`;
  const ts = $('#ts'); ts.max = h.nt - 1; ts.value = S.t; $('#tstrip').classList.toggle('hide', h.nt < 2); $('#tn').textContent = `${S.t + 1}/${h.nt}`;
  v3UI(); $('#bProj').disabled = h.nz < 2; $('#bProj').classList.toggle('on', S.proj);
  showWheelAxis(); pcUI();
  $('#bPlay').disabled = h.nz < 2 && h.nt < 2;
  for (const id of ['#bZin', '#bZout', '#bFit', '#b11', '#bScale', '#bSave', '#bCopy']) $(id).disabled = false;
  $('#bScale').classList.toggle('on', S.scaleBar); $('#bSplit').disabled = S.ch.length < 2;
  const sib = siblingFiles(), i = sib.indexOf(S.openNode);
  $('#bPrev').disabled = i <= 0; $('#bNext').disabled = i < 0 || i >= sib.length - 1;
  const tm = h.nt > 1 ? pcFileTimes(h)?.t[S.t] ?? NaN : NaN; $('#strip').classList.toggle('oneZ', h.nz < 2);
  if (typeof riPlot === 'function' && (RI.open || RI.popped)) riPlot();
  $('#stZT').innerHTML = (h.nz > 1 ? `<span class="zpos"><b>${S.proj ? pcProjName() : 'Z=' + (S.z + 1)}</b>&nbsp; </span>` : '') + (h.nt > 1 ? `<b>T=${S.t + 1}</b>` + (isFinite(tm) ? ` (${fmtTime(tm)})` : '') : '');
}
function setZ(z) { if (!S.h) return; v3Close(); z = clamp(z, 0, S.h.nz - 1); if (z === S.z && !S.proj) return; S.z = z; S.proj = false; updateNavUI(); refresh(); riSourceChanged(); }
function riSourceChanged() {
  if (!S.h) return;
  riResetCache(); riSave(); riAutoMeasure(); riUI(); riPlot(); draw(); if(SD.show) sdShowMap(true);
} // the ROIs are measured on the section (or projection) shown
function setT(t) { if (!S.h) return; t = clamp(t, 0, S.h.nt - 1); if (t === S.t) return; S.t = t; updateNavUI(); refresh(); }
$('#zs').addEventListener('input', e => setZ(+e.target.value));
$('#ts').addEventListener('input', e => setT(+e.target.value));
/* which axis the mouse wheel steps: click the Z or T slider (or its label) to choose */
let wheelAxis = 'z';
function effWheelAxis(swap) {
  const h = S.h; if (!h) return 'z';
  let a = wheelAxis; if (swap) a = a === 'z' ? 't' : 'z';
  if (a === 't' && h.nt < 2) a = 'z';
  if (a === 'z' && h.nz < 2 && h.nt > 1) a = 't';
  return a;
}
function showWheelAxis() {
  const a = effWheelAxis(false), h = S.h, both = h && h.nz > 1 && h.nt > 1;
  $('#zl').classList.toggle('wheel', !!h && h.nz > 1 && a === 'z' && both);
  $('#tl').classList.toggle('wheel', !!h && h.nt > 1 && a === 't' && both);
}
function setWheelAxis(a) { wheelAxis = a; showWheelAxis(); }
function stepAxis(a, step) {
  if (a === 't') setT(S.t + step);
  else setZ((S.proj ? Math.floor(S.h.nz / 2) : S.z) + (S.proj ? 0 : step));
}
for (const [a, ids] of [['z', ['#zs', '#zl']], ['t', ['#ts', '#tl']]]) for (const id of ids) $(id).addEventListener('pointerdown', () => setWheelAxis(a));
for (const [a, strip] of [['z', '#strip'], ['t', '#tstrip']]) {
  let acc = 0;
  $(strip).addEventListener('wheel', e => {
    if (!S.h || e.ctrlKey || e.metaKey) return; e.preventDefault();
    acc += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    if (Math.abs(acc) < 40) return;
    const step = acc > 0 ? 1 : -1; acc = 0;
    setWheelAxis(a); stepAxis(a, step);
  }, { passive: false });
}
/* vertical sliders: use the native vertical range if this browser has it, otherwise rotate a horizontal one */
(function () {
  const t = document.createElement('input'); t.type = 'range'; t.style.cssText = 'writing-mode:vertical-lr;position:absolute;visibility:hidden';
  document.body.appendChild(t); const r = t.getBoundingClientRect(); t.remove();
  if (r.height > r.width) return;
  document.documentElement.classList.add('vrot');
  const fitRot = () => { for (const id of ['#zs', '#ts']) { const el = $(id), w = el.parentNode.clientHeight; if (w) el.style.width = w + 'px'; } };
  if (window.ResizeObserver) { const ro = new ResizeObserver(fitRot); for (const id of ['#zs', '#ts']) ro.observe($(id).parentNode); }
  window.addEventListener('resize', fitRot); fitRot();
})();
$('#bProj').onclick = () => { if (!S.h || S.h.nz < 2) return; v3Close(); S.proj = !S.proj; updateNavUI(); refresh(); riSourceChanged(); };
function stopPlay() { const zPlay = S.playing && S.h && playMode(S.h)!=='t'; S.playing = false; if(zPlay && RI.rois.length) {riAutoMeasure();riUI();} $('#bPlay').classList.remove('on'); if (quick.on) recomposite(quick.vp ? false : true); }
// playback: through time, through Z, or "4D" (each Z stack in turn, a short pause, then the next time point, as it was acquired)
const PL = { mode: ['t', 'z', '4d'].includes(store.get('playMode')) ? store.get('playMode') : 't', fps: clamp(+store.get('playFps', 8) || 8, 0.5, 30), pause: clamp(+store.get('playPause', 0.4), 0, 5), stamp: store.get('playStamp', true) !== false, stampSize: clamp(+store.get('playStampSize', 20) || 20, 8, 96) };
function playMode(h) { let m = PL.mode; if (m === '4d' && (h.nt < 2 || h.nz < 2)) m = 't'; if (m === 't' && h.nt < 2) m = 'z'; if (m === 'z' && h.nz < 2) m = 't'; return m; }
$('#bPlay').onclick = async () => {
  if (S.playing) { stopPlay(); return; }
  if (!S.h) return; S.playing = true; $('#bPlay').classList.add('on');
  while (S.playing && S.h) {
    const t0 = performance.now(), h = S.h, m = playMode(h), za = clamp(PC.z0, 0, h.nz - 1), zb = clamp(PC.z1, za, h.nz - 1);
    let extra = 0;
    if (m === 't') S.t = (S.t + 1) % h.nt;
    else {
      S.proj = false;
      if (S.z < za || S.z >= zb) { S.z = za; if (m === '4d') S.t = (S.t + 1) % h.nt; } else S.z++;
      riResetCache(); SD.show=false; sdUI(); if (m === '4d' && S.z === zb) extra = PL.pause * 1000; // hold the last section of each stack for a moment
    }
    updateNavUI(); await refresh();
    const dt = performance.now() - t0; await new Promise(r => setTimeout(r, Math.max(0, 1000 / PL.fps - dt) + extra));
  }
};
(function () {
  const pop = $('#playPop'), btn = $('#bPlayOpt');
  const ui = () => {
    const h = S.h, m = h ? playMode(h) : PL.mode;
    document.querySelectorAll('input[name=plMode]').forEach(r => { r.checked = r.value === m; r.disabled = !!h && ((r.value === 't' && h.nt < 2) || (r.value === 'z' && h.nz < 2) || (r.value === '4d' && (h.nt < 2 || h.nz < 2))); r.parentNode.style.opacity = r.disabled ? '.45' : ''; });
    $('#plFps').value = String(PL.fps); if ($('#plFps').selectedIndex < 0) $('#plFps').value = '8';
    $('#plPause').value = PL.pause; $('#plPauseRow').style.display = m === '4d' ? '' : 'none';
    $('#plStamp').checked = PL.stamp; $('#plStampSize').value = String(PL.stampSize); if ($('#plStampSize').selectedIndex < 0) $('#plStampSize').value = '20'; $('#plStampSize').disabled = !PL.stamp;
    const ftm = h && h.nt > 1 ? pcFileTimes(h) : null, needInt = !!h && h.nt > 1 && (!ftm || !!ftm.manual) && !!pcTrackKey();
    $('#plIntRow').style.display = needInt ? '' : 'none'; if (needInt && document.activeElement !== $('#plInt')) $('#plInt').value = ftm ? ftm.step : '';
    $('#plStampNote').textContent = h && h.nt > 1 && !ftm ? 'This file has no recorded frame times' + (needInt ? '. Type the time between frames above to get a time stamp; it is remembered for this file on this computer and written into TIFFs saved from it.' : ', so there is no time stamp to show.') : (ftm && ftm.manual ? 'Using the frame interval typed above (the file records none). ' : '') + 'Elapsed time, shown at the top left of the image. The size is also used for the time stamp in saved movies.';
    $('#plZ').textContent = h && h.nz > 1 ? `Z playback uses sections ${pcRangeText()} of ${h.nz} (the "Z sections" box under Projection & crop).` : '';
  };
  const open = () => { const r = btn.getBoundingClientRect(); pop.style.left = Math.max(4, Math.min(r.left - 30, window.innerWidth - 340)) + 'px'; pop.style.top = (r.bottom + 6) + 'px'; pop.style.display = 'block'; ui(); };
  btn.onclick = () => { if (pop.style.display === 'none') open(); else pop.style.display = 'none'; };
  document.addEventListener('pointerdown', e => { if (pop.style.display !== 'none' && !e.target.closest('#playPop') && !e.target.closest('#bPlayOpt')) pop.style.display = 'none'; }, true);
  document.addEventListener('keydown', e => { if (pop.style.display !== 'none' && e.key === 'Escape') { pop.style.display = 'none'; e.stopPropagation(); } }, true);
  document.querySelectorAll('input[name=plMode]').forEach(r => r.onchange = () => { PL.mode = document.querySelector('input[name=plMode]:checked').value; store.set('playMode', PL.mode); ui(); });
  $('#plFps').onchange = e => { PL.fps = clamp(+e.target.value || 8, 0.5, 30); store.set('playFps', PL.fps); };
  $('#plPause').onchange = e => { PL.pause = clamp(+e.target.value || 0, 0, 5); store.set('playPause', PL.pause); };
  $('#plPause').addEventListener('keydown', e => e.stopPropagation());
  $('#plInt').onchange = e => { const h = S.h; if (!h) return; pcManualIntSet(Math.max(0, +e.target.value || 0)); delete h._times; ui(); draw(); };
  $('#plInt').addEventListener('keydown', e => e.stopPropagation());
  $('#plStamp').onchange = e => { PL.stamp = e.target.checked; store.set('playStamp', PL.stamp); ui(); if (S.h) draw(); };
  $('#plStampSize').onchange = e => { PL.stampSize = clamp(+e.target.value || 20, 8, 96); store.set('playStampSize', PL.stampSize); if (S.h) draw(); };
})();

/* ================= rendering ================= */
let rendering = false, pending = false, needFit = true;
function showBusy(on) { clearTimeout(showBusy._t); if (on) showBusy._t = setTimeout(() => $('#busy').style.display = 'block', 200); else $('#busy').style.display = 'none'; }
async function refresh() {
  if (rendering) { pending = true; return refresh._p; }
  rendering = true;
  refresh._p = (async () => {
    try { do { pending = false; await doRender(); } while (pending); }
    catch (e) { console.error(e); toast(/allocation failed|Invalid typed array length/i.test(e.message) ? 'There is not enough free memory for this image. Close other programs or images, or open a smaller part of it.' : 'Error reading image data: ' + e.message, 12000); }
    finally { rendering = false; showBusy(false); }
  })();
  return refresh._p;
}
async function doRender() {
  const h = S.h; if (!h) return;
  showBusy(true);
  const ws = S.ch.map((c, i) => (c.on || i === S.selCh || c.needAuto) ? i : -1).filter(i => i >= 0);
  let planes = [];
  if (S.proj) { for (const w of ws) planes[w] = await getProj(h, w, S.t); }
  else { // what is shown already is not read again: large images do not all fit in the cache
    const at = [cache.gen, h.pos, S.z, S.t].join(), last = doRender.last, own = last && last.h === h && last.at === at ? last.p : [], need = ws.filter(w => !own[w]), got = need.length ? await getPlanes(h, need, S.z, S.t) : [];
    for (const w of ws) planes[w] = own[w] || got[w]; if (S.h === h) doRender.last = { h, at, p: planes.slice() };
  }
  if (pending || S.h !== h) return; // a newer request or another file superseded this one
  if (BC.on) for (const w of ws) planes[w] = bcApply(h, planes[w], w, S.t);
  S.planes = planes; pcSyncTrack();
  const scaled = [], fresh = S.ch.some(c => c.savedRange); let dark = false;
  if (fresh && fileTooDark(h, planes)) { dark = h.fileDark = true; for (const c of S.ch) if (c.fromFile) { c.savedRange = false; c.needAuto = true; } }
  for (const w of ws) {
    const c = S.ch[w], a = planes[w];
    if (!isFinite(c.dmin)) { const [lo, hi] = arrMinMax(a, h.px); c.dmin = lo; c.dmax = hi > lo ? hi : lo + 1; if (!isFinite(c.min)) { c.min = c.dmin; c.max = c.dmax; } }
    else { const [lo, hi] = arrMinMax(a, h.px); if (lo < c.dmin) c.dmin = lo; if (hi > c.dmax) c.dmax = hi; }
    if (c.savedRange) { c.savedRange = false; c.dmin = Math.min(c.dmin, c.min); c.dmax = Math.max(c.dmax, c.max); }
    if (c.needAuto) { c.needAuto = false; await autoScale(c, a); scaled.push(c); if (S.h !== h) return; }
  }
  // A color picture keeps its colors only when red, green and blue have one common range: scaled one by one, pink would turn white
  if (h.rgb && scaled.length > 1) { const lo = Math.min(...scaled.map(c => c.min)), hi = Math.max(...scaled.map(c => c.max)); for (const c of scaled) { c.min = lo; c.max = hi; } }
  if (dark) fileDarkNote(h);
  syncSliders();
  computeHist(); recomposite(); drawHist(); drawLuts(); if (!S.proj) readAhead(h, ws, S.z, S.t);
}
const planeCounts = new WeakMap(); // how often each value occurs in a plane of integers: the range, the automatic scaling and the histogram all come from it
function countsOf(a, px) { let c = planeCounts.get(a); if (!c) { c = new Uint32Array(px.lut); const o = px.off, n = a.length; for (let i = 0; i < n; i++) c[a[i] + o]++; if (n > 1e6) planeCounts.set(a, c); } return c; }
function arrMinMax(a, px) {
  if (px && px.lut && a.length > 65536) { const c = countsOf(a, px); let i = 0, j = px.lut - 1; while (!c[i]) i++; while (!c[j]) j--; return [i - px.off, j - px.off]; }
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < a.length; i++) { const v = a[i]; if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; }

function percentiles(a, px, pLo, pHi) {
  const n = a.length;
  if (px.lut) {
    const cnt = countsOf(a, px), o = px.off;
    const tLo = n * pLo, tHi = n * pHi;
    let acc = 0, lo = null, hi = null;
    for (let v = 0; v < cnt.length; v++) {
      acc += cnt[v];
      if (lo === null && acc > tLo) lo = v - o;
      if (acc >= tHi) {
        hi = v - o;
        break;
      }
    }
    if (hi === null) hi = cnt.length - 1 - o;
    return [lo, hi];
  }
  const step = Math.max(1, Math.floor(n / 250000));
  let s = new Float32Array(Math.ceil(n / step));
  let m = 0;
  for (let i = 0; i < n; i += step) if (Number.isFinite(a[i])) s[m++] = a[i];
  if (!m) return [0, 1];
  s = s.subarray(0, m); // blank (NaN) pixels do not count
  s.sort();
  return [s[Math.floor((s.length - 1) * pLo)], s[Math.floor((s.length - 1) * pHi)]];
}
async function autoScale(c, a) {
  c.gamma = 1; c.fromFile = false;
  const v3 = V3.on && V3.vol && V3.vol.ch[c.i];
  if (v3) {
    [c.min, c.max] = v3.auto;
    return;
  }
  const h = S.h;
  if ($('#histStack').checked && h.nz > 1 && !S.proj) {
    // sample up to 12 planes through the stack
    const zs = [];
    const k = Math.min(12, h.nz);
    for (let j = 0; j < k; j++) zs.push(Math.round(j * (h.nz - 1) / Math.max(1, k - 1)));
    const arrs = await readSections(h, zs.map(z => h.sec(c.i, z, S.t)));
    const n = h.nx * h.ny, step = Math.max(1, Math.floor(arrs.length * n / 4e6));
    const all = new h.px.arr(Math.ceil(arrs.length * n / step));
    let j = 0;
    for (const p of arrs) for (let i = 0; i < n; i += step) all[j++] = p[i];
    a = all.subarray(0, j);
  }
  let [lo, hi] = percentiles(a, h.px, 0.00175, 0.99825);
  if (!(hi > lo)) hi = lo + (c.isF ? 1e-6 : 1);
  c.min = lo;
  c.max = hi;
}

const size0 = px => px.lut + '/' + px.off;
function buildLUT(c, px, color = c.color) {
  // stored value -> red, green and blue packed in 10 bits each, so that up to four channels can be added at once
  const key = [c.min, c.max, c.gamma, size0(px), color].join(), kept = c._luts || (c._luts = []), old = kept.find(k => k.key === key);
  if (old) return old.L;
  const [cr, cg, cb] = rgbOf(color), tone = toneOf(c),
    size = px.lut,
    o = px.off,
    lo = c.min,
    sc = 255 / Math.max(c.max - c.min, 1e-12),
    L = new Uint32Array(size);
  for (let i = 0; i < size; i++) {
    let v = (i - o - lo) * sc;
    v = v <= 0 ? 0 : v >= 255 ? 255 : tone ? tone(v) : v;
    L[i] = Math.floor(v * cr) | Math.floor(v * cg) << 10 | Math.floor(v * cb) << 20;
  }
  kept.unshift({ key, L }); kept.length = Math.min(kept.length, 2); // a color, and white for a panel in gray
  return L;
}
const quick = { on: false, cv: document.createElement('canvas'), im: null }; // the reduced picture painted during playback of big images
function paintLUT(d, P, L, nx, ny, flip, o) {
  const m = P.length,
    one = m === 1 && L[0].map(p => 0xff000000 | p >>> 20 << 16 | (p >>> 10 & 255) << 8 | p & 255),
    [R, G, U] = m > 4 ? [0, 1, 2].map(() => new Uint32Array(nx)) : [],
    [a, b, c, q] = P,
    [A, B, C, Q] = L;
  if (m > 4) { // more channels than fit in one packed sum: added four at a time
    const K = P.length, sets = []; for (let k = 0; k < K; k += 4) sets.push([P.slice(k, k + 4), L.slice(k, k + 4)]); const zero = new Uint32Array(L[0].length);
    for (let y = 0; y < ny; y++) {
      const i0 = (flip ? ny - 1 - y : y) * nx, j0 = y * nx; R.fill(0, 0, nx); G.fill(0, 0, nx); U.fill(0, 0, nx);
      for (const [p, l] of sets) { const [p0, p1 = p0, p2 = p0, p3 = p0] = p, [l0, l1 = zero, l2 = zero, l3 = zero] = l; for (let x = 0, i = i0; x < nx; x++, i++) { const v = l0[p0[i] + o] + l1[p1[i] + o] + l2[p2[i] + o] + l3[p3[i] + o]; R[x] += v & 1023; G[x] += v >>> 10 & 1023; U[x] += v >>> 20; } }
      for (let x = 0; x < nx; x++) d[j0 + x] = 0xff000000 | (U[x] > 255 ? 255 : U[x]) << 16 | (G[x] > 255 ? 255 : G[x]) << 8 | (R[x] > 255 ? 255 : R[x]);
    }
    return;
  }
  for (let y = 0; y < ny; y++) {
    // DV rows are stored bottom-up; draw the last row at the top (matches softWoRx and Fiji)
    let i = (flip ? ny - 1 - y : y) * nx, j = y * nx;
    const e = j + nx;
    if (one) {
      for (; j < e; i++, j++) d[j] = one[a[i] + o];
      continue;
    }
    for (; j < e; i++, j++) {
      const p = m === 0 ? 0 : A[a[i] + o] + B[b[i] + o] + (m > 2 ? C[c[i] + o] : 0) + (m > 3 ? Q[q[i] + o] : 0);
      let r = p & 1023, g = p >>> 10 & 1023, u = p >>> 20;
      if (r > 255) r = 255;
      if (g > 255) g = 255;
      if (u > 255) u = 255;
      d[j] = 0xff000000 | u << 16 | g << 8 | r;
    }
  }
}
function recompositeQuick(h) { // true when the reduced picture could be used
  if (!S.playing || !h.px.lut || !imgData || PN.on) return false; const on = S.ch.filter(c => c.on && S.planes[c.i]), sm = on.map(c => planeSmall.get(S.planes[c.i])), q = sm[0]?.q;
  if (!q || on.length > 4 || q > playBin(h) || sm.some(s => !s || s.q !== q)) return false;
  const nx = Math.floor(h.nx / q), ny = Math.floor(h.ny / q); if (!quick.im || quick.im.width !== nx || quick.im.height !== ny) { quick.cv.width = nx; quick.cv.height = ny; quick.im = new ImageData(nx, ny); }
  paintLUT(new Uint32Array(quick.im.data.buffer), sm.map(s => s.a), on.map(c => buildLUT(c, h.px)), nx, ny, h.flipY, h.px.off);
  quick.cv.getContext('2d').putImageData(quick.im, 0, 0); quick.w = nx * q; quick.h = ny * q; quick.y0 = h.flipY ? h.ny - quick.h : 0; quick.on = true; draw(); return true;
}
function recomposite(full) {
  const h = S.h; if (!h) return;
  quick.vp = full !== true && vpBig(h); if (quick.vp) { quick.on = true; imgData = imgData || { width: 0 }; accR = accG = accB = null; draw(); return; } // a big picture is painted for the screen only (zn_view.js)
  if (full !== true && recompositeQuick(h)) return; quick.on = false;
  const nx = h.nx, ny = h.ny, n = nx * ny, o = h.px.off;
  if (!imgData || imgData.width !== nx || imgData.height !== ny) { off.width = nx; off.height = ny; imgData = offCtx.createImageData(nx, ny); accR = accG = accB = null; }
  const d = new Uint32Array(imgData.data.buffer), on = S.ch.filter(c => c.on && S.planes[c.i]); // written as 0xAABBGGRR (little-endian, as on every computer the app runs on)
  if (h.px.lut) {
    paintLUT(d, on.map(c => S.planes[c.i]), on.map(c => buildLUT(c, h.px)), nx, ny, h.flipY, o);
  } else {
    if (!accR || accR.length !== n) { accR = new Uint16Array(n); accG = new Uint16Array(n); accB = new Uint16Array(n); }
    accR.fill(0); accG.fill(0); accB.fill(0);
    for (const c of on) { const a = S.planes[c.i], [cr, cg, cb] = rgbOf(c.color), tone = toneOf(c), lo = c.min, sc = 255 / Math.max(c.max - c.min, 1e-12); for (let i = 0; i < n; i++) { let v = (a[i] - lo) * sc; if (!(v > 0)) continue; if (v > 255) v = 255; else if (tone) v = tone(v); accR[i] += v * cr; accG[i] += v * cg; accB[i] += v * cb; } }
    for (let y = 0; y < ny; y++) { let i = (h.flipY ? ny - 1 - y : y) * nx, j = y * nx; for (const e = j + nx; j < e; i++, j++) d[j] = 0xff000000 | Math.min(255, accB[i]) << 16 | Math.min(255, accG[i]) << 8 | Math.min(255, accR[i]); }
  }
  offCtx.putImageData(imgData, 0, 0);
  draw();
}

/* ---------- view: zoom / pan ---------- */
const cv = $('#cv'), ctx = cv.getContext('2d'), stage = $('#stage');
function fit() {
  const h = S.h; if (!h) return;
  PC.lockZoom = PN.view = null;
  const W = stage.clientWidth, H = stage.clientHeight;
  const s = Math.min(W / h.nx, H / h.ny) * 0.97;
  S.view = { scale: s, ox: (W - h.nx * s) / 2, oy: (H - h.ny * s) / 2 };
  draw();
}
function zoomAt(f, sx, sy) {
  if (PN.on) { pnZoom(f, sx, sy); return; } if (pcViewLocked()) { pcLockZoom(f); return; }
  const v = S.view, ns = clamp(v.scale * f, Math.min(.05, stage.clientWidth / S.h.nx / 2, stage.clientHeight / S.h.ny / 2), 64);
  v.ox = sx - (sx - v.ox) * ns / v.scale; v.oy = sy - (sy - v.oy) * ns / v.scale; v.scale = ns; draw();
}
function barRect(q, x, y, w, h, e) { q.fillStyle = 'rgba(0,0,0,.7)'; q.fillRect(x - e, y - e, w + 2 * e, h + 2 * e); q.fillStyle = '#fff'; q.fillRect(x, y, w, h); } // white with a dark edge, so that it shows on bright images too
function niceBar(umPerPx, targetPx) {
  const um = umPerPx * targetPx; const p = Math.pow(10, Math.floor(Math.log10(um)));
  for (const m of [1, 2, 5, 10]) if (m * p >= um * 0.7) return m * p;
  return 10 * p;
}
function draw() {
  adTouch(); const h = S.h; const dpr = window.devicePixelRatio || 1;
  const W = stage.clientWidth, H = stage.clientHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!h || !imgData) return;
  if (needFit) { needFit = false; fit(); return; }
  mcSync();
  if (V3.on) { v3Draw(W, H, dpr); return; }
  const v = S.view;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = v.scale < 1; ctx.imageSmoothingQuality = 'high';
  if (PN.on && S.planes) { pnDraw(W, H); return; } if (pcLockedDraw(W, H)) return;
  if (quick.vp) vpDraw({ nx: h.nx, ny: h.ny, flip: h.flipY, plane: i => S.planes[i] }, S.ch.filter(c => c.on), c => c.color, v, 0, 0, W, H); else if (quick.on) ctx.drawImage(quick.cv, v.ox, v.oy + quick.y0 * v.scale, quick.w * v.scale, quick.h * v.scale); else ctx.drawImage(off, v.ox, v.oy, h.nx * v.scale, h.ny * v.scale);
  adOnImage(ctx, v); annDrawScreen();
  // overlays
  ctx.font = '12px Consolas, monospace'; ctx.textBaseline = 'alphabetic';
  if (S.scaleBar && h.dx > 0) {
    const um = niceBar(h.dx / v.scale, 110), len = um / h.dx * v.scale;
    const x = Math.min(W, v.ox + h.nx * v.scale) - len - 16, y = Math.min(H, v.oy + h.ny * v.scale) - 16;
    barRect(ctx, x, y, len, 4, 1);
    const lab = (um >= 1 ? um : um.toPrecision(1)) + ' µm';
    ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(lab, x + len / 2, y - 5); ctx.fillText(lab, x + len / 2, y - 5); ctx.textAlign = 'left';
  }
  if (!(riLive() && RI.show && h.nt>1 && (RI.rois.length || riSignal()))) pcDrawStamp(v.ox, v.oy);
  if (typeof riPaintReadout === 'function') riPaintReadout(ctx, 1);
  $('#stZoom').innerHTML = `<b>${h.nx}×${h.ny}</b> &nbsp;zoom <b>${Math.round(v.scale * 100)}%</b>`;
}
let lastViewport;
new ResizeObserver(() => {
  const v=S.view, h=S.h, prev=lastViewport;
  lastViewport=[stage.clientWidth,stage.clientHeight];
  if(h && prev && Math.abs(v.scale-Math.min(prev[0]/h.nx,prev[1]/h.ny)*0.97)<1e-6 &&
      Math.abs(v.ox-(prev[0]-h.nx*v.scale)/2)<1 && Math.abs(v.oy-(prev[1]-h.ny*v.scale)/2)<1) fit();
  else draw();
  drawHist();
}).observe(stage);
let wheelAcc = 0;
stage.addEventListener('wheel', e => {
  if (!S.h) return; e.preventDefault();
  if (e.ctrlKey || e.metaKey) { const r = stage.getBoundingClientRect(); zoomAt(Math.pow(1.0015, -e.deltaY), e.clientX - r.left, e.clientY - r.top); return; }
  // one notch of a mouse wheel = one section; touchpads accumulate
  const dy = e.deltaY || (e.shiftKey ? e.deltaX : 0);
  wheelAcc += e.deltaMode === 1 ? dy * 33 : dy;
  if (Math.abs(wheelAcc) < 40) return;
  const step = wheelAcc > 0 ? 1 : -1; wheelAcc = 0;
  // Shift+wheel steps the other axis (some mice report Shift+wheel as horizontal deltaX)
  if (S.h.nz > 1 || S.h.nt > 1) stepAxis(effWheelAxis(e.shiftKey), step);
}, { passive: false });
let drag = null;
stage.addEventListener('pointerdown', e => { if (!S.h) return; if (!(PN.on && !V3.on) && annDown(e)) return; if (e.button !== 0 && e.button !== 2) return; stage.focus(); if (PN.on && !PN.view) PN.view = { ...pnNow().v }; const v = PN.on ? PN.view : S.view; drag = { v, x: e.clientX, y: e.clientY, ox: v.ox, oy: v.oy }; stage.setPointerCapture(e.pointerId); stage.classList.add('drag'); });
stage.addEventListener('pointermove', e => {
  if (S.h && !(PN.on && drag) && annMove(e)) { readout(e); return; }
  if (drag) { drag.v.ox = drag.ox + e.clientX - drag.x; drag.v.oy = drag.oy + e.clientY - drag.y; draw(); }
  readout(e);
});
stage.addEventListener('pointerup', e => { annUp(e); drag = null; stage.classList.remove('drag'); });
stage.addEventListener('pointerleave', () => { $('#stXY').textContent = ''; $('#stVal').textContent = ''; });
stage.addEventListener('dblclick', e => { if (S.h && !PN.on && annDbl(e)) return; fit(); });
function readout(e) {
  const h = S.h; if (!h) return;
  const r = stage.getBoundingClientRect();
  const [px, py] = PN.on ? pnPos(e.clientX - r.left, e.clientY - r.top) : [(e.clientX - r.left - S.view.ox) / S.view.scale, (e.clientY - r.top - S.view.oy) / S.view.scale], x = Math.floor(px), y = Math.floor(py);
  if (pcViewLocked() && PC.lock && PC.crop || x < 0 || y < 0 || x >= h.nx || y >= h.ny) { $('#stXY').textContent = ''; $('#stVal').textContent = ''; return; }
  // coordinates are reported ImageJ-style (origin top-left of the displayed image)
  $('#stXY').innerHTML = `x <b>${x}</b> y <b>${y}</b>` + (h.dx > 0 ? ` &nbsp;(${(x * h.dx).toFixed(2)}, ${(y * h.dy).toFixed(2)} µm)` : '');
  $('#stVal').innerHTML = S.ch.map(c => { const a = S.planes[c.i]; return a ? `<span style="color:${css(c.color)}">${String(c.label).replaceAll('&','&amp;').replaceAll('<','&lt;')}:</span> <b>${fmtVal(a[(h.flipY ? h.ny - 1 - y : y) * h.nx + x], c.isF)}</b>` : ''; }).filter(Boolean).join(' &nbsp;');
}
$('#bFit').onclick = fit;
const zoomCenter = f => zoomAt(f, stage.clientWidth / 2, stage.clientHeight / 2);
$('#bZin').onclick = () => zoomCenter(1.5); $('#bZout').onclick = () => zoomCenter(1 / 1.5);
$('#b11').onclick = () => { if (PN.on) { pnZoom(1 / pnNow().v.scale, stage.clientWidth / 2, stage.clientHeight / 2); return; } if (pcViewLocked()) { PC.lockZoom = 1; draw(); return; } const W = stage.clientWidth, H = stage.clientHeight; zoomAt(1 / S.view.scale, W / 2, H / 2); };
$('#bSplit').onclick = () => pnSet(!PN.on);
$('#bScale').onclick = () => { S.scaleBar = !S.scaleBar; store.set('scaleBar', S.scaleBar); $('#bScale').classList.toggle('on', S.scaleBar); draw(); };

/* ================= histogram & display sliders ================= */
const HB = 256;
function computeHist() {
  const c = S.ch[S.selCh], a = c && S.planes[c.i]; if (!a) { S.hist = null; return; }
  const H = new Float64Array(HB), lo = c.dmin, sc = HB / Math.max(c.dmax - c.dmin, 1e-12);
  const px = S.h.px; if (px.lut && a.length > 65536) { const n = countsOf(a, px); for (let v = 0; v < n.length; v++) if (n[v]) H[clamp(Math.floor((v - px.off - lo) * sc), 0, HB - 1)] += n[v]; }
  else for (let i = 0; i < a.length; i++) { let b = Math.floor((a[i] - lo) * sc); if (b < 0) b = 0; else if (b >= HB) b = HB - 1; H[b]++; }
  S.hist = H;
}
const hc = $('#hist'), hctx = hc.getContext('2d');
function drawHist() {
  const dpr = window.devicePixelRatio || 1, W = hc.clientWidth, Hh = hc.clientHeight;
  if (!W) return;
  hc.width = Math.round(W * dpr); hc.height = Math.round(Hh * dpr);
  hctx.setTransform(dpr, 0, 0, dpr, 0, 0); hctx.clearRect(0, 0, W, Hh);
  const c = S.ch[S.selCh]; const H = S.hist;
  if (!c || !H) { $('#hLo').textContent = ''; $('#hHi').textContent = ''; $('#hMid').textContent = ''; return; }
  const light = lookTheme() === 'light', ink = light ? '#1c222a' : '#fff', pale = light && rgbOf(c.color).reduce((a, v, i) => a + v * [.3, .59, .11][i], 0) > .75, col = pale ? '#5d6773' : css(c.color); // a white channel would not be seen on a light panel
  // ImageJ-style scaling: ignore a single dominant (background) bin
  let m1 = 0, m2 = 0; for (const v of H) { if (v > m1) { m2 = m1; m1 = v; } else if (v > m2) m2 = v; }
  const top = (m1 > 2 * m2 && m2 > 0) ? m2 * 1.5 : m1 || 1;
  const bw = W / HB;
  if ($('#logHist').checked) {
    const lm = Math.log(m1 + 1) || 1; hctx.fillStyle = 'rgba(160,160,160,.28)';
    for (let i = 0; i < HB; i++) if (H[i]) { const hh = Math.log(H[i] + 1) / lm * (Hh - 4); hctx.fillRect(i * bw, Hh - hh, Math.max(1, bw), hh); }
  }
  hctx.fillStyle = col; hctx.globalAlpha = .85;
  for (let i = 0; i < HB; i++) if (H[i]) { const hh = Math.min(1, H[i] / top) * (Hh - 4); hctx.fillRect(i * bw, Hh - hh, Math.max(1, bw), hh); }
  hctx.globalAlpha = 1;
  // display mapping line (0 at min → 255 at max)
  const X = v => (v - c.dmin) / (c.dmax - c.dmin) * W;
  const x0 = X(c.min), x1 = X(c.max);
  hctx.strokeStyle = ink; hctx.lineWidth = 1.5; hctx.beginPath();
  hctx.moveTo(0, Hh - 1); hctx.lineTo(x0, Hh - 1); { const tone = toneOf(c); if (tone) for (let k = 1; k < 24; k++) hctx.lineTo(x0 + (x1 - x0) * k / 24, Hh - 1 - (Hh - 2) * tone(255 * k / 24) / 255); } hctx.lineTo(x1, 1); hctx.lineTo(W, 1); hctx.stroke();
  for (const [x, lab] of [[x0, 'min'], [x1, 'max']]) {
    hctx.strokeStyle = light ? 'rgba(28,34,42,.55)' : 'rgba(255,255,255,.55)'; hctx.setLineDash([3, 3]); hctx.beginPath(); hctx.moveTo(x, 0); hctx.lineTo(x, Hh); hctx.stroke(); hctx.setLineDash([]);
    hctx.fillStyle = ink; hctx.beginPath(); hctx.moveTo(x - 5, Hh); hctx.lineTo(x + 5, Hh); hctx.lineTo(x, Hh - 7); hctx.fill();
  }
  $('#hLo').textContent = fmtVal(c.dmin, c.isF); $('#hHi').textContent = fmtVal(c.dmax, c.isF);
  $('#hMid').textContent = `display ${fmtVal(c.min, c.isF)} – ${fmtVal(c.max, c.isF)}`;
}
function lutDragInit(el, i) { // quick display scaling straight on the toolbar icon
  let d = null;
  const val = (e, c) => { const r = el.getBoundingClientRect(); return c.dmin + clamp((e.clientX - r.left) / r.width, 0, 1) * (c.dmax - c.dmin); };
  el.addEventListener('pointerdown', e => {
    if (e.button !== 0) return; const c = S.ch[i]; if (!c) return; if (S.selCh !== i) selectCh(i);
    if (!(c.dmax > c.dmin) || !isFinite(c.min) || !isFinite(c.max)) return;
    const r = el.getBoundingClientRect(), x = e.clientX - r.left, X = v => clamp((v - c.dmin) / (c.dmax - c.dmin), 0, 1) * r.width, a = X(c.min), b = X(c.max);
    const mode = x > a + 7 && x < b - 7 ? 'win' : Math.abs(x - a) <= Math.abs(x - b) ? (x > b ? 'max' : 'min') : (x < a ? 'min' : 'max');
    d = { mode, v0: val(e, c), min: c.min, max: c.max, moved: false }; try { el.setPointerCapture(e.pointerId); } catch (err) { } e.preventDefault();
  });
  el.addEventListener('pointermove', e => {
    if (!d) return; const c = S.ch[i]; if (!c || S.selCh !== i) { d = null; return; }
    let v = val(e, c); if (!d.moved && Math.abs(v - d.v0) < (c.dmax - c.dmin) / 150) return; d.moved = true;
    const R = x => c.isF ? x : Math.round(x);
    if (d.mode === 'min') setMinMax(R(v), c.max, 'min');
    else if (d.mode === 'max') setMinMax(c.min, R(v), 'max');
    else { let dv = v - d.v0; dv = clamp(dv, c.dmin - d.min, c.dmax - d.max); setMinMax(R(d.min + dv), R(d.max + dv)); }
  });
  const end = () => { d = null; }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('dblclick', () => { if (S.selCh !== i) selectCh(i); $('#bAuto').click(); });
}
function drawLuts() {
  for (const c of S.ch) {
    const g = c.lut.getContext('2d'), W = c.lut.width, H = c.lut.height;
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const rng = c.dmax - c.dmin; if (!(rng > 0)) continue;
    const x0 = (c.min - c.dmin) / rng * W, x1 = (c.max - c.dmin) / rng * W;
    g.strokeStyle = css(c.color); g.lineWidth = 4; g.beginPath(); g.moveTo(0, H - 4); g.lineTo(x0, H - 4); g.lineTo(x1, 4); g.lineTo(W, 4); g.stroke();
    g.fillStyle = css(c.color); for (const x of [x0, x1]) { g.beginPath(); g.arc(clamp(x, 4, W - 4), x === x0 ? H - 4 : 4, 5, 0, 7); g.fill(); }
    if (!c.on) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, W, H); }
  }
}
function syncSliders() {
  const c = S.ch[S.selCh]; if (!c || !isFinite(c.dmin)) return;
  const step = c.isF ? (c.dmax - c.dmin) / 1000 : 1;
  for (const id of ['#sMin', '#sMax']) { const s = $(id); s.min = c.dmin; s.max = c.dmax; s.step = step; }
  $('#sMin').value = c.min; $('#sMax').value = c.max; $('#sGam').value = Math.log2(c.gamma || 1); if (document.activeElement !== $('#nGam')) $('#nGam').value = +(c.gamma || 1).toFixed(2); fileRangeUI();
  for (const id of ['#nMin', '#nMax']) $(id).step = c.isF ? 'any' : 1;
  if (document.activeElement !== $('#nMin')) $('#nMin').value = fmtVal(c.min, c.isF);
  if (document.activeElement !== $('#nMax')) $('#nMax').value = fmtVal(c.max, c.isF);
  // brightness / contrast (ImageJ-like)
  const rng = c.dmax - c.dmin, center = (c.min + c.max) / 2, slope = rng / Math.max(c.max - c.min, 1e-12);
  $('#sBri').value = (1 - (center - c.dmin) / rng) * 100;
  $('#sCon').value = slope <= 1 ? slope * 50 : 100 - 50 / slope; numBC();
}
function setMinMax(lo, hi, from) {
  const c = S.ch[S.selCh]; if (!c) return;
  const eps = c.isF ? (c.dmax - c.dmin) / 1e4 : 1;
  if (from === 'min' && lo >= hi) hi = lo + eps;
  if (from === 'max' && hi <= lo) lo = hi - eps;
  if (hi <= lo) hi = lo + eps;
  c.min = lo; c.max = hi; c.fromFile = false;
  syncSliders(); scheduleRecomp();
}
function setGamma(g) { const c = S.ch[S.selCh]; if (!c || !(g > 0)) return; c.gamma = clamp(+g.toFixed(2), .1, 10); c.fromFile = false; syncSliders(); scheduleRecomp(); if (V3.on) draw(); }
$('#sGam').addEventListener('input', e => setGamma(2 ** (Math.abs(+e.target.value) < .04 ? 0 : +e.target.value))); $('#sGam').ondblclick = () => setGamma(1);
$('#nGam').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }; $('#nGam').onchange = e => { setGamma(+e.target.value); syncSliders(); };
let recompRaf = 0;
function scheduleRecomp() { if (recompRaf) return; recompRaf = requestAnimationFrame(() => { recompRaf = 0; recomposite(); drawHist(); drawLuts(); }); }
$('#sMin').addEventListener('input', e => { const c = S.ch[S.selCh]; setMinMax(+e.target.value, c.max, 'min'); });
$('#sMax').addEventListener('input', e => { const c = S.ch[S.selCh]; setMinMax(c.min, +e.target.value, 'max'); });
const numBC = () => { for (const [n, r] of [['#nBri', '#sBri'], ['#nCon', '#sCon']]) if (document.activeElement !== $(n)) $(n).value = Math.round($(r).value); };
function applyBC() {
  const c = S.ch[S.selCh]; if (!c) return;
  const rng = c.dmax - c.dmin, b = +$('#sBri').value, k = +$('#sCon').value;
  const center = c.dmin + (1 - b / 100) * rng;
  const slope = k <= 50 ? Math.max(k, 0.5) / 50 : 50 / Math.max(100 - k, 0.5);
  const width = rng / slope;
  c.min = center - width / 2; c.max = center + width / 2;
  if (!c.isF) { c.min = Math.round(c.min); c.max = Math.max(c.min + 1, Math.round(c.max)); }
  if (document.activeElement !== $('#nMin')) $('#nMin').value = fmtVal(c.min, c.isF);
  if (document.activeElement !== $('#nMax')) $('#nMax').value = fmtVal(c.max, c.isF);
  $('#sMin').value = c.min; $('#sMax').value = c.max; c.fromFile = false; fileRangeUI(); numBC();
  scheduleRecomp();
}
$('#sBri').addEventListener('input', applyBC); $('#sCon').addEventListener('input', applyBC);
for (const [n, r] of [['#nBri', '#sBri'], ['#nCon', '#sCon']]) { $(n).onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }; $(n).onchange = e => { if (e.target.value !== '' && S.ch[S.selCh]) { $(r).value = e.target.value; applyBC(); } syncSliders(); }; }
for (const id of ['#nMin', '#nMax']) $(id).addEventListener('change', () => { const lo = parseFloat($('#nMin').value), hi = parseFloat($('#nMax').value); if (isFinite(lo) && isFinite(hi)) setMinMax(lo, hi, id === '#nMin' ? 'min' : 'max'); });
$('#bAuto').onclick = async () => { const c = S.ch[S.selCh]; if (!c || !S.planes[c.i]) return; await autoScale(c, S.planes[c.i]); syncSliders(); scheduleRecomp(); };
$('#bAutoAll').onclick = autoAll;
async function autoAll() { if (!S.h) return; for (const c of S.ch) c.needAuto = true; await refresh(); }
$('#bReset').onclick = () => { const c = S.ch[S.selCh]; if (!c) return; c.gamma = 1; setMinMax(c.dmin, c.dmax); };
$('#logHist').onchange = drawHist;
// drag on the histogram: grab min / max handle or the whole window
let hdrag = null;
hc.addEventListener('pointerdown', e => {
  const c = S.ch[S.selCh]; if (!c || !S.hist) return;
  const r = hc.getBoundingClientRect(), W = r.width, x = e.clientX - r.left;
  const X = v => (v - c.dmin) / (c.dmax - c.dmin) * W;
  const d0 = Math.abs(x - X(c.min)), d1 = Math.abs(x - X(c.max));
  let mode = d0 <= d1 ? 'min' : 'max';
  if (Math.min(d0, d1) > 14 && x > X(c.min) && x < X(c.max)) mode = 'move';
  hdrag = { mode, x0: x, min: c.min, max: c.max, W };
  hc.setPointerCapture(e.pointerId); hmove(e);
});
function hmove(e) {
  if (!hdrag) return; const c = S.ch[S.selCh];
  const r = hc.getBoundingClientRect(), x = clamp(e.clientX - r.left, 0, hdrag.W);
  const v = c.dmin + x / hdrag.W * (c.dmax - c.dmin);
  const rv = c.isF ? v : Math.round(v);
  if (hdrag.mode === 'min') setMinMax(rv, c.max, 'min');
  else if (hdrag.mode === 'max') setMinMax(c.min, rv, 'max');
  else { let dv = (x - hdrag.x0) / hdrag.W * (c.dmax - c.dmin); if (hdrag.min >= c.dmin && hdrag.max <= c.dmax) dv = clamp(dv, c.dmin - hdrag.min, c.dmax - hdrag.max); if (!c.isF) dv = Math.round(dv); setMinMax(hdrag.min + dv, hdrag.max + dv); }
}
hc.addEventListener('pointermove', hmove);
hc.addEventListener('pointerup', () => hdrag = null);

/* ================= info panel ================= */
function addInfoRow(k, v) { const tr = document.createElement('tr'); const a = document.createElement('td'), b = document.createElement('td'); a.textContent = k; b.textContent = v; tr.append(a, b); $('#info').appendChild(tr); }
/* a pixel size typed in for a file that holds none: kept in the settings, for this file only, and named in every record */
function pxTyped(h, path) { const v = path && !(h.dx > 0) && (store.get('pxTyped', {}) || {})[path]; if (Array.isArray(v) && v[0] > 0) { h.dx = h.dy = v[0]; if (!(h.dz > 0) && v[1] > 0) { h.dz = v[1]; h.dzTyped = true; } h.pxTyped = true; } }
const pxNote = h => h?.pxTyped ? ' (typed in; the file holds none)' : '';
function pxType(um, z) { // um 0: forget it
  const h = S.h, path = S.openNode?.src?.path; if (!h) return; const all = Object.entries(store.get('pxTyped', {}) || {}).filter(e => e[0] !== path); if (um > 0) all.push([path || '', [um, z > 0 ? z : 0]]);
  if (path) store.set('pxTyped', Object.fromEntries(all.slice(-1000))); if (h.pxTyped) { h.dx = h.dy = 0; if (h.dzTyped) h.dz = 0; } if (um > 0) { h.dx = h.dy = um; if (z > 0 && !(h.dz > 0)) { h.dz = z; h.dzTyped = true; } } h.pxTyped = um > 0;
  fillInfo(); riAnalysisChanged(); annUI(); draw(); if (typeof mvUI === 'function' && $('#mvRegion')) mvUI();
}
function pxRow() {
  const h = S.h, tr = $('#info').insertRow(), box = tr.insertCell(), put = (id, v, tip) => { const i = znNew('input'); i.type = 'number'; i.min = 0; i.step = 'any'; i.id = id; i.title = tip; i.value = v > 0 ? +(+v).toPrecision(6) : ''; i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); }; i.onchange = () => pxType(clamp(+$('#pxUm').value || 0, 0, 1e4), +$('#pxZ')?.value || 0); return i; };
  box.textContent = 'Pixel size'; const c = tr.insertCell(), z = h.nz > 1 && (!(h.dz > 0) || h.dzTyped); c.className = 'pxRow'; c.append(put('pxUm', h.dx, 'Width of one pixel in µm. The microscope software or the objective table of the microscope tells it.'), znNew('span', '', 'µm'), ...(z ? [znNew('span', '', 'Z step'), put('pxZ', h.dz, 'Distance between two sections in µm'), znNew('span', '', 'µm')] : []), ...(h.dx > 0 ? [] : [pdBar(v => pxType(v, +$('#pxZ')?.value || 0))]), znNew('p', 'znHint', h.dx > 0 ? 'Typed in. Empty the field to forget it.' : 'Not in the file. Type it for sizes in µm and a scale bar.'));
}
function fillInfo() {
  const h = S.h; $('#info').innerHTML = '';
  addInfoRow('File', S.openNode.name);
  addInfoRow('Size', fmtSize(h.file.size) + (h.file.lastModified ? ' · ' + new Date(h.file.lastModified).toLocaleDateString() : ''));
  addInfoRow('Dimensions', `${h.nx} × ${h.ny} px, ${h.nz} Z, ${h.nw} ch` + (h.nt > 1 ? `, ${h.nt} T` : ''));
  if (!(h.dx > 0) || h.pxTyped) pxRow(); else addInfoRow('Pixel size', `${h.dx.toFixed(4)} × ${h.dy.toFixed(4)} µm` + (h.nz > 1 && h.dz > 0 ? `, Z step ${h.dz.toFixed(3)} µm` : ''));
  (h.steps || []).forEach((s, i) => addInfoRow('Step ' + (i + 1), znStepText(s)));
  if (h.kind !== 'dv') {
    addInfoRow('Format', h.fmt + (h.compName && h.compName !== 'none' ? ' · ' + h.compName + ' compressed' : ''));
    addInfoRow('Pixel type', (h.rgb ? 'RGB ' : '') + h.px.name);
    if (h.kind === 'czi' || h.kind === 'nd2' || h.kind === 'lif') {
      S.ch.forEach((c, i) => addInfoRow('Channel ' + (i + 1), [c.name || c.label, c.w > 0 ? 'em ' + c.w + ' nm' : '', h.extra && h.extra[i]].filter(Boolean).join(' · ')));
      if (h.np > 1) addInfoRow(h.posWord.replace(/s$/, '') + 's', h.np + ' in this file (showing ' + (h.pos + 1) + ')');
      if (h.objective) addInfoRow('Objective', h.objective);
      if (h.acquired) addInfoRow('Acquired', h.acquired);
      const ft = pcFileTimes(h); if (ft) { addInfoRow('Time-lapse', `${h.nt} time points, one every ${+ft.step.toFixed(ft.step < 10 ? 3 : 1)} s` + (ft.uneven ? ' (uneven)' : '')); addInfoRow('Duration', fmtTime(ft.t[h.nt - 1])); }
      if (h.signals && h.signals.length) addInfoRow('Recorded signals', h.signals.map(g => g.name + (g.unit ? ' [' + g.unit + ']' : '')).join(', '));
    } else
    S.ch.forEach((c, i) => addInfoRow('Channel ' + (i + 1), h.named && c.name ? c.name + (c.w > 0 ? ' · em ' + c.w + ' nm' : '') : c.w > 0 ? `${c.w} nm ${dyeName(c.w)}` : c.label + (c.color ? ' (' + (COLORS[c.color] ? c.color.toLowerCase() : c.color.toUpperCase()) + ')' : '')));
    if (h.axis) { addInfoRow('Pages', ''); const b = document.createElement('button'); b.textContent = h.nt > 1 ? 'Read as Z sections' : 'Read as time points'; b.title = 'A plain TIFF stack does not say whether its pages are sections or time points. The choice is remembered for this file.'; b.onclick = tiffSetAxis; $('#info').lastChild.lastChild.append(h.nt > 1 ? 'time points ' : 'Z sections ', b); }
    { const q = h.seq || seqOffer(); if (q) { addInfoRow('Sequence', q.list.length + (h.seq ? ' files, one per image' + (q.gaps ? '; ' + q.gaps + ' missing in between' : '') : ' numbered files') + ' '); const b = document.createElement('button'); b.textContent = h.seq ? 'Read as single images' : 'Open as one movie'; b.onclick = () => seqSet(!h.seq, S.openNode, q); $('#info').lastChild.lastChild.append(b); } }
    if (h.kind === 'video') { const ft = pcFileTimes(h); if (ft) { addInfoRow('Frames', `${h.nt}, ${+((h.nt - 1) / ft.t[h.nt - 1]).toFixed(2)} per second` + (ft.uneven ? ' (uneven)' : '')); addInfoRow('Duration', fmtTime(ft.t[h.nt - 1])); } }
    if (h.kind === 'tiff') { if (h.objective) addInfoRow('Objective', h.objective); const ft = pcFileTimes(h); if (ft) { addInfoRow('Time-lapse', `${h.nt} time points, one every ${+ft.step.toFixed(ft.step < 10 ? 3 : 1)} s` + (ft.uneven ? ' (uneven)' : '') + (ft.manual ? ' (typed in)' : '')); addInfoRow('Duration', fmtTime(ft.t[h.nt - 1])); } if (h.signals?.length) addInfoRow('Recorded signals', h.signals.map(g => g.name + (g.unit ? ' [' + g.unit + ']' : '')).join(', ')); if (h.set && !h.seq) addInfoRow('Files', h.set + ', one per image'); }
    if (h.gaps) addInfoRow('Note', h.gaps + ' of ' + h.gapsOf + ' images are not in the file. They count as 0.');
    else if (h.truncated) addInfoRow('Note', 'File has fewer images than its metadata says');
    return;
  }
  addInfoRow('Pixel type', h.px.name + ' · order ' + ['ZTW', 'WZT', 'ZWT'][h.seq]);
  h.waves.forEach((w, i) => {
    const s = h.sec(i, 0, 0), ex = h.extFloat(s, 10), em = h.extFloat(s, 11), exp = h.extFloat(s, 8);
    let txt = (w > 0 ? `${w} nm ${dyeName(w)}` : 'POL (transmitted light)');
    if (isFinite(exp) && exp > 0) txt += ` · exp ${exp < 1 ? (exp * 1000).toFixed(0) + ' ms' : exp.toFixed(2) + ' s'}`;
    if (w > 0 && isFinite(ex) && ex > 0) txt += ` · ex ${ex.toFixed(0)}`;
    addInfoRow('Channel ' + (i + 1), txt);
  });
  if (h.nt > 1) { const t1 = h.extFloat(h.sec(0, 0, h.nt - 1), 1); if (isFinite(t1) && t1 > 0) addInfoRow('Duration', fmtTime(t1)); }
}

