/* The short recordings of the program: each one plays only while it is in view, and its steps can be clicked. */
(() => {
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const names = { true: 'Play', false: 'Pause' };
  for (const box of document.querySelectorAll('.pain,.tile:not(.big),.star,.vr .in')) {
    if (!box.querySelector('video')) continue;
    const v = box.querySelector('video'), hold = box.querySelector('.hold'), steps = [...box.querySelectorAll('.stepsv button')], at = steps.map(b => +b.dataset.t);
    let want = !still, seen = false, now = -1, started = false;
    const mark = () => {
      let k = -1; if (started) at.forEach((t, i) => { if (v.currentTime >= t - .02) k = i; });
      if (k === now) return; steps[now]?.removeAttribute('aria-current'); steps[k]?.setAttribute('aria-current', 'step'); now = k;
    };
    const label = () => { hold.setAttribute('aria-label', names[!want]); hold.dataset.s = want ? 'on' : 'off'; };
    const run = () => { if (want && seen) { started = true; v.play().catch(e => { if (e.name === 'NotAllowedError') { want = false; label(); } }); } else v.pause(); };
    const press = () => { want = !want; label(); run(); };
    const full = box.querySelector('.full'), open = v.requestFullscreen || v.webkitEnterFullscreen;
    if (full && open) { full.hidden = false; full.onclick = () => { want = true; label(); run(); open.call(v); }; }
    hold.hidden = false; hold.onclick = press; v.onclick = press; label();
    steps.forEach((b, i) => { b.onclick = () => {
      const go = () => { v.currentTime = at[i] + .01; mark(); };
      started = true; want = true; label(); if (v.readyState) go(); else v.addEventListener('loadedmetadata', go, { once: true }); seen = true; run();
    }; });
    const tick = () => { mark(); if (!v.paused) requestAnimationFrame(tick); };
    v.addEventListener('play', tick); v.addEventListener('seeked', mark);
    new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; run(); }, { threshold: .45 }).observe(v);
  }
})();

/* The pictures before and after: the line follows the finger, the mouse or the arrow keys. */
for (const c of document.querySelectorAll('.cmp')) {
  const b = [...c.querySelectorAll('.pick button')];
  b.forEach(x => { x.onclick = () => { b.forEach(y => y.setAttribute('aria-pressed', y === x)); c.querySelectorAll('figure').forEach(f => { f.hidden = f.dataset.k !== x.dataset.k; }); }; });
  c.querySelectorAll('.ba').forEach(a => { const r = a.querySelector('input'), set = () => a.style.setProperty('--x', r.value + '%'); r.oninput = set; set(); });
}
