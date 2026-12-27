/* Fixes of 27 Dec 2026, run through the whole page. Made-up client, made-up figures. */
const test = require('node:test'), assert = require('node:assert'), H = require('./harness.cjs'), { amt, rec, g1, g3, draft, open, plain, FY, G } = H;
const files = p => plain(p.run('APP.clients[APP.cur].files.map(f => ({ name: f.name, kind: f.kind, used: f.used, note: f.note || "" }))')), used = (p, k) => files(p).filter(f => f.kind === k && f.used === 'used').map(f => f.name);

/* ---- 1. the file added last is used, whatever its place in the list ---- */
const A = () => draft({ '7C': amt(0, 100) }, 'A.xlsx', 1), B = () => draft({ '7C': amt(0, 250) }, 'B.xlsx', 2), c7 = p => p.run('APP.clients[APP.cur].G9D.rows["7C"].cgst');
test('1: draft B added after draft A is used, in any order of the list', () => {
  [[A(), B()], [B(), A()]].forEach(D => { const p = H.load(); open(p, [g1(), g3()].concat(D)); assert.equal(c7(p), 250); assert.deepEqual(used(p, 'G9OT'), ['B.xlsx']);
    const a = files(p).find(f => f.name === 'A.xlsx'); assert.equal(a.used, 'dup'); assert.match(a.note, /B\.xlsx/); assert.match(files(p).find(f => f.name === 'B.xlsx').note, /A\.xlsx/); });
});
test('1: B is still used after a refresh, and after opening a backup', () => {
  const p = H.load(); open(p, [B(), A(), g1(), g3()]); const store = p.store;
  const q = H.load(store); open(q, [g1(), g3()]); assert.equal(c7(q), 250); assert.deepEqual(used(q, 'G9OT'), ['B.xlsx']);
  p.run('(() => { const C = APP.clients[APP.cur], b = { gstin: C.gstin, fy: C.fy, src: {}, user: {} }; SRC_KEYS.forEach(k => { if (C[k]) b.src[k] = C[k]; }); this.__bk = JSON.stringify(b); })()');
  const r = H.load(); r.win.__bk = p.run('__bk'); r.run('(() => { const b = JSON.parse(__bk), C = { key: b.gstin + "|" + b.fy, gstin: b.gstin, fy: b.fy, files: [], issues: [], adj: {}, choices: {}, t9adj: {}, c9: {} }; applyBackup(C, b); APP.clients[C.key] = C; APP.order.push(C.key); openClient(C.key); })()'); assert.equal(c7(r), 250);
});
test('1: the same rule for the other files that can be loaded twice', () => {
  const y = (k, n, v, at, fy) => rec(k, n, { head: { from: '1-Apr-2025', to: '31-Mar-2026' }, mark: v, L: {}, v: {}, rows: {}, t: {}, list: [], gstins: [] }, at, fy ? { fy } : {});
  const see = (kind, key, fy) => [[1, 2], [2, 1]].forEach(o => { const p = H.load(); open(p, [g1(), g3()].concat(o.map(t => y(kind, kind + t, t, t, fy)))); assert.equal(p.run('(APP.clients[APP.cur].' + key + ' || {}).mark'), 2, kind + ' ' + o); });
  see('TANN', 'TANN'); see('G9', 'PREV9', '2024-25'); see('G9C', 'PREV9C', '2024-25'); see('J9C', 'J9C', '2024-25'); see('SLED', 'SLED'); see('HSNIN', 'HSNIN'); see('BOOKS', 'BOOKS'); see('TAR', 'TAR'); see('G9', 'G9');
  [[1, 2], [2, 1]].forEach(o => { const p = H.load(); open(p, [g1()].concat(o.map(t => Object.assign(g3({ '31a': amt(t, t) }, t), { name: t + '.pdf' })))); assert.equal(p.run('APP.R.S.G3.v["31a"].val'), 2); });
});
