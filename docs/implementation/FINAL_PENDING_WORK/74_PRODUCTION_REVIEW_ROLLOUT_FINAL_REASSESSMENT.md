# 74 — Production Review Rollout Final Reassessment

- **Date:** 2026-12-20
- **Repository Root:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
- **Primary Prior Report:** [73_PRODUCTION_REVIEW_READINESS_AUDIT.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/FINAL_PENDING_WORK/73_PRODUCTION_REVIEW_READINESS_AUDIT.md)
- **Companion Full Report:** [74_REVIEW_SYSTEM_FINAL_REMEDIATION_AND_READINESS_REPORT.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/FINAL_PENDING_WORK/74_REVIEW_SYSTEM_FINAL_REMEDIATION_AND_READINESS_REPORT.md)
- **Hosted Changes / Link Changes / Commits / Pushes / Deploys:** **NONE**

---

## 1. Environment & Git Verification

- **Repo Root / Branch / HEAD:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` · `main` · `0aabbc8`
- **Versions:** Node `v26.15.0` · npm `11.21.3` · Git `2.56.1.windows.2` · Supabase CLI `3.7.0`
- **Supabase Auth:** `antharikshatrekkers@gmail.com` (`Anthariksha Trekkers`)
- **Project Linking (NOT modified):**
  - **Staging (`uygidabjpzbcmmgwnrku`)** — **LINKED** (`supabase\.temp\project-ref`), PG `17.12.0.002`, `ACTIVE_HEALTHY`
  - **Production (`nyeuhreixmpajemmhhwb`)** — **NOT LINKED**, PG `17.11.0.003`, `ACTIVE_HEALTHY`
- **Protected Existing Modifications:** `package.json`, `package-lock.json` (`"supabase": "^3.7.0"`), `src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`, Staging Step `103`/`103V`/`103R`, reports `72` & `73`. None overwritten, stashed, reset, or discarded.

---

## 2. Production vs. Staging Differences

- **Identity markers:** Production (`nyeuhreixmpajemmhhwb`) shares `public` with 7 other-application tables (`attendance_audit`, `attendance_logs`, `extension_completion_logs`, `institution_holidays`, `rotation_extensions`, `rotation_schedule_import_rows`, `rotation_schedule_imports`); Staging (`uygidabjpzbcmmgwnrku`) has `0` of `7`.
- **Database schema:** Staging has Steps `50`, `96`, `98`, and `103` (`103V` `12/12 ok: true`). Production read-only HTTP probes return `404 PGRST202` for `get_review_submission_policy()` and `submit_open_trek_review()`, `404 PGRST205` for all 5 review tables + `homestays`/`states`/`campaigns`, and `400 42703` directly from PostgreSQL for all 26 probed Step `96`/`98` columns on `public.testimonials`.
- **Policies:** Production recovery (`P04:1403`) created `testimonials_admin_write` (`FOR ALL`, no MFA/reason) and never ran Step `47`; Staging ran Step `47` (`testimonials_admin_write` dropped, `testimonials_editorial_insert` added). Legacy `testimonials_admin_all` was intentionally dropped in Step `05` / `P04`.
- **Frontend:** Deployed `https://antharikshatrekkers.com/review` (`index-AzZP31Qb.js`) still runs the pre-Step-103 bundle targeting `nyeuhreixmpajemmhhwb`.

---

## 3. Root Causes & Local Corrections

1. **Missing Production review rollout** (not merely schema-cache drift, proven by PostgreSQL `42703`).
2. **JSON output pasted into SQL Editor:** `[` syntax error happened because exported JSON result rows are output, not executable SQL.
3. **Production rollout SQL (`01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql`) hardened locally:**
   - Identity gate requires all 7 Production marker tables + `current_user = 'postgres'`.
   - Capability-based RLS preflight (replaces stale `testimonials_admin_all` name check).
   - Fixed body-length constraint cleanup & post-condition (`conkey = [body]` + `~ 'length\('` in `01_PROD` and `01V`).
   - Preserves `old.reviewer_name` in `private_traveller_name` before masking `consent_version IS NOT NULL` rows; legacy booking-form reviews keep stored names.
   - Restores `revoke_permission` (`true → false`) and `permission_granted_at` / `permission_revoked_at` timestamps.
   - Fixed safe int/bool parsing (`22023` instead of `22P02`), email/idempotency length caps, `certificate_full_name` `NULL` storage + export filter (eliminates blank non-certificate rows from certificate exports), and `moderate_trek_review()` `reason <= 500` + `unchanged` guards + `record_offline_permission` auto-publish + `needs_clarification` editorial guard.
   - Added `00_database_identity` to `00B_PROD_DEEP_READONLY_AUDIT.sql`.
4. **Optional separate Production hardening:** `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` (replaces `testimonials_admin_write` with narrow `testimonials_editorial_insert`; awaits owner approval).
5. **Separate Staging delta remediation (NOT executed):** `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql`, `104V`, and `104R` (refuses Production via `0 of 7` marker check).

---

## 4. Exact SQL Files Changed / Created

