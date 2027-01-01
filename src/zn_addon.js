/* ================= "What do you want to do?", add-ons, and help from the user's own AI (2.4) ================= */
// An add-on is one JavaScript file run in a worker of its own. The page's content policy, which the worker inherits,
// allows no network; the worker has no page and no bridge to the main program, so no files either. It is given the
// image, regions and curves it asks for, and only its checked results come back.
const AD_CATALOG = ADDON_CATALOG_TOKEN, AD_FORMAT = ADDON_FORMAT_TOKEN, AD_GUIDE = ADDON_GUIDE_TOKEN, AD_WEB = 'https://github.com/shenxicao/zn-viewer';
const AD = { list: [], online: null, last: {} };
{ const saved = store.get('addons', []); for (const a of Array.isArray(saved) ? saved : []) try { AD.list.push({ ...a, meta: znAddonMeta(a.code) }); } catch (e) { console.warn('ZN: add-on left out', e); } }
const adSource = { list: 'from the ZN Viewer list', open: 'from the community, not reviewed', web: 'from a link on GitHub, not reviewed', file: 'from a file, not reviewed', ai: 'pasted, not reviewed', folder: 'your own, from the add-on folder', draft: 'code still being written, not saved' };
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
  if (old && old.source !== source && !(old.source === 'open' && source === 'list') && !confirm('Replace "' + old.meta.name + '" ' + old.meta.version + ' (' + adSource[old.source] + ') with "' + meta.name + '" ' + meta.version + ' (' + adSource[source] + ')?')) return null;
  const was = AD.list, a = { code, source, sha256: await adHash(code), added: new Date().toISOString().slice(0, 10), meta, ...(from ? { from } : {}) }; AD.list = [...was.filter(x => x !== old), a];
  try { adStore(); } catch (e) { AD.list = was; throw e; } if (!old && !meta.needs.recording) { wsTabs(); ftAdd('a_' + meta.id); wsTabs(); } return a;
}
const adHigher = (v, w) => { const a = String(v).split('.'), b = String(w).split('.'); for (let i = 0; i < 3; i++) { const d = (+a[i] || 0) - (+b[i] || 0); if (d) return d > 0; } return false; }; // is version v higher than w
// The published add-ons: from the list on GitHub once it was read, but the copy in this program where that is newer.
function adShop() {
  const own = AD_CATALOG.addons, web = AD.online; if (!web) return own;
  return [...web.map(m => { const o = own.find(x => x.id === m.id); return o && adHigher(o.version, m.version) ? o : m; }), ...own.filter(o => !web.some(m => m.id === o.id))];
}
const adUpdateOf = a => a.source === 'web' ? AD.links?.[a.meta.id] : a.source === 'open' ? adOpenNext(a) : a.source !== 'list' ? undefined : adShop().find(m => m.id === a.meta.id && (adHigher(m.version, a.meta.version) || AD.online && m.version === a.meta.version && m.sha256 !== a.sha256));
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
const post=self.postMessage.bind(self);self.progress=(part,text)=>post({part:+part,text:String(text??'')});let asked=0;const open=new Map(),read=(first,count,o)=>new Promise((ok,no)=>{const id=++asked;open.set(id,[ok,no]);post({frames:id,first,count,step:o?.step,channel:o?.channel})});self.addEventListener('message',async e=>{e.stopImmediatePropagation();if(e.data&&e.data.framesFor){const [ok,no]=open.get(e.data.framesFor)||[];open.delete(e.data.framesFor);if(e.data.err!=null)no?.(Error(e.data.err));else ok?.(e.data.list);return}if(e.data&&e.data.canRead){delete e.data.canRead;e.data.readFrames=read}try{if(e.data&&e.data.selfCheck){post({ok:await check(e.data.files)});return}if(typeof run!=='function')throw Error('The add-on has no run(input) function.');post({ok:await run(e.data)})}catch(x){post({err:String(x&&x.message||x),at:/^(Type|Reference|Range|Syntax)Error$/.test(x&&x.name)?+(/blob:[^\\s)]*?:(\\d+):\\d+/.exec(x.stack)||[])[1]||0:0})}})})();\n`;
function adRun(a, input, read = znAddonResult, tell = null) { // tell(part 0 to 1, text): what the add-on says while it works
  // resolves with checked results; .stop() ends it
  let w, fail; const { readFrames, ...data } = input; if (readFrames) data.canRead = true;
  const job = new Promise((res, rej) => {
    fail = rej;
    const url = URL.createObjectURL(new Blob([AD_PRE, a.code], { type: 'text/javascript' }));
    w = new Worker(url);
    URL.revokeObjectURL(url);
    w.onmessage = e => {
      if (readFrames && e.data && typeof e.data === 'object' && 'frames' in e.data) {
        const { frames: id, first, count, step, channel } = e.data;
        readFrames(first, count, { step, channel }).then(list => w.postMessage({ framesFor: id, list }, list.map(p => p.buffer)), x => w.postMessage({ framesFor: id, err: String(x?.message || x) })); return;
      }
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
    if (a.meta?.files) adData(a.meta).then(files => w.postMessage({ ...data, files }), rej); else w.postMessage(data);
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
  if (m.needs.pixels === 'frames' && h.nt < 2) return 'This needs a video or a time-lapse.';
  const big = adTooBig(m, h); if (big) return big;
  return '';
}
// Lines drawn with the Measure tool on this section (-1: on the projection) and time point, as they are saved (0.1 px).
const adPixels = (m, h) => m.needs.pixels === 'series' ? h.nt > 1 ? 'movie' : 'stack' : m.needs.pixels; // series: the time-lapse of this section, or the Z stack when there is one time point
const adTooBig = (m, h) => { const n = { stack: h.nz, movie: h.nt }[adPixels(m, h)] * h.nw * h.nx * h.ny * (h.planeBytes ? h.planeBytes / (h.nx * h.ny) : 4); return n > 1.5e9 ? 'This ' + (adPixels(m, h) === 'movie' ? 'recording' : 'stack') + ' is too large for an add-on (' + (n / 1e9).toFixed(1) + ' GB; up to 1.5 GB). Save a smaller part of it as TIFF first.' : ''; };
const adTime = h => { const f = pcFileTimes(h); return { values: f ? f.t.slice() : Array.from({ length: h.nt }, (_, i) => i), unit: f ? 's' : 'frames' }; };
async function adMovie(h, w, z) { const a = []; for (let t = 0; t < h.nt; t += 32) for (const p of await readSections(h, Array.from({ length: Math.min(32, h.nt - t) }, (_, i) => h.sec(w, z, t + i)))) a.push(adUpright(p, h)); return a; }
// needs.pixels "frames" (2.8.9): nothing is loaded before the start; the add-on asks for the frames it needs, by number and a few at a time,
// so a recording can be far larger than the memory. Works for videos and for every time-lapse.
const AD_FRAMES = 256e6;
const adFrames = (h, z) => async (first, count, o = {}) => {
  const step = o?.step ?? 1, ch = o?.channel ?? 'gray', whole = Number.isInteger, bytes = h.nx * h.ny * (h.readGray ? 1 : h.px.bytes);
  if (!whole(first) || !whole(count) || !whole(step) || first < 0 || count < 0 || step < 1) throw Error('readFrames(first, count) needs whole numbers from 0, and a step from 1.');
  if (ch !== 'gray' && !(whole(ch) && ch >= 0 && ch < h.nw)) throw Error('readFrames: there is no channel ' + ch + '. Give "gray" or a number from 0 to ' + (h.nw - 1) + '.');
  const list = []; for (let t = first; t < h.nt && list.length < count; t += step) list.push(t);
  if (list.length > 1 && list.length * bytes > AD_FRAMES) throw Error('readFrames: ' + list.length + ' frames at once are too many. Ask for up to ' + Math.max(1, Math.floor(AD_FRAMES / bytes)) + ' at a time.');
  if (h.readGray) return ch === 'gray' ? h.readGray(list) : h.readColor(list, ch);
  const get = async w => { const a = []; for (let i = 0; i < list.length; i += 32) for (const p of await readSections(h, list.slice(i, i + 32).map(t => h.sec(w, z, t)))) a.push(adUpright(p, h)); return a; };
  if (ch !== 'gray' || !h.rgb || h.nw < 3) return get(ch === 'gray' ? 0 : ch);
  const [R, G, B] = [await get(0), await get(1), await get(2)]; return R.map((r, i) => { const o = new r.constructor(r.length); for (let k = 0; k < o.length; k++) o[k] = Math.round((r[k] * 299 + G[i][k] * 587 + B[i][k] * 114) / 1000); return o; }); // ITU-R BT.601
};
const adLines = (marks, z, t) => marks.filter(k => k.type === 'line' && k.z === z && k.t === t).map((k, i) => ({ name: 'Line ' + (i + 1), x1: r1(k.x1), y1: r1(k.y1), x2: r1(k.x2), y2: r1(k.y2) }));
const adUpright = (p, h) => { if (!h.flipY) return p.slice(); const o = new p.constructor(p.length); for (let y = 0; y < h.ny; y++) o.set(p.subarray((h.ny - 1 - y) * h.nx, (h.ny - y) * h.nx), y * h.nx); return o; };
const adCommunity = a => a.source === 'list' && !!(a.meta.community ?? adShop().find(m => m.id === a.meta.id)?.community);
const adChecked = a => adCommunity(a) ? 'From the community, passes its own check' : a.source === 'open' && !a.code ? 'Passes its own check, not reviewed' : a.source === 'list' ? { independent: 'Checked against independent code', computed: 'Tested on computed images' }[a.meta.checked] || 'Unverified' : !AD_OWN.get(a.code) ? 'Unverified' : adFails(a) ? 'Its own check fails' : 'Passes its own check, not reviewed';
// An add-on that is not from the list: its check() runs on exactly this code before the first use, so an unfinished or edited one shows it by itself.
const AD_OWN = new Map(), adOwnRuns = new Map(), adFails = a => { const o = a.source !== 'list' && AD_OWN.get(a.code); return !!o && !(o.n && o.good === o.n); };
function adOwn(a) {
  if (a.source === 'list' || !a.meta.selfCheck) return Promise.resolve(); if (adOwnRuns.has(a.code)) return adOwnRuns.get(a.code);
  const job = adRun(a, { selfCheck: true }, znAddonCases), t = setTimeout(() => job.stop(), 20000), p = job.then(c => ({ good: c.filter(k => k.ok).length, n: c.length }), e => ({ good: 0, n: 0, error: e.message === 'Stopped' ? 'it took longer than 20 seconds' : e.message })).then(r => { clearTimeout(t); AD_OWN.set(a.code, r); });
  adOwnRuns.set(a.code, p); return p;
}
const adOwnText = a => { const o = AD_OWN.get(a.code); return !o || a.source === 'list' ? '' : o.error ? ' (' + o.error + ')' : ' (' + o.good + ' of ' + o.n + ' correct)'; };
function adBadge(a) { const t = adChecked(a), b = znNew('span', 'adBadge' + (adFails(a) ? ' bad' : t === 'Unverified' || a.source !== 'list' ? ' no' : ''), t); return b; }
async function adInput(m, params, at = S) { // at: the section, the time point and the projection
  const h = S.h, t = at.t, z = at.z, proj = at.proj, pc = at.pc || PC, need = m.needs, kind = adPixels(m, h), up = { nx: h.nx, ny: h.ny, flipY: false }, ws = S.ch.map((_, i) => i);
  if (need.traces && !await xpReady()) throw Error('The regions could not be measured.');
  const label = znUnique(RI.rois.map(r => r.name)), called = new Map(RI.rois.map((r, i) => [r, label[i]])); // regions of the same name stay apart
  const input = { params, image: { width: h.nx, height: h.ny, sections: h.nz, timePoints: h.nt, section: z + 1, timePoint: t + 1, projection: proj ? { mode: pc.mode, first: pc.z0 + 1, last: pc.z1 + 1 } : null, pixelSizeUm: h.dx > 0 ? [h.dx, h.dy || h.dx] : null, zStepUm: h.dz > 0 ? h.dz : null, channels: S.ch.map((c, i) => ({ name: chanDesc(c, i) })) }, pixels: [], regions: RI.rois.map(r => ({ name: called.get(r), background: !!r.bg, pixels: Int32Array.from(riPixels(r, riPose(r, t), up)) })), lines: adLines(A.marks, proj ? -1 : z, t) };
  Object.defineProperty(input, 'was', { value: { proj, rois: RI.rois.map(r => riToFile(r, true)), curves: need.traces ? riSettings() : null } }); // for the record: they can change while it runs
  if (kind === 'frame') for (const w of ws) input.pixels.push(adUpright(proj ? await projectSections(h, w, t, pc.mode, pc.z0, pc.z1) : (await readSections(h, [h.sec(w, z, t)]))[0], h));
  else if (kind === 'stack') for (const w of ws) { const a = []; for (let k = 0; k < h.nz; k++) a.push(adUpright((await readSections(h, [h.sec(w, k, t)]))[0], h)); input.pixels.push(a); }
  else if (kind === 'movie') for (const w of ws) { input.pixels.push(await adMovie(h, w, z)); if (S.h !== h) break; }
  if (kind === 'movie' || kind === 'frames') { input.time = adTime(h); input.image.projection = null; }
  if (kind === 'frames') input.readFrames = adFrames(h, z);
  znAddOptics(input.image, h); if (znUsesGpu(m)) input.graphicsCard = await znGpu();
  if (S.h !== h) throw Error('The image changed.');
  if (need.traces) { const res = RI.res, live = res.rois.filter(x => RI.rois.includes(x.r)); input.traces = { time: Array.from(res.times || Array.from({ length: res.nt }, (_, i) => i)), timeUnit: res.times ? 's' : 'frames', curves: live.flatMap(x => ws.map(w => ({ region: called.get(x.r), background: !!x.r.bg, channel: w, raw: Float64Array.from(x.F[w]), corrected: Float64Array.from(x.r.bg ? x.F[w] : riCorrected(x, w)), dff: x.r.bg ? null : Float64Array.from(riSeries(x, 'dff', w)) }))), stimuli: riEvents().map(e => ({ name: e.stimulus, concentration: e.conc, trial: e.trial, first: e.a, last: e.b, baseline: e.base, response: e.response })) }; }
  return input;
}
const adPlain = params => Object.fromEntries(Object.entries(params).map(([k, v]) => [k, v && typeof v === 'object' ? { name: v.name, sha256: v.sha256 } : v])); // a file that was chosen is named by its hash
// What the add-on got, for programs: with this and the raw file its run can be repeated (adReplay in zn_addon.js, used by the review).
const adSetup = (a, input, w) => ({ params: adPlain(input.params), whole: w || null, image: input.image, regions: input.was?.rois || [], lines: input.lines, measurement: input.was?.curves || null, projection: !!input.was?.proj });
const adShown = (q, params) => [q.when || []].flat().every(c => [c.is].flat().includes(params[c.key])); // one condition or several, each with one value or a list
function adRecord(a, input, r, w) {
  const m = a.meta, i = input.image, L = ['ZN Viewer ' + ZN_VERSION + ' - record of an add-on calculation', '', 'Add-on: ' + m.name + ' ' + m.version + ' (' + m.id + '), by ' + (m.author || 'unknown'), 'Obtained: ' + adFrom(a) + ', ' + a.added, 'SHA-256 of its code: ' + a.sha256, 'Purpose: ' + m.purpose, 'Verification: ' + adChecked(a) + adOwnText(a) + '. Stated by its author: ' + (m.tested || 'nothing')];
  if (m.cite) L.push('Please cite: ' + m.cite.replace(/\s+/g, ' ')); if (m.link) L.push('Page of the author: ' + m.link);
  L.push('Saved: ' + new Date().toString().replace(/ \(.*$/, ''), '', 'Source: ' + S.openNode.name + (S.h.np > 1 ? ' (position ' + (S.h.pos + 1) + ' of ' + S.h.np + ')' : ''), 'Image: ' + i.width + ' x ' + i.height + ' px, ' + (i.projection ? i.projection.mode + ' projection of sections ' + i.projection.first + '-' + i.projection.last : 'section ' + i.section + ' of ' + i.sections) + ', time point ' + i.timePoint + ' of ' + i.timePoints, 'Pixel size (um): ' + (i.pixelSizeUm ? i.pixelSizeUm.map(v => +v.toPrecision(6)).join(' x ') + pxNote(S.h) : 'not in the file'), 'Channels: ' + i.channels.map((c, k) => k + 1 + ' = ' + c.name).join('; '), 'Pixel values: ' + (S.h.steps?.length ? 'values of the file, which is a processed image (steps below)' : 'raw values from the file') + ', full resolution, no display adjustments.', ...znStepLines(S.h));
  if (w) L.push('Channels processed: ' + w.chs.map(c => i.channels[c].name).join('; ') + '. Each one was calculated by itself.' + (w.chs.length < i.channels.length ? ' The other channels keep their values in the new image.' : ''), ...(w.all ? ['Calculated for: ' + znWholeAllText(znWholeRest(m, S.h, input.was ? input.was.proj : S.proj)).toLowerCase() + '.'] : []));
  for (const q of m.inputs) if (w?.per?.[q.key]) L.push('Setting: ' + q.label + ' = ' + w.chs.map(c => i.channels[c].name + ': ' + w.per[q.key][c]).join('; ')); else if (adShown(q, input.params) && !(w && q.type === 'channel')) L.push('Setting: ' + q.label + ' = ' + (q.type === 'channel' ? 'channel ' + (input.params[q.key] + 1) + ' (' + i.channels[input.params[q.key]]?.name + ')' : q.type === 'file' ? input.params[q.key] ? input.params[q.key].name + ' (SHA-256 ' + input.params[q.key].sha256 + ')' : 'none' : (input.params[q.key] ?? 'left empty') + (input.was?.drawn?.includes(q.key) ? ' (measured on the image)' : '')));
  for (const f of m.files || []) L.push('File used: ' + f.name + ', ' + f.url + ' (SHA-256 ' + f.sha256 + ')');
  for (const u of r?.used || []) L.push('Calculated and used: ' + u.name + ' = ' + u.value);
  if (r?.notes.length) L.push('', 'Notes from the add-on:', ...r.notes.map(n => '  ' + n.replace(/\s+/g, ' ')), '');
  if (m.needs.traces) L.push('Curves were measured with: ' + JSON.stringify(input.was?.curves || riSettings()));
  L.push('', 'Regions: ' + (input.regions.length ? '' : 'none')); for (const o of input.was?.rois || RI.rois.map(r => riToFile(r, true))) L.push('  ' + JSON.stringify(o));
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
      const tests = [[c => names.test(c.name + ' ' + c.label), 'Suggested by its name'], [c => c.w >= 440 && c.w <= 475, 'Suggested by its wavelength'], [c => nearestColor(...rgbOf(c.color).map(v => v * 255)) === 'Blue' && (h.rgb || (h.kind === 'tiff' ? h.fileColors : c.name || c.w)), 'Suggested by its color']];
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
const adFmt = v => typeof v === 'number' ? Number.isFinite(v) ? Number.isInteger(v) ? String(v) : String(+v.toPrecision(5)) : '–' : String(v);
function adTable(t, max) { const box = znNew('div', 'adTable'), tb = znNew('table'), th = tb.createTHead().insertRow(), body = tb.createTBody(); for (const c of t.columns) th.append(znNew('th', '', c.replace(/_/g, ' '))); for (const q of t.rows.slice(0, max)) { const tr = body.insertRow(); for (const c of q) { const d = tr.insertCell(); d.textContent = adFmt(c); if (typeof c === 'number') d.className = 'n'; } } box.append(tb); box.znTable = t; return box; }
function adCanvas(m) { const c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const d = new ImageData(m.width, m.height); for (let i = 0, k = 0; k < d.data.length; k += 4) { d.data[k] = m.data[i++]; d.data[k + 1] = m.data[i++]; d.data[k + 2] = m.data[i++]; d.data[k + 3] = 255; } c.getContext('2d').putImageData(d, 0, 0); return c; }
function adSatNote(input, r) { // the same check as in a folder run (abSaturated)
  if (!input.pixels.length) return; const over = abSaturated(input).map((v, i) => v > 1 ? input.image.channels[i].name + ' (' + v.toFixed(v < 10 ? 1 : 0) + ' %)' : '').filter(Boolean);
  if (over.length) r.notes.unshift('Pixels at the detector limit: ' + over.join(', ') + '. Their true brightness is unknown, so intensities are too low there. Use a shorter exposure if you can.');
}
function adRegionRow(out, a, r, step) { // regions the add-on found: they go on the image only when the user wants them there
  let list; try { list = rgFromAddon(r, S.h); } catch (e) { out.append(znNew('p', 'stErr', e.message)); return; }
  const h = S.h, n = list.length, had = RI.rois.length, box = znNew('div', 'adBar adRegions'), set = (step?.settings || []).map(q => q[0] + ' = ' + q[1]).join(', ').slice(0, 300), from = 'add-on ' + a.meta.name + ' ' + a.meta.version + (set ? ' (' + set + ')' : '');
  box.append(znNew('b', '', n === 1 ? '1 region found' : n + ' regions found')); out.append(box); if (!n) return;
  const make = (id, text, replace) => { const b = znNew('button', replace ? '' : 'primary', text); b.type = 'button'; b.id = id; b.onclick = () => { if (S.h !== h || !rgReady()) return; const k = rgUse(list, { replace, from, mask: true, verb: 'Added' }); box.querySelectorAll('button').forEach(x => x.remove()); box.append(znNew('span', 'znHint', (k === 1 ? 'The region is' : 'The regions are') + ' on the image now, and can be moved, changed, deleted and measured like one you drew.')); }; box.append(b); };
  make('adUseRg', had ? 'Add to the ' + had + ' on this image' : 'Use as regions', false); if (had) make('adUseRgNew', 'Replace the ' + had + ' on this image', true);
}
function adShow(out, a, r, rec, step) {
  const base = (recOn() ? recBase() : xpBase(S.openNode)) + '_' + a.meta.id + '_', bar = (title, ...b) => { const d = znNew('div', 'adBar'); d.append(znNew('b', '', title), ...b); return d; }, btn = (t, f) => { const b = znNew('button', '', t); b.onclick = f; return b; }; out.replaceChildren(); if (adFails(a) && (!recOn() || r.tables.length || r.notes.length)) out.append(znNew('p', 'stErr adBad', 'The own check of this add-on fails' + adOwnText(a) + '. Its numbers can be wrong. Do not use them until this is solved.'));
  if (!recOn() && (r.labels || r.outlines)) adRegionRow(out, a, r, step);
  if (!recOn()) for (const m of r.stacks) znStackRow(out, a, m, rec, step, r.setup);
  const shots = () => {
    for (const m of r.images) {
      const c = adCanvas(m);
      out.append(bar(m.name, btn('Save PNG…', async () => { const name = base + adName(m.name) + '.png', src = recOn() ? recPaths()?.[0] : S.openNode.src.path, p = NATIVE ? await dvn.saveDialog({ title: 'Save picture', defaultPath: src ? dvn.join(dvn.dirname(src), name) : name, filters: [{ name: 'PNG picture', extensions: ['png'] }] }) : null; if (!p) return; const path = /\.png$/i.test(p) ? p : p + '.png'; try { await pvRecord(path, rec, { addon: a, data: r.setup }); await dvn.writeBytes(path, new Uint8Array(await (await new Promise(f => c.toBlob(f))).arrayBuffer())); toastOk('Saved ' + dvn.basename(path)); } catch (e) { toast('Could not save: ' + e.message); } })), c);
    }
  };
  const table = t => {
    const csv = () => '\uFEFF' + [t.columns, ...t.rows].map(q => q.map(xpCell).join(',')).join('\r\n') + '\r\n', box = adTable(t, 200);
    out.append(bar(t.name + (t.rows.length > 200 ? ' (first 200 of ' + t.rows.length + ')' : ''), ...[false, true].map(full => btn(full ? 'Copy with settings' : 'Copy', async () => { try { await pvCopyTable([t.columns, ...t.rows], rec, full, { addon: a, data: r.setup }); } catch (e) { toast('Copy failed: ' + e.message); } })), btn('Save table…', () => znSaveText(base + adName(t.name) + '.csv', csv(), rec, 'Save table', a, r.setup))), box);
  }, long = t => t.rows.length > 12; // long tables come after the plots and pictures
  if (r.notes.length) { const ul = znNew('ul', 'qcList'); for (const n of r.notes) ul.append(znNew('li', '', n)); out.append(ul); } // before the numbers: what they leave out
  if (r.stacks.length) shots(); // before and after come first
  r.tables.filter(t => !long(t)).forEach(table);
  if (!r.stacks.length) shots();
  for (const p of r.plots) {
    const svg = (dark, card) => znSvgPlot([{ title: card ? '' : p.title, series: p.series.map((s, i) => ({ ...s, color: PLOT_COL[i % PLOT_COL.length], points: p.kind === 'points', width: 1.6, alpha: p.kind === 'points' ? 0.35 : 1 })) }], { w: card ? 320 : 460, h: card ? 180 : 280, xLabel: p.xLabel, yLabel: p.yLabel, dark }), im = znNew('img'); (im.znDraw = () => { im.src = znSvgUrl(svg(lookTheme() !== 'light', true)); })(); im.alt = p.title;
    const key = znNew('div', 'adKey'); if (p.series.length > 1) p.series.forEach((s, i) => { const k = znNew('span', '', s.name); k.style.borderColor = PLOT_COL[i % PLOT_COL.length]; key.append(k); }); out.append(bar(p.title || 'Plot', btn('Save plot…', () => znSavePlot(base + adName(p.title || 'plot'), svg(false), rec, a, r.setup))), im, key);
  }
  r.tables.filter(long).forEach(table);
}
function adLink(text, url) { const b = znNew('button', 'adLink', text); b.type = 'button'; b.title = url; b.onclick = () => NATIVE ? dvn.web(url).catch(e => toast(e.message)) : window.open(url); return b; }

/* ---------- built-in functions that can be found by describing the task ---------- */
function adGo(ws, id, open) { // show the place in the program
  if (ws && !wsShown(ws)) ws = 'all';
  const at = document.getElementById(id); if (ws && WS.now !== ws && (WS.now !== 'all' || at && fnHidden(at))) wsApply(ws); /* Image keeps what it shows itself */ if ($('#main').classList.contains('noR')) $('#bRightPanel').click();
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
  ['Theme and size of text', 'Dark or light, accent color, size of the interface, and the look of curves and region labels.', 'appearance look theme dark light mode color font bigger text interface size settings preferences label', () => lookOpen(), h => true],
  ['Measure a distance', 'Drag a line; its length is shown in µm.', 'distance length measure ruler line size scale straight line set scale', () => adGo('tracking', 'annTools'), h => true],
  ['Project a stack', 'Maximum or average of chosen sections.', 'projection maximum average mip z stack flatten z project', () => adGo('tracking', 'projBtns'), h => h.nz > 1],
  ['Show channels side by side', 'One panel for each channel and one for the merge. All zoom and move together.', 'channels panels side by side merge figure split channels montage split view zen', () => adGo('tracking', 'pnOn'), h => h.nw > 1],
  ['Save a movie', 'MP4 or AVI of time points or sections, with a time stamp and scale bar.', 'movie video mp4 avi save export animation', () => { $('#bFile').click(); setTimeout(() => $('#fileMenu [data-m=movie]').classList.add('znFlash')); setTimeout(() => $('#fileMenu [data-m=movie]').classList.remove('znFlash'), 2600); }, h => h.nt > 1],
  ['Save a figure or TIFF', 'Pictures with scale bar, or raw data for Fiji.', 'save export tiff png picture figure fiji imagej scale bar crop hyperstack flatten', () => $('#bSave').click(), h => true],
  ['Hash check', 'Drop raw files and exports: see which raw file a result was made from, with which settings, and whether anything has changed.', 'verify find record how was it made settings history check hash fingerprint sha256 checksum integrity changed unchanged original raw data tampered fraud reproducible provenance', () => hcGo(), () => NATIVE],
  ['Export a whole folder', 'Measure every image that has saved regions and write combined tables.', 'batch folder many files export csv all combined', () => adGo('calcium', 'xpAll'), h => h.nt > 1],
  ['Run an add-on on a folder', 'Open the add-on, choose its settings, then Run on a folder. One table for all images, with animal and group from a sample table.', 'batch folder many images files add-on all group animal treatment still', () => { const a = AD.list[0]; if (a) adOpen(a); else { toast('Get an add-on first.'); adFind(); } }, h => true],
  ['Adjust brightness and contrast', 'Changes the look only, never the numbers.', 'brightness contrast display scaling color lut b&c window level gamma hex color code', () => adGo('', 'dispSec'), h => true],
  ...(NATIVE ? [['Gel or blot figure', 'Straighten and crop a DNA or protein gel, name the lanes and label the marker.', 'gel electrophoresis agarose western blot sds page ladder marker band lane dna protein label figure', () => gelOpen(), h => h.nt === 1 && h.nz === 1], ['Measure gel bands', 'Find the bands of a gel or blot, take away the background and compare their intensity between lanes.', 'densitometry band intensity density quantify quantification gray value western blot loading control relative expression gel protein dna volume imagej', () => gelBands(), h => h.nt === 1 && h.nz === 1]] : []),
  ...(NATIVE ? [['Figure from several images', 'One row for each image, one column for each channel, with enlarged areas and scale bars. Saves an editable PowerPoint slide.', 'figure panel panels montage several images rows columns merge inset enlarged zoom scale bar powerpoint pptx publication paper layout', () => { wsPick('fig'); }, h => h.nw > 1]] : []),
  ['Electrode recordings', 'Open recordings of pCLAMP, HEKA, WinWCP, Spike2, Igor, AxoGraph, Intan and others, see channels and repeats together, count spikes or measure currents.', 'electrode electrophysiology recording ephys patch clamp voltage current spike spikes tip sensillum oocyte tevc abf axon pclamp heka wcp spike2 igor axograph intan nwb trace sweep', () => { wsPick('rec'); if ($('#main').classList.contains('noR')) $('#bRightPanel').click(); }, () => false]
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

/* ---------- add-ons in the list of functions ---------- */
async function adRemove(a) { // true when it is gone
  if (a.source === 'folder') { if (!confirm('Move "' + a.file + '" to the Trash?')) return false; await dvn.addonFiles('remove', a.file); await adFolder(); return true; }
  if (a.source !== 'list' && !confirm('Remove "' + a.meta.name + '"? It was added by hand; keep a copy of its file if you need it again.')) return false;
  AD.list = AD.list.filter(x => x !== a); adStore(); adKeepFiles(); return true;
}
function adUI() { wsTabs(); } // they are listed under + Functions
(function () {
  adUI();
  const w = znNew('button', 'big', 'What can I do here?'); w.onclick = () => adFind(); $('#welcome .btns').append(w);
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k' && !XP.busy) { e.preventDefault(); adFind(); } });
})();
