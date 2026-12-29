/* ================= "What do you want to do?", add-ons, and help from the user's own AI (2.4) ================= */
// An add-on is one JavaScript file run in a worker of its own. The page's content policy, which the worker inherits,
// allows no network; the worker has no page and no bridge to the main program, so no files either. It is given the
// image, regions and curves it asks for, and only its checked results come back.
const AD_CATALOG = ADDON_CATALOG_TOKEN, AD_FORMAT = ADDON_FORMAT_TOKEN, AD_GUIDE = ADDON_GUIDE_TOKEN, AD_WEB = 'https://github.com/shenxicao/zn-viewer';
const AD = { list: [], online: null, last: {} };
{ const saved = store.get('addons', []); for (const a of Array.isArray(saved) ? saved : []) try { AD.list.push({ ...a, meta: znAddonMeta(a.code) }); } catch (e) { console.warn('ZN: add-on left out', e); } }
const adSource = { list: 'from the ZN Viewer list', web: 'from a link on GitHub, not reviewed', file: 'from a file, not reviewed', ai: 'pasted, not reviewed', folder: 'your own, from the add-on folder', draft: 'code still being written, not saved' };
async function adHash(t) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))), b => b.toString(16).padStart(2, '0')).join(''); }
function adStore() {
  const v = AD.list.filter(a => a.source !== 'folder').map(({ code, source, sha256, added, from }) => ({ code, source, sha256, added, ...(from ? { from } : {}) }));
  try { localStorage.setItem('zn.addons', JSON.stringify(v)); } catch (e) { throw Error('There is no room to keep this add-on. Remove one first.'); } adCard(); adUI(); if (NATIVE) setupSave();
}
const adCard = () => { if (NATIVE) dvn.dedicatedCard?.(AD.list.some(a => znUsesGpu(a.meta))).catch(() => {}); }; // see main.js: for the next start on Windows
async function adAdd(code, source, from) { // from: the address of a linked add-on
  const meta = znAddonMeta(code), low = adLowApp(meta), old = AD.list.find(a => a.meta.id === meta.id);
  if (low) throw Error(low);
  if (old?.source === 'folder') throw Error('Your own add-on "' + old.meta.name + '" (' + old.file + ') has the same id. Change the id of one of them.');
  if (old && old.source !== source && !confirm('Replace "' + old.meta.name + '" ' + old.meta.version + ' (' + adSource[old.source] + ') with "' + meta.name + '" ' + meta.version + ' (' + adSource[source] + ')?')) return null;
  const was = AD.list, a = { code, source, sha256: await adHash(code), added: new Date().toISOString().slice(0, 10), meta, ...(from ? { from } : {}) }; AD.list = [...was.filter(x => x !== old), a];
  try { adStore(); } catch (e) { AD.list = was; throw e; } return a;
}
const adHigher = (v, w) => { const a = String(v).split('.'), b = String(w).split('.'); for (let i = 0; i < 3; i++) { const d = (+a[i] || 0) - (+b[i] || 0); if (d) return d > 0; } return false; }; // is version v higher than w
// The published add-ons: from the list on GitHub once it was read, but the copy in this program where that is newer.
function adShop() {
  const own = AD_CATALOG.addons, web = AD.online; if (!web) return own;
  return [...web.map(m => { const o = own.find(x => x.id === m.id); return o && adHigher(o.version, m.version) ? o : m; }), ...own.filter(o => !web.some(m => m.id === o.id))];
}
const adUpdateOf = a => a.source === 'web' ? AD.links?.[a.meta.id] : a.source !== 'list' ? undefined : adShop().find(m => m.id === a.meta.id && (adHigher(m.version, a.meta.version) || AD.online && m.version === a.meta.version && m.sha256 !== a.sha256));
async function adFetch(id) { // the list on GitHub is read first, so an add-on updated since this version still matches its checksum
  let cat, file, list; try { list = await dvn.addon(); cat = JSON.parse(list.text); const own = AD_CATALOG.addons.find(a => a.id === id), web = cat.addons?.find(a => a.id === id); if (!web || !list.bundled && own && adHigher(own.version, web.version)) { if (!list.bundled) AD.online = cat.addons; list = await dvn.addon(null, true); cat = JSON.parse(list.text); } /* newer than the list on GitHub: the copy in the program */ file = await dvn.addon(id, !!list.bundled); } catch (e) { throw Error('Could not download it: ' + netWords(e) + '. Without internet, download the file elsewhere and use Open file.'); }
  const want = cat.addons?.find(a => a.id === id); if (!want || want.sha256 !== file.sha256) throw Error('The download does not match the published checksum, so it was not used. Try again in a few minutes.');
  if (!list.bundled) AD.online = cat.addons; return { code: file.text, source: 'list', sha256: file.sha256, meta: znAddonMeta(file.text) };
}
async function adInstall(id) {
  const a = await adAdd((await adFetch(id)).code, 'list'); if (a) toastOk('Added ' + a.meta.name + ' ' + a.meta.version); return a;
}

