/* ================= the Add-ons window: browse, update, add from a link, large files, sharing, the user's own AI (2.8.8) ================= */
const adFrom = a => adSource[a.source] + (a.from ? ' (' + a.from + ')' : ''); // where it came from, for the records
const adLowApp = m => m.app && adHigher(m.app, ZN_VERSION.split('-')[0]) ? 'This add-on needs ZN Viewer ' + m.app + ' or newer. This is ' + ZN_VERSION + '. See Check for updates in the File menu.' : '';
const adMB = n => n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' kB' : n < 1e9 ? Math.round(n / 1e6) + ' MB' : (n / 1e9).toFixed(1) + ' GB';
const adAuthor = m => m.author || 'unknown';

/* ---- an add-on's own translations: used only where the language pack has no text ---- */
const AD_TEXT = { map: new Map() };
function adTexts() {
  const p = LANG.pack, t = AD_TEXT; if (t.pack === p && t.list === AD.list && t.web === AD.online) return t.map;
  Object.assign(t, { pack: p, list: AD.list, web: AD.online, map: new Map() }); if (!p) return t.map;
  for (const m of [...adShop(), ...AD.list.map(a => a.meta)]) for (const [k, v] of Object.entries(m.translations?.[p.id] || {})) t.map.set(langPlain(k), v);
  LANG.cache.clear(); return t.map;
}

/* ---- large files ---- */
async function adData(m) { // what run(input) gets as input.files; read again for every run, so that no memory is kept
  if (!m.files) return null; const have = await dvn.addonData('have', m.files), no = m.files.filter((f, i) => !have[i]);
  if (no.length) throw Error('A file of this add-on is not on this computer yet: ' + no.map(f => f.name).join(', ') + '. Open the add-on and click Download.');
  const out = {}; for (const f of m.files) out[f.name] = new Uint8Array(await dvn.addonData('read', f)); return out;
}
const adKeepFiles = () => { if (NATIVE) dvn.addonData('keep', AD.list.flatMap(a => (a.meta.files || []).map(f => f.sha256))).catch(() => {}); };
async function adFilesRow(box, m, done) { // in the window of an add-on: what it still needs, and from where
  const have = await dvn.addonData('have', m.files), no = m.files.filter((f, i) => !have[i]); box.replaceChildren(); if (!no.length) { done(true); return; } done(false);
  const b = znNew('button', 'primary', 'Download'), bar = znNew('progress'), err = znNew('p', 'stErr'); b.type = 'button'; b.id = 'adGet'; bar.max = 1; bar.hidden = err.hidden = true; let going = false;
  box.append(znNew('p', '', 'This add-on needs ' + (no.length === 1 ? 'one more file' : no.length + ' more files') + ' (' + adMB(no.reduce((s, f) => s + f.bytes, 0)) + '), once:'), ...no.map(f => { const p = znNew('p', 'znHint', f.name + ', ' + adMB(f.bytes) + ', from ' + new URL(f.url).hostname + (f.what ? '. ' + f.what : '')); p.title = f.url; return p; }), b, ...no.map(f => { const k = znNew('button', '', no.length > 1 ? 'I have ' + f.name + '…' : 'I have this file…'); k.type = 'button'; k.className = 'adHave'; k.title = 'Choose it on this computer, for example when somebody gave it to you. It is used only when its checksum fits.'; k.onclick = async () => { err.hidden = true; try { if (await dvn.addonData('take', f) && box.isConnected) await adFilesRow(box, m, done); } catch (e) { err.textContent = adErr(e); err.hidden = false; } }; return k; }), bar, err);
  b.onclick = async () => {
    if (going) { dvn.addonData('stop'); return; } going = true; b.textContent = 'Stop'; err.hidden = true; bar.hidden = false; const all = no.reduce((s, f) => s + f.bytes, 0); let before = 0;
    AD.at = x => { bar.value = (before + x.got) / all; }; try { for (const f of no) { await dvn.addonData('load', f); before += f.bytes; } if (box.isConnected) await adFilesRow(box, m, done); }
    catch (e) { err.textContent = netWords(e); err.hidden = false; bar.hidden = true; b.textContent = 'Download'; } finally { AD.at = null; going = false; }
  };
}
if (NATIVE) dvn.onAddonData(x => AD.at?.(x));

