"""One-time: turn a Tally item export (Item Name, HSN/SAC) into master rows. Usage: python tools/make_seed.py file.xls out.csv "source label" """
import os, sys, csv
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from hsn_feeder import clean_hsn
src, out, label = sys.argv[1], sys.argv[2], sys.argv[3]
if src.lower().endswith('.xls'):
    import xlrd; s = xlrd.open_workbook(src).sheet_by_index(0); rows = [s.row_values(i) for i in range(1, s.nrows)]
else:
    import openpyxl; rows = [list(r) for r in openpyxl.load_workbook(src, data_only=True).active.iter_rows(min_row=2, values_only=True)]
seen = set(); n = bad = 0
with open(out, 'w', newline='', encoding='utf8') as f:
    w = csv.writer(f); w.writerow(['item', 'hsn', 'source'])
    for r in rows:
        if not r or not r[0] or r[1] in ('', None): continue
        h, why = clean_hsn(r[1])
        if not h: bad += 1; continue
        k = (str(r[0]).strip().lower(), h)
        if k in seen: continue
        seen.add(k); w.writerow([str(r[0]).strip(), h, label]); n += 1
print(n, 'rows written;', bad, 'rows skipped (blank/invalid HSN)')
