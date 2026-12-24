# 76 — Production Migration Final Package Report

**Date:** 2026-12-20
**Target Production Project:** `nyeuhreixmpajemmhhwb` (`Anthariksha Trekkers's Project`, `ap-southeast-2`, PG `17.11.0.003`, **shared database with 7 other-app tables**, CLI `linked: false`)
**Target Staging Project:** `uygidabjpzbcmmgwnrku` (`Anthariksha Trekkers Staging`, `ap-southeast-2`, PG `17.12.0.002`, **0 of 7 marker tables**, CLI `linked: true`)
**Package Directory (git-ignored):** `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/` (ignored by `.gitignore:77`)

> [!CAUTION]
> Verify the Supabase Dashboard URL displays **`nyeuhreixmpajemmhhwb`** before running any Production SQL, and **`uygidabjpzbcmmgwnrku`** before running Staging Step `104`. Every script includes a **7-table database identity gate** and aborts with **zero changes** on the wrong project.

---

## 1. Shared-Database Impact Matrix (`nyeuhreixmpajemmhhwb`)

| Object / Area | Belongs To | Touched by `01_PROD`? | Touched by `02_PROD` / `03_PROD`? | Notes |
| --- | --- | --- | --- | --- |
| `attendance_audit`, `attendance_logs`, `extension_completion_logs`, `institution_holidays`, `rotation_extensions`, `rotation_schedule_import_rows`, `rotation_schedule_imports` | **Other application** | **READ-ONLY check** (existence gate only) | **READ-ONLY check** | Zero DDL, zero DML, zero grants/policies touched. Verified untouched in PGlite simulation. |
| `other-app-bucket` (and any non-`review-photos` bucket) | **Other application / existing** | **NO** | **NO** | `01_PROD` only inserts `storage.buckets` id `'review-photos'` (`public=false`, `5242880`, JPEG/PNG/WEBP) with `on conflict (id) do nothing`. |
| `public.bookings`, `public.treks`, `public.batches`, `public.audit_log`, `public.profiles`, `public.admin_role_assignments` | Anthariksha Trekkers core | **Read / FK reference / `audit_log` insert inside RPCs only** | **NO** | No columns dropped, altered, or renamed; no existing policies touched. |
| `public.testimonials` | Anthariksha Trekkers reviews | **YES (additive columns + body/status CHECK update + triggers + `anon` column grants)** | **Policy drops only** | Existing 1 row preserved verbatim (verified by `_review01_before` post-condition rollback check). |
| `review_system_settings`, `review_submission_rate_limits`, `review_account_cooldowns`, `trek_leaders`, `review_qr_tokens` | Anthariksha Trekkers reviews | **YES (CREATE IF NOT EXISTS + RLS + least-privilege grants)** | **NO** | Newly created tables; RLS enabled; internal tables revoked from `public`, `anon`, `authenticated`. |
| `storage.objects` policies named `review_photos_*` | Anthariksha Trekkers reviews | **YES (scoped strictly to `bucket_id = 'review-photos'`)** | **NO** | Zero `UPDATE`/`DELETE` policies created (fail-closed deny for `anon`/`authenticated`). |
| `extensions.digest` (`pgcrypto`) | Shared PostgreSQL extension | **Called read-only** | **NO** | Already installed; checked by `01V` check `05_pgcrypto_digest_available`. |

---

## 2. Staged Rollout Plan — Phases A through J

