// New versions (main process). ZN Viewer asks GitHub only when the user clicks, or once a day after the user said yes.
// Two kinds of update:
//  - quick: only the page (viewer.html, where nearly all of ZN Viewer is) is fetched. It is offered only when every other file
//    of the program is the same in the new version ("core" below), and used only when its SHA-256 is the published one. It is
//    kept beside the installed version, which is never changed, so going back is one click. No installer, on every system.
//  - full: the browser opens the download, and the user installs it like the first time.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const CORE = ['main.js', 'updates.js', 'preload.js', 'io.js', 'proof.js','record.js', 'published.js', 'gelpage.js', 'gelbands.js', 'addon_web.js', 'mcp.js', 'plot.html', 'plot.js', 'plot_preload.js', 'gel/GelFigure.html'];
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const coreOf = (root, electron) => sha(CORE.map(f => f + ' ' + sha(fs.readFileSync(path.join(root, f)))).concat('electron ' + electron).join('\n'));
const parts = v => String(v).split('-')[0].split('.').map(Number).concat(0, 0).slice(0, 3);
const newer = (a, b) => { const x = parts(a), y = parts(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return !/-/.test(a) && /-/.test(b); }; // a preview is older than its release
const VERSION = /^\d+\.\d+\.\d+$/, REPO = 'shenxicao/zn-viewer', KEEP = 5;
const ASSET = { 'darwin-arm64': 'ZN-Viewer-Mac-Apple-silicon.dmg', 'darwin-x64': 'ZN-Viewer-Mac-Intel.dmg', 'win32-x64': 'ZN-Viewer-Windows.exe', 'linux-x64': 'ZN-Viewer-Linux.AppImage', 'linux-deb': 'ZN-Viewer-Linux.deb', 'linux-arm64': 'ZN-Viewer-Linux-ARM64.tar.gz' };

class Updates {
  constructor({ dir, root, version, electron, fetch, base = '', machine = process.platform + '-' + process.arch }) {
    Object.assign(this, { dir, root, version, fetch, machine: Updates.machineOf(machine, root), core: coreOf(root, electron), builtIn: path.join(root, 'viewer.html'), failed: null });
    this.api = base ? base + '/releases' : `https://api.github.com/repos/${REPO}/releases?per_page=40`; this.raw = base ? base + '/raw/' : `https://raw.githubusercontent.com/${REPO}/`;
  }
  static machineOf(m, root) { return m === 'linux-x64' && /^\/opt\/zn[- ]viewer\//i.test(root + '/') ? 'linux-deb' : m; } // installed from the .deb: the next version as .deb too
  file(...p) { return path.join(this.dir, ...p); }
  json(p) { try { return JSON.parse(fs.readFileSync(this.file(p), 'utf8')); } catch { return null; } }
  write(p, v) { fs.mkdirSync(path.dirname(this.file(p)), { recursive: true }); const t = this.file(p) + '.new'; fs.writeFileSync(t, v); fs.renameSync(t, this.file(p)); }
  // the kept page of a version, or null when it is missing, changed, not newer than the program, or made for another program
  page(v) {
    if (!VERSION.test(v) || !newer(v, this.version)) return null;
    const i = this.json(v + '/info.json'); if (!i || i.core !== this.core) return null;
    try { const p = this.file(v, 'viewer.html'); return sha(fs.readFileSync(p)) === i.sha256 ? p : null; } catch { return null; }
  }
  kept() { try { return fs.readdirSync(this.dir).filter(v => this.page(v)).sort((a, b) => newer(a, b) ? -1 : 1); } catch { return []; } }
  // which page to open. A new page that did not get as far as started() last time is left out, so a faulty one cannot lock anybody out.
  start() {
    if (this.now) return this.now.path;
    const use = this.json('use.json')?.version, p = use && this.page(use), tried = this.json('trying.json')?.version;
    if (use && (!p || tried === use)) { if (tried === use) this.failed = use; try { fs.rmSync(this.file('use.json'), { force: true }); fs.rmSync(this.file('trying.json'), { force: true }); } catch { /* nothing to undo */ } this.now = { path: this.builtIn }; } else this.now = { path: p || this.builtIn, version: p ? use : null };
    if (this.now.version) try { this.write('trying.json', JSON.stringify({ version: use })); } catch { this.now = { path: this.builtIn }; }
    return this.now.path;
  }
  started() { if (this.now?.version) fs.rmSync(this.file('trying.json'), { force: true }); return this.state(); }
  state() { return { program: this.version, using: this.now?.version || null, next: this.json('use.json')?.version || null, kept: this.kept(), failed: this.failed }; }
  async get(url, max) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
    try {
      const r = await this.fetch(url, { cache: 'no-store', credentials: 'omit', redirect: 'error', signal: stop.signal });
      if (r.status === 403 || r.status === 429) throw Error('GitHub answers only a limited number of questions per hour for one network. Try again later, or open the download page'); if (!r.ok) throw Error('HTTP ' + r.status);
      const b = Buffer.from(await r.arrayBuffer()); if (b.length > max) throw Error('The file is too large'); return b;
    } catch (e) { throw Error(stop.signal.aborted ? 'no answer from GitHub' : e.message); } finally { clearTimeout(timer); }
  }
  async plan(v) { // what the new version says about itself: update.json, written by dev/sync.js
    const j = JSON.parse((await this.get(this.raw + 'v' + v + '/update.json', 20000)).toString('utf8'));
    if (j.version !== v || !/^[0-9a-f]{64}$/.test(j.page?.sha256) || !/^[0-9a-f]{64}$/.test(j.core)) throw Error('The description of the new version is damaged'); return j;
  }
  async check() {
    const all = JSON.parse((await this.get(this.api, 8e6)).toString('utf8')); if (!Array.isArray(all)) throw Error('GitHub gave no list of versions');
    const list = all.filter(r => !r.draft && !r.prerelease && VERSION.test(String(r.tag_name).slice(1))).map(r => {
      const version = r.tag_name.slice(1), a = (r.assets || []).find(x => x.name === ASSET[this.machine]);
      return { version, date: String(r.published_at || '').slice(0, 10), notes: String(r.body || '').slice(0, 6000), page: `https://github.com/${REPO}/releases/tag/v${version}`, file: a ? `https://github.com/${REPO}/releases/download/v${version}/${a.name}` : null, mb: a ? Math.round(a.size / 1e6) : null };
    }).sort((a, b) => newer(a.version, b.version) ? -1 : 1);
    if (!list.length) throw Error('GitHub gave no list of versions');
    const top = list[0], now = this.now?.version || this.version, out = { ...this.state(), latest: top, isNew: newer(top.version, now), quick: false, older: list.slice(1) };
    if (out.isNew) try { const j = await this.plan(top.version); out.quick = j.core === this.core; out.kb = Math.round(j.page.bytes / 1000); } catch { /* the full download is offered */ }
    return out;
  }
  async quick(v) {
    if (!VERSION.test(v) || !newer(v, this.version)) throw Error('Unknown version');
    if (!this.page(v)) {
      const j = await this.plan(v); if (j.core !== this.core) throw Error('This version needs the full download');
      const b = await this.get(this.raw + 'v' + v + '/viewer.html', 2e7); if (sha(b) !== j.page.sha256) throw Error('The download does not match the published checksum, so it was not used. Try again in a few minutes');
      this.write(v + '/viewer.html', b); this.write(v + '/info.json', JSON.stringify({ version: v, core: j.core, sha256: j.page.sha256, got: new Date().toISOString() }));
      for (const old of this.kept().filter(x => x !== this.now?.version && x !== v).slice(KEEP - 1)) fs.rmSync(this.file(old), { recursive: true, force: true });
    }
    return this.use(v);
  }
  use(v) { // from the next start on; null: the installed version
    if (v == null) fs.rmSync(this.file('use.json'), { force: true }); else { if (!this.page(v)) throw Error('This version is not on this computer'); this.write('use.json', JSON.stringify({ version: v })); }
    fs.rmSync(this.file('trying.json'), { force: true }); this.failed = null; return this.state();
  }
}
module.exports = { Updates, coreOf, newer, CORE };
