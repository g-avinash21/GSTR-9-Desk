/* Fixes of 27 Dec 2026, run through the whole page. Made-up client, made-up figures. */
const test = require('node:test'), assert = require('node:assert'), H = require('./harness.cjs'), { amt, rec, g1, g3, draft, open, plain, FY, G } = H;
const files = p => plain(p.run('APP.clients[APP.cur].files.map(f => ({ name: f.name, kind: f.kind, used: f.used, note: f.note || "" }))')), used = (p, k) => files(p).filter(f => f.kind === k && f.used === 'used').map(f => f.name);

/* ---- 1. the file added last is used, whatever its place in the list ---- */
const A = () => draft({ '7C': amt(0, 100) }, 'A.xlsx', 1), B = () => draft({ '7C': amt(0, 250) }, 'B.xlsx', 2), c7 = p => p.run('APP.clients[APP.cur].G9D.rows["7C"].cgst');
test('1: draft B added after draft A is used, in any order of the list', () => {
  [[A(), B()], [B(), A()]].forEach(D => { const p = H.load(); open(p, [g1(), g3()].concat(D)); assert.equal(c7(p), 250); assert.deepEqual(used(p, 'G9OT'), ['B.xlsx']);
    const a = files(p).find(f => f.name === 'A.xlsx'); assert.equal(a.used, 'dup'); assert.match(a.note, /B\.xlsx/); assert.match(files(p).find(f => f.name === 'B.xlsx').note, /A\.xlsx/); });
});
test('1: B is still used after a refresh, and after opening a backup', () => {
  const p = H.load(); open(p, [B(), A(), g1(), g3()]); const store = p.store;
  const q = H.load(store); open(q, [g1(), g3()]); assert.equal(c7(q), 250); assert.deepEqual(used(q, 'G9OT'), ['B.xlsx']);
  p.run('(() => { const C = APP.clients[APP.cur], b = { gstin: C.gstin, fy: C.fy, src: {}, user: {} }; SRC_KEYS.forEach(k => { if (C[k]) b.src[k] = C[k]; }); this.__bk = JSON.stringify(b); })()');
  const r = H.load(); r.win.__bk = p.run('__bk'); r.run('(() => { const b = JSON.parse(__bk), C = { key: b.gstin + "|" + b.fy, gstin: b.gstin, fy: b.fy, files: [], issues: [], adj: {}, choices: {}, t9adj: {}, c9: {} }; applyBackup(C, b); APP.clients[C.key] = C; APP.order.push(C.key); openClient(C.key); })()'); assert.equal(c7(r), 250);
});
test('1: the same rule for the other files that can be loaded twice', () => {
  const y = (k, n, v, at, fy) => rec(k, n, { head: { from: '1-Apr-2025', to: '31-Mar-2026' }, mark: v, L: {}, v: {}, rows: {}, t: {}, list: [], gstins: [] }, at, fy ? { fy } : {});
  const see = (kind, key, fy) => [[1, 2], [2, 1]].forEach(o => { const p = H.load(); open(p, [g1(), g3()].concat(o.map(t => y(kind, kind + t, t, t, fy)))); assert.equal(p.run('(APP.clients[APP.cur].' + key + ' || {}).mark'), 2, kind + ' ' + o); });
  see('TANN', 'TANN'); see('G9', 'PREV9', '2024-25'); see('G9C', 'PREV9C', '2024-25'); see('J9C', 'J9C', '2024-25'); see('SLED', 'SLED'); see('HSNIN', 'HSNIN'); see('BOOKS', 'BOOKS'); see('TAR', 'TAR'); see('G9', 'G9');
  [[1, 2], [2, 1]].forEach(o => { const p = H.load(); open(p, [g1()].concat(o.map(t => Object.assign(g3({ '31a': amt(t, t) }, t), { name: t + '.pdf' })))); assert.equal(p.run('APP.R.S.G3.v["31a"].val'), 2); });
});

