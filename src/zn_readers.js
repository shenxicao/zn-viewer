/* ================= Zeiss (.czi) and Nikon (.nd2) readers ================= */
// Both formats are read directly, one plane at a time, so large time-lapses open at once.
// Files with several scenes (Zeiss) or XY positions (Nikon) are shown one position at a time: h.np positions, h.setPos(p).
const CZI_EXT = /\.czi$/i, ND2_EXT = /\.nd2$/i;
const znAscii = (u8, o, n) => { let s = ''; for (let i = 0; i < n && u8[o + i]; i++) s += String.fromCharCode(u8[o + i]); return s; };
const znI64 = (dv, o) => Number(dv.getBigInt64(o, true));
const znU64 = (dv, o) => Number(dv.getBigUint64(o, true));
const znVals = x => x == null ? [] : Array.isArray(x) ? x : typeof x === 'object' && !(x instanceof Uint8Array) ? Object.values(x) : [];
function znShort(name, i, wave) { // a channel name that fits on the narrow channel button; long names give way to the emission wavelength
  let s = String(name || '').trim(); if (!s) return wave > 0 ? String(wave) : 'C' + (i + 1);
  s = s.replace(/^Alexa\s*Fluor\s*/i, 'AF').replace(/^Alexa\s*/i, 'A').replace(/\s+/g, '');
  return s.length <= 7 ? s : wave > 0 ? String(wave) : s.slice(0, 6) + '…';
}
function znTransmitted(name) { return /\b(dic|tl|bf|brightfield|bright field|phase|ph[1-3]|pol|tpmt|t-pmt|trans|td)\b/i.test(String(name || '').replace(/[-_]/g, ' ')); }
// A file with several images lists them under its name, because a chooser in the toolbar alone was overlooked.
function znPosRows() {
  const h = S.h, tree = $('#tree'), old = tree.querySelector('.posBox'), at = tree.querySelector('.row.open-file'), top = old?.scrollTop; old?.remove(); if (!at || !h || !(h.np > 1 || h.posMissing?.length) || S.openingNode && S.openingNode !== S.openNode) return;
  const box = znNew('div', 'posBox'); box.style.paddingLeft = parseFloat(at.style.paddingLeft) + 16 + 'px'; if (h.np > 1) box.append(znNew('div', 'posHead', h.np + ' images in this file'));
  if (h.np > 1) for (let p = 0; p < h.np; p++) {
    const r = znNew('div', 'posRow' + (p === h.pos ? ' on' : '')), n = znNew('span', 'pn', h.posNames?.[p] || (h.posWord || 'Position') + ' ' + (p + 1)), s = h.posSize?.[p] || ''; r.dataset.p = p; n.translate = false; r.title = n.textContent + (s ? '\n' + s : ''); r.append(n);
    if (s) { const q = znNew('span', 'ps', s.replace(/^[^,]*, /, '')); q.translate = false; r.append(q); } box.append(r);
  }
  for (const m of h.posMissing || []) { const r = znNew('div', 'posNo', 'Not shown: '), n = znNew('span', '', m); n.translate = false; r.title = m; r.append(n); box.append(r); } // part of the file that cannot be read is named, not passed over
  at.after(box); if (top) box.scrollTop = top; const on = box.querySelector('.on'); if (on && (on.offsetTop < box.scrollTop + box.offsetTop || on.offsetTop + on.offsetHeight > box.scrollTop + box.offsetTop + box.clientHeight)) box.scrollTop = on.offsetTop - box.offsetTop - box.clientHeight / 2;
}
function znPosUI() { // the position / scene chooser on the toolbar
  const h = S.h, wrap = $('#posWrap'); if (!wrap) return; znPosRows();
  const on = !!h && h.np > 1; wrap.style.display = on ? '' : 'none'; if (!on) return;
  const sel = $('#posSel'), sig = h.np + '|' + (h.posNames || []).join('|');
  if (sel.dataset.sig !== sig) { sel.dataset.sig = sig; sel.innerHTML = ''; for (let p = 0; p < h.np; p++) { const o = document.createElement('option'); o.value = p; o.textContent = (h.posWord || 'Position') + ' ' + (p + 1) + (h.posNames && h.posNames[p] ? ' · ' + h.posNames[p] : ''); sel.appendChild(o); } }
  sel.value = String(h.pos); $('#posLbl').textContent = `${h.pos + 1}/${h.np}`;
}
async function znSetPos(p) { // show another scene / XY position of the open file
  const h = S.h; if (!h || !(h.np > 1) || PC.saving || PC.busy) return; p = clamp(p, 0, h.np - 1); if (p === h.pos) return;
  if (h.ownDims) { await openNode(S.openNode, p); znPosUI(); return; } // back to the shown one when it could not be opened
  v3Forget(); stopPlay(); const nx = h.nx, ny = h.ny;
  const ticket=++openToken;
  if(NATIVE&&S.openNode.src.path)await dvn.prepare(S.openNode.src.path+(p?'.pos'+(p+1):''));
  if(ticket!==openToken||S.h!==h)return;
  const was = h.pos; h.setPos(p); const big = tooLarge(h); if (big) { h.setPos(was); znPosUI(); toast(big, 15000); return; }
  delete h._times; cacheClear(); imgData = null;
  annLoad(S.openNode); pcReset(h); bcReset(); if (typeof riLoad === 'function') riLoad(S.openNode);
  for (const c of S.ch) if (!$('#lockDisp').checked && !fileRange(c, h)) c.needAuto = true;
  if (h.nx !== nx || h.ny !== ny) needFit = true;
  pnReset(); updateNavUI(); fillInfo(); znPosUI(); await refresh(); if (ticket === openToken) wsShow3D();
}

