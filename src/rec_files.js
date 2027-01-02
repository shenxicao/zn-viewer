/* ================= electrode recordings: file readers ================= */
// Every reader returns the same thing, so the rest of the program does not care which program made the file:
//   { format, blocks: [{ name, channels: [{ name, unit }], traces: [{ ch, sweep, rate, t0, n, read }] }], tags: [{ t, text }], notes: [] }
// A trace is one channel in one sweep (one trial). read() gives its values as Float32Array, in the unit of the channel.
// rate: samples per second. t0: time of the first sample in seconds, counted from the start of the sweep.
// Pure functions of the file's bytes, shared by the app and the tests. Layouts were checked against Neo and pyABF (see tests/rec_files_check.py).
const REC_TYPES = {
  abf: 'Axon pCLAMP', atf: 'Axon text file', wcp: 'WinWCP', edr: 'WinEDR', smr: 'CED Spike2', dat: 'HEKA PatchMaster', ibw: 'Igor wave',
  pxp: 'Igor experiment', axgd: 'AxoGraph', axgx: 'AxoGraph', rhd: 'Intan', nwb: 'NWB', wav: 'WAV', csv: 'Text table', tsv: 'Text table', txt: 'Text table', asc: 'Text table',
};
const REC_MAX = 400e6; // samples in one trace
const recExt = name => (/\.([a-z0-9]+)$/i.exec(name) || [])[1]?.toLowerCase() || '';
const recText = (u8, a, n) => { let s = ''; for (let i = a; i < a + n && i < u8.length; i++) { if (!u8[i]) break; s += String.fromCharCode(u8[i]); } return s.trim(); }; // Latin-1, ends at a zero byte
const recUnit = u => String(u || '').replace(/^\u00b5|^\u03bc/, 'µ').replace(/^u(?=[AV]$)/, 'µ').trim();
const recSI = u => u === 'A' ? [1e12, 'pA'] : u === 'V' ? [1e3, 'mV'] : [1, recUnit(u)]; // some programs store plain amperes and volts; nobody reads currents that way
const recPart = async (file, a, n) => { const b = await file.slice(a, a + n).arrayBuffer(); if (b.byteLength < n) throw Error('The file ends too early. It may be incomplete.'); return b; };

// Samples of one channel out of values stored in turn for all channels: value = raw * gain + offset
const REC_KIND = { i16: [2, 'getInt16'], u16: [2, 'getUint16'], i32: [4, 'getInt32'], f32: [4, 'getFloat32'], f64: [8, 'getFloat64'], u8: [1, 'getUint8'], i8: [1, 'getInt8'], u32: [4, 'getUint32'] };
function recMixed(file, at, kind, nCh, ch, n, gain = 1, offset = 0, little = true) {
  const [size, get] = REC_KIND[kind];
  if (n > REC_MAX) throw Error('This recording is too long to open at once.');
  return async () => {
    const out = new Float32Array(n), step = size * nCh, per = Math.max(1, Math.floor(16e6 / step));
    for (let i = 0; i < n; i += per) {
      const m = Math.min(per, n - i), d = new DataView(await recPart(file, at + i * step, m * step));
      for (let k = 0, p = ch * size; k < m; k++, p += step) out[i + k] = d[get](p, little) * gain + offset;
    }
    return out;
  };
}

