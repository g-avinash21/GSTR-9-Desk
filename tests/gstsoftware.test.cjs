/* The GST software's Excel exports, read the way the page reads a dropped file. Made-up shop; files from make-samples.cjs. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const H = require('./harness.cjs'), DIR = path.join(__dirname, 'samples');
async function client(...names) {
  const p = H.load(), L = [];
  for (const n of names) { p.win.__f = new File([fs.readFileSync(path.join(DIR, n))], n, { lastModified: 1 }); L.push(await p.run('readOne(__f)')); }
  p.win.__r = L;
  const o = p.run('(() => { const L = __r, C = buildClient(L, ""); C._recs = L; loadUser(C); APP.clients[C.key] = C; if (!APP.order.includes(C.key)) APP.order.push(C.key); openClient(C.key); const R = APP.R; return JSON.stringify({ gstin: C.gstin, fy: C.fy, rows: R.rows, files: C.files, issues: C.issues, n2b: (C.B2B || []).length, late: (C.B2B || []).filter(x => x.date > "2026-03-31").length, nx2b: (C.NX2B || []).map(m => [m.period, m.list.length, m.a || 0]), docs: C.NXW ? C.NXW.docs : [], diff: draftDiff(C, R, 1) }); })()');
  return Object.assign(JSON.parse(o), { recs: L.map(r => ({ kind: r.kind, gstin: r.gstin, label: r.label, fy: r.data && r.data.fy })) });
}
const RET = 'sample-returns-2025-26.xlsx', NXT = 'sample-returns-2026-27.xlsx', B1 = 'sample-2b-2025-26.xlsx', B2 = 'sample-2b-2026-27.xlsx', G9 = 'sample-gstr9-export-2025-26.xlsx', HS = 'sample-hsn-table17-2025-26.xlsx';
const row = (c, k, val, tax) => { const r = c.rows[k] || {}; assert.equal(+r.val || 0, val, k + ' value'); if (tax != null) { assert.equal(+r.cgst || 0, tax, k + ' CGST'); assert.equal(+r.sgst || 0, tax, k + ' SGST'); } };

test('SW1: sales at 0% go to Table 5, not 4A or 4B', async () => { const c = await client(RET); row(c, '4A', 2450000, 61250); row(c, '4B', 1320000, 33350); });
test('SW2: nil rated sheet, 0% sales and the amended month are all in 5D; a 0% credit note is in 5H', async () => { const c = await client(RET); row(c, '5D', 3900000); row(c, '5H', 1000); row(c, '4I', 4000, 100); });
test('SW3: a GSTIN correction finds its original under the old GSTIN and adds nothing', async () => { const c = await client(RET); assert.ok(!c.issues.some(i => /without their original/.test(i.title)), 'no "without their original"'); row(c, '4K', 5000, 125); });
test('SW4: total turnover agrees with GSTR-3B', async () => { const c = await client(RET); row(c, '5N', 7670000, 94625); });
test('SW5: no sheet of the report is left unread, and no month is wrongly said to differ', async () => { const c = await client(RET); assert.ok(!c.issues.some(i => /not read/.test(i.title))); assert.ok(!c.issues.some(i => /GSTR-1 and GSTR-3B differ/.test(i.title))); });
test('SW6: whole-year GSTR-2B gives its GSTIN and year', async () => { const c = await client(RET, B1); const b = c.recs[1]; assert.equal(b.gstin.slice(2, 7), 'AAAAA'); assert.equal(b.fy, '2025-26'); assert.equal(+c.rows['8A'].cgst, 47700); });
test('SW7: next year\'s whole-year GSTR-2B never mixes with this year\'s bills', async () => { const c = await client(RET, B1, B2); assert.equal(c.late, 0); assert.equal(c.n2b, 14); assert.ok(c.nx2b.some(m => m[0] === 'April' && m[1] === 2 && !m[2])); });
test('SW8: next year\'s report offers the late invoice and the amended March for Table 10, not October\'s own amendment', async () => { const c = await client(RET, NXT); const d = c.docs.filter(x => x.can); assert.equal(d.length, 2); assert.equal(d.reduce((a, x) => a + x.sg * x.o.val, 0), 50000); assert.equal(d.reduce((a, x) => a + x.sg * x.o.cgst, 0), 1250); });
test('SW9: June is missing in the HSN sheet, and June is named', async () => { const c = await client(RET); const i = c.issues.find(x => /HSN lines do not cover/.test(x.title)); assert.ok(i); assert.match(i.title, /June/); });
test('SW10: the GSTR-9 export is read with its HSN and agrees with Tables 4 to 7', async () => { const c = await client(RET, B1, G9); assert.equal(c.recs[2].kind, 'G9OT'); assert.match(c.recs[2].label, /3 HSN lines/); const k = c.diff.map(x => x.k).filter(x => /^[4-7]/.test(x) && !/^6[CD]/.test(x)); assert.deepEqual(k, []); });
test('SW11: corrected HSN file is known as such', async () => { const c = await client(RET, HS); assert.equal(c.recs[1].kind, 'HSNC'); });
