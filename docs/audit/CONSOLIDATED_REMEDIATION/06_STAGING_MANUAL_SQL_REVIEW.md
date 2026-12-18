# 06 — Staging: manual SQL review and run guide

Date: 15 December 2026. **Staging only** (project `uygidabjpzbcmmgwnrku`).

Every file named here is **PREPARED FOR MANUAL REVIEW — NOT EXECUTED**. I did not connect to staging. You run each file yourself in the Supabase SQL editor, after reviewing it.

**Before every file**
1. Check that the dashboard URL contains `uygidabjpzbcmmgwnrku`.
2. If it contains anything else, close the tab.

---

## 1. What staging has (from your reports)

| Item | Your report |
|---|---|
| Installed before this audit | 33, 35, 47, 50, 52 |
| Run by you since | 66, 67 (verification), 68, 70, 72, 74, 62, 76 |
| Step 67 result | CP-01…CP-08 PASS; CP-09 INFO (no enabled popups); CP-10 INFO (no coupon uses) |
| Functions | All SECURITY DEFINER with `search_path = pg_catalog, pg_temp`; RLS on for every public table |
| Not installed | 60 (online payments, deferred) |
| WhatsApp API | Off |

---

## 2. Results still needed before steps 78, 80 and 82

The verification outputs below were **not** in your reports. Each file is read-only (one `SELECT`).

| Run | File | Expected | Why it matters |
|---|---|---|---|
| 1 | `63_OPERATIONS_REPORTING_VERIFICATION.sql` | all PASS / INFO | Step 78 replaces `admin_report` |
| 2 | `69_COMMUNICATIONS_AND_WHATSAPP_VERIFICATION.sql` | all PASS / INFO | The booking form uses the step 68 consent fields |
| 3 | `71_BOOKING_REQUESTS_STAGES_AND_TICKETS_VERIFICATION.sql` | all PASS / INFO | Step 78 builds on the step 70 `admin_create_ticket` |
| 4 | `73_OPERATIONS_DEPARTURES_ATTENDANCE_INCIDENTS_VERIFICATION.sql` | all PASS / INFO | Departure linking with custom trips |
| 5 | `75_CUSTOMER_MANAGEMENT_AND_GRIEVANCES_VERIFICATION.sql` | all PASS / INFO | CD-13 |
| 6 | `77_REPORTS_DASHBOARD_AND_EXPORTS_VERIFICATION.sql` | all PASS / INFO | The reports screen and exports need step 76 |
| 7 | **new** `S01_STAGING_REMEDIATION_STATUS_READ_ONLY.sql` | 74 = `LATEST`; 78, 80, 82 = `NOT_INSTALLED` | Status before you start (simulation `t_s01`, 22/22) |

**If S01 shows 74 = `OLDER VERSION`**
- Run `74_CUSTOMER_MANAGEMENT_AND_GRIEVANCES_MIGRATION.sql` again. It is re-runnable (simulation MIG-02 in `t_step74`).
- Then run 75.

**Two more read-only checks for the security decisions (SF-01 and SF-02).** They return role names and flags, no user ids:

```sql
-- SF-01: which active admin assignments are exempt from MFA
select ara.role_key, ara.is_active, ara.require_mfa,
       exists (select 1 from auth.mfa_factors f where f.user_id = ara.user_id and f.status = 'verified') as has_factor
  from public.admin_role_assignments ara order by 1;

-- SF-02: session registry settings
select session_registry_enforced, max_session_hours, idle_timeout_minutes, step_up_minutes
  from public.admin_security_settings where id = 1;
```

Send me the outputs, as CSV or screenshots. **Do not paste keys, passwords or `.env` contents.**

---

## 3. Run order

Run each pair only after the previous pair's verification reads PASS.

