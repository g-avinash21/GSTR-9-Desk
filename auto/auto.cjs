#!/usr/bin/env node
/* GSTR-9 Desk Auto: a small local helper for Auto mode.
   - Reads TallyPrime over its own XML port (127.0.0.1:9000), read-only.
   - Opens Microsoft Edge on the GST portal, waits while a person logs in (password, captcha, OTP),
     checks that the logged-in GSTIN is the client's (and stops if it is not, or is not shown), then downloads the GSTR-9 summaries.
   - Talks to GSTR9_Desk.html only on 127.0.0.1 (loopback). No telemetry, nothing sent anywhere else.
   - It never files, submits, saves or signs anything on the portal: every click goes through safeClick(),
     which presses only the button that step names, and never one with FILE, SUBMIT, SAVE, PROCEED, SIGN, EVC, DSC or the like on it.
   - Nothing is ever written into TallyPrime.
   Usage:  node auto.cjs serve      (what "GSTR-9 Desk Auto.bat" runs)
           node auto.cjs doctor     (checks Tally, Edge and the setup) */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const VERSION = '2.4.0'
// what the page and the helper say to each other. The page asks for a new helper only when this number goes up, not for every
// small helper change, so the office does not keep downloading it.
const PROTO = 11;
const HERE = __dirname;

/* ---------- settings (auto/config.json overrides) ---------- */
const DEF = {
  port: 8765,
  tally: 'http://127.0.0.1:9000',
  clientsRoot: '', // the one main folder; empty = "GSTR-9 Desk" inside the Windows Downloads folder. The page can change it
  sortDownloads: true,
  channel: 'msedge',
  portal: {
    login: 'https://services.gst.gov.in/services/login',
    authHint: '/services/auth/',
    annual: 'https://return.gst.gov.in/returns2/auth/annualreturn'
  },
  loginMinutes: 1, // login clock: the Edge login window closes when it runs out, so a half-typed login is not left open; +1 minute from the tool (up to loginMaxExtra times)
  loginMaxExtra: 4,
  jsonMinutes: 30,
  genMinutes: 25,      // files the portal prepares (8A details, HSN): tried again for this long while the rest goes on
  portalProfile: ''    // the portal's own Edge profile (kept between runs); empty = %LOCALAPPDATA%\\GSTR9Desk\\EdgePortal
};
// config.json as it is on disk. A byte-order mark (Notepad adds one) is fine; a file that cannot be read is reported and never overwritten
let CFG_ERR = '';
function readConfig() {
  let t = ''; try { t = fs.readFileSync(path.join(HERE, 'config.json'), 'utf8').replace(/^\uFEFF/, ''); } catch (e) { CFG_ERR = ''; return {}; }
  try { const c = JSON.parse(t); CFG_ERR = ''; return c && typeof c === 'object' ? c : {}; } catch (e) { CFG_ERR = 'config.json could not be read (' + e.message + '), so its settings are not used'; return {}; }
}
function saveConfig(patch) {
  const c = readConfig(); if (CFG_ERR) { log(CFG_ERR + '; the new setting is kept only until the helper closes'); return; }
  writeSafe(path.join(HERE, 'config.json'), JSON.stringify(Object.assign(c, patch), null, 2));
}
// written beside the file first and then put in its place, so a half-written file never stands in for a good one
function writeSafe(f, t) { const x = f + '.tmp'; fs.writeFileSync(x, t); fs.renameSync(x, f); }
function loadConfig() {
  const c = readConfig();
  const o = Object.assign({}, DEF, c); o.portal = Object.assign({}, DEF.portal, c.portal || {});
  if (c.loginMinutes === 15) o.loginMinutes = DEF.loginMinutes; // 15 was the old default copied into config.json; the login clock is now 1 minute
  if (o.clientsRoot && !path.isAbsolute(o.clientsRoot)) o.clientsRoot = path.resolve(HERE, o.clientsRoot);
  if (process.env.G9_PORTAL_BASE) { const b = process.env.G9_PORTAL_BASE; o.portal = { login: b + '/services/login', authHint: '/services/auth/', annual: b + '/returns2/auth/annualreturn' }; }
  if (process.env.G9_TALLY) o.tally = process.env.G9_TALLY;
  if (process.env.G9_CHANNEL !== undefined) o.channel = process.env.G9_CHANNEL;
  return o;
}
/* the Downloads folder of this PC and user, wherever Windows keeps it (it can be moved to another drive):
   the "User Shell Folders" entry in the registry, else the usual place under the user's profile */
function downloadsDir() {
  if (process.env.G9_DOWNLOADS) return process.env.G9_DOWNLOADS;
  if (process.platform === 'win32') {
    try {
      const out = require('child_process').execSync('reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders" /v {374DE290-123F-4565-9164-39C4925E467B}', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 });
      const m = out.match(/REG_(?:EXPAND_)?SZ\s+(.+)/); if (m) { const d = m[1].trim().replace(/%([^%]+)%/g, (x, v) => process.env[v] || x); if (fs.existsSync(d)) return d; }
    } catch (e) {}
  }
  return path.join(os.homedir(), 'Downloads');
}
const CFG = loadConfig();
const DL_DIR = downloadsDir(); // where Edge saves; the portal files are sorted from here
if (!CFG.clientsRoot) CFG.clientsRoot = path.join(DL_DIR, 'GSTR-9 Desk');
const LOGDIR = path.join(HERE, 'logs'); fs.mkdirSync(LOGDIR, { recursive: true });
const logFile = path.join(LOGDIR, 'auto_' + new Date().toISOString().slice(0, 10) + '.log');
if (CFG_ERR) setTimeout(() => log(CFG_ERR), 0);
// raw answers and logs of clients are kept two weeks
try { fs.readdirSync(LOGDIR).forEach(n => { const f = path.join(LOGDIR, n); if (Date.now() - fs.statSync(f).mtimeMs > 14 * 864e5) fs.unlinkSync(f); }); } catch (e) {}
function log(...a) { const line = new Date().toISOString() + ' ' + a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); fs.appendFileSync(logFile, line + '\n'); console.log(line); }

const GSTIN_RE = /(?<![A-Z0-9])(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])(?![A-Z0-9])/g;
/* TallyPrime follows the period of a request only when the date is sent as a typed date. On real books a plain 20250401 was
   ignored for lists of vouchers, and Tally answered for whatever period its own screen was on. */
const T_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const tDate = d => { const m = String(d).match(/^(\d{4})-?(\d\d)-?(\d\d)$/); if (!m) throw new Error('not a date: ' + d); return +m[3] + '-' + T_MON[+m[2] - 1] + '-' + m[1]; };
const tPeriod = (from, to) => '<SVFROMDATE TYPE="Date">' + tDate(from) + '</SVFROMDATE><SVTODATE TYPE="Date">' + tDate(to) + '</SVTODATE>';
/* the answer is checked too: a row whose own date is outside the dates asked for is dropped and counted */
const d8 = d => String(d || '').replace(/-/g, '');
function inPeriod(rows, i, from, to, st) {
  return rows.filter(r => { const d = d8(r[i]); if (/^\d{8}$/.test(d) && d >= from && d <= to) { if (st) st.kept++; return true; } if (st) st.dropped++; return false; });
}
const fyRange = fy => { const y = +String(fy).slice(0, 4); return { from: y + '0401', to: (y + 1) + '0331', fromTxt: '1-Apr-' + y, toTxt: '31-Mar-' + (y + 1) }; };
const safeName = s => String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/^[. ]+|[. ]+$/g, '') || 'Client';
/* one name per GSTIN, kept in names.json: the first real name heard (the page's trade name, a Tally company, a run).
   Every client has one folder in the main folder, and a folder for each return year in it: GSTR-9 Desk\Sharma Traders\FY25-26 */
const NAMES_FILE = path.join(HERE, 'names.json');
let NAMES = {}; try { NAMES = JSON.parse(fs.readFileSync(NAMES_FILE, 'utf8')); } catch (e) {}
const OPENNOW = /^The company open in Tally now\b/i;
const cleanCo = n => OPENNOW.test(String(n || '')) && !/\(.*\)$/.test(String(n)) ? '' : String(n || '').replace(/^The company open in Tally now\s*\((.*)\)$/i, '$1').replace(/[\s\-–(]*(F\.?Y\.?\s*)?20\d{2}\s*[-–/]\s*(20)?\d{2}\)?\s*$/i, '').replace(/\s+/g, ' ').trim();
const isGstin = g => /^\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(g);
const saveNames = () => { try { writeSafe(NAMES_FILE, JSON.stringify(NAMES, null, 2)); } catch (e) {} };
const sameName = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
// is this folder name kept by (or reserved for) another GSTIN?
const takenBy = (n, me) => Object.keys(NAMES).some(g => g !== me && sameName(NAMES[g].folder, n));
const freeName = (n, me) => takenBy(n, me) ? n + ' ' + me : n;
/* A GSTIN keeps the folder it was given: it is written in names.json and never worked out again, so a second client with the same
   trade name gets a folder of its own (name + GSTIN) and never the first one's. Folders made before this was recorded: */
