/* ================= computed sample images, one for each kind of task (2.8.3) ================= */
// So that every function can be tried without data of one's own. The images are made by the scripts in examples/, their
// answers are known, and "synthetic" is part of every file name, so it is also in every table and record made from them.
// The app copies a sample into its own folder before it opens it; the user's folders are not touched.
// Beside them there are published images (x.pub). They are not part of the app: when the user presses Download, published.js
// reads them from the archive of their authors. Only x.agrees means that the source gives a number and that it was met.
var DEMO = { list: [], dir: '', pub: '', now: null, busy: false, tab: 'syn', at: null };
const demoIs = p => !!DEMO.dir && [DEMO.dir, DEMO.pub].some(d => dvn.dirname(p) === dvn.join(d));
const demoPath = x => x.pub ? dvn.join(DEMO.pub, x.file) : dvn.join(DEMO.dir, 'synthetic_' + x.file);
function demoHere() { // the sample that is open, or null
  const p = S.h && S.openNode?.src?.path; if (!NATIVE || !p || !DEMO.dir) return null;
  return DEMO.now && demoPath(DEMO.now) === p ? DEMO.now : DEMO.list.find(x => demoPath(x) === p) || null;
}
const demoFor = id => DEMO.list.find(x => x.addon === id);
async function demoOpen(x, fresh) {
  if (x.rec) { if (!recOn()) { wsPick('rec'); } await recSample(x.rec); return true; }
  if (DEMO.busy) return false; DEMO.busy = true;
  try {
    if (fresh) { if (S.openNode?.src?.path === demoPath(x) && PC.crop) pcClearCrop(); await dvn.release(); } // what is still being written must be on the disk first
    const p = await dvn.sample(x.file, !!fresh); DEMO.now = x;
    const own = S.openNode?.src?.path, last = store.get('lastDir', undefined); if (own && !demoIs(own)) DEMO.back = own;
    if (S.openNode?.src?.path === p && !fresh) demoCard();
    else {
      const home = x.pub ? DEMO.pub : DEMO.dir; if (S.root?.src?.path === home && !(S.root.children || []).some(k => k.name === dvn.basename(p))) await nativeSetRoot(home); // copied just now
      const was = S.h; await nativeOpenPath(p); if (last !== undefined) store.set('lastDir', last); // the user's own folder stays the one to reopen
      for (let i = 0; i < 200 && (S.h === was || S.openNode?.src?.path !== p || !imgData); i++) await new Promise(r => setTimeout(r, 50));
      if (S.openNode?.src?.path !== p) return false;
    }
    if (x.ws && x.ws !== WS.now && wsShown(x.ws)) { wsApply(x.ws); if (x.ws === '3d') wsShow3D(); }
    else if (!x.ws && !demoFits(x)) wsApply(ftShown().includes(demoTab(x)) ? demoTab(x) : 'all'); // not in the tab of another function
    if (x.crop && !PC.crop) { PC.crop = pcSnap({ cx: x.crop[0], cy: x.crop[1], w: x.crop[2], h: x.crop[3], ang: 0 }); pcUI(); draw(); }
    if (x.ws === 'gel') toast('Synthetic sample. ' + x.try + ' Known answer: ' + x.answer, 12000); // the gel page fills the panel where the card would be
    return true;
  } catch (e) { toast(adErr(e), 8000); return false; } finally { DEMO.busy = false; }
}
async function demoAddon(x) { // the add-on of a sample; asked for with a click, so it may be fetched
  let a = AD.list.find(a => a.meta.id === x.addon); if (!a) { a = await adInstall(x.addon); }
  if (x.settings) { AD.last[x.addon] = { ...x.settings }; delete AD.chOf?.[x.addon]; AD.ofSample = { ...AD.ofSample, [x.addon]: true }; } adOpen(a);
}
const demoTab = x => x.ws || 'a_' + x.addon; // the tab a sample is about
const demoFits = x => WS.now === demoTab(x) || WS.now === 'all' && (!x.ws || !ftShown().includes(x.ws)); // only there; in Image also until its add-on is opened
function demoCard() { // in the settings panel while a sample is open
  let c = $('#demoSec'); const x = demoHere(); if (!x || !demoFits(x)) { c?.remove(); return; }
  if (!c) { c = znNew('div', 'sec'); c.id = 'demoSec'; $('#right .znTop').after(c); }
  const small = DEMO.small === x.name, fold = znNew('button', 'demoFold'); fold.type = 'button'; fold.id = 'demoFold'; fold.innerHTML = small ? '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 3.5L5 7l3.5-3.5"/></svg>' : '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7"/></svg>'; fold.title = small ? 'Show what this sample is for' : 'Hide this note'; fold.setAttribute('aria-label', fold.title); fold.setAttribute('aria-expanded', String(!small)); fold.onclick = () => { DEMO.small = small ? null : x.name; demoCard(); };
  const row = znNew('div', 'btns'), err = znNew('p', 'stErr'); err.hidden = true;
  const here = x.addon && WS.now === 'a_' + x.addon; // its settings are below already
  if (x.addon && (!here || x.settings)) { const b = znNew('button', here ? '' : 'primary', here ? 'Fill in settings' : AD.list.some(a => a.meta.id === x.addon) ? 'Open the add-on' : 'Get the add-on'); b.id = 'demoGo'; b.onclick = async () => { b.disabled = true; err.hidden = true; try { await demoAddon(x); } catch (e) { err.textContent = adErr(e); err.hidden = false; } b.disabled = false; }; row.append(b); }
  const more = znNew('button', '', 'Other samples…'); more.id = 'demoMore'; more.onclick = () => demoList(); row.append(more);
  const again = znNew('button', '', 'Start over'); again.id = 'demoAgain'; again.title = 'Bring this sample back as it was, without the regions and marks you made on it'; again.onclick = () => { if (confirm('Bring this sample back as it was? Regions, marks and boxes you made on it are lost. Your own files are not touched.')) demoOpen(x, true); }; row.append(again);
  if (DEMO.back) { const b = znNew('button', '', 'Back to my file'); b.id = 'smpBack'; b.title = DEMO.back; b.onclick = () => nativeOpenPath(DEMO.back); row.append(b); }
  const h = znNew('h3', '', x.name); h.append(znNew('span', 'adBadge no', x.pub ? 'Published data' : 'Synthetic sample'), fold); c.classList.toggle('small', small); if (small) { c.replaceChildren(h); return; }
  c.replaceChildren(h, znNew('p', 'toolText', x.what), demoSay('Try:', x.try), demoSay(demoWord(x), x.answer), ...(x.pub ? demoSource(x) : []), row, err);
}
const demoWord = x => !x.pub ? 'Known answer:' : x.agrees ? 'Agrees with the source:' : 'What to see (no number to compare with):';
function demoSay(t, ...s) { const p = znNew('p', 'toolText'); p.append(znNew('b', '', t + ' '), ...s); return p; }
function demoSource(x) { // whom the image is from; the licences ask for the credit and for what was changed
  const link = (t, u) => { const b = znNew('button', 'tipLink', t); b.type = 'button'; b.title = u; b.onclick = () => dvn.web(u).catch(e => toast(adErr(e), 8000)); return b; };
  return [demoSay('Data:', x.credit + '. ', link('Data page', x.data), ...(x.paper ? [' · ', link(x.paper[0], x.paper[1])] : [])), demoSay('Licence:', x.licence + '. ' + x.changed)];
}
const demoMB = n => n < 1e6 ? '< 1 MB' : Math.round(n / 1e6) + ' MB';
function demoList(tab) { // all samples: computed ones and published ones
  if ($('#znDialog')) $('#znDialog').close(); if (tab) DEMO.tab = tab; const d = znNew('dialog', 'demoDlg'); d.id = 'znDialog';
  d.innerHTML = '<header><h2>Try it with a sample image</h2><button id="demoX" title="Close (Esc)">×</button></header><div class="demoTabs"><button type="button" data-tab="syn">Synthetic samples</button><button type="button" data-tab="pub">Published data</button></div><p class="meta"></p><div class="demoAll"></div>';
  const all = d.querySelector('.demoAll'), say = d.querySelector('.meta'), list = () => {
    d.querySelectorAll('[data-tab]').forEach(b => { b.classList.toggle('on', b.dataset.tab === DEMO.tab); b.setAttribute('aria-pressed', String(b.dataset.tab === DEMO.tab)); }); const pub = DEMO.tab === 'pub'; all.classList.remove('one'); say.hidden = false;
    say.textContent = pub ? 'Real images from published studies, with credit to their authors. They are not part of ZN Viewer: each one is read from its public archive when you press Download, and then stays on this computer.' : 'These images are computed, not recorded, and their answers are known. Use them to learn a function, or to check that it works correctly. Your own files are not touched.';
    all.replaceChildren(...DEMO.list.filter(x => !!x.pub === pub).map(x => { const b = znNew('button', 'demoOne'); b.type = 'button'; b.dataset.name = x.name; b.append(znNew('b', '', x.name), znNew('small', '', x.pub ? x.have ? 'on this computer' : demoMB(x.from.bytes) : x.addon ? 'add-on' : 'built in'), znNew('span', '', x.what)); b.onclick = () => { if (x.pub && !x.have) one(x); else { d.close(); demoOpen(x); } }; return b; }));
    if (!all.children.length) all.append(znNew('p', 'toolText', 'The sample images could not be read.'));
  }, one = x => { // before anything is downloaded: whose image it is, how much is read, and from where
    say.hidden = true; all.classList.add('one'); const go = znNew('button', 'primary', 'Download ' + demoMB(x.from.bytes)), back = znNew('button', '', 'Back'), bar = znNew('progress'), note = znNew('p', 'stErr'), row = znNew('div', 'btns'); go.id = 'demoGet'; back.id = 'demoBack'; go.type = back.type = 'button'; bar.max = 1; bar.value = 0; bar.hidden = note.hidden = true; row.append(go, back);
    all.replaceChildren(znNew('h3', '', x.name), znNew('p', 'toolText', x.what), demoSay(demoWord(x), x.answer), ...demoSource(x), demoSay('Download:', `${demoMB(x.from.bytes)} from ${new URL(x.from.url).host}. Nothing about you or your files is sent.`), bar, note, row);
    let on = false; back.onclick = () => { if (on) dvn.published(null); else list(); };
    go.onclick = async () => {
      on = go.disabled = true; back.textContent = 'Stop'; note.hidden = true; bar.hidden = false; bar.value = 0; DEMO.at = q => { if (q.file === x.file) { bar.value = q.got / q.all; } };
      try { await dvn.published(x.file); x.have = true; DEMO.at = null; if (d.open) { d.close(); demoOpen(x); } return; }
      catch (e) { const t = netWords(e); note.textContent = /^Stopped/.test(t) ? 'Stopped. Nothing was kept.' : 'It could not be downloaded: ' + t; note.hidden = false; }
      DEMO.at = null; on = go.disabled = false; back.textContent = 'Back'; bar.hidden = true;
    };
  };
  d.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { if (DEMO.at) return; DEMO.tab = b.dataset.tab; list(); }); list();
  d.querySelector('#demoX').onclick = () => d.close(); d.onclose = () => { if (DEMO.at) { DEMO.at = null; dvn.published(null); } d.remove(); }; d.addEventListener('keydown', e => e.stopPropagation()); document.body.append(d); d.showModal();
}
function demoButton(id, text, x) { const b = znNew('button', '', text); b.type = 'button'; b.id = id; b.title = 'Computed images with known answers, and published images. Your own files are not touched.'; b.onclick = () => x ? demoOpen(x).then(ok => { if (ok) demoAddon(x).catch(e => toast(adErr(e), 8000)); }) : demoList(); return b; }
(function () {
  if (!NATIVE) return;
  const w = demoButton('demoStart', 'Try a sample image'); w.className = 'big primary'; $('#welcome .btns').append(w); $('#tipHelp')?.after(demoButton('demoHelp', 'Try a sample image…'));
  dvn.onPublished(q => DEMO.at?.(q));
  dvn.samples().then(r => { DEMO.list = [...r.list, ...Object.entries(REC_SAMPLES).map(([rec, s]) => ({ rec, ws: 'rec', addon: s.an, name: s.name, what: s.what, file: 'recording_' + rec }))]; DEMO.dir = r.dir; DEMO.pub = r.pub; if (S.h) demoCard(); }).catch(e => console.warn('Samples:', e));
})();
