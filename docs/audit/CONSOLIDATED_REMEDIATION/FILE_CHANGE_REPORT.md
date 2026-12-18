# File-by-file change report

Date: 15 December 2026.

This report lists only the files this audit created or changed. Nothing was committed, pushed or deployed. The working tree already held many uncommitted changes from earlier briefs and from Gemini; those are **not** listed here and were not reverted.

**Git visibility**
- `docs/security/` is excluded by `.git/info/exclude:9`, so the simulation files do not show in `git status`.
- `ANTHARIKSHA_PRODUCTION_SQL/` is git-ignored (`.gitignore:77`); this audit did not change it.

---

## 1. Prepared SQL — staging only (new; PREPARED FOR MANUAL REVIEW — NOT EXECUTED)

| File | Purpose | Findings |
|---|---|---|
| `ANTHARIKSHA_STAGING_SQL/78_CUSTOM_TRIP_TICKETS_MIGRATION.sql` | Nullable `bookings.trek_id` (foreign key kept), CHECK `bookings_trip_identified`, guard trigger, `admin_create_ticket` with custom trips, `revenue_by_trip` grouping | CD-01, CD-02, CD-03, CD-09 |
| `…/78R_CUSTOM_TRIP_TICKETS_ROLLBACK.sql` | Exact restore of the step 70 / step 62 function texts | — |
| `…/79_CUSTOM_TRIP_TICKETS_VERIFICATION.sql` | CT-01…CT-08, read-only | — |
| `…/80_ADMIN_READ_BOUNDARIES_MIGRATION.sql` | Drop `audit_admin_read`; narrow `profiles_admin_read` | SF-04, SF-05 |
| `…/80R_ADMIN_READ_BOUNDARIES_ROLLBACK.sql` | Step 05 policies, verbatim | — |
| `…/81_ADMIN_READ_BOUNDARIES_VERIFICATION.sql` | RB-01…RB-06, read-only | — |
| `…/82_COUPON_WRITE_PATHS_MIGRATION.sql` | Drop `coupons_admin_write`, `coupon_redemptions_admin_write` | SF-07 |
| `…/82R_COUPON_WRITE_PATHS_ROLLBACK.sql` | Step 05 policies, verbatim | — |
| `…/83_COUPON_WRITE_PATHS_VERIFICATION.sql` | CW-01…CW-04, read-only | — |
| `…/S01_STAGING_REMEDIATION_STATUS_READ_ONLY.sql` | Status of 78/80/82 and the step 74 version, read-only | CD-13 |

The 78 and 78R files were generated from the installed step 70 and step 62 texts, with the step 78 changes marked `-- step 78`. Their notices were then relabelled, so that a run of 78 no longer prints the copied `STEP62_OK` line.

## 2. Existing SQL edited (rollback guards only)

| File | Change | Why |
|---|---|---|
| `ANTHARIKSHA_STAGING_SQL/62R_OPERATIONS_REPORTING_ROLLBACK.sql` | New first block: refuses while step 76 (`admin_operations_report`) or step 78 (`bookings_trip_identified`) is installed | CD-10 |
| `ANTHARIKSHA_STAGING_SQL/70R_BOOKING_REQUESTS_STAGES_AND_TICKETS_ROLLBACK.sql` | One more guard after the 72/74 guard: refuses while step 78 is installed | CD-10 |
| `ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md` | New section "Steps 78 → 83" (run order, dependencies, rollback order) | — |

No migration body of an earlier step was changed.

## 3. Frontend — new modules

| File | Lines | Exports | Findings |
|---|---|---|---|
| `src/lib/ticketPayload.js` | 61 | `CUSTOM_TRIP`, `catalogueForTickets`, `ticketTrip`, `newRequestId`, `explainTicketError` | CD-01, CD-02, CD-04 |
| `src/lib/bookingRequest.js` | 99 | `WHATSAPP_CONSENT_VERSION`, `toE164`, `contactChoiceErrors`, `buildBookingRequest`, `isMissingRpc` | CD-05 |
| `src/lib/operationsReports.js` | 85 | `REPORTS`, `findReport`, `isMissingFunction`, `fetchReport`, `exportReport`, `explainReportError`, `MISSING_TEXT` | CD-06, SF-06 |

