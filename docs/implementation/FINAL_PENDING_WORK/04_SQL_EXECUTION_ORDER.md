# 04 — Manual Staging SQL Execution Order

**Dashboard Destination:** Supabase Dashboard → **Staging Project ONLY** (confirm the project URL matches Staging, NOT Production) → **SQL Editor → New Query**.
**Never run these files on Production.** Production lacks Step `43+` and requires its own reviewed package (`docs/completion/PRODUCTION_DEPLOYMENT_READINESS_REPORT.md`).
**Never run files in `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/` as forward migrations**, and **never run superseded Gemini files `84`, `84R`, or `85`.**

All SQL files below live in `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/` unless explicitly noted otherwise.

---

## Phase A — Immediate Preflight, Security Fix & Missing Verifications

1. `S00_STAGING_STEP_STATUS_READ_ONLY.sql` (read-only SELECT)
   - **Expect:** Row `01 identity` = `STAGING`; Steps `66`–`76` show `INSTALLED`. If any prerequisite shows `NOT_INSTALLED`, install that prerequisite first (`00_README_EXECUTION_GUIDE.md`).
2. `65_RESEARCH_DATA_PUBLIC_ACCESS_FIX.sql` (**Recommended immediately**)
   - **Expect:** `COMMIT` with public `accommodations` read policy restricted to verified/approved rows.
3. Missing read-only verifications for earlier steps (`63`, `69`, `71`, `73`, `75`, `77`):
   - `63_OPERATIONS_REPORTING_VERIFICATION.sql` → **Expect:** all `PASS` / `INFO`.
   - `69_COMMUNICATIONS_AND_WHATSAPP_VERIFICATION.sql` → **Expect:** all `PASS` / `INFO`.
   - `71_BOOKING_REQUESTS_STAGES_AND_TICKETS_VERIFICATION.sql` → **Expect:** all `PASS` / `INFO`, `BT-14` (`admin_create_ticket` retry fix) = `PASS`.
   - `73_OPERATIONS_DEPARTURES_ATTENDANCE_INCIDENTS_VERIFICATION.sql` → **Expect:** all `PASS` / `INFO`.
   - `S01_STAGING_REMEDIATION_STATUS_READ_ONLY.sql` → **Expect:** Step `74 = LATEST` (if `OLDER VERSION`, re-run `../74_CUSTOMER_MANAGEMENT_AND_GRIEVANCES_MIGRATION.sql` first), and `78`, `80`, `82` = `NOT_INSTALLED`.
   - `75_CUSTOMER_MANAGEMENT_AND_GRIEVANCES_VERIFICATION.sql` → **Expect:** all `PASS` / `INFO`.
   - `77_REPORTS_DASHBOARD_AND_EXPORTS_VERIFICATION.sql` → **Expect:** all `PASS` / `INFO`.

---

## Phase B — Priority Catalogue, Research Workflow & Optional Staging Price Fix

4. `53_TRIP_LIFECYCLE_AND_BOOKING_GUARD_VERIFICATION.sql` (before Step `54`) → **Expect:** `V-01`..`V-13` `PASS`.
5. *(Owner Approval Required)* `54_PRIORITY_CATALOGUE_STATUS_UPDATE.sql` → then re-run `53_TRIP_LIFECYCLE_AND_BOOKING_GUARD_VERIFICATION.sql` → **Expect:** Priority trips untouched; Coming soon trips updated safely.
6. *(When enabling research candidate review)* `58_RESEARCH_CANDIDATES_AND_APPROVAL_WORKFLOW_MIGRATION.sql` → `59_RESEARCH_CANDIDATES_AND_APPROVAL_WORKFLOW_VERIFICATION.sql` → **Expect:** `R-01`..`R-12` `PASS`.
7. *(Optional, Staging Only — run `audit_log` check inside file header first)* `64_STAGING_PRICE_RECONCILIATION.sql` → **Expect:** `COMMIT` updating Kudremukh `2000 -> 4499` / Coorg `7997 -> 6999` only if untouched since `2026-11-27`.

---

## Phase C — Consolidated Security & Ticketing Remediation (`78`–`83`)

8. *(Confirm Owner Decision O-12 first)* `78_CUSTOM_TRIP_TICKETS_MIGRATION.sql` → **Expect:** `STEP78_OK`.
9. `79_CUSTOM_TRIP_TICKETS_VERIFICATION.sql` → **Expect:** `CT-01`..`CT-06` `PASS`, `CT-07` `INFO = 0`.
10. *(Confirm Owner Decision O-06 first)* `80_ADMIN_READ_BOUNDARIES_MIGRATION.sql` → **Expect:** `STEP80_OK`.
11. `81_ADMIN_READ_BOUNDARIES_VERIFICATION.sql` → **Expect:** `RB-01`..`RB-03` `PASS`.
12. `82_COUPON_WRITE_PATHS_MIGRATION.sql` → **Expect:** `STEP82_OK`.
13. `83_COUPON_WRITE_PATHS_VERIFICATION.sql` → **Expect:** `CW-01`..`CW-03` `PASS`, `ATNEWYEAR2027` unchanged.
14. Re-run `S01_STAGING_REMEDIATION_STATUS_READ_ONLY.sql` → **Expect:** `78`, `80`, `82` all = `INSTALLED`.

---

## Phase D — New Year 2027 Campaign, Certificates, Batches & Enterprise Reviews (`90`–`97`)

15. `S02_NEW_YEAR_2027_STATUS_READ_ONLY.sql`
    - **Expect:** Row `84_NY27 (DO NOT RUN; must read "no")` = **`no`**. STOP immediately if `YES`.
16. `90_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_MIGRATION.sql` → `91_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_VERIFICATION.sql`
    - **Expect:** `COMMIT`, then `PK-01`..`PK-12 = PASS`, `PK-13`..`PK-15 = INFO`.
17. `92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION.sql` → `93_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_VERIFICATION.sql`
    - **Expect:** `COMMIT`, then `CE-01`..`CE-08`, `BA-01`, `GA-01`..`GA-03 = PASS`.
18. `94_NEW_YEAR_2027_CAMPAIGN_SEED.sql` → `95_NEW_YEAR_2027_CAMPAIGN_VERIFICATION.sql`
    - **Expect:** `COMMIT`, then `NY-01`..`NY-08 = PASS`, `IN-03` shows 4 draft/closed/unpriced options and `IN-04` shows 19 pending review items.
19. `96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql` → `97_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_VERIFICATION.sql`
    - **Expect:** `COMMIT`, followed by all `OK` checks in `97`.

---

## Phase E — Deferred Only (Do Not Run Until Provider Contract Signed)

- `60_ONLINE_PAYMENT_GATEWAY_MIGRATION.sql` → `61_ONLINE_PAYMENT_GATEWAY_VERIFICATION.sql` (`online_payments_enabled` remains `false`).
