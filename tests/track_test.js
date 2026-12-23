// Following a cell against a known path: python3 tests/make_track.py DIR; node tests/track_test.js DIR [app executable]
const { _electron: electron } = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path');
const D = path.resolve(process.argv[2]), exe = process.argv[3], T = JSON.parse(fs.readFileSync(path.join(D, 'swim.json')));
let bad = 0; const check = (n, ok, d) => { console.log((ok ? 'ok ' : 'FAIL ') + n + ' — ' + d); if (!ok) bad++; };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zn-track-')), f = path.join(dir, 'swim.tif'); fs.copyFileSync(path.join(D, 'swim.tif'), f);
  const app = await electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [path.resolve(__dirname, '..')]), '--user-data-dir=' + dir + '/set', f] });
  try {
    const p = await app.firstWindow(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.waitForFunction(() => typeof S !== 'undefined' && S.h && S.planes?.[0]);
    const err = (g, t) => { const o = T[t], d = Math.hypot(g[0] - o[0], g[1] - o[1]), a = Math.abs(((g[2] - g[3] - (o[2] - T[g[4]][2])) % 360 + 540) % 360 - 180); return [d, a]; };
    const sum = q => { const e = q.pos.map((g, t) => err([...g, q.pos[q.t0][2], q.t0], t)); return { d: Math.max(...e.map(x => x[0])), md: e.reduce((s, x) => s + x[0], 0) / e.length, a: Math.max(...e.map(x => x[1])) }; };
    for (const t0 of [0, 30]) { // start at the first frame, and in the middle (forwards and backwards)
      const q = await p.evaluate(async ([t0, o]) => { setT(t0); await new Promise(r => setTimeout(r, 200)); PC.track = null; PC.crop = { cx: o[0], cy: o[1], w: 60, h: 40, ang: 0 }; pcUI(); const t = performance.now(); await pcFollow(); return { t0, ms: performance.now() - t, pos: PC.track.pos.map(p => [p.cx, p.cy, p.ang]) }; }, [t0, T[t0]]);
      const s = sum(q); check('crop box from frame ' + (t0 + 1), s.d < 1 && s.a < 3, `position off by ${s.md.toFixed(2)} px on average, ${s.d.toFixed(2)} at most; angle ${s.a.toFixed(1)}° at most; ${Math.round(q.ms)} ms for ${T.length} frames`);
    }
    const r = await p.evaluate(async o => { PC.track = null; PC.crop = null; setT(0); await new Promise(r => setTimeout(r, 200)); const c = riNew('ellipse'); Object.assign(c, { cx: o[0], cy: o[1], rx: 24, ry: 24 }); RI.rois = [c]; RI.sel = c; const tu = document.querySelector('#riRot'); if (tu) tu.checked = true; await riFollow(false); return c.track ? S.h.nt && Array.from({ length: S.h.nt }, (_, t) => { const q = riPose(c, t); return [q.cx, q.cy]; }) : null; }, T[0]);
    const e = r && r.map((g, t) => Math.hypot(g[0] - T[t][0], g[1] - T[t][1])); check('region follows the cell', !!e && Math.max(...e) < 1.5, e ? `off by ${(e.reduce((a, b) => a + b, 0) / e.length).toFixed(2)} px on average, ${Math.max(...e).toFixed(2)} at most` : 'no track');
    check('no page errors', !errs.length, errs.join(' / ') || 'none');
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