/* ---- 2. a reversal typed in Table 7 is payable, not lapsed ---- */
const L7 = 'total input tax credit after reversal & ineligible input tax credit';
const tally = (igst, cgst, sgst, at) => rec('TANN', 'tally.json', { head: { from: '1-Apr-2025', to: '31-Mar-2026' }, L: { [L7]: { val: 0, igst, cgst, sgst: sgst === undefined ? cgst : sgst, cess: 0 } }, gstins: [] }, at || 1);
const set7 = (p, adj) => { p.win.__a = JSON.stringify(adj); p.run('(() => { const C = APP.clients[APP.cur]; Object.assign(C.adj, JSON.parse(__a)); C.today = "2026-12-27"; changed("g9"); })()'); };
const chk = (p, id) => plain(p.run('APP.R.checks.find(c => c.id === ' + JSON.stringify(id) + ') || null'));
const say = c => c ? [c.title, c.detail, c.action].join(' ') : '';
const two = (books, v3) => { const p = H.load(); open(p, [g1(), g3(v3), tally(...books)]); return p; };
test('2: books and GSTR-3B equal, then 7C typed: nothing is called lapsed, the reversal has its own line', () => {
  const p = two([0, 5000]); assert.equal(chk(p, 'b-itc'), null); set7(p, { '7C': { cgst: 700, sgst: 700 } });
  assert.equal(chk(p, 'b-itc'), null); const t = say(chk(p, 'b-7t')); assert.match(t, /Reversal in Table 7 not yet entered in Tally: ₹1,400\.00/); assert.match(t, /Pass the entry in Tally/); assert.match(t, /DRC-03/); assert.doesNotMatch(t, /lapsed/);
});
test('2: a real gap and a 7C entry: both shown, each with its own amount', () => {
  const p = two([0, 5600]); set7(p, { '7C': { cgst: 700, sgst: 700 } });
  assert.equal(chk(p, 'b-itc').amt, 1200); assert.match(say(chk(p, 'b-itc')), /lapsed/); assert.match(say(chk(p, 'b-7t')), /₹1,400\.00/);
});
test('2: a reversal already entered in Tally is not asked for again', () => {
  const p = two([0, 4300]); assert.ok(chk(p, 'b-itc')); set7(p, { '7C': { cgst: 700, sgst: 700 } }); assert.equal(chk(p, 'b-itc'), null); assert.equal(chk(p, 'b-7t'), null);
});
test('2: tax heads are not netted against each other', () => {
  const p = two([0, 6000, 4000]); const t = say(chk(p, 'b-itc')); assert.match(t, /CGST ₹1,000\.00/); assert.match(t, /SGST −₹1,000\.00/); assert.equal(chk(p, "b-itc").amt, 2000); assert.match(t, /lapsed/); assert.match(t, /More credit taken in GSTR-3B/);
});
test('2: the DRC-03 list keeps the typed reversal even when credit above the bills is also found', () => {
  const p = two([0, 5000]); set7(p, { '7C': { cgst: 700, sgst: 700 } });
  const L = plain(p.run('(() => { APP.R.overBills = { igst: 0, cgst: 300, sgst: 300, cess: 0 }; return GE2.drcList(APP.R); })()')).map(x => [x.what.slice(0, 14), x.head, x.amt]);
  assert.deepEqual(L.filter(x => x[1] === 'Central'), [['Reversal added', 'Central', 700], ['Credit in GSTR', 'Central', 300]]);
});

