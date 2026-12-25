/* ================= short tips for new users (2.8.3) ================= */
// A small card at the top of the settings panel and an outline around the control it talks about. It lies in the panel
// like any other element: it covers nothing, takes no clicks or keys from the image, and changes no setting. Each set is
// shown once, when a file is open in that workspace. An error here only ends the tips.
var TIP = { on: null, i: 0, step: [], timer: 0, broken: false };
function tipSets() { // workspace: [control, title, text]; a control that is not on the screen is left out
  return {
    calcium: [
      ...(RI.rois.length ? [] : [['#riShapes', 'Draw a region', 'Choose a shape, then drag around a cell in the image. Import regions… takes regions from ImageJ or masks.']]),
      ['#znPipe', 'Check the steps', 'Stimulus, background, trend and F₀ are set here. Click one to change it. No stimulus? Skip that one.'],
      ['#riMeasure', 'Measure', 'Draws the curve of every region under the image.'],
      ['#znExport', 'Save your results', 'Tables are saved together with the settings, so that you can repeat the analysis.'],
      ['#bFind', 'Looking for something else?', 'Say what you want to do. Every function is listed here, with its source code.']],
    '3d': [
      ['#v3Sw', 'Turn the stack', 'Drag the image to turn it, scroll to zoom. Slices goes back to single sections.'],
      ['#g3AFrow', 'Hide autofluorescence', 'For material that glows in two channels. Nothing in your file is changed.'],
      ['#v3Seg', 'Measure objects', 'Finds bright objects above a threshold and gives their number and volume.'],
      ['#v3Save', 'Save a picture or a movie', 'Saves the view as you see it. For looking only: measure in the sections.']],
    tracking: [
      ['#cropPut', 'Put a box on the cell', 'Click here, then click the cell in the image.'],
      ['#trkGo', 'Follow it', 'The box moves and turns with the cell. Play the movie afterwards and check that it stayed on the same cell.'],
      ['#annTools', 'Count and measure', 'Count: click each cell. Measure: drag a line to get a distance.']],
    tool: [
      ['#toolGo', 'Run this add-on', 'Choose the settings, run it, and save the table and the picture.'],
      ['#toolSec [data-src]', 'See how it works', 'The method, how it was checked, and the code that runs.']]
  };
}
const tipSee = e => !!e && e.getClientRects().length > 0 && !e.closest('.fold>:not(h4)');
function tipKey() { const d = WS_DEF[WS.now]; return d?.tool?.meta ? 'tool' : WS.now; }
function tipEnd() { document.querySelectorAll('.znTipAt').forEach(e => e.classList.remove('znTipAt')); if ($('#znTip')) { $('#znTip').remove(); $('#right').dispatchEvent(new Event('scroll')); } TIP.on = null; }
function tipSeen(k) { store.set('tipsSeen', [...new Set([...(store.get('tipsSeen', []) || []), k])]); }
function tipDraw(scroll) {
  let s; while ((s = TIP.step[TIP.i]) && !tipSee($(s[0]))) TIP.step.splice(TIP.i, 1);
  if (!s) { tipSeen(TIP.on); tipEnd(); return; }
  document.querySelectorAll('.znTipAt').forEach(e => e.classList.remove('znTipAt')); const at = $(s[0]); at.classList.add('znTipAt');
  let c = $('#znTip'); if (!c) { c = znNew('div'); c.id = 'znTip'; c.setAttribute('role', 'note'); c.setAttribute('aria-live', 'polite'); $('#right .znTop').append(c); }
  const last = TIP.i >= TIP.step.length - 1, btn = (id, text, f, cls) => { const b = znNew('button', cls || '', text); b.id = id; b.type = 'button'; b.onclick = tipSafe(f); return b; }, row = znNew('div', 'tipRow'), key = TIP.on;
  const off = btn('tipOff', 'No more tips', () => { store.set('tipsOff', true); tipEnd(); }, 'tipLink'); off.title = 'You can bring them back under Help';
  row.append(off); if (TIP.i) row.append(btn('tipBack', 'Back', () => { TIP.i--; tipDraw(true); })); if (!last) row.append(btn('tipSkip', 'Skip', () => { tipSeen(key); tipEnd(); })); row.append(btn('tipNext', last ? 'Done' : 'Next', () => { TIP.i++; tipDraw(true); }, 'primary'));
  const head = znNew('b', '', s[1]); head.append(znNew('span', '', (TIP.i + 1) + ' of ' + TIP.step.length)); const text = znNew('p', '', s[2]); if (NATIVE && !TIP.i && DEMO.list.length && !demoHere()) { const b = znNew('button', 'tipLink', 'Try it on a sample image'); b.id = 'tipSample'; b.type = 'button'; b.onclick = tipSafe(() => { const x = DEMO.list.find(x => x.ws === key || key === 'tool' && x.addon === WS_DEF[WS.now].tool.meta.id); x ? demoOpen(x) : demoList(); }); text.append(' ', b); }
  c.replaceChildren(head, text, row);
  $('#right').dispatchEvent(new Event('scroll'));
  if (scroll && at.closest('#right')) at.scrollIntoView({ block: 'center' });
}
function tipSafe(f) { return () => { if (TIP.broken) return; try { f(); } catch (e) { TIP.broken = true; console.warn('Tips stopped:', e); try { tipEnd(); } catch (_) { } } }; }
function tipSync() { // after a file was opened or the workspace changed; waits until the panel is ready
  clearTimeout(TIP.timer); TIP.timer = setTimeout(tipSafe(() => {
    const k = tipKey(), set = tipSets()[k], panel = !$('#main').classList.contains('noR'); if (TIP.on && TIP.on !== k) tipEnd();
    if (!S.h || !panel || !set || store.get('tipsOff', false) || (store.get('tipsSeen', []) || []).includes(k)) { tipEnd(); return; }
    if (!TIP.on) { const step = set.filter(x => tipSee($(x[0]))); if (!step.length) return; TIP.on = k; TIP.i = 0; TIP.step = step; }
    tipDraw(false);
  }), 350);
}
function tipAgain() { store.set('tipsOff', false); store.set('tipsSeen', []); TIP.broken = false; tipEnd(); tipSync(); }
(function () {
  const p = $('#helpFind'); if (!p) return; const b = znNew('button', '', 'Show the tips again'); b.id = 'tipHelp'; b.type = 'button'; b.title = 'Short tips in the settings panel, for each workspace';
  b.onclick = () => { $('#helpClose').click(); tipAgain(); if (!S.h) toast('The tips appear when an image is open.'); else if (!tipSets()[tipKey()]) toast('Choose Calcium, 3D or Tracking to see its tips.'); }; p.after(b);
})();
