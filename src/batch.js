// Write each completed image to reusable parts, then concatenate them in deterministic order.
function xpCheck(){if(XP.cancel)throw Error('Cancelled');}
async function xpStream(open,produce){
  const id=await open;
  try{await produce(id);xpCheck();await dvn.wClose(id);}
  catch(e){await dvn.tAbort(id).catch(()=>{});throw e;}
}
async function xpLines(id,lines){
  let chunk='';
  for(const line of lines){
    chunk+=line+'\r\n';
    if(chunk.length>=128*1024){xpCheck();await dvn.tWrite(id,chunk);chunk='';}
  }
  if(chunk)await dvn.tWrite(id,chunk);
}
async function xpFolder(src0, out0) {
  if (XP.busy || RI.busy || SD.busy || PC.busy || PC.saving) {
    toast('Finish the current operation first.');
    return;
  }
  if (!NATIVE) return;
  const src = src0 || (await dvn.openDialog({
    folder: true,
    title: 'Folder with images and saved regions',
    defaultPath: nativeStartDir()
  }));
  if (!src) return;
  const files = [], parts = [], used = new Set(), done = [], skipped = [], reused = [];
  const exact = xpExact(), scope = $('#znScope').value, back = S.openNode, prevPos = S.h?.pos || 0, prevT = S.t;
  let changed = false, out = out0;
  const made = [], raws = [], regions = new Map();
  const smp = XP.samples,
    smpTail = (rel, pos) => {
      const r = smp && smpAt.of(rel, pos + 1);
      return smp ? ',' + smp.columns.map((_, i) => xpCell(r ? r.cells[i] : '')).join(',') : '';
    };
  let smpAt = null;
  const tailed = function* (lines, tail) { for (const l of lines) yield l + tail; };
  Object.assign(XP, { busy: true, cancel: false, index: 0, total: 0, label: 'Scanning', last: null });
  stopPlay();
  clearTimeout(riAutoMeasure._t);
  xpUI();
  $('#main').inert = true;
  $('#top').inert = true;
  const walk = async dir => {
    xpCheck();
    const entries = await dvn.readDir(dir), names = new Set(entries.map(e => e.name));
    for (const e of entries) {
      if (e.dir) {
        if (!e.name.startsWith('.')) await walk(dvn.join(dir, e.name));
        continue;
      }
      const m = /^(.*?)(?:\.pos(\d+))?\.rois\.json$/i.exec(e.name);
      if (m && names.has(m[1]) && isImage(m[1])) files.push({
        p: dvn.join(dir, m[1]),
        side: dvn.join(dir, e.name),
        pos: Number(m[2] || 1) - 1
      });
    }
  };
  try {
    await dvn.flush();
    await walk(src);
    files.sort((a, b) => a.p.localeCompare(b.p) || a.pos - b.pos);
    if (!files.length) {
      toast('No images with saved regions.');
      return;
    }
    if (smp) {
      smpAt = znMatchSamples(smp, [...new Set(files.map(f => dvn.relative(src, f.p)))]);
      if (smpAt.ambiguous.length) throw Error('Several images are named ' + smpAt.ambiguous[0] + '. Give their folder in the sample table, for example day1/' + smpAt.ambiguous[0] + '.');
    }
    out = out || (await dvn.openDialog({
      folder: true,
      title: 'Save tables for ' + files.length + ' images',
      defaultPath: store.get('xpDir', src)
    }));
    if (!out) return;
    store.set('xpDir', out);
    XP.total = files.length;
    for (const { p, side, pos } of files) {
      xpCheck();
      const rel = dvn.relative(src, p), tag = rel + ' #' + (pos + 1);
      XP.label = 'Exporting ' + ++XP.index + ' / ' + files.length;
      const stem = rel.replace(/[\\/]+/g, '__').replace(/(\.ome)?\.[^.]+$/i, '') + (pos ? '_pos' + (pos + 1) : '');
      let base = stem;
      for (let j = 2; used.has(base.toLowerCase()); j++) base = stem + '_' + j;
      used.add(base.toLowerCase());
      const names = [base + '_roi_raw.csv', base + '_roi_raw.csv_record.txt'];
      try {
        const identity = async () => [ZN_VERSION, pvOn(), p, rel, pos, await dvn.stat(p), await dvn.stat(side), exact, scope, store.get('fints', {}), store.get('tiffTime', {}), seqKey(p), names, ...(smp ? [smp.columns, smpTail(rel, pos)] : [])];
        const sig = await identity(), { key, done: ready } = await dvn.resume(out, sig, names);
        if (ready) {
          regions.set(side, await dvn.readRecord(side));
          made.push(...names);
          raws.push(p);
          parts.push(key);
          done.push(tag);
          reused.push(tag);
          continue;
        }
        const target = new Node(dvn.basename(p), 'file', null, { path: p });
        changed = true;
        await openNode(target);
        xpCheck();
        if (!S.h || S.openNode !== target || S.openNode.src.path !== p || pos < 0 || pos >= (S.h.np || 1)) throw Error('Image or position unavailable');
        if (pos !== (S.h.pos || 0)) await znSetPos(pos);
        xpCheck();
        if ((S.h.pos || 0) !== pos || !RI.rois.length || RI.corrupt || RI.missing || S.h.nt < 2 || !(await xpReady(exact))) throw Error('Check regions and measurement settings');
        xpCheck();
        const tail = smpTail(rel, pos), channels = xpChannels();
        await qcSaturation();
        xpCheck();
        await pvRecord(dvn.join(out, names[0]), riRecord(names[0]) + '\r\nBatch channel IDs = ' + channels.map(w => w + 1).join(', ') + '\r\n', { data: pvMeasure(), elsewhere: 'all_record.txt' });
        await xpStream(dvn.wOpen(dvn.join(out, names[0])), id => xpLines(id, xpWideLines()));
        await xpStream(dvn.partOpen(key, 'long'), async id => {
          for (const w of channels) await xpLines(id, tailed(xpLong(rel, w), tail));
        });
        await xpStream(dvn.partOpen(key, 'rois'), id => xpLines(id, tailed(xpRois(rel), tail)));
        await xpStream(dvn.partOpen(key, 'responses'), async id => {
          for (const w of channels) await xpLines(id, tailed(riMatrixCSV(rel, false, w), tail));
        });
        regions.set(side, await dvn.readRecord(side));
        if (JSON.stringify(sig) !== JSON.stringify(await identity())) throw Error('Source changed during export');
        await dvn.checkpoint(out, sig, names);
        made.push(...names);
        raws.push(p, ...(S.h.setFiles || []));
        parts.push(key);
        done.push(tag);
      } catch (e) {
        regions.delete(side);
        xpCheck();
        skipped.push(tag + ' (' + e.message + ')');
      }
    }
    xpCheck();
    if (!done.length) throw Error('No images exported. ' + skipped[0]);
    XP.label = 'Combining';
    const tables = [['all_roi_raw_long.csv', 'long', XP_LONG_HEAD], ['all_rois.csv', 'rois', XP_ROI_HEAD], ['all_responses.csv', 'responses', MATRIX_HEAD]];
    const ids = [], about = ['ZN Viewer ' + ZN_VERSION + ' - record of raw ROI curves for a folder', '', pvSaved(), 'Folder: ' + dvn.basename(src), 'Images: ' + done.length + ' exported, ' + skipped.length + ' skipped', ...skipped.map(t => '  skipped: ' + t), 'Resolution: ' + (exact ? 'full' : 'fast preview where the image is large'), 'Channels: ' + (scope === 'all' ? 'all' : scope), 'Sample table: ' + (smp ? smp.name + ' (' + smp.columns.join(', ') + ')' : 'none'), '', 'The settings of every image are in its own record (NAME_roi_raw.csv_record.txt). all_roi_raw_long.csv, all_rois.csv and all_responses.csv hold the tables of these images one below the other.', 'The image files were not changed.'].join('\r\n') + '\r\n';
    const kept = await pvUsed('all', { root: src, files: regions, table: smp }), whole = { name: 'all', folder: true, data: null, previous: [], sources: [...new Set(raws)], ...kept, also: made.map(n => dvn.join(out, n)) };
    await pvRecord(out, about, whole);
    try {
      for (const [name, kind, head] of tables) {
        const id = await dvn.wOpen(dvn.join(out, name));
        ids.push(id);
        await dvn.tWrite(id, '\uFEFF' + (smp ? znHeads([['', head.split(',')], ['sample', smp.columns]]).map(xpCell).join(',') : head) + '\r\n');
        for (const key of parts) {
          xpCheck();
          await dvn.appendPart(id, key, kind);
        }
      }
      xpCheck();
      XP.label = 'Finishing';
      for (const id of ids) await dvn.wClose(id);
    } catch (e) {
      for (const id of ids) await dvn.tAbort(id).catch(() => {});
      await dvn.recordEnd(out).catch(() => {});
      throw e;
    }
    const noPrint = await dvn.recordEnd(out, pvAbout(about, whole)).then(() => '', e => 'Saved, but the record is not complete: ' + pvErr(e));
    XP.last = { done, skipped, reused, out, noPrint };
  } catch (e) { XP.last = { done, skipped, reused, out, cancelled: XP.cancel, error: e.message }; } finally {
    try {
      if (changed && back) {
        await openNode(back);
        if (prevPos !== (S.h?.pos || 0)) await znSetPos(prevPos);
        setT(prevT);
      }
    } finally {
      $('#main').inert = false;
      $('#top').inert = false;
      XP.busy = false;
      XP.cancel = false;
      riUI();
      if (changed && back && RI.rois.length) riAutoMeasure(true);
      if (XP.last?.error) toast(XP.last.cancelled ? 'Stopped. Run again to resume.' : 'Export stopped. ' + XP.last.error, 9000);
      else if (XP.last) {
        const msg = 'Exported ' + done.length + ' · reused ' + reused.length;
        const gaps = XP.last.noPrint ? [XP.last.noPrint] : [];
        if (smp && smpAt) {
          const seen = files.map(f => ({ file: dvn.relative(src, f.p), pos: f.pos + 1 })),
            used = new Set(seen.map(f => smpAt.of(f.file, f.pos))),
            few = l => l.slice(0, 3).join(', ') + (l.length > 3 ? ' and ' + (l.length - 3) + ' more' : '');
          const none = seen.filter(f => !smpAt.of(f.file, f.pos)).map(f => f.file + (f.pos > 1 ? ' position ' + f.pos : '')),
            left = smp.rows.filter(r => !used.has(r)).map(r => r.file + (r.pos ? ' position ' + r.pos : ''));
          if (none.length) gaps.push('not in the sample table: ' + few(none));
          if (left.length) gaps.push('in the sample table, but without an image that has saved regions: ' + few(left));
        }
        XP.last.gaps = gaps;
        if (skipped.length || gaps.length) stickyError([msg, ...(skipped.length ? ['skipped ' + skipped.length + ' — ' + skipped.slice(0, 3).join(', ')] : []), ...gaps].join(' · '));
        else toastOk(msg);
      }
    }
  }
}
