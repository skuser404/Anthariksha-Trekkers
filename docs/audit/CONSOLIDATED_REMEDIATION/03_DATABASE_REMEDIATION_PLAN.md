# 03 — Database remediation plan

Date: 15 December 2026.

All SQL listed here is **PREPARED FOR MANUAL REVIEW — NOT EXECUTED**.
- No file was sent to any database.
- Every new file targets **staging only** (project `uygidabjpzbcmmgwnrku`). None contains the production project reference (checked by `scripts/test_consolidated_remediation.mjs`, test "SQL labels").
- Production gets **no** file from this audit. See [07_PRODUCTION_RECONCILIATION_PLAN.md](07_PRODUCTION_RECONCILIATION_PLAN.md).

---

## 1. Summary of prepared steps

| Step | File | Fixes | Type | Changes data? |
|---|---|---|---|---|
| 78 | `ANTHARIKSHA_STAGING_SQL/78_CUSTOM_TRIP_TICKETS_MIGRATION.sql` | CD-01, CD-02, CD-03, CD-09 | migration, one transaction | No rows changed. Schema: `bookings.trek_id` nullable, plus a CHECK and a trigger. Two functions replaced. |
| 78R | `…/78R_CUSTOM_TRIP_TICKETS_ROLLBACK.sql` | rollback of 78 | rollback | No rows changed. Refuses once a custom-trip booking exists. |
| 79 | `…/79_CUSTOM_TRIP_TICKETS_VERIFICATION.sql` | checks 78 | read-only, one `SELECT` | No |
| 80 | `…/80_ADMIN_READ_BOUNDARIES_MIGRATION.sql` | SF-04, SF-05 | migration, one transaction | No. Two policies changed. |
| 80R | `…/80R_ADMIN_READ_BOUNDARIES_ROLLBACK.sql` | rollback of 80 | rollback | No |
| 81 | `…/81_ADMIN_READ_BOUNDARIES_VERIFICATION.sql` | checks 80 | read-only | No |
| 82 | `…/82_COUPON_WRITE_PATHS_MIGRATION.sql` | SF-07 | migration, one transaction | No. Two policies dropped. |
| 82R | `…/82R_COUPON_WRITE_PATHS_ROLLBACK.sql` | rollback of 82 | rollback | No |
| 83 | `…/83_COUPON_WRITE_PATHS_VERIFICATION.sql` | checks 82 | read-only | No |

**Edited rollbacks** (the only existing SQL files changed; rollback guards only):
- `62R_OPERATIONS_REPORTING_ROLLBACK.sql` now refuses while step 76 or step 78 is installed.
- `70R_BOOKING_REQUESTS_STAGES_AND_TICKETS_ROLLBACK.sql` now refuses while step 78 is installed.

See CD-10.

---

## 2. Step 78: custom-trip tickets

**Preflight (the file stops with a message if any check fails)**
- Step 33 is installed: `bookings` and `admin_create_ticket` exist.
- Step 70 is installed: `customer_submit_booking_request` exists, and `admin_create_ticket` has the step 70 idempotency fix (`v_prior record`).
- Step 62 is installed: `admin_report` exists.
- The foreign key `bookings.trek_id → treks(id)` exists.
- A notice is printed if a trek row with id `custom` exists. Step 78 does not use or change such a row.

**What it changes**

| Object | Before | After |
|---|---|---|
| `bookings.trek_id` | `text not null references treks(id)` | `text references treks(id)` (nullable; **foreign key kept**) |
| CHECK `bookings_trip_identified` | — | `trek_id is not null or char_length(btrim(coalesce(trek_name,''))) >= 3` |
| Trigger `trg_bookings_custom_trip_guard` | — | Refuses a NULL `trek_id` (insert, or update from non-NULL) unless the ticketing marker `anth.via_ticketing_rpc = '1'` is set; error 42501 |
| `admin_create_ticket(jsonb)` | step 70 text; inserts `coalesce(v_trek_id,'custom')` | step 70 text with four marked changes (see CD-01); inserts `v_trek_id` (NULL for a custom trip); refuses unknown ids (P0002) |
| `admin_report(...)` `revenue_by_trip` | `group by b.trek_id` | custom trips listed as `(custom)`, one row per trip name |

**Kept unchanged**
- SECURITY DEFINER and `search_path = pg_catalog, pg_temp`.
- Grants: `authenticated` only, never `anon` (post-check).
- The permission check `fn_can_manage_ticketing`.
- Step-up for price overrides.
- Idempotency (`client_request_id`).
- The invoice, payment ledger, status history, spreadsheet sync and audit rows.

**Success output:** `STEP78: reports updated; visitors still cannot run them.` then `STEP78_OK`.

**Verification (79):** CT-01 to CT-06 must read PASS. CT-07 and CT-08 are INFO.
- CT-07: the number of trek rows created for custom trips. It must be 0.
- CT-08: the number of custom-trip bookings so far.

**Rollback (78R)**
- Restores the step 70 `admin_create_ticket` and step 62 `admin_report` texts exactly (simulation RB-05 compares md5).
- Drops the trigger, trigger function and CHECK, and restores NOT NULL.
- Refuses when step 78 is not installed.
- Refuses when any booking has a NULL `trek_id`: going back would need a placeholder trek, and this audit does not create one.
- Success output: `STEP78R_OK`.

