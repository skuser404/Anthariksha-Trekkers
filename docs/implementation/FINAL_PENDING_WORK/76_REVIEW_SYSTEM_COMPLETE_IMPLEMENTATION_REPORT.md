# 76 — Review System Complete Implementation Report

**Date:** 2026-12-20
**Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
**Branch / HEAD:** `main` @ `0aabbc870d21992ea209b6af5de8d0b00e285cc6`
**Verdict:** **PARTIALLY COMPLETE — Local Remediation & Verification Complete; Hosted Production & Staging Rollout Pending Owner Approval (Decisions A–G)**

> [!IMPORTANT]
> No SQL was executed against Production (`nyeuhreixmpajemmhhwb`) or Staging (`uygidabjpzbcmmgwnrku`), no Supabase project link was switched (`supabase/.temp/project-ref` remains Staging `uygidabjpzbcmmgwnrku`), no deployment was triggered, and no `git commit` or `git push` was run. No files belonging to Claude's independent **SEO 2** work were modified.

---

## 1. Summary of Completed Local Work

### A. Production SQL Rollout Package (`ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/`, git-ignored by `.gitignore:77`)

| File | Purpose | Key Hardening Completed |
| --- | --- | --- |
| `00_PROD_REVIEW_PREFLIGHT.sql` | Strictly read-only preflight (25 rows) | Verifies 7/7 Production-only marker tables (`attendance_audit`, `attendance_logs`, `extension_completion_logs`, `institution_holidays`, `rotation_extensions`, `rotation_schedule_import_rows`, `rotation_schedule_imports`), core tables, and existing policy baseline. |
| `00B_PROD_DEEP_READONLY_AUDIT.sql` | Deep read-only fingerprint audit (29 rows) | Row `00_database_identity` confirms `PRODUCTION (7/7 other-app marker tables present)`; uses `pg_catalog.strpos(...)` (PG 17 clean). |
| `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` | Additive, transactional rollout (101 stmts, 15 fns, 4 DO blocks) | Production identity gate; capability-based RLS preflight (accepts either `OWN_ROWS` policy or `get_my_reviews()` RPC); drops wrapped body-length CHECK constraints via `conkey = [body.attnum]` leaving only `testimonials_body_len_chk` (`2..1200`); restores `fn_testimonials_guard()` (`revoke_permission`, `permission_granted_at`/`permission_revoked_at`, `consent_version IS NOT NULL` masking with `private_traveller_name` backup); adds **non-object JSON payload guard** (`null`, `'[]'`, `'123'`, `'"str"'` → `22023`) and **strict server-side `photo_paths` validation** (max 5, signed-in UID prefix, `[A-Za-z0-9_-][A-Za-z0-9._-]*\.(jpg|jpeg|png|webp|JPG|JPEG|PNG|WEBP)$`, no `..`, len ≤ 200) inside `submit_open_trek_review(jsonb)`; safe int/bool parsing (`22023` instead of `22P02`); email ≤ 254 / idempotency ≤ 128 caps; scoped idempotency replay; `certificate_full_name` stored as `NULL` when blank + `nullif(btrim(t.certificate_full_name), '') is not null` export filter; hardens `review_photos_author_upload` and `review_photos_authorized_read` storage policies (exact depth 2, extension allowlist, no `..`, len ≤ 200); caps `admin_moderate_review_photos` reason ≤ 500; blocks approving blank certificate name in `admin_update_review_certificate_details`; adds **`public.get_my_reviews()`** (14 safe fields, zero internal notes/emails); adds **`public.admin_add_editorial_testimonial(jsonb)`** (MFA `aal2` + `reviews.moderate`, validates JSON/name/body 10–1200/rating 1–5/optional `review_date`/existing `trek_id`, forces `source='direct'`, `pending`, `private`, `audit_log` entry); ends with live role-switch post-conditions and `notify pgrst, 'reload schema'`. |
| `01V_PROD_REVIEW_READINESS_VERIFICATION.sql` | Strictly read-only verification (33 rows) | Runs live `anon`/`authenticated` probes inside `begin transaction read only`; checks `00_database_identity` through `20_review_photos_policy_hardened`, including `15_every_policy_is_safe` (accepts `OWN_ROWS` or `get_my_reviews()`), `17_one_body_length_rule`, `18_get_my_reviews_safe_rpc`, `19_admin_add_editorial_rpc`, `20_review_photos_policy_hardened`, `12_admin_rpcs_blocked_from_anon` (0 of 8), and `info_direct_admin_writes` (reports remaining `INSERT`/`UPDATE`/`DELETE`/`ALL` policies). |
| `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` | Optional Phase 2 hardening (Owner Decision E) | Requires `public.admin_add_editorial_testimonial(jsonb)` to exist before proceeding; drops **both** `testimonials_admin_write` and `testimonials_editorial_insert` so zero direct write policies remain on `public.testimonials`. |
| `03_PROD_LOCK_CUSTOMER_PRIVATE_COLS_OPTIONAL.sql` | Optional Phase 2 hardening (Owner Decision D) | Requires `public.get_my_reviews()` and admin SELECT policies (`testimonials_admin_select`/`testimonials_perm_select`) before dropping `testimonials_self_read`. |
| `ROLLBACKS/01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql` | Zero-data-loss rollback | Drops newly added RPCs (`submit_open_trek_review`, `get_review_submission_policy`, `admin_set_review_login_requirement`, `admin_verify_review_status`, `admin_update_review_certificate_details`, `admin_moderate_review_photos`, `admin_get_review_overview`, `admin_export_certificate_reviews`, `resolve_review_qr_token`, `admin_add_editorial_testimonial`) + `testimonials_guest_idempotency_uidx`. **Safely preserves `get_my_reviews()`** if `testimonials_self_read` was already dropped by `03_PROD`. Preserves all tables, rows, and private `review-photos` bucket. |

