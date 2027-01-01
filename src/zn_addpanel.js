/* ================= add-ons in the settings panel (2.8.9) ================= */
// An add-on works like a built-in function: its settings are in its tab of the settings panel, its results in a dock
// under the image, and the image stays free for scrolling, drawing regions and measuring. Every add-on gets this without
// changes, because it only declares its inputs. One session (settings, a running calculation, results) is kept for each
// add-on until another image is opened.
const AP = { all: new Map(), h: null, now: null, H: clamp(+store.get('adDock', 300) || 300, 140, 900) };
const AP_VIEW = '\n', AP_WAIT = 250, AP_QUICK = 2000; // quick calculations are done again by themselves (ms)
const AP_ROWS = 6; // settings shown at first; more than two others are folded away

function adOpen(a, go1) { // shows the add-on with the settings used last; go1: runs at once
  if ($('#znDialog')) $('#znDialog').close();
  const m = a.meta, tab = 'a_' + m.id; if (m.needs.recording) { recUse(m.id); return; }
  adImageCheck(); const old = AP.all.get(m.id); if (old && !(adBusy(old) && old.a.sha256 === a.sha256)) old.end();
  if ($('#main').classList.contains('noR')) $('#bRightPanel').click();
  if (!WS_DEF[tab]) wsTabs(); if (WS.now === tab) wsTool(); else if (demoHere()) wsApply(tab); else wsPick(tab);
  const s = AP.all.get(m.id); $('#right').scrollTop = 0; if (s && !adBusy(s) && !adProblem(m) && !m.files && (go1 || !m.inputs.length)) s.go.click();
}
const adBusy = s => !!(s.job || s.go.dataset.wait);
// "Spot diameter (pixels)" and "Last image (0 = all)": the unit and what 0 means stand apart from the name, the same way in
// every add-on. Records and tables keep the whole label. Anything else in brackets stays part of the name.
const AD_PART = new Map(), AD_UNITS = /^(pixels?|px|ms|s|min|h|Hz|kHz|%|nm|[uµ]m|frames?|images?|gray levels|degrees|[x×] [\w ]{1,16}|unit of the trace)$/;
function adLabelParts(label, o = {}) {
  const m = /^(.*\S)\s*\(([^()]+)\)$/.exec(label), r = { name: label, unit: '', zero: '' }; if (!m) return r;
  for (const part of m[2].split(/\s*[;,]\s*/)) {
    const other = /^(\S+) if no (times|scale)$/.exec(part);
    if (/^0 = \S/.test(part)) r.zero = part; else if (other) { if (o[other[2]] === false) r.unit = other[1]; } else if (AD_UNITS.test(part) && !r.unit) r.unit = part; else return { name: label, unit: '', zero: '' };
  }
  if (r.unit === 'unit of the trace' && o.unit) r.unit = o.unit; r.unit = r.unit.replace(/^pixels?$/, 'px').replace(/^um$/, 'µm').replace(/^x /, '× '); r.name = m[1]; AD_PART.set(r.name, label); return r;
}
function adName1(i, o) { // the name of a setting in the panel; the second node is what 0 means, or null
  const l = adLabelParts(i.label, o), n = znNew('span', '', l.name); if (l.unit) n.append(l.unit[0] === '×' ? ' ' : '\u00a0', znNew('small', 'adUnit', l.unit)); return [n, l.zero ? znNew('small', 'znHint adZero', l.zero) : null];
}
const adHere = () => ({ times: !RI.res || !!RI.res.times, scale: !S.h || S.h.dx > 0 });
function adImageCheck() { // settings can stay, but calculations and results belong to one image
  if (AP.h === S.h) return; AP.h = S.h; for (const s of [...AP.all.values()]) { if (s.job) toast('Stopped, because another image was opened: ' + s.a.meta.name); s.end(); }
}
function adPanelTab(sec, a) { // called whenever the settings panel is brought up to date
  if (!AP.ready) return; adImageCheck(); const id = a.meta.id; let s = AP.all.get(id);
  if (s && !adBusy(s) && (s.a.sha256 !== a.sha256 || s.a.source !== a.source)) { s.end(); s = null; }
  if (!s) { s = adSession(a); AP.all.set(id, s); setTimeout(() => { if ($('#demoSec')) demoCard(); }); } if (s.root.parentNode !== sec) sec.replaceChildren(s.root); AP.now = s; adDock();
}
function adPanelOff() { AP.now = null; adDock(); } // another tab is in front; a calculation goes on
function adTouch() { if (adTouch.due) return; adTouch.due = setTimeout(() => { adTouch.due = 0; adPanelSync(); }, 200); } // after each drawing of the image
function adPanelSync() {
  adImageCheck(); const s = AP.now; if (!s?.live) return;
  if (!adBusy(s) && !s.has && s.key !== adPanelKey() && !s.root.contains(document.activeElement)) { const sec = s.root.parentNode; s.end(); if (sec) adPanelTab(sec, s.a); return; } // the channels are known now
  s.sync();
}
const adPanelKey = () => JSON.stringify([!!imgData, adChans()]);

