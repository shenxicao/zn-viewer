// Runs every listed add-on in the real program on its sample: its own check(), and the same numbers as when it was listed. This is the test of the
// add-on interface: when it passes, a change of the program broke none of them.   node tests/addons_all.js [ID ...] [--save]
// --save: write the numbers down for new add-ons (tests/addon_numbers.json). Delete an entry first when a new version is meant to give others.
const fs = require('fs'), path = require('path'), { check } = require('../mcp.js'), root = path.join(__dirname, '..'), at = path.join(__dirname, 'addon_numbers.json');
const args = process.argv.slice(2), save = args.includes('--save'), only = args.filter(a => a[0] !== '-'), known = fs.existsSync(at) ? JSON.parse(fs.readFileSync(at)) : {}, list = JSON.parse(fs.readFileSync(root + '/addons/index.json')).addons.filter(a => !only.length || only.includes(a.id));
const same = /^(seconds|calculated_with)$/, only1 = t => ({ ...t, rows: t.rows.map(q => q.filter((_, i) => !same.test(t.columns[i]))) }); // these depend on the computer
const near = (a, b) => typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-3 * Math.max(1e-6, Math.abs(a), Math.abs(b)) : Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => near(x, b[i])) : a === b; // graphics cards differ a little
(async () => {
  let bad = 0; const todo = [...list], samples = JSON.parse(fs.readFileSync(root + '/examples/samples.json')), work = async () => {
    for (let a; a = todo.shift();) try {
      const s = samples.find(s => s.addon === a.id && /\.(tiff?|mp4)$/.test(s.file)), r = await check({ file: root + '/addons/' + a.id + '.js', sample: s?.file, params: s?.settings }); if (!r.ok) throw Error(r.failed_at + ': ' + r.error);
      const now = r.result ? r.result.tables.map(t => only1({ name: t.name, columns: t.columns, number_of_rows: t.number_of_rows, rows: t.rows })) : null, was = known[a.id]; if (save && !(a.id in known)) known[a.id] = now; else if (was === undefined) throw Error('no numbers written down yet; use --save');
      else if (now && (now.length !== was.length || now.some((t, i) => t.name !== was[i].name || !near(t.columns, was[i].columns) || t.number_of_rows !== was[i].number_of_rows || !near(t.rows, was[i].rows)))) throw Error('other numbers than before');
      console.log('ok', a.id, a.version, 'check ' + (r.check?.length || 'none') + (now ? ', sample ' + r.sample.name : ''));
    } catch (e) { bad++; console.log('FAILED', a.id, e.message); }
  }; await Promise.all([work(), work(), work(), work()]); if (save) fs.writeFileSync(at, JSON.stringify(Object.fromEntries(Object.entries(known).sort()), null, 1) + '\n'); process.exitCode = bad ? 1 : 0;
})();
