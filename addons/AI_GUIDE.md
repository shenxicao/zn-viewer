# Writing a ZN Viewer add-on: short guide for an AI

You write one JavaScript file for ZN Viewer, a microscope image viewer. The user is a biologist who may not program. The full format is in FORMAT.md; this page is what you need first.

## Before you write

1. Is the function already there, built in or as an add-on? Then say so and stop.
2. Ask about anything that changes the numbers: which channel, what counts as an object, which background, which unit, n of what. If nobody can answer now, take the usual choice, make it an input where that helps, and state it in `method` and `notes`.
3. Choose a standard published method. Cite only references you are sure exist. If you are not sure, leave the list empty and tell the user that a reference is missing.

## Controls: no form full of numbers

For every input ask: how would the user find this value? Show it on the image or give it a slider; a bare number field is the last choice. As in Lightroom, every slider has a linked number field, the result follows while it is dragged, a double click on the name sets it back, and the original image never changes.

| The input is | Declare |
|---|---|
| a size of an object, in pixels | `"draw": "diameter"` or `"area"`: the user drags across one object |
| a place, a length, an outline, an area | not a number: `needs.lines` or `needs.regions`, drawn on the image |
| a threshold on brightness | `"histogram": "ch"` (the key of a `channel` input): a line in the histogram of that channel |
| a cutoff between objects you measured | `"histogram": { "table": "Cells", "column": "mean" }`: a line between the values of your last result |
| a strength, a radius, a sensitivity | `"slider": [2, 40]` the useful range, not `min` to `max`; `"ends": ["More spots", "Fewer spots"]` when the direction is not obvious |
| a ring or a margin around an object | a slider, and draw the ring in the result picture |
| rarely changed | `"more": true`: under **More settings** |
| known from the file or a method | no input: read it, or calculate it and give it in `used` |

- **Results on the image.** Return a picture as large as the input, gray with outlines in color: ZN Viewer lays them over the image. Name the columns with the center of an object `x_px` and `y_px`: a click on a row then shows the object. Give found cells as `labels`.
- **Automatic values from the whole image.** Otsu, a noise estimate or a percentile must never come from a cut-out or a preview.
- **Labels.** Two to four words, unit and meaning of 0 in brackets at the end: `Radius (pixels)`, `Last image (0 = all)`, `Window (s; frames if no times)`. No sentences and no half sentences; explain in `help`. `purpose`: one sentence that starts with a verb. Notes: the result first, then what to check in the picture, then the method.
- **A cutoff that needs a control** starts empty (`"default": null`). Give the values of all objects without judging them, and say that the cutoff comes from the control.
- **Be quick.** ZN Viewer runs your add-on on the whole image while a slider is dragged when it needs less than a second, otherwise when it is let go. What it shows before is called a preview. An add-on for videos sets `"preview": true` and answers for one frame (`input.preview.frame`, see FORMAT.md). So work out only what the result needs, and do no loop over all pixels inside another.

These controls work from ZN Viewer 2.8.9; older versions show the number field. There are no others: do not invent names, unknown ones are ignored. `check_addon` answers with `interface_hints` when an input looks like a bare number that could be better.

## What saved results must tell

Everything that changes the numbers must be in the record saved with the results. This is a condition: `check_addon` and the check for the shared list fail without it.

- ZN Viewer itself writes every input with its label and value, values measured on the image, channels, regions, lines, chosen files with their SHA-256, version and SHA-256 of the add-on, and your `notes`.
- **You** return in `used` every value the code chose: an automatic threshold, a noise estimate, a background level, a number of rounds, the method an "Automatic" option took. One entry each, with the unit in the name: `{ name: "Threshold for Ch2 (counts)", value: 412 }`.
- An input the code does not read is an error: the record would name a setting that did nothing. If a setting has no effect in some case, hide it with `when` or say so in `notes`.
- A fixed number in the code that changes the result (a window, a factor, a smallest size) is an input under `"more": true` or, when it belongs to the method, is named with its value in `method`.
- `check_addon` runs the add-on a second time from its own record and compares the numbers. It fails with `calculated again` when the result depends on anything outside `input`, such as `Math.random()` or the clock. Use a fixed seed. A column with the calculation time must be called `seconds`.
- The values of `used` are different for each image of a folder; ZN Viewer puts them into a table of their own. Do not put them only into the title of a picture.

