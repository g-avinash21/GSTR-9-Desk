GSTR-9 Desk Auto (optional helper for Auto mode)
================================================
What it does
  1. Reads the open TallyPrime company over Tally's own XML port (127.0.0.1:9000). Read-only.
  2. Opens Microsoft Edge on the GST portal. YOU log in (user name, password, captcha, OTP).
  3. Checks that the GSTIN shown after login is the client's. If not, it stops and downloads nothing.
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
  Double-click "GSTR-9 Desk Auto.bat". It shows three ready lines and goes to the taskbar, minimised.
  Open GSTR9_Desk.html in Edge: Auto mode (the default) finds the helper by itself.
  To stop it, close "GSTR-9 Desk Auto" on the taskbar.
  Start with Windows: while the .bat shows its ready lines, press W to switch it on (or off again).
  Then the helper starts minimised at every logon and there is nothing to double-click.

Install once, then forget it
  Double-click "GSTR-9 Desk Auto.bat" once. It
    - installs the helper in your profile (%LOCALAPPDATA%\GSTR-9 Desk Auto\app) and runs it with no window;
    - starts it with Windows, silently (press W while it shows its ready lines to switch that off or on);
    - puts a "GSTR-9 Desk" icon on the Desktop: it starts the helper and opens GSTR9_Desk.html;
    - sends older downloaded copies (GSTR-9 Desk Auto (4).zip, (5).bat and their folders) to the Recycle Bin.
  Do not download the helper again. If it is not running, use the Desktop icon or "Start the helper" in the page.
  The page asks for a new helper only when it really needs one.

Where the files go (no setting needed, on any PC)
  Every GST portal file you download in Edge is moved by the helper from your Downloads folder into
    Downloads\FY25-26\GSTR-9\<Client name>      (GSTR-1, GSTR-3B, GSTR-9, Table 8A, HSN ...)
    Downloads\FY25-26\GSTR-9C\<Client name>     (GSTR-9C files)
  The year comes from the file name (GSTR3B_<GSTIN>_032026.pdf is FY 2025-26). The client name is the trade
  name on the returns (or the Tally company, without its year) for that GSTIN; until it is known the folder
  carries the GSTIN and is renamed by itself later. Files downloaded before the helper was started are sorted
  when it starts. Only portal-style file names that carry a GSTIN are moved; nothing else in Downloads is touched.
  To switch this off: put  "sortDownloads": false  in config.json.

TallyPrime setting (once per PC)
  F1 Help > Settings > Connectivity > Client/Server configuration:
  TallyPrime acts as: Both (or Server), Port: 9000. Keep the client's company open.

Files
  Downloads are saved under ..\Clients\FY <year>\<company> <GSTIN>\  (change "clientsRoot" by copying
  config.sample.json to config.json). Logs and screenshots of any step that needed you: auto\logs.
  Each run opens a fresh private Edge window: no cookies or tabs from another client carry over.

Check the setup:  "GSTR-9 Desk Auto.bat" doctor

Speed of the Tally read (helper 1.9.2)
  Lean read (default): voucher requests no longer ask Tally to look up each line's ledger group, GST duty head or
  stock unit (the slowest part). The same facts are filled in afterwards from the ledger and stock masters.
  Bill-wise details (only the 180-day rule, Rule 37) and next/last year's months are NOT read by default.
  Copy config.sample.json to config.json to switch any of them on:
    "skipBills": false       read bill-wise details (slow: scans every voucher type)
    "skipOtherYears": false  read next year's April-November and last year's October-March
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
