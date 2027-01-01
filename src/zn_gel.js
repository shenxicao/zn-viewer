/* ================= the gel tab: GelFigure inside this window (2.8.1); see gelpage.js ================= */
var GF = { frame: null, ready: false, image: '', path: null, wait: null, job: 0 };
function gelOn() { return NATIVE && !!GF && WS.now === 'gel'; }
function gelFile() {
  const p = S.openNode?.src?.path, h = S.h;
  return h && p && /\.(tiff?|png|jpe?g|bmp)$/i.test(p) && h.nt === 1 && h.nz === 1 ? p : null;
}
function gelSay(m, move) {
  GF.frame?.contentWindow?.postMessage(m, '*', move || []);
}
function gelOpen() { // from Find a function
  wsPick('gel'); if ($('#main').classList.contains('noR')) $('#bRightPanel').click();
}
function gelBands() { // the third view of the gel page; see gelbands.js
  gelOpen(); if (GF.ready) gelSay({ cmd: 'bands' }); else GF.bands = true;
}
function gelWords() { // the band view shows its texts in the language of the program; GelFigure itself speaks English and Chinese
  if (GF.words && GF.lang !== LANG.pack) { GF.lang = LANG.pack; gelSay({ lang: /^zh/.test(LANG.pack?.id || '') ? 'zh' : 'en', words: Object.fromEntries(GF.words.map(s => [s, tr(s)]).filter(x => x[1])) }); }
}
function gelPlace() { // over the image and the settings panel; the row of tabs stays on top
  if (!gelOn() || !GF.frame) return; const m = $('#main').getBoundingClientRect(), c = $('#center').getBoundingClientRect(), noR = $('#main').classList.contains('noR'), w = m.right - c.left, k = Math.min(1, w / 960), f = GF.frame.style;
  f.left = c.left - m.left + 'px'; f.top = 0; f.width = w / k + 'px'; f.height = m.height / k + 'px'; f.transform = k < 1 ? `scale(${k})` : '';
  if (!GF.ready) return; gelWords(); const st = getComputedStyle(document.documentElement), v = n => st.getPropertyValue(n).trim(), look = { '--zFont': getComputedStyle(document.body).fontFamily, '--znR': (noR ? 0 : $('#right').getBoundingClientRect().width / k) + 'px', '--znT': (noR ? 0 : ($('#right .znTop').getBoundingClientRect().bottom - m.top) / k) + 'px' };
  for (const [a, b] of [['Bg', 'bg'], ['Panel', 'panel'], ['Panel2', 'panel2'], ['Line', 'line'], ['Text', 'text'], ['Muted', 'muted'], ['Hover', 'hover'], ['Accent', 'accent'], ['AccentSoft', 'accent-soft'], ['AccentLine', 'accent-line']]) look['--z' + a] = v('--' + b);
  look['--zStage'] = lookTheme() === 'light' ? '#2a2f37' : v('--bg');
  const key = JSON.stringify([look, lookTheme(), noR]); if (key !== GF.look) { GF.look = key; gelSay({ look, dark: lookTheme() !== 'light', noR }); }
}
async function gelSync() {
  // shows or hides the page, and hands over the open picture
  const on = gelOn();
  document.body.classList.toggle('gelOn', on);
  document.body.classList.toggle('gelHas', on && !!GF.image);
  if (!on) return;
  if (!GF.frame) {
    const f = GF.frame = znNew('iframe');
    f.id = 'gelFrame';
    f.title = 'Gel figure';
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-downloads allow-modals allow-popups allow-forms');
    f.allow = 'clipboard-write';
    f.src = 'zn-gel://figure/?lang=en';
    $('#main').append(f);
    new ResizeObserver(gelPlace).observe($('#center'));
    new ResizeObserver(gelPlace).observe($('#right .znTop'));
    new MutationObserver(gelPlace).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style', 'data-theme', 'lang']
    });
    new MutationObserver(gelPlace).observe($('#main'), { attributes: true, attributeFilter: ['class'] });
  }
  gelPlace();
  const p = gelFile();
  if (!GF.ready || !p || p === GF.path) return;
  GF.path = p;
  const job = ++GF.job;
  try {
    const { name, data } = await dvn.gel(p);
    if (job === GF.job) gelSay({ open: { name, data } }, [data]);
  } catch (e) {
    if (job === GF.job) {
      GF.path = null;
      toast(adErr(e));
    }
  }
}
function gelTool(sec, p, btns, go) { // shown in the panel until a gel is open
  const one = gelFile(); go.textContent = 'Open a gel picture…'; go.onclick = () => nativePickFile();
  sec.replaceChildren(znNew('h3', '', 'Gel or blot figure'), p('Straighten, crop, name the lanes, label the marker, and save a picture or a slide. Or measure how strong the bands are.'), btns, p((S.h && !one ? 'The open file is not a single picture, so it is not used here. ' : '') + 'You can also click a picture in the file list. Everything stays on this computer. Choose your own marker before you read sizes.'));
}
if (NATIVE) {
  addEventListener('message', async e => {
    if (!GF.frame || e.source !== GF.frame.contentWindow) return; const m = e.data?.gel; if (!m || typeof m !== 'object') return;
    if (m.ready) { GF.ready = true; GF.look = ''; gelPlace(); if (GF.bands) { GF.bands = false; gelSay({ cmd: 'bands' }); } if (!store.get('gelMoved')) try { const old = await dvn.gelOld(); if (old.length) gelSay({ old }); else store.set('gelMoved', true); } catch (x) { console.warn(x); } gelSync(); }
    if (Array.isArray(m.words)) { GF.words = [...new Set([...(GF.words || []), ...m.words.filter(s => typeof s === 'string')])]; GF.lang = null; gelWords(); }
    if (typeof m.which === 'string') GF.asked?.get(m.which)?.(m.file ? { ...m.file, state: m.state } : null);
    if (m.moved) store.set('gelMoved', true);
    if ('image' in m) { GF.image = String(m.image); document.body.classList.toggle('gelHas', gelOn() && !!GF.image); }
    if (m.restored) toastOk('Your earlier work on this gel is open again.'); if (m.error) { GF.path = null; toast(String(m.error).slice(0, 300)); }
    if (m.down) { $('#lyDlg')?.remove(); document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }
    if (typeof m.key === 'string') document.body.dispatchEvent(new KeyboardEvent('keydown', { key: m.key, ctrlKey: !!m.ctrl, metaKey: !!m.meta, shiftKey: !!m.shift, bubbles: true, cancelable: true }));
  });
  GF.asked = new Map(); GF.from = new Map();
  dvn.onGelSaved(async m => { // a figure is being saved: which picture is it from? Then its record goes beside it, as with every export
    if (!m.done) { GF.from.set(m.id, m.batch ? null : new Promise(yes => { GF.asked.set(m.id, yes); gelSay({ which: m.id }); setTimeout(yes, 5000, null); })); return; } // the ZIP of a batch lists its own pictures
    const f = await GF.from.get(m.id); GF.from.delete(m.id); GF.asked.delete(m.id);
    try {
      const path = f && GF.path && dvn.basename(GF.path) === f.name ? GF.path : null, state = typeof f?.state === 'string' ? f.state.slice(0, 400000) : '';
      await dvn.proof('gel', m.id, { ...pvAbout(['ZN Viewer ' + ZN_VERSION + ' - record of a gel or blot figure', '', pvSaved(), 'Made with: GelFigure 2.0.3 (BiosickQiuence and poplarity, MIT License)', 'Picture: ' + (f ? f.name : 'several, in batch mode; the ZIP lists them'), ...(state ? ['Settings: ' + state] : []), '', 'The original picture was not changed.'].join('\r\n') + '\r\n', { sources: [], previous: [], data: null }), given: f ? [{ file: path || f.name, size: f.size, sha256: f.sha256 }] : [] });
    } catch (e) { toast('Saved, but without a record: ' + pvErr(e), 8000); }
  });
  window.addEventListener('keydown', e => { // the image behind the gel must not react to keys
    if (!gelOn() || e.target.closest?.('input,textarea,select,dialog,#lyDlg,#tree')) return; const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && (k === 'z' || k === 'y')) { e.preventDefault(); e.stopImmediatePropagation(); gelSay({ cmd: k === 'y' || e.shiftKey ? 'redo' : 'undo' }); }
    else if (!(mod && /^[kor/]$/.test(k)) && !/^(F\d+|PageUp|PageDown|Tab|Escape|Enter| )$/.test(e.key)) e.stopImmediatePropagation();
  }, true);
}
