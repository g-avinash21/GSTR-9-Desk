# Third-party notices

GSTR-9 Desk embeds these libraries inside index.html:

- **xlsx-js-style 1.2.0** (Apache License 2.0), a fork of SheetJS Community Edition 0.18.5 (Apache License 2.0). Reads Tally Excel exports and writes the styled Excel working. https://github.com/gitbrent/xlsx-js-style · https://sheetjs.com
- **PDF.js 3.11.174** (Apache License 2.0), Mozilla. Reads the text of GST portal PDFs. Loaded with `isEvalSupported: false` and font loading off, so PDFs are only read as text. https://github.com/mozilla/pdf.js

- **GST rate history** (khata-standard `hsn-common`, CC-BY-4.0, Copyright (c) 2025 Chirag Patnaik and khata-standard contributors): HSN-wise rates before and from 22 September 2025, parsed from CBIC Notifications 9/2025 and 19/2025-CT(Rate). Used as a cross-check and guide; the client's invoices decide. https://github.com/NakliTechie/khata-standard
- **fuzzball.js 2.2.6 lite** (MIT, nol13): fuzzy matching of invoice numbers between the books and GSTR-2B. https://github.com/nol13/fuzzball.js
- **ml-isolation-forest 0.1.0** with ml-array-max, ml-array-min, is-any-array (MIT, mljs): the "Unusual bills" check, learned from the client's own vouchers on this PC. https://github.com/mljs/isolation-forest
- **HSN / SAC master**: the GSTN HSN_SAC.xlsx as converted in mhdstk/gst-master-data (MIT License, Copyright (c) 2026 Shaheen TK). https://github.com/mhdstk/gst-master-data

- **Uiverse.io components** (MIT License, Copyright (c) 2023 Uiverse.io): ideas for the primary button (SelfMadeSystem), outlined icon buttons (vinodjangid07), save icon (ilkhoeri), switch (ICe1BotMaker), input focus (saidbl1), checkbox (lenin55), the word loader (kennyotsu, fresh-lizard-20, MIT, Copyright (c) kennyotsu (kotsu)) and the run lights (dexter-st, honest-husky-81, MIT, Copyright (c) dexter-st), adapted to the page's colour tokens. https://github.com/uiverse-io/galaxy
- **pdf-lib 1.17.1** (MIT): builds the filing pack PDF on the PC. https://github.com/Hopding/pdf-lib
- **idb-keyval 6.3.0** (Apache-2.0): keeps saved work in the browser's IndexedDB so it is not lost when the small localStorage is full. https://github.com/jakearchibald/idb-keyval
- Ideas only (no code) from **tally-database-loader** (MIT, Dhananjay Gokhale): reading Tally's bill-wise details through the XML server, and incremental reading. https://github.com/dhananjay1405/tally-database-loader
- **Tesseract.js 5.1.1** and tesseract.js-core 5.1.1 (Apache-2.0), with the English data from tessdata (best_int, Apache-2.0): in the office copy only, reads scanned P&L / balance sheet PDFs on the PC. https://github.com/naptha/tesseract.js
- **wink-nlp 2.4.0** with wink-eng-lite-web-model 1.8.1 (MIT, WinkJS): in the office copy only, picks the sentences of the ICAI Technical Guide that fit each finding. https://winkjs.org/wink-nlp/

Page references are to publications of the GST & Indirect Taxes Committee of the Institute of Chartered Accountants of India (ICAI); their text is not included.

## Auto mode helper (auto folder, optional)
- **playwright-core** (Microsoft, Apache-2.0): installed by `GSTR-9 Desk Auto.bat` from npm; drives the Microsoft Edge already on the PC.
- **Node.js** (OpenJS Foundation, MIT): used if installed, or a private copy downloaded from nodejs.org by the .bat.
- **tally-database-loader** (MIT License, Copyright (c) 2021 Dhananjay Gokhale): the method for reading Tally vouchers, i.e. a TDL report sent inside each XML request with rows returned as numbered fields, is adapted from it in `auto.cjs` (`tallyVouchers`). Nothing is installed in Tally and nothing is written to it. https://github.com/dhananjay1405/tally-database-loader

## TeX Gyre Pagella (regular and bold, a small set of characters)

Used in the PDF format "Annual return draft". By GUST e-foundry, based on URW Palladio L. GUST Font License (LPPL 1.3c or later), https://www.gust.org.pl/fonts/licenses/GUST-FONT-LICENSE.txt. Changed only by leaving out unused characters.
