/* Save Backup writes over the older file in the client's own year folder. Made-up clients, a folder kept in memory. */
const test = require('node:test'), assert = require('node:assert'), H = require('./harness.cjs'), { g1, g3, open, G, head } = H;
const G2 = '29BBBBB1111B1Z3', NAME = 'GSTR-9_Desk_MADE_UP_TRADERS_FY2025-26.json';
const nf = () => Object.assign(new Error('not found'), { name: 'NotFoundError' });
function dir(name, tree) {
  const kids = new Map(), d = { kind: 'directory', name, kids, requestPermission: async () => d.perm || 'granted', async *entries() { yield* [...kids]; },
    async getDirectoryHandle(n, o) { if (!kids.has(n)) { if (!o || !o.create) throw nf(); kids.set(n, dir(n)); } return kids.get(n); },
    async getFileHandle(n, o) { if (!kids.has(n)) { if (!o || !o.create) throw nf(); kids.set(n, mk(n, '')); } return kids.get(n); } };
  const mk = (n, t) => { const f = { kind: 'file', name: n, t, getFile: async () => ({ size: f.t.length, text: async () => f.t }), createWritable: async () => { let b = ''; return { write: async x => { b += x; }, close: async () => { f.t = b; }, abort: async () => {} }; } }; return f; };
  Object.entries(tree || {}).forEach(([n, v]) => kids.set(n, typeof v === 'string' ? mk(n, v) : dir(n, v))); return d;
}
const at = (d, ...p) => p.reduce((x, n) => x && x.kids.get(n), d), names = d => [...d.kids.keys()];
const page = root => { const p = H.load(); open(p, [g1(), g3()]); p.win.__dl = []; p.win.__n = []; p.win.__db = {}; p.win.__picks = 0;
  p.win.showDirectoryPicker = async () => { p.win.__picks++; if (!root) throw Object.assign(new Error('x'), { name: 'AbortError' }); return root; };
  p.run('download = n => { __dl.push(n); }; notify = t => { __n.push(t); }; IDB.get = async k => __db[k]; IDB.put = async (k, v) => { __db[k] = v; };'); return p; };
const save = p => p.run('saveBackup()');

test('the second backup replaces the first: one file, the folder asked once, no download', async () => {
  const root = dir('GSTR-9 Desk', { 'Some Trade Name': { 'FY25-26': { ['GSTR9_' + G + '_032026.pdf']: 'x' } }, 'Not for GSTR-9': { [G]: { 'FY26-27': {} } } }), p = page(root);
  await save(p); p.run('APP.clients[APP.cur].choices.zz = "new";'); await save(p);
  const y = at(root, 'Some Trade Name', 'FY25-26'); assert.deepEqual(names(y).filter(n => /json$/.test(n)), [NAME]); assert.equal(JSON.parse(at(y, NAME).t).user.choices.zz, 'new');
  assert.equal(p.win.__picks, 1); assert.equal(p.win.__dl.length, 0); assert.match(p.win.__n.at(-1), /Backup replaced in GSTR-9 Desk . Some Trade Name . FY25-26/); });
test('two clients with the same name never share a folder', async () => {
  const root = dir('GSTR-9 Desk', { 'Made Up Traders': { 'FY25-26': { ['GSTR9_' + G2 + '_032026.pdf']: 'x' } }, 'Made Up Traders Town': { ['GSTR3B_' + G + '_032026.pdf']: 'x' } }), p = page(root); await save(p);
  assert.ok(at(root, 'Made Up Traders Town', 'FY25-26', NAME)); assert.equal(names(at(root, 'Made Up Traders', 'FY25-26')).length, 1);
  const r2 = dir('GSTR-9 Desk', { 'Made Up Traders': { 'FY25-26': { ['GSTR9_' + G2 + '_032026.pdf']: 'x' } } }), q = page(r2); await save(q); assert.ok(at(r2, 'Made Up Traders ' + G, 'FY25-26', NAME)); });
test('a backup of another GSTIN with the same file name is not written over', async () => {
  const other = JSON.stringify({ app: 'GSTR-9 Desk', gstin: G2 }), root = dir('GSTR-9 Desk', { 'MADE UP TRADERS': { 'FY25-26': { [NAME]: other } } }), p = page(root); await save(p);
  const y = at(root, 'MADE UP TRADERS', 'FY25-26'); assert.equal(at(y, NAME).t, other); assert.ok(at(y, NAME.replace('.json', '_' + G + '.json'))); });
test('a new client gets its own folder', async () => { const root = dir('GSTR-9 Desk'), p = page(root); await save(p); assert.ok(at(root, 'Made Up Traders', 'FY25-26', NAME)); });
test('the client\'s own folder or year folder is taken too, and asked once; the main folder is not lost', async () => {
  for (const [root, y] of [[dir('Made Up Traders', { 'FY25-26': {} }), 1], [dir('FY25-26', { ['GSTR9_' + G + '_032026.pdf']: 'x' }), 0], [dir('My client', { ['GSTR9_' + G + '_032026.pdf']: 'x' }), 1]]) {
    const p = page(root); await save(p); await save(p); assert.equal(p.win.__picks, 1, root.name); assert.equal(p.win.__dl.length, 0); assert.ok(y ? at(root, 'FY25-26', NAME) : at(root, NAME), root.name); assert.match(p.win.__n.at(-1), /Backup replaced in/); assert.equal(p.win.__db.bkRoot, undefined); }
});
test('another client\'s folder is not used; cancel, no permission or an old browser still gives the backup', async () => {
  const w = dir('FY25-26', { ['GSTR9_' + G2 + '_032026.pdf']: 'x' }), p = page(w); await save(p); assert.equal(names(w).length, 1); assert.deepEqual([...p.win.__dl], [NAME]); assert.match(p.win.__n.at(-1), /another GSTIN/); assert.deepEqual(Object.keys(p.win.__db), []);
  const c = page(null); await save(c); assert.deepEqual([...c.win.__dl], [NAME]);
  const root = dir('GSTR-9 Desk'), d = page(root); d.win.__db.bkRoot = root; root.perm = 'denied'; await save(d); assert.deepEqual([...d.win.__dl], [NAME]);
  const o = page(null); delete o.win.showDirectoryPicker; await save(o); assert.deepEqual([...o.win.__dl], [NAME]); });
test('with the helper open there is no window: it is sent there; an older helper is not asked', async () => {
  const p = page(dir('GSTR-9 Desk')); p.run('AUTO.up = true; AUTO.info = { version: "2.4.0" }; window.__q = []; autoFetch = async (u, b) => { __q.push([u, b]); return { folder: "D", replaced: true }; }'); await save(p);
  assert.equal(p.win.__picks, 0); const q = p.run('__q.filter(x => x[0] === "/backup/save")'); assert.equal(q.length, 1); assert.equal(q[0][1].file, NAME); assert.equal(JSON.parse(q[0][1].text).gstin, G); assert.match(p.win.__n.at(-1), /Backup replaced in D/);
  p.run('AUTO.info = { version: "2.3.0" }'); await save(p); assert.equal(p.run('__q.filter(x => x[0] === "/backup/save").length'), 1); assert.equal(p.win.__picks, 1);
  const e = page(dir('GSTR-9 Desk')); e.run('AUTO.up = true; AUTO.info = { version: "2.10.0" }; autoFetch = async () => { throw new Error("busy"); }'); await save(e); assert.equal(e.win.__picks, 1); });
