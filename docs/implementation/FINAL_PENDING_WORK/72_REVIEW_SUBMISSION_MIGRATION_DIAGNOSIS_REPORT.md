# 72 — Review Submission "Database Migration Pending" Diagnosis & Step 103 Hardening Report

- **Date:** 2026-12-20
- **Repository:** `d:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
- **Branch / Baseline HEAD:** `main` (`0aabbc8`)
- **Database Probed:** Staging ONLY (`uygidabjpzbcmmgwnrku`) — read-only unauthenticated PostgREST/RPC checks
- **Production Database (`nyeuhreixmpajemmhhwb`):** **NOT queried, NOT modified**
- **SQL Executed Automatically:** **None** (Step 103 / 103V / 103R are prepared for manual owner review & Staging execution only)
- **Status:** **RESOLVED on STAGING (`uygidabjpzbcmmgwnrku`) — Step `103` executed by owner, `103V` verified `12/12 ok: true`; live Staging probe & Edge CDP UI check PASS.** *(Awaiting owner confirmation of which URL showed the original message in case Production `nyeuhreixmpajemmhhwb` needs a separate rollout.)*

---

## 1. Executive Summary & Root Cause

The exact error string:

> `"Reviews are not available yet on this environment (database migration pending)."`

originates solely in `src/lib/reviews.js` (`friendly()`, lines 50–52) when Supabase/PostgREST returns `function .* does not exist`, `PGRST202`, or `Could not find the function`.

**No Edge Function is involved** in review submission (`supabase/functions/` contains only `admin-secure-ops`, `payment-gateway`, and `whatsapp-messaging`).

**Key Finding — Staging (`uygidabjpzbcmmgwnrku`) already has Steps 96 and 98 installed:**
Live read-only probing confirmed all **20** review RPCs, core tables, column grants, and `extensions.digest` SHA-256 hashing already exist on Staging (`uygidabjpzbcmmgwnrku`), and a fresh local Staging preview (`/review`) enables **Submit Trek Review** with zero warning banner.

Therefore, the message reported by the user almost certainly came from one of:
1. **`https://antharikshatrekkers.com/review`** (Vercel **Production**, auto-deployed from `main`, targeting Production Supabase `nyeuhreixmpajemmhhwb` — which was **not** queried and where prior Staging-only SQL migrations `96`/`98` have not been rolled out unless separately applied).
2. A local build/dev server running against `.env.local` (which targets Production `nyeuhreixmpajemmhhwb`).
3. A stale browser tab or cached bundle hitting an older environment.

*(Do **not** execute Staging SQL on Production without a separate Production preflight, backup, and explicit approval.)*

---

## 2. Live Read-Only Staging Probe Matrix (`uygidabjpzbcmmgwnrku`)

All probes loaded `.env.staging.local`, aborted if the URL did not include `uygidabjpzbcmmgwnrku`, and sent zero writes.

### A. Public / Anonymous RPCs

| RPC | Input (Safe Dry-Run) | HTTP | Response Summary |
| --- | --- | --- | --- |
| `get_review_submission_policy` | `{}` | `200` | `{"updated_at": "2026-12-20T06:38:40.955266+00:00", "require_customer_login_for_reviews": false}` |
| `submit_open_trek_review` | `{ p_payload: { website_url: "dry-run-probe" } }` | `400` | `22023` — `"Invalid submission."` (honeypot rejected, no write) |
| `submit_open_trek_review` | `{ p_payload: { overall_rating: 0 } }` | `400` | `22023` — `"Customer name (at least 2 characters) is required."` |
| `get_trek_rating_summary` | `{ p_trek_id: null }` | `200` | `[]` |
| `get_public_trek_reviews` | `{ p_trek_id: null, p_limit: 1, p_offset: 0 }` | `200` | `[]` |
| `resolve_review_qr_token` | `{ p_token: "A".repeat(40) }` | `200` | `{"valid": false}` (confirms `extensions.digest` SHA-256 works) |

### B. Customer / Admin RPCs (Expected Fail-Closed for `anon`)

