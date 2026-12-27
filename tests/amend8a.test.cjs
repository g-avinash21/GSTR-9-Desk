/* Amended bills in Table 8A, and Rule 42 against the final 7C. Made-up client, supplier and figures. */
const test = require('node:test'), assert = require('node:assert'), H = require('./harness.cjs'), { amt, rec, g1, g3, draft, open, plain, G } = H;
const S2 = '29BBBBB1111B1Z3', cur = 'APP.clients[APP.cur]', R = x => Math.round(x * 100) / 100, J = (p, c) => plain(p.run('(() => { ' + c + ' })()'));
const b2 = (no, tax, x) => Object.assign({ gstin: S2, name: 'Mill B', no, date: '2025-05-10', txval: R(tax / .09), igst: 0, cgst: tax, sgst: tax, cess: 0, note: false, itc: 'Yes', rc: false, sheet: 'B2B', cons: { igst: 0, cgst: tax, sgst: tax, cess: 0 }, considered: 0, in8A: true, per2: 'MAY-25' }, x);
const am = (no, tax, diff, x) => b2(no, tax, Object.assign({ sheet: 'B2BA', cons: { igst: 0, cgst: diff, sgst: diff, cess: 0 }, per2: 'APR-26' }, x));
const a8 = L => rec('B2B', '8a.xlsx', { kind: 'B2B', list: L }, 0, { gstin: '', fy: '' });
const buy = (no, tax) => ({ g: 'v' + no, k: 'P', d: '2025-05-12', type: 'Purchase', no, ref: no, rdt: '2025-05-10', party: 'Mill B', gstin: S2, led: [{ n: 'Mill B', a: R(tax / .09 * 1.18), grp: 'Sundry Creditors', pg: '', h: '' }, { n: 'GST Purchase', a: -R(tax / .09), grp: 'Purchase Accounts', pg: '', h: '' }, { n: 'Input CGST', a: -tax, grp: 'Duties & Taxes', pg: '', h: '' }, { n: 'Input SGST', a: -tax, grp: 'Duties & Taxes', pg: '', h: '' }], inv: [], nar: '' });
const books = L => rec('TANN', 'tally.json', { head: { from: '1-Apr-2025', to: '31-Mar-2026' }, L: {}, gstins: [G], vch: { list: L, bills: [], ledgers: { list: [] } } }, 1);
const row = (p, k) => J(p, 'return APP.R.rows["' + k + '"]'), chk = (p, id) => J(p, 'return APP.R.checks.filter(c => c.id === "' + id + '")'), w8 = p => J(p, 'const w = why8D(' + cur + ', APP.R); return { gap: w.gap, a8gap: w.a8gap, l: Object.fromEntries(w.lines.filter(x => x.list.length).map(x => [x.id, x.list])) }');
const page = (L, V, more) => { const p = H.load(); open(p, [g1(), g3(), a8(L)].concat(V ? [books(V)] : [], more || [])); return p; };

test('an amended bill counts at its revised tax in 8A, and 8D is explained', () => {
  const p = page([b2('A1', 1000), am('A1', 250, -750)], [buy('Z9', 40)]); assert.equal(row(p, '8A').cgst, 250); assert.equal(row(p, '8A').sgst, 250);
  const w = w8(p); assert.equal(w.gap.cgst, 0); assert.equal(w.gap.sgst, 0); assert.equal(w.a8gap.cgst, 0); assert.equal(w.l.a8.length, 1); assert.equal(w.l.a8[0].a8.cgst, 250); });
test('the revised bill is the one compared with Tally: one bill, not two, and not a late bill', () => {
  const p = page([b2('A1', 1000), am('A1', 250, -750)], [buy('A1', 250)]), B = J(p, 'const b = books2B(' + cur + '); return [b.matched.length, b.diff.length, b.only2B.length, b.twice.length, lateIn2B(' + cur + ').length]'); assert.deepEqual(B, [1, 0, 0, 0, 0]); assert.equal(w8(p).gap.cgst, 0);
  const q = page([b2('A1', 1000), am('A1', 1250, 250)], [buy('A1', 1000)]); assert.equal(row(q, '8A').cgst, 1250); const l = w8(q).l; assert.equal(l.less.length, 1); assert.equal(l.less[0].a8.cgst, 1250); assert.equal(w8(q).gap.cgst, 0); });
test('a bill whose number was changed is found in Tally under the new number', () => {
  const p = page([b2('CB-266', 90), am('CB-266', 90, 0, { rno: 'XY-777' })], [buy('XY-777', 90), buy('M1', 90)]); const b = J(p, 'const b = books2B(' + cur + '); return [b.matched.map(x => [x.doc, x.how]), b.only2B.length]'); assert.deepEqual(b, [[['XY-777', 'invoice number']], 0]); assert.equal(row(p, '8A').cgst, 90); });
test('the first bill is of another year, or was amended twice', () => {
  assert.equal(row(page([b2('A1', 1000), am('OLD', 250, -750)]), '8A').cgst, 250); assert.equal(row(page([b2('A1', 1000), am('A1', 250, -750), am('A1', 300, 50)]), '8A').cgst, 300); assert.equal(row(page([b2('A1', 1000), am('A1', 0, -1000)]), '8A').cgst, 0); });
