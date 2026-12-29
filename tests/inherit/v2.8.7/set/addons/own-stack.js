/* ZN-ADDON
{
  "id": "own-stack",
  "name": "Own stack",
  "version": "1.0.0",
  "api": 1,
  "purpose": "Test of inheritance: Own stack",
  "author": "A lab",
  "license": "MIT",
  "keywords": [
    "own"
  ],
  "references": [],
  "needs": {
    "pixels": "stack",
    "traces": false,
    "channels": 1,
    "regions": 0
  },
  "inputs": []
}
*/
function run(input) {
  const { width: w, height: h } = input.image, P = input.pixels[0]; let s = 0; for (const z of P) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) s += z[y * w + x] * (x + 2 * y + 1);
  return { tables: [{ name: 'Weighted sum', columns: ['sections', 'sum'], rows: [[P.length, s]] }], points: [{ x: 3, y: 4, label: 'here' }] };
}