/* ---------- Zeiss CZI ---------- */
const CZI_PX = { 0: [1, 0, 1, 'Gray8'], 1: [2, 6, 1, 'Gray16'], 2: [4, 2, 1, 'Gray32Float'], 3: [1, 0, 3, 'Bgr24'], 4: [2, 6, 3, 'Bgr48'] }; // bytes per sample, PIXEL key, samples, name
const CZI_COMP = { 0: 'none', 1: 'JPEG', 2: 'LZW', 4: 'JPEG XR', 5: 'Zstd', 6: 'Zstd' };
async function openCZI(file) {
  const rd = async (o, n) => new Uint8Array(await readBytes(file, o, n));
  const seg = async (pos, id, n) => { const b = await rd(pos, 32 + n); if (znAscii(b, 0, 16) !== id) throw new Error('This CZI file is damaged or incomplete (missing ' + id + ').'); return b; };
  const hd = await rd(0, 32 + 96);
  if (znAscii(hd, 0, 16) !== 'ZISRAWFILE') throw new Error('Not a Zeiss CZI file.');
  const hv = new DataView(hd.buffer), dirPos = znI64(hv, 32 + 52), metaPos = znI64(hv, 32 + 60), attPos = znI64(hv, 32 + 72);
  if (!(dirPos > 0)) throw new Error('This CZI file has no image directory (the acquisition may not have finished saving).');
  // directory of sub-blocks
  const dh = await seg(dirPos, 'ZISRAWDIRECTORY', 128), dhv = new DataView(dh.buffer);
  const count = dhv.getInt32(32, true), dirBytes = Math.max(znI64(dhv, 24), znI64(dhv, 16)) - 128;
  const body = await rd(dirPos + 32 + 128, Math.min(Math.max(dirBytes, count * 52), file.size - dirPos - 160)), bv = new DataView(body.buffer);
  const ents = []; let o = 0, skippedPyr = 0;
  for (let i = 0; i < count && o + 32 <= body.length; i++) {
    if (body[o] !== 0x44 || body[o + 1] !== 0x56) break; // "DV"
    const nd = bv.getInt32(o + 28, true), e = { type: bv.getInt32(o + 2, true), pos: znI64(bv, o + 6), comp: bv.getInt32(o + 18, true), len: 32 + 20 * nd, d: {} };
    let full = true;
    for (let k = 0; k < nd; k++) {
      const q = o + 32 + 20 * k, name = znAscii(body, q, 4), start = bv.getInt32(q + 4, true), size = bv.getInt32(q + 8, true), stored = bv.getInt32(q + 16, true);
      e.d[name] = start; if (name === 'X') { e.w = size; if (stored && stored !== size) full = false; } if (name === 'Y') { e.h = size; if (stored && stored !== size) full = false; }
    }
    o += e.len;
    if (!(e.w > 0 && e.h > 0)) continue;
    if (!full) { skippedPyr++; e.pyr = true; } // reduced-resolution copies (image pyramid): they count for the outline of a scene, but are not drawn
    ents.push(e);
  }
  if (!ents.length) throw new Error('No image data found in this CZI file.');
  // keep the first index of dimensions this viewer does not step through (rotation, illumination, phase, view, block)
  for (const dn of ['R', 'I', 'H', 'V', 'B']) { let mn = Infinity; for (const e of ents) if (e.d[dn] != null && e.d[dn] < mn) mn = e.d[dn]; if (mn < Infinity) for (let i = ents.length - 1; i >= 0; i--) if (ents[i].d[dn] != null && ents[i].d[dn] !== mn) ents.splice(i, 1); }
  const uniq = dn => [...new Set(ents.map(e => e.d[dn] == null ? 0 : e.d[dn]))].sort((a, b) => a - b);
  const cL = uniq('C'), zL = uniq('Z'), tL = uniq('T'), sL = uniq('S');
  const ix = (L, v) => L.indexOf(v == null ? 0 : v);
  const planes = new Map(), scenes = sL.map(() => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }));
  const chType = new Array(cL.length).fill(null);
  for (const e of ents) {
    const s = ix(sL, e.d.S), c = ix(cL, e.d.C), key = s + ',' + ix(tL, e.d.T) + ',' + ix(zL, e.d.Z) + ',' + c;
    e.x = e.d.X || 0; e.y = e.d.Y || 0; e.m = e.d.M || 0;
    if (!e.pyr) { let a = planes.get(key); if (!a) planes.set(key, a = []); a.push(e); }
    const b = scenes[s]; if (e.x < b.x0) b.x0 = e.x; if (e.y < b.y0) b.y0 = e.y; if (e.x + e.w > b.x1) b.x1 = e.x + e.w; if (e.y + e.h > b.y1) b.y1 = e.y + e.h;
    if (chType[c] == null && !e.pyr) chType[c] = e.type;
  }
  for (const a of planes.values()) a.sort((p, q) => p.m - q.m);
  for (let c = 0; c < chType.length; c++) if (chType[c] == null) chType[c] = (ents.find(e => !e.pyr) || ents[0]).type;
  for (const t of chType) if (!CZI_PX[t]) throw new Error('This CZI pixel type is not supported (type ' + t + ').');
  const pxKey = chType.some(t => t === 2) ? 2 : chType.some(t => CZI_PX[t][0] === 2) ? 6 : 0, px = PIXEL[pxKey];
  // viewer channels: a color-camera channel becomes three (R, G, B)
  const chans = []; chType.forEach((t, c) => { const n = CZI_PX[t][2]; for (let k = 0; k < n; k++) chans.push({ c, k: n === 3 ? 2 - k : 0, rgb: n === 3 ? 'RGB'[k] : '' }); });
  const nw = chans.length, nz = zL.length, nt = tL.length, np = sL.length;
  const comps = [...new Set(ents.filter(e => !e.pyr).map(e => e.comp))];
  for (const c of comps) if (![0, 4, 5, 6].includes(c)) throw new Error('This CZI file is stored with ' + (CZI_COMP[c] || 'compression type ' + c) + ' compression, which ZN Viewer cannot read. In ZEN, save a copy with compression set to "None" or "Zstd" (File > Save As, or Export > CZI).');

  const h = {
    file, kind: 'czi', fmt: 'Zeiss CZI', le: true, px, mode: pxKey, nw, nz, nt, np, pos: 0, posWord: 'Scene', flipY: false, truncated: false,
    nx: 1, ny: 1, dx: 0, dy: 0, dz: 0, fint: 0, info: '', waves: [], labels: [], names: [], colors: [], mm: [], ranges: null,
    compName: comps.includes(4) ? 'JPEG XR' : comps.some(c => c) ? 'Zstd' : 'none', posNames: [], extra: [],
  };
  h.setPos = p => { h.pos = p; const b = scenes[p]; h.nx = b.x1 - b.x0; h.ny = b.y1 - b.y0; h.planeBytes = h.nx * h.ny * px.bytes;
    h.gaps = 0; for (let t = 0; t < nt; t++) for (let z = 0; z < nz; z++) for (let c = 0; c < cL.length; c++) if (!planes.has(p + ',' + t + ',' + z + ',' + c)) h.gaps++;
    h.gapsOf = nt * nz * cL.length; };
  h.gapAt = (w, z, t) => !planes.has(h.pos + ',' + t + ',' + z + ',' + chans[w].c); // a recording that was stopped, or a scene that is shorter than the others: such a plane is shown as 0
  h.setPos(0);
  h.sec = (w, z, t) => ((h.pos * nt + t) * nz + z) * nw + w;
  let times = null; h.extFloat = (sec, k) => { if (k !== 1 || !times) return NaN; const t = Math.floor(sec / (nz * nw)) % nt; return t < times.length ? times[t] : NaN; };

  const subBlock = async e => { // decoded bytes of one sub-block
    const sb = await rd(e.pos, 48); if (znAscii(sb, 0, 16) !== 'ZISRAWSUBBLOCK') throw new Error('The CZI file is damaged (bad sub-block).');
    const sv = new DataView(sb.buffer), metaSize = sv.getInt32(32, true), dataSize = znI64(sv, 40);
    let raw = await rd(e.pos + 32 + Math.max(256, 16 + e.len) + metaSize, dataSize);
    if (raw.length < dataSize) throw new Error('The file is truncated (incomplete acquisition?).');
    if (e.comp === 4) { const [bps, , ns] = CZI_PX[e.type]; raw = jxr(raw, bps, ns, e.w, e.h); }
    else if (e.comp === 5) raw = zstd(raw);
    else if (e.comp === 6) {
      const hs = raw[0]; let hilo = false; if (hs === 3 && raw[1] === 1) hilo = (raw[2] & 1) === 1; else if (hs !== 1) throw new Error('Unknown Zstd header in the CZI file.');
      raw = zstd(raw.subarray(hs), hilo);
    }
    return raw;
  };
  const sample = (raw, bps) => { // typed view of little-endian samples
    if (bps === 1) return raw;
    if (raw.byteOffset % bps) raw = raw.slice();
    const n = Math.floor(raw.byteLength / bps); return bps === 2 ? new Uint16Array(raw.buffer, raw.byteOffset, n) : new Float32Array(raw.buffer, raw.byteOffset, n);
  };
  const readC = async (p, t, z, c) => { // one acquisition channel -> its 1 or 3 planes (in memory order)
    const list = planes.get(p + ',' + t + ',' + z + ',' + c), b = scenes[p], W = b.x1 - b.x0, H = b.y1 - b.y0, [bps, , ns] = CZI_PX[chType[c]], n = W * H;
    const out = []; for (let k = 0; k < ns; k++) out.push(null);
    if (!list) { h.truncated = true; for (let k = 0; k < ns; k++) out[k] = new px.arr(n); return out; }
    for (const e of list) {
      const a = sample(await subBlock(e), bps);
      if (a.length < e.w * e.h * ns) throw new Error('A CZI sub-block is shorter than expected.');
      if (ns === 1 && list.length === 1 && e.w === W && e.h === H && a.constructor === px.arr) { out[0] = a.length === n ? a : a.subarray(0, n); continue; }
      const dx0 = e.x - b.x0, dy0 = e.y - b.y0;
      for (let k = 0; k < ns; k++) {
        const dst = out[k] || (out[k] = new px.arr(n));
        for (let y = 0; y < e.h; y++) { const yy = y + dy0; if (yy < 0 || yy >= H) continue; let si = (y * e.w) * ns + k, di = yy * W + dx0; for (let x = 0; x < e.w; x++, si += ns, di++) if (di >= yy * W && di < (yy + 1) * W) dst[di] = a[si]; }
      }
    }
    return out;
  };
  h.rawPlane = async sec => { // ZN 1.10: the stored bytes of a plane kept as one full-size sub-block, for decoding in a worker; null otherwise
    let s = sec; const w = s % nw; s = (s - w) / nw; const z = s % nz; s = (s - z) / nz; const t = s % nt, p = (s - t) / nt, ch = chans[w];
    const list = planes.get(p + ',' + t + ',' + z + ',' + ch.c), b = scenes[p], W = b.x1 - b.x0, H = b.y1 - b.y0, [bps, , ns] = CZI_PX[chType[ch.c]];
    if (!list || list.length !== 1 || ns !== 1) return null; const e = list[0]; if (e.w !== W || e.h !== H || ![0, 4, 5, 6].includes(e.comp)) return null;
    const sb = await rd(e.pos, 48); if (znAscii(sb, 0, 16) !== 'ZISRAWSUBBLOCK') throw new Error('The CZI file is damaged (bad sub-block).');
    const sv = new DataView(sb.buffer), metaSize = sv.getInt32(32, true), dataSize = znI64(sv, 40), raw = await rd(e.pos + 32 + Math.max(256, 16 + e.len) + metaSize, dataSize);
    if (raw.length < dataSize) throw new Error('The file is truncated (incomplete acquisition?).');
    return { raw, comp: e.comp, bps, W, H };
  };
  h.read = async idxs => {
    const out = new Array(idxs.length), done = new Map();
    for (let i = 0; i < idxs.length; i++) {
      let s = idxs[i]; const w = s % nw; s = (s - w) / nw; const z = s % nz; s = (s - z) / nz; const t = s % nt, p = (s - t) / nt, ch = chans[w], key = p + ',' + t + ',' + z + ',' + ch.c;
      let pl = done.get(key); if (!pl) done.set(key, pl = await readC(p, t, z, ch.c));
      out[i] = pl[ch.k];
    }
    return out;
  };

  // metadata (XML)
  let doc = null, xml = '';
  try {
    if (metaPos > 0) {
      const mh = await seg(metaPos, 'ZISRAWMETADATA', 256), xmlSize = new DataView(mh.buffer).getInt32(32, true);
      xml = new TextDecoder('utf-8').decode(await rd(metaPos + 32 + 256, xmlSize));
      doc = new DOMParser().parseFromString(xml, 'application/xml'); if (doc.getElementsByTagName('parsererror').length) doc = null;
    }
  } catch (e) { console.warn(e); }
  const kid = (el, name) => { if (!el) return null; for (const c of el.children) if (c.tagName === name) return c; return null; };
  const path = (el, p) => { for (const n of p.split('/')) el = kid(el, n); return el; };
  const txt = (el, p) => { const e = p ? path(el, p) : el; return e ? e.textContent.trim() : ''; };
  const root = doc && (kid(doc.documentElement, 'Metadata') || doc.documentElement);
  const lines = [];
  if (root) {
    const dist = path(root, 'Scaling/Items');
    if (dist) for (const d of dist.children) { const v = +txt(d, 'Value') * 1e6, id = d.getAttribute('Id'); if (v > 0) { if (id === 'X') h.dx = v; else if (id === 'Y') h.dy = v; else if (id === 'Z') h.dz = v; } }
    if (!h.dy) h.dy = h.dx;
    const dimCh = path(root, 'Information/Image/Dimensions/Channels'), dsCh = path(root, 'DisplaySetting/Channels');
    const dc = dimCh ? [...dimCh.children].filter(c => c.tagName === 'Channel') : [], ds = dsCh ? [...dsCh.children].filter(c => c.tagName === 'Channel') : [];
    h.ranges = []; h.gammas = [];
    chans.forEach((ch, i) => {
      const m = dc[ch.c], d = ds[ch.c], name = (m && (m.getAttribute('Name') || txt(m, 'Fluor'))) || (d && d.getAttribute('Name')) || '';
      const em = m ? Math.round(+txt(m, 'EmissionWavelength') || 0) : 0, ex = m ? Math.round(+txt(m, 'ExcitationWavelength') || 0) : 0;
      const tl = znTransmitted(name) || !!(m && /transmitted/i.test([txt(m,'IlluminationType'),txt(m,'ContrastMethod')].join(' ')));
      h.names[i] = ch.rgb ? (name ? name + ' ' : '') + ch.rgb : name; h.waves[i] = ch.rgb || tl ? 0 : em;
      h.labels[i] = ch.rgb ? ch.rgb : znShort(name, i, h.waves[i]);
      const col = (d && txt(d, 'Color')) || (m && txt(m, 'Color')) || '', cm = col.match(/^#(?:[0-9a-f]{2})?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
      h.colors[i] = ch.rgb ? { R: 'Red', G: 'Green', B: 'Blue' }[ch.rgb] : tl ? 'Gray' : cm ? exactColor(parseInt(cm[1], 16), parseInt(cm[2], 16), parseInt(cm[3], 16)) : null;
      // brightness as set in ZEN: Low and High are parts of the full range of the pixel type, Gamma is the power the brightness is raised to
      const full = pxKey === 2 ? 0 : CZI_PX[chType[ch.c]][0] === 2 ? 65535 : 255, lo = d ? txt(d, 'Low') : '', hi = d ? txt(d, 'High') : '', gm = d ? +txt(d, 'Gamma') : 0, curve = d && /^spline$/i.test(txt(d, 'Mode'));
      h.ranges[i] = full && (lo || hi) && +(hi || 1) > +(lo || 0) ? [Math.round(+(lo || 0) * full), Math.max(Math.round(+(hi || 1) * full), Math.round(+(lo || 0) * full) + 1)] : null; h.gammas[i] = gm > 0 && !curve ? gm : 1;
      if (curve && h.ranges[i]) lines.push('ZEN shows ' + (name || 'channel ' + (i + 1)) + ' with a curve drawn by hand. Here its minimum and maximum are used with a straight line.');
      h.extra[i] = [ex ? 'ex ' + ex : '', m && +txt(m, 'ExposureTime') > 0 ? 'exp ' + (+txt(m, 'ExposureTime') / 1e6 >= 1000 ? (+txt(m, 'ExposureTime') / 1e9).toFixed(2) + ' s' : (+txt(m, 'ExposureTime') / 1e6).toFixed(0) + ' ms') : ''].filter(Boolean).join(' · ');
    });
    const obj = path(root, 'Information/Instrument/Objectives/Objective');
    if (obj) { const na = txt(obj, 'LensNA'), mag = txt(obj, 'NominalMagnification'); h.objective = (txt(obj, 'Manufacturer/Model') || obj.getAttribute('Name') || '') + (mag && !/\dx/i.test(txt(obj, 'Manufacturer/Model')) ? ' ' + (+mag) + 'x' : '') + (na ? ' NA ' + (+(+na).toFixed(2)) : ''); }
    h.acquired = txt(root, 'Information/Image/AcquisitionDateAndTime') || txt(root, 'Information/Document/CreationDate');
    const inc = +txt(root, 'Information/Image/Dimensions/T/Positions/Interval/Increment'); if (inc > 0) h.fint = inc;
    const scn = path(root, 'Information/Image/Dimensions/S/Scenes'); if (scn) [...scn.children].forEach((s, i) => { if (i < np) h.posNames[i] = s.getAttribute('Name') || ''; });
    h.software = [txt(root, 'Information/Application/Name'), txt(root, 'Information/Application/Version')].filter(Boolean).join(' ');
  }
  for (let i = 0; i < nw; i++) {
    if (h.labels[i] == null) { h.labels[i] = chans[i].rgb || (nw > 1 ? 'C' + (i + 1) : 'Gray'); h.names[i] = ''; h.waves[i] = 0; h.colors[i] = chans[i].rgb ? { R: 'Red', G: 'Green', B: 'Blue' }[chans[i].rgb] : nw === 1 ? 'Gray' : null; }
    if (!h.waves[i] && !h.colors[i]) h.colors[i] = nw === 1 ? 'Gray' : ['Green', 'Red', 'Blue', 'Gray', 'Cyan', 'Magenta', 'Yellow'][i % 7];
    h.mm[i] = pxKey === 0 ? [0, 255] : [NaN, NaN];
  }
  // time stamps (seconds) from the attachment ZEN writes for time series
  try {
    if (attPos > 0 && nt > 1) {
      const ah = await seg(attPos, 'ZISRAWATTDIR', 256), n = new DataView(ah.buffer).getInt32(32, true), eb = await rd(attPos + 32 + 256, n * 128), ev = new DataView(eb.buffer);
      for (let i = 0; i < n; i++) {
        if (znAscii(eb, i * 128 + 48, 80) !== 'TimeStamps') continue;
        const fp = znI64(ev, i * 128 + 12), as = await seg(fp, 'ZISRAWATTACH', 256 + 8), av = new DataView(as.buffer), cnt = av.getInt32(32 + 256 + 4, true);
        if (cnt > 0 && cnt < 1e7) { const tb = await rd(fp + 32 + 256 + 8, cnt * 8), tv = new DataView(tb.buffer); times = []; for (let k = 0; k < cnt; k++) times.push(tv.getFloat64(k * 8, true)); }
        break;
      }
    }
  } catch (e) { console.warn(e); times = null; }
  // events ZEN logged during the time series (for example "Executed Valvelink Ch1"), as 0/1 stimulus signals; ROIs drawn in ZEN (ZN Viewer 1.9)
  h.zenRois = []; h.zenEvents = [];
  try {
    if (root && nt > 1) {
      for (const el of root.getElementsByTagName('TimelineElement')) {
        const b = kid(el, 'Bounds'), c = el.getElementsByTagName('Comment')[0], st = b ? +b.getAttribute('StartT') : NaN; if (!c || !isFinite(st) || !c.textContent.trim()) continue;
        let t = tL.indexOf(st); if (t < 0) { t = 0; while (t < nt - 1 && tL[t + 1] <= st) t++; } h.zenEvents.push({ t, text: c.textContent.trim().replace(/^Executed\s+/i, '') });
      }
      h.zenEvents.sort((a, b) => a.t - b.t);
      const E = h.zenEvents; if (E.length) {
        const cnt = {}; for (const e of E) cnt[e.text] = (cnt[e.text] || 0) + 1; const labels = [...new Set(E.map(e => e.text))];
        h.setRest = chosen => {
        const rest = labels.includes(chosen) ? chosen : labels.length > 1 ? labels.reduce((a, b) => cnt[b] > cnt[a] ? b : a) : null; // the setting that ends every other one (for example the clean-air valve)
        const sig = (name, keep) => { const v = new Float64Array(nt); E.forEach((e, i) => { if (!keep(e.text)) return; const end = i + 1 < E.length ? E[i + 1].t : nt; for (let t = e.t; t < end; t++) v[t] = 1; }); return { id: name, name, unit: '', v, lo: 0, hi: 1, zen: true }; };
        h.rest = rest; h.settings = labels;
        const act = labels.filter(l => l !== rest); h.signals = act.map(l => sig(l, x => x === l));
        if (act.length > 1) { // all settings in one signal: the value is the number of the setting that is on (0 = rest), drawn as labelled colored blocks (ZN 1.11)
          const v = new Float64Array(nt); E.forEach((e, i) => { const k = act.indexOf(e.text) + 1; if (!k) return; const end = i + 1 < E.length ? E[i + 1].t : nt; for (let t = e.t; t < end; t++) v[t] = k; });
          const nm = act.some(l => /valve/i.test(l)) ? 'All valves' : 'All settings'; h.signals.unshift({ id: nm, name: nm, unit: '', v, lo: 0, hi: 1, zen: true, multi: act, rest });
        }
        h.signalAt = (g, t) => t < g.v.length ? g.v[t] : NaN;
        };
        h.setRest();
        const rest = h.rest;
        lines.push('Events logged by ZEN: ' + E.map(e => e.text + ' at time point ' + (e.t + 1)).join(', ') + (rest ? '. "' + rest + '" is the inferred resting setting, so each other setting is "on" until the next event.' : '.'));
      }
    }
    const lay = root && root.getElementsByTagName('Layers')[0];
    if (lay) for (const el of lay.getElementsByTagName('*')) {
      const tg = el.tagName; if (!['Ellipse', 'Circle', 'Rectangle'].includes(tg)) continue; const g = kid(el, 'Geometry'); if (!g) continue;
      const num = k => +txt(g, k), rot = +txt(el, 'Attributes/Rotation') || 0, name = 'R' + (h.zenRois.length + 1);
      if (tg === 'Rectangle') { const L = num('Left'), T = num('Top'), W = num('Width'), H = num('Height'); if (W > 0 && H > 0) h.zenRois.push({ name, shape: 'box', x: L + W / 2, y: T + H / 2, half_width: W / 2, half_height: H / 2, angle: rot }); }
      else { const rx = tg === 'Circle' ? num('Radius') : num('RadiusX'), ry = tg === 'Circle' ? num('Radius') : num('RadiusY'); if (rx > 0 && ry > 0 && isFinite(num('CenterX'))) h.zenRois.push({ name, shape: 'oval', x: num('CenterX'), y: num('CenterY'), half_width: rx, half_height: ry, angle: rot }); }
    }
    if (h.zenRois.length) lines.push(h.zenRois.length + ' ROIs drawn in ZEN are stored in this file (named R1, R2… in the order ZEN saved them, as in a ZEN intensity table).');
  } catch (e) { console.warn(e); }
  if (h.objective) lines.push('Objective: ' + h.objective); if (h.acquired) lines.push('Acquired: ' + h.acquired); if (h.software) lines.push('Software: ' + h.software);
  if (skippedPyr) lines.push('Reduced-resolution copies in the file (image pyramid) are ignored; the full-resolution data are shown.');
  if (ents.some(e => e.d.M != null && !e.pyr)) lines.push('Tiles are placed at their recorded positions (no blending or stitching correction).');
  h.info = lines.join('\n') + (xml ? '\n\n' + (xml.length > 200000 ? xml.slice(0, 200000) + '\n… (metadata shortened)' : xml) : '');
  return h;
}

