// Updates against a pretend GitHub on this computer: node tests/update_test.js [preview program]. A finished release always asks the real GitHub,
// so only the source or a preview build can be tested. A preview must be tested with the source it was built from.
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), assert = require('assert'), crypto = require('crypto');
const root = path.join(__dirname, '..'), exe = process.argv[2] && path.resolve(process.argv[2]), { execFileSync } = require('child_process'), { Updates, coreOf, newer } = require('../updates.js'), pkg = require('../package.json'), core = coreOf(root, pkg.devDependencies.electron), sha = t => crypto.createHash('sha256').update(t).digest('hex');
const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'znup-'))), ok = (n, v) => { assert.ok(v, n); console.log('ok', n); };
const html = fs.readFileSync(root + '/viewer.html', 'utf8'), up = (v, broken) => { // the same page with another version, or one that stops with an error
  let h = html.replaceAll("const ZN_VERSION = '" + pkg.version.replace(/\.0$/, '') + "'", "const ZN_VERSION = '" + v + "'"); if (broken) h = h.replace("const ZN_VERSION = '", "throw Error('broken'); const ZN_VERSION = '");
  const s = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => "'sha256-" + crypto.createHash('sha256').update(m[1]).digest('base64') + "'"); return h.replace(/script-src [^;]*;/, "script-src " + s.join(' ') + " 'wasm-unsafe-eval';");
};
const A = '9.0.1', B = '9.0.2', C = '9.1.0', pages = { [A]: up(A), [B]: up(B, true), [C]: up(C) }; let out = [A], cores = { [A]: core, [B]: core, [C]: 'f'.repeat(64) }, spoil = false, asked = [], limit = false;
const rel = (v, more) => ({ tag_name: 'v' + v, draft: false, prerelease: false, published_at: '2027-01-02T03:04:05Z', body: '## New\n- **Fix** for `x`', assets: ['ZN-Viewer-Mac-Apple-silicon.dmg', 'ZN-Viewer-Mac-Intel.dmg', 'ZN-Viewer-Windows.exe', 'ZN-Viewer-Linux.AppImage', 'ZN-Viewer-Linux.deb', 'ZN-Viewer-Linux-ARM64.tar.gz'].map(name => ({ name, size: 1e8 })), ...more });
const web = http.createServer((q, r) => {
  asked.push([q.url, q.headers]); let m; if (limit) { r.statusCode = 403; return r.end('{}'); }
  if (q.url === '/releases') return r.end(JSON.stringify([rel('2.8.5'), ...out.map(v => rel(v)), rel('9.9.9', { prerelease: true }), rel('9.9.8', { draft: true }), rel('2.3.0')]));
  if (m = q.url.match(/^\/raw\/v([\d.]+)\/(update\.json|viewer\.html)$/)) return r.end(m[2] === 'viewer.html' ? pages[m[1]] + (spoil ? ' ' : '') : JSON.stringify({ api: 1, version: m[1], core: cores[m[1]], page: { bytes: 1500000, sha256: sha(pages[m[1]]) } }));
  r.statusCode = 404; r.end();
});
(async () => {
  assert.ok(newer('2.8.7', '2.8.6') && newer('2.10.0', '2.9.9') && !newer('2.8.6', '2.8.6') && newer('2.8.7', '2.8.7-preview.1') && !newer('2.8.7-preview.2', '2.8.7'));
  for (const [root, m] of [['/opt/zn-viewer/resources/app', 'linux-deb'], ['/opt/ZN Viewer/resources/app', 'linux-deb'], ['/tmp/.mount_ZN/resources/app', 'linux-x64']]) { const c = Updates.machineOf('linux-x64', root); assert.strictEqual(c, m); }
  await new Promise(y => web.listen(0, '127.0.0.1', y)); const port = web.address().port; let app, p; const set = dir + '/set', errs = [];
  const open = async (wait = true) => { app = await electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [root]), '--no-sandbox', '--user-data-dir=' + set], env: { ...process.env, ZN_UPDATE_BASE: 'http://127.0.0.1:' + port } }); p = await app.firstWindow(); p.setDefaultTimeout(8000); if (wait) { p.on('pageerror', e => errs.push(e.message)); await p.waitForFunction(() => document.querySelector('#upStart button')); } };
  const ver = () => p.evaluate(() => ZN_VERSION), dlg = () => p.textContent('#znDialog'), use = () => { try { return JSON.parse(fs.readFileSync(set + '/updates/use.json')).version; } catch { return null; } };
  const web1 = () => app.evaluate(({ shell }) => { global.went = []; shell.openExternal = u => { global.went.push(u); return Promise.resolve(); }; }), went = () => app.evaluate(() => global.went.at(-1));
  try {
    await open(); await p.waitForTimeout(600); ok('nothing is asked before the user says so', asked.length === 0 && await p.locator('#bUpdate').count() === 0);
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/u0.png' });
    await p.click('#upStart button >> text=No'); ok('No is kept, the link stays', (await p.textContent('#upStart')) === 'Check for updates' && await p.evaluate(() => store.get('upAuto')) === false);
    await p.click('#upStart button'); await p.click('#upMain .primary'); await p.waitForSelector('text=Version 9.0.1 is out (2027-01-02)'); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/u1.png' });
    ok('previews and drafts are not offered', !/9\.9\./.test(await dlg())); ok('the notes are plain text', /New\n- Fix for x/.test(await p.textContent('.upNotes')));
    ok('nothing about the user is sent', asked.every(([u, h]) => !h.cookie && !h.referer && !/shenxi|@/i.test(JSON.stringify(h).replace(/zn-viewer/gi, ''))));
    await web1(); await p.click('#upOld summary'); await p.click('.upRow:has-text("2.3.0") button'); ok('older versions can be downloaded', await went() === 'https://github.com/shenxicao/zn-viewer/releases/tag/v2.3.0');
    spoil = true; await p.click('.primary >> text=Update'); await p.waitForSelector('#upErr:not([hidden])'); ok('a changed download is refused', /checksum/.test(await p.textContent('#upErr')) && use() === null); spoil = false;
    await p.click('.primary >> text=Update'); await p.waitForSelector('text=Version 9.0.1 is used from the next start.'); ok('a quick update is ready', use() === A && await ver() !== A); await app.close();
    await open(); ok('the new version runs', await ver() === A); await p.evaluate(() => upOpen()); ok('and says so', /This is version 9\.0\.1/.test(await dlg())); await p.click('#upOld summary'); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/u2.png' });
    await p.click('.upRow:has-text("installed") button'); await p.waitForSelector('text=Restart now'); await app.close(); await open(); ok('back to the installed version', await ver() === pkg.version.replace(/\.0$/, ''));
    await p.evaluate(() => upOpen()); await p.click('#upOld summary'); await p.click('.upRow:has-text("on this computer") button'); await p.waitForSelector('text=Restart now'); await app.close(); fs.appendFileSync(set + '/updates/9.0.1/viewer.html', ' ');
    await open(); ok('a file changed on the disk is not used', await ver() !== A); await app.close(); fs.rmSync(set + '/updates', { recursive: true });
    // Restart now: the program starts itself again, with the new version. It is known by the copy of the settings that it writes.
    const writer = () => { try { return JSON.parse(fs.readFileSync(set + '/my-setup.json', 'utf8')).written_by; } catch { return ''; } };
    await open(); await p.evaluate(() => upOpen()); await p.click('#upMain .primary'); await p.click('.primary >> text=Update'); await p.waitForSelector('text=Restart now'); fs.rmSync(set + '/my-setup.json', { force: true });
    const gone = new Promise(y => app.process().once('exit', y)); await p.click('text=Restart now').catch(() => { }); await gone; for (let i = 0; i < 80 && !writer().endsWith(' ' + A); i++) await new Promise(y => setTimeout(y, 250));
    const again = writer(), tried = fs.existsSync(set + '/updates/trying.json');
    if (process.platform === 'win32') execFileSync('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -ne 'powershell.exe' -and $_.CommandLine -like '*" + path.basename(dir) + "*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"]); else try { execFileSync('pkill', ['-f', path.basename(dir)]); } catch { /* none left */ }
    await new Promise(y => setTimeout(y, 1500)); ok('Restart now starts the new version', again === 'ZN Viewer ' + A && !tried); fs.rmSync(set + '/updates', { recursive: true, force: true, maxRetries: 5 });
    out = [A, B]; await open(); await p.evaluate(async () => { store.set('upAuto', true); store.set('upLast', 0); }); const n = asked.length; await app.close(); await open(); await p.waitForSelector('#bUpdate'); ok('once a day: a small button, no window', await p.textContent('#bUpdate') === 'New version 9.0.2' && !await p.locator('#znDialog').count() && asked.length > n);
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/u3.png' });
    await app.close(); const m = asked.length; await open(); await p.waitForTimeout(700); ok('not again on the same day', asked.length === m);
    await p.evaluate(async () => { await dvn.update('check'); await dvn.update('quick', '9.0.2'); }); await app.close(); await open(false); await p.waitForTimeout(1500); await app.close(); await open();
    ok('a version that does not start is left out next time', await ver() !== B && use() === null && /did not start properly/.test(await p.textContent('#toast')));
    out = [A, B, C]; await p.evaluate(() => upOpen()); await p.click('#upMain .primary'); await p.waitForSelector('text=Version 9.1.0 is out'); await web1(); await p.click('.primary >> text=Download'); ok('a larger update opens the right download', /releases\/download\/v9\.1\.0\/ZN-Viewer-/.test(await went()));
    ok('and cannot be taken as a quick one', await p.evaluate(() => dvn.update('quick', '9.1.0').then(() => false, e => /full download/.test(e.message)))); ok('no odd names', await p.evaluate(() => Promise.all(['../x', '1', '2.0.0', '9.0.1/..'].map(v => dvn.update('quick', v).then(() => false, () => true))).then(r => r.every(Boolean))));
    limit = true; ok('a full GitHub quota is explained', await p.evaluate(() => dvn.update('check').then(() => false, e => /limited number/.test(e.message)))); limit = false;
    await app.close(); await new Promise(y => { web.closeAllConnections(); web.close(y); }); await open(); await p.evaluate(() => upOpen()); await p.click('#upMain .primary'); await p.waitForSelector('#upErr:not([hidden])'); ok('without internet it says so in plain words and goes on', /^The server cannot be reached\. Check/.test(await p.textContent('#upErr')) && await p.evaluate(() => upErr(Error("Error invoking remote method 'zn:update': Error: net::ERR_INTERNET_DISCONNECTED")) === 'No internet connection.' && !/net::/.test(netWords('net::ERR_CERT_DATE_INVALID') + netWords('net::ERR_TIMED_OUT'))));
    ok('no uncaught errors', !errs.length || console.log(errs));
  } finally { await app?.close().catch(() => { }); web.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 300 }); }
})().catch(e => { console.error('FAILED', e.message.slice(0, 1200)); process.exit(1); });
