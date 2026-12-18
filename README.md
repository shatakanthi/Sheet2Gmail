# Sheet2Gmail

Real-time web application that turns Excel (`.xlsx`, `.xls`, `.csv`) and pasted spreadsheet tables into direct Gmail compose draft links (`https://mail.google.com/mail/?view=cm&fs=1&...`).

## Features

- Upload `.xlsx`, `.xls`, `.xlsm`, `.xlsb`, `.ods`, or `.csv` files, or paste cells directly from Excel / Google Sheets (`Ctrl+V`).
- Automatic column detection (`Gmail / To`, `Subject`, `Context / Body`, `CC`, `BCC`) with live remapping dropdowns and multi-sheet switching.
- Real-time inline editing with instant Gmail link regeneration, URL safety/length indicator, and clipboard fallback for oversized drafts.
- Optional **Single Combined Gmail Link** (`BCC`, `To`, or `CC`) for all selected recipients.
- Status tracking (`Pending`, `Drafted`, `Sent`) persisted in `localStorage`, plus `.xlsx` export with generated draft links.

## Local Development

```bash
npm install
npm run dev
```

## Build & Test

```bash
npm test
npm run build
```

## Netlify Deployment

Configured via `netlify.toml` (`npm run build`, publishing `dist/`).