test('8A taken from the GST software before this fix stays the same, and is not deducted twice', () => {
  const old = (adj, ch, D) => { const p = H.load(); p.win.__u = JSON.stringify({ adj, choices: ch }); p.win.__recs = [g1(), g3(), a8([b2('A1', 1000), am('A1', 250, -750)])].concat(D ? [D] : []);
    p.run('{ const C = buildClient(__recs, "x"), u = JSON.parse(__u); C._recs = __recs; loadUser(C); C.adj = u.adj; C.choices = u.choices; APP.clients[C.key] = C; APP.order.push(C.key); openClient(C.key); }'); return p; };
  const a = { cgst: -750, sgst: -750, note: 'From your GSTR-9 draft file' }, p = old({ '8A': a }, { g9d: { rows: ['8A'], ch: {}, prev: { '8A': null }, set: { '8A': JSON.stringify(a) } } }, draft({ '8A': amt(0, 250) }));
  assert.equal(row(p, '8A').cgst, 250); assert.equal(J(p, 'return ' + cur + '.adj["8A"] || null'), null); J(p, 'changed("g9"); changed("g9");'); assert.equal(row(p, '8A').cgst, 250); assert.equal(chk(p, 'g9d').length ? /8A/.test(chk(p, 'g9d')[0].title) : false, false);
  const q = old({ '8A': { cgst: -740, sgst: -750, note: 'typed' } }, {}); assert.equal(row(q, '8A').cgst, 260); assert.equal(row(q, '8A').sgst, 250);
  const n = page([b2('A1', 1000), am('A1', 250, -750)]); J(n, cur + '.adj["8A"] = { cgst: 5 }; changed("g9"); recompute();'); assert.equal(row(n, '8A').cgst, 255); }); // a difference typed after the fix is a difference
test('a saved client keeps its 8A through a backup and a second opening', async () => {
  const p = page([b2('A1', 1000), am('A1', 250, -750)]); J(p, cur + '.adj["8A"] = { cgst: 5 }; changed("g9");'); const t = p.run('backupFile(' + cur + ').text'), q = H.load(); q.win.__f = new File([t], 'b.json'); await q.run('openBackup(__f)'); assert.equal(row(q, '8A').cgst, 255); });
test('amended notes and e-commerce amendments: sign not known, so they are left out and told', () => {
  const N = am('CN1', 60, 40, { sheet: 'B2B-CDNRA', note: true, ntype: 'C' }), p = page([b2('A1', 1000), N]); assert.equal(row(p, '8A').cgst, 1000); assert.equal(chk(p, 'a8-am').length, 1); assert.match(chk(p, 'a8-am')[0].title, /not counted in 8A: CGST ₹40/);
  assert.equal(chk(page([b2('A1', 1000), am('CN1', 60, 0, { sheet: 'B2B-CDNRA', note: true, ntype: 'C' })]), 'a8-am').length, 0); assert.equal(chk(page([b2('A1', 1000), am('A1', 250, -750)]), 'a8-am').length, 0);
  const d = page([b2('A1', 1000), N], null, [draft({ '8A': amt(0, 1040) })]); assert.match(chk(d, 'a8-am')[0].title, /do not agree in 8A: CGST ₹1,000.*₹1,040/); assert.equal(chk(page([b2('A1', 1000), N], null, [draft({ '8A': amt(0, 1000) })]), 'a8-am').length, 0); });

/* ---- Rule 42 against 7C ---- */
const p42 = c7 => { const p = H.load(); open(p, [g1({ b2cs: amt(9e6, 810000), exempt: amt(1e6) }), g3({ '31a': amt(9e6, 810000), '31c': amt(1e6), '31d': amt(100000, 9000), '4A3': amt(0, 9000) }), draft({ '7C': Object.assign(amt(), c7) })]); J(p, 'draftUse(' + cur + ', "7C"); changed("g9");'); return p; }, card = p => p.run('r42Html(' + cur + ', APP.R)');
test('7C from the GST software is the same as Rule 42: it says so', () => { const p = p42({ cgst: 900, sgst: 900 }), h = card(p); assert.match(h, /badge">Same as 7C</); assert.doesNotMatch(h, /not in 7C yet|id="r42Use"/); assert.equal(row(p, '7C').cgst, 900); });
test('only one head differs: it is named with the difference, and 7C moves only on the button', () => {
  const p = p42({ cgst: 900, sgst: 899.5 }), h = card(p); assert.match(h, /Table 7C has SGST[^;]*₹899\.50, here ₹900(\.00)? \(difference ₹0\.50\)/); assert.match(h, /other tax heads are the same/); assert.doesNotMatch(h, /not in 7C yet|7C has CGST/); assert.equal(row(p, '7C').sgst, 899.5); J(p, 'r42Use(' + cur + ', APP.R); changed("g9");'); assert.equal(row(p, '7C').sgst, 900); });
test('nothing in 7C: as before', () => { const p = p42({}); assert.match(card(p), /not in 7C yet/); });
