// Stimulus tables, trial alignment and data checks. Pure functions, shared by the app and the Node tests (2.4).
function znCsvRows(text) {
  // quoted cells; comma, semicolon or tab, whichever the first line uses most
  text = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const first = text.split('\n').find(l => l.trim()) || '',
    sep = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;else if (c === undefined) q = false, i--;
      else cell += c;
    } else if (c === '"' && !cell.trim()) {
      q = true;
      cell = '';
    } else if (c === sep || c === '\n' || c === undefined) {
      row.push(cell.trim());
      cell = '';
      if (c !== sep) {
        if (row.some(v => v)) rows.push(row);
        row = [];
      }
    } else cell += c;
  }
  return rows;
}
// Turn a table of stimuli into time points. times: seconds of every frame from the first one, or null.
// A stimulus covers the frames recorded from its onset up to (not including) its offset, and always at least one.
// A table can hold both times and frame numbers. If they disagree here (another frame rate, or one of them was edited),
// neither is chosen silently: the error carries both readings (.times, .frames) for the user to choose from.
function znParseStimuli(text, times, nt, use) {
  const rows = znCsvRows(text);
  if (rows.length < 2) throw Error('The table needs a header line and at least one stimulus.');
  const head = rows[0].map(h => h.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
  const inFrames = h => /\b(frames?|time points?|timepoints?|index)\b/.test(h);
  const col = (re, fr) => head.findIndex(h => re.test(h) && (fr === undefined || inFrames(h) === fr));
  const set = fr => ({
    fr,
    on: col(/^(on|onset|start|begin|time)\b/, fr),
    off: col(/^(off|offset|end|stop)\b/, fr),
    dur: col(/^(duration|dur|length)\b/, fr)
  });
  const T = set(false), F = set(true), ends = c => c.off >= 0 || c.dur >= 0;
  const name = col(/^(stimulus|stim|name|label|odou?r|condition|drug|compound|event)\b/),
    conc = col(/^(conc|concentration|dose|dilution|intensity|level)\b/),
    trial = col(/^(trial|repeat|rep|replicate)\b/);
  if (T.on < 0 && F.on < 0) throw Error('No onset column. Name the first column onset_s (seconds) or onset_frame (time points).');
  if (T.on < 0 && ends(T) && !ends(F) || F.on < 0 && ends(F) && !ends(T)) throw Error('Onset, offset and duration must use the same unit.');
  const num = (r, k, line) => {
    if (k < 0 || r[k] === undefined || r[k] === '') return NaN;
    const v = Number(r[k]);
    if (!Number.isFinite(v)) throw Error('Line ' + line + ': "' + r[k] + '" is not a number.');
    return v;
  };
  const read = c => {
    if (!c.fr && !times) throw Error('This recording has no frame times. Enter the seconds per frame first, or give onset_frame and offset_frame.');
    if (!c.fr && [c.on, c.off, c.dur].some(k => k >= 0 && /\b(ms|msec|milliseconds?|min|mins|minutes?|h|hours?)\b/.test(head[k]))) throw Error('Give the times in seconds.');
    const out = rows.slice(1).map((r, i) => {
      const line = i + 2, a = num(r, c.on, line);
      let b = num(r, c.off, line);
      const d = num(r, c.dur, line);
      if (!Number.isFinite(a)) throw Error('Line ' + line + ': no onset.');
      let A, B;
      if (c.fr) {
        A = Math.round(a) - 1;
        B = Number.isFinite(b) ? Math.round(b) - 1 : Number.isFinite(d) ? A + Math.max(1, Math.round(d)) - 1 : A;
      } else {
        if (!Number.isFinite(b) && Number.isFinite(d)) b = a + d;
        [A, B] = znSecondsToFrames(a, b, times);
      }
      if (A < 0 || A >= nt) throw Error('Line ' + line + ': the onset is outside the recording.');
      if (Number.isFinite(b) && (c.fr ? B < A : b < a)) throw Error('Line ' + line + ': the offset is before the onset.');
      return {
        a: A,
        b: Math.min(nt - 1, Math.max(A, B)),
        name: name >= 0 && r[name] || 'Stimulus',
        conc: conc >= 0 && r[conc] || '',
        trial: trial >= 0 && r[trial] || '',
        sec: c.fr ? null : [a, b]
      };
    });
    return out;
  };
  const done = l => znCheckStimuli(l.map(({ sec, ...s }) => s));
  if (T.on < 0 || F.on < 0) return done(read(T.on < 0 ? F : T));
  if (use) return done(read(use === 'frames' ? F : T));
  if (!times) throw Object.assign(Error('This table holds times and frame numbers, but this recording has no frame times to compare them with. Its frame numbers are only right if both recordings have the same frame rate.'), {
    frames: () => done(read(F))
  });
  const get = c => { try { return read(c); } catch (e) { return e; } }, t = get(T), f = get(F), ok = Array.isArray;
  if (!ok(t) && !ok(f)) throw t;
  // written times are rounded, so frame numbers win when they mean the same moment within that rounding
  const step = times.length > 1 ? (times.at(-1) - times[0]) / (times.length - 1) : 0,
    tol = Math.min(0.006, step / 2),
    end = b => b + 1 < times.length ? times[b + 1] : times.at(-1) + step;
  const same = ok(t) && ok(f) && t.every((s, i) => {
    const g = f[i], bothEnd = ends(T) && ends(F);
    return (s.a === g.a || Math.abs(times[g.a] - s.sec[0]) <= tol) && (!bothEnd || s.b === g.b || Number.isFinite(s.sec[1]) && Math.abs(end(g.b) - s.sec[1]) <= tol);
  });
  if (same) return done(ends(F) || !ends(T) ? f : t);
  throw Object.assign(Error('The times and the frame numbers in this table mean different moments in this recording. This happens when the table comes from a recording with another frame rate, or when only one of them was edited.'), {
    times: ok(t) ? () => done(t) : null,
    frames: ok(f) ? () => done(f) : null
  });
}
function znSecondsToFrames(on, off, times) {
  // a stimulus starts at the first frame recorded at or after its onset and ends with the last frame recorded before its offset
  const e = 1e-6;
  let a = times.findIndex(t => t >= on - e);
  if (on < -e) a = -1;
  let b = a;
  if (Number.isFinite(off)) while (b >= 0 && b + 1 < times.length && times[b + 1] < off - e) b++;
  return [a, b];
}
function znCheckStimuli(list) {
  const s = list.slice().sort((p, q) => p.a - q.a);
  for (let i = 1; i < s.length; i++) if (s[i].a <= s[i - 1].b) throw Error('Stimuli ' + i + ' and ' + (i + 1) + ' overlap. One stimulus must end before the next begins.');
  return s;
}
const znStimLabel=s=>s.name+(s.conc?' '+s.conc:'');

/* ---------- repeated trials ---------- */
// Every trial becomes dF/F0 with the F0 of its own baseline, on a common time axis with 0 at the onset. Values between
// two frames are interpolated linearly; nothing is extrapolated, so a grid point outside a trial stays blank there.
function znAlign(values, times, events, o = {}) {
  // Every trial becomes dF/F0 with the F0 of its own baseline, on a common time axis with 0 at the onset.
  const T = i => times ? times[i] : i, n = values.length, steps = [];
  for (let i = 1; i < n; i++) if (T(i) > T(i - 1)) steps.push(T(i) - T(i - 1));
  // step of the common axis: the median time between frames
  steps.sort((p, q) => p - q);
  const dt = o.dt || steps[steps.length >> 1] || 1, use = events.filter(e => e.base.length && e.response.length);
  if (!use.length) return { time: [], trials: [], dt };
  const before = Math.max(...use.map(e => T(e.a) - T(e.base[0]))),
    after = Math.max(...use.map(e => T(e.response.at(-1)) - T(e.a)));
  const k0 = -Math.floor(before / dt + 1e-6), k1 = Math.floor(after / dt + 1e-6), time = [];
  for (let k = k0; k <= k1; k++) time.push(+(k * dt).toPrecision(12));
  const trials = use.map(e => {
    // F0 of this trial only
    const base = e.base.map(i => values[i]),
      f0 = base.every(Number.isFinite) ? base.reduce((s, v) => s + v, 0) / base.length : NaN;
    const lo = e.base[0], hi = e.response.at(-1);
    let i = lo;
    const y = time.map(x => {
      const t = T(e.a) + x, eps = dt * 1e-6;
      if (!(f0 > 0) || t < T(lo) - eps || t > T(hi) + eps) return NaN;
      while (i < hi && T(i + 1) <= t + eps) i++;
      // linear interpolation between the two frames around t; nothing is extrapolated
      const v = i >= hi || Math.abs(T(i) - t) <= eps ? values[i] : values[i] + (values[i + 1] - values[i]) * (t - T(i)) / (T(i + 1) - T(i));
      return 100 * (v - f0) / f0;
    });
    return { event: e, f0, y };
  });
  return { time, trials, dt };
}
function znMeanSem(curves) {
  // at every point: mean, standard error (sample SD / sqrt n) and how many curves have a value
  const m = curves[0]?.length || 0, mean = [], sem = [], n = [];
  for (let k = 0; k < m; k++) {
    // SEM = sample SD / sqrt(n), n = trials that have a value at this time
    const v = curves.map(c => c[k]).filter(Number.isFinite),
      a = v.length ? v.reduce((s, x) => s + x, 0) / v.length : NaN;
    mean.push(a);
    n.push(v.length);
    sem.push(v.length > 1 ? Math.sqrt(v.reduce((s, x) => s + (x - a) ** 2, 0) / (v.length - 1) / v.length) : NaN);
  }
  return { mean, sem, n };
}

/* ---------- data checks: they only warn ---------- */
const ZN_QC={base:3,f0:0.1,drift:0.2,sat:0.01};
function znTraceChecks({ raw, corrected, events, base, rest, trend }) {
  const out = [],
    mean = (a, ids) => {
      const v = ids.map(i => a[i]).filter(Number.isFinite);
      return v.length ? v.reduce((s, x) => s + x, 0) / v.length : NaN;
    };
  // F0 after background subtraction below 10 % of the raw value: dF/F0 becomes unreliable
  const ids = events.length ? events.flatMap(e => e.base) : base, r0 = mean(raw, ids), f0 = mean(corrected, ids);
  if (ids.length && r0 > 0) {
    if (!(f0 > 0)) out.push({ kind: 'f0', value: f0 / r0 });
    else if (f0 / r0 < ZN_QC.f0) out.push({ kind: 'f0', value: f0 / r0 });
  }
  if (events.length && !trend && rest.length >= 9 && f0 > 0) {
    // drift: median of the last third of the resting frames minus that of the first third, relative to F0
    const k = Math.floor(rest.length / 3),
      med = a => {
        const v = a.map(i => corrected[i]).filter(Number.isFinite).sort((p, q) => p - q);
        return v.length ? (v[v.length - 1 >> 1] + v[v.length >> 1]) / 2 : NaN;
      };
    const d = (med(rest.slice(-k)) - med(rest.slice(0, k))) / f0;
    if (Math.abs(d) > ZN_QC.drift) out.push({ kind: 'drift', value: d });
  }
  return out;
}
// A detector or file format tops out at 2^k - 1. Pixels exactly at such a value, when it is also the largest in the plane, are taken as saturated.
function znSaturated(plane, indices) {
  // share of the region's pixels at a detector limit (2^k - 1) that is also the largest value of the picture
  let top = -Infinity;
  for (let i = 0; i < plane.length; i++) if (plane[i] > top) top = plane[i];
  if (![255, 1023, 4095, 16383, 65535].includes(top)) return { top, fraction: 0 };
  let n = 0;
  for (const i of indices) if (plane[i] === top) n++;
  return { top, fraction: indices.length ? n / indices.length : 0 };
}
if(typeof module!=='undefined')module.exports={znCsvRows,znParseStimuli,znSecondsToFrames,znCheckStimuli,znStimLabel,znAlign,znMeanSem,znTraceChecks,znSaturated};
