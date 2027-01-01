// Add-ons from the network (main process). Nothing here runs by itself: the user asks for a list, an add-on, a link or a large file.
// Every answer is only text or data. An add-on is shown and run by the page, in a closed worker; what is downloaded is never started here.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const LIST = 'https://raw.githubusercontent.com/shenxicao/zn-viewer/main/addons/', OPEN = 'https://raw.githubusercontent.com/shenxicao/zn-viewer/community/', CODE = 400000, INDEX = 4e6;
const ID = /^[a-z0-9][a-z0-9-]{1,40}$/, SHA = /^[0-9a-f]{64}$/, PART = /^[\w.-]{1,100}$/;
const HOSTS = ['github.com', 'raw.githubusercontent.com', 'huggingface.co', 'zenodo.org']; // where large files of an add-on may come from
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const isAddon = t => /\/\*\s*ZN-ADDON\s*\{/.test(t);

// What a pasted address means. Only GitHub, because there everybody can see the code, who wrote it and what it was before.
function place(text) {
  let u; const s = String(text ?? '').trim(), bad = () => Error('Paste the address of an add-on file, a repository or a gist on GitHub, such as https://github.com/name/repository');
  try { u = new URL(/^[\w-]+\/[\w.-]+$/.test(s) ? 'https://github.com/' + s : /^(www\.)?(github|gist\.github)\.com\//.test(s) ? 'https://' + s : s); } catch { throw bad(); }
  if (u.protocol !== 'https:' || u.username || u.port) throw bad();
  let p; try { p = u.pathname.split('/').filter(Boolean).map(decodeURIComponent); } catch { throw bad(); }
  const host = u.hostname.replace(/^www\./, ''), file = a => a.length && a.every(x => x !== '.' && x !== '..' && /^[^\\/?#\x00-\x1f]+$/.test(x)) && /\.js$/i.test(a.at(-1));
  if (host === 'gist.github.com' && p.length === 2 && PART.test(p[0]) && /^[0-9a-f]{20,40}$/.test(p[1])) return { kind: 'gist', owner: p[0], id: p[1] };
  if (host === 'github.com' && p.length >= 2 && PART.test(p[0]) && PART.test(p[1])) {
    const at = { owner: p[0], repo: p[1].replace(/\.git$/, '') };
    if (p.length === 2) return { kind: 'repo', ...at, ref: 'HEAD' };
    if (p[2] === 'tree' && p.length >= 4 && PART.test(p[3])) return { kind: 'repo', ...at, ref: p[3], under: p.slice(4).join('/') };
    if (['blob', 'raw'].includes(p[2]) && PART.test(p[3] || '') && file(p.slice(4))) return { kind: 'file', ...at, ref: p[3], file: p.slice(4).join('/') };
  }
  if (host === 'raw.githubusercontent.com' && PART.test(p[0] || '') && PART.test(p[1] || '')) {
    const r = p[2] === 'refs' && p[3] === 'heads' ? p.slice(4) : p.slice(2); if (PART.test(r[0] || '') && file(r.slice(1))) return { kind: 'file', owner: p[0], repo: p[1], ref: r[0], file: r.slice(1).join('/') };
  }
  throw bad();
}
const enc = p => p.split('/').map(encodeURIComponent).join('/');
const rawOf = w => w.kind === 'gist' ? `https://gist.githubusercontent.com/${w.owner}/${w.id}/raw` : `https://raw.githubusercontent.com/${w.owner}/${w.repo}/${w.ref}/${enc(w.file)}`;
const pageOf = w => w.kind === 'gist' ? `https://gist.github.com/${w.owner}/${w.id}` : `https://github.com/${w.owner}/${w.repo}/blob/${w.ref}/${enc(w.file)}`;

class AddonWeb {
  // base: a folder of the test server, for the list; web: a test server that stands in for every other address
  constructor({ dir, root, fetch, base = '', web = '', bundled = false }) { Object.assign(this, { dir, root, fetch, base: base || LIST, web, bundled, stop: null }); }
  async get(url, max, o = {}) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
    try {
      const r = await this.fetch(this.web && !url.startsWith(this.base) ? url.replace('https://', this.web + '/') : url, { cache: 'no-store', credentials: 'omit', redirect: o.follow ? 'follow' : 'error', headers: { 'User-Agent': 'ZN-Viewer' }, signal: stop.signal });
      if (r.status === 404) throw Error(o.missing || 'There is nothing at this address');
      if (r.status === 403 || r.status === 429) throw Error('GitHub is asked too often from this network. Try again in an hour, or paste the address of the .js file itself');
      if (!r.ok) throw Error('HTTP ' + r.status); if (+r.headers.get('content-length') > max) throw Error('The file is too large');
      const b = Buffer.from(await r.arrayBuffer()); if (b.length > max) throw Error('The file is too large'); return b;
    } catch (e) { throw Error(stop.signal.aborted ? 'no answer from GitHub' : e.message); } finally { clearTimeout(timer); }
  }
  // the list (id null) or one listed add-on; mine: the copy that came with this version
  async listed(id, mine) {
    if (id != null && !ID.test(id)) throw Error('Unknown add-on');
    const name = id == null ? 'index.json' : id + '.js', own = async () => { const b = await fs.promises.readFile(path.join(this.root, 'addons', name)); return { text: b.toString('utf8'), sha256: sha(b), bundled: true }; };
    if (mine === true) return own();
    if (this.bundled) try { return { ...await own(), preview: true }; } catch { /* a preview brings add-ons that are not on the list yet; anything else is read below */ }
    try { const b = await this.get(this.base + name, id == null ? INDEX : CODE); return { text: b.toString('utf8'), sha256: sha(b) }; }
    catch (e) { try { return await own(); } catch { throw e; } }
  }
  // the list "Community, not reviewed" (id null) or one add-on of it: on a branch of its own, never part of the program
  async open(id) {
    if (id != null && !ID.test(id)) throw Error('Unknown add-on');
    try { const b = await this.get(OPEN + (id == null ? 'community.json' : id + '.js'), id == null ? INDEX : CODE, { missing: 'none' }); return { text: b.toString('utf8'), sha256: sha(b) }; }
    catch (e) { if (e.message !== 'none') throw e; if (id == null) return { text: '{"addons":[]}', sha256: '' }; throw Error('This add-on is not on the list any more'); }
  }
  // the add-ons at a pasted address: [{ text, sha256, link }]
  async link(text) {
    const w = place(text), one = async x => { const b = await this.get(rawOf(x), CODE, { missing: 'There is no such file. Check the address; a private repository cannot be read' }), t = b.toString('utf8'); return isAddon(t) ? { text: t, sha256: sha(b), link: pageOf(x) } : null; };
    if (w.kind !== 'repo') { const a = await one(w); if (!a) throw Error('This file is not a ZN Viewer add-on'); return [a]; }
    const tree = JSON.parse((await this.get(`https://api.github.com/repos/${w.owner}/${w.repo}/git/trees/${w.ref}?recursive=1`, 2e7, { missing: 'There is no such repository, or it is private' })).toString('utf8'));
    const files = (Array.isArray(tree.tree) ? tree.tree : []).filter(f => f.type === 'blob' && typeof f.path === 'string' && /\.js$/i.test(f.path) && f.size <= CODE && !/(^|\/)(node_modules|dist|build|tests?|\..*)\//.test(f.path) && (!w.under || f.path.startsWith(w.under + '/')))
      .sort((a, b) => /addon/i.test(b.path) - /addon/i.test(a.path) || (a.path < b.path ? -1 : 1)).slice(0, 40);
    const out = []; for (let i = 0; i < files.length; i += 8) out.push(...(await Promise.all(files.slice(i, i + 8).map(f => one({ kind: 'file', owner: w.owner, repo: w.repo, ref: w.ref, file: f.path }).catch(() => null)))).filter(Boolean));
    if (!out.length) throw Error('No ZN Viewer add-on was found in this repository'); return out;
  }
  /* ---- large files that an add-on names in its header, kept by their checksum ---- */
  at(s) { if (!SHA.test(s)) throw Error('Unknown file'); return path.join(this.dir, s); }
  async have(list) { const out = []; for (const f of list) { const st = await fs.promises.stat(this.at(f.sha256)).catch(() => null); out.push(!!st && st.size === f.bytes); } return out; }
  async load(f, tell = () => {}) {
    const to = this.at(f.sha256), u = new URL(f.url), part = to + '.partial'; if (u.protocol !== 'https:' || !HOSTS.includes(u.hostname) || !Number.isSafeInteger(f.bytes) || f.bytes < 1 || f.bytes > 1.5e9) throw Error('Address not allowed');
    if (this.stop) throw Error('Another file is being downloaded'); const stop = this.stop = new AbortController(); let timer, out; const wait = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(Error('slow')), 60000); };
    try {
      await fs.promises.mkdir(this.dir, { recursive: true }); wait();
      const r = await this.fetch(this.web ? f.url.replace('https://', this.web + '/') : f.url, { cache: 'no-store', credentials: 'omit', redirect: 'follow', headers: { 'User-Agent': 'ZN-Viewer' }, signal: stop.signal }); if (!r.ok) throw Error('The server answered ' + r.status);
      const h = crypto.createHash('sha256'), read = r.body.getReader(); let got = 0, last = 0; out = await fs.promises.open(part, 'w');
      for (;;) { const { done, value } = await read.read(); if (done) break; wait(); got += value.length; if (got > f.bytes) throw Error('The file is larger than the add-on says, so it was not kept'); h.update(value); await out.write(value); if (Date.now() - last > 150) { last = Date.now(); tell(got, f.bytes); } }
      await out.close(); out = null; if (got !== f.bytes || h.digest('hex') !== f.sha256) throw Error('The file does not match its checksum, so it was not kept');
      await fs.promises.rename(part, to); return true;
    } catch (e) { stop.abort(); throw Error(this.ended ? 'Stopped' : stop.signal.reason?.message === 'slow' ? 'The download came to a halt. Try again' : e.message); }
    finally { clearTimeout(timer); await out?.close().catch(() => {}); await fs.promises.rm(part, { force: true }).catch(() => {}); this.stop = null; this.ended = false; }
  }
  async take(f, from) { // the user has the file already, for example from a colleague
    const st = await fs.promises.stat(from); if (!st.isFile() || st.size !== f.bytes) throw Error('This is not the file: it has another size'); const to = this.at(f.sha256), part = to + '.taken'; await fs.promises.mkdir(this.dir, { recursive: true });
    try { await fs.promises.copyFile(from, part); if (sha(await fs.promises.readFile(part)) !== f.sha256) throw Error('This is not the file: its checksum is another one'); await fs.promises.rename(part, to); return true; } finally { await fs.promises.rm(part, { force: true }); }
  }
  end() { if (this.stop) { this.ended = true; this.stop.abort(); } }
  async read(f) { const b = await fs.promises.readFile(this.at(f.sha256)); if (b.length !== f.bytes || sha(b) !== f.sha256) { await fs.promises.rm(this.at(f.sha256), { force: true }); throw Error('The file was changed or damaged and has to be downloaded again'); } return b; }
  async keep(list) { for (const n of await fs.promises.readdir(this.dir).catch(() => [])) if (SHA.test(n) && !list.includes(n)) await fs.promises.rm(path.join(this.dir, n), { force: true }); return true; } // files of removed add-ons go
}
module.exports = { AddonWeb, place, HOSTS };
