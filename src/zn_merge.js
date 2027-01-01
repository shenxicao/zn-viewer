/* ================= merge channel files (2.8.7) ================= */
// Joins TIFF files that hold one channel each into one multi-channel OME-TIFF. The stored values are copied, never scaled.
// Before that it checks that the files belong together, and after saving it compares every pixel with the source files.
const CM_GENERIC = /^(image|channel|series|untitled|default|gr[ae]y|ch?)?[\s:#_-]*[\d\s:#_-]*$/i, CM_MERGED = /^(merged?|composite|overlay|rgb|all channels)$/i;
const CM_TYPE = { 1: ['uint8', 1], 2: ['uint16', 1], 3: ['int16', 2], 4: ['float', 3] }; // OME name of the pixel type, TIFF sample format
const cmType = c => CM_TYPE[c.h.px === PIXEL[0] ? 1 : c.h.px === PIXEL[6] ? 2 : c.h.px === PIXEL[1] ? 3 : 4];
const cmBits = c => c.h.px.bytes * 8 + '-bit' + (c.h.px === PIXEL[2] ? ' floating-point' : c.h.px === PIXEL[1] ? ' signed' : '');
const cmTop = c => c.h.px === PIXEL[0] ? 255 : c.h.px === PIXEL[6] ? 65535 : c.h.px === PIXEL[1] ? 32767 : Infinity;

/* ---- what the file says about itself ---- */
function cmMeta(desc) { // from the OME description; what is not there stays empty
  const m = { name: '', image: '', index: null, x: NaN, y: NaN, z: NaN, field: '', scan: '', date: NaN, exposure: NaN, em: 0, ex: 0 };
  if (!/<OME[\s>:]/.test(desc)) return m;
  const doc = new DOMParser().parseFromString(desc, 'application/xml'), all = n => [...doc.getElementsByTagNameNS('*', n)];
  const get = (el, k) => el?.getAttribute(k) ?? '', num = (el, k) => get(el, k) === '' ? NaN : +get(el, k);
  const channel = all('Channel')[0], plane = all('Plane')[0], wells = all('Well'), fields = all('WellSample');
  m.name = get(channel, 'Name').trim(); m.image = get(all('Image')[0], 'Name').trim();
  m.em = num(channel, 'EmissionWavelength') || 0; m.ex = num(channel, 'ExcitationWavelength') || 0;
  if (plane) {
    const um = k => num(plane, 'Position' + k) * (UNIT_UM(get(plane, `Position${k}Unit`)) || 1);
    m.index = num(plane, 'TheC'); m.x = um('X'); m.y = um('Y'); m.z = um('Z');
    if (m.x === 0 && m.y === 0) m.x = m.y = m.z = NaN; // written by programs that do not know the position
    m.exposure = num(plane, 'ExposureTime') * (SEC_PER(get(plane, 'ExposureTimeUnit')) || 1);
  }
  if (wells.length === 1 && fields.length === 1) m.field = [get(wells[0], 'ID'), get(fields[0], 'Index')].join(' field ');
  m.scan = get(all('Plate')[0], 'ID');
  m.date = Date.parse((all('AcquisitionDate')[0] || all('CreationDate')[0])?.textContent || '');
  return m;
}
function cmNames(files) { // file names -> { base: what they share, parts: what tells them apart, places: in how many places they differ }
  const stems = files.map(n => n.replace(/(\.ome)?\.[^.]+$/i, '')), tidy = s => s.replace(/^[\s_.-]+|[\s_.-]+$/g, '').replace(/([\s_.-])[\s_.-]+/g, '$1');
  for (const re of [/\d+|[A-Za-z]+|[^A-Za-z\d]+/g, /[^\s_.-]+|[\s_.-]+/g]) { // first by letters and digits, then by the words between separators
    const t = stems.map(s => s.match(re) || []), n = t[0].length; if (t.some(x => x.length !== n)) continue;
    const drop = new Set(); let places = 0;
    for (let i = 0; i < n; i++) if (t.some(x => x[i] !== t[0][i])) { places++; drop.add(i); if (/^\d+$/.test(t[0][i]) && /^[A-Za-z]+$/.test(t[0][i - 1] || '')) drop.add(i - 1); } // d0 and d2, not 0 and 2
    return { base: tidy(t[0].filter((_, i) => !drop.has(i)).join('')), parts: t.map(x => tidy(x.filter((_, i) => drop.has(i)).join(''))), places };
  }
  return { base: tidy(stems[0]), parts: stems, places: 2 };
}

/* ---- one file: is it one channel, and where are its values? ---- */
// A microscope often exports a channel as a colored picture: red, green and blue are then fixed functions of one gray value.
// The values are unchanged in the color with the most steps (the key), and the other two follow from it. If they do not, the
// picture mixes channels and is refused. White or gray marks (scale bar, text) are found first, as they follow no channel color.
function cmMarks(P, W, H) { // pixels with red = green = blue > 0 -> their number and the box around them
  const [R, G, B] = P; let n = 0, x0 = W, x1 = -1, y0 = H, y1 = -1;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) if (R[i] > 0 && R[i] === G[i] && G[i] === B[i]) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return n ? { n, x0, y0, x1, y1, small: (x1 - x0 + 1) * (y1 - y0 + 1) <= 0.1 * W * H } : null;
}
function cmBar(A, W, H, top) { // in a gray picture: a solid bar at the highest value, at least 1/40 of the width long and 3 rows high, with straight ends and nothing bright above or below
  const long = Math.max(20, W / 40); let was = null;
  const alone = b => b && b.y1 - b.y0 >= 2 && [b.y0 - 1, b.y1 + 1].every(y => { let n = 0; if (y >= 0 && y < H) for (let x = b.x0; x <= b.x1; x++) if (A[y * W + x] === top) n++; return n <= 0.1 * (b.x1 - b.x0 + 1); });
  for (let y = 0; y < H; y++) {
    let best = null; for (let x = 0; x < W;) { if (A[y * W + x] !== top) { x++; continue; } const a = x; while (x < W && A[y * W + x] === top) x++; if (x - a >= long && x - a < W && (!best || x - a > best.x1 - best.x0 + 1)) best = { x0: a, x1: x - 1, y0: y, y1: y }; }
    if (was && best && best.x0 === was.x0 && best.x1 === was.x1) was.y1 = y; else { if (alone(was)) return was; was = best; }
  }
  return alone(was) ? was : null;
}
const cmSections = (c, z, t) => readSections(c.h, Array.from({ length: c.h.nsamp }, (_, s) => c.h.sec(s, z, t)));
const cmValues = async (c, z, t) => (await cmSections(c, z, t))[c.key];
async function cmLook(c, tell) { // reads every plane once and fills in c.key, c.color, c.marks, c.min, c.max, c.full, c.hash; c.bad says why it cannot be used
  const { h } = c, W = h.nx, H = h.ny, N = W * H, top = cmTop(c), nS = h.nsamp, size = nS === 3 ? top + 1 : 0;
  const s = Array.from({ length: nS }, () => ({ min: Infinity, max: -Infinity, full: 0, hash: 0x811c9dc5, steps: 0, mixed: 0, seen: size && new Uint8Array(size), a: size && new Uint16Array(size), b: size && new Uint16Array(size) }));
  let colored = 0, marks = null; const planes = h.nz * h.nt;
  for (let p = 0; p < planes; p++) {
    const P = await cmSections(c, p % h.nz, Math.floor(p / h.nz)), m = nS === 3 ? cmMarks(P, W, H) : null; tell?.((p + 1) / planes);
    if (m && (!marks || m.n > marks.n)) marks = m;
    for (let k = 0; k < nS; k++) {
      const o = s[k], A = P[k], a = P[(k + 1) % nS], b = P[(k + 2) % nS];
      for (let i = 0; i < N; i++) {
        const v = A[i];
        if (m) { // leave out the marks; around a small group of them also their soft edges
          if (v > 0 && v === a[i] && v === b[i]) continue;
          if (m.small) { const x = i % W, y = (i - x) / W; if (x >= m.x0 - 1 && x <= m.x1 + 1 && y >= m.y0 - 1 && y <= m.y1 + 1) continue; }
        }
        if (v < o.min) o.min = v; if (v > o.max) o.max = v; if (v === top) o.full++;
        o.hash = Math.imul(o.hash ^ (nS === 1 && top === Infinity ? Math.fround(v) * 1024 : v) ^ i, 0x01000193);
        if (nS === 3) { if (!o.seen[v]) { o.seen[v] = 1; o.a[v] = a[i]; o.b[v] = b[i]; o.steps++; } else if (o.a[v] !== a[i] || o.b[v] !== b[i]) o.mixed++; if (!k && (v || a[i] || b[i])) colored++; }
      }
    }
  }
  if (nS === 3 && !colored) { // a gray picture saved as color: all three are the same, and marks cannot be told from the image
    c.key = 0; c.gray = true; marks = null; let lo = Infinity, hi = -Infinity, full = 0, hash = 0x811c9dc5;
    for (let p = 0; p < planes; p++) { const A = await cmValues(c, p % h.nz, Math.floor(p / h.nz)); for (let i = 0; i < N; i++) { const v = A[i]; if (v < lo) lo = v; if (v > hi) hi = v; if (v === top) full++; hash = Math.imul(hash ^ v ^ i, 0x01000193); } }
    Object.assign(c, { min: lo, max: hi, full, hash });
  } else {
    const pure = s.map((o, k) => ({ o, k })).filter(x => !x.o.mixed).sort((p, q) => q.o.steps - p.o.steps || q.o.max - p.o.max)[0];
    if (!pure) { c.bad = c.name + ' mixes several colors, so it is not a single channel. It may be a merged picture, or its colors were changed when it was saved.'; return c; }
    const o = pure.o; Object.assign(c, { key: pure.k, min: o.min, max: o.max, full: o.full, hash: o.hash });
    if (nS === 3 && o.max > 0) { const q = [0, 0, 0], top1 = Math.max(o.max, o.a[o.max], o.b[o.max]); q[pure.k] = o.max; q[(pure.k + 1) % 3] = o.a[o.max]; q[(pure.k + 2) % 3] = o.b[o.max]; c.color = q.map(v => Math.round(255 * v / top1)); }
  }
  if (!marks && top < Infinity && c.max === top) { const b = cmBar(await cmValues(c, 0, 0), W, H, top); if (b) marks = { ...b, n: (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1), bar: true }; }
  c.marks = marks; c.empty = !(c.max > c.min); return c;
}
async function cmOpen(file, tell) { // one file -> everything the checks and the dialog need
  const c = { file, name: file.name, key: 0, bad: '', color: null };
  if (!TIFF_EXT.test(file.name)) { c.bad = file.name + ' is not a TIFF file. Only TIFF files can be merged.'; return c; }
  try {
    const f = await tiffHead(new BlockReader(file)), T = await tiffPage(f, 0), L = await tiffLayout(f, T), h = c.h = tiffAxis(await openTIFF(file));
    c.meta = cmMeta(await tagStr(f.r, T.get(270))); if (h.rgb && h.px !== PIXEL[0] && h.px !== PIXEL[6]) throw Error('colored pictures of this kind are not supported');
    if (h.truncated) c.bad = c.name + ' is incomplete.';
    else if (h.nw > (h.rgb ? 3 : 1)) c.bad = c.name + ' already holds several channels. Choose files with one channel each.';
    else if (L.bits > 32 || L.bits === 32 && L.sf !== 3) c.bad = c.name + ' holds ' + L.bits + '-bit numbers of a kind that cannot be copied without rounding.';
    else if (L.photo === 0) c.bad = c.name + ' is stored inverted (0 is white). Save it as a normal gray picture first.';
    else if (CM_MERGED.test(c.meta.name) || CM_MERGED.test(c.meta.image)) c.bad = c.name + ' is a merged picture according to its own description, not a single channel.';
    if (!c.bad && L.photo === 3) { // a color table: it must rise with the value, otherwise the numbers are no intensities
      const m = await tagVals(f.r, T.get(320), f.le), n = m ? m.length / 3 : 0; let up = n > 0; for (let s = 0; s < 3 && up; s++) for (let i = 1; i < n; i++) if (m[s * n + i] < m[s * n + i - 1]) up = false;
      if (up) c.color = [0, 1, 2].map(s => m[s * n + n - 1] >> 8); else c.bad = c.name + ' uses a color table, so its numbers are not brightness values.';
    }
    if (!c.bad) await cmLook(c, tell);
  } catch (e) { c.bad = 'Could not read ' + c.name + ': ' + e.message; }
  return c;
}
function cmLabels(list) { // starting names and colors; the user can change both
  const parts = cmNames(list.map(c => c.name)).parts, said = c => [c.meta?.name, c.meta?.image].find(n => n && !CM_GENERIC.test(n) && !c.name.startsWith(n)) || '', used = [];
  const all = list.map(said), alone = n => all.filter(x => x === n).length === 1;
  list.forEach((c, i) => {
    if (c.label == null || !c.typed) c.label = all[i] && (alone(all[i]) || dyeColor(all[i])) ? all[i] : (/^\d+$/.test(parts[i]) ? 'Channel ' : '') + (parts[i] || 'Channel ' + (i + 1)); // the same dye twice stays, and is refused below
    const ome = c.h?.colors?.[0]; if (!c.picked) c.rgb = c.color || ((ome && ome !== 'Gray' && !c.h.rgb ? rgbOf(ome) : COLORS[dyeColor(c.label)]) || COLORS[['Red', 'Green', 'Blue', 'Magenta', 'Cyan', 'Yellow'].find(k => !used.includes(k))] || [1, 1, 1]).map(v => Math.round(255 * v));
    used.push(nearestColor(...c.rgb));
  });
}

