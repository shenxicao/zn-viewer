# ZN Viewer add-on format, version 1

An add-on is one plain JavaScript file. It starts with a JSON header in a comment, then defines `run(input)`, which returns results. ZN Viewer builds the form, runs the code, shows the results and saves them.

```js
/* ZN-ADDON
{
  "id": "mean-of-regions",
  "name": "Mean of regions",
  "version": "1.0.0",
  "api": 1,
  "purpose": "One sentence: what it measures and on what.",
  "author": "Your name",
  "license": "MIT",
  "keywords": ["words", "people", "would", "search"],
  "references": ["Author (year) Journal. doi:10.xxxx/xxxxx"],
  "method": ["How it works, one short sentence or formula per step"],
  "tested": "What the numbers were compared with",
  "checked": "computed",
  "needs": { "pixels": "frame", "traces": false, "channels": 1, "regions": 1 },
  "inputs": [
    { "key": "ch", "label": "Channel", "type": "channel", "default": 0 },
    { "key": "limit", "label": "Leave out pixels below", "type": "number", "default": 0, "min": 0, "step": 1, "help": "Shown as a tooltip" }
  ]
}
*/
function run(input) {
  const P = input.pixels[input.params.ch], limit = input.params.limit;
  const rows = input.regions.filter(r => !r.background).map(r => {
    let s = 0, n = 0;
    for (const i of r.pixels) if (P[i] >= limit) { s += P[i]; n++; }
    return [r.name, n, n ? s / n : NaN];
  });
  return { notes: ['Raw pixel values. Pixels below ' + limit + ' were left out.'], tables: [{ name: 'Means', columns: ['region', 'pixels', 'mean'], rows }] };
}
```

## Header