/* ---------- Axon Binary Format, versions 1 and 2 ---------- */
async function recABF(file) {
  const head = await recPart(file, 0, Math.min(file.size, 6144)), d = new DataView(head), u8 = new Uint8Array(head), sig = recText(u8, 0, 4), BLOCK = 512;
  const i16 = o => d.getInt16(o, true), i32 = o => d.getInt32(o, true), f32 = o => d.getFloat32(o, true);
  let mode, float, dataAt, total, nCh, rate, unitTime, sweepsAt, nSweeps, tagAt, nTags, tagSize = 64, chans = [];
  if (sig === 'ABF') {
    mode = i16(8); float = i16(100) === 1; nCh = i16(120); total = i32(10);
    dataAt = i32(40) * BLOCK + i16(14) * (float ? 4 : 2); rate = 1e6 / (f32(122) * nCh); unitTime = f32(130);
    sweepsAt = i32(92) * BLOCK; nSweeps = i32(96); tagAt = i32(44) * BLOCK; nTags = i32(48);
    let ids = Array.from({ length: 16 }, (_, k) => i16(410 + 2 * k)).filter(v => v >= 0).slice(0, nCh);
    if (new Set(ids).size < nCh) ids = Array.from({ length: nCh }, (_, k) => k); // some re-saved files repeat one number
    chans = ids.map(c => {
      const tele = i16(4512 + 2 * c) === 1 ? f32(4576 + 4 * c) || 1 : 1;
      return { name: recText(u8, 442 + 10 * c, 10), unit: recText(u8, 602 + 8 * c, 8), gain: f32(244) / i32(252) / f32(922 + 4 * c) / f32(1050 + 4 * c) / f32(730 + 4 * c) / tele, offset: f32(986 + 4 * c) - f32(1114 + 4 * c) };
    });
  } else if (sig === 'ABF2') {
    const section = k => ({ at: d.getUint32(76 + 16 * k, true) * BLOCK, size: d.getUint32(80 + 16 * k, true), n: i32(84 + 16 * k) });
    const pro = section(0), adc = section(1), str = section(9), dat = section(10), tag = section(11), syn = section(15);
    float = d.getUint16(30, true) === 1; nCh = adc.n; dataAt = dat.at; total = dat.n; sweepsAt = syn.at; nSweeps = syn.n; tagAt = tag.at; nTags = tag.n; tagSize = tag.size || 64;
    const p = new DataView(await recPart(file, pro.at, 128)); mode = p.getInt16(0, true); rate = 1e6 / p.getFloat32(2, true); unitTime = p.getFloat32(14, true);
    const s = new Uint8Array(await recPart(file, str.at, str.size)); // all names, each ending in a zero byte, after a double zero
    let from = -1; for (let k = s.length - 2; k >= 0; k--) if (!s[k] && !s[k + 1]) { from = k; break; }
    const names = []; for (let k = from + 1, a = k; k <= s.length; k++) if (k === s.length || !s[k]) { names.push(recText(s, a, k - a)); a = k + 1; }
    const a = new DataView(await recPart(file, adc.at, adc.size * adc.n)), range = p.getFloat32(110, true), res = p.getInt32(118, true);
    for (let k = 0; k < nCh; k++) {
      const o = k * adc.size, f = x => a.getFloat32(o + x, true), tele = a.getInt16(o + 2, true) ? f(6) || 1 : 1;
      chans.push({ name: names[a.getInt32(o + 74, true)], unit: names[a.getInt32(o + 78, true)], gain: range / res / f(40) / f(48) / f(28) / tele, offset: f(44) - f(52) });
    }
  } else throw Error('This is not a pCLAMP recording.');
  if (!(nCh > 0) || !(rate > 0) || !Number.isFinite(rate)) throw Error('The header of this file is damaged.');
  let sweeps = [{ start: 0, len: total }];
  if (nSweeps > 0 && mode !== 3) {
    const q = new DataView(await recPart(file, sweepsAt, 8 * nSweeps));
    sweeps = Array.from({ length: nSweeps }, (_, k) => ({ start: q.getInt32(8 * k, true), len: q.getInt32(8 * k + 4, true) }));
    if (mode === 1 && unitTime) for (const w of sweeps) w.len = Math.floor(w.len / unitTime);
  } else if (sig === 'ABF' && mode !== 3 && i32(16) > 1) { // files saved again by Clampfit: equal sweeps without a list
    const len = Math.floor(total / i32(16) / nCh) * nCh; sweeps = Array.from({ length: i32(16) }, (_, k) => ({ start: k * len, len }));
  }
  const size = float ? 4 : 2, traces = []; let pos = 0;
  sweeps.forEach((w, sweep) => {
    if (w.len < 0 || dataAt + (pos + w.len) * size > file.size) throw Error('The file is shorter than its header says. It may be incomplete.');
    const n = Math.floor(w.len / nCh);
    chans.forEach((c, ch) => traces.push({ ch, sweep, rate, t0: 0, n, read: recMixed(file, dataAt + pos * size, float ? 'f32' : 'i16', nCh, ch, n, float ? 1 : c.gain, float ? 0 : c.offset) }));
    pos += w.len;
  });
  const tags = [];
  if (nTags > 0 && nTags < 1e5) {
    const g = await recPart(file, tagAt, nTags * tagSize).catch(() => null);
    if (g) for (let k = 0, q = new DataView(g), b = new Uint8Array(g); k < nTags; k++) tags.push({ t: q.getInt32(k * tagSize, true) * (unitTime ? unitTime * 1e-6 : 1 / (rate * nCh)), text: recText(b, k * tagSize + 4, 56) });
  }
  return { format: sig === 'ABF' ? 'Axon pCLAMP (ABF 1)' : 'Axon pCLAMP (ABF 2)', blocks: [{ name: '', channels: chans.map((c, k) => ({ name: c.name || 'Channel ' + (k + 1), unit: recUnit(c.unit) })), traces }], tags, notes: [] };
}

