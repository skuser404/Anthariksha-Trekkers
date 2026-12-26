# 104 — Database, Backend & SQL Migration Acceptance (`102A`–`111`)

**Date:** 24 Dec 2026 · **Target for pending migrations:** Staging **ONLY** (`uygidabjpzbcmmgwnrku`). **Zero hosted SQL executed.** **NEVER run on Production (`nyeuhreixmpajemmhhwb`).**

---

## 1. Local Fixes & Isolated PostgreSQL Verification Completed

| Fix | Files | Proof |
|---|---|---|
| **SQL `105` N-5 (`new.batch_id` bypass)** | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql:75,100-107` | Added `v_new_parent_status` lookup on `UPDATE` when `new.batch_id is distinct from old.batch_id`; raises **`42501`** if target batch is `'approved'` or `'dispatched'`. **PGlite `sim_105_n5.mjs`: `8/8` PASS** (forward apply, `105V` `6/6`, insert block, move-to-approved block, move-to-dispatched block, `dispatched_at` update block, draft edit allowed, `105R` rollback leaving `0` triggers). |
| **SQL `105V` verification expanded** | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/105V_CERTIFICATE_BATCH_LOCKDOWN_VERIFICATION.sql:20-34,91-118` | Added `dispatched_at` to `02_status_update_revoked` + new check `06_items_guard_blocks_move_to_approved`. |
| **SQL `109R` paired-rollback guard (`N-6`)** | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/109R_PHASE2_BACKEND_SCHEMA_ROLLBACK.sql:6-12` | Added explicit header prohibition warning: roll back `admin-secure-ops` **before** running `109R`. |
| **PG 17.8 WASM Parser Check** | `105`, `105V`, `109R` | **`PARSE_OK`** (`16`, `1`, `14` statements). |
| **RPC Contract Check** | `node scripts/check_rpc_contracts.mjs` | **PASS** — `122` unique RPCs called, `414` SQL defs, `0` missing (`335` code files, `311` SQL files). |

---

## 2. Complete SQL `102A`–`111` Dependency & Rollback Matrix (STAGING ONLY)

Legend: `Txn` = `BEGIN...COMMIT`; `Gate` = 7-marker Production abort; `Notify` = `notify pgrst, 'reload schema'`.

| Step | Forward File | Dependencies | Txn / Gate / Notify | Verify (`*V`) | Rollback (`*R`) | R: Txn / Gate / Notify | Data / Code Impact on Rollback | Edge Pairing |
|---|---|---|---|---|---|---|---|---|
| **102** *(prior)* | `102_OPS_EVIDENCE_STORAGE_HARDENING.sql` | Step 99 | `Y / N / N` | `102V_...sql` | `102R_...sql` | `Y / N / N` | Fail-closed (keeps objects; restricts `ops-evidence` to ops managers) | — |
| **102A** | `102A_FIX_CHR0_RUNTIME_BUG.sql` | Step 102 | `Y / Y / N` | `102V_...sql` (11) | `102R_...sql` | `Y / N / N` | Function-only `chr(0)` fix; rollback via `102R` | — |
| **103** *(prior)* | `103_REVIEW_SUBMISSION_HARDENING_AND_POLICY_CAPABILITY.sql` | 12,15,17,45,96,98 | `Y / N / Y` | `103V_...sql` (12) | `103R_...sql` | `Y / N / Y` | Drops guest idempotency index; restores Step-98 policy RPC | — |
| **104** | `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql` | 96, 98, 103 | `Y / Y / Y` | `104V_...sql` (10) | `104R_...sql` | `Y / Y / Y` | Preserves repaired guard/body; resets policy label & drops 2 RPCs | — |
| **105** *(fixed N-5)* | `105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql` | Step 101 | `Y / Y / Y` | `105V_...sql` (**6**) | `105R_...sql` | `Y / Y / Y` | Drops both guard triggers & `review_id` FK; keeps column revokes | `admin-secure-ops` (`operationsOps.ts`) |
| **106** | `106_VARIANT_ENQUIRY_CONTACT_CONSENT.sql` | Step 68 7-arg RPC | `Y / Y / Y` | `106V_...sql` (4) | `106R_...sql` | `Y / Y / Y` | No-op notice; keeps Step-68 RPC & consent events | `whatsapp-messaging` |
| **107** | `107_SECURITY_ADVISOR_HARDENING.sql` | Prior schema | `Y / Y / Y` | `107V_...sql` (2) | `107R_...sql` | `Y / Y / Y` | Resets `_mask_email_safe` `search_path`, drops 7 FK partial indexes | — |
| **108** | `108_COUPON_DIAGNOSTICS_AND_GUARDS.sql` | 50, 66, 82 | `Y / Y / Y` | `108V_...sql` (4) | `108R_...sql` | `Y / Y / Y` | Drops `admin_diagnose_coupon`, index & 2 CHECKs | — |
| **109** | `109_PHASE2_BACKEND_SCHEMA_FIXES.sql` | 60, 100 | `Y / Y / Y` | `109V_...sql` (6) | `109R_...sql` | `Y / Y / Y` | **DATA LOSS + N-6:** drops `payment_id`, `category`, `is_marketing`, `claimed_at`, `updated_at`, `trg_refunds_no_overrefund`, `'processing'/'delivered'/'bounced'/'skipped_invalid'` | **PAIR WITH `admin-secure-ops` rollback FIRST** |
| **110** *(sep. approval)* | `110_REVIEW_SOFT_DELETE_AND_AUDIT.sql` | 45,96,98,103,104 + `get_trek_rating_summary` sig | `Y / Y / Y` | `110V_...sql` (6) | `110R_...sql` | `Y / Y / Y` | Drops soft-delete metadata cols (loses attribution on rows; retains rows & `audit_log`) | — |
| **111** *(sep. approval)* | `111_TREK_TRANSPORT_VARIANT_PRICING.sql` | 43,50,66,68,70 (opt 90) | `Y / Y / Y` | `111V_...sql` (7) | `111R_...sql` | `Y / Y / Y` | **DATA LOSS:** drops 6 `trek_pricing` variant cols, 2 `bookings` & 2 `booking_enquiries` cols | `admin-secure-ops` / booking UI |

**Recommended Hosted Execution Order (after Staging PITR/backup confirmation):**
`102A → 102V → 104 → 104V → 105 → 105V → 106 → 106V → 107 → 107V → 108 → 108V → 109 → 109V` → deploy Edge Functions → `pg_get_function_result('public.get_trek_rating_summary(text)'::regprocedure)` check → `110 → 110V → 111 → 111V`.
**Reverse Rollback Order:** `111R → 110R → [rollback admin-secure-ops Edge Function] → 109R → 108R → 107R → 106R → 105R → 104R → 102R`.

---

## 3. Remaining Backend / SQL Defects (Recommended Next Migration `112_`)

*(Installed baselines `33`, `35`, `43`, `47`, `50`, `60`, `99`, `100`, `101` were NOT silently altered.)*

1. **SEC-O1 (`99:35-58`):** Require `admin_session_valid()` + `admin_mfa_satisfied()` inside `fn_can_manage_trek_operations()`.
2. **Closed-order late capture (`60:371-385`):** Route `o.status in ('cancelled','expired','needs_review')` to `needs_review` instead of applying payment.
3. **Cancellation idempotency (`33:1194-1285`, `47:567`):** Block re-processing already-decided cancellations, forbid `'rejected'` + `'refunded'`, log `booking_status_history`.
4. **Booking status DB trigger guard:** Enforce allowed `bookings.status` transitions at DB layer.
5. **Trek Lead column/pickup RLS (`35:408-422`):** Expose narrow non-financial view/RPC for Trek Leads; make `resolve_lead_plan_token` (`99:424`) `VOLATILE` and stamp `used_at`.
6. **SEC-O4 / SEC-O5 / SEC-O6:** Split 7 `FOR ALL` policies in `35:371-489`; revoke `anon` `SELECT (photo_paths)` in `98:129`; replace `is_admin()` OR-branches in `100`/`101` with `has_admin_permission(...)`.
7. **Hardening edges:** `109:88,101` `bigint` sum; `111` unguarded `::uuid`/`::integer`/`::date` casts & post-add `int4` overflow check; `108` `_can_manage_coupons()` MFA/session check; add 7-marker gate if `102`/`103`/`102R`/`103R` are ever recreated; add `review_submission_rate_limits` purge job.
