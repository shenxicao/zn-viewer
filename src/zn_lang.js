/* ================= languages: packs that translate the screen, never the results ================= */
// A pack is a list "English text -> translation" (lang/ID.json). It holds no code. The program itself stays English: when a text
// appears on the screen it is looked up here, and a text without a translation stays as it is. Tables, processing records,
// fingerprints, plots (SVG) and everything drawn on a picture are written elsewhere and stay English in every language.
// In a pack, # stands for a number and {} for any other changing part, such as a file name: "Saved {} and # tables".
// {~} in a translation: that part is itself translated.
const LANG_LIST = LANG_LIST_TOKEN; // names only; the packs are fetched when asked for
const LANG = { pack: null, map: new Map(), rules: [], seen: new WeakMap(), cache: new Map(), miss: null, watch: null };
const LANG_INLINE = /^(B|I|EM|STRONG|KBD|CODE|BR|SUB|SUP|SMALL)$/, LANG_BLOCK = /^(P|DD|DT|LI|H[1-6]|TD|TH|LABEL|SPAN|DIV|SUMMARY)$/;
const LANG_SKIP = 'script,style,textarea,pre,svg,canvas,[translate=no],#tree .row,.adTable', LANG_NUM = /\d+(?:[.,]\d+)*/g, LANG_ATTR = ['title', 'placeholder', 'aria-label'];
const langPlain = s => { // one key for all systems: undoes the Mac wording of native.js
  s = s.replace(/\s+/g, ' ').trim().replace(/\u2318/g, 'Ctrl+');
  return MAC ? s.replace(/\bFinder\b/g, 'File Explorer').replace(/\bTrash\b/g, 'Recycle Bin').replace(/\bclick File\b/g, 'Alt+F').replace('Option-drag (or right-drag) always pans', 'right-drag always pans').replace('Option-drag or right-drag', 'Right-drag') : s;
};
function langOut(t) { if (MAC) { t = t.replace(/Ctrl\+/g, '\u2318'); for (const [a, b] of Object.entries(LANG.pack.mac || {})) t = t.replaceAll(a, b); } return t; }
function langFill(t, nums, parts) { // #2 and {2} pick a certain number or part where the word order differs
  let n = 0, k = 0; return t.replace(/#(\d)?|\{(~)?(\d)?\}/g, (m, a, w, b) => { if (m[0] === '#') return nums[a ? a - 1 : n++] ?? m; const p = parts[b ? b - 1 : k++] ?? m; return w && langFind(p) || p; });
}
function langFind(s) { // without the Mac wording
  if (!LANG.pack && !LANG.miss || !/[A-Za-z]{2}|e\.g/.test(s)) return null;
  const own = adTexts(), key = langPlain(s), kept = LANG.cache.get(key); if (kept !== undefined) return kept;
  const nums = key.match(LANG_NUM) || [], shape = key.replace(LANG_NUM, '#'); let out = LANG.map.get(key) ?? own.get(key) ?? null;
  if (out == null && nums.length && LANG.map.has(shape)) out = langFill(LANG.map.get(shape), nums, []);
  if (out == null && nums.length && own.has(shape)) out = langFill(own.get(shape), nums, []);
  if (out == null && LANG.cache.get('\0' + shape) === undefined) {
    for (const r of LANG.rules) { const m = key.startsWith(r.head) && r.re.exec(key); if (m) { const part = [], num = []; m.slice(1).forEach((v, i) => (r.kind[i] ? num : part).push(v)); if (r.loose && part.some(p => (p.split(' ').length > 3 || /(^| )[a-z]{4,}/.test(p) && !/[.\d_]/.test(p)) && langFind(p) == null)) continue; out = langFill(r.to, num, part); break; } }
    if (out == null && AD_PART.has(key)) out = langFind(AD_PART.get(key))?.replace(/\s*[（(][^（）()]*[)）]$/, '') ?? null; // the name of a setting without its unit
    if (out == null) out = langJoin(key);
    if (out == null && /[^.]\.$/.test(key) && (out = langFind(key.slice(0, -1))) != null) out += /[\u3040-\u9fff）]$/.test(out) ? '。' : '.'; // a known text used as a sentence
    if (out == null) { LANG.cache.set('\0' + shape, null); LANG.miss?.add(shape); }
  }
  if (LANG.cache.size > 4000) LANG.cache.clear(); LANG.cache.set(key, out); return out;
}
const tr = s => { const t = langFind(s); return t == null ? null : langOut(t); }; // the translation, or null
function langJoin(key) { // a line made of several known texts: 'a · b', or whole sentences one after the other
  const bits = key.split(' · '); if (bits.length > 1) { const t = bits.map(langFind); if (t.some(x => x != null)) return t.map((x, i) => x ?? bits[i]).join(' · '); }
  const said = key.split(/(?<=[.?!]) (?=[A-Z"“])/); if (said.length < 2 || /<\w/.test(key)) return null; const t = [];
  for (let i = 0, j; i < said.length; i = j) { let x = null; for (j = said.length; j > i; j--) if ((i || j < said.length) && (x = langFind(said.slice(i, j).join(' '))) != null) break; if (x == null) return null; t.push(x); } // the longest known run each time
  return t.join('');
}
function langScore(query, item) { // Find a function in another language: how much of the query stands in the translated name and description
  if (!LANG.pack || !/[^\x00-\x7f]/.test(query)) return null; const low = s => (tr(s || '') || '').toLowerCase(), name = low(item.name), text = name + ' ' + low(item.purpose);
  const bits = query.toLowerCase().split(/[\s，。、？！,.?!]+/).filter(Boolean).flatMap(w => w.length > 2 && /[\u3040-\u9fff]/.test(w) ? [...w].slice(1).map((c, i) => w[i] + c) : [w]); if (!bits.length) return null;
  const inName = bits.filter(b => name.includes(b)).length, inText = bits.filter(b => text.includes(b)).length; return { score: (inName * 3 + inText) / bits.length, full: inText === bits.length };
}
function langUse(pack) {
  LANG.pack = pack; LANG.map = new Map(Object.entries(pack?.text || {})); LANG.cache.clear(); LANG.rules = [];
  for (const [k, to] of [...LANG.map]) if (k.length > 125) { const a = k.split(/\. |; /)[0]; if (a.length < 123 && a !== k && !LANG.map.has(a) && !/<\w/.test(a)) LANG.map.set(a, to.split(/[。；]|\. |; /)[0]); } // long tooltips are cut after the first sentence (zn_ui.js)
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const [k, to] of LANG.map) if (k.includes('{}')) { const kind = [], bits = k.split(/(\{\}|#)/); LANG.rules.push({ head: bits[0], to, kind, loose: k.replace(/\{\}|#/g, '').length < 14 && !to.includes('{~'), re: new RegExp('^' + bits.map(b => b === '{}' ? (kind.push(false), '(.+?)') : b === '#' ? (kind.push(true), '(' + LANG_NUM.source + ')') : esc(b)).join('') + '$') }); }
  LANG.rules.sort((a, b) => b.head.length - a.head.length || b.re.source.length - a.re.source.length); // the more exact one first
  document.documentElement.lang = pack?.id || 'en';
}
/* ---- the page ---- */
const langHtml = el => [...el.childNodes].map(n => n.nodeType === 3 ? n.nodeValue.replace(/</g, '‹') : n.nodeType === 1 ? n.tagName === 'BR' ? '<br>' : '<' + n.tagName.toLowerCase() + '>' + langHtml(n) + '</' + n.tagName.toLowerCase() + '>' : '').join('');
const langRich = el => LANG_BLOCK.test(el.tagName) && el.childElementCount > 0 && [...el.querySelectorAll('*')].every(x => LANG_INLINE.test(x.tagName) && !x.attributes.length) && [...el.childNodes].some(n => n.nodeType === 3 && /[A-Za-z]{2}|e\.g/.test(n.nodeValue));
function langBuild(text) { // only the plain tags above are made; anything else stays text
  const root = document.createDocumentFragment(), at = [root];
  for (const p of text.split(/(<\/?(?:b|i|em|strong|kbd|code|br|sub|sup|small)>)/)) {
    if (!p) continue; const m = /^<(\/?)(\w+)>$/.exec(p); if (!m) at.at(-1).append(p.replace(/‹/g, '<')); else if (m[1]) { if (at.length > 1) at.pop(); } else { const n = document.createElement(m[2]); at.at(-1).append(n); if (m[2] !== 'br') at.push(n); }
  }
  return root;
}
function langText(n) {
  const v = n.nodeValue, was = LANG.seen.get(n); if (was && was.out === v || !/[A-Za-z]{2}|e\.g/.test(v)) return;
  const p = n.parentElement; if (!p) return; const t = tr(v); if (t == null) { if (was) LANG.seen.delete(n); return; }
  if (p.tagName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', p.value); // its text was also its value
  const out = /^\s*/.exec(v)[0] + t + /\s*$/.exec(v)[0]; LANG.seen.set(n, { en: v, out }); n.nodeValue = out;
}
function langEl(el) { // attributes of one element, and a paragraph with bold words as a whole. True if its text is done
  const was = LANG.seen.get(el) || {};
  for (const a of LANG_ATTR) { const v = el.getAttribute(a); if (!v || was[a]?.out === v) continue; const t = tr(v); if (t != null) { was[a] = { en: v, out: t }; LANG.seen.set(el, was); el.setAttribute(a, t); } }
  if (!langRich(el)) return false; const v = langHtml(el); if (was.html?.out === v) return true;
  const t = tr(v); if (t == null) return false; const nodes = [...el.childNodes]; el.replaceChildren(langBuild(t)); was.html = { nodes, out: langHtml(el) }; LANG.seen.set(el, was); return true;
}
const langEn = el => { // the English text of an element, for code and records
  const h = el && LANG.seen.get(el)?.html; if (h && langHtml(el) === h.out) return h.nodes.map(x => x.textContent).join('');
  return el ? [...el.childNodes].map(n => { if (n.nodeType === 1) return langEn(n); if (n.nodeType !== 3) return ''; const w = LANG.seen.get(n); return w && n.nodeValue === w.out ? w.en : n.nodeValue; }).join('') : '';
};
const langEnAttr = (el, a) => { const v = el?.getAttribute(a) || '', w = LANG.seen.get(el)?.[a]; return w && w.out === v ? w.en : v; }; // and of its tooltip or label
const langTip = el => /^(CANVAS|TEXTAREA)$/.test(el.tagName) && !el.closest('[translate=no]'); // what is drawn or typed in it stays; its tooltip does not
function langWalk(root) {
  if (root.nodeType === 3) { if (!root.parentElement?.closest(LANG_SKIP)) langText(root); return; }
  if (root.nodeType !== 1 || root.closest(LANG_SKIP) && !langTip(root)) return;
  const go = el => { if (el.matches(LANG_SKIP)) { if (langTip(el)) langEl(el); return; } if (langEl(el)) return; for (const n of [...el.childNodes]) if (n.nodeType === 3) langText(n); else if (n.nodeType === 1) go(n); }; go(root);
}
function langBack(root) { // English again
  const go = el => {
    const was = LANG.seen.get(el); if (was) { for (const a of LANG_ATTR) if (was[a] && el.getAttribute(a) === was[a].out) el.setAttribute(a, was[a].en); if (was.html && langHtml(el) === was.html.out) el.replaceChildren(...was.html.nodes); }
    for (const n of [...el.childNodes]) if (n.nodeType === 1) go(n); else if (n.nodeType === 3) { const w = LANG.seen.get(n); if (w && n.nodeValue === w.out) n.nodeValue = w.en; }
  }; go(root); LANG.seen = new WeakMap();
}
function langSet(pack) {
  LANG.watch?.disconnect(); LANG.watch = null; if (LANG.pack) langBack(document.body); langUse(pack); if (typeof RI === 'object' && RI.popped) znPublishPlot(); if (!pack && !LANG.miss) return;
  langWalk(document.body); const opts = { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: LANG_ATTR };
  LANG.watch = new MutationObserver(list => {
    try {
      const todo = new Set(); for (const m of list) if (m.type === 'childList') { if (m.addedNodes.length) { if (LANG_BLOCK.test(m.target.tagName)) todo.add(m.target); else for (const n of m.addedNodes) todo.add(n); } } else if (m.type === 'attributes') { if (!m.target.closest(LANG_SKIP) || langTip(m.target)) langEl(m.target); } else todo.add(langRich(m.target.parentElement || m.target) ? m.target.parentElement : m.target);
      for (const n of todo) if (n.isConnected) langWalk(n);
    } catch (e) { console.warn('Language:', e); LANG.watch?.disconnect(); LANG.watch = null; } // a fault leaves English texts and nothing else
  }); LANG.watch.observe(document.body, opts);
}
{ const ask = window.confirm.bind(window); window.confirm = s => ask(String(s).split('\n').map(l => tr(l) ?? l).join('\n')); }
/* ---- choosing a language ---- */
const langNew = v => { const a = VERSION_NUM(ZN_VERSION), b = VERSION_NUM(v || '0'); for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
function VERSION_NUM(v) { return String(v).split('-')[0].split('.').map(Number).concat(0, 0).slice(0, 3); }
async function langOpen() {
  const dlg = znNew('dialog', 'lgDlg'); if ($('#znDialog')) $('#znDialog').close(); dlg.id = 'znDialog'; dlg.setAttribute('translate', 'no');
  dlg.innerHTML = '<header><h2>Language</h2><button id="lgX" title="Close (Esc)">×</button></header><div class="lgList"></div><p id="lgErr" class="stErr" role="alert" hidden></p><p class="znHint" id="lgHint"></p><footer class="btns"><button id="lgNet"></button></footer>';
  const q = s => dlg.querySelector(s), say = (en, el) => { el.textContent = tr(en) ?? en; }, err = m => { q('#lgErr').hidden = !m; if (m) q('#lgErr').textContent = m; }; let have = await dvn.lang('list'), net = null, busy = false;
  const render = () => {
    say('Language', q('h2')); say('Only the screen changes. Tables, processing records and plots stay in English, so results can be compared. A new text can appear in English until its translation is updated.', q('#lgHint')); say('Look for languages online', q('#lgNet'));
    const all = new Map([['en', { id: 'en', name: 'English' }]]); for (const l of LANG_LIST) all.set(l.id, { ...l }); for (const l of net || []) all.set(l.id, { ...all.get(l.id), ...l, online: true }); for (const l of have) all.set(l.id, { ...all.get(l.id), ...l, rev: l.rev, newer: (net || []).find(n => n.id === l.id && n.rev > l.rev), here: true });
    q('.lgList').replaceChildren(...[...all.values()].map(l => {
      const on = (LANG.pack?.id || 'en') === l.id, row = znNew('div', 'lgRow'), b = znNew('button', on ? 'on' : '', l.name); b.dataset.lang = l.id; b.lang = l.id; if (on) b.setAttribute('aria-current', 'true'); row.append(b);
      const act = async f => { if (busy) return; busy = true; err(''); try { await f(); } catch (e) { err(netWords(e)); } busy = false; render(); };
      const load = () => act(async () => { b.textContent = '…'; await dvn.lang('get', l.id); have = await dvn.lang('list'); langSet(await dvn.lang('use', l.id)); });
      b.onclick = () => l.id === 'en' ? act(async () => langSet(await dvn.lang('use', null))) : l.here ? act(async () => langSet(await dvn.lang('use', l.id))) : load();
      if (l.id !== 'en') row.append(znNew('small', '', l.here ? 'on this computer' : 'download' + (l.size ? ', ' + Math.round(l.size / 1024) + ' kB' : '')));
      if (l.newer || l.older || l.here && !net && langNew(l.app)) { const u = znNew('button', '', 'Update'); u.className = 'lgUp'; u.onclick = load; row.append(u); }
      if (l.here) { const x = znNew('button', '', 'Remove'); x.onclick = () => act(async () => { if (on) langSet(await dvn.lang('use', null)); await dvn.lang('remove', l.id); have = await dvn.lang('list'); }); row.append(x); }
      for (const n of row.querySelectorAll('small,button:not([data-lang])')) n.textContent = tr(n.textContent) ?? n.textContent; return row;
    }));
  };
  q('#lgNet').onclick = async e => { e.target.disabled = true; err(''); try { net = await dvn.lang('online'); } catch (x) { err(netWords(x)); } e.target.disabled = false; render(); };
  q('#lgX').onclick = () => dlg.close(); dlg.onclose = () => dlg.remove(); dlg.addEventListener('keydown', e => e.stopPropagation()); render(); document.body.append(dlg); dlg.showModal();
}
if (NATIVE && dvn.lang) {
  const mine = LANG_LIST.find(l => l.id === navigator.language || l.id.split('-')[0] === navigator.language.split('-')[0]);
  const b = znNew('button', '', 'Language / 语言'); b.id = 'bLang'; b.type = 'button'; b.setAttribute('translate', 'no'); b.title = 'Choose the language of the program'; b.onclick = langOpen;
  const at = znNew('div', 'lgStart'); at.append(b); $('#welcome')?.append(at); if (mine) b.textContent = 'Language: ' + mine.name;
  const h = $('#tipHelp'); if (h) { const c = b.cloneNode(true); c.id = 'bLangHelp'; c.onclick = () => { $('#helpClose').click(); langOpen(); }; h.after(c); }
  try { const now = dvn.langNow; if (now) langSet(JSON.parse(now)); } catch (e) { console.warn('Language:', e); }
}
