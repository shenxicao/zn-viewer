/* ================= following a cell through time (tracking + registration) ================= */
// The crop box is treated as a template. In each next time point the box is moved and turned to where the picture inside it
// matches best (normalized cross-correlation, so fading does not matter), searching coarse to fine. The template is refreshed
// slowly so the match follows the cell as it changes.
function trkImage(a, nx, ny, flipY, ds) {
  // plane -> small float picture, top row first, averaged over ds×ds pixels
  if (ds === 1 && !flipY && (a instanceof Uint16Array || a instanceof Uint8Array || a instanceof Float32Array)) return {
    d: a,
    w: nx,
    h: ny,
    ds
  }; // nothing to average: use the plane itself
  // mean of ds x ds pixels
  const w = Math.floor(nx / ds), h = Math.floor(ny / ds), out = new Float32Array(w * h), inv = 1 / (ds * ds);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let j = 0; j < ds; j++) {
      const yy = y * ds + j, row = (flipY ? ny - 1 - yy : yy) * nx + x * ds;
      for (let i = 0; i < ds; i++) s += a[row + i];
    }
    out[y * w + x] = s * inv;
  }
  return { d: out, w, h, ds };
}
function trkPlanes(h, w, z, proj, z0, z1) { // t -> plane to follow in; big planes are read ahead in the direction of the pass, several at once
  let last = -1; const n = proj || h.planeBytes <= 2e6 ? 0 : Math.min(6, Math.floor(cache.max / (2 * h.planeBytes)));
  return t => {
    const dir = t >= last ? 1 : -1; last = t; if (proj) return projectSections(h, w, t, proj, z0, z1);
    const p = getPlane(h, w, z, t); for (let i = 1; i <= n; i++) { const q = t + i * dir; if (q >= 0 && q < h.nt) getPlane(h, w, z, q).catch(() => {}); } return p;
  };
}
function trkGrid(box, ds) {
  // sample points of the box (in box coordinates) and their weights: a soft ellipse, so neighbors in the corners count little
  const gw = Math.max(8, Math.round(box.w / ds)),
    gh = Math.max(8, Math.round(box.h / ds)),
    n = gw * gh,
    u = new Float32Array(n),
    v = new Float32Array(n),
    wt = new Float32Array(n);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const k = j * gw + i;
    u[k] = ((i + .5) / gw - .5) * box.w;
    v[k] = ((j + .5) / gh - .5) * box.h;
    const r = Math.hypot(u[k] / (box.w / 2), v[k] / (box.h / 2)),
      e = r <= 0.7 ? 1 : r >= 1.05 ? 0 : 1 - (r - 0.7) / 0.35;
    wt[k] = e * e * (3 - 2 * e);
  }
  return { gw, gh, n, u, v, wt };
}
function trkSample(img, g, cx, cy, angDeg, out, stride) {
  // picture values under the box placed at (cx, cy, ang)
  // bilinear interpolation of the picture at the template's points, placed at (cx, cy) and turned by ang
  const t = angDeg * Math.PI / 180,
    cs = Math.cos(t),
    sn = Math.sin(t),
    d = img.d,
    w = img.w,
    h = img.h,
    inv = 1 / img.ds;
  for (let k = 0; k < g.n; k += stride) {
    let x = (cx + g.u[k] * cs - g.v[k] * sn) * inv - 0.5, y = (cy + g.u[k] * sn + g.v[k] * cs) * inv - 0.5;
    if (x < -0.5 || y < -0.5 || x > w - 0.5 || y > h - 0.5) {
      out[k] = NaN;
      continue;
    } // outside the picture: not counted
    if (x < 0) x = 0;
    else if (x > w - 1.001) x = w - 1.001;
    if (y < 0) y = 0;
    else if (y > h - 1.001) y = h - 1.001;
    const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, p = yi * w + xi;
    out[k] = (d[p] * (1 - fx) + d[p + 1] * fx) * (1 - fy) + (d[p + w] * (1 - fx) + d[p + w + 1] * fx) * fy;
  }
}
function trkNormalize(p, g) {
  // zero weighted mean, unit weighted spread
  // (p - weighted mean) / weighted SD: brightness and contrast no longer matter
  let sw = 0, s = 0;
  for (let k = 0; k < g.n; k++) {
    if (p[k] !== p[k]) continue;
    sw += g.wt[k];
    s += g.wt[k] * p[k];
  }
  const m = sw ? s / sw : 0;
  let q = 0;
  for (let k = 0; k < g.n; k++) {
    if (p[k] !== p[k]) continue;
    p[k] -= m;
    q += g.wt[k] * p[k] * p[k];
  }
  const sd = Math.sqrt(q / (sw || 1)) || 1;
  for (let k = 0; k < g.n; k++) if (p[k] === p[k]) p[k] /= sd;
}
function trkScore(tpl, p, g, stride) {
  // weighted correlation of the template with a candidate patch, over the points both have
  // weighted Pearson correlation r = cov(a, b) / sqrt(var(a) var(b)), also called normalized cross-correlation
  let sw = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, all = 0;
  for (let k = 0; k < g.n; k += stride) {
    const w = g.wt[k];
    if (!w) continue;
    all += w;
    const b = p[k], a = tpl[k];
    if (b !== b || a !== a) continue;
    sw += w;
    sa += w * a;
    sb += w * b;
    saa += w * a * a;
    sbb += w * b * b;
    sab += w * a * b;
  }
  if (sw < 0.5 * all) return -1; // more than half of the box is off the picture
  const ma = sa / sw, mb = sb / sw, va = saa / sw - ma * ma, vb = sbb / sw - mb * mb;
  if (!(va > 1e-9) || !(vb > 1e-9)) return -1;
  return (sab / sw - ma * mb) / Math.sqrt(va * vb);
}
function trkStep(img, g, tpl, pose, opt, buf) {
  // Look nearby first. If the match is poor the cell may have swung round, so look over all turns; if it is still poor it may
  // have moved far, so look over a wider area. A farther answer must be clearly better to be preferred.
  let r = trkStep1(img, g, tpl, pose, opt, buf, Math.min(30, opt.maxTurn), opt.maxShift);
  if (r.score < 0.9 && opt.rotate && opt.maxTurn > 30) {
    const r2 = trkStep1(img, g, tpl, pose, opt, buf, opt.maxTurn, opt.maxShift);
    if (r2.score > r.score + 0.02) r = r2;
  }
  if (r.score < 0.75) {
    const r3 = trkStep1(img, g, tpl, pose, opt, buf, opt.maxTurn, opt.maxShift * 2.5);
    if (r3.score > r.score + 0.05) r = r3;
  }
  return r;
}
function trkStep1(img, g, tpl, pose, opt, buf, maxTurn, D) {
  // best pose of the box in a new picture, starting from the previous pose
  const ds = img.ds, A = opt.rotate ? maxTurn : 0, W = img.w * ds, H = img.h * ds;
  // a small cost for far moves, so that of two equal matches the nearer one wins
  const pen = (dx, dy, da) => 0.04 * ((dx * dx + dy * dy) / (D * D) + (A ? da * da / (A * A) : 0));
  const evalAt = (dx, dy, da, stride) => {
    const x = pose.cx + dx, y = pose.cy + dy;
    if (x < 0 || y < 0 || x > W || y > H) return -2; /* the cell's center stays on the picture */
    trkSample(img, g, pose.cx + dx, pose.cy + dy, pose.ang + da, buf, stride);
    return trkScore(tpl, buf, g, stride) - pen(dx, dy, da);
  };
  // coarse: every other shift position, 5° steps, a thinned set of points; keep the three best
  // full search on a coarse grid; the best three are refined below
  const st = Math.max(2, 2 * ds), aStep = 5, top = [];
  for (let da = -A; da <= A + 1e-6; da += aStep) for (let dy = -D; dy <= D + 1e-6; dy += st) for (let dx = -D; dx <= D + 1e-6; dx += st) {
    const s = evalAt(dx, dy, da, 3);
    if (top.length < 3 || s > top[top.length - 1].s) {
      top.push({ s, dx, dy, da });
      top.sort((p, q) => q.s - p.s);
      if (top.length > 3) top.pop();
    }
  }
  let best = null;
  // hill climbing with ever smaller steps
  for (const c of top) {
    // refine each in two rounds with all points
    let b = { s: evalAt(c.dx, c.dy, c.da, 1), dx: c.dx, dy: c.dy, da: c.da };
    for (const [sh, an] of [[st / 2, 2.5], [st / 4, 1.25], [Math.max(0.5, st / 8), 0.6]]) {
      let improved = true, guard = 0;
      while (improved && guard++ < 6) {
        improved = false;
        for (const [ox, oy, oa] of [[sh, 0, 0], [-sh, 0, 0], [0, sh, 0], [0, -sh, 0], [0, 0, an], [0, 0, -an]]) {
          if (oa && !A) continue;
          const s = evalAt(b.dx + ox, b.dy + oy, b.da + oa, 1);
          if (s > b.s + 1e-6) {
            b = { s, dx: b.dx + ox, dy: b.dy + oy, da: b.da + oa };
            improved = true;
          }
        }
      }
    }
    if (!best || b.s > best.s) best = b;
  }
  const np = { cx: pose.cx + best.dx, cy: pose.cy + best.dy, ang: pose.ang + best.da };
  trkSample(img, g, np.cx, np.cy, np.ang, buf, 1);
  const score = trkScore(tpl, buf, g, 1);
  return { pose: np, score };
}
function trkRefine(img, g, tpl, pose, buf) {
  // final alignment on a finer picture, in steps down to a quarter pixel and an eighth of a degree
  const at = (cx, cy, ang) => {
    trkSample(img, g, cx, cy, ang, buf, 1);
    return trkScore(tpl, buf, g, 1);
  };
  let b = { cx: pose.cx, cy: pose.cy, ang: pose.ang, s: at(pose.cx, pose.cy, pose.ang) };
  for (const [sh, an] of [[1, 0.5], [0.5, 0.25], [0.25, 0.125]]) {
    let improved = true, guard = 0;
    while (improved && guard++ < 8) {
      improved = false;
      for (const [ox, oy, oa] of [[sh, 0, 0], [-sh, 0, 0], [0, sh, 0], [0, -sh, 0], [0, 0, an], [0, 0, -an]]) {
        const s = at(b.cx + ox, b.cy + oy, b.ang + oa);
        if (s > b.s + 1e-7) {
          b = { cx: b.cx + ox, cy: b.cy + oy, ang: b.ang + oa, s };
          improved = true;
        }
      }
    }
  }
  return { cx: b.cx, cy: b.cy, ang: b.ang };
}
// getImg(t) -> Promise of trkImage for time point t (with .fine, a finer trkImage of the same plane, for the final alignment). Follows from tStart towards tEnd (either direction).
// Returns { poses: Map t -> {cx, cy, ang}, scores: Map t -> match quality }.
async function trkFollow(getImg, box, tStart, tEnd, opt, onProgress) {
  const ds = opt.ds, g = trkGrid(box, ds), buf = new Float32Array(g.n), tpl = new Float32Array(g.n);
  let pose = { cx: box.cx, cy: box.cy, ang: box.ang };
  const img0 = await getImg(tStart);
  if (!img0) return { poses: new Map(), scores: new Map() }; // cancelled at once
  trkSample(img0, g, pose.cx, pose.cy, pose.ang, tpl, 1);
  trkNormalize(tpl, g);
  const gF = img0.fine ? trkGrid(box, opt.dsFine) : null,
    bufF = gF && new Float32Array(gF.n),
    tplF = gF && new Float32Array(gF.n);
  if (gF) {
    trkSample(img0.fine, gF, pose.cx, pose.cy, pose.ang, tplF, 1);
    trkNormalize(tplF, gF);
  }
  const poses = new Map([[tStart, pose]]),
    scores = new Map([[tStart, 1]]),
    dir = tEnd >= tStart ? 1 : -1,
    total = Math.abs(tEnd - tStart);
  for (let t = tStart + dir, i = 1; dir > 0 ? t <= tEnd : t >= tEnd; t += dir, i++) {
    const img = await getImg(t);
    if (!img) break;
    // best place at t, searched around the place at the previous time point
    const r = trkStep(img, g, tpl, pose, opt, buf);
    pose = r.pose;
    if (gF && img.fine && r.score > 0.3 && !opt.noFine) pose = trkRefine(img.fine, gF, tplF, pose, bufF);
    poses.set(t, pose);
    scores.set(t, r.score);
    // refresh the template slowly (less when the match was poor, so a bad frame does not spoil it)
    trkSample(img, g, pose.cx, pose.cy, pose.ang, buf, 1);
    trkNormalize(buf, g);
    // template = (1 - al) x template + al x new picture
    const al = r.score > 0.5 ? opt.update : r.score > 0.3 ? opt.update / 3 : 0;
    if (al) {
      for (let k = 0; k < g.n; k++) {
        const b = buf[k];
        if (b !== b) continue;
        tpl[k] = tpl[k] !== tpl[k] ? b : (1 - al) * tpl[k] + al * b;
      }
      trkNormalize(tpl, g);
    }
    if (al && gF && img.fine) {
      trkSample(img.fine, gF, pose.cx, pose.cy, pose.ang, bufF, 1);
      trkNormalize(bufF, gF);
      for (let k = 0; k < gF.n; k++) {
        const b = bufF[k];
        if (b !== b) continue;
        tplF[k] = tplF[k] !== tplF[k] ? b : (1 - al) * tplF[k] + al * b;
      }
      trkNormalize(tplF, gF);
    }
    if (onProgress && onProgress(i, total) === false) break;
  }
  return { poses, scores };
}
function trkSmooth(pos) {
  // light 3-point smoothing of a run of poses to take out jitter
  const n = pos.length;
  if (n < 3) return pos;
  const out = pos.map(p => Object.assign({}, p));
  for (let i = 1; i < n - 1; i++) for (const k of ['cx', 'cy', 'ang']) out[i][k] = 0.25 * pos[i - 1][k] + 0.5 * pos[i][k] + 0.25 * pos[i + 1][k];
  return out;
}
const trkDefaults = box => ({
  ds: Math.max(1, Math.round(Math.max(box.w, box.h) / 56)),
  dsFine: Math.max(1, Math.round(Math.max(box.w, box.h) / 125)),
  maxShift: Math.max(10, 0.3 * Math.min(box.w, box.h)),
  maxTurn: 90,
  rotate: true,
  update: 0.3
});
/* ---------- following a cell: the crop box moves and turns with the cell in every time point ---------- */
PC.track = null; PC.lock = false; PC.fix = false; PC.cancel = false; PC.lockZoom = null; PC.lockK = 1; PC.smooth = store.get('smooth', true) !== false;
const pcR1 = v => Math.round(v * 10) / 10;
function pcRectAt(t) { // the crop box for time point t
  const c = PC.crop; if (!c) return null; const p = PC.track && !PC.fix && PC.track.pos[t]; if (!p) return c;
  return { cx: p.cx, cy: p.cy, ang: p.ang, w: c.w, h: c.h };
}
function pcSyncTrack() { // keep the box drawn on screen on the cell for the time point shown
  if (!PC.track || !PC.crop || PC.act || PC.fix || !S.h) return; const p = PC.track.pos[S.t]; if (!p) return;
  PC.crop.cx = p.cx; PC.crop.cy = p.cy; PC.crop.ang = pcR1(p.ang); PC.ang = PC.crop.ang;
}
function pcTrackReframe() { // the user moved or turned the box while following: shift the framing the same way in every time point
  const T = PC.track; if (!T || PC.fix || !PC.crop) return; const o = T.pos[S.t]; if (!o) return;
  const old = { cx: o.cx, cy: o.cy, ang: pcR1(o.ang) }, dA = PC.crop.ang - old.ang, dl = pcLocal(old, PC.crop.cx, PC.crop.cy);
  if (Math.abs(dA) < 1e-6 && Math.hypot(dl[0], dl[1]) < 1e-6) return;
  for (const p of T.pos) { if (!p) continue; const [x, y] = pcCorner(p, dl[0], dl[1]); p.cx = x; p.cy = y; p.ang += dA; }
  pcTrackStore();
}
function pcTrackKey() { const n = S.openNode; return n && n.src.path ? n.src.path : null; }
function pcTrackStore() { // remembered on this computer, so the cell is still followed when the image is opened again
  const key = pcTrackKey(), h = S.h; if (!key || !h) return; let all = store.get('tracks', []); if (!Array.isArray(all)) all = [];
  all = all.filter(e => e.key !== key);
  if (PC.track && PC.crop) all.push({ key, nt: h.nt, nx: h.nx, ny: h.ny, w: PC.crop.w, h: PC.crop.h, pos: PC.track.pos.map(p => [pcR1(p.cx), pcR1(p.cy), pcR1(p.ang)]), score: Array.from(PC.track.score, v => Math.round(v * 100) / 100), by: PC.track.by || '' });
  while (all.length > 25) all.shift();
  store.set('tracks', all);
}
function pcTrackRestore(h) {
  const key = pcTrackKey(); if (!key) return; const all = store.get('tracks', []); if (!Array.isArray(all)) return;
  const e = all.find(x => x.key === key); if (!e || e.nt !== h.nt || e.nx !== h.nx || e.ny !== h.ny || !Array.isArray(e.pos) || e.pos.length !== h.nt) return;
  PC.track = { pos: e.pos.map(p => ({ cx: p[0], cy: p[1], ang: p[2] })), score: Float32Array.from(e.score || []), by: e.by || '' };
  const p = PC.track.pos[clamp(S.t, 0, h.nt - 1)]; PC.crop = { cx: p.cx, cy: p.cy, ang: pcR1(p.ang), w: e.w, h: e.h };
}
function pcJumps(P, size) { // time points at which a followed box or region moved by more than half its own width at once, and much farther than it usually does: it may now lie on a neighbor
  if (!P || P.length < 3) return []; const at = p => Array.isArray(p) ? p : [p.cx, p.cy], step = P.map((p, t) => { if (!t) return 0; const a = at(p), b = at(P[t - 1]); return Math.hypot(a[0] - b[0], a[1] - b[1]); });
  const usual = step.slice(1).sort((a, b) => a - b)[(P.length - 1) >> 1], far = Math.max(3, size, 5 * usual); return step.flatMap((d, t) => d > far ? [t] : []);
}
function pcTrackInfo() {
  const T = PC.track, h = S.h; if (!T || !h) return '';
  const sc = Array.from(T.score), sorted = sc.slice().sort((a, b) => a - b), med = sorted[sorted.length >> 1] || 1, lim = Math.min(0.8, med - 0.15);
  const low = []; sc.forEach((v, t) => { if (v < lim && (!low.length || t - low[low.length - 1] > 3)) low.push(t); });
  const far = pcJumps(PC.track.pos, PC.crop ? Math.min(PC.crop.w, PC.crop.h) / 2 : 0);
  return `Following this cell through all ${h.nt} time points. ` + (far.length ? `The box moved unusually far in one step at time point${far.length > 1 ? 's' : ''} ${far.slice(0, 8).map(t => t + 1).join(', ')}${far.length > 8 ? '…' : ''}. It may now lie on a neighboring cell: look there, and if it is on the wrong cell, use "Fix from here".` : low.length ? `The match was weak at time point${low.length > 1 ? 's' : ''} ${low.slice(0, 8).map(t => t + 1).join(', ')}${low.length > 8 ? '…' : ''} — check there; if the box is on the wrong cell, go to that time point and use "Fix from here".` : 'The match stayed good throughout.') + ' Drag or turn the box to re-frame the cell in every time point.';
}
function pcFollowUI() {
  if (!$('#trkGo')) return; const h = S.h, on = !!h, T = !!PC.track, can = on && h.nt > 1 && !!PC.crop && !PC.busy;
  const sel = $('#trkCh'), sig = on ? S.ch.map((c, i) => chanDesc(c, i)).join('|') : ''; if (on && sel.dataset.sig !== sig) { sel.dataset.sig = sig; sel.innerHTML = ''; S.ch.forEach((c, i) => { const o = document.createElement('option'); o.value = i; o.textContent = chanDesc(c, i); sel.appendChild(o); }); sel.value = String(clamp(S.selCh || 0, 0, S.ch.length - 1)); }
  $('#pcSec').classList.toggle('znFollowing', !!T); $('#trkGo').style.display = !T || PC.fix ? '' : 'none'; $('#trkGo').textContent = PC.busy && PC.following ? 'Following…' : PC.fix ? 'Follow from here' : 'Follow cell through time'; $('#trkGo').disabled = !can; $('#trkGo').classList.toggle('primary', can && document.body.dataset.ws === 'tracking'); $('#trkGo').hidden = on && h.nt < 2;
  $('#trkFix').style.display = T && !PC.fix ? '' : 'none'; $('#trkFix').disabled = !can;
  $('#trkStop').style.display = T || (PC.busy && PC.following) ? '' : 'none'; $('#trkStop').textContent = PC.busy && PC.following ? 'Cancel' : PC.fix ? 'Cancel fix' : 'Stop following';
  $('#trkOpt').style.display = on && h.nt > 1 && !!PC.crop && (!T || PC.fix) ? '' : 'none';
  $('#pcLock').checked = PC.lock; $('#pcLock').disabled = !PC.crop;
  if (PC.busy && PC.following) return;
  $('#trkInfo').textContent = !on || h.nt < 2 ? '' : PC.fix ? 'Fixing: move and turn the box onto the cell in this time point, then click "Follow from here". Earlier time points are kept.' : T ? pcTrackInfo() : '';
}
async function pcFollow() {
  const h = S.h;
  if (!h || h.nt < 2 || !PC.crop || PC.busy) return;
  const fromFix = PC.fix && !!PC.track,
    w = clamp(+$('#trkCh').value || 0, 0, h.nw - 1),
    box = Object.assign({}, PC.crop),
    t0 = S.t,
    proj = S.proj ? PC.mode : null,
    z = S.z,
    z0 = PC.z0,
    z1 = PC.z1;
  const opt = trkDefaults(box);
  opt.rotate = $('#trkRot').checked;
  const plane = trkPlanes(h, w, z, proj, z0, z1),
    getImg = async t => {
      if (S.h !== h || PC.cancel) return null;
      const a = await plane(t);
      const im = trkImage(a, h.nx, h.ny, h.flipY, opt.ds);
      im.fine = trkImage(a, h.nx, h.ny, h.flipY, opt.dsFine);
      return im;
    };
  const total = fromFix ? h.nt - 1 - t0 : h.nt - 1;
  let done = 0;
  const prog = () => {
    done++;
    if (done % 3 === 0 || done === total) $('#trkInfo').textContent = `Following the cell… ${Math.round(100 * done / Math.max(1, total))}%`;
    return !PC.cancel && S.h === h;
  };
  PC.busy = true;
  PC.following = true;
  PC.cancel = false;
  pcUI();
  showBusy(true);
  try {
    const fwd = await trkFollow(getImg, box, t0, h.nt - 1, opt, prog);
    const back = fromFix || t0 === 0 ? null : await trkFollow(getImg, box, t0, 0, opt, prog);
    if (S.h !== h || PC.cancel) {
      if (S.h === h) toast('Following was cancelled.');
      return;
    }
    const pos = new Array(h.nt), score = new Float32Array(h.nt).fill(1);
    if (fromFix) for (let t = 0; t < t0; t++) {
      pos[t] = PC.track.pos[t];
      score[t] = PC.track.score[t];
    }
    for (const r of [fwd, back]) if (r) for (const [t, p] of r.poses) {
      pos[t] = p;
      score[t] = r.scores.get(t);
    }
    for (let t = 0; t < h.nt; t++) if (!pos[t]) {
      toast('Following stopped early; try again.');
      return;
    }
    // the path is used exactly as found: cells move in jerks, and smoothing the path makes the box lag behind them
    pos[t0] = { cx: box.cx, cy: box.cy, ang: box.ang }; // exactly where the user put it
    PC.track = {
      pos,
      score,
      by: chanDesc(S.ch[w], w) + ', ' + (proj ? (proj === 'avg' ? 'average' : 'maximum') + `-intensity projection of Z sections ${z0 + 1}-${z1 + 1}` : `Z section ${z + 1}`) + (opt.rotate ? '' : '; translation only') + (fromFix ? `; box repositioned by hand at time point ${t0 + 1} and followed again from there` : '')
    };
    PC.fix = false;
    pcTrackStore();
    toastOk(fromFix ? 'Followed the cell from here to the end.' : `Followed the cell through ${h.nt} time points.`);
  } catch (e) {
    console.error(e);
    toast('Could not follow the cell: ' + e.message, 8000);
  } finally {
    PC.busy = false;
    PC.following = false;
    PC.cancel = false;
    showBusy(false);
    pcUI();
    draw();
  }
}
function pcFollowStop() {
  if (PC.busy && PC.following) { PC.cancel = true; return; }
  if (PC.fix) { PC.fix = false; pcSyncTrack(); pcUI(); draw(); return; }
  PC.track = null; pcTrackStore(); pcUI(); draw();
}
function pcLockZoom(f) { PC.lockZoom = clamp((PC.lockK || 1) * f, 0.2, 32); draw(); }
function pcManualInt() { const key = pcTrackKey(); if (!key) return 0; const all = store.get('fints', []); const e = Array.isArray(all) ? all.find(e => e.key === key) : null; return e && e.s > 0 ? +e.s : 0; }
function pcManualIntSet(sec) { // frame interval typed by the user for a file that records none; remembered on this computer
  const key = pcTrackKey(); if (!key) return; let all = store.get('fints', []); if (!Array.isArray(all)) all = [];
  all = all.filter(e => e.key !== key); if (sec > 0) all.push({ key, s: sec }); store.set('fints', all.slice(-300));
}
function pcFileTimes(h) { // seconds since the first time point, from what the file recorded: { t: [...], step, src } or null
  if (!h || h.nt < 2) return null;
  if (h._times !== undefined) return h._times;
  let r = null; const a = []; for (let t = 0; t < h.nt; t++) a.push(h.extFloat(h.sec(0, 0, t), 1));
  if (a.every((v, i) => isFinite(v) && (i === 0 || v >= a[i - 1])) && a[h.nt - 1] > a[0]) r = { t: a.map(v => v - a[0]), src: 'times recorded for each frame' };
  else if (h.fint > 0) r = { t: a.map((_, i) => i * h.fint), src: 'frame interval stored in the file' };
  else if (h === S.h && pcManualInt() > 0) { const m = pcManualInt(); r = { t: a.map((_, i) => i * m), src: 'frame interval typed in by the user (not recorded in the file)', manual: true }; }
  if (r) { const d = []; for (let i = 1; i < h.nt; i++) d.push(r.t[i] - r.t[i - 1]); d.sort((x, y) => x - y); r.step = d[d.length >> 1]; r.uneven = d[d.length - 1] - d[0] > 0.2 * r.step; }
  return h._times = r;
}
function pcDrawStamp(x0, y0) { // elapsed time at the top left of the picture (x0, y0 = its top left corner on screen)
  const h = S.h, tm = h && PL.stamp ? pcFileTimes(h) : null; if (tm) { const fz = PL.stampSize, s = mvStamp(tm.t[S.t], tm.t[h.nt - 1], tm.step), x = Math.max(6, x0 + 8), y = Math.max(fz + 2, y0 + fz + 4); ctx.font = `bold ${fz}px "Segoe UI", Arial, sans-serif`; ctx.textAlign = 'left'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, fz / 5); ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(s, x, y); ctx.fillStyle = '#fff'; ctx.fillText(s, x, y); }
}
function pcSetLock(on) { PC.lock = !!on && !!PC.crop; pcUI(); if (S.h) draw(); }
let pcLockCv = null;
function pcLockedDraw(W, H) { // draw only the crop box (or the whole frame, for side-by-side panels), enlarged to fill the window
  const h = S.h; if (!h || !S.planes || !pcViewLocked()) return false;
  const useCrop = PC.lock && !!PC.crop, c = useCrop ? PC.crop : pcFullRect(h), r = useCrop ? (pcRectAt(S.t) || c) : c, panels = pnList(), n = panels.length, gap = n > 1 ? 6 : 0;
  if (!pcLockCv) pcLockCv = document.createElement('canvas');
  if (pcLockCv.width !== c.w || pcLockCv.height !== c.h) { pcLockCv.width = c.w; pcLockCv.height = c.h; }
  const g = pcLockCv.getContext('2d'), im = g.createImageData(c.w, c.h);
  const grid = pnGrid(n, c.w, c.h, W * 0.98, H * 0.98, gap), k = PC.lockZoom || grid.k, cols = grid.cols, rows = grid.rows; PC.lockK = k;
  const tw = cols * c.w * k + gap * (cols - 1), th = rows * c.h * k + gap * (rows - 1), x0 = (W - tw) / 2, y0 = (H - th) / 2;
  ctx.textBaseline = 'alphabetic';
  panels.forEach((panel, i) => {
    pnCompose(h, r, panel, w => S.planes[w], im.data); g.putImageData(im, 0, 0);
    const px = x0 + (i % cols) * (c.w * k + gap), py = y0 + Math.floor(i / cols) * (c.h * k + gap);
    ctx.imageSmoothingEnabled = k < 1 || PC.smooth; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(pcLockCv, px, py, c.w * k, c.h * k);
    if (n > 1 && PN.labels) { const s = pnLabel(panel); ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif'; ctx.textAlign = 'left'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(s, px + 7, py + c.h * k - 9); ctx.fillStyle = '#fff'; ctx.fillText(s, px + 7, py + c.h * k - 9); }
  });
  ctx.font = '12px Consolas, monospace';
  if (S.scaleBar && h.dx > 0) { // on the last panel
    const lx = x0 + ((n - 1) % cols) * (c.w * k + gap), ly = y0 + Math.floor((n - 1) / cols) * (c.h * k + gap);
    const um = niceBar(h.dx / k, Math.min(110, c.w * k * 0.4)), len = um / h.dx * k, x = Math.min(W, lx + c.w * k) - len - 12, y = Math.min(H, ly + c.h * k) - 14, lab = (um >= 1 ? um : um.toPrecision(1)) + ' µm';
    barRect(ctx, x, y, len, 4, 1); ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(lab, x + len / 2, y - 5); ctx.fillText(lab, x + len / 2, y - 5); ctx.textAlign = 'left';
  }
  pcDrawStamp(x0, y0);
  $('#stZoom').innerHTML = `<b>${c.w}×${c.h}</b>${useCrop ? ' crop' : ''}${n > 1 ? ' × ' + n + ' panels' : ''} &nbsp;zoom <b>${Math.round(k * 100)}%</b>`;
  pcPreview();
  return true;
}
(function () {
  $('#trkGo').onclick = pcFollow; $('#trkStop').onclick = pcFollowStop;
  $('#trkFix').onclick = () => { if (!PC.track) return; PC.fix = true; if (PC.lock) PC.lock = false; if (PN.on) { PN.on = false; pnUI(); } annSetTool('crop'); pcUI(); draw(); };
  $('#pcLock').onchange = e => pcSetLock(e.target.checked);
  $('#pcSmooth').checked = PC.smooth; $('#pcSmooth').onchange = e => { PC.smooth = e.target.checked; store.set('smooth', PC.smooth); if (S.h) draw(); };
  pcFollowUI();
})();

