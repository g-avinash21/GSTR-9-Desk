# HSN Auto Feeder

Suggests an HSN code for an item name by learning from **your own** past item/HSN lists. Offline: nothing leaves your computer.
Built for clients kept in Tally *accounting-only* mode, where Tally has no item or HSN data (used by GSTR-9 Desk's HSN builder, Table 17).

## The rules it follows
- It **never invents a code**. It only reuses codes found in your lists, and leaves the cell **blank** when it is not sure.
- Codes from a **supplier invoice** or that **you confirmed** are trusted. Codes from an old, unchecked list are never filled in automatically (marked CHECK).
- Lines that look like typing mistakes (a mobile-phone code on a spice, a 3-digit code, a missing leading zero) are kept out of learning. `python hsn_feeder.py audit` lists them.
- A person must check every code against the supplier invoice. 6-digit HSN is needed above Rs 5 crore turnover (Notification 78/2020-Central Tax dated 15 Oct 2020, under rule 46 CGST Rules, effective 1 Apr 2021: 4 digits up to Rs 5 crore, 6 digits above, by the preceding year's turnover; read from the notification text).

## Status words
EXACT = same item found in a trusted list. SUGGEST = very like a trusted item. CHECK = a guess, do not use without checking. BLANK = not sure.

## Use (Windows)
1. Install Python from python.org (tick "Add to PATH").
2. Put an Excel/CSV with the item names in `input\`. 3. Double-click `Run HSN Feeder.bat`. 4. Open the file in `output\`.

Other commands: `python hsn_feeder.py one "Chilli Powder"`, `python hsn_feeder.py learn confirmed.csv` (columns item,hsn: teaches it codes you have checked), `python hsn_feeder.py audit`, `python hsn_feeder.py test`.

## How it works
Item names are cleaned (pack sizes removed, spellings unified), turned into character n-gram TF-IDF vectors, and compared by cosine similarity with the items in `data/*.csv`. The nearest items vote; confidence = similarity x share of the vote. `data/guards.csv` stops impossible chapters (e.g. a chilli powder under chapter 15).

## Honest accuracy (`test`: each product name hidden, predicted from the rest)
The repository ships no item list: `data/` holds only `guards.csv`. Add your own lists first (item,hsn,source; for example from your purchase invoices, or `python hsn_feeder.py learn confirmed.csv`). On a trial with a few hundred product names the trusted tiers are right about 3 times in 4 or better, the unchecked CHECK tier about 2 in 3, and about half the names are left blank. Treat it as a typing aid, not an authority. Add your own invoices to `data/` (item,hsn,source with "invoice" in the source) and it improves.
