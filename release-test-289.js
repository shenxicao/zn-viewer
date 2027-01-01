/* ZN-ADDON
{
  "id": "release-test-289",
  "name": "Release test, please ignore",
  "version": "1.0.0",
  "api": 1,
  "purpose": "A test by the maintainers, it will be removed soon. Lists area, mean, median, SD, minimum, maximum and background-subtracted total of each region and channel.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["still image", "single image", "measure", "mean", "median", "standard deviation", "integrated density", "CTCF", "area", "staining", "immunofluorescence", "intensity", "table"],
  "references": ["NumPy definitions: mean, median (average of the two middle values) and sample SD (n-1). https://numpy.org/doc/stable/reference/routines.statistics.html"],
  "method": [
    "Mean, median, sample SD (n - 1), minimum, maximum and sum of the raw pixel values in each region.",
    "Corrected total = sum - background mean x number of pixels."
  ],
  "tested": "Every column against NumPy on computed images",
  "checked": "independent",
  "needs": { "pixels": "frame", "channels": 1, "regions": 1 },
  "inputs": []
}
*/
function stats(P, idx) {
  const v = Float64Array.from(idx, i => P[i]).sort(), n = v.length;
  let s = 0;
  for (const x of v) s += x;
  // mean = sum / n; SD = sqrt(sum((x - mean)^2) / (n - 1))
  const mean = s / n;
  let q = 0;
  for (const x of v) q += (x - mean) ** 2;
  return {
    n,
    mean,
    median: (v[n - 1 >> 1] + v[n >> 1]) / 2,
    sd: n > 1 ? Math.sqrt(q / (n - 1)) : NaN,
    min: v[0],
    max: v[n - 1],
    total: s
  };
}
function run(input) {
  const um = input.image.pixelSizeUm, area = um ? um[0] * um[1] : NaN, rows = [];
  const cells = input.regions.filter(r => !r.background && r.pixels.length),
    bkg = input.regions.filter(r => r.background && r.pixels.length);
  if (!cells.length) throw Error('Draw at least one region that is not background.');
  input.image.channels.forEach((c, w) => {
    const P = input.pixels[w],
      b = bkg.length ? bkg.reduce((s, r) => s + stats(P, r.pixels).mean, 0) / bkg.length : NaN;
    for (const r of cells) {
      const s = stats(P, r.pixels);
      // corrected total fluorescence = total - background x number of pixels
      rows.push([r.name, c.name, s.n, s.n * area, s.mean, s.median, s.sd, s.min, s.max, s.total, b, s.mean - b, s.total - b * s.n]);
    }
  });
  return {
    notes: [bkg.length ? 'Background: mean of the regions ticked bkg, per channel. total_minus_background = total - background x pixels (also called corrected total fluorescence).' : 'No region is ticked bkg, so the background columns are empty.', 'Pixels whose centers lie inside the region are counted. Values are the raw numbers in the file.'],
    tables: [{
      name: 'Region statistics',
      columns: ['region', 'channel', 'pixels', 'area_um2', 'mean', 'median', 'sd', 'min', 'max', 'total', 'background', 'mean_minus_background', 'total_minus_background'],
      rows
    }]
  };
}
function check() {
  const P = Uint16Array.from([1, 2, 3, 4, 10, 10]),
    region = (name, pixels, background) => ({ name, pixels: Int32Array.from(pixels), background });
  const r = run({
    params: {},
    image: { width: 6, height: 1, pixelSizeUm: [0.5, 0.5], channels: [{ name: 'c' }] },
    pixels: [P],
    regions: [region('a', [0, 1, 2, 3], false), region('b', [4, 5], true)]
  }).tables[0].rows[0];
  return [['area of 4 pixels of 0.25 um2', 3, 1], ['mean of 1, 2, 3, 4', 4, 2.5], ['median', 5, 2.5], ['sample SD', 6, Math.sqrt(5 / 3)], ['total', 9, 10], ['total minus background of 10', 12, -30]].map(([name, i, expected]) => ({
    name,
    got: r[i],
    expected,
    tolerance: 1e-12
  }));
}