**Simulation:** `docs/security/test_harness/catalogue50/t_step78.mjs`, 42/42.

---

## 3. Step 80: admin read boundaries

**Preflight**
- `has_admin_permission` exists (step 15).
- `audit_log_perm_select` exists (step 17). Without it, dropping the old policy would hide the audit log from everyone except through functions.
- `profiles_self_read` exists.

**What it changes**

| Policy | Before (step 05) | After |
|---|---|---|
| `audit_log.audit_admin_read` | `has_admin_role(array['super_admin','security_admin','root_infra_admin','read_only_auditor'])`, combined by OR with `audit_log_perm_select` | **dropped**: the audit log is read only through `audit.view` (`audit_log_perm_select`, which honours member grants and denies) |
| `profiles.profiles_admin_read` | `has_admin_role(null)`: every admin role except editor and viewer | `has_admin_permission('bookings','view')`, or, for `role = 'admin'` rows, `has_admin_permission('members','view')` |

`profiles_self_read` is not touched.

**Effect by role:** see SF-05 in [02_SECURITY_FINDINGS.md](02_SECURITY_FINDINGS.md).

**Success output:** `STEP80_OK`. **Verification (81):** RB-01 to RB-03 PASS; RB-04 to RB-06 are INFO lists of roles. **Rollback (80R):** recreates both step 05 policies verbatim; output `STEP80R_OK`. **Simulation:** `t_step80.mjs` 28/28.

**Owner decision before running:** O-06 (do security admins need customer profiles?). See 08.

---

## 4. Step 82: coupon write paths

**Preflight:** `admin_save_coupon(jsonb)` (step 50), `admin_save_coupon_rules(uuid, jsonb)` and `admin_void_coupon_redemption(uuid, text)` (step 66).

**What it changes**
- Drops `coupons_admin_write` and `coupon_redemptions_admin_write` (step 05, `FOR ALL to authenticated`).
- Read policies are unchanged.
- Post-check: no INSERT, UPDATE, DELETE or ALL policy for `authenticated` remains on either table.

**Why this is safe**
- The admin app writes coupons only through RPCs (`src/lib/couponAdmin.js`).
- Every function that writes these tables is SECURITY DEFINER, so it does not need a table policy (simulation FN-01 to FN-04).
- **ATNEWYEAR2027 is unchanged** (FN-05; verification CW-04 shows it as INFO).

**Success output:** `STEP82_OK`. **Verification (83):** CW-01 to CW-03 PASS; CW-04 INFO. **Rollback (82R):** recreates both step 05 policies verbatim; `STEP82R_OK`. **Simulation:** `t_step82.mjs` 24/24.

---

## 5. Order and dependencies

```
Already on staging (owner report): 33 35 47 50 52 62 66 68 70 72 74 76
                                    │
           ┌────────────────────────┼─────────────────────────┐
           ▼                        ▼                         ▼
   78 → 79 (needs 33, 62, 70)  80 → 81 (needs 05, 15, 17)  82 → 83 (needs 50, 66)
```

- The three pairs are independent of each other. The recommended order is 78, 80, 82, each followed by its verification.
- Do not start 78 until the step 70 and step 62 verifications (71 and 63) have been run and read PASS. Their results were not reported (see 06 and 08).
- Before 80: decide O-06.
- **Rollback order** (enforced by the guards):
  - 78R must run before 70R or 62R;
  - 76R must run before 62R;
  - 80R and 82R have no ordering constraint.

---

## 6. Not prepared (by design)

| Item | Reason |
|---|---|
| MFA policy change (SF-01) | Owner decision. Changing it can lock out admins without a factor. |
| Session registry flag check (SF-02) | Only a read-only query is given. |
| Step-up for coupon activation and release (SF-08) | Owner decision. |
| Export rate limit (SF-10) | The owner chooses the limit *N*. |
| Least-privilege review of the 39 `has_admin_role(null)` SELECT policies in step 05 (SF-09) | Phase 3. It needs a table-by-table owner review of which roles need which data. A blanket change could break admin screens. |
| Production fixes (CD-12, CD-01 on production, SF-04/05/07 on production) | Production lacks steps 45–76 and has no migration history table. A production-specific plan is needed (07). |
| Online payments (step 60) | Razorpay is deferred by instruction. |
| The seven other-application tables | Not owned by this project; not touched. |

---

## 7. Phase 3 proposal (owner review; no SQL prepared)

Step 05 has 39 SELECT policies that use `has_admin_role(null)` (40 uses in the file), which means "any admin role except editor and viewer". Step 17 later added `<table>_perm_select` policies that use module permissions. Where both exist, they combine by OR, so the broad role policy wins.

**Proposed method**
1. List, per table, the two policies and the roles each one admits (read-only query, owner-run).
2. For each table, the owner confirms which module permission should govern it.
3. Drop the role-only policy table by table, with a rollback and simulation per batch, as was done for `audit_log` and `profiles` in step 80.

Personal-data tables come first. Of the 39, these hold personal data: `bookings`, `coupon_redemptions`, `privacy_requests`, `contact_messages`, `planning_requests`, `user_legal_acceptances`, `user_marketing_preferences`, `cookie_consent_logs`, `marketing_suppression_list` and `guardian_consents`. `profiles` is handled by step 80. All 39 are SELECT policies; none of them grants writes.