/* ---- do the files belong together? ---- */
// stop: cannot be saved. check: the user has to confirm. note: good to know.
function cmCheck(list) {
  const out = [], say = (level, text) => out.push({ level, text }), good = list.filter(c => !c.bad), a = good[0]; for (const c of list) if (c.bad) say('stop', c.bad);
  const near = (p, q, tol) => Math.abs(p - q) <= tol, um = v => v < 10 ? +v.toPrecision(2) : Math.round(v), each = f => { for (const c of good.slice(1)) f(c); };
  each(c => { const h = c.h, g = a.h;
    if (h.nx !== g.nx || h.ny !== g.ny) { say('stop', `Different image size: ${a.name} has ${g.nx} × ${g.ny} pixels, ${c.name} has ${h.nx} × ${h.ny}.`); return; }
    if (h.nz !== g.nz || h.nt !== g.nt) { say('stop', `Different number of images: ${a.name} has ${g.nz} sections and ${g.nt} time points, ${c.name} has ${h.nz} and ${h.nt}.`); return; }
    if (h.px !== g.px) say('stop', `Different bit depth: ${a.name} is ${cmBits(a)}, ${c.name} is ${cmBits(c)}.`);
    if (h.dx > 0 && g.dx > 0 && !(near(h.dx, g.dx, g.dx * 1e-3) && near(h.dy, g.dy, g.dy * 1e-3))) say('stop', `Different pixel size: ${a.name} has ${+g.dx.toPrecision(5)} µm, ${c.name} has ${+h.dx.toPrecision(5)} µm.`);
    if (h.nz > 1 && h.dz > 0 && g.dz > 0 && !near(h.dz, g.dz, g.dz * 1e-2)) say('stop', `Different distance between sections: ${a.name} has ${+g.dz.toPrecision(4)} µm, ${c.name} has ${+h.dz.toPrecision(4)} µm.`);
    if (a.meta.field && c.meta.field && a.meta.field !== c.meta.field) say('stop', `Different fields of view: ${a.name} and ${c.name} have different field numbers.`);
    else {
      const d = Math.hypot(a.meta.x - c.meta.x, a.meta.y - c.meta.y), px = g.dx > 0 ? d / g.dx : NaN; // moved by more than 1 % of the picture: another place
      if (px > 0.01 * Math.max(g.nx, g.ny)) say('stop', `Different places: the stage was ${um(d)} µm away when ${c.name} was taken.`);
      else if (px > 1) say('check', `The stage moved by ${um(d)} µm before ${c.name} was taken. The channels may be shifted against each other.`);
      else if (d > 0 && !(px >= 0)) say('check', `The stage positions of ${a.name} and ${c.name} differ.`);
    }
    if (near(a.meta.z, c.meta.z, Infinity) && !near(a.meta.z, c.meta.z, 0.5)) say('note', `The focus of ${c.name} differs by ${um(Math.abs(a.meta.z - c.meta.z))} µm.`);
    if (a.meta.scan && c.meta.scan && a.meta.scan !== c.meta.scan) say('check', `${a.name} and ${c.name} come from different scans.`);
    else if (Math.abs(a.meta.date - c.meta.date) > 36e5) say('check', `${a.name} and ${c.name} were recorded ${um(Math.abs(a.meta.date - c.meta.date) / 36e5)} hours apart.`);
  });
  good.forEach((c, i) => good.slice(0, i).forEach(b => { if (!c.empty && c.hash === b.hash && c.min === b.min && c.max === b.max && c.full === b.full && c.h.nx === b.h.nx && c.h.ny === b.h.ny && c.h.px === b.h.px) say('stop', `${b.name} and ${c.name} hold the same pixels. One of them was probably chosen twice.`); }));
  if (good.length > 1) {
    const names = good.map(c => c.label.trim().toLowerCase()); if (names.some(n => !n)) say('stop', 'Give every channel a name.'); else if (new Set(names).size < names.length) say('stop', 'Two channels have the same name. If they are different channels, rename one.');
    if (good.some(c => !(c.meta.x === c.meta.x && c.meta.y === c.meta.y) && !c.meta.field)) say('check', 'Not every file says where it was taken, so ZN Viewer cannot tell whether they show the same place.' + (cmNames(good.map(c => c.name)).places > 1 ? ' Their names differ in more than one part.' : ''));
    const none = good.filter(c => !(c.h.dx > 0)); if (none.length === good.length) say('note', 'The files hold no pixel size, so the merged image has none.'); else if (none.length) say('check', `${none[0].name} holds no pixel size. The size of the other files is used.`);
  }
  for (const c of good) if (c.empty) say('check', `${c.name} is empty: every pixel has the same value.`);
  const marks = good.filter(c => c.marks); if (marks.length) { const m = marks[0].marks; say('note', `${marks.length === good.length ? 'A scale bar or text is drawn into the pixels' : 'A scale bar or text is drawn into the pixels of ' + marks.map(c => c.name).join(', ')} (x ${m.x0}–${m.x1}, y ${m.y0}–${m.y1}). It stays, and what was under it is lost. The counting add-ons ignore it; keep regions that you draw away from it.`); }
  const colored = good.filter(c => c.h.rgb); if (colored.length) say('note', `${colored.length === good.length ? 'All files' : colored.map(c => c.name).join(', ')}: ${colored[0].h.px.bytes * 8}-bit pictures exported in color, not raw data. Their values are kept, but contrast and bit depth that the export removed cannot come back. If you have the raw files, use those.`);
  const full = good.filter(c => c.full); if (full.length) say('note', 'Pixels at the highest possible value: ' + full.map(c => `${c.label} ${(100 * c.full / (c.h.nx * c.h.ny * c.h.nz * c.h.nt)).toFixed(2)} %`).join(', ') + '. Their real brightness is not known.');
  return out;
}