- **Updated:** `00B_PROD_DEEP_READONLY_AUDIT.sql`, `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql`, `01V_PROD_REVIEW_READINESS_VERIFICATION.sql` (under `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/`, git-ignored)
- **Created (Production, local only):** `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql`
- **Created (Staging pending):** `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql`, `104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql`, `ROLLBACKS/104R_STAGING_REVIEW_GUARD_AND_BODY_ROLLBACK.sql`
- **Unchanged:** `00_PROD_REVIEW_PREFLIGHT.sql`, `ROLLBACKS/01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql`, `103`/`103V`/`103R`, all frontend & repo config files.

---

## 5. Test Results (Local Simulation vs. Hosted Verification)

- **PG 17 parser (`@libpg-query/parser`):** `12/12` SQL files parsed with `0` errors.
- **Local PGlite (`PostgreSQL 19.0` WASM — NOT hosted Supabase PG 17.11/17.12):** `35 passed, 0 failed`, covering wrong-DB rejection, forced transaction rollback, `00`/`00B`/`01`/`01V`/`01R` + re-run, body boundaries (`2`, `6`, `600`, `601`, `1200`, empty), `22023` cast errors, guest & customer submission, scoped idempotency, expired/invalid QR tokens, `CUSTOMER_LOGIN_REQUIRED` toggle, `aal1`/`aal2` moderation, `revoke_permission` + consent dates, legacy display-name preservation, certificate export (no blank rows), private photo upload/read RLS, optional `02_PROD`, and Staging `104`/`104V`/`104R`.
- **Two confirmed open defects reproduced in PGlite:** (1) owning customer can read `internal_moderation_notes` (awaits Decision D); (2) `super_admin` at `aal1` can bypass MFA via `testimonials_admin_write` (addressed by optional `02_PROD`).
- **Repository suites:** `test:reviews` (`14/0/1`), `test:hardening` (`13/0/1`), `test_phase4_open_reviews` (`5/0`), `test_enterprise_review_system` (`6/0`), `test:iam` (`55/0`), `test:security` (`7/0`).
- **Hosted Supabase limit:** Local PGlite stubs `auth.uid()`, `extensions.digest`, and `storage.objects`; real `pgcrypto`, PostgREST cache, JWTs, and bucket config on `nyeuhreixmpajemmhhwb` remain **`NOT VERIFIED`**.

---

## 6. Remaining Security & Owner Decisions

- **A:** Allow booking/content admins to read reviewer emails without step-up MFA?
- **B:** Confirm the 5 seeded Trek Lead names (`Manoj`, `Harsh`, `Hari Krishna`, `Sunil`, `Devaraju`).
- **C:** Accept guest rate limit of `3` reviews / hour / email hash?
- **D:** Block customers from reading `internal_moderation_notes` (and `verification_notes` / `certificate_name_audit`) on their own reviews? *(Recommended YES — requires migrating `ReviewModerationView.jsx:137` to an admin `SECURITY DEFINER` RPC before revoking `authenticated` column `SELECT`.)*
- **Optional `02_PROD`:** Approve dropping `testimonials_admin_write` in favor of narrow `testimonials_editorial_insert`?

---

## 7. Backup Requirements

Before any Production SQL change on **`nyeuhreixmpajemmhhwb`**:
1. Verify fresh Supabase backup / PITR restore point in Dashboard.
2. Save `pg_get_functiondef()` snapshots of `public.fn_testimonials_guard()`, `public.moderate_trek_review(uuid,text,text)`, and `public.get_public_trek_reviews(text,integer,integer)`.
3. Keep `ROLLBACKS/01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql` ready as the zero-data-loss kill switch.

---

## 8. Readiness Matrix

| Layer | Status | Detail |
| --- | --- | --- |
| Local implementation | **PASS** (with 2 owner-decision items open) | Production package (`00`/`00B`/`01`/`01V`/`01R` + optional `02`) and Staging delta (`104`/`104V`/`104R`) prepared |
| Local tests | **PASS** | PG 17 parser `12/12`; PGlite `35/0` (+ 2 reproduced open defects); all 6 repo suites green |
| Staging verification | **PASS** (Step `103`) / **NOT VERIFIED** (Step `104`) | Step `103V` verified `12/12 ok: true`; new `104` delta not yet executed |
| Production read-only verification | **BLOCKED** | HTTP probes confirm `96`/`98`/`103` missing (`404`/`42703`); SQL Editor `00_PROD` + `00B` output from `nyeuhreixmpajemmhhwb` tab still pending |
| Production database rollout | **NOT AUTHORIZED** | Zero SQL executed against `nyeuhreixmpajemmhhwb` |
| Frontend deployment | **NOT AUTHORIZED** | Pre-Step-103 bundle still live; no commit/push/deploy performed |

---

## 9. Explicit GO / NO-GO & Next Owner Action

- **Decision:** **NO-GO** for Production rollout and frontend deployment.
- **Exact Next Owner Action:** Open the Supabase SQL Editor **specifically for project `nyeuhreixmpajemmhhwb`** (check the browser URL bar), execute the strictly read-only **[00_PROD_REVIEW_PREFLIGHT.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/00_PROD_REVIEW_PREFLIGHT.sql)** and **[00B_PROD_DEEP_READONLY_AUDIT.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/00B_PROD_DEEP_READONLY_AUDIT.sql)**, confirm a fresh backup exists, paste the returned rows back here (do **not** paste JSON results back into the SQL Editor), and answer Owner Decisions **A–D** plus whether to approve optional **`02_PROD`**.