/* ---- 3. notified rates: the old rate comes from Notification 1/2017, never from one that had not started ---- */
const P3 = H.load(), rate = (c, d) => plain(P3.run('rateOn(' + JSON.stringify(c) + ',' + JSON.stringify(d) + ')')), all = r => r ? [...new Set([r.rate].concat(r.cand || []).filter(x => x !== null && x !== undefined))].sort((a, b) => a - b) : null;
const hsnLine = (hsn, rt, per) => ({ hsn, desc: '', uqc: 'KGS', qty: 1, rate: rt, val: 100000, igst: 0, cgst: rt * 500, sgst: rt * 500, cess: 0, per: per || '' });
const rateWarn = L => { const p = H.load(); open(p, [g1(), g3(), rec('HSN', 'h.xlsx', { kind: 'HSN', via: '', head: { from: '1-Apr-2025', to: '31-Mar-2026' }, list: L })]); return plain(p.run('APP.R.checks.filter(c => /notified/.test((c.title || "") + (c.detail || ""))).map(c => c.title + " " + c.detail)')).join(' '); };
test('3: condensed milk, 040299: 12% is right before 22-09-2025 and wrong after', () => {
  assert.deepEqual(all(rate('040299', '2025-09-21')), [5, 12]); assert.deepEqual(all(rate('040299', '2025-09-22')), [5]);
  assert.deepEqual(all(rate('04029920', '2025-09-21')), [12]); assert.deepEqual(all(rate('04029110', '2025-09-21')), [12]); assert.deepEqual(all(rate('0402', '2025-09-21')), [5, 12]);
  assert.doesNotMatch(rateWarn([hsnLine('040299', 12, 'May-25')]), /040299/); assert.match(rateWarn([hsnLine('040299', 12, 'Dec-25')]), /040299/);
});
test('3: a line for the whole year may carry the rate of either period', () => { assert.doesNotMatch(rateWarn([hsnLine('040299', 12), hsnLine('040299', 5)]), /040299/); assert.match(rateWarn([hsnLine('040299', 18)]), /040299/); });
test('3: no code of the data takes a rate of before 22-09-2025 from a 2025 notification', () => {
  const bad = plain(P3.run('(() => { const S = new Set(); RATE_IDX.forEach((e, k) => { if (k.length >= 4 && !/^99/.test(k)) { S.add(k); S.add(k.slice(0, 4)); if (k.length >= 6) S.add(k.slice(0, 6)); } }); return [...S].map(k => [k, rateOn(k, "2025-09-21")]).filter(x => x[1] && /2025/.test(x[1].src || "")).map(x => x[0]); })()'));
  assert.deepEqual(bad, []); assert.match(rate('04029920', '2025-09-21').src, /1\/2017.*Sch(edule)? II.*11\b/);
});
test('3: amendments after April 2023 count from their own date', () => {
  const m = (c, d) => rate(c, d).rate; assert.equal(m('481910', '2025-05-15'), 12); assert.equal(m('481910', '2024-05-15'), 18); assert.equal(m('1703', '2024-05-15'), 5); assert.equal(m('1703', '2023-05-15'), 28); assert.equal(m('94012000', '2025-05-15'), 28);
});

test('3: food preparations, 21069099: 18% of the heading counts beside the sweets and namkeen named under it', () => {
  assert.ok(all(rate('21069099', '2025-06-01')).includes(18)); assert.doesNotMatch(rateWarn([hsnLine('21069099', 18, 'May-25')]), /21069099/); assert.match(rateWarn([hsnLine('21069099', 18, 'Nov-25')]), /21069099/);
});

/* ---- 4. next year's returns: name only what is nil, ask only for what is missing ---- */
const g3n = m => rec('G3M', 'n' + m + '.pdf', { head: Object.assign({ period: m }, H.head), v: { '31a': amt(1000, 90), '4A5': amt(0, 50), '4A': amt(0, 50) }, arnDate: '2026-0' + (5) + '-20', brk: [] }, 5, { fy: '2026-27' });
const seven = ['April', 'May', 'June', 'July', 'August', 'September', 'October'];
const books4 = (adj, months) => { const p = H.load(), T = tally(0, 5000); T.data.vch = { list: [{ d: '2025-05-01', t: 'Sales', L: [] }], bills: [] }; T.data.vchNext = { missing: 1, tried: ['MADE UP 25-26'] };
  open(p, [g1(), g3(), T].concat(months.map(g3n))); set7(p, adj); return p; };
