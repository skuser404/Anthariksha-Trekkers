# 75 — Production Review System Live Fingerprint Reconciliation & Final Safety Audit

- **Date:** 2026-12-20
- **Repository Root:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
- **Branch / HEAD:** `main` (`0aabbc8`)
- **Verified Production Project (shared DB, NOT linked, NOT modified):** `nyeuhreixmpajemmhhwb` (`PostgreSQL 17.11.0.003`)
- **Staging Project (linked, NOT modified):** `uygidabjpzbcmmgwnrku` (`PostgreSQL 17.12.0.002`)
- **Hosted SQL Executed / Link Switches / Commits / Pushes / Deploys:** **NONE**
- **Note on Preflight `ready: true`:** Baseline `ready: true` rows verify existing prerequisites only; they are **NOT** rollout approval.

---

## 1. Actual Production Baseline (Authoritative Owner Evidence)

| Area | Actual Production Finding (`nyeuhreixmpajemmhhwb`) | Reconciliation Status |
| --- | --- | --- |
| Database identity | Production, shared with another application (7 marker tables present) | Confirmed — extra caution required |
| Core tables (`testimonials`, `bookings`, `treks`, `batches`, `audit_log`) | All 5 present | Matches `01_PROD` preconditions |
| Review system tables (`review_system_settings`, `trek_leaders`, `review_qr_tokens`, `review_account_cooldowns`, `review_submission_rate_limits`) | All 5 missing | Created additively by `01_PROD` |
| `public.get_review_submission_policy()` | Missing | Created by `01_PROD` (`prod-review-103`) |
| `review-photos` storage bucket | Missing | Created privately (`public=false`, 5 MB, jpeg/png/webp) by `01_PROD` |
| Customer & guest idempotency indexes | Both missing | Created by `01_PROD` |
| Existing review data | **1 existing testimonial row**, 0 body-length or status violations | Preserved byte-for-byte in PGlite test |
| Existing body constraint | `CHECK (char_length(body) >= 10 AND char_length(body) <= 600)` | Replaced cleanly with `testimonials_body_len_chk` (`2..1200`) |
| Direct admin write policy | `testimonials_admin_write: ALL` (`super_admin`, `content_admin`) | Confirmed live risk — optional `02_PROD` prepared |
| Customer own-row policy | `testimonials_self_read` (`user_id = (SELECT auth.uid())`) | Confirmed live risk — `get_my_reviews()` + optional `03_PROD` prepared |
| `testimonials_admin_select`, `testimonials_perm_select`, `testimonials_public_read` | Present | Preserved (`public_read` scoped to `anon` in `01_PROD`) |
| Existing `fn_testimonials_guard`, `fn_testimonials_audit`, `moderate_trek_review`, `get_public_trek_reviews` | Present (must snapshot `pg_get_functiondef()` before rollout) | `fn_testimonials_audit` preserved unchanged; other 3 upgraded compatibly |

---

## 2. Differences Between Live Production & Earlier Migration Assumptions

