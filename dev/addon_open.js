// The list "Community, not reviewed": add-ons whose automatic check passed, before anybody has read them (.github/workflows/addon.yml).
// It lives on a branch of its own, "community", so the program, its packages and the reviewed list hold no unread code:
//   community.json   { addons: [header, field, sha256, issue, user, login], withdrawn: [id, sha256, why] }
//   <id>.js          the code
// Nothing here runs the code of an add-on.
//   node dev/addon_open.js add|drop|moved EVENT.json SHA|-     prints one sentence for the answer below the issue
// An issue that is closed takes its add-on off the list. If somebody else than its author closed it, only a maintainer can bring it back, by opening the issue again.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto'), { spawnSync } = require('node:child_process');
const root = path.join(__dirname, '..'), core = require('../src/addon_core.js'), BRANCH = 'community', EACH = 10, ALL = 500;
const higher = (v, w) => { const a = v.split('.').map(Number), b = w.split('.').map(Number); for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
const none = () => ({ api: 1, addons: [], withdrawn: [] });
const read = f => { try { return { ...none(), ...JSON.parse(fs.readFileSync(f, 'utf8')) }; } catch (e) { if (e.code === 'ENOENT') return none(); throw e; } };
const back = event => event.action === 'reopened' && event.sender?.id !== event.issue.user.id; // a maintainer opened it again

// no: it cannot be offered like this. wait: it can, but a maintainer has to read it first.
function rule(event, m, sha, open, main) {
  const user = event.issue.user.id, old = open.addons.find(a => a.id === m.id), gone = open.withdrawn.filter(w => w.id === m.id), listed = main.find(a => a.id === m.id), same = s => s.trim().toLowerCase();
  if (old && old.user !== user) return { no: 'The id `' + m.id + '` belongs to an add-on of somebody else. Choose another id.' };
  if (gone.some(w => w.hold) && !back(event)) return { no: 'A maintainer took this add-on off the list. Ask below; a maintainer can open this post again.' };
  if (gone.some(w => w.user !== user)) return { no: 'The id `' + m.id + '` was used by somebody else. Choose another id.' };
  const before = [old, ...gone].filter(Boolean).filter(a => a.sha256 !== sha).find(a => !higher(m.version, a.version)); if (before) return { no: 'Version ' + before.version + ' was on the list with other code. Give this one a higher version.' };
  if (listed) return { wait: 'a new version of a reviewed add-on is read first' };
  if (main.some(a => same(a.name) === same(m.name)) || open.addons.some(a => a.id !== m.id && same(a.name) === same(m.name))) return { no: 'Another add-on has this name already. Choose another name.' };
  if (m.files) return { wait: 'it fetches large files' };
  if (old?.issue !== event.issue.number && open.addons.filter(a => a.user === user && a.id !== m.id).length >= EACH) return { wait: 'you have ' + EACH + ' add-ons there already' };
  if (!old && open.addons.length >= ALL) return { wait: 'the list is full' };
  return {};
}
const save = (dir, o) => fs.writeFileSync(path.join(dir, 'community.json'), JSON.stringify(o, null, 1) + '\n');
function add(dir, event, want) {
  const { codeOf } = require('./addon_issue.js'), code = codeOf(event.issue.body), sha = code && crypto.createHash('sha256').update(code).digest('hex'); if (event.issue.state === 'closed' || sha !== want) return null; // changed since the check: the next run answers
  const m = core.znAddonMeta(code), o = read(path.join(dir, 'community.json')), r = rule(event, m, sha, o, JSON.parse(fs.readFileSync(path.join(root, 'addons/index.json'), 'utf8')).addons);
  if (r.no) return r.no; if (r.wait) return 'It waits for a maintainer, because ' + r.wait + '.';
  if (o.addons.some(a => a.id !== m.id && a.issue === event.issue.number)) drop(dir, event, o); // the id was changed in the same post
  o.addons = [...o.addons.filter(a => a.id !== m.id), { ...m, field: m.field || 'other', community: true, open: true, checked: '', sha256: sha, issue: event.issue.number, user: event.issue.user.id, login: event.issue.user.login }];
  o.withdrawn = o.withdrawn.filter(w => w.id !== m.id || w.sha256 !== sha).map(w => { const { hold, ...x } = w; return w.id === m.id ? x : w; });
  fs.writeFileSync(path.join(dir, m.id + '.js'), code); save(dir, o); return 'It is on the list now: in ZN Viewer under **Add-ons > Community, not reviewed**, within about ten minutes. To take it off, close this post.';
}
function drop(dir, event, o = read(path.join(dir, 'community.json')), moved = false) {
  const mine = o.addons.filter(a => a.issue === event.issue.number); if (!mine.length) return null; const own = event.sender?.id === event.issue.user.id;
  for (const a of mine) { fs.rmSync(path.join(dir, a.id + '.js'), { force: true }); if (!moved) o.withdrawn.push({ id: a.id, version: a.version, sha256: a.sha256, user: a.user, why: own ? 'its author took it off the list' : 'a maintainer took it off the list', ...(own ? {} : { hold: true }) }); }
  o.addons = o.addons.filter(a => !mine.includes(a)); save(dir, o); return moved ? null : 'It is off the list now. Those who have it are told when they look for updates.';
}
// One change on the branch. now(): the issue as it is at this moment; asked again after every push that came too late.
function change(op, event, sha, remote, now = () => event.issue) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'znopen-')), git = (...a) => { const r = spawnSync('git', ['-c', 'core.autocrlf=false', ...a], { cwd: dir, encoding: 'utf8' }); if (r.status) throw Error('git ' + a[0] + ' failed'); return r.stdout; }; // no address in the error: it can hold a token
  try {
    git('init', '-q'); git('config', 'user.name', 'github-actions[bot]'); git('config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com');
    for (let i = 0; ; i++) {
      if (git('ls-remote', '--heads', remote, 'refs/heads/' + BRANCH).trim()) { git('fetch', '-q', '--depth', '1', remote, 'refs/heads/' + BRANCH); git('checkout', '-q', '-f', '-B', BRANCH, 'FETCH_HEAD'); } else if (!i) git('checkout', '-q', '--orphan', BRANCH);
      const e = { ...event, issue: now() }, said = op === 'add' ? add(dir, e, sha) : op === 'drop' && e.issue.state === 'open' ? null : drop(dir, e, undefined, op === 'moved');
      git('add', '-A'); if (!git('status', '--porcelain').trim()) return said; git('commit', '-q', '-m', op + ': issue ' + e.issue.number);
      try { git('push', '-q', remote, BRANCH); return said; } catch (x) { if (i > 5) throw x; spawnSync('sleep', [String(1 + i)]); }
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
module.exports = { rule, read, add, drop, change };
if (require.main === module) {
  const [op, file, sha] = process.argv.slice(2), event = JSON.parse(fs.readFileSync(file, 'utf8')), repo = process.env.GITHUB_REPOSITORY; if (!['add', 'drop', 'moved'].includes(op) || !/^[\w.-]+\/[\w.-]+$/.test(repo || '')) process.exit(2);
  const now = () => { const r = spawnSync('gh', ['api', `repos/${repo}/issues/${event.issue.number}`], { encoding: 'utf8', maxBuffer: 1e7 }); if (r.status) throw Error('The issue could not be read'); return JSON.parse(r.stdout); };
  console.log(change(op, event, sha, `https://x-access-token:${process.env.GH_TOKEN}@github.com/${repo}.git`, now) || '');
}