/* ---------- Nikon ND2 (NIS-Elements) ---------- */
function clxLite(u8, count) { // Nikon's binary "lite variant" metadata -> plain objects (lists become arrays)
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = {}; let p = 0, n = 0;
  const max = count == null ? Infinity : count;
  while (p + 2 <= u8.length && n++ < max) {
    const curs = p, type = u8[p], nl = u8[p + 1]; p += 2;
    if (type === 76) throw new Error('nested compressed metadata');
    if (type < 1 || type > 11 || type === 10) throw new Error('unknown metadata type ' + type);
    let name = ''; for (let i = 0; i < nl - 1; i++) name += String.fromCharCode(dv.getUint16(p + i * 2, true)); p += nl * 2;
    let val;
    switch (type) {
      case 1: val = u8[p] !== 0; p += 1; break;
      case 2: val = dv.getInt32(p, true); p += 4; break;
      case 3: val = dv.getUint32(p, true); p += 4; break;
      case 4: val = znI64(dv, p); p += 8; break;
      case 5: case 7: val = znU64(dv, p); p += 8; break;
      case 6: val = dv.getFloat64(p, true); p += 8; break;
      case 8: { let s = ''; while (p + 2 <= u8.length) { const c = dv.getUint16(p, true); p += 2; if (!c) break; s += String.fromCharCode(c); } val = s; break; }
      case 9: {
        const size = znU64(dv, p); p += 8; const raw = u8.subarray(p, p + size); p += size; val = null;
        if (raw.length >= 4 && raw[0] >= 1 && raw[0] <= 11 && raw[1] >= 2) { try { const v = clxLite(raw); if (Object.keys(v).length) val = v; } catch (e) { } }
        if (!val) val = raw.slice(); break;
      }
      case 11: {
        const cnt = dv.getUint32(p, true), len = znU64(dv, p + 4); p += 12;
        const v = clxLite(u8.subarray(p, curs + len), cnt); p = curs + len + cnt * 8;
        const ks = Object.keys(v); val = ks.length === 1 && ks[0] === '' ? (Array.isArray(v['']) ? v[''] : [v['']]) : v; break;
      }
    }
    if (name === '' && name in out) { if (!Array.isArray(out[name]) || !out._multi) { out[name] = [out[name]]; Object.defineProperty(out, '_multi', { value: true, enumerable: false, configurable: true }); } out[name].push(val); }
    else out[name] = val;
  }
  return out;
}
function clxXml(text) { // the XML form of the same metadata (older ND2 files)
  const doc = new DOMParser().parseFromString(text.replace(/^[^<]*<\?xml[^>]*\?>/, ''), 'application/xml');
  const cast = { bool: v => /^(true|1)$/i.test(v), CLxByteArray: v => v, CLxStringW: v => v, double: parseFloat, float: parseFloat, lx_int32: v => parseInt(v, 10), lx_int64: v => parseInt(v, 10), lx_uint32: v => parseInt(v, 10), lx_uint64: v => parseInt(v, 10), unknown: v => v };
  const conv = node => {
    const rt = node.getAttribute('runtype'); if (rt && cast[rt]) return cast[rt](node.getAttribute('value') || '');
    const o = {}; let i = 0;
    for (const c of node.children) { let nm = c.tagName; const v = conv(c); if (['no_name', 'BinaryItem', 'TextInfoItem', 'Wavelength', 'MinSrc', 'MaxSrc'].includes(nm)) nm = 'i' + String(i).padStart(10, '0'); o[nm] = v; i++; }
    return o;
  };
  let v = conv(doc.documentElement);
  if (v && typeof v === 'object') { const ks = Object.keys(v); if (ks.length === 1 && ks[0] === 'i0000000000') v = v[ks[0]]; }
  return v;
}
function nd2Loop(exp) { // one level of the acquisition: time, XY positions, Z stack …
  const type = exp.eType || 0; let lp = exp.uLoopPars; if (!lp || type > 8) return null;
  if (Array.isArray(lp)) { if (lp.length === 1) lp = lp[0]; } else if (typeof lp === 'object') { const ks = Object.keys(lp); if (ks.length === 1 && ks[0] === 'i0000000000') lp = lp[ks[0]]; }
  if (type === 1) return lp.uiCount ? { type: 'T', count: lp.uiCount, period: +lp.dPeriod || 0 } : null;
  if (type === 2) {
    let pts = lp.Points ? znVals(lp.Points) : lp.dPosX ? znVals(lp.dPosX).map((_, i) => ({ dPosName: znVals(lp.dPosName || lp.pPosName)[i] })) : [];
    let valid = exp.pItemValid;
    if (typeof valid === 'string') { try { const b = atob(valid); valid = b.length >= pts.length ? [...b].map(c => c.charCodeAt(0)) : null; } catch (e) { valid = null; } }
    else if (valid && !(valid instanceof Uint8Array) && !Array.isArray(valid)) valid = Object.keys(valid).sort().map(k => valid[k]);
    if (!pts.length && lp.uiCount) pts = new Array(lp.uiCount).fill({});
    if (valid && valid.length) pts = pts.filter((_, i) => i < valid.length && valid[i]);
    return { type: 'P', count: pts.length, names: pts.map(p => (p && (p.dPosName || p.pPosName)) || '') };
  }
  if (type === 4) { const count = lp.uiCount || 0; let step = +lp.dZStep || 0; if (!step && count > 1) step = Math.abs((+lp.dZHigh || 0) - (+lp.dZLow || 0)) / (count - 1); return { type: 'Z', count, step: Math.abs(step) }; }
  if (type === 8) {
    let pv = lp.pPeriodValid; if (pv && !(pv instanceof Uint8Array) && !Array.isArray(pv)) pv = typeof pv === 'object' ? Object.keys(pv).sort().map(k => pv[k]) : null;
    let count = 0, period = 0; const counts = []; znVals(lp.pPeriod).forEach((it, i) => { if (pv && !pv[i]) return; if (it && it.uiCount) { count += it.uiCount; counts.push(it.uiCount); if (!period) period = +it.dPeriod || 0; } });
    return { type: 'T', count, period, phases: true, counts };
  }
  if (type === 6) { const c = (lp.pPlanes && lp.pPlanes.uiCount) || lp.uiCount || 0; return { type: 'S', count: c }; }
  if (type === 7) return { type: 'X', count: lp.uiCount || 0 };
  return null;
}
function nd2Loops(src, level, dest) {
  dest = dest || []; const loop = nd2Loop(src); if (!loop || !loop.count) return dest;
  if (loop.type === 'S') level -= 1;
  else if (!dest.length || dest[dest.length - 1].level < level) { loop.level = level; dest.push(loop); }
  else { const prev = dest[dest.length - 1]; if (prev.level === level && prev.type === loop.type) { loop.level = level; if (prev.count < loop.count) dest[dest.length - 1] = loop; } }
  const lp = src.uLoopPars || {};
  if (lp.pSubLoops) { const s0 = znVals(lp.pSubLoops)[0], n0 = s0 && znVals(s0.ppNextLevelEx)[0]; if (n0 && n0.SLxExperiment) dest.push(...nd2Loops(n0.SLxExperiment, 0)); }
  for (const item of znVals(src.ppNextLevelEx)) dest = nd2Loops(item, level + 1, dest);
  return dest;
}
function nd2Peak(spec) { let best = 0, bt = -Infinity; for (const p of znVals(spec && spec.pPoint)) { const tv = +p.dTValue || 0; if (tv > bt) { bt = tv; best = +p.dWavelength || 0; } } return best; }
async function openND2(file) {
  const rd = async (o, n) => new Uint8Array(await readBytes(file, o, n));
  const MAGIC = 0x0ABECEDA, h0 = await rd(0, 112), v0 = new DataView(h0.buffer);
  if (h0.length < 112) throw new Error('File is too small to be an ND2 file.');
  const magic = v0.getUint32(0, true);
  if (magic === 0x0C000000) throw new Error('This is an old-style ND2 file (JPEG 2000 based, NIS-Elements before about 2009), which ZN Viewer cannot read. Open it in NIS-Elements or Fiji and save it as TIFF.');
  if (magic !== MAGIC || znAscii(h0, 16, 32) !== 'ND2 FILE SIGNATURE CHUNK NAME01!') throw new Error('Not a Nikon ND2 file.');
  const version = znAscii(h0, 48, 16).replace(/^Ver/, '');
  // map of the chunks, stored at the end of the file
  const tail = await rd(file.size - 40, 40);
  if (znAscii(tail, 0, 32) !== 'ND2 CHUNK MAP SIGNATURE 0000001!') throw new Error('This ND2 file has no chunk map at its end, so it is incomplete (the acquisition or the copy did not finish).');
  const chunk = async off => { const c = await rd(off, 16), cv = new DataView(c.buffer); if (cv.getUint32(0, true) !== MAGIC) throw new Error('The ND2 file is damaged (bad chunk).'); const nl = cv.getUint32(4, true), dl = znU64(cv, 8); return await rd(off + 16 + nl, dl); };
  const mapData = await chunk(znU64(new DataView(tail.buffer), 32)), mv = new DataView(mapData.buffer, mapData.byteOffset, mapData.byteLength);
  const map = new Map(), frameOff = []; let p = 0;
  while (p < mapData.length) {
    let q = mapData.indexOf(0x21, p); if (q < 0) break; q++;
    const name = znAscii(mapData, p, q - p); if (name === 'ND2 CHUNK MAP SIGNATURE 0000001!' || q + 16 > mapData.length) break;
    const off = znU64(mv, q); map.set(name, off); if (name.startsWith('ImageDataSeq|')) frameOff[+name.slice(13, -1)] = off;
    p = q + 16;
  }
  const decode = async (...names) => {
    for (const nm of names) {
      if (!map.has(nm)) continue; let d = await chunk(map.get(nm)); if (!d.length) continue;
      if (d[0] === 0x3C) return clxXml(new TextDecoder('utf-8').decode(d));
      if (d[0] === 76) d = await inflate(d.subarray(12));
      return clxLite(d);
    }
    return null;
  };
  let attrs = await decode('ImageAttributesLV!', 'ImageAttributes!'); if (!attrs) throw new Error('This ND2 file has no image attributes.');
  attrs = attrs.SLxImageAttributes || attrs;
  let meta = {}; try { meta = await decode('ImageMetadataSeqLV|0!', 'ImageMetadataSeq|0!') || {}; meta = meta.SLxPictureMetadata || meta; } catch (e) { console.warn(e); }
  let exp = null; try { exp = await decode('ImageMetadataLV!', 'ImageMetadata!'); if (exp) exp = exp.SLxExperiment || exp; } catch (e) { console.warn(e); }
  let text = null; try { text = await decode('ImageTextInfoLV!', 'ImageTextInfo!'); if (text) text = text.SLxImageTextInfo || text; } catch (e) { }

  const W = attrs.uiWidth, H = attrs.uiHeight, ncomp = attrs.uiComp || 1, bpc = attrs.uiBpcInMemory || 16, seqCount = attrs.uiSequenceCount || frameOff.length;
  if (!(W > 0 && H > 0)) throw new Error('This ND2 file has no image size.');
  const pxKey = bpc === 8 ? 0 : bpc === 16 ? 6 : bpc === 32 ? 2 : -1; if (pxKey < 0) throw new Error('Unsupported ND2 pixel depth (' + bpc + ' bits).');
  const px = PIXEL[pxKey], bps = bpc / 8, rowBytes = attrs.uiWidthBytes || W * ncomp * bps;
  const ecomp = attrs.eCompression == null ? 2 : attrs.eCompression;
  if (ecomp === 1) throw new Error('This ND2 file is stored with lossy compression, which ZN Viewer cannot read.');
  if ((attrs.uiTileWidth > 0 && attrs.uiTileWidth !== W) || (attrs.uiTileHeight > 0 && attrs.uiTileHeight !== H)) throw new Error('Tiled ND2 files are not supported.');

  // acquisition loops, outermost first
  let loops = []; try { if (exp) loops = nd2Loops(exp, 0); } catch (e) { console.warn(e); loops = []; }
  const seen = {}; for (const l of loops) { if (l.type !== 'T' && l.type !== 'X' && seen[l.type]) l.type = 'X'; seen[l.type] = true; } // a second loop of a kind is stepped with time
  let prod = loops.reduce((a, l) => a * l.count, 1);
  if (!loops.length && seqCount > 1) { loops = [{ type: 'T', count: seqCount, period: 0 }]; prod = seqCount; }
  else if (prod < seqCount && seqCount % prod === 0) { loops.unshift({ type: 'X', count: seqCount / prod }); prod = seqCount; }
  const cnt = ty => loops.filter(l => ty.includes(l.type)).reduce((a, l) => a * l.count, 1);
  const nt = cnt('TX'), nz = cnt('Z'), np = cnt('P');
  let st = 1; for (let i = loops.length - 1; i >= 0; i--) { loops[i].stride = st; st *= loops[i].count; }
  const tLoops = loops.filter(l => 'TX'.includes(l.type));
  const seqOf = (pp, t, z) => { let s = 0, tt = t; for (let i = tLoops.length - 1; i >= 0; i--) { const l = tLoops[i]; s += (tt % l.count) * l.stride; tt = Math.floor(tt / l.count); } for (const l of loops) { if (l.type === 'Z') s += z * l.stride; else if (l.type === 'P') s += pp * l.stride; } return s; };

  // channels
  const pp = meta.sPicturePlanes || {}, planes = znVals(pp.sPlaneNew || pp.sPlane);
  const chans = []; // viewer channel -> component in the frame
  if (planes.length && planes.reduce((a, pl) => a + (pl.uiCompCount || 1), 0) === ncomp) { let k = 0; planes.forEach(pl => { const n = pl.uiCompCount || 1; for (let j = 0; j < n; j++) chans.push({ pl, comp: n === 3 ? k + 2 - j : k + j, rgb: n === 3 ? 'RGB'[j] : '' }); k += n; }); }
  else for (let k = 0; k < ncomp; k++) chans.push({ pl: planes.length === ncomp ? planes[k] : null, comp: ncomp === 3 && planes.length <= 1 ? 2 - k : k, rgb: ncomp === 3 && planes.length <= 1 ? 'RGB'[k] : '' });
  const nw = chans.length;

  const h = {
    file, kind: 'nd2', fmt: 'Nikon ND2' + (version ? ' ' + version : ''), le: true, px, mode: pxKey, nx: W, ny: H, nw, nz, nt, np, pos: 0, posWord: 'Position', flipY: false,
    truncated: prod > seqCount || frameOff.filter(v => v != null).length < Math.min(prod, seqCount), planeBytes: W * H * bps,
    dx: 0, dy: 0, dz: 0, fint: 0, info: '', waves: [], labels: [], names: [], colors: [], mm: [], ranges: null, extra: [],
    compName: ecomp === 0 ? 'lossless (zlib)' : 'none', posNames: (loops.find(l => l.type === 'P') || {}).names || [],
  };
  h.setPos = q => { h.pos = q; };
  h.sec = (w, z, t) => ((h.pos * nt + t) * nz + z) * nw + w;
  if (meta.dCalibration > 0 && meta.bCalibrated !== false) h.dx = h.dy = +meta.dCalibration;
  const zl = loops.find(l => l.type === 'Z'); if (zl && zl.step > 0) h.dz = zl.step;
  const tl = loops.find(l => l.type === 'T'); if (tl && tl.period > 0 && !tl.phases) h.fint = tl.period / 1000;
  chans.forEach((ch, i) => {
    const pl = ch.pl || {}, name = String(pl.sDescription || '').trim();
    let em = 0; try { const probe = pl.pFluorescentProbe, flt = znVals(pl.pFilterPath && pl.pFilterPath.m_pFilter)[0]; em = (probe && nd2Peak(probe.m_EmissionSpectrum)) || (flt && nd2Peak(flt.m_EmissionSpectrum)) || 0; } catch (e) { }
    const mk = pl.uiModalityMask, trans = znTransmitted(name) || (mk != null && !(mk & 1) && !!(mk & (2 | 0x10 | 0x20 | 0x1000000))); // brightfield, phase, DIC or transmitted-light detector
    h.names[i] = ch.rgb ? (name ? name + ' ' : '') + ch.rgb : name; h.waves[i] = ch.rgb || trans ? 0 : Math.round(em);
    h.labels[i] = ch.rgb || (name ? znShort(name, i, h.waves[i]) : nw > 1 ? 'C' + (i + 1) : 'Gray');
    const c = pl.uiColor, known = c != null && !ch.rgb && !trans && (c & 0xFFFFFF) !== 0xFFFFFF;
    h.colors[i] = ch.rgb ? { R: 'Red', G: 'Green', B: 'Blue' }[ch.rgb] : trans ? 'Gray' : known ? exactColor(c & 255, (c >> 8) & 255, (c >> 16) & 255) : (h.waves[i] ? null : nw === 1 ? 'Gray' : ['Green', 'Red', 'Blue', 'Gray', 'Cyan', 'Magenta', 'Yellow'][i % 7]);
    h.mm[i] = pxKey === 0 ? [0, 255] : [NaN, NaN]; h.extra[i] = '';
  });
  // frame times (milliseconds, one per frame)
  let times = null;
  try { if (map.has('CustomData|AcqTimesCache!')) { const d = await chunk(map.get('CustomData|AcqTimesCache!')), n = Math.floor(d.length / 8), tv = new DataView(d.buffer, d.byteOffset, d.byteLength); times = new Float64Array(n); for (let i = 0; i < n; i++) times[i] = tv.getFloat64(i * 8, true) / 1000; } } catch (e) { times = null; }
  h.extFloat = (sec, k) => { if (k !== 1 || !times) return NaN; let s = Math.floor(sec / nw); const z = s % nz; s = (s - z) / nz; const t = s % nt, q = (s - t) / nt, f = seqOf(q, t, z); return f < times.length ? times[f] : NaN; };

  // signals NIS-Elements recorded with every frame (for example an analog output that switches a stimulus valve)
  h.signals = [];
  try {
    const cd = await decode('CustomDataVar|CustomDataV2_0!'), tags = cd && cd['CustomTagDescription_v1.0'];
    for (const tg of znVals(tags)) {
      if (!tg || (tg.Type !== 2 && tg.Type !== 3) || !map.has('CustomData|' + tg.ID + '!')) continue;
      const d = await chunk(map.get('CustomData|' + tg.ID + '!')), w = tg.Type === 3 ? 8 : 4, n = Math.min(tg.Size || 0, Math.floor(d.length / w)); if (n < 2) continue;
      const dvv = new DataView(d.buffer, d.byteOffset, d.byteLength), v = new Float64Array(n); let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < n; i++) { v[i] = w === 8 ? dvv.getFloat64(i * 8, true) : dvv.getInt32(i * 4, true); if (v[i] < lo) lo = v[i]; if (v[i] > hi) hi = v[i]; }
      if (!(hi > lo)) continue; // constant values (camera temperature, exposure time) are of no use as a stimulus marker
      h.signals.push({ id: String(tg.ID), name: String(tg.Desc || tg.ID), unit: String(tg.Unit || '').trim(), v, lo, hi });
    }
  } catch (e) { console.warn(e); }
  h.signalAt = (g, t) => { const f = seqOf(h.pos, t, 0); return f < g.v.length ? g.v[f] : NaN; };
  const ne = loops.find(l => l.phases && l.counts && l.counts.length > 1); if (ne && tLoops.length === 1) h.phases = ne.counts;

  { const first = frameOff.find(v => v != null), c = first == null ? null : await rd(first, 16); // say it when the file is opened, not with an empty image
    if (c && (c.length < 16 || new DataView(c.buffer).getUint32(0, true) !== MAGIC)) throw new Error('The list of images in this ND2 file does not point to images, so the file is damaged or was written in an unusual way. Try to open it in NIS-Elements and save it again.'); }

  // reading frames: every frame holds all channels of one position / time point / Z section, pixel by pixel
  let nameLen = -1; const recent = new Map();
  const frame = async f => {
    let fr = recent.get(f); if (fr) return fr;
    const off = frameOff[f], n = W * H; fr = [];
    if (off == null) { h.truncated = true; for (let k = 0; k < ncomp; k++) fr.push(new px.arr(n)); return fr; }
    let data;
    if (ecomp === 0) { const d = await chunk(off); data = await inflate(d.subarray(8)); }
    else {
      const need = H * rowBytes;
      if (nameLen < 0) { const c = await rd(off, 16); nameLen = new DataView(c.buffer).getUint32(4, true); }
      let b = await rd(off, 16 + nameLen + 8 + need), bv = new DataView(b.buffer);
      if (b.length < 16 || bv.getUint32(0, true) !== MAGIC) throw new Error('The ND2 file is damaged (bad image chunk).');
      const nl = bv.getUint32(4, true); if (nl !== nameLen) b = await rd(off, 16 + nl + 8 + need);
      data = b.subarray(16 + nl + 8);
      if (data.length < need) throw new Error('The file is truncated (incomplete acquisition?).');
    }
    if (data.length < H * rowBytes) throw new Error('An ND2 image is shorter than expected.');
    if (data.byteOffset % bps) data = data.slice();
    if (ncomp === 1 && rowBytes === W * bps) fr.push(new px.arr(data.buffer, data.byteOffset, n));
    else {
      for (let k = 0; k < ncomp; k++) fr.push(new px.arr(n));
      for (let y = 0; y < H; y++) {
        const row = new px.arr(data.buffer, data.byteOffset + y * rowBytes, W * ncomp);
        for (let k = 0; k < ncomp; k++) { const dst = fr[k]; for (let x = 0, si = k, di = y * W; x < W; x++, si += ncomp, di++) dst[di] = row[si]; }
      }
    }
    recent.set(f, fr); if (recent.size > 3) recent.delete(recent.keys().next().value);
    return fr;
  };
  h.read = async idxs => {
    const out = new Array(idxs.length);
    for (let i = 0; i < idxs.length; i++) { let s = idxs[i]; const w = s % nw; s = (s - w) / nw; const z = s % nz; s = (s - z) / nz; const t = s % nt, q = (s - t) / nt; out[i] = (await frame(seqOf(q, t, z)))[chans[w].comp]; }
    return out;
  };
  // readable summary
  const lines = [], ti = k => (text && (text['TextInfoItem_' + k] || znVals(text)[k])) || '';
  if (meta.wsObjectiveName) { h.objective = String(meta.wsObjectiveName) + (meta.dObjectiveNA > 0 && !/NA/i.test(meta.wsObjectiveName) ? ' NA ' + (+(+meta.dObjectiveNA).toFixed(2)) : ''); lines.push('Objective: ' + h.objective); }
  else if (typeof ti(13) === 'string' && ti(13)) { h.objective = ti(13); lines.push('Objective: ' + h.objective); }
  if (typeof ti(9) === 'string' && ti(9)) { h.acquired = ti(9); lines.push('Acquired: ' + ti(9)); }
  if (typeof ti(14) === 'string' && ti(14)) lines.push('Software: ' + ti(14));
  lines.push('Acquisition order: ' + (loops.length ? loops.map(l => ({ T: 'time', P: 'XY position', Z: 'Z', X: 'other' }[l.type]) + ' (' + l.count + ')').join(' > ') : 'single image') + '; ' + seqCount + ' frames');
  for (const k of [5, 6]) if (typeof ti(k) === 'string' && ti(k)) lines.push('', ti(k).replace(/\r\n/g, '\n'));
  h.info = lines.join('\n');
  return h;
}
