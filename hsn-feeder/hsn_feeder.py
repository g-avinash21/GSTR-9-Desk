#!/usr/bin/env python3
"""HSN Auto Feeder - suggests an HSN code for an item name by learning from YOUR OWN past item/HSN lists.
Offline. Nothing is sent anywhere. It never invents a code: it only reuses codes found in your data,
and leaves the cell blank when it is not sure. Every suggestion must be checked by a person."""
import sys, os, re, csv, glob, argparse, collections
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, 'data')
CONFIRMED = os.path.join(DATA, 'my_confirmed.csv')   # codes YOU have confirmed (highest trust)
SUGGEST_AT, CHECK_AT = 0.75, 0.50                    # confidence thresholds, tuned with `test`

SYN = {'chilly': 'chilli', 'chili': 'chilli', 'chilies': 'chilli', 'chillies': 'chilli', 'mirchi': 'chilli', 'mirch': 'chilli',
       'pwdr': 'powder', 'pdr': 'powder', 'pwd': 'powder', 'inst': 'instant', 'rte': 'ready', 'rtd': 'ready',
       'sambhar': 'sambar', 'puliyogara': 'puliyogare', 'vangibhath': 'vangibath', 'bisibelebath': 'bisibele'}
PACK = re.compile(r'\b\d+(\.\d+)?\s*(x|kg|gms?|g|ml|ltrs?|l|pcs?|pc|mrp|rs|nos?|ps)?\b|\bmrp\b|\brs\b|/-|\bpp jar\b|\bsheet\b|\bfree\b|\bpack\b|\bportion\b|\bcar\b|\bbag\b', re.I)

def norm(name):
    s = str(name).lower().replace('&', ' and ')
    s = PACK.sub(' ', s)
    s = re.sub(r'[^a-z ]+', ' ', s)
    return ' '.join(SYN.get(w, w) for w in s.split() if w != 'spice')

def clean_hsn(v):
    """Return (code, reason). Fixes lost leading zeros (Excel); rejects impossible codes."""
    s = re.sub(r'\.0+$', '', str(v).strip())
    s = re.sub(r'\D', '', s)
    if not s or set(s) == {'0'}: return None, 'blank or zero'
    if len(s) in (3, 5, 7) and not s.startswith('99'): s = '0' + s
    if len(s) not in (4, 6, 8): return None, 'not 4/6/8 digits'
    if not ('01' <= s[:2] <= '99') or s[:2] == '77': return None, 'chapter does not exist'
    return s, ''

def load_guards():
    g = []
    p = os.path.join(DATA, 'guards.csv')
    if os.path.exists(p):
        for r in csv.DictReader(open(p, encoding='utf8')):
            g.append((re.compile(r['pattern'], re.I), set(r['allowed_chapters'].split()), r['note']))
    return g

def guard_issue(item, hsn, guards):
    n = norm(item)
    for pat, ok, note in guards:
        if pat.search(n) and hsn[:2] not in ok:
            return f'name looks like {note}, but chapter {hsn[:2]} is not one of {" ".join(sorted(ok))}'
    return ''

def is_verified(src):
    return bool(re.search(r'invoice|confirmed', src or '', re.I))

def rows_of(f):
    """Rows of a data file. Excel's 'CSV UTF-8' puts a mark before the first heading, so utf-8-sig is used."""
    with open(f, encoding='utf-8-sig', newline='') as h: d = list(csv.DictReader(h))
    if d and not {'item', 'hsn'} <= {str(k).strip().lower() for k in d[0] if k}: raise SystemExit(f'{os.path.basename(f)}: the first row must have the headings item and hsn.')
    return d

def load_master(skip_flagged=True):
    raw = []
    for f in sorted(glob.glob(os.path.join(DATA, '*.csv'))):
        if os.path.basename(f) == 'guards.csv': continue
        trust = 1.0 if os.path.abspath(f) == os.path.abspath(CONFIRMED) else 0.9
        for r in rows_of(f):
            h, why = clean_hsn(r.get('hsn', ''))
            if h and r.get('item'):
                src = r.get('source') or os.path.basename(f)
                raw.append({'item': r['item'].strip(), 'n': norm(r['item']), 'hsn': h, 'src': src, 'w': trust if is_verified(src) else 0.5, 'ok': is_verified(src)})
    if not skip_flagged: return raw
    g = load_guards(); ch = collections.Counter(r['hsn'][:2] for r in raw)
    # lines that look like typing mistakes are kept out of learning (they are listed by `audit`)
    return [r for r in raw if r['ok'] or (not guard_issue(r['item'], r['hsn'], g) and ch[r['hsn'][:2]] > max(1, 0.01 * len(raw)))]

