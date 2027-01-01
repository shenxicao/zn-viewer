
/* ---------- plane cache ---------- */
const cache = { map: new Map(), flight: new Map(), gen: 0, bytes: 0, max: 600e6 };
function cacheGet(k) { const v = cache.map.get(k); if (v) { cache.map.delete(k); cache.map.set(k, v); } return v; }
function cachePut(k, v) { const old = cache.map.get(k); if (old) { cache.map.delete(k); cache.bytes -= old.byteLength; } cache.map.set(k, v); cache.bytes += v.byteLength; while (cache.bytes > cache.max && cache.map.size > 1) { const [fk, fv] = cache.map.entries().next().value; cache.map.delete(fk); cache.bytes -= fv.byteLength; } }
function cacheClear() { cache.map.clear(); cache.flight.clear(); cache.gen++; cache.bytes = 0; doRender.last = null; }

// Planes being read are shared, so reading ahead during playback never reads a plane twice. Big compressed planes are decoded in the worker pool.
async function getPlane(h, w, z, t) {
  const k = `${w},${z},${t}`, v = cacheGet(k); if (v) return v; let f = cache.flight.get(k); if (f) return f;
  const gen = cache.gen, sec = h.sec(w, z, t);
  f = (async () => {
    const pool = h.rawPlane && h.planeBytes > 2e6 ? riPool() : null, rp = pool && await h.rawPlane(sec);
    const a = rp && rp.comp && rp.bps === h.px.bytes ? shown(h, await pool.run({ raw: rp.raw, comp: rp.comp, bps: rp.bps, W: rp.W, H: rp.H, full: true, lut: h.px.lut, off: h.px.off, q: S.playing ? playBin(h) : 0 }, [rp.raw.buffer], true)) : own(h, (await readSections(h, [sec]))[0]);
    if (gen === cache.gen) cachePut(k, a); return a;
  })();
  cache.flight.set(k, f); const done = () => { if (cache.flight.get(k) === f) cache.flight.delete(k); }; f.then(done, done); return f;
}
const planeSmall = new WeakMap(); // plane -> { q, a }: its q x q mean, painted instead of the full plane while playing when the screen shows fewer pixels anyway
function shown(h, r) { if (r.count) planeCounts.set(r.out, r.count); if (r.small) planeSmall.set(r.out, { q: r.q, a: r.small }); return r.out; }
function playBin(h) { return pcViewLocked() && !PN.on ? 0 : Math.min(vpBig(h) ? 64 : 8, Math.floor(1 / ((PN.on ? pnNow().v.scale : S.view.scale) * (window.devicePixelRatio || 1)))); }
async function getPlanes(h, ws, z, t) {
  const res = [], need = [], gen = cache.gen;
  for (const w of ws) { const k = `${w},${z},${t}`, v = cacheGet(k); if (v) res[w] = v; else need.push(w); }
  if (need.length && h.planeBytes > 2e6) await Promise.all(need.map(async w => { res[w] = await getPlane(h, w, z, t); }));
  else if (need.length) {
    const arrs = await readSections(h, need.map(w => h.sec(w, z, t)));
    need.forEach((w, i) => { const a = own(h, arrs[i]); if (gen === cache.gen) cachePut(`${w},${z},${t}`, a); res[w] = a; });
  }
  return res;
}
function readAhead(h, ws, z, t) { // the frames that come next, while playing or stepping forward through big images
  const step = t === readAhead.t + 1 || t === 0 && readAhead.t === h.nt - 1; readAhead.t = t; if (h.planeBytes <= 2e6 || h.nt < 2 || S.playing && playMode(h) !== 't') return;
  const n = Math.min(S.playing ? 4 : step ? 1 : 0, h.nt - 1, Math.floor(cache.max / (2 * h.planeBytes * ws.length))); for (let i = 1; i <= n; i++) for (const w of ws) getPlane(h, w, z, (t + i) % h.nt).catch(() => {});
}
async function getProj(h, w, t) {
  const k = `P${PC.mode}${PC.z0}-${PC.z1},${w},${t}`; const v = cacheGet(k); if (v) return v;
  const out = await projectSections(h, w, t, PC.mode, PC.z0, PC.z1);
  cachePut(k, out);
  return out;
}