| Phase | Environment & Target | Preconditions | Exact File(s) | Expected Output / Pass Criteria | Stop Conditions | Recovery / Rollback |
| --- | --- | --- | --- | --- | --- | --- |
| **Phase A** | Local repo + Staging prep | Owner reviews reports `76_*` & answers Decisions A–G | Review docs | Written owner sign-off recorded | Any unresolved Critical/High decision | Hold rollout; do not touch hosted DBs |
| **Phase B** | **Staging** (`uygidabjpzbcmmgwnrku`) | Confirm URL ref `uygidabjpzbcmmgwnrku`; Step `103` already `12/12` | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql` | `Success. No rows returned` (single transaction) | Identity gate sees >0 Prod marker tables, or any SQL error | Transaction auto-rolls back; optionally run `ROLLBACKS/104R_STAGING_REVIEW_GUARD_AND_BODY_ROLLBACK.sql` |
| **Phase C** | **Staging** (`uygidabjpzbcmmgwnrku`) | Phase B committed | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql` | **10/10 rows `ok = true`** (`01_staging_identity` through `10_review_photos_policy_hardened`, `schema_version = "step-104"`) | Any row `ok = false` | Run `104R`, diagnose discrepancy, re-verify before proceeding |
| **Phase D** | **Staging** end-to-end smoke | Phase C `10/10`; Staging build deployed/previewed | Manual UI/API test on `/review` & `/control-room` (guest submit, signed-in submit with valid JPG, blocked `.svg`, `get_my_reviews()`, `admin_add_editorial_testimonial`, `revoke_permission`, export blank-row exclusion) | All flows return expected HTTP/UI status with `0` console errors | Any 401/403/500 mismatch or leaked field | Fix on Staging first; **never** proceed to Prod |
| **Phase E** | **Production** backup & snapshots (`nyeuhreixmpajemmhhwb`) | Phase D passed; owner verified Supabase Backup/PITR timestamp | Dashboard Backup/PITR + read-only export of `pg_get_functiondef()` for `fn_testimonials_guard()`, `moderate_trek_review(uuid,text,text)`, `get_public_trek_reviews(text,integer,integer)` + `00_PROD_REVIEW_PREFLIGHT.sql` + `00B_PROD_DEEP_READONLY_AUDIT.sql` | Backup recorded; 3 function snapshots saved privately; `00_PROD` 25 rows all ready; `00B_PROD` row 0 = `PRODUCTION (7/7...)` | Missing backup, wrong project ref, or unexpected policy/column in `00`/`00B` | Stop immediately (zero changes made) |
| **Phase F** | **Production** additive rollout (`nyeuhreixmpajemmhhwb`) | Phase E complete + **Owner Decision G** approved | `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` | `Success. No rows returned` (single transaction; post-conditions pass inside transaction) | Any `ABORTED (prod review 01...)` error | Atomic transaction rolls back cleanly; zero partial state. Post-commit emergency rollback: `ROLLBACKS/01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql` + restore 3 saved function defs only if needed |
| **Phase G** | **Production** read-only verification (`nyeuhreixmpajemmhhwb`) | Phase F committed | `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/01V_PROD_REVIEW_READINESS_VERIFICATION.sql` | **33 rows**, every non-`info_*` row `ok = true` (checks `00`, `live_*`, `01`–`20`; `info_direct_admin_writes` displays pre-`02` `testimonials_admin_write:ALL`) | Any row `ok = false` | Run `01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql`, investigate |
| **Phase H** | **Production** frontend deploy (Vercel) | Phase G passed + **Owner Decision F** approved | Deploy approved `main` build targeting `nyeuhreixmpajemmhhwb` (must include `ReviewPage.jsx` Step 103 check + `reviews.js` `get_my_reviews()` & `adminAddEditorialTestimonial()` + `ReviewModerationView.jsx`) | `https://antharikshatrekkers.com/review` serves new bundle (`review-backend-unavailable` logic present, Submit button **enabled**, `0` console errors) | Submit stays disabled, `PGRST202`, or wrong Supabase URL | Roll back Vercel deployment to previous known-good deployment |
| **Phase I** | **Production** optional Phase 2 lock-down (`nyeuhreixmpajemmhhwb`) | Phase H verified live + **Owner Decision E** (`02_PROD`) and/or **Decision D** (`03_PROD`) approved | `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql`, `03_PROD_LOCK_CUSTOMER_PRIVATE_COLS_OPTIONAL.sql`, then re-run `01V_PROD_REVIEW_READINESS_VERIFICATION.sql` | `info_direct_admin_writes = none`; all `01V` checks `ok = true`; `AddEditorialDialog` works via `admin_add_editorial_testimonial`; `MyTrekReviews` works via `get_my_reviews()` | Either dialog fails with `42501` | Re-run saved policy `CREATE POLICY` DDL (see Section 3 below) |
| **Phase J** | Post-rollout monitoring & closure | Phase H (and Phase I if approved) verified | Supabase Logs + `audit_log` inspection + live smoke test (non-spam test review moderated & archived/deleted) | Zero `42501`/`22023`/`5xx` spikes; `audit_log` records actions; clean `git status` after approved commit | Any unexpected errors or data anomaly | Revert Vercel deploy or run `01R_PROD` |

---

## 3. Rollback Matrix

| Migration | Rollback Mechanism | Data Loss? | Notes |
| --- | --- | --- | --- |
| `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` | `ROLLBACKS/01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql` (+ saved `pg_get_functiondef` snapshots for 3 replaced functions if exact byte-for-byte restore desired) | **Zero** (keeps tables, columns, submitted rows, private `review-photos` bucket) | Drops 10 added RPCs + `testimonials_guest_idempotency_uidx`. **Preserves `get_my_reviews()`** automatically if `03_PROD` already dropped `testimonials_self_read`. |
| `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` | Manually restore `CREATE POLICY testimonials_admin_write ON public.testimonials FOR ALL TO authenticated USING (public.has_admin_role(array['super_admin','content_admin'])) WITH CHECK (public.has_admin_role(array['super_admin','content_admin']));` **only** if emergency rollback to pre-Phase-H admin UI is required | **Zero** | Not recommended once Phase H admin UI is live (`admin_add_editorial_testimonial` covers editorial inserts safely). |
| `03_PROD_LOCK_CUSTOMER_PRIVATE_COLS_OPTIONAL.sql` | Manually restore `CREATE POLICY testimonials_self_read ON public.testimonials FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));` | **Zero** | Only needed if reverting to pre-Phase-H customer UI (`MyTrekReviews` before `get_my_reviews()`). |
| `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql` | `ROLLBACKS/104R_STAGING_REVIEW_GUARD_AND_BODY_ROLLBACK.sql` | **Zero** | Restores `step-103` policy label and drops `get_my_reviews()` & `admin_add_editorial_testimonial(jsonb)`. Intentionally retains guard/body bugfixes. |

---

## 4. Note on Local Verification vs. Hosted PostgreSQL

- All SQL files passed **@libpg-query/parser (PostgreSQL 17 syntax)** (`13/13` files, `0` errors).
- Functional/RLS/rollback simulation ran in **PGlite (`@electric-sql/pglite` 0.6.3, PostgreSQL 19.0 WASM)** (`71 passed, 0 failed`).
- Hosted environments run **PostgreSQL `17.11.0.003` (Prod)** and **`17.12.0.002` (Staging)** with Supabase-managed `storage`, `auth`, and PostgREST layers — **not yet executed against hosted PG 17**, so Phases B–G remain mandatory live gates.
