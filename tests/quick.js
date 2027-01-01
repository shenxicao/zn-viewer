// The short set of checks, the same on Mac, Windows and Linux. About a minute; needs only Node and Playwright.
//   node tests/quick.js                 the source
//   node tests/quick.js "PROGRAM"       a packaged program (the executable itself)
// Without Node, the packaged program can stand in for it (this folder then needs node_modules/playwright and playwright-core):
//   ELECTRON_RUN_AS_NODE=1 "PROGRAM" tests/quick.js "PROGRAM"
// core, files     calculations and file formats, without a window
// start           the program as a user starts it, with its sandbox and a file
// basics          first screen, ways in, warnings against wrong numbers
// samples         every built-in function and add-on on computed images with a known answer
// inherit         own add-ons, tabs, settings and regions of older versions still work
// recordings      electrode recordings with a known answer
// proof, gel      fingerprints and Verify; gel figures
// bands           band intensity on computed gels with known amounts
// Everything else in this folder is for a release, or for the part that was changed. The graphics card is not tested here.
if (process.argv[2] === '--one') { delete process.env.ELECTRON_RUN_AS_NODE; process.argv.splice(1, 2); require(require('path').resolve(process.argv[1])); return; } // one test; the program it starts must start as a program
const { spawn } = require('child_process'), path = require('path'), root = path.join(__dirname, '..'), exe = process.argv[2] ? path.resolve(process.argv[2]) : '';
const all = [['start', ['start_test.js', exe]], ['inherit', ['inherit_test.js', exe]], ['core', ['core.test.js']], ['files', ['rec_files.test.js']], ['basics', ['basics_test.js', exe]], ['proof', ['proof_test.js', exe]], ['recordings', ['recordings_test.js', exe]], ['bands', ['bands_test.js', exe]], ['gel', ['gel_test.js', path.join(root, 'examples', 'gel.tif'), exe]], ['samples', ['samples_test.js', exe]]];
const run = ([name, args]) => new Promise(done => {
  const t = Date.now(), a = args.filter(Boolean).map(x => /\.test\.js$|_test\.js$/.test(x) ? path.join(__dirname, x) : x), c = spawn(process.execPath, [__filename, '--one', ...a], { cwd: root, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }); let out = '';
  for (const s of [c.stdout, c.stderr]) s.on('data', d => { out += d; }); const stop = setTimeout(() => { out += '\nFAILED: no end after 5 minutes'; c.kill(); }, 3e5);
  c.on('close', code => { clearTimeout(stop); const none = !/^\s*(ok|✔)/m.test(out), bad = code !== 0 || none || /^FAIL/m.test(out); if (none) out += '\nNo check was made: the test did not run.'; console.log((bad ? 'FAILED  ' : 'ok      ') + name.padEnd(12) + Math.round((Date.now() - t) / 1000) + ' s'); if (bad) console.log(out.split('\n').filter(l => !/^(ok|✔|ℹ)/.test(l)).join('\n').slice(0, 3000)); done(bad); });
});
(async () => { // two at a time: more would slow small computers down
  const list = [...all], bad = []; await Promise.all([0, 1].map(async () => { while (list.length) { const t = list.shift(); if (await run(t)) bad.push(t[0]); } }));
  console.log(bad.length ? 'Failed: ' + bad.join(', ') : 'All ' + all.length + ' passed on ' + process.platform + ' ' + process.arch + '.'); process.exit(bad.length ? 1 : 0);
})();
