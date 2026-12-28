// Add-ons "somebody" wrote and never put online. One for each way of getting data, written for API 1. Never change these: they stand for
// the files on other people's computers. New kinds are added below the old ones.
const head = (id, name, needs, inputs = []) => '/* ZN-ADDON\n' + JSON.stringify({ id, name, version: '1.0.0', api: 1, purpose: 'Test of inheritance: ' + name, author: 'A lab', license: 'MIT', keywords: ['own'], references: [], needs, inputs }, null, 2) + '\n*/\n';
module.exports = {
  // pasted or read from a file: kept in the settings
  'own-frame': head('own-frame', 'Own frame ä 测试', { pixels: 'frame', traces: false, channels: 1, regions: 1 }, [{ key: 'ch', label: 'Channel', type: 'channel', default: 0 }, { key: 'limit', label: 'Limit', type: 'number', default: 5, min: 0, step: 1 }, { key: 'how', label: 'How', type: 'choice', options: ['mean', 'sum'], default: 'mean' }, { key: 'all', label: 'All', type: 'check', default: true }]) +
`// a comment with "quotes", \\ backslash, \${x} and ü 细胞 must survive
function run(input) {
  const P = input.pixels[input.params.ch], rows = input.regions.map(r => { let s = 0, n = 0; for (const i of r.pixels) if (P[i] >= input.params.limit) { s += P[i]; n++; } return [r.name, n, input.params.how === 'mean' ? s / n : s]; });
  return { notes: ['ä 测试'], tables: [{ name: 'Means', columns: ['region', 'pixels', 'value'], rows }] };
}\n`,
  // the add-on folder: plain files
  'own-curves': head('own-curves', 'Own curves', { pixels: 'none', traces: true, channels: 1, regions: 1 }) +
`function run(input) {
  const rows = input.traces.curves.map(c => { let k = 0; c.raw.forEach((v, i) => { if (v > c.raw[k]) k = i; }); return [c.region, input.traces.time[k], c.raw[k]]; });
  return { tables: [{ name: 'Peaks', columns: ['region', 'time', 'largest'], rows }] };
}\n`,
  'own-stack': head('own-stack', 'Own stack', { pixels: 'stack', traces: false, channels: 1, regions: 0 }) +
`function run(input) {
  const { width: w, height: h } = input.image, P = input.pixels[0]; let s = 0; for (const z of P) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) s += z[y * w + x] * (x + 2 * y + 1);
  return { tables: [{ name: 'Weighted sum', columns: ['sections', 'sum'], rows: [[P.length, s]] }], points: [{ x: 3, y: 4, label: 'here' }] };
}\n`,
};
