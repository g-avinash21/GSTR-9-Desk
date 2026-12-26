/* Table 17 for books without stock items: a voucher's HSN covers that voucher's own value and nothing else. Made-up shop. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const S = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), cut = (a, b) => { const i = S.indexOf(a), j = S.indexOf(b, i); assert.ok(i > 0 && j > i, a); return S.slice(i, j); };
const HD = ['val', 'igst', 'cgst', 'sgst', 'cess'];
// the HSN search always answers with a service code: the worst case for a goods shop
const X = vm.createContext({ console, window: {} }); vm.runInContext(['const R2 = n => Math.round((+n || 0) * 100) / 100, fmt = n => (+n || 0).toFixed(2), $ = () => null, esc = String; let recompute = () => null, renderAll = () => {}, renderHsn = () => {}; const APP = { clients: {}, hsnBiz: "" }, GP = { normDoc: String, uqcOf: x => x };',
  'let ASKED = []; const hsnLoad = () => true, hsnSearch = q => { ASKED.push(q); return [{ s: 9, o: { c: /pepper/.test(q) ? "090411" : /days|rent/.test(q) ? "999351" : "997212" } }]; };',
  'const R9 = v => v; const GE2 = {}; ' + cut('function netSales(l) {', '/* Default Table 9 rows of 9C:') + 'GE2.netSales = netSales;',
  cut('const BK_HEAD = {', 'const _recomputeBK = recompute;'), cut('function bkLedgers(C) {', 'function bkHomeworkCompare('), cut('const HB_SLABS = ', 'function hbHtml() {'), cut('const NARR_NOISE = ', '/* '),
  'this.F = { hbSeed, hbList, narrItem, ASKED, APP, sugg: typeof hbLedgerLines };'].join('\n'), X);
const F = X.F, led = (n, a, grp) => ({ n, a, grp, pg: grp, h: '' });
let k = 0; const bill = (val, x, ledger, rate) => { const r = rate === undefined ? 18 : rate, t = val * r / 200; return Object.assign({ g: 'v' + ++k, k: 'S', type: 'Sales', d: '2025-0' + (4 + k % 5) + '-1' + k % 9, no: String(k), party: 'Cash', gstin: '', inv: [], nar: '', led: [led('Cash', -(val + 2 * t), 'Sundry Debtors')].concat(ledger && ledger.push ? ledger : [led(ledger || 'GST Sales', val, 'Sales Accounts')], r ? [led('CGST', t, 'Duties & Taxes'), led('SGST', t, 'Duties & Taxes')] : []) }, x); };
const rent = val => bill(val, { nar: 'Being rent for 30 days' }, [Object.assign(led('Rent Received', val, 'Sales Accounts'), { hsn: '997212' })]);
const client = list => ({ gstin: '29AAAAA0000A1Z5', fy: '2024-25', TANN: { gstins: [], vch: { list: list.map(v => Object.assign(v, { d: v.d.replace('2025', '2024') })), ledgers: { list: [] } } } });
const ret = (val, zero) => { const o = { val, igst: 0, cgst: val * .09, sgst: val * .09, cess: 0 }; return { rows: { '4N': o, '5M': { val: zero || 0 } }, S: {}, turnover: val }; };

test('700 shop sales without items and 4 rent bills with a code: only the rent bills\' own value carries it', () => {
  const list = []; for (let i = 0; i < 700; i++) list.push(bill(1000 + i, { nar: i % 2 ? 'Being sales for the month of June, 30 days' : '' })); [5000, 5000, 5000, 5000].forEach(v => list.push(rent(v)));
  const C = client(list), R = ret(700 * 1000 + 700 * 699 / 2 + 20000); C.hsnb = F.hbSeed(C, R); const L = F.hbList(C, R), coded = L.filter(x => x.hsn), blank = L.filter(x => !x.hsn);
  assert.deepEqual(coded.map(x => [x.hsn, x.rate, x.val, x.cgst]), [['997212', 18, 20000, 1800]]); assert.deepEqual(blank.map(x => [x.rate, x.val]), [[18, 944650]]);
  assert.equal(Math.round(L.reduce((a, x) => a + x.cgst, 0)), Math.round(R.rows['4N'].cgst)); assert.match(C.hsnb.lines.find(l => !l.hsn).src, /HSN not known/);
});
test('one line for each rate, whatever the ledgers are called', () => {
  const C = client([bill(1000, {}, 'Sales A'), bill(500, {}, 'Sales B'), bill(700, {}, 'Sales C', 5), bill(300, {}, 'Sales D', 0)]), s = F.hbSeed(C, ret(2200, 300));
  assert.deepEqual(s.lines.map(l => [l.rate, l.val, l.hsn]).sort((a, b) => a[0] - b[0]), [[0, 300, ''], [5, 700, ''], [18, 1500, '']]);
});
test('a voucher with coded and uncoded items: the coded item keeps only its own share', () => {
  const v = bill(1000, { inv: [{ i: 'Pepper', a: 400, q: 4, u: 'KGS', hsn: '090411' }, { i: 'Misc', a: 600, q: 1, u: 'NOS', hsn: '' }] }), C = client([v, bill(2000)]), s = F.hbSeed(C, ret(3000));
  assert.deepEqual(s.lines.map(l => [l.hsn, l.val]).sort((a, b) => a[1] - b[1]), [['090411', 400], ['', 2600]]);
});
test('a narration that names goods codes that voucher alone; days, month, period and being are not goods; no service code on goods sales', () => {
  ['Being sales for the month', 'for the period of 30 days', 'days', 'being bill of June month', 'for 2 weeks'].forEach(t => assert.equal(F.narrItem(t, ''), '', t));
  const C = client([bill(1000, { nar: 'Being pepper 50 kg sold' }), bill(1000), bill(1000), bill(1000, { nar: 'sundry articles' }), rent(9000)]), s = F.hbSeed(C, ret(13000));
  assert.deepEqual(s.lines.map(l => [l.hsn, l.val]).sort((a, b) => a[1] - b[1]), [['090411', 1000], ['', 3000], ['997212', 9000]]);
});
test('the HSN breakup for the papers: joined by code, unit and rate; a line without a code says so and comes last; nothing is lost', () => {
  const G = new Function('const R2 = n => Math.round((+n || 0) * 100) / 100, hsnLoad = () => true, HSN = { by: { "0904": { d: "Pepper" } } }, hsnTitle = x => x;' + cut('function hsnName(code) {', 'function paperDoc(R, C) {') + 'return hsnBreak;')();
  const x = (hsn, rate, val, o) => Object.assign({ hsn, rate, uqc: 'KGS-KILOGRAMS', qty: 1, val, igst: 0, cgst: val * rate / 200, sgst: val * rate / 200, cess: 0 }, o), L = G({ S: { HSN: { list: [x('', 18, 50), x('090411', 5, 100), x('090411', 5, 200), x('090411', 12, 10), x('1006', 0, 7, { desc: 'Rice' })] } } });
  assert.deepEqual(L.map(o => [o.code, o.name, o.uqc, o.rate, o.val, o.qty]), [['090411', 'Pepper', 'KGS', 5, 300, 2], ['090411', 'Pepper', 'KGS', 12, 10, 1], ['1006', 'Rice', 'KGS', 0, 7, 1], ['Not known', 'HSN not known: to be filled', 'KGS', 18, 50, 1]]);
});
