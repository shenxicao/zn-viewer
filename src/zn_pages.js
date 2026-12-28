/* ================= pages of the Calcium tab (2.8.7) ================= */
// The settings of the Calcium tab in four short pages, in the order of the work. The two functions a recording usually
// starts with, Correct drift and Find cells, are large buttons at the top of the first page. Measure stays at the bottom
// of every page. Only the place of the controls changes: the other tabs show the same controls one below the other.
var PG = { now: 'regions', defs: [['regions', 'Regions', 'Correct drift, find or draw cells, and the list of regions'], ['stimulus', 'Stimulus, F₀', 'Stimuli, baseline (F₀), background, reference and trend'], ['results', 'Results', 'Which regions respond, average trials, data check and export'], ['display', 'Display', 'Colors and brightness, file details, and the look of the program']] };
const pgOn = () => WS.now === 'calcium';
function pgOf(el) { // the page a control is on
  if (el.closest('#pgBar,.znTop,#axSec,#toolSec,#demoSec')) return null; if (!el.closest('#riSec')) return el.closest('#right > .sec') ? 'display' : null;
  return el.closest('#riSec > [data-pg]')?.dataset.pg || 'regions';
}
function pgGo(id) {
  PG.now = id; pgUI(); const r = $('#right'); r.scrollTop = 0; r.dispatchEvent(new Event('scroll')); if (id === 'display' && typeof draw === 'function' && S.h) draw(); mcUI();
}
function pgFor(el) { const id = pgOn() && el ? pgOf(el) : null; if (id && id !== PG.now) pgGo(id); }
function pgCards() { // what the two buttons say below their name
  const h = S.h, time = h?.nt > 1, d = $('#goDrift'), f = $('#goFind'); if (!d) return; $('#goRow').hidden = !time; if (!time) return;
  const m = RI.mc, done = !!m && riDrifted(), say = (c, t) => { const s = c.querySelector('small'); if (s.textContent !== t) s.textContent = t; };
  d.classList.toggle('done', done); let far = 0; if (done) for (let i = 0; i < m.dx.length; i++) far = Math.max(far, Math.hypot(m.dx[i], m.dy[i])); say(d, done ? `Done · up to ${far.toFixed(1)} px` : 'When the tissue moves');
  const n = RI.rois.filter(r => !r.bg && r.src && !sdMine(r)).length, mine = sdLike().length; f.classList.toggle('done', n > 0); say(f, n ? `${n} found` : mine ? (mine > 1 ? `Like my ${mine} regions` : 'Like my region') : ({ map: 'From the response', act: 'From the activity', corr: 'From the correlation' })[SD.from] || (SD.look === 'dark' ? 'Dark in the center' : 'Bright cells'));
  for (const c of [d, f]) c.classList.toggle('off', c.querySelector('button').disabled);
  $('#sdMore .sum').textContent = 'r ' + SD.rUm + ' µm';
}
function pgRoom() { // height left for the settings between the tabs and the bar, without the tip card
  const tip = $('#znTip'), top = $('.znTop'); return $('#right').clientHeight - top.offsetHeight + (tip && top.contains(tip) ? tip.offsetHeight : 0) - $('#pgBar').offsetHeight;
}
function pgUI() {
  const nav = $('#pgNav'); if (!nav) return; const on = pgOn(), h = S.h, time = !h || h.nt > 1; if (!time && PG.now === 'stimulus') PG.now = 'regions';
  if (on) document.body.dataset.page = PG.now; else delete document.body.dataset.page;
  nav.hidden = !on; for (const b of nav.children) { b.hidden = b.dataset.page === 'stimulus' && !time; b.classList.toggle('on', b.dataset.page === PG.now); b.setAttribute('aria-selected', String(b.dataset.page === PG.now)); }
  const bar = $('#pgBar'), sec = $('#riSec'), act = sec.querySelector('.znActions') || $('.znActions'), lay = $('.znLayers'), st = $('#riStatus'), away = sec.style.display === 'none'; bar.hidden = !on || away; if (bar.nextElementSibling) $('#right').append(bar); // the order of the sections can be changed
 
  if (on && lay.parentNode !== bar) { $('#pgAct').append($('#riMeasure'), $('#riPlotBtn')); bar.append(st, $('#pgAct'), lay); }
  else if (!on && lay.parentNode === bar) { act.prepend($('#riMeasure')); act.append($('#riPlotBtn')); act.before(lay); act.after(st); }
  bar.classList.toggle('low', on && pgRoom() < 190); // very many tabs or a low window: the bar scrolls with the rest
  $('#pgNoStim').hidden = !(on && h && h.nt > 1 && !riEvents().length); pgCards();
}
(function () {
  const sec = $('#riSec'); if (!sec || !$('.znTop')) return;
  const nav = znNew('div', 'pgNav'); nav.id = 'pgNav'; nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', 'Pages of the Calcium tab');
  for (const [id, name, tip] of PG.defs) { const b = znNew('button', '', name); b.dataset.page = id; b.title = tip; b.setAttribute('role', 'tab'); b.onclick = () => { b.blur(); pgGo(id); }; nav.append(b); } $('.znTop .znNav').after(nav);
  const row = znNew('div'); row.id = 'goRow'; for (const [id, b, icon] of [['goDrift', $('#riDrift'), 'M4 8h13l-3.5-3.5M20 16H7l3.5 3.5'], ['goFind', $('#sdDetect'), 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6']]) {
    const c = znNew('div', 'goCard'); c.id = id; c.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`; c.append(b, znNew('small')); c.onclick = e => { if (!b.contains(e.target) && !b.disabled) b.click(); }; row.append(c);
  }
  sec.querySelector('h3').after(row); const det = $('#znDetect'); row.after($('#sdPxRow'), det); det.after($('#znMove'), $('#riShapes'), $('#rgRow')); // finding first, then drawing
  const more = znNew('details'), sum = znNew('summary', '', 'More options'); more.id = 'sdMore'; sum.title = 'What to search in, radius, threshold, spacing, search area and maps'; sum.append(znNew('span', 'sum')); more.append(sum, $('#sdRow4'), $('#sdRow'), $('#sdGapRow'), $('#sdRow2'), $('#sdRow3'), $('#znWindowRow'), $('#znLegacy').closest('details')); det.append(more, $('#sdLegend'));
  more.addEventListener('toggle', () => store.set('sdMore', more.open)); more.open = store.get('sdMore') === true;
  const hint = znNew('div', 'pgHint'), to = znNew('button', '', 'Go to Stimulus'); hint.id = 'pgNoStim'; hint.append(znNew('span', '', 'Responses need a stimulus. Choose or mark one first.'), to); to.onclick = () => pgGo('stimulus'); sec.querySelector('.znActions').before(hint);
  const bar = znNew('div'), act = znNew('div', 'btns'); bar.id = 'pgBar'; act.id = 'pgAct'; bar.append(act); $('#right').append(bar);
  const pages = { stimulus: ['#znStim', '#znCorr'], results: ['#pgNoStim', '#riSec > .znActions', '#znResp', '#znQC', '#znExport'] }; for (const e of sec.children) e.dataset.pg = 'regions'; for (const p in pages) for (const s of pages[p]) $(s).dataset.pg = p;
  if (!store.get('pagesSeen')) { store.set('pagesSeen', true); znFold(det, false); } // folded in earlier versions
  pgUI();
})();
/* ================= end of the pages ================= */
