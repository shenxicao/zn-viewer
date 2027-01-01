/* ================= regions from and for other programs (2.8.2) ================= */
async function rgRead(files) {
  // the chosen files -> { what, notes, find(options) } for the dialog
  const h = S.h,
    notes = [],
    one = files.length === 1,
    name = files[0].name,
    plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const bytes = async f => new Uint8Array(await f.arrayBuffer());
  const fromIJ = async list => {
    // ImageJ ROIs, already unpacked
    const out = [], skip = {};
    let pos = 0, round = 0, spline = 0, outside = 0;
    for (const f of list) {
      const r = rgRoi(f.data, f.name);
      if (r.skip) {
        skip[r.skip] = (skip[r.skip] || 0) + 1;
        continue;
      }
      const q = riFromFile(r.region, h);
      if (!q || !riPixels(q, { cx: q.cx, cy: q.cy, ang: q.ang }, { nx: h.nx, ny: h.ny, flipY: false }).length) {
        outside++;
        continue;
      }
      pos += !!r.pos;
      round += !!r.round;
      spline += !!r.spline;
      out.push(r.region);
    }
    const s = Object.entries(skip).map(([k, n]) => n + ' ' + k);
    if (s.length) notes.push('Left out, because they hold no area: ' + s.join(', ') + '.');
    if (outside) notes.push(plural(outside, 'region') + ' outside this image left out. Were they drawn on another image, or before it was cropped?');
    if (pos) notes.push('ImageJ tied ' + plural(pos, 'region') + ' to one slice or frame. Here a region counts for every time point, on the section shown.');
    if (round) notes.push('Rounded corners are read as square.');
    if (spline) notes.push('Smoothed outlines are read as straight lines between their points.');
    return { what: 'ImageJ regions', find: () => ({ n: out.length, small: 0, regions: () => out }), notes };
  };
  if (files.every(f => /\.roi$/i.test(f.name))) return fromIJ(await Promise.all(files.map(async f => ({
    name: f.name.replace(/\.roi$/i, ''),
    data: await bytes(f)
  }))));
  if (!one) throw Error('Choose one file, or several .roi files.');
  if (/\.zip$/i.test(name)) {
    const l = await rgUnzip(await bytes(files[0]));
    if (!l.length) throw Error('This ZIP file holds no ImageJ regions (.roi).');
    return fromIJ(l);
  }
  if (/\.npy$/i.test(name)) throw Error('This is a Python file. In Cellpose choose File > Save masks as PNG/tif, then import that file.');
  if (/\.jpe?g$/i.test(name)) throw Error('JPEG changes the numbers in a mask. Save it as PNG or TIFF.');
  let img, own = null;
  const mask = async () => {
    if (/\.png$/i.test(name)) img = await rgPng(await bytes(files[0]));
    else {
      const m = await openTIFF(files[0]);
      own = m.ijRois;
      if (m.rgb) {
        const p = await readSections(m, [0, 1, 2]);
        img = {
          w: m.nx,
          h: m.ny,
          color: true,
          data: Uint32Array.from(p[0], (v, i) => v << 16 | p[1][i] << 8 | p[2][i])
        };
        if (m.px.bytes !== 1) throw Error('Save the colored mask with 8 bits per color.');
      } else {
        const n = m.nz * m.nt * m.nw;
        let i = 0;
        if (n > 1) {
          if (n === h.nz && !S.proj) {
            i = S.z;
            notes.push('A stack of ' + n + ' masks: the one for section ' + (S.z + 1) + ', which is shown, is used.');
          } else if (n === h.nt) {
            i = S.t;
            notes.push('A series of ' + n + ' masks: the one for time point ' + (S.t + 1) + ', which is shown, is used for the whole recording.');
          } else throw Error('This file holds ' + n + ' images' + (n === h.nz ? '. Go to a single section first; its mask is then used.' : ', which fits neither the sections (' + h.nz + ') nor the time points (' + h.nt + ') of this image.'));
        }
        img = { w: m.nx, h: m.ny, data: (await readSections(m, [i]))[0] };
      }
    }
    const k = h.nx / img.w;
    if (k !== h.ny / img.h || k < 1 || !Number.isInteger(k)) throw Error(`This mask has ${img.w} × ${img.h} pixels, but the image has ${h.nx} × ${h.ny}. They must belong to the same picture.`);
    if (k > 1) {
      const o = new Float64Array(h.nx * h.ny);
      for (let y = 0, i = 0; y < h.ny; y++) {
        const r = Math.floor(y / k) * img.w;
        for (let x = 0; x < h.nx; x++) o[i++] = img.data[r + Math.floor(x / k)];
      }
      img = { ...img, w: h.nx, h: h.ny, data: o };
      notes.push('The mask is ' + k + ' times smaller than the image and is enlarged to fit.');
    }
    const m = rgMask(img);
    return {
      what: m.kind === 'mask' ? 'Mask: every separate patch becomes a region' : m.color ? 'Colored mask: every color becomes a region' : 'Label image: every number becomes a region',
      kind: m.kind,
      dark: m.dark,
      find: m.find,
      notes
    };
  };
  try { return await mask(); } catch (e) {
    if (!own?.length) throw e;
    notes.length = 0;
    return fromIJ(own.map(data => ({ data })));
  } // a picture saved by ImageJ with regions in it
}
function rgDialog(cls, title) {
  if ($('#znDialog')) $('#znDialog').close(); const dlg = znNew('dialog', 'rgDlg ' + cls); dlg.id = 'znDialog';
  dlg.innerHTML = '<header><h2></h2><button id="rgX" title="Close (Esc)">×</button></header><div class="rgBody"></div><footer></footer>'; dlg.querySelector('h2').textContent = title;
  dlg.querySelector('#rgX').onclick = () => dlg.close(); dlg.onclose = () => dlg.remove(); document.body.append(dlg); return dlg;
}
const rgReady = () => !!S.h && !RI.busy && !XP.busy && !PC.busy;
function rgPick() { // Import regions…
  if (!rgReady()) return; const f = znNew('input'); f.type = 'file'; f.id = 'rgFile'; f.multiple = true; f.hidden = true; f.accept = '.roi,.zip,.tif,.tiff,.png';
  f.oncancel = () => f.remove(); f.onchange = () => { const l = [...f.files]; f.remove(); if (l.length) rgImport(l); }; document.body.append(f); f.click();
}
async function rgImport(files) {
  if (!rgReady()) return; const h = S.h, node = S.openNode, file = files.length > 1 ? files.length + ' ROI files' : files[0].name; let got;
  try { if (files.some(f => f.size > 1e9)) throw Error('The file is larger than 1 GB.'); got = await rgRead(files); } catch (e) { toast(file + ': ' + (e.message || e), 12000); return; }
  if (S.h !== h || S.openNode !== node) return;
  const dlg = rgDialog('rgIn', 'Import regions'), body = dlg.querySelector('.rgBody'), foot = dlg.querySelector('footer'), had = RI.rois.length, mask = !!got.kind; let now;
  body.append(znNew('b', '', file), znNew('div', 'rgWhat', got.what + '.')); const count = znNew('div', 'rgN'); body.append(count);
  const row = (html) => { const l = znNew('label', 'chk'); l.innerHTML = html; body.append(l); return l.querySelector('input'); };
  const dark = got.kind === 'mask' ? row('<input type="checkbox" id="rgDark"> The regions are the darker pixels') : null; if (dark) dark.checked = got.dark;
  const min = mask ? row('Leave out regions smaller than <input type="number" id="rgMin" min="1" step="1" value="1"> pixels') : null, topPx = mask ? Math.max(2, got.find({ dark: got.dark, min: 1 }).largest) : 2;
  let slide = null; if (min) { slide = znNew('input', 'pdSl'); slide.type = 'range'; slide.id = 'rgMinS'; slide.min = 0; slide.max = 100; slide.value = 0; slide.setAttribute('aria-label', 'Smallest region in pixels'); min.closest('label').after(slide); }
  const toPx = v => Math.round(topPx ** (v / 100)), toV = p => 100 * Math.log(Math.max(1, p)) / Math.log(topPx); // even steps for small and large ones
  let add = null; if (had) { row(`<input type="radio" name="rgHow" id="rgAdd" checked> Add to the ${had} on this image`); add = body.querySelector('#rgAdd'); row('<input type="radio" name="rgHow" id="rgRep"> Replace them'); }
  for (const n of got.notes) body.append(znNew('p', 'rgNote', n));
  const go = znNew('button', 'primary', 'Import'), ui = () => { now = got.find({ dark: dark?.checked, min: Math.max(1, Math.round(+min?.value || 1)) }); count.textContent = now.n + (now.n === 1 ? ' region' : ' regions') + (now.small ? ', ' + now.small + ' left out as too small' : ''); go.disabled = !now.n; show(); }; let wait = 0; const lines = (g, v) => { if (!lines.l) return; g.lineWidth = 1.5; g.strokeStyle = '#ffd200'; g.beginPath(); for (const p of lines.l) { p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](v.ox + q[0] * v.scale, v.oy + q[1] * v.scale)); g.closePath(); } g.stroke(); };
  const show = () => { if (!mask) return; clearTimeout(wait); wait = setTimeout(() => { if (!dlg.isConnected || S.h !== h) return; try { lines.l = now.n > 5000 ? null : now.regions().filter(o => o.points).map(o => o.points.map(q => Array.isArray(q) ? q : [q.x, q.y])); } catch { lines.l = null; } AT.show = lines; draw(); }, 60); }; dlg.addEventListener('close', () => { if (AT.show === lines) { AT.show = null; draw(); } }); go.id = 'rgGo'; foot.append(go);
  if (dark) dark.onchange = ui; if (min) min.oninput = () => { if (slide) slide.value = toV(+min.value || 1); ui(); }; if (slide) slide.oninput = () => { min.value = toPx(+slide.value); ui(); }; ui();
  go.onclick = () => {
    if (!rgReady() || S.h !== h || S.openNode !== node) { dlg.close(); return; }
    try {
      const list = now.regions(); dlg.close(); rgUse(list, { replace: add && !add.checked, from: file, mask });
    } catch (e) { if (!dlg.isConnected) { toast(e.message); return; } body.querySelector('.stErr')?.remove(); body.append(znNew('p', 'stErr', e.message)); }
  };
  dlg.showModal(); go.focus();
}
function rgUse(list, { replace, from, mask, verb = 'Imported' }) { // puts regions that were read or calculated on the image
      const h = S.h, keep = replace ? [] : RI.rois.slice(), names = znUnique([...keep.map(r => r.name), ...list.map(o => o.name)]).slice(keep.length), used = new Set(keep.filter(r => !r.bg).map(r => r.slot)); let slot = 0;
      const made = list.map((o, i) => { while (used.has(slot)) slot++; const r = riFromFile({ ...o, name: names[i], color_slot: slot, background: !mask && /^(background|bkg|bg)$/i.test(o.name), imported_from: from + (names[i] === o.name ? '' : ', ' + o.name) }, h); if (r && !r.bg) used.add(slot); return r; }).filter(Boolean);
      if (!keep.length) RI.res = null; RI.picks.clear(); RI.rois = [...keep, ...made.map(mcSettle)]; RI.sel = null; RI.show = true; const hide = RI.rois.length > 100 && RI.labels !== false; if (hide) { RI.labels = false; $('#roiNames').checked = false; } const bg = made.filter(r => r.bg).length;
      riChanged(); toastOk(verb + ' ' + made.length + (made.length === 1 ? ' region' : ' regions') + (bg ? '; "' + made.find(r => r.bg).name + '" is used as the background' : '') + '. ' + (hide ? 'Names are hidden on the image, because there are so many. ' : '') + (MAC ? '⌘Z' : 'Ctrl+Z') + ' undoes it.', 5000); return made.length;
}
// Regions that an add-on hands back: a label image, a mask or outlines. Returns [{name, shape, ...}] as they are stored.
function rgFromAddon(r, h) {
  const out = [], L = r.labels; if (L) {
    const k = h.nx / L.width; if (k !== h.ny / L.height || !Number.isInteger(k)) throw Error(`The add-on returned regions for ${L.width} × ${L.height} pixels, but the image has ${h.nx} × ${h.ny}.`);
    let d = L.data; if (k > 1) { d = new Int32Array(h.nx * h.ny); for (let y = 0, i = 0; y < h.ny; y++) for (let x = 0, o = Math.floor(y / k) * L.width; x < h.nx; x++) d[i++] = L.data[o + Math.floor(x / k)]; }
    let any = false, all = true; for (const v of d) if (v) any = true; else all = false; // nothing found is an answer, not a mistake
    if (any && all) throw Error('The regions of the add-on cover the whole image. Pixels outside the regions must be 0.');
    if (any) rgMask({ w: h.nx, h: h.ny, data: d }, L.separate ? 'mask' : 'label').find({ min: 1 }).regions().forEach(o => { const n = +/\d+$/.exec(o.name)[0]; out.push({ ...o, name: L.names[n - 1] || L.name + ' ' + n }); });
  }
  r.outlines?.forEach((o, i) => { const x = o.points.map(p => p[0]), y = o.points.map(p => p[1]); out.push({ name: o.name || 'Region ' + (i + 1), shape: 'freehand', x: (Math.min(...x) + Math.max(...x)) / 2, y: (Math.min(...y) + Math.max(...y)) / 2, points: o.points }); });
  if (out.length > RG_MAX) throw Error(out.length + ' regions are more than ZN Viewer can handle (' + RG_MAX + ').'); return out;
}
/* ---------- save ---------- */
function rgOut(kind) {
  // the regions as they are measured in the time point shown: { data | plane, table, notes }
  const h = S.h,
    up = { nx: h.nx, ny: h.ny, flipY: false },
    notes = [],
    whole = v => Math.abs(v - Math.round(v)) < 1e-9,
    names = znUnique(RI.rois.map(r => r.name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_'))),
    list = RI.rois.map((r, i) => {
      const pose = riPose(r, S.t);
      return { r, pose, name: names[i], px: riPixels(r, pose, up) };
    }),
    full = list.filter(o => o.px.length);
  if (full.length < list.length) notes.push(list.length - full.length + ' without a pixel in the image left out');
  if (h.nt > 1 && full.some(o => riMoves(o.r))) notes.push('regions that move are saved where they are at time point ' + (S.t + 1));
  if (kind === 'roi') return {
    notes,
    n: full.length,
    data: rgZip(full.map(o => {
      const { r, pose, px } = o, box = [pose.cx - r.rx, pose.cy - r.ry, pose.cx + r.rx, pose.cy + r.ry];
      if (r.shape !== 'poly' && !(pose.ang % 360) && box.every(whole) && box[0] >= 0 && box[1] >= 0 && box[2] <= h.nx && box[3] <= h.ny) return {
        name: o.name + '.roi',
        data: rgRoiFile({ name: o.name, box: box.map(Math.round), oval: r.shape === 'ellipse' })
      };
      const s = new Set(px);
      let a = h.nx, b = h.ny, c = 0, d = 0;
      for (const i of px) {
        const x = i % h.nx, y = Math.floor(i / h.nx);
        a = Math.min(a, x);
        c = Math.max(c, x);
        b = Math.min(b, y);
        d = Math.max(d, y);
      }
      return {
        name: o.name + '.roi',
        data: rgRoiFile({ name: o.name, rings: rgTrace((x, y) => s.has(y * h.nx + x), a, b, c, d) })
      };
    }))
  };
  const cells = full.filter(o => !o.r.bg);
  if (cells.length < full.length) notes.push('the background region is not part of it');
  if (cells.length > 65535) throw Error('A label image holds up to 65535 regions.');
  const plane = kind === 'mask' ? new Uint8Array(h.nx * h.ny) : new Uint16Array(h.nx * h.ny),
    table = [['label', 'name', 'pixels', 'pixels_in_label_image', 'center_x_px', 'center_y_px'].join(',')];
  let twice = 0;
  cells.forEach((o, i) => {
    let n = 0, sx = 0, sy = 0;
    for (const p of o.px) {
      sx += p % h.nx + .5;
      sy += Math.floor(p / h.nx) + .5;
      if (plane[p]) {
        twice++;
        continue;
      }
      plane[p] = kind === 'mask' ? 255 : i + 1;
      n++;
    }
    table.push([i + 1, riCsvCell(o.r.name), o.px.length, n, +(sx / o.px.length).toFixed(3), +(sy / o.px.length).toFixed(3)].join(','));
  });
  if (twice && kind === 'label') notes.push(twice + ' pixels lie in more than one region and went to the first of them');
  return { notes, n: cells.length, plane, table: table.join('\r\n') + '\r\n' };
}
function rgSaveOpen() { // Save regions…
  if (!rgReady() || !RI.rois.length || !NATIVE) return; const dlg = rgDialog('rgSave', 'Save regions'), body = dlg.querySelector('.rgBody'), last = store.get('rgKind', 'roi');
  for (const [k, name, tip] of [['roi', 'ImageJ / Fiji regions (.zip)', 'Open it in Fiji: it appears in the ROI Manager, with the names. Each region holds the same pixels as here.'], ['label', 'Label image (.tif)', 'The pixels of region 1 have the value 1, of region 2 the value 2, and so on. For Cellpose, StarDist, napari or your own script. A table with the names is saved beside it.'], ['mask', 'Mask (.tif)', 'All regions are white (255), everything else is black (0). Regions that touch become one.']]) {
    const l = znNew('label', 'rgKind'), i = znNew('input'); i.type = 'radio'; i.name = 'rgKind'; i.value = k; i.checked = k === last; const t = znNew('span'); t.append(znNew('b', '', name), znNew('span', '', tip)); l.append(i, t); body.append(l);
  }
  if (!body.querySelector(':checked')) body.querySelector('input').checked = true;
  const go = znNew('button', 'primary', 'Save…'); go.id = 'rgGo'; dlg.querySelector('footer').append(go); go.onclick = () => { const k = body.querySelector(':checked').value; store.set('rgKind', k); dlg.close(); rgSave(k); }; dlg.showModal(); go.focus();
}
async function rgSave(kind) {
  if (!rgReady()) return;
  const h = S.h,
    src = S.openNode.src.path,
    base = S.openNode.name.replace(/\.[^.]+$/, '') + (h.np > 1 ? '_pos' + (h.pos + 1) : ''),
    ext = kind === 'roi' ? '.zip' : '.tif';
  let fd = null;
  try {
    const o = rgOut(kind);
    if (!o.n) throw Error('there is no region to save' + (o.notes.length ? ' (' + o.notes.join('; ') + ')' : ''));
    let p = await dvn.saveDialog({
      title: 'Save regions',
      defaultPath: dvn.join(dvn.dirname(src), base + { roi: '_RoiSet', label: '_labels', mask: '_mask' }[kind] + ext),
      filters: [kind === 'roi' ? { name: 'ImageJ ROI set', extensions: ['zip'] } : { name: 'TIFF image', extensions: ['tif'] }]
    });
    if (!p) return;
    if (!p.toLowerCase().endsWith(ext)) p += ext;
    if (p === src) throw Error('that is the recording itself. Choose another name');
    const names = p.slice(0, -4) + '_names.csv', { inside: record } = await pvRecord(kind === 'label' ? [p, names] : p, ['ZN Viewer ' + ZN_VERSION + ' - record of saved regions', '', pvSaved(), ...pvSource(), '', 'Saved as: ' + { roi: 'ImageJ ROI set', label: 'label image, 16-bit: the pixels of region 1 have the value 1, of region 2 the value 2, and so on (0 = none)', mask: 'mask, 8-bit: 255 inside a region, 0 outside' }[kind], 'Regions: ' + o.n, ...o.notes.map(t => 'Note: ' + t), 'Pixels of a region: those whose centers lie inside.', '', ...RI.rois.map(r => '  ' + r.name + ', ' + riSource(r) + ': ' + JSON.stringify(riToFile(r, true))), '', 'The image file was not changed.'].join('\r\n') + '\r\n', { sources: [src, ...(h.setFiles || [])], data: pvMeasure() });
    if (kind === 'roi') await dvn.writeBytes(p, o.data);
    else {
      const data = new Uint8Array(o.plane.buffer),
        hdr = tiffHeader({ record,
          w: h.nx,
          h: h.ny,
          bytes: kind === 'mask' ? 1 : 2,
          sf: 1,
          rgb: false,
          nc: 1,
          nz: 1,
          nt: 1,
          ij: true,
          dx: h.dx,
          dy: h.dy,
          info: [kind === 'mask' ? 'values=255 inside a region, 0 outside' : 'values=region numbers (0 = none)']
        });
      fd = await dvn.tOpen(p + '.partial');
      await dvn.tWrite(fd, hdr);
      await dvn.tWrite(fd, data);
      await dvn.tDone(fd, p + '.partial', p, hdr.length + data.length);
      fd = null;
      if (kind === 'label') {
        await dvn.writeText(names, '\uFEFF' + o.table);
      }
    }
    toastOk('Saved ' + o.n + (o.n === 1 ? ' region' : ' regions') + ' as ' + dvn.basename(p) + (o.notes.length ? ': ' + o.notes.join('; ') : '') + '.', o.notes.length ? 9000 : 4000);
  } catch (e) {
    if (fd) dvn.tAbort(fd);
    toast('Could not save the regions: ' + (e.message || e), 9000);
  }
}
function rgUI() { const a = $('#rgImport'), b = $('#rgSaveBtn'); if (a) { a.disabled = !rgReady(); b.disabled = !rgReady() || !RI.rois.length; b.hidden = !NATIVE; } }
(function () {
  const row = znNew('div', 'btns'), a = znNew('button', '', 'Import regions…'), b = znNew('button', '', 'Save regions…'); row.id = 'rgRow'; a.id = 'rgImport'; b.id = 'rgSaveBtn';
  a.title = 'Bring in regions from other programs: ImageJ or Fiji (.roi, RoiSet.zip), masks and label images from Cellpose, StarDist and others (TIFF, PNG)'; b.title = 'Save the regions for ImageJ / Fiji, or as a label image or mask'; a.onclick = rgPick; b.onclick = rgSaveOpen; row.append(a, b); $('#riShapes').after(row);
  window.addEventListener('drop', e => { const l = [...(e.dataTransfer?.files || [])]; if (S.h && l.length && l.every(f => /\.(roi|zip)$/i.test(f.name))) { e.preventDefault(); e.stopImmediatePropagation(); rgImport(l); } }, true);
})();