/* ---- writing: OME-TIFF, one gray plane per channel, uncompressed ---- */
const cmXml = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[m]).replace(/[^\x20-\x7e]/gu, m => '&#' + m.codePointAt(0) + ';'); // plain ASCII, as TIFF asks
const cmTaken = c => !c.h.rgb ? 'stored value' : c.gray ? 'gray value (red = green = blue)' : ['red', 'green', 'blue'][c.key] + ' value of a colored picture; the other two colors follow from it';
function cmOme(list, uuid, about) {
  const { nx, ny, nz, nt } = list[0].h, scale = list.find(c => c.h.dx > 0)?.h, dz = list.find(c => c.h.dz > 0)?.h.dz || 0, fint = list.find(c => c.h.fint > 0)?.h.fint || 0, a = (k, v) => ` ${k}="${cmXml(v)}"`, date = Math.min(...list.map(c => c.meta.date).filter(Number.isFinite));
  let s = `<?xml version="1.0" encoding="UTF-8"?><OME xmlns="http://www.openmicroscopy.org/Schemas/OME/2016-06" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.openmicroscopy.org/Schemas/OME/2016-06 http://www.openmicroscopy.org/Schemas/OME/2016-06/ome.xsd" UUID="urn:uuid:${uuid}"${a('Creator', 'ZN Viewer ' + ZN_VERSION)}><Image ID="Image:0"${a('Name', cmNames(list.map(c => c.name)).base || 'Merged')}>`;
  if (date < Infinity) s += `<AcquisitionDate>${new Date(date).toISOString().slice(0, 19)}</AcquisitionDate>`;
  s += `<Description>Channels merged from separate files. Pixel values were copied without change.</Description><Pixels ID="Pixels:0" DimensionOrder="XYCZT" Type="${cmType(list[0])[0]}" BigEndian="false" Interleaved="false" SizeX="${nx}" SizeY="${ny}" SizeC="${list.length}" SizeZ="${nz}" SizeT="${nt}"`;
  if (scale) s += a('PhysicalSizeX', scale.dx) + a('PhysicalSizeXUnit', 'µm') + a('PhysicalSizeY', scale.dy) + a('PhysicalSizeYUnit', 'µm');
  if (dz && nz > 1) s += a('PhysicalSizeZ', dz) + a('PhysicalSizeZUnit', 'µm');
  if (fint && nt > 1) s += a('TimeIncrement', fint) + a('TimeIncrementUnit', 's');
  s += '>'; list.forEach((c, i) => { const [r, g, b] = c.rgb; s += `<Channel ID="Channel:0:${i}"${a('Name', c.label.trim())} SamplesPerPixel="1" Color="${(r << 24 | g << 16 | b << 8 | 255) | 0}"${c.meta.em > 0 ? a('EmissionWavelength', c.meta.em) + a('EmissionWavelengthUnit', 'nm') : ''}${c.meta.ex > 0 ? a('ExcitationWavelength', c.meta.ex) + a('ExcitationWavelengthUnit', 'nm') : ''}/>`; });
  s += `<TiffData IFD="0" PlaneCount="${list.length * nz * nt}"/>`;
  for (let t = 0; t < nt; t++) for (let z = 0; z < nz; z++) list.forEach((c, i) => {
    const m = c.meta, dt = nt > 1 ? c.h.extFloat(c.h.sec(0, z, t), 1) : NaN; let p = ''; // position and exposure are known for the first plane of a file only
    if (Number.isFinite(dt)) p += a('DeltaT', dt) + a('DeltaTUnit', 's');
    if (z + t === 0) { if (m.exposure > 0) p += a('ExposureTime', m.exposure) + a('ExposureTimeUnit', 's'); for (const k of ['x', 'y', 'z']) if (Number.isFinite(m[k])) p += a('Position' + k.toUpperCase(), m[k]) + a(`Position${k.toUpperCase()}Unit`, 'µm'); }
    if (p) s += `<Plane TheZ="${z}" TheT="${t}" TheC="${i}"${p}/>`;
  });
  s += '</Pixels><AnnotationRef ID="Annotation:0"/>' + (about ? '<AnnotationRef ID="Annotation:1"/>' : '') + '</Image><StructuredAnnotations><MapAnnotation ID="Annotation:0" Namespace="github.com/shenxicao/zn-viewer/merge"><Value>';
  list.forEach((c, i) => { s += `<M K="Channel ${i + 1} taken from">${cmTaken(c)}</M>`; });
  const m = list.find(c => c.marks)?.marks; if (m) s += `<M K="Scale bar or text in the pixels">x ${m.x0}-${m.x1}, y ${m.y0}-${m.y1}</M>`;
  return s + '</Value></MapAnnotation>' + (about ? '<CommentAnnotation ID="Annotation:1" Namespace="github.com/shenxicao/zn-viewer/record"><Value>' + cmXml(about) + '</Value></CommentAnnotation>' : '') + '</StructuredAnnotations></OME>';
}
function cmHeader(list, xml) { // everything before the pixels: the description and one directory per plane; one strip per plane
  const { h } = list[0], W = h.nx, H = h.ny, bytes = h.px.bytes, size = W * H * bytes, N = list.length * h.nz * h.nt, scale = list.find(c => c.h.dx > 0)?.h, text = new TextEncoder().encode(xml + '\0'), soft = new TextEncoder().encode('ZN Viewer ' + ZN_VERSION + '\0');
  const nTags = i => 13 + (scale ? 3 : 0) + (i ? 0 : 1), ifd = i => 2 + 12 * nTags(i) + 4, even = v => v + (v & 1);
  const offText = 8, offSoft = even(offText + text.length), offRes = even(offSoft + soft.length), at = [offRes + 16]; for (let i = 1; i < N; i++) at.push(at[i - 1] + ifd(i - 1)); const start = Math.ceil((at[N - 1] + ifd(N - 1)) / 16) * 16;
  if (start + N * size > 4294967000) throw Error('the merged image would be larger than 4 GB, which a TIFF file cannot hold');
  const u = new Uint8Array(start), v = new DataView(u.buffer); u.set([0x49, 0x49, 42, 0]); v.setUint32(4, at[0], true); u.set(text, offText); u.set(soft, offSoft);
  if (scale) [scale.dx, scale.dy].forEach((d, i) => { const den = d < 0.01 ? 1 : 1000; v.setUint32(offRes + 8 * i, Math.round(1e4 / d * den), true); v.setUint32(offRes + 8 * i + 4, den, true); }); // pixels per cm
  for (let i = 0; i < N; i++) {
    let o = at[i]; v.setUint16(o, nTags(i), true); o += 2; const tag = (id, type, n, val) => { v.setUint16(o, id, true); v.setUint16(o + 2, type, true); v.setUint32(o + 4, n, true); if (type === 3) v.setUint16(o + 8, val, true); else v.setUint32(o + 8, val, true); o += 12; };
    tag(254, 4, 1, 0); tag(256, 4, 1, W); tag(257, 4, 1, H); tag(258, 3, 1, bytes * 8); tag(259, 3, 1, 1); tag(262, 3, 1, 1); if (!i) tag(270, 2, text.length, offText);
    tag(273, 4, 1, start + i * size); tag(277, 3, 1, 1); tag(278, 4, 1, H); tag(279, 4, 1, size); if (scale) { tag(282, 5, 1, offRes); tag(283, 5, 1, offRes + 8); }
    tag(284, 3, 1, 1); if (scale) tag(296, 3, 1, 3); tag(305, 2, soft.length, offSoft); tag(339, 3, 1, cmType(list[0])[1]); v.setUint32(o, i + 1 < N ? at[i + 1] : 0, true);
  }
  return { head: u, size: start + N * size };
}
async function cmWrite(path, list, tell, about) {
  const { h } = list[0], { head, size } = cmHeader(list, cmOme(list, crypto.randomUUID(), about)), tmp = path + '.partial', id = await dvn.tOpen(tmp), N = h.nz * h.nt;
  try {
    await dvn.tWrite(id, head);
    for (let p = 0; p < N; p++) { for (const c of list) { const A = await cmValues(c, p % h.nz, Math.floor(p / h.nz)); await dvn.tWrite(id, new Uint8Array(A.buffer, A.byteOffset, A.byteLength)); } tell?.((p + 1) / N); }
    await dvn.tDone(id, tmp, path, size);
  } catch (e) { await dvn.tAbort(id).catch(() => {}); throw e; }
}
async function cmCompare(file, list, tell) { // the saved file, read again from the disk, against the source files: number of pixels that differ
  const m = await openTIFF(file), { h } = list[0], N = h.nz * h.nt; let bad = 0; if (m.nx !== h.nx || m.ny !== h.ny || m.nw !== list.length || m.nz !== h.nz || m.nt !== h.nt || m.px !== h.px) return Infinity;
  for (let p = 0; p < N; p++) for (let i = 0; i < list.length; i++) { const z = p % h.nz, t = Math.floor(p / h.nz), A = await cmValues(list[i], z, t), [B] = await readSections(m, [m.sec(i, z, t)]); for (let k = 0; k < A.length; k++) if (!Object.is(A[k], B[k])) bad++; tell?.((p + 1) / N); }
  return bad;
}
function cmRecord(list, issues, name) {
  const h = list[0].h, d = h.dx > 0 ? h : list.find(c => c.h.dx > 0)?.h;
  return ['ZN Viewer ' + ZN_VERSION + ': merge channel files', 'Result: ' + name, 'Made: ' + new Date().toISOString(), '', `Size: ${h.nx} x ${h.ny} pixels, ${list.length} channels, ${h.nz} sections, ${h.nt} time points, ${cmBits(list[0])}`, 'Pixel size: ' + (d ? `${d.dx} x ${d.dy} um` : 'not in the files'), 'Pixel values: copied without change (no scaling, no contrast change). Format: OME-TIFF, uncompressed.', '',
    ...list.flatMap((c, i) => [`Channel ${i + 1}: ${c.label.trim()}`, '  Source file: ' + c.name, '  Taken from: ' + cmTaken(c), '  Display color: ' + c.rgb.join(', ') + ' (red, green, blue)', `  Values: ${c.min} to ${c.max}` + (c.full ? `; ${c.full} pixels at the highest possible value` : '')]), '', 'Checks before saving:', ...(issues.length ? issues.map(i => (i.level === 'check' ? '- Confirmed by the user: ' : '- ') + i.text) : ['- Nothing to report']), ''].join('\r\n');
}

