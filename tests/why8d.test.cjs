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

/* ---- why is there a balance in 8D? ---- */
const T4 = (i, c, s, x) => ({ igst: i, cgst: c, sgst: s, cess: x });
const whole = () => {
  const list = [
    pur(A, 'M1', '2025-04-10', 1000, G9(90)), pur(A, 'TW-07', '2025-04-12', 300, G9(27)),
    pur(B, 'L1', '2025-05-10', 1000, T4(0, 25, 25, 5)), pur(D, 'H1', '2025-06-10', 1000, T4(280, 0, 0, 120)), pur(D, 'H2', '2025-06-11', 100, T4(18, 0, 0, 1)), // less tax, then more tax, than in 8A
    pur(B, 'ONLYT', '2025-07-10', 500, T4(0, 45, 45, 10)), pur(D, 'ONLYT2', '2025-07-11', 500, T4(90, 0, 0, 0)), pur('', 'NOG', '2025-07-12', 100, G9(9)),
    pur(A, 'OLD1', '2025-04-15', 1000, G9(77), { rdt: '2025-03-20' }), // last year's bill: Table 6A1
    pur(B, 'RET-L1', '2025-08-10', 100, T4(0, 9, 9, 2), { ret: 1 }), pur(D, 'H1', '2025-09-10', 200, T4(56, 0, 0, 4), { ret: 1 }), // debit notes: the first is nowhere in 8A
    pur(A, 'CN-5', '2025-09-12', 50, G9(4.5), { ret: 1 })];
  const B2B = [
    line(A, 'M1', '2025-04-10', 1000, G9(90)), line(A, 'TW-07', '2025-04-12', 300, G9(27)), line(A, 'TW-7', '2025-04-12', 300, G9(27)),
    line(B, 'L1', '2025-05-10', 1000, T4(0, 90, 90, 12)), line(D, 'H1', '2025-06-10', 1000, T4(180, 0, 0, 60)), line(D, 'H2', '2025-06-11', 100, T4(18, 0, 0, 1)),
    line(B, 'ONLYA', '2025-10-10', 700, T4(0, 63, 63, 7)), line(D, 'ONLYA2', '2025-10-11', 700, T4(126, 0, 0, 0)), line(B, 'NEXT', '2026-03-28', 400, G9(36)),
    line(A, 'RCM1', '2025-10-12', 100, G9(9), { rc: true }), line(A, 'NOITC', '2025-10-13', 100, G9(9), { itc: 'No' }),
    line(D, 'CN-77', '2025-09-20', 200, T4(56, 0, 0, 4), { note: 1, ntype: 'C' }), line(A, 'CN-5', '2025-09-12', 50, G9(4.5), { note: 1, ntype: 'C' }), line(B, 'CN-9', '2025-11-01', 60, T4(0, 5.4, 5.4, 1), { note: 1, ntype: 'C' }), line(B, 'DN-1', '2025-11-02', 60, T4(3, 0, 0, 0), { note: 1, ntype: 'D' })];
  const C = client(list, B2B, { B2Bm: { months: ['x'] } }); C.B2B.forEach(x => { x.cons = x.rc || x.itc === 'No' ? null : { igst: x.igst, cgst: x.cgst, sgst: x.sgst, cess: x.cess }; if (x.rc) x.itc = 'No'; });
  C.TANN.vchNext = { list: [pur(B, 'NEXT', '2026-04-20', 400, G9(36), { rdt: '2026-03-28' })] };
  const a = F.a8FromExcel(C.B2B, C.B2Bm), b = T4(410.11, 260.2, 250.05, 130), c = T4(0, 36, 36, 0), d = {}; H.forEach(h => { d[h] = Math.round((a[h] - b[h] - c[h]) * 100) / 100; });
  return { C, R: { rows: { '8A': a, '8B': b, '8C': c, '8D': d } } };
};
test('one bill in every line: the lines add up to 8D in every tax head', () => {
  const { C, R } = whole(), W = F.why8D(C, R), by = Object.fromEntries(W.lines.map(l => [l.id, l])), v = (id, h) => by[id].eff[h];
  H.forEach(h => { assert.equal(W.total[h], R.rows['8D'][h], h); assert.equal(W.gap[h], 0, h); });
  assert.deepEqual([v('a8', 'cgst'), v('a8', 'igst'), v('twice', 'cgst'), v('less', 'cgst'), v('less', 'cess'), v('more', 'igst'), v('more', 'cess')], [63, 129, 27, 65, 7, -100, -60]);
  assert.deepEqual([v('dn', 'cgst'), v('dn', 'igst'), v('cn', 'cgst'), v('cn', 'igst'), v('tally', 'cgst'), v('tally', 'igst'), v('tally', 'cess')], [9, 56, -5.4, -56, -54, -90, -10]);
  assert.ok(W.lines.every(l => H.some(h => l.eff[h]))); // nothing in the made-up client leaves a line of the table empty
  const names = [].concat(...W.lines.map(l => l.list.map(x => x.doc))); ['OLD1', 'RCM1', 'NOITC', 'NEXT'].forEach(n => assert.ok(!names.includes(n), n)); assert.ok(by.tally.list.find(x => x.doc === 'NOG').say.match(/no supplier GSTIN/i));
  const l1 = by.less.list.find(x => x.doc === 'L1'); assert.match(l1.say, /Tally 5%, 8A higher \(18%\)/); assert.match(l1.say, /paper bill/); assert.match(by.more.list[0].say, /Tally 28%, 8A lower \(18%\)/);
});
test('a debit note and a supplier\'s credit note are only suggested as a pair; the answer is the person\'s', () => {
  const { C, R } = whole(); let W = F.why8D(C, R); assert.deepEqual(W.pairs.map(p => [p.tally.doc, p.a8.doc]), [['H1', 'CN-77']]); const g = JSON.stringify(W.total);
  C.why8 = { [W.pairs[0].key]: 'same' }; W = F.why8D(C, R); assert.equal(W.lines.find(l => l.id === 'dn').eff.igst, 0); assert.equal(W.lines.find(l => l.id === 'cn').eff.igst, 0); assert.equal(JSON.stringify(W.total), g); assert.equal(W.pairs[0].ans, 'same');
  const far = whole(); far.C.B2B.find(x => x.no === 'CN-77').date = '2025-12-20'; assert.equal(F.why8D(far.C, far.R).pairs.length, 0);
});
test('a figure in 8A that its bills do not add up to is shown as not explained, to the paisa', () => {
  const { C, R } = whole(); R.rows['8A'] = Object.assign({}, R.rows['8A'], { cgst: R.rows['8A'].cgst + 0.01 }); R.rows['8D'] = Object.assign({}, R.rows['8D'], { cgst: Math.round((R.rows['8D'].cgst + 0.01) * 100) / 100 });
  const W = F.why8D(C, R); assert.equal(W.gap.cgst, 0.01); assert.equal(W.a8gap.cgst, 0.01); assert.equal(W.gap.sgst, 0);
});
test('without the bills of Table 8A nothing is guessed', () => { const { R } = whole(); assert.match(F.why8D(client([pur(A, 'M1', '2025-04-10', 1000, G9(90))], []), R).need, /Table 8A/); });
test('dates are read day first: 03-04-2025 is 3 April', () => {
  assert.equal(F.isoDate('03-04-2025'), '2025-04-03'); assert.equal(F.isoDate('03/04/2025'), '2025-04-03'); assert.equal(F.isoDate(45750), '2025-04-03'); assert.equal(F.isoDate('04-13-2025'), '');
  const D8 = new Function(cut('const dmy = ', '\n') + cut('const xlDay = ', '\n') + 'return { dmy, xlDay };')(); assert.equal(D8.dmy('2025-04-03'), '03-04-2025'); assert.equal(D8.xlDay('2025-04-03'), 45750);
});