All 15 restricted RPCs returned **HTTP `401` (`42501 permission denied for function ...`)**, proving every function exists and is revoked from `anon`:

- `submit_detailed_trek_review` (`401`)
- `submit_trek_review` (`401`)
- `get_my_review_eligibility` (`401`)
- `moderate_trek_review` (`401`)
- `admin_set_review_login_requirement` (`401`)
- `admin_verify_review_status` (`401`)
- `admin_update_review_certificate_details` (`401`)
- `admin_get_review_overview` (`401`)
- `admin_export_certificate_reviews` (`401`)
- `admin_moderate_review_photos` (`401`)
- `admin_upsert_trek_leader` (`401`)
- `admin_issue_review_qr_token` (`401`)
- `admin_revoke_review_qr_token` (`401`)
- `admin_set_review_trek` (`401`)
- `admin_delete_trek_review` (`401`)

### C. Table & Column Security Checks

| Table / Query | HTTP | Result |
| --- | --- | --- |
| `review_system_settings?select=id,require_customer_login_for_reviews,updated_at&limit=1` | `200` | Row `id=1` present (`require_customer_login_for_reviews=false`) |
| `trek_leaders?select=id,display_name,is_active&limit=3` | `200` | Active leader rows returned (`Manoj`, `Harsh`, `Hari Krishna`, …) |
| `testimonials?select=id,rating,moderation_status,is_published&limit=1` | `200` | Public columns readable (`[]`) |
| `testimonials?select=submitter_email&limit=1` | `401` | `42501 permission denied for table testimonials` (private email blocked) |
| `review_submission_rate_limits?select=id&limit=1` | `401` | `42501` (internal rate-limit table locked) |
| `review_qr_tokens?select=id&limit=1` | `401` | `42501` (internal token table locked) |

---

## 3. Genuine Gaps Identified & Remediated

Even though Steps `96` and `98` exist on Staging, the audit found three real hardening / UX gaps:

1. **Guest duplicate idempotency constraint gap (`testimonials`):**
   - Step `96` added `testimonials_user_idempotency_uidx` only `where user_id is not null and idempotency_key is not null`.
   - Guest (`user_id is null`) duplicate submissions relied solely on `pg_advisory_xact_lock`, without a matching partial unique index.
   - **Fix (Step `103`):** Adds `testimonials_guest_idempotency_uidx` (`on public.testimonials (idempotency_key) where user_id is null and idempotency_key is not null`) after a preflight duplicate check that aborts cleanly if duplicates exist.

2. **Policy capability introspection gap (`get_review_submission_policy()`):**
   - Step `98` returned only `require_customer_login_for_reviews` and `updated_at`.
   - **Fix (Step `103`):** Upgrades `public.get_review_submission_policy()` (backward-compatible) to also return `submission_available` (wrapped in `coalesce(..., false)` so it is always strictly boolean) and `schema_version: 'step-103'`, plus re-confirms least-privilege grants and runs `notify pgrst, 'reload schema';`.

3. **Frontend premature availability gap (`src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`):**
   - Previously `fetchReviewSubmissionPolicy()` swallowed all errors silently, and `ReviewPage.jsx` kept **Submit Trek Review** enabled even when `server_configured` was `false` — letting users fill the entire form before hitting the pending-migration error on Submit.
   - **Fix:**
     - `src/lib/reviews.js` (`fetchReviewSubmissionPolicy`): distinguishes `offline`, `migration_pending`, and `unreachable`; honors `res.submission_available` (defaults to `true` when omitted so Step `98` keeps working seamlessly before Step `103` runs).
     - `src/modules/reviews/ReviewPage.jsx`: tracks `policyChecked`, computes `backendReady` and `backendUnavailable`, guards `handleSubmit()`, disables **Submit Trek Review** while checking (`"Checking Availability..."`) or unavailable, and renders the calm ivory-gold banner `data-testid="review-backend-unavailable"` only when `backendUnavailable === true`.
     - Verified `fetchPublicTrekLeaders()` and `resolveReviewQrToken()` catch their own errors internally, so `Promise.all` cannot hang `policyChecked` at `false`.