const words4 = p => plain(p.run('(() => { const o = []; APP.R.checks.filter(c => /^(b-8c|y-next)$/.test(c.id)).forEach(c => { o.push(c.title, c.detail, c.action); const e = ezOf(c.id); if (e) o.push(e[1], e[2], e[3]); }); return o.join(" "); })()'));
test('4: Table 10 filled and seven GSTR-3Bs loaded: neither is said to be missing', () => {
  const p = books4({ 10: amt(1000, 90) }, seven); assert.equal(plain(p.run('(APP.clients[APP.cur].NX3B || []).length')), 7);
  const t = words4(p); assert.ok(t); assert.doesNotMatch(t, /8C, 10, 11 and 13/); assert.doesNotMatch(t, /\b10,? (11 )?and 13|Tables? 10\b/); assert.doesNotMatch(t, /(Drop|Load|Add)[^.]*GSTR-3B/); assert.match(t, /8C, 11 and 13/); assert.match(t, /GSTR-2B/);
});
test('4: only the months that are missing are asked for', () => {
  const t = words4(books4({}, ['April', 'May'])); assert.match(t, /GSTR-3B[^.]*June to October/); assert.match(t, /8C, 10, 11 and 13/);
});

/* ---- 5. interest in the DRC-03 list: decided line by line, never added by itself ---- */
const P5 = () => { const p = two([0, 5000]); set7(p, { '7C': { cgst: 1000, sgst: 700 } }); return p; }, W5 = 'Reversal added in Table 7, not made in GSTR-3B';
const int5 = (p, o) => { p.win.__i = JSON.stringify(o); return plain(p.run('(() => { const C = APP.clients[APP.cur]; C.choices.drcInt = JSON.parse(__i); const I = drcItems(GE2.drcList(APP.R), APP.R.ubm); return I.map(o => Object.assign({ what: o.what }, drcInt(C, o))); })()')).find(x => x.what === W5); };
test('5: 1,000 at 18% from 01-04-2026 to 31-12-2026 is 275 days and 135.62; the payment date changes it', () => {
  const p = P5(), a = int5(p, { [W5]: { y: 'yes', from: '2026-04-01', to: '2026-12-31', rate: 18 } });
  assert.equal(a.days, 275); assert.equal(a.by.cgst, 135.62); assert.equal(a.by.sgst, 94.93); assert.equal(a.total, 230.55);
  const b = int5(p, { [W5]: { y: 'yes', from: '2026-04-01', to: '2027-01-15', rate: 18 } }); assert.equal(b.days, 290); assert.equal(b.by.cgst, 143.01);
  assert.match(p.run('drcHtml(APP.R)'), /290 days[\s\S]*143\.01/);
});
test('5: not decided at first; no interest on "no", on a missing date or on dates the wrong way round', () => {
  const p = P5(); assert.match(p.run('drcHtml(APP.R)'), /value="" selected>not decided/); let a = int5(p, {}); assert.equal(a.st, ''); assert.equal(a.total, null);
  assert.equal(int5(p, { [W5]: { y: 'no' } }).total, 0); a = int5(p, { [W5]: { y: 'yes', from: '2026-04-01', rate: 18 } }); assert.equal(a.total, null); assert.match(a.say, /payment date/);
  a = int5(p, { [W5]: { y: 'yes', from: '2026-12-31', to: '2026-04-01', rate: 18 } }); assert.equal(a.total, null); assert.match(a.say, /before/);
});
test('5: the Excel working carries the same interest', () => {
  const p = P5(); int5(p, { [W5]: { y: 'yes', from: '2026-04-01', to: '2026-12-31', rate: 18 } });
  const ws = plain(p.run('(() => { const C = APP.clients[APP.cur], o = drcItems(GE2.drcList(APP.R), APP.R.ubm)[0]; return drcSheet(o, C, xlStyles()); })()')), v = Object.values(ws).filter(c => c && c.v !== undefined).map(c => c.v);
  assert.ok(v.includes(275)); assert.ok(v.includes(135.62)); assert.ok(v.includes(230.55)); assert.ok(v.includes(1931)); assert.ok(!v.some(x => /fill line|not in this total yet/.test(x))); // 1000 + 136 + 700 + 95
});

