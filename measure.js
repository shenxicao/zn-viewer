// Measures an oval region in the sample movie, with the same rules as ZN Viewer (riPixels, riF0 and znEventStats in its source):
// a pixel belongs to the region when its center lies inside, the frame mean minus the background is F, dF/F0 = 100 (F - F0) / F0.
{
const SIZE = 192, FRAMES = 120, TILE = 48, STIMULI = [40, 90];
// a square of the movie: 2 bytes for the median of each pixel, then the difference of every frame from it (low bytes, high bytes)
function unpack(buffer) {
  const n = TILE * TILE, median = new Uint16Array(buffer, 0, n), low = new Uint8Array(buffer, 2 * n, n * FRAMES), high = new Uint8Array(buffer, 2 * n + n * FRAMES, n * FRAMES), out = new Uint16Array(n * FRAMES);
  for (let p = 0; p < n; p++) for (let t = 0, k = p * FRAMES; t < FRAMES; t++, k++) { const z = low[k] + 256 * high[k]; out[k] = median[p] + (z & 1 ? -(z + 1) / 2 : z / 2); }
  return out;
}
function pixels(r) {
  const out = [];
  for (let y = Math.max(0, Math.floor(r.y - r.ry - 1)); y <= Math.min(SIZE - 1, Math.ceil(r.y + r.ry + 1)); y++)
    for (let x = Math.max(0, Math.floor(r.x - r.rx - 1)); x <= Math.min(SIZE - 1, Math.ceil(r.x + r.rx + 1)); x++) {
      const u = x + .5 - r.x, v = y + .5 - r.y;
      if (u * u / (r.rx * r.rx) + v * v / (r.ry * r.ry) <= 1) out.push([x, y]);
    }
  return out;
}
const tileOf = (x, y) => Math.floor(y / TILE) * 4 + Math.floor(x / TILE);
const tilesOf = r => [...new Set(pixels(r).map(([x, y]) => tileOf(x, y)))];
function measure(r, tiles, background) {
  const px = pixels(r), F = new Float64Array(FRAMES);
  for (const [x, y] of px) { const d = tiles[tileOf(x, y)], k = ((y % TILE) * TILE + x % TILE) * FRAMES; for (let t = 0; t < FRAMES; t++) F[t] += d[k + t]; }
  for (let t = 0; t < FRAMES; t++) F[t] = F[t] / px.length - background[t];
  const mean = (a, b) => { let s = 0; for (let t = a; t < b; t++) s += F[t]; return s / (b - a); };
  // the curve uses the 5 s before the first stimulus as F0; each peak uses the 5 s before its own stimulus
  const f0 = mean(30, 40), curve = Array.from(F, v => f0 > 0 ? 100 * (v - f0) / f0 : NaN);
  const peaks = STIMULI.map(s => { const b = mean(s - 10, s); return b > 0 ? 100 * (Math.max(...F.subarray(s, s + 16)) - b) / b : NaN; });
  return { n: px.length, f0, curve, peaks };
}
const api = { unpack, tilesOf, measure };
if (typeof module !== 'undefined') module.exports = api; else window.znMeasure = api;
}
