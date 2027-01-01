/* ================= the row below the tabs: pages (2.8.7 for Calcium, 2.8.9 for every tab) ================= */
// Every tab with more than one group of settings shows them as short pages, with the same row of names in every tab.
// The pages follow the sections of the tab, in the order set under Customize. The regions of a recording take three
// pages in Calcium and in tabs of your own (regions, stimulus, results), and two elsewhere (regions, export). Measure stays at
// the bottom of the pages that belong to regions. Only the place of the controls changes, never what they do.
var PG = { now: '', at: {}, list: [], names: {
  tool: ['Settings', 'Settings of this function'], '3d': ['3D', 'Turn the stack, segment it, save pictures or a movie'], regions: ['Regions', 'Correct drift, find or draw cells, and the list of regions'],
  stimulus: ['Stimulus, F₀', 'Stimuli, baseline (F₀), background, reference and trend'], results: ['Results', 'Which regions respond, average trials, data check and export'],
  crop: ['Crop', 'Projection of sections, crop box, save TIFF or movie'], measure: ['Measure', 'Count, circle, text and distances'], display: ['Display', 'Colors and brightness, channels side by side, file details'],
} };
const PG_SEC = { toolSec: 'tool', v3Sec: '3d', riSec: 'regions', pcSec: 'crop', annSec: 'measure' }; // everything else is on Display
const pgOn = () => PG.list.length > 0, pgFull = () => WS.now === 'calcium' || !!WS_DEF[WS.now]?.own, pgSecs = () => [...$('#right').children].filter(s => s.classList.contains('sec') && s.id !== 'axSec' && s.id !== 'demoSec');
function pgList() { // the pages of this tab, in the order of its sections
  if (/^(gel|fig|rec|hash)$/.test(WS.now)) return []; const h = S.h, time = !h || h.nt > 1, out = [];
  for (const s of pgSecs()) { if (s.hidden || s.style.display === 'none') continue; const id = PG_SEC[s.id] || 'display'; for (const k of id === 'regions' ? pgFull() ? time ? ['regions', 'stimulus', 'results'] : ['regions', 'results'] : ['regions', 'results'] : [id]) if (!out.includes(k)) out.push(k); }
  return out;
}
function pgName(id) { return id === 'crop' ? WS.now === 'tracking' ? 'Track' : WS.now === '3d' ? 'Projection' : 'Crop' : id === 'results' && !pgFull() ? 'Export' : PG.names[id][0]; }
function pgOf(el) { // the page a control is on
  if (el.closest('#pgBar')) return PG.list.includes('regions') && $('#pgBar').hidden ? 'regions' : null; const sec = el.closest('#right > .sec'); if (!sec || sec.id === 'axSec' || sec.id === 'demoSec') return null;
  return sec.id === 'riSec' ? el.closest('#riSec > [data-pg]')?.dataset.pg || 'regions' : PG_SEC[sec.id] || 'display';
}
function pgGo(id) {
  if (!PG.list.includes(id)) return; PG.at[WS.now] = id; pgUI(); const r = $('#right'); r.scrollTop = 0; if (id === 'display' && S.h) drawHist(); mcUI();
}
function pgFor(el) { const id = pgOn() && el ? pgOf(el) : null; if (id && id !== PG.now) pgGo(id); }
function pgCards() { // what the two buttons say below their name
  const h = S.h, time = h?.nt > 1, d = $('#goDrift'), f = $('#goFind'); if (!d) return; $('#goRow').hidden = !time; if (!time) return;
  const m = RI.mc, done = !!m && riDrifted(), say = (c, t) => { const s = c.querySelector('small'); if (s.textContent !== t) s.textContent = t; };
  d.classList.toggle('done', done); let far = 0; if (done) for (let i = 0; i < m.dx.length; i++) far = Math.max(far, Math.hypot(m.dx[i], m.dy[i])); say(d, done ? `Done · up to ${far.toFixed(1)} px` : 'When the tissue moves');
  const n = RI.rois.filter(r => !r.bg && r.src && !sdMine(r)).length, mine = sdLike().length; f.classList.toggle('done', n > 0); say(f, n ? `${n} found` : mine ? (mine > 1 ? `Like my ${mine} regions` : 'Like my region') : ({ map: 'From the response', act: 'From the activity', corr: 'From the correlation' })[SD.from] || (SD.look === 'dark' ? 'Dark in the center' : 'Bright cells'));
  for (const c of [d, f]) c.classList.toggle('off', c.querySelector('button').disabled);
  
}
function pgRoom() { // height left for the settings between the tabs and the bar, without the tip card
  const tip = $('#znTip'), top = $('.znTop'); return $('#right').clientHeight - top.offsetHeight + (tip && top.contains(tip) ? tip.offsetHeight : 0) - $('#pgBar').offsetHeight;
}
function pgUI() {
  const nav = $('#pgNav'); if (!nav) return; const list = PG.list = pgList(), on = pgOn(), was = PG.now, h = S.h; PG.now = list.includes(PG.at[WS.now]) ? PG.at[WS.now] : list[0] || '';
  if (on) document.body.dataset.page = PG.now; else delete document.body.dataset.page; document.body.classList.toggle('pgFull', on && pgFull());
  const key = list.map(pgName).join('|'); if (nav.dataset.key !== key) { nav.dataset.key = key; nav.replaceChildren(...list.map(id => { const b = znNew('button', '', pgName(id)); b.type = 'button'; b.dataset.page = id; b.title = PG.names[id][1]; b.setAttribute('role', 'tab'); b.onclick = () => { b.blur(); pgGo(id); }; return b; })); }
  $('#pgRow').hidden = !on; for (const b of nav.children) { b.classList.toggle('on', b.dataset.page === PG.now); b.setAttribute('aria-selected', String(b.dataset.page === PG.now)); }
  for (const s of pgSecs()) s.toggleAttribute('data-off', on && (s.id === 'riSec' ? !/^(regions|stimulus|results)$/.test(PG.now) : (PG_SEC[s.id] || 'display') !== PG.now));
  const bar = $('#pgBar'), away = $('#riSec').style.display === 'none'; bar.hidden = !on || away || WS.now !== 'calcium' && $('#riSec').hasAttribute('data-off'); if (bar.nextElementSibling) $('#right').append(bar); // the order of the sections can be changed
  bar.classList.toggle('low', on && pgRoom() < 190); // very many tabs or a low window: the bar scrolls with the rest
  if (was !== PG.now && PG.now === 'display' && h && S.hist) drawHist();
  $('#pgNoStim').hidden = !(pgFull() && h && h.nt > 1 && !riEvents().length); pgCards();
}
(function () {
  const sec = $('#riSec'); if (!sec || !$('.znTop')) return;
  const line = znNew('div'), nav = znNew('div', 'pgNav'); line.id = 'pgRow'; nav.id = 'pgNav'; nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', 'Pages of this tab'); line.append(nav, $('#znCust')); $('.znTop').append(line);
  const row = znNew('div'); row.id = 'goRow'; for (const [id, b, icon] of [['goDrift', $('#riDrift'), 'M4 8h13l-3.5-3.5M20 16H7l3.5 3.5'], ['goFind', $('#sdDetect'), 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6']]) {
    const c = znNew('div', 'goCard'); c.id = id; c.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`; c.append(b, znNew('small')); c.onclick = e => { if (!b.contains(e.target) && !b.disabled) b.click(); }; row.append(c);
  }
  sec.querySelector('h3').after(row); const det = $('#znDetect'); row.after($('#sdPxRow'), $('#znMove'), det); const drawHead = znNew('h4', '', 'Draw regions'); drawHead.id = 'drawHead'; det.after(drawHead, $('#riShapes'), $('#rgRow')); // finding first, then drawing
  const more = znNew('details'), sum = znNew('summary', '', 'More options'); more.id = 'sdMore'; sum.title = 'What to search in, threshold, spacing and maps'; sum.append(znNew('span', 'sum')); more.append(sum, $('#sdRow4'), $('#sdRow'), $('#sdGapRow'), $('#sdRow3'), $('#znWindowRow'), $('#znLegacy').closest('details')); det.append(more, $('#sdLegend')); tsBuild(); mcBuild();
  more.addEventListener('toggle', () => store.set('sdMore', more.open)); more.open = store.get('sdMore') === true;
  const hint = znNew('div', 'pgHint'), to = znNew('button', '', 'Go to Stimulus'); hint.id = 'pgNoStim'; hint.append(znNew('span', '', 'Responses need a stimulus. Choose or mark one first.'), to); to.onclick = () => pgGo('stimulus'); sec.querySelector('.znActions').before(hint);
  const bar = znNew('div'), act = znNew('div', 'btns'); bar.id = 'pgBar'; act.id = 'pgAct'; act.append($('#riMeasure'), $('#riPlotBtn')); bar.append($('#riStatus'), act, $('.znLayers')); $('#right').append(bar);
  const pages = { stimulus: ['#znStim', '#znCorr'], results: ['#pgNoStim', '#riSec > .znActions', '#znResp', '#znQC', '#znExport'] }; for (const e of sec.children) e.dataset.pg = 'regions'; for (const p in pages) for (const s of pages[p]) $(s).dataset.pg = p;
  if (!store.get('autoFold')) { store.set('autoFold', true); znFold(det, true); znFold($('#znMove'), true); } // the button works without them; open or closed is remembered from then on
  pgUI();
})();
/* ================= end of the pages ================= */
