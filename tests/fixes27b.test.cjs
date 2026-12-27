/* The second list of 27 Dec 2026. Made-up client and figures. */
const test = require('node:test'), assert = require('node:assert'), H = require('./harness.cjs'), { amt, rec, g1, g3, draft, open, plain, FY, G } = H;
const S2 = '29BBBBB1111B1Z3', cur = 'APP.clients[APP.cur]';
const J = (p, code) => plain(p.run('(() => { ' + code + ' })()'));

/* ---- 1. one file added to a client opened from a backup ---- */
const saveBk = async p => { p.run('download = (n, b) => { window.__bk = b; }; saveBackup();'); return p.win.__bk.text(); };
const reopen = async (txt, store) => { const p = H.load(store); p.win.__f = new File([txt], 'backup.json'); await p.run('openBackup(__f)'); return p; };
const give = async (p, r) => { p.win.__r = JSON.stringify([].concat(r)); p.run('{ const L = JSON.parse(__r); let i = 0; window.__ro = window.__ro || readOne; readOne = async () => L[i++]; }'); await p.run('intake(JSON.parse(__r).map(r => ({ file: new File(["x"], r.name), path: r.name })))'); p.run('readOne = window.__ro'); };
const msg = p => p.run('$("importMsg").innerHTML');
const b2 = (no, tax, x) => Object.assign({ gstin: S2, name: 'Mill B', no, date: '2025-05-10', txval: R(tax / .09), igst: 0, cgst: tax, sgst: tax, cess: 0, note: false, itc: 'Yes', rc: false, sheet: 'B2B' }, x), R = x => Math.round(x * 100) / 100;
const a8 = (list, x) => rec('B2B', '8a.xlsx', Object.assign({ kind: 'B2B', list: list.map(l => Object.assign({ cons: { igst: 0, cgst: l.cgst, sgst: l.sgst, cess: 0 }, considered: l.cgst, in8A: true }, l)) }, x), 0, { gstin: '', fy: '' });
const buy = (no, tax) => ({ g: 'v' + no, k: 'P', d: '2025-05-12', type: 'Purchase', no, ref: no, rdt: '2025-05-10', party: 'Mill B', gstin: S2, led: [{ n: 'Mill B', a: R(tax / .09 * 1.18), grp: 'Sundry Creditors', pg: '', h: '' }, { n: 'GST Purchase', a: -R(tax / .09), grp: 'Purchase Accounts', pg: '', h: '' }, { n: 'Input CGST', a: -tax, grp: 'Duties & Taxes', pg: '', h: '' }, { n: 'Input SGST', a: -tax, grp: 'Duties & Taxes', pg: '', h: '' }], inv: [], nar: '' });
const books = () => rec('TANN', 'tally.json', { head: { from: '1-Apr-2025', to: '31-Mar-2026' }, L: {}, gstins: [G], vch: { list: [buy('A1', 90), buy('A2', 45)], bills: [], ledgers: { list: [] } } }, 1);
const work = async () => { const p = H.load(); open(p, [g1(), g3(), books(), draft({ '8E': amt(0, 7) }, 'gsw.xlsx', 2)]);
  J(p, 'const C = ' + cur + '; C.adj["5D"] = { val: 4000, note: "typed by me" }; C.choices.ok = { "b-8c": 1 }; draftUse(C, "8E"); changed("g9");'); return p; };
