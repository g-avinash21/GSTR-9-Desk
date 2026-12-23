/* The page's own functions, taken from index.html by name and run on made-up vouchers (credit +, debit -). */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const between = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i > 0 && j > i, a); return src.slice(i, j); };
const X = vm.createContext({ console }); vm.runInContext(['const R2 = n => Math.round((n + Number.EPSILON) * 100) / 100, fmt = n => (+n).toFixed(2), $ = () => null;', 'let recompute = () => null, renderAll = () => {}; const APP = { clients: {} }, GP = { normDoc: x => String(x) };',
  between('const BK_HEAD = {', 'const _recomputeBK = recompute;'), between('function bkLedgers(C) {', 'function bkHomeworkCompare('), between('function amdNext(C) {', 'const AMD_MON'), between('function itcyrSum(', 'function itcyrFind('), 'this.F = { bkTaxHead, bkWork, bkSide, bkSign, bkHomework, bkExemptName, bkTieChecks, amdNext, itcyrSum };'].join('\n'), X);
const F = X.F, SA = 'Sales Accounts', PA = 'Purchase Accounts', DT = 'Duties & Taxes', SD = 'Sundry Debtors';
const led = (n, a, pg, grp, h) => ({ n, a, grp: grp || pg, pg, h: h || '' });
const vch = (k, d, L, x) => Object.assign({ g: Math.random() + '', k, d, type: k, no: '1', party: 'Shop A', gstin: '', led: L, inv: [] }, x);
const client = (list, ledgers, x) => Object.assign({ gstin: '29AAAAA0000A1Z5', fy: '2025-26', TANN: { gstins: [], vch: { list, ledgers: { list: ledgers || [] } } } }, x);
const sale = vch('S', '2025-04-10', [led('Shop A', -1050, SD), led('GST Sales @ 5%', 1000, SA, 'Local Sales'), led('CGST', 25, DT, 'GST'), led('SGST', 25, DT, 'GST')]);

