GSTR-9 Desk Auto (optional helper for Auto mode)
================================================
What it does
  1. Reads the open TallyPrime company over Tally's own XML port (127.0.0.1:9000). Read-only: it has no way to
     write into Tally.
  2. Opens Microsoft Edge on the GST portal. YOU log in (user name, password, captcha, OTP).
  3. Checks that the GSTIN shown after login is the client's. If it is not, or no GSTIN is shown, it stops and
     downloads nothing.
  4. Annual Return > year > SEARCH > GSTR-9 PREPARE ONLINE, then downloads the three summaries
     (GSTR-9 system computed, GSTR-1/IFF, GSTR-3B). Optional: the GSTR-9 JSON from PREPARE OFFLINE.
  5. Hands everything to GSTR9_Desk.html, which reads and checks it as usual.
  It never files, submits, saves, signs or pays anything: such buttons are refused in the code.
  If the portal page looks different, it asks you to do that one click in Edge and carries on.

First time (needs internet once)
  Unzip first: right-click the downloaded zip > Properties > tick Unblock > OK, then right-click >
  Extract All. (Copying files straight out of the zip window makes Windows say "potentially harmful".)
  Never double-click auto.cjs itself; the .bat runs it.
  Double-click "GSTR-9 Desk Auto.bat". It uses Node.js 18+ if installed, else keeps a private copy in
  %LOCALAPPDATA%\GSTR-9 Desk Auto (once per PC, 1-3 minutes); then installs playwright-core (uses the
  Edge already on the PC, downloads no browser). No administrator rights needed.

Every day
  Open GSTR-9 Desk with its icon on the Desktop, or the online copy: Auto mode (the default) finds the helper by itself.
  The helper has no window. To stop it, press "Stop the helper" on the Files screen.

Who may ask the helper
  Only the online copy, Desk, and the page installed beside the helper (it carries a secret word, key.js, made on this
  PC). A page saved elsewhere, and every other website, is refused, so nobody else can read your Tally data through it.

Install once, then forget it
  Double-click "GSTR-9 Desk Auto.bat" once. It
    - installs the helper in your profile (%LOCALAPPDATA%\GSTR-9 Desk Auto\app) and runs it with no window;
    - starts it with Windows, silently (press W while it shows its ready lines to switch that off or on);
    - puts a "GSTR-9 Desk" icon on the Desktop: it starts the helper and opens GSTR9_Desk.html;
    - sends older downloaded copies (GSTR-9 Desk Auto (4).zip, (5).bat and their folders) to the Recycle Bin.
  Do not download the helper again. If it is not running, use the Desktop icon or "Start the helper" in the page.
  The page asks for a new helper only when it really needs one.

Where the files go (one main folder)
  Everything is kept in one main folder, one folder for each client and return year:
    Downloads\GSTR-9 Desk\<Client name>\FY25-26
  To use another place, press "Change" beside the folder on the Files screen.
  Only files a GSTR-9 needs are moved there from Downloads, and only for a client you have opened in GSTR-9 Desk:
  GSTR-1, GSTR-3B, GSTR-9, GSTR-9C, Table 8A and HSN of the year, and the next year's GSTR-3B and GSTR-2B of
  April to October (section 16(4)). GSTR-2A, other months and other clients stay in Downloads.
  Older year folders (Downloads\FY25-26\GSTR-9\...) are still read. "Move old folders in" on the Files screen
  moves them into the main folder: nothing is deleted; files a GSTR-9 does not need go to "Not for GSTR-9".
  Every client keeps the folder it was given. A second client of the same trade name gets the GSTIN added to its folder.
  To switch the sorting off: put  "sortDownloads": false  in config.json.

TallyPrime setting (once per PC)
  F1 Help > Settings > Connectivity > Client/Server configuration:
  TallyPrime acts as: Both (or Server), Port: 9000. Keep the client's company open.

Files
  Logs and screenshots of any step that needed you: auto\logs. They are kept for 14 days.
  The portal opens in an Edge profile of its own, kept between runs. The helper forgets any login in it before and after
  every run, and logs out at the end however the run went.

Check the setup:  "GSTR-9 Desk Auto.bat" doctor

Speed of the Tally read (helper 1.9.2)
  Lean read (default): voucher requests no longer ask Tally to look up each line's ledger group, GST duty head or
  stock unit (the slowest part). The same facts are filled in afterwards from the ledger and stock masters.
  Bill-wise details (only the 180-day rule, Rule 37) and next/last year's months are NOT read by default.
  Copy config.sample.json to config.json to switch any of them on:
    "skipBills": false       read bill-wise details (slow: scans every voucher type); or tick it on the Files screen
    "skipOtherYears": false  read next year's April-November and last year's October-March; or tick it on the Files screen
    "fastRead": false        old behaviour for the lookups
    "pauseRatio", "pauseMaxMs"   wait after each answer (30% of its time, at most 2 s); 0 and 0 = no wait
  Each request is written to auto\logs with its time.

Speed test (read-only, one week of one company; Tally may freeze for a minute or two while it runs)
  Close the helper first, then in the unzipped folder: "GSTR-9 Desk Auto.bat" speedtest
  (optional: "GSTR-9 Desk Auto.bat" speedtest "Company name" 20250401). It times five ways of reading that week and
  checks that the one-request way gives the same counts. Result is saved in logs\speedtest.txt.

Date check (read-only, one day, two very small requests)
  In the unzipped folder: "GSTR-9 Desk Auto.bat" datecheck 20250410
  Asks Tally for that day's vouchers with a typed date and with a plain date and says which one Tally follows.
  Only dates are read, no party name or amount. Result is saved in logs\datecheck.txt.

When a read goes wrong (helper 2.2.0)
  An answer that Tally cuts short is asked for again, and is an error if it is cut again. A voucher without its ledger
  lines, a GSTIN that Tally does not give, a company changed in the middle: each is told on the Checks tab, or stops the
  read. Only a complete read is used again next time.

Tie-out (helper 1.9.8)
  After the vouchers are read, every month's bills are compared with Tally's own Profit & Loss (Sales Accounts and
  Purchase Accounts). A month that differs is named on the Checks tab, with the amount.

Quickest read ("skipVouchers")
  In config.json (same folder as auto.cjs, e.g. %LOCALAPPDATA%\GSTR-9 Desk Auto\app) put:  { "skipVouchers": true }
  Then restart the helper. Tally is asked only for the Annual Computation, the books totals and the sales ledgers
  (a few minutes at most). Voucher-level work (matching purchases invoice by invoice, rate-wise and HSN splits from
  vouchers) is not available in that mode. Remove the line to read vouchers again.

Tally engine of Desk (helper 1.9.9)
When Desk (Desk.msi) is open on this PC, the helper reads Tally through it, so all desks together ask one question at a time.
Vouchers already read are used again only when Desk has proved that none was added, altered or deleted.
Without Desk the helper reads Tally itself, as before. "useDesk": false in config.json turns it off.
