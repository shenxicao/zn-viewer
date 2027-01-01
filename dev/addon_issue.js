// The check of an add-on that somebody offers in an issue on GitHub (.github/workflows/addon.yml).
//   node dev/addon_issue.js check EVENT.json OUT [community.json]      writes OUT/report.md and OUT/result.json
//   node dev/addon_issue.js publish EVENT.json SHA [community.json]    the same check again, then the file and the lists in addons/
// The code of the add-on is somebody else's: it runs only in the separate process below, which has no files, no other programs, no secrets and little time.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), vm = require('node:vm'), { spawnSync } = require('node:child_process');
const root = path.join(__dirname, '..'), core = require('../src/addon_core.js'), sha = t => crypto.createHash('sha256').update(t).digest('hex');
const higher = (v, w) => { const a = v.split('.').map(Number), b = w.split('.').map(Number); for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
function codeOf(body) { // the block that holds the header; a form puts the code between its own fences, and people add another pair
  const t = String(body || '').replace(/\r\n/g, '\n'), at = t.search(/\/\*\s*ZN-ADDON\s*\{/); if (at < 0) return null; const rest = t.slice(at), end = rest.search(/\n```/); return (end < 0 ? rest : rest.slice(0, end)).trim() + '\n';
}
const RUN = `const vm=require('node:vm'),core=require(process.argv[1]);let t='';process.stdin.on('data',d=>t+=d).on('end',async()=>{try{
const c=vm.createContext({console:{log(){}},setTimeout,performance});new vm.Script(t).runInContext(c,{timeout:60000});const r=core.znAddonCases(await vm.runInContext('check({})',c,{timeout:60000}));process.stdout.write('\\n#ZN#'+JSON.stringify({cases:r}))}catch(e){process.stdout.write('\\n#ZN#'+JSON.stringify({error:String(e&&e.message||e).slice(0,300)}))}process.exit(0)});`;
function selfCheck(code) {
  const lib = path.join(root, 'src/addon_core.js'), flag = process.allowedNodeEnvironmentFlags.has('--permission') ? '--permission' : '--experimental-permission';
  const r = spawnSync(process.execPath, [flag, '--allow-fs-read=' + lib, '--max-old-space-size=2048', '-e', RUN, lib], { input: code, env: {}, timeout: 120000, maxBuffer: 5e6, encoding: 'utf8' }), m = /\n#ZN#(.*)$/s.exec(r.stdout || '');
  if (!m) return { error: r.error?.code === 'ETIMEDOUT' ? 'it took longer than 2 minutes' : 'it ended without an answer' }; try { const o = JSON.parse(m[1]); return o.error ? { error: String(o.error) } : { cases: o.cases.map(c => ({ name: String(c.name), got: c.got, expected: c.expected, ok: c.ok === true })) }; } catch { return { error: 'it gave no readable answer' }; }
}
const plain = s => String(s).replace(/[\r\n]+/g, ' ').replace(/[<>|`@\[\]]/g, c => '&#' + c.charCodeAt(0) + ';').slice(0, 300); // text of a stranger inside our comment
function look(event, open = null) { // open: the list of add-ons that nobody has read yet (addon_open.js)
  const issue = event.issue, code = codeOf(issue.body), L = [], O = require('./addon_open.js'), say = (ok, t, must = true) => L.push({ ok: !!ok, t, must }), out = { sha: null, ok: false, lines: L }; if (!code) { say(false, 'No add-on was found. Paste the whole file, starting with `/* ZN-ADDON`.'); return out; }
  out.code = code; out.sha = sha(code); let m; try { m = out.meta = core.znAddonMeta(code); say(true, 'Header: ' + plain(m.name) + ' ' + plain(m.version)); } catch (e) { say(false, 'Header: ' + plain(e.message)); return out; }
  const list = JSON.parse(fs.readFileSync(path.join(root, 'addons/index.json'), 'utf8')).addons, old = list.find(a => a.id === m.id), who = '<!-- by ' + issue.user.id + ' -->', file = path.join(root, 'addons', m.id + '.js');
  if (old && !old.community) say(false, 'The id `' + m.id + '` belongs to an add-on of ZN Viewer. Choose another id.'); else if (old) { say(higher(m.version, old.version), higher(m.version, old.version) ? 'New version of ' + plain(old.name) + ' ' + old.version : 'Version ' + old.version + ' is on the list. Give this one a higher version.'); const by = JSON.parse(fs.readFileSync(path.join(root, 'addons/community.json'), 'utf8'))[m.id]; if (by && by.user !== issue.user.id) say(false, 'The listed version was offered by somebody else (' + plain(by.login) + '). A maintainer has to agree with them first.', false); }
  else say(!fs.existsSync(file), 'The id `' + m.id + '` is ' + (fs.existsSync(file) ? 'taken' : 'free'));
  say(m.author, m.author ? 'Author: ' + plain(m.author) : 'Say who made it (`author`)'); say(/^(MIT|BSD|Apache|ISC|CC0|Unlicense)/i.test(m.license), m.license ? 'License: ' + plain(m.license) : 'Choose a license (`license`), such as MIT');
  say(m.references.length, m.references.length ? 'Reference: ' + plain(m.references[0]) : 'Name a published reference (`references`)'); say(m.tested, m.tested ? 'Tested: ' + plain(m.tested) : 'Say how the numbers were checked (`tested`)');
  const gaps = core.znAddonRecordGaps(m, code); for (const g of gaps) say(false, 'Record of the settings: ' + plain(g)); if (!gaps.length) say(true, 'Every setting is read by the code, and automatic values are handed back for the record');
  const at = open && O.rule(event, m, out.sha, open, list); if (at?.no) say(false, at.no); out.open = !!at && !at.no && !at.wait; if (at?.wait) out.wait = at.wait;
  if (m.files) say(false, 'It fetches ' + m.files.length + ' large file(s): ' + m.files.map(f => plain(f.url)).join(', ') + '. A maintainer looks at where they come from, and tries the add-on in the program.', false);
  try { new vm.Script(code); } catch (e) { say(false, 'The code cannot be read: ' + plain(e.message)); return out; }
  if (!m.selfCheck) say(false, 'Add a `check()` function with small images whose answer you worked out by hand'); else { const r = selfCheck(code), n = r.cases?.filter(c => c.ok).length; if (r.error) say(false, '`check()` stopped: ' + plain(r.error), !m.files); else { say(n === r.cases.length, '`check()`: ' + n + ' of ' + r.cases.length + ' correct'); for (const c of r.cases.filter(c => !c.ok).slice(0, 10)) say(false, plain(c.name) + ': got ' + plain(c.got) + ', expected ' + plain(c.expected)); } }
  if (/[\w.+-]+@[\w-]+\.[\w.]+|\/Users\/|\/home\/|[A-Z]:\\Users\\/.test(code)) say(false, 'The code holds an e-mail address or a folder of a computer. It is public now; is that meant?', false);
  out.ok = L.every(l => l.ok || !l.must); return out;
}
const report = r => ['<!-- zn-addon-check ' + r.sha + ' -->', r.ok ? '**The automatic check passed.** ' + (r.wait ? 'A maintainer reads the code before it is listed, because ' + r.wait + '.' : 'A maintainer reads the code when there is time, and then moves it to the main list.') : '**Something is missing.** Edit your post above; it is then checked again.', '', ...r.lines.map(l => '- ' + (l.ok ? '✅ ' : l.must ? '❌ ' : '⚠️ ') + l.t), '', r.sha ? 'SHA-256 of the code: `' + r.sha + '`' : ''].join('\n') + '\n';
function publish(event, want, open = null) {
  const r = look(event, open); if (!r.ok) throw Error('The check does not pass'); if (r.sha !== want) throw Error('The code was changed after the last check. Wait for the new check, read the code again, then set the label again.');
  const dir = path.join(root, 'addons'), m = r.meta, by = path.join(dir, 'community.json'), who = JSON.parse(fs.readFileSync(by, 'utf8')), list = path.join(dir, 'list.txt'), lines = fs.readFileSync(list, 'utf8'); fs.writeFileSync(path.join(dir, m.id + '.js'), r.code);
  who[m.id] = { user: event.issue.user.id, login: event.issue.user.login, issue: event.issue.number }; fs.writeFileSync(by, JSON.stringify(who, null, 1) + '\n'); if (!lines.split('\n').some(l => l.split(' ')[0] === m.id)) fs.writeFileSync(list, lines.trimEnd() + '\n' + m.id + ' ' + (m.field || 'other') + ' community\n');
  require('./addons.js')(); return m;
}
module.exports = { codeOf, look, report, publish, selfCheck };
if (require.main === module) {
  const [op, file, to, list] = process.argv.slice(2), event = JSON.parse(fs.readFileSync(file, 'utf8')), open = require('./addon_open.js').read(list || '/nowhere');
  if (op === 'check') { const r = look(event, open); fs.mkdirSync(to, { recursive: true }); fs.writeFileSync(path.join(to, 'report.md'), report(r)); fs.writeFileSync(path.join(to, 'result.json'), JSON.stringify({ sha: r.sha, ok: r.ok, open: r.ok && !!r.open }) + '\n'); console.log(report(r)); }
  else if (op === 'publish') { const m = publish(event, to, open); console.log(m.id + ' ' + m.version); } else process.exit(2);
}
