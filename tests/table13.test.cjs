/* Every table that is written to the upload file is read back, head by head, and Double-check notices one changed figure. Made-up figures. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const S = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), cut = (a, b) => { const i = S.indexOf(a), j = S.indexOf(b, i); assert.ok(i > 0 && j > i, a); return S.slice(i, j); };
const H = ['val', 'igst', 'cgst', 'sgst', 'cess'], ITC = H.slice(1);
const make = () => new Function('window', 'GPU', 'const N = v => Math.round((+v || 0) * 100) / 100, R2 = N, fmt = N, num = N;' + cut('function parse9Json(j) {', 'const API = { padHsn') + cut('function json9(R) {', 'const API = { netSales') + 'const GP = { parse9Json }, GE = { ROWMAP: {} }, GE2 = { json9, T5KEYS: [] };' + cut('function doubleCheck(R) {', 'function dcHtml(R)') + 'return { json9, parse9Json, doubleCheck, GE2 };')({}, x => x);
const rowsOf = () => { const rows = {}; let n = 100; const put = (k, hs) => { rows[k] = {}; hs.forEach(h => { rows[k][h] = n += 7.13; rows[k][h] = Math.round(rows[k][h] * 100) / 100; }); }; ['10', '11', '16B', '16C'].forEach(k => put(k, H)); ['12', '13'].forEach(k => put(k, ITC)); put('16A', ['val']); return rows; };
const R = rows => ({ S: { gstin: '29AAAAA0000A1Z5', fy: '2025-26' }, rows, t9: {} });

test('Tables 10, 11, 12, 13 and 16: every head comes back from the file as it is on the screen', () => {
  const F = make(), rows = rowsOf(), back = F.parse9Json(JSON.parse(JSON.stringify(F.json9(R(rows)))));
  Object.keys(rows).forEach(k => Object.keys(rows[k]).forEach(h => assert.equal((back.v[k] || {})[h], rows[k][h], k + ' ' + h)));
});
test('Double-check passes on them, and fails when one figure in the file is changed', () => {
  const F = make(), r = R(rowsOf()), bad = () => F.doubleCheck(r).filter(x => !x.ok).map(x => x.name);
  assert.deepEqual(bad(), []); const w = F.GE2.json9;
  for (const [t, f, h, name] of [['table10', 'itc_availd', 'camt', '13 cgst'], ['table10', 'dbn_amd', 'txval', '10 val'], ['table16', 'comp_supp', 'txval', '16A val'], ['table16', 'not_returned', 'iamt', '16C igst']]) { F.GE2.json9 = x => { const j = w(x); j[t][f][h] += 1; return j; }; assert.deepEqual(bad(), [name]); }
});
test('no table is written to the file without being read back', () => {
  const F = make(), wr = Object.keys(F.json9(R({}))).filter(k => /^table/.test(k)), rd = cut('function parse9Json(j) {', 'const API = { padHsn'); wr.concat('table17').forEach(k => assert.ok(new RegExp('j\\.' + k + '\\b').test(rd), k));
});
