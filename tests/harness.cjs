/* The whole page in Node, without a browser: every script of index.html runs against an empty stand-in for the screen.
   load() gives a page object; page.run('code') runs code inside it. Made-up data only. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const FILE = process.env.GSTR9_PAGE || path.join(__dirname, '..', 'index.html');
let cached = null;
function scripts() {
  if (cached) return cached;
  const S = fs.readFileSync(FILE, 'utf8'), out = [], data = {}, re = /<script([^>]*)>([\s\S]*?)<\/script>/g; let m;
  while ((m = re.exec(S))) { const id = (m[1].match(/id="([^"]+)"/) || [])[1]; if (/type="(?!text\/javascript|module)/.test(m[1])) { if (id) data[id] = m[2]; continue; } out.push(new vm.Script(m[2], { filename: 'page-' + (id || out.length) + '.js' })); }
  return (cached = { out, data });
}
function load(store) {
  const { out, data } = scripts(), els = {}, errors = [];
  const node = id => {
    const n = { id: id || '', style: {}, dataset: {}, children: [], childNodes: [], attributes: {}, value: '', innerHTML: '', textContent: data[id] || '', innerText: '', className: '', checked: false, files: [], options: [], offsetWidth: 0, offsetHeight: 0, scrollTop: 0, nodeType: 1, tagName: 'DIV',
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false, replace() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, appendChild: c => c, prepend() {}, append() {}, before() {}, after() {}, insertBefore: c => c, removeChild() {}, replaceChildren() {}, remove() {}, replaceWith() {}, insertAdjacentHTML() {}, insertAdjacentElement() {},
      setAttribute(k, v) { n.attributes[k] = v; }, getAttribute: k => (k in n.attributes ? n.attributes[k] : null), removeAttribute(k) { delete n.attributes[k]; }, hasAttribute: k => k in n.attributes, querySelector: () => null, querySelectorAll: () => [], getElementsByTagName: () => [], closest: () => null, matches: () => false, contains: () => false,
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }), focus() {}, blur() {}, click() {}, select() {}, scrollIntoView() {}, scrollTo() {}, showModal() {}, close() {}, animate: () => ({ finished: Promise.resolve(), cancel() {} }), cloneNode: () => node(), getContext: () => null };
    n.firstChild = null; n.lastChild = null; Object.defineProperty(n, 'parentNode', { get: () => node(), configurable: true }); Object.defineProperty(n, 'parentElement', { get: () => node(), configurable: true }); n.content = { cloneNode: () => node(), querySelector: () => null }; n.ownerDocument = doc; return n; };
  const doc = { readyState: 'complete', visibilityState: 'visible', hidden: false, title: '', cookie: '', currentScript: null, activeElement: null, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, getElementById: id => els[id] || (els[id] = node(id)), createElement: () => node(), createElementNS: () => node(), createTextNode: () => node(), createDocumentFragment: () => node(), createRange: () => ({ selectNodeContents() {}, getBoundingClientRect: () => ({}) }), querySelector: () => node(), querySelectorAll: () => [], getElementsByTagName: () => [], getElementsByClassName: () => [], execCommand() {}, fonts: { ready: Promise.resolve(), load: () => Promise.resolve() }, implementation: { createHTMLDocument: () => doc } };
  doc.body = node('body'); doc.documentElement = node('html'); doc.head = node('head');
  store = store || {};
  const ls = { getItem: k => (k in store ? store[k] : null), setItem(k, v) { store[k] = String(v); }, removeItem(k) { delete store[k]; }, key: i => Object.keys(store)[i] || null, clear() { Object.keys(store).forEach(k => delete store[k]); }, get length() { return Object.keys(store).length; } };
  const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: (...a) => errors.push(a.map(x => (x && x.stack) || String(x)).join(' ')) };
  const W = { document: doc, localStorage: ls, sessionStorage: Object.assign({}, ls, { getItem: () => null }), console: quiet, navigator: { userAgent: 'node', platform: 'node', language: 'en-IN', languages: ['en-IN'], clipboard: { writeText: () => Promise.resolve() }, serviceWorker: undefined, onLine: false }, location: { href: 'file:///index.html', protocol: 'file:', hostname: '', host: '', origin: 'null', pathname: '/index.html', search: '', hash: '', reload() {} }, history: { replaceState() {}, pushState() {} },
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, requestIdleCallback: () => 0, queueMicrotask, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {}, removeEventListener() {} }), getComputedStyle: () => ({ getPropertyValue: () => '' }), scrollTo() {}, alert() {}, confirm: () => true, prompt: () => '', fetch: () => Promise.reject(new Error('offline')), URL, URLSearchParams, Blob, File: globalThis.File, TextDecoder, TextEncoder, performance, crypto: globalThis.crypto, structuredClone, atob, btoa, AbortController, Event: globalThis.Event, CustomEvent: globalThis.CustomEvent || class {}, MessageChannel: undefined, Worker: undefined, innerWidth: 1440, innerHeight: 900, devicePixelRatio: 1, screen: { width: 1440, height: 900 },
    IntersectionObserver: class { observe() {} disconnect() {} unobserve() {} }, ResizeObserver: class { observe() {} disconnect() {} unobserve() {} }, MutationObserver: class { observe() {} disconnect() {} }, Image: class {}, HTMLElement: class {}, Element: class {}, Node: class {}, DOMParser: class { parseFromString() { return doc; } }, FileReader: class {}, Path2D: class {}, DOMMatrix: class {}, OffscreenCanvas: undefined };
  W.window = W; W.self = W; W.globalThis = W; W.top = W; W.parent = W;
  const X = vm.createContext(W), load = [];
  out.forEach(s => { try { s.runInContext(X); } catch (e) { load.push(s.filename + ': ' + (e.stack || e).split('\n').slice(0, 3).join(' | ')); } });
  return { run: code => vm.runInContext(code, X), errors, load, store, win: W };
}
/* a made-up client: files as the readers give them */
const G = '29AAAAA0000A1Z5', FY = '2025-26', head = { trade: 'MADE UP TRADERS', legal: 'MADE UP TRADERS' };
const amt = (val, cgst, igst) => ({ val: val || 0, igst: igst || 0, cgst: cgst || 0, sgst: cgst || 0, cess: 0 });
const rec = (kind, name, data, at, more) => Object.assign({ kind, name, path: name, gstin: G, fy: FY, label: kind, note: '', data, _at: at || 0 }, more || {});
const g1 = (s, at) => rec('G1', 'g1.pdf', { head, s: s || { b2cs: amt(100000, 9000) } }, at);
const add4A = v => { const t = amt(); ['4A1', '4A2', '4A3', '4A4', '4A5'].forEach(k => Object.keys(t).forEach(h => { t[h] += (v[k] || {})[h] || 0; })); return Object.assign({ '4A': t }, v); };
const g3 = (v, at) => rec('G3Y', 'g3.pdf', { head, v: add4A(v || { '31a': amt(100000, 9000), '4A5': amt(0, 5000) }) }, at);
const draft = (rows, name, at, more) => rec('G9OT', name || 'draft.xlsx', Object.assign({ kind: 'G9OT', gstin: G, fy: FY, rows, t9: {}, t14: {}, extra15: false, id: JSON.stringify([rows, more || 0]).length + '-' + name }, more || {}), at);
// opens the client in the page as the importer does
const open = (p, recs) => { p.win.__recs = JSON.parse(JSON.stringify(recs)); return p.run('(() => { const L = __recs, C = buildClient(L, "x"); C._recs = L; loadUser(C); hsnDbRestore(C); nxRestore(C); nxSave(C); APP.clients[C.key] = C; if (!APP.order.includes(C.key)) APP.order.push(C.key); openClient(C.key); return C.key; })()'); };
const plain = x => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
module.exports = { load, G, FY, head, amt, rec, g1, g3, draft, open, plain };
