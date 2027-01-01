/* ================= the tabs of the settings panel (2.8.9): open several functions, close what is not needed =================
   Image is always there. "+ Functions" lists everything else, built in or added, by what it is for. What suits a file opens
   with it and leaves with it; what the user opened stays until it is closed. */
var FT = { q: '', auto: [], from: 'all' }; // from: the tab that was open before the list
const FT_IN = { // built-in functions: field and words to find them by
  calcium: ['activity', 'dff df/f trace curve stimulus response regions roi neuron'], tracking: ['activity', 'follow moving cell track distance speed swim'], '3d': ['show', 'confocal stack volume rotate segment objects'],
  fig: ['show', 'panel scale bar publication powerpoint montage'], gel: ['intensity', 'western blot band lane dna protein ladder'], rec: ['recordings', 'electrode spike current voltage patch oocyte'], hash: ['files', 'integrity record verify sha256 changed original fingerprint']
};
const ftOpen = () => { const l = store.get('tabs'); return Array.isArray(l) ? l : wsOwn().map(w => w.id); }; // opened by the user, also after a restart
const ftShown = () => ['all', ...new Set([...FT.auto, ...ftOpen()])].filter(k => WS_DEF[k]);
const ftNo = () => store.get('tabsNo', []) || []; // suggestions the user closed, per kind of file
const ftKind = id => S.openNode && S.h ? wsKind(S.openNode, S.h) + ' ' + id : '';
function ftAdd(id) { // a tab opened by the user
  if (id === 'all' || id === 'adds' || !WS_DEF[id]) return; const k = ftKind(id); if (ftNo().includes(k)) store.set('tabsNo', ftNo().filter(x => x !== k)); if (!FT.auto.includes(id) && !ftOpen().includes(id)) store.set('tabs', [...ftOpen(), id]);
}
function ftClose(id) { // only the tab; the function, its settings and results stay
  const l = ftShown(), at = l.indexOf(id); if (at < 1) return; const k = ftKind(id); if (FT.auto.includes(id) && k && !ftNo().includes(k)) store.set('tabsNo', [...ftNo(), k].slice(-200));
  FT.auto = FT.auto.filter(x => x !== id); store.set('tabs', ftOpen().filter(x => x !== id)); if (WS.now === id) wsPick(l[at - 1]); wsTabs();
}
function ftFile(node, h) { // a file was opened: close what only suited the last one, open what suits this one, and say which is in front
  const no = ftNo(), kind = wsKind(node, h) + ' ', front = wsGuess(node, h), fits = ftFits(h).filter(id => !no.includes(kind + id)); FT.auto = [...new Set([...(front === 'all' ? [] : [front]), ...fits])].slice(0, 2); return front;
}
function ftFits(h) { // at most two, from what the file holds
  const l = h.video ? ['a_animal-tracking'] : h.nt > 1 ? ['calcium', 'tracking'] : h.nz > 1 ? ['3d', 'a_sharpen-stack'] : h.nw > 1 && !h.rgb ? ['a_colocalization', 'a_nuclear-cytoplasmic-ratio'] : ['a_count-spots', 'a_object-shapes']; return l.filter(k => WS_DEF[k]);
}
function ftTabs(box) { // the row itself
  const make = k => {
    const d = WS_DEF[k], t = znNew('span', 'ftTab'), b = znNew('button', '', d.name); b.type = 'button'; b.dataset.ws = k; if (d.own) b.dataset.own = ''; b.title = (d.tool || d.own ? d.name + '. ' : '') + d.tip + (/\.$/.test(d.tip) ? '' : '.') + ' The choice is remembered for this file and similar files.'; b.onclick = () => { wsPick(k); b.blur(); }; t.append(b); if (k === 'all') return t;
    const x = znNew('button', 'ftX'); x.innerHTML = '<svg viewBox="0 0 8 8" aria-hidden="true"><path d="M.7.7l6.6 6.6M7.3.7L.7 7.3"/></svg>'; x.type = 'button'; x.title = 'Close this tab. Its settings and results stay.'; x.setAttribute('aria-label', 'Close ' + d.name); x.onclick = () => ftClose(k); t.append(x); t.onauxclick = e => { if (e.button === 1) ftClose(k); }; return t;
  };
  const add = znNew('button', '', '+'); add.append(znNew('span', '', 'Functions')); add.id = 'wsPlus'; add.type = 'button'; add.dataset.ws = 'adds'; add.title = 'Everything ZN Viewer can do: choose from the list, or say what you want to do (Ctrl+K)'; add.setAttribute('aria-label', 'Functions'); add.onclick = () => { add.blur(); adFind(); }; box.dataset.row = ftShown().join(); box.replaceChildren(...ftShown().map(make), add);
  add.classList.toggle('short', box.children.length > 2 && add.offsetTop > box.firstChild.offsetTop + 8); // no room in the line: only the +
}

