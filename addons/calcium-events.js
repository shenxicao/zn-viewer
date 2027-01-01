/* ZN-ADDON
{
  "id": "calcium-events",
  "name": "Spontaneous calcium events",
  "version": "1.1.3",
  "api": 1,
  "purpose": "Finds calcium events in the curve of each region without a stimulus: number, rate, amplitude, duration and area.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "keywords": ["spontaneous", "calcium", "event", "events", "transient", "transients", "frequency", "rate", "peak", "detect", "activity", "firing", "neuron", "amplitude", "duration"],
  "references": [
    "Dong C, Madar AD, Sheffield MEJ (2021) Nat Commun 12:2977 (sliding 8th percentile, start at 2 SD and end at 0.5 SD, comparison with negative events). doi:10.1038/s41467-021-23260-3",
    "Dombeck DA, Harvey CD, Tian L, Looger LL, Tank DW (2010) Nat Neurosci 13:1433-1440. doi:10.1038/nn.2648"
  ],
  "method": [
    "F0 is the 8th percentile of the curve in a moving window; dF/F0 = 100 (F - F0) / F0, with its median as zero.",
    "The noise SD comes from the values below zero, which events do not reach (1.4826 x their median distance).",
    "An event starts above the start level x SD and lasts until the curve falls below the end level x SD. The same rule on the inverted curve counts false events."
  ],
  "tested": "Every event and summary value against a separate NumPy version, and events of known time and size on computed curves",
  "checked": "independent",
  "needs": { "pixels": "none", "traces": true, "channels": 1, "regions": 1 },
  "inputs": [
    { "key": "ch", "label": "Channel", "type": "channel", "default": 0 },
    { "key": "window", "label": "Baseline window (s; frames if no times)", "type": "number", "slider": [2,120], "more": true, "default": 20, "min": 1, "max": 100000, "step": 1, "help": "F0 at each moment is the 8th percentile of the curve in this window around it. Make it several times longer than your longest event." },
    { "key": "level", "label": "Sensitivity", "type": "choice", "options": ["Balanced (3 SD, 3 frames)", "Sensitive (3 SD, 2 frames)", "Strict (4 SD, 3 frames)", "Typed values"], "default": "Balanced (3 SD, 3 frames)", "help": "How far above the noise an event must rise, and for how many frames. Sensitive finds more weak events and marks more noise; Strict does the opposite. Use the same choice for all recordings you compare." },
    { "key": "start", "label": "Event starts above (x noise SD)", "type": "number", "slider": [1,10], "ends": ["More events","Fewer events"], "default": 3, "min": 1, "max": 50, "step": 0.5, "when": { "key": "level", "is": "Typed values" } },
    { "key": "end", "label": "Event ends below (x noise SD)", "type": "number", "slider": [0,5], "default": 0.5, "min": 0, "max": 50, "step": 0.1, "when": { "key": "level", "is": "Typed values" } },
    { "key": "frames", "label": "Shortest event (frames)", "type": "number", "slider": [1,20], "default": 3, "min": 1, "max": 10000, "step": 1, "when": { "key": "level", "is": "Typed values" } },
    { "key": "gap", "label": "Longest gap (frames)", "type": "number", "more": true, "default": 3, "min": 1, "max": 10000, "step": 1, "help": "Missing frames or a break in the recording. A longer one cuts the curve: no event is followed across it, and that time is not part of the rate." },
    { "key": "rest", "label": "Leave out stimulus and response times", "type": "check", "default": true, "help": "Nothing is counted during a stimulus or its response window, and that time is not part of the rate. An event that runs into a stimulus is cut there." }
  ]
}
*/
// Percentile of a sorted list, linear between neighbours (as in NumPy).
function rank(s, p) {
  const k = (s.length - 1) * p / 100, i = Math.floor(k);
  return s[i] + (k - i) * (s[Math.min(s.length - 1, i + 1)] - s[i]);
}
const median = v => v.length ? rank(Float64Array.from(v).sort(), 50) : NaN;
// 8th percentile of all values within half a window before and after each moment.
function baseline(t, F, window) {
  const s = [],
    out = new Float64Array(F.length),
    find = v => {
      let a = 0, b = s.length;
      while (a < b) {
        const m = a + b >> 1;
        if (s[m] < v) a = m + 1;
        else b = m;
      }
      return a;
    },
    e = 1e-9 * window;
  // s holds the values inside the moving window, always sorted, so that the percentile can be read off
  let a = 0, b = 0;
  for (let i = 0; i < F.length; i++) {
    while (b < F.length && t[b] <= t[i] + window / 2 + e) {
      s.splice(find(F[b]), 0, F[b]);
      b++;
    }
    while (t[a] < t[i] - window / 2 - e) {
      s.splice(find(F[a]), 1);
      a++;
    }
    out[i] = rank(s, 8);
  }
  return out;
}
// true at i when the step from i - 1 to i is a pause: longer than max times the usual step just before and just after it.
// Comparing with both sides lets the frame rate change during a recording.
function pauses(t, max) {
  const step = t.slice(1).map((v, i) => v - t[i]);
  return t.map((_, i) => {
    if (!i) return false;
    const a = median(step.slice(Math.max(0, i - 6), i - 1)),
      b = median(step.slice(i, i + 5)),
      m = Math.max(a || 0, b || 0);
    return m > 0 && step[i - 1] > max * m * (1 + 1e-6);
  });
}
// Stretches of the curve without a pause or a left-out time: [first, last, why it ends].
function stretches(gap, skip) {
  const out = [];
  for (let i = 0; i < gap.length; i++) {
    if (skip[i]) continue;
    let j = i;
    while (j + 1 < gap.length && !gap[j + 1] && !skip[j + 1]) j++;
    out.push([i, j, j + 1 >= gap.length ? 'recording end' : gap[j + 1] ? 'gap' : 'stimulus']);
    i = j;
  }
  return out;
}
// From the first value above hi to the first one below lo, within each stretch. What is already above lo when a stretch
// begins has an unseen start and is not an event; it is counted in late if it is above hi there.
function find(d, parts, hi, lo, frames) {
  const out = [];
  let late = 0;
  for (const [first, last, why] of parts) {
    let i = first;
    if (d[i] > hi) late++;
    while (i <= last && d[i] > lo) i++;
    for (; i <= last; i++) {
      if (!(d[i] > hi)) continue;
      let j = i + 1;
      while (j <= last && !(d[j] < lo)) j++;
      if (Math.min(j, last + 1) - i >= frames) out.push({ a: i, b: Math.min(j, last), cut: j > last ? why : '' });
      i = j;
    }
  }
  return { list: out, late };
}
const LEVELS = { Balanced: [3, 3], Sensitive: [3, 2], Strict: [4, 3] };
function run(input) {
  const fixed = LEVELS[String(input.params.level).split(' ')[0]],
    q = fixed ? { ...input.params, start: fixed[0], end: 0.5, frames: fixed[1] } : input.params,
    { time, timeUnit, curves, stimuli } = input.traces,
    sec = timeUnit === 's',
    u = sec ? 's' : 'frames';
  const mine = curves.filter(c => c.channel === q.ch && !c.background);
  if (!mine.length) throw Error('Draw at least one region that is not background.');
  if (q.end > q.start) throw Error('An event must end below the value at which it starts.');
  const steps = [];
  for (let i = 1; i < time.length; i++) steps.push(time[i] - time[i - 1]);
  const dt = median(steps), out = new Uint8Array(time.length);
  if (!(dt > 0)) throw Error('The times of the frames are not usable.');
  if (q.rest) for (const s of stimuli) {
    for (let i = s.first; i <= s.last; i++) out[i] = 1;
    for (const i of s.response) out[i] = 1;
  }
  const sums = [], events = [], plots = [], dots = { x: [], y: [] };
  let dips = 0, total = 0, cuts = 0, late = 0, holes = 0;
  mine.forEach((c, k) => {
    const idx = [];
    c.corrected.forEach((v, i) => { if (Number.isFinite(v) && Number.isFinite(time[i])) idx.push(i); });
    const t = idx.map(i => time[i]), F = idx.map(i => c.corrected[i]), unit = sec ? 'per_min' : 'per_100_frames';
    const fail = why => sums.push([c.region, NaN, NaN, NaN, unit, NaN, NaN, NaN, NaN, NaN, NaN, NaN, NaN, why]);
    if (F.length < 10) {
      fail('Fewer than 10 usable frames');
      return;
    }
    const B = baseline(t, F, q.window);
    if (B.some(v => !(v > 0))) {
      fail('F0 is not above zero: check the background');
      return;
    }
    // Zero is the median; the noise SD comes from the values below it, which events do not reach.
    // dF/F0 (%) = 100 (F - F0) / F0; for a normal distribution SD = 1.4826 x the median distance from the center
    const raw = F.map((v, i) => 100 * (v - B[i]) / B[i]),
      zero = median(raw),
      d = raw.map(v => v - zero),
      sd = 1.4826 * median(d.filter(v => v < 0).map(v => -v));
    if (!(sd > 0)) {
      fail('No noise could be estimated');
      return;
    }
    // hysteresis: an event starts above start x SD and lasts until the curve falls below end x SD
    const gap = pauses(t, q.gap),
      skip = idx.map(i => out[i]),
      parts = stretches(gap, skip),
      one = find(d, parts, q.start * sd, q.end * sd, q.frames),
      up = one.list,
      down = find(d.map(v => -v), parts, q.start * sd, q.end * sd, q.frames).list,
      rows = [];
    // Time observed: every frame lasts until the next one; before a pause and at the end, as long as the frame before it.
    let seen = 0;
    t.forEach((v, i) => {
      if (!skip[i]) seen += i + 1 < t.length && !gap[i + 1] ? t[i + 1] - v : i && !gap[i] ? v - t[i - 1] : dt;
    });
    holes += gap.filter(Boolean).length;
    late += one.late;
    cuts += up.filter(e => e.cut).length;
    up.forEach((e, n) => {
      // peak, and area by the trapezoid rule
      let p = e.a, area = 0;
      for (let i = e.a; i <= e.b; i++) {
        if (d[i] > d[p]) p = i;
        if (i > e.a) area += (d[i] + d[i - 1]) / 2 * (t[i] - t[i - 1]);
      }
      rows.push([c.region, n + 1, t[e.a], t[p], t[e.b], u, d[p], t[e.b] - t[e.a], t[p] - t[e.a], area, e.cut || 'no']);
      dots.x.push(t[e.a]);
      dots.y.push(k + 1);
    });
    events.push(...rows);
    total += up.length;
    dips += down.length;
    const whole = rows.filter(r => r[10] === 'no'),
      avg = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : NaN;
    const why = down.length && down.length >= 0.2 * up.length ? 'Check: negative events are not rare here' : up.length ? 'ok' : 'No events';
    sums.push([c.region, up.length, seen, seen > 0 ? up.length * (sec ? 60 : 100) / seen : NaN, unit, avg(whole.map(r => r[6])), median(whole.map(r => r[6])), avg(whole.map(r => r[7])), avg(whole.map(r => r[9])), up.length - whole.length, sd, down.length, zero, why]);
    if (plots.length < 12) {
      const on = d.map(() => NaN);
      for (const e of up) for (let i = e.a; i <= e.b; i++) on[i] = d[i];
      const X = [], Y = [], E = [];
      t.forEach((v, i) => {
        if (gap[i]) {
          X.push((t[i - 1] + v) / 2);
          Y.push(NaN);
          E.push(NaN);
        }
        X.push(v);
        Y.push(d[i]);
        E.push(on[i]);
      });
      plots.push({
        title: c.region + ': ' + up.length + (up.length === 1 ? ' event' : ' events'),
        xLabel: 'Time (' + u + ')',
        yLabel: 'ΔF/F0 (%)',
        kind: 'line',
        series: [{ name: 'Curve', x: X, y: Y }, { name: 'Events', x: X, y: E }, { name: 'Start', x: [t[0], t[t.length - 1]], y: [q.start * sd, q.start * sd] }]
      });
    }
  });
  if (dots.x.length && mine.length > 1) plots.push({
    title: 'Start of every event',
    xLabel: 'Time (' + u + ')',
    yLabel: 'Region number in the table',
    kind: 'points',
    series: [{ name: 'Events', x: dots.x, y: dots.y }]
  });
  const last = time[time.length - 1] - time[0], n = out.reduce((a, b) => a + b, 0);
  return {
    used: [{ name: 'Event starts above (x noise SD)', value: q.start }, { name: 'Event ends below (x noise SD)', value: q.end }, { name: 'Shortest event (frames)', value: q.frames }, { name: 'Usual time between frames (' + u + ')', value: dt }, { name: 'Frames left out for stimuli', value: n }],
    notes: [total + ' events in ' + mine.length + (mine.length === 1 ? ' region' : ' regions') + '; ' + dips + ' negative events by the same rule. Real calcium events go up, so negative ones show how often noise or movement alone passes the threshold. If they are not rare, use a stricter setting or correct movement.', 'Method: F0 = 8th percentile in a sliding window; ΔF/F0 is set to zero at its median; noise SD = 1.4826 x median distance of the values below zero. In a region that is active most of the time the noise is overestimated and events are missed.', 'An event that begins before the last one has ended is counted as part of it. These are calcium events, not single spikes.', ...(cuts ? [cuts + ' events were cut by a stimulus, a gap or the end of the recording (column cut_by). They are counted but left out of the mean and median values, because their peak and end may be missing.'] : []), ...(late ? [late + ' times the curve was already high when a stretch began. The start was not seen, so this is not counted as an event.'] : []), ...(holes ? [holes + ' gaps longer than ' + q.gap + ' frames were found in the curves. No event is followed across them.'] : []), ...(last < 2 * q.window ? ['The recording is shorter than two baseline windows. Slow changes and events are hard to tell apart.'] : []), ...(sec ? [] : ['The file has no frame times, so times and rates are in frames.']), ...(mine.length > 12 ? ['Only the first 12 regions are plotted. The tables have all of them.'] : [])],
    tables: [{
      name: 'Summary',
      columns: ['region', 'events', 'time_observed_' + u, 'rate', 'rate_unit', 'mean_amplitude_pct', 'median_amplitude_pct', 'mean_duration_' + u, 'mean_area_pct_' + u, 'cut_events', 'noise_sd_pct', 'negative_events', 'zero_level_pct', 'status'],
      rows: sums
    }, {
      name: 'Events',
      columns: ['region', 'event', 'start', 'peak', 'end', 'time_unit', 'amplitude_pct', 'duration', 'time_to_peak', 'area_pct_time', 'cut_by'],
      rows: events
    }],
    plots
  };
}
// A flat curve of 100 with a ripple of +-1 and three square events of 50 %, 10 frames each.
function check() {
  const n = 600,
    time = Array.from({ length: n }, (_, i) => i / 10),
    y = time.map((_, i) => 100 + (i % 2 ? 1 : -1)),
    at = [100, 250, 420];
  for (const a of at) for (let i = a; i < a + 10; i++) y[i] = 150;
  const go = (stimuli, y2 = y, time2 = time) => run({
    params: { ch: 0, window: 20, level: 'Typed values', start: 5, end: 0.5, frames: 2, gap: 3, rest: true },
    traces: {
      time: time2,
      timeUnit: 's',
      stimuli,
      curves: [{ region: 'a', background: false, channel: 0, corrected: Float64Array.from(y2) }]
    }
  }).tables;
  // the second event reaches into a gap; the second half recorded at a fifth of the rate; a response of 300 right after the second event begins
  const g = go([], y.map((v, i) => i >= 255 && i < 300 ? NaN : v)),
    r = go([], y, time.map((v, i) => i < 300 ? v : 30 + (i - 300) / 2)),
    c = go([{ first: 255, last: 275, response: [] }], y.map((v, i) => i >= 255 && i < 275 ? 300 : v));
  const t = go([]), s = go([{ first: 245, last: 255, response: [256, 257] }]);
  return [{ name: 'Events', got: t[0].rows[0][1], expected: 3, tolerance: 0 }, { name: 'Negative events', got: t[0].rows[0][11], expected: 0, tolerance: 0 }, { name: 'Rate: 3 in 60 s', got: t[0].rows[0][3], expected: 3, tolerance: 1e-9 }, { name: 'Start of the second event (s)', got: t[1].rows[1][2], expected: 25, tolerance: 1e-9 }, {
    name: 'Amplitude above the median of 101: 49 of F0 = 99',
    got: t[1].rows[0][6],
    expected: 100 * 49 / 99,
    tolerance: 1e-6
  }, { name: 'Events when one falls into a stimulus', got: s[0].rows[0][1], expected: 2, tolerance: 0 }, { name: 'Duration of an event cut by a gap (s)', got: g[1].rows[1][7], expected: 0.4, tolerance: 1e-9 }, { name: 'Time observed without the gap (s)', got: g[0].rows[0][2], expected: 55.5, tolerance: 1e-9 }, { name: 'Time observed at two frame rates (s)', got: r[0].rows[0][2], expected: 180, tolerance: 1e-9 }, {
    name: 'Amplitude of an event cut by a stimulus',
    got: c[1].rows[1][6],
    expected: 100 * 49 / 99,
    tolerance: 1e-6
  }];
}
