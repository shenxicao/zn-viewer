// Finds names that are used but never declared, such as a variable left behind when code is moved to another function. The language reports
// them only when that very line runs. Uses the parser inside Node: node --expose-internals tests/tools/names.js FILE.js... (parts of one shared scope)
const fs = require('fs'), { parse } = require('internal/deps/acorn/acorn/dist/acorn');
const GLOBAL = new Set([...Object.getOwnPropertyNames(globalThis), ...`arguments undefined window self document location navigator localStorage sessionStorage indexedDB alert confirm prompt getComputedStyle requestAnimationFrame cancelAnimationFrame
 requestIdleCallback devicePixelRatio innerWidth innerHeight scrollX scrollY Image Node Element HTMLElement HTMLInputElement HTMLSelectElement HTMLCanvasElement HTMLVideoElement SVGElement DOMParser XMLSerializer DOMRect DOMMatrix Path2D ImageData ImageBitmap OffscreenCanvas
 createImageBitmap Worker FileReader File FileList ResizeObserver MutationObserver IntersectionObserver ClipboardItem CSS Option Audio MediaRecorder VideoEncoder VideoDecoder VideoFrame EncodedVideoChunk AudioContext WebGL2RenderingContext WebGLRenderingContext
 KeyboardEvent MouseEvent PointerEvent WheelEvent InputEvent DragEvent StorageEvent addEventListener removeEventListener postMessage importScripts matchMedia open close focus history screen parent top opener getSelection Notification GPUBufferUsage GPUTextureUsage GPUMapMode GPUShaderStage
 showOpenFilePicker showDirectoryPicker showSaveFilePicker NodeFilter Range Text Comment DocumentFragment customElements name status require module exports __dirname __filename`.split(/\s+/)]);
const args = process.argv.slice(2), also = args[0]?.startsWith('--also=') ? args.shift().slice(7).split(',') : []; also.forEach(x => GLOBAL.add(x));
const src = args.map(f => ({ f, text: fs.readFileSync(f, 'utf8') })), top = new Set(), used = [];
const pattern = (n, add) => { if (!n) return; if (n.type === 'Identifier') add(n.name); else if (n.type === 'ObjectPattern') n.properties.forEach(p => pattern(p.value || p.argument, add)); else if (n.type === 'ArrayPattern') n.elements.forEach(e => pattern(e, add)); else if (n.type === 'AssignmentPattern') pattern(n.left, add); else if (n.type === 'RestElement') pattern(n.argument, add); };
const isFn = n => /Function/.test(n.type), kids = n => { const o = []; for (const k in n) { const v = n[k]; if (k === 'type' || !v || typeof v !== 'object') continue; if (Array.isArray(v)) o.push(...v.filter(x => x?.type)); else if (v.type) o.push(v); } return o; };
function vars(n, add) { // var, and functions, belong to the whole function
  if (n.type === 'VariableDeclaration' && n.kind === 'var') n.declarations.forEach(d => pattern(d.id, add)); if (n.type === 'FunctionDeclaration') add(n.id.name); if (isFn(n)) return; kids(n).forEach(k => vars(k, add));
}
const lets = (body, add) => { for (const n of body) { if (n.type === 'VariableDeclaration') n.declarations.forEach(d => pattern(d.id, add)); if (n.type === 'ClassDeclaration' || n.type === 'FunctionDeclaration') add(n.id.name); } };
function walk(n, scope, at) {
  const known = x => { for (let s = scope; s; s = s.up) if (s.has.has(x)) return true; return false; }, inner = () => ({ has: new Set(), up: scope });
  switch (n.type) {
    case 'Identifier': if (!known(n.name)) used.push([n.name, at, n.loc.start.line]); return;
    case 'MemberExpression': walk(n.object, scope, at); if (n.computed) walk(n.property, scope, at); return;
    case 'Property': case 'PropertyDefinition': case 'MethodDefinition': if (n.computed) walk(n.key, scope, at); if (n.value) walk(n.value, scope, at); return;
    case 'LabeledStatement': walk(n.body, scope, at); return; case 'BreakStatement': case 'ContinueStatement': case 'MetaProperty': return;
    case 'UnaryExpression': if (n.operator === 'typeof' && n.argument.type === 'Identifier') return; break;
    case 'CatchClause': case 'BlockStatement': case 'ForStatement': case 'ForInStatement': case 'ForOfStatement': case 'SwitchStatement': case 'StaticBlock': {
      const s = inner(), add = x => s.has.add(x); if (n.param) pattern(n.param, add); lets(Array.isArray(n.body) ? n.body : n.cases ? n.cases.flatMap(c => c.consequent) : [n.init, n.left].filter(Boolean), add); kids(n).forEach(k => walk(k, s, at)); return; }
    case 'ClassExpression': case 'ClassDeclaration': { const s = inner(); if (n.id) s.has.add(n.id.name); if (n.superClass) walk(n.superClass, s, at); walk(n.body, s, at); return; }
  }
  if (isFn(n)) { const s = inner(), add = x => s.has.add(x); add('arguments'); if (n.id) add(n.id.name); n.params.forEach(p => pattern(p, add)); vars(n.body, add); n.params.forEach(p => walk(p, s, at)); walk(n.body, s, at); return; }
  kids(n).forEach(k => walk(k, scope, at));
}
const trees = src.map(s => ({ f: s.f, t: parse(s.text, { ecmaVersion: 'latest', locations: true, allowReturnOutsideFunction: true }) }));
for (const { t } of trees) { lets(t.body, x => top.add(x)); vars(t, x => top.add(x)); }
for (const { t, f } of trees) walk(t, { has: top, up: null }, f);
const bad = [...new Set(used.filter(u => !GLOBAL.has(u[0])).map(([n, f, l]) => `${f}:${l} ${n}`))]; console.log(bad.join('\n')); process.exit(bad.length ? 1 : 0);