/* ---- "Community, not reviewed": what passed the automatic check on GitHub and nobody has read yet (dev/addon_open.js) ---- */
AD.open = null; AD.goneOpen = store.get('adGoneOpen', []) || []; // open: null until the user has asked for it
const adOpenList = () => (AD.open || []).filter(m => !adShop().some(x => x.id === m.id)), adPost = m => AD_WEB + '/issues/' + m.issue;
function adOpenNext(a) { // a reader has approved it: the reviewed copy. Otherwise a newer one of the same list
  const l = adShop().find(m => m.id === a.meta.id); if (l) return l.community && !adHigher(a.meta.version, l.version) ? l : undefined;
  return (AD.open || []).find(m => m.id === a.meta.id && (adHigher(m.version, a.meta.version) || m.version === a.meta.version && m.sha256 !== a.sha256));
}
async function adOpenLook() {
  const all = JSON.parse((await dvn.addonOpen()).text), ok = m => m && m.api === 1 && /^[a-z0-9-]+$/.test(m.id) && m.needs && typeof m.name === 'string' && Number.isInteger(m.issue);
  AD.goneOpen = (Array.isArray(all.withdrawn) ? all.withdrawn : []).filter(w => w && typeof w.id === 'string' && typeof w.why === 'string'); store.set('adGoneOpen', AD.goneOpen); AD.open = (Array.isArray(all.addons) ? all.addons : []).filter(ok).map(m => ({ ...m, open: true, community: true, checked: '' }));
}
async function adOpenFetch(id) { // the list is read again, so that one taken off in the meantime is not installed
  await adOpenLook(); const m = AD.open.find(x => x.id === id); if (!m) throw Error('This add-on is not on the list any more'); const f = await dvn.addonOpen(id); if (f.sha256 !== m.sha256) throw Error('The download does not match the published checksum, so it was not used. Try again in a few minutes.');
  return { code: f.text, source: 'open', from: adPost(m), sha256: f.sha256, meta: znAddonMeta(f.text) };
}
async function adOpenInstall(id) { const f = await adOpenFetch(id), a = await adAdd(f.code, 'open', f.from); if (a) toastOk('Added ' + a.meta.name + ' ' + a.meta.version); return a; }
const adGet = m => m.open ? adOpenInstall(m.id) : adInstall(m.id), adRead = m => m.open ? adOpenFetch(m.id) : adFetch(m.id);

/* ---- updates ---- */
AD.gone = store.get('adGone', []) || []; // versions that were withdrawn because of a fault, as last read
const adGone = a => ['list', 'open'].includes(a.source) && (a.source === 'open' ? AD.goneOpen : AD.gone.length ? AD.gone : AD_CATALOG.withdrawn || []).find(w => w.id === a.meta.id && (w.sha256 === a.sha256 || Array.isArray(w.sha256) && w.sha256.includes(a.sha256) || w.below && adHigher(w.below, a.meta.version)))?.why || '';
const adOther = a => { const n = adUpdateOf(a), s = n?.numbersSince; return !!s && adHigher(s, a.meta.version); }; // the newer version gives other numbers
const adAsk = a => !adOther(a) || confirm('Version ' + adUpdateOf(a).version + ' of ' + a.meta.name + ' can give other numbers than your version ' + a.meta.version + '.\n' + (adUpdateOf(a).changes || '') + '\nUse one version for all images of a study. Update?');
const adNewer = () => AD.list.filter(a => !!adUpdateOf(a) && !adLowApp(adUpdateOf(a)));
async function shopLook(links) { // reads the list, and with links also the add-ons that came from an address
  const f = await dvn.addon(); if (f.bundled && !f.preview) throw Error('GitHub cannot be reached. The add-ons that came with this version can still be added.');
  const all = JSON.parse(f.text); AD.gone = Array.isArray(all.withdrawn) ? all.withdrawn.filter(w => w && typeof w.id === 'string' && typeof w.why === 'string') : []; store.set('adGone', AD.gone);
  AD.online = all.addons.filter(a => a.api === 1 && /^[a-z0-9-]+$/.test(a.id) && a.needs && a.name); AD.links ||= {}; const bad = [];
  if (links || AD.open || AD.list.some(a => a.source === 'open')) try { await adOpenLook(); } catch (e) { bad.push('Community: ' + netWords(e)); }
  if (links) for (const a of AD.list.filter(a => a.source === 'web' && a.from)) try { const [n] = await dvn.addonLink(a.from), m = znAddonMeta(n.text); if (m.id !== a.meta.id) throw Error('it is another add-on now'); if (n.sha256 !== a.sha256) AD.links[m.id] = { ...m, code: n.text, sha256: n.sha256 }; else delete AD.links[m.id]; } catch (e) { bad.push(a.meta.name + ': ' + netWords(e)); }
  shopBadge(); return bad;
}
const shopBadge = () => upBadge(); // one button for the program and the add-ons: src/zn_update.js
async function adUpdateAll() { const bad = []; for (const a of adNewer().filter(a => !adOther(a))) try { await adUpdate(a); } catch (e) { bad.push(a.meta.name + ': ' + netWords(e)); } if (bad.length) throw Error(bad.join(' ')); }
async function adUpdate(a) { // to the newer version of the same source
  const n = adUpdateOf(a); if (!n || !adAsk(a)) return a; if (a.source === 'web') { const x = await adAdd(n.code, 'web', a.from); delete AD.links[a.meta.id]; shopBadge(); return x; } const x = await adGet(n); shopBadge(); return x;
}