const ruleBefore = g => { const n = NAMES[g] && NAMES[g].name; return n ? (Object.keys(NAMES).some(o => o !== g && NAMES[o].name === n && o < g) ? n + ' ' + g : n) : g; };
function recordFolders() {
  let ch = false; const has = n => { try { return fs.statSync(path.join(CFG.clientsRoot, n)).isDirectory(); } catch (e) { return false; } };
  Object.keys(NAMES).filter(g => !NAMES[g].folder).map(g => [g, ruleBefore(g)]).forEach(([g, n]) => { if (has(n) && !takenBy(n, g)) { NAMES[g].folder = n; ch = true; } });
  if (ch) saveNames();
}
function learnName(gstin, name, strong) {
  gstin = String(gstin || '').toUpperCase(); let nm = safeName(cleanCo(name));
  if (nm === nm.toUpperCase() && /[A-Z]{3}/.test(nm)) nm = nm.toLowerCase().replace(/(^|[\s(\/.&-])([a-z])/g, (x, a, b) => a + b.toUpperCase()).replace(/\b(Llp|Pvt|Ltd|Huf|Gst)\b/g, w => ({ Llp: 'LLP', Pvt: 'Pvt', Ltd: 'Ltd', Huf: 'HUF', Gst: 'GST' })[w]);
  if (!isGstin(gstin)) return;
  const known = NAMES[gstin], useful = name && nm !== gstin && nm !== 'Client';
  if (!useful || (known && !(strong && known.weak))) { if (known && known.want) moveClient(gstin, known.want); return; }
  const old = known && known.name !== gstin ? known.name : '', rec = NAMES[gstin] = Object.assign({}, known, { name: nm, weak: !strong });
  if (!rec.folder && fs.existsSync(path.join(CFG.clientsRoot, gstin))) rec.folder = gstin;
  if (rec.folder) moveClient(gstin, freeName(nm, gstin)); else saveNames();
  // the older layout in Downloads, only where the name was this GSTIN's alone
  const take = (a, b) => { if (a === b || !fs.existsSync(a)) return; if (!fs.existsSync(b)) fs.renameSync(a, b); else mergeInto(a, b); log('folder', a, '->', b); };
  try { for (const from of [gstin, old].filter(n => n && !Object.keys(NAMES).some(g => g !== gstin && sameName(NAMES[g].name, n)))) oldYears().forEach(y => ['GSTR-9', 'GSTR-9C'].forEach(k => take(path.join(DL_DIR, y, k, from), path.join(DL_DIR, y, k, nm)))); } catch (e) {}
}
// this client's own folder takes a new name. If Windows does not allow it now (a file in it is open), the old folder stays in use and it is tried again later
function moveClient(gstin, to) {
  const rec = NAMES[gstin], a = path.join(CFG.clientsRoot, rec.folder), b = path.join(CFG.clientsRoot, to);
  try { if (a !== b && fs.existsSync(a)) { if (fs.existsSync(b) && !sameName(rec.folder, to)) mergeInto(a, b); else fs.renameSync(a, b); log('folder', a, '->', b); } if (a !== b && fs.existsSync(a) && !sameName(rec.folder, to)) throw new Error('some files stayed'); rec.folder = to; delete rec.want; }
  catch (e) { rec.want = to; log('folder', a, 'could not be renamed now (' + e.message + '); it is used as it is and tried again later'); }
  saveNames();
}
// everything of one folder into another; nothing is overwritten and only an empty folder is removed
function mergeInto(a, b) { for (const f of fs.readdirSync(a)) { const x = path.join(a, f); if (fs.statSync(x).isDirectory()) mergeInto(x, path.join(b, f)); else moveInto(x, b); } try { fs.rmdirSync(a); } catch (e) {} }
function folderName(gstin) {
  gstin = String(gstin || '').toUpperCase(); const rec = NAMES[gstin]; if (!rec) return gstin || 'Client';
  if (!rec.folder) { rec.folder = freeName(rec.name === gstin ? gstin : rec.name, gstin); saveNames(); }
  return rec.folder;
}
const fyShort = fy => 'FY' + String(fy).slice(2, 4) + '-' + String(fy).slice(5, 7);
function moveInto(src, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const ext = path.extname(src), base = path.basename(src, ext); let dst = path.join(dir, base + ext), k = 2;
  while (fs.existsSync(dst)) { try { if (fs.statSync(dst).size === fs.statSync(src).size && fs.readFileSync(dst).equals(fs.readFileSync(src))) { fs.unlinkSync(src); return dst; } } catch (e) {} dst = path.join(dir, base + ' (' + k++ + ')' + ext); }
  try { fs.renameSync(src, dst); } catch (e) { fs.copyFileSync(src, dst); fs.unlinkSync(src); }
  return dst;
}
function copyInto(src, dir) { fs.mkdirSync(dir, { recursive: true }); const t = path.join(dir, path.basename(src)); if (!fs.existsSync(t)) fs.copyFileSync(src, t); return t; }
// up to helper 1.9.9 the files went to <Downloads>\FY25-26\GSTR-9\<client>: still read from there until they are moved in
const oldYears = () => { try { return fs.readdirSync(DL_DIR).filter(n => /^FY\d{2}-\d{2}$/.test(n) && fs.existsSync(path.join(DL_DIR, n, 'GSTR-9')) || /^FY\d{2}-\d{2}$/.test(n) && fs.existsSync(path.join(DL_DIR, n, 'GSTR-9C'))); } catch (e) { return []; } };
/* the tool's backup goes into the client's own year folder over the older one; a backup of another GSTIN is never written over */
function saveBackup(q) {
  const gstin = String(q.gstin || '').toUpperCase(), fy = String(q.fy || ''); if (!isGstin(gstin) || !/^\d{4}-\d{2}$/.test(fy)) throw new Error('GSTIN or year is missing');
  let file = String(q.file || ''); if (!/^GSTR-9_Desk_[\p{L}\p{N}_ .-]*_FY\d{4}-\d{2}\.json$/u.test(file)) throw new Error('Not a backup file name');
  let b; try { b = JSON.parse(q.text); } catch (e) {} if (!b || b.app !== 'GSTR-9 Desk' || b.gstin !== gstin || b.fy !== fy) throw new Error('This is not a backup of ' + gstin);
  const dir = clientDir(String(q.name || ''), gstin, fy); fs.mkdirSync(dir, { recursive: true }); let to = path.join(dir, file); const old = fs.existsSync(to);
  if (old) { let g = ''; try { g = JSON.parse(fs.readFileSync(to, 'utf8')).gstin; } catch (e) {} if (g && g !== gstin) to = path.join(dir, file.replace(/\.json$/, '_' + gstin + '.json')); }
  const replaced = fs.existsSync(to), tmp = to + '.new'; fs.writeFileSync(tmp, q.text); fs.renameSync(tmp, to); return { folder: dir, file: path.basename(to), replaced };
}
function clientDir(name, gstin, fy) { learnName(gstin, name, false); markActive(gstin, fy); return dirOf(gstin, fy, name); }
// the same folder, without making this year the one worked on last
function dirOf(gstin, fy, name) {
  const who = gstin ? folderName(gstin) : safeName(cleanCo(name)), d = path.join(CFG.clientsRoot, who, fyShort(fy)), was = path.join(DL_DIR, fyShort(fy), 'GSTR-9', who);
  if (!fs.existsSync(d) && fs.existsSync(was)) return was;
  fs.mkdirSync(d, { recursive: true }); return d;
}
// the return years being prepared for a GSTIN, last one first: only their files are sorted
function markActive(gstin, fy) {
  gstin = String(gstin || '').toUpperCase(); if (!isGstin(gstin) || !/^\d{4}-\d{2}$/.test(fy || '')) return;
  const n = NAMES[gstin] = NAMES[gstin] || { name: gstin, weak: true }, l = n.fys || []; if (l[0] === fy) return;
  n.fys = [fy].concat(l.filter(x => x !== fy)); saveNames();
}
recordFolders();
/* ---------- portal downloads sorted by themselves ----------
   Only what a GSTR-9 needs, and only for a client opened in GSTR-9 Desk (or read or run by this helper):
     of the return year    GSTR-1, GSTR-3B, GSTR-9, GSTR-9C, Table 8A, HSN (Table 17)
     of the next year      GSTR-3B and GSTR-2B of April to October (section 16(4): returns filed by 30 November)
   All of it goes to <main folder>\<client>\FY25-26, the year of the GSTR-9. GSTR-2A, IMS, other months and other clients stay
   in Downloads untouched. A file still downloading (.crdownload, or still growing) is left until it is complete. */
function portalFile(n) {
  const N = n.toUpperCase(), g = (N.match(/\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]/) || [])[0]; if (!g) return null;
  if (!/^(GSTR|R\d|RET|RETURNS|HSN|\d{2}[A-Z]{5}\d{4}|(0[1-9]|1[0-2])20\d{2}_)/.test(N)) return null; // portal-style names only
  const r = N.replace(g, '#');
  const kind = /GSTR-?9C|R9C/.test(r) ? '9C' : /GSTR-?9|(^|[_#])R9(_|$)/.test(r) ? '9' : /GSTR-?3B|_R3B/.test(r) ? '3B' : /GSTR-?2B|_R2B/.test(r) ? '2B' : /GSTR-?2A|_R2A/.test(r) ? '2A' : /GSTR-?1|_R1(_|\b)/.test(r) ? '1' : /HSN/.test(r) ? '9' : '';
  const p = n.match(/^(0[1-9]|1[0-2])(20\d{2})_/) || n.match(/_(0[1-9]|1[0-2])(20\d{2})(?!\d)/);
  return { g, kind, month: p ? +p[1] : 0, fy: fyOfName(n) };
}
const nextFy = fy => { const y = +fy.slice(0, 4) + 1; return y + '-' + String(y + 1).slice(2); };
// the return years a file belongs to: none when no GSTR-9 being prepared needs it, two when next year's return serves both
function returnYearsOf(f) {
  const act = (NAMES[f.g] && NAMES[f.g].fys) || []; if (!act.length || !f.kind || f.kind === '2A') return [];
  if (f.kind === '9' || f.kind === '9C') {
    if (f.fy) return act.filter(a => a === f.fy || nextFy(f.fy) === a); // last year's GSTR-9 is used too
    // a Table 8A file has no year in its name: with two years open it is not guessed, unless a run for one of them is going on
    if (act.length === 1) return act; return ASSIST && ASSIST.gstin === f.g && act.includes(ASSIST.fy) ? [ASSIST.fy] : [];
  }
  if (!f.fy) return [];
  const out = f.kind !== '2B' && act.includes(f.fy) ? [f.fy] : [];
  if ((f.kind === '3B' || f.kind === '2B') && f.month >= 4 && f.month <= 10) act.forEach(a => { if (nextFy(a) === f.fy) out.push(a); });
  return out;
}
const returnYearOf = f => returnYearsOf(f)[0] || '';
function fyOfName(n) {
  const q = n.match(/^(0[1-9]|1[0-2])(20\d{2})_/); if (q) { const s = +q[1] >= 4 ? +q[2] : +q[2] - 1; return s + '-' + String(s + 1).slice(2); } // 052026_<GSTIN>_GSTR2B_...
  const fy = n.match(/FY\s*(20\d{2})\s*-\s*(\d{2})/i); if (fy) return fy[1] + '-' + fy[2];
  const p = n.match(/_(0[1-9]|1[0-2])(20\d{2})(?!\d)/); if (p) { const m = +p[1], y = +p[2]; const s = m >= 4 ? y : y - 1; return s + '-' + String(s + 1).slice(2); }
  return '';
}
const SEEN = {}; let ASSIST = null;
// a file seen for the first time is normally left for one more look (it may still be growing); a run asking for its files
// right now does not wait three seconds: sizes are taken twice, a moment apart
function SEEN_FAST() { try { for (const n of fs.readdirSync(DL_DIR)) { try { const st = fs.statSync(path.join(DL_DIR, n)); if (st.isFile() && Date.now() - st.mtimeMs > 1500) SEEN[n] = n + '|' + st.size; } catch (e) {} } } catch (e) {} }
function sortDownloads() {
  if (!CFG.sortDownloads) return [];
  const dl = DL_DIR, moved = [];
  let names = []; try { names = fs.readdirSync(dl); } catch (e) { return moved; }
  for (const n of names) {
    if (!/\.(pdf|xlsx|xls|zip|json|csv)$/i.test(n) || /\.crdownload$|\.tmp$|^~\$/i.test(n)) continue;
    const p = portalFile(n), fys = p ? returnYearsOf(p) : []; if (!fys.length) continue;
    const f = path.join(dl, n); let st; try { st = fs.statSync(f); } catch (e) { continue; } if (!st.isFile()) continue;
    // complete only when the size has not changed since the last look
    const key = n + '|' + st.size; if (SEEN[n] !== key) { SEEN[n] = key; continue; }
    try { for (const y of fys.slice(1)) copyInto(f, dirOf(p.g, y)); const to = moveInto(f, dirOf(p.g, fys[0])); delete SEEN[n]; moved.push(to); log('sorted', n, '->', to); } catch (e) { log('could not sort', n, e.message); }
  }
  return moved;
}
/* the helper now lives in %LOCALAPPDATA%\GSTR-9 Desk Auto\app. Copies of its zip and the folders unzipped from them pile up in
   Downloads ("GSTR-9 Desk Auto (4).zip", "GSTR-9 Desk Auto (3)"): they go to the Recycle Bin (recoverable), never deleted outright.
   Only items with exactly that name and, for folders, the helper's own files inside are touched. */
function binOldKits() {
  if (process.platform !== 'win32' || !/\\GSTR-9 Desk Auto\\app$/i.test(HERE)) return;
  let items = []; try { items = fs.readdirSync(DL_DIR); } catch (e) { return; }
  const pick = items.filter(n => { const f = path.join(DL_DIR, n);
    if (/^GSTR-9 Desk Auto ?(\(\d+\))?\.(zip|bat)$/i.test(n)) return true; // the zip, and a .bat saved on its own
    if (/^GSTR-9 Desk Auto ?(\(\d+\))?$/i.test(n)) { try { return fs.statSync(f).isDirectory() && fs.existsSync(path.join(f, 'auto.cjs')) || fs.existsSync(path.join(f, 'GSTR-9 Desk Auto', 'auto.cjs')); } catch (e) { return false; } }
    return false; }).map(n => path.join(DL_DIR, n));
  if (!pick.length) return;
  const ps = 'Add-Type -AssemblyName Microsoft.VisualBasic; ' + pick.map(f => { const q = f.replace(/'/g, "''"); return 'try { ' + (fs.statSync(f).isDirectory() ? "[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory('" + q + "','OnlyErrorDialogs','SendToRecycleBin','DoNothing')" : "[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile('" + q + "','OnlyErrorDialogs','SendToRecycleBin','DoNothing')") + ' } catch {}'; }).join('; ');
  require('child_process').execFile('powershell', ['-NoProfile', '-Command', ps], { windowsHide: true, timeout: 60000 }, e => log(e ? 'old helper copies: ' + e.message : 'old helper copies moved to the Recycle Bin: ' + pick.map(f => path.basename(f)).join(', ')));
}
// a minute after start (the installer window has closed by then), and again every half hour
setTimeout(() => { try { binOldKits(); } catch (e) {} }, 60000).unref();
setInterval(() => { try { binOldKits(); } catch (e) {} }, 30 * 60000).unref();
/* the old year folders in Downloads (FY25-26\GSTR-9\<client>) moved into the main folder, when the person asks for it. What a
   GSTR-9 needs goes to the client's year; what the old sorting had picked up by mistake goes to "Not for GSTR-9". Files are only
   moved: nothing is overwritten or deleted, and only a folder left empty is removed. */
// a folder the page may name: inside the main folder, or an old year folder in Downloads
const ownFolder = d => { const x = path.resolve(d) + path.sep; return x.startsWith(path.resolve(CFG.clientsRoot) + path.sep) || (x.startsWith(path.resolve(DL_DIR) + path.sep) && /^FY\d{2}-\d{2}$/.test(path.relative(path.resolve(DL_DIR), x).split(path.sep)[0])); };
const isDir = d => { try { return fs.statSync(d).isDirectory(); } catch (e) { return false; } };
function oldFolders() { return oldYears().flatMap(y => ['GSTR-9', 'GSTR-9C'].flatMap(k => { const d = path.join(DL_DIR, y, k); return isDir(d) ? fs.readdirSync(d).filter(n => isDir(path.join(d, n))).map(n => ({ y, k, n, d: path.join(d, n) })) : []; })); }
function tidyOld() {
  const out = { moved: 0, other: 0, folders: 0, errors: [] }, walk = d => fs.readdirSync(d).flatMap(n => { const f = path.join(d, n); return isDir(f) ? walk(f) : [f]; });
  const short = fy => fyShort(fy), long = y => '20' + y.slice(2, 4) + '-' + y.slice(5, 7), prev = y => { const a = +y.slice(2, 4) - 1; return 'FY' + String(a).padStart(2, '0') + '-' + String(a + 1).padStart(2, '0'); };
  const L = oldFolders(), years = {}; L.forEach(o => { if (walk(o.d).some(f => { const p = portalFile(path.basename(f)); return /^Tally_AnnualComputation_/i.test(path.basename(f)) || (p && /^9/.test(p.kind)); })) (years[o.n] = years[o.n] || new Set()).add(o.y); });
  for (const o of L) {
    const ys = years[o.n] || new Set();
    for (const f of walk(o.d)) {
      const n = path.basename(f), p = portalFile(n), nxt = p && (p.kind === '3B' || p.kind === '2B') && p.month >= 4 && p.month <= 10 && short(p.fy || long(o.y)) === o.y && ys.has(prev(o.y));
      const y = ys.has(o.y) && !(p && p.kind === '2A') ? o.y : nxt ? prev(o.y) : '';
      try { moveInto(f, y ? path.join(CFG.clientsRoot, o.n, y) : path.join(CFG.clientsRoot, 'Not for GSTR-9', o.n, o.y)); y ? out.moved++ : out.other++; } catch (e) { out.errors.push(n + ': ' + e.message); }
    }
    const rm = d => { try { fs.readdirSync(d).forEach(n => { if (isDir(path.join(d, n))) rm(path.join(d, n)); }); fs.rmdirSync(d); out.folders++; } catch (e) {} };
    rm(o.d); for (const d of [path.join(DL_DIR, o.y, o.k), path.join(DL_DIR, o.y)]) { try { fs.rmdirSync(d); } catch (e) {} }
  }
  log('old year folders moved in', JSON.stringify(out)); return out;
}
function setRoot(dir) {
  dir = String(dir || '').trim(); if (!path.isAbsolute(dir)) throw new Error('Give the full path of the folder, for example D:\\GSTR-9 Desk');
  dir = path.resolve(dir); if (path.dirname(dir) === dir) throw new Error('Choose a folder, not a whole drive');
  if (dir === path.resolve(DL_DIR)) dir = path.join(dir, 'GSTR-9 Desk');
  fs.mkdirSync(dir, { recursive: true }); const t = path.join(dir, '.gstr9desk'); fs.writeFileSync(t, ''); fs.unlinkSync(t); // can it be written to?
  if (/^\\\\/.test(dir)) throw new Error('Choose a folder on this PC (a mapped drive is fine), not a network address');
  saveConfig({ clientsRoot: dir }); CFG.clientsRoot = dir; log('main folder set to', dir); return dir;
}
// the usual Windows box for choosing a folder; '' when it is closed without choosing
function pickRoot() {
  return new Promise((res, rej) => {
    if (process.platform !== 'win32') return rej(new Error('Only on Windows'));
    const ps = "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.Form; $f.TopMost = $true; $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = 'Main folder for GSTR-9 Desk'; $d.SelectedPath = $env:G9_ROOT; if ($d.ShowDialog($f) -eq 'OK') { [Console]::OutputEncoding = [Text.Encoding]::UTF8; Write-Output $d.SelectedPath }";
    require('child_process').execFile('powershell', ['-NoProfile', '-STA', '-Command', ps], { windowsHide: true, timeout: 180000, encoding: 'utf8', env: Object.assign({}, process.env, { G9_ROOT: CFG.clientsRoot }) }, (e, out) => e ? rej(new Error('The folder box did not open')) : res(String(out || '').trim()));
  });
}
setInterval(() => { try { sortDownloads(); } catch (e) {} }, 3000).unref();

/* ======================= TallyPrime (read-only XML over HTTP) ======================= */
/* TallyPrime answers on the same thread that draws its screen, so while it builds an answer its window stops responding.
   Two things keep that short: one request at a time (a queue, even if two pages ask at once), and a pause after each
   answer that grows with how long Tally took, so Tally can catch up on its own screen and keystrokes in between. */
let TALLY_Q = Promise.resolve(), TALLY_LAST = 0;
/* a Tally read runs in the background; the page asks how far it has got (GET /tally/sync) and can stop it between two requests */
const SYNC = { running: false, stage: '', detail: '', step: 0, steps: 0, since: 0, at: 0, result: null, error: '', cancel: false };
const prog = (stage, detail, step, steps) => { Object.assign(SYNC, { stage, detail: detail || '', at: Date.now() }); if (step !== undefined) { SYNC.step = step; SYNC.steps = steps; } };
let TALLY_BUSY = false; // a question was given up although Tally may still be working on it
const isStop = e => /Stopped|you stopped/.test((e && e.message) || ''), isSlow = e => /in time|still busy/.test((e && e.message) || '');
const PROBE = '<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Function</TYPE><ID>$$String</ID></HEADER><BODY><DESC><FUNCPARAMLIST><PARAM>"ok"</PARAM></FUNCPARAMLIST></DESC></BODY></ENVELOPE>';
function tallyPost(xml, timeoutMs) {
  const run = TALLY_Q.then(async () => {
    const stopped = () => { if (SYNC.running && SYNC.cancel) throw new Error('you stopped reading Tally'); };
    stopped();
    // Tally goes on with a question even after the helper has stopped waiting. Before anything new is asked, one tiny question
    // waits its turn, so there is never a pile of work inside Tally
    if (TALLY_BUSY) { try { await tallyPost1(PROBE, CFG.busyMs || 600000); TALLY_BUSY = false; } catch (e) { throw new Error('Tally is still busy with an earlier question. Wait until its window answers again, then try once more.'); } stopped(); }
    const t0 = Date.now();
    try { return await tallyPost1(xml, timeoutMs); }
    catch (e) { if (/in time/.test(e.message)) TALLY_BUSY = true; throw e; }
    finally { TALLY_LAST = Date.now() - t0; const pr = CFG.pauseRatio !== undefined ? +CFG.pauseRatio : 0.3, pc = CFG.pauseMaxMs !== undefined ? +CFG.pauseMaxMs : 2000, lo = process.env.G9_PAUSE !== undefined ? +process.env.G9_PAUSE : 150; await new Promise(r => setTimeout(r, Math.min(pc, Math.max(lo, TALLY_LAST * pr)))); }
  });
  TALLY_Q = run.catch(() => {});
  return run;
}
/* When Desk (Desk.msi) is open on this PC, the question goes through its Tally engine: one question at a time for all desks
   together, and a voucher answer already read is used again only when Desk has proved that no voucher in it was added, altered
   or deleted. Without Desk the helper asks Tally itself, as before. */
let DESK = { at: 0, on: false };
function deskOn() {
  const u = new URL(CFG.tally); if (CFG.useDesk === false || !/^(127\.0\.0\.1|localhost)$/.test(u.hostname) || !/^90\d\d$/.test(u.port || '9000')) return Promise.resolve(false);
  if (Date.now() - DESK.at < 30000) return Promise.resolve(DESK.on);
  return new Promise(res => { const done = on => { DESK = { at: Date.now(), on }; res(on); };
    const q = http.get({ hostname: '127.0.0.1', port: CFG.deskPort || 9190, path: '/api/ping', timeout: 1500 }, r => { let t = ''; r.on('aborted', () => done(false)); r.on('error', () => done(false)); r.on('data', c => t += c); r.on('end', () => { let v = ''; try { v = JSON.parse(t).desk || ''; } catch (e) {} const n = v.split('.').map(Number); done(n[0] > 1 || (n[0] === 1 && n[1] >= 3)); }); });
    q.on('timeout', () => q.destroy()); q.on('error', () => done(false)); });
}
async function tallyPost1(xml, timeoutMs) {
  if (await deskOn()) { try { return await tallyPost2(xml, timeoutMs, true); } catch (e) { if (!e.deskGone) throw e; DESK = { at: Date.now(), on: false }; } }
  return tallyPost2(xml, timeoutMs, false);
}
function tallyPost2(xml, timeoutMs, desk) {
  return new Promise((res, rej) => {
    const u = new URL(CFG.tally);
    const body = Buffer.from(xml, 'utf8'), wait = (timeoutMs || 60000) + (desk ? 60000 : 0);
    const cutOff = () => rej(new Error('Tally closed the connection in the middle of its answer. Is TallyPrime still open?'));
    const all = setTimeout(() => req.destroy(new Error('Tally did not answer in time')), wait * 2); // an answer that only trickles
    const res0 = res, rej0 = rej; res = v => { clearTimeout(all); res0(v); }; rej = e => { clearTimeout(all); rej0(e); };
    const req = http.request({ hostname: desk ? '127.0.0.1' : u.hostname, port: desk ? CFG.deskPort || 9190 : u.port || 9000, method: 'POST', path: desk ? '/api/tally' : '/', headers: Object.assign({ 'Content-Type': 'text/xml;charset=utf-8', 'Content-Length': body.length }, desk ? { 'X-Tally-Port': u.port || '9000' } : {}), timeout: wait }, r => {
      const chunks = []; r.on('aborted', cutOff); r.on('error', cutOff); r.on('close', () => { if (!r.complete) cutOff(); }); r.on('data', c => chunks.push(c)); r.on('end', () => {
        if (!r.complete) return cutOff();
        const b = Buffer.concat(chunks);
        if (desk && r.statusCode !== 200) { let m = ''; try { m = JSON.parse(b.toString('utf8')).error; } catch (e) {} rej(new Error('Tally did not answer through Desk (' + (m || r.statusCode) + ')')); return; }
        // Tally answers in UTF-8, or UTF-16 with a byte-order mark on some setups
        // Tally answers in UTF-8, or in UTF-16 (with or without a byte-order mark) depending on release and settings
        let zeros = 0; for (let i = 1; i < Math.min(b.length, 400); i += 2) if (b[i] === 0) zeros++;
        const t = b[0] === 0xff && b[1] === 0xfe ? b.slice(2).toString('utf16le') : zeros > 50 ? b.toString('utf16le') : b.toString('utf8');
        res(t.replace(/&#4;/g, ''));
      });
    });
    req.on('timeout', () => { req.destroy(new Error('Tally did not answer in time')); });
    req.on('error', e => rej(/in time/.test(e.message) ? e : desk && /ECONNREFUSED|ECONNRESET/.test(e.code || '') ? Object.assign(new Error('Desk was closed'), { deskGone: true }) : new Error('Tally not reachable at ' + CFG.tally + ' (' + e.message + '). In TallyPrime: F1 Help > Settings > Connectivity > Client/Server configuration: TallyPrime acts as Both or Server, port 9000.')));
    req.write(body); req.end();
  });
}
const env = (type, id, statics, tdl) => '<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>' + type + '</TYPE><ID>' + id + '</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>' + (statics || '') + '</STATICVARIABLES>' + (tdl || '') + '</DESC></BODY></ENVELOPE>';
const xesc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const tag = (x, t) => { const m = String(x).match(new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>', 'i')); return m ? m[1].trim() : ''; };
// each entity is turned into its character once ("&amp;lt;" stays "&lt;"); control characters are dropped, letters of any script stay
const unx = s => String(s || '').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, k) => { if (k[0] !== '#') return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[k.toLowerCase()]; const n = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : +k.slice(1); return n < 32 || n > 0x10ffff ? '' : String.fromCodePoint(n); });
/* An amount as Tally writes it, credit plus and debit minus: "1,18,000.00", "-1180", "(-)500.00", "8300.00 Cr",
   "$100.00 @ Rs. 83/$ = Rs. 8300.00" (the rupee figure is after the last "="). Empty is nil; anything that is not one number is an
   error, never quietly nil. */
function amt(v) {
  let t = String(v === undefined || v === null ? '' : v).trim(); if (!t) return 0;
  if (t.includes('=')) t = t.slice(t.lastIndexOf('=') + 1).trim();
  const dr = /\bDr\.?$/i.test(t), cr = /\bCr\.?$/i.test(t);
  t = t.replace(/\b[DC]r\.?$/i, '').replace(/\b(?:Rs|INR)\b\.?|[₹$€£¥]/gi, '').replace(/[,\s]/g, '');
  const neg = /^(\(-\)|-)/.test(t) || /^\(.*\)$/.test(t); t = t.replace(/^(\(-\)|-)/, '').replace(/^\((.*)\)$/, '$1');
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(t)) throw new Error('Tally gave an amount that is not a number: "' + String(v).slice(0, 60) + '"');
  const n = parseFloat(t); return dr ? -n : cr ? n : neg ? -n : n;
}
const qty = v => { const m = String(v || '').replace(/,/g, '').match(/-?\d+(\.\d+)?|-?\.\d+/); return m ? +m[0] : 0; };
// every master of one kind in an answer: its name (never the empty RESERVEDNAME beside it) and what is inside
function masters(x, kind) {
  const out = [], re = new RegExp('<' + kind + '(\\s[^>]*)?>([\\s\\S]*?)</' + kind + '>', 'gi'); let m, n = 0;
  while ((m = re.exec(x))) { n++; const name = clean((String(m[1] || '').match(/(?:^|\s)NAME="([^"]*)"/i) || [])[1]) || clean(tag(m[2], 'NAME')); if (name) out.push({ name, body: m[2] }); }
  if (n && !out.length) throw new Error('Tally gave ' + n + ' ' + kind.toLowerCase() + ' records without a name');
  return out;
}

const CURRENT = '__current__';
// the exact name of the company open in Tally now ('' when this Tally does not say)
async function currentCompany() {
  const f = await tallyPost('<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Function</TYPE><ID>$$String</ID></HEADER><BODY><DESC><FUNCPARAMLIST><PARAM>@@G9DeskCur</PARAM></FUNCPARAMLIST><TDL><TDLMESSAGE><SYSTEM TYPE="Formulae" NAME="G9DeskCur">##SVCurrentCompany</SYSTEM></TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>', 15000);
  return clean(tag(f, 'RESULT'));
}
let CO_RUN = null; // two askers share one reading of the company list
function tallyCompanies() { return CO_RUN || (CO_RUN = tallyCompanies1().finally(() => { CO_RUN = null; })); }
async function tallyCompanies1() {
  // two ways of asking, because releases answer differently; both answers are kept in auto\logs for checking
  const a = await tallyPost(env('Collection', 'List of Companies', ''), 20000).catch(e => { throw e; });
  const tdl = '<TDL><TDLMESSAGE><COLLECTION NAME="G9DeskCompanies" ISINITIALIZE="Yes"><TYPE>Company</TYPE><NATIVEMETHOD>Name</NATIVEMETHOD><NATIVEMETHOD>StartingFrom</NATIVEMETHOD><NATIVEMETHOD>BooksFrom</NATIVEMETHOD></COLLECTION></TDLMESSAGE></TDL>';
  const b = await tallyPost(env('Collection', 'G9DeskCompanies', '', tdl), 20000).catch(e => { if (isSlow(e) || isStop(e)) throw e; return ''; });
  try { fs.writeFileSync(path.join(LOGDIR, 'tally_companies_raw.xml'), '<!-- List of Companies -->\n' + a + '\n<!-- TDL collection -->\n' + b); } catch (e) {}
  const names = new Map();
  const grab = x => {
    let m; const r1 = /<COMPANY\b[^>]*?\bNAME="([^"]+)"[^>]*>([\s\S]*?)<\/COMPANY>/gi;
    while ((m = r1.exec(x))) names.set(unx(m[1]).trim(), { from: tag(m[2], 'STARTINGFROM') || tag(m[2], 'BOOKSFROM'), to: tag(m[2], 'ENDINGAT') });
    const r2 = /<COMPANY\b[^>]*>([\s\S]*?)<\/COMPANY>/gi;
    while ((m = r2.exec(x))) { const n = unx(tag(m[1], 'NAME')).trim(); if (n && !names.has(n)) names.set(n, { from: tag(m[1], 'STARTINGFROM'), to: tag(m[1], 'ENDINGAT') }); }
    const r3 = /<(?:COMPANYNAME|SVCURRENTCOMPANY)[^>]*>([^<]+)</gi;
    while ((m = r3.exec(x))) { const n = unx(m[1]).trim(); if (n && !names.has(n)) names.set(n, {}); }
  };
  grab(a); grab(b);
  let cur = '';
  try { cur = await currentCompany(); if (cur && !names.has(cur)) names.set(cur, {}); } catch (e) { if (isSlow(e) || isStop(e)) throw e; }
  const out = [{ name: CURRENT, label: 'The company open in Tally now' + (cur ? ' (' + cur + ')' : '') }].concat([...names].map(([name, v]) => Object.assign({ name, label: name }, v)));
  for (const c of out) { try { c.gstins = await tallyGstins(c.name === CURRENT ? '' : c.name); } catch (e) { if (isSlow(e) || isStop(e)) throw e; c.gstins = []; c.err = e.message; } }
  log('tally companies', out.map(c => c.label + ' ' + (c.gstins || []).join('/')).join('; '));
  return out;
}
// GST registrations of a company: TallyPrime 3+ keeps them as Tax Units; older releases on the company itself.
// Field names differ by release, so the answer is searched for the GSTIN pattern instead of trusting one field.
async function tallyGstins(company) {
  let bad = null; const soft = e => { if (isSlow(e) || isStop(e)) throw e; if (bad) throw e; bad = e; return ''; };
  const sv = company ? '<SVCURRENTCOMPANY>' + xesc(company) + '</SVCURRENTCOMPANY>' : '';
  const a = await tallyPost(env('Collection', 'G9DeskTaxUnits', sv, '<TDL><TDLMESSAGE><COLLECTION NAME="G9DeskTaxUnits" ISINITIALIZE="Yes"><TYPE>TaxUnit</TYPE><NATIVEMETHOD>Name</NATIVEMETHOD><NATIVEMETHOD>GSTRegNumber</NATIVEMETHOD><NATIVEMETHOD>GSTRegistrationNumber</NATIVEMETHOD><NATIVEMETHOD>*</NATIVEMETHOD></COLLECTION></TDLMESSAGE></TDL>'), 20000).catch(soft);
  const b = await tallyPost(env('Collection', 'G9DeskCo', sv, '<TDL><TDLMESSAGE><COLLECTION NAME="G9DeskCo" ISINITIALIZE="Yes"><TYPE>Company</TYPE><FILTERS>G9Me</FILTERS><NATIVEMETHOD>Name</NATIVEMETHOD><NATIVEMETHOD>GSTRegistrationNumber</NATIVEMETHOD><NATIVEMETHOD>GSTIN</NATIVEMETHOD><NATIVEMETHOD>*</NATIVEMETHOD></COLLECTION><SYSTEM TYPE="Formulae" NAME="G9Me">$Name = ##SVCurrentCompany</SYSTEM></TDLMESSAGE></TDL>'), 20000).catch(soft);
  try { fs.writeFileSync(path.join(LOGDIR, 'tally_gstin_raw_' + safeName(company || 'current') + '.xml'), '<!-- TaxUnit -->\n' + a + '\n<!-- Company -->\n' + b); } catch (e) {}
  return [...new Set(((a + b).toUpperCase().match(GSTIN_RE) || []))];
}
// The Annual Computation report, the same one as Display More Reports > GST Reports > Annual Computation.
// Its internal name differs between releases: try the known ones and keep the answer that has the report rows.
// 'GSTR9 Returns' is the name TallyPrime 6.2 shows in Developer mode for Display More Reports > GST Reports > Annual Computation
const ANNUAL_BASE = (['GSTR9 Returns', 'GSTR9 Return', 'GST Annual Computation', 'Annual Computation', 'GSTR Annual Computation', 'GST Annual Computation Report', 'Annual Computation Report', 'GSTR9 Annual Computation', 'GSTR-9 Annual Computation', 'GST Annual Return Computation', 'GSTR9 Computation', 'GSTR9', 'GSTR-9', 'GST Annual Return', 'GST Annual Comp', 'GSTAnnualComputation']);
const annualIds = () => (CFG.annualReportId ? [CFG.annualReportId] : []).concat(ANNUAL_BASE.filter(x => x !== CFG.annualReportId));
async function tallyAnnual(company, fy, gstin, gstins) {
  const r = fyRange(fy), others = (gstins || []).filter(g => g !== gstin);
  const base = (company ? '<SVCURRENTCOMPANY>' + xesc(company) + '</SVCURRENTCOMPANY>' : '') + tPeriod(r.from, r.to) + '<EXPLODEFLAG>Yes</EXPLODEFLAG>';
  const of = g => base + (g ? '<SVGSTREGISTRATION>' + xesc(g) + '</SVGSTREGISTRATION>' : ''), has = x => /GSTRRETVIEWPARTICULARS/i.test(x) && /Input Tax Credit/i.test(x);
  const tried = [];
  for (const id of annualIds()) {
    let x = '';
    // one registration: as the report opens, then naming it. More than one: always naming it first
    for (const sv of others.length ? [of(gstin), base] : [base].concat(gstin ? [of(gstin)] : [])) {
      prog('annual', 'Annual Computation: Tally works out the whole year first');
      try { x = await tallyPost(env('Data', id, sv), 600000); }
      catch (e) {
        // still working after 10 minutes, or stopped: asking for another report now would only keep Tally frozen longer
        if (isStop(e) || isSlow(e)) throw new Error(isStop(e) ? e.message : 'Tally was still working out the Annual Computation after 10 minutes. Export it once by hand (Alt+E > Excel) instead.');
        x = ''; tried.push(id + ': ' + e.message); break;
      }
      if (!has(x)) continue;
      try { fs.writeFileSync(path.join(LOGDIR, 'tally_annual_raw.xml'), x); } catch (e) {}
      // remembered, so the next read asks for this report straight away (no trial of other names)
      if (CFG.annualReportId !== id) { try { CFG.annualReportId = id; saveConfig({ annualReportId: id }); } catch (e) {} }
      if (!others.length) return { id, xml: x };
      // the answer does not say whose it is. If naming another registration gives another answer, Tally follows the name; if both
      // are the same, or the name was not accepted, whose figures these are is not known
      let y = ''; if (sv !== base) { prog('annual', 'Annual Computation: checking that it is of ' + gstin); y = await tallyPost(env('Data', id, of(others[0])), 600000).catch(e => { if (isStop(e) || isSlow(e)) throw e; return ''; }); }
      const ok = has(y) && y.replace(/\s+/g, '') !== x.replace(/\s+/g, ''); log('annual: registration', gstin, ok ? 'followed by Tally' : 'not proved');
      return { id, xml: x, unverified: !ok };
    }
    if (!x) continue;
    tried.push(id + ': ' + (/LINEERROR|Could not find/i.test(x) ? tag(x, 'LINEERROR') || 'report not found' : 'no report rows'));
  }
  throw new Error('Annual Computation could not be read from Tally (' + tried.join('; ') + '). Export it by hand: Annual Computation > Alt+E > Excel, and drop the file in GSTR-9 Desk.');
}
// Sales and purchases in the books (unaudited), a fallback for GSTR-9C 5A and Table 14
async function tallyBooks(company, fy) {
  const r = fyRange(fy);
  const sv = (company ? '<SVCURRENTCOMPANY>' + xesc(company) + '</SVCURRENTCOMPANY>' : '') + tPeriod(r.from, r.to);
  const tdl = '<TDL><TDLMESSAGE><COLLECTION NAME="G9DeskGroups" ISINITIALIZE="Yes"><TYPE>Group</TYPE><NATIVEMETHOD>Name</NATIVEMETHOD><NATIVEMETHOD>Parent</NATIVEMETHOD><NATIVEMETHOD>ClosingBalance</NATIVEMETHOD></COLLECTION></TDLMESSAGE></TDL>';
  const x = await tallyPost(env('Collection', 'G9DeskGroups', sv, tdl), 60000), G = masters(x, 'GROUP');
  const grp = (n, sg) => { const g = G.find(z => sameName(z.name, n)); return g && tag(g.body, 'CLOSINGBALANCE') ? r2(sg * amt(tag(g.body, 'CLOSINGBALANCE'))) : null; };
  return { sales: grp('Sales Accounts', 1), purchases: grp('Purchase Accounts', -1) };
}
// Sales ledgers with their year's amount, for an HSN summary when the books are kept without stock items
// (accounting-only invoices). The rate is read from the ledger's own GST details when Tally gives them,
// else from its name ("Sales @ 18%"). HSN set on the ledger is kept too.
async function tallySalesLedgers(company, fy) {
  const r = fyRange(fy);
  const sv = (company ? '<SVCURRENTCOMPANY>' + xesc(company) + '</SVCURRENTCOMPANY>' : '') + tPeriod(r.from, r.to);
  const tdl = '<TDL><TDLMESSAGE><COLLECTION NAME="G9DeskSalesLedgers" ISINITIALIZE="Yes"><TYPE>Ledger</TYPE><CHILDOF>$$GroupSales</CHILDOF><BELONGSTO>Yes</BELONGSTO><NATIVEMETHOD>Name</NATIVEMETHOD><NATIVEMETHOD>Parent</NATIVEMETHOD><NATIVEMETHOD>ClosingBalance</NATIVEMETHOD><NATIVEMETHOD>GSTDetails</NATIVEMETHOD><NATIVEMETHOD>HSNDetails</NATIVEMETHOD><NATIVEMETHOD>GSTApplicable</NATIVEMETHOD></COLLECTION></TDLMESSAGE></TDL>';
  const x = await tallyPost(env('Collection', 'G9DeskSalesLedgers', sv, tdl), 60000);
  try { fs.writeFileSync(path.join(LOGDIR, 'tally_sales_ledgers_raw.xml'), x); } catch (e) {}
  const out = [];
  for (const { name, body: b } of masters(x, 'LEDGER')) {
    const amount = r2(amt(tag(b, 'CLOSINGBALANCE'))); if (!amount) continue; // credit plus: a sales return ledger is minus
    const g = gstOf(b, r.from, r.to), nm = name.match(/(\d{1,2}(?:\.\d{1,2})?)\s*%/);
    // two rates in the year (22 September 2025, for one): the year's balance has no single rate, so none is given
    const rate = g.rates.length > 1 ? null : g.rates.length ? g.rates[0].rate : nm ? +nm[1] : null;
    const hsn = (b.match(/<(?:HSNCODE|HSN)>\s*(\d{4,8})\s*</i) || [])[1] || '';
    out.push(Object.assign({ name, amount, rate, hsn, rateFrom: g.rates.length ? 'ledger' : nm ? 'name' : '' }, g.rates.length > 1 ? { rates: g.rates } : {}));
  }
  return out;
}
// The year's amount of every purchase and expense ledger, whatever voucher it was entered by (payment, journal, purchase): rent under
// reverse charge is usually a payment. Three small requests of closing balances only; expense plus.
async function tallyExpenseLedgers(company, fy) {
  const r = fyRange(fy), sv = (company ? '<SVCURRENTCOMPANY>' + xesc(company) + '</SVCURRENTCOMPANY>' : '') + tPeriod(r.from, r.to), out = {};
  for (const [id, g] of [['G9DeskExpP', '$$GroupPurchase'], ['G9DeskExpD', '$$GroupDirectExpenses'], ['G9DeskExpI', '$$GroupIndirectExpenses']]) {
    const x = await tallyPost(env('Collection', id, sv, '<TDL><TDLMESSAGE><COLLECTION NAME="' + id + '" ISINITIALIZE="Yes"><TYPE>Ledger</TYPE><CHILDOF>' + g + '</CHILDOF><BELONGSTO>Yes</BELONGSTO><NATIVEMETHOD>Name</NATIVEMETHOD><NATIVEMETHOD>ClosingBalance</NATIVEMETHOD></COLLECTION></TDLMESSAGE></TDL>'), 60000);
    if (/<LINEERROR>/i.test(x)) throw new Error('Tally did not give the expense ledgers (' + tag(x, 'LINEERROR') + ')');
    for (const { name, body } of masters(x, 'LEDGER')) { const a = r2(-amt(tag(body, 'CLOSINGBALANCE'))); if (a) out[name] = { name, amount: a }; }
  }
  return Object.values(out);
}
/* The GST details of a ledger are dated: each block holds from its "applicable from" date until the next. Of the blocks, the ones in
   force during the year count, and of a block only the IGST rate (or CGST and SGST together), never the cess. */
function gstOf(b, from, to) {
  const L = [...String(b).matchAll(/<GSTDETAILS\.LIST[^>]*>([\s\S]*?)<\/GSTDETAILS\.LIST>/gi)].map(m => ({ t: m[1], from: (d8(tag(m[1], 'APPLICABLEFROM')).match(/^\d{8}$/) || ['00000000'])[0] })).filter(o => o.t.trim()).sort((p, q) => p.from < q.from ? -1 : 1);
  const upto = L.filter(o => o.from <= to), first = upto.filter(o => o.from <= from).pop(), use = (first ? [first] : []).concat(upto.filter(o => o.from > from));
  const num = v => { const m = String(v || '').match(/\d+(\.\d+)?/); return m ? +m[0] : null; };
  const rateIn = t => {
    const H = {}; for (const m of t.matchAll(/<RATEDETAILS\.LIST[^>]*>([\s\S]*?)<\/RATEDETAILS\.LIST>/gi)) { const h = tag(m[1], 'GSTRATEDUTYHEAD').toUpperCase(), v = num(tag(m[1], 'GSTRATE')); if (h && v !== null && !/CESS/.test(h)) H[/INTEGRATED|IGST/.test(h) ? 'i' : /CENTRAL|CGST/.test(h) ? 'c' : 's'] = v; }
    if (H.i !== undefined && (H.i || H.c === undefined)) return H.i; if (H.c !== undefined || H.s !== undefined) return r2((H.c || 0) + (H.s || 0));
    const z = num(tag(t, 'IGSTRATE')); if (z !== null) return z;
    const f = t.replace(/<RATEDETAILS\.LIST[\s\S]*?<\/RATEDETAILS\.LIST>/gi, ''), g = [...f.matchAll(/<(?:GSTRATE|RATEOFTAX)>\s*([\d.]+)\s*</gi)].map(m => +m[1]); return g.length === 1 ? g[0] : null;
  };
  let rates = use.map(o => ({ from: o.from < from ? from : o.from, rate: rateIn(o.t) })).filter(o => o.rate !== null && o.rate <= 40);
  if (!L.length) { const v = rateIn(b); if (v !== null && v <= 40) rates = [{ from, rate: v }]; }
  return { rates: rates.filter((o, i) => !i || o.rate !== rates[i - 1].rate), block: use.length ? use[use.length - 1].t : L.length ? L[0].t : b };
}
/* ---- Voucher registers (sales, purchases, credit and debit notes), read-only ----
   Method adapted from tally-database-loader by Dhananjay Gokhale (MIT, github.com/dhananjay1405/tally-database-loader):
   each request carries its own TDL report (nothing is installed in Tally); every row comes back as <F01>..<Fnn>
   and is turned into plain values here. Fields marked opt differ between releases: if Tally rejects them,
   the request is sent again without them and the gap is reported. Fetched month by month to keep Tally light. */
const VCH_FILTERS = ['NOT $IsCancelled', 'NOT $IsOptional', '($$IsSales:$VoucherTypeName OR $$IsPurchase:$VoucherTypeName OR $$IsCreditNote:$VoucherTypeName OR $$IsDebitNote:$VoucherTypeName)'];
const VCH_TABLES = {
  vch: { route: 'Voucher', fetch: 'Reference,ReferenceDate,PartyLedgerName,PlaceOfSupply,PartyGSTIN,Narration', fields: [
    ['Guid', 'text'], ['Date', 'date'], ['VoucherTypeName', 'text'], ['VoucherNumber', 'text'], ['Reference', 'text'], ['ReferenceDate', 'date'], ['PartyLedgerName', 'text'],
    ['if $$IsSales:$VoucherTypeName then "S" else if $$IsPurchase:$VoucherTypeName then "P" else if $$IsCreditNote:$VoucherTypeName then "C" else "D"', 'expr'],
    ['PartyGSTIN', 'text', 1], ['PlaceOfSupply', 'text', 1], ['$CmpGSTIN', 'expr', 2], ['$GSTRegistration', 'expr', 2], ['Narration', 'text', 1]] },
  led: { route: 'Voucher.AllLedgerEntries', fetch: 'AllLedgerEntries', fields: [
    ['Guid', 'text'], ['LedgerName', 'text'], ['Amount', 'amount'],
    ['$GSTDutyHead:Ledger:$LedgerName', 'expr', 3], ['$Parent:Ledger:$LedgerName', 'expr', 3], ['$GSTHSNName', 'expr', 2], ['Date', 'date']] },
  inv: { route: 'Voucher.AllInventoryEntries', fetch: 'AllInventoryEntries', fields: [
    ['Guid', 'text'], ['StockItemName', 'text'], ['Amount', 'amount'], ['ActualQty', 'qty'],
    ['$BaseUnits:StockItem:$StockItemName', 'expr', 3], ['$GSTHSNName', 'expr', 2], ['Date', 'date']] },
  // bill-wise details (as tally-database-loader reads them): purchase bills and the payments set against them, for
  // the 180-day rule (Rule 37). All voucher types, since payments and journals settle bills. Optional: a Tally
  // without bill-wise details, or one that refuses this report, simply gives none.
  bill: { route: 'Voucher.AllLedgerEntries.BillAllocations', fetch: 'AllLedgerEntries.BillAllocations', optional: true, filters: ['NOT $IsCancelled', 'NOT $IsOptional'], fields: [
    ['Guid', 'text'], ['Date', 'date'], ['LedgerName', 'text'], ['Name', 'text'], ['BillType', 'text'], ['Amount', 'amount'],
    ['if $$IsPurchase:$VoucherTypeName then "P" else if $$IsDebitNote:$VoucherTypeName then "D" else if $$IsSales:$VoucherTypeName then "S" else if $$IsCreditNote:$VoucherTypeName then "C" else "O"', 'expr', 1]] }
};
function tdlSet(f, type, drop) {
  if (drop) return '""';
  if (type === 'expr') return f;
  if (type === 'date') return 'if $$IsEmpty:$' + f + ' then "" else $$PyrlYYYYMMDDFormat:$' + f + ':"-"';
  if (type === 'amount') return '$$StringFindAndReplace:(if $$IsDebit:$' + f + ' then -$$NumValue:$' + f + ' else $$NumValue:$' + f + '):"(-)":"-"';
  if (type === 'qty') return 'if $$IsEmpty:$' + f + ' then 0 else $$Number:$$String:$' + f + ':"TailUnits"';
  return '$' + f;
}
function tdlReport(t, from, to, company, dropOpt) {
  const routes = t.route.split('.'), coll = routes.shift(); routes.unshift('G9Coll');
  let x = '<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Data</TYPE><ID>G9DeskReport</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>XML (Data Interchange)</SVEXPORTFORMAT>' + tPeriod(from, to) + (company ? '<SVCURRENTCOMPANY>' + xesc(company) + '</SVCURRENTCOMPANY>' : '') + '</STATICVARIABLES><TDL><TDLMESSAGE><REPORT NAME="G9DeskReport"><FORMS>G9Form</FORMS></REPORT><FORM NAME="G9Form"><PARTS>G9Part01</PARTS></FORM>';
  const nn = i => String(i).padStart(2, '0');
  routes.forEach((r, i) => { x += '<PART NAME="G9Part' + nn(i + 1) + '"><LINES>G9Line' + nn(i + 1) + '</LINES><REPEAT>G9Line' + nn(i + 1) + ' : ' + r + '</REPEAT><SCROLLED>Vertical</SCROLLED></PART>'; });
  for (let i = 0; i < routes.length - 1; i++) x += '<LINE NAME="G9Line' + nn(i + 1) + '"><FIELDS>G9Blank</FIELDS><EXPLODE>G9Part' + nn(i + 2) + '</EXPLODE></LINE>';
  x += '<LINE NAME="G9Line' + nn(routes.length) + '"><FIELDS>' + t.fields.map((f, i) => 'G9F' + nn(i + 1)).join(',') + '</FIELDS></LINE>';
  // dropOpt: 0 keep all; 2 drop the fields that differ most between releases; 1 drop every optional field
  t.fields.forEach(([f, type, opt], i) => { x += '<FIELD NAME="G9F' + nn(i + 1) + '"><SET>' + xesc(tdlSet(f, type, !!dropOpt && !!opt && opt >= dropOpt)) + '</SET><XMLTAG>F' + nn(i + 1) + '</XMLTAG></FIELD>'; });
  const FL = t.filters || VCH_FILTERS;
  x += '<FIELD NAME="G9Blank"><SET>""</SET></FIELD><COLLECTION NAME="G9Coll"><TYPE>' + coll + '</TYPE>' + (t.fetch ? '<FETCH>' + t.fetch + '</FETCH>' : '') + (FL.length ? '<FILTER>' + FL.map((f, i) => 'G9Flt' + nn(i + 1)).join(',') + '</FILTER>' : '') + '</COLLECTION>';
  FL.forEach((f, i) => { x += '<SYSTEM TYPE="Formulae" NAME="G9Flt' + nn(i + 1) + '">' + xesc(f) + '</SYSTEM>'; });
  return x + '</TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>';
}
function tdlRows(xml, n) {
  const un = v => unx(v).trim();
  const out = []; const re = /<F01>([\s\S]*?)<\/F01>([\s\S]*?)(?=<F01>|<\/ENVELOPE>|$)/g; let m;
  while ((m = re.exec(xml))) { const row = [un(m[1])]; for (let i = 2; i <= n; i++) { const k = String(i).padStart(2, '0'); const v = m[2].match(new RegExp('<F' + k + '>([\\s\\S]*?)</F' + k + '>')); row.push(v ? un(v[1]) : ''); } out.push(row); }
  return out;
}
// a report's answer counts only when it is whole. Asked once more if it was cut; then it is an error, never "no vouchers"
const whole = x => /<ENVELOPE\s*\/>\s*$/i.test(x) || (/<ENVELOPE[\s>]/i.test(x) && /<\/ENVELOPE>\s*$/i.test(x));
async function tallyRep(xml, ms) {
  for (let k = 0; k < 2; k++) { const x = await tallyPost(xml, ms); if (whole(x) || tdlError(x)) return x; log('report answer not complete', x.length + ' bytes', x.slice(0, 120)); }
  throw new Error('Tally\'s answer was not complete, twice. Keep TallyPrime open with the company loaded and read again.');
}
const tdlError = x => /<LINEERROR>|Could not|Unknown|not found/i.test(x) && !/<F01>/.test(x);
/* Ledger masters: the GST set-up of every ledger the vouchers use (taxability, ineligible credit, reverse charge,
   goods or services, primary group). Read two ways because the field names differ between releases:
   a report for the simple fields, and the raw GST details, which are searched for the known tags. */
async function tallyLedgerSetup(company, fy) {
  const t = { route: 'Ledger', fetch: '', filters: [], fields: [['Name', 'text'], ['Parent', 'text'], ['$_PrimaryGroup', 'expr', 1], ['$GSTTypeOfSupply', 'expr', 1]] };
  const y = new Date().getFullYear();
  let x = await tallyRep(tdlReport(t, y + '0401', y + '0401', company, 0), 120000);
  let partial = false;
  if (tdlError(x)) { partial = true; x = await tallyRep(tdlReport(t, y + '0401', y + '0401', company, 1), 120000); }
  const rows = tdlRows(x, t.fields.length), out = {};
  rows.forEach(r => { out[r[0]] = { name: r[0], parent: r[1], primary: r[2] || '', supply: r[3] || '' }; });
  const sv = company ? '<SVCURRENTCOMPANY>' + xesc(company) + '</SVCURRENTCOMPANY>' : '';
  const raw = await tallyPost(env('Collection', 'G9DeskLedGST', sv, '<TDL><TDLMESSAGE><COLLECTION NAME="G9DeskLedGST" ISINITIALIZE="Yes"><TYPE>Ledger</TYPE><NATIVEMETHOD>Name</NATIVEMETHOD><NATIVEMETHOD>GSTDetails</NATIVEMETHOD><NATIVEMETHOD>GSTTypeOfSupply</NATIVEMETHOD><NATIVEMETHOD>TaxType</NATIVEMETHOD><NATIVEMETHOD>GSTDutyHead</NATIVEMETHOD></COLLECTION></TDLMESSAGE></TDL>'), 120000);
  try { fs.writeFileSync(path.join(LOGDIR, 'tally_ledger_gst_raw.xml'), raw); } catch (e) {}
  const yr = fyRange(fy || (y - 1) + '-' + String(y).slice(2));
  const yes = (b, rx) => new RegExp('<[A-Z.]*' + rx + '[A-Z.]*>\\s*Yes\\s*<', 'i').test(b);
  for (const { name, body: all } of masters(raw, 'LEDGER')) {
    const b = gstOf(all, yr.from, yr.to).block; // what held at the year's end, not an older entry
    const o = out[name] = out[name] || { name, parent: '', primary: '', supply: '' };
    const tx = (b.match(/<TAXABILITY>\s*([^<]+?)\s*</i) || [])[1] || '';
    o.taxability = tx; o.ineligible = yes(b, 'INELIGIBLE'); o.rcm = yes(b, 'REVERSECHARGE'); o.nongst = yes(b, 'NONGST') || /non.?gst/i.test(tx);
    if (!o.supply) o.supply = (all.match(/<GSTTYPEOFSUPPLY>\s*([^<]+?)\s*</i) || [])[1] || '';
    o.duty = (all.match(/<GSTDUTYHEAD>\s*([^<]+?)\s*</i) || [])[1] || '';
  }
  const G = await tallyGroups(company).catch(e => { if (isStop(e) || isSlow(e)) throw e; log('groups not read', e.message); return {}; });
  Object.values(out).forEach(o => { o.parent = clean(o.parent); const t = topGroup(G, o.parent); o.primary = t || (isTop(clean(o.primary)) ? '' : clean(o.primary)); });
  log('ledger GST set-up read for', Object.keys(out).length, 'ledgers', partial ? '(primary group / type of supply not given by this release)' : '');
  return { partial, list: Object.values(out) };
}
/* The group tree. Tally writes "Primary" (with a control character before it) as the parent of every top group, so it says
   nothing about a ledger. The group that counts is found by walking up; a renamed Tally group is known by its reserved name. */
async function tallyGroups(company, to) {
  const y = to ? null : String(new Date().getFullYear()), sv = (company ? '<SVCURRENTCOMPANY>' + xesc(company) + '</SVCURRENTCOMPANY>' : '') + (to ? tPeriod(to.from, to.to) : tPeriod(y + '0401', y + '0401'));
  const x = await tallyPost(env('Collection', 'G9DeskGroupTree', sv, '<TDL><TDLMESSAGE><COLLECTION NAME="G9DeskGroupTree" ISINITIALIZE="Yes"><TYPE>Group</TYPE><NATIVEMETHOD>Name</NATIVEMETHOD><NATIVEMETHOD>Parent</NATIVEMETHOD><NATIVEMETHOD>ReservedName</NATIVEMETHOD>' + (to ? '<NATIVEMETHOD>ClosingBalance</NATIVEMETHOD>' : '') + '</COLLECTION></TDLMESSAGE></TDL>'), 120000);
  const out = {}, re = /<GROUP\b([^>]*)>([\s\S]*?)<\/GROUP>/gi; let m;
  while ((m = re.exec(x))) {
    const at = k => clean((m[1].match(new RegExp('(?:^|\\s)' + k + '="([^"]*)"', 'i')) || [])[1]);
    const name = at('NAME') || clean(tag(m[2], 'NAME')), bal = tag(m[2], 'CLOSINGBALANCE');
    if (name) out[name] = { name, parent: clean(tag(m[2], 'PARENT')), res: at('RESERVEDNAME') || clean(tag(m[2], 'RESERVEDNAME')), bal: amt(bal) };
  }
  return out;
}
const clean = v => unx(v).replace(/[\x00-\x1f]/g, '').trim();
const isTop = p => !p || /^primary$/i.test(p);
function topGroup(G, name) {
  let g = G[clean(name)], n = 0; if (!g) return '';
  while (!g.res && !isTop(g.parent) && G[g.parent] && n++ < 30) g = G[g.parent]; // the nearest of Tally's own groups (Duties & Taxes, not Current Liabilities above it)
  return g.res || g.name;
}
async function tallyStockUnits(company) {
  const sv = company ? '<SVCURRENTCOMPANY>' + xesc(company) + '</SVCURRENTCOMPANY>' : '';
  const x = await tallyPost(env('Collection', 'G9DeskStock', sv, '<TDL><TDLMESSAGE><COLLECTION NAME="G9DeskStock" ISINITIALIZE="Yes"><TYPE>StockItem</TYPE><NATIVEMETHOD>Name</NATIVEMETHOD><NATIVEMETHOD>BaseUnits</NATIVEMETHOD></COLLECTION></TDLMESSAGE></TDL>'), 120000);
  const out = {}; for (const o of masters(x, 'STOCKITEM')) out[o.name] = clean(tag(o.body, 'BASEUNITS'));
  return out;
}
// what this read was asked to bring besides the year itself (ticked in GSTR-9 Desk, or switched on in config.json)
let ASK = {};
const billsOff = () => ASK.bills !== undefined ? !ASK.bills : CFG.skipBills !== false, othersOff = () => ASK.others !== undefined ? !ASK.others : CFG.skipOtherYears !== false;
async function tallyVouchers(company, fy, nMonths, start) {
  const y = +String(fy).slice(0, 4), months = [];
  for (let k = start || 0; k < (start || 0) + (nMonths || 12); k++) { const d = new Date(y, 3 + k, 1), e = new Date(y, 4 + k, 0); const f = z => z.getFullYear() + String(z.getMonth() + 1).padStart(2, '0') + String(z.getDate()).padStart(2, '0'); months.push([f(d), f(e)]); }
  const res = { vch: [], led: [], inv: [], bill: [] }, dropped = {}, seen = {}, NAMES = ['vch', 'led', 'inv', 'bill'];
  for (const name of NAMES) {
    const t = VCH_TABLES[name], di = t.fields.findIndex(z => z[0] === 'Date'); seen[name] = { kept: 0, dropped: 0 };
    if (name === 'bill' && billsOff()) { log('vouchers: bill-wise details not asked for'); continue; }
    try {
    // each month is read in pieces sized to how fast this Tally answers: it starts with weeks, goes to halves or whole months
    // when the answers come back quickly, and down to two days when they are slow. A piece that gets no answer in ten
    // minutes is read again in smaller pieces, after Tally has finished with it. Each answer is short, so Tally's window stops
    // responding for seconds at a time, not minutes.
    let parts = 4; const lean = CFG.fastRead === false ? 0 : 3; // lean: no per-line master lookups (the slowest part for Tally)
    const f8 = z => z.getFullYear() + String(z.getMonth() + 1).padStart(2, '0') + String(z.getDate()).padStart(2, '0');
    const cut = (mf, mt, n) => { const y0 = +mf.slice(0, 4), m0 = +mf.slice(4, 6) - 1, days = +mt.slice(6, 8), out = []; for (let k = 0; k < n; k++) { const a = Math.floor(k * days / n) + 1, b = Math.floor((k + 1) * days / n); if (b >= a) out.push([f8(new Date(y0, m0, a)), f8(new Date(y0, m0, b))]); } return out; };
    const label = { vch: 'Vouchers', led: 'Ledger lines', inv: 'Stock lines', bill: 'Bill-wise details' }[name], ti = NAMES.indexOf(name);
    const mname = mf => new Date(+mf.slice(0, 4), +mf.slice(4, 6) - 1, 1).toLocaleString('en-IN', { month: 'short', year: 'numeric' });
    let mi = 0;
    for (const [mf, mt] of months) {
      mi++;
      const queue = cut(mf, mt, parts); let done = 0;
      while (queue.length) {
        const [from, to] = queue.shift(), total = done + queue.length + 1;
        prog('vouchers', label + ', ' + mname(mf) + ' · ' + (+from.slice(6)) + '–' + (+to.slice(6)) + (total > 1 ? ' (piece ' + (done + 1) + ' of ' + total + ')' : ''), ti * months.length + (mi - 1) + done / total, NAMES.length * months.length);
        let x;
        try { x = await tallyRep(tdlReport(t, from, to, company, dropped[name] || lean), CFG.pieceMs || 600000); }
        catch (e) {
          if (!/in time/.test(e.message) || from === to) throw e;
          // no answer in ten minutes: the next question waits until Tally is free again. Ask for this stretch again in two smaller pieces.
          const days = Math.round((new Date(+to.slice(0, 4), +to.slice(4, 6) - 1, +to.slice(6)) - new Date(+from.slice(0, 4), +from.slice(4, 6) - 1, +from.slice(6))) / 864e5) + 1, h = Math.floor(days / 2);
          const mid = new Date(+from.slice(0, 4), +from.slice(4, 6) - 1, +from.slice(6) + h - 1);
          queue.unshift([from, f8(mid)], [f8(new Date(mid.getTime() + 864e5)), to]);
          parts = Math.min(16, parts * 2); log('vouchers: no answer in time for', from, '-', to, '; reading it in smaller pieces'); continue;
        }
        done++; log('vouchers', name, from + '-' + to, TALLY_LAST + ' ms', x.length + ' bytes');
        // refused: first drop only the release-dependent fields (level 2), then every optional field (level 1)
        for (const lvl of [2, 1]) { if (!tdlError(x) || (dropped[name] && dropped[name] <= lvl)) continue; dropped[name] = lvl; log('vouchers: fields refused for', name, '- retrying without level', lvl, 'fields'); x = await tallyRep(tdlReport(t, from, to, company, lvl), 120000); }
        if (tdlError(x)) throw new Error('Tally refused the voucher report (' + name + '): ' + (tag(x, 'LINEERROR') || 'no rows'));
        res[name].push(...inPeriod(tdlRows(x, t.fields.length), di, from, to, seen[name]));
        // the size of the next pieces follows this answer's time
        if (TALLY_LAST > 40000 && parts < 8) parts *= 2; else if (TALLY_LAST < 3000 && parts > 1) parts = Math.max(1, parts / 2);
      }
    }
    } catch (e) { if (!t.optional || isStop(e)) throw e; log('vouchers: ' + name + ' not read (' + e.message + ')'); res[name] = []; }
  }
  // Tally answered for another period altogether: say so instead of passing the year as empty
  if (!seen.vch.kept && seen.vch.dropped) throw new Error('Tally gave vouchers only of other dates than ' + tDate(months[0][0]) + ' to ' + tDate(months[months.length - 1][1]) + '. Set the period in Tally (Alt+F2) to this year and read again.');
  if (seen.vch.dropped) log('vouchers: left out', seen.vch.dropped, 'rows dated outside the dates asked for');
  // stitch: one record per voucher with its ledger and stock lines
  const by = {}, vchs = [];
  res.vch.forEach(r => { if (by[r[0]]) return; const v = { g: r[0], d: r[1], type: r[2], no: r[3], ref: r[4], rdt: r[5], party: r[6], k: r[7], gstin: (r[8] || '').toUpperCase(), pos: r[9], cmp: ((r[10] || '').toUpperCase().match(/\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]/) || [''])[0], reg: r[11] || '', nar: String(r[12] || '').slice(0, 160), led: [], inv: [] }; by[v.g] = v; vchs.push(v); });
  const ledOf = r => ({ n: r[1], a: amt(r[2]), h: r[3] || '', grp: r[4] || '', hsn: (r[5] || '').replace(/\D/g, '') });
  res.led.forEach(r => { const v = by[r[0]]; if (v) v.led.push(ledOf(r)); });
  res.inv.forEach(r => { const v = by[r[0]]; if (v) v.inv.push({ i: r[1], a: amt(r[2]), q: qty(r[3]), u: r[4] || '', hsn: (r[5] || '').replace(/\D/g, '') }); });
  // every voucher must have ledger lines, and they must add to nil (with the stock lines where the sales ledger sits on the items)
  const sum = l => l.reduce((t, z) => t + z.a, 0), odd = v => !v.led.length ? 'none' : Math.abs(sum(v.led)) > 0.05 && Math.abs(sum(v.led) + sum(v.inv)) > 0.05 ? 'sum' : '';
  let bad = vchs.filter(odd);
  if (bad.length) { // the days of these vouchers are asked for once more
    const days = [...new Set(bad.map(v => d8(v.d)))].slice(0, 31), got = {}; log('vouchers:', bad.length, 'without all their lines; reading', days.length, 'days again');
    for (const d of days) { prog('vouchers', 'Reading ' + tDate(d) + ' again'); const x = await tallyRep(tdlReport(VCH_TABLES.led, d, d, company, dropped.led || (CFG.fastRead === false ? 0 : 3)), 600000); if (!tdlError(x)) tdlRows(x, VCH_TABLES.led.fields.length).forEach(r => { (got[r[0]] = got[r[0]] || []).push(ledOf(r)); }); }
    bad.forEach(v => { if (got[v.g] && got[v.g].length >= v.led.length) v.led = got[v.g]; }); bad = vchs.filter(odd);
  }
  const lost = bad.filter(v => odd(v) === 'none'), uneven = bad.filter(v => odd(v) === 'sum'), short = v => ({ d: v.d, type: v.type, no: v.no, party: v.party });
  const ledgers = await tallyLedgerSetup(company, fy).catch(e => { if (isStop(e)) throw e; log('ledger set-up not read', e.message); return { error: e.message, list: [] }; });
  try {
    let su = {}; su = await tallyStockUnits(company).catch(e => { if (isStop(e)) throw e; log('stock units not read', e.message); return {}; });
    applyMasters(vchs, ledgers); vchs.forEach(v => { v.inv.forEach(l => { if (!l.u) l.u = su[l.i] || ''; }); });
  } catch (e) { if (isStop(e)) throw e; log('masters not applied to voucher lines', e.message); }
  log('vouchers read', vchs.length, 'for', fy, Object.keys(dropped).length ? '(fields left out: ' + Object.entries(dropped).map(([k, l]) => k + ' level ' + l).join(', ') + ')' : '');
  const bills = res.bill.map(r => ({ g: r[0], d: r[1], l: r[2], n: r[3], bt: r[4], a: amt(r[5]), k: r[6] || '' })).filter(b => b.n);
  return Object.assign({ v: 4, count: vchs.length, outside: seen.vch.dropped, partial: Object.keys(dropped), dropped, list: vchs, bills, billsRead: !!seen.bill && !billsOff(), ledgers },
    vchs.length ? {} : { none: true }, lost.length ? { incomplete: { n: lost.length, list: lost.slice(0, 20).map(short) } } : {}, uneven.length ? { uneven: { n: uneven.length, list: uneven.slice(0, 20).map(short) } } : {});
}
function applyMasters(list, ledgers) {
  const lm = {}; (ledgers.list || []).forEach(l => { lm[l.name] = l; });
  list.forEach(v => v.led.forEach(l => { const m = lm[l.n]; if (m) { if (!l.h) l.h = m.duty || ''; if (!l.grp) l.grp = m.parent || ''; if (m.primary && m.primary !== l.grp) l.pg = m.primary; } }));
}
/* ---- Tie-out: every month, the bills read against Tally's own Profit & Loss (Sales Accounts, Purchase Accounts) ----
   The books' figure of a month is the balance from 1 April to that month's end less the balance to the month before:
   twelve small answers (groups only). A month that differs is read once more for the entries on sales and purchase
   ledgers made in other voucher types, so the difference has a name. */
const r2 = n => Math.round(n * 100) / 100;
const OTHER_VCH = { route: 'Voucher.AllLedgerEntries', fetch: 'AllLedgerEntries', filters: ['NOT $IsCancelled', 'NOT $IsOptional', 'NOT ' + '($$IsSales:$VoucherTypeName OR $$IsPurchase:$VoucherTypeName OR $$IsCreditNote:$VoucherTypeName OR $$IsDebitNote:$VoucherTypeName)'],
  fields: [['Guid', 'text'], ['Date', 'date'], ['VoucherTypeName', 'text'], ['VoucherNumber', 'text'], ['LedgerName', 'text'], ['Amount', 'amount']] };
function sideMap(ledgers) { const m = {}; (ledgers || []).forEach(l => { const p = String(l.primary || '').toLowerCase(); if (p === 'sales accounts') m[l.name] = 'sales'; else if (p === 'purchase accounts') m[l.name] = 'purchases'; }); return m; }
async function tallyTieOut(company, fy, V) {
  const y = +String(fy).slice(0, 4), side = sideMap(V.ledgers && V.ledgers.list), now = new Date(), out = { months: [], ok: true };
  if (!Object.keys(side).length) return { months: [], ok: false, error: 'the groups of the sales and purchase ledgers were not read' };
  const bills = {}; // a credit is a sale, a debit is a purchase: the ledger decides, not the voucher type
  V.list.forEach(v => { const k = String(v.d).slice(0, 7), b = bills[k] = bills[k] || { sales: 0, purchases: 0 }; v.led.forEach(l => { const s = side[l.n]; if (s) b[s] += s === 'sales' ? l.a : -l.a; }); });
  let prev = { sales: 0, purchases: 0 }; const cums = [];
  for (let k = 0; k < 12; k++) {
    const d = new Date(y, 3 + k, 1), e = new Date(y, 4 + k, 0); if (d > now) break;
    const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), to = d8(key) + String(e.getDate()).padStart(2, '0');
    prog('tie', 'Bills against Profit & Loss, ' + T_MON[d.getMonth()] + ' ' + d.getFullYear(), k, 12);
    const G = Object.values(await tallyGroups(company, { from: y + '0401', to })), of = n => G.find(g => (g.res || g.name).toLowerCase() === n && isTop(g.parent));
    const S = of('sales accounts'), P = of('purchase accounts'); if (!S && !P) return { months: [], ok: false, error: 'Tally gave no Sales Accounts or Purchase Accounts group' };
    const cum = { sales: S ? S.bal : 0, purchases: P ? -P.bal : 0 }; cums.push(cum);
    const b = bills[key] || { sales: 0, purchases: 0 }, row = { m: key };
    for (const s of ['sales', 'purchases']) row[s] = { books: r2(cum[s] - prev[s]), bills: r2(b[s]), gap: r2(cum[s] - prev[s] - b[s]) };
    prev = cum; out.months.push(row);
    out.own = G.filter(g => isTop(g.parent) && !g.res && g.bal && /sale|purchase/i.test(g.name)).map(g => ({ name: g.name, bal: g.bal })); // a top group of the client's own, outside Sales / Purchase Accounts
  }
  // the same balance for every month although the bills move: Tally did not follow the dates, so nothing is concluded
  if (cums.length > 1 && cums.every(c => c.sales === cums[0].sales && c.purchases === cums[0].purchases) && Object.keys(bills).some(k => k > out.months[0].m && (Math.abs(bills[k].sales) > 1 || Math.abs(bills[k].purchases) > 1))) return { months: [], ok: false, error: 'Tally gave the same balance for every month' };
  const bad = out.months.filter(r => Math.abs(r.sales.gap) > 1 || Math.abs(r.purchases.gap) > 1); out.ok = !bad.length;
  for (const r of bad) {
    try {
      const from = d8(r.m) + '01', to = d8(r.m) + String(new Date(+r.m.slice(0, 4), +r.m.slice(5), 0).getDate()).padStart(2, '0');
      prog('tie', 'Looking for the difference of ' + r.m);
      const x = await tallyRep(tdlReport(OTHER_VCH, from, to, company, 0), 120000); if (tdlError(x)) continue;
      const by = {}; inPeriod(tdlRows(x, 6), 1, from, to).forEach(z => { const s = side[z[4]]; if (!s) return; const o = by[z[0] + s] = by[z[0] + s] || { side: s, d: z[1], type: z[2], no: z[3], led: z[4], a: 0 }; o.a = r2(o.a + (s === 'sales' ? 1 : -1) * amt(z[5])); });
      const L = Object.values(by).filter(o => o.a).sort((a, b) => Math.abs(b.a) - Math.abs(a.a));
      for (const s of ['sales', 'purchases']) { const q = L.filter(o => o.side === s); if (Math.abs(r[s].gap) > 1 && q.length) { r[s].other = r2(q.reduce((t, o) => t + o.a, 0)); r[s].left = r2(r[s].gap - r[s].other); r[s].count = q.length; r[s].list = q.slice(0, 20); } }
    } catch (e) { if (/Stopped|you stopped/.test(e.message)) throw e; log('tie-out: other vouchers of', r.m, 'not read', e.message); }
  }
  log('tie-out', out.ok ? 'every month agrees' : bad.map(r => r.m + ' sales ' + r.sales.gap + ' purchases ' + r.purchases.gap).join('; '));
  return out;
}
/* ---------- Another year's vouchers: next year's April to November (Tables 8C, 10, 11, 13) and last year's October to
   March (bills that reach 180 days this year, Rule 37). Every request carries its own dates, so the period chosen on
   Tally's screen does not matter. What matters is where the books are: one company running over the years (the same
   company answers), or a new company each year ("Sharma Traders 2026-27"): then the other loaded company with the
   same GSTIN is used. If neither has a voucher in that stretch, it says so (missing) instead of passing it as nil. */
async function tallyHasVch(company, from, to) {
  // month by month, stopping at the first voucher
  for (let d = new Date(+from.slice(0, 4), +from.slice(4, 6) - 1, 1); ; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const f8 = z => z.getFullYear() + String(z.getMonth() + 1).padStart(2, '0') + String(z.getDate()).padStart(2, '0'), a = f8(d), b = f8(new Date(d.getFullYear(), d.getMonth() + 1, 0)); if (a > to) return 0;
    try { const x = await tallyRep(tdlReport({ route: 'Voucher', fetch: '', fields: [['Guid', 'text'], ['Date', 'date']] }, a, b, company, 0), 120000), n = tdlError(x) ? 0 : inPeriod(tdlRows(x, 2), 1, a, b).length; if (n) return n; }
    catch (e) { if (isStop(e) || isSlow(e)) throw e; return 0; }
  }
}
let CO_CACHE = null;
async function otherYear(company, gstin, fy, nMonths, start, what) {
  const y = +String(fy).slice(0, 4), f8 = z => z.getFullYear() + String(z.getMonth() + 1).padStart(2, '0') + String(z.getDate()).padStart(2, '0');
  const from = f8(new Date(y, 3 + start, 1)), to = f8(new Date(y, 3 + start + nMonths, 0));
  const mon = d => new Date(+d.slice(0, 4), +d.slice(4, 6) - 1, 1).toLocaleString('en-IN', { month: 'short', year: 'numeric' });
  const span = mon(from) + ' to ' + mon(to);
  prog('other', what + ': looking for ' + span);
  const tried = [company || 'the company open in Tally'];
  let use = (await tallyHasVch(company, from, to)) ? company : null;
  if (use === null && gstin) {
    if (!CO_CACHE || Date.now() - CO_CACHE.at > 600000) CO_CACHE = { at: Date.now(), list: await tallyCompanies().catch(e => { if (isStop(e) || isSlow(e)) throw e; return []; }) };
    for (const c of CO_CACHE.list) {
      if (c.name === CURRENT || c.name === company || !(c.gstins || []).includes(gstin)) continue;
      tried.push(c.name);
      if (await tallyHasVch(c.name, from, to)) { use = c.name; break; }
    }
  }
  if (use === null) { log(what, 'not found in', tried.join(', ')); return { fy, months: nMonths, start, missing: true, span, tried }; }
  const x = await tallyVouchers(use, fy, nMonths, start);
  log(what, 'read from', use || 'the company open in Tally', x.list.length, 'vouchers');
  return { fy, months: nMonths, start, span, from: use || '', list: x.list, bills: x.bills };
}
// how many months of next year's April to November have begun
const nextMonths = fy => { const ny = +String(fy).slice(0, 4) + 1; return Math.min(8, Math.max(0, (new Date().getFullYear() - ny) * 12 + new Date().getMonth() - 3)); };
async function tallyNext(company, gstin, fy) {
  const nm = nextMonths(fy); if (!nm) return null; if (othersOff()) return { skipped: true };
  const ny = +String(fy).slice(0, 4) + 1;
  return otherYear(company, gstin, ny + '-' + String(ny + 1).slice(2), nm, 0, "Next year's April to November");
}
async function tallyPrev(company, gstin, fy) {
  if (othersOff()) return { skipped: true };
  const py = +String(fy).slice(0, 4) - 1;
  return otherYear(company, gstin, py + '-' + String(py + 1).slice(2), 6, 6, "Last year's October to March");
}
const otherOk = (o, nm) => !!o && !o.missing && !o.skipped && (nm === undefined || o.months >= nm);
// a saved read is used again only when nothing in it was cut short or failed
const complete = d => !!(d && d.xml && d.vch && !d.vch.error && !d.gstinUnverified && !d.annualUnverified && (d.vch.skipped || (d.vch.v >= 3 && !d.vch.none && !d.vch.incomplete && !(d.vch.ledgers && d.vch.ledgers.error) && !(d.vch.tie && d.vch.tie.failed))));
// what went wrong in a read, in words, for the page's log and its checks
function problems(d) {
  const v = d.vch || {}, L = [];
  if (d.gstinUnverified) L.push('Tally did not give the GSTIN of the company, so it is not proved that these books are of ' + d.gstin);
  if (d.annualUnverified) L.push('The company has ' + (d.gstins || []).length + ' GST registrations and Tally did not show which one the Annual Computation is of; its figures are not used');
  if (v.error) L.push('The vouchers could not be read: ' + v.error);
  if (v.none) L.push('Tally gave no sales or purchase voucher for the year');
  if (v.incomplete) L.push(v.incomplete.n + ' voucher' + (v.incomplete.n > 1 ? 's' : '') + ' came without ledger lines');
  if (v.uneven) L.push(v.uneven.n + ' voucher' + (v.uneven.n > 1 ? 's' : '') + ' whose lines do not add up to nil');
  if (v.ledgers && v.ledgers.error) L.push('The GST set-up of the ledgers could not be read: ' + v.ledgers.error);
  if (d.salesError) L.push('The sales ledgers could not be read: ' + d.salesError);
  if (d.booksError) L.push('The sales and purchase totals could not be read: ' + d.booksError);
  if (v.partial && v.partial.length) L.push('This Tally did not give some details of the ' + v.partial.map(k => ({ vch: 'vouchers', led: 'ledger lines', inv: 'stock lines', bill: 'bill-wise details' })[k] || k).join(', ') + ' (GSTIN, place of supply or HSN)');
  return L;
}
const stopHere = () => { if (SYNC.running && SYNC.cancel) throw new Error('you stopped reading Tally'); };
async function tallySync(q) {
  const asked = q.company === CURRENT ? '' : (q.company || ''), fy = q.fy;
  if (!/^\d{4}-\d{2}$/.test(fy || '')) throw new Error('FY (like 2025-26) is needed');
  ASK = {}; if (typeof q.others === 'boolean') ASK.others = q.others; if (typeof q.bills === 'boolean') ASK.bills = q.bills;
  // already read for this GSTIN and year (saved in the client folder): use that file, Tally is not touched again
  if (q.gstin && !q.fresh) {
    const dir0 = clientDir(q.name || asked || q.gstin, q.gstin, fy), f0 = path.join(dir0, 'Tally_AnnualComputation_' + q.gstin + '_FY' + fy + '.json');
    let d0 = null; try { d0 = JSON.parse(fs.readFileSync(f0, 'utf8')); } catch (e) {}
    let full = complete(d0) && !(ASK.bills && !d0.vch.billsRead);
    if (d0 && !full) log('tally: the saved read is not complete or was made by an older helper, reading again', f0);
    if (full) {
      const co = d0.tallyCompany || asked; let added = false;
      // up to helper 2.1.2 the ledgers' GST set-up was saved without their names: that part alone is read again
      const nameless = !d0.vch.skipped && (d0.vch.ledgers.list || []).some(l => !l.name);
      const nm = nextMonths(fy), needN = !q.noNext && !othersOff() && nm > 0 && !otherOk(d0.vchNext, nm), needP = !q.noNext && !othersOff() && !otherOk(d0.vchPrev);
      if (nameless || needN || needP) {
        try {
          prog('gstin', 'Company and GSTIN'); const g = await tallyGstins(co); if (!g.includes(q.gstin)) throw new Error('the company open in Tally is not this client\'s');
          if (nameless) { prog('ledgers', 'GST set-up of the ledgers'); const L = await tallyLedgerSetup(co, fy), S = await tallySalesLedgers(co, fy); applyMasters(d0.vch.list, L); d0.vch.ledgers = L; d0.sales = S; added = true; }
          if (needN) { d0.vchNext = await tallyNext(co, q.gstin, fy); added = true; }
          if (needP) { d0.vchPrev = await tallyPrev(co, q.gstin, fy); added = true; }
        } catch (e) { if (isStop(e)) throw e; log('tally: could not add to the saved read (' + e.message + '); it is used as it is'); if (nameless && !added) d0.vch.ledgers.error = 'saved by an older helper without the ledger names; ' + e.message; }
        if (added) { stopHere(); d0.added = new Date().toISOString(); writeSafe(f0, JSON.stringify(d0)); log('tally: added the missing parts to', f0); }
      }
      log('tally: already read, using', f0);
      return { ok: true, reused: true, savedAt: Date.parse(d0.made) || fs.statSync(f0).mtimeMs, company: d0.company || q.name || asked, gstin: q.gstin, gstins: d0.gstins || [q.gstin], problems: problems(d0), fy, dir: dir0, files: [{ name: path.basename(f0), b64: Buffer.from(JSON.stringify(d0)).toString('base64') }] };
    }
  }
  prog('gstin', 'Company and GSTIN');
  // "the company open now": its exact name is asked first and sent with every question, so opening another company in the middle changes nothing
  let company = asked, gstins = null;
  if (!company) {
    const now = await currentCompany().catch(e => { if (isStop(e) || isSlow(e)) throw e; return ''; });
    if (now) { const g = await tallyGstins(now); if (g.length || !q.gstin) { company = now; gstins = g; } }
  }
  if (!gstins) gstins = await tallyGstins(company);
  let gstin = q.gstin || (gstins.length === 1 ? gstins[0] : '');
  const wrong = l => 'Tally company "' + (company || 'open in Tally') + '" has GSTIN ' + l.join(', ') + ', not ' + q.gstin + '. Open the right company in Tally.';
  if (q.gstin && gstins.length && !gstins.includes(q.gstin)) throw new Error(wrong(gstins));
  if (!gstin && gstins.length > 1) throw new Error('Company "' + (company || 'open in Tally') + '" has ' + gstins.length + ' GST registrations (' + gstins.join(', ') + '). Choose one.');
  const coName = cleanCo(company) || cleanCo(q.name) || gstin || 'Tally company', dir = clientDir(cleanCo(q.name) || coName, gstin, fy);
  let ann;
  try { ann = await tallyAnnual(company, fy, gstin, gstins); }
  catch (e) {
    if (isStop(e) || isSlow(e) || /still working|middle of its answer|not reachable/.test(e.message)) throw e;
    // this Tally release does not give the report over its port: the person exports it once (Alt+E) into the client folder,
    // and the helper picks the file up from there by itself
    log('annual not readable live; waiting for an export in', dir, e.message);
    return { ok: false, needExport: true, company: q.name || company, gstin, gstins, fy, dir, since: Date.now(), reason: e.message };
  }
  const doc = { app: 'GSTR-9 Desk Tally sync', v: 1, made: '', company: coName, tallyCompany: company, gstin, gstins, fy, from: '', to: '', report: ann.id, xml: ann.xml };
  if (ann.unverified) doc.annualUnverified = true; if (!gstins.length) doc.gstinUnverified = true;
  const soft = (k, none) => e => { if (isStop(e) || isSlow(e)) throw e; log(k + ' not read', e.message); if (k) doc[k + 'Error'] = e.message; return none; };
  prog('books', 'Trial balance figures');
  doc.books = await tallyBooks(company, fy).catch(soft('books', {}));
  prog('sales', 'Sales ledgers and their GST rates');
  doc.sales = await tallySalesLedgers(company, fy).catch(soft('sales', []));
  doc.exp = await tallyExpenseLedgers(company, fy).catch(soft('exp', null));
  const vch = doc.vch = CFG.skipVouchers ? { v: 2, count: 0, skipped: true, list: [], bills: [], ledgers: { list: [] } } : await tallyVouchers(company, fy).catch(e => { if (isStop(e)) throw e; log('vouchers not read', e.message); return { v: 1, error: e.message, list: [] }; });
  if (vch.list && vch.list.length) vch.tie = await tallyTieOut(company, fy, vch).catch(e => { if (isStop(e)) throw e; log('tie-out not done', e.message); return { months: [], ok: false, failed: true, error: e.message }; });
  // 8C / 13: bills of this year booked in next year's April to November. Read only once that period has begun,
  // and only the vouchers (purchases are picked in the app by the supplier's bill date).
  const keepGoing = e => { if (isStop(e)) throw e; log('other-year vouchers not read', e.message); return null; };
  doc.vchNext = (q.noNext || CFG.skipVouchers) ? null : await tallyNext(company, gstin, fy).catch(keepGoing);
  doc.vchPrev = (q.noNext || CFG.skipVouchers) ? null : await tallyPrev(company, gstin, fy).catch(keepGoing);
  prog('save', 'Checking the company once more, then saving');
  // no exact name to send: the company open now must still be the one the read began with
  if (!company) { const g = await tallyGstins(''); if (g.join() !== gstins.join()) throw new Error('Another company was opened in Tally while it was being read (GSTIN ' + (g.join(', ') || 'not shown') + '). Nothing was saved. Open the client\'s company and read again.'); }
  stopHere();
  const r = fyRange(fy); Object.assign(doc, { made: new Date().toISOString(), from: r.fromTxt, to: r.toTxt });
  const file = path.join(dir, 'Tally_AnnualComputation_' + (gstin || 'NA') + '_FY' + fy + '.json'), out = JSON.stringify(doc), bad = problems(doc);
  writeSafe(file, out);
  log('tally sync', coName, gstin, fy, 'report', ann.id, '->', file, bad.length ? 'with problems: ' + bad.join('; ') : '');
  return { ok: true, company: coName, gstin, gstins, fy, dir, problems: bad, files: [{ name: path.basename(file), b64: Buffer.from(out).toString('base64') }] };
}

/* ======================= GST portal in Microsoft Edge ======================= */
let JOB = null;
const STEPS = [
  ['open', 'Open the GST portal in Edge'],
  ['login', 'You log in (user name, password, captcha, OTP)'],
  ['identity', 'Check the logged-in GSTIN is the client\'s'],
  ['annual', 'Annual Return: choose the year, SEARCH'],
  ['gstr9', 'GSTR-9 tile: PREPARE ONLINE'],
  ['dl9', 'Download GSTR-9 system computed summary (PDF)'],
  ['dl1', 'Download GSTR-1/IFF summary (PDF)'],
  ['dl3', 'Download GSTR-3B summary (PDF)'],
  ['dl8a', 'Download Table 8A document details (invoice-wise GSTR-2B, Excel)'],
  ['dlhsn', 'Download Table 12 HSN details of GSTR-1/1A (for Table 17)'],
  ['json', 'GSTR-9 JSON (PREPARE OFFLINE > Download), optional'],
  ['done', 'Hand the files to GSTR-9 Desk']
];
const BLOCK = /\b(SUBMIT|SAVE|PROCEED|SIGN|EVC|DSC|COMPUTE|PAY|PAYMENT|OFFSET|SET[-\s]?OFF|RESET|DELETE|UPLOAD|CONFIRM|AGREE|ACCEPT|YES|FILING)\b|(^|[^A-Z])FILE(?!D|\s+TO\s+DOWNLOAD|\s*\d)\b/i;
// may this button be pressed? Its own words must be the ones the step expects, and none of the words above may be on it
const okClick = (txt, want) => { const t = String(txt || '').replace(/\s+/g, ' ').trim(); return !!t && want.test(t) && !BLOCK.test(t); };
async function safeClick(loc, want, opt) {
  let txt = ((await loc.innerText().catch(() => '')) || (await loc.getAttribute('value').catch(() => '')) || (await loc.getAttribute('aria-label').catch(() => '')) || '').trim();
  if (!okClick(txt, want)) throw new Error('Refused to click "' + txt.slice(0, 80) + '": GSTR-9 Desk never files or saves on the portal');
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  await loc.click({ timeout: (opt && opt.timeout) || 15000 });
}
// the GSTR-9 tile of the Annual Return page, never the GSTR-9C one
async function gstr9Tile(page, btn) {
  const tiles = page.locator('div').filter({ hasText: /GSTR-?9(?!C)/i }).filter({ has: page.getByRole('button', { name: btn }) });
  for (let i = (await tiles.count()) - 1; i >= 0; i--) { const t = tiles.nth(i); if (!/GSTR-?9C/i.test(await t.innerText())) return t.getByRole('button', { name: btn }).first(); }
  throw new Error('The GSTR-9 tile was not found');
}
const ONLINE = /PREPARE[-\s]?ONLINE/i, OFFLINE = /PREPARE[-\s]?OFFLINE/i, SEARCH = /^\s*SEARCH\s*$/i;
function setStep(id, status, msg) {
  if (!JOB) return; const s = JOB.steps.find(x => x.id === id); if (!s) return;
  s.status = status; if (msg !== undefined) s.msg = msg; s.at = new Date().toISOString();
  JOB.updated = s.at; log('step', id, status, msg || '');
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
// a wait that ends at once when the run is stopped
async function nap(ms) { const end = Date.now() + ms; while (Date.now() < end) { if (JOB && JOB.cancel) throw new Error('Stopped'); await sleep(Math.min(500, end - Date.now())); } }
async function waitFor(cond, ms, every) { const end = Date.now() + ms; while (Date.now() < end) { if (JOB && JOB.cancel) throw new Error('Stopped'); try { if (await cond()) return true; } catch (e) {} await sleep(every || 1000); } return false; }
async function shot(page, name) { try { const f = path.join(LOGDIR, new Date().toISOString().replace(/[:.]/g, '-') + '_' + name + '.png'); await page.screenshot({ path: f }); return path.basename(f); } catch (e) { return ''; } }
function edgePath() {
  const c = [process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Microsoft', 'Edge', 'Application', 'msedge.exe'), process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe')].filter(Boolean);
  return c.find(p => fs.existsSync(p)) || '';
}
function playwright() { for (const p of [process.env.G9_DEPS && path.join(process.env.G9_DEPS, 'node_modules', 'playwright-core'), path.join(HERE, 'node_modules', 'playwright-core'), 'playwright-core'].filter(Boolean)) { try { return require(p); } catch (e) {} } return null; }

// a step done by the tool; if the page is not as expected, the person does that one click and the job carries on
async function stepAuto(id, page, fn, help, doneWhen, waitMin) {
  setStep(id, 'running');
  try { await fn(); setStep(id, 'done'); return true; }
  catch (e) {
    if (/Stopped|Refused/.test(e.message)) throw e;
    const pic = await shot(page, id);
    setStep(id, 'needs_you', help + (pic ? ' (screenshot ' + pic + ' in auto\\logs)' : ''));
    JOB.waiting = id;
    const ok = await waitFor(async () => JOB.skip === id || (doneWhen && await doneWhen()), (waitMin || 10) * 60000, 1500);
    JOB.waiting = null;
    if (JOB.skip === id) { JOB.skip = null; setStep(id, 'skipped'); return false; }
    if (!ok) { setStep(id, 'failed', 'Not done in time: ' + help); return false; }
    setStep(id, 'done', 'Done by you'); return true;
  }
}

// Services > Returns > Annual Return through the menu, like a person: the portal rejects a typed address
// ("The requested URL was rejected") when the visit does not come from its own pages
const rejected = async page => /requested URL was rejected|Access Denied/i.test(await page.innerText('body').catch(() => '')) || /error\/accessdenied/i.test(page.url());
async function gotoAnnual(page) {
  const viaMenu = async () => {
    if (!/gst\.gov\.in|127\.0\.0\.1|localhost/.test(page.url()) || await rejected(page)) await page.goBack().catch(() => {});
    // the dashboard has its own ANNUAL RETURN button: the shortest way, like a person
    const ar = page.getByRole('button', { name: /^\s*ANNUAL RETURN/i }).or(page.getByRole('link', { name: /^\s*ANNUAL RETURN\s*›?\s*$/i })).first();
    if (await ar.isVisible({ timeout: 3000 }).catch(() => false)) { await safeClick(ar, /ANNUAL RETURN/i); await page.waitForLoadState('domcontentloaded'); return; }
    const svc = page.getByRole('link', { name: /^\s*Services\s*$/i }).or(page.getByRole('button', { name: /^\s*Services\s*$/i })).first();
    await safeClick(svc, /^Services$/i, { timeout: 8000 });
    const ret = page.getByRole('link', { name: /^\s*Returns\s*$/i }).first();
    await ret.hover({ timeout: 5000 }).catch(() => {}); await safeClick(ret, /^Returns$/i, { timeout: 5000 }).catch(() => {});
    await safeClick(page.getByRole('link', { name: /Annual Return/i }).first(), /Annual Return/i, { timeout: 8000 });
    await page.waitForLoadState('domcontentloaded');
  };
  // menu only: a typed address after login is refused by the portal ("Request Rejected" / "Access Denied")
  await viaMenu();
  if (await rejected(page)) throw new Error('The portal refused the page');
}
// what is already in the client folder (or in Downloads, not yet sorted), step by step: those steps are left out
const HAVE = { dl9: /^GSTR-?9_(?!.*9C).*\.pdf$/i, dl1: /^GSTR-?1(and1A)?_.*\.pdf$/i, dl3: /^GSTR-?3B_.*\.pdf$/i, dl8a: /(_R9_8A|8A.*document|table.?8A).*\.(zip|xlsx?)$/i, dlhsn: /(HSN|table.?12).*\.(zip|xlsx?|csv|json)$/i, json: /^(returns_|GSTR9_).*\.(json|zip)$/i };
function portalHave(dir, gstin, fy) {
  const mine = n => { const p = n.match(/_(0[1-9]|1[0-2])(20\d{2})(?!\d)/), f = p && fyOfName(n); return !f || !fy || f === fy; }, year = n => !/_(0[124-9]|1[0-2])20\d{2}(?!\d)/.test(n); // a file of another year (last year's GSTR-9) is not this year's
  const out = {}, look = d => { try { return fs.readdirSync(d); } catch (e) { return []; } };
  const names = look(dir).concat(CFG.sortDownloads ? look(DL_DIR).filter(n => !gstin || n.toUpperCase().includes(gstin)) : []);
  // the year's GSTR-1 and GSTR-3B summary carries the name of March. Beside other months' files a March file is that month's, unless there are two
  const march = (re, id) => { if (!/^dl[13]$/.test(id)) return true; const K = names.filter(x => re.test(x) && mine(x) && (!gstin || x.toUpperCase().includes(gstin))), o = K.filter(x => !year(x)); return !o.length || K.length - o.length > 1 || o.length >= 11; };
  const undated = n => /8A/i.test(n) && !fyOfName(n) && ((NAMES[gstin] || {}).fys || []).length > 1 && !look(dir).includes(n);
  Object.entries(HAVE).forEach(([id, re]) => { const n = march(re, id) && names.find(x => re.test(x) && mine(x) && !undated(x) && (!/^dl[139]$/.test(id) || year(x)) && (!gstin || !/\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]/i.test(x) || x.toUpperCase().includes(gstin))); if (n) out[id] = n; });
  return out;
}
// the rest of the client's year folder that the page can use: Excel files put there by you (the GSTR-9 draft, year reports, HSN) and
// next year's GSTR-3B / 2B. Not taken: what this helper wrote, backups and exports of GSTR-9 Desk, and files of another GSTIN.
function folderExtra(dir, gstin, have, fy) {
  const got = new Set(have || []); let names = []; try { names = fs.readdirSync(dir); } catch (e) { return []; }
  const step = n => Object.keys(HAVE).find(id => HAVE[id].test(n)) || '', next = n => { const p = portalFile(n); return !!p && (p.kind === '3B' || p.kind === '2B') && p.month >= 4 && p.month <= 10; };
  return names.filter(n => { if (got.has(n) || /^~\$|^Tally_|^GSTR-9[_ ]Desk|^GSTR-9_working|_for_offline_tool|_R9C_/i.test(n)) return false;
    const g = n.toUpperCase().match(/\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]/); if (g && gstin && g[0] !== gstin) return false;
    try { const st = fs.statSync(path.join(dir, n)); if (!st.isFile() || st.size > 40e6) return false; } catch (e) { return false; }
    { const p = portalFile(n); if (p && (p.kind === '9' || p.kind === '9C') && p.fy && fy && nextFy(p.fy) === fy) return /\.pdf$/i.test(n); } // last year's GSTR-9 and 9C
    { const p = portalFile(n); if (p && p.kind === '3B' && p.fy && p.fy === fy) return /\.pdf$/i.test(n); } // this year's monthly GSTR-3B: they name the month of a difference
    if (next(n)) return /\.(pdf|xlsx?)$/i.test(n);
    return /\.xlsx?$/i.test(n) && (step(n) === '' || step(n) === 'dlhsn'); }).slice(0, 40);
}
// the portal's own Edge profile: kept between runs (saved logins, download settings), separate from everyday Edge,
// so it runs while other Edge windows are open. A session left from another client is caught by the GSTIN check
// and logged out at the end of each run.
function portalProfileDir() {
  const d = CFG.portalProfile || path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'GSTR9Desk', 'EdgePortal');
  fs.mkdirSync(path.join(d, 'Default'), { recursive: true });
  const pf = path.join(d, 'Default', 'Preferences'); let cur = {};
  try { cur = JSON.parse(fs.readFileSync(pf, 'utf8')); } catch (e) {}
  cur.plugins = Object.assign({}, cur.plugins, { always_open_pdf_externally: true });
  cur.download = Object.assign({}, cur.download, { prompt_for_download: false, directory_upgrade: true });
  cur.profile = Object.assign({}, cur.profile, { exit_type: 'Normal', exited_cleanly: true });
  cur.session = Object.assign({}, cur.session, { restore_on_startup: 5 }); // open fresh, never last run's tabs
  try { fs.writeFileSync(pf, JSON.stringify(cur)); } catch (e) {}
  // last run's tabs and windows are not brought back (a restored tab can take the downloads)
  // and no download history: Edge lists last run's downloads from a folder that no longer exists and closes the window
  // on the next download (saved logins, in "Login Data", are kept)
  for (const n of ['Sessions', 'Current Session', 'Current Tabs', 'Last Session', 'Last Tabs', 'History', 'History-journal']) { try { fs.rmSync(path.join(d, 'Default', n), { recursive: true, force: true }); } catch (e) {} }
  return d;
}
async function runPortal(q) {
  const pw = playwright();
  if (!pw) throw new Error('playwright-core is not installed: run "GSTR-9 Desk Auto.bat" once with internet');
  // the Edge profile can be used by one window at a time: let the last run's window close fully first
  if (JOB && JOB.closing) await JOB.closing.catch(() => {});
  const fy = q.fy, want = String(q.gstin || '').toUpperCase(), dir = clientDir(q.name || q.company || want, want, fy);
  JOB = { id: Date.now().toString(36), fy, gstin: want, name: q.name || '', dir, steps: STEPS.map(([id, label]) => ({ id, label, status: 'pending', msg: '' })), files: [], started: new Date().toISOString(), status: 'running', wantJson: !!q.json };
  const opts = { chromiumSandbox: !process.env.G9_HEADLESS, headless: !!process.env.G9_HEADLESS, acceptDownloads: true, viewport: null, args: ['--start-maximized'] };
  if (CFG.channel) { opts.channel = CFG.channel; const p = edgePath(); if (p && CFG.channel === 'msedge') { delete opts.channel; opts.executablePath = p; } }
  if (process.env.G9_EXE) { delete opts.channel; opts.executablePath = process.env.G9_EXE; }
  // a fresh, private Edge window each run: no cookies or tabs carried over from another client's session
  // a fresh temporary Edge profile per run: nothing carries over from another client's session, and PDFs are
  // saved as files instead of opening in Edge's viewer (the portal's summaries are PDFs)
  const prof = q.fresh ? path.join(os.tmpdir(), 'g9desk-edge-' + JOB.id) : portalProfileDir();
  if (q.fresh) { fs.mkdirSync(path.join(prof, 'Default'), { recursive: true }); fs.writeFileSync(path.join(prof, 'Default', 'Preferences'), JSON.stringify({ plugins: { always_open_pdf_externally: true }, download: { prompt_for_download: false, directory_upgrade: true }, profile: { exit_type: 'Normal' } })); }
  const ctx = await pw.chromium.launchPersistentContext(prof, opts);
  if (q.fresh) ctx.close = (orig => async () => { await orig.call(ctx).catch(() => {}); try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) {} })(ctx.close);
  try { SEEN_FAST(); sortDownloads(); } catch (e) {}
  const have = portalHave(dir, want, fy), skip = new Set(q.skip || []);
  JOB.have = Object.values(have).filter(n => fs.existsSync(path.join(dir, n)));
  JOB.ctx = ctx;
  const seen = new Set();
  // every download in this Edge window is saved into the client folder, whoever clicked it
  const hook = pg => pg.on('download', async d => {
    try {
      const n = safeName(d.suggestedFilename()) || 'download.pdf'; let f = path.join(dir, n); let i = 1;
      while (fs.existsSync(f) && !seen.has(f)) f = path.join(dir, n.replace(/(\.[^.]+)?$/, ' (' + (i++) + ')$1'));
      try { await d.saveAs(f); }
      catch (e1) { const tmp = await d.path().catch(() => null); if (!tmp) throw e1; fs.copyFileSync(tmp, f); }
      if (!fs.existsSync(f) || fs.statSync(f).size === 0) throw new Error('empty file');
      seen.add(f); JOB.files.push(path.basename(f)); log('saved', f);
    } catch (e) { log('download failed', e.message, 'pageClosed=' + d.page().isClosed(), 'ctxPages=' + ctx.pages().length, 'url=' + d.url()); }
  });
  ctx.pages().forEach(hook); ctx.on('page', hook);
  await ctx.clearCookies().catch(() => {}); // no login of another client is left from before
  const page = ctx.pages()[0] || await ctx.newPage();
  const nDl = () => JOB.files.length;
  const clickDownload = async (re) => {
    const before = nDl();
    const btn = page.getByRole('button', { name: re }).or(page.getByRole('link', { name: re })).first();
    await btn.waitFor({ state: 'visible', timeout: 20000 });
    await safeClick(btn, re);
    if (!await waitFor(() => nDl() > before, 90000)) throw new Error('No file came');
  };
  try {
    await stepAuto('open', page, async () => { await page.goto(CFG.portal.login, { waitUntil: 'domcontentloaded', timeout: 60000 }); }, 'Open services.gst.gov.in in this Edge window.', async () => /gst\.gov\.in|services\/login/.test(page.url()));
    // login is the person's: wait for the portal to show the logged-in pages
    // login clock: visible in the Edge window and in GSTR-9 Desk; at 0:00 the Edge window is closed so a login page is not left open
    const L = JOB.login = { deadline: Date.now() + CFG.loginMinutes * 60000, extra: 0, max: CFG.loginMaxExtra };
    const loginStep = JOB.steps.find(x => x.id === 'login'); if (loginStep) { loginStep.deadline = new Date(L.deadline).toISOString(); loginStep.extra = 0; loginStep.maxExtra = L.max; }
    setStep('login', 'needs_you', 'In Edge: user name, password, captcha, then OTP. The login window closes in ' + CFG.loginMinutes + ' minute' + (CFG.loginMinutes > 1 ? 's' : '') + ' (add a minute from GSTR-9 Desk if the OTP is slow).');
    const isIn = () => page.url().includes(CFG.portal.authHint) || ctx.pages().some(p => p.url().includes(CFG.portal.authHint));
    const clock = async () => { // a small clock in the corner of the portal page; it does not touch the form
      const left = Math.max(0, Math.round((L.deadline - Date.now()) / 1000));
      for (const pg of ctx.pages()) await pg.evaluate(t => { let d = document.getElementById('g9desk-clock'); if (!d) { d = document.createElement('div'); d.id = 'g9desk-clock'; d.setAttribute('aria-live', 'polite'); d.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;pointer-events:none;font:600 20px/1.2 system-ui,sans-serif;padding:10px 14px;border-radius:12px;background:#111;color:#fff;box-shadow:0 6px 24px rgba(0,0,0,.25);font-variant-numeric:tabular-nums'; document.documentElement.appendChild(d); } d.textContent = 'Login closes in ' + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); d.style.background = t <= 15 ? '#b42318' : '#111'; }, left).catch(() => {});
    };
    let loggedIn = false;
    while (!loggedIn) {
      if (JOB.cancel) throw new Error('Stopped');
      if (isIn()) { loggedIn = true; break; }
      if (Date.now() >= L.deadline) break;
      await clock(); await sleep(1000);
    }
    for (const pg of ctx.pages()) await pg.evaluate(() => { const d = document.getElementById('g9desk-clock'); if (d) d.remove(); }).catch(() => {});
    if (!loggedIn) {
      setStep('login', 'failed', 'Login not finished in time, so the Edge login window was closed. Press Start again when you have the OTP handy.');
      await ctx.close().catch(() => {});
      throw new Error('Login not completed in time; login window closed');
    }
    setStep('login', 'done', ''); // clear the 'closes in 1 minute' text
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    // identity: the GSTIN shown on the logged-in pages must be the client's
    setStep('identity', 'running');
    const onPage = async () => [...new Set(((await page.innerText('body').catch(() => '')).toUpperCase().match(GSTIN_RE) || []))];
    let shown = []; const see = async () => (shown = await onPage()).length > 0;
    if (!await waitFor(see, 20000)) { setStep('identity', 'needs_you', 'The portal page does not show a GSTIN. In Edge open the Dashboard, so that the client\'s GSTIN can be seen. Nothing is downloaded before that.'); await waitFor(see, 5 * 60000); }
    JOB.portalGstin = shown.length === 1 ? shown[0] : shown.join(', ');
    if (!shown.length) { setStep('identity', 'failed', 'The portal did not show the GSTIN of this login, so nothing was downloaded.'); JOB.status = 'failed'; JOB.error = 'the GSTIN of the login could not be seen'; return; }
    if (want && !shown.includes(want)) {
      setStep('identity', 'failed', 'Logged in as ' + shown.join(', ') + ', but the client is ' + want + '. Log out in Edge and log in with the client\'s user name. Nothing was downloaded.');
      JOB.status = 'wrong_client'; return;
    }
    setStep('identity', 'done', 'Portal GSTIN ' + shown.join(', ') + ' matches.');

    await stepAuto('annual', page, async () => {
      await gotoAnnual(page);
      const sel = page.locator('select').filter({ has: page.locator('option', { hasText: fy }) }).first();
      await sel.waitFor({ timeout: 20000 });
      await sel.selectOption({ label: fy }).catch(async () => { const v = await sel.locator('option', { hasText: fy }).first().getAttribute('value'); await sel.selectOption(v); });
      await safeClick(page.getByRole('button', { name: SEARCH }).first(), SEARCH);
      await page.getByText(/PREPARE[-\s]?ONLINE/i).first().waitFor({ timeout: 30000 });
    }, 'In Edge: click Dashboard, then Services > Returns > Annual Return, choose ' + fy + ', click SEARCH. (If the portal shows Access Denied, click Dashboard first.)', async () => /PREPARE[-\s]?ONLINE/i.test(await page.innerText('body').catch(() => '')));

    await stepAuto('gstr9', page, async () => {
      await safeClick(await gstr9Tile(page, ONLINE), ONLINE);
      // first visit asks "file NIL return?": answer No and go on
      await page.waitForLoadState('domcontentloaded').catch(() => {});
      await page.waitForURL(/gstr9\/(questionnaire|dashboard)/i, { timeout: 30000 }).catch(() => {});
      if (await page.getByText(/file a Nil return/i).first().isVisible({ timeout: 5000 }).catch(() => false)) {
        const no = page.getByRole('radio', { name: /^\s*No\s*$/i }).first();
        if (!(await no.isChecked().catch(() => false))) await no.check({ timeout: 5000 }).catch(async () => { await page.getByText(/^\s*No\s*$/).first().click(); });
        const nx = page.getByRole('button', { name: /NEXT/i }).first(); if (await nx.isVisible().catch(() => false)) { await safeClick(nx, /^NEXT\b/i); setStep('gstr9', 'running', 'The portal asked "file a Nil return?" and was answered No.'); }
      }
      await page.getByText(/SYSTEM COMPUTED SUMMARY/i).first().waitFor({ timeout: 30000 });
    }, 'In Edge: in the GSTR-9 tile click PREPARE ONLINE (answer No to the NIL return question).', async () => /SYSTEM COMPUTED SUMMARY/i.test(await page.innerText('body').catch(() => '')));

    // the GSTR-9 page must be the client's and the year's before anything is saved
    const head = await page.innerText('body').catch(() => '');
    const on9 = [...new Set(head.toUpperCase().match(GSTIN_RE) || [])];
    if (want && !on9.includes(want)) { setStep('dl9', 'failed', on9.length ? 'The GSTR-9 page is of ' + on9.join(', ') + ', not ' + want + '. Nothing saved.' : 'The GSTR-9 page does not show a GSTIN, so nothing was saved. Try again, or use "My own Edge".'); JOB.status = on9.length ? 'wrong_client' : 'failed'; JOB.portalGstin = on9.join(', '); return; }
    if (/FY\s*-\s*\d{4}-\d{2}/i.test(head) && !new RegExp('FY\\s*-\\s*' + fy).test(head)) { setStep('dl9', 'failed', 'The GSTR-9 page is for another year, not ' + fy + '. Nothing saved.'); JOB.status = 'failed'; return; }
    const dls = [['dl9', /GSTR-9\s*SYSTEM COMPUTED SUMMARY/i, 'DOWNLOAD GSTR-9 SYSTEM COMPUTED SUMMARY (PDF)'], ['dl1', /DOWNLOAD\s*GSTR-1[\/\w\s-]*SUMMARY/i, 'DOWNLOAD GSTR-1/1A/IFF SUMMARY (PDF)'], ['dl3', /DOWNLOAD\s*GSTR-3B\s*SUMMARY/i, 'DOWNLOAD GSTR-3B SUMMARY (PDF)'], ['dl8a', /TABLE\s*8A\s*DOCUMENT/i, 'DOWNLOAD TABLE 8A DOCUMENT DETAILS'], ['dlhsn', /TABLE\s*12\s*OF\s*GSTR-1/i, 'DOWNLOAD TABLE 12 OF GSTR-1/GSTR-1A HSN DETAILS']];
    const later = [];
    const portalSays = async () => /try\s*(again\s*)?after|being\s*(generated|prepared)|request\s*(has\s*been\s*)?(accepted|submitted|received)|will\s*be\s*available/i.test(await page.innerText('body').catch(() => ''));
    for (const [id, re, txt] of dls) {
      if (have[id] && !q.again) { setStep(id, 'skipped', 'Already in the client folder: ' + have[id]); continue; }
      if (skip.has(id)) { setStep(id, 'skipped', 'Left out (unticked).'); continue; }
      const before = nDl();
      // files the portal prepares (8A details, HSN): one click to ask for it, then on with the rest; collected at the end
      if (id === 'dl8a' || id === 'dlhsn') {
        setStep(id, 'running');
        try {
          const btn = page.getByRole('button', { name: re }).or(page.getByRole('link', { name: re })).first();
          await btn.waitFor({ state: 'visible', timeout: 20000 }); await safeClick(btn, re);
          if (await waitFor(() => nDl() > before, 20000)) { setStep(id, 'done'); continue; }
          setStep(id, 'waiting', (await portalSays()) ? 'The portal is preparing it; the tool asks again while the rest goes on.' : 'No file yet; the tool asks again later.');
          later.push([id, re, txt]); await page.keyboard.press('Escape').catch(() => {});
          if (!/SYSTEM COMPUTED SUMMARY/i.test(await page.innerText('body').catch(() => ''))) await page.goBack().catch(() => {});
        } catch (e) { if (/Stopped|Refused/.test(e.message)) throw e; setStep(id, 'waiting', 'Button not found yet; asked again later.'); later.push([id, re, txt]); }
        continue;
      }
      await stepAuto(id, page, () => clickDownload(re), 'In Edge click ' + txt + '. The file is saved automatically.', async () => nDl() > before, 5);
    }
    // back for the prepared files, every two minutes, without holding up anything else
    const end = Date.now() + CFG.genMinutes * 60000;
    while (later.length && Date.now() < end && !JOB.cancel) {
      await nap((+process.env.G9_GEN_EVERY || 120) * 1000);
      await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
      // back on the GSTR-9 page if the portal moved away (a message page, a timeout)
      if (!/SYSTEM COMPUTED SUMMARY/i.test(await page.innerText('body').catch(() => ''))) {
        await page.goBack().catch(() => {});
        if (!/SYSTEM COMPUTED SUMMARY/i.test(await page.innerText('body').catch(() => ''))) {
          try { await gotoAnnual(page); const sel = page.locator('select').filter({ has: page.locator('option', { hasText: fy }) }).first(); await sel.selectOption({ label: fy }); await safeClick(page.getByRole('button', { name: SEARCH }).first(), SEARCH);
            await safeClick(await gstr9Tile(page, ONLINE), ONLINE);
            await page.getByText(/SYSTEM COMPUTED SUMMARY/i).first().waitFor({ timeout: 30000 }); } catch (e) { if (/Stopped|Refused/.test(e.message)) throw e; }
        }
      }
      for (const it of later.slice()) {
        const [id, re, txt] = it, before = nDl();
        if (JOB.skip === id) { JOB.skip = null; setStep(id, 'skipped'); later.splice(later.indexOf(it), 1); continue; }
        try { const btn = page.getByRole('button', { name: re }).or(page.getByRole('link', { name: re })).first(); if (await btn.isVisible({ timeout: 8000 }).catch(() => false)) { await safeClick(btn, re); if (await waitFor(() => nDl() > before, 45000)) { setStep(id, 'done'); later.splice(later.indexOf(it), 1); } } } catch (e) { if (/Stopped|Refused/.test(e.message)) throw e; }
      }
    }
    if (JOB.cancel) throw new Error('Stopped');
    later.forEach(([id, , txt]) => setStep(id, 'failed', 'The portal did not have it ready in ' + CFG.genMinutes + ' minutes. Later, in Edge: ' + txt + ' (it is sorted into the client folder by itself).'));
    if (JOB.wantJson && have.json && !q.again) setStep('json', 'skipped', 'Already in the client folder: ' + have.json);
    else if (JOB.wantJson) {
      const before = nDl();
      await stepAuto('json', page, async () => {
        await gotoAnnual(page);
        const sel = page.locator('select').filter({ has: page.locator('option', { hasText: fy }) }).first(); await sel.selectOption({ label: fy });
        await safeClick(page.getByRole('button', { name: SEARCH }).first(), SEARCH);
        await safeClick(await gstr9Tile(page, OFFLINE), OFFLINE);
        await safeClick(page.getByText(/^\s*Download\s*$/i).first(), /^Download$/i).catch(() => {});
        const gen = page.getByRole('button', { name: /GENERATE JSON FILE TO DOWNLOAD/i }).first();
        if (await gen.isVisible({ timeout: 8000 }).catch(() => false)) await safeClick(gen, /GENERATE JSON FILE TO DOWNLOAD/i);
        setStep('json', 'running', 'The portal prepares the JSON (about 20 minutes). Checking every minute; you can leave this running.');
        const end = Date.now() + CFG.jsonMinutes * 60000;
        while (Date.now() < end) {
          if (JOB.cancel || JOB.skip === 'json') break;
          const link = page.getByText(/Click here to download\s*-?\s*File\s*1/i).first();
          if (await link.isVisible().catch(() => false)) { await safeClick(link, /Click here to download/i); if (await waitFor(() => nDl() > before, 90000)) return; }
          await nap(60000); await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {}); await safeClick(page.getByText(/^\s*Download\s*$/i).first(), /^Download$/i).catch(() => {});
        }
        throw new Error('JSON not ready');
      }, 'In Edge: GSTR-9 tile > PREPARE OFFLINE > Download > GENERATE JSON FILE TO DOWNLOAD, then "Click here to download - File 1" when it appears.', async () => nDl() > before, CFG.jsonMinutes);
    } else setStep('json', 'skipped', 'Not asked for (tick "Also the GSTR-9 JSON" to get it).');
    setStep('done', 'done', JOB.files.length + ' file(s) in ' + dir + (Object.keys(have).length && !q.again ? '; ' + Object.keys(have).length + ' already there' : ''));
    JOB.status = 'done';
  } catch (e) {
    log('job error', e.message);
    JOB.status = /Stopped|you stopped/.test(e.message) ? 'stopped' : 'failed'; JOB.error = e.message;
  } finally {
    // log out however the run ended, and forget the session, so no client's login is left in this kept profile
    if (!q.keepOpen) { try { const lo = page.getByRole('link', { name: /^\s*Log\s*out\s*$/i }).or(page.getByRole('button', { name: /^\s*Log\s*out\s*$/i })).first(); if (await lo.isVisible({ timeout: 3000 }).catch(() => false)) await safeClick(lo, /^Log\s*out$/i, { timeout: 5000 }); } catch (e) {} await ctx.clearCookies().catch(() => {}); }
    JOB.finished = new Date().toISOString();
    if (!q.keepOpen) { const me = JOB; await sleep(1500); me.closing = ctx.close().catch(() => {}); await me.closing; await sleep(1000); }
  }
}

/* ======================= doctor ======================= */
async function doctor() {
  const r = { version: VERSION, node: process.version, platform: process.platform, tally: CFG.tally, clientsRoot: CFG.clientsRoot };
  r.playwright = !!playwright();
  r.edge = edgePath() || (process.platform === 'win32' ? 'not found' : 'n/a');
  try { const cs = await tallyCompanies(); r.tallyOk = true; r.companies = cs.map(c => ({ name: c.name, gstins: c.gstins })); } catch (e) { r.tallyOk = false; r.tallyError = e.message; }
  return r;
}

/* ======================= loopback server for GSTR9_Desk.html ======================= */
/* Who may call the helper. A browser writes the caller's address (Origin) itself and a web page cannot change it, so these are let in:
     - the tool's own website and a page served from this PC (Desk);
     - a page opened from a file. Its origin is "null", which any website can also get, so it must send the secret word of this
       install. It is written in key.js beside the installed page, which reads it; a website cannot read a file of this PC.
   Everything else is refused: other websites, a borrowed host name, and a plain link or picture that points here. */
const KEY_FILE = path.join(HERE, 'key.js');
let KEY = ''; try { KEY = (fs.readFileSync(KEY_FILE, 'utf8').match(/[0-9a-f]{48}/) || [''])[0]; } catch (e) {}
const makeKey = () => { if (!/^[0-9a-f]{48}$/.test(KEY)) { KEY = require('crypto').randomBytes(24).toString('hex'); try { fs.writeFileSync(KEY_FILE, "window.G9_KEY = '" + KEY + "';\n", { mode: 0o600 }); } catch (e) {} } return KEY; };
const okOrigin = o => /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(o || '') || o === 'https://g-avinash21.github.io';
const GETS = ['/status', '/doctor', '/tally/companies', '/tally/sync', '/tally/watch', '/assist/files', '/portal/job', '/portal/files'];
function refuse(req) {
  const h = req.headers, o = h.origin, p = String(req.url || '').split('?')[0];
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(h.host || '')) return 'unknown address';
  if (o && o !== 'null' && !okOrigin(o)) return 'not allowed from ' + o;
  if (req.method === 'OPTIONS') return '';
  if (!okOrigin(o)) {
    // a program on this PC (the .bat) may ask the helper to close; browsers always say where a POST comes from
    if (!o && req.method === 'POST' && p === '/quit' && !h['sec-fetch-site']) return '';
    if (h['x-g9-key'] !== makeKey()) return 'key';
  }
  if (req.method !== 'POST' && !(req.method === 'GET' && GETS.includes(p))) return 'use POST for ' + p;
  return '';
}
function send(res, code, obj) {
  const o = res.req && res.req.headers && res.req.headers.origin;
  res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': okOrigin(o) || o === 'null' ? o : 'null', 'Vary': 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, X-G9-Key', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Private-Network': 'true', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(obj));
}
const jobView = () => JOB ? { id: JOB.id, fy: JOB.fy, gstin: JOB.gstin, portalGstin: JOB.portalGstin || '', status: JOB.status, error: JOB.error || '', waiting: JOB.waiting || '', steps: JOB.steps, files: JOB.files, dir: JOB.dir, started: JOB.started, finished: JOB.finished || '' } : null;
async function handle(req, res) {
    const no = refuse(req); if (no) return send(res, 403, no === 'key' ? { error: 'Open GSTR-9 Desk with its icon on the Desktop, or use the online copy', needKey: true } : { error: no });
    if (req.method === 'OPTIONS') return send(res, 204, {});
    // loopback only, and only for pages opened from a file or from this PC
    const ra = req.socket.remoteAddress || '';
    if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ra)) return send(res, 403, { error: 'loopback only' });
    const u = new URL(req.url, 'http://127.0.0.1');
    let body = {};
    if (req.method === 'POST') { body = await new Promise(r => { let s = ''; req.on('data', c => { s += c; if (s.length > (String(req.url).startsWith('/backup/save') ? 1e8 : 1e6)) req.destroy(); }); req.on('end', () => { try { r(JSON.parse(s || '{}')); } catch (e) { r({}); } }); }); }
    try {
      switch (u.pathname) {
        case '/status': return send(res, 200, { app: 'GSTR-9 Desk Auto', version: VERSION, proto: PROTO, configError: CFG_ERR, job: jobView(), tally: CFG.tally, clientsRoot: CFG.clientsRoot, oldFolders: oldFolders().length, playwright: !!playwright(), edge: !!edgePath() || process.platform !== 'win32' });
        case '/doctor': return send(res, 200, await doctor());
        case '/tally/companies': {
          if (SYNC.running) return send(res, 409, { error: 'Tally is being read. The company list can be asked for when that is done.' });
          const cos = await tallyCompanies();
          // Tally company names carry the year and odd spellings ("Sharma Traders 2025-2026"): show the trade name on the
          // returns when it is known for that GSTIN, else the Tally name without the year
          cos.forEach(c => { const g = (c.gstins || [])[0]; if ((c.gstins || []).length === 1) learnName(g, c.label || c.name, false);
            const now = /^The company open in Tally now/i.test(c.label || ''), nice = (g && NAMES[g] && !NAMES[g].weak && NAMES[g].name) || cleanCo(c.label || c.name);
            c.tallyName = cleanCo(c.label || c.name); c.label = nice ? nice + (now ? ' · open in Tally now' : '') : 'The company open in Tally now'; });
          return send(res, 200, { companies: cos });
        }
        case '/backup/save': try { return send(res, 200, saveBackup(body || {})); } catch (e) { return send(res, 400, { error: e.message }); }
        case '/clients/name': learnName(body && body.gstin, body && body.name, true); if (body && body.gstin && body.fy) markActive(body.gstin, String(body.fy)); try { sortDownloads(); } catch (e) {} return send(res, 200, { ok: true, folder: body && isGstin(String(body.gstin || '').toUpperCase()) && /^\d{4}-\d{2}$/.test(body.fy || '') ? dirOf(body.gstin, String(body.fy)) : '' });
        case '/tally/sync': {
          if (req.method === 'GET') return send(res, 200, { running: SYNC.running, stage: SYNC.stage, detail: SYNC.detail, step: SYNC.step, steps: SYNC.steps, secs: SYNC.since ? Math.round((Date.now() - SYNC.since) / 1000) : 0, stageSecs: SYNC.at ? Math.round((Date.now() - SYNC.at) / 1000) : 0, result: SYNC.running ? null : SYNC.result, error: SYNC.running ? '' : SYNC.error });
          if (SYNC.running) return send(res, 409, { error: 'Tally is already being read. Wait for it, or stop it first.' });
          Object.assign(SYNC, { running: true, cancel: false, result: null, error: '', since: Date.now(), step: 0, steps: 0 }); prog('start', 'Starting');
          tallySync(body).then(r => { SYNC.result = r; }).catch(e => { SYNC.error = e.message; log('tally sync', e.message); }).finally(() => { SYNC.running = false; });
          return send(res, 200, { started: true });
        }
        case '/tally/sync/stop': SYNC.cancel = true; return send(res, 200, { stopping: SYNC.running });
        case '/tally/watch': {
          // newest Tally export (Excel / XML) saved into the client folder after "since"
          const dir = u.searchParams.get('dir') || '', since = +u.searchParams.get('since') || 0;
          if (!dir || !ownFolder(dir)) return send(res, 400, { error: 'folder outside the clients folder' });
          const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(n => /\.(xlsx|xls|xml)$/i.test(n) && !/^~\$/.test(n)).map(n => ({ n, t: fs.statSync(path.join(dir, n)).mtimeMs })).filter(x => x.t >= since - 2000).sort((a, b) => b.t - a.t) : [];
          if (!files.length) return send(res, 200, { files: [] });
          await sleep(800); // let Tally finish writing
          return send(res, 200, { files: files.slice(0, 10).map(f => ({ name: f.n, b64: fs.readFileSync(path.join(dir, f.n)).toString('base64') })) });
        }
        case '/open-folder': {
          const dir = (body && body.dir) || '';
          if (dir && ownFolder(dir) && process.platform === 'win32') require('child_process').spawn('explorer', [dir], { detached: true, stdio: 'ignore' }).unref();
          return send(res, 200, { ok: true });
        }
        case '/assist/start': {
          // the person's own Edge, not controlled by anything: open the portal, then pick up what they download
          const fy = String((body && body.fy) || ''), want = String((body && body.gstin) || '').toUpperCase();
          const dir = clientDir((body && body.name) || want, want, fy);
          const dl = DL_DIR;
          ASSIST = { since: Date.now(), dl, dir, files: [], gstin: want, fy };
          if (process.platform === 'win32' && !(body && body.check)) require('child_process').spawn('cmd', ['/c', 'start', '', 'msedge', CFG.portal.login], { detached: true, stdio: 'ignore' }).unref();
          log('assist: watching', dl, 'into', dir);
          return send(res, 200, { ok: true, dl, dir });
        }
        case '/assist/files': {
          if (!ASSIST) return send(res, 200, { files: [] });
          // portal files named with a GSTIN are already sorted into the client's folder (also those downloaded before the run)
          try { SEEN_FAST(); sortDownloads(); } catch (e) {}
          try { for (const n of fs.readdirSync(ASSIST.dir)) if (/\.(pdf|xlsx|xls|zip|json)$/i.test(n) && !/^Tally_/i.test(n) && !ASSIST.files.includes(n)) { ASSIST.files.push(n); log('assist: in the folder', n); } } catch (e) {}
          // GST portal downloads made since the start: PDFs, Excel, zip, JSON (each one is checked by GSTR-9 Desk for client and year)
          const fresh = fs.existsSync(ASSIST.dl) ? fs.readdirSync(ASSIST.dl).filter(n => /\.(pdf|xlsx|xls|zip|json)$/i.test(n) && !/\.crdownload$|^~\$/i.test(n) && /GSTR|8A|HSN|table.?12|^(R9|RET)/i.test(n) && !/\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]/i.test(n)).flatMap(n => { try { return [{ n, t: fs.statSync(path.join(ASSIST.dl, n)).mtimeMs }]; } catch (e) { return []; } }).filter(x => x.t >= ASSIST.since - 2000) : [];
          for (const f of fresh) { if (!ASSIST.files.includes(f.n)) { try { fs.copyFileSync(path.join(ASSIST.dl, f.n), path.join(ASSIST.dir, f.n)); ASSIST.files.push(f.n); log('assist: picked', f.n); } catch (e) {} } }
          ASSIST.files = ASSIST.files.filter(n => fs.existsSync(path.join(ASSIST.dir, n))); // one taken away meanwhile is simply left out
          return send(res, 200, { dir: ASSIST.dir, files: ASSIST.files.map(n => ({ name: n, b64: fs.readFileSync(path.join(ASSIST.dir, n)).toString('base64') })) });
        }
        case '/folders/pick': try { const d = await pickRoot(); return send(res, 200, d ? { root: setRoot(d) } : { root: CFG.clientsRoot, same: true }); } catch (e) { return send(res, 400, { error: e.message }); }
        case '/folders/open': fs.mkdirSync(CFG.clientsRoot, { recursive: true }); if (process.platform === 'win32') require('child_process').spawn('explorer', [CFG.clientsRoot], { detached: true, stdio: 'ignore' }).unref(); return send(res, 200, { ok: true });
        case '/folders/tidy': return send(res, 200, tidyOld());
        case '/config': {
          // the Annual Computation report's internal name, as Tally shows it in Developer mode (tooltip on the report)
          const name = String((body && body.annualReportId) || '').trim().slice(0, 80);
          if (!/^[\w .\-&()]+$/.test(name)) return send(res, 400, { error: 'Type the report name as Tally shows it' });
          CFG.annualReportId = name; saveConfig({ annualReportId: name }); log('annualReportId set to', name);
          return send(res, 200, { ok: true, annualReportId: name });
        }
        case '/portal/start':
          if (JOB && JOB.status === 'running') return send(res, 409, { error: 'A portal run is already going', job: jobView() });
          runPortal(body).catch(e => { log('portal', e.message); if (JOB) { JOB.status = 'failed'; JOB.error = e.message; } });
          await sleep(300); return send(res, 200, { started: true, job: jobView() });
        case '/quit': send(res, 200, { ok: true }); log('closing: asked to stop'); setTimeout(() => process.exit(0), 300); return;
        case '/portal/have': { const g = String((body && body.gstin) || '').toUpperCase(), fy = (body && body.fy) || ''; return send(res, 200, { have: portalHave(clientDir((body && body.name) || g, g, fy), g, fy) }); }
        case '/portal/job': return send(res, 200, { job: jobView() });
        case '/portal/login-extra': { const L = JOB && JOB.login; if (!L || !JOB.steps.some(x => x.id === 'login' && x.status === 'needs_you')) return send(res, 409, { error: 'No login is waiting' }); if (L.extra >= L.max) return send(res, 409, { error: 'No more time can be added', job: jobView() }); L.extra++; L.deadline = Math.max(L.deadline, Date.now()) + 60000; const st = JOB.steps.find(x => x.id === 'login'); st.deadline = new Date(L.deadline).toISOString(); st.extra = L.extra; st.maxExtra = L.max; return send(res, 200, { job: jobView() }); }
        case '/portal/skip': if (JOB) JOB.skip = body.step || JOB.waiting; return send(res, 200, { job: jobView() });
        case '/portal/stop': if (JOB) { JOB.cancel = true; if (JOB.ctx) JOB.ctx.close().catch(() => {}); } return send(res, 200, { job: jobView() });
        case '/portal/files': {
          if (!JOB) return send(res, 404, { error: 'no job' });
          const files = [...new Set(JOB.files.concat(JOB.have || [], folderExtra(JOB.dir, JOB.gstin, JOB.files.concat(JOB.have || []), JOB.fy)))].filter(n => fs.existsSync(path.join(JOB.dir, n))).map(n => ({ name: n, b64: fs.readFileSync(path.join(JOB.dir, n)).toString('base64') }));
          return send(res, 200, { files, dir: JOB.dir });
        }
        default: return send(res, 404, { error: 'unknown ' + u.pathname });
      }
    } catch (e) { log('error', u.pathname, e.message); return send(res, 500, { error: e.message }); }
}
function serve() {
  makeKey(); const srv = http.createServer(handle);
  srv.listen(CFG.port, '127.0.0.1', () => {
    log('GSTR-9 Desk Auto ' + VERSION + ' listening on http://127.0.0.1:' + CFG.port + ' (this PC only). Keep this window open; GSTR-9 Desk finds it by itself.');
    log('Client files are saved under ' + CFG.clientsRoot);
  });
  srv.on('error', e => { log(e.code === 'EADDRINUSE' ? 'Already running (port ' + CFG.port + ' in use). Close the other window or just use it.' : e.message); process.exit(1); });
}