test('the group decides what is tax: IGST Purchase is a purchase, GST TDS is not SGST, misspelt heads are read', () => {
  assert.equal(F.bkTaxHead(led('IGST Purchase @ 18%', -1, PA)), ''); assert.equal(F.bkTaxHead(led('GST TDS', -1, DT, DT, 'State Tax')), '');
  assert.equal(F.bkTaxHead(led('Input CSGT 9%', -1, DT, 'Input GST')), 'cgst'); assert.equal(F.bkTaxHead(led('IGST Input', -1, DT, 'Primary')), 'igst');
});
test('misspelt exempt names are read, look-alikes are not', () => {
  ['Sales Exempt', 'Sales Exemted', 'Examted Sales', 'Exmpt', 'Nil rated sales'].forEach(n => assert.ok(F.bkExemptName(n), n));
  ['Nilgiris Sales', 'Example Traders', 'Sales @ 5%', 'Exim Trade', 'Expenses'].forEach(n => assert.ok(!F.bkExemptName(n), n));
});
test('the ledger decides the side and the sign, not the voucher type', () => {
  const wrong = vch('D', '2025-06-01', [led('Shop A', 105, SD), led('GST Sales @ 5%', -100, SA), led('CGST', -2.5, DT), led('SGST', -2.5, DT)]); // a sales return entered as a Debit Note
  const pret = vch('C', '2025-06-02', [led('Mill B', -118, 'Sundry Creditors'), led('Purchase', 100, PA), led('Input IGST', 18, DT)], { party: 'Mill B' }); // a purchase return entered as a Credit Note
  const promo = vch('P', '2025-06-03', [led('Mill B', 100, 'Sundry Creditors'), led('Sales Promotion', -100, 'Indirect Expenses')], { party: 'Mill B' });
  F.bkSide.C = client([sale, wrong, pret, promo]);
  assert.deepEqual([sale, wrong, pret, promo].map(v => F.bkSide(v) + F.bkSign(v)), ['S1', 'S-1', 'P-1', 'P1']);
});
test('a set-off entry is not new credit', () => {
  const w = F.bkWork(vch('D', '2026-03-31', [led('Output CGST', -500, DT), led('Output SGST', -500, DT), led('Input IGST', 1000, DT)], { party: '' })); assert.equal(w.igst + w.cgst + w.sgst, 0); assert.ok(w.setoff);
  assert.equal(F.bkWork(vch('P', '2025-05-01', [led('Bank', 180, 'Bank Accounts'), led('Input IGST', -180, DT)], { party: '' })).igst, 180); // IGST paid on import, tax only: kept
});
test('bills with no GST count as exempt and are listed; reverse charge from another State is told apart', () => {
  const H = F.bkHomework(client([sale, vch('S', '2025-07-01', [led('Shop A', -500, SD), led('Rice Sales', 500, SA)]), vch('S', '2025-07-02', [led('Shop A', -300, SD), led('Sales Exemted', 300, SA)]),
    vch('P', '2025-07-03', [led('Lorry', 200, 'Sundry Creditors'), led('Freight', -200, 'Direct Expenses')], { party: 'Lorry', gstin: '33AAAAA0000A1Z5' })], [{ name: 'Freight', primary: 'Direct Expenses', rcm: true }]));
  assert.equal(H.sales.taxable, 1000); assert.equal(H.sales.exempt, 800); assert.equal(H.noGst.n, 1); assert.equal(H.noGst.val, 500); assert.equal(H.rcm.reg, 200); assert.equal(H.rcm.inter, 200);
});
test('C: next year\'s vouchers do not enter this year, and a repeated invoice number does not tell the year', () => {
  const ny = Object.assign({}, sale, { g: 'n1', d: '2026-04-02' }), note = (d, no) => vch('C', d, [led('Shop A', 105, SD), led('GST Sales @ 5%', -100, SA), led('CGST', -2.5, DT), led('SGST', -2.5, DT)], { ref: no });
  assert.equal(F.bkHomework(client([sale, ny])).sales.taxable, 1000);
  const run = list => { const C = client([sale]); C.TANN.vchNext = { months: 8, list, bills: [] }; return F.amdNext(C); };
  assert.equal(run([note('2026-05-01', '1')])['11'].n, 1); const q = run([ny, note('2026-05-01', '1')]); assert.equal(q['11'].n, 0); assert.equal(q.unknown.n, 1);
});
test('D: the check names the month and the amount', () => {
  const m = (k, g) => ({ m: k, sales: { books: 100 + g, bills: 100, gap: g }, purchases: { books: 0, bills: 0, gap: 0 } }), ask = tie => { const C = client([sale]), R = { checks: [] }; if (tie) C.TANN.vch.tie = tie; F.bkTieChecks(C, R); return R.checks[0]; };
  const bad = ask({ months: [m('2025-04', 0), m('2025-07', 300)] }); assert.equal(bad.sev, 'fix'); assert.match(bad.title, /Jul/); assert.match(bad.detail, /300\.00/); assert.ok(!/Apr/.test(bad.title));
  assert.equal(ask({ months: [m('2025-04', 0.5)] }).sev, 'info'); assert.equal(ask({ months: [], error: 'x' }).sev, 'check'); assert.match(ask().title, /older helper/);
});
test('speed: a client with 24,000 bills does not freeze the page, and the usual figures are worked out once', () => {
  const Y = vm.createContext({ console }); Y.window = { MLIF: { IsolationForest: class { train(f) { this.n = f.length; } predict(f) { return f.map(x => x[1] > 15 ? 0.9 : 0.1); } } } };
  vm.runInContext(['const R2 = n => Math.round(n * 100) / 100, fmt = n => (+n).toFixed(2), $ = () => null; let recompute = () => null, renderAll = () => {}; const APP = { clients: {} }, GP = { normDoc: x => String(x) };', between('const BK_HEAD = {', 'const _recomputeBK = recompute;'), between('function bkLedgers(C) {', 'function bkHomeworkCompare('), between('function mlSeeded(', '/* ---- 1. fuzzy'), between('// kept until the bills themselves change', 'function mlChecks('), 'this.U = mlUnusual;'].join('\n'), Y);
  const list = []; for (let i = 0; i < 24000; i++) { const a = i === 77 ? 900000 : 1000 + i % 50; list.push(vch('S', '2025-05-01', [led('P', -a * 1.05, SD), led('GST Sales @ 5%', a, SA), led('CGST', a * 0.025, DT), led('SGST', a * 0.025, DT)], { party: 'P' + i % 3, no: String(i) })); }
  const C = client(list), t0 = Date.now(), U = Y.U(C); assert.ok(Date.now() - t0 < 5000, (Date.now() - t0) + ' ms'); assert.equal(U.learned, 24000); assert.equal(U.top[0].r.v.no, '77'); assert.equal(Y.U(C), U);
});
