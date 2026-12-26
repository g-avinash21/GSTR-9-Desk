/* Purchases against GSTR-2B: bills reported twice, and why Table 8D has a balance. Made-up suppliers, GSTINs and amounts. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const S = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), cut = (a, b) => { const i = S.indexOf(a), j = S.indexOf(b, i); assert.ok(i > 0 && j > i, a); return S.slice(i, j); };
const X = vm.createContext({ console }); vm.runInContext(['const MONTHS=["April","May","June","July","August","September","October","November","December","January","February","March"]; const R2 = n => { n = +n || 0; return n < 0 ? -Math.round(-n * 100 + 1e-6) / 100 : Math.round(n * 100 + 1e-6) / 100; }, fmt = n => (+n || 0).toFixed(2), $ = () => null, esc = String; let recompute = () => null, renderAll = () => {}; const APP = { clients: {} };',
  'const GP = {}; { const p2 = n => String(n).padStart(2, "0");' + cut('const normDoc = ', '\n') + cut('function isoDate(v) {', '\n}') + '\n};' + 'GP.normDoc = normDoc; GP.isoDate = isoDate; GP.monthsOf = () => []; }',
  cut('function a8Lines(', 'function importMsg('), cut('const BK_HEAD = {', 'const _recomputeBK = recompute;'), cut('function bkLedgers(C) {', 'function bkHomeworkCompare('), 'this.F = { books2B1, a8FromExcel, isoDate: GP.isoDate, why8D: typeof why8D === "function" ? why8D : null };'].join('\n'), X);
const F = X.F, H = ['igst', 'cgst', 'sgst', 'cess'], A = '29AAAAA1111A1Z1', B = '29BBBBB2222B1Z2', D = '27CCCCC3333C1Z3';
const led = (n, a, grp) => ({ n, a, grp, pg: grp, h: '' }); let k = 0;
const pur = (gstin, ref, d, val, t, x) => { t = Object.assign({ igst: 0, cgst: 0, sgst: 0, cess: 0 }, t); const sg = (x || {}).ret ? -1 : 1, sum = H.reduce((a, h) => a + t[h], 0);
  return Object.assign({ g: 'p' + ++k, k: sg < 0 ? 'D' : 'P', type: sg < 0 ? 'Debit Note' : 'Purchase', d, no: String(k), ref, rdt: d, party: 'Supplier ' + (gstin || '').slice(2, 3), gstin, inv: [], led: [led('Supplier ' + (gstin || '').slice(2, 3), sg * (val + sum), 'Sundry Creditors'), led('Purchase', -sg * val, 'Purchase Accounts')].concat(H.filter(h => t[h]).map(h => led('Input ' + h.toUpperCase(), -sg * t[h], 'Duties & Taxes'))) }, x); };
const line = (gstin, no, date, txval, t, x) => Object.assign({ gstin, name: 'Supplier ' + gstin.slice(2, 3), no, date, txval, igst: 0, cgst: 0, sgst: 0, cess: 0, rc: false, itc: 'Yes', sheet: 'B2B', a8: 1 }, t, x);
const client = (list, B2B, x) => Object.assign({ gstin: '29AAAAA0000A1Z5', fy: '2025-26', B2B, choices: {}, adj: {}, TANN: { gstins: [], vch: { list, ledgers: { list: [] } } } }, x);
const G9 = v => ({ cgst: v, sgst: v });

test('the same bill reported twice is its own group; nothing is merged', () => {
  const C = client([pur(A, 'INV-07342', '2025-05-10', 1000, G9(90))], [line(A, 'INV-07342', '2025-05-10', 1000, G9(90)), line(A, 'INV-7342', '2025-05-10', 1000, G9(90))]), q = F.books2B1(C);
  assert.equal(q.matched.length, 1); assert.equal(q.only2B.length, 0); assert.equal(q.twice.length, 1); assert.equal(q.twice[0].doc, 'INV-7342'); assert.equal(q.twice[0].same, 'INV-07342'); assert.equal(C.B2B.length, 2); assert.equal(q.tax.twice, 180); assert.equal(q.tax.only2B, 0);
});
test('two real bills of the same amount on one day are not a double', () => {
  const q = F.books2B1(client([pur(A, 'INV-10', '2025-05-10', 1000, G9(90))], [line(A, 'INV-10', '2025-05-10', 1000, G9(90)), line(A, 'INV-11', '2025-05-10', 1000, G9(90)), line(A, 'INV-1-0', '2025-05-10', 1000, G9(90)), line(A, 'INV-010', '2025-05-11', 1000, G9(90)), line(A, 'INV-010', '2025-05-10', 1000.5, G9(90))]));
  assert.equal(q.twice.length, 0); assert.equal(q.only2B.length, 4);
});
test('a supplier with both; and a double that is in the books under neither number', () => {
  const q = F.books2B1(client([pur(A, 'A/007/25', '2025-05-10', 1000, G9(90))], [line(A, 'A/007/25', '2025-05-10', 1000, G9(90)), line(A, 'A/7/25', '2025-05-10', 1000, G9(90)), line(A, 'A/8/25', '2025-05-10', 1000, G9(90)), line(B, 'X1', '2025-06-01', 50, G9(4.5)), line(B, 'X01', '2025-06-01', 50, G9(4.5))]));
  assert.deepEqual(q.twice.map(x => x.doc).sort(), ['A/7/25', 'X01']); assert.deepEqual(q.only2B.map(x => x.doc).sort(), ['A/8/25', 'X1']);
});
