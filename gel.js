/* GelFigure 2.0.3, https://github.com/BiosickQiuence/GelFigure : the modules that read, straighten, crop, measure and draw a gel,
copied without changes by tools/build_gel.py. The lines before the first module stand in for the rest of that program; nothing is stored.

MIT License

Copyright (c) 2026 poplarity and GelFigure contributors
Copyright (c) 2026 BiosickQiuence for modifications in this distribution

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
window.gelfigure = (() => {
const page = window, blank = () => ({ classList: { toggle() {} }, style: {}, append() {}, remove() {} });
const document = { createElement: t => page.document.createElement(t), createElementNS: (a, b) => page.document.createElementNS(a, b), getElementById: id => id === 'busy' ? blank() : null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: {}, body: blank() };
const location = { search: '?lang=en', protocol: '' };
const store = { getItem: () => null, setItem() {}, removeItem() {} };
const window_ = { document, location, localStorage: store, crypto: page.crypto, DecompressionStream: page.DecompressionStream, addEventListener() {}, dispatchEvent() {}, setTimeout: page.setTimeout.bind(page) };
(window => {
/* js/storage.js */
/* Preferences are optional: blocked storage or a full quota must never stop editing.
 * Cache values in this tab, and stay in memory-only mode after any storage failure.
 * In particular, don't read stale disk values after a failed write. */
(function (G) {
  'use strict';
  const memory = new Map();
  let persistent = true;
  function unavailable() {
    if (!persistent) return;
    persistent = false;
    G.dispatchEvent(new Event('gelfigure-storage-unavailable'));
  }
  function getItem(key) {
    if (persistent || !memory.has(key)) {
      try {
        const value = G.localStorage.getItem(key);
        memory.set(key, value);
        return value;
      } catch (e) { memory.set(key, null); unavailable(); }
    }
    return memory.has(key) ? memory.get(key) : null;
  }
  function setItem(key, value) {
    value = String(value);
    memory.set(key, value);
    if (persistent) {
      try { G.localStorage.setItem(key, value); }
      catch (e) { unavailable(); }
    }
  }
  function removeItem(key) {
    memory.set(key, null);
    if (persistent) {
      try { G.localStorage.removeItem(key); }
      catch (e) { unavailable(); }
    }
  }
  G.PrefStorage = { getItem, setItem, removeItem, get persistent() { return persistent; } };
})(window);


/* js/i18n.js */

/* Interface language (Chinese / English). Strings stay next to the code that uses them:
 *   JS:   L('中文', 'English')                       — evaluated at call time, so re-rendering switches language
 *   HTML: <span data-en="English">中文</span>         — text
 *         data-en-html / data-en-title / data-en-placeholder for markup and attributes
 * The figure itself is always English (journal convention); only the interface is translated. */
(function (G) {
  'use strict';
  const KEY = 'gelfig.lang';
  const fromUrl = new URLSearchParams(location.search).get('lang');
  const savedLang = G.PrefStorage.getItem(KEY);
  let lang = fromUrl === 'en' || fromUrl === 'zh' ? fromUrl
    : (savedLang === 'en' || savedLang === 'zh' ? savedLang : (/^zh\b/i.test(navigator.language || '') ? 'zh' : 'en'));
  const listeners = [];
  /** @type {{ zh: Record<string, string>, en: Record<string, string> }} */
  const dict = Object.assign({ zh: {}, en: {} }, /** @type {any} */ (G).GelFigureI18N || {});

  const L = (zh, en) => (lang === 'en' ? en : zh);

  /**
   * Look up a key from i18n/zh.json or i18n/en.json with optional {var} interpolation.
   * @param {string} key
   * @param {Record<string, string | number>} [vars]
   */
  function t(key, vars) {
    const raw = (dict[lang] && dict[lang][key]) || dict.zh[key] || dict.en[key] || '';
    if (!vars || !raw) return raw;
    return raw.replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? String(vars[k]) : ''));
  }

  /** @param {'zh' | 'en'} l @param {Record<string, string>} entries */
  function register(l, entries) {
    if ((l === 'zh' || l === 'en') && entries) Object.assign(dict[l], entries);
  }

  // swap one kind of content, remembering the Chinese original the first time
  function swap(el, enAttr, zhAttr, get, set) {
    if (!el.hasAttribute(enAttr)) return;
    if (!el.hasAttribute(zhAttr)) el.setAttribute(zhAttr, get());
    set(lang === 'en' ? el.getAttribute(enAttr) : el.getAttribute(zhAttr));
  }
  function apply(root) {
    (root || document).querySelectorAll('[data-en],[data-en-html],[data-en-title],[data-en-placeholder]').forEach(el => {
      swap(el, 'data-en', 'data-zh', () => el.textContent, v => { el.textContent = v; });
      swap(el, 'data-en-html', 'data-zh-html', () => el.innerHTML, v => { el.innerHTML = v; });
      swap(el, 'data-en-title', 'data-zh-title', () => el.title, v => { el.title = v; });
      swap(el, 'data-en-placeholder', 'data-zh-placeholder', () => el.placeholder, v => { el.placeholder = v; });
    });
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    const b = document.getElementById('btnLang');
    if (b) {
      const label = b.querySelector('.lang-label');
      const next = lang === 'en' ? '中文' : 'EN';
      if (label) label.textContent = next;
      else b.textContent = next;
      b.title = lang === 'en' ? '切换到中文' : 'Switch to English';
    }
  }
  function set(l) {
    if (l !== 'en' && l !== 'zh') return;
    lang = l;
    G.PrefStorage.setItem(KEY, l);
    apply();
    listeners.forEach(fn => fn(l));
  }

  // Opportunistically load i18n/*.json when running over http/https (inlined in singlefile builds)
  if (typeof fetch === 'function' && /^https?:/.test(location.protocol) && !Object.keys(dict.zh).length) {
    Promise.all([
      fetch('i18n/zh.json').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('i18n/en.json').then(r => r.ok ? r.json() : null).catch(() => null)
    ]).then(([zh, en]) => {
      if (zh) register('zh', zh);
      if (en) register('en', en);
    });
  }

  G.I18N = { L, t, register, apply, set, get lang() { return lang; }, onChange: fn => listeners.push(fn) };
  G.L = L;
  apply();   // loaded at the end of <body>: the static page is already parsed
})(window);


/* js/tiff.js */
/* Minimal TIFF decoder (no dependencies).
 * Supports: 8/16/32-bit integer and 32-bit float, 1-4 samples per pixel, 1/2/4-bit single-sample data,
 * strips or tiles, compression none / LZW / PackBits / Deflate, predictor 2,
 * PhotometricInterpretation WhiteIsZero/BlackIsZero/RGB/Palette.
 * Output: grayscale Float32Array normalized to 0..1 (1 = sensor max for integer data).
 */
(function (G) {
  'use strict';

  const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 16: 8 };

  function readIFDs(dv) {
    const bo = dv.getUint16(0);
    const le = bo === 0x4949;
    if (!le && bo !== 0x4d4d) throw new Error(G.L('不是有效的 TIFF 文件', 'Not a valid TIFF file'));
    const magic = dv.getUint16(2, le);
    if (magic === 43) throw new Error(G.L('暂不支持 BigTIFF', 'BigTIFF is not supported yet'));
    if (magic !== 42) throw new Error(G.L('不是有效的 TIFF 文件', 'Not a valid TIFF file'));
    const ifds = [];
    let off = dv.getUint32(4, le);
    const seen = new Set();
    while (off && off < dv.byteLength && !seen.has(off) && ifds.length < 64) {
      seen.add(off);
      const n = dv.getUint16(off, le);
      const tags = {};
      for (let i = 0; i < n; i++) {
        const e = off + 2 + i * 12;
        const tag = dv.getUint16(e, le);
        const type = dv.getUint16(e + 2, le);
        const count = dv.getUint32(e + 4, le);
        const size = (TYPE_SIZE[type] || 1) * count;
        const vo = size <= 4 ? e + 8 : dv.getUint32(e + 8, le);
        tags[tag] = readValues(dv, type, count, vo, le);
      }
      ifds.push(tags);
      off = dv.getUint32(off + 2 + n * 12, le);
    }
    return { ifds, le };
  }

  function readValues(dv, type, count, off, le) {
    const out = [];
    if (off + (TYPE_SIZE[type] || 1) * count > dv.byteLength) return out;
    for (let i = 0; i < count; i++) {
      switch (type) {
        case 1: case 2: case 7: out.push(dv.getUint8(off + i)); break;
        case 6: out.push(dv.getInt8(off + i)); break;
        case 3: out.push(dv.getUint16(off + i * 2, le)); break;
        case 8: out.push(dv.getInt16(off + i * 2, le)); break;
        case 4: out.push(dv.getUint32(off + i * 4, le)); break;
        case 9: out.push(dv.getInt32(off + i * 4, le)); break;
        case 5: out.push(dv.getUint32(off + i * 8, le) / (dv.getUint32(off + i * 8 + 4, le) || 1)); break;
        case 10: out.push(dv.getInt32(off + i * 8, le) / (dv.getInt32(off + i * 8 + 4, le) || 1)); break;
        case 11: out.push(dv.getFloat32(off + i * 4, le)); break;
        case 12: out.push(dv.getFloat64(off + i * 8, le)); break;
        default: out.push(0);
      }
    }
    return out;
  }

  function lzwDecode(src, expected) {
    const out = new Uint8Array(expected + 4096);
    const prefix = new Int32Array(4096), suffix = new Uint8Array(4096);
    const len = new Int32Array(4096), first = new Uint8Array(4096);
    for (let i = 0; i < 256; i++) { prefix[i] = -1; suffix[i] = i; len[i] = 1; first[i] = i; }
    let next = 258, width = 9, bitPos = 0, old = -1, op = 0;
    const nbits = src.length * 8;
    const writeStr = (code) => {
      const L = len[code];
      if (op + L > out.length) return false;
      let p = op + L - 1, c = code;
      while (c !== -1) { out[p--] = suffix[c]; c = prefix[c]; }
      op += L;
      return true;
    };
    while (bitPos + width <= nbits && op < expected) {
      const b = bitPos >> 3, sh = bitPos & 7;
      const v = (((src[b] << 16) | ((src[b + 1] | 0) << 8) | (src[b + 2] | 0)) >>> (24 - sh - width)) & ((1 << width) - 1);
      bitPos += width;
      const code = v;
      if (code === 257) break;
      if (code === 256) { next = 258; width = 9; old = -1; continue; }
      if (old === -1) { out[op++] = code; old = code; continue; }
      let f;
      if (code < next) {
        if (!writeStr(code)) break;
        f = first[code];
      } else {
        if (!writeStr(old)) break;
        out[op++] = first[old];
        f = first[old];
      }
      if (next < 4096) {
        prefix[next] = old; suffix[next] = f; first[next] = first[old]; len[next] = len[old] + 1;
        next++;
      }
      if (next >= (1 << width) - 1 && width < 12) width++;
      old = code;
    }
    return out.subarray(0, Math.min(op, expected));
  }

  function packBitsDecode(src, expected) {
    const out = new Uint8Array(expected);
    let i = 0, op = 0;
    while (i < src.length && op < expected) {
      let n = src[i++];
      if (n > 127) n -= 256;
      if (n >= 0) { for (let k = 0; k <= n && op < expected; k++) out[op++] = src[i++]; }
      else if (n !== -128) { const b = src[i++]; for (let k = 0; k < 1 - n && op < expected; k++) out[op++] = b; }
    }
    return out;
  }

  async function inflate(src) {
    if (typeof DecompressionStream === 'undefined') throw new Error(G.L('浏览器不支持 Deflate 解压，请更新浏览器', 'This browser cannot decompress Deflate; please update it'));
    const stream = new Blob([src]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function decompress(comp, bytes, expected) {
    switch (comp) {
      case 1: return bytes;
      case 5: return lzwDecode(bytes, expected);
      case 8: case 32946: return inflate(bytes);
      case 32773: return packBitsDecode(bytes, expected);
      default: throw new Error(G.L('不支持的 TIFF 压缩方式: ' + comp + '（请从成像软件导出为未压缩或 LZW TIFF）', 'Unsupported TIFF compression: ' + comp + ' (export an uncompressed or LZW TIFF from the imaging software)'));
    }
  }

  // Undo horizontal differencing predictor on a decoded block (chunky layout)
  function undoPredictor(view, w, h, spp, bits, le) {
    if (bits === 8) {
      for (let y = 0; y < h; y++) {
        const r = y * w * spp;
        for (let i = spp; i < w * spp; i++) view[r + i] = (view[r + i] + view[r + i - spp]) & 0xff;
      }
    } else if (bits === 16) {
      const dv = new DataView(view.buffer, view.byteOffset, view.byteLength);
      for (let y = 0; y < h; y++) {
        const r = y * w * spp * 2;
        for (let i = spp; i < w * spp; i++) {
          const a = dv.getUint16(r + i * 2, le), p = dv.getUint16(r + (i - spp) * 2, le);
          dv.setUint16(r + i * 2, (a + p) & 0xffff, le);
        }
      }
    } else if (bits === 32) {
      const dv = new DataView(view.buffer, view.byteOffset, view.byteLength);
      for (let y = 0; y < h; y++) for (let i = spp; i < w * spp; i++) {
        const at = (y * w * spp + i) * 4;
        dv.setUint32(at, (dv.getUint32(at, le) + dv.getUint32(at - spp * 4, le)) >>> 0, le);
      }
    }
  }

  /* Palette (indexed) TIFF: pixel values are indices into a colour map (tag 320: all reds, then greens,
   * then blues, 0..65535). What the intensity is depends on the map:
   *  - grey map (R = G = B for every colour used): the map value itself;
   *  - false-colour map (a heat map: brightness rises or falls steadily with the index): the index is
   *    the measured signal, so it is used directly — taking the colour's brightness would bend it;
   *  - anything else is a real colour picture stored with a palette (a scanned Coomassie gel): its
   *    brightness, with colour statistics for telling a protein gel from a DNA gel. */
  function paletteLut(cmap, bits, vals) {
    const N = 1 << bits, R = cmap.slice(0, N), Gn = cmap.slice(N, 2 * N), B = cmap.slice(2 * N, 3 * N);
    const used = new Uint32Array(N);
    for (let i = 0; i < vals.length; i++) used[vals[i]]++;
    const ids = [];
    for (let i = 0; i < N; i++) if (used[i]) ids.push(i);
    const lut = new Float32Array(N);
    if (ids.every(i => R[i] === Gn[i] && R[i] === B[i])) {
      for (let i = 0; i < N; i++) lut[i] = R[i] / 65535;
      return { lut, colorStats: null, kind: 'grey' };
    }
    const Y = i => (0.299 * R[i] + 0.587 * Gn[i] + 0.114 * B[i]) / 65535;
    let up = 0, down = 0;
    for (let k = 1; k < ids.length; k++) { const d = Y(ids[k]) - Y(ids[k - 1]); if (d > 1e-3) up++; else if (d < -1e-3) down++; }
    const steps = up + down;
    if (ids.length >= 16 && steps && Math.min(up, down) <= steps * 0.03) {
      const rising = up >= down;
      for (let i = 0; i < N; i++) lut[i] = rising ? i / (N - 1) : 1 - i / (N - 1);
      return { lut, colorStats: null, kind: 'false-colour' };
    }
    for (let i = 0; i < N; i++) lut[i] = Y(i);
    let chroma = 0, blue = 0, cnt = 0;
    const step = Math.max(1, Math.floor(vals.length / 200000));
    for (let p = 0; p < vals.length; p += step) {
      const i = vals[p], r = R[i], g = Gn[i], b = B[i], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (mx > 0) chroma += (mx - mn) / mx;
      if (b > r * 1.15 && b > g * 1.08) blue++;
      cnt++;
    }
    return { lut, colorStats: cnt ? { chroma: chroma / cnt, blueFrac: blue / cnt } : null, kind: 'colour' };
  }

  async function decode(buffer) {
    const dv = new DataView(buffer);
    const { ifds, le } = readIFDs(dv);
    if (!ifds.length) throw new Error(G.L('TIFF 中没有图像', 'The TIFF contains no image'));
    // choose the largest page (skip thumbnails)
    let t = ifds[0], best = 0;
    for (const d of ifds) {
      const a = (d[256] ? d[256][0] : 0) * (d[257] ? d[257][0] : 0);
      if (a > best) { best = a; t = d; }
    }
    const w = t[256][0], h = t[257][0];
    const bitsArr = t[258] || [1];
    const bits = bitsArr[0];
    const spp = (t[277] || [1])[0];
    const comp = (t[259] || [1])[0];
    const photo = (t[262] || [1])[0];
    const planar = (t[284] || [1])[0];
    const predictor = (t[317] || [1])[0];
    const fmt = (t[339] || [1])[0]; // 1 uint, 2 int, 3 float
    if (![1, 2].includes(predictor) || (predictor === 2 && (![8, 16, 32].includes(bits) || ![1, 2].includes(fmt))))
      throw new Error(G.L('不支持的 TIFF Predictor / 位深 / 样本格式组合，请导出为无 Predictor 的 TIFF', 'Unsupported TIFF Predictor / bit depth / sample format combination; export TIFF without a predictor'));
    // 1/2/4-bit data (two-colour or 16-colour palettes, mostly) is packed several samples per byte
    const packed = bits < 8;
    if (![1, 2, 4, 8, 16, 32].includes(bits) || (packed && spp !== 1)) throw new Error(G.L('不支持的位深: ', 'Unsupported bit depth: ') + bits + ' bit');
    if (photo === 3 && (spp !== 1 || bits > 16 || !t[320] || t[320].length < 3 * (1 << bits)))
      throw new Error(G.L('这个调色板 TIFF 缺少颜色表，或格式不受支持；请从成像软件导出灰度 TIFF', 'This palette TIFF has no colour map or an unsupported layout; export a grey-scale TIFF from the imaging software'));
    const bps = bits / 8;
    const rowB = Math.ceil(w * bits / 8);   // bytes per image row of packed data
    const tiled = !!t[322];
    const total = new Uint8Array(packed ? rowB * h : w * h * spp * bps);
    const planes = planar === 2 ? spp : 1;
    const sppBlock = planar === 2 ? 1 : spp;

    if (!tiled) {
      const offs = t[273], counts = t[279];
      const rps = Math.min((t[278] || [h])[0], h);
      const stripsPerPlane = Math.ceil(h / rps);
      for (let s = 0; s < offs.length; s++) {
        const plane = Math.floor(s / stripsPerPlane);
        if (plane >= planes) break;
        const sy = (s % stripsPerPlane) * rps;
        const rows = Math.min(rps, h - sy);
        const expected = packed ? rows * rowB : rows * w * sppBlock * bps;
        const cnt = counts ? counts[s] : expected;
        let block = await decompress(comp, new Uint8Array(buffer, offs[s], Math.min(cnt, buffer.byteLength - offs[s])), expected);
        if (block === undefined) continue;
        block = new Uint8Array(block.buffer.slice(block.byteOffset, block.byteOffset + Math.min(block.byteLength, expected)));
        if (predictor === 2 && !packed) undoPredictor(block, w, rows, sppBlock, bits, le);
        const dst = packed ? sy * rowB : plane * w * h * bps + sy * w * sppBlock * bps;
        total.set(block.subarray(0, Math.min(block.length, total.length - dst)), dst);
      }
    } else {
      const tw = t[322][0], th = t[323][0];
      const offs = t[324], counts = t[325];
      const across = Math.ceil(w / tw), down = Math.ceil(h / th);
      const perPlane = across * down;
      for (let k = 0; k < offs.length; k++) {
        const plane = Math.floor(k / perPlane);
        if (plane >= planes) break;
        const idx = k % perPlane;
        const tx = (idx % across) * tw, ty = Math.floor(idx / across) * th;
        const rowBytes = packed ? Math.ceil(tw * bits / 8) : tw * sppBlock * bps;
        const expected = th * rowBytes;
        const cnt = counts ? counts[k] : expected;
        let block = await decompress(comp, new Uint8Array(buffer, offs[k], Math.min(cnt, Math.max(0, buffer.byteLength - offs[k]))), expected);
        if (block === undefined) continue;
        block = new Uint8Array(block.buffer.slice(block.byteOffset, block.byteOffset + Math.min(block.byteLength, expected)));
        if (predictor === 2 && !packed) undoPredictor(block, tw, th, sppBlock, bits, le);
        // tile widths are multiples of 16, so a packed tile starts on a byte boundary
        const copyW = packed ? Math.ceil(Math.min(tw, w - tx) * bits / 8) : Math.min(tw, w - tx) * sppBlock * bps;
        for (let r = 0; r < th && ty + r < h; r++) {
          const srcOff = r * rowBytes;
          if (srcOff >= block.length) break;
          const dst = packed ? (ty + r) * rowB + tx * bits / 8 : plane * w * h * bps + ((ty + r) * w + tx) * sppBlock * bps;
          const len = Math.min(copyW, block.length - srcOff, total.length - dst);
          if (len > 0) total.set(block.subarray(srcOff, srcOff + len), dst);
        }
      }
    }

    // Convert to grayscale float
    const n = w * h;
    const gray = new Float32Array(n);
    const tdv = new DataView(total.buffer);
    const xres = t[282] ? t[282][0] : 0;
    const unit = (t[296] || [2])[0];
    const dpi = unit === 3 ? xres * 2.54 : xres;

    // palette indices and packed 1/2/4-bit grey levels: integer sample values first, then intensities
    if (photo === 3 || packed) {
      const vals = new Uint16Array(n);
      if (packed) {
        const mask = (1 << bits) - 1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const bit = x * bits;
          vals[y * w + x] = (total[y * rowB + (bit >> 3)] >> (8 - bits - (bit & 7))) & mask;
        }
      } else if (bits === 8) vals.set(total.subarray(0, n));
      else for (let i = 0; i < n; i++) vals[i] = tdv.getUint16(i * 2, le);
      const warnings = [];
      let colorStats = null, rgb = null;
      if (photo === 3) {
        const pal = paletteLut(t[320], bits, vals);
        for (let i = 0; i < n; i++) gray[i] = pal.lut[vals[i]];
        colorStats = pal.colorStats;
        if (pal.kind !== 'grey') {
          rgb = new Uint8Array(n * 3);
          const N = 1 << bits;
          for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = Math.round(t[320][vals[i] + c * N] / 257);
        }
        warnings.push(pal.kind === 'false-colour'
          ? G.L('这是伪彩色调色板 TIFF：识别按颜色表序号计算灰度，显示可保留颜色。分析时建议使用成像仪导出的原始灰度 TIFF。', 'False-colour palette TIFF: detection uses palette-index grayscale; display can retain the colours. Use the original grayscale TIFF for analysis if available.')
          : G.L(`这是调色板 TIFF（${bits} 位）：识别使用灰度，彩色来源可保留原色。如有原始 16 位 TIFF，动态范围更大。`, `Palette TIFF (${bits}-bit): detection uses grayscale; colour sources can retain their colours. A raw 16-bit TIFF has more dynamic range.`));
      } else {
        const mx = (1 << bits) - 1;
        for (let i = 0; i < n; i++) gray[i] = photo === 0 ? 1 - vals[i] / mx : vals[i] / mx;
      }
      let actualMax = 0;
      for (let i = 0; i < n; i++) if (gray[i] > actualMax) actualMax = gray[i];
      return { width: w, height: h, data: gray, rgb, bits: photo === 3 ? Math.max(8, bits) : bits, spp, compression: comp, actualMax, colorStats, dpi, warnings };
    }
    const get = (byteIdx) => {
      if (bits === 8) return fmt === 2 ? tdv.getInt8(byteIdx) : total[byteIdx];
      if (bits === 16) return fmt === 2 ? tdv.getInt16(byteIdx, le) : tdv.getUint16(byteIdx, le);
      return fmt === 3 ? tdv.getFloat32(byteIdx, le) : (fmt === 2 ? tdv.getInt32(byteIdx, le) : tdv.getUint32(byteIdx, le));
    };
    const color = spp >= 3 && photo === 2;
    // Colour statistics, for telling a Coomassie gel from a DNA gel: mean saturation and the share of
    // pixels whose blue channel dominates. Kept only for colour images; grey images report null.
    let chromaSum = 0, blueDom = 0, colorSamples = 0;
    const stepC = Math.max(1, Math.floor(n / 200000));
    for (let i = 0; i < n; i++) {
      let v;
      if (color) {
        const a = planar === 2 ? [i * bps, (n + i) * bps, (2 * n + i) * bps]
          : [(i * spp) * bps, (i * spp + 1) * bps, (i * spp + 2) * bps];
        const r = get(a[0]), g = get(a[1]), b = get(a[2]);
        v = 0.299 * r + 0.587 * g + 0.114 * b;
        if (i % stepC === 0) {
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          if (mx > 0) chromaSum += (mx - mn) / mx;
          if (b > r * 1.15 && b > g * 1.08) blueDom++;
          colorSamples++;
        }
      } else {
        v = get((planar === 2 ? i : i * spp) * bps);
      }
      gray[i] = v;
    }
    const colorStats = color && colorSamples ? { chroma: chromaSum / colorSamples, blueFrac: blueDom / colorSamples } : null;
    let maxVal;
    if (fmt === 3) {
      maxVal = 0; for (let i = 0; i < n; i++) if (gray[i] > maxVal) maxVal = gray[i];
      maxVal = maxVal || 1;
    } else {
      maxVal = Math.pow(2, bits) - 1;
      // Some imagers store 12/14-bit data in 16-bit containers: honour MaxSampleValue if given
      if (t[281] && t[281][0] > 0 && t[281][0] < maxVal) maxVal = t[281][0];
    }
    let actualMax = 0;
    for (let i = 0; i < n; i++) {
      let v = gray[i] / maxVal;
      if (photo === 0) v = 1 - v;
      gray[i] = v;
      if (v > actualMax) actualMax = v;
    }
    // A separate 8-bit display buffer. Never replace the high-precision grayscale used by detection.
    // RGB TIFF values are interpreted as sRGB; source bytes (including higher precision/ICC) remain
    // available for original-file export. Alpha is composited onto white, not onto black.
    let rgb = null;
    const warnings = [];
    if (color) {
      let scale = maxVal;
      if (fmt === 3) {
        scale = 1;
        for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
          const v = get((planar === 2 ? c * n + i : i * spp + c) * bps);
          if (Number.isFinite(v) && v > scale) scale = v;
        }
      }
      const bytes = new Uint8Array(n * 3), alphaType = (t[338] || [0])[0];
      let chromatic = false;
      for (let i = 0; i < n; i++) {
        const sample = c => get((planar === 2 ? c * n + i : i * spp + c) * bps) / scale;
        const alpha = spp > 3 && (alphaType === 1 || alphaType === 2) ? get((planar === 2 ? 3 * n + i : i * spp + 3) * bps) / (fmt === 3 ? 1 : maxVal) : 1;
        const a = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 0;
        const vals = [sample(0), sample(1), sample(2)];
        if (a > 0 && (vals[0] !== vals[1] || vals[1] !== vals[2])) chromatic = true;
        for (let c = 0; c < 3; c++) {
          const v = (alphaType === 1 ? vals[c] : vals[c] * a) + 1 - a;
          bytes[i * 3 + c] = Math.round(Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0)) * 255);
        }
      }
      if (chromatic) rgb = bytes;
      if (rgb && t[34675]) warnings.push(G.L('此 TIFF 含 ICC 色彩配置：本工具按 sRGB 显示 RGB 数值，未应用该配置；颜色可能与色彩管理软件有差异。', 'This TIFF has an ICC profile. RGB values are displayed as sRGB without applying that profile; colour-managed software may look different.'));
    }
    return { width: w, height: h, data: gray, rgb, bits, spp, compression: comp, actualMax, colorStats, dpi, warnings };
  }

  // Decode PNG/JPG etc. via the browser
  function decodeBrowserImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        const n = c.width * c.height;
        const gray = new Float32Array(n);
        const rgb = new Uint8Array(n * 3); let chromatic = false;
        let mx = 0, chromaSum = 0, blueDom = 0, colorSamples = 0;
        const stepC = Math.max(1, Math.floor(n / 200000));
        for (let i = 0; i < n; i++) {
          const r0 = d[i * 4], g0 = d[i * 4 + 1], b0 = d[i * 4 + 2];
          const alpha = d[i * 4 + 3] / 255;
          const r = r0 * alpha + 255 * (1 - alpha);
          const g = g0 * alpha + 255 * (1 - alpha);
          const b = b0 * alpha + 255 * (1 - alpha);
          const v = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          gray[i] = v; if (v > mx) mx = v;
          if (alpha > 0 && (r0 !== g0 || g0 !== b0)) chromatic = true;
          rgb[i * 3] = Math.round(r);
          rgb[i * 3 + 1] = Math.round(g);
          rgb[i * 3 + 2] = Math.round(b);
          if (i % stepC === 0) {
            const mxc = Math.max(r, g, b), mnc = Math.min(r, g, b);
            if (mxc > 0) chromaSum += (mxc - mnc) / mxc;
            if (b > r * 1.15 && b > g * 1.08) blueDom++;
            colorSamples++;
          }
        }
        URL.revokeObjectURL(url);
        resolve({ width: c.width, height: c.height, data: gray, rgb: chromatic ? rgb : null, bits: 8, spp: 3, compression: 0, actualMax: mx, dpi: 0,
          colorStats: colorSamples ? { chroma: chromaSum / colorSamples, blueFrac: blueDom / colorSamples } : null });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(G.L('无法读取该图片', 'Cannot read this image'))); };
      img.src = url;
    });
  }

  async function loadFile(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith('.tif') || name.endsWith('.tiff')) {
      return decode(await file.arrayBuffer());
    }
    return decodeBrowserImage(file);
  }

  // decode raw file bytes, whatever the format; notes lossy conversions in .warnings
  async function decodeBuffer(buffer, name) {
    const b = new Uint8Array(buffer, 0, Math.min(32, buffer.byteLength));
    const isTiff = (b[0] === 0x49 && b[1] === 0x49 && b[2] === 42) || (b[0] === 0x4d && b[1] === 0x4d && b[3] === 42);
    if (isTiff) { const r = await decode(buffer); r.warnings = r.warnings || []; return r; }
    const r = await decodeBrowserImage(new File([buffer], name || 'image'));
    r.warnings = [];
    const isPng = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
    if (isPng && b[24] === 16) r.warnings.push(G.L('这是 16 位 PNG，浏览器只能按 8 位读取，动态范围已降低。建议改用 16 位 TIFF。', 'This is a 16-bit PNG; browsers read it as 8-bit, so dynamic range is reduced. A 16-bit TIFF is better.'));
    else if (!isPng || b[24] < 16) r.warnings.push(G.L('非 TIFF 图像按 8 位处理；如有原始 16 位 TIFF，建议用 TIFF。', 'Non-TIFF images are handled as 8-bit; use the raw 16-bit TIFF if you have it.'));
    return r;
  }

  G.TIFF = { decode, loadFile, decodeBuffer, _lzwDecode: lzwDecode };
})(window);


/* js/colour.js */
/* Original-colour display only. Detection continues to use TIFF.data / Engine's grayscale pipeline.
 * Geometry follows Engine.rotate: same canvas size, centre, inverse rotation and clamped edges.
 * No channel-specific contrast, gamma, inversion, synthetic colouring or network dependencies. */
(function(G) {
  'use strict';
  function mapper(w,h,deg) {
    const a=-deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a),cx=(w-1)/2,cy=(h-1)/2;
    return (x,y)=>({x:Math.max(0,Math.min(Math.max(0,w-1.001),c*(x-cx)-s*(y-cy)+cx)),y:Math.max(0,Math.min(Math.max(0,h-1.001),s*(x-cx)+c*(y-cy)+cy))});
  }
  function toImageData(rgb,w,h,deg) {
    const out=new ImageData(w,h),d=out.data,n=w*h;
    if(!deg){for(let i=0;i<n;i++){d[i*4]=rgb[i*3];d[i*4+1]=rgb[i*3+1];d[i*4+2]=rgb[i*3+2];d[i*4+3]=255;}return out;}
    const point=mapper(w,h,deg);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const p=point(x,y),x0=Math.floor(p.x),y0=Math.floor(p.y),x1=Math.min(w-1,x0+1),y1=Math.min(h-1,y0+1),fx=p.x-x0,fy=p.y-y0;
      const a=(y0*w+x0)*3,b=(y0*w+x1)*3,c=(y1*w+x0)*3,e=(y1*w+x1)*3,j=(y*w+x)*4;
      for(let k=0;k<3;k++)d[j+k]=Math.round((rgb[a+k]*(1-fx)+rgb[b+k]*fx)*(1-fy)+(rgb[c+k]*(1-fx)+rgb[e+k]*fx)*fy);
      d[j+3]=255;
    }
    return out;
  }
  // Background colour for contrast of annotation frames/dividers, sampled inside the displayed crop.
  function isDark(rgb,w,h,crop,deg) {
    const point=mapper(w,h,deg),hist=new Uint32Array(256),step=Math.max(1,Math.ceil(Math.sqrt(crop.w*crop.h/10000)));let n=0;
    for(let y=crop.y;y<crop.y+crop.h;y+=step)for(let x=crop.x;x<crop.x+crop.w;x+=step){
      const p=point(x,y),i=(Math.round(p.y)*w+Math.round(p.x))*3;
      hist[Math.round(.299*rgb[i]+.587*rgb[i+1]+.114*rgb[i+2])]++;n++;
    }
    let sum=0;for(let i=0;i<256;i++){sum+=hist[i];if(sum>=n/2)return i<128;}return false;
  }
  function thumbnail(rgb,w,h,maxDim) {
    const scale=Math.min(1,maxDim/Math.max(w,h)),cw=Math.max(1,Math.round(w*scale)),ch=Math.max(1,Math.round(h*scale)),id=new ImageData(cw,ch);
    for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
      const i=(Math.min(h-1,Math.floor(y/scale))*w+Math.min(w-1,Math.floor(x/scale)))*3,j=(y*cw+x)*4;
      id.data[j]=rgb[i];id.data[j+1]=rgb[i+1];id.data[j+2]=rgb[i+2];id.data[j+3]=255;
    }
    return id;
  }
  G.Colour={toImageData,isDark,thumbnail};
})(window);


/* js/ladder-cache.js */
/* Small, independent marker catalogue. Keep a synchronous local copy and a transactional
 * IndexedDB backup; never report durable storage when both writes have failed. */
(function(G){
  'use strict';
  const KEY='gelfig.markerLibrary.v1',CUSTOM='gelfig.customLadders',FAV='gelfig.favLadders';
  const empty=()=>({version:1,custom:[],favorites:[],updatedAt:0});
  let data=empty(),normalize,dbPromise,ready,working=null,ops=[],localSaved=false,status='loading';
  const copy=x=>JSON.parse(JSON.stringify(x));
  const newer=(a,b)=>b&&(!a||b.updatedAt>a.updatedAt)?b:a;
  function announce(next){status=next;G.dispatchEvent(new Event('gelfigure-ladders'));}
  function readLocal(){
    try{
      const raw=G.localStorage.getItem(KEY);if(raw){try{const v=normalize(JSON.parse(raw));if(v)return v;}catch(_){}}
      const custom=G.localStorage.getItem(CUSTOM),favorites=G.localStorage.getItem(FAV);
      return custom||favorites?normalize({version:1,custom:JSON.parse(custom||'[]'),favorites:JSON.parse(favorites||'[]'),updatedAt:0}):null;
    }catch(_){return null;}
  }
  function writeLocal(){
    try{G.localStorage.setItem(KEY,JSON.stringify(data));return true;}catch(_){return false;}
  }
  function apply(base,changes){
    const out=copy(base||empty());
    changes.forEach(op=>{
      if(op.type==='put'){out.custom=out.custom.filter(l=>l.id!==op.ladder.id);out.custom.push(copy(op.ladder));}
      else if(op.type==='remove'){out.custom=out.custom.filter(l=>l.id!==op.id);out.favorites=out.favorites.filter(id=>id!==op.id);}
      else if(op.type==='favorites')out.favorites=op.ids.slice();
      else if(op.type==='favorite')out.favorites=op.on?[...new Set(out.favorites.concat(op.id))]:out.favorites.filter(id=>id!==op.id);
    });
    out.updatedAt=Math.max(Date.now(),(base?.updatedAt||0)+1);return out;
  }
  function database(){
    if(!dbPromise){
      dbPromise=new Promise((resolve,reject)=>{
        let rq,done=false;
        const fail=e=>{if(done)return;done=true;clearTimeout(timer);reject(e);};
        const timer=setTimeout(()=>fail(new Error('Marker cache timeout')),2500);
        try{rq=G.indexedDB.open('gelfigure-markers',1);}catch(e){fail(e);return;}
        rq.onupgradeneeded=()=>{if(!rq.result.objectStoreNames.contains('library'))rq.result.createObjectStore('library');};
        rq.onerror=rq.onblocked=()=>fail(rq.error||new Error('Marker cache blocked'));
        rq.onsuccess=()=>{if(done){rq.result.close();return;}done=true;clearTimeout(timer);const db=rq.result;db.onversionchange=()=>{db.close();dbPromise=null;};resolve(db);};
      });
      dbPromise.catch(()=>{dbPromise=null;});
    }return dbPromise;
  }
  async function transact(changes,seed){
    const db=await database();return new Promise((resolve,reject)=>{
      const tx=db.transaction('library',changes?'readwrite':'readonly'),st=tx.objectStore('library');let result,error;
      const timer=setTimeout(()=>{error=new Error('Marker cache transaction timeout');try{tx.abort();}catch(_){}reject(error);},2500);
      tx.oncomplete=()=>{clearTimeout(timer);resolve(result);};
      tx.onabort=tx.onerror=()=>{clearTimeout(timer);reject(error||tx.error||new Error('Marker cache write failed'));};
      const rq=st.get('catalog');rq.onsuccess=()=>{
        try{const saved=normalize(rq.result);result=changes?apply(saved||seed,changes):saved;if(changes)st.put(result,'catalog');}
        catch(e){error=e;tx.abort();}
      };
    });
  }
  function start(clean){
    normalize=clean;const initial=readLocal();data=initial||empty();localSaved=!!initial;
    ready=(async()=>{
      let saved=null,available=false;
      try{saved=await transact();available=true;}catch(_){}
      const local=readLocal(),base=newer(saved,initial);
      // Migrate a legacy/newer local snapshot before replaying edits made during startup.
      const chosen=newer(base,local),migration=[];
      if(chosen&&chosen!==saved){
        (saved?.custom||[]).filter(l=>!chosen.custom.some(c=>c.id===l.id)).forEach(l=>migration.push({type:'remove',id:l.id}));
        chosen.custom.forEach(l=>migration.push({type:'put',ladder:l}));migration.push({type:'favorites',ids:chosen.favorites});
      }
      ops=migration.concat(ops);data=apply(saved||empty(),ops);
      localSaved=writeLocal();announce(localSaved||saved&&!ops.length?'saved':available?'saving':'memory');
    })();
    ready.then(()=>flush());return ready;
  }
  function change(op){
    data=apply(newer(data,readLocal()),ops.concat(op));ops.push(copy(op));localSaved=writeLocal();
    announce(localSaved?'saved':'saving');flush();
  }
  async function flush(){
    await ready;if(working)return working;
    working=(async()=>{
      // Read/modify/write is one transaction so independent tabs cannot lose each other's additions.
      do{
        const batch=ops.splice(0),seed=copy(data);let saved=null;
        try{saved=await transact(batch,seed);}catch(_){}
        if(saved){data=ops.length?apply(saved,ops):saved;localSaved=writeLocal();}
        else ops=batch.concat(ops); // retain failed writes for a later retry
        announce(localSaved||saved&&!ops.length?'saved':saved?'saving':'memory');
        if(!saved)break;
      }while(ops.length);
      return status==='saved';
    })();
    try{return await working;}finally{working=null;}
  }
  // Use the latest same-origin copy when another tab changes the catalogue; don't overwrite edits.
  G.addEventListener('storage',e=>{if(e.key===KEY&&!ops.length&&!working){const next=readLocal();if(next&&next.updatedAt>data.updatedAt){data=next;localSaved=true;announce('saved');}}});
  G.LadderCache={start,change,flush,get data(){return data;},get status(){return status;}};
})(window);


/* js/ladders.js */
/* Ladder presets for both gel types. Sizes largest -> smallest, as visible bands:
 * DNA ladders in bp, protein ladders in kDa (apparent molecular weight of the prestained bands).
 * ref = reference (brighter / indicator) bands.
 * Verified against manufacturer datasheets (2026-10). Sources: docs/ladders.md.
 * Never add a ladder without one.
 */
(function (G) {
  'use strict';
  const DNA = [
    { id: 'gr1kb', name: 'Thermo GeneRuler 1 kb (SM0311)', sizes: [10000, 8000, 6000, 5000, 4000, 3500, 3000, 2500, 2000, 1500, 1000, 750, 500, 250], ref: [6000, 3000, 1000] },
    { id: 'gr1kbplus', name: 'Thermo GeneRuler 1 kb Plus (SM1331)', sizes: [20000, 10000, 7000, 5000, 4000, 3000, 2000, 1500, 1000, 700, 500, 400, 300, 200, 75], ref: [5000, 1500, 500] },
    { id: 'gr100plus', name: 'Thermo GeneRuler 100 bp Plus (SM0321)', sizes: [3000, 2000, 1500, 1200, 1000, 900, 800, 700, 600, 500, 400, 300, 200, 100], ref: [1000, 500] },
    { id: 'gr100', name: 'Thermo GeneRuler 100 bp (SM0241)', sizes: [1000, 900, 800, 700, 600, 500, 400, 300, 200, 100], ref: [500] },
    { id: 'gr50', name: 'Thermo GeneRuler 50 bp (SM0371)', sizes: [1000, 900, 800, 700, 600, 500, 400, 300, 250, 200, 150, 100, 50], ref: [500, 250] },
    { id: 'grmix', name: 'Thermo GeneRuler DNA Ladder Mix (SM0331)', sizes: [10000, 8000, 6000, 5000, 4000, 3500, 3000, 2500, 2000, 1500, 1200, 1000, 900, 800, 700, 600, 500, 400, 300, 200, 100], ref: [3000, 1000, 500] },
    { id: 'grlow', name: 'Thermo GeneRuler Low Range (SM1191)', sizes: [700, 500, 400, 300, 200, 150, 100, 75, 50, 25], ref: [300, 100] },
    { id: 'grulow', name: 'Thermo GeneRuler Ultra Low Range (SM1211)', sizes: [300, 200, 150, 100, 75, 50, 35, 25, 20, 15, 10], ref: [50] },
    { id: 'grexpress', name: 'Thermo GeneRuler Express (SM1553)', sizes: [5000, 3000, 2000, 1500, 1000, 750, 500, 300, 100], ref: [1500, 500] },
    { id: 'neb1kb', name: 'NEB 1 kb DNA Ladder (N3232)', sizes: [10000, 8000, 6000, 5000, 4000, 3000, 2000, 1500, 1000, 500], ref: [3000] },
    { id: 'neb100', name: 'NEB 100 bp DNA Ladder (N3231)', sizes: [1517, 1200, 1000, 900, 800, 700, 600, 500, 400, 300, 200, 100], ref: [1000, 500] },
    { id: 'neb1kbplus', name: 'NEB 1 kb Plus DNA Ladder (N3200)', sizes: [10000, 8000, 6000, 5000, 4000, 3000, 2000, 1500, 1200, 1000, 900, 800, 700, 600, 500, 400, 300, 200, 100], ref: [3000, 1000, 500] },
    { id: 'dl2000', name: 'Takara DL2000 (3427A)', sizes: [2000, 1000, 750, 500, 250, 100], ref: [750] },
    { id: 'dl5000', name: 'Takara DL5000 (3428A)', sizes: [5000, 3000, 2000, 1500, 1000, 750, 500, 250, 100], ref: [1000] },
    { id: 'dl15000', name: 'Takara DL15000 (3582A)', sizes: [15000, 10000, 7500, 5000, 2500, 1000, 250], ref: [] },
    { id: 'trans2k', name: 'TransGen Trans2K (BM101)', sizes: [2000, 1000, 750, 500, 250, 100], ref: [750] },
    { id: 'trans2kplus', name: 'TransGen Trans2K Plus (BM111)', sizes: [5000, 3000, 2000, 1000, 750, 500, 250, 100], ref: [750] },
    { id: 'trans2kplus2', name: 'TransGen Trans2K Plus II (BM121)', sizes: [8000, 5000, 3000, 2000, 1000, 750, 500, 250, 100], ref: [750] },
    { id: 'trans5k', name: 'TransGen Trans5K', sizes: [5000, 3000, 2000, 1500, 1000, 800, 500, 300], ref: [1500] },
    { id: 'trans15k', name: 'TransGen Trans15K (BM161)', sizes: [15000, 10000, 7500, 5000, 3000, 1500, 1000, 500], ref: [5000] },
    { id: 'tiangen2000', name: 'Tiangen Marker D2000 (MD114)', sizes: [2000, 1000, 750, 500, 250, 100], ref: [750] },
    { id: 'yeasen1kb', name: 'Yeasen GoldBand 1 kb (10510ES)', sizes: [12000, 8000, 6000, 5000, 4000, 3000, 2500, 2000, 1500, 1000, 750, 500, 250], ref: [4000, 1500] },
    { id: 'yeasen100plus', name: 'Yeasen GoldBand 100 bp Plus (10516ES)', sizes: [3000, 2000, 1500, 1200, 1000, 900, 800, 700, 600, 500, 400, 300, 200, 100], ref: [1200, 500] }
  ].map(l => Object.assign({ kind: 'dna' }, l));

  /* Protein ladders: kDa as the manufacturer prints them. Prestained sizes are apparent molecular
   * weights calibrated in a Tris-glycine Laemmli system; they shift with gel percentage and buffer,
   * so a size read off a prestained ladder is an estimate (stated in the pre-flight check). */
  /* Sizes are the Tris-glycine (Laemmli) values unless the name says otherwise; several markers read
   * differently on Bis-Tris (NuPAGE) or Tricine gels. ref = the coloured / brighter indicator bands. */
  const PROTEIN = [
    // Bio-Rad (161-0374, -0373, -0375 and -0363 share one size list)
    { id: 'biorad_dual', name: 'Bio-Rad Precision Plus Dual Color (161-0374)', sizes: [250, 150, 100, 75, 50, 37, 25, 20, 15, 10], ref: [75, 25] },
    { id: 'biorad_allblue', name: 'Bio-Rad Precision Plus All Blue (161-0373)', sizes: [250, 150, 100, 75, 50, 37, 25, 20, 15, 10], ref: [75, 50, 25] },
    { id: 'biorad_kaleido', name: 'Bio-Rad Precision Plus Kaleidoscope (161-0375)', sizes: [250, 150, 100, 75, 50, 37, 25, 20, 15, 10], ref: [150, 75, 37, 25, 10] },
    { id: 'biorad_unstained', name: 'Bio-Rad Precision Plus Unstained (161-0363)', sizes: [250, 150, 100, 75, 50, 37, 25, 20, 15, 10], ref: [75, 50, 25] },
    { id: 'biorad_dualxtra', name: 'Bio-Rad Precision Plus Dual Xtra (161-0377)', sizes: [250, 150, 100, 75, 50, 37, 25, 20, 15, 10, 5, 2], ref: [75, 25, 2] },
    // Thermo / Invitrogen
    { id: 'thermo_26616', name: 'Thermo PageRuler Prestained 10–180 kDa (26616)', sizes: [180, 130, 100, 70, 55, 40, 35, 25, 15, 10], ref: [70, 25, 10] },
    { id: 'thermo_26619', name: 'Thermo PageRuler Plus Prestained 10–250 kDa (26619)', sizes: [250, 130, 100, 70, 55, 35, 25, 15, 10], ref: [70, 25, 10] },
    { id: 'thermo_26614', name: 'Thermo PageRuler Unstained 10–200 kDa (26614)', sizes: [200, 150, 120, 100, 85, 70, 60, 50, 40, 30, 25, 20, 15, 10], ref: [50] },
    // seven purified proteins on an 8–16 % Tris-glycine gel; no band is marked as an indicator (MAN0011769)
    { id: 'thermo_26610', name: 'Thermo Pierce Unstained Protein MW Marker 14.4–116 kDa (26610)', sizes: [116, 66.2, 45, 35, 25, 18.4, 14.4], ref: [] },
    { id: 'thermo_26632', name: 'Thermo PageRuler Unstained Low Range 3.4–100 kDa (26632, Tricine)', sizes: [100, 30, 25, 20, 15, 10, 5, 3.4], ref: [25] },
    { id: 'thermo_26634', name: 'Thermo Spectra Multicolor Broad Range (26634)', sizes: [260, 140, 100, 70, 50, 40, 35, 25, 15, 10], ref: [260, 70, 50, 40, 10] },
    { id: 'thermo_26625', name: 'Thermo Spectra Multicolor High Range (26625)', sizes: [300, 250, 180, 130, 100, 70, 50, 40], ref: [300, 70, 50] },
    { id: 'thermo_26628', name: 'Thermo Spectra Multicolor Low Range (26628, Tricine)', sizes: [40, 25, 15, 10, 4.6, 1.7], ref: [40, 10] },
    { id: 'novex_lc5800', name: 'Invitrogen Novex Sharp Pre-stained (LC5800)', sizes: [260, 160, 110, 80, 60, 50, 40, 30, 20, 15, 10, 3.5], ref: [] },
    { id: 'seeblue_lc5925', name: 'Invitrogen SeeBlue Plus2 (LC5925, Tris-glycine values)', sizes: [250, 148, 98, 64, 50, 36, 22, 16, 6, 4], ref: [] },
    // NEB, Abcam, GenScript
    { id: 'neb_p7719', name: 'NEB Color Prestained Broad Range (P7719)', sizes: [250, 180, 130, 95, 72, 55, 43, 34, 26, 17, 10], ref: [72, 26] },
    { id: 'neb_p7717', name: 'NEB Unstained Broad Range (P7717)', sizes: [200, 150, 100, 85, 70, 60, 50, 40, 30, 25, 20, 15, 10], ref: [] },
    { id: 'abcam_ab116028', name: 'Abcam Prestained Broad Range (ab116028, Tris-glycine values)', sizes: [245, 180, 135, 100, 75, 63, 48, 35, 25, 20, 17, 11], ref: [75, 25] },
    { id: 'genscript_m00624', name: 'GenScript Broad Multi Color (M00624)', sizes: [270, 175, 130, 95, 65, 50, 35, 30, 15, 10], ref: [270, 50, 30] },
    // Chinese vendors
    { id: 'yeasen_p180', name: 'Yeasen GoldBand Plus 3-color 10–180 kDa (26616ES)', sizes: [180, 130, 100, 70, 55, 40, 35, 25, 15, 10], ref: [70, 25, 10] },
    { id: 'epizyme_wj101', name: 'Epizyme 15–150 kDa (WJ101)', sizes: [150, 100, 70, 50, 40, 35, 25, 20, 15], ref: [70, 25] },
    { id: 'epizyme_wj102', name: 'Epizyme Two-color 10–250 kDa (WJ102)', sizes: [250, 150, 100, 70, 50, 40, 35, 25, 20, 15, 10], ref: [70, 25] },
    { id: 'epizyme_wj103', name: 'Epizyme Three-color 10–250 kDa (WJ103)', sizes: [250, 150, 100, 70, 50, 40, 35, 25, 20, 15, 10], ref: [70, 25] },
    { id: 'epizyme_wj106', name: 'Epizyme NIR 10–250 kDa (WJ106)', sizes: [250, 150, 100, 70, 50, 40, 35, 25, 20, 15, 10], ref: [70, 25] },
    { id: 'epizyme_wj107', name: 'Epizyme Three-color 10–180 kDa (WJ107)', sizes: [180, 130, 100, 70, 55, 40, 35, 25, 15, 10], ref: [70, 10] },
    { id: 'beyotime_p0068', name: 'Beyotime Prestained 10–180 kDa (P0068/P0069)', sizes: [180, 130, 95, 72, 55, 43, 34, 26, 17, 10], ref: [72, 10] },
    { id: 'beyotime_p0071', name: 'Beyotime BeyoColor 6.5–270 kDa (P0071/P0072)', sizes: [270, 175, 130, 95, 66, 52, 37, 30, 16, 6.5], ref: [270, 52, 30] },
    { id: 'beyotime_p0075', name: 'Beyotime BeyoColor 10–170 kDa (P0075/P0076/P0077)', sizes: [170, 130, 100, 70, 55, 45, 35, 25, 15, 10], ref: [70, 15] },
    { id: 'beyotime_p0776', name: 'Beyotime BeyoColor 10–250 kDa (P0776)', sizes: [250, 130, 100, 70, 50, 40, 30, 25, 20, 15, 10], ref: [70, 25] },
    { id: 'beyotime_p0773', name: 'Beyotime BeyoColor 8–180 kDa (P0773)', sizes: [180, 130, 100, 70, 55, 43, 33, 25, 17, 8], ref: [70, 8] },
    { id: 'beyotime_p0779', name: 'Beyotime BeyoColor 25–300 kDa (P0779)', sizes: [300, 250, 200, 160, 130, 100, 70, 45, 25], ref: [70, 25] },
    { id: 'beyotime_p0771', name: 'Beyotime BeyoColor 2.7–40 kDa (P0771, Tricine)', sizes: [40, 30, 25, 20, 15, 10, 6.5, 4.2, 2.7], ref: [40, 10] },
    { id: 'beyotime_p0060', name: 'Beyotime Unstained 10–150 kDa (P0060)', sizes: [150, 95, 80, 66, 52, 42, 35, 25, 15, 10], ref: [] },
    { id: 'beyotime_p0063', name: 'Beyotime Unstained 10–200 kDa (P0063)', sizes: [200, 150, 120, 100, 85, 70, 60, 50, 40, 30, 25, 20, 15, 10], ref: [50] },
    { id: 'transgen_dm111', name: 'TransGen Blue Plus II (DM111)', sizes: [120, 100, 70, 50, 40, 30, 25, 14], ref: [120, 50, 14] },
    { id: 'transgen_dm141', name: 'TransGen Blue Plus V (DM141)', sizes: [190, 140, 95, 70, 55, 43, 33, 26, 20, 15, 10], ref: [70, 20] },
    { id: 'transgen_dm151', name: 'TransGen Blue Plus VI (DM151)', sizes: [250, 130, 100, 72, 50, 40, 30, 25, 20, 15, 10], ref: [72, 25] },
    { id: 'transgen_dr201', name: 'TransGen ProteinRuler II unstained (DR201)', sizes: [120, 100, 80, 60, 50, 40, 30, 20, 12], ref: [50] },
    { id: 'solarbio_pr1910', name: 'Solarbio Rainbow 180 (PR1910)', sizes: [180, 135, 100, 75, 63, 48, 35, 25, 17, 11], ref: [75, 25] },
    { id: 'solarbio_pr1920', name: 'Solarbio Rainbow 245 (PR1920)', sizes: [245, 180, 135, 100, 75, 63, 48, 35, 25, 20, 17, 11], ref: [75, 25] },
    { id: 'sangon_c610110', name: 'Sangon RealBand Marker II (C610110)', sizes: [180, 130, 95, 72, 52, 41, 31, 25, 17, 10], ref: [72, 10] },
    { id: 'sangon_c610210', name: 'Sangon RealBand Two-color 10–250 kDa (C610210)', sizes: [250, 150, 100, 70, 50, 40, 35, 25, 20, 15, 10], ref: [70, 25] }
  ].map(l => Object.assign({ kind: 'protein' }, l));

  const L = DNA.concat(PROTEIN);
  const BY_ID = new Map(L.map(l => [l.id, l]));

  function kindOf(l) { return (l && l.kind) === 'protein' ? 'protein' : 'dna'; }
  const unitOf = (l) => (kindOf(l) === 'protein' ? 'kDa' : 'bp');
  const unitOfKind = k => (k === 'protein' ? 'kDa' : 'bp');

  function cleanDef(l){
    if(!l||typeof l.id!=='string'||!/^[-\w.:]{1,120}$/.test(l.id)||BY_ID.has(l.id)||typeof l.name!=='string'||!l.name.trim()||l.name.length>200||!Array.isArray(l.sizes)||l.sizes.length>100)return null;
    if(l.sizes.some(v=>typeof v!=='number'||!Number.isFinite(v)||v<=0||v>1e9))return null;
    const sizes=[...new Set(l.sizes)].sort((a,b)=>b-a);if(sizes.length<2)return null;
    return {id:l.id,name:l.name.trim(),sizes,ref:Array.isArray(l.ref)?[...new Set(l.ref)].filter(v=>sizes.includes(v)):[],kind:kindOf(l),custom:true};
  }
  function cleanLibrary(v){
    if(!v||v.version!==1||!Array.isArray(v.custom)||!Array.isArray(v.favorites))return null;
    const custom=v.custom.map(cleanDef);if(custom.some(l=>!l)||new Set(custom.map(l=>l.id)).size!==custom.length)return null;
    const ids=new Set([...BY_ID.keys(),...custom.map(l=>l.id)]);
    return {version:1,custom,favorites:[...new Set(v.favorites)].filter(id=>ids.has(id)),updatedAt:Number.isFinite(v.updatedAt)&&v.updatedAt>=0?v.updatedAt:0};
  }
  const cache=G.LadderCache,ready=cache.start(cleanLibrary);
  const loadCustom=()=>cache.data.custom;
  const newId=()=> 'custom_'+(G.crypto?.randomUUID?G.crypto.randomUUID():Date.now().toString(36)+'_'+Math.random().toString(36).slice(2));
  const sameDef=(a,b)=>kindOf(a)===kindOf(b)&&a.name===b.name&&JSON.stringify(a.sizes)===JSON.stringify(b.sizes)&&JSON.stringify(a.ref||[])===JSON.stringify(b.ref||[]);
  function saveCustom(name, sizes, kind) {
    const lad=cleanDef({id:newId(),name,sizes,kind,ref:[]});
    if(!lad)throw new Error(G.L('请输入名称和至少 2 个不同的有效条带大小','Enter a name and at least 2 distinct valid band sizes'));
    const same=loadCustom().find(l=>sameDef(l,lad));if(same)return same;
    // Adding a new definition must not silently delete another gel type or break old projects.
    const base=lad.name;let n=2;while(loadCustom().some(l=>kindOf(l)===lad.kind&&l.name===lad.name))lad.name=base+' ('+(n++)+')';
    cache.change({type:'put',ladder:lad});
    return lad;
  }
  // register a ladder definition carried by a template / project (keeps its id); true if it was new
  function importDef(def) {
    if (!def || get(def.id)) return false;
    const lad=cleanDef({...def,name:def.name||def.id});if(!lad)return false;
    cache.change({type:'put',ladder:lad});
    return true;
  }
  function removeCustom(id) {
    cache.change({type:'remove',id});
  }
  // all(kind): only that gel type; no argument: everything
  function all(kind) { const l = L.concat(loadCustom()); return kind ? l.filter(x => kindOf(x) === kind) : l; }
  function get(id) { return BY_ID.get(id) || loadCustom().find(l => l.id === id); }
  // portable definitions of the custom ladders among `ids` (built-ins never need to travel)
  function defsFor(ids) { return [...new Set(ids)].map(get).filter(l => l && l.custom).map(l => ({ id: l.id, name: l.name, sizes: l.sizes, ref: l.ref || [], kind: kindOf(l) })); }

  // "my ladders": ordered favourites, built-in and custom alike
  function favorites() {
    return cache.data.favorites.filter(id=>get(id));
  }
  function setFavorites(ids) { cache.change({type:'favorites',ids:[...new Set(ids)].filter(id=>get(id))}); }
  function isFavorite(id) { return favorites().includes(id); }
  function toggleFavorite(id) {
    if(!get(id))return false;cache.change({type:'favorite',id,on:!isFavorite(id)});
    return isFavorite(id);
  }
  // favourites first (in their order), then the rest; optionally restricted to one gel type
  function ordered(kind) {
    const f = favorites().map(get).filter(l => l && (!kind || kindOf(l) === kind));
    return f.concat(all(kind).filter(l => !f.some(x => x.id === l.id)));
  }
  function favoritesOf(kind) { return favorites().map(get).filter(l => l && kindOf(l) === kind); }
  function backup(){return {gelfigureMarkerLibrary:1,version:1,custom:defsFor(loadCustom().map(l=>l.id)),favorites:favorites()};}
  function importLibrary(value){
    const v=value?.gelfigureMarkerLibrary===1&&cleanLibrary(value);
    if(!v)throw new Error(G.L('不是有效的 GelFigure Marker 库文件','Not a valid GelFigure marker library file'));
    const remap=new Map();let count=0;
    v.custom.forEach(def=>{
      const same=loadCustom().find(l=>sameDef(l,def));if(same){remap.set(def.id,same.id);return;}
      const lad={...def,id:get(def.id)?newId():def.id};cache.change({type:'put',ladder:lad});remap.set(def.id,lad.id);count++;
    });
    v.favorites.map(id=>remap.get(id)||id).forEach(id=>{if(get(id))cache.change({type:'favorite',id,on:true});});
    return count;
  }

  // number formatting by unit; v is the size in the unit's own base (bp for DNA, kDa for protein).
  // 'bp' / 'kb' / 'kDa' are bare numbers: the unit goes in the column header ("(bp)").
  // '-inline' variants repeat the unit after every number ("5000 bp", "5 kb", "55 kDa"), which is
  // how many hand-written marker lists are labelled; those suppress the header.
  const INLINE_UNITS = ['bp-inline', 'kb-inline', 'kDa-inline'];
  const isInlineUnit = unit => INLINE_UNITS.includes(unit);
  const proteinNumber = v => (v >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);
  const kbNumber = v => (Math.round(v / 100) / 10).toString();
  function fmt(v, unit) {
    if (unit === 'none') return String(v);
    const k = unit === 'kDa' || unit === 'kDa-inline' ? 'kDa' : (unit === 'kb' || unit === 'kb-inline' ? 'kb' : 'bp');
    if (k === 'kDa') return proteinNumber(v) + (unit === 'kDa-inline' ? ' kDa' : '');
    if (k === 'kb') return kbNumber(v) + (unit === 'kb-inline' ? ' kb' : '');
    if (unit === 'bp-inline') return v + ' bp';
    if (unit === 'auto') return v >= 1000 ? (Math.round(v / 10) / 100) + ' kb' : v + ' bp';
    return String(v);
  }

  /* Band-size entry as people actually write it: "5000bp, 3000bp", "5 kb / 1.5kb", "100 kDa".
   * Units may be attached or spaced; kb is converted to bp for storage. With no unit at all the
   * gel's own base unit is assumed. Mistakes are reported in words rather than saved as NaN. */
  function parseSizes(text, defaultKind) {
    const raw = String(text == null ? '' : text).trim();
    if (!raw) throw new Error(G.L('请输入条带大小，例如 5000bp, 3000bp', 'Enter band sizes, e.g. 5000bp, 3000bp'));
    const chunks = raw.split(/[,，;；、+\n\/／|]+/).map(t => t.trim()).filter(Boolean);
    // Join only a recognised unit to its preceding number; bare runs remain separate sizes.
    const tokens = [];
    for (const ch of chunks) {
      const words = ch.split(/\s+/).filter(Boolean);
      for (let i = 0; i < words.length; i++) {
        if (/^[0-9]*\.?[0-9]+$/.test(words[i]) && /^(kbp|kb|bp|kda|kd|da|k)$/i.test(words[i + 1] || '')) tokens.push(words[i] + words[++i]);
        else tokens.push(words[i]);
      }
    }
    const nums = [], bad = [];
    for (const tok of tokens) {
      const m = tok.match(/^([0-9]*\.?[0-9]+)\s*(kbp|kb|bp|kda|kd|da|k)?$/i);
      if (!m) { bad.push(tok); continue; }
      const v = Number(m[1]), u = (m[2] || '').toLowerCase();
      if (!Number.isFinite(v) || v <= 0) { bad.push(tok); continue; }
      const unit = u === 'kb' || u === 'kbp' || u === 'k' ? 'kb' : u === 'bp' ? 'bp' : u === 'kda' || u === 'kd' ? 'kDa' : u === 'da' ? 'Da' : '';
      nums.push({ v: unit === 'kb' ? v * 1000 : unit === 'Da' ? v / 1000 : v, unit });
    }
    if (bad.length) throw new Error(G.L(`无法识别：${bad.join('、')}。可用写法：5000、5000bp、5kb、100kDa`, `Could not read: ${bad.join(', ')}. Use 5000, 5000bp, 5kb or 100kDa`));
    if (nums.length < 2) throw new Error(G.L('至少需要 2 个条带大小', 'At least 2 band sizes are needed'));
    const explicitDna = nums.some(n => n.unit === 'bp' || n.unit === 'kb'), explicitProtein = nums.some(n => n.unit === 'kDa' || n.unit === 'Da');
    // a bare number follows the current gel type, so it never turns a protein gel into a mix
    const bare = nums.some(n => !n.unit);
    const dna = explicitDna || (bare && defaultKind !== 'protein'), protein = explicitProtein || (bare && defaultKind === 'protein');
    if (dna && protein) throw new Error(G.L('bp 和 kDa 不能混用：DNA 胶用 bp/kb，蛋白胶用 kDa', 'Do not mix bp and kDa: use bp/kb for DNA gels and kDa for protein gels'));
    const kind = protein ? 'protein' : dna ? 'dna' : (defaultKind === 'protein' ? 'protein' : 'dna');
    const want = defaultKind === 'protein' ? 'protein' : 'dna';
    if ((dna || protein) && kind !== want) throw new Error(want === 'protein'
      ? G.L('输入的是 bp/kb，但当前是蛋白胶；请先在第 1 步切换到 DNA 胶', 'Those are bp/kb sizes but this is a protein gel; switch to DNA in step 1 first')
      : G.L('输入的是 kDa，但当前是 DNA 胶；请先在第 1 步切换到蛋白胶', 'Those are kDa sizes but this is a DNA gel; switch to protein in step 1 first'));
    const sizes = [...new Set(nums.map(n => n.v))].sort((a, b) => b - a);
    if (sizes.length < 2) throw new Error(G.L('至少需要 2 个不同的条带大小', 'At least 2 distinct band sizes are needed'));
    if (sizes.length > 100) throw new Error(G.L('最多 100 条带', 'At most 100 bands'));
    // remember how it was written: a list typed entirely in kb is offered back as kb
    const unit = protein ? 'kDa' : nums.every(n => n.unit === 'kb') ? 'kb' : 'bp';
    return { sizes, kind, unit, count: sizes.length };
  }

  G.Ladders = {
    all, get, saveCustom, importDef, removeCustom, defsFor, favorites, favoritesOf, setFavorites,
    isFavorite, toggleFavorite, ordered, fmt, parseSizes, isInlineUnit, INLINE_UNITS, kindOf, unitOf, unitOfKind,
    ready, flush:()=>cache.flush(), backup, importLibrary, get cacheStatus(){return cache.status;}
  };
})(window);


/* js/engine.js */
/* Image processing engine. Pure functions on {w, h, data: Float32Array} images.
 * All adjustments are non-destructive: the source image is never modified.
 */
(function (G) {
  'use strict';

  // ---------- basic helpers ----------
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function percentiles(data, ps, step) {
    // histogram based, data assumed ~0..1
    const BINS = 65536;
    const hist = new Uint32Array(BINS);
    step = step || 1;
    let n = 0;
    for (let i = 0; i < data.length; i += step) {
      hist[clamp((data[i] * (BINS - 1)) | 0, 0, BINS - 1)]++; n++;
    }
    return ps.map(p => {
      const target = p / 100 * n;
      let acc = 0;
      for (let b = 0; b < BINS; b++) { acc += hist[b]; if (acc >= target) return b / (BINS - 1); }
      return 1;
    });
  }

  function gaussSmooth(arr, sigma) {
    if (sigma < 0.5) return Float32Array.from(arr);
    const r = Math.ceil(sigma * 3), k = new Float32Array(2 * r + 1);
    let s = 0;
    for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-i * i / (2 * sigma * sigma)); s += k[i + r]; }
    for (let i = 0; i < k.length; i++) k[i] /= s;
    const n = arr.length, out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let v = 0;
      for (let j = -r; j <= r; j++) v += arr[clamp(i + j, 0, n - 1)] * k[j + r];
      out[i] = v;
    }
    return out;
  }

  // sliding window min (or max) over 1D array, window = 2r+1, O(n)
  function slide(arr, r, isMax) {
    const n = arr.length, out = new Float32Array(n), dq = new Int32Array(n);
    let h = 0, t = 0, j = 0;
    for (let i = 0; i < n; i++) {
      const hi = Math.min(n - 1, i + r);
      while (j <= hi) {
        while (t > h && (isMax ? arr[dq[t - 1]] <= arr[j] : arr[dq[t - 1]] >= arr[j])) t--;
        dq[t++] = j++;
      }
      while (dq[h] < i - r) h++;
      out[i] = arr[dq[h]];
    }
    return out;
  }

  // 1D baseline: rolling min followed by rolling max (morphological opening) then smoothing
  function baseline(arr, r) {
    return gaussSmooth(slide(slide(arr, r, false), r, true), Math.max(1, r / 3));
  }

  function downsample(img, maxDim) {
    const f = Math.max(1, Math.ceil(Math.max(img.w, img.h) / maxDim));
    if (f === 1) return { w: img.w, h: img.h, data: img.data, f: 1 };
    const w = Math.floor(img.w / f), h = Math.floor(img.h / f), d = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let dy = 0; dy < f; dy++) {
        const row = (y * f + dy) * img.w + x * f;
        for (let dx = 0; dx < f; dx++) s += img.data[row + dx];
      }
      d[y * w + x] = s / (f * f);
    }
    return { w, h, data: d, f };
  }

  // ---------- geometry ----------
  // Rotate around image centre, same canvas size, edges clamped. Bilinear.
  function rotate(img, deg) {
    if (!deg) return img;
    const { w, h, data } = img, out = new Float32Array(w * h);
    const a = -deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const cx = (w - 1) / 2, cy = (h - 1) / 2;
    for (let y = 0; y < h; y++) {
      const dy = y - cy;
      for (let x = 0; x < w; x++) {
        const dx = x - cx;
        let sx = c * dx - s * dy + cx, sy = s * dx + c * dy + cy;
        sx = clamp(sx, 0, w - 1.001); sy = clamp(sy, 0, h - 1.001);
        const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, i = y0 * w + x0;
        out[y * w + x] = (data[i] * (1 - fx) + data[i + 1] * fx) * (1 - fy) + (data[i + w] * (1 - fx) + data[i + w + 1] * fx) * fy;
      }
    }
    return { w, h, data: out };
  }

  function cropImg(img, r) {
    const x0 = clamp(Math.round(r.x), 0, img.w - 1), y0 = clamp(Math.round(r.y), 0, img.h - 1);
    const w = clamp(Math.round(r.w), 1, img.w - x0), h = clamp(Math.round(r.h), 1, img.h - y0);
    const d = new Float32Array(w * h);
    for (let y = 0; y < h; y++) d.set(img.data.subarray((y0 + y) * img.w + x0, (y0 + y) * img.w + x0 + w), y * w);
    return { w, h, data: d, x0, y0 };
  }

  /* ---------- whole-image orientation (the dihedral group D4) ----------
   * A gel photographed sideways, upside down or mirrored is corrected BEFORE detection: every later
   * stage still sees an upright image with vertical lanes, so nothing downstream needs to know.
   * Stored as {r, f}: mirror left-right first when f, then rotate clockwise by r degrees.
   * Lanes stay vertical only for the four non-swapping elements; swapping ones (90°/270°) change the
   * lane direction, so the application re-runs detection instead of moving annotations. */
  const ORIENTS = [
    { id: '', r: 0, f: 0 }, { id: 'h', r: 0, f: 1 },
    { id: 'r90', r: 90, f: 0 }, { id: 'r90h', r: 90, f: 1 },
    { id: 'r180', r: 180, f: 0 }, { id: 'r180h', r: 180, f: 1 },
    { id: 'r270', r: 270, f: 0 }, { id: 'r270h', r: 270, f: 1 },
  ];
  function orientPoint(code, x, y, w, h) {
    const { r, f } = ORIENTS[code];
    let W = w, H = h, px = f ? W - 1 - x : x, py = y;
    if (r === 90) { W = h; H = w; return { x: W - 1 - py, y: px, w: W, h: H }; }
    if (r === 180) return { x: W - 1 - px, y: H - 1 - py, w: W, h: H };
    if (r === 270) { W = h; H = w; return { x: py, y: H - 1 - px, w: W, h: H }; }
    return { x: px, y: py, w: W, h: H };
  }
  // D4 is closed: composing two elements is another of the eight. Build the table numerically from
  // the corner mapping rather than trusting hand-written algebra.
  const ORIENT_COMPOSE = (() => {
    const probe = [[0, 0], [1, 0], [0, 1], [1, 1]];
    const at = (c, p) => { const q = orientPoint(c, p[0], p[1], 2, 2); return [q.x, q.y]; };
    const table = ORIENTS.map(() => ORIENTS.map(() => 0));
    ORIENTS.forEach((_, a) => ORIENTS.forEach((_, b) => {
      // apply a, then b
      const pts = probe.map(p => at(b, at(a, p)));
      const hit = ORIENTS.findIndex((_, c) => probe.every((p, i) => { const q = at(c, p); return q[0] === pts[i][0] && q[1] === pts[i][1]; }));
      table[a][b] = hit < 0 ? 0 : hit;
    }));
    return table;
  })();
  const orientCode = o => {
    if (o == null || o === '') return 0;
    if (typeof o === 'number') return o >= 0 && o < 8 ? o : 0;
    if (typeof o === 'string') { const byId = ORIENTS.findIndex(e => e.id === o); return byId >= 0 ? byId : 0; }
    const hit = ORIENTS.findIndex(e => e.id === o.id);
    if (hit >= 0) return hit;
    const r = ((Math.round((+o.r || 0) / 90) * 90) % 360 + 360) % 360, f = o.f ? 1 : 0;
    return Math.max(0, ORIENTS.findIndex(e => e.r === r && e.f === f));
  };
  const orientId = code => ORIENTS[orientCode(code)].id;
  const orientSwap = code => ORIENTS[orientCode(code)].r === 90 || ORIENTS[orientCode(code)].r === 270;
  // apply 'next' to an image that is already in orientation 'code'
  const composeOrient = (code, next) => ORIENT_COMPOSE[orientCode(code)][orientCode(next)];

  /* Pixel transform. Rather than hand-deriving an inverse (easy to get wrong for mirrored+rotated
   * combinations — the first attempt here did), forward-map every source pixel with the SAME
   * orientPoint used for geometry and scatter it into the destination buffer. orientPoint is a
   * bijection, so every destination pixel is written exactly once. */
  function orientPixels(img, code, isRGB) {
    const c = orientCode(code);
    if (!c) return img;
    const { w, h, data } = img, o = orientPoint(c, 0, 0, w, h), ow = o.w, oh = o.h;
    const out = isRGB ? new Uint8Array(ow * oh * 3) : new Float32Array(ow * oh);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const q = orientPoint(c, x, y, w, h);
      if (isRGB) { const si = (y * w + x) * 3, di = (q.y * ow + q.x) * 3; out[di] = data[si]; out[di + 1] = data[si + 1]; out[di + 2] = data[si + 2]; }
      else out[q.y * ow + q.x] = data[y * w + x];
    }
    return { w: ow, h: oh, data: out };
  }

  // ---------- intensity ----------
  // Bands bright on dark background (EtBr/SYBR, iBright default) or dark on light?
  function detectBright(img) {
    const [p05, p50, p995] = percentiles(img.data, [0.5, 50, 99.5], Math.max(1, (img.data.length / 400000) | 0));
    return (p995 - p50) >= (p50 - p05);
  }

  function autoLevels(img) {
    const [lo, hi] = percentiles(img.data, [0.05, 99.95], Math.max(1, (img.data.length / 1000000) | 0));
    return { black: lo, white: Math.max(hi, lo + 0.005) };
  }

  function saturation(img, satLevel) {
    let n = 0;
    for (let i = 0; i < img.data.length; i++) if (img.data[i] >= satLevel) n++;
    return n;
  }

  // Map to 8-bit grayscale RGBA. levels in raw domain; gamma applied after linear stretch.
  function toImageData(img, lv, out) {
    const n = img.w * img.h;
    const id = out || new ImageData(img.w, img.h);
    const px = id.data, lut = new Uint8ClampedArray(4096);
    for (let i = 0; i < 4096; i++) {
      let t = i / 4095;
      if (lv.gamma && lv.gamma !== 1) t = Math.pow(t, 1 / lv.gamma);
      if (lv.invert) t = 1 - t;
      lut[i] = Math.round(t * 255);
    }
    const lo = lv.black, sc = 4095 / Math.max(1e-6, lv.white - lv.black);
    for (let i = 0; i < n; i++) {
      let k = ((img.data[i] - lo) * sc) | 0;
      k = k < 0 ? 0 : k > 4095 ? 4095 : k;
      const v = lut[k], j = i * 4;
      px[j] = px[j + 1] = px[j + 2] = v; px[j + 3] = 255;
    }
    return id;
  }

  function signal(img, bright) {
    if (bright) return img;
    const d = new Float32Array(img.data.length);
    for (let i = 0; i < d.length; i++) d[i] = 1 - img.data[i];
    return { w: img.w, h: img.h, data: d };
  }

  // ---------- auto deskew ----------
  function deskew(img, bright) {
    const sm = signal(downsample(img, 800), bright);
    const { w, h, data } = sm, cx = (w - 1) / 2, cy = (h - 1) / 2;
    const med = percentiles(data, [50])[0];
    const sig = new Float32Array(data.length);
    for (let i = 0; i < data.length; i++) sig[i] = Math.max(0, data[i] - med);
    // sharpness of row/column projections after rotating by deg (bilinear sampling)
    const score = (deg) => {
      const a = -deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      const col = new Float32Array(w), row = new Float32Array(h);
      for (let y = 0; y < h; y++) {
        const dy = y - cy;
        for (let x = 0; x < w; x++) {
          const dx = x - cx;
          const sx = c * dx - s * dy + cx, sy = s * dx + c * dy + cy;
          if (sx < 0 || sy < 0 || sx >= w - 1 || sy >= h - 1) continue;
          const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, i = y0 * w + x0;
          const v = (sig[i] * (1 - fx) + sig[i + 1] * fx) * (1 - fy) + (sig[i + w] * (1 - fx) + sig[i + w + 1] * fx) * fy;
          col[x] += v; row[y] += v;
        }
      }
      let e = 0;
      for (let i = 1; i < w; i++) e += (col[i] - col[i - 1]) ** 2 / h;
      for (let i = 1; i < h; i++) e += (row[i] - row[i - 1]) ** 2 / w;
      return e;
    };
    const search = (lo, hi, step) => {
      let best = lo, bestS = -1;
      const S = new Map();
      for (let d = lo; d <= hi + 1e-6; d += step) { const v = score(d); S.set(Math.round(d * 1000), v); if (v > bestS) { bestS = v; best = d; } }
      return { best, S };
    };
    // the correction that maximises projection sharpness is what rotate() needs
    let r = search(-15, 15, 1);
    r = search(r.best - 1, r.best + 1, 0.1);
    // parabolic sub-step refinement
    const b = r.best, s0 = r.S.get(Math.round((b - 0.1) * 1000)), s1 = r.S.get(Math.round(b * 1000)), s2 = r.S.get(Math.round((b + 0.1) * 1000));
    let best = b;
    if (s0 != null && s2 != null) { const den = s0 - 2 * s1 + s2; if (den < 0) best = b + 0.1 * 0.5 * (s0 - s2) / den; }
    return Math.round(best * 10) / 10;
  }

  // ---------- auto crop: find region containing bands / wells ----------
  function autoCrop(img, bright) {
    const sm = signal(downsample(img, 700), bright);
    const { w, h, data, f } = Object.assign({ f: 1 }, sm, { f: Math.max(1, Math.ceil(Math.max(img.w, img.h) / 700)) });
    // morphological top-hat (rows then columns) to remove gel/background gradient
    const r = Math.max(4, Math.round(Math.min(w, h) / 25));
    const open = new Float32Array(w * h);
    const tmp = new Float32Array(w * h);
    const line = new Float32Array(Math.max(w, h));
    for (let y = 0; y < h; y++) {
      const a = data.subarray(y * w, y * w + w);
      tmp.set(slide(a, r, false), y * w);
    }
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) line[y] = tmp[y * w + x];
      const m = slide(slide(line.subarray(0, h), r, false), r, true);
      for (let y = 0; y < h; y++) open[y * w + x] = m[y];
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) line[x] = open[y * w + x];
      const m = slide(line.subarray(0, w), r, true);
      for (let x = 0; x < w; x++) tmp[y * w + x] = Math.max(0, data[y * w + x] - m[x]);
    }
    // ignore a thin frame at the image border (tray edges, vignetting artefacts)
    const bx = Math.round(w * 0.01), by = Math.round(h * 0.01);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < bx || y < by || x >= w - bx || y >= h - by) tmp[y * w + x] = 0;
    // remove long continuous horizontal structures (gel/tray edges, glare lines): bands never are,
    // because neighbouring lanes are separated by dark gaps
    const r2 = Math.max(4, Math.round(w / 25));
    for (let y = 0; y < h; y++) {
      const rowT = tmp.subarray(y * w, y * w + w);
      const o = slide(slide(rowT, r2, false), r2, true);
      for (let x = 0; x < w; x++) rowT[x] = Math.max(0, rowT[x] - o[x]);
    }
    // likewise long vertical structures (gel side edges) that run most of the image height
    const r3 = Math.max(8, Math.round(h * 0.3)), colT = new Float32Array(h);
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) colT[y] = tmp[y * w + x];
      const o = slide(slide(colT, r3, false), r3, true);
      for (let y = 0; y < h; y++) tmp[y * w + x] = Math.max(0, colT[y] - o[y]);
    }
    // soft maximum (mean of the top fraction) along a line; a lane with one bright band scores high,
    // faint wells, gel edges and isolated dust specks score low
    const topMean = (vals, frac) => {
      const k = Math.max(3, Math.round(vals.length * frac));
      const s = Float32Array.from(vals).sort();
      let t = 0; for (let i = s.length - k; i < s.length; i++) t += s[i];
      return t / k;
    };
    const colP = new Float32Array(w), colBuf = new Float32Array(h);
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) colBuf[y] = tmp[y * w + x]; colP[x] = topMean(colBuf, 0.01); }
    // runs above threshold; returns [{s,e,mass}]
    const runs = (prof, t, gap) => {
      const out = []; let cur = null, last = -1e9;
      for (let i = 0; i < prof.length; i++) if (prof[i] > t) {
        if (cur && i - last <= gap) { cur.e = i; cur.mass += prof[i]; } else { cur = { s: i, e: i, mass: prof[i] }; out.push(cur); }
        last = i;
      }
      return out;
    };
    // heaviest run, then absorb neighbours carrying real signal that are not too far away
    const grow = (segs, n, gapFrac, spanFrac, minMassFrac) => {
      if (!segs.length) return null;
      const total = segs.reduce((a, s) => a + s.mass, 0);
      let lo = segs.reduce((bi, s, i) => (s.mass > segs[bi].mass ? i : bi), 0), hi = lo;
      for (let changed = true; changed;) {
        changed = false;
        const span = segs[hi].e - segs[lo].s + 1, lim = Math.max(n * gapFrac, span * spanFrac);
        const L = segs[lo - 1], R = segs[hi + 1];
        if (L && L.mass > total * minMassFrac && segs[lo].s - L.e <= lim) { lo--; changed = true; }
        if (R && R.mass > total * minMassFrac && R.s - segs[hi].e <= lim) { hi++; changed = true; }
      }
      return { s: segs[lo].s, e: segs[hi].e, segs: segs.slice(lo, hi + 1) };
    };
    const FULL = { x: 0, y: 0, w: img.w, h: img.h };
    // 5x5 box blur: dust specks (1-2 px) drop ~10x, bands and lanes keep their level
    {
      const rb = 2, t2 = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        let s = 0;
        for (let x = -rb; x <= rb; x++) s += tmp[y * w + clamp(x, 0, w - 1)];
        for (let x = 0; x < w; x++) {
          t2[y * w + x] = s / (2 * rb + 1);
          s += tmp[y * w + clamp(x + rb + 1, 0, w - 1)] - tmp[y * w + clamp(x - rb, 0, w - 1)];
        }
      }
      for (let x = 0; x < w; x++) {
        let s = 0;
        for (let y = -rb; y <= rb; y++) s += t2[clamp(y, 0, h - 1) * w + x];
        for (let y = 0; y < h; y++) {
          tmp[y * w + x] = s / (2 * rb + 1);
          s += t2[clamp(y + rb + 1, 0, h - 1) * w + x] - t2[clamp(y - rb, 0, h - 1) * w + x];
        }
      }
    }
    if (autoCrop.keepDebugImage) autoCrop.debugImg = { w, h, data: Float32Array.from(tmp) };
    const xRange = (prof, thrFrac) => {
      const cp = gaussSmooth(prof, 1), m = Math.max(...cp);
      if (m <= 0) return null;
      return grow(runs(cp, m * thrFrac, 1).filter(r => r.e - r.s >= 2), w, 0.12, 0.6, 0.01);
    };
    // pass 1: columns over the whole height (strong signal only)
    const xr1 = xRange(colP, 0.35);
    if (!xr1) return FULL;
    // rows: soft max across those columns
    const rowP = new Float32Array(h), rowBuf = new Float32Array(xr1.e - xr1.s + 1);
    for (let y = 0; y < h; y++) { for (let x = xr1.s; x <= xr1.e; x++) rowBuf[x - xr1.s] = tmp[y * w + x]; rowP[y] = topMean(rowBuf, 0.03); }
    const rp = gaussSmooth(rowP, 1), rmx = Math.max(...rp);
    const yr = grow(runs(rp, rmx * 0.08, 2), h, 0.05, 0.25, 0.004);
    if (!yr) return FULL;
    let y0 = yr.s;
    const y1 = yr.e, span = y1 - y0 + 1;
    // pass 2: columns restricted to the band rows (wells excluded) with a lower threshold, so lanes
    // holding a single faint band are kept
    const colP2 = new Float32Array(w), cb2 = new Float32Array(span);
    for (let x = 0; x < w; x++) { for (let y = y0; y <= y1; y++) cb2[y - y0] = tmp[y * w + x]; colP2[x] = topMean(cb2, 0.015); }
    const xr = xRange(colP2, 0.1) || xr1;
    const laneW = xr.segs.map(r => r.e - r.s + 1).sort((a, b) => a - b)[xr.segs.length >> 1];
    // pad by roughly the inter-lane gap, so neighbouring empty wells are not pulled in
    const gaps = [];
    for (let i = 1; i < xr.segs.length; i++) gaps.push(xr.segs[i].s - xr.segs[i - 1].e);
    const gapW = gaps.length ? gaps.sort((a, b) => a - b)[gaps.length >> 1] : laneW * 0.4;
    const padX = Math.round(Math.min(laneW * 0.5, Math.max(2, gapW * 0.8))) + 2;
    const X0 = clamp(xr.s - padX, 0, w - 1), X1 = clamp(xr.e + padX, 0, w - 1);
    // include the well row: nearest clear row-peak above the bands (never the gel edge beyond it)
    let padTop = Math.round(span * 0.04) + 2, well = null;
    const a = Math.max(0, Math.round(y0 - span * 0.6));
    if (y0 - a > 4) {
      const win = rp.slice(a, y0);
      const pk = findPeaks(win, 3, rmx * 0.015);
      if (pk.length) {
        const best = Math.max(...pk.map(p => p.prom));
        // the well row is the clear peak closest to the bands (the gel's top edge, further up, is often stronger)
        const cand = pk.filter(p => p.prom >= best * 0.15);
        const p = cand[cand.length - 1];
        // walk up to the half-prominence edge of the well peak
        let s = p.i; const half = p.v - p.prom / 2;
        while (s > 0 && win[s - 1] > half) s--;
        well = a + p.i;
        y0 = a + s;
        padTop = Math.max(2, Math.round(span * 0.02));
      }
    }
    const Y0 = clamp(y0 - padTop, 0, h - 1), Y1 = clamp(y1 + Math.round(span * 0.05) + 3, 0, h - 1);
    autoCrop.debug = { f, w, h, xsegs1: xr1.segs.map(r => [r.s, r.e]), xsegs: xr.segs.map(r => [r.s, r.e]), laneW, yr: [yr.s, yr.e], well };
    const rect = { x: X0 * f, y: Y0 * f, w: (X1 - X0 + 1) * f, h: (Y1 - Y0 + 1) * f };
    rect.w = Math.min(rect.w, img.w - rect.x); rect.h = Math.min(rect.h, img.h - rect.y);
    if (rect.w < img.w * 0.03 || rect.h < img.h * 0.05) return { x: 0, y: 0, w: img.w, h: img.h };
    // where things are, for the lane lattice (full-resolution pixels)
    autoCrop.meta = { wellY: well != null ? well * f : null, bandTop: yr.s * f, bandBottom: yr.e * f, contentX0: xr.s * f, contentX1: xr.e * f };
    return rect;
  }

  // ---------- lanes ----------
  function findPeaks(p, minDist, minProm) {
    const n = p.length, cand = [];
    for (let i = 1; i < n - 1; i++) if (p[i] > p[i - 1] && p[i] >= p[i + 1]) cand.push(i);
    // prominence
    const out = [];
    for (const i of cand) {
      let l = p[i], r = p[i];
      for (let j = i - 1; j >= 0 && p[j] <= p[i]; j--) l = Math.min(l, p[j]);
      for (let j = i + 1; j < n && p[j] <= p[i]; j++) r = Math.min(r, p[j]);
      const prom = p[i] - Math.max(l, r);
      if (prom >= minProm) out.push({ i, v: p[i], prom });
    }
    out.sort((a, b) => b.prom - a.prom);
    const kept = [];
    for (const c of out) if (kept.every(k => Math.abs(k.i - c.i) >= minDist)) kept.push(c);
    return kept.sort((a, b) => a.i - b.i);
  }

  // returns lane centres (crop coordinates)
  // Column profile of band "presence": per-row top-hat, compressed with sqrt so faint lanes and wells count
  // (mean of the top ~3% of each column) so a lane with a single band counts as much as a full ladder
  function presenceProfile(sig) {
    const { w, h, data } = sig;
    const r = Math.max(3, Math.round(w / 12));
    const step = Math.max(1, (h / 500) | 0);
    const nr = Math.ceil(h / step);
    const th = new Float32Array(w * nr), row = new Float32Array(w);
    for (let y = 0, j = 0; y < h; y += step, j++) {
      for (let x = 0; x < w; x++) row[x] = data[y * w + x];
      const b = slide(slide(row, r, false), r, true);
      for (let x = 0; x < w; x++) th[x * nr + j] = Math.sqrt(Math.max(0, row[x] - b[x]));
    }
    const k = Math.max(2, Math.round(nr * 0.03)), p = new Float32Array(w);
    for (let x = 0; x < w; x++) {
      const col = th.subarray(x * nr, x * nr + nr).sort();
      let s = 0;
      for (let i = nr - k; i < nr; i++) s += col[i];
      p[x] = s / k;
    }
    return p;
  }

  /* Returns lane centres (crop coordinates).
   * pitchHint overrides the pitch vote. The vote reads the spacing of peaks in the column profile,
   * which is reliable when lanes are separated but not on a crowded gel — whole-cell lysate lanes on
   * an SDS-PAGE gel touch, so the profile is one plateau with a few accidental peaks and the vote can
   * land on a multiple of the real pitch. A caller that has a trustworthy pitch (measured inside the
   * crop the user framed) passes it here so only the positions are taken from this profile. */
  function detectLanes(cropped, bright, pitchHint) {
    const sig = signal(cropped, bright);
    const w = sig.w;
    const raw = presenceProfile(sig);
    const q0 = gaussSmooth(raw, Math.max(1, w / 250));
    const bl = baseline(q0, Math.round(w / 8));
    const q = new Float32Array(w);
    let mx = 0;
    for (let i = 0; i < w; i++) { q[i] = Math.max(0, q0[i] - bl[i]); mx = Math.max(mx, q[i]); }
    if (mx <= 0) return { centers: [], pitch: w / 10 };
    const peaks = findPeaks(q, Math.max(3, w / 70), mx * 0.12);
    let xs = peaks.map(k => k.i);
    if (xs.length < 2) return { centers: xs, pitch: w / 10 };

    // pitch: candidate from every consecutive gap (and its halves/thirds); pick the one explaining
    // the gaps as integer multiples with the fewest implied empty lanes
    const gaps = [];
    for (let i = 1; i < xs.length; i++) gaps.push(xs[i] - xs[i - 1]);
    const cands = new Set();
    gaps.forEach(g => [1, 2, 3].forEach(k => { const p = g / k; if (p >= w / 60 && p <= w / 1.5) cands.add(Math.round(p)); }));
    let pitch = 0, bestS = -Infinity;
    for (const p of cands) {
      let s = 0;
      for (const g of gaps) {
        const k = Math.max(1, Math.round(g / p)), err = Math.abs(g - k * p) / p;
        s += Math.exp(-((err / 0.22) ** 2)) - 0.5 * (k - 1);
        if (g < 0.6 * p) s -= 1;
      }
      if (s > bestS + 1e-9 || (Math.abs(s - bestS) < 1e-9 && p > pitch)) { bestS = s; pitch = p; }
    }
    const voted = pitch;
    if (pitchHint > 0 && pitchHint >= w / 60 && pitchHint <= w / 1.5) pitch = pitchHint;
    detectLanes.debug = { peaks: peaks.map(k => [k.i, +(k.prom / mx).toFixed(2)]), pitch, voted };
    // drop peaks that are spurious (too close to a stronger neighbour on the lattice)
    const strength = new Map(peaks.map(k => [k.i, k.prom]));
    const kept = [];
    for (const x of xs) {
      const prev = kept[kept.length - 1];
      if (prev != null && x - prev < 0.6 * pitch) { if (strength.get(x) > strength.get(prev)) kept[kept.length - 1] = x; }
      else kept.push(x);
    }
    xs = kept;
    // least-squares lattice x = o + p*k
    const idx = xs.map(x => Math.round((x - xs[0]) / pitch));
    let n = xs.length, sk = 0, sx = 0, skk = 0, skx = 0;
    xs.forEach((x, i) => { sk += idx[i]; sx += x; skk += idx[i] * idx[i]; skx += idx[i] * x; });
    const den = n * skk - sk * sk;
    let P = pitch, O = xs[0];
    // with a trusted pitch only the offset is fitted; otherwise pitch and offset together
    if (pitch === pitchHint) O = (sx - P * sk) / n;
    else if (den > 0) { P = (n * skx - sk * sx) / den; O = (sx - P * sk) / n; }
    const K = idx[idx.length - 1];
    // centroid refinement for lanes with signal, lattice position for empty ones
    const centers = [];
    for (let k = 0; k <= K; k++) {
      const c = O + P * k;
      const a = clamp(Math.round(c - P * 0.45), 0, w - 1), b = clamp(Math.round(c + P * 0.45), 0, w - 1);
      let lo = Infinity, sw = 0, sxw = 0;
      for (let x = a; x <= b; x++) lo = Math.min(lo, q[x]);
      for (let x = a; x <= b; x++) { const v = q[x] - lo; sw += v; sxw += v * x; }
      const has = sw > 0 && (sw / (b - a + 1)) > mx * 0.08;
      let cx = has ? sxw / sw : c;
      if (Math.abs(cx - c) > P * 0.25) cx = c;
      centers.push(Math.round(cx * 10) / 10);
    }
    // lanes cut by the crop edge (only a sliver of a neighbouring empty well) are not real lanes
    while (centers.length > 1 && centers[0] < P * 0.3) centers.shift();
    while (centers.length > 1 && centers[centers.length - 1] > w - P * 0.3) centers.pop();
    // votedPitch is the robust estimate from peak spacing; pitch also went through a least-squares
    // fit over the peaks, which is sharper when they are regular and can drift when they are not
    return { centers, pitch: P, votedPitch: pitch, profile: q, profileMax: mx };
  }

  /* Score a candidate pitch by how much brighter the lane windows are than the gaps between them,
   * integrated over every column of the span so that long and short pitches are compared on equal
   * footing. Only used to refine an estimate that is already close: over a wide range this prefers a
   * multiple of the true pitch on a gel where neighbouring lanes merge into one plateau. */
  function refinePitch(q, mx, pitch, x0, x1) {
    if (!(pitch > 0) || x1 - x0 < pitch * 2) return 0;
    const score = (p, o) => {
      let st = 0, nt = 0, sg = 0, ng = 0;
      for (let x = x0; x <= x1; x++) {
        let ph = ((x - x0 - o) % p) / p;
        if (ph < 0) ph += 1;
        const d = Math.min(ph, 1 - ph);
        if (d <= 0.22) { st += q[x]; nt++; } else if (d >= 0.34) { sg += q[x]; ng++; }
      }
      return nt && ng ? st / nt - sg / ng : -Infinity;
    };
    let best = { p: 0, s: -Infinity };
    for (let p = Math.max(6, Math.round(pitch * 0.8)); p <= Math.round(pitch * 1.25); p++) {
      let s = -Infinity;
      const step = Math.max(1, Math.round(p / 24));
      for (let o = 0; o < p; o += step) s = Math.max(s, score(p, o));
      if (s > best.s) best = { p, s };
    }
    return best.s > mx * 0.02 ? best.p : 0;
  }

  /* The lane pitch is most reliable near the top of the gel: the samples have not spread yet, so
   * lanes are still separated there even on a crowded gel (whole-cell lysates on SDS-PAGE) whose
   * band region reads as one continuous plateau, and the row of wells often falls inside this slab.
   * Returns a pitch in image pixels, or 0 when there is no usable lane structure. */
  function measurePitch(img, bright, crop) {
    const bx = Math.round(img.w * 0.01);
    const h = Math.max(24, Math.round(crop.h * 0.28));
    const y = clamp(Math.round(crop.y), 0, Math.max(0, img.h - h));
    if (h < 24 || img.w - 2 * bx < 32) return 0;
    const top = cropImg(img, { x: bx, y, w: img.w - 2 * bx, h });
    const r = detectLanes(top, bright);
    if (r.centers.length < 2 || !(r.votedPitch > 0)) return 0;
    const q = r.profile, mx = r.profileMax;
    let x0 = 0, x1 = q.length - 1;
    while (x0 < q.length - 1 && q[x0] < mx * 0.15) x0++;
    while (x1 > x0 && q[x1] < mx * 0.15) x1--;
    return refinePitch(q, mx, r.votedPitch, x0, x1) || r.votedPitch;
  }

  /* Was the lane pitch read off the band region a whole multiple of the real one? That happens when
   * neighbouring lanes merge, and it is the one lane-detection failure that can be recognised from
   * the image alone: the top of the gel, where samples have not spread, still resolves single lanes.
   * Returns the corrected pitch, or 0 to keep the one already measured. */
  function dividedPitch(pitch, topPitch) {
    if (!(pitch > 0) || !(topPitch > 0)) return 0;
    for (const k of [2, 3]) {
      const part = pitch / k;
      if (Math.abs(topPitch - part) <= part * 0.15) return part;
    }
    return 0;
  }

  /* Lane lattice over the WHOLE gel: every well gets a lane, numbered left to right like the
   * lab notebook. The crop then only chooses which lanes appear in the figure.
   * Evidence per lattice position = well signal (row of wells) or band signal; positions without
   * either (gel edges, glare) are trimmed, real wells beyond the detected range are added. */
  function detectLaneLattice(img, bright, crop, meta, pitchHint) {
    const bx = Math.round(img.w * 0.01);
    const strip = cropImg(img, { x: bx, y: crop.y, w: img.w - 2 * bx, h: crop.h });
    // the pitch is measured inside the crop (where the user framed the gel); across the whole width
    // the profile also carries background and stray marks, which can skew a pitch vote
    const L = detectLanes(strip, bright, pitchHint);
    if (L.centers.length < 2) return null;
    const P = L.pitch, q = L.profile, W = strip.w;
    // width (at half prominence) of the feature nearest c in a profile; lanes and wells are wide,
    // gel edges / glare lines are thin
    const featureWidth = (pr, c) => {
      const n = pr.length, a = clamp(Math.round(c - P * 0.3), 0, n - 1), b = clamp(Math.round(c + P * 0.3), 0, n - 1);
      let pk = a; for (let x = a; x <= b; x++) if (pr[x] > pr[pk]) pk = x;
      let lo = Infinity;
      for (let x = clamp(Math.round(c - P * 0.65), 0, n - 1); x <= clamp(Math.round(c + P * 0.65), 0, n - 1); x++) lo = Math.min(lo, pr[x]);
      const half = lo + (pr[pk] - lo) / 2;
      let l = pk, r = pk;
      while (l > 0 && pr[l - 1] > half && pk - l < P) l--;
      while (r < n - 1 && pr[r + 1] > half && r - pk < P) r++;
      return r - l;
    };
    const wide = (pr, c) => featureWidth(pr, c) >= P * 0.28;
    // band evidence: mean presence within the lane core (0 for thin line-like features)
    const bandAt = (c) => {
      const a = clamp(Math.round(c - P * 0.25), 0, W - 1), b = clamp(Math.round(c + P * 0.25), 0, W - 1);
      let s = 0; for (let x = a; x <= b; x++) s += q[x];
      return wide(q, c) ? s / (b - a + 1) : 0;
    };
    const sig = signal(img, bright);
    // gel slab: left/right boundary = strongest opposite-signed steps of the column median over band rows
    let slabL = 0, slabR = img.w - 1;
    {
      const ys0 = clamp(Math.round(crop.y), 0, img.h - 1), ys1 = clamp(Math.round(crop.y + crop.h), 0, img.h - 1);
      const stepY = Math.max(1, ((ys1 - ys0) / 120) | 0), col = [];
      const m = new Float32Array(img.w);
      for (let x = 0; x < img.w; x++) {
        col.length = 0;
        for (let y = ys0; y <= ys1; y += stepY) col.push(sig.data[y * img.w + x]);
        col.sort((a, b) => a - b); m[x] = col[col.length >> 1];
      }
      const ms = gaussSmooth(m, Math.max(2, P / 6)), g = new Float32Array(img.w);
      for (let x = 1; x < img.w - 1; x++) g[x] = (ms[x + 1] - ms[x - 1]) / 2;
      const absg = Array.from(g, Math.abs).sort((a, b) => a - b), med = absg[absg.length >> 1] || 1e-9;
      const cL = L.centers[0] + bx, cR = L.centers[L.centers.length - 1] + bx;
      let bL = -1, vL = 0, bR = -1, vR = 0;
      // A loaded lane column is itself a strong step (its bands lift the column median). Skip the
      // detected lane columns when looking for the slab edge, otherwise an outer marker lane would
      // be mistaken for the edge and then trimmed away by the margin below.
      const onLane = x => L.centers.some(c => Math.abs(c + bx - x) < P * 0.45);
      // left edge: rising step left of the lanes; right edge: falling step right of them
      for (let x = 1; x < cL + P * 0.6 && x < img.w - 1; x++) if (!onLane(x) && g[x] > vL) { vL = g[x]; bL = x; }
      for (let x = Math.max(1, Math.round(cR - P * 0.6)); x < img.w - 1; x++) if (!onLane(x) && -g[x] > vR) { vR = -g[x]; bR = x; }
      if (bL >= 0 && vL > med * 6) slabL = bL;
      if (bR >= 0 && vR > med * 6) slabR = bR;
    }
    // well template: average well-row profile around loaded lanes; NCC against it at each position
    let wellNcc = () => 0;
    const bandRefAll = Math.max(1e-9, ...L.centers.map(c => bandAt(c)));
    if (meta && meta.wellY != null) {
      const hw = Math.max(3, Math.round(P * 0.18));
      const y0 = clamp(Math.round(meta.wellY - hw), 0, img.h - 1), y1 = clamp(Math.round(meta.wellY + hw), 0, img.h - 1);
      const wp = new Float32Array(img.w);
      for (let y = y0; y <= y1; y++) for (let x = 0; x < img.w; x++) wp[x] += sig.data[y * img.w + x];
      const R = Math.round(P * 0.6), seg = (c) => {
        const out = new Float32Array(2 * R + 1);
        for (let k = -R; k <= R; k++) out[k + R] = wp[clamp(Math.round(c) + k, 0, img.w - 1)];
        return out;
      };
      const loadedAbs = L.centers.filter(c => bandAt(c) > bandRefAll * 0.3).map(c => c + bx)
        .filter(c => c > slabL + P * 0.45 && c < slabR - P * 0.45);
      if (loadedAbs.length) {
        const tpl = new Float32Array(2 * R + 1);
        loadedAbs.forEach(c => seg(c).forEach((v, i) => { tpl[i] += v / loadedAbs.length; }));
        const ncc = (a, b) => {
          let ma = 0, mb = 0; for (let i = 0; i < a.length; i++) { ma += a[i]; mb += b[i]; }
          ma /= a.length; mb /= b.length;
          let sab = 0, saa = 0, sbb = 0;
          for (let i = 0; i < a.length; i++) { const da = a[i] - ma, db = b[i] - mb; sab += da * db; saa += da * da; sbb += db * db; }
          return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
        };
        // allow a small shift so slightly irregular combs still match
        wellNcc = (cAbs) => { let best = -1; for (let d = -Math.round(P * 0.12); d <= Math.round(P * 0.12); d += 2) best = Math.max(best, ncc(seg(cAbs + d), tpl)); return best; };
      }
    }
    const inSlab = c => c > slabL + P * 0.45 && c < slabR - P * 0.45;
    // lattice positions extended across the slab, then kept outward from the loaded lanes while
    // each step still has a well (or bands)
    const O = L.centers[0] + bx;
    const all = [];
    for (let k = -40; k <= 80; k++) { const c = O + k * P; if (c > P * 0.4 && c < img.w - P * 0.4 && inSlab(c)) all.push(c); }
    const snap = c => { const j = L.centers.findIndex(x => Math.abs(x + bx - c) < P * 0.3); return j >= 0 ? L.centers[j] + bx : c; };
    const pos = all.map(snap);
    const loadedIdx = pos.map((c, i) => (bandAt(c - bx) > bandRefAll * 0.3 ? i : -1)).filter(i => i >= 0);
    let cs;
    if (!loadedIdx.length) cs = L.centers.map(c => c + bx).filter(inSlab);
    else {
      let lo = loadedIdx[0], hi = loadedIdx[loadedIdx.length - 1];
      // empty wells look a bit different from loaded ones, so the bar is low; a flat gel gives ~0
      const ok = i => bandAt(pos[i] - bx) > bandRefAll * 0.3 || wellNcc(pos[i]) >= 0.25;
      while (lo - 1 >= 0 && ok(lo - 1)) lo--;
      while (hi + 1 < pos.length && ok(hi + 1)) hi++;
      cs = pos.slice(lo, hi + 1);
    }
    detectLaneLattice.debug = { slabL, slabR, pos: pos.map(c => `${Math.round(c)}:b${(bandAt(c - bx) / bandRefAll).toFixed(2)}/w${wellNcc(c).toFixed(2)}`) };
    if (!cs.length) return null;
    const bandRef = bandRefAll;
    const withBand = cs.filter(c => bandAt(c - bx) > bandRef * 0.3);
    // lane half-width from the band profile of loaded lanes (width at half height)
    const halves = [];
    withBand.forEach(cAbs => {
      const c = Math.round(cAbs - bx), v = q[c] || 0;
      if (v <= 0) return;
      let l = c, r2 = c;
      while (l > 0 && q[l - 1] > v / 2 && c - l < P) l--;
      while (r2 < W - 1 && q[r2 + 1] > v / 2 && r2 - c < P) r2++;
      halves.push((r2 - l) / 2);
    });
    halves.sort((a, b) => a - b);
    const halfW = halves.length ? clamp(halves[halves.length >> 1] * 0.8, P * 0.15, P * 0.4) : P * 0.3;
    return { centers: cs.map(c => Math.round(c * 10) / 10), pitch: P, halfW, loaded: withBand };
  }

  function evenLanes(n, w, first, last) {
    if (n <= 0) return [];
    if (first === undefined) { const step = w / n; return Array.from({ length: n }, (_, i) => (i + 0.5) * step); }
    if (n === 1) return [(first + last) / 2];
    return Array.from({ length: n }, (_, i) => first + (last - first) * i / (n - 1));
  }

  // ---------- bands in a lane ----------
  function laneProfile(cropped, bright, cx, halfW) {
    const sig = signal(cropped, bright);
    const { w, h, data } = sig;
    const x0 = clamp(Math.round(cx - halfW), 0, w - 1), x1 = clamp(Math.round(cx + halfW), 0, w - 1);
    const p = new Float32Array(h);
    for (let y = 0; y < h; y++) {
      let s = 0;
      for (let x = x0; x <= x1; x++) s += data[y * w + x];
      p[y] = s / (x1 - x0 + 1);
    }
    return p;
  }

  function detectBands(profile, mode) {
    const h = profile.length;
    // protein bands are broad: merge ripples closer than a band width, and ignore very faint ones
    const broad = mode === 'protein';
    const sm = gaussSmooth(profile, Math.max(0.8, h / (broad ? 260 : 400)));
    const b = baseline(sm, Math.round(h / 12));
    const q = new Float32Array(h);
    let mx = 0;
    for (let i = 0; i < h; i++) { q[i] = Math.max(0, sm[i] - b[i]); mx = Math.max(mx, q[i]); }
    return findPeaks(q, Math.max(2, h / (broad ? 100 : 150)), mx * (broad ? 0.05 : 0.03)).map(k => ({ y: k.i, v: k.prom }));
  }

  // ---------- ladder matching ----------
  // All marker lanes of one gel share a migration curve y = a + b·x + c·x², x = ln(bp).
  // Lane input: {peaks:[{y,v}], sizes:[bp, descending], anchors:[{k, y}] (user-placed bands)}
  function prepLane(L) {
    const vmax = Math.max(0, ...L.peaks.map(p => p.v));
    // weak peaks (well edges, dust, smear ripples) are not ladder bands
    const P = L.peaks.filter(p => p.v >= vmax * 0.12).sort((a, b) => b.v - a.v).slice(0, 32).sort((a, b) => a.y - b.y);
    // band thickness: width at half height of each peak on the lane profile. Protein bands are broad
    // (often most of the lane), DNA bands are thin lines — the main signal for telling the two apart.
    const pr = L.profile;
    const ws = P.map(p => {
      if (!pr || pr.length < 8) return null;
      const v = pr[Math.round(p.y)] || 0, half = v / 2;
      let l = Math.round(p.y), r = Math.round(p.y), lim = Math.max(8, pr.length / 6);
      while (l > 0 && pr[l - 1] > half && Math.round(p.y) - l < lim) l--;
      while (r < pr.length - 1 && pr[r + 1] > half && r - Math.round(p.y) < lim) r++;
      return r - l;
    }).filter(w => w != null && w > 0);
    ws.sort((a, b) => a - b);
    return {
      ys: P.map(p => p.y), vs: P.map(p => p.v), X: L.sizes.map(s => Math.log(s)), n: L.sizes.length,
      // Keep faint detected peaks out of model selection. A reliable protein match may recover an
      // isolated one at a missing band's predicted position, without letting noise choose a model.
      weak: L.peaks.filter(p => p.v >= vmax * 0.05 && p.v < vmax * 0.12),
      anchors: L.anchors || [], bandW: ws.length ? ws[ws.length >> 1] : null, pitch: L.pitch || null
    };
  }
  const predict = (m, x) => m.a + m.b * x + m.c * x * x + (m.d || 0) * x * x * x;
  const slopeAt = (m, x) => m.b + 2 * m.c * x + 3 * (m.d || 0) * x * x;

  /* Protein gels: bands are broad, a quadratic in log(kDa) is a rougher fit over 10–250 kDa than it is
   * for DNA, and prestained markers often have only 6–10 visible bands with uneven spacing. Everything
   * below therefore widens the tolerances and allows more missing bands when mode === 'protein'. */
  function modeTol(mode) { return mode === 'protein' ? { assTol: 0.6, window: 1.6, skipSize: 1.6, priorW: 0.35 } : { assTol: 0.45, window: 1, skipSize: 1, priorW: 1 }; }

  // Order-preserving alignment of ladder sizes to peaks (dynamic programming): sizes run top->bottom
  // like the peaks, so a size can never take a peak below a smaller size's peak.
  function assign(m, D, h, tolFrac, mode) {
    const MT = modeTol(mode);
    const { X, n, ys } = D, np = ys.length, tolBase = h * 0.04;
    const anch = new Map(D.anchors.map(a => [a.k, a.y]));
    const yp = X.map(x => predict(m, x)), tol = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const nb = [k - 1, k + 1].filter(j => j >= 0 && j < n).map(j => Math.abs(yp[j] - yp[k]));
      tol[k] = Math.max(1, Math.min(tolBase, Math.min(...nb) * tolFrac));
    }
    const SKIP_SIZE = MT.skipSize, SKIP_PEAK = 0.35, W = np + 1;
    const cost = new Float32Array((n + 1) * W), from = new Uint8Array((n + 1) * W);
    for (let i = 1; i <= np; i++) { cost[i] = i * SKIP_PEAK; from[i] = 2; }
    for (let k = 1; k <= n; k++) {
      const fixed = anch.has(k - 1);
      cost[k * W] = cost[(k - 1) * W] + (fixed ? 0 : SKIP_SIZE); from[k * W] = 1;
      for (let i = 1; i <= np; i++) {
        let best = cost[(k - 1) * W + i] + (fixed ? 0 : SKIP_SIZE), how = 1;
        const c2 = cost[k * W + i - 1] + SKIP_PEAK;
        if (c2 < best) { best = c2; how = 2; }
        if (!fixed) {
          const d = Math.abs(yp[k - 1] - ys[i - 1]) / tol[k - 1];
          if (d <= 2.5) { const c3 = cost[(k - 1) * W + i - 1] + 0.5 * d * d; if (c3 < best) { best = c3; how = 3; } }
        }
        cost[k * W + i] = best; from[k * W + i] = how;
      }
    }
    const match = new Int32Array(n).fill(-1);
    for (let k = n, i = np; k > 0 || i > 0;) {
      const how = from[k * W + i];
      if (how === 3) { match[k - 1] = i - 1; k--; i--; } else if (how === 2) i--; else k--;
    }
    const res = [], pairs = [];
    let inl = 0, err = 0;
    for (let k = 0; k < n; k++) {
      if (anch.has(k)) { const y = anch.get(k); res.push({ y, matched: false, anchored: true }); pairs.push([X[k], y, 3]); continue; }
      const i = match[k];
      if (i >= 0) {
        const d = Math.abs(yp[k] - ys[i]) / tol[k];
        res.push({ y: ys[i], matched: true, tin: d });
        pairs.push([X[k], ys[i], d <= 1 ? 1 : 0.3]);
        inl += d <= 1 ? 1 : 0.6; err += Math.min(d, 2.5);
      } else res.push({ y: yp[k], matched: false, tin: 9 });
    }
    return { res, pairs, inl, err };
  }

  // candidate linear models from one lane (RANSAC over peak/size pairs), best first
  function ransacModels(D, h, keep, mode) {
    const { ys, X, n, anchors } = D;
    const cands = [];
    const tryModel = (y1, x1, y2, x2) => {
      if (x1 === x2) return;
      const b = (y1 - y2) / (x1 - x2);
      if (b >= 0) return;
      const m = { a: y1 - b * x1, b, c: 0 };
      const r = assign(m, D, h, 0.4, mode);
      cands.push({ m, s: r.inl - 0.3 * r.err });
    };
    if (anchors.length >= 2) tryModel(anchors[0].y, X[anchors[0].k], anchors[1].y, X[anchors[1].k]);
    if (anchors.length) {
      for (const an of anchors) for (let i = 0; i < ys.length; i++) for (let q = 0; q < n; q++) if (q !== an.k) tryModel(an.y, X[an.k], ys[i], X[q]);
    } else {
      for (let i = 0; i < ys.length; i++) for (let j = i + 1; j < ys.length; j++)
        for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) tryModel(ys[i], X[p], ys[j], X[q]);
    }
    cands.sort((a, b) => b.s - a.s);
    const out = [];
    for (const c of cands) {
      if (out.length >= (keep || 20)) break;
      if (out.every(o => Math.abs(o.a - c.m.a) > 2 || Math.abs(o.b - c.m.b) > 0.5)) out.push(c.m);
    }
    return out;
  }

  // weighted polynomial least squares in x (centred for conditioning), degree 1..3
  function fitWeighted(pts, deg) {
    const d = deg + 1, x0 = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const A = Array.from({ length: d }, () => new Array(d + 1).fill(0));
    for (const [x, y, w] of pts) {
      const u = x - x0, v = [1, u, u * u, u * u * u];
      for (let i = 0; i < d; i++) { A[i][d] += w * v[i] * y; for (let j = 0; j < d; j++) A[i][j] += w * v[i] * v[j]; }
    }
    const s = solveN(A, d);
    if (!s) return null;
    const [p0, p1, p2 = 0, p3 = 0] = s;
    // expand back from (x - x0) to x
    return {
      a: p0 - p1 * x0 + p2 * x0 * x0 - p3 * x0 * x0 * x0,
      b: p1 - 2 * p2 * x0 + 3 * p3 * x0 * x0,
      c: p2 - 3 * p3 * x0,
      d: p3
    };
  }
  function solveN(M, n) {
    for (let i = 0; i < n; i++) {
      let p = i;
      for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
      if (Math.abs(M[p][i]) < 1e-12) return null;
      [M[i], M[p]] = [M[p], M[i]];
      for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i] / M[i][i]; for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c]; }
    }
    return Array.from({ length: n }, (_, i) => M[i][n] / M[i][i]);
  }

  // migration must stay monotonic (bigger fragments higher) over the fitted range
  function monotone(m, pts) {
    const xs = pts.map(p => p[0]), lo = Math.min(...xs) - 0.3, hi = Math.max(...xs) + 0.3;
    for (let k = 0; k <= 10; k++) if (slopeAt(m, lo + (hi - lo) * k / 10) >= 0) return false;
    return true;
  }

  function refine(m, Ds, h, mode) {
    for (let it = 0; it < 4; it++) {
      const pts = [];
      Ds.forEach(D => assign(m, D, h, modeTol(mode).assTol, mode).pairs.forEach(p => pts.push(p)));
      if (pts.length < 2) break;
      const span = Math.max(...pts.map(p => p[0])) - Math.min(...pts.map(p => p[0]));
      // more flexible curves only when there are enough bands over a wide enough size range
      const degs = pts.length >= 9 && span > 2.2 ? [3, 2, 1] : pts.length >= 5 ? [2, 1] : [1];
      let next = null;
      for (const dg of degs) { const q = fitWeighted(pts, dg); if (q && monotone(q, pts)) { next = q; break; } }
      if (!next) break;
      m = next;
    }
    return m;
  }

  /* Final assignment as a smooth chain: pick increasing (size, peak) pairs so that the local
   * migration slope (px per ln bp) changes gradually between neighbouring bands. The shared curve
   * m only restricts the search window and acts as a weak prior, so compressed regions (top of the
   * gel, small fragments) follow the data rather than the global fit. */
  function chainAssign(m, D, h, ref, mode) {
    const MT = modeTol(mode);
    const { X, n } = D;
    const anch = new Map(D.anchors.map(a => [a.k, a.y]));
    // peaks (+ anchors as forced pseudo-peaks)
    const pk = D.ys.map((y, j) => ({ y, v: D.vs ? D.vs[j] : 1, anchorOf: -1 }));
    anch.forEach((y, k) => pk.push({ y, v: 1, anchorOf: k }));
    pk.sort((a, b) => a.y - b.y);
    const np = pk.length, vmax = Math.max(1e-9, ...pk.map(p => p.v));
    const yp = X.map(x => predict(m, x));
    const win = Math.max(h * 0.12, 12) * MT.window;
    const pairs = [];
    for (let k = 0; k < n; k++) for (let i = 0; i < np; i++) {
      if (anch.has(k) ? pk[i].anchorOf !== k : pk[i].anchorOf >= 0) continue;
      if (!anch.has(k) && Math.abs(pk[i].y - yp[k]) > win) continue;
      pairs.push({ k, i });
    }
    const NP = pairs.length;
    if (!NP) return null;
    const inGel = k => yp[k] >= 0 && yp[k] <= h;
    const skipSize = k => (anch.has(k) ? 100 : MT.skipSize);
    const endSize = k => (anch.has(k) ? 100 : inGel(k) ? 0.8 : 0.15);
    const skipPeak = i => (pk[i].anchorOf >= 0 ? 100 : 0.25 + 0.75 * pk[i].v / vmax);
    const sumSize = (a, b, f) => { let s = 0; for (let k = a; k < b; k++) s += f(k); return s; };
    const sumPeak = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += skipPeak(i); return s; };
    const slope = (p, q) => (pk[q.i].y - pk[p.i].y) / (X[p.k] - X[q.k]);
    const prior = (p, q) => {
      const sm = -slopeAt(m, (X[p.k] + X[q.k]) / 2), s = slope(p, q);
      return sm > 0 && s > 0 ? 0.6 * MT.priorW * Math.log(s / sm) ** 2 : 2;
    };
    const SMOOTH = 4;
    // optional reference from another lane of the same gel: the same size should run to the same height
    const sig = Math.max(6, h * 0.02);
    const pc = pairs.map(p => {
      const ry = ref ? ref(X[p.k]) : null;
      return ry == null ? 0 : 0.5 * ((pk[p.i].y - ry) / sig) ** 2;
    });
    const start = pairs.map((p, c) => sumSize(0, p.k, endSize) + sumPeak(0, p.i) + pc[c]);
    const dp = new Float64Array(NP * NP).fill(Infinity), back = new Int32Array(NP * NP).fill(-1);
    for (let c = 0; c < NP; c++) {
      const C = pairs[c];
      for (let b = 0; b < c; b++) {
        const B = pairs[b];
        if (B.k >= C.k || B.i >= C.i) continue;
        const sBC = slope(B, C);
        if (!(sBC > 0)) continue;
        const local = sumSize(B.k + 1, C.k, skipSize) + sumPeak(B.i + 1, C.i) + prior(B, C) + pc[c];
        let best = start[b], arg = -1;
        for (let a = 0; a < b; a++) {
          const v = dp[a * NP + b];
          if (v === Infinity) continue;
          const t = v + SMOOTH * Math.log(sBC / slope(pairs[a], B)) ** 2;
          if (t < best) { best = t; arg = a; }
        }
        dp[b * NP + c] = best + local; back[b * NP + c] = arg;
      }
    }
    // best chain end (single-pair chains allowed)
    const tail = p => sumSize(p.k + 1, n, endSize) + sumPeak(p.i + 1, np);
    let bestV = Infinity, bb = -1, bc = -1;
    pairs.forEach((p, c) => { const v = start[c] + tail(p); if (v < bestV) { bestV = v; bb = -1; bc = c; } });
    for (let b = 0; b < NP; b++) for (let c = b + 1; c < NP; c++) {
      const v = dp[b * NP + c];
      if (v === Infinity) continue;
      const t = v + tail(pairs[c]);
      if (t < bestV) { bestV = t; bb = b; bc = c; }
    }
    const chain = [pairs[bc]];
    for (let b = bb, c = bc; b >= 0;) { chain.unshift(pairs[b]); const a = back[b * NP + c]; c = b; b = a; }
    // positions: matched / anchored from the chain, the rest interpolated in ln(bp) or extrapolated
    const res = new Array(n).fill(null);
    chain.forEach(p => { res[p.k] = pk[p.i].anchorOf >= 0 ? { y: pk[p.i].y, matched: false, anchored: true } : { y: pk[p.i].y, matched: true }; });
    const ks = chain.map(p => p.k);
    for (let k = 0; k < n; k++) {
      if (res[k]) continue;
      const lo = ks.filter(q => q < k).pop(), hi = ks.find(q => q > k);
      let y;
      if (lo != null && hi != null) y = res[lo].y + (X[lo] - X[k]) / (X[lo] - X[hi]) * (res[hi].y - res[lo].y);
      else {
        // extrapolate with the slope of the nearest two chain points, falling back to the curve
        const two = lo != null ? ks.filter(q => q < k).slice(-2) : ks.filter(q => q > k).slice(0, 2);
        if (two.length === 2) {
          const s = (res[two[1]].y - res[two[0]].y) / (X[two[0]] - X[two[1]]), ref = lo != null ? two[1] : two[0];
          y = res[ref].y + s * (X[ref] - X[k]);
        } else y = yp[k] + (two.length ? res[two[0]].y - yp[two[0]] : 0);
      }
      res[k] = { y, matched: false };
    }
    return res;
  }

  // piecewise-linear y(ln bp) through a lane's matched bands; null outside their range
  function refCurve(res, X) {
    const pts = res.map((r, k) => [X[k], r.y, r.matched || r.anchored]).filter(p => p[2]).sort((a, b) => a[0] - b[0]);
    if (pts.length < 3) return null;
    return x => {
      if (x < pts[0][0] || x > pts[pts.length - 1][0]) return null;
      for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        return y0 + (x - x0) / (x1 - x0 || 1) * (y1 - y0);
      }
      return null;
    };
  }

  function recoverWeakBands(res, D, h) {
    const known = res.filter(r => r.matched || r.anchored);
    if (known.length < 4 || known.length < D.n * 0.6 || !D.weak.length) return;
    const used = new Set();
    res.forEach((r, k) => {
      if (r.matched || r.anchored || r.y < 0 || r.y >= h) return;
      const gap = Math.min(k ? r.y - res[k - 1].y : Infinity, k + 1 < res.length ? res[k + 1].y - r.y : Infinity);
      const radius = Math.min(Math.max(2, h * 0.015), gap * 0.25);
      const nearby = D.weak.filter(p => p.y >= 0 && p.y < h && Math.abs(p.y - r.y) <= radius);
      // Ambiguous peaks, absent bands and peaks already used by an anchor stay unmatched. Never
      // refit the curve or move strong/manual matches just to accommodate a faint candidate.
      if (nearby.length !== 1) return;
      const p = nearby[0];
      if (used.has(p) || known.some(q => Math.abs(q.y - p.y) < 2)) return;
      res[k] = { y: p.y, matched: true }; used.add(p);
    });
  }

  function finalize(m, D, h, chain, ref, mode) {
    const res = (chain && chainAssign(m, D, h, ref, mode)) || assign(m, D, h, modeTol(mode).assTol, mode).res;
    if (chain && mode === 'protein') recoverWeakBands(res, D, h);
    const inRange = res.filter(r => r.y >= -2 && r.y <= h + 2).length;
    const nm = res.filter(r => r.matched).length;
    let mono = true;
    for (let k = 1; k < res.length; k++) if (res[k].y <= res[k - 1].y) mono = false;
    res.score = mono ? (nm + res.filter(r => r.anchored).length) / Math.max(D.ys.length, inRange, 1) : 0;
    res.matchedCount = nm;
    return res;
  }

  /* Match several marker lanes against one shared curve. lanes: [{peaks, sizes, anchors?, models?}]
   * Returns per-lane arrays [{y, matched, anchored}] with .score / .matchedCount, plus .model. */
  function matchMulti(lanes, h, mode) {
    const Ds = lanes.map(prepLane);
    const fallback = () => lanes.map(L => {
      const n = L.sizes.length, r = L.sizes.map((s, i) => ({ y: h * (0.1 + 0.8 * i / Math.max(1, n - 1)), matched: false }));
      r.score = 0; r.matchedCount = 0; return r;
    });
    let cands = [];
    Ds.forEach((D, i) => {
      if (D.ys.length + D.anchors.length < 2 || D.n < 2) return;
      cands = cands.concat(lanes[i].models || ransacModels(D, h, undefined, mode));
    });
    if (!cands.length) return fallback();
    let best = null, bestS = -Infinity;
    for (const c of cands) {
      const m = refine(c, Ds, h, mode);
      const rs = Ds.map(D => finalize(m, D, h, false, null, mode));
      const s = rs.reduce((a, r) => a + r.score, 0) / rs.length;
      if (s > bestS) { bestS = s; best = rs; best.model = m; best.score = s; }
    }
    // the shared curve fixes the window; the final per-lane assignment is the smooth chain
    if (!matchMulti.fast) {
      const model = best.model;
      Ds.forEach((D, i) => { best[i] = finalize(model, D, h, true, null, mode); });
      if (Ds.length > 1) {
        // the most confident lane becomes the reference for the others
        const r0 = best.reduce((bi, r, i) => (r.score > best[bi].score ? i : bi), 0);
        const ref = refCurve(best[r0], Ds[r0].X);
        if (ref) Ds.forEach((D, i) => { if (i !== r0) best[i] = finalize(model, D, h, true, ref, mode); });
      }
      best.model = model;
      best.score = best.reduce((a, r) => a + r.score, 0) / best.length;
    }
    return best;
  }

  function matchLadder(peaks, sizes, h, anchors, mode) {
    const r = matchMulti([{ peaks, sizes, anchors }], h, mode);
    const out = r[0];
    out.model = r.model;
    return out;
  }

  // Count of distinct sharp bands: used to recognise ladder lanes
  function sharpBandCount(peaks) {
    const vmax = Math.max(0, ...peaks.map(p => p.v));
    return peaks.filter(p => p.v >= vmax * 0.2).length;
  }

  /* Pick ladders for the marker lanes of one gel jointly (they must agree on one migration curve).
   * Returns [{id, score}] per lane, with .score for the combination. */
  // favourite ladders get a bonus per lane: enough to win near-ties, not enough to override a clear misfit
  const FAV_BONUS = 0.05;
  function jointLadders(peaksList, ladders, h, preferIds, mode) {
    matchMulti.fast = true;
    try { return jointLaddersFast(peaksList, ladders, h, preferIds, mode); } finally { matchMulti.fast = false; }
  }
  function jointLaddersFast(peaksList, ladders, h, preferIds, mode) {
    const fav = new Set(Array.isArray(preferIds) ? preferIds : preferIds ? [preferIds] : []);
    const bonus = id => (fav.has(id) ? FAV_BONUS : 0);
    const per = peaksList.map(pk => ladders.map(l => {
      const D = prepLane({ peaks: pk, sizes: l.sizes });
      const models = D.ys.length >= 2 ? ransacModels(D, h, 12, mode) : [];
      const r = models.length ? matchMulti([{ peaks: pk, sizes: l.sizes, models }], h, mode) : null;
      return { id: l.id, sizes: l.sizes, models, score: r ? r.score : 0 };
    }).filter(c => c.score >= (mode === 'protein' ? 0.3 : 0.4)).sort((a, b) => (b.score + bonus(b.id)) - (a.score + bonus(a.id))).slice(0, 7));
    if (per.some(c => !c.length)) return null;
    const combos = per.reduce((acc, cands) => {
      const out = [];
      acc.forEach(a => cands.forEach(c => out.push(a.concat([c]))));
      return out;
    }, [[]]);
    let best = null, bestObj = -Infinity;
    for (const combo of combos) {
      const r = combo.length === 1 ? null : matchMulti(combo.map((c, i) => ({ peaks: peaksList[i], sizes: c.sizes, models: c.models })), h, mode);
      const s = r ? r.score : combo[0].score;
      const obj = s + combo.reduce((a, c) => a + bonus(c.id), 0) / combo.length;
      if (jointLadders.trace) jointLadders.trace.push([combo.map(c => c.id).join('+'), +s.toFixed(3)]);
      if (obj > bestObj) { bestObj = obj; best = combo.map((c, i) => ({ id: c.id, score: r ? r[i].score : c.score })); best.score = s; }
    }
    return best;
  }

  /* How much of a lane does its best-fitting ladder explain?
   * Band count alone cannot tell a marker lane from a sample lane on a crowded gel: a whole-cell
   * lysate lane has more bands than any ladder, and some ladder always fits a subset of them. What
   * separates them is coverage — a real marker lane is almost nothing but ladder bands, while a
   * lysate lane leaves most of its peaks unexplained. Returns null when nothing fits. */
  // products with the same size list (Bio-Rad's four 10–250 standards, for example) fit identically:
  // match one representative per list, in library order
  function distinctSizes(ladders) {
    const seen = new Set();
    return ladders.filter(l => { const k = l.sizes.join(','); if (seen.has(k)) return false; seen.add(k); return true; });
  }

  /* quality = fit × explained, with explained = matched bands / peaks in the lane ≤ bands in the
   * ladder / peaks. That bound lets ladders (largest first) be skipped once they can no longer beat
   * the best fit found, and the caller skip lanes that cannot reach its threshold at all. */
  function markerQuality(peaks, ladders, h, mode, minQuality) {
    if (!peaks.length || !ladders.length) return null;
    const np = Math.max(1, peaks.length);
    const cand = distinctSizes(ladders).map(l => ({ l, ub: Math.min(1, l.sizes.length / np) })).sort((a, b) => b.ub - a.ub);
    if (!cand.length || cand[0].ub < (minQuality || 0)) return null;
    matchMulti.fast = true;
    try {
      let best = null;
      for (const { l, ub } of cand) {
        if (best && ub <= best.quality) break;
        const m = matchLadder(peaks, l.sizes, h, null, mode);
        const explained = m.matchedCount / np, quality = m.score * explained;
        if (!best || quality > best.quality) best = { id: l.id, score: m.score, matched: m.matchedCount, explained, quality };
      }
      return best;
    } finally { matchMulti.fast = false; }
  }
  markerQuality.bound = (peaks, ladders) => Math.min(1, Math.max(0, ...ladders.map(l => l.sizes.length)) / Math.max(1, peaks.length));

  // Rank ladder presets by fit to the detected peaks of one lane
  function rankLadders(peaks, ladders, h, mode) {
    matchMulti.fast = true;
    try {
      return distinctSizes(ladders).map(l => {
        const m = matchLadder(peaks, l.sizes, h, null, mode);
        return { id: l.id, score: m.score, matched: m.matchedCount };
      }).sort((a, b) => (b.score - a.score) || (b.matched - a.matched));
    } finally { matchMulti.fast = false; }
  }

  function fitQuad(pairs) {
    // normal equations for y = a + b x + c x^2
    let S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], T = [0, 0, 0];
    for (const [x, y] of pairs) {
      const v = [1, x, x * x];
      for (let i = 0; i < 3; i++) { T[i] += v[i] * y; for (let j = 0; j < 3; j++) S[i][j] += v[i] * v[j]; }
    }
    const sol = solve3(S, T);
    if (!sol) return null;
    return { a: sol[0], b: sol[1], c: sol[2] };
  }
  function solve3(A, b) {
    const M = A.map((r, i) => r.concat([b[i]]));
    for (let i = 0; i < 3; i++) {
      let p = i;
      for (let r = i + 1; r < 3; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
      if (Math.abs(M[p][i]) < 1e-12) return null;
      [M[i], M[p]] = [M[p], M[i]];
      for (let r = 0; r < 3; r++) if (r !== i) {
        const f = M[r][i] / M[i][i];
        for (let c = i; c < 4; c++) M[r][c] -= f * M[i][c];
      }
    }
    return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
  }

  // Estimate size (bp) at row y from marker bands [{bp, y}] by piecewise log-linear interpolation.
  // Outside the band range it extrapolates from the end segment and says so.
  function estimateSizeInfo(y, bands) {
    const B = bands.filter(b => b.y != null).slice().sort((a, b) => a.y - b.y);
    if (B.length < 2) return null;
    let i = 0;
    while (i < B.length - 2 && y > B[i + 1].y) i++;
    const a = B[i], b = B[i + 1];
    if (b.y === a.y) return null;
    const t = (y - a.y) / (b.y - a.y);
    const tol = 2;   // px: a band sitting right on the outermost marker band is not extrapolated
    return {
      bp: Math.exp(Math.log(a.bp) + t * (Math.log(b.bp) - Math.log(a.bp))),
      extrap: y < B[0].y - tol || y > B[B.length - 1].y + tol,
      range: [B[B.length - 1].bp, B[0].bp]
    };
  }
  function estimateSize(y, bands) { const r = estimateSizeInfo(y, bands); return r ? r.bp : null; }

  /* Exposure quality of one capture of a gel (for picking the best of several exposures).
   * Works on a downsampled copy inside the auto-detected band region. Not "darker is better":
   * clipping is punished hardest, but a short exposure loses on dynamic range use and SNR. */
  const EXPO_W = { clip: 0.45, range: 0.25, snr: 0.30 };
  function exposureScore(img) {
    const sm = downsample(img, 600);
    const s = { w: sm.w, h: sm.h, data: sm.data };
    const bright = detectBright(s);
    const r = autoCrop(s, bright);
    const c = cropImg(s, r), sig = signal(c, bright).data, n = c.data.length;
    let clipped = 0;
    for (let i = 0; i < n; i++) if (c.data[i] >= 0.998) clipped++;
    const clipFrac = clipped / n;
    const [p50, p999] = percentiles(sig, [50, 99.9]);
    // noise: robust spread of horizontal neighbour differences (bands are smooth along x)
    const diffs = new Float32Array(Math.max(1, n - c.h));
    let k = 0;
    for (let y = 0; y < c.h; y++) for (let x = 1; x < c.w; x++) diffs[k++] = Math.abs(sig[y * c.w + x] - sig[y * c.w + x - 1]);
    const mad = percentiles(diffs.subarray(0, k), [50])[0];
    const noise = Math.max(1e-5, 1.4826 * mad / Math.SQRT2);
    const snr = (p999 - p50) / noise;
    const rangeUse = Math.min(1, Math.max(0, p999 - p50) / 0.75);
    const snrScore = Math.min(1, Math.max(0, Math.log10(Math.max(1, snr)) / 2.5));
    const clipScore = Math.max(0, 1 - clipFrac / 0.005);   // 0.5 % clipped pixels = 0
    const score = EXPO_W.clip * clipScore + EXPO_W.range * rangeUse + EXPO_W.snr * snrScore;
    return { score, clipFrac, rangeUse, snr, bright };
  }

  /* Which kind of gel is this? Explainable votes, no model:
   *   chroma    – Coomassie gels are colour images (blue bands on a pale background); EtBr on black is grey
   *   bandWidth – protein bands span much of the lane; DNA bands are thin lines
   *   ladder    – DNA ladders have 10–21 evenly spaced bands, protein markers 6–11 uneven ones
   *   curve     – a straight line in log(size) fits a DNA ladder tightly; prestained markers spread
   * Returns {kind, confidence 0..1, reasons[], score(-1..1)} where score > 0 favours protein. */
  function detectGelType(input) {
    // Import policy: visible blue takes precedence; monochrome sources are DNA.
    // Ignore isolated blue noise below 0.5% of the decoder's sampled pixels.
    const colour = input.colorStats, blue = !!colour && colour.blueFrac >= 0.005;
    if (blue || !colour || colour.chroma < 0.06) {
      return { kind: blue ? 'protein' : 'dna', confidence: 1, score: blue ? 1 : -1, colourRule: true,
        reasons: [{ w: blue ? 1 : -1, code: blue ? 'colour' : 'grey', v: blue ? { blue: Math.round(colour.blueFrac * 1000) / 10 } : {} }] };
    }
    const reasons = [];
    let score = 0, voted = 0;
    // codes, not sentences: the UI translates them; v is the measured value behind the vote
    const add = (w, code, v) => { score += w; voted += Math.abs(w); reasons.push({ w: Math.round(w * 100) / 100, code, v }); };

    // colour (only colour images can be Coomassie; a grey image says nothing)
    if (input.colorStats) {
      const { chroma, blueFrac } = input.colorStats;
      if (chroma > 0.12 && blueFrac > 0.05) add(1.2, 'colour', { chroma: Math.round(chroma * 100), blue: Math.round(blueFrac * 100) });
      else if (chroma < 0.06) add(-0.5, 'grey', { chroma: Math.round(chroma * 100) });
    }

    // band geometry of the lane that looks most like a ladder
    let D = null;
    if (input.peaks) {
      D = prepLane({ peaks: input.peaks, sizes: [], profile: input.profile, pitch: input.pitch });
      if (D.bandW != null && D.pitch) {
        const r = D.bandW / D.pitch;   // band thickness as a fraction of the lane pitch
        // measured on synthetic gels: DNA ladder bands ~0.10 of the pitch, protein marker bands ~0.26.
        // No band is taller than the lane spacing: above that, neighbouring bands merged in the
        // measurement and it says nothing
        if (r > 0.9) { /* unreliable */ }
        else if (r > 0.20) add(1.4, 'broad', { pct: Math.round(r * 100) });
        else if (r < 0.16) add(-1.1, 'thin', { pct: Math.round(r * 100) });
      }
      const cnt = sharpBandCount(input.peaks);
      if (cnt >= 12) add(-0.8, 'manyBands', { n: cnt });
      else if (cnt > 0 && cnt <= 11) add(0.4, 'fewBands', { n: cnt });
    }

    /* How many lanes are full of bands. A DNA gel has one or two ladder lanes and samples with a
     * handful of products; a protein gel of lysates has band-rich lanes all the way across. This
     * does not depend on the lane pitch being right, so it still holds on a crowded gel. */
    if (input.richLanes != null && input.laneCount >= 3) {
      if (input.richLanes >= 3) add(1.1, 'richLanes', { n: input.richLanes });
      else if (input.richLanes <= 1) add(-0.3, 'fewRichLanes', { n: input.richLanes });
    }

    // curvature: how far the best straight line in log(size) misses the matched bands. The caller
    // passes bands already matched to a ladder (curvePts: [ln size, y]); matching here is the fallback
    if ((input.curvePts && input.curvePts.length >= 5) || (input.ladder && input.peaks && input.peaks.length >= 5)) {
      let pts = input.curvePts ? input.curvePts.map(p => [p[0], p[1], true]) : null;
      if (!pts) {
        const md = input.ladder.kind === 'dna' ? 'dna' : 'protein';
        const r = matchLadder(input.peaks, input.ladder.sizes, input.h || 1000, null, md);
        pts = r.map((b, k) => [Math.log(input.ladder.sizes[k]), b.y, b.matched]).filter(p => p[2]);
      }
      if (pts.length >= 5) {
        const n = pts.length, sx = pts.reduce((a, p) => a + p[0], 0) / n, sy = pts.reduce((a, p) => a + p[1], 0) / n;
        let sxy = 0, sxx = 0;
        pts.forEach(p => { sxy += (p[0] - sx) * (p[1] - sy); sxx += (p[0] - sx) ** 2; });
        const k = sxx ? sxy / sxx : 0;
        const resid = pts.reduce((a, p) => a + Math.abs(p[1] - (sy + k * (p[0] - sx))), 0) / n;
        const rel = resid / (input.h || 1000);
        if (rel > 0.018) add(0.9, 'curve', { pct: Math.round(rel * 1000) / 10 });
        else if (rel < 0.01) add(-0.7, 'linear', { pct: Math.round(rel * 1000) / 10 });
      }
    }

    const conf = voted ? Math.min(1, Math.abs(score) / Math.max(1.2, voted * 0.8)) : 0;
    return { kind: score > 0.35 ? 'protein' : 'dna', score, confidence: conf, reasons };
  }

  G.Engine = {
    clamp, percentiles, gaussSmooth, downsample, rotate, cropImg, detectBright, autoLevels, saturation,
    toImageData, deskew, autoCrop, detectLanes, measurePitch, dividedPitch, evenLanes, laneProfile, detectBands, matchLadder, estimateSize, estimateSizeInfo, exposureScore,sharpBandCount, rankLadders, markerQuality, jointLadders, matchMulti, detectLaneLattice, detectGelType,
    orientPoint, orientPixels, orientCode, orientId, orientSwap, composeOrient, orientList: () => ORIENTS.slice()
  };
})(window);


/* js/name-text.js */
/* Lightweight lane-name runs: ordinary text stays a string; optional runs hold only formatting.
 * No HTML is accepted. Existing *italic* names remain readable without exposing markup in editors. */
(function(G){
  'use strict';
  const plain=runs=>runs.map(r=>r.text).join('');
  function normalize(runs){
    const out=[];
    for(const r of runs||[]){
      if(!r||typeof r.text!=='string'||!r.text)continue;
      const n={text:r.text};if(typeof r.italic==='boolean')n.italic=r.italic;
      if(r.script==='sup'||r.script==='sub')n.script=r.script;
      if(r.color==='red')n.color='red';
      const prev=out[out.length-1];
      if(prev&&prev.italic===n.italic&&prev.script===n.script&&prev.color===n.color)prev.text+=n.text;else out.push(n);
    }return out;
  }
  function legacy(value){
    const s=String(value||''),out=[];let at=0,start=0;
    while(at<s.length){
      if(s[at]==='*'&&at+1<s.length&&!/\s/.test(s[at+1])){
        const end=s.indexOf('*',at+1);
        if(end>at+1&&!/\s/.test(s[end-1])){
          if(start<at)out.push({text:s.slice(start,at)});out.push({text:s.slice(at+1,end),italic:true});at=end+1;start=at;continue;
        }
      }at++;
    }
    if(start<s.length)out.push({text:s.slice(start)});return normalize(out);
  }
  function runs(lane){
    const value=String(lane?.name||'');
    if(Array.isArray(lane?.nameRuns)){
      const r=normalize(lane.nameRuns);if(plain(r)===value)return r;
    }return legacy(value);
  }
  function slice(runs,start,end){
    let pos=0;const out=[];
    for(const r of runs){const next=pos+r.text.length,a=Math.max(0,start-pos),b=Math.min(r.text.length,end-pos);if(b>a)out.push({...r,text:r.text.slice(a,b)});pos=next;}
    return normalize(out);
  }
  function edit(runs,value){
    const before=plain(runs);value=String(value);if(before===value)return normalize(runs);
    let a=0,z=0;while(a<Math.min(before.length,value.length)&&before[a]===value[a])a++;
    // Do not split an emoji's surrogate pair while finding a changed range.
    if(a&&/[\uD800-\uDBFF]/.test(before[a-1]))a--;
    while(z<Math.min(before.length,value.length)-a&&before[before.length-1-z]===value[value.length-1-z])z++;
    if(z&&/[\uDC00-\uDFFF]/.test(before[before.length-z]))z--;
    const replacing=before.length-z>a;
    const style=slice(runs,replacing?a:Math.max(0,a-1),replacing?a+1:Math.max(1,a))[0]||runs[0]||{};
    return normalize([...slice(runs,0,a),{...style,text:value.slice(a,value.length-z)},...slice(runs,before.length-z,before.length)]);
  }
  function format(runs,start,end,kind){
    const n=plain(runs).length;start=Math.max(0,Math.min(n,start));end=Math.max(start,Math.min(n,end));if(start===end){start=0;end=n;}
    const middle=slice(runs,start,end),active=middle.length&&middle.every(r=>r.script===kind);
    return normalize([...slice(runs,0,start),...middle.map(r=>{
      const next={...r};
      if(kind==='normal')next.italic=false;
      else if(kind==='italic')next.italic=true;
      else if(kind==='sup'||kind==='sub'){if(active)delete next.script;else next.script=kind;}
      else if(kind==='red')next.color='red';
      else if(kind==='autoColor')delete next.color;
      else if(kind==='clear'){delete next.italic;delete next.script;delete next.color;}
      return next;
    }),...slice(runs,end,n)]);
  }
  function write(lane,r){
    r=normalize(r);lane.name=plain(r);
    if(r.some(r=>r.italic!==undefined||r.script||r.color))lane.nameRuns=r;else delete lane.nameRuns;
  }
  function style(value){
    const s={};if(!value||typeof value!=='object')return s;
    if(Number.isFinite(+value.pt)&&+value.pt>0)s.pt=Math.max(4,Math.min(14,Math.round(+value.pt*2)/2));
    if(value.angle==='auto')s.angle='auto';
    else if(value.angle!=null&&String(value.angle).trim()!==''&&Number.isFinite(+value.angle))s.angle=String(Math.round(Math.max(0,Math.min(90,+value.angle))));
    return s;
  }
  G.NameText={normalize,legacy,runs,plain,slice,edit,format,write,style};
})(window);


/* js/render.js */
/* Figure renderer: project state -> publication SVG (units = pt, 1 pt = 1/72 in).
 * Gel image is embedded as a raster; every label, line and tick is vector.
 */
(function (G) {
  'use strict';
  const MM = 72 / 25.4;
  // Names only: use installed system fonts, never download or embed font files. Keep this allowlist
  // shared by canvas measurement, SVG, PPTX and imported styles (which must not inject CSS/XML).
  const FONTS = Object.freeze({
    Arial: 'Arial, Helvetica, sans-serif',
    'Times New Roman': "'Times New Roman', Times, serif",
    Helvetica: 'Helvetica, Arial, sans-serif',
    Calibri: 'Calibri, Arial, sans-serif',
    Cambria: "Cambria, 'Times New Roman', serif"
  });
  const fontName = name => typeof name === 'string' && Object.prototype.hasOwnProperty.call(FONTS, name) ? name : 'Arial';
  const fontStack = name => FONTS[fontName(name)];
  // Imported colours are tokens, never arbitrary CSS/XML. Default preserves dark-gel box contrast.
  const annotationColor = (value, fallback = '#000') => value === 'red' ? '#d32f2f' : fallback;

  const mctx = document.createElement('canvas').getContext('2d');
  // Font weight: 400 / 500 / 600 / 700 depending on whether the face has them; browsers synthesise
  // the rest. `true` / `false` are the older bold flag and still mean 700 / 400.
  const WEIGHTS = [400, 500, 600, 700];
  const weightOf = w => w === true ? 700 : w === false || w == null || w === '' ? 400 : WEIGHTS.includes(+w) ? +w : 400;
  const weightAttr = w => { const n = weightOf(w); return n === 400 ? '' : ` font-weight="${n}"`; };
  // label markup: *italic* segments
  function parseRuns(text) {
    const parts = String(text).split('*');
    return parts.map((t, i) => ({ t, it: i % 2 === 1 })).filter(r => r.t.length);
  }
  function measureText(text, pt, bold, family) {
    let w = 0;
    for (const r of parseRuns(text)) {
      mctx.font = `${r.it ? 'italic ' : ''}${weightOf(bold)} ${pt * 4}px ${fontStack(family)}`;
      w += mctx.measureText(r.t).width / 4;
    }
    return w;
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  const PH_FILL = '#b4bcc6';   // grey placeholders in the preview (never exported)
  let usedMin = Infinity;      // smallest font size actually printed in the current build (pre-flight check)
  let curWeight = 400;         // figure-wide weight, set by build(); per-item weights override it
  function textEl(text, x, y, pt, anchor, extra, weight) {
    const runs = parseRuns(text).map(r => r.it ? `<tspan font-style="italic">${esc(r.t)}</tspan>` : esc(r.t)).join('');
    if (!(extra || '').includes(PH_FILL) && String(text).trim()) usedMin = Math.min(usedMin, pt);
    return `<text x="${f(x)}" y="${f(y)}" font-size="${f(pt)}" text-anchor="${anchor}"${weightAttr(weight == null ? curWeight : weight)}${extra || ''}>${runs}</text>`;
  }
  function nameMetrics(lane,pt,family,italic,weight){
    const wt=weightOf(weight==null?curWeight:weight);
    let width=0,ascent=0,descent=0,left=0,right=0;
    const runs=G.NameText.runs(lane).map(r=>{
      const size=r.script?pt*.72:pt,shift=r.script==='sup'?-pt*.4:r.script==='sub'?pt*.22:0,it=r.italic??italic;
      mctx.font=`${it?'italic ':''}${wt} ${size*4}px ${fontStack(family)}`;const m=mctx.measureText(r.text),w=m.width/4;
      left=Math.min(left,width-(m.actualBoundingBoxLeft||0)/4);right=Math.max(right,width+(m.actualBoundingBoxRight||m.width)/4);
      ascent=Math.max(ascent,(m.actualBoundingBoxAscent||size*4*.85)/4-shift);
      descent=Math.max(descent,(m.actualBoundingBoxDescent||0)/4+shift);width+=w;
      return {...r,pt:size,shift,italic:it};
    });return {runs,width,ascent,descent,left,right:Math.max(right,width)};
  }
  function nameTextEl(metrics,x,y,pt,anchor,extra,weight){
    let prev=0;
    const text=metrics.runs.map(r=>{
      const dy=r.shift-prev;prev=r.shift;usedMin=Math.min(usedMin,r.pt);
      // dy keeps one horizontal text chunk/anchor. PPTX uses the semantic baseline offset too.
      return `<tspan font-size="${f(r.pt)}" font-style="${r.italic?'italic':'normal'}"${r.color==='red'?' fill="'+annotationColor(r.color)+'"':''} dy="${f(dy)}" data-name-baseline="${f(-r.shift)}">${esc(r.text)}</tspan>`;
    }).join('');
    return `<text data-lane-name="1" x="${f(x)}" y="${f(y)}" font-size="${f(pt)}" text-anchor="${anchor}"${weightAttr(weight == null ? curWeight : weight)}${extra||''}>${text}</text>`;
  }
  function f(v) { return (Math.round(v * 100) / 100).toString(); }

  // ---- multi-line labels ----
  const LEAD = 1.18;   // line spacing, × font size
  // several lines whose last baseline is y (they stack upwards from the line they label)
  function textLines(lines, x, y, pt, anchor, extra, weight) {
    // Keep the semantic paragraph for editable exports; this group has no visual effect in SVG.
    return '<g data-pptx-lines="1">' + lines.map((t, i) => textEl(t, x, y - (lines.length - 1 - i) * pt * LEAD, pt, anchor, extra, weight)).join('') + '</g>';
  }
  /* Break a label into lines no wider than maxW (pt). Typed line breaks (\n) are kept. Chinese /
   * Japanese characters may break anywhere, other words after a space, "-" or "/". *italic* runs are
   * closed at the end of a line and reopened on the next, so every line renders on its own. */
  const CJK = '\\u2E80-\\u9FFF\\uF900-\\uFAFF\\uFF00-\\uFFEF\\u3000-\\u303F';
  const TOKENS = new RegExp(`\\*|[${CJK}]|\\s+|[^\\s*${CJK}]+?[-/]|[^\\s*${CJK}]+`, 'g');
  function wrapText(text, pt, maxW, family, weight) {
    const out = [];
    let it = false;
    String(text).split('\n').forEach(par => {
      let startIt = it, cur = '';
      const line = (s, endIt) => (startIt ? '*' : '') + s.replace(/\s+$/, '') + (endIt ? '*' : '');
      for (const t of par.match(TOKENS) || []) {
        if (t === '*') { cur += t; it = !it; continue; }
        if (cur.trim() && measureText(line(cur + t, it), pt, weight, family) > maxW) {
          out.push(line(cur, it));
          startIt = it;
          cur = /^\s+$/.test(t) ? '' : t;
        } else cur += t;
      }
      out.push(line(cur, it));
    });
    return out.filter((l, i, a) => l.replace(/\*/g, '').trim() || a.length === 1);
  }
  // as few lines as wrapText needs, but evened out: "仕达酱 / 离开" rather than "仕达酱离 / 开"
  function balancedWrap(text, pt, maxW, family, weight) {
    const first = wrapText(text, pt, maxW, family, weight);
    if (first.length < 2) return first;
    let lo = maxW * 0.2, hi = maxW, best = first;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2, l = wrapText(text, pt, mid, family, weight);
      if (l.length <= first.length) { hi = mid; best = l; } else lo = mid;
    }
    return best;
  }

  // Lane column boundaries in crop pixels
  function laneBounds(lanes, cropW) {
    const xs = lanes.map(l => l.x);
    return xs.map((x, i) => [
      i === 0 ? Math.max(0, x - (xs.length > 1 ? (xs[1] - x) / 2 : cropW)) : (xs[i - 1] + x) / 2,
      i === xs.length - 1 ? Math.min(cropW, x + (xs.length > 1 ? (x - xs[i - 1]) / 2 : cropW)) : (x + xs[i + 1]) / 2
    ]);
  }

  // Segments of consecutive visible lanes (hidden lanes are cut out, splice marked with a gap/line)
  function segments(S, cropW) {
    const lanes = S.lanes;
    if (!lanes.length || !lanes.some(l => l.hidden)) return [{ x0: 0, x1: cropW, lanes: lanes.map((_, i) => i) }];
    const b = laneBounds(lanes, cropW);
    const segs = [];
    let cur = null;
    lanes.forEach((l, i) => {
      if (l.hidden) { cur = null; return; }
      if (!cur) { cur = { x0: b[i][0], x1: b[i][1], lanes: [i] }; segs.push(cur); }
      else { cur.x1 = b[i][1]; cur.lanes.push(i); }
    });
    if (segs.length) {
      if (segs[0].lanes[0] === 0) segs[0].x0 = 0;
      const last = segs[segs.length - 1];
      if (last.lanes[last.lanes.length - 1] === lanes.length - 1) last.x1 = cropW;
    }
    return segs;
  }

  // Compose processed gel (canvas of the crop) into final panel raster, cutting hidden lanes.
  // Returns {canvas, map(xCropPx) -> x in panel px, segs, gapPx}
  function composeGel(S, cropCanvas, scalePtPerPx) {
    const W = cropCanvas.width, H = cropCanvas.height;
    const segs = segments(S, W);
    const st = S.style;
    const gapPx = segs.length > 1 ? Math.max(1, Math.round((st.spliceStyle === 'line' ? 0 : st.spliceGapPt) / scalePtPerPx)) : 0;
    let total = 0;
    segs.forEach(s => { s.px0 = Math.round(s.x0); s.px1 = Math.round(s.x1); s.off = total; total += s.px1 - s.px0 + gapPx; });
    total -= gapPx;
    const c = document.createElement('canvas');
    c.width = Math.max(1, total); c.height = H;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, H);
    segs.forEach(s => ctx.drawImage(cropCanvas, s.px0, 0, s.px1 - s.px0, H, s.off, 0, s.px1 - s.px0, H));
    // a position inside a cut-out stretch moves to the next kept segment's start, or with
    // prefer = 'end' to the previous one's end (the right edge of a box that ends in a cut lane)
    const map = (x, prefer) => {
      for (const s of segs) if (x >= s.px0 - 0.5 && x <= s.px1 + 0.5) return s.off + (x - s.px0);
      const next = segs.find(s => s.px0 > x), last = segs.filter(s => s.px1 < x).pop();
      const endOf = s => s.off + s.px1 - s.px0;
      if (prefer === 'end') return last ? endOf(last) : next ? next.off : x;
      return next ? next.off : last ? endOf(last) : x;
    };
    return { canvas: c, map, segs, gapPx };
  }

  function autoAngle(labels, pitchPt, pt, family) {
    const maxW = Math.max(0, ...labels.map(t => typeof t==='object'?t.width:measureText(t, pt, false, family)));
    if (maxW <= pitchPt * 0.9) return 0;
    if (pitchPt >= pt * 1.6) return 45;
    return 90;
  }
  function labelAngle(value) {
    if(value==null||value==='auto'||typeof value!=='number'&&typeof value!=='string'||String(value).trim()==='')return 'auto';
    const n=Number(value);return Number.isFinite(n)?String(Math.round(Math.max(0,Math.min(90,n)))):'auto';
  }

  /* Stack group lines into tiers: a group goes to the lowest tier where neither its line nor its text
   * touches another group's (narrow groups first, so they sit nearest the gel). Using the text's real
   * width — not just the lanes spanned — is what keeps long labels from running into each other. */
  function groupTiers(items, pad) {
    const tiers = [];
    items.map((o, i) => i).sort((p, q) => (items[p].x1 - items[p].x0) - (items[q].x1 - items[q].x0)).forEach(i => {
      const o = items[i];
      let t = 0;
      while ((tiers[t] || []).some(q => !(o.ext1 + pad < q.ext0 || o.ext0 - pad > q.ext1))) t++;
      (tiers[t] = tiers[t] || []).push(o);
      o.tier = t;
    });
    return tiers;
  }

  /* Build SVG. imgHref = data URL / blob URL of composed gel raster. Returns {svg, w, h, warnings} */
  function build(S, gel, imgHref) {
    usedMin = Infinity;
    // per-item sizes: an item's own pt wins, then the row-wide size (lane names, marker labels), then the figure font
    const st = S.style, pt = st.fontPt, lw = st.lineWidthPt;
    curWeight = 400;   // legacy global weight is ignored; every item carries its own weight
    const family = fontName(st.fontFamily), FONT = fontStack(family);
    const measure = (text, size, weight) => measureText(text, size, weight == null ? curWeight : weight, family);
    const vertical = (text, size, weight) => {
      const wt = weightOf(weight == null ? curWeight : weight);
      let ascent = 0, descent = 0;
      for (const r of parseRuns(text)) {
        mctx.font = `${r.it ? 'italic ' : ''}${wt} ${size * 4}px ${FONT}`;
        const m = mctx.measureText(r.t);
        ascent = Math.max(ascent, Number.isFinite(m.fontBoundingBoxAscent) ? m.fontBoundingBoxAscent / 4 : Math.max((m.actualBoundingBoxAscent || 0) / 4, size * 0.85));
        descent = Math.max(descent, Number.isFinite(m.fontBoundingBoxDescent) ? m.fontBoundingBoxDescent / 4 : Math.max((m.actualBoundingBoxDescent || 0) / 4, size * 0.45));
      }
      return { ascent, descent };
    };
    const lp = st.lanePt || pt, mp = st.markerPt || pt;
    const warnings = [], overlaps = [];
    const overlap = msg => { warnings.push(msg); overlaps.push(msg); };
    const Wpx = gel.canvas.width, Hpx = gel.canvas.height;
    const W = st.gelWidthMm * MM, sc = W / Wpx, H = Hpx * sc;
    const els = [];
    const box = { x0: 0, y0: 0, x1: W, y1: H };
    const grow = (x0, y0, x1, y1) => { box.x0 = Math.min(box.x0, x0); box.y0 = Math.min(box.y0, y0); box.x1 = Math.max(box.x1, x1); box.y1 = Math.max(box.y1, y1); };

    els.push(`<image ${S.preview ? 'data-edit="gel" ' : ''}x="0" y="0" width="${f(W)}" height="${f(H)}" preserveAspectRatio="none" href="${imgHref}" xlink:href="${imgHref}"/>`);
    // splice marker lines: they must contrast with the gel background, which is dark when the source
    // is bright-bands-on-dark and not inverted (or the other way round) — not simply when inverted
    if (gel.segs.length > 1 && st.spliceStyle === 'line') {
      const darkBg = !!S.bright !== !!S.levels.invert;
      gel.segs.slice(1).forEach(s => {
        const x = s.off * sc;
        els.push(`<line x1="${f(x)}" y1="0" x2="${f(x)}" y2="${f(H)}" stroke="${darkBg ? '#fff' : '#000'}" stroke-width="${f(Math.max(lw, 0.5))}"/>`);
      });
    }
    if (st.frame) els.push(`<rect x="0" y="0" width="${f(W)}" height="${f(H)}" fill="none" stroke="#000" stroke-width="${f(lw)}"/>`);

    const vis = S.lanes.map((l, i) => ({ l, i })).filter(o => !o.l.hidden);
    const X = (i) => gel.map(S.lanes[i].x) * sc;
    let pitch = Infinity;
    for (let k = 1; k < vis.length; k++) pitch = Math.min(pitch, X(vis[k].i) - X(vis[k - 1].i));
    if (!isFinite(pitch)) pitch = W;

    // Units belong to the marker scale, not to the lane-name/condition table. Place them just below
    // the gel's top edge, in the side margin. This keeps the condition table close to the image
    // without spending an empty row on the heading. Crop-edge values may limit the space available.
    const markers = (S.markers || []).filter(mk => mk.bands && mk.bands.length && S.lanes[mk.lane]);
    const sides = markers.map(mk => mk.side !== 'auto' ? mk.side : (S.lanes[mk.lane].x < S.crop.w / 2 ? 'left' : 'right'));
    if (markers.length === 2 && sides[0] === sides[1]) {
      if (markers[0].side === 'auto') sides[0] = 'left';
      if (markers[1].side === 'auto') sides[1] = 'right';
    }
    const shownBands = mk => mk.bands.filter(b => b.show && b.y != null && b.y >= 0 && b.y <= Hpx);
    // Inline units ("5000 bp") carry the unit on every number, so they must not also print a header
    const unitMarkers = markers.filter(mk => mk.unit !== 'auto' && mk.unit !== 'none' && !G.Ladders.isInlineUnit(mk.unit) && shownBands(mk).length);
    const hasUnits = unitMarkers.length > 0;
    const firstBandY = hasUnits ? Math.min(...unitMarkers.flatMap(mk => shownBands(mk).map(b => b.y * sc))) : Infinity;
    const unitRowY = Math.min(mp + 1, firstBandY - mp * 1.2);

    // ---- top stack (y grows negative) ----
    let yTop = -st.labelGapPt;
    // lane numbers
    if (st.laneNumbers && vis.length) {
      // default: the well number, so the figure matches the notebook even after lanes are cut
      let n = 0;
      vis.forEach(o => {
        n++; const num = String(st.laneNumberMode === 'seq' ? n : (o.l.src != null ? o.l.src : o.i) + 1), x = X(o.i);
        els.push(textEl(num, x, yTop, pt, 'middle'));
        // Numbers need their own bounds: unnamed lanes have preview-only placeholders, which used
        // to conceal the missing export margin and leave the entire number row outside the SVG.
        const half = measure(num, pt) / 2, v = vertical(num, pt);
        grow(x - half, yTop - v.ascent, x + half, yTop + v.descent);
      });
      yTop -= pt * 1.25;
    }
    // condition rows (+/- matrix), bottom row closest to the gel
    // preview mode: editable elements carry data-edit, empty slots show grey placeholders
    const P = !!S.preview;
    const ed = (attrs, inner) => P ? `<g ${attrs} class="ed">${inner}</g>` : inner;
    const phStyle = ` fill="${PH_FILL}"`;
    const conds = (S.conditions || []).map((c, r) => Object.assign({ r }, c)).filter(c => P || c.name || c.values.some(v => v));
    const leftUnits = unitMarkers.filter(mk => sides[markers.indexOf(mk)] === 'left');

    /* Lane names usually sit directly above the gel and condition rows are stacked above THEM, so
     * adding a row never pushes the names (and the marker lane's label) away from the image. Journals
     * that put the condition matrix nearest the gel can switch back with laneNamesAboveConditions. */
    const namesFirst = st.laneNamesAboveConditions !== true;
    let rowNameX = -st.labelGapPt * 2;
    /* In the legacy order the condition rows sit directly on the gel, where their left-hand names can
     * collide with the marker unit header anchored in the side margin. Measure and shift only then. */
    const shiftConditionsForUnits = () => {
      if (!leftUnits.length || !conds.length) return;
      // Font substitutions have different descenders (notably Firefox/Linux). Measure them rather
      // than assuming a fixed fraction of the point size; shift only named rows that would collide.
      const headerTop = unitRowY - Math.max(...leftUnits.map(mk => vertical(`(${mk.unit === 'kDa' ? 'kDa' : mk.unit === 'kb' ? 'kb' : 'bp'})`, mp).ascent));
      let cy = yTop, shift = 0;
      for (let k = conds.length - 1; k >= 0; k--) {
        const c = conds[k], cp = c.pt || pt, name = c.name || (P ? G.L('条件', 'Condition') : '');
        // A small optical gap scales with the larger label, also covering native-scale SVG hinting.
        if (name) shift = Math.max(shift, cy + vertical(name, cp).descent + 0.5 + Math.max(mp, cp) / 8 - headerTop);
        cy -= cp * 1.3;
      }
      yTop -= shift;
    };
    // the lane-name block is emitted by a function so the two orders share one implementation
    // `angle` is the angle actually used for shared labels; the slider reads it back via fig.angle
    let angle = 0;
    const drawLaneNames = () => {
      const names = vis.map(o => o.l.name || (P ? String((o.l.src != null ? o.l.src : o.i) + 1) : ''));
      if (!names.some(t => t.trim())) return;
      const chosen = labelAngle(st.labelAngle);
      const labels = vis.map((o, k) => {
        const own = G.NameText.style(o.l.nameStyle), size = own.pt || lp;
        const weight = weightOf(o.l.weight == null ? curWeight : o.l.weight);
        const metrics = nameMetrics(o.l.name ? o.l : { name: names[k] }, size, family, !!st.laneItalic, weight);
        return { own, size, metrics, weight };
      });
      const angle0 = chosen === 'auto' ? autoAngle(labels.map(l => l.metrics), pitch, lp, family) : +chosen;
      angle = angle0;
      const extraDescent = Math.max(0, ...labels.map(l => l.metrics.runs.some(r => r.script) ? l.metrics.descent - l.size * .2 : 0));
      const baseline = yTop - extraDescent;
      let hMax = lp, anyTilt = false, wideHorizontal = false, narrowTilt = false;
      vis.forEach((o, vi) => {
        const t = names[vi];
        if (!t.trim()) return;
        const extra = o.l.name ? '' : phStyle, src = o.l.src != null ? o.l.src : o.i;
        const { own, size, metrics, weight } = labels[vi], tw = metrics.width, x = X(o.i);
        const tilt = own.angle == null ? angle0 : own.angle === 'auto' ? autoAngle([metrics], pitch, size, family) : +own.angle;
        if (o.l.name && tilt === 0 && tw > pitch * 1.02) wideHorizontal = true;
        if (o.l.name && tilt !== 0 && pitch < size * 1.15) narrowTilt = true;
        const rad = tilt * Math.PI / 180, sn = Math.sin(rad), cs = Math.cos(rad);
        if (tilt === 0 || !o.l.name) {
          // placeholders stay horizontal: a rotated lone digit reads like a stray glyph
          els.push(ed(`data-edit="lane" data-src="${src}"`, o.l.name ? nameTextEl(metrics, x, baseline, size, 'middle', extra, weight) : textEl(t, x, baseline, size, 'middle', extra)));
          grow(x - tw / 2 + metrics.left, baseline - Math.max(size, metrics.ascent), x - tw / 2 + metrics.right, baseline + metrics.descent);
          hMax = Math.max(hMax, size, metrics.ascent);
        } else {
          anyTilt = true;
          // rotated text grows up-right from the lane centre; offset so the text's centre line sits on the lane
          const ox = x + size * .35 * sn, oy = baseline;
          els.push(ed(`data-edit="lane" data-src="${src}"`, `<g transform="translate(${f(ox)},${f(oy)}) rotate(${-tilt})">${nameTextEl(metrics, 0, 0, size, 'start', extra, weight)}</g>`));
          hMax = Math.max(hMax, tw * sn + size * cs * .8, tw * sn + metrics.ascent * cs);
          for (const xx of [metrics.left, metrics.right]) for (const yy of [-Math.max(size, metrics.ascent), metrics.descent]) { const gx = ox + xx * cs + yy * sn, gy = oy - xx * sn + yy * cs; grow(gx, gy, gx, gy); }
        }
      });
      if (narrowTilt) overlap(G.L('泳道过窄：即使 90° 标签也会重叠，请减小字号或增大图宽', 'Lanes are too narrow: even 90° labels overlap; use a smaller font or a wider figure'));
      if (wideHorizontal) overlap(G.L('水平泳道标签可能重叠，请调节该泳道的角度、字号或图宽', 'Horizontal lane labels may overlap; adjust the lane angle, font size or figure width'));
      yTop = baseline - (anyTilt ? hMax + lp * .35 : Math.max(lp, ...labels.map(l => Math.max(l.size, l.metrics.ascent))) * 1.3);
    };
    const drawConditions = () => {
      for (let k = conds.length - 1; k >= 0; k--) {
        const c = conds[k], cp = c.pt || pt, cw = weightOf(c.weight == null ? curWeight : c.weight);
        vis.forEach(o => {
          const v = c.values[o.i], src = o.l.src != null ? o.l.src : o.i;
          // a wide invisible hit area makes each cell easy to click in the preview
          const hit = P ? `<rect x="${f(X(o.i) - Math.min(pitch, 20) * 0.45)}" y="${f(yTop - cp)}" width="${f(Math.min(pitch, 20) * 0.9)}" height="${f(cp * 1.25)}" fill="transparent"/>` : '';
          if (v) els.push(ed(`data-edit="cond" data-r="${c.r}" data-src="${src}"`, hit + textEl(v, X(o.i), yTop, cp, 'middle', ` fill="${annotationColor(c.color)}"`, cw)));
          else if (P) els.push(ed(`data-edit="cond" data-r="${c.r}" data-src="${src}"`, hit + textEl('·', X(o.i), yTop, cp, 'middle', phStyle, cw)));
        });
        const nm = c.name || (P ? G.L('条件', 'Condition') : '');
        if (nm) {
          els.push(ed(`data-edit="condname" data-r="${c.r}"`, textEl(nm, rowNameX, yTop, cp, 'end', c.name ? ` fill="${annotationColor(c.color)}"` : phStyle, cw)));
          grow(rowNameX - measure(nm, cp, cw), yTop - cp, 0, yTop);
        }
        yTop -= cp * 1.3;
      }
    };
    if (namesFirst) { drawLaneNames(); shiftConditionsForUnits(); drawConditions(); }
    else { shiftConditionsForUnits(); drawConditions(); drawLaneNames(); }
    // groups: line spanning lanes + shared text above
    const groups = (S.groups || []).filter(g => g.from != null && g.to != null && S.lanes[g.from] && S.lanes[g.to]);
    if (groups.length) {
      // a label wider than its line: wrap it to the line (default), shrink it (not below minFontPt),
      // or keep one line; whatever still sticks out is moved up a tier instead of overlapping
      const fit = st.groupFit || 'wrap', minPt = st.minFontPt || 5;
      const half = Math.min(pitch, W) * 0.42;
      const items = groups.map((g, k) => {
        const a = Math.min(g.from, g.to), b = Math.max(g.from, g.to);
        // one line piece per spliced segment: a group line must never bridge a splice gap
        const runs = [];
        gel.segs.forEach(sg => {
          const ins = (sg.lanes || []).filter(i => i >= a && i <= b && !S.lanes[i].hidden);
          if (ins.length) runs.push([X(ins[0]) - half, X(ins[ins.length - 1]) + half]);
        });
        if (!runs.length) runs.push([X(a) - half, X(b) + half]);
        const x0 = runs[0][0], x1 = runs[runs.length - 1][1], cx = (x0 + x1) / 2;
        const gp = g.pt || pt, gw = weightOf(g.weight == null ? curWeight : g.weight), text = g.text || (P ? G.L('点击输入', 'Click to type') : '');
        let size = gp, lines = text ? String(text).split('\n') : [];
        const widest = () => Math.max(0, ...lines.map(t => measure(t, size, gw)));
        const room = Math.max(x1 - x0, gp * 2);
        if (g.text && widest() > room) {
          if (fit === 'wrap') lines = balancedWrap(g.text, size, room, family, gw);
          else if (fit === 'shrink') size = Math.max(Math.min(minPt, gp), gp * room / widest());
        }
        const tw = widest();
        // from the line up to the top of the text
        const h = lines.length ? size * 0.3 + (lines.length - 1) * size * LEAD + size : pt;
        return { g, k, runs, x0, x1, cx, size, gw, lines, tw, h, placeholder: !g.text, ext0: Math.min(x0, cx - tw / 2), ext1: Math.max(x1, cx + tw / 2) };
      });
      // neighbouring groups' lines are 0.16 pitch apart by design: a small margin keeps them on one tier
      const tiers = groupTiers(items, pt * 0.25);
      const tierH = tiers.map(ts => Math.max(pt * 1.7, ...ts.map(o => o.h + pt * 0.4)));
      const base = yTop - pt * 0.15;
      const tierY = t => base - tierH.slice(0, t).reduce((s, v) => s + v, 0);
      items.forEach(o => {
        const y = tierY(o.tier);
        const col = annotationColor(o.g.color);
        o.runs.forEach(([r0, r1]) => {
          els.push(`<line x1="${f(r0)}" y1="${f(y)}" x2="${f(r1)}" y2="${f(y)}" stroke="${col}" stroke-width="${f(lw)}"/>`);
          if (st.groupTicks) {
            els.push(`<line x1="${f(r0)}" y1="${f(y)}" x2="${f(r0)}" y2="${f(y + pt * 0.35)}" stroke="${col}" stroke-width="${f(lw)}"/>`);
            els.push(`<line x1="${f(r1)}" y1="${f(y)}" x2="${f(r1)}" y2="${f(y + pt * 0.35)}" stroke="${col}" stroke-width="${f(lw)}"/>`);
          }
        });
        if (o.lines.length) {
          els.push(ed(`data-edit="group" data-k="${o.g.k != null ? o.g.k : o.k}"`, textLines(o.lines, o.cx, y - o.size * 0.3, o.size, 'middle', o.placeholder ? phStyle : ` fill="${col}"`, o.gw)));
          grow(o.cx - o.tw / 2, y - o.h, o.cx + o.tw / 2, y);
        }
        grow(o.x0, y - pt, o.x1, y);
      });
      yTop = tierY(tiers.length);
    }

    // ---- marker size labels (one column per marker; left/right of the gel) ----
    const tick = st.tickLenPt;
    const extent = { left: 0, right: 0 };   // how far labels already reach beyond the gel edge
    markers.forEach((mk, mi) => {
      const shown = shownBands(mk);
      // Hidden/out-of-crop labels still calibrate sizes, but must not reserve an invisible column.
      if(!shown.length)return;
      const side = sides[mi];
      const off = extent[side] ? extent[side] + 3 : 0;  // a second column on the same side sits further out
      let maxTw = 0;
      shown.forEach(b => {
        const col = annotationColor(b.color, annotationColor(mk.color));
        const attrs = `data-edit="marker" data-marker="${mk.src != null ? mk.src : mi}" data-band="${mk.bands.indexOf(b)}"`;
        const y = b.y * sc, label = G.Ladders.fmt(b.bp, mk.unit), mw = weightOf(mk.weight == null ? curWeight : mk.weight);
        const tw = measure(label, mp, mw); maxTw = Math.max(maxTw, tw);
        if (side === 'left') {
          if (!off) els.push(`<line x1="${f(-tick - 1)}" y1="${f(y)}" x2="${f(-1)}" y2="${f(y)}" stroke="${col}" stroke-width="${f(lw)}"/>`);
          els.push(ed(attrs, textEl(label, -tick - 2.5 - off, y + mp * 0.35, mp, 'end', ` fill="${col}"`, mw)));
          grow(-tick - 2.5 - off - tw, y - mp, 0, y + mp);
        } else {
          if (!off) els.push(`<line x1="${f(W + 1)}" y1="${f(y)}" x2="${f(W + 1 + tick)}" y2="${f(y)}" stroke="${col}" stroke-width="${f(lw)}"/>`);
          els.push(ed(attrs, textEl(label, W + tick + 2.5 + off, y + mp * 0.35, mp, 'start', ` fill="${col}"`, mw)));
          grow(W, y - mp, W + tick + 2.5 + off + tw, y + mp);
        }
      });
      for (let k = 1; k < shown.length; k++) if ((shown[k].y - shown[k - 1].y) * sc < mp * 0.95) {
        overlap(G.L('部分 Marker 标签间距过小会重叠，可点"精简标签"或手动取消勾选', 'Some marker labels are too close and overlap; click "Thin labels" or untick some')); break;
      }
      // the unit header is as wide as the unit actually in use: "(kDa)" is wider than "(bp)"
      const unitText = mk.unit !== 'auto' && mk.unit !== 'none' && !G.Ladders.isInlineUnit(mk.unit) ? `(${mk.unit === 'kb' || mk.unit === 'kb-inline' ? 'kb' : mk.unit === 'kDa' || mk.unit === 'kDa-inline' ? 'kDa' : 'bp'})` : '';
      const unitW = unitText ? measure(unitText, mp, weightOf(mk.weight == null ? curWeight : mk.weight)) : 0;
      if (unitText && shown.length) {
        const ux = side === 'left' ? -tick - 2.5 - off : W + tick + 2.5 + off;
        const uy = unitRowY;
        els.push(ed(`data-edit="marker" data-marker="${mk.src != null ? mk.src : mi}" data-band="-1"`, textEl(unitText, ux, uy, mp, side === 'left' ? 'end' : 'start', ` fill="${annotationColor(mk.color)}"`, weightOf(mk.weight == null ? curWeight : mk.weight))));
        grow(side === 'left' ? ux - unitW : ux, uy - mp * 1.2, side === 'left' ? 0 : ux + unitW, uy + mp * 0.3);
      }
      extent[side] = tick + 2.5 + off + Math.max(maxTw, unitW);
    });

    // ---- arrows (expected product): free side preferred, otherwise outside the marker labels ----
    const arrows = (S.arrows || []).filter(a => a.y != null);
    const defSide = !extent.right ? 'right' : !extent.left ? 'left' : 'right';
    const reach = { left: extent.left, right: extent.right };   // outermost edge reached so far, per side
    // what occupies each side at which heights, so a bracket only steps past things it would hit
    const occ = { left: [], right: [] };
    ['left', 'right'].forEach(sd => { if (extent[sd]) occ[sd].push({ y0: -Infinity, y1: Infinity, ext: extent[sd] }); });
    // band marks: an arrowhead, or a text symbol (* for a non-specific band, # for a degradation product)
    const SYM = { star: '*', hash: '#', dagger: '†' };
    arrows.forEach((a, k) => {
      const col = annotationColor(a.color);
      const y = a.y * sc, side = a.side || defSide, pt = a.pt || st.fontPt;   // this arrow's own size
      const s = pt * 0.75, label = a.label != null ? a.label : (a.text || '');
      const off = extent[side] ? extent[side] + 2 : 0;
      const attrs = `data-edit="arrow" data-k="${a.k != null ? a.k : k}"`;
      const glyph = SYM[a.sym];
      const gw = glyph ? measure(glyph, pt * 1.15) : s * 1.3;   // width of the mark itself
      const tw = measure(label, pt);
      // written out directly: textEl would read "*" as the start of italic markup and drop it
      const mark = (x, dir) => glyph
        ? `<text x="${f(x + dir * gw / 2)}" y="${f(y + pt * (a.sym === 'star' ? 0.62 : 0.4))}" font-size="${f(pt * 1.15)}" text-anchor="middle" fill="${col}">${esc(glyph)}</text>`
        : `<path d="M${f(x)},${f(y)} L${f(x + dir * s * 1.3)},${f(y - s * 0.6)} L${f(x + dir * s * 1.3)},${f(y + s * 0.6)} Z" fill="${col}"/>`;
      if (side === 'right') {
        const x = W + 1.5 + off;
        const hit = P ? `<rect x="${f(x - 1)}" y="${f(y - pt * 0.8)}" width="${f(gw + 4 + tw)}" height="${f(pt * 1.6)}" fill="transparent"/>` : '';
        els.push(ed(attrs, hit + mark(x, 1) + (label ? textEl(label, x + gw + 2, y + pt * 0.35, pt, 'start', ` fill="${col}"`) : '')));
        grow(W, y - pt, x + gw + 2 + tw, y + pt);
        reach.right = Math.max(reach.right, 1.5 + off + gw + 2 + tw);
        occ.right.push({ y0: y - pt * 0.7, y1: y + pt * 0.7, ext: 1.5 + off + gw + 2 + tw });
      } else {
        const x = -1.5 - off;
        const hit = P ? `<rect x="${f(x - gw - 3 - tw)}" y="${f(y - pt * 0.8)}" width="${f(gw + 4 + tw)}" height="${f(pt * 1.6)}" fill="transparent"/>` : '';
        els.push(ed(attrs, hit + mark(x, -1) + (label ? textEl(label, x - gw - 2, y + pt * 0.35, pt, 'end', ` fill="${col}"`) : '')));
        grow(x - gw - 2 - tw, y - pt, 0, y + pt);
        reach.left = Math.max(reach.left, 1.5 + off + gw + 2 + tw);
        occ.left.push({ y0: y - pt * 0.7, y1: y + pt * 0.7, ext: 1.5 + off + gw + 2 + tw });
      }
    });

    // ---- side brackets: a vertical bar spanning a size range (smear, (Ub)n, dimer …) ----
    const brackets = (S.brackets || []).filter(b => b.y2 > b.y1);
    brackets.forEach((b, k) => {
      const side = b.side || defSide, y1 = b.y1 * sc, y2 = b.y2 * sc, bp = b.pt || pt;
      const label = b.text || (P ? G.L('点击输入', 'Click to type') : '');
      const tw = label ? measure(label, bp, b.weight) : 0, tk = pt * 0.45;
      // clear of whatever already sits on that side at these heights (marker labels, arrows, brackets)
      let off = 2.5;
      occ[side].filter(o => !(y2 < o.y0 - pt * 0.3 || y1 > o.y1 + pt * 0.3)).forEach(o => { off = Math.max(off, o.ext + 2.5); });
      const dir = side === 'right' ? 1 : -1, xb = (side === 'right' ? W : 0) + dir * (off + tk);
      const attrs = `data-edit="bracket" data-k="${b.k != null ? b.k : k}"`;
      const path = `M${f(xb - dir * tk)},${f(y1)} L${f(xb)},${f(y1)} L${f(xb)},${f(y2)} L${f(xb - dir * tk)},${f(y2)}`;
      const ty = (y1 + y2) / 2 + bp * 0.35, tx = xb + dir * 2;
      const hit = P ? `<rect x="${f(Math.min(xb - dir * tk, tx + dir * tw) - 1)}" y="${f(y1 - 1)}" width="${f(tk + 2 + tw + 2)}" height="${f(y2 - y1 + 2)}" fill="transparent"/>` : '';
      els.push(ed(attrs, hit + `<path d="${path}" fill="none" stroke="${annotationColor(b.color)}" stroke-width="${f(lw)}"/>` +
        (label ? textEl(label, tx, ty, bp, side === 'right' ? 'start' : 'end', b.text ? ` fill="${annotationColor(b.color)}"` : phStyle, b.weight) : '')));
      const end = off + tk + 2 + tw;
      occ[side].push({ y0: y1, y1: y2, ext: end });
      if (side === 'right') { grow(W, y1, W + end, y2); reach.right = Math.max(reach.right, end); }
      else { grow(-end, y1, 0, y2); reach.left = Math.max(reach.left, end); }
    });

    // ---- region boxes on the gel, optionally enlarged beside the figure ----
    const darkBg = !!S.bright !== !!S.levels.invert;
    const boxCol = darkBg ? '#fff' : '#000';
    const boxes = (S.boxes || []);
    let insetY = 0;
    boxes.forEach((b, k) => {
      const x0 = gel.map(b.x) * sc, x1 = gel.map(b.x + b.w, 'end') * sc, y0 = b.y * sc, y1 = (b.y + b.h) * sc;
      const bw = Math.max(1, x1 - x0), bh = Math.max(1, y1 - y0);
      const dash = b.dash !== false ? ` stroke-dasharray="${f(pt * 0.45)} ${f(pt * 0.3)}"` : '';
      const sw = f(Math.max(lw, 0.5));
      const attrs = `data-edit="box" data-k="${b.k != null ? b.k : k}"`;
      const label = b.text || '', bp = b.pt || pt;
      // the label sits just above the box in the box colour; a box at the top edge of the gel takes
      // it inside, so it never runs into the lane names or the +/− rows above the gel
      const inside = y0 - bp * 1.3 < 0, ly = inside ? y0 + bp * 1.05 : y0 - bp * 0.3, col = annotationColor(b.color, boxCol), lcol = col;
      const lx = inside ? x0 + bp * 0.3 : x0;
      // in the preview only the frame is clickable, so clicks inside still reach the gel (arrow tool)
      const hitB = P ? `<rect x="${f(x0)}" y="${f(y0)}" width="${f(bw)}" height="${f(bh)}" fill="none" stroke="transparent" stroke-width="${f(pt * 0.9)}" pointer-events="stroke"/>` : '';
      els.push(ed(attrs, hitB + `<rect x="${f(x0)}" y="${f(y0)}" width="${f(bw)}" height="${f(bh)}" fill="none" stroke="${col}" stroke-width="${sw}"${dash}/>` +
        (label ? textEl(label, lx, ly, bp, 'start', ` fill="${lcol}"`, b.weight) : '')));
      if (label) grow(lx, ly - bp, lx + measure(label, bp, b.weight), ly + bp * .3);
      const z = +b.zoom || 0;
      if (z >= 2) {
        // enlarged copy of the boxed region, right of everything, from the same raster (no resampling
        // in the file: the viewer scales it), framed the same way and carrying the same label
        let iw = bw * z, ih = bh * z;
        const maxH = Math.max(H, pt * 6);
        if (ih > maxH) { iw *= maxH / ih; ih = maxH; }
        const iy = Math.max(insetY, Math.min(y0, Math.max(0, H - ih)));
        // beside the gel, past only what occupies the right side at the inset's own heights
        let clear = 0;
        occ.right.filter(o => !(iy + ih < o.y0 - pt || iy - pt * 1.4 > o.y1 + pt)).forEach(o => { clear = Math.max(clear, o.ext); });
        const ix = W + clear + pt * 1.2;
        els.push(ed(attrs, `<svg x="${f(ix)}" y="${f(iy)}" width="${f(iw)}" height="${f(ih)}" viewBox="${f(x0)} ${f(y0)} ${f(bw)} ${f(bh)}" preserveAspectRatio="none" overflow="hidden">` +
          `<image x="0" y="0" width="${f(W)}" height="${f(H)}" preserveAspectRatio="none" href="${imgHref}" xlink:href="${imgHref}"/></svg>` +
          `<rect x="${f(ix)}" y="${f(iy)}" width="${f(iw)}" height="${f(ih)}" fill="none" stroke="${annotationColor(b.color)}" stroke-width="${sw}"${dash}/>` +
          (label ? textEl(label, ix, iy - bp * 0.3, bp, 'start', ` fill="${annotationColor(b.color)}"`, b.weight) : '')));
        grow(ix, iy - (label ? bp * 1.3 : 0), ix + Math.max(iw, label ? measure(label, bp, b.weight) : 0), iy + ih);
        insetY = iy + ih + pt * 1.6;
      }
    });

    /* ---- notes drawn inside the gel: free text and arrows placed by the user ----
     * Coordinates are crop-relative and independent of the lane splices for y; x goes through
     * gel.map so a note stays on its lane when another lane is cut. Arrow angle is the direction
     * its head points (0° = right, 90° = down); `len` is a fraction of the crop width. */
    const noteColor = n => annotationColor(n.color, darkBg ? '#fff' : '#000');
    (S.notes || []).forEach((n, k) => {
      const np = n.pt || pt, ang = Number.isFinite(+n.angle) ? +n.angle : 0, rad = ang * Math.PI / 180;
      const cs = Math.cos(rad), sn = Math.sin(rad), attrs = `data-edit="note" data-k="${n.k != null ? n.k : k}"`;
      // legacy arrow-only note (kept so old projects keep working)
      if (n.kind === 'arrow') {
        const len = Math.max(4, Math.abs(+n.len || 0.12) * S.crop.w) * sc;
        const hx = gel.map(n.x) * sc, hy = n.y * sc;
        const hs = Math.max(1.4, np * 0.42), tailX = hx - cs * len, tailY = hy - sn * len;
        const bxk = hx - cs * hs * 1.5, byk = hy - sn * hs * 1.5;      // arrowhead base centre
        const w1x = bxk + sn * hs, w1y = byk - cs * hs, w2x = bxk - sn * hs, w2y = byk + cs * hs;
        els.push(ed(attrs, `<line x1="${f(tailX)}" y1="${f(tailY)}" x2="${f(bxk)}" y2="${f(byk)}" stroke="${noteColor(n)}" stroke-width="${f(Math.max(lw, 0.4))}"/>` +
          `<path d="M${f(hx)},${f(hy)} L${f(w1x)},${f(w1y)} L${f(w2x)},${f(w2y)} Z" fill="${noteColor(n)}"/>`));
        grow(tailX, tailY, tailX, tailY); grow(hx, hy, hx, hy);
        return;
      }
      const x = gel.map(n.x) * sc, y = n.y * sc;
      const raw = String(n.text || ''), text = raw || (P ? G.L('点击输入', 'Click to type') : '');
      const lines = text ? text.split('\n') : [];
      const v = vertical(lines[0] || 'x', np, n.weight), lh = np * LEAD;
      const tw = Math.max(0, ...lines.map(t => measure(t, np, n.weight)));
      const th = lines.length ? v.ascent + v.descent + (lines.length - 1) * lh : 0;
      const pad = (n.bg && n.bg !== 'none') || n.border ? np * 0.35 : 0;
      const bw = tw + pad * 2, bh = th + pad * 2;
      const align = n.align === 'left' ? 'left' : n.align === 'right' ? 'right' : 'center';
      const anchor = align === 'center' ? 'middle' : align === 'left' ? 'start' : 'end';
      const tx = align === 'center' ? 0 : align === 'left' ? -bw / 2 + pad : bw / 2 - pad;
      if (n.arrow) {
        const aa = Number.isFinite(+n.arrowAngle) ? +n.arrowAngle : -90, ar = aa * Math.PI / 180;
        const acs = Math.cos(ar), asn = Math.sin(ar);
        const len = Math.max(np * 1.5, Math.abs(+n.arrowLen || 0.18) * S.crop.w) * sc;
        const hx = x + acs * len, hy = y + asn * len;
        const edgeX = Math.abs(acs) > 1e-6 && bw ? (bw / 2) / Math.abs(acs) : Infinity;
        const edgeY = Math.abs(asn) > 1e-6 && bh ? (bh / 2) / Math.abs(asn) : Infinity;
        const td = Math.min(edgeX, edgeY, len);
        const tailX = x + acs * td, tailY = y + asn * td;
        const hs = Math.max(1.4, np * 0.42), bxk = hx - acs * hs * 1.5, byk = hy - asn * hs * 1.5;
        const w1x = bxk + asn * hs, w1y = byk - acs * hs, w2x = bxk - asn * hs, w2y = byk + acs * hs;
        els.push(ed(attrs, `<line x1="${f(tailX)}" y1="${f(tailY)}" x2="${f(bxk)}" y2="${f(byk)}" stroke="${noteColor(n)}" stroke-width="${f(Math.max(lw, 0.4))}"/>` +
          `<path d="M${f(hx)},${f(hy)} L${f(w1x)},${f(w1y)} L${f(w2x)},${f(w2y)} Z" fill="${noteColor(n)}"/>`));
        grow(tailX, tailY, tailX, tailY); grow(hx, hy, hx, hy);
      }
      if (!lines.length) return;
      const col = annotationColor(n.color, n.bg === 'white' ? '#000' : darkBg ? '#fff' : '#000'), extra = raw ? ` fill="${col}"` : phStyle;
      let inner = '';
      if ((n.bg && n.bg !== 'none') || n.border) {
        inner += `<rect x="${f(-bw / 2)}" y="${f(-bh / 2)}" width="${f(bw)}" height="${f(bh)}" rx="${f(np * 0.15)}" fill="${n.bg === 'white' ? '#fff' : 'none'}"${n.border ? ` stroke="${col}" stroke-width="${f(Math.max(lw, 0.4))}"` : ''}/>`;
      }
      inner += textLines(lines, tx, -th / 2 + v.ascent + (lines.length - 1) * lh, np, anchor, extra, n.weight);
      els.push(ed(attrs, `<g transform="translate(${f(x)},${f(y)}) rotate(${f(ang)})">${inner}</g>`));
      if (bw) for (const [lx, ly] of [[-bw / 2, -bh / 2], [bw / 2, -bh / 2], [bw / 2, bh / 2], [-bw / 2, bh / 2]]) {
        const gx = x + lx * cs - ly * sn, gy = y + lx * sn + ly * cs;
        grow(gx, gy, gx, gy);
      }
    });

    /* ---- side text: stain / antibody / exposure, beside the gel or a line below it ----
     * `at` (0..1) moves the text along the gel edge: vertically for left/right, horizontally for
     * below. It is eased so the whole label stays on the gel, which also makes 0/0.5/1 read as
     * top/middle/bottom. Absent (every project written before this field) means centred.
     * `angle` is free: it defaults to -90 / 90 / 0 for left / right / below. The side labels are
     * pushed out by their rotated half-width, so any angle still starts outside the gel. */
    let belowY = Math.max(H, box.y1) + pt * 1.3;
    const alongGel = (t, len, span) => {
      const v = t.at;
      const want = v != null && v !== '' && Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : 0.5;
      const half = span > 0 ? Math.min(0.5, len / span / 2) : 0;
      return half >= 0.5 ? 0.5 : half + want * (1 - 2 * half);
    };
    (S.labels || []).forEach((t, k) => {
      const text = t.text || (P ? G.L('点击输入文字', 'Click to type') : '');
      if (!text) return;
      const lp = t.pt || st.fontPt;   // this label's own size
      const attrs = `data-edit="label" data-k="${t.k != null ? t.k : k}"`, extra = t.text ? ` fill="${annotationColor(t.color)}"` : phStyle;
      const tw = measure(text, lp, t.weight), v = vertical(text, lp, t.weight);
      const defaultAngle = t.pos === 'right' ? 90 : t.pos === 'below' ? 0 : -90;
      const ang = t.angle != null && t.angle !== '' && Number.isFinite(+t.angle) ? Math.max(-180, Math.min(180, +t.angle)) : defaultAngle;
      const rad = ang * Math.PI / 180, cs = Math.cos(rad), sn = Math.sin(rad), vh = Math.max(v.ascent, v.descent);
      const hw = tw / 2 * Math.abs(cs) + vh * Math.abs(sn);   // rotated half-width
      const hh = tw / 2 * Math.abs(sn) + vh * Math.abs(cs);   // rotated half-height
      let x, y;
      if (t.pos === 'below') { x = W * alongGel(t, hw * 2, W); y = belowY + v.ascent * Math.abs(cs) + tw / 2 * Math.abs(sn); }
      else if (t.pos === 'right') { x = box.x1 + lp * 0.45 + hw; y = H * alongGel(t, hh * 2, H); }
      else { x = box.x0 - lp * 0.45 - hw; y = H * alongGel(t, hh * 2, H); }
      els.push(ed(attrs, `<g transform="translate(${f(x)},${f(y)}) rotate(${f(ang)})">${textEl(text, 0, 0, lp, 'middle', extra, t.weight)}</g>`));
      for (const [lx, ly] of [[-tw / 2, -v.ascent], [tw / 2, -v.ascent], [tw / 2, v.descent], [-tw / 2, v.descent]]) {
        const gx = x + lx * cs - ly * sn, gy = y + lx * sn + ly * cs;
        grow(gx, gy, gx, gy);
      }
      if (t.pos === 'below' && Math.abs(ang) < 1) belowY += lp * 1.3;
      else if (t.pos === 'below') belowY += hh * 2 + lp * 0.3;
    });

    // panel letter
    if (st.panelLetter) {
      const px = box.x0 - 2, py = box.y0 - 1;
      els.push(textEl(st.panelLetter, px, py + st.panelPt, st.panelPt, 'end', '', 700));
      grow(px - measure(st.panelLetter, st.panelPt, 700), py, px, py + st.panelPt);
    }

    const m = 2;
    const vx = box.x0 - m, vy = box.y0 - m, vw = box.x1 - box.x0 + 2 * m, vh = box.y1 - box.y0 + 2 * m;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
      `width="${f(vw / MM)}mm" height="${f(vh / MM)}mm" viewBox="${f(vx)} ${f(vy)} ${f(vw)} ${f(vh)}" ` +
      `font-family="${esc(FONT)}" fill="#000">` +
      `<rect x="${f(vx)}" y="${f(vy)}" width="${f(vw)}" height="${f(vh)}" fill="#fff"/>` +
      els.join('') + `</svg>`;
    return { svg, w: vw, h: vh, angle, warnings, overlaps, scale: sc, vx, vy, gelW: W, gelH: H, minPt: usedMin === Infinity ? pt : usedMin, fontFamily: family };
  }

  G.Render = { build, composeGel, measure: measureText, wrapText, MM, laneBounds, fontName, fontStack, labelAngle, annotationColor, fontNames: Object.freeze(Object.keys(FONTS)) };
})(window);


/* js/app.js */
/* Application state, processing pipeline, undo history and preview refresh.
 * Coordinates: lane x / band y / arrow y are stored in ROTATED-IMAGE pixels (absolute),
 * so moving the crop never shifts annotations relative to the gel.
 */
(function (G) {
  'use strict';
  const E = G.Engine, L = G.L;
  const SAT = 0.998;
  const PREF_KEY = 'gelfig.prefs';

  const defaultStyle = () => ({
    gelWidthMm: 45, autoWidth: true, mmPerLane: 5.5, fontFamily: 'Arial', fontPt: 7, fontWeight: 400, lineWidthPt: 0.5, labelAngle: 'auto', laneItalic:false,laneNumbers: false, frame: false,
    panelLetter: '', panelPt: 8, spliceStyle: 'gap', spliceGapPt: 1.5, tickLenPt: 2.5, labelGapPt: 2.5,
    unitHeader: true, groupTicks: false, dpi: 600, laneNumberMode: 'well',
    // lane names sit directly above the gel and condition rows stack above them, so adding a row
    // never pushes the names (or the marker lane's label) away from the image
    laneNamesAboveConditions: false,
    // text that does not fit: lane names / marker labels can have their own size (null = fontPt);
    // a group label wider than its line wraps ('wrap'), shrinks down to minFontPt ('shrink') or stays ('none')
    lanePt: null, markerPt: null, groupFit: 'wrap', minFontPt: 5
  });

  const WEIGHTS = [400, 500, 600, 700];
  const normalWeight = v => WEIGHTS.includes(+v) ? +v : 400;
  const normalStyle = style => Object.assign(defaultStyle(), style || {}, { fontFamily: G.Render.fontName(style && style.fontFamily), fontWeight: normalWeight(style && style.fontWeight), labelAngle: G.Render.labelAngle(style && style.labelAngle),laneItalic:style?.laneItalic===true });

  /* Side text `at` (0..1 along the gel edge). Absent means centred — and `+null` is 0, so test for a
   * value explicitly rather than with Number.isFinite(+v). */
  const atOf = v => (v != null && v !== '' && Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : null);
  const angleOf = v => (v != null && v !== '' && Number.isFinite(+v) ? +v : null);

  const App = {
    sourceGeneration: 0, // latest source operation owns installation and busy state
    S: null,            // serialisable state
    // The automatic angle belongs to this orientation and must survive undo/project restore.
    get autoRotation() { return this.S?.autoRotation; },
    set autoRotation(v) { if (this.S) this.S.autoRotation = v; },
    src: null, rot: null, rotFor: null,
    rawSrc: null, rawRGB: null,   // pixels exactly as decoded, before the D4 orientation is applied
    fullCanvas: document.createElement('canvas'),
    satCanvas: null,
    listeners: [],
    hist: [], future: [],
    selLane: -1, selArrow: -1,
  };

  function prefs() { try { return JSON.parse(G.PrefStorage.getItem(PREF_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function savePrefs() {
    const S = App.S; if (!S) return;
    const m0 = S.markers[0] || {};
    const unit = m0.unit || (App.gelKind() === 'protein' ? 'kDa' : App.prefUnit);
    G.PrefStorage.setItem(PREF_KEY, JSON.stringify(Object.assign(prefs(), { style: S.style, ladderId: m0.ladderId || App.prefLadder, unit, invert: S.levels.invert })));
  }

  function busy(on, text) {
    document.getElementById('busy').classList.toggle('hidden', !on);
    const t = document.getElementById('busyText'); if (t && on) t.textContent = text || L('处理中…', 'Working…');
  }
  App.busy = busy;
  App.defaultStyle = defaultStyle;
  App.onDropFile = null;   // set by the UI layer

  App.VERSION = '2.0.3';
  App.isDemo = false;
  App.prefs = prefs;
  App.setPref = function (k, v) { const p = prefs(); p[k] = v; G.PrefStorage.setItem(PREF_KEY, JSON.stringify(p)); };

  // ---------- hashing ----------
  App.sha256 = async function (buffer) {
    // forceJsHash: headless test runs (off-thread WebCrypto does not hold their virtual clock)
    if (window.crypto && crypto.subtle && !App.forceJsHash) {
      try { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))].map(b => b.toString(16).padStart(2, '0')).join(''); } catch (e) { /* fall through */ }
    }
    return sha256js(new Uint8Array(buffer));
  };
  // small pure-JS fallback (file:// in some browsers has no crypto.subtle)
  function sha256js(m) {
    const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const l = m.length, nb = ((l + 9 + 63) >> 6) << 6, p = new Uint8Array(nb);
    p.set(m); p[l] = 0x80;
    const dv = new DataView(p.buffer);
    dv.setUint32(nb - 8, Math.floor(l / 0x20000000)); dv.setUint32(nb - 4, (l << 3) >>> 0);
    const w = new Uint32Array(64), r = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < nb; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
        const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    return [...H].map(x => x.toString(16).padStart(8, '0')).join('');
  }

  // ---------- loading ----------
  // read + decode one input (File or {name, buffer})
  App.readInput = async function (file) {
    await G.Ladders.ready; // cached custom models/favourites must be available before detection
    const buffer = file.buffer || await file.arrayBuffer();
    const img = await G.TIFF.decodeBuffer(buffer, file.name);
    return { name: file.name, buffer, img, sha256: await App.sha256(buffer) };
  };

  // install a decoded image as the current source and run the automatic pipeline
  // `orient` is the D4 element (see engine.js): the gel is turned upright here, BEFORE detection, so
  // every later stage keeps its "vertical lanes" assumption and nothing downstream needs to know.
  /* Install decoded pixels as the source. `orient` is the D4 element (see engine.js) that turns the
   * gel upright; the oriented buffer is derived by ensureSrc() from S.orient, so undo/redo follows. */
  function sourcePixels(img, orient) {
    App.rawSrc = { w: img.width, h: img.height, data: img.data };
    App.rawRGB = img.rgb || null;
    App.src = { w: img.width, h: img.height, data: img.data };
    App.sourceRGB = App.rawRGB;
    App._srcFor = null;
    App._colourBg = null;
    App._orientOnInstall = E.orientId(orient);
  }
  // Decoded sources used by undo remain in memory; pixels never enter serialised snapshots.
  let sourceInputs = new Map();
  function installSource(input, orient) {
    sourceInputs.set(input.sha256, input);
    sourcePixels(input.img, orient);
    App.srcBuffer = input.buffer;
    App._colorStats = input.img.colorStats || null;
    App.loadWarnings = input.img.warnings || [];
    App.rot = null; App.satCanvas = null; App._display = null; App._clipKey = null;
  }
  function restoreState(snapshot) {
    ++App.sourceGeneration;
    const state = JSON.parse(snapshot), input = sourceInputs.get(state.file.sha256);
    if (!input) throw new Error(L('撤销所需的原始图像不可用', 'The original image required by undo is unavailable'));
    installSource(input, state.orient);
    App.S = state;
    App.expIdx = App.exposures ? App.exposures.findIndex(e => e.sha256 === state.file.sha256 && e.name === state.file.name) : null;
    App.ensureRot(); busy(false);
  }
  function newImageState(input, source, orient, p) {
    const img = input.img;
    return {
      file: { name: input.name, bits: img.bits, dpi: img.dpi, actualMax: img.actualMax, sha256: input.sha256, size: input.buffer.byteLength },
      bright: E.detectBright(source),
      displayMode: 'colour',
      rotation: 0,
      orient,
      levels: { black: 0, white: 1, gamma: 1, invert: p.invert != null ? p.invert : false },
      crop: { x: 0, y: 0, w: source.w, h: source.h },
      lanes: [], laneHalfW: 10, laneLinked: true,
      gelType: null,          // 'dna' | 'protein'; decided from the image below, the user can override
      markers: [],
      groups: [], conditions: [], arrows: [],
      boxes: [], brackets: [], labels: [], notes: [],
      style: normalStyle(p.stylePreset ? p.stylePreset.style : p.style),
      saturatedInCrop: 0
    };
  }
  function startFrom(input, orient) {
    const img = input.img;
    installSource(input, orient);
    App.rot = null; App.satCanvas = null; App._display = null; App._clipKey = null;
    const p = prefs();
    // provisional state so ensureSrc() can derive the oriented buffer before detection runs
    App.S = { orient: App._orientOnInstall };
    App.ensureSrc();
    App.S = newImageState(input, App.src, App._orientOnInstall, p);
    App.invertInherited = p.invert != null;
    App.prefLadder = G.Ladders.get(p.ladderId) ? p.ladderId : 'gr1kbplus';
    App.prefUnit = p.unit || 'auto';
    App.loadWarnings = img.warnings || [];
    App._colorStats = img.colorStats || null;
    App.gelDetection = null;
    App.hist = []; App.future = [];
    App.autoAll(true);
    if(p.stylePreset)App.applyStyleTemplate({...p.stylePreset,displayMode:'colour'});
    // the state right after automatic processing: target of "reset everything"
    App.initial = App.snapshot();
    App.autoRotation = App.S.rotation;
  }

  // file: File or {name, buffer}; or an array of them (several exposures of one gel)
  App.load = async function (file) {
    if (Array.isArray(file) && file.length > 1) return App.loadMany(file);
    if (Array.isArray(file)) file = file[0];
    const generation=++App.sourceGeneration;
    busy(true, L('正在读取并自动识别…', 'Reading and detecting…'));
    await new Promise(r => setTimeout(r, 30));
    try {
      if(generation!==App.sourceGeneration)return false;
      const input = await App.readInput(file);
      if(generation!==App.sourceGeneration)return false;
      await App.saveDraft();
      if(generation!==App.sourceGeneration)return false;
      App.newCachedProject();
      App.isDemo = !!(file && file._isDemo);
      App.exposures = null; App.expIdx = null; sourceInputs = new Map();
      startFrom(input);
      App.emit('loaded');return true;
    } catch (e) {
      if(generation!==App.sourceGeneration)return false;
      console.error(e);
      alert(L('读取失败：', 'Could not read the file: ') + e.message);
    } finally { if(generation===App.sourceGeneration)busy(false); }
  };

  /* Several exposures of one gel: score each on a downsampled copy, open the best. Only the chosen
   * image is kept decoded; the others keep their file bytes and are decoded again when picked. */
  App.loadMany = async function (files) {
    const generation=++App.sourceGeneration;
    busy(true, L(`正在评估 ${files.length} 张曝光…`, `Scoring ${files.length} exposures…`));
    await new Promise(r => setTimeout(r, 30));
    try {
      const list = [];
      let bestInput = null;
      for (let k = 0; k < files.length; k++) {
        busy(true, L(`正在评估第 ${k + 1} / ${files.length} 张…`, `Scoring exposure ${k + 1} / ${files.length}…`));
        await new Promise(r => setTimeout(r, 0));
        if(generation!==App.sourceGeneration)return false;
        const input = await App.readInput(files[k]);
        if(generation!==App.sourceGeneration)return false;
        const img = { w: input.img.width, h: input.img.height, data: input.img.data };
        const q = E.exposureScore(img);
        list.push({ name: input.name, buffer: input.buffer, sha256: input.sha256, w: img.w, h: img.h, bits: input.img.bits,
          score: q.score, clipFrac: q.clipFrac, snr: q.snr, rangeUse: q.rangeUse, thumb: thumbnail(img, q.bright, input.img.rgb) });
        // keep decoded pixels only for the current best; the rest live on as file bytes
        if (!bestInput || q.score > bestInput.score) { if (bestInput) bestInput.img = null; bestInput = Object.assign(input, { score: q.score, k }); }
        else input.img = null;
      }
      const order = list.map((e, i) => i).sort((a, b) => list[b].score - list[a].score);
      list.forEach((e, i) => { e.rank = order.indexOf(i) + 1; });
      await App.saveDraft();
      if(generation!==App.sourceGeneration)return false;
      App.newCachedProject();
      App.isDemo = false;
      App.exposures = list;
      sourceInputs = new Map();
      App.expIdx = bestInput.k;
      startFrom(bestInput);
      App.emit('loaded');return true;
    } catch (e) {
      if(generation!==App.sourceGeneration)return false;
      console.error(e);
      alert(L('读取失败：', 'Could not read the files: ') + e.message);
    } finally { if(generation===App.sourceGeneration)busy(false); }
  };

  function thumbnail(img, bright, rgb) {
    if (rgb) {
      const id = G.Colour.thumbnail(rgb, img.w, img.h, 140), c = document.createElement('canvas');
      c.width = id.width; c.height = id.height; c.getContext('2d').putImageData(id, 0, 0);
      return c.toDataURL('image/jpeg', 0.8);
    }
    const sm = E.downsample(img, 140), lv = E.autoLevels(sm);
    const c = document.createElement('canvas'); c.width = sm.w; c.height = sm.h;
    c.getContext('2d').putImageData(E.toImageData(sm, { black: lv.black, white: lv.white, gamma: 1, invert: !bright ? false : true }), 0, 0);
    return c.toDataURL('image/jpeg', 0.8);
  }
  App.projectThumb = function () {
    if (!App.S || !App.src) return '';
    return thumbnail(App.src, App.S.bright, App.isColour() ? App.sourceRGB : null);
  };

  /* Switch to another exposure of the same gel. Same pixel size = same framing: everything typed is
   * kept, only the pixels and contrast change. Different size: re-detect, names carried in order. */
  App.switchExposure = async function (k) {
    const ex = App.exposures && App.exposures[k];
    if (!ex) return { ok: true };
    const generation=++App.sourceGeneration,exposures=App.exposures,projectId=App.projectId;
    if(k===App.expIdx){busy(false);return {ok:true,kept:true};}
    const current=()=>generation===App.sourceGeneration&&App.exposures===exposures&&App.projectId===projectId;
    const stale=()=>({ok:false,stale:true});
    busy(true, L('正在切换曝光…', 'Switching exposure…'));
    await new Promise(r => setTimeout(r, 20));
    try {
      if(!current())return stale();
      const input = sourceInputs.get(ex.sha256) || { name: ex.name, buffer: ex.buffer, sha256: ex.sha256, img: await G.TIFF.decodeBuffer(ex.buffer, ex.name) };
      if(!current())return stale();
      const img = input.img, S = App.S;
      App.expIdx = k;
      if (img.width === App.rawSrc.w && img.height === App.rawSrc.h) {
        installSource(input, S.orient);
        App._colorStats = img.colorStats || null;
        App.loadWarnings = img.warnings || [];
        App.srcBuffer = ex.buffer;
        App.rot = null; App.satCanvas = null; App._display = null; App._clipKey = null;
        S.file = { name: ex.name, bits: img.bits, dpi: img.dpi, actualMax: img.actualMax, sha256: ex.sha256, size: ex.buffer.byteLength };
        App.autoLevels();
        App.updateSaturation();
        App.refineMarkers();   // same geometry: keep band assignments
        if(S.resetBaseline)App.setResetBaseline();
        App.commit();
        return { ok: true, kept: true };
      }
      const names = App.figureLanes().map(i => S.lanes[i].name);
      const history = App.hist.slice(), initial = App.initial;
      startFrom(input, S.orient);
      App.hist = history; App.initial = initial; App.future = [];
      const fl = App.figureLanes();
      const same = fl.length === names.length;
      if (same) fl.forEach((i, j) => { App.S.lanes[i].name = names[j]; });
      App.commit(); App.emit('loaded');
      return { ok: true, kept: false, namesCarried: same };
    } catch(error){if(!current())return stale();throw error;}
    finally { if(current())busy(false); }
  };

  // lanes that appear in the figure, left to right
  App.figureLanes = function () {
    const r = App.laneRange(); if (!r) return [];
    const out = []; for (let i = r[0]; i <= r[1]; i++) if (!App.S.lanes[i].hidden) out.push(i);
    return out;
  };

  // ---------- pipeline ----------
  App.hasColour = function () { return !!App.sourceRGB; };
  App.isOriginal = function (S) { return (S || App.S).displayMode === 'colour'; };
  App.isColour = function (S) { return !!App.sourceRGB && App.isOriginal(S); };
  App.displayLevels = function (S) { return App.isOriginal(S) ? { black: 0, white: 1, gamma: 1, invert: false } : (S || App.S).levels; };
  App.displayInfo = function () { return { mode: App.isOriginal() ? (App.hasColour() ? 'original-colour' : 'original-grayscale') : 'grayscale', sourceHasColour: App.hasColour(), rgbDisplayBits: App.isColour() ? 8 : null, grayscaleAdjustmentsApplied: !App.isOriginal() }; };
  App.setDisplayMode = function (mode) {
    if (!App.S) return false;
    App.S.displayMode = mode === 'colour' ? 'colour' : 'gray';
    App._display = null;
    return true;
  };
  App.displayDark = function () {
    if (!App.isColour()) return !!App.S.bright !== !!App.displayLevels().invert;
    const s = App.S, r = s.crop, key = [s.file.sha256, s.rotation, r.x, r.y, r.w, r.h].join('|');
    if (!App._colourBg || App._colourBg.key !== key) App._colourBg = { key, dark: G.Colour.isDark(App.sourceRGB, App.src.w, App.src.h, r, s.rotation) };
    return App._colourBg.dark;
  };
  /* The oriented source is derived from the decoded pixels by S.orient — exactly like App.rot is
   * derived from App.src by S.rotation. Keeping it derived (instead of mutating it in place) is what
   * makes undo/redo correct: restoring an older state restores its orientation too. */
  App.ensureSrc = function () {
    const code = E.orientCode(App.S && App.S.orient), spec = App.S && App.S.perspective;
    const key = code + '|' + JSON.stringify(spec || null);
    if (!App.rawSrc) return App.src;
    if (App._srcFor !== key) {
      let base = App.rawSrc, rgb = App.rawRGB;
      if (spec) {
        base = G.Perspective.warp(base, spec, false);
        if (rgb) rgb = G.Perspective.warp({ w: App.rawSrc.w, h: App.rawSrc.h, data: rgb }, spec, true).data;
      }
      let { w, h, data } = base;
      if (code) {
        const g = E.orientPixels({ w, h, data }, code, false);
        w = g.w; h = g.h; data = g.data;
        if (rgb) rgb = E.orientPixels({ w: base.w, h: base.h, data: rgb }, code, true).data;
      }
      App.src = { w, h, data };
      App.sourceRGB = rgb;
      App._srcFor = key;
      App.rot = null; App.satCanvas = null; App._display = null; App._clipKey = null; App._colourBg = null;
    }
    return App.src;
  };
  App.ensureRot = function () {
    App.ensureSrc();
    if (!App.rot || App.rotFor !== App.S.rotation) {
      App.rot = E.rotate(App.src, App.S.rotation);
      App.rotFor = App.S.rotation;
      App.satCanvas = null;
      App._display = null;
    }
    return App.rot;
  };

  App.renderFull = function () {
    const rot = App.ensureRot(), lv = App.displayLevels(), colour = App.isColour();
    const key = [App.S.rotation, colour, lv.black, lv.white, lv.gamma, lv.invert].join('|');
    if (App._display === key) return;
    App._display = key;
    const c = App.fullCanvas;
    c.width = rot.w; c.height = rot.h;
    c.getContext('2d').putImageData(colour ? G.Colour.toImageData(App.sourceRGB, rot.w, rot.h, App.S.rotation) : E.toImageData(rot, lv), 0, 0);
    App._gelKey = null;
  };

  App.getSatCanvas = function () {
    if (App.satCanvas) return App.satCanvas;
    const rot = App.ensureRot();
    const c = document.createElement('canvas'); c.width = rot.w; c.height = rot.h;
    const id = new ImageData(rot.w, rot.h);
    for (let i = 0; i < rot.data.length; i++) if (rot.data[i] >= SAT) { id.data[i * 4] = 255; id.data[i * 4 + 3] = 255; }
    c.getContext('2d').putImageData(id, 0, 0);
    return (App.satCanvas = c);
  };

  App.cropImg = function () { return E.cropImg(App.ensureRot(), App.S.crop); };

  App.updateSaturation = function () {
    const c = App.cropImg();
    App.S.saturatedInCrop = E.saturation(c, SAT);
  };

  App.AUTO_ROT_LIMIT = 15;
  App.MAX_ROT = 45;
  // returns the detected angle; on a non-fresh image every annotation is carried along
  App.autoDeskew = function () {
    const a = E.deskew(App.src, App.S.bright);
    App.setRotation(a);
    return a;
  };

  /* Change the rotation and move everything with the gel. All coordinates live in the rotated frame;
   * going from angle d1 to d2 maps a point p to R(d2-d1)(p - centre) + centre (same canvas size).
   * Lanes are vertical lines, so they are mapped at the crop's vertical centre; marker bands at
   * their lane; arrows at the crop's horizontal centre. Nothing is re-detected, nothing is lost. */
  // Text stays readable at its chosen angle; anchors and arrow directions follow the gel.
  function carryNotes(notes, point) {
    (notes || []).forEach(n => {
      const p = point(n.x, n.y), key = n.kind === 'arrow' ? 'angle' : n.arrow ? 'arrowAngle' : null;
      if (key) {
        const a = (angleOf(n[key]) ?? (key === 'arrowAngle' ? -90 : 0)) * Math.PI / 180;
        const q = point(n.x + Math.cos(a), n.y + Math.sin(a));
        n[key] = Math.round(Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI * 1e8) / 1e8;
      }
      n.x = p.x; n.y = p.y;
    });
  }
  function rotationPoint(w, h, deg) {
    const a = deg * Math.PI / 180, co = Math.cos(a), si = Math.sin(a), cx = (w - 1) / 2, cy = (h - 1) / 2;
    return (x, y) => ({ x: co * (x - cx) - si * (y - cy) + cx, y: si * (x - cx) + co * (y - cy) + cy });
  }
  // Unknown band positions stay null; known AI positions follow geometry without peak snapping.
  App.coordinateBands = m => m.bands.concat((m.unassignedBands || []).filter(b => Number.isFinite(b.y)));
  App.setRotation = function (deg) {
    const S = App.S;
    deg = Math.max(-App.MAX_ROT, Math.min(App.MAX_ROT, Math.round((+deg || 0) * 10) / 10));
    const d = deg - S.rotation;
    if (!d) return;
    const W = App.src.w, H = App.src.h, cx = (W - 1) / 2, cy = (H - 1) / 2;
    const t = d * Math.PI / 180, co = Math.cos(t), si = Math.sin(t);
    const T = (x, y) => { const dx = x - cx, dy = y - cy; return { x: co * dx - si * dy + cx, y: si * dx + co * dy + cy }; };
    const c = S.crop, ccx = c.x + c.w / 2, ccy = c.y + c.h / 2;
    const laneX0 = S.lanes.map(l => l.x);
    S.markers.forEach(m => { const lx = laneX0[m.lane]; if (lx == null) return; App.coordinateBands(m).forEach(b => { b.y = T(lx, b.y).y; }); });
    S.arrows.forEach(a => { a.y = T(ccx, a.y).y; });
    (S.brackets || []).forEach(b => { b.y1 = T(ccx, b.y1).y; b.y2 = T(ccx, b.y2).y; });
    // a box keeps its size; its centre moves with the gel
    (S.boxes || []).forEach(b => { const c2 = T(b.x + b.w / 2, b.y + b.h / 2); b.x = c2.x - b.w / 2; b.y = c2.y - b.h / 2; });
    carryNotes(S.notes, T);
    S.lanes.forEach(l => { l.x = T(l.x, ccy).x; });
    const nc = T(ccx, ccy);
    const w = Math.min(c.w, W), h = Math.min(c.h, H);
    S.crop = { x: Math.round(Math.max(0, Math.min(W - w, nc.x - w / 2))), y: Math.round(Math.max(0, Math.min(H - h, nc.y - h / 2))), w: Math.round(w), h: Math.round(h) };
    S.rotation = deg;
    App.sortLanesIfNeeded();
    App.ensureRot();
  };
  // after a rotation is committed: refresh things that depend on pixels
  App.afterRotation = function () {
    App.updateSaturation();
    App.refineMarkers();
  };
  /* Carried band positions are already close; re-matching from scratch could re-assign a band to a
   * different peak on a hard gel. Only snap each band to a detected peak nearby, keep assignments. */
  App.refineMarkers = function () {
    const S = App.S;
    if (!S.markers.some(m => m.bands.length)) { App.matchMarkers(false); return; }
    App._peakCrop = App.bandStrip();
    try {
      S.markers.forEach(m => {
        if (m.bandMode === 'fixed' || !S.lanes[m.lane] || !m.bands.length) return;
        const peaks = App.lanePeaks(m.lane).map(p => p.y + S.crop.y);
        const ys = m.bands.map(b => b.y).sort((a, b) => a - b);
        m.bands.forEach(b => {
          if (!(b.matched || b.manual)) return;
          // never further than a third of the way to the neighbouring band
          let gap = Infinity; ys.forEach(y => { if (y !== b.y) gap = Math.min(gap, Math.abs(y - b.y)); });
          const tol = Math.max(2, Math.min(8, gap / 3));
          let best = null; peaks.forEach(y => { if (Math.abs(y - b.y) <= tol && (best == null || Math.abs(y - b.y) < Math.abs(best - b.y))) best = y; });
          if (best != null) b.y = best;
        });
      });
    } finally { App._peakCrop = null; }
  };

  // ---------- resets ----------
  App.initialState = function () { return App.initial ? JSON.parse(App.initial) : null; };
  // contrast back to what the import produced (automatic linear levels, gamma 1); polarity untouched
  App.resetLevels = function () {
    const I = App.initialState(), lv = App.S.levels;
    if (I) { lv.black = I.levels.black; lv.white = I.levels.white; } else { lv.black = 0; lv.white = 1; }
    lv.gamma = 1;
  };
  App.resetLayout = function () { App.S.style = Object.assign(defaultStyle(), { dpi: App.S.style.dpi }); };
  App.resetRotation = function () { App.setRotation(App.autoRotation || 0); App.afterRotation(); };
  // everything back to the moment after import; the undo chain starts again from there
  App.resetAll = function () {
    const explicitBaseline = App.S.resetBaseline;
    const baseline = explicitBaseline || App.initial;
    if (!baseline) return;
    restoreState(baseline);
    if(explicitBaseline)App.S.resetBaseline=baseline;
    dropSelection();
    App.hist = [App.snapshot()]; App.future = [];
    savePrefs();
    App.emit('change');
  };

  /* Clipping in the crop, as two different things:
   *  - sensor: the camera itself saturated (raw ≥ 0.998)
   *  - levels: pixels pushed past the black / white point by the contrast setting (display only,
   *    but a band core flattened this way is just as lost in the figure) */
  App.clipStats = function () {
    const S = App.S, lv = App.displayLevels();
    const key = [S.rotation, S.crop.x, S.crop.y, S.crop.w, S.crop.h, lv.black, lv.white].join('|');
    if (App._clipKey === key) return App._clip;
    const c = App.cropImg(), d = c.data, n = d.length;
    let sensor = 0, high = 0, low = 0;
    for (let i = 0; i < n; i++) { const v = d[i]; if (v >= SAT) sensor++; if (v > lv.white) high++; else if (v < lv.black) low++; }
    App._clipKey = key;
    // "high" is what turns pure white on screen when not inverted, pure black when inverted
    return (App._clip = { n, sensor, high, low, highFrac: high / n, lowFrac: low / n, sensorFrac: sensor / n });
  };
  // the band side of the levels: bright bands are clipped at the white point, dark bands at black
  App.bandClipFrac = function () { if (App.isColour()) return 0; const k = App.clipStats(); return App.S.bright ? k.highFrac : k.lowFrac; };

  // ---------- resolution ----------
  // pixels of the gel actually placed per inch of the printed figure (no upsampling)
  App.effectiveDpi = function () { return App.visibleWidthPx() / (App.gelWidthMm() / 25.4); };
  App.maxSafeWidthMm = function (dpi) { return Math.max(1, Math.floor(App.visibleWidthPx() / (dpi || 300) * 25.4)); };
  App.autoCrop = function () {
    App.S.crop = E.autoCrop(App.ensureRot(), App.S.bright);
    App.cropMeta = E.autoCrop.meta || null;
    App.updateSaturation();
  };
  App.autoLevels = function () {
    const lv = E.autoLevels(App.cropImg());
    App.S.levels.black = lv.black; App.S.levels.white = lv.white;
  };

  /* Lanes are global: one per well across the whole gel, numbered like the notebook. The crop only
   * chooses which of them appear in the figure, so cropping never adds/removes lanes. */
  App.autoLanes = function () {
    const S = App.S, rot = App.ensureRot();
    S.currentSources = Object.assign({}, S.currentSources, {lanes:'local'});
    let lat = E.detectLaneLattice(rot, S.bright, S.crop, App.cropMeta);
    /* On a crowded gel neighbouring lanes merge in the band region and the measured pitch comes out
     * a whole multiple of the real one. The top of the gel still separates them, so it is used only
     * to catch that one case — never to override an otherwise plausible pitch. */
    App.laneNotice = null;
    let topPitch = 0;
    if (lat && lat.centers.length > 1) {
      topPitch = E.measurePitch(rot, S.bright, S.crop);
      const halved = E.dividedPitch(lat.pitch, topPitch);
      if (halved) {
        const lat2 = E.detectLaneLattice(rot, S.bright, S.crop, App.cropMeta, halved);
        if (lat2 && lat2.centers.length > lat.centers.length) {
          lat = lat2;
          App.laneNotice = L('相邻泳道挨得很近，已按胶顶部的间距重新排泳道；请核对泳道线是否对齐',
            'Neighbouring lanes run together; lanes were re-spaced using the top of the gel — please check that the lane lines line up');
        }
      }
    }
    let xs, half, pitch;
    if (lat && lat.centers.length) { xs = lat.centers; half = lat.halfW; pitch = lat.pitch; }
    else {
      const c = App.cropImg(), r = E.detectLanes(c, S.bright, topPitch);
      xs = (r.centers.length >= 2 ? r.centers : E.evenLanes(Math.max(S.lanes.length, 10), c.w)).map(x => x + S.crop.x);
      pitch = r.pitch || c.w / 10; half = pitch * 0.3;
    }
    App.replaceLanes(xs);
    S.laneHalfW = Math.max(2, half);
    S.lanePitch = pitch;
  };

  // swap in new lane positions, carrying names / markers / groups / conditions over by position
  App.replaceLanes = function (xs) {
    const S = App.S, old = S.lanes, tol = (S.lanePitch || 40) * 0.45;
    const fromOld = xs.map(()=>-1), used = new Set(), pairs=[];
    xs.forEach((x,n)=>old.forEach((l,o)=>{const d=Math.abs(x-l.x);if(d<tol)pairs.push({n,o,d});}));
    pairs.sort((a,b)=>a.d-b.d).forEach(({n,o})=>{if(fromOld[n]<0&&!used.has(o)){fromOld[n]=o;used.add(o);}});
    const toNew = new Map(); fromOld.forEach((o, n) => { if (o >= 0 && !toNew.has(o)) toNew.set(o, n); });
    const nearestNew = o => { if (toNew.has(o)) return toNew.get(o); let bi = 0, bd = Infinity; xs.forEach((x, n) => { const d = Math.abs(x - (old[o] ? old[o].x : 0)); if (d < bd) { bd = d; bi = n; } }); return bi; };
    S.lanes = xs.map((x, n) => { const o = fromOld[n] >= 0 ? old[fromOld[n]] : null; return { ...(o || {}), x, name: o ? o.name : '', hidden: o ? !!o.hidden : false }; });
    S.markers = S.markers.filter(m => toNew.has(m.lane)).map(m => Object.assign(m, { lane: toNew.get(m.lane) }));
    S.groups.forEach(g => { g.from = nearestNew(g.from); g.to = nearestNew(g.to); });
    S.conditions.forEach(c => { const v = c.values.slice(); c.values = xs.map((x, n) => (fromOld[n] >= 0 ? v[fromOld[n]] || '' : '')); });
    App.fixIndices();
  };

  /* Re-do the lanes using ONLY the pixels inside the crop: lanes outside stay untouched, lanes
   * inside are replaced. Names typed for the in-crop lanes are kept in left-to-right order, so a
   * wrong first detection never has to be corrected lane by lane. */
  function replaceInCrop(insideXs, pitch) {
    const S = App.S, c = S.crop, inC = l => l.x >= c.x && l.x <= c.x + c.w;
    const oldNames = S.lanes.filter(inC).map(l => l.name);
    const oldHidden = S.lanes.filter(inC).map(l => !!l.hidden);
    const outside = S.lanes.filter(l => !inC(l)).map(l => l.x);
    App.replaceLanes(outside.concat(insideXs).sort((a, b) => a - b));
    S.lanes.filter(inC).forEach((l, k) => { l.name = oldNames[k] || ''; l.hidden = oldHidden[k] || false; });
    S.lanePitch = pitch;
    S.laneHalfW = Math.max(2, pitch * 0.3);
  }
  // Re-detection needs one mapping for names, roles, conditions and groups. In particular, never
  // copy M names by ordinal while moving the corresponding marker by an unrelated nearest match.
  function replaceDetectedCrop(xs, pitch) {
    const S = App.S, old = S.lanes, c = S.crop, inCrop = l => l.x >= c.x && l.x <= c.x + c.w;
    const ids = old.map((_,i)=>i).filter(i=>inCrop(old[i])), oldMarkers = S.markers.slice();
    const markerIds = new Set(oldMarkers.map(m=>m.lane)), tol = (S.lanePitch || pitch || 40) * 0.45;
    const locked = new Set(oldMarkers.filter(m=>m.bandMode==='fixed' || m.userAssigned || m.ladderLocked || m.bands.some(b=>b.manual)).map(m=>m.lane));
    ids.forEach(i=>{if(old[i].hidden || old[i].markerExcluded)locked.add(i);});
    const slots = xs.map(x=>({x,old:-1}));
    for (const i of ids.filter(i=>locked.has(i))) {
      let best=null,dist=tol;
      slots.forEach(s=>{const d=Math.abs(s.x-old[i].x);if(s.old<0 && d<=dist){best=s;dist=d;}});
      // A confirmed marker/exclusion is an image-coordinate anchor, not another detection guess.
      if(best){best.old=i;best.x=old[i].x;}else slots.push({x:old[i].x,old:i});
    }
    slots.sort((a,b)=>a.x-b.x);
    // Ordered sequence alignment preserves named wells, placing genuinely new slots between them.
    // Explicit marker/sample choices partition the sequence so a name cannot cross a fixed marker.
    const anchors=[{oi:ids.length?ids[0]-1:-1,ni:-1},...slots.map((s,ni)=>({oi:s.old,ni})).filter(a=>a.oi>=0),{oi:ids.length?ids[ids.length-1]+1:old.length,ni:slots.length}];
    for(let part=1;part<anchors.length;part++){
      const a=anchors[part-1],z=anchors[part],os=ids.filter(i=>i>a.oi&&i<z.oi),ns=Array.from({length:z.ni-a.ni-1},(_,k)=>a.ni+1+k);
      const dp=Array.from({length:os.length+1},()=>new Float64Array(ns.length+1).fill(Infinity)),move=dp.map(r=>new Uint8Array(r.length));dp[0][0]=0;
      // Keep a named M slot too: dropping it would shift the following sample names onto the
      // rediscovered marker. Its name is cleared below if that slot loses its marker identity.
      const drop=i=>(old[i].name ? 4 : 0.7)+(S.conditions.some(r=>r.values[i])?2:0);
      for(let i=0;i<=os.length;i++)for(let j=0;j<=ns.length;j++){
        if(i&&dp[i-1][j]+drop(os[i-1])<dp[i][j]){dp[i][j]=dp[i-1][j]+drop(os[i-1]);move[i][j]=1;}
        if(j&&dp[i][j-1]+0.7<dp[i][j]){dp[i][j]=dp[i][j-1]+0.7;move[i][j]=2;}
        if(i&&j){const cost=Math.min(4,((old[os[i-1]].x-slots[ns[j-1]].x)/(S.lanePitch||pitch||40))**2)*0.1;if(dp[i-1][j-1]+cost<=dp[i][j]){dp[i][j]=dp[i-1][j-1]+cost;move[i][j]=3;}}
      }
      let i=os.length,j=ns.length;while(i||j){const m=move[i][j];if(m===3){slots[ns[j-1]].old=os[i-1];i--;j--;}else if(m===1)i--;else j--;}
    }
    const records=old.map((l,i)=>({x:l.x,old:i})).filter(s=>!inCrop(old[s.old])).concat(slots).sort((a,b)=>a.x-b.x);
    const remap=new Map();records.forEach((s,i)=>{if(s.old>=0)remap.set(s.old,i);});
    S.lanes=records.map(s=>({...(s.old>=0?old[s.old]:{name:'',hidden:false}),x:s.x}));
    S.markers=oldMarkers.filter(m=>remap.has(m.lane)&&(locked.has(m.lane)||Math.abs(S.lanes[remap.get(m.lane)].x-old[m.lane].x)<=tol)).map(m=>({...m,lane:remap.get(m.lane)}));
    const keptMarkers=new Set(S.markers.map(m=>m.lane));
    records.forEach((s,i)=>{if(markerIds.has(s.old)&&old[s.old].name==='M'&&!keptMarkers.has(i))S.lanes[i].name='';});
    S.conditions.forEach(r=>{const v=r.values;r.values=records.map(s=>s.old>=0?v[s.old]||'':'');});
    S.groups=S.groups.flatMap(g=>{const kept=[...remap.keys()].filter(i=>i>=Math.min(g.from,g.to)&&i<=Math.max(g.from,g.to)).map(i=>remap.get(i));return kept.length?[{...g,from:Math.min(...kept),to:Math.max(...kept)}]:[];});
    S.lanePitch=pitch||S.lanePitch;S.laneHalfW=Math.max(2,S.lanePitch*0.3);App.selLane=remap.get(App.selLane)??-1;
    return slots.length;
  }
  App.redetectLanesInCrop = function () {
    const S = App.S, c = App.cropImg();
    const r = E.detectLanes(c, S.bright);
    if (!r.centers.length) return 0;
    // the crop is the user's statement of where the lanes are: keep edge lanes it deliberately includes
    return replaceDetectedCrop(r.centers.map(x => x + S.crop.x), r.pitch);
  };
  // n lanes spread evenly across the crop width (default: keep the current in-crop count)
  App.evenLanesInCrop = function (n) {
    const S = App.S, c = S.crop;
    n = Math.max(1, Math.min(60, Math.round(n || S.lanes.filter(l => l.x >= c.x && l.x <= c.x + c.w).length || 1)));
    const p = c.w / n;
    replaceInCrop(Array.from({ length: n }, (_, k) => c.x + (k + 0.5) * p), p);
    return n;
  };

  /* n lanes spaced evenly between the outermost two lanes inside the crop, which stay where they are.
   * Lanes on one gel come from one comb, so their spacing is constant: once the user has dragged the
   * first and last lane lines onto their lanes, every lane in between is determined by the count. */
  App.evenLanesBetweenEnds = function (n) {
    const S = App.S, r = App.laneRange();
    if (!r || r[1] <= r[0]) return { n: App.evenLanesInCrop(n), fromEnds: false };
    n = Math.max(2, Math.min(60, Math.round(n || (r[1] - r[0] + 1))));
    const a = S.lanes[r[0]].x, b = S.lanes[r[1]].x, p = (b - a) / (n - 1);
    replaceInCrop(Array.from({ length: n }, (_, k) => a + k * p), p);
    return { n, fromEnds: true, pitch: p };
  };

  // Interactive grid: the crop selects the affected wells, including intentionally hidden lanes.
  // Keep the source pixels and annotation identities unchanged while the guide lines move.
  App.laneGrid = function () {
    const S = App.S, r = App.laneRange();
    return { range: r, xs: S.lanes.map(l => l.x), pitch: S.lanePitch, half: S.laneHalfW };
  };
  App.restoreLaneGrid = function (base) {
    App.S.lanes.forEach((l, i) => { l.x = base.xs[i]; });
    App.S.lanePitch = base.pitch; App.S.laneHalfW = base.half;
  };
  App.dragLane = function (i, x, base, single) {
    const S = App.S; base = base || App.laneGrid();
    if (!S.lanes[i]) return;
    const r = base.range, width = App.ensureRot().w;
    if (single || S.laneLinked === false || !r || i < r[0] || i > r[1]) {
      const lo = i ? base.xs[i - 1] + 0.5 : 0, hi = i + 1 < base.xs.length ? base.xs[i + 1] - 0.5 : width;
      S.lanes[i].x = E.clamp(x, lo, hi); return;
    }
    const a = r[0], b = r[1], c = S.crop, n = b - a + 1;
    let left = base.xs[a], right = base.xs[b];
    const minGap = Math.min(1, c.w / Math.max(1, n));
    if (n > 1 && i === a) left = E.clamp(x, c.x, right - minGap * (n - 1));
    else if (n > 1 && i === b) right = E.clamp(x, left + minGap * (n - 1), c.x + c.w);
    else {
      const dx = E.clamp(x - base.xs[i], c.x - left, c.x + c.w - right);
      left += dx; right += dx;
    }
    const pitch = n > 1 ? (right - left) / (n - 1) : base.pitch;
    for (let k = a; k <= b; k++) S.lanes[k].x = n > 1 ? left + (k - a) * pitch : left;
    if (n > 1) { S.lanePitch = pitch; S.laneHalfW = Math.max(1, pitch * 0.3); }
  };
  App.resizeLaneGrid = function (count) {
    const S = App.S, r = App.laneRange(), old = S.lanes;
    const n = E.clamp(Math.round(count || 1), 1, 60), a = r ? r[0] : old.filter(l => l.x < S.crop.x).length;
    const z = r ? r[1] + 1 : a, m = z - a;
    let left = m > 1 ? old[a].x : S.crop.x + S.crop.w / (2 * n);
    let right = m > 1 ? old[z - 1].x : S.crop.x + S.crop.w * (1 - 1 / (2 * n));
    if (n === 1) left = right = m ? (old[a].x + old[z - 1].x) / 2 : S.crop.x + S.crop.w / 2;
    const from = new Array(n).fill(-1);
    if (m && n >= m) for (let k = 0; k < m; k++) from[m === 1 ? Math.floor((n - 1) / 2) : Math.round(k * (n - 1) / (m - 1))] = a + k;
    else if (m) for (let k = 0; k < n; k++) from[k] = a + (n === 1 ? Math.floor((m - 1) / 2) : Math.round(k * (m - 1) / (n - 1)));
    const order = Array.from({ length: a }, (_, i) => i).concat(from, Array.from({ length: old.length - z }, (_, i) => z + i));
    const remap = new Map(); order.forEach((o, i) => { if (o >= 0) remap.set(o, i); });
    const pitch = n > 1 ? (right - left) / (n - 1) : S.lanePitch || S.crop.w;
    S.lanes = order.map((o, i) => {
      const l = o >= 0 ? { ...old[o] } : { name: '', hidden: false };
      if (i >= a && i < a + n) l.x = i === a ? left : i === a + n - 1 ? right : E.clamp(left + (i - a) * pitch, left, right);
      return l;
    });
    const removed = S.markers.filter(mk => !remap.has(mk.lane)).length;
    S.markers = S.markers.filter(mk => remap.has(mk.lane)).map(mk => ({ ...mk, lane: remap.get(mk.lane) }));
    S.conditions.forEach(c => { const v = c.values; c.values = order.map(o => o >= 0 ? v[o] || '' : ''); });
    S.groups = S.groups.flatMap(g => {
      const kept = [...remap.keys()].filter(i => i >= Math.min(g.from, g.to) && i <= Math.max(g.from, g.to)).map(i => remap.get(i));
      return kept.length ? [{ ...g, from: Math.min(...kept), to: Math.max(...kept) }] : [];
    });
    S.lanePitch = pitch; S.laneHalfW = Math.max(1, pitch * 0.3); S.laneLinked = true;
    App.selLane = remap.has(App.selLane) ? remap.get(App.selLane) : -1;
    return { n, removedMarkers: removed };
  };

  // indices of lanes whose centre lies inside the crop
  App.laneRange = function () {
    const S = App.S, c = S.crop, idx = [];
    S.lanes.forEach((l, i) => { if (l.x >= c.x && l.x <= c.x + c.w) idx.push(i); });
    return idx.length ? [idx[0], idx[idx.length - 1]] : null;
  };
  // horizontal crop boundary half-way between lane a and its neighbour on side `dir` (-1 left, +1 right)
  App.laneEdge = function (a, dir) {
    const S = App.S, l = S.lanes, p = S.lanePitch || (S.laneHalfW / 0.3);
    const nb = l[a + dir];
    const x = nb ? (l[a].x + nb.x) / 2 : l[a].x + dir * p * 0.5;
    return Math.max(0, Math.min(App.ensureRot().w, x));
  };
  // show lanes a..b: crop x follows the lane boundaries, y untouched
  App.setLaneRange = function (a, b) {
    const S = App.S, n = S.lanes.length;
    if (!n) return;
    a = Math.max(0, Math.min(n - 1, a)); b = Math.max(0, Math.min(n - 1, b));
    if (a > b) [a, b] = [b, a];
    const x0 = Math.round(App.laneEdge(a, -1)), x1 = Math.round(App.laneEdge(b, 1));
    S.crop = { x: x0, y: S.crop.y, w: Math.max(10, x1 - x0), h: S.crop.h };
    App.updateSaturation();
  };
  // snap a crop x edge to the nearest lane boundary
  App.snapCropX = function (x) {
    const S = App.S, l = S.lanes;
    if (l.length < 2) return x;
    const edges = [App.laneEdge(0, -1)];
    for (let i = 0; i < l.length - 1; i++) edges.push((l[i].x + l[i + 1].x) / 2);
    edges.push(App.laneEdge(l.length - 1, 1));
    // gentle snap: if the lanes themselves are wrong, the user must still be able to frame freely
    let best = x, bd = (S.lanePitch || 40) * 0.2;
    edges.forEach(e => { const d = Math.abs(e - x); if (d < bd) { bd = d; best = e; } });
    return best;
  };

  // full-width image strip over the crop rows: band profiles for any lane, inside the crop or not
  App.bandStrip = function () {
    const S = App.S, rot = App.ensureRot();
    return E.cropImg(rot, { x: 0, y: S.crop.y, w: rot.w, h: S.crop.h });
  };
  // snap a row to the nearest detected band in the lane closest to x (null if nothing near)
  App.snapBandY = function (xAbs, yAbs, tolPx) {
    const S = App.S;
    if (!S.lanes.length) return null;
    let li = 0, bd = Infinity;
    S.lanes.forEach((l, i) => { const d = Math.abs(l.x - xAbs); if (d < bd) { bd = d; li = i; } });
    const strip = App.bandStrip();
    const pk = E.detectBands(E.laneProfile(strip, S.bright, S.lanes[li].x, S.laneHalfW));
    const vmax = Math.max(0, ...pk.map(p => p.v));
    let best = null, d0 = tolPx || Math.max(8, S.crop.h * 0.025);
    pk.filter(p => p.v >= vmax * 0.08).forEach(p => { const d = Math.abs(p.y + S.crop.y - yAbs); if (d < d0) { d0 = d; best = p.y + S.crop.y; } });
    return best;
  };

  App.evenLanes = function () {
    const S = App.S, xs = S.lanes.map(l => l.x).sort((a, b) => a - b);
    if (xs.length < 2) return;
    const pos = E.evenLanes(xs.length, 0, xs[0], xs[xs.length - 1]);
    S.lanes.sort((a, b) => a.x - b.x).forEach((l, i) => { l.x = pos[i]; });
  };

  App.addLane = function (x) {
    const S = App.S;
    S.lanes.push({ x, name: '', hidden: false });
    const order = S.lanes.map((l, i) => i).sort((a, b) => S.lanes[a].x - S.lanes[b].x);
    App.reorderLanes(order);
    const added = S.lanes.findIndex(l => l.x === x), r = App.laneRange();
    if (S.laneLinked !== false && r) App.resizeLaneGrid(r[1] - r[0] + 1);
    return added;
  };

  App.removeLane = function (i) {
    const S = App.S;
    if (i < 0 || i >= S.lanes.length) return;
    S.lanes.splice(i, 1);
    const shift = k => (k > i ? k - 1 : k);
    S.groups = S.groups.filter(g => !(g.from === i && g.to === i)).map(g => ({ ...g, from: Math.min(shift(g.from), S.lanes.length - 1), to: Math.min(shift(g.to), S.lanes.length - 1) }));
    S.conditions.forEach(c => c.values.splice(i, 1));
    S.markers = S.markers.filter(m => m.lane !== i);
    S.markers.forEach(m => { m.lane = shift(m.lane); });
    App.fixIndices();
    const r = App.laneRange();
    if (S.laneLinked !== false && r) App.resizeLaneGrid(r[1] - r[0] + 1);
  };

  // apply permutation (order[newIdx] = oldIdx) to lanes and every index that references lanes
  App.reorderLanes = function (order) {
    const S = App.S, inv = [];
    order.forEach((o, n) => { inv[o] = n; });
    S.lanes = order.map(o => S.lanes[o]);
    S.groups.forEach(g => { g.from = inv[g.from] ?? g.from; g.to = inv[g.to] ?? g.to; });
    S.conditions.forEach(c => { const v = c.values.slice(); c.values = order.map(o => v[o] || ''); });
    S.markers.forEach(m => { m.lane = inv[m.lane] ?? m.lane; });
  };

  App.fixIndices = function () {
    const S = App.S, n = S.lanes.length;
    S.groups.forEach(g => { g.from = Math.min(g.from, n - 1); g.to = Math.min(g.to, n - 1); });
    S.conditions.forEach(c => { c.values.length = n; for (let i = 0; i < n; i++) c.values[i] = c.values[i] || ''; });
    S.markers = S.markers.filter(m => m.lane != null && m.lane < n);
  };

  App.sortLanesIfNeeded = function () {
    const S = App.S;
    const order = S.lanes.map((l, i) => i).sort((a, b) => S.lanes[a].x - S.lanes[b].x);
    if (order.some((o, i) => o !== i)) App.reorderLanes(order);
  };

  /* ---------- orientation (flip / quarter turns) ----------
   * Stored in S.orient and applied to the source pixels by ensureSrc(), so detection and every export
   * keep working on an upright gel. Two cases:
   *   - no quarter turn (mirror, or mirror + 180°): width/height are unchanged and lanes stay vertical,
   *     so every annotation is carried across exactly, the way setRotation moves them;
   *   - a quarter turn: lanes become horizontal, so the "vertical lane" model no longer applies. The
   *     gel is re-detected and the text the user typed survives in lane order.
   * Undo/redo is free: this is an ordinary committed state change and the pixels are derived from
   * S.orient, exactly like App.rot is derived from S.rotation. */
  App.setOrient = function (next) {
    const S = App.S;
    if (!S || !App.rawSrc) return { ok: false };
    const target = E.composeOrient(S.orient, next);
    if (target === E.orientCode(S.orient)) return { ok: true, same: true };
    const swap = E.orientSwap(target) !== E.orientSwap(S.orient);
    const oldW = App.src.w, oldH = App.src.h;

    if (swap) {
      // re-detect on the turned gel; keep what the user typed, in lane order
      const names = S.lanes.map(l => ({ name: l.name, nameRuns: l.nameRuns, nameStyle: l.nameStyle, weight: l.weight, hidden: !!l.hidden, markerExcluded: !!l.markerExcluded }));
      const conds = S.conditions.map(c => ({ name: c.name, pt: c.pt, color: c.color, weight: c.weight, values: S.lanes.map((_, i) => c.values[i] || '') }));
      const notes = S.notes || [], noteWidth = S.crop.w;
      const unrotate = rotationPoint(oldW, oldH, -S.rotation);
      carryNotes(notes, (x, y) => { const p = unrotate(x, y); return E.orientPoint(E.orientCode(next), p.x, p.y, oldW, oldH); });
      const keepStyle = S.style, keepMode = S.displayMode, keepLevels = S.levels, keepRot = S.rotation;
      S.orient = E.orientId(target);
      S.crop = { x: 0, y: 0, w: App.rawSrc.w, h: App.rawSrc.h };
      S.lanes = []; S.markers = []; S.groups = []; S.arrows = []; S.boxes = []; S.brackets = []; S.labels = []; S.notes = []; S.conditions = [];
      S.style = keepStyle; S.displayMode = keepMode; S.levels = keepLevels; S.rotation = keepRot;
      App.selLane = -1; App.selArrow = -1;
      if (E.orientSwap(S.orient)) S.rotation = 0;   // a quarter turn makes the deskew angle meaningless
      const hBefore = App.hist.length;              // autoAll commits on its own; that is part of this turn
      App.ensureSrc();
      App.autoAll(true);
      // the turned gel may detect a different number of wells; carry the names across in order anyway
      const n = Math.min(names.length, S.lanes.length);
      for (let i = 0; i < n; i++) {
        const s = names[i], l = S.lanes[i];
        l.name = s.name; l.hidden = s.hidden;
        if (s.nameRuns && G.NameText.plain(G.NameText.normalize(s.nameRuns)) === l.name) l.nameRuns = G.NameText.normalize(s.nameRuns);
        if (s.nameStyle) l.nameStyle = G.NameText.style(s.nameStyle);
        if (s.weight) l.weight = s.weight;
        if (s.markerExcluded) l.markerExcluded = true;
      }
      conds.forEach(c => { c.values = S.lanes.map((_, i) => c.values[i] || ''); S.conditions.push(c); });
      carryNotes(notes, rotationPoint(App.src.w, App.src.h, S.rotation));
      notes.forEach(n => {
        const key = n.kind === 'arrow' ? 'len' : 'arrowLen';
        if (n.kind === 'arrow' || n.arrow) n[key] = (+n[key] || (key === 'len' ? .12 : .18)) * noteWidth / Math.max(1, S.crop.w);
      });
      S.notes = notes;
      App.autoRotation = S.rotation;
      // one turn = one undo step: drop the intermediate snapshot autoAll pushed with empty lanes
      if (App.hist.length === hBefore + 1) App.hist.splice(hBefore, 1);
      App.commit();
      return { ok: true, redetected: true, lanesBefore: names.length, lanesAfter: S.lanes.length };
    }

    // ---- no quarter turn: every coordinate goes through the same D4 element ----
    // Coordinates already have the current orientation; apply only the requested operation.
    const code = E.orientCode(next);
    const P = (x, y) => E.orientPoint(code, x, y, oldW, oldH);
    const flipX = P(1, 0).x < P(0, 0).x;      // a mirror reverses the direction of +x
    const flipY = P(0, 1).y < P(0, 0).y;      // so does a 180° turn for +y
    const swapSide = o => { if (flipX) { if (o.side === 'left') o.side = 'right'; else if (o.side === 'right') o.side = 'left'; } };
    S.orient = E.orientId(target);
    // A reflection reverses deskew too: F R(a) = R(-a) F. Keep image and annotations aligned.
    if (flipX !== flipY) {
      S.rotation = -S.rotation;
      if (Number.isFinite(S.autoRotation)) S.autoRotation = -S.autoRotation;
    }
    App.ensureSrc();
    const c1 = P(S.crop.x, S.crop.y), c2 = P(S.crop.x + S.crop.w - 1, S.crop.y + S.crop.h - 1);
    S.crop = {
      x: Math.round(Math.min(c1.x, c2.x)), y: Math.round(Math.min(c1.y, c2.y)),
      w: Math.round(Math.abs(c2.x - c1.x) + 1), h: Math.round(Math.abs(c2.y - c1.y) + 1),
    };
    S.lanes.forEach(l => { l.x = P(l.x, 0).x; });
    S.markers.forEach(m => { App.coordinateBands(m).forEach(b => { b.y = P(0, b.y).y; }); swapSide(m); });
    S.arrows.forEach(a => { a.y = P(0, a.y).y; swapSide(a); });
    (S.brackets || []).forEach(b => { b.y1 = P(0, b.y1).y; b.y2 = P(0, b.y2).y; swapSide(b); });
    (S.boxes || []).forEach(b => {
      const q1 = P(b.x, b.y), q2 = P(b.x + b.w, b.y + b.h);
      b.x = Math.min(q1.x, q2.x); b.y = Math.min(q1.y, q2.y);
      b.w = Math.abs(q2.x - q1.x); b.h = Math.abs(q2.y - q1.y);
    });
    carryNotes(S.notes, P);
    // after a mirror, lane order must still run left to right; reorderLanes carries markers,
    // condition values and groups along with the lanes
    App.sortLanesIfNeeded();
    App.ensureRot();
    App.commit();
    return { ok: true, redetected: false };
  };

  // ---------- markers (one or more ladder lanes, matched jointly: same gel = same migration curve) ----------
  // fallback ladder when nothing is remembered or favourited: the most widely used of each kind
  App.defaultLadder = kind => (kind === 'protein' ? 'biorad_dual' : 'gr1kbplus');

  App.newMarker = function (lane, ladderId) {
    const kind = App.gelKind();
    const fav = (G.Ladders.favoritesOf(kind)[0] || {}).id;
    const prefOk = G.Ladders.get(App.prefLadder) && G.Ladders.kindOf(G.Ladders.get(App.prefLadder)) === kind ? App.prefLadder : null;
    const def = App.defaultLadder(kind);
    const id = ladderId && G.Ladders.get(ladderId) && G.Ladders.kindOf(G.Ladders.get(ladderId)) === kind ? ladderId : fav || prefOk || def;
    // the remembered unit belongs to whichever gel type was open last; never carry kDa into a DNA gel
    const prefUnit = ['kDa', 'kb', 'auto', 'bp-inline', 'kb-inline', 'kDa-inline', 'none'].includes(App.prefUnit) ? App.prefUnit : 'bp';
    const protein = prefUnit === 'kDa' || prefUnit === 'kDa-inline';
    const proteinUnit = prefUnit === 'kDa-inline' ? 'kDa-inline' : prefUnit === 'none' ? 'none' : 'kDa';
    return { lane, ladderId: id, unit: kind === 'protein' ? proteinUnit : (protein ? 'bp' : prefUnit), side: 'auto', bands: [] };
  };

  App.lanePeaks = function (i) {
    const S = App.S, c = App._peakCrop || App.bandStrip();
    return E.detectBands(E.laneProfile(c, S.bright, S.lanes[i].x, S.laneHalfW), App.gelKind());
  };
  App.gelKind = function () { return App.S && App.S.gelType === 'protein' ? 'protein' : 'dna'; };
  App.sizeUnit = function () { return App.gelKind() === 'protein' ? 'kDa' : 'bp'; };

  /* Which kind of gel is this? Called once after the automatic pipeline has found lanes and before the
   * markers are matched, so every later step (band detection, tolerances, ladder library, units) runs in
   * the right mode. The vote itself lives in the engine; here we pick the most ladder-like lane and the
   * ladder that fits it best as evidence. A weak guess never overrides the user's favourites. */
  App.guessGelType = function () {
    const S = App.S;
    if (!S) return null;
    App._gelVoteInput = null;
    const colour = E.detectGelType({ colorStats: App._colorStats });
    if (colour.colourRule) return applyGelVote(colour, null);
    if (!S.lanes.length) return null;
    const c = App.bandStrip(), h = c.h, rg = App.laneRange() || [0, S.lanes.length - 1];
    let best = null, richLanes = 0, laneCount = 0;
    for (let i = rg[0]; i <= rg[1]; i++) {
      const prof = E.laneProfile(c, S.bright, S.lanes[i].x, S.laneHalfW);
      const a = E.detectBands(prof, 'dna'), b = E.detectBands(prof, 'protein');
      const pk = E.sharpBandCount(a) >= E.sharpBandCount(b) ? a : b;
      const n = E.sharpBandCount(pk);
      laneCount++;
      if (n >= 8) richLanes++;
      if (!best || n > best.n) best = { i, prof, pk, n };
    }
    if (!best) return null;
    // the migration-curve vote needs a matched ladder; it is added by confirmGelType once the
    // markers have been matched, instead of ranking every ladder of both libraries here
    App._gelVoteInput = { colorStats: App._colorStats, peaks: best.pk, profile: best.prof, pitch: S.lanePitch, h, richLanes, laneCount };
    return applyGelVote(E.detectGelType(App._gelVoteInput), best.i);
  };
  function applyGelVote(det, lane) {
    // an ambiguous image with favourites of only one kind follows the favourites (they say what this lab runs)
    if (det.confidence < 0.35) {
      const kinds = new Set(G.Ladders.favorites().map(id => G.Ladders.kindOf(G.Ladders.get(id))));
      if (kinds.size === 1) det.kind = kinds.has('protein') ? 'protein' : 'dna';
      det.prior = true;
    }
    det.lane = lane;
    App.S.gelType = det.kind;
    App.gelDetection = det;
    return det;
  }
  /* Second look, once the markers are matched: how the matched marker bands fall against ln(size)
   * adds the migration-curve vote. If that flips the verdict, switch and match again. */
  App.confirmGelType = function () {
    const S = App.S, inp = App._gelVoteInput, m = S.markers.find(x => x.bands.some(b => b.matched));
    if (!inp || !m) return false;
    const pts = m.bands.filter(b => b.matched).map(b => [Math.log(b.bp), b.y - S.crop.y]);
    if (pts.length < 5) return false;
    const before = App.gelKind();
    /* The first guess took band count and width from the lane with the most bands; on a protein
     * gel that is a lysate, not the marker. Now that the marker is known, measure them on it. */
    const c = App.bandStrip(), prof = E.laneProfile(c, S.bright, S.lanes[m.lane].x, S.laneHalfW);
    const a = E.detectBands(prof, 'dna'), b = E.detectBands(prof, 'protein');
    const peaks = E.sharpBandCount(a) >= E.sharpBandCount(b) ? a : b;
    const det = applyGelVote(E.detectGelType(Object.assign({}, inp, { peaks, profile: prof, curvePts: pts })), m.lane);
    det.ladderId = m.ladderId;
    if (det.kind === before) return false;
    App.autoMarkers();
    return true;
  };

  // one detection reason in words (the engine reports codes so the UI can translate them)
  App.gelReasonText = function (r) {
    const v = r.v || {};
    switch (r.code) {
      case 'colour': return L(`彩色图像，蓝色像素占 ${v.blue}%`, `Colour image, ${v.blue}% blue-dominant pixels`);
      case 'grey': return L('灰度图像', 'Grey image');
      case 'broad': return L(`条带较宽（占泳道间距 ${v.pct}%）`, `Bands are broad (${v.pct}% of the lane pitch)`);
      case 'thin': return L(`条带很细（占泳道间距 ${v.pct}%）`, `Bands are thin (${v.pct}% of the lane pitch)`);
      case 'manyBands': return L(`一条泳道里 ${v.n} 条清晰条带`, `${v.n} crisp bands in one lane`);
      case 'fewBands': return L(`一条泳道里 ${v.n} 条条带`, `${v.n} bands in one lane`);
      case 'richLanes': return L(`${v.n} 条泳道都满是条带`, `${v.n} lanes are full of bands`);
      case 'fewRichLanes': return L('只有少数泳道条带多', 'Only a few lanes have many bands');
      case 'curve': return L(`迁移曲线弯曲（偏离直线 ${v.pct}%）`, `Migration curve bends (${v.pct}% off a straight line)`);
      case 'linear': return L('迁移接近 log 线性', 'Migration is close to log-linear');
      default: return '';
    }
  };

  /* Manual switch of the gel type (detection can be wrong). Keeps lane names, groups, conditions,
   * arrows and which lanes are markers; only the ladder library, units and matching change. */
  App.setGelType = function (kind) {
    const S = App.S;
    if (!S) return false;
    kind = kind === 'protein' ? 'protein' : 'dna';
    if (kind === App.gelKind()) return false;
    switchKind(kind);
    App.commit();
    return true;
  };
  // the gel type and everything that follows from it: library, unit and fit of the markers
  function switchKind(kind) {
    const S = App.S;
    S.gelType = kind;
    App.gelDetection = { kind, confidence: 1, reasons: [], manual: true };
    const def = App.defaultLadder(kind);
    const fav = (G.Ladders.favoritesOf(kind)[0] || {}).id;
    S.markers.forEach(m => {
      if(m.bandMode==='fixed'){
        m.unassignedBands=m.bands.filter(b=>!b.excluded).map(b=>({y:b.y,size:null})).concat((m.unassignedBands||[]).map(b=>({y:b.y,size:null})));
        m.bands=[];m.ladderId='';delete m.orderPairing;m.unit=G.Ladders.unitOfKind(kind);m.userAssigned=true;m.ladderLocked=false;
        if(m.recognition){m.recognition.edited=true;delete m.recognition.sizeAssignment;}return;
      }
      const l = G.Ladders.get(m.ladderId);
      if (!l || G.Ladders.kindOf(l) !== kind) m.ladderId = fav || def;
      m.unit = G.Ladders.unitOfKind(kind);
      m.bands = [];
    });
    App.matchMarkers(true);
    S.markers.forEach(m => { if (m.bands.length) App.thinMarkerLabels(m, true); });
  }

  // find ladder lanes (many sharp bands) and pick ladders for them
  App.autoMarkers = function (ladderId) {
    const S = App.S;
    S.currentSources = Object.assign({}, S.currentSources, {markers:'local'});
    App._peakCrop = App.bandStrip();
    try {
      const peaks = S.lanes.map((l, i) => App.lanePeaks(i));
      const counts = peaks.map(p => E.sharpBandCount(p));
      const rg = App.laneRange() || [0, S.lanes.length - 1];
      // only lanes that will be in the figure
      const kind = App.gelKind(), mode = kind;
      // prestained protein markers have fewer bands than DNA ladders, so the ladder-lane bar is lower
      const minBands = kind === 'protein' ? 4 : 6;
      const chosen = ladderId && G.Ladders.get(ladderId);
      if (ladderId && (!chosen || G.Ladders.kindOf(chosen) !== kind)) throw new Error(L('请选择当前胶类型中有效的 Marker 型号', 'Select a valid marker model for the current gel type'));
      const all = chosen ? [chosen] : G.Ladders.all(kind), favs = chosen ? [chosen.id] : G.Ladders.favoritesOf(kind).map(l => l.id);
      const h = App._peakCrop.h;
      /* Which lanes are marker lanes? Not simply "the ones with the most bands": on a protein gel a
       * whole-cell lysate lane has more bands than any ladder and some ladder fits a subset of them.
       * Rank by how completely a ladder explains the lane, and keep only lanes close to the best. */
      const cand = [];
      // most promising lanes first, so lanes that can no longer come close are skipped unscored
      const order = [];
      // lanes cut out of the figure are never markers
      for (let i = rg[0]; i <= rg[1]; i++) if (counts[i] >= minBands && !S.lanes[i].hidden && !S.lanes[i].markerExcluded) order.push({ i, ub: E.markerQuality.bound(peaks[i], all) });
      order.sort((a, b) => b.ub - a.ub);
      let topQ = 0;
      for (const { i, ub } of order) {
        if (ub < Math.max(0.42, topQ - 0.15)) continue;
        const q = E.markerQuality(peaks[i], all, h, mode, Math.max(0.42, topQ - 0.15));
        if (q) { cand.push({ i, id: q.id, quality: q.quality, fit: q.score, explained: q.explained }); topQ = Math.max(topQ, q.quality); }
      }
      // on a tie the outermost lanes win: a marker is almost always loaded first or last
      const fig = App.figureLanes(), edge = i => (i === fig[0] || i === fig[fig.length - 1] ? 0.03 : 0);
      cand.sort((a, b) => (b.quality + edge(b.i)) - (a.quality + edge(a.i)));
      const top = cand.length ? Math.max(...cand.map(c => c.quality)) : 0;
      const picked = [];
      cand.filter(c => c.quality >= Math.max(0.42, top - 0.15)).forEach(c => {
        // nobody loads two ladders side by side: neighbouring hits are one lane found twice
        if (picked.length < 3 && !picked.some(p => Math.abs(p.i - c.i) <= 1)) picked.push(c);
      });
      App.markerCandidates = cand;
      // "my ladders" get a bonus; without favourites the last used ladder plays that role
      const prefOk = App.prefLadder && G.Ladders.get(App.prefLadder) && G.Ladders.kindOf(G.Ladders.get(App.prefLadder)) === kind;
      const prefer = favs.length ? favs : [prefOk ? App.prefLadder : App.defaultLadder(kind)];
      // the same lane set always gets the same joint match: remember it instead of matching again
      const memo = new Map();
      const assign = lanes => {
        const key = lanes.join(','), hit = memo.get(key);
        if (hit) { S.markers = JSON.parse(hit.markers); App.ladderNotice = hit.notice; return; }
        match(lanes);
        memo.set(key, { markers: JSON.stringify(S.markers), notice: App.ladderNotice });
      };
      const match = lanes => {
        const pk = lanes.map(i => peaks[i]);
        let picks = null;
        App.ladderNotice = null;
        if (lanes.length) {
          if (favs.length && prefs().onlyFavLadders) {
            picks = E.jointLadders(pk, favs.map(G.Ladders.get), h, favs, mode);
            // never lock in a clearly wrong favourite: a partial fit (e.g. a 100 bp ladder matching the
            // lower half of a 1 kb ladder) still scores fairly, so compare with the whole library
            const full = E.jointLadders(pk, all, h, favs, mode);
            if (full && (!picks || picks.score < 0.55 || full.score > picks.score + 0.08)) {
              picks = full; App.ladderNotice = L(`常用型号都不吻合，已改用：${full.map(p => G.Ladders.get(p.id).name).join('、')}`, `None of your favourite ladders fits; using ${full.map(p => G.Ladders.get(p.id).name).join(', ')}`);
            }
          } else picks = E.jointLadders(pk, all, h, prefer, mode);
        }
        if (picks && lanes.length === 1) {
          // a single lane cannot tell ladders apart well: stay with a preferred ladder unless it clearly misfits
          let bestPref = null;
          prefer.forEach(id => { const l = G.Ladders.get(id); if (!l) return; const s = E.matchLadder(peaks[lanes[0]], l.sizes, h, null, mode).score; if (!bestPref || s > bestPref.score) bestPref = { id, score: s }; });
          if (bestPref && bestPref.score >= picks[0].score - 0.12) picks = [bestPref];
        }
        if (picks && favs.length && picks.some(p => !favs.includes(p.id)) && !App.ladderNotice)
          App.ladderNotice = L(`识别到的型号不在"常用"里：${picks.filter(p => !favs.includes(p.id)).map(p => G.Ladders.get(p.id).name).join('、')}，请核对`, `Detected ladder is not among your favourites: ${picks.filter(p => !favs.includes(p.id)).map(p => G.Ladders.get(p.id).name).join(', ')} — please check`);
        S.markers = lanes.map((ln, k) => App.newMarker(ln, picks ? picks[k].id : prefer[0]));
        App.matchMarkers(true);
      };
      // the "M" a previous detection wrote on its marker lanes goes with them (lanes outside the
      // figure are not looked at again, so they keep their names)
      S.markers.forEach(m => { if (m.lane >= rg[0] && m.lane <= rg[1] && S.lanes[m.lane] && S.lanes[m.lane].name === 'M') S.lanes[m.lane].name = ''; });
      /* Grow the set from the best lane. A sample lane can pass on its own — some ladder fits a
       * subset of its bands — yet it does not follow the migration curve the real marker defines.
       * Each further lane is matched jointly with the lanes kept so far, their ladders held fixed so
       * the shared curve stays theirs. It stays only if most of its own bands are explained and most
       * of its ladder's bands on the gel are found on that curve: a real second ladder passes, a
       * lysate lane fits only a few bands of whatever ladder it gets. (Real lanes do not share the
       * curve exactly, so the kept lanes may lose a band or two; that is not held against it.) The
       * final ladders are then chosen jointly for the lanes kept. */
      const markerAt = i => S.markers.find(x => x.lane === i);
      const nMatched = i => { const m = markerAt(i); return m ? m.bands.filter(b => b.matched).length : 0; };
      const onGel = i => { const m = markerAt(i); return m ? m.bands.filter(b => b.y >= S.crop.y && b.y <= S.crop.y + S.crop.h).length : 0; };
      const sorted = a => a.slice().sort((x, y) => x - y);
      const fits = i => { const n = nMatched(i); return n >= 4 && n >= 0.6 * counts[i] && n >= 0.75 * onGel(i); };
      // The first candidate must pass the same coverage checks as every additional marker.
      // Being the best-looking sample lane is not enough to make it a marker.
      let keep = [];
      for (const c of picked) {
        assign([c.i]);
        if (!fits(c.i) && markerAt(c.i).ladderId !== c.id) { markerAt(c.i).ladderId = c.id; App.matchMarkers(true); }
        if (fits(c.i)) { keep = [c.i]; break; }
      }
      if (!keep.length) { S.markers = []; return; }
      const lads = new Map(S.markers.map(m => [m.lane, m.ladderId]));
      for (const { i, id } of picked.filter(c=>!keep.includes(c.i))) {
        assign(sorted(keep.concat([i])));
        S.markers.forEach(m => { if (lads.has(m.lane)) m.ladderId = lads.get(m.lane); });
        App.matchMarkers(true);
        // the joint choice may give a short ladder lane a long ladder; try the one that explained it alone
        if (!fits(i) && id && markerAt(i).ladderId !== id) { markerAt(i).ladderId = id; App.matchMarkers(true); }
        if (fits(i)) { keep = keep.concat([i]); lads.set(i, markerAt(i).ladderId); }
      }
      // A joint re-choice may undo an individually verified model. Restore that model if needed,
      // then validate EVERY retained lane (including the first) before publishing the result.
      if (picked.length > 1) {
        for (let t = 0; t < 3 && keep.length; t++) {
          assign(sorted(keep));
          let changed = false;
          S.markers.forEach(m => { if (!fits(m.lane) && lads.has(m.lane) && m.ladderId !== lads.get(m.lane)) { m.ladderId = lads.get(m.lane); changed = true; } });
          if (changed) App.matchMarkers(true);
          const bad = keep.filter(i => !fits(i));
          if (!bad.length) break;
          keep = keep.filter(i => !bad.includes(i));
          S.markers = S.markers.filter(m => keep.includes(m.lane));
        }
      }
      S.markers.forEach(m => { if (!S.lanes[m.lane].name) S.lanes[m.lane].name = 'M'; });
    } finally { App._peakCrop = null; }
  };

  // match all markers jointly; manually placed bands are kept as anchors
  App.matchMarkers = function (fresh, subset) {
    const S = App.S, outer = App._peakCrop, c = outer || App.bandStrip();
    const targets = (subset || S.markers).filter(m => m.bandMode !== 'fixed');
    const ms = targets.filter(m => G.Ladders.get(m.ladderId) && S.lanes[m.lane]);
    targets.forEach(m => { if (!ms.includes(m)) m.bands = []; });
    if (!ms.length) return;
    App._peakCrop = c;
    try {
      const input = ms.map(m => {
        const lad = G.Ladders.get(m.ladderId);
        const anchors = fresh ? [] : m.bands.filter(b => b.manual && !b.excluded && lad.sizes.includes(b.bp)).map(b => ({ k: lad.sizes.indexOf(b.bp), y: b.y - S.crop.y }));
        return { peaks: App.lanePeaks(m.lane), sizes: lad.sizes, anchors };
      });
      const res = E.matchMulti(input, c.h, App.gelKind());
      ms.forEach((m, i) => {
        const lad = G.Ladders.get(m.ladderId), r = res[i];
        const prev = new Map(m.bands.map(b => [b.bp, b]));
        m.bands = lad.sizes.map((bp, k) => {
          const p = prev.get(bp);
          return {
            bp, y: r[k].y + S.crop.y, matched: p && !fresh && p.excluded ? false : r[k].matched, manual: !!r[k].anchored,
            show: p && !fresh ? p.show : !!(r[k].matched || r[k].anchored), ref: lad.ref.includes(bp),
            ...(p?.color==='red'?{color:'red'}:{}),
            ...(p && !fresh && p.excluded ? { excluded: true } : {})
          };
        });
        m.score = r.score;
        // bands predicted outside the crop are not shown by default
        m.bands.forEach(b => { if (b.y < S.crop.y - 2 || b.y > S.crop.y + S.crop.h + 2) b.show = false; });
        if (fresh || !prev.size) App.thinMarkerLabels(m, true);
      });
    } finally { App._peakCrop = outer || null; }   // a caller's cached strip stays for its next steps
  };

  // A user-requested crop pass automates both stages while respecting explicit marker/sample choices.
  // Import detection stays independent; it has no confirmed choices to preserve yet.
  App.detectMarkersInCrop = function () {
    const S=App.S,r=App.laneRange();if(!r)return 0;
    const inside=m=>m.lane>=r[0]&&m.lane<=r[1], previous=S.markers.slice(),names=S.lanes.map(l=>l.name);
    const protectedOnes=previous.filter(m=>inside(m)&&(m.bandMode==='fixed'||m.userAssigned||m.ladderLocked||m.bands.some(b=>b.manual))&&!S.lanes[m.lane].markerExcluded);
    App.autoMarkers();
    const found=S.markers.filter(m=>!protectedOnes.some(p=>Math.abs(p.lane-m.lane)<=1));
    found.forEach(m=>{
      const old=previous.find(p=>p.lane===m.lane&&p.ladderId===m.ladderId);if(!old)return;
      if(old.color==='red')m.color='red';
      m.bands=m.bands.map(b=>{const p=old.bands.find(p=>p.bp===b.bp);return p?{...b,show:p.show,...(p.color==='red'?{color:'red'}:{}),...(p.excluded?{excluded:true,show:false,matched:false}:{})}:b;});
    });
    S.markers=previous.filter(m=>!inside(m)).concat(protectedOnes,found).sort((a,b)=>a.lane-b.lane);
    const targets=S.markers.filter(inside);App.matchMarkers(false,targets);
    const priorLanes=new Set(previous.map(m=>m.lane)),now=new Set(S.markers.map(m=>m.lane));
    S.lanes.forEach((l,i)=>{l.name=priorLanes.has(i)&&names[i]==='M'&&!now.has(i)?'':names[i];if(now.has(i)&&!l.name)l.name='M';});
    return targets.length;
  };
  App.redetectCrop = function () {
    const n=App.redetectLanesInCrop();
    if(n)App.detectMarkersInCrop();
    return {lanes:n,markers:App.S.markers.filter(m=>{const r=App.laneRange();return r&&m.lane>=r[0]&&m.lane<=r[1];}).length};
  };
  App.alignMarker = function (mi) {
    const m=App.S.markers[mi];if(!m)return;
    if(m.bandMode==='fixed')return; // AI/manual fixed coordinates require explicit comparison or editing.
    m.userAssigned=true;App.matchMarkers(false,[m]);
  };
  App.removeMarker = function (mi) {
    const S=App.S,m=S.markers[mi];if(!m)return;
    if(S.lanes[m.lane]){S.lanes[m.lane].markerExcluded=true;if(S.lanes[m.lane].name==='M')S.lanes[m.lane].name='';}
    S.markers.splice(mi,1);
  };
  App.removeMarkerBand = function (mi,bp) {
    const m=App.S.markers[mi],b=m&&m.bands.find(b=>b.bp===bp);if(!b)return;
    m.userAssigned=true;if(m.recognition)m.recognition.edited=true;Object.assign(b,{show:false,manual:false,matched:false,excluded:true});App.matchMarkers(false,[m]);
  };

  // hide labels that would collide in the final figure; keep reference bands first
  App.thinMarkerLabels = function (m, keepHidden) {
    const S = App.S, st = S.style;
    const scale = (App.gelWidthMm() * G.Render.MM) / Math.max(1, App.visibleWidthPx());
    const minGap = (st.markerPt || st.fontPt) * 1.05 / scale; // in image px
    const B = m.bands.filter(b => !b.excluded && (b.show || b.matched || b.manual) && b.y >= S.crop.y && b.y <= S.crop.y + S.crop.h && (!keepHidden || b.show));
    const order = B.slice().sort((a, b) => (b.ref - a.ref) || ((b.matched || b.manual) - (a.matched || a.manual)) || (b.bp % 1000 === 0) - (a.bp % 1000 === 0));
    const kept = [];
    order.forEach(b => { if (kept.every(k => Math.abs(k.y - b.y) >= minGap)) kept.push(b); });
    m.bands.forEach(b => { b.show = kept.includes(b); });
  };

  // gel image width: fixed by the user, or ~5 mm per visible lane
  App.gelWidthMm = function () {
    const S = App.S, st = S.style;
    if (!st.autoWidth) return st.gelWidthMm;
    const n = S.lanes.filter(l => !l.hidden && l.x >= S.crop.x && l.x <= S.crop.x + S.crop.w).length || 8;
    return Math.max(22, Math.min(160, Math.round(n * st.mmPerLane)));
  };

  App.visibleWidthPx = function () {
    const S = App.S;
    if (!S.lanes.some(l => l.hidden)) return S.crop.w;
    const R = App.renderState();
    const b = G.Render.laneBounds(R.lanes, S.crop.w);
    let hidden = 0;
    R.lanes.forEach((l, i) => { if (l.hidden) hidden += b[i][1] - b[i][0]; });
    return Math.max(1, S.crop.w - hidden);
  };

  App.autoAll = function (fresh) {
    const S = App.S;
    const T = (s) => { if (App.debug) document.title = 'STAGE ' + s; };
    T('deskew');
    if (fresh) { App.autoDeskew(); App.autoRotation = S.rotation; }
    T('crop');
    App.autoCrop();
    T('levels');
    App.autoLevels();
    T('lanes');
    App.autoLanes();
    // frame the crop on the lanes that carry bands, edges half-way between lanes
    const loaded = App.loadedLaneRange();
    if (loaded) App.setLaneRange(loaded[0], loaded[1]);
    T('marker');
    App.guessGelType();
    App.autoMarkers();
    App.confirmGelType();
    T('fix');
    App.fixIndices();
    App.updateSaturation();
    App.commit();
  };

  // first..last lane with visible bands (over the crop rows)
  App.loadedLaneRange = function () {
    const S = App.S;
    if (!S.lanes.length) return null;
    App._peakCrop = App.bandStrip();
    try {
      const strength = S.lanes.map((l, i) => { const p = App.lanePeaks(i); return p.length ? Math.max(...p.map(q => q.v)) : 0; });
      const mx = Math.max(...strength);
      if (mx <= 0) return null;
      const idx = strength.map((v, i) => (v > mx * 0.15 ? i : -1)).filter(i => i >= 0);
      // a lane whose only "band" is a weak smear still counts if its neighbours are loaded; gaps of
      // empty lanes inside the run are kept (they are part of the experiment)
      return idx.length ? [idx[0], idx[idx.length - 1]] : null;
    } finally { App._peakCrop = null; }
  };

  // short label for a size in the gel's own unit: 1.5 kb / 480 bp / 55 kDa
  App.fmtSize = function (v) {
    if (!v) return '';
    if (App.gelKind() === 'protein') return (v >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100) + ' kDa';
    if (v >= 995) { const kb = Math.round(v / 100) / 10; return (kb % 1 ? kb.toFixed(1) : kb.toFixed(0)) + ' kb'; }
    return (v >= 200 ? Math.round(v / 10) * 10 : Math.round(v)) + ' bp';
  };
  App.arrowLabel = function (a) {
    let sz = '';
    if (a.size) {
      if (a.sizeText) sz = a.sizeText;
      else {
        const info = App.estimateInfo(a.y);
        // outside the marker range the number is an extrapolation: say so on the figure
        if (info) sz = (info.extrap || info.disagree ? '≈' : '') + App.fmtSize(info.bp);
      }
    }
    if (a.text && sz) return `${a.text} (${sz})`;
    return a.text || sz;
  };

  /* Size at a row from every marker that can see it. Markers inside their band range are preferred
   * over extrapolating ones; the result is the geometric mean of those used. */
  App.estimateInfo = function (yAbs) {
    const S = App.S;
    const per = S.markers.map(m => {
      const r = E.estimateSizeInfo(yAbs, m.bands.filter(b => b.matched || b.manual).map(b => ({ bp: b.bp, y: b.y })));
      return r && { lane: m.lane, ladderId: m.ladderId, bp: r.bp, extrap: r.extrap, range: r.range };
    }).filter(Boolean);
    if (!per.length) return null;
    const inside = per.filter(p => !p.extrap), used = inside.length ? inside : per;
    const bp = Math.exp(used.reduce((s, p) => s + Math.log(p.bp), 0) / used.length);
    const lo = Math.min(...used.map(p => p.bp)), hi = Math.max(...used.map(p => p.bp));
    return { bp, extrap: !inside.length, disagree: used.length > 1 && hi / lo > 1.1, perMarker: per, used: used.map(p => p.lane) };
  };
  App.estimateBp = function (yAbs) { const r = App.estimateInfo(yAbs); return r ? r.bp : null; };

  /* Lanes in the figure range with no real band signal (excluding markers and lanes already cut).
   * Only a suggestion: empty wells are usually part of the experiment (NTC, blank). */
  App.emptyLanes = function () {
    const S = App.S, r = App.laneRange();
    if (!r) return [];
    const key = [S.file.sha256, S.orient || '', JSON.stringify(S.perspective || null), App.gelKind(), S.rotation, S.crop.y, S.crop.h, S.lanes.map(l => Math.round(l.x)).join()].join('|');
    if (App._emptyKey !== key) {
      App._peakCrop = App.bandStrip();
      try { App._laneStrength = S.lanes.map((l, i) => { const p = App.lanePeaks(i); return p.length ? Math.max(...p.map(q => q.v)) : 0; }); }
      finally { App._peakCrop = null; }
      App._emptyKey = key;
    }
    const st = App._laneStrength, mk = new Set(S.markers.map(m => m.lane));
    const mx = Math.max(0, ...st.slice(r[0], r[1] + 1));
    const out = [];
    for (let i = r[0]; i <= r[1]; i++) if (!mk.has(i) && !S.lanes[i].hidden && st[i] < mx * 0.15) out.push(i);
    return out;
  };
  // cut / restore one lane; refuses silently losing a marker (caller confirms)
  App.setLaneHidden = function (i, hidden, reason) {
    const l = App.S.lanes[i]; if (!l) return;
    l.hidden = !!hidden;
    if (hidden) l.hiddenReason = reason || 'manual'; else delete l.hiddenReason;
  };

  // ---------- derived state for rendering (crop-relative, lanes outside crop dropped) ----------
  App.renderState = function (preview) {
    const S = App.S, cx = S.crop.x, cy = S.crop.y;
    const keep = [];
    S.lanes.forEach((l, i) => { if (l.x >= cx && l.x <= cx + S.crop.w) keep.push(i); });
    const remap = new Map(keep.map((o, n) => [o, n]));
    const groups = S.groups.map((g, k) => {
      const a = Math.min(g.from, g.to), b = Math.max(g.from, g.to);
      const ins = keep.filter(i => i >= a && i <= b);
      return ins.length ? { from: remap.get(ins[0]), to: remap.get(ins[ins.length - 1]), text: g.text, pt: g.pt, color:g.color, weight:g.weight, k } : null;
    }).filter(Boolean);
    return {
      preview: !!preview, bright: App.isColour() ? App.displayDark() : S.bright,
      crop: S.crop, levels: App.displayLevels(), style: Object.assign({}, S.style, { gelWidthMm: App.gelWidthMm() }), file: S.file,
      lanes: keep.map(i => ({ x: S.lanes[i].x - cx, name: S.lanes[i].name,nameRuns:S.lanes[i].nameRuns,nameStyle:G.NameText.style(S.lanes[i].nameStyle),weight:S.lanes[i].weight,hidden: S.lanes[i].hidden, src: i })),
      conditions: S.conditions.map(c => ({ name: c.name, values: keep.map(i => c.values[i] || ''), pt: c.pt, color:c.color, weight:c.weight })),
      groups,
      markers: S.markers.filter(m => remap.has(m.lane) && !S.lanes[m.lane].hidden).map(m => Object.assign({}, m, {
        lane: remap.get(m.lane), src: S.markers.indexOf(m),
        bands: m.bands.map(b => Object.assign({}, b, { y: b.y - cy }))
      })),
      arrows: S.arrows.map((a, k) => Object.assign({}, a, { y: a.y - cy, k, label: App.arrowLabel(a) })).filter(a => a.y >= 0 && a.y <= S.crop.h),
      // boxes are clipped to the crop; brackets to the crop rows
      boxes: (S.boxes || []).map((b, k) => {
        const x0 = Math.max(b.x, cx), y0 = Math.max(b.y, cy), x1 = Math.min(b.x + b.w, cx + S.crop.w), y1 = Math.min(b.y + b.h, cy + S.crop.h);
        return x1 - x0 > 1 && y1 - y0 > 1 ? Object.assign({}, b, { x: x0 - cx, y: y0 - cy, w: x1 - x0, h: y1 - y0, k }) : null;
      }).filter(Boolean),
      brackets: (S.brackets || []).map((b, k) => {
        const a = Math.max(Math.min(b.y1, b.y2) - cy, 0), z = Math.min(Math.max(b.y1, b.y2) - cy, S.crop.h);
        return z - a > 1 ? Object.assign({}, b, { y1: a, y2: z, k }) : null;
      }).filter(Boolean),
      labels: (S.labels || []).map((t, k) => Object.assign({}, t, { k })).filter(t => t.text || preview),
      // in-gel notes are stored in rotated-image pixels like boxes; the renderer works on the crop
      notes: (S.notes || []).map((n, k) => Object.assign({}, n, { x: n.x - cx, y: n.y - cy, k }))
        .filter(n => n.x >= -20 && n.x <= S.crop.w + 20 && n.y >= -20 && n.y <= S.crop.h + 20)
    };
  };

  // remove one of the free annotations; sel = {kind: 'box' | 'bracket' | 'label' | 'note', k}
  App.removeAnno = function (sel) {
    const list = { box: App.S.boxes, bracket: App.S.brackets, label: App.S.labels, note: App.S.notes }[sel && sel.kind];
    if (list && list[sel.k]) list.splice(sel.k, 1);
  };

  // ---------- figure ----------
  App.buildFigure = function (preview) {
    App.renderFull();
    const S = App.S, R = App.renderState(preview);
    const cc = document.createElement('canvas');
    const r = S.crop;
    cc.width = Math.max(1, Math.round(r.w)); cc.height = Math.max(1, Math.round(r.h));
    cc.getContext('2d').drawImage(App.fullCanvas, Math.round(r.x), Math.round(r.y), cc.width, cc.height, 0, 0, cc.width, cc.height);
    const approxScale = App.gelWidthMm() * G.Render.MM / App.visibleWidthPx();
    const gel = G.Render.composeGel(R, cc, approxScale);
    const segKey = (gel.segs || []).map(s => `${Math.round(s.sx)}:${Math.round(s.sw)}`).join(',');
    const key = [App._display, r.x, r.y, r.w, r.h, gel.canvas.width, segKey, R.lanes.map(l => l.hidden ? 'h' + l.x : '').join()].join('|');
    if (App._gelKey !== key) { App._gelKey = key; App._gelHref = gel.canvas.toDataURL('image/png'); }
    App._lastGel = gel;
    const out = G.Render.build(R, gel, App._gelHref);
    if (!App.isColour() && S.saturatedInCrop > 0) out.warnings.push(App.saturationText());
    const bc = App.bandClipFrac();
    const pctBc = (bc * 100).toFixed(2), toWhite = S.bright !== !!S.levels.invert;
    if (bc > 0.001) out.warnings.push(L(
      `对比度设置把裁切区 ${pctBc}% 的像素压到了纯${toWhite ? '白' : '黑'}（色阶削顶），条带核心可能被压平；把${S.bright ? '亮部' : '暗部'}滑块往回拉，或点"重置对比度"`,
      `The contrast setting clips ${pctBc}% of the pixels in the crop to pure ${toWhite ? 'white' : 'black'}, which can flatten band cores; pull the ${S.bright ? 'white' : 'black'} point back or click "Reset contrast"`));
    const eff = App.effectiveDpi();
    if (eff < 300) out.warnings.push(L(
      `胶图有效分辨率只有 ${Math.round(eff)} dpi（低于 300），导出时会被放大；不放大的最大凝胶宽度为 ${App.maxSafeWidthMm(300)} mm`,
      `The gel is only ${Math.round(eff)} dpi at this size (below 300) and will be upscaled; the largest gel width without upscaling is ${App.maxSafeWidthMm(300)} mm`));
    if (S.markers.some(m => S.lanes[m.lane] && S.lanes[m.lane].hidden)) out.warnings.push(L('有 Marker 泳道已被剪除，其标注不会显示', 'A marker lane has been removed; its size labels are not shown'));
    S.arrows.forEach(a => {
      if (!a.size || a.sizeText) return;
      const info = App.estimateInfo(a.y);
      if (info && info.extrap) out.warnings.push(L(`箭头${a.text ? '“' + a.text + '”' : ''}在 Marker 范围之外，大小是外推估算值（已标 ≈）`,
        `Arrow${a.text ? ' “' + a.text + '”' : ''} lies outside the marker range; its size is extrapolated (marked ≈)`));
    });
    return out;
  };

  /* Pre-flight before export: problems a reviewer or a journal check would catch.
   * level 'block' items are asked about before exporting; 'warn' items are listed. */
  App.preflight = function (existingFig) {
    const S = App.S, st = S.style, out = [];
    const add = (level, text, fix) => out.push({ level, text, fix });
    const eff = App.effectiveDpi();
    const safe = App.maxSafeWidthMm(st.dpi);
    if (eff < 300) add('block', L(`胶图有效分辨率 ${Math.round(eff)} dpi（< 300）。选的 ${st.dpi} dpi 只会放大像素。`, `The gel is ${Math.round(eff)} dpi at this size (< 300). Exporting at ${st.dpi} dpi only enlarges the pixels.`),
      { label: L(`把凝胶宽度改为 ${safe} mm`, `Set gel width to ${safe} mm`), run: () => { st.autoWidth = false; st.gelWidthMm = safe; } });
    if (eff >= 300 && eff < st.dpi) add('info', L(`文件将按 ${st.dpi} dpi 导出；胶图有效分辨率为 ${Math.round(eff)} dpi。`, `The file uses ${st.dpi} dpi; effective gel resolution is ${Math.round(eff)} dpi.`),
      {label:L(`胶图宽度改为 ${safe} mm 以达到 ${st.dpi} dpi`, `Use ${safe} mm gel width for ${st.dpi} dpi`),run:()=>{st.autoWidth=false;st.gelWidthMm=safe;}});
    const k = App.clipStats(), bc = App.bandClipFrac();
    const sp = (k.sensorFrac * 100).toFixed(2), bp = (bc * 100).toFixed(2);
    if (!App.isColour() && k.sensorFrac > 0.0005) add('warn', L(`相机过曝：裁切区 ${sp}% 像素饱和。建议换一张较短曝光。`, `Camera saturation: ${sp}% of the pixels in the crop are saturated. Consider a shorter exposure.`));
    if (App.isColour()) add('info', L('保留原色：以 8 位 RGB 显示和导出，未应用灰度的色阶、反色或 Gamma。灰度过曝指标不代表各 RGB 通道的饱和情况。', 'Original colour: displayed/exported as 8-bit RGB, without grayscale levels, inversion or gamma. Grayscale saturation does not assess the individual RGB channels.'));
    if (bc > 0.001) add('block', L(`色阶削顶：${bp}% 像素被对比度压平。`, `Contrast clipping: ${bp}% of the pixels are flattened by the contrast setting.`), { label: L('重置对比度', 'Reset contrast'), run: () => App.resetLevels() });
    const fig = existingFig || App.buildFigure(false), wmm = fig.w / G.Render.MM;
    // the smallest text actually printed: per-item sizes and shrunk group labels count, not just the base size
    const minPt = Math.round(fig.minPt * 10) / 10;
    if (minPt < 5) add('warn', L(`最小字号 ${minPt} pt 偏小（多数期刊要求 ≥ 5–6 pt）。`, `The smallest text is ${minPt} pt (most journals ask for ≥ 5–6 pt).`), { label: L('全部至少 6 pt', 'Make all text ≥ 6 pt'), run: () => {
      const up = v => (v && v < 6 ? 6 : v);
      st.fontPt = Math.max(st.fontPt, 6); st.lanePt = up(st.lanePt); st.markerPt = up(st.markerPt); st.minFontPt = Math.max(st.minFontPt || 5, 6);
      S.lanes.forEach(l=>{
        const needed=G.NameText.runs(l).some(r=>r.script)?8.5:6,own=G.NameText.style(l.nameStyle),size=own.pt||st.lanePt||st.fontPt;
        if(size<needed)l.nameStyle={...own,pt:needed};
      });
      [S.groups, S.conditions, S.arrows, S.labels, S.boxes, S.brackets].forEach(list => (list || []).forEach(o => { if (o.pt) o.pt = up(o.pt); }));
    } });
    if (st.lineWidthPt < 0.25) add('warn', L(`线宽 ${st.lineWidthPt} pt 太细。`, `Line width ${st.lineWidthPt} pt is too thin.`), { label: L('改为 0.5 pt', 'Use 0.5 pt'), run: () => { st.lineWidthPt = 0.5; } });
    if (wmm > 183) add('warn', L(`成图宽 ${wmm.toFixed(0)} mm，超过双栏宽度（约 180 mm）。`, `The figure is ${wmm.toFixed(0)} mm wide, wider than a double column (about 180 mm).`));
    (fig.overlaps || []).forEach(w => add('warn', w));
    if (!App.isOriginal() && S.levels.gamma !== 1) add('warn', L(`Gamma = ${S.levels.gamma}：非线性调整，图注中必须说明。`, `Gamma = ${S.levels.gamma}: a non-linear adjustment that must be stated in the legend.`));
    if (S.lanes.some(l => l.hidden)) add('info', L('有剪除的泳道：成图已加拼接间隙，图注中需说明（见"图注可参考"）。', 'Lanes were removed: splice gaps are added; state this in the legend (see "Legend notes").'));
    if (S.arrows.some(a => a.size && !a.sizeText && (App.estimateInfo(a.y) || {}).extrap)) add('info', L('有箭头大小为外推估算值（已标 ≈）。', 'Some arrow sizes are extrapolated (marked ≈).'));
    if (!S.markers.length) add('warn', L('成图中没有 Marker。', 'The figure has no marker lane.'));
    // prestained protein sizes are apparent molecular weights, not the true mass
    if (App.gelKind() === 'protein') add('info', L('蛋白胶：预染 Marker 标注的是表观分子量（Tris-glycine 体系），不同胶浓度/缓冲体系下会偏移；图注中建议写 "apparent molecular weight"。',
      'Protein gel: prestained marker sizes are apparent molecular weights (Tris-glycine system) that shift with gel percentage and buffer; state "apparent molecular weight" in the legend.'));
    return out;
  };

  App.saturationText = function () {
    const S = App.S, n = S.saturatedInCrop;
    const where = L(`裁切区内有 ${n} 个饱和像素（过曝），条带亮度失真，审稿时可能被质疑。`, `${n} saturated pixels in the crop: band intensities are distorted and reviewers may question them. `);
    return S.file.bits <= 8
      ? where + L('这是 8 位图像：建议从成像仪以 16 位原始 TIFF 导出（动态范围更大），或缩短曝光重拍', 'This is an 8-bit image: export the 16-bit raw TIFF from the imager (more dynamic range) or re-image with a shorter exposure')
      : where + L('建议缩短曝光重拍', 'Consider re-imaging with a shorter exposure');
  };

  // ---------- change notifications / undo ----------
  App.on = function (fn) { App.listeners.push(fn); };
  App.emit = function (what) { App.listeners.forEach(fn => fn(what)); };

  let raf = 0;
  App.refresh = function () {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; App.emit('refresh'); });
  };

  App.BUILD = 'v2.0.3';
  App.snapshot = function () { return JSON.stringify(App.S); };
  App.commit = function () {
    if (!App.S) return;
    const snap = App.snapshot();
    if (App.hist[App.hist.length - 1] !== snap) {
      App.hist.push(snap);
      if (App.hist.length > 100) App.hist.shift();
      App.future = [];
    }
    savePrefs();
    App.saveDraftSoon();
    App.emit('change');
  };
  // after undo / redo the state is a new object: selections and open editors would point at the old one
  function dropSelection() {
    App.selLane = -1; App.selArrow = -1; App.selAnno = null;
    if (G.FigEdit) G.FigEdit.reset();
  }
  App.undo = function () {
    if (App.hist.length < 2) return;
    dropSelection();
    restoreState(App.hist[App.hist.length - 2]);
    App.future.push(App.hist.pop());
    App.saveDraftSoon();
    App.emit('change');
  };
  App.redo = function () {
    if (!App.future.length) return;
    dropSelection();
    const s = App.future[App.future.length - 1];
    restoreState(s);
    App.future.pop(); App.hist.push(s);
    App.saveDraftSoon();
    App.emit('change');
  };

  // ---------- templates ----------
  // templates are relative to the first lane of the figure, so they fit the next gel wherever it was loaded
  App.styleTemplate = function (name) {
    const unit=(App.S.markers[0]||{}).unit||App.sizeUnit();
    const style={};Object.keys(defaultStyle()).filter(k=>k!=='panelLetter').forEach(k=>{style[k]=App.S.style[k];});
    return {gelfigStyle:1,name:String(name||'Lab style').slice(0,120),style,displayMode:App.S.displayMode,unitMode:unit==='none'?'none':unit.endsWith('-inline')?'inline':'heading'};
  };
  App.checkStyleTemplate = function (t) {
    if (!t || t.gelfigStyle!==1 || !t.style || typeof t.style!=='object' || Array.isArray(t.style) || !['none','inline','heading'].includes(t.unitMode) || !['gray','colour'].includes(t.displayMode))
      throw new Error(L('不是有效的版式模板','Invalid appearance template'));
    const defaults=defaultStyle();
    const validStyle = Object.entries(t.style).every(([key, value]) => {
      if (key === 'panelLetter' || !Object.hasOwn(defaults, key)) return false;
      if (key === 'labelAngle') {
        // The editor saves canonical angle strings; older templates can also use numbers.
        return G.Render.labelAngle(value) === value || (Number.isFinite(value) && value >= 0 && value <= 90);
      }
      const defaultValue = defaults[key];
      if (defaultValue === null) return value === null || (Number.isFinite(value) && value >= 4 && value <= 24);
      return typeof value === typeof defaultValue && (typeof value !== 'number' || Number.isFinite(value));
    });
    if (!validStyle)
      throw new Error(L('版式模板包含不支持的字段或数值','Appearance template contains unsupported fields or values'));
    const style=normalStyle(t.style);
    if (![300,600,1200].includes(style.dpi) || !Number.isFinite(style.fontPt) || style.fontPt<4 || style.fontPt>24 || !Number.isFinite(style.lineWidthPt) || style.lineWidthPt<=0 || !Number.isFinite(style.gelWidthMm) || style.gelWidthMm<=0 || style.gelWidthMm>180)
      throw new Error(L('版式模板的字号、宽度或分辨率无效','Invalid template font size, width or resolution'));
    return style;
  };
  App.applyStyleTemplate = function (t) {
    const style=App.checkStyleTemplate(t);style.panelLetter=App.S.style.panelLetter;App.S.style=style;
    App.setDisplayMode(t.displayMode==='colour'?'colour':'gray');
    App.S.markers.forEach(m=>{const base=App.gelKind()==='protein'?'kDa':/^kb/.test(m.unit)?'kb':'bp';m.unit=t.unitMode==='none'?'none':base+(t.unitMode==='inline'?'-inline':'');});
    App.commit();
  };
  App.template = function () {
    const S = App.S, r = App.laneRange() || [0, S.lanes.length - 1], rel = i => i - r[0];
    const lanes = [];
    for (let i = r[0]; i <= r[1]; i++) {
      const m = S.markers.find(x => x.lane === i);
      lanes.push({ name: S.lanes[i].name,nameRuns:S.lanes[i].nameRuns,nameStyle:S.lanes[i].nameStyle?G.NameText.style(S.lanes[i].nameStyle):undefined,weight:S.lanes[i].weight||undefined,hidden: !!S.lanes[i].hidden, marker: m ? { ladderId: m.ladderId, unit: m.unit, side: m.side, weight:m.weight||undefined, color:m.color==='red'?'red':undefined, redBands:m.bands.filter(b=>b.color==='red').map(b=>b.bp) } : null });
    }
    return { gelfigTemplate: 3, app: 'GelFigure ' + App.VERSION, gelType: App.gelKind(), lanes,
      // custom ladders travel with the template, so another computer gets the same Markers
      ladders: G.Ladders.defsFor(S.markers.map(m => m.ladderId)),
      groups: S.groups.map(g => ({ from: rel(g.from), to: rel(g.to), text: g.text, pt: g.pt || null, weight: g.weight || null, color:g.color })),
      conditions: S.conditions.map(c => ({ name: c.name, values: lanes.map((l, k) => c.values[r[0] + k] || ''), pt: c.pt || null, weight: c.weight || null, color:c.color })),
      arrows: S.arrows.map(a => ({ text: a.text, side: a.side, size: !!a.size, sizeText: a.sizeText || '', sym: a.sym || 'arrow', bp: App.estimateBp(a.y), pt: a.pt || null, color:a.color })),
      // side text travels as is; brackets by the sizes they span (positions differ between gels)
      labels: (S.labels || []).map(t => ({ text: t.text, pos: t.pos, at: atOf(t.at), angle: angleOf(t.angle), pt: t.pt || null, weight: t.weight || null, color:t.color })),
      // notes are positioned as fractions of the crop, so they land in the same place on another gel
      notes: (S.notes || []).map(n => ({ text: n.text || '', kind: n.kind === 'arrow' ? 'arrow' : 'text',
        fx: (n.x - S.crop.x) / Math.max(1, S.crop.w), fy: (n.y - S.crop.y) / Math.max(1, S.crop.h),
        angle: Number.isFinite(+n.angle) ? +n.angle : 0, len: n.kind === 'arrow' ? (+n.len || 0.12) : null,
        arrow: n.arrow === true, arrowAngle: Number.isFinite(+n.arrowAngle) ? +n.arrowAngle : -90,
        arrowLen: +n.arrowLen || 0.18, bg: n.bg === 'white' ? 'white' : 'none', border: n.border === true,
        align: n.align === 'left' || n.align === 'right' ? n.align : 'center',
        pt: n.pt || null, weight: n.weight || null, color: n.color })),
      brackets: (S.brackets || []).map(b => ({ text: b.text, side: b.side, bp1: App.estimateBp(b.y1), bp2: App.estimateBp(b.y2), pt: b.pt || null, weight: b.weight || null, color:b.color })).filter(b => b.bp1 && b.bp2),
      // recorded for reference only: each gel is straightened on its own
      rotation: S.rotation,
      style: S.style, displayMode: App.isOriginal() ? 'colour' : 'gray' };
  };
  // facts the UI needs before applying (lane-count mismatch, ladders that cannot be resolved)
  App.checkTemplate = function (t) {
    if (!t || !t.gelfigTemplate) throw new Error(L('不是 GelFigure 样式文件', 'Not a GelFigure style file'));
    const tl = t.lanes || t.laneNames || [];
    const fig = App.figureLanes().length + App.S.lanes.filter((l, i) => { const r = App.laneRange(); return r && i >= r[0] && i <= r[1] && l.hidden; }).length;
    const defs = new Map((t.ladders || []).map(d => [d.id, d]));
    const missing = (t.lanes || []).filter(l => l.marker && !G.Ladders.get(l.marker.ladderId) && !defs.has(l.marker.ladderId)).map(l => l.marker.ladderId);
    return { templateLanes: tl.length, figureLanes: fig, missingLadders: [...new Set(missing)] };
  };
  App.applyTemplate = function (t) {
    const S = App.S;
    if (!t || !t.gelfigTemplate) throw new Error(L('不是 GelFigure 样式文件', 'Not a GelFigure style file'));
    const imported = (t.ladders || []).filter(d => G.Ladders.importDef(d)).map(d => d.name);
    const chk = App.checkTemplate(t);
    if (chk.missingLadders.length) throw new Error(L(`样式里的 Ladder 在本机不存在，且文件中没有它的定义：${chk.missingLadders.join(', ')}。请先在"自定义 Ladder"里添加同名型号。`, `The style uses ladders that are not on this computer and carries no definition for them: ${chk.missingLadders.join(', ')}. Add them under "Custom ladder" first.`));
    // v1 files stored absolute lanes: treat them as starting at the figure's first lane
    const tl = t.lanes || (t.laneNames || []).map((name, i) => ({ name, hidden: !!(t.hidden || [])[i], marker: null }));
    // a style saved on a protein gel carries kDa markers: switch the gel type before the markers are built
    if (t.gelType === 'protein' || t.gelType === 'dna') {
      const want = t.gelType;
      // markers already on the gel switch library and unit too (a style without markers keeps them)
      if (want !== App.gelKind()) switchKind(want);
    }
    let r = App.laneRange() || [0, S.lanes.length - 1];
    if (tl.length && r[0] + tl.length - 1 !== r[1]) { App.setLaneRange(r[0], Math.min(S.lanes.length - 1, r[0] + tl.length - 1)); r = App.laneRange(); }
    const abs = k => Math.min(S.lanes.length - 1, r[0] + k);
    tl.forEach((l,k)=>{const i=abs(k),lane=S.lanes[i];lane.name=l.name||'';lane.hidden=!!l.hidden;
      delete lane.nameRuns;delete lane.nameStyle;delete lane.weight;
      if(WEIGHTS.includes(+l.weight))lane.weight=+l.weight;
      if(Array.isArray(l.nameRuns)&&G.NameText.plain(G.NameText.normalize(l.nameRuns))===lane.name)lane.nameRuns=G.NameText.normalize(l.nameRuns);
      if(l.nameStyle&&Object.keys(G.NameText.style(l.nameStyle)).length)lane.nameStyle=G.NameText.style(l.nameStyle);
    });
    const mk = tl.map((l, k) => (l.marker ? Object.assign(App.newMarker(abs(k), l.marker.ladderId), { unit: l.marker.unit || App.sizeUnit(), side: l.marker.side || 'auto', ...(WEIGHTS.includes(+l.marker.weight)?{weight:+l.marker.weight}:{}), userAssigned: true, ladderLocked: true, ...(l.marker.color==='red'?{color:'red'}:{}) }) : null)).filter(Boolean);
    // Applying a saved marker choice is explicit, just like choosing its lane/model in the UI.
    mk.forEach(m => { delete S.lanes[m.lane].markerExcluded; });
    if (mk.length) S.markers = mk;
    const ptOf = o => ({...(o && +o.pt > 0 ? { pt: +o.pt } : {}), ...(o && WEIGHTS.includes(+o.weight) ? { weight: +o.weight } : {}),...(o?.color==='red'?{color:'red'}:{})});
    S.groups = (t.groups || []).map(g => Object.assign({ from: abs(g.from), to: abs(g.to), text: g.text || '' }, ptOf(g)));
    S.conditions = (t.conditions || []).map(c => Object.assign({ name: c.name, values: S.lanes.map((l, i) => (i >= r[0] && i - r[0] < (c.values || []).length ? c.values[i - r[0]] : '')) }, ptOf(c)));
    S.style = normalStyle(t.style);
    if (t.displayMode === 'colour' || t.displayMode === 'gray') App.setDisplayMode(t.displayMode === 'colour' ? 'colour' : 'gray');
    App.fixIndices();
    App.matchMarkers(true);
    if(mk.length)tl.forEach((l,k)=>{
      const m=S.markers.find(m=>m.lane===abs(k));if(!m||!Array.isArray(l.marker?.redBands))return;
      m.bands.forEach(b=>{if(l.marker.redBands.includes(b.bp))b.color='red';});
    });
    S.arrows = (t.arrows || []).map(a => {
      let y = S.crop.y + S.crop.h / 2;
      const b = (S.markers[0] || { bands: [] }).bands.filter(k => k.matched);
      if (a.bp && b.length >= 2) { const pred = predictY(a.bp, b); if (pred != null) y = pred; }
      return Object.assign({ text: a.text, side: a.side, size: a.size !== false, sizeText: a.sizeText || '', sym: a.sym || 'arrow', y }, ptOf(a));
    });
    S.labels = (t.labels || []).map(x => Object.assign(
      { text: x.text || '', pos: x.pos || 'left', at: atOf(x.at), angle: angleOf(x.angle) }, ptOf(x)));
    // notes arrive as crop fractions; a style applied to a differently cropped gel still lands sensibly
    S.notes = (t.notes || []).map(x => Object.assign({
      text: x.text || '', kind: x.kind === 'arrow' ? 'arrow' : 'text',
      x: S.crop.x + Math.min(1, Math.max(0, +x.fx || 0)) * S.crop.w,
      y: S.crop.y + Math.min(1, Math.max(0, +x.fy || 0)) * S.crop.h,
      angle: Number.isFinite(+x.angle) ? +x.angle : 0, len: +x.len || 0.12,
      arrow: x.arrow === true, arrowAngle: Number.isFinite(+x.arrowAngle) ? +x.arrowAngle : -90,
      arrowLen: +x.arrowLen || 0.18, bg: x.bg === 'white' ? 'white' : 'none', border: x.border === true,
      align: x.align === 'left' || x.align === 'right' ? x.align : 'center'
    }, ptOf(x)));
    const mb = (S.markers[0] || { bands: [] }).bands.filter(k => k.matched);
    S.brackets = (t.brackets || []).map(b => {
      const y1 = mb.length >= 2 ? predictY(b.bp1, mb) : null, y2 = mb.length >= 2 ? predictY(b.bp2, mb) : null;
      return y1 != null && y2 != null ? Object.assign({ y1, y2, text: b.text || '', side: b.side || '' }, ptOf(b)) : null;
    }).filter(Boolean);
    App.commit();
    return { importedLadders: imported };
  };

  // ---------- project files (.gelfig: gzip JSON with the source bytes inside) ----------
  function b64(buf) {
    const u = new Uint8Array(buf); let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function unb64(s) { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
  async function gz(text, inflate) {
    const Ctor = inflate ? G.DecompressionStream : G.CompressionStream;
    if (typeof Ctor === 'undefined') {
      // Saving falls back to plain JSON; opening a gzip project has no fallback, so say why.
      if (!inflate) return null;
      throw new Error(L('这个浏览器版本解不开压缩的项目文件，请升级 Safari，或改用未压缩的 .json 项目文件',
        'This browser cannot decompress project files. Update Safari, or open an uncompressed .json project.'));
    }
    try {
      return await new Response(new Blob([text]).stream().pipeThrough(new Ctor('gzip')))[inflate ? 'text' : 'blob']();
    } catch (err) {
      if (!inflate) return null;
      throw new Error(L('项目文件解压失败，文件可能已损坏', 'The project file could not be decompressed; it may be damaged'));
    }
  }
  // A saved project contains one source. Bind reset to a state with those exact bytes.
  App.projectInitial = function () {
    const initial = App.S.resetBaseline || App.initial;
    return initial && JSON.parse(initial).file.sha256 === App.S.file.sha256 ? initial : App.snapshot();
  };
  App.setResetBaseline = function () {
    const state = Object.assign({}, App.S); delete state.resetBaseline;
    App.S.resetBaseline = JSON.stringify(state);
  };
  App.projectData = function () {
    const S = App.S;
    return {
      gelfigProject: 1, app: 'GelFigure ' + App.VERSION, build: App.BUILD, savedAt: new Date().toISOString(),
      source: { name: S.file.name, sha256: S.file.sha256, bytes: b64(App.srcBuffer) },
      ladders: G.Ladders.defsFor(S.markers.map(m => m.ladderId)),
      // A comparison-enabled project persists only the adopted recognition, including an empty result.
      initial: App.projectInitial(), autoRotation: App.autoRotation,
      state: S
    };
  };
  App.projectBlob = async function () {
    const json = JSON.stringify(App.projectData());
    return (await gz(json)) || new Blob([json], { type: 'application/json' });
  };
  App.openProject = async function (buffer) {
    const generation=++App.sourceGeneration;
    busy(true,L('正在打开项目…','Opening project…'));
    try {
    if(buffer instanceof Blob)buffer=await buffer.arrayBuffer();
    await G.Ladders.ready;
    if(generation!==App.sourceGeneration)return false;
    const u = new Uint8Array(buffer, 0, 2);
    const text = u[0] === 0x1f && u[1] === 0x8b ? await gz(new Blob([buffer]), true) : new TextDecoder().decode(buffer);
    if(generation!==App.sourceGeneration)return false;
    const P = JSON.parse(text);
    if (!P.gelfigProject) throw new Error(L('不是 GelFigure 项目文件', 'Not a GelFigure project file'));
    const raw = unb64(P.source.bytes);
    const input = { name: P.source.name, buffer: raw, img: await G.TIFF.decodeBuffer(raw, P.source.name), sha256: await App.sha256(raw) };
    if(generation!==App.sourceGeneration)return false;
    if (P.source.sha256 && input.sha256 !== P.source.sha256) throw new Error(L('项目里的原始图像校验失败（SHA-256 不一致），文件可能已损坏', 'The original image inside the project fails its SHA-256 check; the file may be damaged'));
    await App.saveDraft();
    if(generation!==App.sourceGeneration)return false;
    (P.ladders || []).forEach(d => G.Ladders.importDef(d));
    App.newCachedProject();
    restore(input, P.state, P.initial, P.autoRotation,null,null,generation);return true;
    }catch(error){if(generation!==App.sourceGeneration)return false;throw error;}
    finally{if(generation===App.sourceGeneration)busy(false);}
  };
  function restore(input, state, initial, autoRotation, exposures = null, expIdx = null, generation, undoSnapshot) {
    if(generation===undefined)generation=++App.sourceGeneration;
    if(generation!==App.sourceGeneration)return false;
    App.isDemo = false;
    // the saved orientation belongs to the stored coordinates: apply it before the state is installed.
    // Projects written before orientation existed carry no field and mean "as decoded".
    sourceInputs = new Map();
    installSource(input, state && state.orient);
    App.rot = null; App.satCanvas = null; App._display = null; App._clipKey = null; App._emptyKey = null;
    App.exposures = exposures; App.expIdx = expIdx;
    // notices and detection inputs of the previous image do not belong to this project
    App.laneNotice = null; App.ladderNotice = null; App._gelVoteInput = null; App.cropMeta = null;
    App.S = state;
    App.S.style = normalStyle(App.S.style);
    // Old projects were displayed in grayscale; reopening must not silently change their appearance.
    App.S.displayMode = App.S.displayMode === 'colour' ? 'colour' : 'gray';
    ['boxes', 'brackets', 'labels', 'notes'].forEach(k => { if (!Array.isArray(App.S[k])) App.S[k] = []; });   // older projects
    // projects made before protein mode existed carry no gelType: take it from the marker ladder
    if (App.S.gelType !== 'dna' && App.S.gelType !== 'protein') {
      const l = (App.S.markers[0] || {}).ladderId && G.Ladders.get(App.S.markers[0].ladderId);
      App.S.gelType = l && G.Ladders.kindOf(l) === 'protein' ? 'protein' : 'dna';
    }
    App.gelDetection = { kind: App.S.gelType, confidence: 1, reasons: [], manual: true };
    App._colorStats = input.img.colorStats || null;
    if (App.S.markers.some(m => /^(bp|kb|auto|bp-inline|kb-inline)$/.test(m.unit)) && G.Ladders.kindOf(G.Ladders.get(App.S.markers[0].ladderId)) === 'protein')
      App.S.markers.forEach(m => { m.unit = 'kDa'; });
    // a unit the current gel type cannot show (older files, hand-edited projects) falls back to the bare base unit
    const units = App.gelKind() === 'protein' ? ['kDa', 'kDa-inline', 'none'] : ['bp', 'kb', 'auto', 'bp-inline', 'kb-inline', 'none'];
    App.S.markers.forEach(m => { if (!units.includes(m.unit)) m.unit = App.sizeUnit(); });
    App.loadWarnings = input.img.warnings || [];
    App.initial = initial || App.snapshot();
    App.autoRotation = autoRotation != null ? autoRotation : state.autoRotation ?? state.rotation;
    App.hist = undoSnapshot ? [undoSnapshot, App.snapshot()] : [App.snapshot()]; App.future = [];
    App.ensureRot();
    App.emit('loaded');
    App.emit('change');
    if(generation===App.sourceGeneration)busy(false);
    return true;
  }

  // Install a completed, validated run as a new project. The input bytes are also
  // the undo source; neither an API request nor its draft ever touches the active project.
  App.adoptAutomatic = function (input, layout, corrected, markers, kind) {
    const img = input.img, p = prefs();
    const raw = {w:img.width, h:img.height, data:img.data};
    const state = newImageState(input, raw, '', p);
    state.gelType = kind;
    state.autoRotation = 0;
    state.saturatedInCrop = E.saturation(raw, SAT);
    const original = JSON.stringify(state);

    state.perspective = layout.spec;
    state.crop = {x:0, y:0, w:corrected.w, h:corrected.h};
    G.Perspective.setLayout(state, layout);
    state.gelAIBeta.workflow = 'automatic';
    state.gelAIBeta.reviewedLanes = 0;
    state.markers = markers;
    markers.forEach(m => {
      state.lanes[m.lane].name = 'M';
      if (p.stylePreset?.unitMode === 'inline') m.unit += '-inline';
      if (p.stylePreset?.unitMode === 'none') m.unit = 'none';
    });
    const levels = E.autoLevels(corrected);
    state.levels.black = levels.black; state.levels.white = levels.white;
    state.saturatedInCrop = E.saturation(corrected, SAT);
    state.currentSources = {lanes:'ai-automatic', markers: markers.length ? 'ai-automatic' : 'none'};
    if (markers.length) state.markerRecognition = {method:'ai', workflow:'automatic', protocol:1, at:new Date().toISOString()};
    state.resetBaseline = JSON.stringify(state);

    App.prefLadder = markers[0]?.ladderId || '';
    App.prefUnit = G.Ladders.unitOfKind(kind);
    App.invertInherited = p.invert != null;
    dropSelection();
    App.newCachedProject();
    restore(input, state, state.resetBaseline, 0, null, null, ++App.sourceGeneration, original);
  };

  // History and project files share the same restoration path.
  App.restoreSnapshot = restore;
  function predictY(bp, bands) {
    const B = bands.slice().sort((a, b) => b.bp - a.bp);
    for (let i = 0; i < B.length - 1; i++) if (bp <= B[i].bp && bp >= B[i + 1].bp) {
      const t = (Math.log(bp) - Math.log(B[i].bp)) / (Math.log(B[i + 1].bp) - Math.log(B[i].bp));
      return B[i].y + t * (B[i + 1].y - B[i].y);
    }
    return null;
  }

  G.App = App;
})(window);


})(window_);
Object.assign(window_.App, { saveDraft: async () => {}, saveDraftSoon() {}, newCachedProject() {} });
return window_;
})();
// true sizes of the computed bands, lane by lane, in base pairs
window.gelTruth = [[10000, 8000, 6000, 5000, 4000, 3500, 3000, 2500, 2000, 1500, 1000, 750, 500, 250], [1500], [800], [1500, 800], [], [1500], [800], [1500, 800]];
