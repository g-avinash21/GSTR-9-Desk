# GSTR-9 Desk

Prepare **GSTR-9** (annual return) and **GSTR-9C** (reconciliation statement) from the GST portal's own summaries, in one HTML file that runs offline in Chrome or Edge.

Drop a client's folder. The tool reads the PDFs and Excel files by what is inside them (names don't matter), fills every GSTR-9 table the way the portal does, corrects the usual mismatches, lists what must be fixed before filing with the rupee amount, and gives you:

- an **Excel working** where every figure is a formula over the source figures,
- the **GSTR-9C upload JSON** in the GSTN offline-utility format (FY 2024-25 onwards, self-certified),
- a **portal entry list**: only the cells to change on the portal,
- an A4 **working paper**: *Save as PDF* makes the file on this PC with [pdfmake](https://github.com/bpampuch/pdfmake) (MIT, embedded); Ctrl+P prints it.

## Open the tool

- **Online:** https://g-avinash21.github.io/GSTR-9-Desk/ (runs in your browser; client files never leave your PC).
- **Offline:** [download `index.html`](https://github.com/g-avinash21/GSTR-9-Desk/raw/main/index.html) (or Code > Download ZIP), save it anywhere, double-click to open in Chrome or Edge.

Clicking `index.html` in the file list above only shows its source code: GitHub does not run pages from the file view.

## New in this version (December 2026)
- **Works offline without the helper**: with no helper running the page opens in Manual mode. To keep a copy, download `index.html` as above.
- **Helper installs once, runs without a window**: the .bat installs it in your profile, starts it in the background (and with Windows if you choose), and old copies of its zip in Downloads go to the Recycle Bin.
- **One folder for all clients** (helper 2.0.0): choose the path on the Files screen (Change). Portal files go to `<that folder>\<Client>\FY25-26`; to begin with it is `Downloads\GSTR-9 Desk`. Only what a GSTR-9 needs is moved, and only for a client opened in the tool. *Move old folders in* brings in the earlier year folders; nothing is deleted.
- **Your GSTR-9 draft file**: drop a draft saved in the portal's GSTR-9 Offline Tool layout (many GST programs export it). One table on the GSTR-9 tab lists only the rows that differ: row, tax head, this tool, GST software, difference (Tables 4 to 14, 16 and 17). A figure is taken only when you press, one row or all; it is stored as an adjustment "As per GST software draft" and can be undone. Pressing twice or loading the same file again adds nothing. In Auto mode keep the file in the client's year folder (helper 2.1.1).
- **Books compared bill by bill**: when a tax head in Tally's Annual Computation is below the tax on the sales bills, that report is set aside and the bills are compared. Exports without tax are matched with Tables 5A and 5B. Bills that reached GSTR-2B only next year are listed for 8C and 13.
- **HSN digits follow last year's turnover**: the page asks for last year's GSTR-9 when lines have fewer than 6 digits. The PDF now has Table 17.
- **More than one HSN file**: the one nearest to the sales in GSTR-1 is used, not the last one read.
- **Year report from your GST software (Excel)**: drop this year's and next year's report on Files. This year's fills Tables 4 to 7 and 17 where the portal PDFs are not loaded (the portal copy always wins, and any difference is listed). Next year's gives GSTR-3B, GSTR-2A and the sales documents of this year for Tables 8C and 10 to 14; nothing is ticked for you. The report has no GSTIN, filing dates, Table 8A or split of cash and credit, so those are asked for.
- **Next year's GSTR-3B**: a place on Files for April to October. Returns filed after 30 November, and any other month, are left out (sections 16(4) and 39(9) of the CGST Act). Tax of this year shown in them is pointed out for Tables 10, 11 and 14.
- **Why is there a balance in 8D?** (card on Checks, sheet "Why 8D" in Excel, a table in the PDFs): bills in 8A and not in Tally, bills reported twice, more or less tax, notes on one side only, bills in Tally and not in 8A, and GSTR-3B against Tally, for each tax head by itself. The lines must equal 8D; anything left is shown as "Not explained". A debit note and a supplier's credit note with different numbers are only suggested as a pair, for you to confirm. 8E and 8F stay your choice.
- **Bills reported twice by a supplier**: the same bill in GSTR-2B under two numbers that differ only in zeros (INV-07342 and INV-7342) is named as such, not as missed credit. Table 8A is not touched.
- **Add files from any folder, in any order**: they join the client that is open (same GSTIN and year) and the files read earlier stay. The same file read again replaces its old copy. **Remove** in the file list takes one file out.
- **DRC-03 working** (Output > DRC-03, Excel, one A4 page for each finding): the bills, interest by formula (section 50, rule 88B), the amount to pay rounded to the rupee, and what to choose and type in the form. Interest stays open until the credit ledger balance or due date is filled in; nothing is guessed.
- **HSN list of the draft**: the fuller HSN list wins over an older HSN file, and the card says which one is used.
- **DRC-03 list**: for each finding choose interest payable yes or no, with from date, payment date and rate; the days and the interest per tax head are shown and go into the Excel working. Nothing is added by itself (section 50(1) and 50(3)).
- **Rates before 22-09-2025** come only from Notification 1/2017-CT(Rate) as amended (nil goods: 2/2017-CT(Rate)), with the serial number.
- **Two files that hold the same thing**: the one added last is used, and the Files list says which one it replaced.
- **Credit above Tally, explained**: when GSTR-3B credit is more than Tally by exactly the GSTR-2B bills of whole months not entered in Tally, the check names the month and the bills, so good credit is not reversed by mistake.
- **HSN summary from the GST software** (Excel, sheet "Outward HSN Summary") can be dropped at any time: with the client open, before its returns are read, or while another client is open. The GSTIN and year in its file name take it to the right client, it is kept on this PC for that client, and Table 17 comes from it. The inward sheet is not used (Table 18 is optional).
- **A stop before a wrong JSON**: a missing GSTR-1 or GSTR-3B, sales left out of Table 17, or a failed Double-check is shown before the JSON is saved. One press saves it anyway (a reason is optional), and the same items do not ask twice. Other open Fix items are only counted in the message.
- **HSN breakup** in the simple Excel and PDF too, code by code with quantity, rate, value and tax.
- **Double-check** now reads Tables 10 to 13 and 16 back from the file, and does not pass Table 17 while a line has no HSN.
- **Safer, stricter helper** (helper 2.2.0; the page asks for it once): it can no longer write into Tally at all, answers only this tool's own pages, and never treats a cut, empty or mixed-up Tally answer as a good one. What could not be read is shown on Checks. Ledger names and their GST set-up (duty head, reverse charge, ineligible, exempt), lost with some Tally releases, are read again. Sales returns are taken off sales, and a ledger whose rate changed on 22 September 2025 is not given one rate. The portal run needs to see the client's GSTIN before it downloads anything.
- **Fewer figures assumed**: only proven 0% sales move to Table 5D; HSN codes keep their leading zero, and lines without a code stay out of the JSON and are listed; Tables 11 and 16 are on the Excel and papers; the seal covers every figure in the files; two copies of a month, part-year files and last year's files are not added together.
- **The month behind a difference**: with the monthly GSTR-3B PDFs (or the GST software's year report) on Files, extra credit is shown with its month, both figures and the bills of that month; the PDFs also give the filing date, so interest is worked out to today (section 50(3), rule 88B(3)). In Auto, keep them in the client's year folder (helper 2.1.2). Amounts the portal prints on two lines are read in full.
- **All tables in one look**: the PDF and the Excel start with the year in plain words, then one table of the whole form (Tables 4 to 19, tax paid, refunds and demands).
- **One paper, two buttons** (Output): *Save as PDF* and *Save as Excel*. Both ask one thing, *Include Checks*: ticked for the office, unticked for a client or the senior. The last choice is kept on the PC. There are two formats: the *working paper*, and the *annual return draft* (only the tables of the form, black and white, landscape). Points only you know are typed on Output and printed as yours.
- **Rule 42 for the year** (under Table 7): common credit on input services × exempt share, less what GSTR-3B reversed, with interest from 1 April after the year. Worked out by itself; it goes to 7C and the DRC-03 list only on the button. Own one-page Excel and PDF. Goods, capital goods (Rule 43) and month-wise working are not in it.
- **Reverse charge beside 4G**: the year's total of each reverse-charge ledger from every voucher (helper 2.3.0), or from Tally's detailed Profit & Loss. A ledger known only by its name is listed to check, not added.
- **HSN rate check**: *Show all* lists every line with the notified rate and the tax difference; also in the PDF and Excel with Checks.
- **Table 17 for a client with only B2C sales**: when last year's turnover is known and up to ₹5 crore, a blank Table 17 is a Check to confirm, not a Fix (Notification 14/2022-CT asks for the HSN of B2B supplies only). Above ₹5 crore, or when last year's turnover is not known, it stays a Fix.
- **Amended bills in Table 8A**: the sheet B2BA holds only the change in credit, so it is joined to the first bill and counted once, at the revised tax. Amended credit notes and e-commerce amendments are left out with a check, because the file does not show which sign the portal uses.
- **Files after Open backup**: Table 8A, GSTR-2B, HSN, accounts, last year's and next year's returns can be added one at a time; what the backup held stays.
- **Fewer, surer checks**: a finding already explained by your reasons or the books is settled by itself, the same gap is asked once, and *Confirm* records how you know. A confirmed check opens again if its figure changes; a Fix cannot be confirmed.
- **Corrected HSN file and Copy into your GST software** (Output): load a corrected Table 17 in Excel, save one for your GST software, and copy each figure in the order of the form.
- **Smooth movement**: each press changes the screen in one step, the highlight glides, and choices are sliding controls. Off when the computer asks for reduced motion.
- **Dashboard** (own tab): the year as a story: tax from payable to cash, credit from GSTR-2B to the return, whether books, GSTR-1, GSTR-3B and GSTR-2B agree, what is open part by part, and a month strip when the months are known.
- **HSN split for accounts-only books from last year's mix**: drop last year's HSN working or HSN summary; each rate's sales are shared over the same codes in the same proportion (no randomness), with codes placed at their rate before / from 22 September 2025.
- **Practice run**: from Learn, *Start practice* loads Bharat Traders (practice), a dummy client held only in memory, and a coach walks every screen in order (14 stops) with the purpose, the logic, why it matters and what next, pointing at the thing on screen. Your clients are not touched; nothing is saved; End or Esc puts you back where you were.
- **Learn tab (built in)**: the whole GSTR-9 / 9C job in the order you do it, 22 short steps: what to do in the tool (with a Take me there button), why in plain words, what next, what people miss, and the ICAI guide's own wording for the point. "You are here" reads the open client and points at the next step. Plus the ten things most often missed and a one-line glossary.
- **Portal downloads by themselves (Playwright)**: you log in (captcha, OTP); the helper clicks every download on the GSTR-9 page at a human pace in the portal's own Edge profile (kept between runs, separate from everyday Edge). Files already in the client folder are skipped; files the portal has to prepare (Table 8A details, HSN) are asked for first and collected later while the rest goes on. It never clicks File, Submit, Save, Sign or Pay, and logs out at the end.
- **Reads the "GSTR-3B vs GSTR-1 vs Books" workbook (Office Desk)**: month by month, what GSTR-3B and GSTR-1 say as filed and what the books say. Each month's gap is explained (GSTR-1 short but tax paid in 3B; 3B value entered differently; exempt sales reported as taxable), and when the books' tax agrees with GSTR-3B for every head, Tables 4 and 5 follow the books (taxable in 4A, exempt / nil in 5D), once, with a note. Tax is never added this way.
- **Rule 37 from Tally's bill-wise details** (tick it on Files; off to begin with, as it is slow on big books): every purchase bill is followed through the payments and debit notes set against it; credit on the part unpaid 180 days after the bill date is compared with Table 7A, and what was paid later in the year with 6H. No database or server needed (the idea of reading bill allocations comes from tally-database-loader; the GST logic is the tool's own).
- **Filing pack PDF**: one page-numbered PDF for the records: Senior review, Double-check, what changed, key GSTR-9 / 9C figures, open findings, then the audited accounts and portal summaries read in the session.
- **What changed**: a snapshot is kept when the GSTR-9 JSON is exported (and when the client is opened); Output and the Senior review list every figure that moved since, and whether it was typed, filled from Tally or came from the files.
- **Safer storage**: saved work lives in the browser's IndexedDB (idb-keyval) as well as localStorage, so nothing is lost when the small store is full.
- **Senior review (automatic)**: before filing, the questions a senior asks, answered from the file: where each figure came from, why that treatment, how strong the evidence is (Proven / From the books / Estimate / Open), and what is still open, with the ICAI wording for each point. Verdict: Not ready / Ready with estimates on record / Ready to file.
- **Double-check (automatic, rules only)**: the GSTR-9 JSON you will upload is read back by a separate reader and compared with the screen line by line (about 330 comparisons); the form's sums (4H to 8D) and the GSTR-9C reconciliations (5P, 5Q, 5R, 7G, 12D, 12E, 12F, 9R) are added up again. Checked against filed returns of 40+ clients.
- **6A1, 8C and 13 from Tally**: from the supplier's bill date on each purchase voucher; tick it on Files and the helper also reads next year's April to November vouchers. Filled once with a note; typing replaces it.
- **Learns from past years**: every client's final Table 17 and item list are kept on the PC by GSTIN and year. Next year the HSN builder starts from them by itself (same codes, same proportions, last year's items in the box); a working dropped in the folder still wins.
- **Item list per rate**: on the HSN builder, list what the client sells under each rate ("5%: pepper, dry ginger…"). Each rate's sales are shared over those items (your weights, else last year's HSN pattern, else equal), with the HSN suggested from the item's own words. Every rate total and Table 4 / 5 still agree to the paisa; the working says how the split was made.
- **HSN for accounts-only books, from the narrations**: when sales bills are entered without stock items, each voucher's narration ("Being black pepper 50 kg sold") is read for the item (wink-nlp picks the nouns in the office copy), matched to the office's own earlier code or the HSN master, and the code is used for that voucher's own value only. Nothing is spread from one voucher to another: sales whose HSN no voucher gives stay as one line for each rate, "HSN not known", with the code blank until you fill it. A code is taken only when the words alone point to it; the GST rate never picks it, and a service code is never offered for a goods sales ledger.
- **Scanned P&L read on the PC (office copy)**: a balance sheet / P&L scanned as an image is read by OCR (Tesseract, offline). The sales go into GSTR-9C 5A only when they agree to the rupee with the Tally sales or the GSTR-9 turnover, so a misread digit can never slip in; otherwise they are shown as a hint.
- **Guide me (the simple mode, off by default)**: one button. It opens a step-by-step panel (18 steps in filing order) and shows only the tables and checks that need you, in plain words. Each step says what it means, why it matters, your own figure, what is often missed and the law. *Hide* folds the panel to the side; *Close* brings the full view back.
- **Table 8A nil caught**: when 8A is nil but credit was taken, the tool says the 8A file is missing instead of calling all the credit excess.
- **Smart HSN finder**: spelling-tolerant ("peper" finds pepper), remembers the codes your office used before (from every HSN summary / HSN working loaded, with client and year), and checks the GST rate you charged against the notified rate. All on the PC, from the official GSTN HSN master.
- **6-digit HSN by itself**: above ₹5 crore, a 4-digit code is made 6 digits only when the answer is clear (one code under it, one at the line's rate, or one that clearly fits the item); otherwise Table 17 offers the codes under it for one click.
- **GSTR-9C 5A and 12A from the books**: audited P&L PDF (Tally / Excel / Word print, whole rupees or paise), else the Tally sales ledgers; 12A from the Tally Annual Computation. A scanned P&L is used only when its figure agrees with Tally to the rupee.
- **Nothing fetched twice**: if the client's folder already has the Tally read and the portal PDFs (GSTR-9, GSTR-1, GSTR-3B), Start uses them: Tally is not read again and Edge is not opened. Tick *Read Tally again* after changing entries in Tally.
- **Tally dates and tie-out** (helper 1.9.8): requests carry typed dates, rows dated outside the period are dropped, and every month's bills are compared with Tally's Profit & Loss; a month that differs is named with its amount. `"GSTR-9 Desk Auto.bat" datecheck 20250410` tests the dates with one small read.
- **Tally engine of Desk** (helper 1.9.9): when Desk 1.3.0 or newer (Desk.msi, github.com/g-avinash21/office-desk) is open, the helper asks Tally through it. All desks together then ask one question at a time, and vouchers already read are used again only after Desk has proved that none was added, altered or deleted. Without Desk nothing changes. `"useDesk": false` in config.json turns it off.
- **Excel exports of the GST software, read fully** (2 Jan 2027): sales at 0% go to Table 5 (you choose 5D, 5E or 5F once), the nil rated sheet and amended B2C sales are read, an amendment that corrects the buyer's GSTIN finds its original, and a GSTR-2B of the whole year in one file is known by its GSTIN, year and months. 8A worked out from GSTR-2B is marked so; the portal's figure wins. Clients sealed or marked filed before this keep their figures.
- **Tests**: `node --test` in the repo folder (made-up company, no client data).
- **Screen-free Tally read**: `node auto.cjs fetch 2025-26` reads every company Tally has loaded, one after another, saves each Annual Computation in its client folder and writes `Tally_Fetch_Report.txt`. No clicks, no browser.
- **Tally stays usable while it is read**: the helper reads in the background one request at a time, shows what Tally is busy with and for how long, and can be stopped; its window sits on the taskbar and can start with Windows.
- **ICAI Technical Guides, November 2026** (GSTR-9 4th edition, GSTR-9C 3rd edition): every page reference remapped; checked chapter by chapter. Table 17 is mandatory (only 18 is optional); 5F stays separate; 7H not used for all reversals together; section 44(2) time bar; section 17(5)(d) amendment; Circular 251/08/2025 on post-sale discounts.
- **Tally vouchers, read-only**: the helper reads every sales, purchase, credit and debit note voucher of the year. Purchases are matched with GSTR-2B / Table 8A invoice by invoice; sales give the rate-wise breakup and HSN summary, even when the books have no stock items (provision stores, supermarkets with exempt and taxed goods on one bill). Each line says whether it is exact, approximate or estimated from a sample.
- **Done from the books**: each ledger's GST set-up in Tally (fixed asset, service, ineligible for ITC, reverse charge, exempt / nil / non-GST) is read with the vouchers, so the year's credit split (6B), blocked credit (7E), reverse-charge purchases (4G) and exempt sales (5D–5F) are worked out from the books and set against the return. If a Tally release does not give a field, the reader carries on without it and the Checks tab and run log say so.
- **Optional Tally add-on** (`tally/GSTR9-Desk.tdl`): not needed with Auto mode, which sends the same read-only instructions to Tally by itself. For exporting by hand: load it in TallyPrime (F1 Help > TDLs & Add-ons), open the three *GSTR-9 Desk* reports on the Gateway, set 1 April to 31 March (F2), export each as XML (Alt+E) into the client's folder.
- **Checks on what the books say about themselves**: a Tally company holding two GST registrations (only this GSTIN's vouchers are used, or a warning if Tally cannot tell them apart), months with no vouchers (split company or books not entered), vouchers dated outside the year.
- **Rate on a date (22 September 2025)**: the HSN finder shows each code's notified rate before and from 22 September 2025; Table 17 lines at a rate the notification does not give are flagged; HSN suggestions prefer a code whose rate agrees. Rates are learned from the client's vouchers separately for each half of FY 2025-26, and bills still at 12% or 28% after the change are flagged (with the legitimate exceptions named).
- **Machine learning on the client's own books, offline and explained**: fuzzy matching finds the same bill written two ways in the books and GSTR-2B; the tool learns what a normal bill looks like and lists the bills that look different from the party's usual bills, each with the reason. Same books, same result every time.
- **Learn while you file**: a plain note and ICAI page on every row; a step-by-step example (Bharat Traders) in the Handbook; the zero checks (6J, 8D by head, Table 9, 9C 5R/7G, 9R/12F) live with the client's own figures; the business profile read from the figures, with checks that fit it (e.g. Rule 42/43 when exempt sales exist).

## What it needs

From the GST portal (Services > Returns > Annual Return > GSTR-9 > Prepare online):

1. `DOWNLOAD GSTR-1 SUMMARY (PDF)`
2. `DOWNLOAD GSTR-3B SUMMARY (PDF)`, or the twelve monthly GSTR-3B PDFs
3. `PREVIEW DRAFT GSTR-9 (PDF)` before changing anything (it carries Table 8A, credit as per GSTR-2B)
4. Optional: last year's filed GSTR-9 PDF (for Table 6A1)

From Tally, only above Rs 5 crore turnover: `GSTR-1 > HSN/SAC Summary` exported to Excel, and the audited P&L / Balance Sheet as a PDF (printed, not scanned) for GSTR-9C.

## What it checks

- Tax in GSTR-1 against tax paid in GSTR-3B (short payment by DRC-03 with interest)
- Exempt or nil-rated sales filed in GSTR-1 at 0% inside B2B / B2C (moved to 5D when the tax agrees with GSTR-3B)
- Credit taken above GSTR-2B (Table 8D negative), reverse-charge credit above RCM tax paid
- 6A1 from last year's Table 13, the 6B / 6C / 6D and Table 7 splits, Table 9 payable against Table 4N
- Liquor and fuel sales that belong in Non-GST (5F), late fee u/s 47(2), HSN digits above Rs 5 crore
- GSTR-9C: turnover, taxable turnover, rate-wise tax and ITC reconciliations; Table 11 boxes for tax you accept as payable, carried to the DRC-03 list, the Excel and the upload file

Tested on 46 real FY 2024-25 returns (client data not included here).

## Handbook and HSN finder

- **Handbook** (tab, and `GSTR-9-Desk-Handbook.pdf`): every screen, button, table, check, paper and message with its reason, steps, limits and law, with 86 pictures of a made-up client (Sample Traders), a search box and *Open this screen*; then GST basics and every GSTR-9 / 9C table from the ground up with flowcharts and worked examples. It opens only when the tab is opened, so the start is not slower.
- **HSN finder**: searches the official GSTN HSN / SAC master (21,790 goods and 681 service codes) on your PC. Type an item in trade words (atta, toor dal, rava, PVC pipe), choose the line of business, and it ranks the closest official descriptions. It can also check a client's Tally HSN summary line by line. It does not show GST rates: since 22 September 2025 the rate depends on the entry and its conditions in Notification 9/2025-CT(Rate), so check the notification.

## A whole year at once

Put one folder per client inside a year folder and click **Open a year folder**. You get every client with turnover, whether GSTR-9 / 9C apply, missing files and items to fix, exportable to Excel. In Chrome / Edge the folder is remembered: next time click **Re-read folder**.

## Privacy

Everything runs inside the HTML file. No data is uploaded; the page loads nothing from the internet. Choices you type are kept in your browser for that GSTIN and year; **Save backup** moves them to another PC. With the helper open (2.4.0 or later) it goes by itself to `Downloads\GSTR-9 Desk\<client>\FY25-26` and replaces the older one. Without the helper, choose that main folder, or the client's own folder, once.

## Limits

- The GSTR-1 summary gives credit and debit notes as one net figure, so 4I / 4J show the net.
- Turnover decides GSTR-9 / 9C for the whole PAN; the tool sees one GSTIN at a time.
- It reads the portal PDF layouts as of FY 2024-25. If a portal change makes a figure come in blank, please open an issue.
- It is a working aid. Verify every figure against the books and the portal before filing.

## References

ICAI Technical Guide on GST Annual Return (Form GSTR-9), 4th edition, and Technical Guide on Form GSTR-9C, 3rd edition, November 2026, from the GST & Indirect Taxes Committee (https://idtc.icai.org). The tool cites page numbers; it does not reproduce the text.

## Credits

Concept, GST logic and testing: Avinash G. Code written with Claude (Anthropic). Licence: MIT. Third-party libraries: see THIRD_PARTY_NOTICES.md.

## Auto mode (default)
With the optional helper in `auto/` running (`GSTR-9 Desk Auto.bat`), GSTR-9 Desk reads the open TallyPrime company over Tally's XML port, opens Microsoft Edge on the GST portal, waits while **you** log in, checks the logged-in GSTIN against Tally, downloads the GSTR-9 summaries and reads everything. It never files or submits anything. Without the helper, switch to **Manual** and drop the files; the results are the same. See `auto/README.txt`.
