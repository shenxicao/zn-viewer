// Puts the compiled decoder and its license into src/jxr_wasm.js (called by build.sh).
const fs = require('fs'), [wasm, lic, out] = process.argv.slice(2), b64 = fs.readFileSync(wasm).toString('base64');
fs.writeFileSync(out, `/* JPEG XR decoder: jxrlib (https://github.com/4creators/jxrlib, commit 1ef17dd) compiled to WebAssembly by dev/jxr/build.sh. */
/**
${fs.readFileSync(lic, 'utf8').trim().split('\n').map(l => ('* ' + l.trim()).trim()).join('\n')}
*/
const jxr = (() => {
  let mod = null;
  const read = u8 => { // -> { W, H, samples, bits, bgr, data }
    if (!mod) mod = new WebAssembly.Module(Uint8Array.from(atob(WASM), c => c.charCodeAt(0)));
    let x = jxr.x; if (!x || x.memory.buffer.byteLength > 256e6) x = jxr.x = new WebAssembly.Instance(mod).exports; // memory never shrinks, so a very large one is let go
    let r; try { const p = x.input(u8.length); if (!p) throw 0; new Uint8Array(x.memory.buffer, p, u8.length).set(u8); r = x.decode(); } catch (e) { jxr.x = null; r = 'stopped'; }
    if (r === 2) throw new Error('This CZI file uses a JPEG XR pixel format that ZN Viewer cannot read.');
    if (r) throw new Error('A JPEG XR picture in this CZI file is damaged and cannot be read (step ' + r + ').');
    const W = x.width(), H = x.height(), samples = x.samples(), bits = x.bits(), at = x.result();
    return { W, H, samples, bits, bgr: !!x.bgr(), data: new Uint8Array(x.memory.buffer, at, W * H * samples * bits / 8).slice() };
  };
  return Object.assign((u8, bps, samples, W, H) => { // the bytes of a CZI sub-block as an uncompressed one holds them: colors in the order blue, green, red
    const r = read(u8), d = r.data; if (r.W !== W || r.H !== H || r.samples !== samples || r.bits !== bps * 8) throw new Error('A JPEG XR picture in this CZI file does not have the size or type the file gives for it.');
    if (samples === 3 && !r.bgr) { const a = bps === 2 ? new Uint16Array(d.buffer) : d; for (let i = 0; i < a.length; i += 3) { const v = a[i]; a[i] = a[i + 2]; a[i + 2] = v; } }
    return d;
  }, { read, x: null });
  // eslint-disable-next-line no-unreachable
  var WASM;
})();
`.replace("  // eslint-disable-next-line no-unreachable\n  var WASM;\n", '').replace('let mod = null;', () => `let mod = null; const WASM = '${b64}';`));
