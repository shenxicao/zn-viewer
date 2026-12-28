/* ZN-ADDON
{
  "id": "own-curves",
  "name": "Own curves",
  "version": "1.0.0",
  "api": 1,
  "purpose": "Test of inheritance: Own curves",
  "author": "A lab",
  "license": "MIT",
  "keywords": [
    "own"
  ],
  "references": [],
  "needs": {
    "pixels": "none",
    "traces": true,
    "channels": 1,
    "regions": 1
  },
  "inputs": []
}
*/
function run(input) {
  const rows = input.traces.curves.map(c => { let k = 0; c.raw.forEach((v, i) => { if (v > c.raw[k]) k = i; }); return [c.region, input.traces.time[k], c.raw[k]]; });
  return { tables: [{ name: 'Peaks', columns: ['region', 'time', 'largest'], rows }] };
}
