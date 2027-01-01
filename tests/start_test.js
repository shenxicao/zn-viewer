// Starts ZN Viewer as a user does, with a file: node tests/start_test.js [program]. The other tests start it through Playwright, which switches the
// sandbox of the browser engine off on Linux, so a fault that only the sandbox shows stays hidden there. Nothing is switched off here.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), exe = process.argv[2] && path.resolve(process.argv[2]), dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'znstart-')));
let bad = 0; const ok = (n, v, more = '') => { console.log((v ? 'ok ' : 'FAIL ') + n + (v ? '' : ' ' + more)); if (!v) bad++; };
(async () => {
  for (const f of ['preload.js', 'plot_preload.js'].filter(f => fs.existsSync(path.join(root, f)))) ok(f + ' asks the page for nothing that the sandbox refuses', !/process\.(getSystemMemoryInfo|getProcessMemoryInfo|getCPUUsage|getIOCounters|getBlinkMemoryInfo|getSystemVersion)/.test(fs.readFileSync(path.join(root, f), 'utf8')));
  if (process.platform === 'linux' && process.getuid() === 0) { console.log('FAIL run this as a normal user: the browser engine refuses its sandbox to root'); bad++; return; }
  const img = path.join(dir, 'spots.tif'), job = path.join(dir, 'job.json'), out = path.join(dir, 'out.json'); fs.copyFileSync(path.join(root, 'examples', 'spots.tif'), img);
  fs.writeFileSync(job, JSON.stringify({ code: fs.readFileSync(path.join(root, 'addons', 'count-spots.js'), 'utf8'), params: {}, run: true, out }));
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; let said = '';
  const c = spawn(exe || require('electron'), [...(exe ? [] : [root]), '--user-data-dir=' + path.join(dir, 'set'), '--zn-check=' + job, img], { env }); for (const s of [c.stdout, c.stderr]) s.on('data', d => { said = (said + d).slice(-3000); });
  const stop = setTimeout(() => c.kill('SIGKILL'), 120000); await new Promise(r => { c.on('close', r); c.on('error', e => { said += e.message; r(); }); }); clearTimeout(stop);
  const r = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {}; ok('the program starts with its sandbox', fs.existsSync(out), said);
  ok('the file given at the start is open, and an add-on counts its spots', r.ok === true, JSON.stringify(r).slice(0, 400) + said);
})().catch(e => { console.log('FAIL', e.message); bad++; }).finally(() => { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); process.exitCode = bad ? 1 : 0; });
