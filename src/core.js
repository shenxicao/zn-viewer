"use strict";
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
function netWords(e) { // the network messages of Chromium in plain words
  const s = String(e?.message ?? e).replace(/^Error invoking remote method '[^']*': /, '').replace(/^Error: /, ''), c = /net::ERR_(\w+)/.exec(s)?.[1]; if (!c) return s;
  if (/^(INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|ADDRESS_UNREACHABLE|NETWORK_ACCESS_DENIED|NETWORK_IO_SUSPENDED)$/.test(c)) return 'No internet connection';
  if (/CERT|SSL/.test(c)) return 'The secure connection was refused. A network that asks for a sign-in, or a proxy, can cause this';
  return 'The server cannot be reached. Check the internet connection and try again';
}
function resetToast() {
  clearTimeout(toast._t);
  const t=$('#toast');
  t.onclick=null; t.style.cursor=t.style.background=t.style.borderColor='';
  return t;
}
function stickyError(msg) { // a failure the user must not miss: stays until clicked
  const t = resetToast(); clearTimeout(toast._t); t.textContent = msg + '  (click this message to close it)'; t.style.display = 'block'; t.style.cursor = 'pointer';
  t.onclick = () => { t.style.display = 'none'; t.style.cursor = ''; t.onclick = null; };
}
function saveLog(line) { try { if (window.dvn && dvn.log) dvn.log('v' + ZN_VERSION + ' ' + line); } catch (e) { } }
function toast(msg, ms = 5000) { const t = resetToast(); t.textContent = msg; t.style.display = 'block'; clearTimeout(toast._t); toast._t = setTimeout(() => t.style.display = 'none', ms); }
function fmtSize(b) { if (b == null) return ''; if (b < 1024) return b + ' B'; if (b < 1048576) return (b / 1024).toFixed(0) + ' KB'; if (b < 1073741824) return (b / 1048576).toFixed(1) + ' MB'; return (b / 1073741824).toFixed(2) + ' GB'; }
function fmtVal(v, isFloat) { if (!isFinite(v)) return '–'; if (!isFloat) return String(Math.round(v)); const a = Math.abs(v); return a >= 1000 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : v.toPrecision(3); }
function fmtTime(s) { if (!isFinite(s)) return ''; if (s < 0) return '-' + fmtTime(-s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + x.toFixed(3).padStart(6, '0'); }
const natCmp = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;
// Settings are gone (a new kind of storage, a damaged profile, another computer) but the plain copy my-setup.json is there: take them from it.
if (window.dvn?.setupNow) try {
  const none = !Object.keys(localStorage).some(k => /^(zn|dvb)\./.test(k)), was = none || localStorage.getItem('zn.addons') == null ? JSON.parse(dvn.setupNow() || 'null') : null;
  if (was?.content === 'ZN Viewer setup' && was.format === 1) { if (none) for (const [k, v] of Object.entries(was.settings || {})) localStorage.setItem('zn.' + k, JSON.stringify(v)); if (Array.isArray(was.addons)) localStorage.setItem('zn.addons', JSON.stringify(was.addons)); }
} catch (e) { console.warn('ZN: setup copy', e); }
const store = { get(k, d) { try { const v = localStorage.getItem('zn.' + k) ?? localStorage.getItem('dvb.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('zn.' + k, JSON.stringify(v)); } catch (e) { } } };