### B. Staging Delta SQL Package (`ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/`)

- **`103` / `103V` / `103R`:** Previously executed by owner on Staging and verified `12/12 ok: true` (`schema_version: "step-103"`, `submission_available: true`). Untouched.
- **`104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql` (NOT yet executed on Staging):** Refuses Production via 7-table marker gate (`0 of 7` required). Brought to full parity with `01_PROD`: fixes Step `98` body constraint / `revoke_permission` / consent dates / legacy name masking / safe parsing / scoped idempotency, AND adds non-object JSON payload check, server-side `photo_paths` validation, hardened `review_photos_author_upload` / `review_photos_authorized_read`, `get_my_reviews()`, `admin_add_editorial_testimonial(jsonb)`, and `nullif(btrim(t.certificate_full_name), '') is not null` in `admin_export_certificate_reviews(text)`.
- **`104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql`:** Expanded to **10 read-only checks** (added `07_get_my_reviews_safe_rpc`, `08_admin_add_editorial_rpc`, `09_export_blank_cert_filter`, `10_review_photos_policy_hardened`).
- **`ROLLBACKS/104R_STAGING_REVIEW_GUARD_AND_BODY_ROLLBACK.sql`:** Restores `step-103` label and drops `get_my_reviews()` + `admin_add_editorial_testimonial(jsonb)` while preserving guard/body safety fixes and all review data.

### C. Frontend Changes (Preserving Existing Design System & Unrelated Modules)

1. **[src/lib/reviews.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/reviews.js)**
   - Updated `fetchMyReviews(userId)` to call `rpc('get_my_reviews', {})` first, falling back to the explicit safe-column `repository.list('testimonials', ...)` **only** on missing-RPC errors (`PGRST202` / `does not exist` / `Could not find the function`) so live Production stays functional both before and after `01_PROD` / `03_PROD`. Never selects `internal_moderation_notes`, `verification_notes`, `certificate_name_audit`, emails, or private names.
   - Added `adminAddEditorialTestimonial({ reviewerName, trekId, rating, body, reviewDate })` calling `rpc('admin_add_editorial_testimonial', { p_payload: ... })` with **no** silent fallback to direct table `INSERT` (fails closed with clear message if migration or MFA is missing).
2. **[src/admin/editors/ReviewModerationView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/ReviewModerationView.jsx)**
   - Replaced the **sole** direct `testimonials` table write in the entire codebase (`AddEditorialDialog.save()`, previously `platformClient.repository.insert('testimonials', ...)`) with `adminAddEditorialTestimonial(...)`.
   - Removed the now-unused `platformClient` import.
3. **[src/modules/reviews/ReviewPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/reviews/ReviewPage.jsx)** — preserved existing Step 103 availability-check & calm amber unavailable-banner changes.

---

## 2. Codebase Mutation & Read Inventory