/* ---- the page of one add-on: what it does, and who made it ---- */
function shopPage(x, back) { // x: an add-on (with code) or an entry of the list
  if ($('#znDialog')) $('#znDialog').close(); const m = x.meta || x, a = AD.list.find(a => a.meta.id === m.id), dlg = znNew('dialog', 'adPage'); dlg.id = 'znDialog'; dlg.innerHTML = '<header><button id="apBack">‹ Add-ons</button><h2></h2><button id="apX" title="Close (Esc)">×</button></header><div class="apBody"></div><footer class="btns"></footer>';
  const q = s => dlg.querySelector(s), body = q('.apBody'), foot = q('footer'), part = (t, ...l) => { l = l.flat().filter(Boolean); if (l.length) body.append(znNew('h4', '', t), ...l.map(v => v.nodeType ? v : znNew('p', '', v))); }, err = znNew('p', 'stErr'); err.hidden = true; const act = f => async e => { const b = e.currentTarget; b.disabled = true; err.hidden = true; try { await f(); } catch (e) { err.textContent = netWords(adErr(e)); err.hidden = false; } b.disabled = false; };
  q('h2').textContent = m.name; body.append(znNew('p', 'apWhat', m.purpose), err); const by = znNew('p', 'apBy'); by.append(znNew('b', '', adAuthor(m))); if (m.link) { const l = znNew('button', 'adLink', new URL(m.link).hostname.replace(/^www\./, '') + ' ↗'); l.type = 'button'; l.id = 'apLink'; l.title = m.link; l.onclick = act(() => dvn.authorPage(m.link)); by.append(' ', l); }
  if (m.open) by.append(' ', adLink('Offered by ' + m.login + ' on GitHub', adPost(m))); part('Made by', by); part('About', (m.about || '').split(/\n+/)); part('How it works', m.method); part('References', m.references);
  if (m.cite) { const c = znNew('button', '', 'Copy'); c.type = 'button'; c.id = 'apCite'; c.onclick = () => adCopy(m.cite, 'Copied'); part('Please cite', m.cite, c); }
  part('Checked', adChecked(a || (x.code ? x : { source: m.open ? 'open' : 'list', meta: m })) + '. ' + (m.tested ? 'Stated by its author: ' + m.tested : '')); if (m.changes) part('New in ' + m.version, m.changes); part('Version', m.version + (m.license ? ' · ' + m.license : '') + (a ? ' · ' + adFrom(a) : ''));
  const b = (cls, t, f) => { const n = znNew('button', cls, t); n.type = 'button'; n.onclick = f; foot.append(n); return n; }; if (a) b('primary', 'Open', () => { dlg.close(); adOpen(a); }); else if (x.source !== 'web') b('primary', 'Get', act(async () => { await adGet(m); shopPage(m, back); })).disabled = !!adLowApp(m);
  b('', 'Code', act(async () => { const c = a || (x.code ? x : await adRead(m)); srcOpen(c, () => shopPage(x, back)); })); q('#apBack').onclick = back || (() => shopOpen()); q('#apX').onclick = () => dlg.close(); dlg.onclose = () => dlg.remove(); dlg.addEventListener('keydown', e => e.stopPropagation()); document.body.append(dlg); dlg.showModal();
}

