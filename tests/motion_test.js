// Drift correction and finding cells against known movement and known cells: python3 tests/make_motion.py DIR; node tests/motion_test.js DIR [app executable]
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
const D = path.resolve(process.argv[2]), exe = process.argv[3], T = JSON.parse(fs.readFileSync(path.join(D, 'motion.json')));
let bad = 0; const check = (n, ok, d = '') => { console.log((ok ? 'ok ' : 'FAIL ') + n + (d ? ' — ' + d : '')); if (!ok) bad++; };
const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
const score = (P, th = 3.5) => { const left = P.slice(); let k = 0; for (const c of T.cells) { let b = -1, bd = th; left.forEach((p, i) => { const e = Math.hypot(p[0] - c[0], p[1] - c[1]); if (e < bd) { bd = e; b = i; } }); if (b >= 0) { left.splice(b, 1); k++; } } return { recall: k / T.cells.length, precision: P.length ? k / P.length : 0, n: P.length }; };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zn-motion-')); for (const f of ['motion.tif', 'margins.tif', 'badframes.tif']) fs.copyFileSync(path.join(D, f), path.join(dir, f)); fs.writeFileSync(path.join(dir, 'clip.avi'), 'RIFF');
  const open = async f => { const app = await electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [path.resolve(__dirname, '..')]), '--user-data-dir=' + dir + '/set', path.join(dir, f)] }), p = await app.firstWindow(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') p.errs.push(m.text()); }); // errors the program caught and showed as a message count too
    p.on('dialog', d => d.accept().catch(() => {})); if (!/avi$/.test(f)) await p.waitForFunction(() => typeof S !== 'undefined' && S.h && S.planes?.[0]); return { app, p }; };
  const idle = p => p.waitForFunction(() => !RI.busy && !PC.busy && !SD.busy && (RI.rois.length ? RI.res && !RI.stale : true));
  let { app, p } = await open('motion.tif');
  try {
    check('Correct drift is there before any region', await p.evaluate(() => !document.querySelector('#riDrift').disabled && !RI.rois.length && !document.querySelector('#znMove').hidden));
    const m = await p.evaluate(async () => { await riDriftCorrect(); return { dx: [...RI.mc.dx], dy: [...RI.mc.dy], bad: RI.mc.bad }; });
    const e = m.dx.map((v, t) => Math.hypot(v - T.shift[t][0], m.dy[t] - T.shift[t][1])).filter((v, t) => !T.lost.includes(t));
    check('shifts found', med(e) < 0.12 && Math.max(...e) < 0.45, `median error ${med(e).toFixed(3)} px, largest ${Math.max(...e).toFixed(2)} px, over ${m.dx.length} frames`);
    check('frames without a picture are listed, and bridged', JSON.stringify(m.bad) === JSON.stringify(T.lost) && m.bad.every(t => Math.hypot(m.dx[t] - T.shift[t][0], m.dy[t] - T.shift[t][1]) < 1.5), m.bad.map(t => t + 1).join(', '));
    // a region drawn later, on another time point, with the mouse
    await p.evaluate(() => { setT(125); annSetTool('roi'); }); await p.waitForTimeout(400);
    const c = T.cells.slice().sort((a, b) => Math.hypot(a[0] - 128, a[1] - 112) - Math.hypot(b[0] - 128, b[1] - 112))[0], at = [c[0] + T.shift[125][0], c[1] + T.shift[125][1]];
    const q = await p.evaluate(([x, y]) => { const b = document.querySelector('#stage').getBoundingClientRect(), v = S.view; return [[x - 7, y - 7], [x + 7, y + 7]].map(([u, w]) => [b.left + v.ox + u * v.scale, b.top + v.oy + w * v.scale]); }, at);
    await p.mouse.move(...q[0]); await p.mouse.down(); await p.mouse.move((q[0][0] + q[1][0]) / 2, q[1][1], { steps: 3 }); await p.mouse.move(...q[1], { steps: 3 }); await p.mouse.up(); await idle(p);
    const poses = () => p.evaluate(() => Array.from({ length: S.h.nt }, (_, t) => { const o = riPose(RI.rois[0], t); return [o.cx, o.cy]; })), away = P => Math.max(...P.map((o, t) => T.lost.includes(t) ? 0 : Math.hypot(o[0] - c[0] - T.shift[t][0], o[1] - c[1] - T.shift[t][1])));
    const P1 = await poses(); check('a region drawn later moves with the tissue', away(P1) < 1, `at most ${away(P1).toFixed(2)} px from the cell`);
    const F = () => p.evaluate(() => Array.from(RI.res.rois[0].F[0])), f1 = await F();
    check('it is measured where it is, on the original pixels', await p.evaluate(async () => { for (const t of [0, 60, 125, 299]) { const [a] = await readSections(S.h, [S.h.sec(0, S.z, t)]), px = riPixels(RI.rois[0], riPose(RI.rois[0], t), S.h); let s = 0; for (const i of px) s += a[i]; if (Math.abs(s / px.length - RI.res.rois[0].F[0][t]) > 1e-9) return false; } return true; }));
    check('it can be moved by one pixel in every time point', await p.evaluate(() => { const a = [0, 200].map(t => riPose(RI.rois[0], t).cx); RI.sel = RI.rois[0]; edNudge(1, 0); const b = [0, 200].map(t => riPose(RI.rois[0], t).cx); edNudge(-1, 0); return b.every((v, i) => Math.abs(v - a[i] - 1) < 1e-9); })); await idle(p);
    check('a background region stays, unless asked', await p.evaluate(() => { const r = riNew('rect'); Object.assign(r, { cx: 30, cy: 30, rx: 5, ry: 5, bg: true, name: 'Background' }); RI.rois.push(r); riChanged(); const still = [0, 299].every(t => riPose(r, t).cx === 30), box = document.querySelector('#riDriftBg'); setT(299); box.checked = true; box.dispatchEvent(new Event('change')); const moves = riPose(r, 299).cx === 30 && Math.abs(riPose(r, 0).cx - 30 + RI.mc.dx[299]) < 1e-9; box.checked = false; box.dispatchEvent(new Event('change')); return still && moves && riPose(r, 0).cx === 30; })); await idle(p);
    check('table and record name the shift', await p.evaluate(() => { const t = riTable(), r = riRecord('x.csv'); return t.head.includes('tissue shift x (px)') && /Drift correction: whole-field shift/.test(r) && /201, 202, 203/.test(r); }));
    await p.evaluate(() => { document.querySelector('#mcHold').click(); setT(0); }); await p.waitForTimeout(200);
    check('hold still: the cell stays in place on the screen', await p.evaluate(async () => { const w = t => { const o = riPose(RI.rois[0], t); return [S.view.ox + o.cx * S.view.scale, S.view.oy + o.cy * S.view.scale]; }; setT(10); await new Promise(r => setTimeout(r, 300)); const a = w(10); setT(290); await new Promise(r => setTimeout(r, 300)); const b = w(290); return Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01; }));
    await app.close(); ({ app, p } = await open('motion.tif')); await p.waitForFunction(() => RI.res && !RI.busy);
    const P2 = await poses(), f2 = await F(); check('saved and read back', await p.evaluate(() => !!RI.mc) && P2.every((o, t) => Math.hypot(o[0] - P1[t][0], o[1] - P1[t][1]) < 1e-9) && f2.every((v, t) => Math.abs(v - f1[t]) < 1e-9));
    // finding cells in the corrected movie. Regions are given at time point 1, as are the known cells
    const find = async o => { await idle(p); return p.evaluate(async o => { SD.from = o.from || 'both'; SD.look = o.look || 'bright'; SD.gap = o.gap || 2; SD.corrGap = o.gap || 1.2; RI.rois = []; sdInvalidate(); await sdDetect(); const said = $('#toast').textContent; if (!/^Found \d/.test(said)) throw Error('Find cells said: ' + said); const [x, y] = mcAt(0); return RI.rois.map(r => [r.cx + x, r.cy + y]); }, o); };
    const show = s => `${s.n} spots, found ${Math.round(100 * s.recall)}%, right ${Math.round(100 * s.precision)}%`;
    const dark = score(await find({ look: 'dark' })), corr = score(await find({ from: 'corr' })), bright = score(await find({}));
    check('cells with dark centers', dark.recall > 0.9 && dark.precision > 0.5, show(dark) + `; as bright spots: ${show(bright)}`); { // both ways side by side: the same regions as Find cells gives, and nothing changes before a picture is picked
      await idle(p); const r = await p.evaluate(async () => { SD.from = 'both'; SD.look = 'bright'; SD.gap = 2; SD.corrGap = 1.2; const old = RI.rois; await sdCompare(); const C = SD.cmp, n = [C.two.bright.length, C.two.dark.length, C.two.corr?.length], same = RI.rois === old, box = [...document.querySelectorAll('#sdCmp [data-use]')].map(b => b.textContent); document.querySelector('[data-use=dark]').click(); return { n, same, box }; });
      await p.waitForFunction(() => SD.look === 'dark' && !SD.cmp && !SD.busy); const n = await p.evaluate(() => RI.rois.length); check('both ways can be compared', r.n[0] === bright.n && r.n[1] === dark.n && r.n[2] === corr.n && r.same && n === dark.n && /84 regions/.test(r.box[1]), JSON.stringify([r, n, bright.n, dark.n])); }
    { // compared again while regions are still being measured: the third result comes all the same
      await idle(p); const r = await p.evaluate(async () => { SD.from = 'both'; const job = sdCompare(), t = setInterval(() => { if (SD.cmp) { clearInterval(t); RI.busy = true; setTimeout(() => { RI.busy = false; riUI(); }, 1500); } }, 0); await job; clearInterval(t); const n = SD.cmp?.two.corr?.length; sdCmpOff(); return n; }); check('comparing while regions are measured', r === corr.n, String(r)); }
    check('correlation map', corr.recall > 0.9 && corr.precision > 0.9, show(corr));
    await idle(p); await p.evaluate(() => { document.querySelector('#riDrift').click(); }); await idle(p);
    check('undo', await p.evaluate(() => !RI.mc && !riDrifted() && riPose(RI.rois[0], 0).cx === riPose(RI.rois[0], 299).cx && document.querySelector('#mcRow').style.display === 'none'));
    const raw = score(await find({ from: 'corr' })); check('the correction is what makes the map work', raw.recall < corr.recall, 'without it: ' + show(raw));
    check('regions from version 2.8.6 with a drift track of their own', await p.evaluate(() => { const n = S.h.nt, r = riFromFile({ name: 'a', shape: 'oval', x: 50, y: 50, half_width: 4, half_height: 4, followed: { by: 'Drift correction: whole-field shift', positions: Array.from({ length: n }, (_, t) => [50 + t / 100, 50, 0]) } }, S.h); RI.rois = [r]; riChanged(); const a = riDrifted() && Math.abs(riPose(r, 100).cx - 51) < 1e-9; mcUndo(); return a && !riDrifted() && riPose(r, 100).cx === 50; }));
    check('no page errors', !p.errs.length, p.errs.join(' / '));
    await app.close(); ({ app, p } = await open('margins.tif'));
    const lim = [Math.max(...T.shift.map(s => Math.round(s[0]))), Math.max(...T.shift.map(s => Math.round(s[1]))), Math.min(...T.shift.map(s => Math.round(s[1])))];
    for (const o of [{ look: 'dark' }, { from: 'corr' }, { from: 'act' }]) { const P = await find(o), out = P.filter(([x, y]) => x + y < 60 || x > 256 - lim[0] || y > 224 - lim[1] || y < -lim[2]); check(`no spots in margins without data (${o.from || o.look})`, P.length > (o.from === 'act' ? 0 : 20) && !out.length, `${P.length} spots, ${out.length} in the margins`); }
    check('no page errors', !p.errs.length, p.errs.join(' / '));
    // a few frames that are mostly margin must not hide the picture, and must not count as signal
    await idle(p); const usual = { d: await find({ look: 'dark' }), c: await find({ from: 'corr' }), a: await find({ from: 'act' }), v: await p.evaluate(() => SD.maps.valid.reduce((s, v) => s + v, 0)) };
    await app.close(); ({ app, p } = await open('badframes.tif')); const bad = { d: await find({ look: 'dark' }), c: await find({ from: 'corr' }), a: await find({ from: 'act' }), v: await p.evaluate(() => SD.maps.valid.reduce((s, v) => s + v, 0)) };
    const both = (a, b) => a.filter(([x, y]) => b.some(([u, v]) => Math.hypot(x - u, y - v) <= 5)).length / Math.max(1, a.length);
    check('no spot in the outermost pixels', [...bad.c, ...bad.a, ...usual.c, ...usual.a].every(([x, y]) => x > 3 && y > 3 && x < 253 && y < 221));
    check('frames that are mostly margin are left out', bad.v > 0.97 * usual.v && both(usual.d, bad.d) > 0.9 && both(usual.c, bad.c) > 0.9 && both(bad.c, usual.c) > 0.9 && bad.a.length <= usual.a.length + 2, `searched ${bad.v} of ${usual.v} px; dark ${bad.d.length} of ${usual.d.length}, correlation ${bad.c.length} of ${usual.c.length}, activity ${bad.a.length} of ${usual.a.length}`);
    check('no page errors', !p.errs.length, p.errs.join(' / '));
    await app.close(); ({ app, p } = await open('clip.avi')); await p.waitForTimeout(1500);
    const said = await p.evaluate(() => document.querySelector('#toast').textContent); check('a video file gets an answer', /clip\.avi.*video.*Fiji/.test(said), said);
  } finally { await app.close().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
