/* Page rules that need no browser: functions are taken out of index.html by name. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const S = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const cut = (a, b) => { const i = S.indexOf(a); assert.ok(i > 0, a); return S.slice(i, S.indexOf(b, i)); };
const N = new Function("const MONTHS=['April','May','June','July','August','September','October','November','December','January','February','March'];" + cut("const nx3Date = ", "const nx3Txt = ") + ';return { nx3Why, nx3Late, nx3Months };')();
test('next year\'s GSTR-3B: April to October filed by 30 November only', () => {
  const w = (period, on, year) => N.nx3Why({ period, on: on || '', year: !!year }, '2025-26');
  assert.equal(w('April', '2026-05-20'), ''); assert.equal(w('October', '2026-11-30'), ''); assert.equal(w('Jul - Sep'), '');
  assert.match(w('October', '2026-12-01'), /after 30 November 2026/); assert.match(w('November'), /after October 2026/); assert.match(w('Oct - Dec'), /after October/); assert.match(w('', '', true), /whole year/);
});
test('only this year\'s months in the breakup are reported', () => {
  const b = per => ({ per, igst: 0, cgst: 5, sgst: 5, cess: 0 }), C = { fy: '2025-26', NX3B: [{ period: 'May', brk: [b('May 2026'), b('March 2026'), b('April 2025'), b('March 2025'), { per: 'January 2026', cgst: 0 }] }] };
  assert.deepEqual(N.nx3Late(C).map(x => x.b.per), ['March 2026', 'April 2025']);
});
test('the helper inside the page is the one in auto/', () => {
  const k = JSON.parse(S.match(/<script[^>]*id="autoKit"[^>]*>([\s\S]*?)<\/script>/)[1]);
  Object.keys(k).forEach(n => assert.ok(Buffer.from(k[n], 'base64').equals(fs.readFileSync(path.join(__dirname, '..', 'auto', n))), n));
});
test('the gliding highlight shares no name with the glossary words', () => {
  assert.ok(!/position: absolute[^}]*}/.test((S.match(/^\.gl \{[^}]*}/gm) || []).join(''))); assert.equal((S.match(/^\.gl \{/gm) || []).length, 1); assert.ok(!/class="[^"]*seg[^"]*"[^>]* data-gl=/.test(S));
});
test('Excel: a cell with empty text is written blank, so no formula turns into #VALUE!', () => {
  const src = cut("const blank = x => ", "\n"), blank = new Function('none', src + ';return blank;')(new Set(['3']));
  assert.equal(blank('<c r="E38" s="4" t="s"><v>3</v></c>'), '<c r="E38" s="4"/>'); assert.equal(blank('<c r="A1" s="4" t="s"><v>1</v></c>'), '<c r="A1" s="4" t="s"><v>1</v></c>'); assert.equal(blank('<c r="B2" t="str"><f>A1</f><v></v></c>'), '<c r="B2" t="str"><f>A1</f><v></v></c>');
});
/* ---- year report of the GST software: made-up company, made-up figures ---- */
const NUMSRC = cut('function num(v) {', '\n'), PADSRC = cut('const padHsn = ', '\n');
const Y = new Function(NUMSRC + "const GP={num};const MONTHS=['April','May','June','July','August','September','October','November','December','January','February','March'],R2=v=>Math.round((Number(v)||0)*100)/100,NAME_STOP=/^(ENTERPRISES|TRADERS|SERVICES)$/,LS={get:()=>({})},nx3Date=d=>d;const nameLike=(a,b)=>String(b).toUpperCase().includes(String(a).toUpperCase().split(' ')[0]);" + cut("const YRGSW_H = ", "function gswApply(") + ';return { gswRead, gswG1, gswG3, gswDocs, gswMonths, gswSame, gstinOk };')();
const sheet = (name, fy, H, rows) => ({ name, rows: [['', 'Company Name : ', 'MADE UP TRADERS'], ['', 'Return Period : ', fy], ['', 'Report Name : ', name], [], ['Sr. #', 'Month', ...H], ...rows.map((r, i) => [i + 1, ...r])] });
const TX = ['Total Taxable Value', 'Integrated Tax', 'Central Tax', 'State/UT Tax', 'Cess'], IV = ['GSTIN/UIN', 'Party Name', 'Invoice No', 'Invoice Date', 'Invoice Value', 'Rate', 'Total Taxable Value', 'IGST', 'CGST', 'SGST', 'CESS', 'Place Of Supply', 'Reverse Charge', 'Invoice Type'];
const inv = (m, g, no, d, v, ig, cg, type) => [m, g, 'P', no, d, 0, 18, v, ig, cg, cg, 0, 'X', 'No', type || 'Regular'];
const cur = () => Y.gswRead([
  sheet('GSTR3B_Supplies', '2025 - 2026', ['Nature of Supplies', ...TX], [['April', '(a) Outward', 1000, 0, 90, 90, 0], ['April', '(b) Zero', 500, 90, '', '', 0], ['April', '(d) Inward', 100, 0, 9, 9, 0]]),
  sheet('GSTR3B_ITC', '2025 - 2026', ['Details', 'Integrated Tax', 'Central Tax', 'State/UT Tax', 'Cess'], [['April', '(A) ITC Available', '', '', '', ''], ['April', '   (3) Inward RCM', 0, 9, 9, 0], ['April', '   (5) All other ITC', 1, 20, 20, 0], ['April', '(B) ITC Reversed', '', '', '', ''], ['April', '   (2) Others', 0, 5, 5, 0], ['April', '(D) Ineligible ITC', '', '', '', ''], ['April', '   (2) Others', 0, 3, 3, 0]]),
  sheet('GSTR-1-1A_B2B', '2025 - 2026', IV, [inv('April', 'A', '1', 45750, 1000, 0, 90), inv('April', 'S', '2', 45751, 500, 90, 0, 'SEZ Exports with payment')])]);
