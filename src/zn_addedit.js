/* ================= your own add-ons: write, change, test, share (2.6) ================= */
// Each one is a .js file in the add-on folder of this computer. Any editor can change it; ZN Viewer reads it again
// before every run. Files in the folder are only read for their header until the user runs them, in the same closed worker.
const adErr = e => String(e?.message || e).replace(/^Error invoking remote method '[^']*': (Error: )?/, '');
async function adFolder() { // read the folder again; a file whose id is already in use, or that is not an add-on, is named and left out
  if (!NATIVE) return; const files = await dvn.addonFiles('list'), others = AD.list.filter(a => a.source !== 'folder'), out = [], bad = [];
  for (const f of files) try {
    if (f.error) throw Error(f.error); const meta = znAddonMeta(f.text), same = [...others, ...out].find(a => a.meta.id === meta.id); if (same) throw Error('its id "' + meta.id + '" is already used by "' + same.meta.name + '"' + (same.file ? ' (' + same.file + ')' : '') + '. Give it another id.');
    out.push({ code: f.text, source: 'folder', file: f.name, sha256: f.sha256, added: f.changed, meta });
  } catch (e) { bad.push(f.name + ': ' + e.message); }
  AD.list = [...others, ...out]; AD.bad = bad; adUI(); if (!AD.ready) { AD.ready = true; if (S.h && S.openNode) wsOpen(S.openNode, S.h); }
}
async function adFresh(a) { // the newest version of an add-on from the folder
  if (a.source !== 'folder') return a; await adFolder(); const n = AD.list.find(x => x.file === a.file); if (n) return n; const why = AD.bad.find(b => b.startsWith(a.file + ': ')); throw Error(why ? 'The file was changed and cannot be used. ' + why : 'The file ' + a.file + ' is no longer in the add-on folder.');
}
const adId = (id, taken) => { let n = id.slice(0, 36), k = 2; const base = n; while (taken.has(n)) n = base + '-' + k++; return n; };
function adHeader(code, change) { // change a few header fields and leave everything else as written
  return code.replace(/(\/\*\s*ZN-ADDON\s*)(\{[\s\S]*?\})(\s*\*\/)/, (all, a, j, z) => { let o = j; for (const [k, v] of Object.entries(change)) { const r = new RegExp('("' + k + '"\\s*:\\s*)(?:"(?:[^"\\\\]|\\\\.)*")'); o = r.test(o) ? o.replace(r, (_, p) => p + JSON.stringify(v)) : o; } return a + o + z; });
}
const AD_CURVES = `/* ZN-ADDON
{
  "id": "my-curves",
  "name": "My curve measurement",
  "version": "1.0.0",
  "api": 1,
  "purpose": "Largest value of each curve and when it happens.",
  "author": "",
  "license": "MIT",
  "keywords": [],
  "references": [],
  "tested": "",
  "needs": { "pixels": "none", "traces": true, "channels": 1, "regions": 1 },
  "inputs": [
    { "key": "ch", "label": "Channel", "type": "channel", "default": 0 }
  ]
}
*/
function run(input) {
  const { time, timeUnit, curves } = input.traces, rows = [], series = [];
  for (const c of curves) {
    if (c.background || c.channel !== input.params.ch) continue;
    let best = 0;
    c.dff.forEach((v, i) => { if (v > c.dff[best]) best = i; });
    rows.push([c.region, c.dff[best], time[best]]);
    series.push({ name: c.region, x: time, y: c.dff });
  }
  return {
    notes: ['Largest dF/F0 of each region.'],
    tables: [{ name: 'Largest values', columns: ['region', 'max_dff_pct', 'time_' + timeUnit], rows }],
    plots: [{ title: 'Curves', xLabel: 'Time (' + timeUnit + ')', yLabel: 'dF/F0 (%)', kind: 'line', series }]
  };
}
`;
const AD_PICTURE = `/* ZN-ADDON
{
  "id": "my-threshold",
  "name": "My threshold measurement",
  "version": "1.0.0",
  "api": 1,
  "purpose": "Percentage of the image that is brighter than a value, with a picture of those pixels.",
  "author": "",
  "license": "MIT",
  "keywords": [],
  "references": [],
  "tested": "",
  "needs": { "pixels": "frame", "channels": 1, "regions": 0 },
  "inputs": [
    { "key": "ch", "label": "Channel", "type": "channel", "default": 0 },
    { "key": "limit", "label": "Brighter than", "type": "number", "default": 500, "step": 1 }
  ]
}
*/
function run(input) {
  const P = input.pixels[input.params.ch], { width, height } = input.image, data = new Uint8Array(width * height * 3);
  let n = 0;
  for (let i = 0; i < P.length; i++) if (P[i] > input.params.limit) { n++; data[3 * i] = data[3 * i + 1] = data[3 * i + 2] = 255; }
  return {
    notes: ['Raw pixel values above ' + input.params.limit + ' are white.'],
    tables: [{ name: 'Area', columns: ['pixels_above', 'percent_of_image'], rows: [[n, 100 * n / P.length]] }],
    images: [{ name: 'Pixels above', width, height, data }]
  };
}

// Optional: small cases whose answer you know. Users can run them with one click.
function check() {
  const r = run({ params: { ch: 0, limit: 5 }, image: { width: 2, height: 2 }, pixels: [[1, 6, 7, 5]] });
  return [{ name: 'Two of four pixels', got: r.tables[0].rows[0][1], expected: 50, tolerance: 0 }];
}
`;
const adStarts = () => { const ex = /```js\n([\s\S]*?)\n```/.exec(AD_FORMAT); return [['A number for each region', ex ? ex[1] + '\n' : AD_PICTURE], ['A measurement of the whole image, with a picture', AD_PICTURE], ['Something from the curves over time', AD_CURVES], ...AD.list.map(a => ['Copy of ' + a.meta.name, a.code])]; };
function adEdit(a) { // a: an add-on to change, or nothing for a new one. Add-ons from the list are copied, never changed.
  if ($('#znDialog')) $('#znDialog').close(); const dlg = znNew('dialog', 'aeDlg'); dlg.id = 'znDialog'; const own = a && a.source !== 'list', taken = () => new Set([...AD.list.map(x => x.meta.id), ...(AD.online || AD_CATALOG.addons).map(x => x.id)]);
  const copy = x => adHeader(x, { id: adId('my-' + znAddonMeta(x).id.replace(/^my-/, ''), taken()), name: znAddonMeta(x).name.replace(/^My /, '').slice(0, 50).replace(/^/, 'My '), version: '1.0.0', tested: '', checked: '' });
  let file = own && a.source === 'folder' ? a.file : null, was = file ? a.sha256 : null, base = own ? a : null, saved = '', job = null;
  dlg.innerHTML = '<header><h2></h2><span class="adTag"></span><button id="aeX" title="Close (Esc)">×</button></header><div class="aeTop"><label id="aeFrom">Start from <select></select></label><span class="znHint">Runs only on this computer. Test uses the image that is open.</span></div><div class="aeBody"><div class="aeCode"><pre aria-hidden="true"></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" aria-label="Add-on code"></textarea></div><div class="adOut"></div></div><p class="stErr" hidden></p><footer class="btns"><button id="aeTest" class="primary" title="Runs the code as it is, with the default settings (Ctrl/⌘ Enter)">Test</button><button id="aeOwn" title="Runs check(), if the code has one">Run its own check</button><button id="aeSave" title="Ctrl/⌘ S">Save</button><button id="aeOpen" title="Save, then open it with its settings">Save and use</button><span style="flex:1"></span><button id="aeHelp" title="What an add-on receives and returns">Format</button><button id="aeAi" title="Copies your code and the format, to paste into the AI you use">Copy for my AI</button><button id="aeFolder" title="The folder with your add-ons. Files you put there appear in ZN Viewer.">Show folder</button><button id="aeShare">Share…</button></footer>';
  document.body.append(dlg); const q = s => dlg.querySelector(s), t = q('textarea'), out = q('.adOut'), err = m => { q('.stErr').hidden = !m; q('.stErr').textContent = m || ''; }, say = m => out.replaceChildren(znNew('p', 'znHint', m)), dirty = () => t.value !== saved;
  const lines = () => { const n = t.value.split('\n').length, p = q('.aeCode pre'); if (p.dataset.n !== String(n)) { p.dataset.n = n; p.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); } p.scrollTop = t.scrollTop; }, head = () => { q('h2').textContent = own ? 'Change ' + a.meta.name : a ? 'Your version of ' + a.meta.name : 'New add-on'; q('.adTag').textContent = (file || 'not saved yet') + (file && dirty() ? ' · changed' : ''); };
  const set = c => { t.value = c; lines(); head(); }, meta = () => { err(''); try { return znAddonMeta(t.value); } catch (e) { err(e.message); return null; } };
  const starts = adStarts(), sel = q('#aeFrom select'); sel.append(...starts.map(([n], i) => new Option(n, i))); q('#aeFrom').hidden = !!a; let from = 0;
  sel.onchange = () => { if (dirty() && !confirm('Replace the code you have written?')) { sel.value = from; return; } from = sel.value; set(copy(starts[sel.value][1])); saved = file ? saved : t.value; head(); };
  set(own ? a.code : copy(a ? a.code : starts[0][1])); saved = t.value; head(); say('Change the code on the left, then click Test.');
  t.oninput = () => { lines(); head(); }; t.onscroll = lines;
  t.onkeydown = e => { if (e.key === 'Tab' && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); document.execCommand('insertText', false, '  '); } };
  const run = async own => {
    if (job) { job.stop(); return; } const m = meta(); if (!m) return; const b = q(own ? '#aeOwn' : '#aeTest'), was = b.textContent, x = { code: t.value, source: 'draft', sha256: await adHash(t.value), added: new Date().toISOString().slice(0, 10), meta: m };
    try {
      if (own) { if (!m.selfCheck) throw Error('This code has no check() function. See Format.'); b.textContent = 'Stop'; const c = await (job = adRun(x, { selfCheck: true }, znAddonCases)), n = c.filter(k => k.ok).length; out.replaceChildren(znNew('h4', n === c.length ? '' : 'stErr', n + ' of ' + c.length + ' correct'), adTable({ columns: ['result', 'test', 'got', 'expected', 'tolerance'], rows: c.map(k => [k.ok ? 'ok' : 'WRONG', k.name, k.got, k.expected, k.tolerance]) }, 100)); return; }
      const no = adProblem(m); if (no) throw Error(no); const ps = Object.fromEntries(m.inputs.map(i => [i.key, i.type === 'channel' ? Math.min(i.default, S.h.nw - 1) : i.default])); say('Working…'); await adOwn(x); const input = await adInput(m, ps); b.textContent = 'Stop'; const r = await (job = adRun(x, input)); if (dlg.isConnected) adShow(out, x, r, adRecord(x, input, r));
    } catch (e) { if (dlg.isConnected) { say('No result.'); err(e.message); const l = /\(line (\d+)\)/.exec(e.message); if (l) { const at = t.value.split('\n').slice(0, l[1] - 1).join('\n').length + (l[1] > 1 ? 1 : 0); t.focus(); t.setSelectionRange(at, at + (t.value.split('\n')[l[1] - 1] || '').length); t.scrollTop = Math.max(0, (l[1] - 6) * parseFloat(getComputedStyle(t).lineHeight)); } } } finally { job = null; b.textContent = was; }
  };
  const save = async () => {
    const m = meta(); if (!m) return null; const code = t.value.trimEnd() + '\n', clash = AD.list.find(x => x.meta.id === m.id && x !== base && !(file && x.file === file)); if (clash) { err('The id "' + m.id + '" is already used by "' + clash.meta.name + '". Give yours another id.'); return null; }
    try {
      const r = await dvn.addonFiles('save', file || m.id + '.js', code, was); file = r.name; was = r.sha256; saved = t.value = code; lines(); if (base && base.source !== 'folder') { AD.list = AD.list.filter(x => x !== base); adStore(); } await adFolder(); base = AD.list.find(x => x.file === file) || null; head(); toastOk('Saved ' + file); return base;
    } catch (e) { err('Could not save: ' + adErr(e)); return null; }
  };
  q('#aeTest').onclick = () => run(false); q('#aeOwn').onclick = () => run(true); q('#aeSave').onclick = save; q('#aeOpen').onclick = async () => { const x = await save(); if (x) { dlg.close(); adOpen(x); } };
  q('#aeHelp').onclick = () => { const p = znNew('pre', 'aeFormat', AD_FORMAT); out.replaceChildren(p); }; q('#aeFolder').onclick = () => dvn.addonFiles('show').catch(e => err(adErr(e)));
  q('#aeAi').onclick = () => adCopy(adFixText(t.value, q('.stErr').hidden ? '' : langEn(q('.stErr'))), 'Copied. Paste it into your AI and say what you want.');
  q('#aeShare').onclick = () => {
    const m = meta(); if (!m) return; const box = znNew('div', 'aeShare'), b1 = znNew('button', '', 'Save a copy to send…'), b2 = znNew('button', '', 'Offer it to everyone…'), bar = znNew('div', 'btns'), res = znNew('div', 'shChecks');
    b1.title = 'A .js file for a colleague, who opens it with Add from a file'; b2.id = 'aeOffer'; b2.title = 'Checks the add-on, copies the code and opens a form on GitHub in your browser. Nothing is sent until you submit it there.';
    b1.onclick = async () => { const p = await dvn.saveDialog({ title: 'Save add-on', defaultPath: dvn.join(S.openNode?.src?.path ? dvn.dirname(S.openNode.src.path) : nativeStartDir() || '', m.id + '.js'), filters: [{ name: 'ZN Viewer add-on', extensions: ['js'] }] }); if (!p) return; try { await dvn.addonFiles('export', p, t.value.trimEnd() + '\n'); toastOk('Saved ' + dvn.basename(p)); } catch (e) { err(adErr(e)); } };
    b2.onclick = async () => {
      const code = t.value.trimEnd() + '\n', now = meta(); if (!now) return; b2.disabled = true; res.replaceChildren(znNew('p', 'znHint', 'Checking…')); const c = await shareCheck(code), no = c.some(x => x.must && !x.ok); b2.disabled = false; const ul = znNew('ul'); ul.append(...c.map(x => { const l = znNew('li', x.ok ? 'ok' : x.must ? 'no' : 'warn', x.text); return l; })); res.replaceChildren(ul);
      if (no) { res.append(znNew('p', 'stErr', 'Change what is marked, then click again.')); return; }
      const go = znNew('button', 'primary', 'Copy the code and open the form'); go.type = 'button'; go.id = 'aeForm'; go.onclick = async () => { await adCopy(code, 'Code copied. Paste it into the form on GitHub.'); dvn.web(AD_WEB + '/issues/new?template=addon.yml&title=' + encodeURIComponent('Add-on: ' + now.name.replace(/[^\w ()-]/g, ' ').trim() + ' ' + now.version).replace(/[!'*~]/g, '')).catch(e => err(adErr(e))); };
      res.append(znNew('p', 'znHint', 'Ready. On GitHub it is checked again within minutes, then a person looks at it. After that everybody finds it here under Add-ons, without a new version of ZN Viewer.'), go);
    };
    bar.append(b1, b2); box.append(znNew('h4', '', 'Share "' + m.name + '"'), bar, znNew('p', '', 'Offer it to everyone needs a GitHub account and is public: the code, with any names or notes in it. Your images are never part of it. Or put the file in a GitHub repository of your own: others add it with Add from a link.'), res); out.replaceChildren(box);
  };
  dlg.addEventListener('keydown', e => { e.stopPropagation(); if (!(e.ctrlKey || e.metaKey)) return; if (e.key.toLowerCase() === 's') { e.preventDefault(); save(); } else if (e.key === 'Enter') { e.preventDefault(); run(false); } });
  const leave = () => !dirty() || confirm('Close without saving your changes?'); q('#aeX').onclick = () => { if (leave()) dlg.close(); }; dlg.oncancel = e => { if (!leave()) e.preventDefault(); }; dlg.onclose = () => { job?.stop(); dlg.remove(); }; dlg.showModal(); t.focus(); t.setSelectionRange(0, 0); t.scrollTop = 0;
}
adFolder().catch(e => console.warn('ZN: add-on folder', e));