class Model:
    def __init__(self, rows, guards):
        if not rows:
            # the repository ships no item lists (they came from client files); the user adds their own to data/
            raise SystemExit('No item list in data/ yet. Add a CSV with columns item,hsn,source (for example from your own '
                             'invoices, or `python hsn_feeder.py learn confirmed.csv`), then run again.')
        from sklearn.feature_extraction.text import TfidfVectorizer
        self.rows, self.guards = rows, guards
        self.vec = TfidfVectorizer(analyzer='char_wb', ngram_range=(2, 5), sublinear_tf=True)
        self.X = self.vec.fit_transform([r['n'] for r in rows])
        self.byname = collections.defaultdict(set)
        for r in rows: self.byname[r['n']].add(r['hsn'])

    def _vote(self, cand, level):
        tot = collections.Counter()
        for sim, r in cand: tot[r['hsn'][:level]] += (sim ** 6) * r['w']
        code, w = tot.most_common(1)[0]
        return code, w / sum(tot.values())

    def predict(self, item, exclude=None):
        n = norm(item)
        out = {'item': item, 'hsn': '', 'hsn6': '', 'level': '', 'confidence': 0.0, 'status': 'BLANK', 'basis': '', 'warning': ''}
        if not n: out['warning'] = 'empty name'; return out
        if n in self.byname and n != exclude:
            codes = self.byname[n]
            if len(codes) == 1:
                h = next(iter(codes)); r = next(x for x in self.rows if x['n'] == n)
                out.update(hsn=h, hsn6=h[:6], level=len(h), confidence=1.0, status='EXACT', basis=f'same item in {r["src"]}')
                w = guard_issue(item, h, self.guards)
                if w: out['warning'] = w; out['status'] = 'CHECK'
                elif not r['ok']: out['status'] = 'CHECK'; out['warning'] = 'from an old list that was never checked against a supplier invoice'
                return out
            out['warning'] = 'same item has different codes in your data: ' + ', '.join(sorted(codes)); return out
        sims = (self.vec.transform([n]) @ self.X.T).toarray()[0]
        order = sims.argsort()[::-1][:8]
        cand = [(sims[i], self.rows[i]) for i in order if sims[i] >= 0.35 and self.rows[i]['n'] != exclude]
        if not cand: return out
        best_sim = cand[0][0]
        for level in (8, 6, 4):
            usable = [(s, r) for s, r in cand if len(r['hsn']) >= level]
            if not usable: continue
            code, share = self._vote(usable, level)
            conf = round(min(1.0, best_sim) * share, 3)
            if conf >= CHECK_AT:
                near = next(r for s, r in usable if r['hsn'][:level] == code)
                warn = guard_issue(item, code.ljust(2, '0'), self.guards)
                if warn: out['warning'] = warn; return out   # guard blocks it: leave blank
                st = 'SUGGEST' if conf >= SUGGEST_AT else 'CHECK'
                if (level < 8 or not near['ok']) and st == 'SUGGEST': st = 'CHECK'
                out.update(hsn=code, hsn6=code[:6] if level >= 6 else '', level=level, confidence=conf, status=st,
                           basis=f'looks like "{near["item"]}" ({near["src"]})')
                if level < 8: out['warning'] = f'only the first {level} digits are agreed by similar items; type the rest from the supplier invoice'
                return out
        return out

def read_items(path):
    ext = path.lower().rsplit('.', 1)[-1]
    if ext in ('xlsx', 'xlsm'):
        import openpyxl; rows = [list(r) for r in openpyxl.load_workbook(path, data_only=True).active.iter_rows(values_only=True)]
    elif ext == 'xls':
        import xlrd; s = xlrd.open_workbook(path).sheet_by_index(0); rows = [s.row_values(i) for i in range(s.nrows)]
    elif ext == 'csv':
        rows = list(csv.reader(open(path, encoding='utf-8-sig', errors='replace')))
    else:
        return [l.strip() for l in open(path, encoding='utf-8-sig', errors='replace') if l.strip()]
    col, start = 0, 0
    if rows:
        for i, h in enumerate(rows[0]):
            if re.search(r'item|name|particular|descr|product', str(h), re.I): col, start = i, 1; break
    return [str(r[col]).strip() for r in rows[start:] if len(r) > col and r[col] not in (None, '')]