| Assumption / Earlier Script State | Actual Live Production Reality | Impact & Reconciliation |
| --- | --- | --- |
| Staging-only Step `96` expects `public.homestays` (Step `50`) | `homestays`, `states`, `campaigns` absent (`404 PGRST205`) | `01_PROD` adds `homestay_id uuid` without FK until Step `50` |
| Raw `01_PROD` v1 required `testimonials_admin_all` | Dropped in `P04:1398`; actual policies are `admin_select`, `perm_select`, `admin_write`, `self_read`, `public_read` | `01_PROD` uses capability checks (no `testimonials_admin_all` requirement) |
| Step `98` regex `\bchar_length\(body\)\b` | Live constraint is `CHECK (char_length(body) >= 10 AND char_length(body) <= 600)` (PostgreSQL `\b` is not word boundary) | `01_PROD`, post-condition, and `01V #17` match `conkey = [body]` + `~ 'length\('` |
| Row-level `testimonials_self_read` protects staff notes | **FALSE** — RLS restricts rows, never columns; `authenticated` has table-level `SELECT` (`09:379`) | Added `public.get_my_reviews()` safe RPC + optional Phase-2 `03_PROD` |
| Assumed `01_PROD` might need to preserve `testimonials_admin_write` | Present live (`super_admin` / `content_admin` bypass MFA & reason) | Kept untouched in `01_PROD`; isolated in optional `02_PROD` pending approval |
| Deployed `https://antharikshatrekkers.com/review` | Serves pre-Step-103 bundle (`index-AzZP31Qb.js`) | Deploy updated frontend only **after** `01V` passes on `nyeuhreixmpajemmhhwb` |
| Step `12`/`96` `anon` `SELECT` included `display_order`, `created_at` | `01_PROD` (matching Step `98`) omits them from direct `anon` `SELECT` | Verified no frontend `anon` code selects them directly; public UI uses `get_public_trek_reviews()` |

---

## 3. Security & Privacy Findings

### A. Customer Access to `internal_moderation_notes` (and Other Private Fields)
- **Finding (reproduced in PGlite):** Under `testimonials_self_read`, **Customer A** can call PostgREST directly (`GET /rest/v1/testimonials?select=internal_moderation_notes,verification_notes,certificate_name_audit`) and read `PRIVATE_STAFF_ONLY` notes attached to their own review.
- **Why RLS alone cannot fix it:** PostgreSQL RLS filters *rows*, not *columns*.
- **Complete frontend dependency audit (`src/` + `supabase/functions/`):**
  - Customer read: **ONLY** `src/lib/reviews.js:188–199` (`fetchMyReviews`, used by `MyTrekReviews.jsx:47`).
  - Admin read: **ONLY** `src/admin/editors/ReviewModerationView.jsx:137` (`useTable('testimonials')`).
  - Backup/ops lists: `admin-secure-ops/handler.ts:45` and `CloudAndBackupView.jsx:19` (service-role / admin).
- **Zero-breaking design implemented locally:**
  1. **`01_PROD` adds `public.get_my_reviews()`** (`SECURITY DEFINER`, `search_path = pg_catalog, pg_temp`, revoked from `public, anon`, granted to `authenticated`, `where t.user_id = auth.uid()`). Returns **only** `id, booking_id, trek_id, trek_name, participation_date, rating, body, moderation_status, moderation_reason, is_published, permission_granted, public_name_consent, submitted_at, updated_at` — **never** `internal_moderation_notes`, `verification_notes`, `certificate_name_audit`, `submitter_email`, `certificate_email`, `certificate_full_name`, or `private_traveller_name`.
  2. **Follow-up approved frontend update:** switch `fetchMyReviews()` from `repository.list('testimonials', ...)` to `rpc('get_my_reviews', ...)`. *(Not edited yet so live pre-`01_PROD` site keeps working.)*
  3. **Optional Phase-2 `03_PROD_LOCK_CUSTOMER_PRIVATE_COLS_OPTIONAL.sql`:** Drops `testimonials_self_read` ONLY **after** step 1 & step 2 are live. Verified in PGlite:
     - **Customer A:** direct `SELECT` returns `0` rows; `get_my_reviews()` returns own row with zero staff-note/email keys.
     - **Customer B:** direct `SELECT` returns `0` rows; `get_my_reviews()` returns `0` rows.
     - **Anonymous:** denied `get_my_reviews()` (`42501`).
     - **Admin:** retains `testimonials_admin_select` + `testimonials_perm_select`, so `ReviewModerationView.jsx:137` keeps reading full rows (including `internal_moderation_notes`) without breaking.

