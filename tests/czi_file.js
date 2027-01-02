// Writes small Zeiss CZI files for the tests.
const fs = require('fs');
/* a CZI: blocks = [{ d: { C, Z, T, S, M, X, Y }, w, h, type, comp, data }] */
function czi(file, blocks, xml) {
  const parts = []; let pos = 0; const add = b => { const p = pos; parts.push(b); pos += b.length; return p; };
  const seg = (id, body) => { const used = body.length, all = Math.ceil(used / 32) * 32, b = Buffer.alloc(32 + all); b.write(id); b.writeBigInt64LE(BigInt(all), 16); b.writeBigInt64LE(BigInt(used), 24); body.copy(b, 32); return b; };
  const dv = (b, at) => { const dims = [['X', b.d.X || 0, b.w], ['Y', b.d.Y || 0, b.h], ...Object.entries(b.d).filter(([k]) => !'XY'.includes(k)).map(([k, v]) => [k, v, 1])], e = Buffer.alloc(32 + 20 * dims.length); e.write('DV'); e.writeInt32LE(b.type, 2); e.writeBigInt64LE(BigInt(at), 6); e.writeInt32LE(b.comp, 18); e.writeInt32LE(dims.length, 28); dims.forEach(([k, s, n], i) => { const o = 32 + 20 * i; e.write(k, o); e.writeInt32LE(s, o + 4); e.writeInt32LE(n, o + 8); e.writeInt32LE(n, o + 16); }); return e; };
  add(Buffer.alloc(32 + 512)); const dirs = [];
  for (const b of blocks) { const e = dv(b, pos), head = Buffer.alloc(Math.max(256, 16 + e.length)); head.writeInt32LE(0, 0); head.writeBigInt64LE(BigInt(b.data.length), 8); e.copy(head, 16); dirs.push(e); add(seg('ZISRAWSUBBLOCK', Buffer.concat([head, b.data]))); }
  const x = Buffer.from(xml), mh = Buffer.alloc(256); mh.writeInt32LE(x.length, 0); const metaPos = add(seg('ZISRAWMETADATA', Buffer.concat([mh, x]))), dh = Buffer.alloc(128); dh.writeInt32LE(blocks.length, 0); const dirPos = add(seg('ZISRAWDIRECTORY', Buffer.concat([dh, ...dirs])));
  const h = parts[0]; h.write('ZISRAWFILE'); h.writeBigInt64LE(512n, 16); h.writeBigInt64LE(512n, 24); h.writeInt32LE(1, 32); h.writeBigInt64LE(BigInt(dirPos), 32 + 52); h.writeBigInt64LE(BigInt(metaPos), 32 + 60); fs.writeFileSync(file, Buffer.concat(parts));
}
const meta = (chans, show) => `<ImageDocument><Metadata><Information><Image><Dimensions><Channels>${chans.map((c, i) => `<Channel Id="Channel:${i}" Name="${c}"/>`).join('')}</Channels></Dimensions></Image></Information><DisplaySetting><Channels>${show.map(s => `<Channel>${s}</Channel>`).join('')}</Channels></DisplaySetting><Scaling><Items><Distance Id="X"><Value>1e-7</Value></Distance><Distance Id="Y"><Value>1e-7</Value></Distance></Items></Scaling></Metadata></ImageDocument>`;
module.exports = { czi, meta };
