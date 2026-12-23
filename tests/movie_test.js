// MP4 against the uncompressed AVI of the same frames (needs ffmpeg): node tests/movie_test.js COPY_OF_A_MOVIE [app executable] [folder to keep the files]
const { _electron: electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync: run } = require('child_process');
const f = path.resolve(process.argv[2]), exe = process.argv[3] && process.argv[3] !== '-' ? process.argv[3] : null, keep = process.argv[4]; let bad = 0; const ok = (n, t, d = '') => { console.log((t ? 'ok ' : 'FAIL ') + n + (d ? ' — ' + d : '')); if (!t) bad++; };
(async () => {
  const dir = keep ? path.resolve(keep) : fs.mkdtempSync(path.join(os.tmpdir(), 'zn-mov-')); fs.mkdirSync(dir, { recursive: true }); const set = fs.mkdtempSync(path.join(os.tmpdir(), 'zn-set-'));
  const app = await electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [path.resolve(__dirname, '..')]), '--user-data-dir=' + set, f] });
  try {
    const p = await app.firstWindow(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.waitForFunction(() => typeof S !== 'undefined' && S.h && S.planes?.[0]);
    await app.evaluate(({ dialog }, d) => { dialog.showSaveDialog = async (w, o) => ({ canceled: false, filePath: d + '/m.' + o.filters[0].extensions[0] }); }, dir);
    await p.evaluate(() => mvDialog()); ok('MP4 is offered', await p.evaluate(() => $('#mvComp').value === 'mp4')); await p.keyboard.press('Escape');
    const n = await p.evaluate(async () => { PC.t0 = 0; PC.t1 = Math.min(S.h.nt, 40) - 1; const o = { axis: 't', fps: 7.5, zoom: 2, bar: 'label', times: pcFileTimes(S.h)?.t, stamp: 1 }; await mvExport({ ...o, jpeg: false }); await mvExport({ ...o, jpeg: false, mp4: true }); return PC.t1 + 1; });
    const info = JSON.parse(run('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', dir + '/m.mp4'])).streams[0];
    ok('H.264, every frame, right speed', info.codec_name === 'h264' && +info.nb_read_frames === n && info.avg_frame_rate === '15/2', `${info.width}×${info.height}, ${info.nb_read_frames} frames, ${info.avg_frame_rate} per second, color ${info.color_space}/${info.color_transfer}`);
    const raw = x => run('ffmpeg', ['-v', 'error', '-i', dir + '/' + x, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 2 ** 31 - 1 }), a = raw('m.avi'), b = raw('m.mp4'); let s = 0, ad = 0; const m = Math.min(a.length, b.length); for (let i = 0; i < m; i++) { const d = b[i] - a[i]; s += d; ad += Math.abs(d); }
    ok('same picture as the uncompressed movie', a.length === b.length && Math.abs(s / m) < 2 && ad / m < 6, `mean difference ${(s / m).toFixed(2)}, mean absolute difference ${(ad / m).toFixed(2)} of 255; ${(fs.statSync(dir + '/m.avi').size / 1e6).toFixed(1)} MB AVI, ${(fs.statSync(dir + '/m.mp4').size / 1e6).toFixed(1)} MB MP4`);
    ok('record names the format', /Format: MP4, H\.264/.test(fs.readFileSync(dir + '/m_processing.txt', 'utf8'))); ok('no page errors', !errs.length, errs.join(' / '));
  } finally { await app.close(); fs.rmSync(set, { recursive: true, force: true }); if (!keep) fs.rmSync(dir, { recursive: true, force: true }); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e.message); process.exit(2); });
