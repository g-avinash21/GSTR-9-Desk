# Third-party notices

GSTR-9 Desk embeds these libraries inside index.html:

- **xlsx-js-style 1.2.0** (Apache License 2.0), a fork of SheetJS Community Edition 0.18.5 (Apache License 2.0). Reads Tally Excel exports and writes the styled Excel working. https://github.com/gitbrent/xlsx-js-style · https://sheetjs.com
- **PDF.js 3.11.174** (Apache License 2.0), Mozilla. Reads the text of GST portal PDFs. Loaded with `isEvalSupported: false` and font loading off, so PDFs are only read as text. https://github.com/mozilla/pdf.js

- **HSN / SAC master**: the GSTN HSN_SAC.xlsx as converted in mhdstk/gst-master-data (MIT License, Copyright (c) 2026 Shaheen TK). https://github.com/mhdstk/gst-master-data

The optional assistant (not embedded) uses **llama.cpp** (MIT) and models from Hugging Face under their own licences: Qwen3-4B-Instruct-2507 and Qwen2.5-1.5B-Instruct (Apache 2.0), LFM2.5-1.2B and LFM2-350M (LFM Open License v1.0). Check each licence before use.

- **Uiverse.io components** (MIT License, Copyright (c) 2023 Uiverse.io): ideas for the primary button (SelfMadeSystem), outlined icon buttons (vinodjangid07), save icon (ilkhoeri), switch (ICe1BotMaker), input focus (saidbl1), checkbox (lenin55) and the loader (musashi-13), adapted to the page's colour tokens. https://github.com/uiverse-io/galaxy

Page references are to publications of the GST & Indirect Taxes Committee of the Institute of Chartered Accountants of India (ICAI); their text is not included.

## Auto mode helper (auto folder, optional)
- **playwright-core** (Microsoft, Apache-2.0): installed by `GSTR-9 Desk Auto.bat` from npm; drives the Microsoft Edge already on the PC.
- **Node.js** (OpenJS Foundation, MIT): used if installed, or a private copy downloaded from nodejs.org by the .bat.
- **tally-database-loader** (MIT License, Copyright (c) 2021 Dhananjay Gokhale): the method for reading Tally vouchers, i.e. a TDL report sent inside each XML request with rows returned as numbered fields, is adapted from it in `auto.cjs` (`tallyVouchers`). Nothing is installed in Tally and nothing is written to it. https://github.com/dhananjay1405/tally-database-loader
