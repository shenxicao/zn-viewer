// Light and dark: the program follows the computer, a choice of the user wins, every text can be read, and no picture or number changes.
// node tests/theme_test.js movie.tif [program] [--shots FOLDER]
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), root = path.resolve(__dirname, '..');
const arg = process.argv.slice(2), si = arg.indexOf('--shots'), shots = si >= 0 ? arg.splice(si, 2)[1] : null, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zn-theme-')), file = path.join(dir, 'm.tif'); let bad = 0; const errs = [];
const ok = (n, c, x = '') => { console.log((c ? 'ok ' : 'FAIL ') + n + (x ? ' — ' + x : '')); if (!c) bad++; };
// texts on the page whose color is too close to what is behind them (WCAG contrast below 3, or 1.5 for what is switched off)
const faint = () => {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); cv.canvas.width = cv.canvas.height = 1;
  const memo = {}, rgba = s => memo[s] ||= (cv.clearRect(0, 0, 1, 1), cv.fillStyle = s, cv.fillRect(0, 0, 1, 1), [...cv.getImageData(0, 0, 1, 1).data].map((v, i) => i < 3 ? v : v / 255));
  const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])), lum = c => c.slice(0, 3).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  const out = new Map(), walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n = 0;
  for (let t; t = walk.nextNode();) {
    const e = t.parentElement; if (!t.data.trim() || !e || e.closest('script,style,option,canvas,#stage') && !e.closest('#welcome')) continue; const r = e.getBoundingClientRect(); if (!r.width || !r.height || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const chain = []; let alpha = 1, pic = false; for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x); alpha *= +c.opacity; if (c.backgroundImage !== 'none') pic = true; chain.push(rgba(c.backgroundColor)); if (chain.at(-1)[3] === 1) break; if (c.position === 'absolute' && x.closest('#center') && !x.closest('#welcome')) pic = true; } if (pic) continue;
    const back = chain.reverse().reduce((b, c) => over(c, b), [0, 0, 0]), ink = rgba(getComputedStyle(e).color), a = lum(over([...ink.slice(0, 3), ink[3] * alpha], back)), b = lum(back), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); n++;
    if (k < (e.closest(':disabled') || alpha < .9 ? 1.5 : 3)) { const id = e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + e.className, p = e.parentElement; out.set((p?.id ? '#' + p.id : '.' + (p?.className || '')) + ' > ' + id, t.data.trim().slice(0, 24) + ' ' + k.toFixed(1)); }
  }
  return { n, out: [...out].map(x => x.join(': ')) };
};
(async () => {
  if (!arg[0]) { console.log('give a movie'); process.exit(1); } fs.copyFileSync(arg[0], file); if (shots) fs.mkdirSync(shots, { recursive: true });
  const start = img => electron.launch({ executablePath: arg[1] || require('electron'), args: [...(arg[1] ? [] : [root]), '--user-data-dir=' + path.join(dir, 'set'), ...(img ? [file] : [])], colorScheme: null }); let app = await start(true);
  const sys = async v => { // on Linux the answer of the program can get lost while every window changes its colors: ask again
    for (let i = 0; ; i++) try { if (await app.evaluate(({ nativeTheme }, v) => { nativeTheme.themeSource = v; return nativeTheme.themeSource; }, v) === v) return; } catch (e) { if (i > 3 || !/garbage collected/.test(e.message)) throw e; }
  }, first = async img => { const p = await app.firstWindow(); p.setDefaultTimeout(20000); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', d => d.accept()); await p.waitForFunction(img => typeof S !== 'undefined' && document.documentElement.dataset.theme && (!img || S.h && S.planes?.[0]), img); return p; };
  try {
    let p = await first(true); await p.evaluate(() => { store.set('tipsOff', true); tipEnd(); wsPick('calcium'); });
    const theme = () => p.evaluate(() => document.documentElement.dataset.theme), is = t => p.waitForFunction(t => document.documentElement.dataset.theme === t, t, { timeout: 4000 }).then(() => true, () => false);
    await sys('dark'); ok('a new user: dark computer, dark program', await is('dark')); await sys('light'); ok('the computer changes to light: so does the open program', await is('light'));
    await p.click('#bLook'); ok('Follow system is chosen', await p.textContent('#lookSec .lookSeg button.on') === 'Follow system'); ok('all four names fit', await p.evaluate(() => [...document.querySelectorAll('#lookSec .lookSeg button')].every(b => b.scrollWidth <= b.clientWidth + 1)));
    await p.click('#lookSec .lookSeg button:has-text("Dark")'); ok('a choice wins over the computer', await theme() === 'dark'); await sys('dark'); await sys('light'); await p.waitForTimeout(300); ok('and stays when the computer changes', await theme() === 'dark');
    await p.click('#lookSec button:has-text("Reset appearance")'); ok('Reset follows the computer again', await is('light')); await p.keyboard.press('Escape');

    // the same picture and numbers in both
    await p.evaluate(() => { const mk = (x, y) => Object.assign(riNew('ellipse'), { name: 'r' + x, cx: S.h.nx * x, cy: S.h.ny * y, rx: 6, ry: 5 }); RI.rois = [mk(.3, .3), mk(.6, .6)]; riChanged(); stimSet([{ name: 'odor', a: 60, b: 64 }]); });
    const idle = () => p.waitForFunction(() => !RI.busy && !PC.busy && !SD.busy && RI.res && !RI.stale); await idle();
    const sum = () => p.evaluate(async () => { draw(); const h = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16), c = [...document.querySelectorAll('#stage canvas,#center canvas')].filter(c => c.width * c.height > 1e5 && !c.closest('#riPanel')).sort((a, b) => b.width * b.height - a.width * a.height)[0]; return [c.id, await h(c.getContext('2d').getImageData(0, 0, c.width, c.height).data), await h(new TextEncoder().encode(JSON.stringify([riPlotData().series.map(s => Array.from(s.v)), S.ch.map(c => [c.min, c.max])])))].join(' '); });
    const a = await sum(); await sys('dark'); await is('dark'); await p.waitForTimeout(300); const b = await sum(); ok('the image on the screen and the curves are the same in light and dark', a === b, a + ' | ' + b);

    // everything can be read
    const views = [];
    for (const k of ['regions', 'stimulus', 'results', 'display']) views.push(['calcium ' + k, k => { wsPick('calcium'); pgGo(k); for (const g of znGroups()) znFold(g, false); for (const d of document.querySelectorAll('#right details')) d.open = true; }, k]);
    for (const k of await p.evaluate(() => Object.keys(WS_DEF).filter(k => k !== 'calcium' && k !== '3d'))) views.push(['tab ' + k, k => { wsPick(k); }, k]);
    views.push(['function list', () => $('#wsPlus').click()], ['appearance', () => { wsPick('calcium'); lookOpen(); }], ['help', () => { lookClose(); $('#bHelp').click(); }], ['file menu', () => { $('#znDialog')?.close?.(); $('#bFile').click(); }], ['message', () => { toast('A problem'); }], ['good message', () => { toastOk('Saved'); }]);
    for (const lang of ['en', 'zh-CN']) {
      if (lang !== 'en') await p.evaluate(j => langSet(JSON.parse(j)), fs.readFileSync(path.join(root, 'lang/zh-CN.json'), 'utf8'));
      for (const [name, go, x] of views) {
        await p.evaluate(go, x);
        for (const t of ['light', 'dark']) { await sys(t); await is(t); await p.waitForTimeout(350); const f = await p.evaluate(faint); ok([lang, name, t].join(', ') + ': every text can be read', f.n > 5 && !f.out.length, f.n + ' texts ' + f.out.slice(0, 12).join(' | ')); if (shots) await p.screenshot({ path: path.join(shots, [lang, name.replace(/ /g, '-'), t].join('_') + '.png') }); }
        await p.keyboard.press('Escape'); await p.evaluate(() => { $('#toast').style.display = 'none'; });
      }
    }

    const seen = await p.evaluate(() => LOOK_ACCENTS.concat([['', '#ffffff'], ['', '#ffff00']]).map(a => { const q = {}; for (const t of ['light', 'dark']) { Object.assign(LOOK, { theme: t, accent: a[1] }); lookApply(); q[t] = getComputedStyle(document.documentElement).getPropertyValue('--accent-fill'); } return q; })); ok('every accent color is darkened only as far as white text needs', seen[0].dark !== '#ffffff' && seen.every(q => /^#[0-9a-f]{6}$/.test(q.light) && /^#[0-9a-f]{6}$/.test(q.dark)), JSON.stringify(seen));
    // settings of 2.8.8 name a theme
    await p.evaluate(() => { store.set('look', { ...LOOK_DEF, theme: 'midnight' }); }); await app.close(); app = await start(); p = await first(); await sys('light'); await p.waitForTimeout(300); ok('who chose a theme before this version keeps it', await theme() === 'midnight');
    for (const t of ['light', 'dark']) { await p.evaluate(t => lookSet('theme', t), t); await p.waitForTimeout(300); const f = await p.evaluate(faint); f.out.push(...await p.evaluate(() => getComputedStyle($('#cv')).visibility === 'hidden' ? [] : ['a black picture behind the words'])); ok('start page, ' + t + ': every text can be read', f.n > 5 && !f.out.length, f.out.join(' | ')); if (shots) await p.screenshot({ path: path.join(shots, 'start_' + t + '.png') }); }
    await p.evaluate(() => { store.set('look', { ...LOOK_DEF, theme: 'light' }); }); await p.addInitScript(() => { new MutationObserver((l, o) => { if (document.body) { window.early = document.documentElement.dataset.theme; o.disconnect(); } }).observe(document, { childList: true, subtree: true }); });
    await sys('dark'); await p.reload(); await p.waitForFunction(() => typeof S !== 'undefined' && document.documentElement.dataset.theme); ok('the choice is known before the page is drawn, so the window does not flash', await p.evaluate(() => window.early) === 'light');
    const paint = await p.evaluate(() => performance.getEntriesByType('paint')[0]?.startTime); console.log('first paint after ' + Math.round(paint) + ' ms');
    ok('no error on the page', !errs.length, errs.slice(0, 3).join(' | '));
  } catch (e) { ok('ran to the end', false, e.message.slice(0, 300)); } finally { await app.close().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
  process.exit(bad ? 1 : 0);
})();