/* ---- the window ---- */
async function cmThumb(c, w = 260) { // a small picture of the middle section: the brightest pixel of every block
  const { h } = c, A = await cmValues(c, h.nz >> 1, 0), W = Math.min(w, h.nx), H = Math.max(1, Math.round(h.ny * W / h.nx)), T = new Float32Array(W * H).fill(-Infinity);
  for (let y = 0, i = 0; y < h.ny; y++) { const q = Math.min(H - 1, Math.floor(y * H / h.ny)) * W; for (let x = 0; x < h.nx; x++, i++) { const k = q + Math.min(W - 1, Math.floor(x * W / h.nx)); if (A[i] > T[k]) T[k] = A[i]; } }
  const s = Float32Array.from(T).sort(), lo = s[Math.floor(s.length * 0.02)], hi = s[Math.floor(s.length * 0.998)]; return { W, H, v: T.map(x => hi > lo ? Math.min(1, Math.max(0, (x - lo) / (hi - lo))) : 0) };
}
function cmPaint(cv, list) {
  const t = list[0]?.thumb; if (!t) { cv.hidden = true; return; } cv.hidden = false; cv.width = t.W; cv.height = t.H; const g = cv.getContext('2d'), im = g.createImageData(t.W, t.H), d = im.data;
  for (let i = 0; i < t.v.length; i++) d[4 * i + 3] = 255; for (const c of list) if (c.thumb?.v.length === t.v.length) for (let i = 0; i < t.v.length; i++) for (let k = 0; k < 3; k++) d[4 * i + k] += c.thumb.v[i] * c.rgb[k]; // colors add up; the picture array cuts at 255
  g.putImageData(im, 0, 0);
}
const cmHex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
async function cmPick(start) { // File menu, and Find a function
  const paths = start || await dvn.openDialog({ title: 'Choose the files to merge, one for each channel', many: true, defaultPath: nativeStartDir() }); if (!paths?.length) return;
  if ($('#znDialog')) $('#znDialog').close(); const dlg = znNew('dialog', 'cmDlg'); dlg.id = 'znDialog'; let list = [], issues = [], busy = false, sure = false, arranged = false;
  dlg.innerHTML = '<header><h2>Merge channel files</h2><button id="cmX" title="Close (Esc)">×</button></header><div class="cmBody"><div><div class="cmList"></div><button id="cmAdd">Add files…</button></div><figure><canvas id="cmView"></canvas><figcaption class="znHint">Preview, brightness adjusted for viewing only</figcaption></figure></div><div class="cmSay" role="status"><p id="cmSum"></p><ul id="cmWhy"></ul><label class="chk" id="cmSure" hidden><input type="checkbox"> I have checked this. The files belong together.</label></div><footer class="btns"><button id="cmSave" class="primary">Save merged image…</button><span class="znHint">The source files are not changed.</span></footer>';
  const q = s => dlg.querySelector(s), sum = (t, cls) => { q('#cmSum').textContent = t; q('#cmSum').className = cls; };
  const judge = () => { // the checks again, after every change
    issues = cmCheck(list); const stop = issues.some(i => i.level === 'stop'), ask = issues.some(i => i.level === 'check'), few = list.length < 2; q('#cmSure').hidden = !ask || stop || few; q('#cmSure input').checked = sure;
    if (stop) sum('These files cannot be merged.', 'pv_changed'); else if (few) sum('Add at least one more file.', 'pv_missing'); else if (ask) sum('Please check before saving.', 'pv_missing'); else sum('Checks passed. The files fit together.', 'pv_same');
    const order = { stop: 0, check: 1, note: 2 }; q('#cmWhy').replaceChildren(...issues.filter(i => !stop || i.level === 'stop').sort((a, b) => order[a.level] - order[b.level]).map(i => znNew('li', 'cm_' + i.level, i.text)));
    q('#cmSave').disabled = busy || stop || few || ask && !sure; q('#cmAdd').disabled = busy; cmPaint(q('#cmView'), list.filter(c => !c.bad));
  };
  const draw = () => {
    q('.cmList').replaceChildren(...list.map((c, i) => {
      const row = znNew('div', 'cmRow' + (c.bad ? ' bad' : '')), col = znNew('input'), name = znNew('input'), info = znNew('div', 'cmInfo'), file = znNew('span', 'cmFile', c.name), b = (t, title, off, f) => { const x = znNew('button', '', t); x.title = title; x.disabled = off || busy; x.onclick = f; return x; }; file.title = c.name; file.setAttribute('translate', 'no');
      col.type = 'color'; col.title = 'Display color'; col.value = cmHex(c.rgb || [128, 128, 128]); col.disabled = !!c.bad || busy; col.oninput = () => { c.rgb = [1, 3, 5].map(k => parseInt(col.value.slice(k, k + 2), 16)); c.picked = true; cmPaint(q('#cmView'), list.filter(x => !x.bad)); };
      name.value = c.bad ? '' : c.label; name.placeholder = c.bad ? '' : 'Channel name'; name.title = 'Channel name'; name.maxLength = 80; name.spellcheck = false; name.disabled = !!c.bad || busy; name.oninput = () => { c.label = name.value; c.typed = true; judge(); };
      const move = d => { arranged = true; [list[i], list[i + d]] = [list[i + d], list[i]]; draw(); judge(); }; info.append(file); if (c.h && !c.bad) info.append(znNew('small', '', `${c.h.nx} × ${c.h.ny} · ${cmBits(c)}` + (c.h.nz > 1 ? ` · ${c.h.nz} sections` : '') + (c.h.nt > 1 ? ` · ${c.h.nt} time points` : '') + (c.h.rgb ? ' · colored picture' : '')));
      row.append(col, name, info, b('↑', 'Move up', !i, () => move(-1)), b('↓', 'Move down', i === list.length - 1, () => move(1)), b('×', 'Take this file out', false, () => { list.splice(i, 1); sure = false; cmLabels(list.filter(x => !x.bad)); draw(); judge(); })); return row;
    }));
  };
  const add = async ps => {
    busy = true; sure = false; judge(); q('#cmWhy').replaceChildren(); let twice = 0;
    for (const p of ps) { if (list.some(c => c.file.path === p)) { twice++; continue; } const n = dvn.basename(p); sum('Checking ' + n + '…', ''); let c; try { c = await cmOpen(await nativeFile(p), f => { if (f < 1) sum('Checking ' + n + '… ' + Math.floor(100 * f) + ' %', ''); }); if (!c.bad) c.thumb = await cmThumb(c); } catch (e) { c = { file: { path: p }, name: n, bad: 'Could not read ' + n + ': ' + e.message }; } if (!dlg.isConnected) return; list.push(c); draw(); }
    const good = list.filter(c => !c.bad), ix = good.map(c => c.meta.index); // in the order of the microscope, if every file gives another channel number; else by file name
    if (!arranged) list.sort((a, b) => new Set(ix).size === good.length && ix.every(Number.isFinite) && !a.bad && !b.bad ? a.meta.index - b.meta.index : natCmp(a.name, b.name));
    cmLabels(good); busy = false; draw(); judge(); if (twice) toast('A file that is already in the list was not added again.');
  };
  q('#cmAdd').onclick = async () => { const p = await dvn.openDialog({ title: 'Choose the files to merge, one for each channel', many: true, defaultPath: list[0] ? dvn.dirname(list[0].file.path) : nativeStartDir() }); if (p?.length) add(p); };
  q('#cmSure input').onchange = e => { sure = e.target.checked; judge(); };
  q('#cmSave').onclick = async () => {
    const dir = dvn.dirname(list[0].file.path), name = (cmNames(list.map(c => c.name)).base || 'image') + '_merged.ome.tif'; let p = await dvn.saveDialog({ title: 'Save merged image', defaultPath: dvn.join(dir, name), filters: [{ name: 'OME-TIFF image', extensions: ['tif'] }] }); if (!p) return; if (!/\.tiff?$/i.test(p)) p += '.ome.tif';
    if (list.some(c => c.file.path.toLowerCase() === p.toLowerCase())) { toast('Choose a different name. A source file is never overwritten.', 8000); return; }
    busy = true; draw(); judge(); const told = issues.slice(); let saved = false;
    try {
      for (const c of list) { const st = await dvn.stat(c.file.path); if (!st || st.size !== c.file.size || st.mtime !== c.file.lastModified) throw Error(c.name + ' was changed after it was checked. Take it out and add it again'); }
      const { inside } = await pvRecord(p, cmRecord(list, told, dvn.basename(p)), { sources: list.map(c => c.file.path), previous: [...new Set(list.map(c => c.h.recordId).filter(Boolean))], data: { channels: list.map((c, i) => ({ channel: i + 1, name: c.label.trim(), taken_from: cmTaken(c), color: c.rgb })) } });
      await cmWrite(p, list, f => sum('Saving… ' + Math.floor(100 * f) + ' %', ''), inside); saved = true; const here = !!await dvn.readDir(dvn.dirname(p)).catch(() => null); // only folders the user has opened can be read again
      const wrong = here ? await cmCompare(await nativeFile(p), list, f => sum('Comparing the saved file with the sources… ' + Math.floor(100 * f) + ' %', '')) : null; if (wrong) throw Error('the saved file differs from the source files. Do not use it');
      if (NATIVE) await dvn.recordAdd(p, here ? 'Check after saving: every pixel read again from the file is the same as in the source files.' : 'Check after saving: not possible, because the folder is not open in ZN Viewer.').catch(e => console.warn(e));
      dlg.close(); if (!here) { toastOk('Saved ' + dvn.basename(p) + ' in another folder. Open it with File > Open image.', 8000); return; } await nativeRefresh(); await nativeOpenPath(p); toastOk('Saved ' + dvn.basename(p) + '. Every pixel is the same as in the source files.', 6000);
    } catch (e) { busy = false; draw(); judge(); toast((saved ? 'Problem after saving: ' : 'Could not save: ') + e.message, 12000); }
  };
  q('#cmX').onclick = () => dlg.close(); dlg.onclose = () => dlg.remove(); dlg.oncancel = e => { if (busy) e.preventDefault(); }; dlg.addEventListener('keydown', e => e.stopPropagation()); document.body.append(dlg); dlg.showModal(); await add(paths);
}