### B. Direct Administrator Writes (`testimonials_admin_write: ALL`)
- **Finding (reproduced in PGlite):** `super_admin` at `aal1` (no MFA!) can directly `UPDATE public.testimonials SET moderation_status = 'approved'` bypassing `moderate_trek_review()`'s MFA, `reviews.*` permission, and reason checks.
- **Complete direct-write audit across repo:**
  - **Only 1 direct write exists:** `src/admin/editors/ReviewModerationView.jsx:1086` (`platformClient.repository.insert('testimonials', ...)` for adding pending, private, non-customer editorial testimonials).
  - **Zero** direct `.update()` or `.delete()` calls exist anywhere in `src/` or Edge Functions.
  - All legitimate moderation/verification/certificate/photo/delete workflows use `SECURITY DEFINER` RPCs with MFA, permission checks, reason caps, and `audit_log`.
- **Disposition:** Do **NOT** execute `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` yet; await explicit owner approval after reviewing `02_PROD` (already verified in PGlite to block `aal1` direct `UPDATE` while keeping editorial `INSERT` working).

### C. Body-Length Constraint (`10–600` → `2–1200`)
- Replaced safely inside `01_PROD` by matching **`conkey = array[body.attnum]` AND `pg_get_constraintdef(oid) ~ 'length\('`**, dropping `testimonials_body_check` (`10–600`) before adding `testimonials_body_len_chk` (`2–1200`).
- Post-condition (`01_PROD`) and `01V #17` both abort/fail unless `testimonials_body_len_chk` is the **only** length constraint on `body`.
- Direct-INSERT boundary results in PGlite: `1` → `DENY (23514)`, `2` → `ALLOW`, `9` → `ALLOW`, `10` → `ALLOW`, `600` → `ALLOW`, `601` → `ALLOW`, `1200` → `ALLOW`, `1201` → `DENY (23514)`.

### D. Other Previously Identified Defects — Recheck Status
- **Revoke permission (`true → false`):** Fixed in `01_PROD` & Staging `104` (verified in PGlite).
- **Consent timestamps (`permission_granted_at`, `permission_revoked_at`):** Restored in `01_PROD` & `104` (verified in PGlite).
- **Legacy reviewer names:** Preserved (`consent_version IS NOT NULL` check + `private_traveller_name` backup before masking).
- **Malformed rating / boolean JSON:** Returns `22023` instead of raw `22P02` (verified in PGlite).
- **Certificate export filtering:** Stores `NULL` instead of `''` + filters `nullif(btrim(certificate_full_name), '') is not null` (verified `1` row exported, zero blanks).
- **Moderation idempotency / clarification / offline publish:** `unchanged` guards, `reason <= 500`, `needs_clarification` blocked on editorial rows, `record_offline_permission` auto-publishes when approved + `reviews.publish` (all verified in PGlite).
- **Rate limiting:** Guest & customer `3/hr` limit verified in PGlite (`submit_open_trek_review` blocks 4th submission).

---

## 4. Shared-Database Impact Analysis (`nyeuhreixmpajemmhhwb`)

