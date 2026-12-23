/* A made-up Tally for the tests: made-up company, no client data. Like TallyPrime 6.2 on real books, it follows the period only
   when the date is typed; for a plain date it answers for the period "on its screen". */
const http = require('http');
const MON = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
const GROUPS = [['Sales Accounts', 'P', 1], ['Purchase Accounts', 'P', 1], ['Current Liabilities', 'P', 1], ['Duties & Taxes', 'Current Liabilities', 1], ['Current Assets', 'P', 1], ['Sundry Debtors', 'Current Assets', 1], ['Sundry Creditors', 'Current Liabilities', 1], ['Input GST', 'Duties & Taxes'], ['Local Sales', 'Sales Accounts'], ['Shops', 'Sundry Debtors']];
const LED = { 'GST Sales @ 5%': 'Local Sales', 'Sales Exemted': 'Sales Accounts', 'Rice Sales': 'Local Sales', 'IGST Purchase @ 18%': 'Purchase Accounts', 'CGST 2.5%': 'Duties & Taxes', 'SGST 2.5%': 'Duties & Taxes', 'Input IGST 18%': 'Input GST', 'Shop A': 'Shops', 'Mill B': 'Sundry Creditors', Cash: 'Current Assets' };
const V = (g, d, t, no, party, led, x) => Object.assign({ g, d, t, no, party, led, k: { Sales: 'S', Purchase: 'P', 'Credit Note': 'C', 'Debit Note': 'D' }[t] || 'O' }, x);
// amounts: credit +, debit -
const BOOK = [
  V('g1', '20250410', 'Sales', '1', 'Shop A', [['Shop A', -1050], ['GST Sales @ 5%', 1000], ['CGST 2.5%', 25], ['SGST 2.5%', 25]]),
  V('g2', '20250512', 'Purchase', '1', 'Mill B', [['Mill B', 2360], ['IGST Purchase @ 18%', -2000], ['Input IGST 18%', -360]]),
  V('g3', '20250620', 'Credit Note', '1', 'Shop A', [['Shop A', 105], ['GST Sales @ 5%', -100], ['CGST 2.5%', -2.5], ['SGST 2.5%', -2.5]]),
  V('g4', '20250705', 'Journal', '7', '', [['GST Sales @ 5%', 300], ['Cash', -300]]),
  V('g5', '20260331', 'Sales', '2', 'Shop A', [['Shop A', -500], ['Rice Sales', 500]]),
  V('g6', '20260402', 'Sales', '1', 'Shop A', [['Shop A', -2100], ['GST Sales @ 5%', 2000], ['CGST 2.5%', 50], ['SGST 2.5%', 50]]) // next year, same type and number as g1
];
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const parentOf = n => { const g = GROUPS.find(x => x[0] === n); return g ? g[1] : ''; };
const topOf = n => { while (parentOf(n) !== 'P') n = parentOf(n); return n; };
function start(opt) {
  opt = Object.assign({ screen: ['20250401', '20260331'], followTyped: true, book: BOOK }, opt); const log = [];
  const srv = http.createServer((q, res) => { let b = ''; q.on('data', c => b += c); q.on('end', () => {
    log.push(b);
    const typed = k => { const m = b.match(new RegExp('<' + k + ' TYPE="Date">(\\d+)-(\\w{3})-(\\d{4})<')); return m && opt.followTyped ? m[3] + MON[m[2].toLowerCase()] + m[1].padStart(2, '0') : null; };
    const from = typed('SVFROMDATE') || opt.screen[0], to = typed('SVTODATE') || opt.screen[1], inP = opt.book.filter(v => v.d >= from && v.d <= to);
    let out = '<ENVELOPE></ENVELOPE>';
    if (/<TYPE>Group</.test(b)) { const bal = {}; inP.forEach(v => v.led.forEach(([n, a]) => { let g = LED[n]; while (g && g !== 'P') { bal[g] = (bal[g] || 0) + a; g = parentOf(g); } }));
      out = '<ENVELOPE>' + GROUPS.map(([n, p, r]) => '<GROUP NAME="' + esc(n) + '" RESERVEDNAME="' + (r ? esc(n) : '') + '"><PARENT TYPE="String">' + (p === 'P' ? '&#4; Primary' : esc(p)) + '</PARENT><CLOSINGBALANCE TYPE="Amount">' + (bal[n] || 0).toFixed(2) + '</CLOSINGBALANCE></GROUP>').join('') + '</ENVELOPE>'; }
    else if (/<ID>G9DeskReport</.test(b)) {
      const F = [...b.matchAll(/<FIELD NAME="G9F(\d\d)"><SET>([\s\S]*?)<\/SET>/g)].map(m => m[2]), coll = (b.match(/NAME="G9Coll"><TYPE>(\w+)/) || [])[1];
      const four = /G9Flt03">\(/.test(b), other = /G9Flt03">NOT /.test(b), rows = [];
      const row = vals => rows.push(vals.map((v, i) => { const k = String(i + 1).padStart(2, '0'); return '<F' + k + '>' + esc(v) + '</F' + k + '>'; }).join(''));
      if (coll === 'Ledger') Object.keys(LED).forEach(n => row(F.map(f => f === '$Name' ? n : f === '$Parent' ? LED[n] : /_PrimaryGroup/.test(f) ? 'Primary' : '')));
      else inP.filter(v => four ? v.k !== 'O' : other ? v.k === 'O' : true).forEach(v => { const val = (f, l) => /\$Guid/.test(f) ? v.g : /PyrlYYYYMMDDFormat:\$Date/.test(f) ? v.d.replace(/(....)(..)(..)/, '$1-$2-$3') : f === '$VoucherTypeName' ? v.t : f === '$VoucherNumber' ? v.no : f === '$PartyLedgerName' ? v.party : /then "S" else/.test(f) || /then &quot;S/.test(f) ? v.k : l && f === '$LedgerName' ? l[0] : l && /\$Amount/.test(f) ? l[1] : '';
        if (/InventoryEntries/.test(b)) return; if (/AllLedgerEntries/.test(b)) v.led.forEach(l => row(F.map(f => val(f, l)))); else row(F.map(f => val(f))); });
      out = '<ENVELOPE>' + rows.join('') + '</ENVELOPE>';
    }
    res.end(out); }); });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ url: 'http://127.0.0.1:' + srv.address().port, log, opt, close: () => srv.close() })));
}
module.exports = { start, BOOK };