const all = p => J(p, 'const C = ' + cur + ', o = {}; SRC_KEYS.filter(k => !/^B2B/.test(k)).forEach(k => { if (C[k]) o[k] = C[k]; }); USER_KEYS.forEach(k => { o["u" + k] = C[k]; }); const r = JSON.parse(JSON.stringify(APP.R.rows)); ["8A", "8D", "8K", "8E", "8F"].forEach(k => delete r[k]); return { o, r, n: C.name, l: C.legal, f: C.files.length };');
test('b1: the 8A file alone joins a client opened from a backup; nothing else changes', async () => {
  const p0 = await work(), txt = await saveBk(p0), p = await reopen(txt), was = all(p); assert.equal(J(p, 'return APP.R.rows["8E"].cgst'), 7);
  await give(p, a8([b2('A1', 90), b2('A2', 45), b2('A9', 30)])); assert.match(msg(p), /Added to/); assert.equal(J(p, 'return APP.R.rows["8A"].cgst'), 165);
  const now = all(p); assert.equal(now.f, was.f + 1); delete now.f; delete was.f; assert.deepEqual(now, was);
  assert.match(J(p, 'const w = why8D(' + cur + ', APP.R); return JSON.stringify(w)'), /A9/); // the bill not in the books is named
});
test('b1: HSN, accounts, last year\'s GSTR-9, next year\'s GSTR-3B and GSTR-2B join one at a time', async () => {
  const p = await reopen(await saveBk(await work())), base = J(p, 'return APP.R.rows["4N"].val'), H1 = { trade: 'MADE UP TRADERS', legal: 'MADE UP TRADERS', gstin: G };
  await give(p, rec('HSN', 'h.xlsx', { kind: 'HSN', via: '', head: { from: '1-Apr-2025', to: '31-Mar-2026' }, list: [{ hsn: '100630', desc: '', uqc: 'KGS', qty: 1, rate: 18, val: 100000, igst: 0, cgst: 9000, sgst: 9000, cess: 0 }] }));
  await give(p, rec('FS', 'pl.pdf', { text: 'year ended 31 March 2026', sales: 104000 }, 0, { gstin: '', fy: '' }));
  await give(p, rec('G9', 'g9-24.pdf', { head: H1, filed: true, rows: {} , v: {} }, 0, { fy: '2024-25' }));
  for (const m of ['April', 'May']) await give(p, rec('G3M', 'n' + m + '.pdf', { month: m, head: Object.assign({ period: m }, H1), v: { '31a': amt(1000, 90), '4A5': amt(0, 50), '4A': amt(0, 50) }, brk: [] }, 0, { fy: '2026-27' }));
  for (const m of ['May', 'June']) await give(p, rec('B2B', '2b' + m + '.xlsx', { kind: 'B2B', fy: '2026-27', period: m, list: [b2('N' + m, 9)] }, 0, { fy: '2026-27' }));
  assert.deepEqual(J(p, 'const C = ' + cur + '; return [C.fy, C.gstin, C.HSN.list.length, C.FS.sales, !!C.PREV9, C.NX3B.map(x => x.period), C.NX2B.map(x => x.period).sort(), APP.order.length, C.adj["5D"].val, APP.R.rows["8E"].cgst]'), [FY, G, 1, 104000, true, ['May', 'April'], ['June', 'May'], 1, 4000, 7]);
  assert.equal(J(p, 'return APP.R.rows["4N"].val'), base);
});
test('b1: one month of GSTR-3B does not take the place of the year in the backup', async () => { const p = await reopen(await saveBk(await work())), was = J(p, 'return APP.R.rows["6O"]'); await give(p, rec('G3M', 'apr.pdf', { month: 'April', head: H.head, v: { '31a': amt(1, 1), '4A5': amt(0, 1), '4A': amt(0, 1) }, t61: {}, pay61: { cut: 0, bad: [] }, pay: {}, brk: [] })); assert.deepEqual(J(p, 'return APP.R.rows["6O"]'), was); });
test('b1: another GSTIN or another year is refused with that reason, and nothing changes', async () => {
  const p = await reopen(await saveBk(await work())), was = J(p, 'return JSON.stringify([APP.R.rows, ' + cur + '.files])');
  await give(p, Object.assign(a8([b2('A1', 90)]), { gstin: '29CCCCC2222C1Z1' })); assert.match(msg(p), /29CCCCC2222C1Z1/); assert.doesNotMatch(msg(p), /open the client first/i);
  await give(p, a8([b2('Z1', 90, { date: '2024-05-10' })])); assert.match(msg(p), /2024-25/); assert.doesNotMatch(msg(p), /Added to/);
  assert.equal(J(p, 'return JSON.stringify([APP.R.rows, ' + cur + '.files])'), was);
});
test('b1: an 8A file that states its size as A1:V6 is read to its last bill', async () => {
  const p = H.load(), n = 2000, H8 = ['GSTIN of supplier', 'Trade/Legal name', 'Invoice number', 'Invoice Date', 'Taxable Value', 'Integrated Tax', 'Central Tax', 'State/UT Tax', 'Cess'].concat(Array(12).fill('x'), 'y');
  p.win.__s = JSON.stringify([H8].concat(Array.from({ length: n }, (_, i) => [S2, 'Mill B', 'B' + i, '10/05/2025', 100, 0, 9, 9, 0].concat(Array(13).fill('')))));
  const buf = Buffer.from(p.run('XLSX.write((() => { const w = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet(JSON.parse(__s)), "B2B"); return w; })(), { type: "array", bookType: "xlsx", compression: false })')), t = '<dimension ref="A1:V' + (n + 1) + '"/>', at = buf.indexOf(t); assert.ok(at > 0); buf.write('<dimension ref="A1:V6"/>'.padEnd(t.length), at);
  p.win.__f = new File([buf], G + '_8A.xlsx'); const r = plain(await p.run('readOne(__f, __f.name)')); assert.equal(r.kind, 'B2B'); assert.equal(r.data.list.length, n); assert.equal(r.gstin, G);
});