| Object / Area | Exclusive to Review System? | Touched by `01_PROD` / `02_PROD` / `03_PROD`? | Blast Radius / Safety Assessment |
| --- | --- | --- | --- |
| 7 other-app tables (`attendance_*`, `rotation_*`, `institution_holidays`, `extension_completion_logs`) | **NO (Other App)** | **NEVER** (read-only `to_regclass` gate only) | **ZERO** — verified identical before/after in PGlite |
| `public.treks`, `public.bookings`, `public.batches` | **NO (Core Anthariksha)** | Read-only FK target (`batches.id`) & read-only `SELECT` | **ZERO DDL/DML** — zero columns/constraints/policies changed |
| `public.audit_log` | **NO (Shared Audit)** | Additive `INSERT` only | Safe; matches existing `(actor, action, entity, entity_id, meta)` |
| `auth.users` | **NO (Supabase Auth)** | Read-only FK target (`on delete set null/cascade`) | Standard Supabase pattern; no Auth triggers changed |
| `storage.buckets` / `storage.objects` | **NO (Shared Storage)** | Additive `'review-photos'` insert (`on conflict do nothing`) + 2 policies scoped strictly to `bucket_id = 'review-photos'` | Zero effect on `gallery-images`, `group-pictures`, `hero-images`, `trek-images`, or other-app buckets |
| `extensions.digest` | **NO (Shared Extension)** | Read-only invocation only (no `CREATE/DROP EXTENSION`) | Zero modification |
| Shared roles (`public`, `anon`, `authenticated`) / `alter default privileges` | **NO (Shared Roles)** | **NO** default privilege or role changes; grants/revokes scoped strictly to review tables/RPCs + `testimonials` | Zero effect on other-app tables |
| `public.testimonials` | **YES (Anthariksha Reviews)** | Additive columns, constraint swaps, indexes, `anon` col grant scoping, `public_read` scoped to `anon` | Existing 1 row preserved byte-for-byte in PGlite |
| `trek_leaders`, `review_qr_tokens`, `review_system_settings`, `review_account_cooldowns`, `review_submission_rate_limits` | **YES (New Review Tables)** | Created new with RLS enabled | Zero impact on existing objects |
| Unqualified table/function refs | — | All table refs schema-qualified; built-in funcs in `pg_catalog`; all `SECURITY DEFINER` RPCs pin `set search_path = pg_catalog, pg_temp` | Protected against search-path shadowing |

---

## 5. Migration Corrections Applied Locally

*(All under `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/`, ignored by `.gitignore:77`; zero unrelated repo files modified.)*

| File | Change |
| --- | --- |
| `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` | Added `public.get_my_reviews()` (`SECURITY DEFINER`, safe 14-field allowlist, revoked from `public, anon`, granted to `authenticated`) |
| `01V_PROD_REVIEW_READINESS_VERIFICATION.sql` | Added check `18_get_my_reviews_safe_rpc` (`31` total checks) |
| `ROLLBACKS/01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql` | Added `drop function if exists public.get_my_reviews();` |
| `03_PROD_LOCK_CUSTOMER_PRIVATE_COLS_OPTIONAL.sql` | Created Phase-2 optional script (Production 7-table gate + `get_my_reviews()` precondition + drops `testimonials_self_read` while keeping admin SELECT intact) |

*Unchanged & preserved:* `package.json`, `package-lock.json`, `src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`, `103`/`103V`/`103R`, `104`/`104V`/`104R`, reports `72`–`74`, `00_PROD`, `00B_PROD`, `02_PROD`.

---

## 6. Verification Results & Limitations

| Check | Engine / Scope | Result |
| --- | --- | --- |
| PostgreSQL 17 syntax parser (`@libpg-query/parser`) | All **13** SQL files (`00`, `00B`, `01`, `01V`, `02_OPT`, `03_OPT`, `01R`, `103`/`103V`/`103R`, `104`/`104V`/`104R`) | **PASS** — `13/13`, `0` errors |
| Live-fingerprint PGlite simulation (`sim_prod_fingerprint.mjs`) | Exact `1`-row Prod baseline, `10–600` constraint, 5 policies, 7 other-app tables + other-app bucket; negative `03_PROD` tests; shared-DB snapshot diff; body boundaries `1, 2, 9, 10, 600, 601, 1200, 1201`; `aal1` denial; reason `<5`/`>500`; Customer A/B/anon/admin isolation before & after `02+03`; customer `3/hr` rate limit; audit log; `01R` rollback | **PASS** — **`25 passed, 0 failed`** |
| Full PGlite regression suite (`sim_full_review.mjs`) | Gates, forced tx rollback, `01V` (`31` checks), guest/auth submit, scoped idempotency, `22023` casts, legacy/consented/hidden names, photo RLS, moderator vs publisher, cert export (`1` row), login toggle, `01R` + re-run, Staging `104`/`104V`/`104R` | **PASS** — **`35 passed, 0 failed`** (+ 2 expected pre-`02`/`03` findings reproduced) |