## The contract

```ts
// The file: a JSON header in a comment that starts with ZN-ADDON, then plain JavaScript (no import, no export, no TypeScript).
function run(input: Input): Output | Promise<Output>
function check(): { name: string, got: number, expected: number, tolerance: number }[]   // small cases with a known answer

type Input = {
  params: Record<string, any>            // by the "key" of each input in the header; a channel is a number from 0
  image: { width, height, sections, timePoints, section, timePoint,   // section and timePoint count from 1
           pixelSizeUm: [number, number] | null, zStepUm: number | null, channels: { name: string }[] }
  pixels: Pixels[]                        // pixels[channel]; the pixel (x, y) is [y * width + x], y from the top
  regions: { name: string, background: boolean, pixels: Int32Array }[]   // indices into the picture
  lines: { name, x1, y1, x2, y2 }[]       // in pixels; the centre of the first pixel is (0.5, 0.5)
  time?: { values: number[], unit: 's' | 'frames' }                      // with "movie" and "frames"
  readFrames?: (first: number, count: number, o?: { step?: number, channel?: 'gray' | number }) => Promise<TypedArray[]>   // with "frames": videos and long time-lapses, frames from 0, at most 256 MB per call; from ZN Viewer 2.8.9, see FORMAT.md
  traces?: { time, timeUnit, curves: { region, background, channel, raw, corrected, dff }[], stimuli: Stimulus[] }
  files?: Record<string, Uint8Array>      // large files named in the header
}
type Pixels = TypedArray                  // needs.pixels "frame"
            | TypedArray[]                // "stack": [section], "movie": [time], both from 0; "none" and "frames": pixels is []
type Output = {                           // at least one of these
  notes?: string[]                        // what was calculated, by which definition, what was left out
  used?: { name: string, value: any }[]   // every value the code worked out and used, such as an automatic threshold
  tables?: { name: string, columns: string[], rows: (number | string)[][] }[]   // units in the column names
  plots?: { title, xLabel, yLabel, kind: 'line' | 'points', series: { name, x: number[], y: number[] }[] }[]
  images?: { name, width, height, data: Uint8Array }[]                    // 3 bytes (red, green, blue) per pixel
  labels?: { name, width, height, data: TypedArray, separate?: boolean }  // cells or objects that were found, as regions for the user: 0 outside, one number per region; from ZN Viewer 2.8.9, see FORMAT.md
}
```

## Template

```js
/* ZN-ADDON
{
  "id": "bright-area",
  "name": "Bright area",
  "version": "1.0.0",
  "api": 1,
  "field": "intensity",
  "purpose": "Area of each region that is brighter than a value.",
  "author": "",
  "license": "MIT",
  "keywords": ["area", "threshold", "percent"],
  "references": [],
  "method": ["Area = number of pixels above the value x pixel width x pixel height."],
  "tested": "",
  "needs": { "pixels": "frame", "channels": 1, "regions": 1 },
  "inputs": [
    { "key": "ch", "label": "Channel", "type": "channel", "default": 0 },
    { "key": "limit", "label": "Brighter than", "type": "number", "default": 500, "min": 0, "step": 1, "histogram": "ch" }
  ]
}
*/
function run(input) {
  const P = input.pixels[input.params.ch], limit = input.params.limit, size = input.image.pixelSizeUm;
  const one = size ? size[0] * size[1] : 1, unit = size ? 'um2' : 'px';
  const rows = input.regions.filter(r => !r.background).map(r => {
    let n = 0;
    for (const i of r.pixels) if (P[i] > limit) n++;
    return [r.name, n * one, 100 * n / r.pixels.length];
  });
  const notes = ['Raw values above ' + limit + ' in the picture shown.'];
  if (!size) notes.push('The file holds no pixel size, so areas are in pixels.');
  return { notes, tables: [{ name: 'Bright area', columns: ['region', 'area_' + unit, 'percent_of_region'], rows }] };
}

function check() {
  const r = run({ params: { ch: 0, limit: 5 }, image: { pixelSizeUm: [2, 2] }, pixels: [[1, 6, 7, 5]], regions: [{ name: 'a', pixels: [0, 1, 2, 3] }] });
  return [{ name: '2 of 4 pixels, 4 um2 each', got: r.tables[0].rows[0][1], expected: 8, tolerance: 0 }];
}
```