/* ---------- the list, which is also the search ---------- */
const FT_FIELDS = () => ({ show: 'Look and present', ...ZN_FIELDS, files: 'Check files', own: 'Your own tabs' });
function ftWhy(id, a) { // what the open image lacks for good; regions and lines can still be drawn
  const h = S.h, n = (a?.meta || a)?.needs; if (!h || n?.recording || /^(fig|gel|rec|hash|u\d+)$/.test(id)) return ''; if (id === '3d' || n?.pixels === 'stack') return h.nz > 1 ? '' : 'Needs a Z stack';
  if (/^(calcium|tracking)$/.test(id) || n?.traces || n?.pixels === 'movie') return h.nt > 1 ? '' : 'Needs a time series'; if (n?.pixels === 'frames') return h.nt > 1 ? '' : 'Needs a video or a time-lapse'; return n && h.nw < n.channels ? 'Needs ' + n.channels + ' channels' : '';
}
function ftAll() { // what has a tab, single functions, and add-ons that can still be added
  const mine = new Set(AD.list.map(a => a.meta.id)), shop = adShop(), tab = (id, name, purpose, field, keywords, more) => ({ id, name, purpose, field, keywords, kind: 'tab', why: ftWhy(id, more?.a), ...more });
  return [...Object.keys(FT_IN).filter(k => WS_DEF[k]).map(k => tab(k, WS_DEF[k].name, WS_DEF[k].tip, FT_IN[k][0], [FT_IN[k][1]])),
    ...AD.list.map(a => tab('a_' + a.meta.id, a.meta.name, a.meta.purpose, a.meta.field || shop.find(x => x.id === a.meta.id)?.field || 'other', a.meta.keywords || [], { a, update: adUpdateOf(a) })), ...wsOwn().map(w => tab(w.id, w.name, 'Your own tab', 'own', [])),
    ...AD_BUILTIN.map(i => ({ ...i, id: '', kind: 'step', step: i, why: !S.h || i.fits(S.h) ? '' : 'Not for the image that is open now' })), ...shop.filter(m => !mine.has(m.id)).map(m => ({ ...m, id: 'a_' + m.id, get: m.id, kind: 'online', why: ftWhy('', m) }))];
}
function ftPick(i) {
  FT.q = ''; if (i.kind === 'step') { wsApply(ftShown().includes(FT.from) ? FT.from : 'all'); i.step.go(); return; } // back to the tab where one was, then to the place
  if (i.a?.meta.needs.recording) { recUse(i.a.meta.id); return; } if (i.a) { ftAdd(i.id); adOpen(i.a); return; } ftAdd(i.id); wsPick(i.id);
}
function adFind(start) { // Ctrl+K, the start page, Back from the source code
  if ($('#znDialog')) return; if ($('#main').classList.contains('noR')) $('#bRightPanel').click(); if (WS.now !== 'adds') wsPick('adds'); if (start != null) { FT.q = $('#fdQ').value = start; $('#toolSec').ftAgain(); } $('#fdQ').focus(); $('#fdQ').select();
}
function ftSearch(w, all) { // [title, items]: what matches, what is related, and what is known to be missing
  const s = [...all.filter(i => i.kind !== 'tab' || i.a), ...AD_GAPS].map(i => { const e = znFindScore(w, i), l = langScore(w, i), f = l && l.score > e.score ? l : e; i.full = f.full; return [f.score * (i.why ? .6 : 1), i]; }).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]), top = s[0]?.[0] || 0;
  let show = s.filter(x => x[0] >= top * .25).slice(0, 7).map(x => x[1]); const gap = show.find(i => i.kind === 'gap'), said = gap && !show.some(i => i.kind !== 'gap' && i.full) && (gap.full || gap === show[0]); show = show.filter(i => i.kind !== 'gap');
  const q = w.toLowerCase(), tabs = all.filter(i => i.kind === 'tab' && !i.a && [i.name, tr(i.name) || ''].some(n => n.toLowerCase().startsWith(q))), best = said ? [] : show.filter(i => i.full), rel = show.filter(i => !best.includes(i));
  return [['Tabs', tabs], ['Not available yet', said ? [gap] : []], ['Matches', best], ['Related: check that it means what you need', rel]].filter(x => x[1].length);
}
function ftRow(i, c) {
  const r = znNew('div', 'fdRow ftRow' + (i.why ? ' dim' : '')), b = znNew('button', 'fdText ftName'), own = /^u\d+$/.test(i.id || ''), say = i.kind === 'gap' ? '' : i.kind === 'step' ? srcTag(SRC_BUILTIN[i.name].checked) : i.a || i.get ? adChecked(i.a || { source: 'list', meta: i }) : '', btn = (cls, text, tip, f) => { const x = znNew('button', cls, text); x.type = 'button'; x.title = tip; x.onclick = async () => { c.fail(''); x.disabled = true; try { await f(); } catch (e) { c.fail(e); } x.disabled = false; }; r.append(x); return x; };
  if (i.id) r.dataset.id = i.id; b.type = 'button'; b.title = i.purpose + (say ? ' Verification: ' + say : ''); b.append(znNew('b', '', i.name), znNew('span', '', i.purpose)); if (i.why) b.append(znNew('span', 'ftWhy', i.why)); r.append(b);
  const get = async () => { await adInstall(i.get); c.again(); }; b.onclick = i.kind === 'gap' ? c.ask : i.get ? () => r.querySelector('.ftGet').click() : () => ftPick(i);
  if (i.kind === 'step' || i.a) { const x = srcButton(i.a || i.step, () => adFind()); x.textContent = '</>'; x.setAttribute('aria-label', 'Source code'); x.classList.add('ftMore'); r.append(x); }
  if (i.get) { const x = btn('ftMore', '</>', 'Reads the code from GitHub and shows it. Nothing is installed.', async () => { const a = await adFetch(i.get); srcOpen(a, () => adFind()); }); x.dataset.src = ''; x.setAttribute('aria-label', 'Source code'); btn('ftGet', 'Get', 'Downloads this add-on from the ZN Viewer page on GitHub', get); }
  if (i.update) btn('', 'Update', 'Version ' + i.update.version + ' is available', async () => { await adUpdate(i.a); c.again(); });
  if (own || i.a) btn('ftMore adDel', own ? 'Delete' : 'Remove', own ? 'Delete this tab. Images, regions and settings stay.' : 'Remove this add-on from ZN Viewer. Results already saved stay.', async () => { if (!own) await adRemove(i.a); else if (confirm('Delete the tab "' + i.name + '"? Images, regions and settings stay.')) wsRemove(i.id); c.again(); }); return r;
}
function ftList(sec) { // the page behind + Functions
  if (sec.querySelector('#fdQ')) { sec.ftAgain(); return; } FT.q = '';
  const s = znNew('input'), box = znNew('div', 'fdList'), err = znNew('p', 'stErr'), btn = (id, text, tip, f, cls = '') => { const b = znNew('button', cls, text); b.id = id; b.type = 'button'; b.title = tip; b.onclick = f; return b; }, ai = ftAi(e => c.fail(e)), rows = l => l.map(i => ftRow(i, c)), byWhy = (a, b) => !!a.why - !!b.why; err.hidden = true;
  const c = { fail: e => { err.textContent = e ? typeof e === 'string' ? e : adErr(e) : ''; err.hidden = !e; }, ask: () => ai.ask(), again: () => {
    const q = FT.q.trim(), all = ftAll(), out = [], fold = (key, title, l) => { if (!l.length) return; const d = znNew('details', 'ftFold'); d.open = !!FT[key]; d.append(znNew('summary', '', title), ...rows(l.sort(byWhy))); d.ontoggle = () => { FT[key] = d.open; }; out.push(d); };
    if (q) { const l = ftSearch(q, all); for (const [t, x] of l) out.push(znNew('h4', '', t), ...rows(x)); if (!l.length) out.push(znNew('p', 'znHint', 'Nothing here matches. Try other words, or let your own AI write it.')); }
    else { for (const [t, l] of Object.entries(FT_FIELDS()).map(([k, t]) => [t, all.filter(i => i.kind === 'tab' && i.field === k).sort(byWhy)]).filter(x => x[1].length).sort((a, b) => a[1].every(i => i.why) - b[1].every(i => i.why))) out.push(znNew('h4', '', t), ...rows(l)); // what cannot work on this file comes last
      fold('steps', 'Single functions', all.filter(i => i.kind === 'step')); fold('more', 'Can be added', all.filter(i => i.kind === 'online')); }
    box.replaceChildren(...out); } };
  sec.ftAgain = c.again; s.type = 'search'; s.id = 'fdQ'; s.spellcheck = false; s.placeholder = 'What do you want to do?'; s.title = 'For example: compare two channels, count spots, average trials'; s.setAttribute('aria-label', 'What do you want to do?'); s.oninput = () => { FT.q = s.value; c.fail(''); c.again(); };
  s.onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') return; e.stopPropagation(); if (e.key === 'Enter' && s.value.trim()) box.querySelector('.ftName')?.click(); if (e.key === 'Escape') { e.preventDefault(); if (s.value) { s.value = ''; s.oninput(); } else wsPick(ftShown().includes(FT.from) ? FT.from : 'all'); } };
  const more = znNew('div', 'btns'), own = znNew('div', 'lyOwn'), name = znNew('input');
  if (NATIVE) more.append(btn('wsGet', 'Get add-ons…', 'Browse, update and remove add-ons, or add one from a link or a file', () => shopOpen()), btn('wsWrite', 'Write an add-on…', 'Write or change an add-on here', () => adEdit()));
  else more.append(btn('fdFile', 'Open add-on file…', 'Add an add-on saved on this computer (.js)', () => { const f = znNew('input'); f.type = 'file'; f.accept = '.js,.txt'; f.hidden = true; f.onchange = async () => { const t = await f.files[0].text(); f.remove(); ai.add(t, 'file'); }; sec.append(f); f.click(); }));
  name.id = 'wsName'; name.maxLength = 14; name.placeholder = 'New tab, e.g. Staining'; name.setAttribute('aria-label', 'Name of the new tab'); const mk = btn('wsMake', 'Create', 'A tab that starts like Image. Customize changes what it shows.', () => { const n = name.value.trim(); if (!n) { name.focus(); return; } try { wsAdd(n); } catch (e) { c.fail(e); } });
  name.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') mk.click(); }; own.append(name, mk); c.again(); sec.replaceChildren(s, err, box, ai, znNew('h4', '', 'Add'), more, own, btn('fdIdea', 'Suggest a function', 'Opens GitHub in your browser', () => NATIVE ? dvn.web(AD_WEB + '/issues/new/choose').catch(c.fail) : window.open(AD_WEB), 'adLink'));
  if (NATIVE) adFolder().then(() => { if (AD.bad.length) c.fail('Left out from your add-on folder: ' + AD.bad.join(' ')); }).catch(c.fail);
}
function ftAi(fail) { // a request for the user's own AI, and its answer
  const d = znNew('details', 'ftFold fdAi'), q = i => d.querySelector(i); d.innerHTML = '<summary>Not here? Ask your own AI</summary><span>Copy the request into the AI you use. It says what you typed above, describes the image (no file names, no pixels) and explains the add-on format. Paste the answer back here.</span><div class="btns"><button type="button" id="fdAsk" title="Copies text only; nothing is sent anywhere">1. Copy request</button><button type="button" id="fdPaste" title="Add the code your AI wrote">2. Paste add-on…</button></div><textarea id="fdCode" hidden spellcheck="false" placeholder="Paste the whole JavaScript file here"></textarea><div id="fdCodeRow" hidden><button type="button" id="fdAdd" class="primary">Add</button><span class="znHint">Read what it does and test it on an image whose answer you know. An add-on cannot open files, go online or change your data, but it can calculate wrongly.</span></div><div class="btns"><button type="button" id="fdReview" title="Copies the settings, data checks and response table, with region and stimulus names, so your AI can look for problems">Copy my analysis for a check</button></div>';
  d.ask = () => { d.open = true; if (!FT.q.trim()) { fail('First type above what you want to do.'); $('#fdQ').focus(); return; } fail(''); adCopy(adAskText(FT.q), 'Copied. Paste it into your AI, then come back with its answer.'); }; d.add = async (code, src) => { fail(''); try { const f = /```(?:js|javascript)?\s*\n([\s\S]*?ZN-ADDON[\s\S]*?)\n```/.exec(code), a = await adAdd((f ? f[1] : code).trim() + '\n', src); if (a) adOpen(a); } catch (e) { fail(e); } };
  q('#fdAsk').onclick = d.ask; q('#fdReview').onclick = () => adCopy(adReviewText(), 'Copied: settings and results as text. Paste it into your AI.'); q('#fdPaste').onclick = () => { d.open = true; const on = q('#fdCode').hidden; q('#fdCode').hidden = q('#fdCodeRow').hidden = !on; if (on) q('#fdCode').focus(); }; q('#fdAdd').onclick = () => d.add(q('#fdCode').value, 'ai'); q('#fdCode').onkeydown = e => e.stopPropagation(); return d;
}
