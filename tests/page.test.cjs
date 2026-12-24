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
