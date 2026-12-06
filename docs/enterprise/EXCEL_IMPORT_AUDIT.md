# EXCEL_IMPORT_AUDIT.md — XLSX/CSV Import, Matching & Export Injection Security

**Audit Verdict:** `PASS (Local Parser, Validation & Formula-Sanitization Suite)`
**Readiness:** `STAGING READY`

| Check | Status | Verification Method | Evidence |
|---|---|---|---|
| Authentic `.xlsx` binary ZIP/XML + `.csv` parsing | `PASS` | `scripts/test_operations_extension.mjs` | Parsed real deflate-compressed OOXML `.xlsx` archive (`xl/sharedStrings.xml` + `xl/worksheets/sheet1.xml`) and RFC-4180 `.csv`. |
| Rejects wrong extensions, corrupted archives & oversized payloads | `PASS` | `scripts/test_operations_extension.mjs` + `spreadsheetImport.js` | Rejects `.xlsm`, invalid `PK` magic bytes, malformed ZIP directories, `> 5 MB` files, and `> 2500` rows. |
| Validates duplicate email, missing name, invalid email, trek & date mismatch | `PASS` | `scripts/test_operations_extension.mjs` | Correctly flagged all 5 invalid states (`duplicate_email`, `missing_name`, `invalid_email`, `trek_mismatch`, `date_mismatch`) leaving only 1 valid row and emitting downloadable error CSV. |
| Imported spreadsheets cannot override authoritative payment/amount fields | `PASS` | Code inspection (`spreadsheetImport.js`, `GroupUpdatesView.jsx`) | Matching uses `booking_id`/`email` against DB `bookings` rows purely for name/pax coordination; zero DB financial columns accept upload writes. |
| Spreadsheet CSV export formula injection prevention | `PASS` | `scripts/test_operations_extension.mjs` | `sanitizeCsvCell` prefixes `=`, `+`, `-`, `@`, `\t`, `\r` payloads safely with `'`. |