test('GST software report: this year into GSTR-1 and GSTR-3B, payment never guessed', () => {
  const D = cur(), g1 = Y.gswG1(D).s, g3 = Y.gswG3(D);
  assert.equal(D.fy, '2025-26'); assert.equal(g1.b2b.val, 1000); assert.equal(g1.sezwp.igst, 90); assert.equal(g1.sezwop.val, 0);
  assert.deepEqual([g3.v['4A'].cgst, g3.v['4B2'].cgst, g3.v['4C'].cgst, g3.v['4D2'].cgst], [29, 5, 24, 3]);
  assert.deepEqual([g3.pay.Aigst, g3.pay.Bcgst], [{ payable: 90 }, { payable: 9 }]); assert.equal(Y.gswMonths(D)[0].d.val, 0);
  assert.equal(Y.gswRead([{ name: 'Sheet1', rows: [['HSN', 'Rate']] }]), null);
});
test('GST software report: only next year\'s documents of this year are offered', () => {
  const N = Y.gswRead([sheet('GSTR-1-1A_B2B', '2026 - 2027', IV, [inv('April', 'A', '9', 46110, 70, 0, 6.3), inv('May', 'A', '10', 46150, 80, 0, 7.2), inv('November', 'A', '11', 46111, 60, 0, 5.4)]),
    sheet('GSTR-1-1A_CDN', '2026 - 2027', ['GSTIN/UIN of Recipient', 'Party Name', 'Type of note (Debit/ Credit)', 'Debit Note/ credit note/ Refund voucher No.', 'Debit Note/ credit note/ Refund voucher Date', 'Original Invoice No', 'Original Invoice Date', 'Taxable Value', 'IGST Amount', 'CGST Amount', 'SGST Amount', 'CESS Amount'], [['May', 'S', 'P', 'Credit Note', 'C1', 46150, 'SEZ Exports with payment', '', 500, 90, '', '', ''], ['May', 'A', 'P', 'Credit Note', 'C2', 46150, '10', '', 80, 0, 7.2, 7.2, '']]),
    sheet('GSTR-1-1A_B2B Amendment', '2026 - 2027', ['GSTIN/UIN', 'Party Name', 'Original Supplier Invoice No', 'Original Supplier Invoice Date', 'Revised Invoice No', 'Revised Invoice Date', 'Taxable value', 'IGST Amount', 'CGST Amount', 'SGST Amount'], [['July', 'A', 'P', '1', 45750, '1', 45750, 900, 0, 81, 81]])]);
  const d = Y.gswDocs(N, cur(), '2025-26').map(x => [x.t, x.no, x.sg, x.o.val, x.late]);
  assert.deepEqual(d, [['Invoice', '9', 1, 70, false], ['Invoice', '11', 1, 60, true], ['Credit note', 'C1', -1, 500, false], ['Amended invoice', '1', -1, 100, false]]);
});
test('GST software report: another client is not taken for this one', () => {
  assert.equal(Y.gswSame('S.D ENTERPRISES', { name: 'KAVERI ENTERPRISES' }), false); assert.equal(Y.gswSame('S.D ENTERPRISES', { name: 'S D Enterprises' }), true);
  assert.equal(Y.gstinOk('27AAPFU0939F1ZV'), true); assert.equal(Y.gstinOk('27AAPFU0939F1ZX'), false);
});
/* ---- GSTR-9 draft in the Offline Tool layout: made-up GSTIN and figures ---- */
const R2t = v => Math.round((Number(v) || 0) * 100) / 100;
const draftRead = new Function('R2', cut("const DR_NOTE = ", "function draftClear(") + ';return draftRead;')(R2t);
test('GSTR-9 draft file: splits, sub rows, tax paid and the old block below it', () => {
  const T = 'Goods and Services Tax - GST GSTR-9 Offline Tool (v2.1)', tax = ['Central Tax', 'State Tax / UT Tax', 'Integrated Tax', 'Cess'];
  const D = draftRead([{ name: 'Home', rows: [[T], ['gstin', '', 'rety'], ['27AAPFU0939F1ZV', '', '2025-26']] },
    { name: '4 Outward', rows: [[T], ['Nature of Supplies', '', 'Taxable Value (₹)', '(Amount in ₹)'], ['', '', '', ...tax], [4, 'Details'], ['B', 'B2B', 1000, 90, 90, 0, 0]] },
    { name: '6 ITC availed', rows: [[T], ['', '', '', ...tax], ['6', 'Details'], ['A', 'Total', '', 50, 50, 0, 0], ['B', 'Inward', 'Inputs', 30, 30, 0, 0], ['', '', 'Capital Goods', 15, 15, 0, 0], ['', '', 'Input Services', 5, 5, 0, 0], ['F', 'Import of services', '', 0, 0, 7, 0]] },
    { name: '7 ITC Rev', rows: [[T], ['', '', ...tax], ['7', 'Details'], ['H1', 'Other', 1, 1, 0, 0], ['H2', 'Other', 2, 2, 0, 0]] },
    { name: '9 Tax Paid', rows: [[T], ['9', 'Details'], ['Description', '', 'Tax Payable (₹)', 'Paid through cash (₹)', 'Paid through ITC (₹)'], ['', '', '', '', ...tax], ['A', 'Integrated Tax', 100, 40, 10, 20, 30, 0], ['H', 'Other', 0, 0, 0, 0, 0, 0], [T], ['A', 'Integrated Tax', 999]] },
    { name: '10 PY', rows: [[T], ['', '', 'Taxable Value (₹)', ...tax], ['11', 'Reduced', 200, 0, 0, 36, 0]] }, { name: '14 Differential tax', rows: [[T], ['14', 'Differential'], ['Description', '', 'Payable (₹)', 'Paid (₹)'], ['A', 'Integrated Tax', 0, 5], ['E', 'Interest', 2, 2]] }]);
  assert.deepEqual([D.gstin, D.fy, D.rows['4B'].val, D.rows['6B_i'].cgst, D.rows['6B_c'].cgst, D.rows['6B_s'].cgst, D.rows['6F'].igst, D.rows['7H'].cgst], ['27AAPFU0939F1ZV', '2025-26', 1000, 30, 15, 5, 7, 3]);
  assert.deepEqual(D.t9['9A'], { payable: 100, cash: 40, cgst: 10, sgst: 20, igst: 30, cess: 0 }); assert.deepEqual([D.rows['11'].val, D.rows['11'].igst, D.t14.igst.paid, D.t14.int.payable], [200, 36, 5, 2]);
  assert.equal(draftRead([{ name: 'Sheet1', rows: [['GSTR-9C Offline'], ['A', 1]] }]), null);
});
test('HSN sheet kept as per cent: 0.18 is read as 18, a true 0.25% rate stays', () => {
  const f = new Function('num', PADSRC + cut("function parsePortalHSN(", "/* a home-made HSN working") + ';return parsePortalHSN;')(v => +v || 0), H = ['HSN Code', 'Description', 'UQC', 'Total quantity', 'Total Taxable value', 'Rate of Tax (%)', 'Integrated Tax', 'Central Tax', 'State/UT Tax', 'Cess'];
  assert.deepEqual(f([H, ['9987', 'a', 'NA', 0, 1000, 0.18, 180, 0, 0, 0], ['7102', 'b', 'NA', 0, 10000, 0.25, 25, 0, 0, 0]], '17').list.map(x => x.rate), [18, 0.25]);
});
test('HSN sheet: the rate is not read from the "concessional rate" column', () => {
  const f = new Function('num', PADSRC + cut("function parsePortalHSN(", "/* a home-made HSN working") + ';return parsePortalHSN;')(v => +v || 0);
  assert.equal(f([['HSN Code*', 'Description', 'UQC *', 'Total quantity*', 'Total Taxable value (₹)*', 'Is supply applicable for concessional rate of tax*', 'Rate of Tax (%)*', 'Integrated Tax (₹)', 'Central Tax (₹)', 'State/UT Tax (₹)', 'Cess'], ['9987', '', 'NA', 0, 100, 'No', 18, 18, 0, 0, 0]], '17').list[0].rate, 18);
});
/* ---- the papers: made-up figures ---- */
const SUM = new Function('GE2', 'const R2=v=>Math.round((Number(v)||0)*100)/100;' + cut("const SW_H = [", ", swSum") + ", swSum = o => R2(SW_H.reduce((t, h) => t + (+((o || {})[h[0]]) || 0), 0));" + cut("const paperChecks = ", "function swModel(") + ';return { sumTables, swNumber, paperChecks };')({});
test('all tables in one look: each total is the sum of its own row, Table 9 and 14 balance', () => {
  const o = (val, cgst, sgst, igst) => ({ val, cgst, sgst, igst }), R = { rows: { '4N': o(100, 9, 9, 1), '6O': o(0, 5, 5, 0), '10': o(10, 1, 1, 0), '11': o(0, 0, 0, 0) }, hs: { total: o(100, 9, 9, 0) }, t9: { '9A': { payable: 20, cash: 12, igst: 8, paid: 20, diff: 0 } }, lf: { days: 0, perAct: 50 } };
  const [a, b] = SUM.sumTables(R, { adj: { '14': { cgst: 1, sgst: 0.5 } } });
  a.rows.forEach(q => assert.equal(q[q.length - 1], Math.round(q.slice(3, -1).reduce((t, x) => t + x, 0) * 100) / 100)); assert.equal(a.rows.find(q => q[0] === '4')[6], 19); assert.equal(a.rows.find(q => q[0] === '19')[6], 0);
  assert.deepEqual(b.rows, [['9', b.rows[0][1], 20, 12, 8, 20, 0], ['14', b.rows[1][1], 2, '', '', 1.5, 0.5]]);
});
test('papers: numbers have no gap, references follow them, explained points stay out', () => {
  const M = SUM.swNumber([{ h: '1. A', rows: [['x', 'See parts 4 and 6']] }, { h: 'S. B' }, { h: '4. C', p: 'See part 7 for more.' }, { h: '6. D', rows: [['Rule in part 6 stays']] }, { h: '7. E' }]);
  assert.deepEqual(M.map(s => s.h), ['1. A', '2. B', '3. C', '4. D', '5. E']); assert.equal(M[0].rows[0][1], 'See parts 3 and 4'); assert.equal(M[2].p, 'See part 5 for more.'); assert.equal(M[3].rows[0][0], 'Rule in part 6 stays');
  assert.deepEqual(SUM.paperChecks({ checks: [{ sev: 'fix', id: 1 }, { sev: 'info', id: 2 }, { sev: 'info', id: 3, conf: {} }] }).map(x => x.id), [1, 3]);
});
test('a big amount printed on two lines is joined, and nothing else is', () => {
  const isN = s => /^-?[\d,]*\d\.\d\d$/.test(s), j = new Function(cut("function joinWrapped(", "/* ---------- PDF text -> rows") + ';return joinWrapped;')(), it = (s, r) => ({ s, x: r - 10, w: 10 });
  const R = [{ p: 1, y: 100, items: [it('Integrated', 40), it('1025100.', 116), it('101775.0', 320), it('5.00', 400)] }, { p: 1, y: 90, items: [it('tax', 30), it('00', 116), it('0', 320), it('00', 500)] }, { p: 1, y: 40, items: [it('00', 116)] }];
  j(R, isN); assert.deepEqual(R.map(r => r.items.map(i => i.s)), [['Integrated', '1025100.00', '101775.00', '5.00'], ['tax', '00'], ['00']]);
});
test('interest on credit wrongly used: from the filing date or the due date, whichever is earlier', () => {
  const f = new Function("const R2=v=>Math.round(v*100)/100,MONTHS=['April','May','June','July','August','September','October','November','December','January','February','March'];" + cut("function creditInt(", "function monthGaps(") + ';return creditInt;')();
  const a = f(2614.5, 'May', '2025-26', '2025-06-17', new Date(2026, 11, 25)); assert.deepEqual([a.days, a.amt], [556, 716.87]);
  assert.equal(f(1000, 'November', '2025-26', '2025-12-28', new Date(2025, 11, 30)).days, 10); assert.equal(f(1000, 'March', '2025-26', '2026-04-20', new Date(2026, 3, 21)).days, 1); assert.equal(f(1000, 'May', '2025-26', '', new Date()), null);
});
/* ---- rules from the November/December 2026 audit: made-up figures ---- */
test('HSN codes: a leading zero lost in Excel comes back; service codes and words are left alone', () => {
  const f = new Function(PADSRC + ';return padHsn;')(); assert.deepEqual([801, 80131, 9987, '998713', '08013100', 'abc', ''].map(f), ['0801', '080131', '9987', '998713', '08013100', '', '']);
});
test('sales returns come off the sales of their own rate', () => {
  const f = new Function('R2', cut('function netSales(l) {', '/* Default Table 9 rows of 9C:') + ';return netSales;')(v => Math.round((+v || 0) * 100) / 100);
  assert.deepEqual(f([{ name: 'S18', amount: 100000, rate: 18 }, { name: 'R18', amount: -20000, rate: 18 }, { name: 'S5', amount: 500, rate: 5 }]).map(x => [x.name, x.amount]), [['S18', 80000], ['S5', 500]]);
  const l = [{ name: 'S', amount: 5, rate: 5 }]; assert.equal(f(l), l);
});
test('a 9C reason longer than the file takes is said so', () => {
  const f = new Function(cut('const rsnNote = ', '\n') + ';return rsnNote;')(); assert.match(f('x'.repeat(520)), /only the first 500/); assert.match(f('x'.repeat(450)), /450 of 500/); assert.ok(!/characters/.test(f('short')));
});
test('nothing in the page writes into Tally, and no client is named', () => {
  const own = S.slice(S.indexOf('/* ---------- Auto mode: GSTR-9 Desk Auto')); assert.ok(!/\/tally\/import|ACTION="Cancel"|Cancel in Tally now/.test(S)); assert.ok(own.length > 1000);
  assert.ok(!/<TALLYREQUEST>\s*(Import|Execute)/i.test(fs.readFileSync(path.join(__dirname, '..', 'auto', 'auto.cjs'), 'utf8')));
});