---

## 4. Files Created / Modified

| File | Status | Purpose |
| --- | --- | --- |
| `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/103_REVIEW_SUBMISSION_HARDENING_AND_POLICY_CAPABILITY.sql` | New | Non-destructive, idempotent Step 103 migration (preflight + guest idempotency index + `submission_available` policy flag + least-privilege re-confirm + `notify pgrst, 'reload schema'`) |
| `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/103V_REVIEW_SUBMISSION_READINESS_VERIFICATION.sql` | New | 12 strictly read-only checks returning `check_name \| expected \| actual \| ok` (including `schema_version = 'step-103'`) |
| `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/103R_REVIEW_SUBMISSION_HARDENING_ROLLBACK.sql` | New | Safe rollback restoring Step 98 `get_review_submission_policy()` and dropping only `testimonials_guest_idempotency_uidx` (preserves all reviews) |
| `src/lib/reviews.js` | Modified | Explicit availability classification & `submission_available` support |
| `src/modules/reviews/ReviewPage.jsx` | Modified | Proactive availability banner, guarded submit, disabled button when checking/unavailable |

---

## 5. Verification Results

| Check | Exact Command / Method | Result |
| --- | --- | --- |
| PostgreSQL 17 SQL Parse | `node ...\scratch\pg-parser\check_103.mjs` (`@libpg-query/parser`) | **PASS** — `103` (15 stmts, 1 fn, 1 DO), `103V` (1 stmt), `103R` (7 stmts, 1 fn), `0` parse errors |
| Phase 4 Open Reviews Suite | `node scripts/test_phase4_open_reviews.mjs` | **PASS** — `5 passed, 0 failed` |
| Enterprise Review Suite | `node scripts/test_enterprise_review_system.mjs` | **PASS** — `6 passed, 0 failed` |
| Review Moderation Suite | `node scripts/test_review_moderation.mjs` | **PASS** — `14 passed, 0 failed, 1 skipped` (PGlite env skip) |
| Staging Build | `npm.cmd run build:staging` | **PASS** — exit `0`, `217` static SEO pages, `217` sitemap URLs |
| Secret Scan (Staging `dist/`) | `npm.cmd run scan:secrets` | **PASS** — `1252` files, `0` blocking (`1` INFO publishable anon key) |
| Production Build (offline sitemap) | `$env:SITEMAP_OFFLINE='1'; npm.cmd run build:production` | **PASS** — exit `0`, `217` static SEO pages, `217` sitemap URLs |
| Edge CDP — Live Staging `/review` | `cdp_review_availability_qa.mjs` (`mode: "none"`, `127.0.0.1:4178/review`) | **PASS** — `elapsedMs: 7772`, `btnText: "Submit Trek Review"`, `btnDisabled: false`, `bannerVisible: false`, `0` console/page errors |
| Edge CDP — Mocked `PGRST202` | `cdp_review_availability_qa.mjs` (`mode: "pgrst202"`, HTTP `404`) | **PASS** — `btnDisabled: true`, `bannerVisible: true`, exact pending-migration message, `0` console/page errors |
| Edge CDP — Mocked `submission_available: false` | `cdp_review_availability_qa.mjs` (`mode: "unavailable_flag"`, HTTP `200`) | **PASS** — `btnDisabled: true`, `bannerVisible: true`, exact pending-migration message, `0` console/page errors |

---

## 6. Exact Manual Staging SQL Execution Order (Owner Action Required)

Run **ONLY** in the **Staging** Supabase SQL Editor (`uygidabjpzbcmmgwnrku`):

1. `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/103_REVIEW_SUBMISSION_HARDENING_AND_POLICY_CAPABILITY.sql`
   - Expected: `Success. No rows returned`
2. `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/103V_REVIEW_SUBMISSION_READINESS_VERIFICATION.sql`
   - Expected: **12/12 rows with `ok: true`** (including `08_policy_rpc_submission_available` returning `submission_available: true` and `schema_version: "step-103"`)
