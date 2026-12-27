/* Where the helper keeps portal files: one main folder, only what a GSTR-9 needs. Made-up GSTINs in a scratch folder. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const DL = fs.mkdtempSync(path.join(os.tmpdir(), 'g9f')), APP = fs.mkdtempSync(path.join(os.tmpdir(), 'g9a'));
process.env.G9_DOWNLOADS = DL; fs.copyFileSync(path.join(__dirname, '..', 'auto', 'auto.cjs'), path.join(APP, 'auto.cjs')); // its names.json and config.json stay out of the repo
const A = require(path.join(APP, 'auto.cjs')), ME = '29AAAAA0000A1Z5', OT = '29BBBBB1111B1Z3', ROOT = path.join(DL, 'GSTR-9 Desk');
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(DL, f)), { recursive: true }); fs.writeFileSync(path.join(DL, f), t || f); }, has = (...p) => fs.existsSync(path.join(DL, ...p));
const sort = () => { A.sortDownloads(); return A.sortDownloads(); }; // the second look: the size has not changed

test('a client not opened in the tool is left alone, whatever is downloaded', () => {
  const L = ['GSTR3B_' + OT + '_052026.pdf', '052026_' + OT + '_GSTR2B_14062026.xlsx', 'GSTR2A_' + OT + '_052026.xlsx', 'GSTR3B_' + OT + '_032026.pdf'];
  L.forEach(n => put(n)); assert.deepEqual(sort(), []); L.forEach(n => assert.ok(has(n), n)); assert.ok(!fs.readdirSync(DL).some(n => /^FY/.test(n)));
});
test('an opened client: the year\'s files and April to October of the next year go to one folder', () => {
  A.learnName(ME, 'SHARMA TRADERS', true); A.markActive(ME, '2025-26');
  const yes = ['GSTR3B_' + ME + '_032026.pdf', 'GSTR1and1A_' + ME + '_032026.pdf', 'GSTR9_' + ME + '_032026.pdf', ME + '_R9_8A_1.zip', ME + '_R9_Table17_032026_1.zip', 'returns_11122026_R9_' + ME + '_offline_others_0.zip', 'GSTR3B_' + ME + '_042026.pdf', 'GSTR3B_' + ME + '_102026.pdf', '042026_' + ME + '_GSTR2B_14052026.xlsx'];
  const no = ['GSTR3B_' + ME + '_112026.pdf', 'GSTR2A_' + ME + '_052026.xlsx', '112026_' + ME + '_GSTR2B_14122026.xlsx', '052025_' + ME + '_GSTR2B_14062025.xlsx', 'GSTR1_' + ME + '_052026.pdf', 'Agreement ' + ME + '.pdf'];
  yes.concat(no).forEach(n => put(n)); assert.equal(sort().length, yes.length);
  yes.forEach(n => assert.ok(has('GSTR-9 Desk', 'Sharma Traders', 'FY25-26', n), n)); no.forEach(n => assert.ok(has(n), n));
});
test('old year folders are read until moved in; moving keeps every file and overwrites nothing', () => {
  const M2 = '29CCCCC2222C1Z1'; A.learnName(M2, 'MEHTA STORES', true);
  put('FY25-26/GSTR-9/Mehta Stores/GSTR9_' + M2 + '_032026.pdf'); put('FY25-26/GSTR-9/Mehta Stores/Tally_AnnualComputation_' + M2 + '_FY2025-26.json'); put('FY26-27/GSTR-9/Mehta Stores/GSTR3B_' + M2 + '_042026.pdf'); put('FY26-27/GSTR-9/Mehta Stores/GSTR3B_' + M2 + '_112026.pdf');
  put('FY26-27/GSTR-9/' + OT + '/GSTR3B_' + OT + '_042026.pdf', 'a'); put('FY26-27/my notes.txt'); put('GSTR-9 Desk/Mehta Stores/FY25-26/GSTR3B_' + M2 + '_042026.pdf', 'another copy');
  fs.rmSync(path.join(ROOT, 'Mehta Stores'), { recursive: true }); assert.equal(A.clientDir('', M2, '2025-26'), path.join(DL, 'FY25-26', 'GSTR-9', 'Mehta Stores'));
  put('GSTR-9 Desk/Mehta Stores/FY25-26/GSTR3B_' + M2 + '_042026.pdf', 'another copy'); assert.equal(A.oldFolders().length, 3);
  const r = A.tidyOld(), d = path.join(ROOT, 'Mehta Stores', 'FY25-26'); assert.deepEqual(r.errors, []); assert.equal(r.moved, 3); assert.equal(r.other, 2);
  assert.deepEqual(fs.readdirSync(d).sort(), ['GSTR3B_' + M2 + '_042026 (2).pdf', 'GSTR3B_' + M2 + '_042026.pdf', 'GSTR9_' + M2 + '_032026.pdf', 'Tally_AnnualComputation_' + M2 + '_FY2025-26.json']);
  assert.equal(fs.readFileSync(path.join(d, 'GSTR3B_' + M2 + '_042026.pdf'), 'utf8'), 'another copy');
  assert.ok(has('GSTR-9 Desk', 'Not for GSTR-9', OT, 'FY26-27', 'GSTR3B_' + OT + '_042026.pdf')); assert.ok(has('FY26-27', 'my notes.txt')); assert.ok(!has('FY25-26')); assert.equal(A.oldFolders().length, 0);
  assert.equal(A.clientDir('', M2, '2025-26'), d);
});
test('the main folder can be changed; a drive or half a path is refused', () => {
  assert.throws(() => A.setRoot('Clients')); assert.throws(() => A.setRoot(path.parse(DL).root)); const n = path.join(DL, 'Office', 'Annual'); assert.equal(A.setRoot(n), n);
  assert.equal(A.clientDir('', ME, '2025-26'), path.join(n, 'Sharma Traders', 'FY25-26')); assert.equal(JSON.parse(fs.readFileSync(path.join(APP, 'config.json'), 'utf8')).clientsRoot, n);
  assert.ok(A.ownFolder(path.join(n, 'x'))); assert.ok(!A.ownFolder(n + ' 2')); assert.ok(!A.ownFolder(path.join(DL, 'Private')));
  assert.equal(A.setRoot(DL), path.join(DL, 'GSTR-9 Desk')); // Downloads itself: a folder inside it
});
test('Auto also takes the Excel files and next year\'s returns kept in the client folder, and nothing else', () => {
  const fs2 = require('fs'), os2 = require('os'), path2 = require('path'), { folderExtra } = A, d = fs2.mkdtempSync(path2.join(os2.tmpdir(), 'g9x-')), G = '27AAPFU0939F1ZV';
  ['My GSTR-9 draft.xlsx', 'HSN working.xlsx', `GSTR3B_${G}_052026.pdf`, `GSTR3B_${G}_122026.pdf`, `GSTR3B_${G}_052025.pdf`, `GSTR9_${G}_032026.pdf`, 'Tally_AnnualComputation_x.json', 'GSTR-9_Desk_backup.json', 'GSTR-9_working.xlsx', `GSTR9_${G}_032025_1.pdf`, `GSTR9_${G}_032024.pdf`, '~$draft.xlsx', 'GSTR3B_29AAACC1206D1ZJ_052026.pdf', 'letter.pdf'].forEach(n => fs2.writeFileSync(path2.join(d, n), 'x'));
  require('node:assert').deepEqual(folderExtra(d, G, [`GSTR9_${G}_032026.pdf`], '2025-26').sort(), [`GSTR3B_${G}_052025.pdf`, `GSTR3B_${G}_052026.pdf`, `GSTR9_${G}_032025_1.pdf`, 'HSN working.xlsx', 'My GSTR-9 draft.xlsx']); fs2.rmSync(d, { recursive: true });
});

test('the tool\'s backup replaces the older one in the client\'s year folder, never another GSTIN\'s', () => {
  const T = '29DDDDD3333D1Z9', T2 = '29EEEEE4444E1Z7', f = 'GSTR-9_Desk_TWIN_STORES_FY2025-26.json', js = (g, n) => JSON.stringify({ app: 'GSTR-9 Desk', gstin: g, fy: '2025-26', n }), go = (g, n, x) => A.saveBackup(Object.assign({ gstin: g, fy: '2025-26', name: 'TWIN STORES', file: f, text: js(g, n) }, x));
  const a = go(T, 1), b = go(T, 2); assert.equal(a.replaced, false); assert.equal(b.replaced, true); assert.equal(a.folder, path.join(ROOT, 'Twin Stores', 'FY25-26')); assert.deepEqual(fs.readdirSync(a.folder), [f]); assert.equal(JSON.parse(fs.readFileSync(path.join(a.folder, f))).n, 2);
  const c = go(T2, 3); assert.notEqual(path.join(c.folder, c.file), path.join(a.folder, a.file)); assert.equal(JSON.parse(fs.readFileSync(path.join(a.folder, f))).n, 2);
  for (const x of [{ file: '../../x.json' }, { file: 'GSTR-9_Desk_/../x_FY2025-26.json' }, { file: 'run.bat' }, { text: '{}' }, { gstin: T2 }, { fy: '../..' }]) assert.throws(() => go(T, 9, x), undefined, JSON.stringify(x));
});
