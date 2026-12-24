// Following a cell in ZN Viewer 2.8.3: functions of src/tracking.js, copied without changes by tools/build_track.py.
window.track = (() => {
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
const trkDefaults = box => ({
  ds: Math.max(1, Math.round(Math.max(box.w, box.h) / 56)),
  dsFine: Math.max(1, Math.round(Math.max(box.w, box.h) / 125)),
  maxShift: Math.max(10, 0.3 * Math.min(box.w, box.h)),
  maxTurn: 90,
  rotate: true,
  update: 0.3
});
return { trkImage, trkFollow, trkDefaults, trkSample };
})();
// the computed cells: x, y (pixels) and direction (degrees) in every image
window.trackTruth = [[[38.5,58.5,49.71],[41.3,61.8,49.49],[44.09,65.05,48.85],[46.89,68.2,47.74],[49.69,71.2,46.14],[52.48,74.02,43.98],[55.28,76.6,41.19],[58.08,78.91,37.67],[60.87,80.92,33.31],[63.67,82.59,28.04],[66.47,83.9,21.81],[69.26,84.83,14.66],[72.06,85.36,6.79],[74.86,85.49,-1.44],[77.65,85.22,-9.59],[80.45,84.55,-17.24],[83.25,83.49,-24.08],[86.04,82.05,-29.98],[88.84,80.26,-34.93],[91.64,78.14,-38.98],[94.43,75.73,-42.24],[97.23,73.06,-44.8],[100.03,70.18,-46.76],[102.82,67.12,-48.18],[105.62,63.93,-49.12],[108.42,60.65,-49.62],[111.21,57.35,-49.68],[114.01,54.06,-49.32],[116.81,50.84,-48.52],[119.6,47.74,-47.25],[122.4,44.79,-45.46],[125.19,42.05,-43.09],[127.99,39.56,-40.05],[130.79,37.35,-36.25],[133.58,35.46,-31.59],[136.38,33.91,-25.98],[139.18,32.73,-19.42],[141.97,31.94,-11.99],[144.77,31.55,-3.95],[147.57,31.56,4.31],[150.36,31.97,12.33],[153.16,32.78,19.72],[155.96,33.97,26.25],[158.75,35.54,31.81],[161.55,37.44,36.43],[164.35,39.66,40.2],[167.14,42.17,43.2],[169.94,44.92,45.55],[172.74,47.87,47.31],[175.53,50.98,48.56],[178.33,54.21,49.34],[181.13,57.49,49.69],[183.92,60.8,49.6],[186.72,64.07,49.09],[189.52,67.25,48.13],[192.31,70.31,46.69],[195.11,73.19,44.7],[197.91,75.84,42.11],[200.7,78.24,38.82],[203.5,80.34,36.93]],[[52.49,143.01,140.53],[49.36,145.59,137.12],[46.56,148.52,130.28],[44.13,151.76,123.45],[42.1,155.27,116.61],[40.51,158.99,109.78],[39.36,162.88,102.95],[38.69,166.88,96.11],[38.5,170.93,89.28],[38.8,174.97,82.44],[39.57,178.95,75.61],[40.81,182.81,68.78],[42.5,186.49,61.94],[44.61,189.95,55.11],[47.12,193.13,48.27],[50.0,195.99,41.44],[53.19,198.48,34.61],[56.66,200.58,27.77],[60.35,202.25,20.94],[64.21,203.47,14.11],[68.2,204.23,7.27],[72.24,204.5,0.44],[76.29,204.29,-6.4],[80.28,203.6,-13.23],[84.16,202.44,-20.06],[87.88,200.82,-26.9],[91.38,198.78,-33.73],[94.61,196.33,-40.57],[97.53,193.51,-47.4],[100.09,190.37,-54.23],[102.26,186.95,-61.07],[104.0,183.29,-67.9],[105.3,179.45,-74.74],[106.13,175.48,-81.57],[106.49,171.45,-88.4],[106.36,167.4,-95.24],[105.75,163.39,-102.07],[104.67,159.48,-108.9],[103.13,155.73,-115.74],[101.15,152.2,-122.57],[98.77,148.92,-129.41],[96.02,145.94,-136.24],[92.93,143.32,-143.07],[89.55,141.08,-149.91],[85.93,139.26,-156.74],[82.11,137.89,-163.58],[78.16,136.98,-170.41],[74.13,136.54,-177.24],[70.08,136.59,-184.08],[66.06,137.11,-190.91],[62.14,138.12,-197.75],[58.36,139.58,-204.58],[54.78,141.48,-211.41],[51.45,143.8,-218.25],[48.42,146.49,-225.08],[45.74,149.53,-231.92],[43.43,152.86,-238.75],[41.54,156.45,-245.58],[40.09,160.23,-252.42],[39.1,164.16,-255.83]],[[184.18,212.5,-34.03],[186.49,210.94,-34.63],[188.7,209.38,-35.97],[190.79,207.82,-37.62],[192.75,206.26,-39.62],[194.56,204.7,-42.02],[196.21,203.14,-44.91],[197.69,201.58,-48.35],[198.98,200.03,-52.43],[200.08,198.47,-57.23],[200.99,196.91,-62.83],[201.68,195.35,-69.24],[202.17,193.79,-76.39],[202.44,192.23,-84.09],[202.49,190.67,-92.06],[202.33,189.11,-99.93],[201.95,187.55,-107.38],[201.35,185.99,-114.16],[200.55,184.43,-120.15],[199.54,182.87,-125.34],[198.34,181.31,-129.76],[196.95,179.75,-133.5],[195.38,178.19,-136.64],[193.64,176.64,-139.27],[191.76,175.08,-141.46],[189.73,173.52,-143.27],[187.58,171.96,-144.76],[185.31,170.4,-145.96],[182.96,168.84,-146.91],[180.53,167.28,-147.63],[178.04,165.72,-148.14],[175.51,164.16,-148.45],[172.96,162.6,-148.58],[170.41,161.04,-148.52],[167.87,159.48,-148.27],[165.36,157.92,-147.83],[162.91,156.36,-147.19],[160.52,154.81,-146.33],[158.23,153.25,-145.22],[156.03,151.69,-143.84],[153.96,150.13,-142.15],[152.02,148.57,-140.11],[150.23,147.01,-137.64],[148.6,145.45,-134.7],[147.14,143.89,-131.18],[145.87,142.33,-127.01],[144.79,140.77,-122.11],[143.91,139.21,-116.41],[143.24,137.65,-109.9],[142.78,136.09,-102.67],[142.54,134.53,-94.92],[142.52,132.97,-86.95],[142.71,131.42,-79.11],[143.12,129.86,-71.74],[143.74,128.3,-65.05],[144.57,126.74,-59.16],[145.6,125.18,-54.07],[146.83,123.62,-49.74],[148.24,122.06,-46.08],[149.83,120.5,-44.45]]];