- Required: `id` (small letters, digits, hyphens), `name`, `version` (like 1.0.0), `purpose`.
- `method` (shown from ZN Viewer 2.8.3): how it works, one short sentence or formula per step. Everyone can open the source code of an add-on, so put the formula in a comment next to the lines that calculate it, such as `// dF/F0 = (F - F0) / F0`, and one statement per line.
- For browsing and credit (shown from ZN Viewer 2.8.8, ignored before; all optional): `field` (`activity`, `cells`, `shape`, `intensity`, `clean`, `recordings`, `behavior` or `other`), `link` (the author's page, https), `about` (more about it and its makers), `cite` (how to cite it; also written into the processing record), `changes` (what is new in this version) and `numbersSince` (the version since which some numbers differ from earlier ones; users are asked before such an update).
- `app` (from ZN Viewer 2.8.8): the oldest version of ZN Viewer it works with, such as `"2.8.8"`. Older ones say so instead of running it. Leave it out when everything it uses is older.
- `files` (from ZN Viewer 2.8.8; also give `"app": "2.8.8"`): up to 10 large files, such as a trained model: `{ "name": "model.bin", "what": "One sentence", "url": "https://...", "bytes": 1234, "sha256": "..." }`. They must be at github.com, huggingface.co or zenodo.org, at an address that does not change. The user sees size and origin and downloads them once, or chooses a copy they have. Each file is used only when its SHA-256 fits. `run` gets them as `input.files[name]`, `check` as `files[name]` in its first argument, both as `Uint8Array`.
- `translations` (from ZN Viewer 2.8.8): your own texts in other languages, `{ "de": { "Channel": "Kanal" } }`, for name, purpose, labels, options, help and notes. `#` stands for a number. Columns of tables stay English.
- `needs.pixels`: `"frame"` (the section or projection shown, every channel), `"stack"` (every Z section at the time point shown), `"movie"` (from ZN Viewer 2.8.3: every time point of the section shown), `"series"` (from ZN Viewer 2.8.6: the time-lapse as in `"movie"` when there is more than one time point, otherwise the stack as in `"stack"`) or `"none"`. Older versions give a single section for what they do not know: check with `Array.isArray(input.pixels[0])`.
- `needs.traces`: true to get the curves of the regions over time and the stimuli.
- `needs.channels`, `needs.regions`: the smallest number that makes sense.
- `needs.lines` (from ZN Viewer 2.5): the smallest number of lines drawn with the Measure tool.
- `needs.recording` (needs the Recordings tab): true for an add-on that works on electrode recordings instead of images. Use it with `"pixels": "none"`. It is then chosen in the Recordings tab, runs again whenever the user changes something, and does not run on folders. Versions without that tab do not know it, so also check `input.recording` and stop with a message.
- `inputs`: up to 20 of type `channel` (gives a zero-based index), `number` (`default`, `min`, `max`, `step`; from 2.8.6 `"default": null` starts empty and gives `null` until something is typed, 0 in older versions), `choice` (`options`, `default`) or `check` (`default` true or false). From ZN Viewer 2.8.8, `file` lets the user choose a file of their own, such as a model or a table: `"accept": [".onnx"]` names the endings, and the value is `{ name, data }` with a `Uint8Array`, or `null`. It does not work in add-ons for recordings. `"when": { "key": "method", "is": "Typed values" }` shows an input only for that value of an earlier input. From ZN Viewer 2.8.6, `"from": "objectiveNA"`, `"immersionIndex"` or `"emissionNm"` shows beside the input what the file says about it. `"from": "graphicsCard"` on the choice of `Automatic`, `Graphics card` or `Processor` shows which hardware will be used and hands over `input.graphicsCard`. From 2.8.7, `"guess": "nuclei"` on a channel starts with the channel that is named after a nuclear stain, has its wavelength or is blue in the file, `"guess": "marker"` with another channel, and `"withoutRegions": "Nuclei found in a stain"` on a choice names the option to start with when the image has no regions. The user sees and can change all of them; older versions start with `default`.

## `input`

- `params`: the values chosen in the form, by key.
- `image`: `{ width, height, sections, timePoints, section, timePoint, projection, pixelSizeUm: [x, y] or null, zStepUm or null, channels: [{ name }] }`. `section` and `timePoint` count from 1. From ZN Viewer 2.8.6 also `objectiveNA` and `immersionIndex`, and `emissionNm` and `excitationNm` for each channel: numbers, or null when the file does not say.
- `graphicsCard` (from ZN Viewer 2.8.6, when asked for): `{ name, kind }` of the card that `navigator.gpu` gives, with `kind` `"dedicated"`, `"integrated"`, `"apple"`, `"none"` or `""` (not known). Name it in the result.
- `pixels[channel]`: a typed array of `width * height` raw values, row by row from the top left; the pixel at (x, y) is `[y * width + x]`. With `"stack"` it is `pixels[channel][section]` and with `"movie"` `pixels[channel][time]`, all counted from 0.
- `time` (with `"movie"`): `{ values, unit }`, the time of every image in seconds (`"s"`) or, when the file holds none, its number (`"frames"`).
- `regions`: `[{ name, background, pixels }]`, where `pixels` holds the indices of the pixels inside the region at this time point.
- `lines` (from ZN Viewer 2.5): `[{ name, x1, y1, x2, y2 }]`, the lines drawn with the Measure tool on this section, in pixels from the top left corner of the image. The centre of the first pixel is (0.5, 0.5).
- `traces` (when asked for): `{ time, timeUnit, curves: [{ region, background, channel, raw, corrected, dff }], stimuli: [{ name, concentration, trial, first, last, baseline, response }] }`. Times are seconds or frames. `first`, `last`, `baseline` and `response` are zero-based frame indices.
- `recording` (when asked for): `{ traces: [{ file, part, sweep, channel, unit, rate, t0, y, cell, group, stimuli: [{ name, concentration, start, end }] }] }`. One trace is one channel in one sweep of one recording; only those the user shows are handed over. `y`: a `Float32Array` in `unit`. `rate`: samples per second. `t0`: time of the first sample; `t0`, `start` and `end` are seconds from the start of the sweep. `concentration` is a number or null. Traces with the same `cell` are repeats, not independent samples.

## What to return

At least one of `notes`, `tables`, `plots`, `images` and `stacks`. `run` may be async. From ZN Viewer 2.8.6, `progress(part, text)` shows how far a long calculation is, with `part` from 0 to 1. Older versions do not have it: call it only when `typeof progress === 'function'`.

- `used`: `[{ name, value }]`: every value your code worked out and then used, such as an automatic threshold. ZN Viewer writes them, and the notes, into the processing record.
- `notes`: short strings: what was calculated, with which definition, and what to watch for.
- `tables`: `[{ name, columns, rows }]`; cells are numbers or text. Put units into the column names.
- `plots`: `[{ title, xLabel, yLabel, kind: 'line' or 'points', series: [{ name, x, y }] }]`.
- `images`: `[{ name, width, height, data }]`; `data` is a `Uint8Array` with red, green, blue per pixel.
- `stacks` (from ZN Viewer 2.8.6): `[{ name, width, height, channel, planes }]`, a new Z stack; `planes` holds one `Float32Array` per section, or per time point with `time: true`. The user can save it as a 32-bit TIFF and open it.

For recordings also, drawn on the traces in the main area; `trace` is the index in `input.recording.traces`:

- `marks`: `{ kind: 'points', trace, x, y, color }` (arrays, such as peaks), `{ kind: 'level', trace, y, from, to }` (a line, such as a baseline or threshold) or `{ kind: 'band', trace, from, to }` (a time that was used). `used: true` puts a point or level on the trace the add-on worked on (after its filter) instead of on the recorded one.
- `traces`: `[{ trace, y }]`, the trace the add-on really worked on, for example after a filter, with as many values as the original.

Throw `Error('message for the user')` when the input does not fit.

## Checking itself

Add a function `check()` that calculates small images with a known answer and returns `[{ name, got, expected, tolerance }]`. Users can run it with **Run its own check**. Work the expected values out by hand or with other software, never with the add-on's own code.

`checked` in the header says how far the numbers have been verified: `"computed"` (on computed images with a known answer), `"independent"` (against separate code or a reference program), or leave it out. ZN Viewer shows it only for add-ons in its own list; anything pasted or opened from a file is shown as unverified.

## Running on a folder

An add-on that does not need `traces` can be run on a folder without any extra code. `run(input)` is called once per image, and tables with the same name and columns are joined. So keep columns the same for every image, and put values that differ between images into `used` or a table, not into column names.

## Limits

The code runs by itself in a worker. It has no page, files, network or other libraries (the graphics card can be used through `navigator.gpu`, where there is one), and it cannot change the image or the regions. Everything it needs must be inside the one file, or in `files`. WebAssembly works (give the bytes, not an address), on one processor core.

## Good practice

- Use a standard, published method and cite it in `references`. Name every definition that can differ (n or n-1, threshold rule, edge handling).
- Never leave out data silently. Say so in `notes`.
- Check the numbers against independent code, and say in `tested` how. If nobody has checked them, leave `tested` and `checked` empty.

## Staying compatible

- Add-ons written for `"api": 1` keep working in every later version of ZN Viewer, also when they were never published. New things are only added: fields and values described here are not removed and keep their meaning. If a second format is ever needed, it gets `"api": 2`, and format 1 is still read.
- Your own add-ons are plain files in the add-on folder. The code of add-ons that you pasted or read from a file is also in `my-setup.json` beside that folder.
- Every release is tested with the add-ons, tabs, settings and regions of older versions (`tests/inherit_test.js`): they must be there, unchanged, and give the same numbers.
