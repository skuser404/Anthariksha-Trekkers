# 19 — Enterprise Trek Lead Operations Report

**Date:** 2026-12-20  
**Scope:** End-to-end Trek Lead Operations Suite spanning Admin Plan creation, `.xlsx`/`.xls`/`.csv` participant sheet validation & import, SHA-256 expiring portal assignment emails, the upgraded **9-Section Trek Lead Portal**, and Staging SQL migration Step `99`.

---

## 1. Admin Operations Extension (`TrekLeadManagementView` & `TrekLeadParticipantSheetPanel`)

- **Component:** [TrekLeadParticipantSheetPanel.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/TrekLeadParticipantSheetPanel.jsx) wired into Tab 4 (`4. Trek Plans, Sheets & Reports`) of [TrekLeadManagementView.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/TrekLeadManagementView.jsx).
- **Capabilities:**
  - Create or update structured Trek Plans (`trek_lead_plans`) mapped to trek package, location (`TREK_LOCATION_OPTIONS`), departure date, reporting time, and optional linked operational departure.
  - Multi-guide roster (`trek_lead_plan_guides`) with emergency phone notes.
  - **Client-side Spreadsheet Validator (`parseSpreadsheetBuffer` + `validateParticipantSheetRows`):** Accepts `.xlsx`, XML `.xls` (SpreadsheetML), and `.csv`, rejects legacy binary BIFF `.xls` with explicit guidance, flags duplicate emails, missing names, invalid phone numbers, negative fees, and balance mismatches (`Paid + Pending != Expected`), renders an error preview, and exports `Invalid Rows (.xlsx)` via `triggerXlsxDownload`.
  - **Expiring Assignment Dispatch (`ops_send_lead_plan_assignment` in `operationsOps.ts`):** Generates a 24-byte random URL token, stores only its SHA-256 `token_hash` and `token_prefix` in `trek_lead_plan_tokens` with configurable TTL, stamps `assignment_sent_at`, and dispatches the assignment link (`/trek-lead?plan=<id>&token=<raw>`) without placing any passwords in email logs.
  - **Report & Evidence Audit:** Displays latest attendance percentages, offline field ledger sums, submitted report version history, short-lived signed URL previews (`ops-evidence`), and Admin Approve / Request Corrections controls via `admin_review_plan_report`.

---

## 2. Upgraded 9-Section Trek Lead Field Portal (`src/trekLead/TrekLeadPortal.jsx`)

Preserves all existing departure/pickup/bus/collection flows while exposing all 9 dedicated sections under strict RBAC isolation:
1. **Accounts:** Signed-in profile, RBAC boundary matrix (`OPS_PERMISSIONS_MATRIX`), access expiry date, and URL assignment token verification (`resolve_lead_plan_token` followed by `window.history.replaceState` URL scrubbing).
2. **Trek Plans:** Active `trek_lead_plans` summary, departure pickups, briefing notes, and assigned count.
3. **History of Plans:** Completed/historical `trek_lead_plans` and `trek_lead_assignments` timeline.
4. **Trek Guides:** Assigned co-guides plus departure bus/operator/driver contacts.
5. **Assigned Participants:** Search input + searchable participant selector auto-filling booking ref, phone, email, pickup point, total expected, pre-paid, and calculated balance; includes pickup status toggle buttons.
6. **Attendance:** Per-participant check-in or manual batch counts validated through `calculateAttendanceSummary` (rejects `present + absent > total` or negative integers), committed atomically via `lead_record_plan_attendance` RPC.
7. **Payment Collection:** Separate immutable **Offline Field Ledger** (`lead_submit_plan_collection`) with Cash/UPI/Card/Authorized method validation (`validateFieldCollectionInput`) — gateway booking payment records remain isolated and unaltered until verified by Admin Finance.
8. **Trek Reports:** Structured completion report composer with `buildReportVersionSnapshot` version tracking (`v1`, `v2`, ...) via `lead_submit_plan_report` RPC plus Admin review feedback banner.
9. **Photo Uploads:** Multi-category JPEG/PNG/WebP uploader (up to 5 MB) writing to private `ops-evidence` storage bucket (`trek_lead_evidence_photos`) and previewing exclusively via expiring signed URLs.

---

## 3. Staging Database Package (Pending Manual Owner Execution)

- `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/99_TREK_LEAD_OPERATIONS_SUITE.sql`
- `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/99V_TREK_LEAD_OPERATIONS_VERIFICATION.sql`
- `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/99R_TREK_LEAD_OPERATIONS_ROLLBACK.sql`

*(Not executed automatically; UI degrades cleanly with migration banner until applied manually in Staging `uygidabjpzbcmmgwnrku`.)*

---

## 4. Verification Summary

- `node scripts/test_operations_extension.mjs`: **4 passed, 0 failed**.
- `node scripts/test_phase5_trek_lead_suite.mjs`: **9 passed, 0 failed**.
- `node scripts/test_iam.mjs`: **55 passed, 0 failed**.
- `npm.cmd run build:staging`: Clean bundle compilation.
