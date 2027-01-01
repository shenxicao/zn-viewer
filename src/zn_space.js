/* ================= one workspace per task ================= */
// Each task shows only its own sections and tools. Nothing is switched off: Customize shows or hides every section and function in
// each tab, and switching changes no measurement, ROI or setting. "Image" (its id is "all", as in files and layouts of earlier versions) holds what
// any picture needs. It is the tab for everything that fits no other, and the one to go back to when a tab is taken away. The choice is remembered for the file and for similar files.
const WS = { now: 'all', tried: null };
const WS_REST = ['v3Sec', 'riSec', 'dispSec', 'pcSec', 'pnSec', 'annSec', 'infoSec', 'shortcutsSec'];
const wsDef = (...show) => ({ order: [...show, ...WS_REST.filter(i => !show.includes(i))], hidden: WS_REST.filter(i => !show.includes(i)) });
const WS_DEF = {
  calcium: { name: 'Calcium', tip: 'Calcium imaging: regions, stimuli, traces and responses', ...wsDef('riSec', 'dispSec', 'infoSec') },
  '3d': { name: '3D', tip: 'Confocal stacks: 3D view, segmentation, projection', ...wsDef('v3Sec', 'pcSec', 'dispSec', 'infoSec') },
  tracking: { name: 'Tracking', tip: 'Follow a moving cell with the crop box, side-by-side panels, marks and distances', ...wsDef('pcSec', 'annSec', 'dispSec', 'pnSec', 'infoSec') },
  all: { name: 'Image', tip: 'Any picture: brightness and color, crop, channels side by side, counting, distances and regions', ...wsDef('dispSec', 'pcSec', 'pnSec', 'annSec', 'riSec', 'infoSec'), off: ['matrix', 'trials', 'move', 'detect'] },
};
const wsKey = () => WS.now === 'all' ? 'layout' : 'layout:' + WS.now;
const wsFile = node => node?.path || node?.name || '';
const wsKind = (node, h) => (node.name.split('.').pop() || '').toLowerCase() + (h.nt > 1 ? h.signals?.length ? '|TS' : '|T' : h.nz > 1 ? '|Z' : '|1');
function wsGuess(node, h) { const id = wsBest(node, h); return wsShown(id) ? id : 'all'; }
function wsBest(node, h) {
  const mine = (store.get('wsFiles', []) || []).find(f => f[0] === wsFile(node)); if (mine && wsShown(mine[1])) return mine[1];
  const demo = NATIVE && demoHere(); if (demo?.ws && wsShown(demo.ws)) return demo.ws;
  if (WS.now === 'gel' && gelFile() && !demo && !(h.kind === 'tiff' && h.nw > 1 && !h.rgb)) return 'gel'; // working through a folder of gels; separate channels are not a gel
  if (PC.track) return 'tracking';
  if (RI.rois.length && (h.nt > 1 || h.nz > 1)) return 'calcium';
  const k = (store.get('wsKinds', {}) || {})[wsKind(node, h)]; if (wsShown(k) && k !== 'gel' && k !== 'rec' && !(k === '3d' && h.nz < 2)) return k;
  if (h.video) return 'all'; // people film many things; the tracking is offered beside it
  const dv = h.kind === 'dv'; return h.nt > 1 ? dv && !h.signals?.length ? 'tracking' : 'calcium' : h.nz > 1 && !dv ? '3d' : 'all';
}
function wsApply(id) {
  if (id === 'adds' && WS.now !== 'adds') FT.from = WS.now; if (!ftShown().includes(id) && id !== 'adds') { ftAdd(id); }
  WS.now = id; document.body.dataset.ws = WS_DEF[id].own || WS_DEF[id].tool ? 'all' : id === 'all' ? 'image' : id; if (id !== 'adds') store.set('wsLast', id); lyApply(store.get(wsKey()) || { ...WS_DEF[id], status: true }); pcUI();
  if (id !== '3d') v3Close(); $('#right').scrollTop = 0; wsUI(); if (S.h && !/^(rec|fig|hash|adds)$/.test(id)) requestAnimationFrame(() => { fit(); riPlot(); });
}
function wsPick(id) { // chosen by hand
  const n = S.openNode, h = S.h; if (n && h && !/^(rec|fig|hash|adds)$/.test(id)) { // recordings are files of their own
    const f = (store.get('wsFiles', []) || []).filter(x => x[0] !== wsFile(n)); f.push([wsFile(n), id]); store.set('wsFiles', f.slice(-500));
    if (id !== 'gel') { const k = store.get('wsKinds', {}) || {}; k[wsKind(n, h)] = id; store.set('wsKinds', k); } // most single pictures are not gels
  }
  if (id !== WS.now) wsApply(id); if (id === '3d') wsShow3D();
}
function wsShow3D() { if (WS.now !== '3d' || V3.on || !S.h || S.h.nz < 2 || !imgData || store.get('ws3D', true) === false || WS.no3D) return; v3Open(); if (!V3.on) WS.no3D = true; }
function wsOpen(node, h) { const id = ftFile(node, h); if (id !== WS.now) wsApply(id); wsTabs(); }
function wsHome() { // the 3D controls sit in the settings panel; over the image only while that panel is hidden
  const sec = $('#v3Sec'), bar = $('#v3Bar'); if (!sec || !bar) return;
  sec.hidden = !(V3.on || (WS.now === '3d' || WS_DEF[WS.now].own || WS_DEF[WS.now].tool) && S.h?.nz > 1); $('#v3Off').hidden = V3.on; $('#v3Slices').classList.toggle('on', !V3.on); $('#v3Show').classList.toggle('on', V3.on);
  const home = $('#main').classList.contains('noR') || sec.style.display === 'none' ? $('#v3Layer') : sec; if (bar.parentNode !== home) { const fitted = V3.vol && V3.fit === [V3.zoom, V3.px, V3.py].join(); home.append(bar); if (fitted && V3.on) { v3Fit(); draw(); } }
  bar.hidden = !V3.on; if (PG && $('#pgNav')) pgUI();
}
function wsAxis() { // what the file does not say: whether its pages are time points, and how long a frame takes
  const h = S.h, sec = $('#axSec'), timed = /^(calcium|tracking)$/.test(WS.now); if (!sec) return; const ft = h && h.nt > 1 ? pcFileTimes(h) : null, q = h && !h.seq ? seqOffer() : null, k = q ? [dvn.dirname(S.openNode.src.path), q.pre, q.post].join('|') : h?.file.path || h?.file.name, seq = q && q.list.length >= SEQ_ASK && !store.get('seqNo', []).includes(k),
    ask = !!h && h.axis === 't' && !h.swapped && (timed || h.nz >= 100 && !(h.dz > 0) && !store.get('tiffZ', []).includes(k)), int = !!h && timed && h.nt > 1 && (!ft || ft.manual) && !!pcTrackKey();
  sec.hidden = !ask && !int && !seq; if (sec.hidden) return; $('#axBtn').parentElement.hidden = !ask && !seq; $('#axInt').hidden = !int; $('#axNo').hidden = !seq && timed;
  $('#axMsg').textContent = seq ? `This is one of ${q.list.length} numbered files. Do they belong to one movie?` : ask ? `The ${h.nz} pages of this TIFF are read as Z sections. The file does not say what they are.` : 'This file has no recorded frame times.';
  $('#axBtn').textContent = seq ? 'Open them as one movie' : 'Read them as time points'; $('#axNo').textContent = seq ? 'Single images' : 'They are sections';
  $('#axBtn').onclick = seq ? () => seqSet(true, S.openNode, q) : tiffSetAxis; $('#axNo').onclick = () => { const n = seq ? 'seqNo' : 'tiffZ'; store.set(n, [...store.get(n, []), k].slice(-300)); wsAxis(); };
  if (document.activeElement !== $('#axS')) $('#axS').value = ft ? ft.step : '';
}
function wsUI() {
  const box = $('#znWs'); if (!box) return; if (box.dataset.row !== ftShown().join()) ftTabs(box); wsHome(); wsAxis(); wsTool(); if (NATIVE) { gelSync(); fgSync(); hcSync(); } recSync(); if (TIP) tipSync(); if (DEMO) demoCard();
  for (const b of box.querySelectorAll('[data-ws]')) { b.classList.toggle('on', b.dataset.ws === WS.now); b.setAttribute('aria-pressed', String(b.dataset.ws === WS.now)); b.disabled = b.dataset.ws === '3d' && !!S.h && S.h.nz < 2; }
  document.body.classList.toggle('ftOn', WS.now === 'adds'); if (PG) pgUI();
}
(function () {
  const ax = znNew('div', 'sec'); ax.id = 'axSec'; ax.hidden = true; ax.innerHTML = '<div id="axMsg"></div><div class="btns"><button id="axBtn"></button><button id="axNo" title="Do not ask again"></button></div><div class="pcrow" id="axInt"><span>Seconds per frame</span><input id="axS" type="number" min="0" step="any" title="Used for time stamps, the windows before and after a stimulus, and exported tables. Remembered for this file on this computer."></div>';
  const right = $('#right'), head = znNew('div', 'znTop'), box = znNew('div'); box.id = 'znWs'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Task');
  right.prepend(head); head.append(box);
  const sec = znNew('div', 'sec'); sec.id = 'v3Sec'; sec.innerHTML = '<h3>3D view</h3><div class="btns" id="v3Sw"><button id="v3Slices" title="Look at single optical sections or a projection">Slices</button><button id="v3Show" title="Show the whole stack in 3D">3D</button></div><div id="v3Off" class="kbd">Choose 3D to turn the stack, segment it and save pictures or a rotation movie.</div>'; head.after(sec); head.after(ax); const no = znNew('button', '', 'Not a gel? Show as image'); no.id = 'gelNo'; no.type = 'button'; no.onclick = () => wsPick('all'); box.after(no); $('#axS').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }); $('#axS').onchange = e => { const h = S.h; if (!h) return; pcManualIntSet(Math.max(0, +e.target.value || 0)); delete h._times; if (RI.baseAuto) RI.base = riDefaultBase(h); fillInfo(); updateNavUI(); riSourceChanged(); wsUI(); };
  const sw = on => { if (WS.now === '3d') store.set('ws3D', on); WS.no3D = false; on ? v3Open() : v3Close(); };
  $('#v3Slices').onclick = () => sw(false); $('#v3Show').onclick = () => sw(true); $('#b3D').onclick = () => sw(!V3.on); $('#v3X').onclick = () => sw(false);
  new MutationObserver(wsHome).observe($('#main'), { attributes: true, attributeFilter: ['class'] });
})();