3. **Rollback only if needed:** `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/103R_REVIEW_SUBMISSION_HARDENING_ROLLBACK.sql`

> **Production Note (`nyeuhreixmpajemmhhwb`):** If the error occurred on `https://antharikshatrekkers.com/review`, enabling reviews on Production requires a **separate, explicitly approved Production rollout** after backup and Production preflight confirming the exact installed state of Steps `96` and `98` (do not blindly run Staging scripts on Production).

---

## 7. Post-Execution Verification (Owner `103V` Results — 2026-12-20)

The owner executed Step `103` manually in the **Staging** Supabase SQL Editor (`uygidabjpzbcmmgwnrku`) and submitted the `103V` verification output: **12/12 `ok: true`**.

| Check | Result | Actual |
| --- | --- | --- |
| `01_review_tables_exist` | **PASS** | `testimonials=true, settings=true, rate_limits=true, cooldowns=true, leaders=true, qr=true` |
| `02_rls_enabled_all_review_tables` | **PASS** | `6 of 6 enabled` |
| `03_settings_row_id_1` | **PASS** | `present` |
| `04_idempotency_unique_indexes` | **PASS** | `booking=true, user_idem=true, guest_idem=true` |
| `05_pgcrypto_digest_available` | **PASS** | `exists` |
| `06_guard_and_audit_triggers` | **PASS** | `2 of 2 present` |
| `07_submit_open_trek_review_rpc` | **PASS** | `secdef=true, anon=true, auth=true, cfg=search_path=pg_catalog, pg_temp` |
| `08_policy_rpc_submission_available` | **PASS** | `{"updated_at": "2026-12-20T06:38:40.955266+00:00", "schema_version": "step-103", "submission_available": true, "require_customer_login_for_reviews": false}` |
| `09_private_pii_blocked_from_anon` | **PASS** | `submitter_email=false, cert_email=false, cert_name=false, private_name=false, mod_notes=false` |
| `10_internal_tables_locked` | **PASS** | `rl_anon=false, rl_auth=false, cd_anon=false, cd_auth=false, qr_anon=false` |
| `11_admin_rpcs_blocked_from_anon` | **PASS** | `0 executable by anon` |
| `12_review_photos_bucket_private` | **PASS** | `exists, public=false` |

**Post-Step-103 live checks (`uygidabjpzbcmmgwnrku`):**
- Read-only PostgREST probe (`probe_staging_reviews.mjs`): `RPC get_review_submission_policy -> HTTP 200 | {"updated_at": "2026-12-20T06:38:40.955266+00:00", "schema_version": "step-103", "submission_available": true, "require_customer_login_for_reviews": false}`.
- Staging rebuild (`npm.cmd run build:staging`): exit `0`, `217` static SEO pages / `217` sitemap URLs.
- Edge CDP (`cdp_review_availability_qa.mjs` against `127.0.0.1:4178/review`):
  - **Live Staging (`mode: "none"`):** `elapsedMs: 2382`, `btnText: "Submit Trek Review"`, `btnDisabled: false`, `bannerVisible: false`, `bodyHasPending: false`, `0` console/page errors.
  - **Mocked `PGRST202` (`404`):** `elapsedMs: 981`, `btnDisabled: true`, `bannerVisible: true`, exact pending-migration message, `0` console/page errors.
  - **Mocked `submission_available: false` (`200`):** `elapsedMs: 1113`, `btnDisabled: true`, `bannerVisible: true`, exact pending-migration message, `0` console/page errors.

**Remaining owner decisions:**
1. Confirm which URL showed `"Reviews are not available yet on this environment (database migration pending)."` (`localhost:5173/review`, Vercel Preview, or `https://antharikshatrekkers.com/review`).
2. Approve if/when to commit & push the pending files (`src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`, Step `103`/`103V`/`103R`, and this report).
3. If Production (`nyeuhreixmpajemmhhwb`) also needs `/review` enabled, approve a separate Production preflight, backup, and rollout checklist.
