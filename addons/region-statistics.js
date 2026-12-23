/* ZN-ADDON
{
  "id": "region-statistics",
  "name": "Region statistics",
  "version": "1.0.0",
  "api": 1,
  "purpose": "A table for the image shown, one row per region and channel: area, mean, median, SD, minimum, maximum and background-subtracted total. Works on single still images.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["still image", "single image", "measure", "mean", "median", "standard deviation", "integrated density", "CTCF", "area", "staining", "immunofluorescence", "intensity", "table"],
  "references": ["NumPy definitions: mean, median (average of the two middle values) and sample SD (n-1). https://numpy.org/doc/stable/reference/routines.statistics.html"],
  "tested": "Every column against NumPy on computed images",
  "needs": { "pixels": "frame", "channels": 1, "regions": 1 },
  "inputs": []
}
*/
function stats(P, idx) {
  const v = Float64Array.from(idx, i => P[i]).sort(), n = v.length;
  let s = 0;
  for (const x of v) s += x;
  const mean = s / n;
  let q = 0;
  for (const x of v) q += (x - mean) ** 2;
  return { n, mean, median: (v[(n - 1) >> 1] + v[n >> 1]) / 2, sd: n > 1 ? Math.sqrt(q / (n - 1)) : NaN, min: v[0], max: v[n - 1], total: s };
}
function run(input) {
  const um = input.image.pixelSizeUm, area = um ? um[0] * um[1] : NaN, rows = [];
  const cells = input.regions.filter(r => !r.background && r.pixels.length), bkg = input.regions.filter(r => r.background && r.pixels.length);
  if (!cells.length) throw Error('Draw at least one region that is not background.');
  input.image.channels.forEach((c, w) => {
    const P = input.pixels[w], b = bkg.length ? bkg.reduce((s, r) => s + stats(P, r.pixels).mean, 0) / bkg.length : NaN;
    for (const r of cells) { const s = stats(P, r.pixels); rows.push([r.name, c.name, s.n, s.n * area, s.mean, s.median, s.sd, s.min, s.max, s.total, b, s.mean - b, s.total - b * s.n]); }
  });
  return {
    notes: [bkg.length ? 'Background: mean of the regions ticked bkg, per channel. total_minus_background = total - background x pixels (also called corrected total fluorescence).' : 'No region is ticked bkg, so the background columns are empty.', 'Pixels whose centers lie inside the region are counted. Values are the raw numbers in the file.'],
    tables: [{ name: 'Region statistics', columns: ['region', 'channel', 'pixels', 'area_um2', 'mean', 'median', 'sd', 'min', 'max', 'total', 'background', 'mean_minus_background', 'total_minus_background'], rows }]
  };
}