/* ---- the window ---- */
function shopOpen(o = {}) {
  if ($('#znDialog')) $('#znDialog').close(); const dlg = znNew('dialog', 'shopDlg'); dlg.id = 'znDialog';
  dlg.innerHTML = '<header><h2>Add-ons</h2><button id="shX" title="Close (Esc)">×</button></header><div class="shTop"><input id="shQ" type="search" spellcheck="false" placeholder="Search add-ons" aria-label="Search add-ons"><select id="shField" aria-label="Field"></select><select id="shShow" aria-label="Show"><option value="all">All</option><option value="mine">Installed</option><option value="new">Not installed</option><option value="open">Community, not reviewed</option></select></div><div id="shUp" hidden></div><div class="shList" role="list"></div><p class="stErr" role="alert" hidden></p><div id="shMore" hidden></div>' +
    '<footer class="btns"><button id="shLink" title="An add-on that somebody shares on GitHub">Add from a link…</button><button id="shFile" title="An add-on saved on this computer (.js)">Add from a file…</button><button id="shWrite" title="Write or change an add-on here">Write my own…</button><button id="shAi" title="Let the AI you use write an add-on for you">With my AI…</button><span style="flex:1"></span><button id="shNet" title="Reads the current lists from GitHub, and asks whether add-ons from links have changed">Check for updates</button></footer>';
  document.body.append(dlg); const q = s => dlg.querySelector(s), list = q('.shList'), more = q('#shMore'), errAt = q('.stErr[role=alert]'), err = t => { errAt.hidden = !t; errAt.textContent = t || ''; }; // a row can hold red text of its own
  q('#shField').append(new Option('All fields', ''), ...Object.entries(ZN_FIELDS).map(([k, t]) => new Option(t, k)));
  const fieldOf = m => m.field || adShop().find(x => x.id === m.id)?.field || 'other', act = (b, f) => async () => { b.disabled = true; err(''); try { await f(); } catch (e) { err(netWords(adErr(e))); } if (dlg.isConnected) { b.disabled = false; render(); } };
  const row = i => {
    const a = i.a, m = i.m, d = znNew('div', 'fdRow'), t = znNew('div', 'fdText'), n = znNew('button', 'shName', m.name), low = adLowApp(m), how = adChecked(a || { source: m.open ? 'open' : 'list', meta: m }), up = a && adUpdateOf(a), gone = a && adGone(a), btns = []; d.setAttribute('role', 'listitem'); d.dataset.id = m.id;
    n.type = 'button'; n.title = 'More about it and who made it'; n.onclick = () => shopPage(a || m, () => shopOpen(state())); const line = znNew('div', 'shHead'); line.append(n, znNew('small', '', m.version + ' · ' + ZN_FIELDS[fieldOf(m)])); t.append(line, znNew('span', '', m.purpose), znNew('small', 'shBy', 'By ' + adAuthor(m) + ' · ' + how + (a && a.source !== 'list' ? ' · ' + adSource[a.source] : '') + (!a && m.open ? ' · offered by ' + m.login + ' on GitHub' : '') + (m.files ? ' · needs ' + adMB(m.files.reduce((s, f) => s + f.bytes, 0)) + ' of files' : ''))); if (gone) t.append(znNew('small', 'stErr', 'This version was withdrawn: ' + gone)); if (up && adOther(a)) t.append(znNew('small', 'stErr', 'Version ' + up.version + ' can give other numbers.')); d.append(t);
    const btn = (cls, text, tip, f, stay) => { const b = znNew('button', cls, text); b.type = 'button'; b.title = tip; b.onclick = stay ? f : act(b, f); btns.push(b); return b; };
    if (a) btn('primary', 'Open', 'Settings and run', () => { dlg.close(); adOpen(a); }, true); else { const b = btn('', 'Get', low || 'Downloads this add-on from the ZN Viewer page on GitHub', () => adGet(m)); b.disabled = !!low; }
    if (up) { const b = btn('shUpB', 'Update', adLowApp(up) || 'Version ' + up.version + ' is available', () => adUpdate(a)); b.disabled = !!adLowApp(up); }
    btn('', 'Code', 'Read the source code', async () => { const x = a || await adRead(m); if (dlg.isConnected) srcOpen(x, () => shopOpen(state())); });
    if (a && ['file', 'ai', 'folder'].includes(a.source)) btn('shOffer', 'Share…', 'Checks it and offers it to everyone', () => share(a), true);
    if (a) btn('adDel', '×', 'Remove this add-on. Results already saved stay.', async () => { await adRemove(a); adKeepFiles(); shopBadge(); }); d.append(...btns); return d;
  };
  const state = () => ({ q: q('#shQ').value, field: q('#shField').value, show: q('#shShow').value });
  const community = (l, part) => { // the second half of the list, with a word about what it is
    const h = znNew('div', 'shOpenHead'), b = znNew('button', '', 'Show them'); b.type = 'button'; b.id = 'shOpen'; b.title = 'Reads this list from GitHub'; b.onclick = act(b, adOpenLook); h.append(znNew('h3', '', 'Community, not reviewed'), znNew('p', 'znHint', 'Offered by users. Each passed an automatic check, but nobody here has read its code. They run closed off, without files or internet, and their numbers can be wrong: try an image with a known answer.')); if (!AD.open) h.append(b); else if (!l.length) h.append(znNew('p', 'znHint', part ? 'None of them fits.' : 'None yet. To offer yours, click Share… beside it.')); return [h, ...l.map(row)];
  };
  const share = a => { const res = znNew('div', 'shChecks'), e = znNew('button', '', 'Edit code…'); e.type = 'button'; e.onclick = () => { dlg.close(); adEdit(a); }; if (panel('share-' + a.meta.id, znNew('h4', '', 'Share "' + a.meta.name + '"'), znNew('p', 'znHint', AD_OFFER), res, e)) adOffer(a.code, res); };
  const render = () => {
    const s = state(), mine = new Set(AD.list.map(a => a.meta.id)), all = [...AD.list.map(a => ({ a, m: a.meta })), ...adShop().filter(m => !mine.has(m.id)).map(m => ({ m })), ...adOpenList().filter(m => !mine.has(m.id)).map(m => ({ m }))].filter(i => (!s.field || fieldOf(i.m) === s.field) && (s.show === 'all' || (s.show === 'open' ? i.m.open || i.a?.source === 'open' : (s.show === 'mine') === !!i.a))), w = s.q.trim();
    const show = w ? all.map(i => [Math.max(znFindScore(w, i.m).score, langScore(w, i.m)?.score || 0, i.m.name.toLowerCase().includes(w.toLowerCase()) ? 1 : 0), i]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).map(x => x[1]) : all;
    const top = list.scrollTop, main = show.filter(i => i.a || !i.m.open), open = show.filter(i => !i.a && i.m.open), some = main.length || open.length; list.replaceChildren(...main.map(row), ...(s.show === 'mine' || !NATIVE ? [] : community(open, w || s.field)), ...(some || s.show === 'open' ? [] : [znNew('p', 'znHint', 'No add-on fits. Try other words or another field, or let your own AI write one.')])); list.scrollTop = top;
    const n = adNewer(), u = q('#shUp'); u.hidden = !n.length; if (n.length) { const b = znNew('button', 'primary', 'Update all'); b.id = 'shAll'; b.type = 'button'; b.onclick = act(b, async () => { await adUpdateAll(); toastOk(adNewer().length ? 'Updated. Add-ons whose numbers can change are left: update them one by one.' : 'The add-ons are up to date.'); }); u.replaceChildren(znNew('span', '', n.length === 1 ? 'One add-on has a newer version.' : n.length + ' add-ons have a newer version.'), b); }
  };
  const panel = (name, ...x) => { const same = !more.hidden && more.dataset.k === name; more.hidden = same; more.dataset.k = name; more.replaceChildren(...(same ? [] : x)); err(''); return !same; };
  q('#shQ').value = o.q || ''; q('#shField').value = o.field || ''; q('#shShow').value = o.show || 'all'; for (const k of ['#shQ', '#shField', '#shShow']) q(k).oninput = render;
  q('#shLink').onclick = () => {
    const i = znNew('input'), b = znNew('button', 'primary', 'Look up'), out = znNew('div', 'shFound'), line = znNew('div', 'shLine'); i.id = 'shUrl'; i.type = 'url'; i.spellcheck = false; i.placeholder = 'https://github.com/name/repository'; i.setAttribute('aria-label', 'Address on GitHub'); b.type = 'button'; b.id = 'shLook'; line.append(i, b);
    b.onclick = async () => {
      b.disabled = true; err(''); out.replaceChildren(); try {
        const seen = []; for (const f of await dvn.addonLink(i.value)) try { seen.push({ ...f, meta: znAddonMeta(f.text) }); } catch (e) { seen.push({ ...f, bad: e.message }); }
        if (out.isConnected) out.replaceChildren(...seen.map(f => {
          const d = znNew('div', 'fdRow'), t = znNew('div', 'fdText'); d.append(t); if (f.bad) { t.append(znNew('b', '', f.link.split('/').at(-1)), znNew('span', '', f.bad)); return d; } const m = f.meta, low = adLowApp(m), n = znNew('b', '', m.name); n.append(znNew('small', '', m.version)); t.append(n, znNew('span', '', m.purpose), znNew('small', 'shBy', 'By ' + adAuthor(m) + ' · ' + f.link));
          const x = { code: f.text, source: 'web', from: f.link, sha256: f.sha256, added: new Date().toISOString().slice(0, 10), meta: m }, c = znNew('button', '', 'Code'), g = znNew('button', '', 'Add'); c.type = g.type = 'button'; c.title = 'Read the source code'; g.disabled = !!low; g.title = low || 'Add it as it is now. It changes only when you click Update.';
          c.onclick = () => srcOpen(x, () => shopOpen(state())); g.onclick = act(g, async () => { if (await adAdd(f.text, 'web', f.link)) { g.textContent = 'Added'; toastOk('Added ' + m.name + ' ' + m.version); } }); d.append(g, c); return d;
        }));
      } catch (e) { err(netWords(e)); } b.disabled = false;
    };
    i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); b.click(); } };
    if (panel('link', line, znNew('p', 'znHint', 'Anybody can publish an add-on on GitHub and send you its address. Nobody here has looked at it. It runs closed off, without files or internet, but its numbers can be wrong: read the code and try an image with a known answer.'), out)) i.focus();
  };
  q('#shFile').onclick = () => { const f = znNew('input'); f.type = 'file'; f.accept = '.js,.txt'; f.hidden = true; f.id = 'shPick'; f.onchange = async () => { try { const a = await adAdd((await f.files[0].text()).trim() + '\n', 'file'); if (a) { dlg.close(); adOpen(a); } } catch (e) { err(e.message); } f.remove(); }; dlg.append(f); f.click(); };
  q('#shWrite').onclick = () => { dlg.close(); adEdit(); }; q('#shAi').onclick = async () => { const x = await shopAi(err); if (panel('ai', ...x)) more.querySelector('textarea').focus(); };
  q('#shNet').onclick = async e => { const b = e.currentTarget; b.disabled = true; err(''); try { const bad = await shopLook(true); upLook(true, true); const n = adNewer().length; if (bad.length) err(bad.join(' ')); toastOk(n ? n === 1 ? 'One add-on has a newer version.' : n + ' add-ons have a newer version.' : 'The add-ons are up to date.'); } catch (x) { err(netWords(x)); } b.disabled = false; if (dlg.isConnected) render(); };
  q('#shX').onclick = () => dlg.close(); dlg.onclose = () => dlg.remove(); dlg.addEventListener('keydown', e => e.stopPropagation()); render(); dlg.showModal(); if (o.open) q(o.open).click(); else q('#shQ').focus();
  adFolder().then(() => { if (!dlg.isConnected) return; render(); if (AD.bad.length) err('Left out from your add-on folder: ' + AD.bad.join(' ')); }).catch(e => err(adErr(e)));
}

