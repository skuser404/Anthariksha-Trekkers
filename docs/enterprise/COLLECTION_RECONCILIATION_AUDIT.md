# COLLECTION_RECONCILIATION_AUDIT.md — Trek Lead Collection Reporting & Financial Controls

**Audit Verdict:** `PASS (RPC Controls & Edge Alert Isolation)` / `NOT TESTED (Live Staging Ledger Transaction)`
**Readiness:** `STAGING READY`

| Check | Status | Verification Method | Evidence |
|---|---|---|---|
| Lead collection submission NEVER alters authoritative paid balance directly | `PASS` | `sql35` + Edge test | `lead_submit_collection_report` inserts `'awaiting_verification'` into `collection_reports` only; `bookings.total_paid_paise` and `payment_status` stay unchanged until `admin_verify_collection_report(..., 'verified')`. |
| Cash receipt ref (`AT-CASH-...`) & mandatory UPI reference + duplicate index | `PASS` | `sql35` schema & RPC check | Enforces `char_length(upi_reference) >= 4` for UPI, generates server `AT-CASH-...` ref for cash, and creates partial unique index `collection_reports_upi_dedupe_uidx`. |
| Blocks negative amounts, zero amounts & collections exceeding `outstanding_paise` | `PASS` | `sql35` RPC check | Raises exception if `p_amount_paise <= 0` or `> v_b.outstanding_paise`. |
| Admin verification atomically updates ledger + audit history (`collection_verifications`) | `PASS` | `sql35`, `CollectionMonitoringView.jsx` | Calls `admin_record_payment` atomically, logs `collection_verifications` + `audit_log`, generates receipt PDF (`booking-documents`), and dispatches verified customer email. |
| Lead-wise / departure-wise filtering & formula-safe reconciliation CSV export | `PASS` | `CollectionMonitoringView.jsx`, `test_operations_extension.mjs` | Uses `buildSanitizedCsv` escaping Excel formula prefixes. |
| Integer-paise math across all totals, paid, and outstanding balances | `PASS` | All frontend & SQL math | Uses integer `*_paise` columns throughout (`inrToPaise` / `bigint`/`integer`). |