`field` says where people find it in the Add-ons window: `activity` (over time), `cells` (cells and nuclei), `shape` (shape and structure), `intensity` (intensity and overlap), `clean` (clearer pictures), `recordings` (electrode recordings), `behavior` (animals), `other`.

## Rules

- `check()` compares with answers worked out by hand, never with the add-on's own code.
- `"checked": "computed"` is right when `check()` passes with answers worked out by hand; say in `tested` what was compared. `"independent"` needs a comparison with other software. Leave both empty when nothing was compared.
- `author` is the user. Ask for the name, never write your own; leave it empty until they answer.
- Never drop data silently: count it and say it in `notes`. Give NaN where a value cannot be calculated; a plot leaves such points out.
- `pixelSizeUm`, `zStepUm` and `time.unit` can be missing. Say so instead of assuming a value.
- Skip regions with `background: true` in the results.
- Keep the columns the same for every image, so that a folder of images gives one table.
- One statement per line, and the formula in a comment beside the lines that calculate it.

## A correct formula can still give a wrong result

`check()` shows that the formula is right, not that it fits the data. Before you call an add-on finished:

- **Test on chance.** If it gives p values, run it on random data with the layout of the real data (same positions, gaps and unequal bins). About 5% of the p values should be below 0.05. Many more means that the test does not fit: say so and change it.
- **Many tests** (genes, regions, pairs): add a column corrected with Benjamini-Hochberg (`q_value`), and state the number of tests.
- **Bins, tiles and edges.** Divide by the area that was really measured, also where the edge cuts a bin. Unequal numbers of cells or spots per bin can look like a pattern. Say in `notes` what leaving out empty bins does to the result.
- **Tables from other programs.** Use a column only when you know what it is; list the others in `notes` as not used. Follow columns that say which rows are valid. Take the unit from the column name or ask for it; do not assume pixels.
- **Names of instruments.** Name one in `keywords` or `purpose` only if a real export of it was tried, and choose defaults that fit it.
- **Say what was not tested**, in `tested` or `method`.

## If it fails

| Message | Cause |
|---|---|
| The add-on header is not valid JSON | a comma after the last item, single quotes, or a comment inside the header |
| run is not defined, no run(input) function | `export`, `module.exports` or another name was used |
| fetch, document, require is not a function or not defined | there is no network, page, file or library; put everything into the one file |
| x is undefined in pixels[…] | `needs.pixels` does not fit: "frame" gives one array, "stack" and "movie" a list of arrays, "frames" nothing: use `await input.readFrames(first, count)` |
| readFrames: … frames at once are too many | read in batches, for example 60 frames, in a loop |
| A plot has x and y of different length | both must have one value per point |
| A result picture needs … 3 bytes per pixel | `data` must be a Uint8Array of width * height * 3 |
| Stopped after … seconds | an endless loop, or a loop over all pixels inside a loop over all pixels |

## Testing it

- **You can run programs here:** ask the user to open + Functions > Get add-ons > With my AI and connect you (MCP). Then use `check_addon` after every change until `ok` is true, look at the numbers, and offer `save_addon`. `ok` means that it ran and that `check()` got the expected numbers; `status` tells apart: did not run, not verified (no `check()`), numbers wrong, passed. Code that has not passed is not saved, unless the user wants to keep a draft. In a copy of the source code, `node mcp.js check FILE.js --sample NAME --params '{"ch": 1}'` does the same, and `node mcp.js samples` lists the samples.
  Each sample is listed with its channels, sections, time points, regions and lines. Without a name, a listed add-on gets its own sample with the settings that belong to it, and others get one that fits `needs`. `settings_used` in the list shows such settings; they are not defaults for real images. If it has no regions and you need some, three round ones are placed. A channel that the sample does not have is replaced by its last one, and the answer says so. For an input of type `file`, write a small test file into `params`: `{"table": {"name": "test.csv", "text": "x,y\\n1,2"}}`. In `run()` the text is `new TextDecoder().decode(input.params.table.data)`, and the value is null when no file was chosen. Try more than one sample: one channel and two, with and without a pixel size.
- **You only chat:** tell the user to click + Functions, Ask your own AI, 2. Paste add-on, and to send you any message that appears. Then tell them how to try it on an image with a known answer.
