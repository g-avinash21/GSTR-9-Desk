/* The helper on answers that go wrong: cut short, slow, of another company or registration, from another web page.
   Made-up companies, GSTINs and figures; a made-up Tally; no real Tally, portal or browser. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const G1 = '29AAAAA0000A1Z5', G2 = '27AAAAA0000A1Z9', tmp = n => fs.mkdtempSync(path.join(os.tmpdir(), n));
const DL = tmp('g9h'), APP = tmp('g9i'); let T, A;
const rep = rows => '<ENVELOPE>' + rows.map(r => r.map((v, i) => { const k = String(i + 1).padStart(2, '0'); return '<F' + k + '>' + v + '</F' + k + '>'; }).join('')).join('') + '</ENVELOPE>';
// one made-up company with two bills; every answer can be replaced for a test
const base = () => ({ open: 'Sharma Traders 2025-26', gst: [G1], hook: null, log: [], inside: 0, most: 0, delay: 0,
  led: [['a1', 'Shop A', -1180], ['a1', 'Sales 18%', 1000], ['a1', 'CGST 9%', 90], ['a1', 'SGST 9%', 90], ['b1', 'Mill B', 590], ['b1', 'Purchase 18%', -500], ['b1', 'IGST In', -90]],
  day: { a1: '2025-04-10', b1: '2025-05-12' }, gstMasters: '<LEDGER NAME="CGST 9%" RESERVEDNAME=""><GSTDUTYHEAD>Central Tax</GSTDUTYHEAD></LEDGER><LEDGER NAME="Purchase 18%" RESERVEDNAME=""><GSTDETAILS.LIST><APPLICABLEFROM>20170701</APPLICABLEFROM><TAXABILITY>Taxable</TAXABILITY><ISREVERSECHARGEAPPLICABLE>Yes</ISREVERSECHARGEAPPLICABLE></GSTDETAILS.LIST></LEDGER>',
  sales: '<LEDGER NAME="Sales 18%" RESERVEDNAME=""><CLOSINGBALANCE>1000.00</CLOSINGBALANCE></LEDGER>' });
let W = base();
function answer(b) {
  const id = (b.match(/<ID>([^<]+)/) || [])[1], f8 = d => { const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], m = b.match(new RegExp('<' + d + ' TYPE="Date">(\\d+)-(\\w{3})-(\\d{4})')); return m ? m[3] + '-' + String(M.indexOf(m[2]) + 1).padStart(2, '0') + '-' + m[1].padStart(2, '0') : ''; };
  const from = f8('SVFROMDATE'), to = f8('SVTODATE'), on = g => W.day[g] >= from && W.day[g] <= to;
  if (id === '$$String') return '<ENVELOPE><RESULT>' + (/G9DeskCur/.test(b) ? W.open : 'ok') + '</RESULT></ENVELOPE>';
  if (/G9DeskTaxUnits/.test(id)) return '<ENVELOPE>' + W.gst.map(g => '<TAXUNIT><GSTREGNUMBER>' + g + '</GSTREGNUMBER></TAXUNIT>').join('') + '</ENVELOPE>';
  if (id === 'GSTR9 Returns') { const r = (b.match(/<SVGSTREGISTRATION>([^<]+)/) || [])[1]; return '<ENVELOPE><GSTRRETVIEWPARTICULARS>Input Tax Credit</GSTRRETVIEWPARTICULARS><GSTRIGSTAMOUNT>' + (W.follows && r === G1 ? 111 : W.follows && r === G2 ? 222 : 333) + '</GSTRIGSTAMOUNT></ENVELOPE>'; }
  if (id === 'G9DeskGroups') return '<ENVELOPE><GROUP NAME="Sales Accounts" RESERVEDNAME="Sales Accounts"><CLOSINGBALANCE>1000.00</CLOSINGBALANCE></GROUP><GROUP NAME="Purchase Accounts" RESERVEDNAME="Purchase Accounts"><CLOSINGBALANCE>-500.00</CLOSINGBALANCE></GROUP></ENVELOPE>';
  if (id === 'G9DeskGroupTree') { const s = W.day.a1 <= to && from ? 1000 : 0, p = W.day.b1 <= to && from ? -500 : 0; return '<ENVELOPE><GROUP NAME="Sales Accounts" RESERVEDNAME="Sales Accounts"><PARENT>&#4; Primary</PARENT><CLOSINGBALANCE>' + s + '</CLOSINGBALANCE></GROUP><GROUP NAME="Purchase Accounts" RESERVEDNAME="Purchase Accounts"><PARENT>&#4; Primary</PARENT><CLOSINGBALANCE>' + p + '</CLOSINGBALANCE></GROUP></ENVELOPE>'; }
  if (id === 'G9DeskSalesLedgers') return '<ENVELOPE>' + W.sales + '</ENVELOPE>';
  if (/^G9DeskExp/.test(id)) return '<ENVELOPE>' + ((W.exp || {})[id] || '') + '</ENVELOPE>';
  if (id === 'G9DeskLedGST') return '<ENVELOPE>' + W.gstMasters + '</ENVELOPE>';
  if (id === 'G9DeskReport') {
    if (/<TYPE>Ledger</.test(b)) return rep([['Sales 18%', 'Sales Accounts', '', ''], ['Purchase 18%', 'Purchase Accounts', '', ''], ['CGST 9%', 'Duties &amp; Taxes', '', '']]);
    if (/InventoryEntries/.test(b)) return rep([]);
    if (/AllLedgerEntries/.test(b)) return rep(/Flt03">NOT/.test(b) ? [] : W.led.filter(l => on(l[0])).map(([g, n, a]) => [g, n, a, '', '', '', W.day[g]]));
    return rep([['a1', '2025-04-10', 'Sales', '1', '', '', 'Shop A', 'S', '', '', '', '', ''], ['b1', '2025-05-12', 'Purchase', '1', 'M1', '', 'Mill B', 'P', '', '', '', '', '']].filter(r => on(r[0])).map(r => /<FIELD NAME="G9F03"/.test(b) ? r : r.slice(0, 2)));
  }
  return '<ENVELOPE></ENVELOPE>';
}
test.before(async () => {
  const srv = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', async () => { W.log.push(b); W.most = Math.max(W.most, ++W.inside); const x = W.hook && W.hook(b, W.log.length); if (x && x.cut) { r.writeHead(200, { 'Content-Length': 9999 }); r.write('<ENVELOPE>'); setTimeout(() => r.destroy(), 20); W.inside--; return; }
    if (x && x.wait) await new Promise(z => setTimeout(z, x.wait)); W.inside--; r.end(x && x.body !== undefined ? x.body : answer(b)); }); });
  await new Promise(z => srv.listen(0, '127.0.0.1', z)); T = srv;
  Object.assign(process.env, { G9_TALLY: 'http://127.0.0.1:' + srv.address().port, G9_DOWNLOADS: DL, G9_PAUSE: '0' });
  fs.copyFileSync(path.join(__dirname, '..', 'auto', 'auto.cjs'), path.join(APP, 'auto.cjs')); A = require(path.join(APP, 'auto.cjs')); A.CFG.pauseRatio = 0;
});
test.after(() => { T.closeAllConnections && T.closeAllConnections(); T.close(); });
test.beforeEach(() => { W = base(); Object.assign(A.SYNC, { running: false, cancel: false }); delete A.CFG.pieceMs; delete A.CFG.busyMs; });
const sync = o => A.tallySync(Object.assign({ company: '__current__', gstin: G1, fy: '2025-26', name: 'Sharma Traders' }, o)), read = r => JSON.parse(Buffer.from(r.files[0].b64, 'base64'));
const F = () => path.join(DL, 'GSTR-9 Desk', 'Sharma Traders', 'FY25-26', 'Tally_AnnualComputation_' + G1 + '_FY2025-26.json');

test('amounts: every way Tally writes one; anything else is an error, never nil', () => {
  for (const [t, n] of [['', 0], ['1,18,000.00', 118000], ['-1,180.00', -1180], ['(-)500.00', -500], ['8300.00 Cr', 8300], ['8300.00 Dr', -8300], ['Rs. 8300.00', 8300], ['₹ 12', 12], ['$100.00 @ Rs. 83/$ = Rs. 8300.00', 8300], ['-$100.00 @ Rs. 83/$ = -Rs. 8300.00', -8300], ['(25.50)', -25.5]]) assert.equal(A.amt(t), n, t);
  for (const t of ['abc', '10 x 20', '1.2.3']) assert.throws(() => A.amt(t), /not a number/);
});
test('ledger names are read past an empty RESERVEDNAME; duty head and reverse charge arrive', async () => {
  const V = await A.tallyVouchers('', '2025-26'), L = Object.fromEntries(V.ledgers.list.map(l => [l.name, l]));
  assert.ok(!('' in L)); assert.equal(L['CGST 9%'].duty, 'Central Tax'); assert.equal(L['Purchase 18%'].rcm, true); assert.equal(V.list[0].led.find(l => l.n === 'CGST 9%').h, 'Central Tax');
  assert.deepEqual(A.masters('<X><LEDGER NAME="Input &lt;Old&gt; &#2358;" RESERVEDNAME=""></LEDGER></X>', 'LEDGER').map(x => x.name), ['Input <Old> श']);
  assert.throws(() => A.masters('<LEDGER RESERVEDNAME=""></LEDGER>', 'LEDGER'), /without a name/);
});
test('sales ledgers: a return is minus; a rate changed in the year is not one rate; cess is not the rate', async () => {
  const blk = (d, i, c) => '<GSTDETAILS.LIST><APPLICABLEFROM>' + d + '</APPLICABLEFROM><STATEWISEDETAILS.LIST>' + [['CGST', i / 2], ['SGST/UTGST', i / 2], ['IGST', i], ['Cess', c || 0]].map(([h, r]) => '<RATEDETAILS.LIST><GSTRATEDUTYHEAD>' + h + '</GSTRATEDUTYHEAD><GSTRATE> ' + r + '</GSTRATE></RATEDETAILS.LIST>').join('') + '</STATEWISEDETAILS.LIST></GSTDETAILS.LIST>';
  W.sales = [['Sales 18%', '100000.00', ''], ['Sales Return 18%', '-20000.00', ''], ['Biscuits', '500.00', blk('20170701', 12) + blk('20250922', 5)], ['Cars', '700.00', blk('20170701', 28, 36)], ['Old change', '9.00', blk('20170701', 28) + blk('20190401', 18)]].map(([n, v, g]) => '<LEDGER NAME="' + n + '" RESERVEDNAME=""><CLOSINGBALANCE>' + v + '</CLOSINGBALANCE>' + g + '</LEDGER>').join('');
  const S = await A.tallySalesLedgers('', '2025-26'); assert.deepEqual(S.map(x => [x.name, x.amount, x.rate]), [['Sales 18%', 100000, 18], ['Sales Return 18%', -20000, 18], ['Biscuits', 500, null], ['Cars', 700, 28], ['Old change', 9, 18]]);
  assert.deepEqual(S[2].rates, [{ from: '20250401', rate: 12 }, { from: '20250922', rate: 5 }]);
});
test('a whole read is saved once, dated when it was read, and used again without asking Tally', async () => {
  const r = await sync({ fresh: true }), d = read(r); assert.deepEqual(r.problems, []); assert.equal(d.tallyCompany, 'Sharma Traders 2025-26'); assert.equal(d.vch.list.length, 2); assert.equal(d.vch.tie.ok, true); assert.deepEqual([d.books.sales, d.books.purchases], [1000, 500]);
  assert.ok(W.log.slice(1).every(b => /<SVCURRENTCOMPANY>Sharma Traders 2025-26</.test(b)), 'every question names the company');
  d.made = '2026-04-05T10:00:00.000Z'; fs.writeFileSync(F(), JSON.stringify(d)); const t = fs.statSync(F()).mtimeMs, n = W.log.length, u = await sync();
  assert.equal(u.reused, true); assert.equal(u.savedAt, Date.parse(d.made)); assert.equal(W.log.length, n); assert.equal(fs.statSync(F()).mtimeMs, t);
});
test('a read saved by an older helper without ledger names: only that part is read again', async () => {
  const d = read(await sync({ fresh: true })); d.vch.v = 3; d.vch.ledgers.list = [{ name: '' }]; delete d.tallyCompany; fs.writeFileSync(F(), JSON.stringify(d)); W.log.length = 0;
  const u = await sync(), e = read(u); assert.equal(u.reused, true); assert.ok(e.vch.ledgers.list.some(l => l.duty === 'Central Tax')); assert.ok(!W.log.some(b => /AllLedgerEntries|GSTR9 Returns/.test(b)));
});
test('Stop during the ledger set-up saves nothing; a failed ledger set-up is told and read again', async () => {
  fs.rmSync(F(), { force: true }); A.SYNC.running = true; W.hook = b => { if (/G9DeskLedGST/.test(b)) A.SYNC.cancel = true; }; await assert.rejects(sync({ fresh: true }), /you stopped/); assert.ok(!fs.existsSync(F()));
  Object.assign(A.SYNC, { running: false, cancel: false }); W.hook = b => /G9DeskLedGST/.test(b) && { cut: true }; const r = await sync({ fresh: true }); assert.match(r.problems.join(), /GST set-up of the ledgers could not be read/);
  W.hook = null; W.log.length = 0; const u = await sync(); assert.ok(!u.reused); assert.deepEqual(u.problems, []);
});
test('an answer cut short, a server banner, lines without dates: never taken as complete', async () => {
  W.hook = b => /G9DeskReport/.test(b) && /AllLedgerEntries/.test(b) && { body: answer(b).replace('</ENVELOPE>', '') }; await assert.rejects(A.tallyVouchers('', '2025-26'), /not complete, twice/);
  W.hook = b => /G9DeskReport/.test(b) && { body: '<RESPONSE>TallyPrime Server is Running</RESPONSE>' }; await assert.rejects(A.tallyVouchers('', '2025-26'), /not complete/);
  W.hook = null; W.led = W.led.filter(l => l[0] !== 'b1'); let V = await A.tallyVouchers('', '2025-26'); assert.deepEqual([V.incomplete.n, V.incomplete.list[0].no], [1, '1']);
  W = base(); W.led[1][2] = 900; V = await A.tallyVouchers('', '2025-26'); assert.equal(V.uneven.n, 1); assert.ok(!V.incomplete);
});
test('Tally closing in the middle of an answer is an error, and the next question works', async () => {
  W.hook = (b, n) => n === 1 && { cut: true }; await assert.rejects(A.tallyPost('<ENVELOPE></ENVELOPE>', 3000), /middle of its answer/); assert.match(await A.tallyPost('<ENVELOPE></ENVELOPE>', 3000), /ENVELOPE/);
});
test('after a question that took too long, only one question is ever inside Tally', async () => {
  let first = true, busy = 0; W.hook = b => { if (first && /AllLedgerEntries/.test(b)) { first = false; busy = Date.now() + 500; return { wait: 500 }; } const w = busy - Date.now(); return w > 0 ? { wait: w } : null; };
  A.CFG.pieceMs = 200; A.CFG.busyMs = 5000; const V = await A.tallyVouchers('', '2025-26'); assert.equal(V.list.length, 2); assert.equal(V.list[0].led.length, 4); assert.ok(W.most <= 2, 'the one given up and the small question that waits for it'); 
});
test('another company opened in the middle, no GSTIN, two registrations', async () => {
  fs.rmSync(F(), { force: true }); W.open = ''; let n = 0; W.hook = b => { if (/G9DeskTaxUnits/.test(b) && ++n > 1) return { body: '<ENVELOPE>' + G2 + '</ENVELOPE>' }; }; await assert.rejects(sync({ fresh: true }), /Another company was opened/); assert.ok(!fs.existsSync(F()));
  W = base(); W.gst = []; let r = await sync({ fresh: true }); assert.match(r.problems.join(), /did not give the GSTIN/); assert.equal(read(r).gstinUnverified, true);
  W = base(); W.gst = [G1, G2]; r = await sync({ fresh: true }); assert.equal(read(r).annualUnverified, true); assert.match(r.problems.join(), /which one the Annual Computation is of/);
  W = base(); W.gst = [G1, G2]; W.follows = true; r = await sync({ fresh: true }); assert.ok(!read(r).annualUnverified); assert.match(read(r).xml, />111</);
  W = base(); W.gst = [G2]; await assert.rejects(sync({ fresh: true }), /not 29AAAAA/); fs.rmSync(F(), { force: true });
});
test('who may call the helper: the tool\'s pages, a file page with the key, nobody else', async () => {
  const srv = http.createServer(A.handle); await new Promise(z => srv.listen(0, '127.0.0.1', z)); const port = srv.address().port, K = A.makeKey();
  const ask = (m, p, h, b) => new Promise(z => { const q = http.request({ host: '127.0.0.1', port, path: p, method: m, headers: Object.assign(b ? { 'Content-Type': 'application/json' } : {}, h) }, r => { let t = ''; r.on('data', c => t += c); r.on('end', () => z([r.statusCode, t])); }); if (b) q.write(b); q.end(); });
  const ALL = ['/status', '/doctor', '/tally/companies', '/clients/name', '/backup/save', '/tally/sync', '/tally/sync/stop', '/tally/watch', '/open-folder', '/assist/start', '/assist/files', '/folders/pick', '/folders/open', '/folders/tidy', '/config', '/portal/start', '/portal/have', '/portal/job', '/portal/login-extra', '/portal/skip', '/portal/stop', '/portal/files'];
  for (const p of ALL) for (const [m, h] of [['GET', {}], ['GET', { Origin: 'null' }], ['POST', { Origin: 'null' }], ['POST', { Origin: 'https://evil.example' }], ['GET', { Origin: 'https://g-avinash21.github.io', Host: 'evil.example:8765' }], ['POST', { Origin: 'null', 'X-G9-Key': 'wrong' }]]) assert.equal((await ask(m, p, h, m === 'POST' ? '{}' : ''))[0], 403, m + ' ' + p);
  const me = { Origin: 'https://g-avinash21.github.io' }; assert.equal((await ask('GET', '/status', me))[0], 200); assert.equal((await ask('GET', '/status', { Origin: 'null', 'X-G9-Key': K }))[0], 200); assert.equal((await ask('GET', '/status', { Origin: 'http://127.0.0.1:9190' }))[0], 200);
  for (const p of ['/backup/save', '/folders/tidy', '/tally/sync/stop', '/quit', '/portal/stop']) assert.equal((await ask('GET', p, me))[0], 403, p); // acting needs POST
  assert.equal((await ask('POST', '/tally/import', me, '{"xml":"<A/>"}'))[0], 404); assert.equal((await ask('POST', '/folders/set', me, '{"root":"/tmp"}'))[0], 404); // gone for good
  srv.close();
});
test('portal buttons: only the one the step names, never one that files or saves', () => {
  const D = /DOWNLOAD/i; for (const t of ['FILE GSTR-9 / DOWNLOAD', 'DOWNLOAD AND SUBMIT', 'COMPUTE LIABILITIES', 'SAVE', 'PROCEED TO FILE', 'CONFIRM DOWNLOAD', 'I AGREE, DOWNLOAD', 'UPLOAD / DOWNLOAD', '']) assert.equal(A.okClick(t, D), false, t);
  for (const t of ['DOWNLOAD GSTR-9 SYSTEM COMPUTED SUMMARY (PDF)', 'GENERATE JSON FILE TO DOWNLOAD', 'Click here to download - File 1', 'DOWNLOAD FILED GSTR-9 (PDF)']) assert.equal(A.okClick(t, D), true, t); assert.equal(A.okClick('PREPARE ONLINE', /SEARCH/i), false);
});
test('two clients of one trade name keep their own folders; a new name moves only its own', () => {
  const a = '29BBBBB1111B1Z3', b = '27AAAAA0000A1ZZ', R = path.join(DL, 'GSTR-9 Desk'), da = A.clientDir('Sri Balaji Traders', a, '2025-26'); fs.writeFileSync(path.join(da, 'HSN working.xlsx'), 'a');
  const dbb = A.clientDir('Sri Balaji Traders', b, '2025-26'); assert.notEqual(da, dbb); assert.equal(A.clientDir('', a, '2025-26'), da); assert.deepEqual(fs.readdirSync(dbb), []);
  A.learnName(b, 'Ganesh Agencies', true); assert.equal(A.clientDir('', b, '2025-26'), path.join(R, 'Ganesh Agencies', 'FY25-26')); assert.ok(fs.existsSync(path.join(da, 'HSN working.xlsx')));
  assert.equal(A.cleanCo('The company open in Tally now'), ''); assert.equal(path.basename(path.dirname(A.clientDir('..', '29CCCCC9999C1Z9', '2025-26'))), '29CCCCC9999C1Z9');
});
test('two years open: next year\'s return goes to both; an 8A file without a year is not guessed', () => {
  const g = '29DDDDD1111D1Z3'; A.learnName(g, 'Two Years', true); A.markActive(g, '2024-25'); A.markActive(g, '2025-26');
  assert.deepEqual(A.returnYearsOf({ g, kind: '3B', month: 5, fy: '2025-26' }).sort(), ['2024-25', '2025-26']); assert.deepEqual(A.returnYearsOf({ g, kind: '9', fy: '' }), []);
});
test('one month\'s file, or March among other months, is not the year\'s summary', () => {
  const d = tmp('g9p'), put = n => fs.writeFileSync(path.join(d, n), 'x'), h = () => A.portalHave(d, G1, '2025-26'); put('GSTR3B_' + G1 + '_042025.pdf'); put('GSTR3B_' + G1 + '_032026.pdf'); assert.ok(!h().dl3); put('GSTR3B_' + G1 + '_032026 (2).pdf'); assert.ok(h().dl3); put('GSTR1_' + G1 + '_032026.pdf'); assert.ok(h().dl1);
});
test('settings: a byte-order mark is fine; a broken file is told and never overwritten', () => {
  const { execFileSync } = require('child_process'), d = tmp('g9s'), f = path.join(d, 'config.json'); fs.copyFileSync(path.join(__dirname, '..', 'auto', 'auto.cjs'), path.join(d, 'auto.cjs'));
  const go = js => execFileSync(process.execPath, ['-e', 'const A=require("./auto.cjs");' + js + ';setTimeout(()=>process.exit(0),30)'], { cwd: d, encoding: 'utf8', env: Object.assign({}, process.env, { G9_DOWNLOADS: d }) });
  fs.writeFileSync(f, '\uFEFF{"loginMinutes": 3}'); assert.match(go('console.log("M"+A.CFG.loginMinutes)'), /M3/); fs.writeFileSync(f, '{"loginMinutes": 3,}'); assert.match(go('A.setRoot(process.cwd()+"/x")'), /could not be read/); assert.equal(fs.readFileSync(f, 'utf8'), '{"loginMinutes": 3,}');
});
test('expense ledgers: the year\'s total whatever the voucher; an error from Tally is an error', async () => {
  W = base(); W.exp = { G9DeskExpI: '<LEDGER NAME="Shop Rent RCM" RESERVEDNAME=""><CLOSINGBALANCE>-120000.00</CLOSINGBALANCE></LEDGER><LEDGER NAME="Nil" RESERVEDNAME=""><CLOSINGBALANCE></CLOSINGBALANCE></LEDGER>', G9DeskExpP: '<LEDGER NAME="Purchase 18%" RESERVEDNAME=""><CLOSINGBALANCE>-500.00</CLOSINGBALANCE></LEDGER>' };
  assert.deepEqual(await A.tallyExpenseLedgers('', '2025-26'), [{ name: 'Purchase 18%', amount: 500 }, { name: 'Shop Rent RCM', amount: 120000 }]);
  W.exp = { G9DeskExpP: '<LINEERROR>Could not</LINEERROR>' }; await assert.rejects(A.tallyExpenseLedgers('', '2025-26'), /expense ledgers/); W = base();
});
