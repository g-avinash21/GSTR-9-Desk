const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { start, BOOK } = require('./fake-tally.cjs');
let T, A;
test.before(async () => { T = await start(); process.env.G9_TALLY = T.url; process.env.G9_DOWNLOADS = fs.mkdtempSync(path.join(os.tmpdir(), 'g9')); process.env.G9_PAUSE = '0'; const d = fs.mkdtempSync(path.join(os.tmpdir(), 'g9c')); fs.copyFileSync(path.join(__dirname, '..', 'auto', 'auto.cjs'), path.join(d, 'auto.cjs')); A = require(path.join(d, 'auto.cjs')); /* a copy: its logs and settings stay out of the repo */ });
test.after(() => T.close());
test.beforeEach(() => { T.opt.followTyped = true; T.opt.screen = ['20250401', '20260331']; T.opt.book = BOOK; T.log.length = 0; });

test('A: every request carries typed dates, none a plain one', async () => {
  assert.equal(A.tDate('20250401'), '1-Apr-2025'); assert.throws(() => A.tDate('x'));
  for (const x of [A.tdlReport({ route: 'Voucher', fields: [['Date', 'date']] }, '20250401', '20250430', '', 0), A.tdlReportAll('20250401', '20250430', '')]) assert.match(x, /<SVFROMDATE TYPE="Date">1-Apr-2025<\/SVFROMDATE><SVTODATE TYPE="Date">30-Apr-2025<\/SVTODATE>/);
  await A.tallyVouchers('', '2025-26'); assert.ok(T.log.length > 12); assert.ok(!T.log.some(x => /<SV(FROM|TO)DATE>\d{8}/.test(x)));
});
test('A: vouchers of the year only, each once; next year\'s bill with the same type and number stays out (C)', async () => {
  T.opt.screen = ['20250401', '20261130'];
  const V = await A.tallyVouchers('', '2025-26'); assert.deepEqual(V.list.map(v => v.g), ['g1', 'g2', 'g3', 'g5']); assert.equal(V.list[0].led.length, 4);
});
test('A: when Tally ignores the dates, other periods are dropped and nothing is doubled', async () => {
  T.opt.followTyped = false; T.opt.screen = ['20250401', '20261130'];
  const V = await A.tallyVouchers('', '2025-26'); assert.deepEqual(V.list.map(v => v.g), ['g1', 'g2', 'g3', 'g5']); assert.equal(V.list[0].led.length, 4); assert.ok(V.outside > 0);
});
test('A: only another period in the answer is an error, never an empty year', async () => {
  T.opt.followTyped = false; T.opt.screen = ['20260401', '20261130']; await assert.rejects(A.tallyVouchers('', '2025-26'), /only of other dates/);
});
test('B: "Primary" is not a group; the top group is found by walking up', async () => {
  const V = await A.tallyVouchers('', '2025-26'), L = Object.fromEntries(V.ledgers.list.map(l => [l.name, l.primary]));
  assert.equal(L['GST Sales @ 5%'], 'Sales Accounts'); assert.equal(L['Input IGST 18%'], 'Duties & Taxes'); assert.equal(L['Shop A'], 'Sundry Debtors'); assert.ok(!Object.values(L).some(x => /primary/i.test(x)));
  assert.equal(V.list[0].led.find(l => l.n === 'GST Sales @ 5%').pg, 'Sales Accounts');
});
test('D: every month tied to the Profit & Loss; the odd month and entry are named', async () => {
  const V = await A.tallyVouchers('', '2025-26'), t = await A.tallyTieOut('', '2025-26', V); assert.equal(t.months.length, 12); assert.equal(t.ok, false);
  const bad = t.months.filter(m => Math.abs(m.sales.gap) > 1 || Math.abs(m.purchases.gap) > 1); assert.deepEqual(bad.map(m => m.m), ['2025-07']);
  assert.equal(bad[0].sales.gap, 300); assert.equal(bad[0].sales.other, 300); assert.equal(bad[0].sales.left, 0); assert.equal(bad[0].sales.list[0].no, '7');
  assert.equal(t.months[1].purchases.bills, 2000); assert.equal(t.months[2].sales.books, -100);
  T.opt.book = BOOK.filter(v => v.g !== 'g4'); assert.equal((await A.tallyTieOut('', '2025-26', await A.tallyVouchers('', '2025-26'))).ok, true);
});
test('D: a Tally that ignores the dates gives no false verdict', async () => {
  const V = await A.tallyVouchers('', '2025-26'); T.opt.followTyped = false; const t = await A.tallyTieOut('', '2025-26', V); assert.equal(t.ok, false); assert.match(t.error, /same balance/);
});
test('datecheck: two requests, one day', async () => { await A.datecheck('20250410'); assert.equal(T.log.length, 2); });
