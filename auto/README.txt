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
  Double-click "GSTR-9 Desk Auto.bat". It uses Node.js if installed, else puts a private copy in
  this folder; then installs playwright-core (uses the Edge already on the PC, downloads no browser).
  No administrator rights needed.

Every day
  Double-click "GSTR-9 Desk Auto.bat", keep its window open, open GSTR9_Desk.html in Edge.
  Auto mode (the default) finds the helper by itself.

TallyPrime setting (once per PC)
  F1 Help > Settings > Connectivity > Client/Server configuration:
  TallyPrime acts as: Both (or Server), Port: 9000. Keep the client's company open.

Files
  Downloads are saved under ..\Clients\FY <year>\<company> <GSTIN>\  (change "clientsRoot" by copying
  config.sample.json to config.json). Logs and screenshots of any step that needed you: auto\logs.
  Each run opens a fresh private Edge window: no cookies or tabs from another client carry over.

Check the setup:  "GSTR-9 Desk Auto.bat" doctor