/* ---- with the user's own AI: a request to copy for a chat, or a connection for an AI that works on this computer ---- */
async function shopAi(err) {
  const t = znNew('textarea'), b = znNew('button', 'primary', 'Copy request'), p = znNew('button', '', 'Paste its answer…'), r = znNew('div', 'btns'); t.id = 'shWant'; t.spellcheck = false; t.placeholder = 'What should the add-on do? For example: length and angle of every bristle'; t.setAttribute('aria-label', 'What should the add-on do?'); b.id = 'shAsk'; p.id = 'shPaste'; b.type = p.type = 'button';
  b.onclick = () => { if (!t.value.trim()) { err('First type what the add-on should do.'); t.focus(); return; } err(''); adCopy(adAskText(t.value), 'Copied. Paste it into your AI, then come back with its answer.'); }; p.onclick = () => { $('#znDialog')?.close(); adFind(); $('#fdPaste').click(); }; r.append(b, p);
  const c = await dvn.mcp(), json = JSON.stringify({ mcpServers: { 'zn-viewer': c } }, null, 2), sh = s => /^[\w@%+=:,./-]+$/.test(s) ? s : dvn.platform === 'win32' ? '"' + s + '"' : "'" + s.replaceAll("'", "'\\''") + "'";
  const line = 'claude mcp add zn-viewer ' + Object.entries(c.env || {}).map(([k, v]) => '-e ' + sh(k + '=' + v)).join(' ') + ' -- ' + [c.command, ...c.args].map(sh).join(' '), d = znNew('details'), pre = znNew('pre', 'shCode', json), r2 = znNew('div', 'btns'), b1 = znNew('button', '', 'Copy settings'), b2 = znNew('button', '', 'Copy command for Claude Code'); d.id = 'shMcp'; b1.type = b2.type = 'button'; b1.id = 'shJson'; b2.id = 'shCmd'; pre.setAttribute('translate', 'no');
  b1.onclick = () => adCopy(json, 'Copied. Paste it into the MCP settings of your AI program.'); b2.onclick = () => adCopy(line, 'Copied. Run it once in a terminal.'); r2.append(b1, b2);
  d.append(znNew('summary', '', 'My AI works on this computer (Claude Code, Cursor, Codex and others)'), znNew('p', 'znHint', 'Connect it once (MCP). It can then read the add-on format and the ready add-ons, test its code in ZN Viewer on computed samples, see the errors, and save the add-on to your add-on folder. It gets none of your images.'), r2, pre); d.ontoggle = () => { if (d.open) r2.scrollIntoView({ block: 'end' }); };
  return [znNew('p', 'znHint', 'Any AI chat works. The request says what you type here, describes the open image (no file names, no pixels) and explains how to write an add-on.'), t, r, d];
}