| Order | File | What a correct run shows | Stop if |
|---|---|---|---|
| A1 | `78_CUSTOM_TRIP_TICKETS_MIGRATION.sql` | `STEP78: reports updated; visitors still cannot run them.` then `STEP78_OK` | any `STEP78 PREFLIGHT` or `POST-CHECK` error (the transaction rolls back by itself) |
| A2 | `79_CUSTOM_TRIP_TICKETS_VERIFICATION.sql` | CT-01…CT-06 PASS; CT-07 INFO = 0; CT-08 INFO = count | any FAIL |
| — | (optional) a notice `STEP78 NOTE: a trek row with id 'custom' exists` | tell me; step 78 does not use that row | — |
| B0 | **Decide O-06** (see 08) | — | undecided |
| B1 | `80_ADMIN_READ_BOUNDARIES_MIGRATION.sql` | `STEP80_OK` | any error |
| B2 | `81_ADMIN_READ_BOUNDARIES_VERIFICATION.sql` | RB-01…RB-03 PASS; RB-04…RB-06 INFO role lists | any FAIL |
| C1 | `82_COUPON_WRITE_PATHS_MIGRATION.sql` | `STEP82_OK` | any error |
| C2 | `83_COUPON_WRITE_PATHS_VERIFICATION.sql` | CW-01…CW-03 PASS; CW-04 INFO shows ATNEWYEAR2027 unchanged | any FAIL |
| D | `S01_STAGING_REMEDIATION_STATUS_READ_ONLY.sql` | 78, 80, 82 = `INSTALLED` | any `PARTIAL` |
| E | Manual QA in [05_TEST_AND_QA_PLAN.md](05_TEST_AND_QA_PLAN.md) §3 | QA-01…QA-15 as expected | — |

**Rollback, only if needed**
- 82R: no ordering constraint.
- 80R: no ordering constraint.
- 78R must run **before** 70R or 62R; those rollbacks refuse otherwise.
- 78R refuses once a custom-trip booking exists, because it would need a placeholder trek. Tell me if that happens. Do not create a trek to get past it.
- Success notices: `STEP82R_OK`, `STEP80R_OK`, `STEP78R_OK`.

---

## 4. What to look for when reviewing each file

| File | Check |
|---|---|
| 78 | `alter column trek_id drop not null` and the **foreign key is not dropped** (78 contains no `drop constraint`); the CHECK `bookings_trip_identified`; the trigger allows NULL only with the ticketing marker; `admin_create_ticket` marks its four changes `-- step 78`; `grant … to authenticated` only |
| 78R | Restores the step 70 / step 62 function texts. The refusal message when custom-trip bookings exist. No `delete` or `update` of rows. |
| 80 | One `drop policy` (`audit_admin_read`) and one re-created policy (`profiles_admin_read`). `profiles_self_read` is not touched. |
| 80R | The two step 05 policies, verbatim |
| 82 | Two `drop policy` statements (coupon write policies). The read policies are not touched. |
| 82R | The two step 05 policies, verbatim |
| 79, 81, 83, S01 | A single `with … select`; no `insert`, `update`, `delete`, `alter`, `create` or `drop` (checked by `test_consolidated_remediation.mjs`) |

Every file:
- carries `PREPARED FOR MANUAL REVIEW — NOT EXECUTED.` in its header;
- names only the staging project.

The migration and rollback files (78, 78R, 80, 80R, 82, 82R) each run in one transaction (`begin … commit`), so a failure changes nothing. The verification files are a single read-only `SELECT`. The only `drop constraint` is in 78R, which removes the step 78 CHECK; the foreign key is never dropped.

---

## 5. Frontend dependencies (for when you decide to deploy to staging)

| Frontend change | Needs on the database | Without it |
|---|---|---|
| Ticket form: Custom trip option | step 78 | The custom trip is refused with "Custom trips need database update 78…". Catalogue tickets work (step 70). |
| Ticket form: retry keeps the request id | step 70 (installed) | — |
| Booking form: structured contact fields | steps 68 and 70 (installed) | It falls back to the older enquiry function, and the channel is not stored |
| Reports screen | step 76 (installed); 62 as a fallback | Banner; export disabled |
| Customer 360 channel and e-mail history | step 68 (installed) | Legacy tag; empty history |

**Deploy order on staging:** run the SQL (A–D) first, then deploy the frontend, then run the QA (E). The frontend is backward-compatible, so the reverse order does not break pages, but the custom-trip option will refuse until step 78 is in.