// Headless read: no screen, no clicks. node auto.cjs fetch 2025-26 [company words...]
// Reads every company Tally has loaded (or those matching the words), one after another, and saves each Annual Computation
// in the client folder (same place the app reads from). Drop those files in GSTR-9 Desk, or send them for analysis.
async function fetchAll() {
  const fy = process.argv[3] || '', want = process.argv.slice(4).map(x => x.toLowerCase());
  if (!/^\d{4}-\d{2}$/.test(fy)) { console.log('Usage: node auto.cjs fetch 2025-26 [part of company name ...]'); return; }
  const out = [], t0 = Date.now();
  let cos = []; try { cos = await tallyCompanies(); } catch (e) { console.log('Tally not reachable: ' + e.message); return; }
  const named = cos.filter(c => c.name !== CURRENT); if (named.length) cos = named; // the open company is in the list by its own name too
  cos = cos.filter(c => !want.length || want.some(w => String(c.label || c.name).toLowerCase().includes(w)));
  console.log(cos.length + ' company(ies) to read for FY ' + fy);
  for (const c of cos) {
    const gs = (c.gstins && c.gstins.length) ? c.gstins : [''];
    for (const g of gs) {
      const nm = cleanCo(c.label || c.name);
      try {
        Object.assign(SYNC, { running: true, cancel: false, result: null, error: '', since: Date.now(), step: 0, steps: 0 });
        const r = await tallySync({ company: c.name, fy, gstin: g, name: nm });
        out.push(nm + ' ' + (r.gstin || g) + ': ' + (r.needExport ? 'this Tally needs one manual export into ' + r.dir : 'saved in ' + r.dir));
      } catch (e) { out.push(nm + ' ' + g + ': FAILED - ' + e.message); }
      SYNC.running = false; console.log(out[out.length - 1]);
      await sleep(3000);
    }
  }
  const rep = path.join(CFG.clientsRoot, 'Tally_Fetch_Report.txt');
  try { fs.mkdirSync(CFG.clientsRoot, { recursive: true }); fs.writeFileSync(rep, new Date().toLocaleString('en-IN') + ' FY ' + fy + '\n' + out.join('\n') + '\n'); console.log('Report: ' + rep + ' (' + Math.round((Date.now() - t0) / 1000) + ' s)'); } catch (e) {}
}