/* ---- 6. the draft of the GST software: one table, only what differs, taken on a press, never twice ---- */
const drows = p => plain(p.run('draftDiff(APP.clients[APP.cur], APP.R).map(x => x.k)')), press = (p, k) => p.run('(() => { const C = APP.clients[APP.cur]; draftUse(C, ' + JSON.stringify(k || null) + '); changed("g9"); })()');
const row6 = (p, k, h) => p.run('+((APP.R.rows["' + k + '"] || {}).' + h + ') || 0'), adj6 = p => JSON.stringify(plain(p.run('({ a: APP.clients[APP.cur].adj, t: APP.clients[APP.cur].t9adj })')));
const hsn6 = list => ({ hsn: { kind: 'HSN', via: 'draft', head: {}, list } });
const D6 = () => draft({ '4B': amt(0), '7C': amt(0, 300), '7E': amt(0, 40), '8E': amt(0, 25), 10: amt(2000, 180), 12: amt(0, 12), 13: amt(0, 9) }, 'gsw.xlsx', 3, Object.assign({ t14: { cgst: { payable: 180, paid: 180 }, sgst: { payable: 180, paid: 180 }, int: { payable: 7, paid: 7 } } }, hsn6([hsnLine('1006', 5)])));
test('6: nothing is changed by the import; the rows that differ are listed', () => {
  const p = H.load(); open(p, [g1(), g3()]); const was = adj6(p), r0 = plain(p.run('APP.R.rows')); const q = H.load(); open(q, [g1(), g3(), D6()]);
  assert.equal(adj6(q), was); ['7C', '7E', '8E', '10', '12', '13', '7I'].forEach(k => assert.deepEqual(plain(q.run('APP.R.rows'))[k], r0[k], k));
  const L = drows(q); ['7C', '7E', '8E', '10', '12', '13', '14'].forEach(k => assert.ok(L.includes(k), k)); assert.ok(!L.includes('5A')); assert.match(q.run('draftHtml(APP.clients[APP.cur], APP.R)'), /Use for all rows/);
});
test('6: "use all" makes every row equal, with the reason; a second press and the same file again change nothing', () => {
  const p = H.load(); open(p, [g1(), g3(), D6()]); press(p);
  assert.deepEqual(drows(p), []); assert.deepEqual([row6(p, '7C', 'cgst'), row6(p, '10', 'val'), row6(p, '8E', 'sgst')], [300, 2000, 25]); const a14 = plain(p.run('APP.clients[APP.cur].adj["14"]')); assert.deepEqual([a14.cgst, a14.sgst, a14.int, a14.intPay], [180, 180, 7, 7]);
  assert.equal(p.run('APP.clients[APP.cur].adj["7C"].note'), 'As per GST software draft'); assert.equal(plain(p.run('APP.R.S.HSN.list'))[0].hsn, '1006');
  const s = adj6(p); press(p); assert.equal(adj6(p), s); open(p, [g1(), g3(), D6(), Object.assign(D6(), { _at: 9 })]); assert.equal(adj6(p), s); press(p); assert.equal(adj6(p), s); assert.deepEqual(drows(p), []);
});
test('6: one row only; your own entry is topped up, and comes back on undo', () => {
  const p = H.load(); open(p, [g1(), g3(), D6()]); set7(p, { '7C': { cgst: 100, sgst: 100, note: 'mine' } }); const was = adj6(p); press(p, '7C');
  assert.equal(row6(p, '7C', 'cgst'), 300); assert.equal(row6(p, '10', 'val'), 0); assert.match(p.run('APP.clients[APP.cur].adj["7C"].note'), /^mine; As per GST software draft$/); assert.ok(!drows(p).includes('7C'));
  p.run('(() => { draftUndo(APP.clients[APP.cur]); changed("g9"); })()'); assert.equal(adj6(p), was);
});
test('6: splitting 6B by one press keeps its total', () => {
  const p = H.load(); open(p, [g1(), g3(), draft({ '6B_i': amt(0, 3000), '6B_c': amt(0, 1500), '6B_s': amt(0, 500) }, 'gsw.xlsx', 3)]); assert.equal(row6(p, '6B_i', 'cgst'), 5000); press(p, '6B_c');
  assert.deepEqual(['6B_i', '6B_c', '6B_s', '6O'].map(k => row6(p, k, 'cgst')), [3000, 1500, 500, 5000]);
});
test('6: once the 6C / 6D split is taken, the tool does not ask for it again', () => {
  const p = H.load(); open(p, [g1(), g3({ '31a': amt(100000, 9000), '31d': amt(20000, 500), '4A5': amt(0, 5000), '4A3': amt(0, 500) }), draft({ '6C_i': amt(0, 300), '6C_s': amt(0, 200) }, 'gsw.xlsx', 3)]); assert.ok(chk(p, 'r-6cd')); press(p); assert.deepEqual(drows(p), []); assert.equal(chk(p, 'r-6cd'), null);
});
test('6: Tables 9 and 17 of the draft are taken too, and another HSN list comes back on undo', () => {
  const p = H.load(); open(p, [g1(), g3(), rec('HSN', 'h.xlsx', { kind: 'HSN', via: '', head: { from: '1-Apr-2025', to: '31-Mar-2026' }, list: [hsnLine('0713', 18)] }), draft({ '7C': amt(0, 10) }, 'd.xlsx', 3, Object.assign({ t9: { '9B': { payable: 9000, cash: 4000, cgst: 5000, sgst: 0, igst: 0, cess: 0 } } }, hsn6([hsnLine('1006', 5)])))]);
  assert.ok(drows(p).includes('17')); assert.ok(drows(p).includes('9B')); press(p); assert.deepEqual(drows(p), []); assert.equal(p.run('APP.R.t9["9B"].cash'), 4000); assert.equal(plain(p.run('APP.R.S.HSN.list'))[0].hsn, '1006');
  p.run('(() => { draftUndo(APP.clients[APP.cur]); changed("g9"); })()'); assert.equal(plain(p.run('APP.R.S.HSN.list'))[0].hsn, '0713'); assert.equal(p.run('APP.R.t9["9B"].cash'), 0);
});