## 4. Frontend — edited files (surgical edits; layout and styling unchanged)

| File | Owner | Change | Findings |
|---|---|---|---|
| `src/admin/modules/TicketCreationForm.jsx` | Gemini | Database-first trip list; **Custom trip** option and trip-name field; one request id per ticket (kept on retry, renewed after success or a new enquiry); a preselected custom enquiry opens as a custom trip; submit uses `ticketTrip`; plain error messages | CD-01, CD-02, CD-04 |
| `src/admin/modules/OperationsReportsView.jsx` | Gemini (untracked) | Reports from the server catalogue only (step 76, step 62 fallback); missing-step banner; CSV only through `admin_export_report`; export button disabled unless the data is from step 76; browser CSV builder removed | CD-06, SF-06 |
| `src/components/BookingModal.jsx` | Gemini | Channel text no longer appended to special requests; a new **unticked** "messages about this booking on WhatsApp" box, required only for the WhatsApp channel; server-matching phone rule; contact choices passed as structured values | CD-05 |
| `src/admin/modules/BusinessFinanceView.jsx` | Gemini | Channel read from `preferred_contact_channel` (legacy tag only as a fallback); e-mail history uses `user_id, recipient_masked` | CD-05, CD-07 |
| `src/lib/bookingService.js` | shared | `submitCustomerEnquiry` gets an optional `contact` argument. It tries `customer_submit_booking_request` first, falls back to the existing functions only when that function is missing, and returns `contactSaved`. | CD-05 |

**Not edited** (standing instructions): `src/admin/Dashboard.jsx` (CD-08 proposed only) and `package.json`.

## 5. Tests

| File | Status | Note |
|---|---|---|
| `scripts/test_consolidated_remediation.mjs` | new, 16 tests | Static and unit tests: CD-01, CD-05, SF-06, SQL labels and staging ref, SQL 78/80/82 content, read-only verification files including S01, rollback order |
| `scripts/test_operations_whatsapp_campaign.mjs` | **2 assertions changed** | Test 3 and test 5 asserted the old implementation. Each was replaced by a stricter assertion on the new one; see 05 §2. |
| `docs/security/test_harness/catalogue50/t_step78.mjs` | new | 42 assertions |
| `docs/security/test_harness/catalogue50/t_step80.mjs` | new | 28 assertions |
| `docs/security/test_harness/catalogue50/t_step82.mjs` | new | 24 assertions |
| `docs/security/test_harness/catalogue50/t_client_parity.mjs` | new | 24 phone inputs, client vs server |
| `docs/security/test_harness/catalogue50/t_s01.mjs` | new | 22 assertions |

## 6. Documentation (new)

The full set is in `docs/audit/CONSOLIDATED_REMEDIATION/`:

| File | Content |
|---|---|
| `00_MASTER_AUDIT_REPORT.md` | Master audit report |
| `01_CONFIRMED_DEFECTS.md` | CD-01…CD-13 |
| `02_SECURITY_FINDINGS.md` | SF-01…SF-13 |
| `03_DATABASE_REMEDIATION_PLAN.md` | Database remediation plan |
| `04_FRONTEND_BACKEND_INTEGRATION.md` | Frontend ↔ backend integration trace |
| `05_TEST_AND_QA_PLAN.md` | Test results and manual QA plan |
| `06_STAGING_MANUAL_SQL_REVIEW.md` | Staging SQL review and run guide |
| `07_PRODUCTION_RECONCILIATION_PLAN.md` | Production reconciliation plan |
| `08_OWNER_CONFIRMATIONS_REQUIRED.md` | Owner confirmations O-01…O-31 |
| `09_FINAL_ACCEPTANCE_CHECKLIST.md` | Final acceptance checklist |
| `FILE_CHANGE_REPORT.md` | This file |

## 7. Rollback of the code changes (no database involved)

- Delete the three new `src/lib/*.js` modules, the new test files and the new SQL files.
- Restore the four component files and `bookingService.js` from your editor history or from Gemini's copies. These files also hold earlier uncommitted work, so **do not** use `git checkout` on them; it would discard that work as well.