/* ---- speedtest: times this PC's Tally on one week, three ways, and checks they give the same vouchers ----
   Run:  "GSTR-9 Desk Auto.bat" speedtest   (optional: a company name, then a from date like 20250401). Read-only. */
function tdlReportAll(from, to, company) {
  const nn = i => String(i).padStart(2, '0'), T = VCH_TABLES, parts = [['V', T.vch], ['L', T.led], ['I', T.inv]];
  let x = '<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Data</TYPE><ID>G9DeskReport</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>XML (Data Interchange)</SVEXPORTFORMAT>' + tPeriod(from, to) + (company ? '<SVCURRENTCOMPANY>' + xesc(company) + '</SVCURRENTCOMPANY>' : '') + '</STATICVARIABLES><TDL><TDLMESSAGE><REPORT NAME="G9DeskReport"><FORMS>G9Form</FORMS></REPORT><FORM NAME="G9Form"><PARTS>G9PartV</PARTS></FORM>';
  x += '<PART NAME="G9PartV"><LINES>G9LineV</LINES><REPEAT>G9LineV : G9Coll</REPEAT><SCROLLED>Vertical</SCROLLED></PART>';
  x += '<PART NAME="G9PartL"><LINES>G9LineL</LINES><REPEAT>G9LineL : AllLedgerEntries</REPEAT><SCROLLED>Vertical</SCROLLED></PART>';
  x += '<PART NAME="G9PartI"><LINES>G9LineI</LINES><REPEAT>G9LineI : AllInventoryEntries</REPEAT><SCROLLED>Vertical</SCROLLED></PART>';
  x += '<LINE NAME="G9LineV"><FIELDS>' + ['G9FV00'].concat(T.vch.fields.map((f, i) => 'G9FV' + nn(i + 1))).join(',') + '</FIELDS><EXPLODE>G9PartL</EXPLODE><EXPLODE>G9PartI</EXPLODE></LINE>';
  parts.slice(1).forEach(([k, t]) => { x += '<LINE NAME="G9Line' + k + '"><FIELDS>' + ['G9F' + k + '00'].concat(t.fields.map((f, i) => 'G9F' + k + nn(i + 1))).join(',') + '</FIELDS></LINE>'; });
  parts.forEach(([k, t]) => {
    x += '<FIELD NAME="G9F' + k + '00"><SET>"' + k + '"</SET><XMLTAG>F01</XMLTAG></FIELD>';
    t.fields.forEach(([f, type, opt], i) => { x += '<FIELD NAME="G9F' + k + nn(i + 1) + '"><SET>' + xesc(tdlSet(f, type, opt >= 3)) + '</SET><XMLTAG>F' + nn(i + 2) + '</XMLTAG></FIELD>'; });
  });
  x += '<COLLECTION NAME="G9Coll"><TYPE>Voucher</TYPE><FETCH>' + T.vch.fetch + ',AllLedgerEntries,AllInventoryEntries</FETCH><FILTER>' + VCH_FILTERS.map((f, i) => 'G9Flt' + nn(i + 1)).join(',') + '</FILTER></COLLECTION>';
  VCH_FILTERS.forEach((f, i) => { x += '<SYSTEM TYPE="Formulae" NAME="G9Flt' + nn(i + 1) + '">' + xesc(f) + '</SYSTEM>'; });
  return x + '</TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>';
}
async function speedtest(company, from) {
  const out = [], say = (...a) => { const l = a.join(' '); console.log(l); out.push(l); };
  const f8 = z => z.getFullYear() + String(z.getMonth() + 1).padStart(2, '0') + String(z.getDate()).padStart(2, '0');
  from = from || '20250401'; const d = new Date(+from.slice(0, 4), +from.slice(4, 6) - 1, +from.slice(6) + 6), to = f8(d);
  say('GSTR-9 Desk Auto ' + VERSION + ' speed test of Tally ' + CFG.tally + '. Company: ' + (company || '(the one open in Tally)') + '. Week ' + from + ' to ' + to);
  const run = async (label, xml) => {
    const t0 = Date.now();
    try { const x = await tallyPost(xml, 100000); const ms = Date.now() - t0; say(label.padEnd(44), String(ms).padStart(7) + ' ms', String(x.length).padStart(9) + ' bytes'); return { x, ms }; }
    catch (e) { say(label.padEnd(44), 'FAILED after ' + (Date.now() - t0) + ' ms: ' + e.message.slice(0, 120)); return null; }
  };
  const mk = (t, dropOpt, filt) => tdlReport(Object.assign({}, t, filt === false ? { filters: [] } : {}), from, to, company, dropOpt);
  const a = await run('1 vouchers, date only, no filter', tdlReport({ route: 'Voucher', fetch: '', filters: [], fields: [['Guid', 'text'], ['Date', 'date']] }, from, to, company, 0));
  if (a) say('   rows:', tdlRows(a.x, 2).length);
  const b = await run('2 vouchers as the helper reads them (1.9.2)', mk(VCH_TABLES.vch, 3));
  const nb = b && !tdlError(b.x) ? tdlRows(b.x, VCH_TABLES.vch.fields.length).length : null; if (b) say('   rows:', nb, tdlError(b.x) ? ' (Tally refused: ' + tag(b.x, 'LINEERROR') + ')' : '');
  const l = await run('3 ledger lines, separate request (1.9.2)', mk(VCH_TABLES.led, 3));
  const nl = l && !tdlError(l.x) ? tdlRows(l.x, VCH_TABLES.led.fields.length).length : null; if (l) say('   rows:', nl);
  const i = await run('4 stock lines, separate request (1.9.2)', mk(VCH_TABLES.inv, 3));
  const ni = i && !tdlError(i.x) ? tdlRows(i.x, VCH_TABLES.inv.fields.length).length : null; if (i) say('   rows:', ni);
  const o = await run('5 ONE request for all three (experimental)', tdlReportAll(from, to, company));
  if (o) {
    if (tdlError(o.x)) say('   Tally refused it:', tag(o.x, 'LINEERROR') || 'no rows');
    else { const r = tdlRows(o.x, 14), c = k => r.filter(z => z[0] === k).length; say('   rows: vouchers', c('V'), ' ledger lines', c('L'), ' stock lines', c('I'));
      const ok = c('V') === nb && c('L') === nl && c('I') === ni; say('   same counts as 2+3+4 :', ok ? 'YES' : 'NO (do not use the one-request method)'); }
  }
  const sep = [b, l, i].every(Boolean) ? b.ms + l.ms + i.ms : null;
  say(sep !== null && o ? 'Separate requests total ' + sep + ' ms; one request ' + o.ms + ' ms' : 'Some tests failed: see above');
  try { const f = path.join(LOGDIR, 'speedtest.txt'); fs.writeFileSync(f, out.join('\n')); say('Saved: ' + f); } catch (e) {}
}
/* ---- datecheck: one day's vouchers (date, type, number only), asked twice: with a typed date and with a plain date ----
   Run:  "GSTR-9 Desk Auto.bat" datecheck 20250410   Read-only, two very small requests. No party name or amount is read. */