/* ---- 7. the adjustment box says what it will add up to ---- */
test('7: the box shows source + yours = result, and warns when the figure already there is typed again', () => {
  const p = H.load(), say7 = (s, y) => plain(p.run('adjSay(' + JSON.stringify(s) + ',' + JSON.stringify(y) + ')'));
  assert.deepEqual(say7(5000, '-200'), { t: 'Source 5,000.00 − yours 200.00 = 4,800.00', w: '' }); assert.equal(say7(5000, '250.50').t, 'Source 5,000.00 + yours 250.50 = 5,250.50'); assert.equal(say7(5000, '').t, 'Source 5,000.00');
  assert.match(say7(5000, '5000').w, /already 5,000\.00.*doubles/); assert.equal(say7(0, '5000').w, ''); assert.equal(say7(-300, '100').t, 'Source −300.00 + yours 100.00 = −200.00');
  open(p, [g1(), g3()]); const h = p.run('detailHtml(APP.R, "6B_i", ["cgst", "sgst", "igst", "cess"])'); assert.match(h, /data-asrc="5000"/); assert.match(h, /Source 5,000\.00/);
});

/* ---- 8. plain wording ---- */
test('8: the unusual-bills check is in plain words', () => {
  // the words a person can read: quoted text of the page's own code (libraries carry their licence text)
  const T = require('fs').readFileSync(process.env.GSTR9_PAGE || require('path').join(__dirname, '..', 'index.html'), 'utf8').split('\n').filter(l => l.includes("id: 'ml-odd'")).join('\n');
  assert.ok(T.length); assert.ok(!/isolation forest/i.test(T), 'names the method'); assert.ok(/bills that look different from the party\\'s usual bills/.test(T), 'plain words');
});
test('6: what the version of 26 Dec had carried by itself stays as it is, and can still be taken out', () => {
  const p = H.load(), D = D6(); p.store['g9desk:' + G + ':' + FY] = JSON.stringify({ adj: { '8E': { cgst: 25, sgst: 25, note: 'From your GSTR-9 draft file' }, '8F': { cgst: 4 } }, choices: { g9d: { id: D.data.id, ch: {}, rows: ['8E'] } } }); open(p, [g1(), g3(), D]);
  assert.equal(row6(p, '8E', 'cgst'), 25); assert.ok(!drows(p).includes('8E')); p.run('(() => { draftUndo(APP.clients[APP.cur]); changed("g9"); })()'); assert.equal(row6(p, '8E', 'cgst'), 0); assert.equal(row6(p, '8F', 'cgst'), 4);
});