**Limitations (Local Simulation ≠ Hosted Production):** PGlite runs `PostgreSQL 19.0` WASM with stubbed `auth.uid()`, `extensions.digest` (`sha256()`), and `storage.objects`. It does **NOT** verify hosted Supabase PG `17.11.0.003` `pgcrypto`, PostgREST schema-cache refresh timing, live Auth JWTs, or existing bucket/policy quirks on `nyeuhreixmpajemmhhwb`.

---

## 7. Rollback Limitations & Dependencies

- **`01R` rollback:** Removes the 10 added RPCs (including `get_my_reviews()`) and `testimonials_guest_idempotency_uidx`; preserves all tables, additive columns, private `review-photos`, and all submitted reviews. `01_PROD` can be re-run cleanly after `01R`.
- **Limitation:** Does **not** automatically restore the prior byte-for-byte bodies of `fn_testimonials_guard()`, `moderate_trek_review()`, or `get_public_trek_reviews()`, nor revert `testimonials_body_len_chk` back to `10–600` (safer; prevents breaking any `2–9`/`601–1200` rows submitted during rollout). Save `pg_get_functiondef()` snapshots before running `01_PROD` if exact restoration is ever needed.
- **Dependency:** If `03_PROD` has been executed, rolling back `get_my_reviews()` via `01R` without restoring `testimonials_self_read` leaves `MyTrekReviews` empty until either `01_PROD` is re-run or `testimonials_self_read` is recreated.

---

## 8. Exact Owner Decisions Still Required

1. **Decision A — Reviewer emails without MFA:** Should booking/content admins read `submitter_email` / `certificate_email` without step-up MFA?
2. **Decision B — Seeded Trek Leaders:** Confirm the 5 Production names (`Manoj`, `Harsh`, `Hari Krishna`, `Sunil`, `Devaraju`).
3. **Decision C — Guest rate limit:** Confirm `3` reviews / hour / email hash is acceptable.
4. **Decision D — Internal staff notes:** Confirm approval for the 3-step fix (`01_PROD` adds `get_my_reviews()` → frontend switches `fetchMyReviews()` → optional `03_PROD` drops `testimonials_self_read`).
5. **Direct admin write policy (`02_PROD`):** Confirm approval to replace `testimonials_admin_write: ALL` with narrow `testimonials_editorial_insert` after testing `Add editorial testimonial` and RPC moderation workflows.
6. **Backup confirmation:** Confirm restorable Supabase backup / PITR snapshot + saved `pg_get_functiondef()` snapshot on `nyeuhreixmpajemmhhwb`.

---

## 9. Separate Readiness Verdicts

| Track | Verdict | Evidence |
| --- | --- | --- |
| **Read-only audit** | **GO (COMPLETE)** | Production `nyeuhreixmpajemmhhwb` baseline confirmed by owner SQL outputs & read-only HTTP probes; zero writes executed |
| **Production database migration** (`01_PROD`, optional `02_PROD`, optional `03_PROD`) | **NO-GO (BLOCKED)** | Awaiting backup/`pg_get_functiondef()` confirmation, Decisions A–D, explicit owner approval of `01_PROD`, and separate approval of `02_PROD` / `03_PROD` |
| **Frontend deployment** (`src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx` + `fetchMyReviews` → `get_my_reviews()`) | **NO-GO (BLOCKED)** | Must wait until `01_PROD` is verified via `01V` on `nyeuhreixmpajemmhhwb` (and `03_PROD` must wait until after frontend deploy) |

---

## 10. Safe Next Action

Review this report (especially Sections 3, 4, and 8), confirm backup + `pg_get_functiondef()` snapshot on **`nyeuhreixmpajemmhhwb`**, and reply with your answers to **Decisions A–D** and whether to approve executing (in order): `01_PROD` → `01V` → *(optional)* `02_PROD` → frontend update & deploy (`fetchMyReviews()` → `get_my_reviews()`) → *(optional)* `03_PROD`. **Do not execute any script or deploy until explicitly approved.**