async function datecheck(day, company) {
  const out = [], say = (...a) => { const l = a.join(' '); console.log(l); out.push(l); };
  day = d8(day || '20250410'); tDate(day);
  say('GSTR-9 Desk Auto ' + VERSION + ' date check, ' + tDate(day) + ', company: ' + (company || 'the one open in Tally'));
  const T = { route: 'Voucher', fetch: '', filters: [], fields: [['Guid', 'text'], ['Date', 'date']] }, typed = tdlReport(T, day, day, company, 0), res = {};
  const plain = typed.replace(tPeriod(day, day), '<SVFROMDATE>' + day + '</SVFROMDATE><SVTODATE>' + day + '</SVTODATE>');
  for (const [k, x] of [['typed', typed], ['plain', plain]]) {
    const t0 = Date.now();
    try { const a = await tallyPost(x, 60000), rows = tdlError(a) ? null : tdlRows(a, 2); if (!rows) { say(k + ' date: Tally refused it: ' + (tag(a, 'LINEERROR') || 'no rows')); continue; }
      const st = { kept: 0, dropped: 0 }; inPeriod(rows, 1, day, day, st); res[k] = st; const ds = rows.map(r => r[1]).filter(Boolean).sort();
      say(k + ' date: ' + st.kept + ' vouchers of that day, ' + st.dropped + ' of other days' + (st.dropped ? ' (' + ds[0] + ' to ' + ds[ds.length - 1] + ')' : '') + ', ' + (Date.now() - t0) + ' ms'); }
    catch (e) { say(k + ' date: ' + e.message.slice(0, 160)); break; } // a slow answer: Tally is not asked again
  }
  if (res.typed) say(res.typed.dropped ? 'RESULT: Tally did not follow the typed date either. Send this to Claude.' : !res.typed.kept ? 'RESULT: no voucher on that day. Try a day that has sales.' : 'RESULT: the typed date works.' + (res.plain && (res.plain.dropped || res.plain.kept !== res.typed.kept) ? ' The plain date does not.' : res.plain ? ' The plain date also worked this time.' : ''));
  try { const f = path.join(LOGDIR, 'datecheck.txt'); fs.writeFileSync(f, out.join('\n')); say('Saved: ' + f); } catch (e) {}
}
const cmd = require.main === module ? (process.argv[2] || 'serve') : 'none';
if (cmd === 'speedtest') speedtest(process.argv[3] || '', process.argv[4] || '').then(() => process.exit(0)).catch(e => { console.log('speedtest stopped: ' + e.message); process.exit(1); });
else if (cmd === 'datecheck') datecheck(process.argv[3] || '', process.argv[4] || '').then(() => process.exit(0)).catch(e => { console.log('datecheck stopped: ' + e.message); process.exit(1); });
else if (cmd === 'doctor') doctor().then(r => { console.log(JSON.stringify(r, null, 2)); });
else if (cmd === 'serve') serve();
else if (cmd === 'fetch') fetchAll().then(() => process.exit(0));
else if (cmd !== 'none') console.log('Usage: node auto.cjs serve | doctor | datecheck 20250410');
module.exports = { saveBackup, amt, masters, gstOf, handle, refuse, makeKey, okClick, problems, returnYearsOf, folderName, portalHave, cleanCo, tallyPost, tallyBooks, tallySalesLedgers, tallyExpenseLedgers, tallyLedgerSetup, SYNC, CFG, tallySync, tallyCompanies, runPortal, BLOCK, tDate, tPeriod, inPeriod, tdlReport, tdlReportAll, topGroup, tallyVouchers, tallyTieOut, tallyNext, datecheck, portalFile, returnYearOf, markActive, sortDownloads, clientDir, folderExtra, tidyOld, oldFolders, setRoot, learnName, ownFolder };