/* ---------- the dock under the image ---------- */
function adDock() {
  const d = $('#adDock'), s = AP.now, on = !!s?.has && !s.shut; if (!d) return; const was = !d.hidden; d.hidden = !on; d.classList.toggle('busy', !!s && adBusy(s)); if (s) s.back.hidden = !s.has || !s.shut;
  if (on) { const b = d.querySelector('.adHold'); if (s.out.parentNode !== b) { b.replaceChildren(s.out); b.scrollTop = 0; } d.querySelector('b').textContent = s.a.meta.name; adDockOld(); adDockSize(); $('#adBefore').hidden = !s.layer; }
  if (was !== on) requestAnimationFrame(() => draw());
}
const adWanted = s => s.state().split(AP_VIEW)[0]; // settings, regions and lines; not the section or time point shown
function adAgain(s) { // a quick calculation follows a change of its settings, regions or lines
  clearTimeout(s.wait); s.wait = 0; const held = AT.held === s, slid = !held && s.slid && !s.whole && !s.a.meta.preview; if (!s.live || s.shut || AP.now !== s || S.playing || (held ? !adLive(s) : !slid && !(s.quick && s.has))) return; const want = adWanted(s); if (want === s.tried) { s.slid = false; return; }
  if (adBusy(s)) { if (!held && (s.auto || s.mine)) s.job?.stop(); return; } // while a slider is held, every calculation is finished and shown, and the newest value comes next
  s.wait = setTimeout(() => { s.wait = 0; if (!s.live || adBusy(s) || AP.now !== s || adProblem(s.a.meta)) return; s.auto = held || s.quick || !slid; s.mine = slid; s.slid = false; s.root.querySelector('form').requestSubmit(); }, held || slid ? 0 : AP_WAIT);
}
function adDockOld() { const n = $('#adOld'), s = AP.now; if (n) n.hidden = !(s?.has && !adBusy(s) && !s.wait && s.made !== s.state()); }
function adDockSize() { const d = $('#adDock'); d.style.height = AP.H + 'px'; d.style.setProperty('--adH', Math.min(AP.H, innerHeight * .55) + 'px'); }
function adDockFlow(out) { // a heading and what follows it are one card. Pictures and plots stand on the left, notes and tables beside them
  const cards = []; let card = null;
  for (const n of [...out.children]) {
    if (n.matches('ul,.stErr')) { card = null; cards.push(n); continue; }
    if (n.matches('.adBar,h4') || !card) { card = znNew('div', 'adCard'); cards.push(card); } card.append(n);
  }
  const line = c => c.matches('.stErr') || c.childElementCount === 1 && c.firstChild.matches('.adBar'), seen = c => !!c.querySelector('canvas,img'), left = znNew('div', 'adSide'), right = znNew('div', 'adSide');
  out.replaceChildren(...cards.filter(line)); for (const c of cards) if (!line(c)) (seen(c) ? left : right).append(c);
  if (!left.childElementCount && right.querySelector('ul') && right.childElementCount > 1) left.append(right.querySelector('ul')); for (const d of [left, right]) if (d.childElementCount) out.append(d);
}
function adKeys(e) { if (/^(INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(e.target.tagName) || e.target.tagName === 'BUTTON' && /^( |Enter)$/.test(e.key)) e.stopPropagation(); } // the image must not react to them

function adAbout(m) { // how it works, who made it, what it was compared with
  const d = znNew('details', 'adAbout'); d.append(znNew('summary', '', 'Method and references')); if (m.author) d.append(znNew('p', '', 'By ' + m.author)); for (const t of m.method) d.append(znNew('p', '', t)); d.append(znNew('p', '', 'Checked: ' + (m.tested || 'not stated. Compare a few results with another program.')));
  d.refs = [...srcRefs(m.references)]; d.append(...d.refs); return d;
}

/* ---------- one add-on: its form, its calculation, its results ---------- */
function adSession(a) {
  const m = a.meta; if (AD.ofSample?.[m.id] && demoHere()?.addon !== m.id) { delete AD.last[m.id]; delete AD.ofSample[m.id]; } // the settings of a sample are not meant for other images
  const root = znNew('div', 'adPan'), form = znNew('form'), out = znNew('div', 'adOut'), say = znNew('div', 'adSay'), saved = adSaved(m), guess = adGuess(m.inputs, saved), get = {}, vis = [], rows = [], touched = new Set(), tools = [], hasRegions = () => RI.rois.some(r => !r.bg);
  const s = { a, root, out, live: true, has: false, shut: false, job: null, made: '', drawn: new Set(), key: adPanelKey() }; root.addEventListener('keydown', adKeys); let regions = hasRegions(), filesOk = !m.files, need = null;
  const tell = (t, bad, cls) => say.replaceChildren(...(t ? [znNew('p', cls || (bad ? 'stErr' : 'znHint'), t)] : []));
  s.end = () => { if (!s.live) return; s.live = false; if (AT.draw?.s === s) adDrawEnd(); AT.show = null; if (AT.held === s) AT.held = null; s.job?.stop(); s.peekEnd(); clearTimeout(s.wait); root.remove(); out.remove(); if (AP.all.get(m.id) === s) AP.all.delete(m.id); if (AP.now === s) { AP.now = null; adDock(); } };

  // What it is
  const h3 = znNew('h3', '', m.name), top = znNew('div', 'adHead'), tag = znNew('span', 'adTag', m.version); tag.title = adSource[a.source]; h3.append(tag);
  const badge = () => { const b = adBadge(a); b.title = m.tested || 'Nobody has stated how this was checked. Compare its numbers with another program or an image whose answer you know.'; top.replaceChildren(b, ...(a.source === 'list' ? [] : [znNew('span', 'adTag', adSource[a.source])])); };
  badge(); if (!m.files) adOwn(a).then(() => { if (s.live) badge(); }); root.append(h3, top, znNew('p', 'toolText', m.purpose), form);
  const up = adUpdateOf(a); if (up) {
    const d = znNew('p', 'znHint'), b = znNew('button', '', 'Update'); b.type = 'button'; b.id = 'adUp'; b.title = 'Version ' + up.version + ' is available'; d.append('Version ' + up.version + ' is available', ' ', b); form.append(d);
    b.onclick = async () => { b.disabled = true; try { const n = await adUpdate(a); if (n && s.live) { s.end(); adOpen(n); } else if (n && AP.now?.a.meta.id === m.id) adOpen(n); } catch (e) { b.disabled = false; tell(e.message, true); } };
  }
  if (adGone(a)) form.append(znNew('p', 'stErr', 'This version was withdrawn: ' + adGone(a)));

  // Its settings
  const whole = znWholeForm(a, saved); s.whole = !!whole;
  s.drag = k => { touched.add(k); s.drawn.delete(k); s.sync(); }; // a slider is being dragged
  if (whole?.box.childElementCount) form.append(whole.box);
  const seen = () => { vis.forEach(f => f()); };
  for (const i of m.inputs) {
    if (whole?.key === i.key) { get[i.key] = () => S.h.nw > 1 ? whole.first() : 0; whole.change(() => { seen(); s.sync(); }); vis.push(() => whole.seen()); continue; }
    const row = znNew(whole && znPerChannel(i) ? 'div' : 'label', 'adRow ' + i.type); row.title = i.help; const [name, zero] = adName1(i, adHere()); row.append(name); rows.push([row, i]); if (/ if no (times|scale)/.test(i.label)) { let was = adLabelParts(i.label, adHere()).unit; vis.push(() => { const u = adLabelParts(i.label, adHere()).unit; if (u !== was) { was = u; name.replaceChildren(...adName1(i, adHere())[0].childNodes); } }); }
    if (i.when) vis.push(() => { row.hidden = ![i.when].flat().every(c => [c.is].flat().includes(get[c.key]())); });
    if (whole?.field(i, row)) { row.classList.add('per'); get[i.key] = () => { const c = whole.first(); return Number.isFinite(c) ? whole.perKey(i.key)[c]() : i.default; }; continue; }
    const start = () => i.withoutRegions && guess[i.key] ? guess[i.key][0] : saved[i.key] ?? guess[i.key]?.[0] ?? i.default, v = start(); let n;
    if (i.type === 'channel' || i.type === 'choice') {
      n = znNew('select'); const o = i.type === 'choice' ? i.options.map(x => [x, x]) : (S.ch || []).map((c, k) => [k, chanDesc(c, k)]); n.append(...o.map(([k, t]) => new Option(t, k))); n.value = String(v); if (n.selectedIndex < 0) n.selectedIndex = 0;
      get[i.key] = () => i.type === 'choice' ? n.value : +n.value;
      if (i.withoutRegions) vis.push(() => { const now = hasRegions(); if (now === regions) return; if (!touched.has(i.key)) n.value = String(now ? saved[i.key] ?? i.default : i.withoutRegions); });
    } else if (i.type === 'file') get[i.key] = adFileField(n = znNew('input'), i, v, row);
    else {
      n = znNew('input'); n.type = i.type === 'check' ? 'checkbox' : 'number';
      if (i.type === 'check') { n.checked = !!v; get[i.key] = () => n.checked; }
      else {
        for (const k of ['min', 'max']) if (i[k] != null) n[k] = i[k]; n.step = i.step ?? 'any'; n.value = v ?? '';
        get[i.key] = () => { const x = n.valueAsNumber; if (i.default === null && n.value === '' && !n.validity.badInput) return null; if (!Number.isFinite(x)) throw Error(i.label + ' needs a number.'); return clamp(x, i.min ?? -Infinity, i.max ?? Infinity); };
      }
    }
    if (i.type === 'number') { const t = row.firstChild; t.title = 'Double-click to set it back'; t.addEventListener('dblclick', e => { e.preventDefault(); n.value = i.default ?? ''; s.slid = !!(i.slider || i.histogram) && i.default !== null; n.dispatchEvent(new Event('change', { bubbles: true })); }); }
    n.dataset.key = i.key; row.append(n); if (i.slider || i.histogram) tools.push(adSlider(s, i, n, row)); if (i.draw) row.append(adDrawButton(s, i, n)); if (zero) row.append(zero);
    if (guess[i.key]?.[1] && n.value === String(guess[i.key][0])) { const w = znNew('small', 'znHint adWhy', guess[i.key][1]); row.append(w); n.addEventListener('change', () => w.remove()); }
    if (i.from) {
      const w = znNew('small', 'znHint'); row.append(w);
      if (i.from === 'graphicsCard') { let g = null; w.textContent = 'Looking for the graphics card…'; const f = () => { if (g) { const [t, slow] = znGpuText(g, get[i.key]()); w.textContent = t; w.classList.toggle('warn', slow); } }; vis.push(f); znGpu().then(x => { g = x; f(); }); }
      else vis.push(() => { w.textContent = znFromFile(i.from, m.inputs.filter(q => q.type === 'channel').map(q => get[q.key]())[0] || 0); });
    }
  }
  seen(); const fold = znNew('details', 'adMore'), foldName = znNew('summary'); fold.append(foldName);
  { // the author lists the important settings first. Channels, files and values that must be typed are never hidden.
    let k = 0; const own = m.inputs.some(i => i.more), rest = rows.filter(([r, i]) => { const must = /^(channel|file)$/.test(i.type) || i.default === null; if (!r.hidden) k++; return own ? !!i.more : !must && k > AP_ROWS; }).map(x => x[0]), few = !own && rest.filter(r => !r.hidden).length <= 2;
    for (const [r] of rows) (few || !rest.includes(r) ? form : fold).append(r); if (fold.childElementCount > 1) form.append(fold);
  }
  const folded = () => rows.filter(([r]) => r.parentNode === fold), foldText = () => { const l = folded().filter(([r]) => !r.hidden), n = l.filter(([, i]) => { try { return get[i.key]() !== i.default; } catch (e) { return true; } }).length; foldName.textContent = n ? 'More settings (' + l.length + ', ' + n + ' changed)' : 'More settings (' + l.length + ')'; };
  foldText();
  const read = () => Object.fromEntries(Object.entries(get).map(([k, f]) => [k, f()])), keep = params => { AD.last[m.id] = params; (AD.chOf ||= {})[m.id] = adChans(); };
  const changed = e => {
    if (say.querySelector('.stErr')) tell(''); // it was about the settings before
    const k = e.target.dataset.key, before = folded().filter(([r]) => r.hidden).map(x => x[0]); if (k) { touched.add(k); s.drawn.delete(k); } seen(); if (before.some(r => !r.hidden)) fold.open = true; // a setting that belongs to this choice
    const p = { ...adSaved(m) }; for (const q of touched) try { p[q] = get[q](); } catch (x) { /* not a number yet */ } keep(p); if (whole) try { whole.read(); } catch (x) { /* no channel is ticked */ }
    s.sync();
  };
  form.addEventListener('change', changed); form.addEventListener('ready', changed); // ready: a chosen file has been read
  if (m.files) form.append(need = znNew('div', 'adFiles'));

  // Run
  const bar = znNew('div', 'adRun'), go = s.go = znNew('button', 'primary', 'Run'); go.id = 'adGo'; go.type = 'submit'; s.back = znNew('button', '', 'Show results'); s.back.type = 'button'; s.back.id = 'adBack'; s.back.hidden = true; s.back.onclick = () => { s.shut = false; adDock(); }; bar.append(say, go); form.append(bar);
  const more = znNew('div', 'btns adBtns'); more.append(s.back); form.append(more); let folder = null;
  if (NATIVE && !m.needs.traces) {
    const b = folder = znNew('button', '', 'Run on a folder…'); b.id = 'adFolder'; b.type = 'button'; b.title = 'Use these settings for many images and get one table'; more.append(b);
    b.onclick = () => { try { const params = read(), w = whole?.read(); keep(params); abOpen(a, params, w, [...s.drawn]); } catch (x) { tell(x.message, true); } };
  }
  if (m.inputs.length) { const b = znNew('button', '', 'Reset settings'); b.id = 'adReset'; b.type = 'button'; b.title = 'Puts the settings of this add-on back to its starting values'; b.onclick = () => { delete AD.last[m.id]; if (AD.chOf) delete AD.chOf[m.id]; if (AD.whole) delete AD.whole[m.id]; const sec = root.parentNode; s.end(); if (sec) adPanelTab(sec, a); }; more.append(b); }
  if (NATIVE && demoFor(m.id) && demoHere()?.addon !== m.id) { const b = demoButton('adSample', 'Try a sample', demoFor(m.id)); b.type = 'button'; more.append(b); }

  // How it works
  if (m.references.length || m.method.length || m.tested || m.author || m.selfCheck) {
    const d = adAbout(m), refs = d.refs;
    if (m.selfCheck) {
      const b = znNew('button', '', 'Run its own check'); b.type = 'button'; b.id = 'adCheck'; b.title = 'Calculates images whose answer is known and compares'; if (refs.length) refs[0].before(b); else d.append(b);
      b.onclick = async () => {
        if (s.job) return; b.disabled = go.disabled = true; tell('Checking…');
        try {
          const cases = await (s.job = adRun(a, { selfCheck: true }, znAddonCases)), good = cases.filter(c => c.ok).length; if (!s.live) return;
          const t = { name: good + ' of ' + cases.length + ' correct', columns: ['result', 'test', 'got', 'expected', 'tolerance'], rows: cases.map(c => [c.ok ? 'ok' : 'WRONG', c.name, c.got, c.expected, c.tolerance]) };
          out.replaceChildren(znNew('h4', good === cases.length ? '' : 'stErr', t.name), adTable(t, 100), znNew('p', 'znHint', 'The add-on brings these tests itself. They show that it still calculates what its author expected, not that the method suits your images.')); tell(''); s.made = s.state(); s.has = true; s.shut = false; adDock();
        } catch (x) { if (s.live) tell(x.message, true); } finally { s.job = null; b.disabled = false; if (s.live) s.sync(true); }
      };
    }
    form.append(d);
  }
  const code = znNew('div', 'btns adBtns'); code.append(srcButton(a)); form.append(code);
  if (NATIVE) { const b = znNew('button', '', a.source === 'list' ? 'Make my own version…' : 'Edit code…'); b.id = 'adEditB'; b.type = 'button'; b.title = a.source === 'list' ? 'Opens a copy that you can change. This add-on stays as it is.' : 'Open the code'; b.onclick = () => adEdit(a); code.append(b); }

  // What the results depend on: when it is different now, the dock says so
  s.state = () => {
    const kind = S.h ? adPixels(m, S.h) : '', p = {}; for (const k in get) try { const v = get[k](); p[k] = v?.sha256 || v; } catch (e) { p[k] = '?'; }
    const w = whole && AD.whole?.[m.id], all = whole && root.querySelector('#adAll')?.checked, at = all || /^(none|frames)$/.test(kind) && !m.needs.lines ? [] : kind === 'stack' ? [S.t] : kind === 'movie' ? [S.z] : [S.proj ? [PC.mode, PC.z0, PC.z1] : S.z, S.t];
    return JSON.stringify([p, w || 0, RI.rev || 0, RI.rois.length, m.needs.lines ? adLines(A.marks, S.proj ? -1 : S.z, S.t) : 0, m.needs.traces ? riSettings() : 0]) + AP_VIEW + JSON.stringify(at);
  };
  // A video takes minutes, so the settings are tried on the frame that is shown (header: "preview"). Never saved, only drawn.
  let pj = null, pw = 0, tried = '', told = null; s.peekEnd = () => { clearTimeout(pw); pw = 0; pj?.stop(); pj = null; };
  const kept = new Map(), again = get => async (first, count, o = {}) => { // the frames of the background are asked for at every move of a slider: up to 300 MB of them stay
    const out = [], step = o.step || 1; for (let i = 0; i < count; i++) { const t = first + i * step, k = t + ' ' + o.channel; let p = kept.get(k); if (!p) { [p] = await get(t, 1, o); if (!p) break; } kept.delete(k); kept.set(k, p); while (kept.size > 1 && kept.size * p.byteLength > 3e8) kept.delete(kept.keys().next().value); out.push(p.slice()); }
    return out;
  };
  s.peekKey = () => JSON.stringify([adWanted(s), S.t, S.z]);
  s.peek = () => {
    if (!m.preview || adBusy(s) || S.playing || AP.now !== s || adProblem(m)) return; const key = s.peekKey(); if (s.has && adWanted(s) === s.made.split(AP_VIEW)[0]) { s.seen1 = null; told?.remove(); tried = ''; return; } // the result of the whole video is shown
    if (pj || pw || key === tried) return;
    pw = setTimeout(async () => {
      pw = 0; if (!s.live || adBusy(s)) return; tried = s.peekKey(); const at = tried, h = S.h; let job = pj = { stop() {} };
      const say1 = (t, hold) => { told ||= znNew('p', 'znHint adPeek'); told.replaceChildren(...(hold ? [znNew('b', '', 'Preview of this frame:'), ' ', t, ' ', hold] : [t])); if (told.parentNode !== bar) bar.prepend(told); };
      try {
        const input = await adInput(m, read(), S); if (!s.live || pj !== job) return; input.preview = { frame: S.t }; input.readFrames = again(input.readFrames); pj = job = adRun(a, input, znAddonResult); const r = await job; if (!s.live || S.h !== h || adBusy(s)) return;
        const p = r.images.find(q => q.width === h.nx && q.height === h.ny); s.seen1 = p ? { at, layer: adLayerOf(p) } : null; const b = znNew('button', '', 'Hold to see before'); b.type = 'button'; adHold(b); say1(r.notes[0] || '', b); draw();
      } catch (x) { if (s.live && x.message !== 'Stopped') { s.seen1 = null; say1(x.message); draw(); } } finally { if (pj === job) { pj = null; s.peek(); } }
    }, AT.held === s ? 0 : AP_WAIT);
  };
  let shown = null; s.sync = force => {
    if (!s.live) return; seen(); tools.forEach(f => f()); regions = hasRegions(); foldText(); adAgain(s); adDockOld(); s.peek(); if (s.job || go.dataset.wait) return;
    const problem = adProblem(m); go.disabled = !!problem || !filesOk; if (folder) folder.disabled = !filesOk; if (problem !== shown || force && problem) {
      tell(problem, false, 'adNeed'); const lines = S.h && m.needs.lines > adLines(A.marks, S.proj ? -1 : S.z, S.t).length, some = S.h && m.needs.regions > RI.rois.filter(r => !r.bg).length;
      if (problem && (lines || some) && !(m.needs.traces && S.h.nt < 2)) { const b = znNew('button', '', some ? 'Draw a region' : 'Draw a line'); b.type = 'button'; b.id = 'adDraw'; b.onclick = () => { b.blur(); annSetTool(some ? 'roi' : 'line'); toastOk('Now drag on the image.'); }; say.append(b); }
    }
    shown = problem;
  };
  s.sync(); if (m.files && NATIVE) adFilesRow(need, m, all => { filesOk = !!all; s.sync(); }).catch(e => tell(adErr(e), true));

  form.onsubmit = async e => {
    e.preventDefault(); go.blur(); const auto = s.auto && !adBusy(s); if (adBusy(s)) { if (s.auto) s.auto = false; else s.job?.stop(); return; } clearTimeout(s.wait); s.wait = 0; s.peekEnd(); tried = ''; s.seen1 = null; told?.remove(); const t0 = performance.now(), top = $('#adDock .adHold').scrollTop;
    try {
      s.tried = adWanted(s);
      const w = whole?.read(), params = read(), known = { ...params }; for (const i of m.inputs) if (i.withoutRegions && !touched.has(i.key) && !hasRegions()) delete known[i.key]; keep(known);
      go.dataset.wait = '1'; if (!auto) { go.textContent = 'Preparing…'; go.disabled = true; tell('Reading the image…'); } adDock();
      const now = await adFresh(a); if (!s.live) return; if (now.sha256 !== a.sha256) { toastOk('Read again from ' + a.file); s.end(); adOpen(now, true); return; }
      await adOwn(a); if (!s.live) return; badge();
      const src = S.openNode, h = S.h, made = s.state(), rev = RI.rev, at = { z: S.z, t: S.t, proj: S.proj, pc: { mode: PC.mode, z0: PC.z0, z1: PC.z1 } }, progress = znNew('progress'), text = znNew('p', 'znHint', 'Working…'), left = znTimeLeft(), name = c => chanDesc(S.ch[c], c); progress.max = 1; let input, r, halt = false;
      const step = (f, t) => { if (!s.live || auto) return; if (!progress.isConnected) say.replaceChildren(text, progress); progress.value = f; text.textContent = (t || 'Working…') + left(f); };
      const calc = (i, step) => { if (halt || !s.live) throw Error('Stopped'); if (!auto) { go.textContent = 'Stop'; go.disabled = false; } const j = adRun(a, i, znAddonResult, step); s.job = { stop() { halt = true; j.stop(); } }; return j; };
      if (whole) r = await znWhole(a, params, w, { h, ...at, name, tell: step, run: calc, input: async q => { if (halt || !s.live) throw Error('Stopped'); if (RI.rev !== rev) throw Error('The regions were changed during the calculation. Run it again.'); return adInput(m, params, { ...at, ...q }); }, sat: (i, r) => { input = i; adSatNote(i, r); } });
      else { input = await adInput(m, params, at); if (!s.live) return; if (!auto) tell('Working…'); r = await calc(input, step); adSatNote(input, r); }
      if (input.was) input.was.drawn = [...s.drawn]; r.setup = adSetup(a, input, w); if (!s.live || S.openNode !== src) return;
      adShow(out, a, r, adRecord(a, input, r, w), znStep(a, params, w, h, src.name, name)); adDockFlow(out); tell(''); s.made = made; adLayerSet(s, r); s.ms = performance.now() - t0; s.quick = !whole && s.ms < AP_QUICK; s.has = true; s.shut = false; s.job = null; delete go.dataset.wait; if (AP.now === s) { adDock(); $('#adDock .adHold').scrollTop = auto ? top : 0; } else toastOk('Finished: ' + m.name); s.sync(); draw();
    } catch (x) {
      if (!s.live || auto && x.message === 'Stopped') return; tell(x.message, x.message !== 'Stopped'); if (x.message === 'Stopped') return; if (folded().length) fold.open = true;
      if (a.source !== 'list') { const b = znNew('button', '', 'Copy this for my AI'); b.type = 'button'; b.id = 'adTellAi'; b.title = 'Copies the message, the code and the add-on format as text'; b.onclick = () => adCopy(adFixText(a.code, x.message), 'Copied. Paste it into your AI and say what you want.'); say.append(b); }
    } finally { s.job = null; s.auto = s.mine = false; delete go.dataset.wait; go.textContent = 'Run'; if (s.live) { s.sync(); adDock(); } }
  };
  return s;
}
function adFileField(n, i, v, row) { // a file the add-on reads; returns the function that gives its content
  let have = v?.data ? v : null; const s = znNew('small', 'znHint', have ? 'In use: ' + have.name : ''); n.type = 'file'; n.accept = i.accept.join(); queueMicrotask(() => row.append(s));
  n.addEventListener('change', async () => {
    const f = n.files[0]; if (!f) return; if (f.size > 5e8) { n.value = ''; s.textContent = 'This file is too large (up to 500 MB).'; return; } n.dataset.wait = '1'; s.textContent = 'Reading…';
    try { const data = new Uint8Array(await f.arrayBuffer()), h = await crypto.subtle.digest('SHA-256', data); have = { name: f.name, data, sha256: Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('') }; s.textContent = 'In use: ' + have.name; } catch (e) { have = null; s.textContent = 'This file could not be read.'; }
    delete n.dataset.wait; n.dispatchEvent(new CustomEvent('ready', { bubbles: true }));
  });
  return () => { if (n.dataset.wait) throw Error('The file is still being read.'); return have; };
}
(function () {
  const d = znNew('div'); d.id = 'adDock'; d.hidden = true; d.innerHTML = '<div id="adGrip" title="Drag to give the results more or less room"></div><header><b></b><span id="adOld" hidden>The settings, the regions or the view are different now. Run again to update.</span><button id="adBefore" title="Hold to see the image without the results">Hold: before</button><button id="adX" title="Hide the results. Show results brings them back.">×</button></header><div class="adHold"></div>';
  $('#status').before(d); d.addEventListener('keydown', adKeys); $('#adX').onclick = () => { if (AP.now) AP.now.shut = true; adDock(); };
  const g = $('#adGrip'); let y = null; g.addEventListener('pointerdown', e => { y = [e.clientY, d.offsetHeight]; g.setPointerCapture(e.pointerId); });
  g.addEventListener('pointermove', e => { if (y) { AP.H = clamp(y[1] + y[0] - e.clientY, 140, Math.max(160, innerHeight * .55)); adDockSize(); } }); g.addEventListener('pointerup', () => { if (y) { y = null; store.set('adDock', AP.H); } });
  window.addEventListener('resize', () => { if (!d.hidden) adDockSize(); });
  queueMicrotask(() => { AP.ready = true; wsTool(); }); // once every part of the program is loaded
})();
