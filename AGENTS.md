# For AI agents

ZN Viewer is a desktop program (Electron, plain JavaScript, no framework, no build tool besides `node dev/sync.js`).

**To add a function, write an add-on. Do not change the program.** An add-on is one file and needs none of the program's tests.

1. Read [addons/AI_GUIDE.md](addons/AI_GUIDE.md), then [addons/FORMAT.md](addons/FORMAT.md) where you need more. Ready examples are in [addons](addons).
2. Test it: `npm ci`, then `node mcp.js check FILE.js [--sample NAME] [--params '{"ch":1}']`. It runs the add-on in a hidden window of the real program and prints JSON. `node mcp.js samples` lists the sample images.
3. `node mcp.js` without arguments is an MCP server (stdio) with the same functions: guide, list_addons, read_addon, list_samples, check_addon, save_addon. The installed program offers it under Find a function > All add-ons > With my AI.
4. To offer it to everybody, see "Sharing an add-on" in [CONTRIBUTING.md](CONTRIBUTING.md).

To change the program itself: edit `src/`, run `node dev/sync.js` (never edit `viewer.html`), then `npm test` and the tests named in the README. Format 1 of add-ons never changes its meaning; `node tests/inherit_test.js` must pass.