/* ---------- running ---------- */
const AD_PRE = `(()=>{const no=['fetch','XMLHttpRequest','WebSocket','WebSocketStream','WebTransport','EventSource','importScripts','Worker','SharedWorker','BroadcastChannel','indexedDB','caches','FileReaderSync','Notification','RTCPeerConnection','webkitRequestFileSystem','webkitRequestFileSystemSync','webkitResolveLocalFileSystemURL','webkitResolveLocalFileSystemSyncURL'];
for(let o=self;o;o=Object.getPrototypeOf(o))for(const k of no)if(Object.prototype.hasOwnProperty.call(o,k))try{delete o[k]}catch(e){}
for(const k of no)try{Object.defineProperty(self,k,{value:undefined,configurable:false,writable:false})}catch(e){}
const post=self.postMessage.bind(self);self.progress=(part,text)=>post({part:+part,text:String(text??'')});self.addEventListener('message',async e=>{e.stopImmediatePropagation();try{if(e.data&&e.data.selfCheck){post({ok:await check(e.data.files)});return}if(typeof run!=='function')throw Error('The add-on has no run(input) function.');post({ok:await run(e.data)})}catch(x){post({err:String(x&&x.message||x),at:/^(Type|Reference|Range|Syntax)Error$/.test(x&&x.name)?+(/blob:[^\\s)]*?:(\\d+):\\d+/.exec(x.stack)||[])[1]||0:0})}},{once:true})})();\n`;
function adRun(a, input, read = znAddonResult, tell = null) { // tell(part 0 to 1, text): what the add-on says while it works
  // resolves with checked results; .stop() ends it
  let w, fail;
  const job = new Promise((res, rej) => {
    fail = rej;
    const url = URL.createObjectURL(new Blob([AD_PRE, a.code], { type: 'text/javascript' }));
    w = new Worker(url);
    URL.revokeObjectURL(url);
    w.onmessage = e => {
      if (e.data && typeof e.data === 'object' && 'part' in e.data) { tell?.(clamp(+e.data.part || 0, 0, 1), String(e.data.text ?? '').slice(0, 200)); return; }
      try {
        if (e.data?.err != null) throw Error(String(e.data.err).slice(0, 500) + (e.data.at > 0 ? ' (line ' + Math.max(1, e.data.at - AD_PRE.split('\n').length + 1) + ')' : ''));
        res(read(e.data?.ok));
      } catch (x) { rej(x); }
    };
    w.onerror = e => {
      e.preventDefault();
      rej(Error((e.message || 'The add-on could not be started') + (e.lineno ? ' (line ' + Math.max(1, e.lineno - AD_PRE.split('\n').length + 1) + ')' : '')));
    };
    w.onmessageerror = () => rej(Error('The results could not be read.'));
    if (a.meta?.files) adData(a.meta).then(files => w.postMessage({ ...input, files }), rej); else w.postMessage(input);
  }).finally(() => w.terminate());
  job.stop = () => fail(Error('Stopped'));
  return job;
}
function adProblem(m) { // why it cannot run on what is open now
  if (m.needs.recording) return 'This works on electrode recordings: save it, then choose it in the Recordings tab.';
  const low = adLowApp(m); if (low) return low; const h = S.h; if (!h) return 'Open an image first.';
  if (h.nw < m.needs.channels) return 'This needs an image with at least ' + m.needs.channels + ' channels.';
  if (RI.rois.filter(r => !r.bg).length < m.needs.regions) return m.needs.regions === 1 ? 'Draw a region first (Regions, on the right).' : 'Draw at least ' + m.needs.regions + ' regions first.';
  if (adLines(A.marks, S.proj ? -1 : S.z, S.t).length < m.needs.lines) return 'Draw a line on the image first: Measure tool in the top bar, or press M.';
  if (m.needs.traces && h.nt < 2) return 'This needs a time-lapse.';
  if (m.needs.pixels === 'movie' && h.nt < 2) return 'This needs a time-lapse.';
  const big = adTooBig(m, h); if (big) return big;
  return '';
}
// Lines drawn with the Measure tool on this section (-1: on the projection) and time point, as they are saved (0.1 px).
const adPixels = (m, h) => m.needs.pixels === 'series' ? h.nt > 1 ? 'movie' : 'stack' : m.needs.pixels; // series: the time-lapse of this section, or the Z stack when there is one time point
const adTooBig = (m, h) => { const n = { stack: h.nz, movie: h.nt }[adPixels(m, h)] * h.nw * h.nx * h.ny * (h.planeBytes ? h.planeBytes / (h.nx * h.ny) : 4); return n > 1.5e9 ? 'This ' + (adPixels(m, h) === 'movie' ? 'recording' : 'stack') + ' is too large for an add-on (' + (n / 1e9).toFixed(1) + ' GB; up to 1.5 GB). Save a smaller part of it as TIFF first.' : ''; };
const adTime = h => { const f = pcFileTimes(h); return { values: f ? f.t.slice() : Array.from({ length: h.nt }, (_, i) => i), unit: f ? 's' : 'frames' }; };
async function adMovie(h, w, z) { const a = []; for (let t = 0; t < h.nt; t += 32) for (const p of await readSections(h, Array.from({ length: Math.min(32, h.nt - t) }, (_, i) => h.sec(w, z, t + i)))) a.push(adUpright(p, h)); return a; }
const adLines = (marks, z, t) => marks.filter(k => k.type === 'line' && k.z === z && k.t === t).map((k, i) => ({ name: 'Line ' + (i + 1), x1: r1(k.x1), y1: r1(k.y1), x2: r1(k.x2), y2: r1(k.y2) }));
const adUpright = (p, h) => { if (!h.flipY) return p.slice(); const o = new p.constructor(p.length); for (let y = 0; y < h.ny; y++) o.set(p.subarray((h.ny - 1 - y) * h.nx, (h.ny - y) * h.nx), y * h.nx); return o; };
const adCommunity = a => a.source === 'list' && !!(a.meta.community ?? adShop().find(m => m.id === a.meta.id)?.community);
const adChecked = a => adCommunity(a) ? 'From the community, passes its own check' : a.source === 'list' ? { independent: 'Checked against independent code', computed: 'Tested on computed images' }[a.meta.checked] || 'Unverified' : !AD_OWN.get(a.code) ? 'Unverified' : adFails(a) ? 'Its own check fails' : 'Passes its own check, not reviewed';
// An add-on that is not from the list: its check() runs on exactly this code before the first use, so an unfinished or edited one shows it by itself.
const AD_OWN = new Map(), adOwnRuns = new Map(), adFails = a => { const o = a.source !== 'list' && AD_OWN.get(a.code); return !!o && !(o.n && o.good === o.n); };
function adOwn(a) {
  if (a.source === 'list' || !a.meta.selfCheck) return Promise.resolve(); if (adOwnRuns.has(a.code)) return adOwnRuns.get(a.code);
  const job = adRun(a, { selfCheck: true }, znAddonCases), t = setTimeout(() => job.stop(), 20000), p = job.then(c => ({ good: c.filter(k => k.ok).length, n: c.length }), e => ({ good: 0, n: 0, error: e.message === 'Stopped' ? 'it took longer than 20 seconds' : e.message })).then(r => { clearTimeout(t); AD_OWN.set(a.code, r); });
  adOwnRuns.set(a.code, p); return p;
}
const adOwnText = a => { const o = AD_OWN.get(a.code); return !o || a.source === 'list' ? '' : o.error ? ' (' + o.error + ')' : ' (' + o.good + ' of ' + o.n + ' correct)'; };
function adBadge(a) { const t = adChecked(a), b = znNew('span', 'adBadge' + (adFails(a) ? ' bad' : t === 'Unverified' || a.source !== 'list' ? ' no' : ''), t); return b; }
async function adInput(m, params) {
  const h = S.h, t = S.t, z = S.z, proj = S.proj, need = m.needs, kind = adPixels(m, h), up = { nx: h.nx, ny: h.ny, flipY: false }, ws = S.ch.map((_, i) => i);
  if (need.traces && !await xpReady()) throw Error('The regions could not be measured.');
  const label = znUnique(RI.rois.map(r => r.name)), called = new Map(RI.rois.map((r, i) => [r, label[i]])); // regions of the same name stay apart
  const input = { params, image: { width: h.nx, height: h.ny, sections: h.nz, timePoints: h.nt, section: z + 1, timePoint: t + 1, projection: proj ? { mode: PC.mode, first: PC.z0 + 1, last: PC.z1 + 1 } : null, pixelSizeUm: h.dx > 0 ? [h.dx, h.dy || h.dx] : null, zStepUm: h.dz > 0 ? h.dz : null, channels: S.ch.map((c, i) => ({ name: chanDesc(c, i) })) }, pixels: [], regions: RI.rois.map(r => ({ name: called.get(r), background: !!r.bg, pixels: Int32Array.from(riPixels(r, riPose(r, t), up)) })), lines: adLines(A.marks, proj ? -1 : z, t) };
  if (kind === 'frame') for (const w of ws) input.pixels.push(adUpright(proj ? await projectSections(h, w, t, PC.mode, PC.z0, PC.z1) : (await readSections(h, [h.sec(w, z, t)]))[0], h));
  else if (kind === 'stack') for (const w of ws) { const a = []; for (let k = 0; k < h.nz; k++) a.push(adUpright((await readSections(h, [h.sec(w, k, t)]))[0], h)); input.pixels.push(a); }
  else if (kind === 'movie') for (const w of ws) { input.pixels.push(await adMovie(h, w, z)); if (S.h !== h) break; }
  if (kind === 'movie') { input.time = adTime(h); input.image.projection = null; }
  znAddOptics(input.image, h); if (znUsesGpu(m)) input.graphicsCard = await znGpu();
  if (S.h !== h) throw Error('The image changed.');
  if (need.traces) { const res = RI.res, live = res.rois.filter(x => RI.rois.includes(x.r)); input.traces = { time: Array.from(res.times || Array.from({ length: res.nt }, (_, i) => i)), timeUnit: res.times ? 's' : 'frames', curves: live.flatMap(x => ws.map(w => ({ region: called.get(x.r), background: !!x.r.bg, channel: w, raw: Float64Array.from(x.F[w]), corrected: Float64Array.from(x.r.bg ? x.F[w] : riCorrected(x, w)), dff: x.r.bg ? null : Float64Array.from(riSeries(x, 'dff', w)) }))), stimuli: riEvents().map(e => ({ name: e.stimulus, concentration: e.conc, trial: e.trial, first: e.a, last: e.b, baseline: e.base, response: e.response })) }; }
  return input;
}
const adShown = (q, params) => !q.when || params[q.when.key] === q.when.is;
function adRecord(a, input, r) {
  const m = a.meta, i = input.image, L = ['ZN Viewer ' + ZN_VERSION + ' - record of an add-on calculation', '', 'Add-on: ' + m.name + ' ' + m.version + ' (' + m.id + '), by ' + (m.author || 'unknown'), 'Obtained: ' + adFrom(a) + ', ' + a.added, 'SHA-256 of its code: ' + a.sha256, 'Purpose: ' + m.purpose, 'Verification: ' + adChecked(a) + adOwnText(a) + '. Stated by its author: ' + (m.tested || 'nothing')];
  if (m.cite) L.push('Please cite: ' + m.cite.replace(/\s+/g, ' ')); if (m.link) L.push('Page of the author: ' + m.link);
  L.push('Saved: ' + new Date().toString().replace(/ \(.*$/, ''), '', 'Source: ' + S.openNode.name + (S.h.np > 1 ? ' (position ' + (S.h.pos + 1) + ' of ' + S.h.np + ')' : ''), 'Image: ' + i.width + ' x ' + i.height + ' px, ' + (i.projection ? i.projection.mode + ' projection of sections ' + i.projection.first + '-' + i.projection.last : 'section ' + i.section + ' of ' + i.sections) + ', time point ' + i.timePoint + ' of ' + i.timePoints, 'Pixel size (um): ' + (i.pixelSizeUm ? i.pixelSizeUm.map(v => +v.toPrecision(6)).join(' x ') : 'not in the file'), 'Channels: ' + i.channels.map((c, k) => k + 1 + ' = ' + c.name).join('; '), 'Pixel values: raw values from the file, full resolution, no display adjustments.');
  for (const q of m.inputs) if (adShown(q, input.params)) L.push('Setting: ' + q.label + ' = ' + (q.type === 'channel' ? 'channel ' + (input.params[q.key] + 1) + ' (' + i.channels[input.params[q.key]]?.name + ')' : q.type === 'file' ? input.params[q.key] ? input.params[q.key].name + ' (SHA-256 ' + input.params[q.key].sha256 + ')' : 'none' : input.params[q.key] ?? 'left empty'));
  for (const f of m.files || []) L.push('File used: ' + f.name + ', ' + f.url + ' (SHA-256 ' + f.sha256 + ')');
  for (const u of r?.used || []) L.push('Calculated and used: ' + u.name + ' = ' + u.value);
  if (r?.notes.length) L.push('', 'Notes from the add-on:', ...r.notes.map(n => '  ' + n.replace(/\s+/g, ' ')), '');
  if (m.needs.traces) L.push('Curves were measured with: ' + JSON.stringify(riSettings()));
  L.push('', 'Regions: ' + (input.regions.length ? '' : 'none')); for (const r of RI.rois) { const o = riToFile(r, true); L.push('  ' + JSON.stringify(o)); }
  if (input.lines.length) L.push('Lines (px, from the top left):', ...input.lines.map(l => '  ' + JSON.stringify(l)));
  if (m.references.length) L.push('', 'References given by the add-on:', ...m.references.map(r => '  ' + r)); L.push('', 'The image file was not changed. Add-ons are not part of ZN Viewer itself: check the numbers before you publish them.');
  return L.join('\r\n') + '\r\n';
}
const adFixText = (code, message) => 'This is an add-on for ZN Viewer, a free microscope image viewer. Please help me with it.\n\nWhat I want to change or what goes wrong:\n[describe it here]' + (message ? '\n\nThe message I get:\n' + message : '') + '\n\nThe data I have open:\n' + adImageText() + '\n\nAsk me first if something that changes the numbers is unclear. Answer with the complete file.\n\nMy code:\n```js\n' + code + '```\n\nHow to write an add-on:\n\n' + AD_GUIDE + '\n\n' + AD_FORMAT;
const adName = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
// Starting values that fit the open image. guess "nuclei": a channel named after a nuclear stain, or with the emission of DAPI or Hoechst, or colored blue
// in the file. guess "marker": the brightest of the other channels in an RGB picture, else the first one. A value the user chose before comes first.
function adGuess(inputs, saved) {
  const h = S.h, out = {}, used = new Set(), names = /dapi|hoechst|draq|sytox|to-?pro|nucle(us|i|ar)|h2b/i;
  if (!h) return out;
  if (!RI.rois.some(r => !r.bg)) for (const i of inputs) if (i.withoutRegions) out[i.key] = [i.withoutRegions, ''];
  const light = c => { const a = S.planes[c.i]; if (!a) return 0; const [lo, hi] = percentiles(a, h.px, .5, .998); return hi - lo; };
  for (const i of inputs) {
    if (!i.guess) continue;
    if (saved[i.key] != null) { used.add(saved[i.key]); continue; }
    if (i.guess === 'nuclei') {
      const tests = [[c => names.test(c.name + ' ' + c.label), 'Suggested by its name'], [c => c.w >= 440 && c.w <= 475, 'Suggested by its wavelength'], [c => c.color === 'Blue' && (h.rgb || (h.kind === 'tiff' ? h.fileColors : c.name || c.w)), 'Suggested by its color']];
      let k = i.default, why = '';
      for (const [f, t] of tests) { const l = S.ch.filter(f); if (l.length === 1) { k = l[0].i; why = t; break; } }
      out[i.key] = [k, why]; used.add(k);
    } else {
      let l = S.ch.filter(c => !used.has(c.i) && !(c.w < 0)); if (!l.length) continue;
      if (h.rgb) l = l.sort((a, b) => light(b) - light(a));
      out[i.key] = [l[0].i, h.rgb ? 'Suggested: the brightest of the other channels' : '']; used.add(l[0].i);
    }
  }
  return out;
}
const adChans = () => JSON.stringify([!!S.h?.rgb, (S.ch || []).map(c => [c.label, c.name, c.w, c.color])]); // which channels the open image has
// Channel numbers chosen for one image are not used for an image with other channels: channel 1 may be another stain there.
function adSaved(m) {
  const s = { ...AD.last[m.id] }; if (AD.chOf?.[m.id] && AD.chOf[m.id] !== adChans()) for (const i of m.inputs) if (i.type === 'channel') delete s[i.key];
  return s;
}
function adOpen(a, go1) { // go1: run at once
  if (AD.ofSample?.[a.meta.id] && demoHere()?.addon !== a.meta.id) { delete AD.last[a.meta.id]; delete AD.ofSample[a.meta.id]; } // the settings of a sample are not meant for other images
  if (a.meta.needs.recording) { $('#znDialog')?.close(); recUse(a.meta.id); return; }
  if ($('#znDialog')) $('#znDialog').close(); const m = a.meta, dlg = znNew('dialog', 'adDlg'), saved = adSaved(m), get = {}, vis = [], guess = adGuess(m.inputs, saved); dlg.id = 'znDialog';
  dlg.innerHTML = '<header><h2></h2><span class="adTag"></span><button id="adX" title="Close (Esc)">×</button></header><div class="meta"></div><div class="adBody"><form></form><div class="adOut"></div></div>';
  const q = s => dlg.querySelector(s), form = q('form'), out = q('.adOut'); q('h2').textContent = m.name; q('.adTag').textContent = m.version + ' · ' + adSource[a.source]; const badge = () => { const b = adBadge(a); b.title = m.tested || 'Nobody has stated how this was checked. Compare its numbers with another program or an image whose answer you know.'; q('.adBadge')?.remove(); q('.adTag').after(b); }; badge(); if (!m.files) adOwn(a).then(() => { if (dlg.isConnected) badge(); }); q('.meta').textContent = m.purpose; document.body.append(dlg);
  const up = adUpdateOf(a); if (up) {
    const d = znNew('p', 'znHint'), b = znNew('button', '', 'Update'); b.type = 'button'; b.id = 'adUp'; b.title = 'Version ' + up.version + ' is available'; d.append('Version ' + up.version + ' is available', ' ', b); form.append(d);
    b.onclick = async () => { b.disabled = true; try { const n = await adUpdate(a); if (n && dlg.isConnected) { dlg.close(); adOpen(n); } } catch (e) { b.disabled = false; say(e.message, true); } };
  }
  if (adGone(a)) form.append(znNew('p', 'stErr', 'This version was withdrawn: ' + adGone(a)));
  for (const i of m.inputs) {
    const row = znNew('label', 'adRow'); row.title = i.help; row.append(znNew('span', '', i.label)); let n, v = i.withoutRegions && guess[i.key] ? guess[i.key][0] : saved[i.key] ?? guess[i.key]?.[0] ?? i.default;
    if (i.type === 'channel' || i.type === 'choice') { n = znNew('select'); const o = i.type === 'choice' ? i.options.map(x => [x, x]) : (S.ch || []).map((c, k) => [k, chanDesc(c, k)]); n.append(...o.map(([k, t]) => new Option(t, k))); n.value = String(v); if (n.selectedIndex < 0) n.selectedIndex = 0; get[i.key] = () => i.type === 'choice' ? n.value : +n.value; }
    else if (i.type === 'file') { n = znNew('input'); n.type = 'file'; n.accept = i.accept.join(); let have = v?.data ? v : null; const s = znNew('small', 'znHint', have ? 'In use: ' + have.name : ''); vis.push(() => { if (!s.isConnected) row.append(s); }); get[i.key] = () => { if (n.dataset.wait) throw Error('The file is still being read.'); return have; }; n.addEventListener('change', async () => { const f = n.files[0]; if (!f) return; if (f.size > 5e8) { n.value = ''; s.textContent = 'This file is too large (up to 500 MB).'; return; } n.dataset.wait = '1'; s.textContent = 'Reading…'; try { const data = new Uint8Array(await f.arrayBuffer()), h = await crypto.subtle.digest('SHA-256', data); have = { name: f.name, data, sha256: Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('') }; s.textContent = 'In use: ' + have.name; } catch (e) { have = null; s.textContent = 'This file could not be read.'; } delete n.dataset.wait; }); }
    else { n = znNew('input'); n.type = i.type === 'check' ? 'checkbox' : 'number'; if (i.type === 'check') { n.checked = !!v; get[i.key] = () => n.checked; } else { for (const k of ['min', 'max']) if (i[k] != null) n[k] = i[k]; n.step = i.step ?? 'any'; n.value = v ?? ''; get[i.key] = () => { const x = n.valueAsNumber; if (i.default === null && n.value === '' && !n.validity.badInput) return null; if (!Number.isFinite(x)) throw Error(i.label + ' needs a number.'); return clamp(x, i.min ?? -Infinity, i.max ?? Infinity); }; } }
    n.dataset.key = i.key; row.append(n); if (guess[i.key]?.[1] && n.value === String(guess[i.key][0])) { const s = znNew('small', 'znHint adWhy', guess[i.key][1]); row.append(s); n.addEventListener('change', () => s.remove()); } if (i.from) { const s = znNew('small', 'znHint'); row.append(s); if (i.from === 'graphicsCard') { let g = null; s.textContent = 'Looking for the graphics card…'; const tell = () => { if (g) { const [t, slow] = znGpuText(g, get[i.key]()); s.textContent = t; s.classList.toggle('warn', slow); } }; vis.push(tell); znGpu().then(x => { g = x; tell(); }); } else vis.push(() => { s.textContent = znFromFile(i.from, m.inputs.filter(q => q.type === 'channel').map(q => get[q.key]())[0] || 0); }); } form.append(row); if (i.when) vis.push(() => { row.hidden = get[i.when.key]() !== i.when.is; });
  }
  const need = znNew('div', 'adFiles'); if (m.files) form.append(need);
  const seen = () => vis.forEach(f => f()); form.addEventListener('change', seen); seen();
  const go = znNew('button', 'primary', 'Run'); go.id = 'adGo'; go.type = 'submit'; form.append(go);
  if (NATIVE && !m.needs.traces) { const b = znNew('button', '', 'Run on a folder…'); b.id = 'adFolder'; b.type = 'button'; b.title = 'Use these settings for many images and get one table'; b.onclick = () => { try { const params = Object.fromEntries(Object.entries(get).map(([k, f]) => [k, f()])); AD.last[m.id] = params; (AD.chOf ||= {})[m.id] = adChans(); dlg.close(); abOpen(a, params); } catch (x) { say(x.message, true); } }; form.append(b); }
  if (m.references.length || m.method.length || m.tested || m.author || m.selfCheck) { const d = znNew('details'); d.append(znNew('summary', '', 'Method and references')); if (m.author) d.append(znNew('p', '', 'By ' + m.author)); for (const t of m.method) d.append(znNew('p', '', t)); d.append(znNew('p', '', 'Checked: ' + (m.tested || 'not stated. Compare a few results with another program.'))); if (m.selfCheck) { const b = znNew('button', '', 'Run its own check'); b.type = 'button'; b.id = 'adCheck'; b.title = 'Calculates images whose answer is known and compares'; b.onclick = async () => { b.disabled = true; say('Checking…'); try { const cases = await (job = adRun(a, { selfCheck: true }, znAddonCases)), good = cases.filter(c => c.ok).length; if (dlg.isConnected) { const t = { name: good + ' of ' + cases.length + ' correct', columns: ['result', 'test', 'got', 'expected', 'tolerance'], rows: cases.map(c => [c.ok ? 'ok' : 'WRONG', c.name, c.got, c.expected, c.tolerance]) }; out.replaceChildren(znNew('h4', good === cases.length ? '' : 'stErr', t.name), adTable(t, 100), znNew('p', 'znHint', 'The add-on brings these tests itself. They show that it still calculates what its author expected, not that the method suits your images.')); } } catch (x) { if (dlg.isConnected) say(x.message, true); } finally { job = null; b.disabled = false; } }; d.append(b); } d.append(...srcRefs(m.references)); form.append(d); }
  form.append(srcButton(a, () => adOpen(a))); if (NATIVE && demoFor(m.id) && demoHere()?.addon !== m.id) { const b = demoButton('adSample', 'Try a sample', demoFor(m.id)); const f = b.onclick; b.onclick = () => { dlg.close(); f(); }; form.append(b); }
  if (NATIVE) { const b = znNew('button', '', a.source === 'list' ? 'Make my own version…' : 'Edit code…'); b.id = 'adEditB'; b.type = 'button'; b.title = a.source === 'list' ? 'Opens a copy that you can change. This add-on stays as it is.' : 'Open the code'; b.onclick = () => adEdit(a); form.append(b); }
  let job = null; const say = (t, bad) => { out.replaceChildren(znNew('p', bad ? 'stErr' : 'znHint', t)); };
  const problem = adProblem(m); go.disabled = !!problem; say(problem || 'Choose the settings and click Run.', !!problem);
  if (m.files && NATIVE) adFilesRow(need, m, all => { go.disabled = !!problem || !all; const f = q('#adFolder'); if (f) f.disabled = !all; }).catch(e => say(adErr(e), true));
  form.onsubmit = async e => {
    e.preventDefault(); if (job) { job.stop(); return; }
    try {
      const params = Object.fromEntries(Object.entries(get).map(([k, f]) => [k, f()])); AD.last[m.id] = params; (AD.chOf ||= {})[m.id] = adChans(); go.textContent = 'Preparing…'; go.disabled = true; say('Reading the image…');
      const now = await adFresh(a); if (now.sha256 !== a.sha256) { toastOk('Read again from ' + a.file); dlg.close(); adOpen(now, true); return; }
      await adOwn(a); if (!dlg.isConnected) return; badge();
      const input = await adInput(m, params); if (!dlg.isConnected) return; go.textContent = 'Stop'; go.disabled = false; say('Working…'); adRecord(a, input); const src = S.openNode; const bar = znNew('progress'), text = znNew('p', 'znHint', 'Working…'); bar.max = 1; const left = znTimeLeft(); job = adRun(a, input, znAddonResult, (f, t) => { if (!bar.isConnected) out.replaceChildren(text, bar); bar.value = f; text.textContent = (t || 'Working…') + left(f); }); const r = await job; adSatNote(input, r); if (dlg.isConnected && S.openNode === src) adShow(out, a, r, adRecord(a, input, r));
    } catch (x) { if (dlg.isConnected) { say(x.message, x.message !== 'Stopped'); if (x.message !== 'Stopped' && a.source !== 'list') { const b = znNew('button', '', 'Copy this for my AI'); b.type = 'button'; b.id = 'adTellAi'; b.title = 'Copies the message, the code and the add-on format as text'; b.onclick = () => adCopy(adFixText(a.code, x.message), 'Copied. Paste it into your AI and say what you want.'); out.append(b); } } } finally { job = null; go.textContent = 'Run'; go.disabled = false; }
  };
  q('#adX').onclick = () => dlg.close(); dlg.onclose = () => { job?.stop(); dlg.remove(); }; dlg.addEventListener('keydown', e => e.stopPropagation()); dlg.showModal(); if (!problem && !m.files && (go1 || !m.inputs.length)) go.click();
}
const adFmt = v => typeof v === 'number' ? Number.isFinite(v) ? Number.isInteger(v) ? String(v) : String(+v.toPrecision(5)) : '–' : String(v);
function adTable(t, max) { const box = znNew('div', 'adTable'), tb = znNew('table'), th = tb.createTHead().insertRow(), body = tb.createTBody(); for (const c of t.columns) th.append(znNew('th', '', c.replace(/_/g, ' '))); for (const q of t.rows.slice(0, max)) { const tr = body.insertRow(); for (const c of q) { const d = tr.insertCell(); d.textContent = adFmt(c); if (typeof c === 'number') d.className = 'n'; } } box.append(tb); return box; }
function adCanvas(m) { const c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const d = new ImageData(m.width, m.height); for (let i = 0, k = 0; k < d.data.length; k += 4) { d.data[k] = m.data[i++]; d.data[k + 1] = m.data[i++]; d.data[k + 2] = m.data[i++]; d.data[k + 3] = 255; } c.getContext('2d').putImageData(d, 0, 0); return c; }
function adSatNote(input, r) { // the same check as in a folder run (abSaturated)
  if (!input.pixels.length) return; const over = abSaturated(input).map((v, i) => v > 1 ? input.image.channels[i].name + ' (' + v.toFixed(v < 10 ? 1 : 0) + ' %)' : '').filter(Boolean);
  if (over.length) r.notes.unshift('Pixels at the detector limit: ' + over.join(', ') + '. Their true brightness is unknown, so intensities are too low there. Use a shorter exposure if you can.');
}
function adShow(out, a, r, rec) {
  const base = (recOn() ? recBase() : xpBase(S.openNode)) + '_' + a.meta.id + '_', bar = (title, ...b) => { const d = znNew('div', 'adBar'); d.append(znNew('b', '', title), ...b); return d; }, btn = (t, f) => { const b = znNew('button', '', t); b.onclick = f; return b; }; out.replaceChildren(); if (adFails(a) && (!recOn() || r.tables.length || r.notes.length)) out.append(znNew('p', 'stErr adBad', 'The own check of this add-on fails' + adOwnText(a) + '. Its numbers can be wrong. Do not use them until this is solved.'));
  if (!recOn()) for (const m of r.stacks) znStackRow(out, a, m, rec, base + adName(m.name));
  const shots = () => {
    for (const m of r.images) {
      const c = adCanvas(m);
      out.append(bar(m.name, btn('Save PNG…', async () => { const name = base + adName(m.name) + '.png', src = recOn() ? recPaths()?.[0] : S.openNode.src.path, p = NATIVE ? await dvn.saveDialog({ title: 'Save picture', defaultPath: src ? dvn.join(dvn.dirname(src), name) : name, filters: [{ name: 'PNG picture', extensions: ['png'] }] }) : null; if (!p) return; const path = /\.png$/i.test(p) ? p : p + '.png'; try { await dvn.writeBytes(path, new Uint8Array(await (await new Promise(f => c.toBlob(f))).arrayBuffer())); await dvn.writeText(path.slice(0, -4) + '_processing.txt', rec); toastOk('Saved ' + dvn.basename(path)); pvMake([path, pvBeside(path)], { addon: a }); } catch (e) { toast('Could not save: ' + e.message); } })), c);
    }
  };
  const table = t => {
    const csv = () => '\uFEFF' + [t.columns, ...t.rows].map(q => q.map(xpCell).join(',')).join('\r\n') + '\r\n', box = adTable(t, 200);
    out.append(bar(t.name + (t.rows.length > 200 ? ' (first 200 of ' + t.rows.length + ')' : ''), btn('Copy', async () => { try { await navigator.clipboard.writeText([t.columns, ...t.rows].map(q => q.map(c => typeof c === 'number' && !Number.isFinite(c) ? '' : c).join('\t')).join('\n')); toastOk('Table copied'); } catch (e) { toast('Copy failed: ' + e.message); } }), btn('Save CSV…', () => znSaveText(base + adName(t.name) + '.csv', csv(), rec, 'Save table', a))), box);
  }, long = t => t.rows.length > 12; // long tables come after the plots and pictures
  if (r.notes.length) { const ul = znNew('ul', 'qcList'); for (const n of r.notes) ul.append(znNew('li', '', n)); out.append(ul); } // before the numbers: what they leave out
  if (r.stacks.length) shots(); // before and after come first
  r.tables.filter(t => !long(t)).forEach(table);
  for (const p of r.plots) {
    const svg = dark => znSvgPlot([{ title: p.title, series: p.series.map((s, i) => ({ ...s, color: PLOT_COL[i % PLOT_COL.length], points: p.kind === 'points', width: 1.6, alpha: p.kind === 'points' ? 0.35 : 1 })) }], { w: 460, h: 280, xLabel: p.xLabel, yLabel: p.yLabel, dark }), im = znNew('img'); im.src = znSvgUrl(svg(LOOK.theme !== 'light')); im.alt = p.title;
    const key = znNew('div', 'adKey'); if (p.series.length > 1) p.series.forEach((s, i) => { const k = znNew('span', '', s.name); k.style.borderColor = PLOT_COL[i % PLOT_COL.length]; key.append(k); }); out.append(bar(p.title || 'Plot', btn('Save plot…', () => znSavePlot(base + adName(p.title || 'plot'), svg(false), rec, a))), im, key);
  }
  if (!r.stacks.length) shots();
  r.tables.filter(long).forEach(table);
}
function adLink(text, url) { const b = znNew('button', 'adLink', text); b.type = 'button'; b.title = url; b.onclick = () => NATIVE ? dvn.web(url).catch(e => toast(e.message)) : window.open(url); return b; }

/* ---------- built-in functions that can be found by describing the task ---------- */
function adGo(ws, id, open) { // show the place in the program
  if (ws && !wsShown(ws)) ws = 'all';
  if (ws && WS.now !== ws && WS.now !== 'all') wsApply(ws); if ($('#main').classList.contains('noR')) $('#bRightPanel').click();
  requestAnimationFrame(() => {
    let el = document.getElementById(id); if (!el) return; fnReveal(el); const g = el.closest('.znGroup'); if (g?.classList.contains('fold')) znFold(g, false);
    const step = g && !el.getClientRects().length ? [...document.querySelectorAll('#znPipe .znStep')].find(b => b.dataset.g === g.id) : null; if (step) step.click(); for (let d = el.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
    if (!el.getClientRects().length) { toast(S.h ? 'This appears once the image and regions it needs are there.' : 'Open an image first.'); return; }
    el.scrollIntoView({ block: 'center' }); el.classList.remove('znFlash'); void el.offsetWidth; el.classList.add('znFlash'); setTimeout(() => el.classList.remove('znFlash'), 2600); if (open) el.click();
  });
}
const AD_BUILTIN = [
  ['Measure fluorescence in a region over time', 'Draw regions on a cell or tissue and get the mean intensity and ΔF/F₀ in every time point.', 'roi draw calcium gcamp trace curve intensity dff time course mean region cell multi measure plot z-axis profile', () => adGo('calcium', 'riShapes'), h => h.nt > 1],
  ['Compare responses to stimuli', 'Peak, area, latency and time to peak for every region and stimulus, in one table.', 'response peak amplitude latency auc area onset stimulus table matrix odor drug', () => adGo('calcium', 'znMatrix'), h => h.nt > 1],
  ['Average repeated trials', 'Line up repeated stimuli and plot the mean with its standard error.', 'trial repeat average mean sem error align overlay psth stimulus', () => adGo('calcium', 'znTrials'), h => h.nt > 1],
  ['Mark or import stimulus times', 'Drag on the plot, type times, or read a CSV when the file holds no stimulus signal.', 'stimulus stimuli mark csv import onset offset timing drug wash odor event', () => adGo('calcium', 'stimRow'), h => h.nt > 1],
  ['Name the stimuli', 'Give recorded valves or voltages their real names; they go into every table.', 'name rename valve label signal channel stimulus odor', () => { riPlotShow(!!RI.rois.length); adGo('calcium', 'riSigPick'); }, h => h.signals?.length > 0],
  ['Subtract background', 'Use an empty region or the darkest pixels of each frame.', 'background subtract offset empty region bkg rolling ball', () => adGo('calcium', 'znBg'), h => h.nt > 1],
  ['Correct bleaching or slow drift of the signal', 'Remove a slow trend from the curves; every fit can be inspected.', 'bleach photobleaching trend drift baseline decay fade correct', () => adGo('calcium', 'riDetrendRow'), h => h.nt > 1],
  ['Divide by a reference channel', 'Cancel movement and focus changes with a channel that does not respond, such as tdTomato.', 'reference ratio ratiometric tdtomato normalize fura two channels movement', () => adGo('calcium', 'znRefRow'), h => h.nt > 1 && h.nw > 1],
  ['Correct movement of the tissue', 'Measure the shift of the whole field and move the regions with it.', 'motion movement drift shift registration stabilize tissue stackreg', () => adGo('calcium', 'riDrift'), h => h.nt > 1],
  ['Check responses on times without a stimulus', 'How often your response rule is met when nothing was given.', 'control false positive rate responder reliability threshold noise spontaneous chance', () => ctlOpen(), h => h.nt > 1],
  ['Find bright or responding regions automatically', 'Optional spot search in a time-lapse, inside an area you draw.', 'automatic detect find regions cells spots segmentation roi', () => adGo('calcium', 'sdDetect'), h => h.nt > 1],
  ...(NATIVE ? [['Open an image sequence', 'Numbered single images (TIFF, PNG, JPEG) as one movie or stack.', 'open image sequence series frames numbered files import single images tiff png jpeg folder', () => seqPick(), h => true],
    ['Merge channel files', 'Join channels that were saved as separate TIFF files into one multi-channel image, with checks that they belong together.', 'merge combine join channels files separate single multi channel composite stack ome tiff dapi gfp rfp merge channels color', () => cmPick(), h => true]] : []),
  ['Import regions, masks or label images', 'From ImageJ or Fiji (.roi, RoiSet.zip), Cellpose, StarDist and others (TIFF, PNG).', 'import open load fiji imagej roi rois roiset zip manager cellpose stardist mask masks label labels suite2p segmentation napari ilastik qupath regions', () => adGo('calcium', 'rgImport'), h => true],
  ['Save regions for ImageJ, or as a mask or label image', 'A RoiSet for the ROI Manager, a label image, or a black and white mask.', 'export save fiji imagej roi rois roiset zip manager mask label labels regions create', () => adGo('calcium', 'rgSaveBtn'), h => true],
  ['See a stack in 3D', 'Turn, cut and save a confocal stack, or make a rotation movie.', '3d volume stack confocal rotate render z rotation movie', () => { wsPick('3d'); adGo('3d', 'v3Sec'); }, h => h.nz > 1],
  ['Count and measure objects in a stack', 'Find connected objects above a threshold in 3D, split touching ones, save volumes.', '3d objects count volume segment nuclei cells split watershed analyze particles 3d objects counter', () => { wsPick('3d'); adGo('3d', 'v3Sec'); }, h => h.nz > 1],
  ['Hide autofluorescence in 3D', 'Leave out material that glows in two channels at a fixed ratio.', 'autofluorescence background scale cuticle pigment remove hide', () => { wsPick('3d'); adGo('3d', 'v3Sec'); }, h => h.nz > 1 && h.nw > 1],
  ['Follow a moving cell', 'Keep one cell in the middle through a time-lapse.', 'track tracking follow cell moving migration swim crop trackmate manual tracking', () => adGo('tracking', 'trkGo'), h => h.nt > 1],
  ['Count cells by clicking', 'Number cells in named categories and save the counts of a folder.', 'count cells manual click score scoring category multi-point cell counter point tool', () => adGo('tracking', 'annTools'), h => true],
  ['Measure a distance', 'Drag a line; its length is shown in µm.', 'distance length measure ruler line size scale straight line set scale', () => adGo('tracking', 'annTools'), h => true],
  ['Project a stack', 'Maximum or average of chosen sections.', 'projection maximum average mip z stack flatten z project', () => adGo('tracking', 'projBtns'), h => h.nz > 1],
  ['Show channels side by side', 'Up to four panels for a figure.', 'channels panels side by side merge figure split channels montage', () => adGo('tracking', 'pnOn'), h => h.nw > 1],
  ['Save a movie', 'MP4 or AVI of time points or sections, with a time stamp and scale bar.', 'movie video mp4 avi save export animation', () => { $('#bFile').click(); setTimeout(() => $('#fileMenu [data-m=movie]').classList.add('znFlash')); setTimeout(() => $('#fileMenu [data-m=movie]').classList.remove('znFlash'), 2600); }, h => h.nt > 1],
  ['Save a figure or TIFF', 'Pictures with scale bar, or raw data for Fiji.', 'save export tiff png picture figure fiji imagej scale bar crop hyperstack flatten', () => $('#bSave').click(), h => true],
  ['Verify results', 'See whether exported results and the raw file are the same as on the day of the export.', 'verify check hash fingerprint sha256 checksum integrity changed unchanged original raw data tampered fraud reproducible provenance', () => pvVerify(), () => NATIVE],
  ['Export a whole folder', 'Measure every image that has saved regions and write combined tables.', 'batch folder many files export csv all combined', () => adGo('calcium', 'xpAll'), h => h.nt > 1],
  ['Run an add-on on a folder', 'Open the add-on, choose its settings, then Run on a folder. One table for all images, with animal and group from a sample table.', 'batch folder many images files add-on all group animal treatment still', () => { const a = AD.list[0]; if (a) adOpen(a); else { toast('Get an add-on first.'); adFind(); } }, h => true],
  ['Adjust brightness and contrast', 'Changes the look only, never the numbers.', 'brightness contrast display scaling color lut b&c window level', () => adGo('', 'dispSec'), h => true],
  ...(NATIVE ? [['Gel or blot figure', 'Straighten and crop a DNA or protein gel, name the lanes and label the marker.', 'gel electrophoresis agarose western blot sds page ladder marker band lane dna protein label figure', () => gelOpen(), h => h.nt === 1 && h.nz === 1], ['Measure gel bands', 'Find the bands of a gel or blot, take away the background and compare their intensity between lanes.', 'densitometry band intensity density quantify quantification gray value western blot loading control relative expression gel protein dna volume imagej', () => gelBands(), h => h.nt === 1 && h.nz === 1]] : []),
  ['Electrode recordings', 'Open recordings of pCLAMP, HEKA, WinWCP, Spike2, Igor, AxoGraph, Intan and others, see channels and repeats together, count spikes or measure currents.', 'electrode electrophysiology recording ephys patch clamp voltage current spike spikes tip sensillum oocyte tevc abf axon pclamp heka wcp spike2 igor axograph intan nwb trace sweep', () => { if (!wsShown('rec')) wsShow('rec', true); wsPick('rec'); if ($('#main').classList.contains('noR')) $('#bRightPanel').click(); }, () => false]
].map(([name, purpose, keywords, go, fits]) => ({ name, purpose, keywords: keywords.split(' '), go, fits, kind: 'builtin' }));

// Questions ZN Viewer cannot answer yet. Saying so is better than offering something with another meaning.
const AD_GAPS = [
  ['Average across animals or groups', 'Average trials only combines repeats within one recording. To compare animals, add a sample table (animal, group) to Batch CSV or to an add-on run on a folder, then average one value per animal in a statistics program.', 'average mean across animal mice flies group condition genotype replicate biological statistics compare between experiment'],
  ['Count small spots in 3D', 'Count spots works on one section or projection. Count objects in 3D finds connected objects above a threshold, which suits larger, separate objects.', 'count spots puncta 3d stack volume synapses vesicles detect'],
  ['Infer spikes from calcium', 'Spontaneous calcium events finds calcium transients, but single spikes are not inferred.', 'infer spike spikes deconvolution action potential train'],
  ['Neurite length or tracing', 'The add-on Sholl analysis counts branches at each distance from the cell body, but does not trace or measure them. Fiji (SNT) does this.', 'neurite dendrite axon length tracing trace skeleton'],
  ['Local neuropil correction', 'One background region can be subtracted from all regions, but not a ring around each cell.', 'neuropil surround ring local contamination correction'],
].map(([name, purpose, keywords]) => ({ name, purpose, keywords: keywords.split(' '), kind: 'gap' }));

/* ---------- the user's own AI ---------- */
function adImageText() { // describes the data without names of files, folders or people
  const h = S.h; if (!h) return 'No image is open.'; const ft = pcFileTimes(h), L = ['Image: ' + h.nx + ' x ' + h.ny + ' px, ' + h.nz + ' Z sections, ' + h.nt + ' time points, ' + h.nw + ' channels (' + S.ch.map((c, i) => chanDesc(c, i)).join('; ') + ').', 'Pixel size: ' + (h.dx > 0 ? +h.dx.toFixed(4) + ' um' : 'unknown') + (h.dz > 0 ? ', Z step ' + +h.dz.toFixed(4) + ' um' : '') + (ft ? ', about ' + +ft.step.toFixed(4) + ' s per frame' : '') + '.', 'Regions drawn: ' + RI.rois.filter(r => !r.bg).length + ' (and ' + RI.rois.filter(r => r.bg).length + ' background).'];
  const e = h.nt > 1 ? riEvents() : []; if (e.length) L.push('Stimuli: ' + e.map(x => x.label + ' (frames ' + (x.a + 1) + '-' + (x.b + 1) + ')').join(', ') + '.'); return L.join('\n');
}
function adAskText(want) {
  return 'I use ZN Viewer, a free microscope image viewer. Please write an add-on for it.\n\nWhat I want to do:\n' + (want.trim() || '[describe it here]') + '\n\nThe kind of data I have open:\n' + adImageText() + '\n\nIf ZN Viewer can already do this, tell me so instead: its functions are ' + AD_BUILTIN.map(b => b.name.toLowerCase()).join('; ') + '. Ready add-ons: ' + (AD.online || AD_CATALOG.addons).map(a => a.name).join('; ') + '.\n\nRules: ask me first if something that changes the numbers is unclear. Use a standard published method and cite only references you are sure exist. State every definition in "notes". Then answer with one complete JavaScript file and tell me how to check it on an image with a known answer. How to write it:\n\n' + AD_GUIDE + '\n\n' + AD_FORMAT;
}
function adReviewText() {
  const L = ['Please check this fluorescence analysis made with ZN Viewer ' + ZN_VERSION + '. Look for settings that do not fit the data, numbers that contradict each other, and anything I should verify or report. Do not assume facts that are not here.', '', adImageText()]; if (!S.h || !RI.res || RI.stale) return L.join('\n');
  if (S.h.nt > 1) { L.push('', 'Settings: ' + JSON.stringify(riSettings()), '', 'Data checks: ' + (qcNotes().join(' ') || 'nothing noticed.')); if (riMismatch()) L.push(riMismatch()); if (riEvents().length) { const t = riMatrixCSV('recording'); L.push('', 'Response table' + (t.length > 121 ? ' (first 120 rows of ' + (t.length - 1) + ')' : '') + ':', ...t.slice(0, 121)); } }
  return L.join('\n');
}
async function adCopy(text, msg) { try { await navigator.clipboard.writeText(text); toastOk(msg, 6000); } catch (e) { toast('Copy failed: ' + e.message); } }

/* ---------- the window ---------- */
function adFind(start = '') {
  if ($('#znDialog')) return; const dlg = znNew('dialog', 'findDlg'); dlg.id = 'znDialog';
  dlg.innerHTML = '<header><h2>What do you want to do?</h2><button id="fdX" title="Close (Esc)">×</button></header><div class="fdTop"><input id="fdQ" type="search" spellcheck="false" placeholder="For example: compare two channels, count spots, average trials" aria-label="What do you want to do?"></div><div class="fdList" role="list"></div><p class="stErr" hidden></p>' +
    '<div class="fdAi"><b>Not here? Ask your own AI</b><span>Copy the request into the AI you use. It says what you typed above, describes the image (no file names, no pixels) and explains the add-on format. Paste the answer back here.</span><div class="btns"><button id="fdAsk" class="primary" title="Copies text only; nothing is sent anywhere">1. Copy request</button><button id="fdPaste" title="Add the code your AI wrote">2. Paste add-on…</button><button id="fdReview" title="Copies the settings, data checks and response table, with region and stimulus names, so your AI can look for problems">Copy my analysis for a check</button></div><textarea id="fdCode" hidden spellcheck="false" placeholder="Paste the whole JavaScript file here"></textarea><div class="btns" id="fdCodeRow" hidden><button id="fdAdd" class="primary">Add</button><span class="znHint">Read what it does and test it on an image whose answer you know. An add-on cannot open files, go online or change your data, but it can calculate wrongly.</span></div></div>' +
    '<footer class="btns">' + (NATIVE ? '<button id="fdWrite" title="Write or change an add-on here">Write my own…</button>' : '') + '<button id="fdFile" title="Add an add-on saved on this computer (.js)">Open add-on file…</button>'+(NATIVE ? '<button id="fdAll" title="Browse, update and remove add-ons, or add one from a link">All add-ons…</button>' : '')+'<button id="fdNew" title="Reads the current list from GitHub">Check for new add-ons</button><span style="flex:1"></span><button id="fdIdea" class="adLink" title="Opens GitHub in your browser">Suggest a function</button></footer>';
  document.body.append(dlg); const q = s => dlg.querySelector(s), err = t => { q('.stErr').hidden = !t; q('.stErr').textContent = t || ''; }, inp = q('#fdQ'), list = q('.fdList'); inp.value = start;
  const items = () => {
    const mine = new Set(AD.list.map(a => a.meta.id)), shop = adShop().map(m => ({ ...m, kind: 'online' }));
    return [...AD.list.map(a => ({ ...a.meta, kind: 'mine', a, update: adUpdateOf(a) })), ...AD_BUILTIN, ...shop.filter(m => !mine.has(m.id))];
  };
  const fits = i => !S.h || i.kind === 'gap' || (i.kind === 'builtin' ? i.fits(S.h) : !(i.needs.recording || S.h.nw < i.needs.channels || i.needs.traces && S.h.nt < 2));
  const row = i => {
    const d = znNew('div', 'fdRow'), t = znNew('div', 'fdText'), b = znNew('button', i.kind === 'online' || i.kind === 'gap' ? '' : 'primary', i.kind === 'builtin' || i.kind === 'mine' ? 'Open' : i.kind === 'gap' ? 'Ask your AI' : 'Get'); d.setAttribute('role', 'listitem'); const n = znNew('b', '', i.name); const how = i.kind === 'gap' ? '' : i.kind === 'builtin' ? srcTag(SRC_BUILTIN[i.name].checked) : adChecked(i.a || { source: 'list', meta: i }); if (how) n.title = 'Verification: ' + how; n.append(znNew('small', '', i.kind === 'gap' ? 'not available yet' : (i.kind === 'builtin' ? 'built in' : i.kind === 'mine' ? 'add-on ' + i.version : 'add-on, not installed') + ' · ' + how.toLowerCase())); t.append(n, znNew('span', '', i.purpose)); d.append(t); if (!fits(i)) { d.classList.add('dim'); d.title = 'Not for the image that is open now'; }
    if (i.kind === 'online') b.title = 'Downloads this add-on from the ZN Viewer page on GitHub'; b.onclick = async () => {
      err(''); if (i.kind === 'gap') { q('#fdAsk').click(); return; } if (i.kind === 'builtin') { dlg.close(); i.go(); return; } if (i.kind === 'mine') { dlg.close(); adOpen(i.a); return; }
      b.disabled = true; b.textContent = 'Getting…'; try { await adInstall(i.id); } catch (e) { err(e.message); } render();
    };
    d.append(b);
    if (i.kind !== 'gap') { const c = srcButton(i.a || i, () => adFind(inp.value)); if (i.kind === 'online') { c.title = 'Reads the code from GitHub and shows it. Nothing is installed.'; c.onclick = async () => { err(''); c.disabled = true; try { const a = await adFetch(i.id); if (dlg.isConnected) srcOpen(a, () => adFind(inp.value)); } catch (e) { err(e.message); } c.disabled = false; }; } d.append(c); }
    if (i.update) { const u = znNew('button', '', 'Update'); u.title = 'Version ' + i.update.version + ' is available'; u.onclick = async () => { u.disabled = true; try { await adUpdate(i.a); } catch (e) { err(e.message); } render(); }; d.append(u); }
    if (i.kind === 'mine') { const x = znNew('button', 'adDel', '×'); x.title = 'Remove this add-on. Results already saved stay.'; x.onclick = async () => { try { await adRemove(i.a); } catch (e) { err(adErr(e)); } render(); }; d.append(x); } return d;
  };
  const render = () => {
    const w = inp.value.trim(), all = items(); let show;
    if (w) { const s = [...all, ...AD_GAPS].map(i => { const e = znFindScore(w, i), l = langScore(w, i), f = l && l.score > e.score ? l : e; i.full = f.full; return [f.score * (fits(i) ? 1 : 0.6), i]; }).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]), top = s[0]?.[0] || 0; show = s.filter(x => x[0] >= top * 0.25).slice(0, 7).map(x => x[1]);
      const gap = show.find(i => i.kind === 'gap'), said = gap && !show.some(i => i.kind !== 'gap' && i.full) && (gap.full || gap === show[0]); if (!said) show = show.filter(i => i.kind !== 'gap'); else show = [gap, ...show.filter(i => i.kind !== 'gap')];
      const best = said ? [] : show.filter(i => i.full), rel = show.filter(i => i !== gap && !best.includes(i)), part = (t, l) => l.length ? [znNew('h4', '', t), ...l.map(row)] : [];
      list.replaceChildren(...(show.length ? [...(said ? part('Not available yet', [gap]) : []), ...part('Matches', best), ...part('Related: check that it means what you need', rel)] : [znNew('p', 'znHint', 'Nothing here matches. Try other words, or let your own AI write it.')])); list.scrollTop = 0; return; }
    else { const f = all.filter(fits); show = [...f.filter(i => i.kind === 'mine'), ...f.filter(i => i.kind === 'builtin'), ...f.filter(i => i.kind === 'online')]; }
    list.replaceChildren(znNew('h4', '', S.h ? 'For the image that is open' : 'Everything')); list.append(...show.map(row)); list.scrollTop = 0;
  };
  inp.oninput = render; inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (inp.value.trim()) list.querySelector('.fdRow button')?.click(); } };
  q('#fdAsk').onclick = () => { if (!inp.value.trim()) { err('First type above what you want to do.'); inp.focus(); return; } err(''); adCopy(adAskText(inp.value), 'Copied. Paste it into your AI, then come back with its answer.'); };
  q('#fdReview').onclick = () => adCopy(adReviewText(), 'Copied: settings and results as text. Paste it into your AI.');
  q('#fdPaste').onclick = () => { const on = q('#fdCode').hidden; q('#fdCode').hidden = q('#fdCodeRow').hidden = !on; if (on) q('#fdCode').focus(); };
  const added = async (code, src) => { err(''); try { const f = /```(?:js|javascript)?\s*\n([\s\S]*?ZN-ADDON[\s\S]*?)\n```/.exec(code); const a = await adAdd((f ? f[1] : code).trim() + '\n', src); if (a) { dlg.close(); adOpen(a); } } catch (e) { err(e.message); } };
  q('#fdAdd').onclick = () => added(q('#fdCode').value, 'ai');
  q('#fdFile').onclick = () => { const f = znNew('input'); f.type = 'file'; f.accept = '.js,.txt'; f.hidden = true; f.id = 'fdPick'; f.onchange = async () => { const t = await f.files[0].text(); f.remove(); added(t, 'file'); }; dlg.append(f); f.click(); };
  if (NATIVE) { q('#fdAll').onclick = () => { dlg.close(); shopOpen(); }; q('#fdWrite').onclick = () => { dlg.close(); adEdit(); }; adFolder().then(() => { if (!dlg.isConnected) return; render(); if (AD.bad.length) err('Left out from your add-on folder: ' + AD.bad.join(' ')); }).catch(e => err(e.message)); }
  q('#fdNew').onclick = async e => { const b = e.target; b.disabled = true; err(''); try { const f = await dvn.addon(); if (f.bundled && !f.preview) throw Error('GitHub cannot be reached; the add-ons that came with this version can still be added'); const c = JSON.parse(f.text); AD.online = c.addons.filter(a => a.api === 1 && /^[a-z0-9-]+$/.test(a.id) && a.needs); toastOk('The list is up to date: ' + AD.online.length + ' add-ons.'); } catch (x) { err('Could not read the list: ' + x.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, '') + '.'); } b.disabled = false; render(); };
  q('#fdIdea').onclick = () => NATIVE ? dvn.web(AD_WEB + '/issues/new/choose').catch(x => err(x.message)) : window.open(AD_WEB);
  q('#fdX').onclick = () => dlg.close(); dlg.onclose = () => dlg.remove(); dlg.addEventListener('keydown', e => e.stopPropagation()); render(); dlg.showModal(); inp.focus();
}
async function adRemove(a) { // true when it is gone
  if (a.source === 'folder') { if (!confirm('Move "' + a.file + '" to the Trash?')) return false; await dvn.addonFiles('remove', a.file); await adFolder(); return true; }
  if (a.source !== 'list' && !confirm('Remove "' + a.meta.name + '"? It was added by hand; keep a copy of its file if you need it again.')) return false;
  AD.list = AD.list.filter(x => x !== a); adStore(); adKeepFiles(); return true;
}
function adUI() { wsTabs(); } // every add-on has a tab at the top of the settings panel
(function () {
  const b = znNew('button'); b.id = 'bFind'; b.append('Find', znNew('span', '', ' a function')); b.setAttribute('aria-label', 'Find a function'); b.title = 'Say what you want to do. Finds built-in functions and add-ons, or helps your own AI write one (Ctrl+K).'; b.onclick = () => { b.blur(); adFind(); }; $('#bHelp').after(b);
  adUI();
  const w = znNew('button', 'big', 'What can I do here?'); w.onclick = () => adFind(); $('#welcome .btns').append(w);
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k' && !XP.busy) { e.preventDefault(); adFind(); } });
})();