/* ---- JSON stopped only when the file itself would be wrong ---- */
const JW = new Function(cut('function jsonOpen(R, form)', 'function jsonGate(') + ';return { jsonOpen, jsonSig };')();
test('JSON stops for a missing return, sales without HSN or a failed Double-check only', () => {
  const R = (checks, o) => Object.assign({ checks, S: { G1: {}, G3: {} }, dc: { n: 5, bad: 0 } }, o), ids = (r, f) => JW.jsonOpen(r, f || '9').map(x => x.id), fix = (id, detail) => ({ sev: 'fix', id, title: id, detail });
  assert.deepEqual(ids(R([fix('f-tann'), fix('c-5a'), { sev: 'check', id: 'h-blank', title: 'A' }])), []);
  assert.deepEqual(ids(R([fix('h-blank'), fix('f-g3m')])), ['h-blank', 'f-g3m']); assert.deepEqual(ids(R([fix('h-blank')]), '9C'), []);
  assert.deepEqual(ids(R([], { S: {}, dc: null })), ['f-g1', 'f-g3', 'dc-x']);
  const h = fix('dc-x', 'Table 17, sales whose HSN is not known'); assert.deepEqual(ids(R([h, fix('h-blank')], { dc: { n: 5, bad: 1 } })), ['h-blank']); assert.deepEqual(ids(R([h], { dc: { n: 5, bad: 2 } })), ['dc-x']);
});
test('JSON: the same open items do not ask twice, changed ones do', () => {
  const a = { id: 'h', t: 'x', d: '100' }, b = { id: 'g', t: 'y', d: '' };
  assert.equal(JW.jsonSig([a, b]), JW.jsonSig([b, a])); assert.notEqual(JW.jsonSig([a]), JW.jsonSig([{ id: 'h', t: 'x', d: '200' }]));
});
/* ---- HSN summary in the GST software layout: made-up GSTIN and figures ---- */
const HC = new Function(PADSRC + NUMSRC + 'const GP={num,padHsn};' + cut('function gstinOk(', 'function gswRead(') + cut('const GSW_HEAD = ', 'function hsnForGsw(').replace(/const HSNC_KEY[\s\S]*?(?=function parseHsnCorrected)/, '') + ';return { hsnFileOwner, parseHsnCorrected };')();
test('HSN summary: its name tells the GSTIN and the year, and only when both are right', () => {
  const o = HC.hsnFileOwner;
  assert.deepEqual(o('27AAPFU0939F1ZV_HSN_Summary_2025 - 202626_12_2026_15_16_14.xlsx'), { gstin: '27AAPFU0939F1ZV', fy: '2025-26' });
  assert.deepEqual(o('b87ceacb-27AAPFU0939F1ZV_HSN_Summary_2025_-_202626_12_2026_15_16_14.xlsx'), { gstin: '27AAPFU0939F1ZV', fy: '2025-26' });
  assert.deepEqual(o('27AAPFU0939F1ZX_HSN_Summary_2025-26.xlsx'), { fy: '2025-26' }); assert.deepEqual(o('HSN_Table17_Made up_FY2025-26.xlsx'), { fy: '2025-26' });
  assert.deepEqual(o('hsn 26_12_2026_15_16_14.xlsx'), {}); assert.deepEqual(o('HSN summary (1).xlsx'), {});
});
test('HSN summary: columns in the right heads, one line per unit', () => {
  const H = ['HSN Code', 'UQC', 'Total Quantity', 'Taxable Value', 'GST %', 'CGST', 'SGST', 'IGST', 'Cess'], D = HC.parseHsnCorrected([H, [7308, 'NOS-NUMBERS', 3, 1000, 18, 90, 90, 0, 0], [7308, 'OTH-OTHERS', 2, 500, 18, 0, 0, 90, 5]]);
  assert.deepEqual(D.list.map(x => [x.hsn, x.uqc, x.qty, x.val, x.rate, x.cgst, x.sgst, x.igst, x.cess]), [['7308', 'NOS', 3, 1000, 18, 90, 90, 0, 0], ['7308', 'OTH', 2, 500, 18, 0, 0, 90, 5]]);
  assert.equal(HC.parseHsnCorrected([H]), null);
});
/* ---- credit above Tally, and which HSN list is used: made-up figures ---- */
const UB = new Function(cut('function unbookedMonths(', 'const mthName = ') + cut('function hsncBehind(', '/* Credit in GSTR-3B above Tally') + ';return { unbookedMonths, hsncBehind };')();
test('credit above Tally is named only when whole months of bills agree in every head', () => {
  const b = (date, c, i) => ({ date, doc: date, eff: { cgst: c, sgst: c, igst: i || 0, cess: 0 } }), n = (c, i) => ({ cgst: c, sgst: c, igst: i || 0, cess: 0 }), f = UB.unbookedMonths;
  const L = [b('2025-11-08', 700), b('2025-11-20', 300.25), b('2025-12-11', 400), b('2026-02-02', 900)];
  assert.deepEqual(f(L, n(1000.25)).months, ['2025-11']); assert.equal(f(L, n(1000.25)).list.length, 2); assert.deepEqual(f(L, n(1300)).months, ['2025-12', '2026-02']);
  assert.equal(f(L, n(700)), null); assert.equal(f(L, n(1000.25, 50)), null); assert.equal(f(L, n(50)), null); assert.equal(f([], n(1000)), null);
  assert.equal(f([b('2025-11-08', 500), b('2025-12-08', 500)], n(500)), null);
});
test('an older HSN file does not replace a fuller list in the draft', () => {
  const C = (draft, file) => ({ G1: { s: { b2b: { val: 1000 }, cdnr: { val: 0 } } }, G9D: { hsn: { list: [{ val: draft }] } }, HSNC: { list: [{ val: file }] } });
  assert.equal(UB.hsncBehind(C(1000, 800)), true); assert.equal(UB.hsncBehind(C(1000, 1000)), false); assert.equal(UB.hsncBehind(C(800, 1000)), false); assert.equal(UB.hsncBehind({ HSNC: {} }), false);
});
/* ---- DRC-03 working: made-up figures ---- */
const DI = new Function(cut('const DRC_HN = ', 'function drcSheet(') + ';return drcItems;')();
test('DRC-03 working: one item for each finding, bills joined only when the amounts agree', () => {
  const ln = (what, head, amt, from) => ({ what, head, amt, from: from || 'GSTR-9 Table 7', cond: 'If wrong.' }), ub = { months: ['2025-11'], list: [{ eff: { cgst: 60, sgst: 60 } }, { eff: { cgst: 40.5, sgst: 40.5 } }] };
  const a = DI([ln('Reversal added in Table 7, not made in GSTR-3B', 'Central', 100.5), ln('Reversal added in Table 7, not made in GSTR-3B', 'State/UT', 100.5)], ub); assert.equal(a.length, 1); assert.equal(a[0].ub, ub); assert.deepEqual([a[0].kind, a[0].t], ['itc', { cgst: 100.5, sgst: 100.5 }]);
  const b = DI([ln('Tax payable more than tax paid', 'Integrated', 70, 'GSTR-9 Table 9'), ln('Interest on the differential tax not paid', 'Interest', 5), ln('Tax on unreconciled excess ITC', 'Central', 9, 'GSTR-9C Table 16')], ub);
  assert.deepEqual(b.map(x => [x.kind, x.form, !!x.ub]), [['tax', '9', false], ['itc', '9C', false], ['itc', '9', true]]); assert.deepEqual(DI([], null), []);
});
/* ---- files added later join the client: made-up names ---- */
const JR = new Function('const CORE=["G1","G1M","G3Y","G3M","G9","G9C"],FY_PREV=f=>(+f.slice(0,4)-1)+"-"+String(+f.slice(2,4)).padStart(2,"0");' + cut('function joinRecs(', 'function splitByGstin(') + ';return { joinRecs, joinTo };')();
test('files added from another folder keep the ones already read', () => {
  const f = (kind, name, home, v) => ({ kind, name, path: home ? home + '/' + name : name, _home: home || '', _batch: home ? 'b1' : 'b0', v }), n = L => L.map(x => x.name + (x.v || '')), j = JR.joinRecs;
  const old = [f('TANN', 't.json', 'A'), f('G3Y', '3b.pdf', 'A', 1), f('B2B', '8a.zip')];
  assert.deepEqual(n(j(old, [f('G1', '1.pdf', 'B')])), ['1.pdf', 't.json', '3b.pdf1', '8a.zip']);
  assert.deepEqual(n(j(old, [f('G3Y', '3B.PDF', '', 2)])), ['3B.PDF2', 't.json', '8a.zip']);
  assert.deepEqual(n(j(old, [f('G3Y', '3b.pdf', 'A', 3)])), ['3b.pdf3', '8a.zip']); // the folder read again
  const two = j(old, [Object.assign(f('G1', '1.pdf', 'A'), { _batch: 'b2' })]); assert.equal(two.length, 4); // another folder with the same name
  assert.deepEqual(n(j(two, [Object.assign(f('G3Y', '3b.pdf', 'A', 9), { _batch: 'b3' })])), ['3b.pdf9', '1.pdf', '8a.zip']); // the first read again: the second stays
});
test('added files go to the right client only', () => {
  const open = { key: 'X|2025-26', gstin: 'X', fy: '2025-26' }, cl = { 'X|2025-26': open }, to = (C, part) => JR.joinTo(C, part, open, cl);
  assert.equal(to({ key: 'X|2025-26', gstin: 'X', fy: '2025-26' }, []), open);
  assert.equal(to({ key: 'Y|2025-26', gstin: 'Y', fy: '2025-26' }, [{ kind: 'G1', gstin: 'Y', fy: '2025-26' }]), null);
  assert.equal(to({ key: 'X|2024-25', gstin: 'X', fy: '2024-25' }, [{ kind: 'G9', gstin: 'X', fy: '2024-25' }]), open);
  assert.equal(to({ key: 'X|2024-25', gstin: 'X', fy: '2024-25' }, [{ kind: 'G1', gstin: 'X', fy: '2024-25' }]), null);
  assert.equal(to({ key: 'client|2025-26', gstin: '', fy: '2025-26' }, [{ kind: 'TANN', fy: '2025-26' }]), open);
});
