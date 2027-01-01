/* ================= one add-on, many images (2.5) ================= */
// Every image is opened on its own, away from the window, with the same settings. Files are only read.
// The tables of all images are joined, with the columns of an optional sample table (animal, group …) in front.
const AB = { src: '', sub: true, z: 'middle', pics: true };
async function smpPick() { // choose a sample table; it stays in use for add-ons on a folder and for Batch CSV until removed
  return new Promise((res, rej) => { const f = znNew('input'); f.type = 'file'; f.accept = '.csv,.tsv,.txt'; f.id = 'smpFile'; f.hidden = true; f.oncancel = () => { f.remove(); res(false); }; f.onchange = async () => { try { const bytes = new Uint8Array(await f.files[0].arrayBuffer()); XP.samples = { ...znParseSamples(new TextDecoder().decode(bytes), znCsvRows), name: f.files[0].name, bytes }; res(true); } catch (e) { rej(e); } finally { f.remove(); } }; ($('#znDialog') || document.body).append(f); f.click(); });
}
const smpText = () => XP.samples ? XP.samples.name + ' · ' + XP.samples.rows.length + ' images · ' + XP.samples.columns.join(', ') : 'none';
async function abScan(dir, sub, video) { // images below a folder, in a fixed order; a Bruker set counts once, by its first file; video: also MP4, MOV and AVI
  const out = [], sets = new Set(); const walk = async d => {
    const list = await dvn.readDir(d); list.sort((a, b) => natCmp(a.name, b.name));
    for (const e of list) { if (e.name.startsWith('.')) continue; if (e.dir) { if (sub && !/_results_\d{8}_\d{6}(_\d+)?$/.test(e.name)) await walk(dvn.join(d, e.name)); continue; } if (!isImage(e.name) || !video && VIDEO_EXT.test(e.name)) continue;
      const m = /^(.*_Cycle\d+)_Ch\d+_\d+\.ome\.tiff?$/i.exec(e.name); if (m) { const k = d + '/' + m[1]; if (sets.has(k)) continue; sets.add(k); }
      const s = seqKey(dvn.join(d, e.name)); if (s) { const k = s.join('\0'); if (sets.has(k)) continue; sets.add(k); } // a joined sequence counts once, by its first file
      out.push({ path: dvn.join(d, e.name), rel: dvn.relative(dir, dvn.join(d, e.name)), on: true }); }
  }; await walk(dir); return out;
}
async function abRegions(path, h) { // regions saved beside the image, or drawn in ZEN when none were saved
  const text = await dvn.readRecord(path + (h.pos > 0 ? '.pos' + (h.pos + 1) : '') + '.rois.json'); let list = []; if (text != null) (h.usedFiles ||= new Map()).set(path + (h.pos > 0 ? '.pos' + (h.pos + 1) : '') + '.rois.json', text);
  if (text != null) { let j; try { j = JSON.parse(text); } catch (e) { throw Error('its saved regions cannot be read'); } list = j.rois || []; if (!list.length && j.empty_regions !== true && h.zenRois) list = h.zenRois; } else if (h.zenRois) list = h.zenRois;
  return list.map(o => riFromFile(o, h)).filter(Boolean);
}
async function abLines(path, h, z) { // lines saved with the Measure tool on the section that is used
  const text = await dvn.readRecord(path + (h.pos > 0 ? '.pos' + (h.pos + 1) : '') + '.scoring.json'); if (text == null) return []; (h.usedFiles ||= new Map()).set(path + (h.pos > 0 ? '.pos' + (h.pos + 1) : '') + '.scoring.json', text); let j; try { j = JSON.parse(text); } catch (e) { throw Error('its saved marks cannot be read'); }
  return adLines((j.marks || []).map(annFromFile).filter(Boolean), z, 0);
}
async function abInput(m, params, h, rois, zMode, path, at = null) { // at: another section or time point than the usual one
  const need = m.needs, kind = adPixels(m, h),
    proj = zMode === 'max' && h.nz > 1 && kind === 'frame',
    t = at ? at.t : 0,
    z = at ? at.z : proj ? 0 : Math.floor(h.nz / 2),
    up = { nx: h.nx, ny: h.ny, flipY: false },
    ws = Array.from({ length: h.nw }, (_, i) => i);
  const chan = i => {
    const w = h.waves[i];
    return chanDesc({ w, name: h.names?.[i] || '', label: h.labels?.[i] || waveLabel(w) }, i, h);
  };
  const label = znUnique(rois.map(r => r.name)),
    input = {
      params,
      image: {
        width: h.nx,
        height: h.ny,
        sections: h.nz,
        timePoints: h.nt,
        section: z + 1,
        timePoint: t + 1,
        projection: proj ? { mode: 'max', first: 1, last: h.nz } : null,
        pixelSizeUm: h.dx > 0 ? [h.dx, h.dy || h.dx] : null,
        zStepUm: h.dz > 0 ? h.dz : null,
        channels: ws.map(i => ({ name: chan(i) }))
      },
      pixels: [],
      regions: rois.map((r, i) => ({
        name: label[i],
        background: !!r.bg,
        pixels: Int32Array.from(riPixels(r, riPose(r, t), up))
      })),
      lines: m.needs.lines ? await abLines(path, h, proj ? -1 : z) : []
    };
  znAddOptics(input.image, h); if (znUsesGpu(m)) input.graphicsCard = await znGpu();
  if (input.lines.length < (m.needs.lines || 0)) throw Error('no line saved on the ' + (proj ? 'projection' : h.nz > 1 ? 'middle section' : 'image') + (h.nt > 1 ? ' at time point 1' : ''));
  if (kind === 'frame') for (const w of ws) input.pixels.push(adUpright(proj ? await projectSections(h, w, t, 'max', 0, h.nz - 1) : (await readSections(h, [h.sec(w, z, t)]))[0], h));
  else if (kind === 'stack') for (const w of ws) {
    const a = [];
    for (let k = 0; k < h.nz; k++) a.push(adUpright((await readSections(h, [h.sec(w, k, t)]))[0], h));
    input.pixels.push(a);
  } else if (kind === 'movie') {
    for (const w of ws) input.pixels.push(await adMovie(h, w, z));
    input.time = adTime(h);
  } else if (kind === 'frames') { input.time = adTime(h); input.readFrames = adFrames(h, z); }
  return input;
}
function abSaturated(input) {
  // percent of pixels at the detector limit, per channel
  return input.pixels.map(p => {
    const planes = Array.isArray(p) ? p : [p];
    let top = -Infinity, n = 0, all = 0;
    for (const a of planes) for (let i = 0; i < a.length; i++) {
      const v = a[i];
      if (v > top) {
        top = v;
        n = 1;
      } else if (v === top) n++;
    }
    for (const a of planes) all += a.length;
    return [255, 1023, 4095, 16383, 65535].includes(top) ? 100 * n / all : 0;
  });
}
async function abRun(a, params, files, o) {
  // o: {whole (channels, see znWhole), z, stop(), job(j), step(text, i), each(item)}; one item per image and position
  const items = [],
    m = a.meta,
    chans = Object.fromEntries(m.inputs.filter(i => i.type === 'channel').map(i => [i.label, o.whole ? Math.max(...o.whole.chs) : params[i.key]]));
  await adOwn(a);
  for (const [k, f] of files.entries()) {
    if (o.stop()) {
      items.push({ file: f.rel, pos: '', status: 'not run', why: 'Stopped' });
      continue;
    }
    o.step(f.rel, k);
    let h;
    const add = async (it, of) => {
      items.push(it);
      await o.each?.(it, of);
    };
    try {
      h = await openImage(await new Node(dvn.basename(f.path), 'file', null, { path: f.path }).getFile()); pxTyped(h, f.path);
    } catch (e) {
      await add({ file: f.rel, pos: '', status: 'skipped', why: e.message });
      continue;
    }
    for (let p = 0; p < (h.np || 1); p++) {
      const it = { file: f.rel, pos: p + 1, status: 'skipped', why: '' };
      if (o.stop()) {
        items.push({ ...it, status: 'not run', why: 'Stopped' });
        continue;
      }
      try {
        if (h.np > 1) h.setPos(p);
        const rois = await abRegions(f.path, h);
        if (h.nw < m.needs.channels) throw Error('needs at least ' + m.needs.channels + ' channels, has ' + h.nw);
        for (const [l, c] of Object.entries(chans)) if (c >= h.nw) throw Error(l + ' is channel ' + (c + 1) + ', but the image has ' + h.nw);
        if (rois.filter(r => !r.bg).length < m.needs.regions) throw Error('no saved regions');
        if (/^(movie|frames)$/.test(m.needs.pixels) && h.nt < 2) throw Error('not a time-lapse');
        {
          const big = adTooBig(m, h);
          if (big) throw Error(big);
        }
        let input, result = null; const halted = () => { if (o.stop()) throw Error('Stopped'); };
        if (o.whole) result = await znWhole(a, params, o.whole, { h, z: Math.floor(h.nz / 2), t: 0, proj: o.z === 'max' && h.nz > 1 && adPixels(m, h) === 'frame', name: c => input?.image.channels[c].name || 'Ch' + (c + 1), input: async at => { halted(); return input = await abInput(m, params, h, rois, o.z, f.path, o.z === 'max' && adPixels(m, h) === 'frame' ? null : at); }, run: i => { halted(); const j = adRun(a, i); o.job(j); return j; }, sat: i => { input = i; } });
        else input = await abInput(m, params, h, rois, o.z, f.path);
        const sat = abSaturated(input);
        Object.assign(it, { image: input.image, nreg: rois.length, sat, setFiles: h.setFiles, usedFiles: h.usedFiles });
        if (!result) {
          const j = adRun(a, input);
          o.job(j);
          result = await j;
        }
        it.result = result;
        it.status = 'done';
      } catch (e) {
        it.why = e.message;
        if (o.stop()) it.status = 'not run';
      } finally { o.job(null); }
      await add(it, h);
    }
  }
  const first = items.find(i => i.status === 'done');
  for (const i of items) if (i.status === 'done') {
    const w = [], names = x => x.image.channels.map(c => c.name).join('; ');
    if (names(i) !== names(first)) w.push('Channels differ from the first image');
    if (String(i.image.pixelSizeUm?.map(v => v.toPrecision(3))) !== String(first.image.pixelSizeUm?.map(v => v.toPrecision(3)))) w.push('Pixel size differs from the first image');
    if (i.sat.some(v => v > 1)) w.push('More than 1 % of pixels at the detector limit');
    i.warn = w.join('. ');
  }
  return items;
}
function abTables(items, match) { // one table for each table the add-on returns, plus a list of all images and of calculated values
  const smp = match ? XP.samples : null, cells = i => smp ? (match.of(i.file, i.pos || 1)?.cells || smp.columns.map(() => '')) : [], sc = smp ? smp.columns : [], groups = new Map(), out = [];
  for (const i of items) for (const t of i.result?.tables || []) { const k = JSON.stringify([t.name, t.columns]); if (!groups.has(k)) groups.set(k, { name: t.name, columns: t.columns, rows: [] }); const g = groups.get(k).rows; for (const r of t.rows) g.push([i.file, i.pos, ...cells(i), ...r]); }
  const names = new Set(['images', 'calculated_values']); for (const g of groups.values()) { let n = adName(g.name) || 'table'; for (let k = 2; names.has(n); k++) n = (adName(g.name) || 'table') + '_' + k; names.add(n); out.push({ file: n, columns: znHeads([['', ['file', 'position']], ['sample', sc], ['result', g.columns]]), rows: g.rows }); }
  out.unshift({ file: 'images', columns: znHeads([['', ['file', 'position']], ['sample', sc], ['image', ['status', 'reason', 'warning', 'in_sample_table', 'section', 'channels', 'width_px', 'height_px', 'pixel_size_um', 'regions', 'saturated_pct_per_channel', 'notes']]]), rows: items.map(i => [i.file, i.pos, ...cells(i), i.status, i.why || '', i.warn || '', smp ? (match.of(i.file, i.pos || 1) ? 'yes' : 'no') : '', i.image ? i.image.projection ? 'maximum of ' + i.image.sections : i.image.section + ' of ' + i.image.sections : '', i.image?.channels.map(c => c.name).join('; ') || '', i.image?.width ?? '', i.image?.height ?? '', i.image?.pixelSizeUm?.[0] ?? '', i.nreg ?? '', i.sat?.map(v => +v.toFixed(3)).join('; ') ?? '', i.result?.notes.join(' ') ?? '']) });
  const used = items.flatMap(i => (i.result?.used || []).map(u => [i.file, i.pos, ...cells(i), u.name, u.value])); if (used.length) out.push({ file: 'calculated_values', columns: znHeads([['', ['file', 'position']], ['sample', sc], ['value', ['name', 'value']]]), rows: used });
  return out;
}
const abGaps = (items, match) => XP.samples && match ? znSampleGaps(XP.samples, match, items.filter(i => i.pos)) : [];
function abRecord(a, params, items, o, w) {
  const m = a.meta, n = s => items.filter(i => i.status === s).length, L = ['ZN Viewer ' + ZN_VERSION + ' - record of an add-on run on a folder', '', 'Add-on: ' + m.name + ' ' + m.version + ' (' + m.id + '), by ' + (m.author || 'unknown'), 'Obtained: ' + adFrom(a) + ', ' + a.added, 'SHA-256 of its code: ' + a.sha256, 'Verification: ' + adChecked(a) + adOwnText(a) + '. Stated by its author: ' + (m.tested || 'nothing'), 'Saved: ' + new Date().toString().replace(/ \(.*$/, ''), '', 'Folder: ' + dvn.basename(o.src) + (o.sub ? ' (with subfolders)' : ''), items.length ? 'Images and positions: ' + n('done') + ' done, ' + n('skipped') + ' skipped, ' + n('not run') + ' not run. images.csv gives the reason for each.' : '', 'Pixel values: raw values from the files, full resolution, no display adjustments. Time point 1.' + (m.needs.pixels === 'frame' ? ' Z stacks: ' + (o.z === 'max' ? 'maximum of all sections.' : 'middle section.') : ''), 'Regions: those saved beside each image (or drawn in ZEN).' + (m.needs.lines ? ' Lines: those saved with the Measure tool on the section used.' : '')];
  if (w) L.push('Channels processed: ' + w.chs.map(c => c + 1).join(', ') + '. Each one was calculated by itself; the new images keep all channels.', ...(w.all ? ['Every section and time point was calculated.'] : []));
  for (const q of m.inputs) if (w?.per?.[q.key]) L.push('Setting: ' + q.label + ' = ' + w.chs.map(c => 'channel ' + (c + 1) + ': ' + w.per[q.key][c]).join('; ')); else if (adShown(q, params) && !(w && q.type === 'channel')) L.push('Setting: ' + q.label + ' = ' + (q.type === 'channel' ? 'channel ' + (params[q.key] + 1) : q.type === 'file' ? params[q.key] ? params[q.key].name + ' (SHA-256 ' + params[q.key].sha256 + ')' : 'none' : (params[q.key] ?? 'left empty') + (o.drawn?.includes(q.key) ? ' (measured on the image that was open)' : ''))); L.push('Values that the add-on calculated for each image are in calculated_values.csv, its notes in images.csv.');
  L.push('Sample table: ' + (XP.samples ? XP.samples.name + ' (' + XP.samples.columns.join(', ') + ')' : 'none'), ...(o.gaps || []).map(t => 'Check: ' + t)); if (m.references.length) L.push('', 'References given by the add-on:', ...m.references.map(r => '  ' + r));
  L.push('', 'Several images or regions of one animal are not independent animals. Combine them per animal before testing for differences between groups.', 'The image files were not changed. Add-ons are not part of ZN Viewer itself: check the numbers before you publish them.'); return L.join('\r\n') + '\r\n';
}
function abOpen(a, params, w, drawn = []) { // w: the channels, for an add-on that makes a new image; without it the one in params. drawn: keys of the values measured on the image
  if (!w && znWholeKey(a)) w = { chs: [params[znWholeKey(a)] || 0], all: true, per: {} };
  if ($('#znDialog')) $('#znDialog').close(); const m = a.meta, dlg = znNew('dialog', 'abDlg'); dlg.id = 'znDialog'; let files = [], busy = false, halt = false, job = null, match = null;
  dlg.innerHTML = '<header><h2></h2><button id="abX" title="Close (Esc)">×</button></header><div class="abTop"><span>Settings</span><div><b id="abSet"></b><button id="abBack" title="Go back to change the settings">Change…</button></div><span>Images</span><div><button id="abDir">Choose folder…</button><b id="abPath">none</b><label class="chk"><input type="checkbox" id="abSub"> subfolders too</label></div><span id="abZl">Z stacks</span><div id="abZr"><select id="abZ"><option value="middle">Middle section</option><option value="max">Maximum of all sections</option></select></div><span>Sample table</span><div><button id="abSmp" title="A CSV with a column named file and any others, such as animal, group, sex, treatment. They are added to every result.">Choose CSV…</button><button id="abMake" title="Saves a table with the file names filled in, to complete in Excel">Make one…</button><b id="abSmpT"></b><button id="abSmpX" title="Do not use this table">×</button></div></div><div class="abList"></div><p class="stErr" hidden style="padding:0 20px"></p><div class="abOut"></div><footer><button id="abTry" title="Runs the first three ticked images and shows the results. Nothing is saved.">Preview 3</button><label class="chk"><input type="checkbox" id="abPics"> save result pictures</label><progress hidden></progress><span id="abMsg" class="znHint" style="flex:1"></span><button id="abGo" class="primary">Run</button></footer>';
  const q = s => dlg.querySelector(s), err = t => { q('.stErr').hidden = !t; q('.stErr').textContent = t || ''; }, on = () => files.filter(f => f.on); q('h2').textContent = m.name + ' on a folder'; document.body.append(dlg); adOwn(a).then(() => { if (dlg.isConnected && adFails(a)) err('The own check of this add-on fails' + adOwnText(a) + '. Its numbers can be wrong. Do not use them until this is solved.'); });
  q('#abSet').textContent = m.inputs.filter(i => adShown(i, params)).map(i => i.label + ': ' + (w && i.type === 'channel' ? w.chs.map(c => 'Ch' + (c + 1)).join(', ') : w?.per?.[i.key] ? w.chs.map(c => w.per[i.key][c]).join(', ') : i.type === 'channel' ? 'Ch' + (params[i.key] + 1) : i.type === 'file' ? params[i.key]?.name || 'none' : params[i.key] ?? 'left empty')).join(' · ') || 'none needed'; q('#abZl').hidden = q('#abZr').hidden = m.needs.pixels !== 'frame'; q('#abZ').value = AB.z; q('#abSub').checked = AB.sub; q('#abPics').checked = AB.pics;
  const ui = () => {
    const n = on().length; q('#abGo').textContent = busy ? 'Stop' : 'Run on ' + n + (n === 1 ? ' image' : ' images'); q('#abGo').disabled = !busy && !n; q('#abTry').disabled = busy || !n; for (const s of ['#abBack', '#abDir', '#abSub', '#abZ', '#abSmp', '#abMake', '#abSmpX', '#abPics']) q(s).disabled = busy; q('#abMake').disabled = busy || !files.length; q('#abSmpT').textContent = smpText(); q('#abSmpX').hidden = !XP.samples; q('#abPath').textContent = AB.src || 'none'; q('progress').hidden = !busy; for (const b of dlg.querySelectorAll('.abList input')) b.disabled = busy;
  };
  const list = () => {
    match = null; err(''); if (XP.samples && files.length) { match = znMatchSamples(XP.samples, files.map(f => f.rel)); const none = files.filter(f => !XP.samples.rows.some(r => match.of(f.rel, r.pos || 1) === r)), w = [];
      if (match.ambiguous.length) w.push('Several images are named ' + match.ambiguous[0] + '. Give their folder in the table, for example ' + files.find(f => f.rel.endsWith('/' + match.ambiguous[0]))?.rel + '.'); if (none.length) w.push(none.length + (none.length === 1 ? ' image is' : ' images are') + ' not in the sample table: ' + none.slice(0, 3).map(f => f.rel).join(', ') + (none.length > 3 ? ' …' : '') + '.'); const left = match.unused.filter(r => !match.ambiguous.includes(r.file)); if (left.length) w.push('No image found for ' + left.slice(0, 3).map(r => r.file).join(', ') + (left.length > 3 ? ' and ' + (left.length - 3) + ' more' : '') + '.'); err(w.join(' ')); }
    const cols = (match ? XP.samples.columns : []).slice(0, 6), shown = files.slice(0, 1000), box = adTable({ columns: ['', 'image', ...cols], rows: shown.map(f => ['', f.rel, ...cols.map((_, k) => match.of(f.rel, 1)?.cells[k] ?? '')]) }, 1000), all = znNew('input'); all.type = 'checkbox'; all.checked = files.every(f => f.on); all.title = 'All images'; all.onchange = () => { files.forEach(f => { f.on = all.checked; }); list(); ui(); };
    if (files.length) { box.querySelector('th').append(all); box.querySelectorAll('tbody tr').forEach((tr, i) => { const c = znNew('input'); c.type = 'checkbox'; c.checked = shown[i].on; c.setAttribute('aria-label', shown[i].rel); c.onchange = () => { shown[i].on = c.checked; ui(); }; tr.cells[0].append(c); }); q('.abList').replaceChildren(box, ...(files.length > 1000 ? [znNew('p', 'znHint', 'The first 1000 of ' + files.length + ' images are listed.')] : [])); } else q('.abList').replaceChildren(znNew('p', 'znHint', AB.src ? 'No images in this folder.' : 'Choose the folder that holds the images. They are only read, never changed.'));
  };
  const scan = async () => { if (!AB.src) return; err(''); q('.abOut').replaceChildren(); try { files = await abScan(AB.src, AB.sub, a.meta.needs.pixels === 'frames'); } catch (e) { files = []; list(); err(e.message); ui(); return; } if (!dlg.isConnected) return; list(); ui(); };
  const show = i => { const d = znNew('div', 'abOne'), b = znNew('b', '', i.file + (i.pos > 1 ? ' · position ' + i.pos : '') + (i.status === 'done' ? '' : ': ' + i.why)); if (i.status !== 'done') b.className = 'stErr'; d.append(b); const row = znNew('div'); if (i.result?.images[0]) row.append(adCanvas(i.result.images[0])); if (i.result?.tables[0]) row.append(adTable(i.result.tables[0], 20)); d.append(row); if (i.result?.notes[0]) d.append(znNew('span', 'znHint', i.result.notes[0])); q('.abOut').append(d); };
  const run = async (set, each) => { busy = true; halt = false; err(''); q('.abOut').replaceChildren(); const pr = q('progress'); pr.max = set.length; pr.value = 0; ui(); try { return await abRun(a, params, set, { whole: w, z: AB.z, stop: () => halt, job: j => { job = j; }, step: (t, k) => { pr.value = k; q('#abMsg').textContent = (k + 1) + ' of ' + set.length + ': ' + t; }, each }); } finally { busy = false; if (dlg.isConnected) { q('#abMsg').textContent = ''; ui(); } } };
  q('#abDir').onclick = async () => { const d = await dvn.openDialog({ folder: true, title: 'Folder with images', defaultPath: AB.src || nativeStartDir() }); if (d) { AB.src = d; await scan(); } };
  q('#abSub').onchange = e => { AB.sub = e.target.checked; scan(); }; q('#abZ').onchange = e => { AB.z = e.target.value; }; q('#abPics').onchange = e => { AB.pics = e.target.checked; };
  q('#abSmp').onclick = async () => { try { if (await smpPick()) { list(); ui(); } } catch (e) { err(e.message); } }; q('#abSmpX').onclick = () => { XP.samples = null; list(); ui(); };
  q('#abMake').onclick = () => znSaveText('samples.csv', '\uFEFF' + ['file,animal,group,treatment,replicate', ...files.map(f => riCsvCell(f.rel) + ',,,,')].join('\r\n') + '\r\n', 'template', 'Save sample table');
  q('#abBack').onclick = () => { dlg.close(); adOpen(a); };
  q('#abTry').onclick = async () => { try { const items = await run(on().slice(0, 3), i => { if (dlg.isConnected) show(i); }); if (dlg.isConnected) for (const t of abGaps(items, match)) q('.abOut').prepend(znNew('p', 'stErr', t)); } catch (e) { err(e.message); } };
  q('#abGo').onclick = async () => {
    if (busy) { halt = true; job?.stop(); return; } if (match?.ambiguous.length) return; const set = on();
    try {
      const to = await dvn.openDialog({ folder: true, title: 'Where to put the results (a new folder is made there)', defaultPath: store.get('xpDir', AB.src) }); if (!to) return; store.set('xpDir', to);
      const d = new Date(), two = v => String(v).padStart(2, '0'), dir = await dvn.results(to, m.id + '_results_' + d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + '_' + two(d.getHours()) + two(d.getMinutes()) + two(d.getSeconds())), pics = AB.pics, names = new Set(), shots = [];
      const about = (items, more) => [abRecord(a, params, items, { ...AB, drawn, gaps: items.length ? abGaps(items, match) : [] }, w), { addon: a, name: m.id, folder: true, previous: [], sources: [], data: { params: adPlain(params), whole: w || null, z: AB.z, folder: AB.src }, ...more }], { inside } = await pvRecord(dir, ...about([]));
      const items = await run(set, async (i, h) => { if (!i.result) return; for (const m of i.result.stacks) { const n = i.file.replace(/\//g, '__') + (i.pos > 1 ? '_pos' + i.pos : '') + '_' + adName(m.name) + '.tif'; await znWriteStack(dvn.join(dir, n), m, h, znStackAbout(a), znStep(a, params, w, h, i.file, c => i.image.channels[c]?.name || 'Ch' + (c + 1)), inside); shots.push(n); } i.result.stacks = []; if (!pics) return; for (const g of i.result.images) { const stem = i.file.replace(/\//g, '__') + (i.pos > 1 ? '_pos' + i.pos : '') + '_' + adName(g.name); let n = stem; for (let k = 2; names.has(n.toLowerCase()); k++) n = stem + '_' + k; names.add(n.toLowerCase()); shots.push(n + '.png'); await dvn.writeBytes(dvn.join(dir, n + '.png'), new Uint8Array(await (await new Promise(f => adCanvas(g).toBlob(f))).arrayBuffer())); } i.result.images = []; i.result.plots = []; });
      for (const t of abTables(items, match)) { const id = await dvn.wOpen(dvn.join(dir, t.file + '.csv')); try { await dvn.tWrite(id, '\uFEFF' + t.columns.map(xpCell).join(',') + '\r\n'); let c = ''; for (const r of t.rows) { c += r.map(xpCell).join(',') + '\r\n'; if (c.length > 1e5) { await dvn.tWrite(id, c); c = ''; } } if (c) await dvn.tWrite(id, c); await dvn.wClose(id); } catch (e) { await dvn.tAbort(id).catch(() => {}); throw e; } }
      const ran = items.filter(i => i.status === 'done'), used = await pvUsed(m.id, { root: AB.src, files: new Map(ran.flatMap(i => [...(i.usedFiles || [])])), table: match ? XP.samples : null });
      const noPrint = await dvn.recordEnd(dir, pvAbout(...about(items, { sources: [...new Set(ran.flatMap(i => [dvn.join(AB.src, i.file), ...(i.setFiles || [])]))], ...used }))).then(() => '', e => 'Saved, but the record is not complete: ' + pvErr(e));
      if (!dlg.isConnected) return; const n = s => items.filter(i => i.status === s).length, warn = items.filter(i => i.warn).length, box = q('.abOut'), b = znNew('button', '', 'Show folder'); b.onclick = () => dvn.showItem(dvn.join(dir, 'images.csv')); box.append(znNew('b', '', n('done') + ' done, ' + n('skipped') + ' skipped' + (n('not run') ? ', ' + n('not run') + ' not run' : '') + (warn ? ', ' + warn + ' with a warning' : '') + '. '), b); const ul = znNew('ul', 'qcList'); for (const i of items.filter(i => i.status === 'skipped' || i.warn).slice(0, 50)) ul.append(znNew('li', '', i.file + (i.pos > 1 ? ' (position ' + i.pos + ')' : '') + ': ' + (i.why || i.warn))); for (const t of [...abGaps(items, match), ...(noPrint ? [noPrint] : [])]) box.append(znNew('p', 'stErr', t)); box.append(ul, znNew('p', 'znHint', (items.some(i => i.result?.used.length) ? 'The add-on worked out some values, such as thresholds, for each image separately: see calculated_values.csv before you compare images. ' : '') + 'Several images of one animal are not independent animals. Average them per animal before you compare groups.'));
    } catch (e) { if (dlg.isConnected) err(e.message); else toast(e.message); }
  };
  q('#abX').onclick = () => dlg.close(); dlg.oncancel = e => { if (busy) e.preventDefault(); }; dlg.onclose = () => { halt = true; job?.stop(); dlg.remove(); }; dlg.addEventListener('keydown', e => e.stopPropagation()); list(); ui(); dlg.showModal(); scan();
}
(function () { // the sample table for Batch CSV of time-lapses, beside that button
  const at = $('#znScope')?.closest('.pcrow'); if (!at) return; const r = znNew('div', 'pcrow'); r.id = 'smpRow'; r.innerHTML = '<span>Sample table</span><button id="smpB" title="A CSV with a column named file and any others, such as animal and group. Batch CSV adds them to its combined tables.">Choose CSV…</button><button id="smpX" title="Do not use this table" hidden>×</button>'; at.after(r);
  const ui = () => { $('#smpB').textContent = XP.samples ? XP.samples.name : 'Choose CSV…'; $('#smpB').title = XP.samples ? smpText() : $('#smpB').title; $('#smpX').hidden = !XP.samples; }; $('#smpB').onclick = async () => { try { if (await smpPick()) ui(); } catch (e) { toast(e.message, 8000); } }; $('#smpX').onclick = () => { XP.samples = null; ui(); };
  document.addEventListener('close', () => ui(), true);
})();
