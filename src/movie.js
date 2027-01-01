/* ================= Save movie (MP4 or AVI) ================= */
async function mp4Config(w, h, fps) {
  // an H.264 encoder on this computer that takes this frame size, or null
  if (typeof VideoEncoder === 'undefined') return null;
  for (const codec of ['avc1.640028', 'avc1.640033', 'avc1.640034']) for (const hardwareAcceleration of ['no-preference', 'prefer-software']) {
    const c = {
      codec,
      width: w,
      height: h,
      framerate: Math.max(1, fps),
      bitrate: Math.round(clamp(w * h * Math.max(5, fps) * 0.4, 4e6, 8e7)),
      latencyMode: 'quality',
      hardwareAcceleration,
      avc: { format: 'avc' }
    };
    try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch (e) {}
  }
  return null;
}
async function mp4Writer(path, w, h, fps, about) {
  // H.264 in an MP4 file: every frame is given as a canvas
  const cfg = await mp4Config(w, h, fps);
  if (!cfg) throw new Error(`this computer cannot make an MP4 of ${w} × ${h} pixels; choose AVI`);
  const S4 = s => Array.from(s, c => c.charCodeAt(0)),
    U16 = v => [v >>> 8 & 255, v & 255],
    U32 = v => [v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255],
    zero = n => new Array(n).fill(0);
  const box = (t, ...parts) => {
      const b = [].concat(...parts);
      return [...U32(b.length + 8), ...S4(t), ...b];
    },
    full = (t, flags, ...parts) => box(t, U32(flags), ...parts);
  const ftyp = box('ftyp', S4('isom'), U32(512), S4('isomiso2avc1mp41')),
    mdat = n => [...U32(1), ...S4('mdat'), ...U32(Math.floor(n / 4294967296)), ...U32(n % 4294967296 >>> 0)];
  const id = await dvn.wOpen(path), start = ftyp.length, sizes = [], keys = [];
  let pos = start + 16, out = [], dec = null, fail = null, n = 0;
  const enc = new VideoEncoder({
    output: (c, m) => {
      if (m?.decoderConfig) dec = m.decoderConfig;
      const b = new Uint8Array(c.byteLength);
      c.copyTo(b);
      out.push([b, c.type === 'key']);
    },
    error: e => { fail = e; }
  });
  enc.configure(cfg);
  const drain = async () => {
    if (fail) throw fail;
    const q = out;
    out = [];
    for (const [b, k] of q) {
      await dvn.wWrite(id, b, pos);
      pos += b.length;
      sizes.push(b.length);
      if (k) keys.push(sizes.length);
    }
  };
  try { await dvn.wWrite(id, new Uint8Array([...ftyp, ...mdat(16)]), 0); } catch (e) {
    await dvn.tAbort(id).catch(() => {});
    throw e;
  }
  return {
    async add(cv) {
      const f = new VideoFrame(cv, { timestamp: Math.round(n * 1e6 / fps), duration: Math.round(1e6 / fps) });
      enc.encode(f, { keyFrame: n % 15 === 0 });
      f.close();
      n++;
      while (enc.encodeQueueSize > 3 && !fail) await new Promise(r => setTimeout(r, 2));
      await drain();
    },
    async finish() {
      await enc.flush();
      await drain();
      enc.close();
      if (sizes.length !== n || !dec?.description) throw new Error('the encoder did not return every frame');
      const D = dec.description,
        avcC = Array.from(ArrayBuffer.isView(D) ? new Uint8Array(D.buffer, D.byteOffset, D.byteLength) : new Uint8Array(D)),
        c = dec.colorSpace || {};
      const code = { bt709: 1, smpte170m: 6, bt470bg: 5, 'iec61966-2-1': 13, rgb: 0 },
        colr = box('colr', S4('nclx'), U16(code[c.primaries] ?? 2), U16(code[c.transfer] ?? 2), U16(code[c.matrix] ?? 2), [c.fullRange ? 128 : 0]);
      const scale = Math.round(fps * 1000),
        dur = n * 1000,
        ms = Math.round(dur / scale * 1000),
        unit = [...U32(65536), ...zero(12), ...U32(65536), ...zero(12), ...U32(1073741824)];
      const avc1 = box('avc1', zero(6), U16(1), zero(16), U16(w), U16(h), U32(4718592), U32(4718592), zero(4), U16(1), zero(32), U16(24), [255, 255], box('avcC', avcC), colr);
      const flat = a => {
          const o = [];
          for (const v of a) o.push(v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255);
          return o;
        },
        at = start + 16;
      const stbl = box('stbl', full('stsd', 0, U32(1), avc1), full('stts', 0, U32(1), U32(n), U32(1000)), full('stss', 0, U32(keys.length), flat(keys)), full('stsc', 0, U32(1), U32(1), U32(n), U32(1)), full('stsz', 0, U32(0), U32(n), flat(sizes)), full('stco', 0, U32(1), U32(at)));
      const moov = box('moov', full('mvhd', 0, zero(8), U32(1000), U32(ms), U32(65536), U16(256), zero(10), unit, zero(24), U32(2)), box('trak', full('tkhd', 3, zero(8), U32(1), zero(4), U32(ms), zero(16), unit, U32(w * 65536), U32(h * 65536)), box('mdia', full('mdhd', 0, zero(8), U32(scale), U32(dur), U16(21956), U16(0)), full('hdlr', 0, zero(4), S4('vide'), zero(12), S4('Video'), [0]), box('minf', full('vmhd', 1, zero(8)), box('dinf', full('dref', 0, U32(1), full('url ', 1))), stbl))), ...(about ? [box('udta', full('meta', 0, full('hdlr', 0, zero(4), S4('mdir'), S4('appl'), zero(8), [0]), box('ilst', box('\xa9cmt', box('data', U32(1), U32(0), S4(about))))))] : []));
      await dvn.wWrite(id, new Uint8Array(moov), pos);
      await dvn.wWrite(id, new Uint8Array(mdat(pos - start)), start);
      await dvn.wClose(id);
    },
    async abort() {
      try { if (enc.state !== 'closed') enc.close(); } catch (e) {}
      try { await dvn.tAbort(id); } catch (e) {}
    }
  };
}
async function aviWriter(path, w, h, fps, jpeg, nFrames) {
  const rowBytes = w * 3 + 3 & ~3,
    raw = rowBytes * h,
    fcc = s => s.charCodeAt(0) | s.charCodeAt(1) << 8 | s.charCodeAt(2) << 16 | s.charCodeAt(3) << 24;
  const HDR = 12 + 12 + 64 + 12 + 64 + 48 + 12; // RIFF, LIST hdrl, avih, LIST strl, strh, strf, LIST movi
  const id = await dvn.wOpen(path), idx = [];
  let pos = HDR, maxFrame = 0;
  const header = () => {
    const dv = new DataView(new ArrayBuffer(HDR));
    let p = 0;
    const u32 = v => {
        dv.setUint32(p, v >>> 0, true);
        p += 4;
      },
      u16 = v => {
        dv.setUint16(p, v, true);
        p += 2;
      },
      tag = s => u32(fcc(s));
    const moviSize = pos - (HDR - 4), n = idx.length || nFrames, rate = Math.round(fps * 1000);
    tag('RIFF');
    u32(pos + 8 + idx.length * 16 - 8);
    tag('AVI ');
    tag('LIST');
    u32(4 + 64 + 12 + 64 + 48);
    tag('hdrl');
    tag('avih');
    u32(56);
    u32(Math.round(1e6 / fps));
    u32(Math.round((maxFrame || raw) * fps));
    u32(0);
    u32(0x10);
    u32(n);
    u32(0);
    u32(1);
    u32(maxFrame || raw);
    u32(w);
    u32(h);
    u32(0);
    u32(0);
    u32(0);
    u32(0);
    tag('LIST');
    u32(4 + 64 + 48);
    tag('strl');
    tag('strh');
    u32(56);
    tag('vids');
    tag(jpeg ? 'MJPG' : 'DIB ');
    u32(0);
    u16(0);
    u16(0);
    u32(0);
    u32(1000);
    u32(rate);
    u32(0);
    u32(n);
    u32(maxFrame || raw);
    u32(0xffffffff);
    u32(0);
    u16(0);
    u16(0);
    u16(w);
    u16(h);
    tag('strf');
    u32(40);
    u32(40);
    u32(w);
    u32(h);
    u16(1);
    u16(24);
    u32(jpeg ? fcc('MJPG') : 0);
    u32(jpeg ? w * h * 3 : raw);
    u32(0);
    u32(0);
    u32(0);
    u32(0);
    tag('LIST');
    u32(moviSize);
    tag('movi');
    return new Uint8Array(dv.buffer);
  };
  await dvn.wWrite(id, header(), 0);
  return {
    rowBytes,
    raw,
    async add(bytes) {
      // one frame: JPEG data, or bottom-up BGR rows
      const len = bytes.length,
        padded = len + (len & 1),
        ck = new Uint8Array(8 + padded),
        dv = new DataView(ck.buffer);
      dv.setUint32(0, fcc(jpeg ? '00dc' : '00db'), true);
      dv.setUint32(4, len, true);
      ck.set(bytes, 8);
      if (pos + ck.length + (idx.length + 1) * 16 + 16 > 2000000000) throw new Error('the movie would be larger than 2 GB — use JPEG compression, a smaller crop, or fewer frames');
      await dvn.wWrite(id, ck, pos);
      idx.push([pos - (HDR - 4), len]);
      pos += ck.length;
      if (len > maxFrame) maxFrame = len;
    },
    async finish() {
      const ix = new DataView(new ArrayBuffer(8 + idx.length * 16));
      ix.setUint32(0, fcc('idx1'), true);
      ix.setUint32(4, idx.length * 16, true);
      idx.forEach(([o, l], i) => {
        const q = 8 + i * 16;
        ix.setUint32(q, fcc(jpeg ? '00dc' : '00db'), true);
        ix.setUint32(q + 4, 0x10, true);
        ix.setUint32(q + 8, o, true);
        ix.setUint32(q + 12, l, true);
      });
      await dvn.wWrite(id, new Uint8Array(ix.buffer), pos);
      await dvn.wWrite(id, header(), 0);
      await dvn.wClose(id);
    },
    async abort() { try { await dvn.tAbort(id); } catch (e) {} }
  };
}
function mvStamp(sec, total, step) {
  if (step < 1 && total < 120) return sec.toFixed(step < 0.1 ? 2 : 1) + ' s';
  const s = Math.round(sec),
    hh = Math.floor(s / 3600),
    mm = Math.floor(s % 3600 / 60),
    ss = s % 60,
    p = v => String(v).padStart(2, '0');
  return total >= 3600 ? `${hh}:${p(mm)}:${p(ss)}` : `${p(mm)}:${p(ss)}`;
}
function mvAutoBar(h, r) { // a round length up to 40% of the frame width — the same rule as the scale bar on screen in the crop-only view
  let b = 0; const maxUm = r.w * h.dx * 0.4; for (const v of [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500]) if (v <= maxUm) b = v; return b;
}
function mvUI() {
  const h = S.h; if (!h) return;
  const axis = $('#mvAxis').value, c = PC.crop, r = c || pcFullRect(h), k = +$('#mvZoom').value || 1, n = axis === 't' ? PC.t1 - PC.t0 + 1 : PC.z1 - PC.z0 + 1;
  $('#mvTRow').style.display = axis === 't' ? '' : 'none'; if (document.activeElement !== $('#mvTR')) $('#mvTR').value = pcRangeStr(PC.t0, PC.t1); $('#mvTN').textContent = 'of ' + h.nt; pdSync();
  $('#mvRegion').textContent = (c ? `Crop box, ${c.w} × ${c.h} px` + (PC.track && !PC.fix ? ', following the cell (held still)' : c.ang ? `, turned ${c.ang}°` : '') : `Whole frame, ${h.nx} × ${h.ny} px`) + (k > 1 ? ` → ${r.w * k} × ${r.h * k} px` : '') + (PN.on ? `, as ${PN.panels.length} side-by-side panels` : '');
  $('#mvView').textContent = axis === 't' ? `${n} time point${n === 1 ? '' : 's'}, showing ${S.proj ? pcProjName().toLowerCase() : 'section Z ' + (S.z + 1)}` : `Z sections ${pcRangeText()} (${n} frames)` + (h.nt > 1 ? ` at time point ${S.t + 1}` : '');
  $('#mvStampRow').style.display = axis === 't' ? '' : 'none';
  const ft = pcFileTimes(h); $('#mvInt').style.display = $('#mvIntLab').style.display = ft ? 'none' : '';
  $('#mvStampSrc').textContent = ft ? `elapsed time from the file (${ft.src}; one frame about every ${ft.step >= 90 ? +(ft.step / 60).toFixed(2) + ' min' : +ft.step.toFixed(2) + ' s'})` : 'with';
  $('#mvBar').disabled = !(h.dx > 0); $('#mvBarLen').disabled = !(h.dx > 0) || $('#mvBar').value === 'none';
  if (h.dx > 0) { $('#mvBarLen').options[0].textContent = `Automatic (${mvAutoBar(h, r)} µm)`; for (const o of $('#mvBarLen').options) if (+o.value) o.disabled = +o.value > r.w * h.dx * 0.9; if ($('#mvBarLen').selectedOptions[0].disabled) $('#mvBarLen').value = '0'; }
  const fps = clamp(+$('#mvFps').value || 7, 0.1, 60), W = (r.w * k + 1) & ~1, H = (r.h * k + 1) & ~1, rawMB = ((W * 3 + 3) & ~3) * H * n / 1e6;
  const notes = [`${n} frames, ${(n / fps).toFixed(1)} s long at ${fps} frames per second.`];
  notes.push($('#mvComp').value === 'mp4' ? 'MP4 (H.264): small, and plays in QuickTime, PowerPoint, Keynote and web browsers. Fiji needs AVI.' : $('#mvComp').value === 'none' ? `Uncompressed: about ${rawMB < 10 ? rawMB.toFixed(1) : Math.round(rawMB)} MB.` : 'JPEG-compressed AVI: small, and plays in Fiji, VLC and Windows. QuickTime and PowerPoint on a Mac need MP4.');
  notes.push('The movie shows the channels that are switched on, with the colors and brightness on screen now' + (BC.on ? ', with photobleaching correction (' + bcMethodName() + ').' : '.') + ' Scoring marks are not included.');
  if (h.nt > 1 && !BC.on && axis === 't') notes.push('Tip: tick "Correct photobleaching" under Display scaling first if the movie fades.');
  $('#mvNote').textContent = notes.join(' ');
  $('#mvOk').disabled = n < 2;
}
let mvMp4 = false; const mvReady = Promise.resolve().then(() => mp4Config(640, 480, 10)).then(c => { mvMp4 = !!c; }, () => { }); // can this computer make MP4 files?
async function mvDialog() {
  await mvReady;
  const h = S.h; if (!h || !NATIVE || !S.openNode || !S.openNode.src.path || PC.busy) return;
  if (h.nt < 2 && h.nz < 2) { toast('This image has a single frame, so there is nothing to make a movie from.'); return; }
  const ax = $('#mvAxis'); ax.options[0].disabled = h.nt < 2; ax.options[1].disabled = h.nz < 2; ax.value = h.nt > 1 ? 't' : 'z';
  $('#mvFps').value = store.get('mvFps', 7); $('#mvZoom').value = String(store.get('mvZoom', 1)); const want = store.get('mvComp', 'mp4'); $('#mvComp').value = ['none', 'jpeg'].includes(want) || !mvMp4 ? (want === 'none' ? 'none' : 'jpeg') : 'mp4'; $('#mvComp option[value=mp4]').disabled = !mvMp4;
  $('#mvBar').value = ['none', 'bar', 'label'].includes(store.get('mvBar')) ? store.get('mvBar') : 'label';
  $('#mvBarLen').value = String(+store.get('mvBarLen', 0) || 0); if ($('#mvBarLen').selectedIndex < 0) $('#mvBarLen').value = '0';
  $('#mvStamp').checked = !!store.get('mvStamp', false); $('#mvInt').value = store.get('mvInt', '') || '';
  mvUI(); $('#mvDlg').style.display = 'flex'; $('#mvOk').focus();
}
function mvClose() { $('#mvDlg').style.display = 'none'; stage.focus(); }
async function mvExport(opt) {
  // opt: axis 't'|'z', fps, zoom, jpeg, bar 'none'|'bar'|'label', stamp (seconds per frame or 0)
  const h = S.h, node = S.openNode;
  if (!h || !NATIVE || !node || !node.src.path || PC.busy) return;
  const chans = S.ch.filter(c => c.on);
  if (!chans.length) {
    toast('Switch on at least one channel first.');
    return;
  }
  const cropped = !!PC.crop,
    r = Object.assign({}, PC.crop || pcFullRect(h)),
    z0 = PC.z0,
    z1 = PC.z1,
    zc = S.z,
    tc = S.t,
    proj = S.proj ? PC.mode : null,
    k = opt.zoom;
  const tracked = cropped && !!PC.track && !PC.fix;
  const frames = [];
  if (opt.axis === 't') for (let t = PC.t0; t <= PC.t1; t++) frames.push({
    t,
    z: zc
  });
  else for (let z = z0; z <= z1; z++) frames.push({ t: tc, z });
  const panels = pnList().filter(pn => pnChans(pn).length),
    np = panels.length,
    gapM = np > 1 ? Math.max(2, 2 * k) : 0;
  if (!np) {
    toast('None of the panels has a channel that is switched on.');
    return;
  }
  const cols = np < 5 ? np : Math.ceil(Math.sqrt(np)), rows = Math.ceil(np / cols); // up to four in a row, more in a block
  const pw = r.w * k, W = cols * pw + gapM * (cols - 1) + 1 & ~1, H = rows * r.h * k + gapM * (rows - 1) + 1 & ~1;
  if (opt.mp4 && !(await mp4Config(W, H, opt.fps))) {
    opt = { ...opt, mp4: false, jpeg: true };
    toast(`${W} × ${H} pixels is too large for MP4, so this movie is saved as AVI. A crop box makes it smaller.`, 7000);
  }
  const dir = dvn.dirname(node.src.path), base = node.name.replace(/\.[^.]+$/, '');
  const view = opt.axis === 't' ? (h.nz < 2 ? '' : proj ? '_' + pcTag() : `_z${zc + 1}`) + (pcTPartial() ? `_t${PC.t0 + 1}-${PC.t1 + 1}` : '') : (h.nt > 1 ? `_t${tc + 1}` : '') + '_Zmovie';
  const nameFor = n => base + (cropped ? '_crop' + n : '') + view + (tracked && opt.axis === 't' ? '_followed' : '') + (np > 1 ? '_' + np + 'panels' : '') + (opt.mp4 ? '.mp4' : '.avi');
  let n = 1;
  if (cropped) while (n < 999 && (await dvn.stat(dvn.join(dir, nameFor(n))))) n++;
  let p = await dvn.saveDialog({
    title: 'Save movie',
    defaultPath: dvn.join(dir, nameFor(n)),
    filters: [opt.mp4 ? { name: 'MP4 movie', extensions: ['mp4'] } : { name: 'AVI movie', extensions: ['avi'] }]
  });
  if (!p) return;
  const ext = opt.mp4 ? '.mp4' : '.avi';
  if (!p.toLowerCase().endsWith(ext)) p += ext;
  PC.busy = true;
  PC.saving = dvn.basename(p);
  pcUI();
  showBusy(true);
  let avi = null;
  try {
    const small = document.createElement('canvas');
    small.width = r.w;
    small.height = r.h;
    const sg = small.getContext('2d'), im = sg.createImageData(r.w, r.h);
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: !opt.jpeg && !opt.mp4 });
    // scale bar: a round length no longer than a quarter of the frame
    let barUm = 0;
    if (opt.bar !== 'none' && h.dx > 0) { if (opt.barUm > 0) barUm = opt.barUm;
    else barUm = mvAutoBar(h, r); }
    // a plain-text record of exactly how this movie was made, for methods sections and reviewers
    const ft = pcFileTimes(h), L = [];
    L.push('ZN Viewer ' + ZN_VERSION + ' - record of a movie', '', 'Movie:  ' + dvn.basename(p), 'Saved:  ' + new Date().toString().replace(/ \(.*$/, ''), 'Source: ' + node.name + `  (${h.nx} x ${h.ny} px, ${h.nz} Z sections, ${h.nt} time points, ${h.nw} channels` + (h.dx > 0 ? `; pixel size ${+h.dx.toFixed(4)} um${pxNote(h)}` : '') + (ft ? `; one frame about every ${+ft.step.toFixed(2)} s` : '') + ')', '');
    L.push('Frames: ' + (opt.axis === 't' ? `time points ${frames[0].t + 1}-${frames[frames.length - 1].t + 1} (${frames.length} frames), showing ` + (h.nz < 2 ? 'the single section' : proj ? `${proj === 'avg' ? 'average' : 'maximum'}-intensity projection of Z sections ${z0 + 1}-${z1 + 1}` : `Z section ${zc + 1}`) : `Z sections ${z0 + 1}-${z1 + 1} (${frames.length} frames)` + (h.nt > 1 ? ` at time point ${tc + 1}` : '')));
    L.push('Region: ' + (cropped ? `crop box ${r.w} x ${r.h} px` + (tracked ? `, following a cell: rigid registration (translation and rotation) by template matching` + (PC.track.by ? ' on ' + PC.track.by : '') + `, bilinear interpolation; box placed at time point ${tc + 1} at x ${r1(r.cx)}, y ${r1(r.cy)}, turned ${r.ang} degrees` : `, center x ${r1(r.cx)}, y ${r1(r.cy)}, turned ${r.ang} degrees` + (r.ang % 90 ? ' (bilinear interpolation)' : ' (pixels copied exactly)')) : `whole frame, ${r.w} x ${r.h} px`));
    L.push('Channels (display scaling: minimum-maximum mapped to 0-255, in a straight line unless a gamma is given):');
    for (const c of chans) L.push(`  ${chanDesc(c, c.i)}: ${c.color}, ${c.min}-${c.max}` + (toneOf(c) ? ', gamma ' + c.gamma : ''));
    if (np > 1) {
      L.push(`Panels, left to right${rows > 1 ? ', then down' : ''} (${np}):`);
      panels.forEach((pn, i) => L.push(`  ${i + 1}: ${pnChans(pn).map(c => c.label).join(' + ')}` + (PN.gray && pnChans(pn).length === 1 ? ' (shown in gray)' : '')));
    }
    L.push('Photobleaching correction: ' + (BC.on && h.nt > 1 && BC.cur ? bcMethodName() + (BC.cur.f ? ' (signal at the last time point multiplied by ' + chans.map(c => `${BC.cur.f[c.i][h.nt - 1].toFixed(2)} for ${c.label}`).join(', ') + ')' : '') : 'none'));
    L.push('Enlargement: ' + (k > 1 ? k + 'x, ' + (PC.smooth ? 'linear interpolation (smoothed)' : 'pixels repeated (not smoothed)') : 'none (original pixels)'));
    L.push(`Frame size: ${W} x ${H} px.  Speed: ${opt.fps} frames per second.`);
    L.push('Time stamp: ' + (opt.axis === 't' && opt.times ? 'elapsed time from the first time point of the file' + (ft ? ' (' + ft.src + ')' : ` (${opt.stamp} s between frames, typed by the user)`) : 'none') + '.  Scale bar: ' + (barUm ? barUm + ' um' : 'none') + '.');
    L.push('Format: ' + (opt.mp4 ? 'MP4, H.264 (lossy; color stored at half resolution, 4:2:0)' : 'AVI, ' + (opt.jpeg ? 'Motion-JPEG, quality 0.93 (lossy)' : 'uncompressed 24-bit')), '', 'The original image file was not changed. How each step works, with references:', 'ZN_Viewer_2.8_Methods_and_References.txt in the ZN_Viewer folder.');
    const { inside } = await pvRecord(p, L.join('\r\n') + '\r\n', { data: { view: pvView(), movie: { ...opt, times: undefined } } });
    avi = opt.mp4 ? await mp4Writer(p, W, H, opt.fps, inside) : await aviWriter(p, W, H, opt.fps, opt.jpeg, frames.length);
    const ws = chans.map(c => c.i), fs = Math.max(12, Math.round(r.h * k / 24)), pad = Math.max(6, Math.round(r.h * k / 40));
    for (let i = 0; i < frames.length; i++) {
      const { t, z } = frames[i];
      let planes;
      if (opt.axis === 't' && proj) {
        planes = [];
        for (const w of ws) planes.push(await projectSections(h, w, t, proj, z0, z1));
      } else planes = await readSections(h, ws.map(w => h.sec(w, z, t)));
      const rt = tracked && pcRectAt(t) || r, byCh = {};
      chans.forEach((c, j) => { byCh[c.i] = bcApply(h, planes[j], c.i, t); });
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      g.imageSmoothingEnabled = PC.smooth && k > 1;
      g.imageSmoothingQuality = 'high';
      g.font = `bold ${fs}px "Segoe UI", Arial, sans-serif`;
      g.textBaseline = 'alphabetic';
      g.lineJoin = 'round';
      const text = (s, x, y, align) => {
        g.textAlign = align;
        g.lineWidth = Math.max(2, fs / 6);
        g.strokeStyle = 'rgba(0,0,0,.8)';
        g.strokeText(s, x, y);
        g.fillStyle = '#fff';
        g.fillText(s, x, y);
      };
      panels.forEach((pn, pi) => {
        // one panel per choice of channels, side by side
        pnCompose(h, rt, pn, w => byCh[w], im.data);
        sg.putImageData(im, 0, 0);
        const px = pi % cols * (pw + gapM), py = Math.floor(pi / cols) * (r.h * k + gapM); g.drawImage(small, px, py, pw, r.h * k);
        if (np > 1 && PN.labels) text(pnLabel(pn), px + pad, py + r.h * k - pad, 'left');
      });
      if (opt.axis === 't' && opt.times) {
        const fz = Math.max(10, Math.round(fs * PL.stampSize / 20));
        g.font = `bold ${fz}px "Segoe UI", Arial, sans-serif`;
        g.textAlign = 'left';
        g.lineWidth = Math.max(2, fz / 6);
        g.strokeStyle = 'rgba(0,0,0,.8)';
        const st = mvStamp(opt.times[t], opt.times[h.nt - 1], opt.stamp);
        g.strokeText(st, pad, pad + fz * 0.85);
        g.fillStyle = '#fff';
        g.fillText(st, pad, pad + fz * 0.85);
        g.font = `bold ${fs}px "Segoe UI", Arial, sans-serif`;
      }
      if (barUm) {
        const bw = barUm / h.dx * k,
          bh = Math.max(2, Math.round(r.h * k / 110)),
          bx = (np - 1) % cols * (pw + gapM) + pw - pad - bw,
          by = (rows - 1) * (r.h * k + gapM) + r.h * k - pad - bh;
        g.fillStyle = 'rgba(0,0,0,.6)';
        g.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        g.fillStyle = '#fff';
        g.fillRect(bx, by, bw, bh);
        if (opt.bar === 'label') text(barUm + ' µm', bx + bw / 2, by - Math.max(3, fs * 0.3), 'center');
      }
      if (opt.mp4) await avi.add(cv);
      else if (opt.jpeg) {
        const blob = await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.93));
        await avi.add(new Uint8Array(await blob.arrayBuffer()));
      } else {
        const src = g.getImageData(0, 0, W, H).data, out = new Uint8Array(avi.raw);
        for (let y = 0; y < H; y++) {
          let o = (H - 1 - y) * avi.rowBytes, s = y * W * 4;
          for (let x = 0; x < W; x++, s += 4, o += 3) {
            out[o] = src[s + 2];
            out[o + 1] = src[s + 1];
            out[o + 2] = src[s];
          }
        }
        await avi.add(out);
      }
      $('#cropInfo').textContent = `Saving movie… ${Math.round(100 * (i + 1) / frames.length)}%`;
      if (S.h !== h) throw new Error('another image was opened before saving finished; the movie is incomplete');
    }
    await avi.finish();
    avi = null;
    toastOk(`Saved ${dvn.basename(p)} (${frames.length} frames)`);
    if (S.root && S.root.src.path === dvn.dirname(p)) await nativeRefresh();
  } catch (e) {
    console.error(e);
    if (avi) await avi.abort();
    toast('Could not save the movie: ' + e.message, 9000);
  } finally {
    PC.busy = false;
    PC.saving = '';
    showBusy(false);
    pcUI();
  }
}
(function () {
  $('#bcOn').onchange = e => bcToggle(e.target.checked); $('#bcMethod').onchange = e => bcSetMethod(e.target.value);
  for (const id of ['#mvAxis', '#mvZoom', '#mvComp', '#mvFps', '#mvBar', '#mvBarLen']) $(id).addEventListener('change', mvUI);
  $('#mvFps').addEventListener('input', mvUI);
  $('#mvBtn').onclick = mvDialog; $('#mvCancel').onclick = mvClose;
  $('#mvTR').onchange = () => { const h = S.h; if (!h) return; const r = pcParseRange($('#mvTR').value, h.nt); if (r) pcSetTRange(r[0], r[1]); else toast('Type a range such as 20-180, or a single number.'); mvUI(); };
  $('#mvTAll').onclick = () => { if (S.h) { pcSetTRange(0, S.h.nt - 1); mvUI(); } };
  $('#mvOk').onclick = () => {
    const opt = { axis: $('#mvAxis').value, fps: clamp(+$('#mvFps').value || 7, 0.1, 60), zoom: clamp(Math.round(+$('#mvZoom').value) || 1, 1, 4), jpeg: $('#mvComp').value === 'jpeg', mp4: $('#mvComp').value === 'mp4', bar: $('#mvBar').value, barUm: +$('#mvBarLen').value || 0, stamp: 0, times: null };
    if ($('#mvStamp').checked && opt.axis === 't') { const ft = pcFileTimes(S.h); if (ft) { opt.times = ft.t; opt.stamp = ft.step; } else { opt.stamp = Math.max(0, +$('#mvInt').value || 0); if (opt.stamp > 0) opt.times = Array.from({ length: S.h.nt }, (_, i) => i * opt.stamp); } }
    if ($('#mvStamp').checked && opt.axis === 't' && !opt.times) { toast('Type the time between frames (in seconds) to add a time stamp, or untick it.'); return; }
    store.set('mvFps', opt.fps); store.set('mvZoom', opt.zoom); store.set('mvComp', $('#mvComp').value); store.set('mvBar', opt.bar); store.set('mvBarLen', opt.barUm); store.set('mvStamp', $('#mvStamp').checked); if (opt.times && !pcFileTimes(S.h)) store.set('mvInt', opt.stamp);
    mvClose(); mvExport(opt);
  };
  $('#mvDlg').addEventListener('pointerdown', e => { if (e.target.id === 'mvDlg') mvClose(); });
  document.addEventListener('keydown', e => {
    if ($('#mvDlg').style.display === 'none') return;
    if (e.key === 'Escape') mvClose(); else if (e.key === 'Enter' && e.target.tagName === 'INPUT' && /^(text|number)$/.test(e.target.type)) { e.preventDefault(); e.target.blur(); } else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'SELECT') { e.preventDefault(); $('#mvOk').click(); }
    e.stopPropagation();
  }, true);
  bcUI();
})();

