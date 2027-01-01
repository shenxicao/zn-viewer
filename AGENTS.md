# For AI agents

ZN Viewer is a desktop program (Electron, plain JavaScript, no framework, no build tool besides `node dev/sync.js`).

**To add a function, write an add-on. Do not change the program.** An add-on is one file and needs none of the program's tests.

1. Read [addons/AI_GUIDE.md](addons/AI_GUIDE.md), then [addons/FORMAT.md](addons/FORMAT.md) where you need more. Ready examples are in [addons](addons).
2. Test it: `npm ci`, then `node mcp.js check FILE.js [--sample NAME] [--params '{"ch":1}']`. It runs the add-on in a hidden window of the real program and prints JSON. `node mcp.js samples` lists the sample images.
3. `node mcp.js` without arguments is an MCP server (stdio) with the same functions: guide, list_addons, read_addon, list_samples, check_addon, save_addon. The installed program offers it under Find a function > All add-ons > With my AI.
4. To offer it to everybody, see "Sharing an add-on" in [CONTRIBUTING.md](CONTRIBUTING.md).

**The same rules hold for built-in functions.** "Controls" in [addons/AI_GUIDE.md](addons/AI_GUIDE.md#controls-no-form-full-of-numbers) is the one place where they are written; read it before you add or change any setting. For the program itself this means: a slider with a linked number field, the result or an honestly named preview on the image while it is dragged, the full calculation on the whole image when it is let go, double click on the name to set it back, hold to see the image before, sizes and places drawn on the image, rare settings folded. `src/zn_addtools.js` holds the shared parts (slider, histogram, measuring, layer, rows and objects); use them instead of writing new ones. Some older built-in settings are still plain number fields: change them when you touch them.

**Whatever a user can set must be in what they save**, in add-ons and in the program itself: settings, sizes and places drawn on the image, and values worked out automatically. See "What saved results must tell" in the same guide. If you add a setting, add it to the record of every file it changes, and to the test that reads this record.

To change the program itself: edit `src/`, run `node dev/sync.js` (never edit `viewer.html`), then `npm test` and the tests named in the README. Format 1 of add-ons never changes its meaning; `node tests/inherit_test.js` must pass.
