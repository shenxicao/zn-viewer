// For an AI that works on this computer: how to write an add-on, the ready ones, and a real test run. Three ways to start it:
//   node mcp.js                     MCP server on standard input and output (JSON-RPC, one message per line); no network port is opened
//   node mcp.js check FILE.js       the test run alone, as JSON; also: samples, guide
//   ZN Viewer --zn-mcp              the same server inside the program, where the program cannot be used as Node (AppImage)
// It never opens the user's images. A test runs in a hidden window with a computed sample and a settings folder of its own.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { spawn } = require('node:child_process');
const root = __dirname, read = f => fs.readFileSync(path.join(root, f), 'utf8'), ID = /^[a-z0-9][a-z0-9-]{1,40}$/;
const version = () => JSON.parse(read('package.json')).version, index = () => JSON.parse(read('addons/index.json')).addons;
const guide = () => read('addons/AI_GUIDE.md') + '\n\n---\n\n' + read('addons/FORMAT.md');
const facts = f => { // what is in a sample, so that nobody has to guess
  const b = fs.readFileSync(path.join(root, 'examples', f)), i = b.indexOf('ImageJ='), t = i < 0 ? '' : b.toString('latin1', i, i + 300).split('\0')[0], n = k => +(new RegExp('^' + k + '=(\\d+)', 'm').exec(t)?.[1] || 1);
  const side = e => { try { return JSON.parse(read('examples/' + f + e)); } catch { return {}; } }, r = side('.rois.json').rois || [], l = side('.scoring.json');
  return { channels: n('channels'), sections: n('slices'), time_points: n('frames'), regions: r.filter(x => !x.background).length, lines: (l.lines || l.measures || []).length };
};
const samples = () => { const seen = new Map(); for (const s of JSON.parse(read('examples/samples.json'))) if (/\.(tiff?|mp4)$/.test(s.file)) seen.set(s.file, [...(seen.get(s.file) || []), s.what]); return [...seen].map(([name, what]) => ({ name, what: [...new Set(what)].join(' '), ...facts(name), ...(ready().some(s => s.file === name && s.settings) ? { settings_used: Object.fromEntries(ready().filter(s => s.file === name && s.settings).map(s => [s.addon, s.settings])) } : {}) })); };
const ready = () => JSON.parse(read('examples/samples.json')).filter(s => s.addon && /\.(tiff?|mp4)$/.test(s.file)); // the listed add-ons, each with its sample and the settings that belong to it
function sampleFor(code, sample) { // the sample made for this add-on, or one that has what the header asks for
  let h = {}; try { h = JSON.parse(/\/\*\s*ZN-ADDON\s*(\{[\s\S]*?\})\s*\*\//.exec(code)[1]); } catch { /* the test itself says what is wrong */ }
  const n = h.needs || {}, own = ready().find(s => s.addon === h.id), keys = new Set((Array.isArray(h.inputs) ? h.inputs : []).map(i => i?.key)), use = sample ?? own?.file ?? byNeeds(n);
  return { use, settings: own?.file === use ? Object.fromEntries(Object.entries(own.settings || {}).filter(([k]) => keys.has(k))) : {} };
}
function byNeeds(n) {
  return n.recording ? null : n.traces ? 'four_cells.tif' : n.lines ? 'moving_spot.tif' : n.pixels === 'movie' || n.pixels === 'frames' || n.pixels === 'series' ? 'cells_movie.tif' : n.pixels === 'stack' ? 'cells_stack.tif' : n.channels > 1 ? 'positive_cells.tif' : n.regions ? 'cells_movie.tif' : 'spots.tif';
}
function program() { // how to start ZN Viewer itself
  if (process.env.APPIMAGE) return [process.env.APPIMAGE, []]; if (process.versions.electron) return [process.execPath, /[\\/]resources[\\/]app/i.test(root) ? [] : [root]];
  try { return [require('electron'), [root]]; } catch { throw Error('Run npm ci first, or start this from the installed program'); }
}
async function check({ code, file, sample, params }) {
  if (file != null) { if (!/\.js$/i.test(file)) throw Error('file must be a .js file'); code = fs.readFileSync(path.resolve(file), 'utf8'); } if (typeof code !== 'string') throw Error('Give the add-on as code or file');
  if (sample != null && !samples().some(s => s.name === sample)) throw Error('Unknown sample. Use one of: ' + samples().map(s => s.name).join(', ')); const { use, settings } = sampleFor(code, sample), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zn-check-'));
  try {
    const job = path.join(dir, 'job.json'), out = path.join(dir, 'out.json'), args = ['--user-data-dir=' + path.join(dir, 'set'), '--zn-check=' + job]; fs.writeFileSync(job, JSON.stringify({ code, params: { ...settings, ...params }, run: !!use, out }));
    if (use) { for (const n of fs.readdirSync(path.join(root, 'examples'))) if (n === use || n.startsWith(use + '.')) fs.copyFileSync(path.join(root, 'examples', n), path.join(dir, n)); args.push(path.join(dir, use)); }
    const [exe, first] = program(), env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; let said = '';
    await new Promise((res, rej) => { const p = spawn(exe, [...first, ...args], { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }), t = setTimeout(() => { p.kill('SIGKILL'); rej(Error('The test took longer than 4 minutes and was stopped')); }, 240000); for (const s of [p.stdout, p.stderr]) s.on('data', d => { said = (said + d).slice(-2000); }); p.on('error', e => { clearTimeout(t); rej(e); }); p.on('close', () => { clearTimeout(t); res(); }); });
    if (!fs.existsSync(out)) throw Error('ZN Viewer could not run the test. ' + said.trim()); const r = JSON.parse(fs.readFileSync(out, 'utf8')); if (use) r.sample = { name: use, what: samples().find(s => s.name === use)?.what, ...(Object.keys(settings).length ? { settings_of_this_sample: settings, note: 'These settings fit this sample. They are not defaults for the images of the user.' } : {}) }; else r.sample = 'None: an add-on for electrode recordings is only checked with check().'; if (r.ok) passed.add(print(code)); const tips = hints(code); if (tips.length) r.interface_hints = { note: 'Advice, not an error. See "Controls" in guide. Tell the user when you leave one as it is.', hints: tips }; return r;
  } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
}
const hints = code => { try { const { znAddonMeta, znAddonHints } = core(); return [...znAddonHints(znAddonMeta(code))]; } catch { return []; } }; // a wrong header is reported by the test itself
const rule = () => { const m = /## Controls: [^\n]*\n+([^\n]+)\n[\s\S]*?\n(\|[\s\S]*?)\n\n([\s\S]*?)\n\n/.exec(read('addons/AI_GUIDE.md')); return m ? [m[1], ...m[2].split('\n').slice(2), ...m[3].split('\n').slice(0, 2)].join('\n') : ''; }; // the words of the guide, short enough (2000 characters) for programs that cut long instructions
const passed = new Set(), print = code => require('node:crypto').createHash('sha256').update(code.trimEnd()).digest('hex'); // exactly this code passed here
async function save({ code, replace, draft }) { // into the user's own add-on folder, where ZN Viewer finds it
  const { znAddonMeta } = core(), m = znAddonMeta(code), data = process.env.ZN_DATA; if (!data) throw Error('The add-on folder is not known here. Give the user the file; they add it with Add from a file.'); if (index().some(a => a.id === m.id)) throw Error('The id "' + m.id + '" belongs to a listed add-on. Choose another id.');
  const dir = path.join(data, 'addons'), to = path.join(dir, m.id + '.js'); fs.mkdirSync(dir, { recursive: true }); const was = fs.existsSync(to); if (was && !replace) throw Error(to + ' exists already. Ask the user, then call again with replace: true. The older file is kept as ' + m.id + '.js.old');
  if (!draft && !passed.has(print(code))) { const r = await check({ code }); if (!r.ok) throw Error('Not saved. ' + r.status + '. ' + (r.error ? r.error + '. ' : '') + (r.failed_at === 'sample' || r.failed_at === 'params' || r.failed_at === 'run()' ? 'If it needs another sample or other settings, call check_addon with them first, then save the same code. ' : '') + 'If the user wants to keep an unfinished version, call again with draft: true.'); }
  if (was) fs.copyFileSync(to, to + '.old'); fs.writeFileSync(to + '.partial', code.trimEnd() + '\n'); fs.renameSync(to + '.partial', to); return (passed.has(print(code)) ? 'Saved ' : 'Saved as a draft without a passed test; tell the user. ZN Viewer runs its check() before use and shows what came out. ') + to + '. In ZN Viewer it is under Add-ons; if the program is open, open that window once.';
}
function core() { // the header rules, as in the program: taken from the page, so that there is one version of them
  const t = read('viewer.html'), a = t.indexOf('const ZN_FIELDS='), b = t.indexOf('// Results come from code the user may not know', a); if (a < 0 || b < 0) throw Error('The program file is not as expected');
  return require('node:vm').runInNewContext(t.slice(a, b) + ';({znAddonMeta,znAddonHints})', { URL });
}
const text = (d, type = 'string') => ({ type, description: d });
const TOOLS = {
  guide: ['How to write a ZN Viewer add-on: contract, which control for which input (slider, histogram, measured or drawn on the image), template, rules, common errors and the full format. Read this first.', {}, [], () => guide()],
  list_addons: ['The ready add-ons (id, name, purpose, what they need). Look here before writing a new one.', {}, [], () => index().map(a => ({ id: a.id, name: a.name, version: a.version, purpose: a.purpose, needs: a.needs }))],
  read_addon: ['The source code of a ready add-on, as an example or a starting point.', { id: text('From list_addons') }, ['id'], ({ id }) => { if (!ID.test(id) || !index().some(a => a.id === id)) throw Error('Unknown add-on'); return read('addons/' + id + '.js'); }],
  list_samples: ['Computed sample images with known content for check_addon.', {}, [], () => samples()],
  check_addon: ['Runs an add-on in ZN Viewer, hidden, on a computed sample image: reads the header, runs its check() and then run(), and returns notes, tables, plots and any error with its line. Takes a few seconds. ok is true only when it ran, its check() got the expected numbers and saved results would tell every setting and automatic value; status says which of these is missing. interface_hints names inputs that are bare numbers although a slider, a histogram or a mark on the image fits. Then judge the numbers yourself.', { code: text('The whole file'), file: text('Or the path of the .js file'), sample: text('A name from list_samples; chosen by the header when left out'), params: text('Values for the inputs by key; the defaults when left out. For an input of type file: {"name": "test.csv", "text": "the content"} or "base64"', 'object') }, [], check],
  save_addon: ["Saves a finished add-on in the user's own add-on folder. Only when the user wants it. Look at interface_hints of check_addon first. Code that has not passed check_addon is tested first and not saved when it fails.", { code: text('The whole file'), replace: text('True to replace an add-on with the same id, after asking the user', 'boolean'), draft: text('True to keep code that has not passed, after telling the user', 'boolean') }, ['code'], save]
};
function serve(input = process.stdin, output = process.stdout) {
  const send = o => output.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n'); let rest = '', turn = Promise.resolve();
  const answer = async m => {
    if (m === null || typeof m !== 'object' || typeof m.method !== 'string') return m?.id !== undefined && !('result' in m) && !('error' in m) ? send({ id: m.id, error: { code: -32600, message: 'Invalid request' } }) : undefined; if (m.id === undefined) return; // a notification
    const ok = result => send({ id: m.id, result }), p = m.params || {};
    if (m.method === 'initialize') return ok({ protocolVersion: typeof p.protocolVersion === 'string' ? p.protocolVersion : '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'zn-viewer', version: version() }, instructions: 'Write add-ons for ZN Viewer, a microscope image viewer. Call guide first, then list_addons. Ask the user about anything that changes the numbers. Use check_addon after every change.\n\nSaved results must tell every setting and every value the code chose: return those in `used`. check_addon fails without it.\n\nInterface rules, also when you change an add-on:\n' + rule() });
    if (m.method === 'ping') return ok({}); if (m.method === 'tools/list') return ok({ tools: Object.entries(TOOLS).map(([name, [description, properties, required]]) => ({ name, description, inputSchema: { type: 'object', properties, required } })) });
    if (m.method !== 'tools/call') return send({ id: m.id, error: { code: -32601, message: 'Unknown method' } }); const t = Object.hasOwn(TOOLS, p.name) ? TOOLS[p.name] : null; if (!t) return send({ id: m.id, error: { code: -32602, message: 'Unknown tool' } });
    try { const r = await t[3](p.arguments || {}); ok({ content: [{ type: 'text', text: typeof r === 'string' ? r : JSON.stringify(r, null, 1) }] }); } catch (e) { ok({ content: [{ type: 'text', text: e.message }], isError: true }); }
  };
  input.setEncoding('utf8'); input.on('data', d => { rest += d; let i; while ((i = rest.indexOf('\n')) >= 0) { const l = rest.slice(0, i).trim(); rest = rest.slice(i + 1); if (!l) continue; let m; try { m = JSON.parse(l); } catch { send({ id: null, error: { code: -32700, message: 'Not JSON' } }); continue; } turn = turn.then(() => answer(m)); } });
  return new Promise(r => input.on('end', () => turn.then(r)));
}
// How an AI program starts this server; shown in the Add-ons window
function config({ exe, packaged, appImage, data }) { return appImage ? { command: appImage, args: ['--zn-mcp'], env: { ZN_DATA: data } } : { command: exe, args: [path.join(root, 'mcp.js')], env: { ELECTRON_RUN_AS_NODE: '1', ZN_DATA: data } }; }
async function command([what, file, ...more]) {
  if (what === 'guide') return console.log(guide()); if (what === 'samples') return console.log(JSON.stringify(samples(), null, 1)); if (what !== 'check' || !file) { console.error('Use: node mcp.js [check FILE.js [--sample NAME] [--params JSON] | samples | guide]'); process.exitCode = 2; return; }
  const o = n => { const i = more.indexOf('--' + n); return i < 0 ? undefined : more[i + 1]; }, r = await check({ file, sample: o('sample'), params: o('params') && JSON.parse(o('params')) }); console.log(JSON.stringify(r, null, 1)); if (!r.ok) process.exitCode = 1;
}
module.exports = { serve, config, check, sampleFor, TOOLS };
if (require.main === module) { const a = process.argv.slice(2); (a.length ? command(a) : serve()).catch(e => { console.error(e.message); process.exitCode = 1; }); }