Exhaustive search across `src/` and `supabase/functions/`:
- **Direct writes to `testimonials`:** **0** remaining (the single `repository.insert('testimonials', ...)` in `ReviewModerationView.jsx` now routes through `admin_add_editorial_testimonial(jsonb)`). Zero direct `.update()`, `.delete()`, or `.upsert()`.
- **Customer direct read:** `src/lib/reviews.js:fetchMyReviews()` now prefers `get_my_reviews()` RPC; fallback runs only pre-migration and requests strictly safe columns.
- **Admin direct read:** `src/admin/editors/ReviewModerationView.jsx` (`useTable('testimonials', ...)`) reads moderation queue fields including `submitter_email`, `certificate_email`, `internal_moderation_notes`; unaffected by `02_PROD` and `03_PROD` (both preserve `testimonials_admin_select` and `testimonials_perm_select`).
- **Backup allowlists:** `supabase/functions/admin-secure-ops/handler.ts` and `src/admin/modules/CloudAndBackupView.jsx` remain compatible with all additive nullable columns.

---

## 3. Defects Found & Fixed During Remediation

1. **Cross-user `photo_paths` injection risk in `submit_open_trek_review()`** — previously accepted arbitrary JSON array strings when `v_uid is not null`; a signed-in user could reference another user's uploaded path (`reviews/<otherUid>/...`) or `.svg` / `../`, risking exposure through `can_view_review_photo()` upon approval. **Fixed** in both `01_PROD` and `104_STAGING` (max 5, UID prefix regex, image extension allowlist, no `..`, len ≤ 200).
2. **Non-object JSON payload edge case in `submit_open_trek_review()`** — `p_payload->>...` reads happened in `declare` before checking `jsonb_typeof(p_payload) = 'object'`. **Fixed** by moving reads into `begin` after an explicit `null` / non-object guard returning `22023`.
3. **Storage RLS upload policy gap (`review_photos_author_upload`)** — did not constrain folder depth (`= 2`), filename characters, traversal (`..`), or extension (`.jpg`/`.jpeg`/`.png`/`.webp`). **Fixed** in both `01_PROD` and `104_STAGING` (and `array_length = 2` added to `review_photos_authorized_read` author branch).
4. **Staging Step 96 `admin_export_certificate_reviews()` blank-string leak** — filtered `where t.certificate_full_name is not null`, letting pre-104 `''` rows leak into exports. **Fixed** in `104_STAGING` (`nullif(btrim(t.certificate_full_name), '') is not null`).
5. **Direct admin write bypass (`testimonials_admin_write: ALL`)** — previously the only reason `02_PROD` kept a direct `INSERT` policy was `AddEditorialDialog`. **Fixed** by adding `admin_add_editorial_testimonial(jsonb)`, switching `ReviewModerationView.jsx`, and tightening `02_PROD` to drop both `testimonials_admin_write` and `testimonials_editorial_insert`.
6. **Post-`03_PROD` rollback/re-run trap** — found by `sim_8roles_76.mjs`! Running `03_PROD` → `01R` → `01_PROD` aborted because `01_PROD` check `(c)` and `01V` check `15` required `testimonials_self_read` even when replaced by `get_my_reviews()`, and `01R` dropped `get_my_reviews()`. **Fixed** in `01_PROD`, `01V_PROD`, and `01R_PROD`.
7. **Input caps / blank approval guards** — capped `admin_moderate_review_photos` `p_reason` ≤ 500 chars and blocked `admin_update_review_certificate_details` from approving a blank certificate name.

---

## 4. Known Gaps / Not Completed Locally

- Hosted Production (`nyeuhreixmpajemmhhwb`) still runs pre-Step-103 DB schema and serves pre-Step-103 bundle (`/assets/index-AzZP31Qb.js`, `/assets/ReviewPage-BIa79Ml3.js`).
- Hosted Staging (`uygidabjpzbcmmgwnrku`) has Step `103` verified (`12/12`), but Step `104` has **not** yet been executed by the owner.
- `package.json` has **no** `lint` or `typecheck` scripts (only `build`, `test:*`, `scan:secrets`, `validate:sql`).
- Pre-existing unrelated baseline failure `scripts/test_ny27_static_availability.mjs` was not touched (outside Review System scope).
- Live hosted Storage API isolation tests across real authenticated Staging accounts remain pending owner test identities (and hosted PG `17.11`/`17.12` execution differs from local PGlite PG `19.0` WASM simulation).
