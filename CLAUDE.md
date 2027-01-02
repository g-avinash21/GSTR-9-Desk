# GSTR-9 Desk: working notes for Claude

Offline single-file tool that prepares GSTR-9 and GSTR-9C from the GST portal's own summaries. Live at https://g-avinash21.github.io/GSTR-9-Desk/.

## Owner's standing rules (Avinash G, CA Final student, family tax office in Bengaluru)

These apply to every change, whichever Claude model or plan is used.

1. **Accuracy first.** "Accuracy and Automation" is the motto. Never guess a figure; if data is missing, say what is missing.
2. **Cite the law.** Every legal point names its section, rule or notification (e.g. Rule 42 of the CGST Rules, 2017; s.17(5) CGST Act; Notification 17/2025-CT). Income-tax: from tax year 2026-27 cite the Income-tax Act, 2025, with the 1961 section alongside.
3. **Tally is fragile.** Read TallyPrime only in small steps with time limits; never switch the loaded company; nothing may hang or freeze Tally. Safety checks on any push run in the background without asking the user.
4. **Ledgers come from Tally.** Every ledger field is a drop-down of ledgers synced from Tally, never typed by hand.
5. **Bank reconciliation:** the passbook is final. Post what is missing in Tally, never the reverse.
6. **No client data in the repo.** Never commit statements, loan papers, Tally exports or client names. Test files stay outside the repo.
7. **Test before calling it done.** Check the change on real data (the owner tests against his Tally) and run the repo's tests.
8. **Publishing:** tell the owner what changed and wait for a "yes" before pushing. Fix everything found in one go, then publish once; don't ask "should I fix this?" for each item.
9. **Writing style:** plain, simple English. No em dashes in on-screen text. Desktop first (17-24 inch monitors).
10. **Credit line:** keep "Concept by Avinash G" in the app.

## How this repo is laid out

- `index.html`: the whole tool.
- `design.md`: the design system. Use the CSS variables in it, never raw colours; one accent per region; status colours mean status only.
- `auto/`: optional Node helper (`auto.cjs`, `GSTR-9 Desk Auto.bat`, `config.sample.json`) that reads TallyPrime and the GST portal. The user logs in to the portal himself; the helper never stores passwords.
- `tally/GSTR9-Desk.tdl`: TDL used for Tally exports.
- `hsn-feeder/`: separate Python helper for HSN data.
- `GSTR-9-Desk-Guide.pdf`, `GSTR-9-Desk-Handbook.pdf`: user documents.

## Rules for this tool

- Files are recognised by what is inside them, not by their names; unrelated files are refused.
- Every figure in the Excel working is a formula over the source figures.
- The portal entry list shows only the cells to change, each with its rupee amount.
- The 9C JSON follows the GSTN offline-utility format (FY 2024-25 onwards, self-certified).
- Cite the table and the law (s.44 CGST Act, Rule 80 CGST Rules, and the relevant notifications) for every adjustment.
- Year report of the GST software (`gswRead`, `gswG1`, `gswHold`): a 0% line needs rate 0 written and no tax; a blank rate is asked about, never taken as 0%. A change in how this report is read must not change a client sealed, marked filed or adjusted by hand before it: `gswHold` and `choices.gsr` keep the old reading for them. `tests/samples` is one made-up shop; `tests/make-samples.cjs` makes the files again.
- The "Last updated" stamp in the app changes with every release.

## After every change

1. Test with a real client folder kept outside the repo.
2. Update the "Last updated" stamp and `README.md` if behaviour changed.
3. Tell the owner, wait for "yes", then commit and push.

## Commit identity (who gets the credit)

- Only two identities may appear on a commit, as author, committer or co-author:
  - the owner: `g-avinash21 <357662514+g-avinash21@users.noreply.github.com>`
  - Claude: `Claude <noreply@anthropic.com>`
- Never make up an email. `noreply@users.noreply.github.com` belongs to a stranger on GitHub, who was then listed as a contributor (Dec 2026).
- Before the first commit, run `git config user.email` and check it. The "Commit identity" workflow fails if any other email is pushed.
