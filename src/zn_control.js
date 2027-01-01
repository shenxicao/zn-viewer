/* ================= response check: the same rule on times without a stimulus (2.8.7) ================= */
// A rule such as "2 frames above 3 SD" is also met now and then without any response, by noise that lasts several frames, slow changes or
// spontaneous activity. How often depends on the recording, so it is measured on the recording itself (znControlCheck in stats.js).
function ctlRun(w = RI.ch) { // the open image; needs measured regions
  const rois = RI.res.rois.filter(x => !x.r.bg && RI.rois.includes(x.r)), mark = RI.mark === 'off' ? 'up' : RI.mark, events = riEvents();
  if (!rois.length || !events.length) return null;
  return { ...znControlCheck(rois.map(x => riProcess(x, w, RI.matrixTrend).values), RI.res.times, events, riCodes(), { ...RI.latency, mark, shift: RI.delay }, { post: RI.post, delay: RI.delay, clear: RI.ctlWait ?? undefined }), regions: rois.length, stimuli: events.length, mark };
}
const ctlPct = v => Number.isFinite(v) ? (100 * v).toFixed(v > 0 && v < 0.1 ? 1 : 0) + ' %' : '—', ctlSpan = v => String(+v.toFixed(v < 10 ? 1 : 0));
function ctlWhy(c) { // too few windows: what is missing, in one or two sentences
  const u = c.shape?.seconds ? 's' : 'frames'; if (!c.shape) return 'No stimulus has enough rest before it for a baseline.';
  const more = Math.ceil((c.need - c.windows) * c.shape.length);
  return c.drifting && c.windows + c.drifting >= c.need ? `The brightness drifts too much in ${c.drifting} of ${c.windows + c.drifting} windows. Correct the trend under Corrections, then check again.`
    : `Usable windows without a stimulus: ${c.windows}. At least ${c.need} are needed. One window takes ${ctlSpan(c.shape.length)} ${u}, so about ${more} ${u} more at rest would do.`;
}
function ctlOne(c) { // many passes come from one moment: say where, and what the rest shows
  const o = c.one, t = RI.res.times, rest = c.control.tests - o.tests, at = t ? `${ctlSpan(t[o.a] - t[0])} s` : `time point ${o.a + 1}`;
  return `Much of this comes from one moment: at ${at}, ${o.pass} of ${o.tests} regions pass together. The other windows: ${ctlPct(rest ? (c.control.pass - o.pass) / rest : NaN)}. Look at the movie there. The whole picture may have changed, for example at the start of the recording.`;
}
function ctlRecord() { // for the processing record; only when responses are marked
  if (RI.mark === 'off' || !RI.res || !riEvents().length) return []; const c = ctlRun(); if (!c) return []; const u = RI.res.times ? ' s' : ' frames';
  const head = `Response check (channel ${RI.ch + 1}): with a stimulus ${c.real.pass} of ${c.real.tests} tests (regions x stimuli) count as a response${c.realDrifting ? `; ${c.realDrifting} of ${c.stimuli} stimuli fall on drifting brightness, without them ${c.realSteady.pass} of ${c.realSteady.tests}` : ''}`;
  return [head + (c.enough ? `; without a stimulus ${c.control.pass} of ${c.control.tests} (regions x windows) by the same rule in ${c.windows} windows${c.one ? `; ${c.one.pass} of these passes are in one window, at time point ${c.one.a + 1}` : ''}. Windows with onsets at time points ${c.control.each.map(x => x.a + 1).join(', ')}` : `; too few windows without a stimulus to compare (${c.windows} usable, ${c.need} needed)`) + `. Windows start ${ctlSpan(c.clear)}${u} or more after a stimulus; ${c.drifting} left out because the brightness drifts.`];
}
async function ctlOpen() {
  if (!await xpReady() || !riEvents().length) return; const body = znNew('div', 'ctlBody'); let open = false; // stands beside the threshold line and counts again when that is dragged
  const bar = (name, share, note, cls) => { const r = znNew('div', 'ctlBar ' + cls), t = znNew('div', 'ctlTrack'), f = znNew('i'); f.style.width = Number.isFinite(share) ? Math.max(share > 0 ? 1 : 0, 100 * share) + '%' : '0'; t.append(f); r.append(znNew('b', '', name), znNew('strong', '', ctlPct(share)), t, znNew('small', '', note)); return r; };
  const render = () => {
    if (!RI.res || RI.stale) return; const c = ctlRun(), u = RI.res.times ? 's' : 'frames'; body.replaceChildren(); if (!c) { body.append(znNew('p', '', 'Draw or detect a region first')); return; }
    body.append(bar('With a stimulus', c.real.share, `${c.real.pass} of ${c.real.tests} tests: regions × stimuli (${c.regions} × ${c.stimuli})`, 'on'));
    if (c.enough) {
      const each = c.control.each.map(e => e.tests ? e.pass / e.tests : NaN).filter(Number.isFinite), hi = c.control.share;
      body.append(bar('Without a stimulus', hi, `${c.control.pass} of ${c.control.tests} tests: regions × windows (${c.regions} × ${c.windows}). Single windows: ${ctlPct(Math.min(...each))} to ${ctlPct(Math.max(...each))}`, 'off'));
      body.append(znNew('p', 'ctlSay', hi >= 0.05 || hi >= c.real.share / 2 && hi > 0 ? 'The rule is also met without a stimulus. Noise, slow changes or spontaneous activity can do that. Try a higher threshold, a longer time beyond it or a longer baseline, and check again.' : c.windows < 30 ? `${hi > 0 ? 'Few windows' : 'No window'} without a stimulus passed, but ${c.windows} windows are not many. A longer time at rest would show it more surely.` : 'Few windows without a stimulus pass, so this rule rarely marks a response by chance in this recording.'));
      if (c.one) body.append(znNew('p', 'ctlSay warn', ctlOne(c)));
    } else { const p = znNew('p', 'ctlSay warn'); p.append(znNew('b', '', 'Too few times without a stimulus to compare.'), ' ', znNew('span', '', ctlWhy(c))); body.append(p); }
    if (c.realDrifting) body.append(znNew('p', 'ctlSay warn', `During ${c.realDrifting} of ${c.stimuli} stimuli the brightness drifts by more than the noise. ${c.realSteady.tests ? `Without them: ${c.realSteady.pass} of ${c.realSteady.tests} tests (${ctlPct(c.realSteady.share)}). ` : ''}Correct the trend under Corrections.`));
    if (RI.res.rois.some(q => RI.rois.includes(q.r) && q.r.src?.by.length && q.r.src.by.every(s => SD_ACTIVE.includes(s)))) body.append(znNew('p', 'ctlSay', 'Some regions were found because they were active. The share with a stimulus is then not the share of all cells.'));
    const wait = znNew('input'), row = znNew('label', 'ctlWait'); wait.type = 'number'; wait.min = 0; wait.step = 'any'; wait.value = +c.clear.toFixed(2); wait.title = 'Time after the end of a stimulus that is left out, so that a late or slow response is not counted as rest. Empty: chosen from your windows.';
    wait.onchange = () => { RI.ctlWait = wait.value === '' ? null : clamp(+wait.value || 0, 0, 36000); riSave(); render(); }; row.append(znNew('span', '', 'Leave out after each stimulus'), wait, znNew('span', '', u));
    const det = znNew('details'); det.open = open; det.ontoggle = () => { open = det.open; }; const ul = znNew('ul'); det.append(znNew('summary', '', 'How this is counted'), ul);
    ul.append(znNew('li', '', `Rule: ${riMarkText() === 'off' ? 'increases (marking is off)' : riMarkText()}.`), znNew('li', '', 'Every window has the same length of baseline, stimulus and time after it as your stimuli. No frame is used twice.'), znNew('li', '', 'Windows in which the brightness drifts by more than the noise are left out.'));
    if (c.control.each.length) ul.append(znNew('li', '', 'Windows start at time points ' + c.control.each.map(e => e.a + 1).join(', ') + '.')); if (c.drifting) ul.append(znNew('li', '', `Left out because of drift: ${c.drifting}.`));
    body.append(row, det, znNew('p', 'znHint', 'Nothing is changed. The processing record of an export holds the same numbers when responses are marked.'));
  };
  sideOpen({ name: 'ctl', title: 'Response check', cls: 'ctlDlg', x: 'ctlX', draw: b => { if (!body.isConnected) b.append(znNew('div', 'znHint meta', 'How often is your response rule met when there is no stimulus?'), body); render(); } });
}