def cmd_suggest(a):
    m = Model(load_master(), load_guards())
    items = read_items(a.input)
    res = [m.predict(i) for i in items]
    out = a.out or os.path.join(HERE, 'output', os.path.splitext(os.path.basename(a.input))[0] + '_HSN.csv')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    cols = ['item', 'hsn', 'hsn6', 'level', 'confidence', 'status', 'basis', 'warning']
    with open(out, 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.DictWriter(f, cols); w.writeheader(); w.writerows(res)
    c = collections.Counter(r['status'] for r in res)
    print(f'{len(res)} items -> {out}\n  ' + '  '.join(f'{k}: {v}' for k, v in c.items()))
    print('  EXACT = same item found in your data;  SUGGEST/CHECK = looks like a similar item (a person must check);  BLANK = not sure, type it from the supplier invoice.')

def cmd_one(a):
    m = Model(load_master(), load_guards())
    for t in a.text:
        r = m.predict(t); print(f'{t!r}: {r["hsn"] or "(blank)"}  [{r["status"]} {r["confidence"]}] {r["basis"]} {r["warning"]}')

def cmd_learn(a):
    new = 0
    have = {(r['item'].lower(), r['hsn']) for r in load_master(skip_flagged=False)}
    os.makedirs(DATA, exist_ok=True)
    fresh = not os.path.exists(CONFIRMED)
    with open(CONFIRMED, 'a', newline='', encoding='utf8') as f:
        w = csv.writer(f)
        if fresh: w.writerow(['item', 'hsn', 'source'])
        for r in csv.DictReader(open(a.input, encoding='utf-8-sig')):
            h, why = clean_hsn(r.get('hsn', ''))
            it = (r.get('item') or '').strip()
            if not it: continue
            if not h: print('  skipped (no valid HSN):', it, '-', why); continue
            if (it.lower(), h) in have: continue
            w.writerow([it, h, 'confirmed by user']); new += 1
    print(new, 'confirmed rows added to data/my_confirmed.csv. They now count as the most trusted data.')

def cmd_audit(a):
    g = load_guards(); rows = []
    for f in sorted(glob.glob(os.path.join(DATA, '*.csv'))):
        if os.path.basename(f) == 'guards.csv': continue
        for r in rows_of(f):
            h, why = clean_hsn(r.get('hsn', ''))
            rows.append((os.path.basename(f), r.get('item', ''), r.get('hsn', ''), h, why))
    ch = collections.Counter(h[:2] for _, _, _, h, _ in rows if h)
    n = 0
    for f, it, raw, h, why in rows:
        p = ''
        if not h: p = f'invalid HSN ({why})'
        else:
            p = guard_issue(it, h, g)
            if not p and ch[h[:2]] <= max(1, 0.01 * len(rows)): p = f'chapter {h[:2]} is very rare in this list ({ch[h[:2]]} item) - typing mistake?'
        if p: n += 1; print(f'{f}: "{it}" HSN {raw}: {p}')
    print(f'{n} lines to look at, out of {len(rows)}')

def cmd_test(a):
    """Honest test: hold out a whole product name (all its pack sizes) and predict it from the rest."""
    rows = load_master(); g = load_guards(); m = Model(rows, g)
    names = sorted({r['n'] for r in rows}); stat = collections.defaultdict(lambda: [0, 0, 0, 0]); total = 0
    for n in names:
        truth = {r['hsn'] for r in rows if r['n'] == n}
        item = next(r['item'] for r in rows if r['n'] == n)
        p = m.predict(item, exclude=n); total += 1
        s = stat[p['status']]; s[0] += 1
        if p['hsn']:
            s[1] += any(t.startswith(p['hsn']) for t in truth)             # right as far as the digits given
            s[2] += any(t[:6] == p['hsn'][:6] for t in truth) if len(p['hsn']) >= 6 else 0
    print(f'{total} distinct product names tested (each hidden, predicted from the others)')
    for st in ('SUGGEST', 'CHECK', 'BLANK'):
        n, ok, ok6, _ = stat[st]
        if st == 'BLANK': print(f'  BLANK  : {n} left blank ({n*100//total}%)')
        else: print(f'  {st:8}: {n} given, {ok} right as far as the digits shown ({ok*100//max(1,n)}%), {ok6} right to 6 digits')

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__); sp = ap.add_subparsers(dest='cmd', required=True)
    s = sp.add_parser('suggest'); s.add_argument('input'); s.add_argument('--out'); s.set_defaults(f=cmd_suggest)
    s = sp.add_parser('one'); s.add_argument('text', nargs='+'); s.set_defaults(f=cmd_one)
    s = sp.add_parser('learn'); s.add_argument('input'); s.set_defaults(f=cmd_learn)
    s = sp.add_parser('audit'); s.set_defaults(f=cmd_audit)
    s = sp.add_parser('test'); s.set_defaults(f=cmd_test)
    a = ap.parse_args(); a.f(a)