/* ---- before an add-on is offered to everybody: the same questions the check on GitHub asks ---- */
async function shareCheck(code) {
  const out = [], say = (ok, text, must = true) => out.push({ ok: !!ok, text, must }); let m; try { m = znAddonMeta(code); } catch (e) { say(false, e.message); return out; }
  const listed = adShop().find(x => x.id === m.id) || adOpenList().find(x => x.id === m.id); if (listed) say(adHigher(m.version, listed.version), adHigher(m.version, listed.version) ? 'A new version of ' + listed.name + ' (now ' + listed.version + ')' : 'The id "' + m.id + '" is on the list already. Choose another id, or a higher version if it is yours'); else say(true, 'The id "' + m.id + '" is free');
  say(m.author, m.author ? 'Author: ' + m.author : 'Say who made it ("author")'); say(/^(MIT|BSD|Apache|ISC|CC0|Unlicense)/i.test(m.license), m.license ? 'License: ' + m.license : 'Choose a license ("license"), such as MIT, so that others may use it');
  say(m.references.length, m.references.length ? 'Reference for the method' : 'Name a published reference for the method ("references")'); say(m.tested, m.tested ? 'Says how the numbers were checked' : 'Say how the numbers were checked ("tested")');
  const gaps = znAddonRecordGaps(m, code); for (const g of gaps) say(false, g); if (!gaps.length) say(true, 'Saved results will name every setting');
  if (!m.selfCheck) say(false, 'Add a check() function with a small image whose answer you know'); else try { const c = await adRun({ code, meta: m }, { selfCheck: true }, znAddonCases), n = c.filter(k => k.ok).length; say(n === c.length, 'Its own check: ' + n + ' of ' + c.length + ' correct'); } catch (e) { say(false, 'Its own check stopped: ' + e.message); }
  const own = code.match(/[\w.+-]+@[\w-]+\.[\w.]+|(?:\/Users\/|\/home\/|[A-Z]:\\Users\\)[^\s'"]+/g); if (own) say(false, 'The code holds an e-mail address or a folder of your computer: ' + [...new Set(own)].slice(0, 3).join(', '), false); return out;
}

// The check, then the form on GitHub. Its fields come filled in; what is too long for an address is copied, to be pasted once.
const AD_OFFER = 'Offer it to everyone needs a GitHub account and is public: the code, with any names or notes in it. Your images are never part of it.';
function adFormUrl(code, m, max = dvn.platform === 'win32' ? 2000 : 7500) { // Windows opens no longer address
  const e = s => encodeURIComponent(s).replace(/[!'*~]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase()), short = (s, n) => { s = String(s || ''); while (e(s).length > n) s = s.slice(0, Math.floor(s.length * 0.9)).replace(/[\ud800-\udbff]$/, ''); return s; };
  const base = AD_WEB + '/issues/new?template=addon.yml&title=' + e('Add-on: ' + m.name.replace(/[^\w ()-]/g, ' ').trim() + ' ' + m.version) + '&what=' + e(short(m.purpose, 600)) + '&checked=' + e(short(m.tested, 600)), all = base + '&code=' + e(code); return all.length <= max ? { url: all, whole: true } : { url: base, whole: false };
}
async function adOffer(code, res) {
  res.replaceChildren(znNew('p', 'znHint', 'Checking…')); const c = await shareCheck(code), ul = znNew('ul'); ul.append(...c.map(x => znNew('li', x.ok ? 'ok' : x.must ? 'no' : 'warn', x.text))); res.replaceChildren(ul); if (c.some(x => x.must && !x.ok)) { res.append(znNew('p', 'stErr', 'Change what is marked, then click again.')); return; }
  const m = znAddonMeta(code), f = adFormUrl(code, m), long = code.length > 60000, go = znNew('button', 'primary', f.whole ? 'Open the filled-in form' : 'Copy the code and open the form'); go.type = 'button'; go.id = 'aeForm';
  if (long) { res.append(znNew('p', 'stErr', 'It is too long for the form on GitHub (about 60,000 characters). Put the file in a GitHub repository of your own: others add it with Add from a link.')); return; }
  go.onclick = async () => { try { await adCopy(code, f.whole ? 'If the field for the code is empty, paste: the code is copied as well.' : 'Code copied. Paste it into the last field of the form on GitHub.'); await dvn.web(f.url); } catch (e) { toast(adErr(e)); } };
  res.append(znNew('p', 'znHint', (f.whole ? 'Ready. On GitHub, tick the agreement and submit.' : 'Ready. On GitHub, paste the code into the last field, tick the agreement and submit.') + ' It is checked again there. ' + (m.files ? 'Because it fetches large files, a person reads it before it is listed.' : adShop().some(x => x.id === m.id) ? 'As a new version of a reviewed add-on, it is listed after a person has read it.' : 'If it passes, everybody finds it within about ten minutes under Community, not reviewed.')), go);
}

/* ---- for mcp.js: a hidden window runs an add-on on a sample exactly as a user would, and says what came out ---- */
// A saved record must be enough to calculate the same again. Its data are turned into text and back, regions and settings are set from them, the add-on
// runs once more, and every number is compared, except how long it took (a column called seconds). Returns what is wrong, or ''. files: the chosen files, which a record names only by their hash.
async function adReplay(a, setup, files, was, wait) {
  const d = JSON.parse(JSON.stringify(setup)), m = a.meta, keep = RI.rois, params = Object.fromEntries(Object.entries(d.params).map(([k, v]) => [k, v?.sha256 ? files[k] : v])); let input;
  try { RI.rois = d.regions.map(o => riFromFile(o, S.h)); if (m.needs.traces) RI.rev = (RI.rev || 0) + 1; input = await adInput(m, params, { z: d.image.section - 1, t: d.image.timePoint - 1, proj: d.projection, pc: d.image.projection ? { mode: d.image.projection.mode, z0: d.image.projection.first - 1, z1: d.image.projection.last - 1 } : undefined }); input.lines = d.lines; } finally { RI.rois = keep; RI.rev = (RI.rev || 0) + 1; }
  const r = await wait(adRun(a, input)), near = (x, y) => x === y || typeof x === 'number' && typeof y === 'number' && (Number.isNaN(x) && Number.isNaN(y) || Math.abs(x - y) <= 1e-4 * Math.max(Math.abs(x), Math.abs(y), 1e-9)), bad = [];
  was.tables.forEach((t, i) => { const q = r.tables[i]; if (!q || q.rows.length !== t.rows.length || !t.rows.every((l, j) => l.every((v, k) => t.columns[k] === 'seconds' || near(v, q.rows[j][k])))) bad.push('table "' + t.name + '"'); });
  was.used.forEach((u, i) => { if (!near(u.value, r.used[i]?.value)) bad.push('"' + u.name + '"'); });
  for (const k of ['images', 'stacks', 'plots']) if (was[k].length !== r[k].length) bad.push('the number of ' + k);
  return bad.length ? 'It was calculated again from the settings in its record, and gave other values in ' + bad.join(', ') + '. Random numbers need a fixed seed, and nothing outside "input" may be used. A column with the calculation time must be called "seconds".' : '';
}
async function adHeadless({ code, params = {}, run = true }) {
  let got = null, sent = null, again = ''; const out = { ok: false, zn_viewer: ZN_VERSION }, short = (e, at) => { out.failed_at = at; out.error = String(e?.message || e); return out; }; let m; out.status = 'did not run'; try { m = znAddonMeta(code); } catch (e) { return short(e, 'header'); }
  out.header = { id: m.id, name: m.name, version: m.version, needs: m.needs, inputs: m.inputs.map(i => ({ key: i.key, type: i.type, default: i.default, ...(i.options ? { options: i.options } : {}) })) }; const a = { code, meta: m, source: 'draft', sha256: '', added: '' }, limit = (job, s) => { const t = setTimeout(() => job.stop(), s * 1000); return job.catch(e => { throw e.message === 'Stopped' ? Error('Stopped after ' + s + ' seconds. Is there an endless loop?') : e; }).finally(() => clearTimeout(t)); };
  if (adLowApp(m)) return short(adLowApp(m), 'header'); const long = m.purpose.length === 300;
  if (m.selfCheck) try { out.check = await limit(adRun(a, { selfCheck: true }, znAddonCases), 60); } catch (e) { return short(e, 'check()'); } else out.advice = ['Add a check() function: small images with an answer worked out by hand.'];
  if (run) {
    for (let i = 0; i < 300 && !(S.h && S.planes?.every(Boolean)); i++) await new Promise(r => setTimeout(r, 100)); if (!S.h) return short('The sample image did not open.', 'sample'); await new Promise(r => setTimeout(r, 300));
    if (m.needs.regions && RI.rois.filter(r => !r.bg).length < m.needs.regions) { // a sample without regions gets three round ones
      const w = S.h.nx, h = S.h.ny, rx = Math.min(w, h) / 10; RI.rois = [0.25, 0.5, 0.75].map((x, i) => ({ name: 'test ' + (i + 1), shape: 'ellipse', cx: w * x, cy: h * 0.5, rx, ry: rx, ang: 0, pts: null, bg: false, slot: i, track: null, fix: null })); riChanged(); out.sample_note = 'This sample has no regions, so three round test regions were placed in a row. They do not follow the cells.';
    }
    const no = adProblem(m); if (no) return short('This sample does not have what "needs" asks for. ZN Viewer says: ' + no + ' Choose another sample (list_samples shows channels, sections, time points, regions and lines).', 'sample'); const known = new Set(m.inputs.map(i => i.key)), odd = Object.keys(params).filter(k => !known.has(k)); if (odd.length) return short('There is no input called ' + odd.join(', '), 'params');
    const ps = Object.fromEntries(m.inputs.map(i => [i.key, params[i.key] ?? (i.type === 'channel' ? Math.min(i.default, S.h.nw - 1) : i.default)]));
    for (const i of m.inputs) if (i.type === 'file') { // the AI writes the content of a small file itself; no file of the user is read
      const v = ps[i.key]; if (v == null) { (out.advice ||= []).push('No file was given for "' + i.key + '", as when a user has not chosen one. To test with one: params {"' + i.key + '": {"name": "test.csv", "text": "x,y\\n1,2"}}, or "base64" in place of "text".'); continue; }
      try { if (typeof v.name !== 'string' || typeof v.text !== 'string' && typeof v.base64 !== 'string') throw 0; const data = typeof v.text === 'string' ? new TextEncoder().encode(v.text) : Uint8Array.from(atob(v.base64), c => c.charCodeAt(0)); ps[i.key] = { name: v.name, data, sha256: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), b => b.toString(16).padStart(2, '0')).join('') }; }
      catch { return short('The file input "' + i.key + '" needs {"name": "test.csv", "text": "…"} or {"name": "…", "base64": "…"}', 'params'); }
    }
    const t0 = performance.now();
    for (const i of m.inputs) if (i.type === 'channel' && params[i.key] == null && ps[i.key] !== i.default) (out.advice ||= []).push('The sample has ' + S.h.nw + ' channel' + (S.h.nw > 1 ? 's' : '') + ', so "' + i.key + '" was set to ' + ps[i.key] + ' instead of ' + i.default + '.');
    try {
      const input = sent = await adInput(m, ps), i = input.image; out.input = { params: Object.fromEntries(Object.entries(ps).map(([k, v]) => [k, v?.data ? v.name + ', ' + v.data.length + ' bytes' : v])), image: { ...i }, pixels: input.pixels.map(p => Array.isArray(p) ? p.length + ' x ' + p[0]?.constructor.name + '(' + p[0]?.length + ')' : p.constructor.name + '(' + p.length + ')'), regions: input.regions.map(r => r.name + (r.background ? ' (background)' : '') + ', ' + r.pixels.length + ' pixels'), lines: input.lines, ...(input.traces ? { curves: input.traces.curves.length, time_points: input.traces.time.length, stimuli: input.traces.stimuli } : {}) };
      const r = got = await limit(adRun(a, input), 120), num = v => typeof v === 'number' && !Number.isFinite(v) ? String(v) : v;
      out.result = { notes: r.notes, used: r.used, tables: r.tables.map(t => ({ name: t.name, columns: t.columns, number_of_rows: t.rows.length, rows: t.rows.slice(0, 20).map(q => q.map(num)) })), plots: r.plots.map(p => ({ title: p.title, xLabel: p.xLabel, yLabel: p.yLabel, kind: p.kind, series: p.series.map(s => s.name + ', ' + s.x.length + ' points') })), images: r.images.map(k => ({ name: k.name, size: k.width + ' x ' + k.height, mean_brightness: Math.round(k.data.reduce((s, v) => s + v, 0) / k.data.length) })), stacks: r.stacks.map(k => ({ name: k.name, size: k.width + ' x ' + k.height, planes: k.planes.length })) };
      if (r.labels || r.outlines) { const l = rgFromAddon(r, S.h), px = l.slice(0, 20).map(o => { const q = riFromFile(o, S.h); return riPixels(q, { cx: q.cx, cy: q.cy, ang: 0 }, { nx: S.h.nx, ny: S.h.ny, flipY: false }).length; }); out.result.regions = { number: l.length, first: l.slice(0, 20).map((o, i) => ({ name: o.name, x: +(+o.x).toFixed(1), y: +(+o.y).toFixed(1), pixels: px[i] })) }; }
      const N = r.tables.flatMap(t => t.rows.flat()).filter(v => typeof v === 'number'), bad = N.filter(v => !Number.isFinite(v)).length; if (bad) (out.advice ||= []).push(bad + ' of ' + N.length + ' numbers are NaN or infinite. Make sure that is meant, and say when it happens in "notes".'); if (!r.notes.length) (out.advice ||= []).push('"notes" is empty. State what was calculated and with which definition.');
    } catch (e) { return short(e, 'run()'); } out.milliseconds = Math.round(performance.now() - t0);
    if (out.milliseconds < 40000) try { again = await adReplay(a, adSetup(a, sent, null), ps, got, j => limit(j, 120)); } catch (e) { again = 'With the settings from the record it stopped: ' + (e.message || e); }
  }
  if (long) (out.advice ||= []).push('"purpose" is cut off after 300 characters. Make it shorter.');
  for (const [k, t] of [['references', 'Name a published reference for the method.'], ['method', 'Describe the method in "method", one sentence or formula per step.'], ['author', 'Say who made it.']]) if (!m[k].length) (out.advice ||= []).push(t);
  const gaps = znAddonRecordGaps(m, code, got, got && out.input.params); if (again) gaps.push(again); if (gaps.length) { short('Saved results would not tell how they were made. ' + gaps.join(' '), 'record'); out.status = 'record incomplete: a setting or an automatic value would be missing from saved results'; return out; }
  if (!out.check) out.status = 'ran, but its numbers are not verified: it has no check()'; else if (out.check.length && out.check.every(c => c.ok)) { out.ok = true; out.status = 'passed: it ran, and check() got the expected numbers'; }
  else { short('check() got other numbers than expected', 'check()'); out.status = 'numbers wrong: it ran, but check() did not get the expected numbers'; } return out;
}