/* ---- 3. reverse charge paid by bank ---- */
const led3 = (name, rcm, g) => ({ name, parent: g || 'Indirect Expenses', primary: g || 'Indirect Expenses', supply: 'Services', taxability: 'Taxable', ineligible: false, rcm: !!rcm, nongst: false, duty: '' });
const rc = (exp, list, g4, x) => { const p = H.load(), T = rec('TANN', 'tally.json', Object.assign({ head: { from: '1-Apr-2025', to: '31-Mar-2026' }, L: {}, gstins: [G], exp, vch: { list: [buy('A1', 90)], bills: [], ledgers: { list } } }, x || {}), 1); open(p, [g1(), g3({ '31a': amt(100000, 9000), '31d': amt(g4, g4 * .09), '4A5': amt(0, 5000), '4A3': amt(0, g4 * .09) }), T]); return p; };
const chk3 = p => J(p, 'const c = APP.R.checks.find(c => c.id === "hw-rcm"); return c || null');
const RL = [led3('Shop Rent RCM', 1), led3('Godown Rent RCM', 1), led3('Accounting Charges RCM', 0), led3('GST RCM Payable', 0, 'Provisions')];
test('b3: rent of 1,20,000 paid by bank and 4G 1,20,000: no difference', () => { const p = rc([{ name: 'Shop Rent RCM', amount: 80000 }, { name: 'Godown Rent RCM', amount: 40000 }], RL, 120000); assert.equal(chk3(p), null); const h = J(p, 'return bkHomeworkCompare(' + cur + ', APP.R).H.rc'); assert.equal(h.sure, 120000); assert.deepEqual(h.list.map(x => [x.name, x.amt]), [['Shop Rent RCM', 80000], ['Godown Rent RCM', 40000]]); });
test('b3: a ledger known only by its name is listed to check and not added', () => { const p = rc([{ name: 'Shop Rent RCM', amount: 120000 }, { name: 'Accounting Charges RCM', amount: 50000 }], RL, 120000), h = J(p, 'return bkHomeworkCompare(' + cur + ', APP.R).H.rc'); assert.deepEqual([h.sure, h.check], [120000, 50000]); const c = chk3(p); assert.equal(c.sev, 'info'); assert.match(c.detail, /Accounting Charges RCM ₹50,000\.00 \(check/); });
test('b3: a real gap still shows, with each ledger; without ledger totals it says what is not read', () => { let c = chk3(rc([{ name: 'Shop Rent RCM', amount: 20000 }], RL, 120000)); assert.equal(c.sev, 'check'); assert.match(c.title, /books ₹20,000\.00, Table 4G ₹1,20,000/); assert.match(c.detail, /Shop Rent RCM/); c = chk3(rc(null, RL, 120000)); assert.equal(c.sev, 'info'); assert.match(c.detail, /Payment or Journal/); });
test('b3: the detailed Profit & Loss of Tally does the same without the helper', () => { const p = rc(null, RL, 120000); assert.ok(chk3(p)); const q = H.load(); open(q, [g1(), g3({ '31a': amt(100000, 9000), '31d': amt(120000, 10800), '4A5': amt(0, 5000), '4A3': amt(0, 10800) }), rec('TANN', 't.json', { head: { from: '1-Apr-2025', to: '31-Mar-2026' }, L: {}, gstins: [G], vch: { list: [buy('A1', 90)], bills: [], ledgers: { list: RL } } }, 1), rec('BOOKS', 'pl.xlsx', { kind: 'TPL', head: { from: '1-Apr-2025', to: '31-Mar-2026' }, lines: [{ name: 'Shop Rent RCM', nums: [120000, 0] }] }, 1)]); assert.equal(chk3(q), null); });

/* ---- 4. every line of the HSN rate check ---- */
const p28 = () => { const p = H.load(), list = Array.from({ length: 28 }, (_, i) => ({ hsn: '04029920', desc: 'Milk ' + i, uqc: 'KGS', qty: 1, rate: 18, val: 1000 + i, igst: 0, cgst: 90, sgst: 90, cess: 0, per: 'Dec-25' })).concat([{ hsn: '04029920', desc: 'right', uqc: 'KGS', qty: 1, rate: 5, val: 500, igst: 0, cgst: 12.5, sgst: 12.5, cess: 0, per: 'Dec-25' }]); open(p, [g1(), g3(), rec('HSN', 'h.xlsx', { kind: 'HSN', via: '', head: { from: '1-Apr-2025', to: '31-Mar-2026' }, list })]); return p; };
test('b4: 28 wrong lines give 28 rows, and their total is the amount in the heading', () => {
  const p = p28(), c = J(p, 'return APP.R.checks.find(c => c.id === "rt-hsn")'), L = J(p, 'return APP.R.rateOff'); assert.match(c.title, /^28 HSN lines/); assert.equal(L.length, 28);
  const t = R(L.reduce((a, x) => a + x.val, 0)); assert.equal(t, c.amt); assert.ok(c.title.includes(p.run('fmt(' + t + ')'))); assert.deepEqual([L[0].want, L[0].desc, L[0].diff], [[5], 'Milk 0', 130]);
  const h = p.run('rateHtml(APP.R)'); assert.equal((h.match(/<tr class="rt-l"/g) || []).length, 28);
  const ws = J(p, 'const w = rateSheet(APP.R, xlStyles()); return w'); assert.equal(Object.entries(ws).filter(([k, v]) => /^A\d+$/.test(k) && v.v === '04029920').length, 28);
});

/* ---- 5. the PDF with or without Checks ---- */
const texts = o => { const out = [], go = x => { if (x == null || typeof x === 'function') return; if (Array.isArray(x)) return x.forEach(go); if (typeof x !== 'object') { out.push(String(x)); return; } ['text', 'stack', 'columns', 'content'].forEach(k => go(x[k])); if (x.table) go(x.table.body); }; go(o); return out; };
const doc5 = (p, inc) => J(p, 'return paperDoc(APP.R, ' + cur + ', { checks: ' + inc + ' })');
test('b5: without Checks: no heading, no finding, no count, no page break; every table is the same', () => {
  const p = p28(); J(p, 'const C = ' + cur + '; C.adj["7C"] = { cgst: 500, sgst: 500, note: "x" }; C.c9 = { reasons: { t6: ["Stock transfer not in accounts"] } }; changed("g9");'); const a = doc5(p, true), b = doc5(p, false), A = texts(a), B = texts(b), titles = J(p, 'return paperChecks(APP.R).filter(x => !x.conf).map(x => x.title.replace(/₹-(?=\\d)/g, "−₹"))');
  assert.ok(A.includes('Checks')); assert.ok(titles.length > 3); assert.ok(titles.every(t => A.includes(t))); assert.ok(!B.includes('Checks')); assert.ok(!titles.some(t => B.includes(t))); assert.ok(!B.some(t => /to fix|nothing to fix|to check/i.test(t)));
  assert.ok(a.content.some(x => x.pageBreak)); assert.ok(!b.content.some(x => x.pageBreak));
  const own = t => /^(Checks|HSN lines at a rate|Reverse-charge ledgers)/.test(t); assert.ok(A.some(t => /^HSN lines at a rate/.test(t))); assert.ok(!B.some(own));
  const tab = d => d.content.filter(x => x.stack && x.stack[1] && x.stack[1].table && !own(x.stack[0].text)).map(x => { x.stack[1].table.body = x.stack[1].table.body.filter(q => q[0].text !== 'How many points are open?'); return JSON.stringify(x); }); assert.ok(!B.includes('How many points are open?')); assert.deepEqual(tab(b), tab(a)); assert.ok(B.some(t => /^DRC-03/.test(t))); assert.ok(B.some(t => /Reversal added in Table 7/.test(t)));
});
test('b5: the last choice is kept on this PC, ticked the first time; the printed paper follows it', () => {
  const p = p28(); assert.equal(p.run('pdfChecks()'), true); p.run('pdfChecks(false)'); assert.equal(p.run('pdfChecks()'), false); const q = H.load(p.store); assert.equal(q.run('pdfChecks()'), false);
  p.win.print = () => {}; p.run('printPaper(false)'); const n = p.run('$("printReport").innerHTML'); assert.doesNotMatch(n, /<h3>Checks|to fix/); p.run('printPaper(true)'); const w = p.run('$("printReport").innerHTML'); assert.match(w, /<h3>Checks/);
});

/* ---- 2. Rule 42 for the year ---- */
const HS2 = ['cgst', 'sgst'], r42 = p => J(p, 'return APP.R.r42');
const p42 = (ex, more, g3x) => { const p = H.load(), taxable = 1e7 - (ex === undefined ? 1e6 : ex); open(p, [g1({ b2cs: amt(taxable, taxable * .09), exempt: amt(ex === undefined ? 1e6 : ex) }), g3(Object.assign({ '31a': amt(taxable, taxable * .09), '31c': amt(ex === undefined ? 1e6 : ex), '31d': amt(100000, 9000), '4A3': amt(0, 9000) }, g3x || {}))].concat(more || [])); return p; };
const use42 = p => J(p, 'r42Use(' + cur + ', APP.R); changed("g9"); return 1'), int42 = (p, v) => J(p, 'const C = ' + cur + '; C.choices.drcInt = { [R42_WHAT]: ' + JSON.stringify(v) + ' }; changed("g9"); return 1');
const row2 = (p, k) => J(p, 'return APP.R.rows["' + k + '"].cgst'), drc2 = p => J(p, 'return GE2.drcList(APP.R)').filter(x => /Rule 42|Reversal added/.test(x.what));
test('b2: rent 1,00,000 in 6C, exempt 10 lakh of 1 crore: 9,000, 10%, 900 each, without typing anything', () => {
  const p = p42(), w = r42(p); assert.deepEqual([w.c2.cgst, w.c2.sgst, w.E, w.F, w.share, w.need.cgst, w.need.sgst, w.bal.cgst], [9000, 9000, 1e6, 1e7, .1, 900, 900, 900]); assert.equal(row2(p, '7C'), 0); assert.deepEqual(drc2(p), []);
  const h = p.run('r42Html(' + cur + ', APP.R)'); ['6B', '6C', '6D', '5C', '5D', '5E', '5F', '5N', '7C'].forEach(t => assert.ok(h.includes(t), t)); assert.match(h, /goods is left out/i); assert.match(h, /Zero-rated/i);
});
test('b2: interest 275 days, 122.05 each; payable 1,022 each, 2,044 in all; nothing decided means no interest', () => {
  const p = p42(); assert.equal(r42(p).int.total, null); assert.deepEqual(r42(p).pay, { cgst: 900, sgst: 900, total: 1800 }); int42(p, { y: 'yes' }); const w = r42(p); assert.equal(w.int.days, 275); assert.deepEqual([w.int.by.cgst, w.int.by.sgst], [122.05, 122.05]); assert.deepEqual(w.pay, { cgst: 1022, sgst: 1022, total: 2044 });
  int42(p, { y: 'yes', to: '2027-01-10' }); assert.equal(r42(p).int.days, 285); int42(p, { y: 'no' }); assert.equal(r42(p).pay.total, 1800);
});
test('b2: the button puts it in 7C and in the DRC-03 list once; twice changes nothing', () => {
  const p = p42(); int42(p, { y: 'yes' }); use42(p); assert.equal(row2(p, '7C'), 900); const L = drc2(p); assert.deepEqual(L.map(x => [x.head, x.amt]), [['Central', 900], ['State/UT', 900]]); assert.ok(L.every(x => /Rule 42/.test(x.what)));
  const s = J(p, 'return JSON.stringify([' + cur + '.adj, ' + cur + '.choices])'); use42(p); assert.equal(J(p, 'return JSON.stringify([' + cur + '.adj, ' + cur + '.choices])'), s); assert.match(p.run('drcHtml(APP.R)'), /275 days/); assert.equal(r42(p).state, 'used');
  J(p, 'const C = ' + cur + '; C.adj["7E"] = { cgst: 50, sgst: 50, note: "blocked" }; changed("g9");'); assert.deepEqual(drc2(p).map(x => x.amt).sort((a, b) => a - b), [50, 50, 900, 900]); // another reversal keeps its own line
});
test('b2: a change later is shown with old and new; 7C stays until the button is pressed', () => {
  const p = p42(); use42(p); J(p, 'const C = ' + cur + '; C.adj["5D"] = { val: 1000000 }; C.adj["4A"] = { val: -1000000 }; changed("g9");'); const w = r42(p); assert.equal(w.F, 1e7); assert.equal(w.need.cgst, 1800); assert.equal(row2(p, '7C'), 900); assert.equal(w.state, 'changed');
  assert.match(p.run('r42Html(' + cur + ', APP.R)'), /Rule 42 has changed: old ₹1,800\.00, new ₹3,600\.00/); assert.ok(J(p, 'return APP.R.checks.some(c => c.id === "r42-old")')); use42(p); assert.equal(row2(p, '7C'), 1800); assert.equal(r42(p).state, 'used');
  J(p, 'delete ' + cur + '.adj["7C"]; changed("g9");'); assert.equal(r42(p).state, 'open'); use42(p); assert.equal(row2(p, '7C'), 1800); // cleared by hand: put back once, not twice
});
test('b2: no exempt sales, or no common credit: one line, nothing to pay', () => {
  let p = p42(0); assert.equal(r42(p).state, 'none'); assert.match(p.run('r42Html(' + cur + ', APP.R)'), /Rule 42 not needed/); use42(p); assert.equal(row2(p, '7C'), 0); assert.deepEqual(drc2(p), []);
  p = p42(undefined, [], { '31d': amt(0), '4A3': amt(0) }); assert.equal(r42(p).state, 'none'); assert.match(p.run('r42Html(' + cur + ', APP.R)'), /Rule 42 not needed/);
});
test('b2: GSTR-3B already reversed more: the excess is shown, nothing to pay', () => { const p = p42(undefined, [], { '4B1': amt(0, 1500) }), w = r42(p); assert.deepEqual([w.done.cgst, w.bal.cgst, w.excess.cgst, w.pay.total], [1500, 0, 600, 0]); const h = p.run('r42Html(' + cur + ', APP.R)'); assert.match(h, /more than needed/); assert.doesNotMatch(h, /id="r42Use"/); use42(p); assert.equal(row2(p, '7C'), 1500); });
test('b2: exports are not exempt; sales on which the buyer pays the tax are', () => { const p = p42(); J(p, 'const C = ' + cur + '; C.adj["5A"] = { val: 500000 }; C.adj["5C"] = { val: 500000 }; C.adj["4A"] = { val: -1000000 }; changed("g9");'); const w = r42(p); assert.deepEqual([w.E, w.F], [1.5e6, 1e7]); });
const svc = (no, tax, l) => { const v = buy(no, tax); v.led[1].n = l; v.led[1].grp = 'Indirect Expenses'; return v; };
test('b2: services by ledger with a tick; unticked is left out; private use 5% only when ticked', () => {
  const T = rec('TANN', 't.json', { head: { from: '1-Apr-2025', to: '31-Mar-2026' }, L: {}, gstins: [G], exp: [{ name: 'Shop Rent', amount: 100000 }], vch: { list: [svc('S1', 1800, 'Audit Fee'), svc('S2', 450, 'Freight')], bills: [], ledgers: { list: [led3('Shop Rent', 1), led3('Audit Fee', 0), led3('Freight', 0)] } } }, 1);
  const p = p42(undefined, [T]); J(p, 'const C = ' + cur + '; C.adj["6B_s"] = { cgst: 2500, sgst: 2500 }; C.adj["6B_i"] = { cgst: -2500, sgst: -2500 }; changed("g9");'); let w = r42(p);
  assert.deepEqual(w.lines.map(x => [x.label, x.t.cgst]), [['Audit Fee', 1800], ['Freight', 450], ['Other input services in 6B, not found by ledger', 250], ['Shop Rent', 9000]]); assert.equal(w.c2.cgst, 11500); assert.ok(w.split);
  J(p, 'const C = ' + cur + '; C.choices.r42 = { off: { "L:Freight": 1 }, d2: 1 }; changed("g9");'); w = r42(p); assert.equal(w.c2.cgst, 11050); assert.equal(w.need.cgst, R(1105 + 552.5));
});
test('b2: when services cannot be split, one total that can be changed', () => { const p = p42(); assert.equal(r42(p).split, false); assert.match(p.run('r42Html(' + cur + ', APP.R)'), /data-r42t="cgst"/); J(p, 'const C = ' + cur + '; C.choices.r42 = { tot: { cgst: 5000, sgst: 5000 } }; changed("g9");'); assert.equal(r42(p).need.cgst, 500); });
test('b2: Excel and PDF working carry the same figures, on one sheet, in whole rupees per head', () => {
  const p = p42(); int42(p, { y: 'yes' }); const ws = J(p, 'return r42Sheet(' + cur + ', APP.R, xlStyles())'), v = Object.values(ws).filter(c => c && c.v !== undefined); [9000, 900, 122.05, 275, 1022, 2044].forEach(x => assert.ok(v.some(c => c.v === x), String(x))); assert.ok(v.filter(c => c.f).length >= 12);
  const t = texts(J(p, 'return r42Doc(' + cur + ', APP.R)')).join(' | '); ['1,022', '2,044', '122.05', '275', '74A', 'Annual Return', 'section 170', 'ARN'].forEach(x => assert.ok(t.includes(x), x));
  const w = texts(doc5(p, false)); assert.ok(w.some(x => /^Rule 42/.test(x))); assert.ok(w.includes('900.00'));
});
test('b5, b2, b4: the Excel follows the same choice, and carries Rule 42, the rate lines and the reverse-charge ledgers', async () => {
  const list = J(p28(), 'return ' + cur + '.HSN.list'), p = p42(undefined, [rec('HSN', 'h.xlsx', { kind: 'HSN', via: '', head: { from: '1-Apr-2025', to: '31-Mar-2026' }, list }), rec('TANN', 't.json', { head: { from: '1-Apr-2025', to: '31-Mar-2026' }, L: {}, gstins: [G], exp: [{ name: 'Shop Rent RCM', amount: 100000 }], vch: { list: [buy('A1', 90)], bills: [], ledgers: { list: RL } } }, 1)]);
  const names = async inc => { p.run('download = (n, b) => { window.__x = b; }; exportExcel(' + inc + ')'); p.win.__b = new Uint8Array(await p.win.__x.arrayBuffer()); return J(p, 'const w = XLSX.read(__b, { type: "array" }); return [w.SheetNames, XLSX.utils.sheet_to_csv(w.Sheets.Summary)]'); };
  assert.equal(p.run('typeof excelMenu + typeof swExcel + typeof swPdf'), 'undefinedundefinedundefined'); // one paper, two buttons
  let [N, S] = await names(true); ['In one look', 'Checks', 'Rule 42', 'HSN rates', 'Reverse charge'].forEach(x => assert.ok(N.includes(x), x)); assert.match(S, /To fix/);
  [N, S] = await names(false); ['Checks', 'HSN rates', 'Reverse charge'].forEach(x => assert.ok(!N.includes(x), x)); assert.ok(N.includes('Rule 42') && N.includes('In one look')); assert.doesNotMatch(S, /To fix/);
});
test('b2: exempt sales in the books while Table 5 is nil: the card says so', () => { const p = p42(0, [], { '31c': amt(50000) }); J(p, 'const C = ' + cur + '; C.adj["5D"] = { val: -APP.R.rows["5D"].val }; changed("g9");'); assert.equal(r42(p).state, 'none'); assert.match(p.run('r42Html(' + cur + ', APP.R)'), /But GSTR-3B 3\.1\(c\) and \(e\) show ₹50,000/); });