/* ---------- tables of numbers: ATF, CSV, tab or space separated ---------- */
const REC_TIME = /^\s*["']?\s*(?:timestamp|time|t|zeit|temps|x|时间)(?![a-z0-9])[\s_]*[([\/]?\s*(s|sec|secs|seconds?|ms|msec|milliseconds?|us|µs|min|minutes?)?\s*[)\]]?\s*["']?\s*$/i;
const recSeconds = u => /^(ms|msec|milli)/i.test(u) ? 1e-3 : /^(us|µs)/i.test(u) ? 1e-6 : /^min/i.test(u) ? 60 : 1;
function recCells(line, sep) { // one line of a table; quoted cells may hold the separator
  if (sep === ' ') return line.trim().split(/\s+/);
  if (!line.includes('"')) return line.split(sep).map(c => c.trim());
  const out = []; let s = '', q = false;
  for (const c of line) if (c === '"') q = !q; else if (c === sep && !q) { out.push(s.trim()); s = ''; } else s += c;
  out.push(s.trim()); return out;
}
async function recTable(file) {
  if (file.size > 500e6) throw Error('This table is larger than 500 MB. Open the original recording instead.');
  const bytes = new Uint8Array(await file.slice(0, file.size).arrayBuffer()), wide = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le' : 'utf-8';
  const lines = new TextDecoder(wide).decode(bytes).replace(/^\uFEFF/, '').split(/\r\n|\n|\r/), notes = [];
  while (lines.length && !lines.at(-1).trim()) lines.pop();
  if (!lines.length) throw Error('This file is empty.');
  // the separator and the decimal mark are read off lines from the middle of the file
  const some = lines.slice(Math.floor(lines.length / 2), Math.floor(lines.length / 2) + 20).filter(l => l.trim()), every = c => some.every(l => l.includes(c));
  const sep = every('\t') ? '\t' : every(';') ? ';' : every(',') && !(some.every(l => /^\s*-?\d+,\d+\s*$/.test(l)) && !/,/.test(lines[0])) ? ',' : /\S\s+\S/.test(some[0].trim()) ? ' ' : '\t';
  const comma = sep !== ',' && some.some(l => /\d,\d/.test(l)) && !some.some(l => /\d\.\d/.test(l));
  const num = c => { c = c.trim(); if (!c) return NaN; return Number(comma ? c.replace(',', '.') : c); };
  const isRow = l => { const c = recCells(l, sep).filter(x => x !== ''); return c.length > 0 && c.every(x => Number.isFinite(num(x)) || /^(nan|na|inf|-inf)$/i.test(x)); };
  let first = 0, atf = null;
  if (/^ATF\s/.test(lines[0])) { const m = /^\s*(\d+)\s+(\d+)/.exec(lines[1] || ''); if (!m) throw Error('The header of this ATF file is damaged.'); atf = lines.slice(2, 2 + +m[1]); first = 3 + +m[1]; }
  else while (first < lines.length && !isRow(lines[first])) first++;
  if (first >= lines.length) throw Error('No columns of numbers were found in this file.');
  const width = Math.max(...lines.slice(first, first + 50).map(l => recCells(l, sep).length)), heads = [];
  for (let k = 0; k < (atf ? 0 : first); k++) { const c = recCells(lines[k], sep); if (c.length > width / 2 && c.some(x => x)) heads.push(c); }
  const names = atf ? recCells(lines[first - 1], '\t') : heads.at(-1) || [], above = heads.length > 1 ? heads.at(-2) : [];
  const n = lines.length - first, cols = Array.from({ length: width }, () => new Float64Array(n).fill(NaN));
  let bad = 0;
  for (let r = 0; r < n; r++) {
    const c = recCells(lines[first + r], sep);
    for (let k = 0; k < width && k < c.length; k++) { const v = num(c[k]); cols[k][r] = v; if (c[k] && !Number.isFinite(v) && !/^(nan|na)$/i.test(c[k])) bad++; }
  }
  if (bad) notes.push(bad + ' cells were not numbers and were left out.');
  // columns headed "time" start a group; a table without one is read as equally spaced samples
  const times = names.map((x, k) => REC_TIME.test(x) ? k : -1).filter(k => k >= 0);
  if (!times.length && width > 1) { const a = cols[0]; let up = n > 2; for (let r = 1; r < Math.min(n, 1000) && up; r++) up = a[r] > a[r - 1]; if (up && Number.isFinite(a[0])) { times.push(0); notes.push('The first column rises steadily, so it is read as time in seconds.'); } }
  const signals = (atf || []).map(l => l.trim()).find(l => /^"?Signals=/.test(l)), sigNames = signals ? recCells(signals, '\t').slice(1) : [];
  const channels = [], traces = [], per = new Map(); let uneven = 0;
  for (let k = 0; k < width; k++) {
    if (times.includes(k)) continue;
    const tk = times.filter(x => x < k).at(-1), y = cols[k]; let end = n; while (end && !Number.isFinite(y[end - 1])) end--;
    if (!end) continue;
    let rate = NaN, t0 = 0;
    if (tk != null) {
      const u = recSeconds((REC_TIME.exec(names[tk] || '') || [])[1] || 's'), T = cols[tk]; while (end > 1 && !Number.isFinite(T[end - 1])) end--;
      rate = (end - 1) / ((T[end - 1] - T[0]) * u); t0 = T[0] * u;
      for (let r = 1; r < end; r++) if (Math.abs((T[r] - T[0]) * u * rate - r) > 0.6) { uneven++; break; }
    }
    const raw = names[k] || '', m = /^(.*?)\s*[([]([^()[\]]*)[)\]]\s*$/.exec(raw), name = (m ? m[1] : raw).trim(), unit = recUnit(m ? m[2] : ''), trial = /^(?:trace|sweep|trial)?\s*#?\s*(\d+)$/i.exec(name);
    let label = name || 'Column ' + (k + 1), sweep = 0;
    if (atf && sigNames.length) label = sigNames[k - 1] || label;
    else if (trial) label = 'Signal';
    else if (times.length > 1) label = name || 'Signal'; // repeated groups: time, current, voltage, time, current, voltage
    const key = label + '|' + unit; let ch = channels.findIndex(c => c.key === key);
    if (ch < 0) { ch = channels.length; channels.push({ key, name: label, unit }); }
    sweep = per.get(ch) || 0; per.set(ch, sweep + 1);
    const values = Float32Array.from(y.subarray(0, end)); traces.push({ ch, sweep, rate, t0, n: end, title: above[tk ?? k] || '', read: async () => values });
  }
  if (!traces.length) throw Error('No columns of numbers were found in this file.');
  if (uneven) notes.push('The times in ' + uneven + ' columns are not evenly spaced. The mean spacing is used, so times are approximate.');
  if (traces.some(q => !(q.rate > 0))) notes.push('The file does not say how fast it was sampled. Type the samples per second on the right.');
  return { format: atf ? 'Axon text file' : 'Text table', blocks: [{ name: '', channels: channels.map(({ name, unit }) => ({ name, unit })), traces }], tags: [], notes };
}

/* ---------- WinWCP and WinEDR (Strathclyde) ---------- */
function recKeys(text) { const o = {}; for (const l of text.split(/\r\n|\n/)) { const i = l.indexOf('='); if (i > 0) o[l.slice(0, i).trim().toUpperCase()] = l.slice(i + 1).trim(); } return o; }
const recNum = v => parseFloat(String(v ?? '').replace(',', '.'));
async function recWCP(file) {
  const h0 = await recPart(file, 0, 1024); let H = recKeys(recText(new Uint8Array(h0), 0, 1024)); const nbh = recNum(H.NBH), big = nbh >= 512 ? nbh : nbh > 2 ? nbh * 512 : 1024; // NBH is in bytes in some versions and in 512-byte sectors in others
  if (big > 1024 && big < file.size) H = recKeys(recText(new Uint8Array(await recPart(file, 0, big)), 0, big));
  const nc = +H.NC, nr = +H.NR, nba = +H.NBA, nbd = +H.NBD, max = +H.ADCMAX; if (!(nc > 0 && nr > 0 && nbd > 0)) throw Error('This is not a WinWCP recording, or it holds no records.');
  const step = (nba + nbd) * 512, traces = [], n = Math.floor(nbd * 256 / nc), channels = Array.from({ length: nc }, (_, c) => ({ name: H['YN' + c] || 'Channel ' + (c + 1), unit: recUnit(H['YU' + c]) })), order = Array.from({ length: nc }, (_, c) => Number.isInteger(+H['YO' + c]) && H['YO' + c] !== '' ? +H['YO' + c] : c);
  const place = new Set(order).size === nc && order.every(o => o >= 0 && o < nc) ? order : order.map((_, c) => c);
  for (let r = 0; r < nr; r++) {
    const at = big + r * step; if (at + step > file.size) throw Error('The file is shorter than its header says. It may be incomplete.');
    const a = new DataView(await recPart(file, at, 56)), dt = a.getFloat32(20, true);
    for (let c = 0; c < nc; c++) traces.push({ ch: c, sweep: r, rate: 1 / dt, t0: 0, n, read: recMixed(file, at + nba * 512, 'i16', nc, place[c], n, a.getFloat32(24 + 4 * c, true) / max / recNum(H['YG' + c])) });
  }
  return { format: 'WinWCP', blocks: [{ name: '', channels, traces }], tags: [], notes: [] };
}
async function recEDR(file) {
  const H = recKeys(recText(new Uint8Array(await recPart(file, 0, Math.min(2048, file.size))), 0, 2048)), nc = +H.NC, at = +H.NBH; if (!(nc > 0) || !(at > 0) || !H.DT) throw Error('This is not a WinEDR recording.');
  const n = Math.floor(Math.min(+H.NP, (file.size - at) / 2) / nc), dt = recNum(H.DT) * (H.TU === 'ms' ? 1e-3 : 1), channels = [], traces = [];
  for (let c = 0; c < nc; c++) {
    const gain = recNum(H.AD) / (recNum(H['YCF' + c]) * recNum(H['YAG' + c]) * (+H.ADCMAX + 1)), zero = recNum(H['YZ' + c]) || 0, o = Number.isInteger(+H['YO' + c]) && +H['YO' + c] < nc ? +H['YO' + c] : c;
    channels.push({ name: H['YN' + c] || 'Channel ' + (c + 1), unit: recUnit(H['YU' + c]) }); traces.push({ ch: c, sweep: 0, rate: 1 / dt, t0: 0, n, read: recMixed(file, at, 'i16', nc, o, n, gain, -zero * gain) });
  }
  return { format: 'WinEDR', blocks: [{ name: '', channels, traces }], tags: [], notes: [] };
}

/* ---------- CED Spike2, 32-bit files (.smr) ---------- */
async function recSMR(file) {
  const h = new DataView(await recPart(file, 0, 512)), ver = h.getInt16(0, true), hb = new Uint8Array(h.buffer), pas = (b, o, n) => recText(b, o + 1, Math.min(b[o], n - 1));
  if (!/CED/.test(recText(hb, 2, 10)) || ver < 1 || ver > 9) throw Error('This is not a Spike2 .smr recording.');
  const us = h.getInt16(20, true), perAdc = h.getInt16(22, true), nCh = h.getInt16(30, true), base = ver < 6 ? 1e-6 : h.getFloat64(44, true) || 1e-6, unit = us * base, block = ver === 9 ? 512 : 1;
  const heads = new DataView(await recPart(file, 512, 140 * nCh)), hu = new Uint8Array(heads.buffer), channels = [], traces = [], tags = [], notes = []; let gaps = 0;
  for (let c = 0; c < nCh; c++) {
    const o = 140 * c, kind = hu[o + 122], blocks = heads.getUint16(o + 14, true); let at = heads.getUint32(o + 6, true) * block; if (!blocks || !kind) continue;
    const name = pas(hu, o + 108, 10) || 'Channel ' + (c + 1), parts = [], extra = heads.getInt16(o + 16, true);
    for (let b = 0; b < blocks && at > 0 && at + 20 <= file.size; b++) { const q = new DataView(await recPart(file, at, 20)); parts.push({ at: at + 20, n: q.getUint16(18, true), a: q.getInt32(8, true), b: q.getInt32(12, true) }); const next = q.getInt32(4, true); if (next <= 0) break; at = next * block; }
    if (kind === 1 || kind === 9) {
      const dt = ver < 6 ? heads.getInt16(o + 138, true) * us * perAdc * 1e-6 : heads.getInt32(o + 102, true) * unit, tick = Math.max(1, Math.round(dt / unit)), gain = kind === 1 ? heads.getFloat32(o + 124, true) / 6553.6 : 1, off = kind === 1 ? heads.getFloat32(o + 128, true) : 0, size = kind === 1 ? 2 : 4;
      const runs = []; for (const p of parts) { if (runs.length && p.a - runs.at(-1).at(-1).b <= tick) runs.at(-1).push(p); else runs.push([p]); } if (runs.length > 1) gaps = Math.max(gaps, runs.length - 1);
      const ch = channels.length; channels.push({ name, unit: recUnit(pas(hu, o + 132, 6)) });
      runs.forEach((run, sweep) => { const n = run.reduce((s, p) => s + p.n, 0); traces.push({ ch, sweep, rate: 1 / dt, t0: runs.length > 1 ? 0 : run[0].a * unit, start: run[0].a * unit, n, read: async () => {
        const out = new Float32Array(n); let i = 0;
        for (const p of run) { const d = new DataView(await recPart(file, p.at, p.n * size)); for (let k = 0; k < p.n; k++) out[i++] = kind === 1 ? d.getInt16(2 * k, true) * gain + off : d.getFloat32(4 * k, true); }
        return out; } }); });
    } else if (kind >= 2 && kind <= 8) { // events, markers and typed comments
      const size = kind < 5 ? 4 : 8 + (kind === 5 ? 0 : extra), text = kind === 8; if (tags.length > 5000) continue;
      for (const p of parts) { const b = await recPart(file, p.at, p.n * size), d = new DataView(b); for (let k = 0; k < p.n && tags.length <= 5000; k++) tags.push({ t: d.getInt32(k * size, true) * unit, text: text ? recText(new Uint8Array(b), k * size + 8, extra) || name : name }); }
    }
  }
  if (!traces.length) throw Error('This Spike2 file holds no recorded signal.'); if (gaps) notes.push('Recording was paused ' + gaps + ' times. Each stretch is shown as a sweep of its own.');
  tags.sort((a, b) => a.t - b.t); return { format: 'CED Spike2', blocks: [{ name: '', channels, traces }], tags: gaps ? [] : tags, notes };
}

/* ---------- HEKA PatchMaster (.dat bundle) ---------- */
async function recHEKA(file) {
  const h = await recPart(file, 0, 256), hb = new Uint8Array(h), sig = recText(hb, 0, 8); if (!/^DAT[12]$/.test(sig)) throw Error(sig === 'DATA' ? 'This HEKA recording is split over several files. Save it as one bundle in PatchMaster.' : 'This is not a PatchMaster recording.');
  if (sig === 'DAT1') throw Error('This HEKA recording is split over several files. Save it as one bundle in PatchMaster.');
  const le = hb[52] !== 0, d = new DataView(h); let pul = null;
  for (let k = 0; k < 12; k++) if (recText(hb, 64 + 16 * k + 8, 8) === '.pul') pul = { at: d.getInt32(64 + 16 * k, le), n: d.getInt32(68 + 16 * k, le) };
  if (!pul || !pul.n) throw Error('The list of recordings is missing in this file.');
  const b = await recPart(file, pul.at, pul.n), p = new DataView(b), u = new Uint8Array(b), tle = recText(u, 0, 4) === 'eerT', levels = p.getInt32(4, tle), sizes = Array.from({ length: levels }, (_, k) => p.getInt32(8 + 4 * k, tle)); if (levels !== 5) throw Error('This version of PatchMaster is not known here.');
  let pos = 8 + 4 * levels; const node = level => { const at = pos; pos += sizes[level]; const n = p.getInt32(pos, tle), kids = []; pos += 4; for (let k = 0; k < n; k++) kids.push(node(level + 1)); return { at, kids }; }, tree = node(0), blocks = [];
  const label = x => recText(u, x.at + 4, 32), KINDS = ['i16', 'i32', 'f32', 'f64'];
  tree.kids.forEach((group, g) => group.kids.forEach((series, s) => {
    const channels = [], traces = [];
    series.kids.forEach((sweep, w) => sweep.kids.forEach((t, k) => {
      const o = t.at, unit = recText(u, o + 96, 8), name = label(t) || 'Trace ' + (k + 1), kind = KINDS[u[o + 70]], n = p.getInt32(o + 44, tle), scale = p.getFloat64(o + 72, tle), x = recText(u, o + 120, 8), dt = p.getFloat64(o + 104, tle) * (x === 'ms' ? 1e-3 : 1), [si, shown] = recSI(unit); if (!kind || !(n > 0) || !(dt > 0)) return;
      const long = sizes[4] >= 300, chunk = long ? p.getInt32(o + 292, tle) : 0, skip = long ? p.getInt32(o + 296, tle) : 0, at = p.getInt32(o + 40, tle) >>> 0, little = (p.getInt16(o + 64, tle) & 1) === 1;
      while (channels.length <= k) channels.push(null); if (!channels[k]) channels[k] = { name, unit: shown };
      const size = REC_KIND[kind][0], get = REC_KIND[kind][1]; // long recordings store the channels in turns: chunk bytes of this one, the next begins skip bytes after
      const read = !(chunk > 0 && skip > chunk) ? recMixed(file, at, kind, 1, 0, n, scale * si, 0, little) : async () => {
        const out = new Float32Array(n), each = chunk / size, many = Math.max(1, Math.floor(16e6 / skip));
        for (let i = 0, c = 0; i < n; c += many) { const len = Math.min(many * skip, file.size - at - c * skip), v = new DataView(await recPart(file, at + c * skip, len)); for (let q = 0; q < many && i < n; q++) for (let e = 0; e < each && i < n; e++) out[i++] = v[get](q * skip + e * size, little) * scale * si; }
        return out; };
      traces.push({ ch: k, sweep: w, rate: 1 / dt, t0: 0, n, read });
    }));
    if (traces.length) blocks.push({ name: (label(group) || 'Group ' + (g + 1)) + ' / ' + (s + 1) + ' ' + label(series), channels: channels.map((c, k) => c || { name: 'Trace ' + (k + 1), unit: '' }), traces });
  }));
  if (!blocks.length) throw Error('This file holds no recorded signal.'); return { format: 'HEKA PatchMaster', blocks, tags: [], notes: [] };
}

/* ---------- Igor Pro waves (.ibw) and packed experiments (.pxp) ---------- */
const REC_IGOR = { 2: 'f32', 4: 'f64', 8: 'i8', 16: 'i16', 32: 'i32' };
function recWave(file, d, at) { // one wave that begins at byte `at` of the file; d: its first 384 bytes
  let le = true, v = d.getInt16(0, true); if (![2, 3, 5].includes(v)) { le = false; v = d.getInt16(0, false); } if (![2, 3, 5].includes(v)) return null;
  const u = new Uint8Array(d.buffer, d.byteOffset, d.byteLength), h = { 2: 16, 3: 20, 5: 64 }[v], five = v === 5, type = d.getInt16(h + (five ? 16 : 0), le), kind = REC_IGOR[type & 0x3E]; if (!kind || type & 1) return null; // no text or complex waves
  const dims = five ? [0, 1, 2, 3].map(k => d.getInt32(h + 68 + 4 * k, le)) : [d.getInt32(h + 42, le), 0, 0, 0], xUnit = five ? recText(u, h + 152, 4) : recText(u, h + 38, 4), n = dims[0], cols = (dims[1] || 1) * (dims[2] || 1) * (dims[3] || 1);
  return { name: recText(u, h + (five ? 28 : 6), five ? 32 : 20), unit: recText(u, h + (five ? 148 : 34), 4), xUnit, dt: d.getFloat64(h + (five ? 84 : 48), le), x0: d.getFloat64(h + (five ? 116 : 56), le), n, cols, kind, unsigned: !!(type & 64), le, at: at + h + (five ? 320 : 110) };
}
async function recIgor(file) {
  const waves = [], notes = [];
  if (recExt(file.name) === 'ibw') { const w = recWave(file, new DataView(await recPart(file, 0, Math.min(384, file.size))), 0); if (w) waves.push({ ...w, dir: '' }); }
  else { // a packed experiment is a row of records: type, version, length
    let at = 0; const dirs = []; for (; at + 8 <= file.size;) { const q = new DataView(await recPart(file, at, 8)), le = (q.getUint16(0, true) & 0x7FFF) < 64, type = q.getUint16(0, le) & 0x7FFF, len = q.getInt32(4, le); at += 8; if (len < 0 || at + len > file.size) break;
      if (type === 3 && len >= 126) { const w = recWave(file, new DataView(await recPart(file, at, Math.min(384, len))), at); if (w) waves.push({ ...w, dir: dirs.join('/') }); } else if (type === 9) dirs.push(recText(new Uint8Array(await recPart(file, at, Math.min(32, len))), 0, 32)); else if (type === 10) dirs.pop(); at += len; }
  }
  const groups = new Map(); let ms = false, none = false;
  for (const w of waves) {
    if (w.n < 2 || !(w.dt > 0)) continue; const f = w.xUnit === 'ms' ? 1e-3 : w.xUnit === 'us' ? 1e-6 : 1; if (!w.xUnit) none = true; if (w.dir && !groups.has(w.dir)) groups.set(w.dir, null);
    const g = groups.get(w.dir) || { name: w.dir, channels: [], traces: [], keys: new Map() }; groups.set(w.dir, g); const m = /^(.*?\D)(\d+)$/.exec(w.name), key = (m ? m[1] : w.name) + '|' + w.unit; // RecordA0, RecordA1: sweeps of one channel
    if (!g.keys.has(key)) { g.keys.set(key, { ch: g.channels.length, n: 0 }); g.channels.push({ name: (m ? m[1] : w.name).replace(/_$/, '') || 'Wave', unit: recSI(w.unit)[1] }); }
    const k = g.keys.get(key), kind = w.unsigned && w.kind[0] === 'i' ? 'u' + w.kind.slice(1) : w.kind, size = REC_KIND[kind][0];
    for (let c = 0; c < Math.min(w.cols, 2000); c++) g.traces.push({ ch: k.ch, sweep: k.n++, title: w.name + (w.cols > 1 ? ' [' + c + ']' : ''), rate: 1 / (w.dt * f), t0: w.x0 * f, n: w.n, read: recMixed(file, w.at + c * w.n * size, kind, 1, 0, w.n, recSI(w.unit)[0], 0, w.le) });
  }
  const blocks = [...groups.values()].filter(g => g?.traces.length).map(({ name, channels, traces }) => ({ name, channels, traces })); if (!blocks.length) throw Error('No waves of numbers were found in this file.');
  if (none) notes.push('Igor did not store the unit of time for some waves; they are read as seconds. If times look 1000 times too long, they are milliseconds: type the samples per second on the right.'); return { format: 'Igor Pro', blocks, tags: [], notes };
}

/* ---------- AxoGraph (.axgd, .axgx) ---------- */
async function recAxoGraph(file) {
  const id = recText(new Uint8Array(await recPart(file, 0, 4)), 0, 4); if (id !== 'axgx') throw Error(id === 'AxGr' ? 'This is a file of an old AxoGraph version. Save it again with AxoGraph X.' : 'This is not an AxoGraph recording.');
  const h = new DataView(await recPart(file, 4, 8)), cols = h.getInt32(4, false), SIZE = { 4: 'i16', 5: 'i32', 6: 'f32', 7: 'f64', 10: 'i16' }; let at = 12, dt = NaN, x0 = 0; const channels = [], traces = [], keys = new Map(), notes = [];
  for (let k = 0; k < cols; k++) {
    const q = new DataView(await recPart(file, at, 12)), n = q.getInt32(0, false), type = q.getInt32(4, false), len = q.getInt32(8, false), title = new TextDecoder('utf-16be').decode(await recPart(file, at + 12, len)).replace(/\0/g, ''); at += 12 + len;
    if (type === 9) { const v = new DataView(await recPart(file, at, 16)); if (k) throw Error('This AxoGraph file is not laid out as a recording.'); x0 = v.getFloat64(0, false); dt = v.getFloat64(8, false); at += 16; continue; }
    const kind = SIZE[type]; if (!kind) throw Error('This AxoGraph file is not laid out as a recording.'); let gain = 1, off = 0; if (type === 10) { const v = new DataView(await recPart(file, at, 16)); gain = v.getFloat64(0, false); off = v.getFloat64(8, false); at += 16; } const size = REC_KIND[kind][0];
    if (!k) { const v = new DataView(await recPart(file, at, 2 * size)), g = REC_KIND[kind][1]; x0 = v[g](0, false) * gain + off; const e = new DataView(await recPart(file, at + (n - 1) * size, size)); dt = (e[g](0, false) * gain + off - x0) / (n - 1); at += n * size; continue; }
    const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(title), name = (m ? m[1] : title).trim() || 'Signal', unit = m ? m[2] : '', key = name + '|' + unit, [si, shown] = recSI(unit); if (!keys.has(key)) { keys.set(key, { ch: channels.length, n: 0 }); channels.push({ name, unit: shown }); }
    const c = keys.get(key); traces.push({ ch: c.ch, sweep: c.n++, rate: 1 / dt, t0: x0, n, read: recMixed(file, at, kind, 1, 0, n, gain * si, off * si, false) }); at += n * size;
  }
  return { format: 'AxoGraph', blocks: [{ name: '', channels, traces }], tags: [], notes };
}

/* ---------- Intan (.rhd, traditional format) ---------- */
async function recRHD(file) {
  const size = Math.min(file.size, 2e6), d = new DataView(await recPart(file, 0, size)); if (d.getUint32(0, true) !== 0xC6912702) throw Error('This is not an Intan recording.'); let p = 4;
  const i16 = () => (p += 2, d.getInt16(p - 2, true)), f32 = () => (p += 4, d.getFloat32(p - 4, true)), str = () => { const n = d.getUint32(p, true); p += 4; if (n === 0xFFFFFFFF) return ''; let s = ''; for (let k = 0; k < n; k += 2) s += String.fromCharCode(d.getUint16(p + k, true)); p += n; return s; };
  const major = i16(), minor = i16(), since = (a, b) => major > a || major === a && minor >= b, rate = f32(); p += 26 + 2 + 8; str(); str(); str(); const temps = since(1, 1) ? i16() : 0, board = since(1, 3) ? i16() : 0; if (major > 1) str();
  const per = major > 1 ? 128 : 60, kinds = [[], [], [], [], [], []]; for (let g = i16(); g > 0; g--) { str(); str(); const on = i16(), n = i16(); i16(); if (on && n > 0) for (let k = 0; k < n; k++) { const own = str(), name = str(); p += 4; const type = i16(), enabled = i16(); p += 4 + 8 + 8; if (enabled) kinds[type]?.push(name || own); } }
  if (p === size) throw Error('Intan saved this recording in several files. Only the format with one .rhd file can be opened.');
  const [amp, aux, supply, adc, din, dout] = kinds, block = 4 * per + 2 * per * amp.length + per / 2 * aux.length + 2 * supply.length + 2 * temps + 2 * per * adc.length + (din.length ? 2 * per : 0) + (dout.length ? 2 * per : 0), nb = Math.floor((file.size - p) / block), start = p; if (!nb) throw Error('This Intan file holds no data. Intan may have saved the signals in separate files beside it.');
  const [ag, ao] = board === 1 ? [0.00015259, -32768 * 0.00015259] : board === 13 ? [0.0003125, -32768 * 0.0003125] : [0.000050354, 0], adcAt = 4 * per + 2 * per * amp.length + per / 2 * aux.length + 2 * supply.length + 2 * temps, channels = [], traces = [];
  const add = (name, unit, at, gain, off) => { const ch = channels.length, n = nb * per; channels.push({ name, unit }); traces.push({ ch, sweep: 0, rate, t0: 0, n, read: async () => { const out = new Float32Array(n), many = Math.max(1, Math.floor(16e6 / block)); for (let b = 0; b < nb; b += many) { const m = Math.min(many, nb - b), v = new DataView(await recPart(file, start + b * block, m * block)); for (let q = 0; q < m; q++) for (let k = 0; k < per; k++) out[(b + q) * per + k] = v.getUint16(q * block + at + 2 * k, true) * gain + off; } return out; } }); };
  amp.forEach((x, k) => add(x, 'µV', 4 * per + 2 * per * k, 0.195, -32768 * 0.195)); adc.forEach((x, k) => add(x, 'V', adcAt + 2 * per * k, ag, ao)); if (!channels.length) throw Error('This Intan file holds no electrode signal.');
  return { format: 'Intan RHD', blocks: [{ name: '', channels, traces }], tags: [], notes: [] };
}

/* ---------- WAV ---------- */
async function recWAV(file) {
  const h = new DataView(await recPart(file, 0, 12)), T = (d, o) => recText(new Uint8Array(d.buffer), o, 4); if (T(h, 0) !== 'RIFF' || T(h, 8) !== 'WAVE') throw Error('This is not a WAV file.'); let at = 12, f = null, data = null;
  while (at + 8 <= file.size && !data) { const c = new DataView(await recPart(file, at, 8)), id = T(c, 0), n = c.getUint32(4, true); if (id === 'fmt') f = new DataView(await recPart(file, at + 8, n)); if (id === 'data') data = { at: at + 8, n: Math.min(n, file.size - at - 8) }; at += 8 + n + (n & 1); }
  if (!f || !data) throw Error('This WAV file holds no sound.'); let code = f.getUint16(0, true); const nc = f.getUint16(2, true), rate = f.getUint32(4, true), bits = f.getUint16(14, true); if (code === 0xFFFE) code = f.getUint16(24, true);
  const kind = code === 3 ? { 32: 'f32', 64: 'f64' }[bits] : code === 1 ? { 8: 'u8', 16: 'i16', 32: 'i32' }[bits] : null; if (!kind && !(code === 1 && bits === 24)) throw Error('This kind of WAV file cannot be read. Save it as 16-bit PCM.'); const n = Math.floor(data.n / (nc * bits / 8)), full = code === 3 ? 1 : 2 ** (bits - 1);
  const read = c => kind ? recMixed(file, data.at, kind, nc, c, n, 1 / full, kind === 'u8' ? -1 : 0) : async () => { const out = new Float32Array(n), st = 3 * nc, per = Math.floor(16e6 / st); for (let i = 0; i < n; i += per) { const m = Math.min(per, n - i), u = new Uint8Array(await recPart(file, data.at + i * st, m * st)); for (let k = 0, q = 3 * c; k < m; k++, q += st) out[i + k] = ((u[q] << 8 | u[q + 1] << 16 | u[q + 2] << 24) >> 8) / full; } return out; };
  return { format: 'WAV', blocks: [{ name: '', channels: Array.from({ length: nc }, (_, c) => ({ name: nc > 1 ? 'Channel ' + (c + 1) : 'Signal', unit: '' })), traces: Array.from({ length: nc }, (_, c) => ({ ch: c, sweep: 0, rate, t0: 0, n, read: read(c) })) }], tags: [], notes: ['WAV files hold no unit. 1 is the largest value the file can hold.'] };
}

/* ---------- Neurodata Without Borders (.nwb), read with jsfive ---------- */
async function recNWB(file) {
  if (file.size > 1e9) throw Error('NWB files up to 1 GB can be opened.'); const lib = typeof hdf5 !== 'undefined' ? hdf5 : globalThis.hdf5; if (!lib) throw Error('The NWB reader is missing.');
  let root; try { root = new lib.File(await file.slice(0, file.size).arrayBuffer(), file.name); } catch (e) { throw Error('This is not an NWB file that can be read (' + e.message + ').'); }
  const blocks = [], one = v => Array.isArray(v) || ArrayBuffer.isView(v) ? v[0] : v, notes = [], wrong = new Map(); let skipped = 0;
  // Some published files hold mV or pA but say volts or amperes, without a factor. A cell cannot reach 1 V or 1 mA, so this can be recognised.
  const mislabelled = (type, base, conv, data) => { if (conv !== 1 || !/Clamp/.test(type)) return false; const id = type + base, max = /^v/i.test(base) ? 1 : 1e-3; if (!wrong.get(id)) { const v = data.value; let top = 0; for (let i = 0; i < v.length; i++) { const q = Math.abs(Number(v[i])); if (q > top) top = q; } if (top > 0) wrong.set(id, top > max ? 'yes' : 'no'); } return wrong.get(id) === 'yes'; };
  for (const [path, title] of [['acquisition', 'Recorded'], ['stimulus/presentation', 'Stimulus']]) {
    let g; try { g = root.get(path); } catch (e) { continue; } if (!g?.keys) continue; const channels = [], traces = [], keys = new Map();
    for (const name of g.keys) try {
      const s = g.get(name); if (!s?.keys?.includes('data')) { skipped++; continue; } const data = s.get('data'), a = data.attrs || {}, shape = data.shape, type = String(one(s.attrs?.neurodata_type) || 'TimeSeries'), nc = shape[1] || 1, n = shape[0]; if (shape.length > 2 || !(n > 1) || nc > 512) { skipped++; continue; }
      let rate = NaN, t0 = 0; if (s.keys.includes('starting_time')) { const q = s.get('starting_time'); rate = +one(q.attrs.rate); } else if (s.keys.includes('timestamps')) { const t = s.get('timestamps').value; rate = (t.length - 1) / (t[t.length - 1] - t[0]); }
      const conv = Number(one(a.conversion) ?? 1), off = Number(one(a.offset) ?? 0) || 0, base = String(one(a.unit) || ''), odd = /^(volts?|amperes?|V|A)$/i.test(base) && mislabelled(type, base, conv, data), [k, unit] = odd ? [1, /^v/i.test(base) ? 'mV' : 'pA'] : /^(amperes?|A)$/i.test(base) ? [1e12, 'pA'] : /^(volts?|V)$/i.test(base) ? /Electrical/.test(type) ? [1e6, 'µV'] : [1e3, 'mV'] : [1, base];
      let all = null; const values = () => all || (all = data.value); // the channels of one entry are stored together
      for (let c = 0; c < nc; c++) { const label = nc > 1 ? name + ' ' + (c + 1) : type === 'ElectricalSeries' ? name : type.replace(/Series$/, '').replace(/([a-z])([A-Z])/g, '$1 $2'), key = label + '|' + unit; if (!keys.has(key)) { keys.set(key, { ch: channels.length, n: 0 }); channels.push({ name: label, unit }); } const q = keys.get(key);
        traces.push({ ch: q.ch, sweep: q.n++, title: name, rate, t0, n, read: async () => { const v = values(), out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = (Number(v[i * nc + c]) * conv + off) * k; return out; } }); }
    } catch (e) { skipped++; }
    if (traces.length) blocks.push({ name: title, channels, traces });
  }
  if ([...wrong.values()].includes('yes')) notes.push('This file says volts or amperes, but its values are far too large for that, so they are read as mV and pA. Check one value you know.');
  if (!blocks.length) throw Error('This NWB file holds no recorded signal that can be shown.'); if (skipped) notes.push(skipped + ' entries of the file are not signals over time and are not shown.'); return { format: 'NWB', blocks, tags: [], notes };
}

const REC_READ = { abf: recABF, atf: recTable, csv: recTable, tsv: recTable, txt: recTable, asc: recTable, wcp: recWCP, edr: recEDR, smr: recSMR, dat: recHEKA, ibw: recIgor, pxp: recIgor, axgd: recAxoGraph, axgx: recAxoGraph, rhd: recRHD, wav: recWAV, nwb: recNWB };
const REC_OTHER = { // known, but closed or not supported: say what to do instead
  smrx: 'Spike2 .smrx files are in a closed format. In Spike2, choose File, Export As and save a 32-bit .smr file.', adicht: 'LabChart .adicht files are in a closed format. In LabChart, choose File, Export and save an Axon (.abf) or text file.',
  opj: 'Origin files cannot be read. Save the columns as CSV.', opju: 'Origin files cannot be read. Save the columns as CSV.', rhs: 'Intan .rhs files are not supported yet.', mat: 'MATLAB files have no fixed layout for recordings. Open the original recording, or save the values as CSV.',
};
async function recOpenFile(file) {
  const x = recExt(file.name); if (REC_OTHER[x]) throw Error(REC_OTHER[x]); const f = REC_READ[x]; if (!f) throw Error('This is not a recording ZN Viewer can open.');
  const r = await f(file); for (const b of r.blocks) for (const t of b.traces) if (!(t.n > 0)) throw Error('This recording is empty.'); return r;
}
if (typeof module !== 'undefined') module.exports = { recOpenFile, recTable, REC_TYPES, REC_READ };
