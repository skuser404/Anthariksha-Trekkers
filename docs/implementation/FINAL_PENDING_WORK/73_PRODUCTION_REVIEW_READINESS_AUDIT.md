# 73 — Production Review Submission Readiness Audit & Rollout Package

> **Current decision: NO-GO for the rollout; GO for the read-only preflight only. See section 8, which replaces sections 1 and 5–7 where they differ.**

- **Date:** 2026-12-20
- **Repository:** `d:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
- **Production Website Audited:** `https://antharikshatrekkers.com/review` (read-only HTTP GET)
- **Production Supabase Audited:** `nyeuhreixmpajemmhhwb` (strictly read-only PostgREST/RPC/Storage probes — zero SQL executed, zero writes)
- **Staging Supabase Baseline:** `uygidabjpzbcmmgwnrku` (Steps `96`, `98`, and `103` verified; `103V` **12/12 `ok: true`**)
- **Changes Applied to Production:** **NONE** (STOPPED after read-only audit & SQL preparation, awaiting explicit owner approval)
- **Commits / Pushes / Deploys:** **NONE**

---

## 1. Final Verdict — **STOP / NO-GO (Re-Audit Triggered — Discrepancies Confirmed)**

- **STRICT NO-GO** to execute `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` as currently written (it contains a guaranteed abort bug on `testimonials_admin_all` and inherits Step `98`'s flawed body-constraint regex).
- **STRICT NO-GO** to enable submissions on `https://antharikshatrekkers.com/review`.
- **GO ONLY** for running the new strictly read-only deep audit **[00B_PROD_DEEP_READONLY_AUDIT.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/00B_PROD_DEEP_READONLY_AUDIT.sql)** directly in the **`nyeuhreixmpajemmhhwb`** SQL Editor tab (verify the browser URL contains `nyeuhreixmpajemmhhwb` — **not** `uygidabjpzbcmmgwnrku`!) to close the project-tab discrepancy conclusively.
- **DO NOT copy Staging SQL (`96` / `98` / `103`) directly onto Production.** Staging Step `96` would fail on missing `public.homestays` (Step `50`), and pulling in Step `50` (81 KB catalogue/states/coupons/campaigns/homestays migration) would needlessly endanger live revenue and booking workflows.

---

## 2. Exact Root Cause

1. **Production Frontend Connects to Production Supabase (`nyeuhreixmpajemmhhwb`):**
   - Local `.env.local` contains `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` targeting **`nyeuhreixmpajemmhhwb`**.
   - Live `https://antharikshatrekkers.com/review` (`HTTP 200`, Vercel `bom1`) serves `/assets/index-AzZP31Qb.js` (`829,236` bytes), which embeds Supabase project ref **`nyeuhreixmpajemmhhwb`**.
2. **Production Database Lacks `get_review_submission_policy()` and `submit_open_trek_review(jsonb)`:**
   - Calling `POST /rest/v1/rpc/get_review_submission_policy` on `nyeuhreixmpajemmhhwb` returns **`HTTP 404` (`PGRST202`: `"Could not find the function public.get_review_submission_policy without parameters in the schema cache"`)**.
   - Calling `POST /rest/v1/rpc/submit_open_trek_review` returns **`HTTP 404` (`PGRST202`: `"Could not find the function public.submit_open_trek_review(p_payload) in the schema cache"`)**.
   - This is **NOT** merely a stale PostgREST schema cache — all underlying Step `96` and Step `98` tables (`review_system_settings`, `review_submission_rate_limits`, `review_account_cooldowns`, `trek_leaders`, `review_qr_tokens`) return **`HTTP 404 PGRST205`**, and all **26 probed Step `96`/`98` columns** on `public.testimonials` return **`HTTP 400 42703` (`column ... does not exist`)**.
   - *(A schema-cache reload alone will **not** fix this — migrations are genuinely absent on Production.)*
3. **Deployed Production Frontend Is Older Than Local Step 103 Logic:**
   - Live `/assets/index-AzZP31Qb.js` and `/assets/ReviewPage-BIa79Ml3.js` (`44,052` bytes) do **NOT** contain the local Step 103 availability-check logic:
     - `review-backend-unavailable`: **`false`**
     - `submission_available`: **`false`**
     - `Checking Availability...`: **`false`**
     - `ReviewPage` chunk `migration_pending`: **`false`** *(the `migration_pending` string in `index-AzZP31Qb.js` is from unrelated module code, not the new Step 103 `ReviewPage` availability guard).*
   - So the deployed Production page lets users fill the form and then displays `"Reviews are not available yet on this environment (database migration pending)."` when `submit_open_trek_review` returns `PGRST202`.

---

## 3. Production vs. Staging Comparison Matrix

| Capability / Object | Staging (`uygidabjpzbcmmgwnrku`) | Production (`nyeuhreixmpajemmhhwb`) | Evidence (Production HTTP / Code) |
| --- | --- | --- | --- |
| `get_review_submission_policy()` | **INSTALLED (Step 103)** | **MISSING** | `404 PGRST202` |
| `submit_open_trek_review(p_payload)` | **INSTALLED (Step 98)** | **MISSING** | `404 PGRST202` |
| `resolve_review_qr_token(p_token)` | **INSTALLED (Step 96)** | **MISSING** | `404 PGRST202` |
| `submit_detailed_trek_review(p_payload)` | **INSTALLED (Step 96)** | **MISSING** | `404 PGRST202` |
| `admin_set_review_login_requirement(...)` | **INSTALLED (Step 98)** | **MISSING** | `404 PGRST202` |
| `admin_verify_review_status(...)` | **INSTALLED (Step 98)** | **MISSING** | `404 PGRST202` |
| `admin_update_review_certificate_details(...)` | **INSTALLED (Step 98)** | **MISSING** | `404 PGRST202` |
| `admin_get_review_overview()` | **INSTALLED (Step 96)** | **MISSING** | `404 PGRST202` |
| `admin_export_certificate_reviews()` | **INSTALLED (Step 96)** | **MISSING** | `404 PGRST202` |
| `admin_moderate_review_photos(...)` | **INSTALLED (Step 96)** | **MISSING** | `404 PGRST202` |
| `admin_upsert_trek_leader()` | **INSTALLED (Step 96)** | **MISSING** | `404 PGRST202` |
| `admin_issue_review_qr_token()` | **INSTALLED (Step 96)** | **MISSING** | `404 PGRST202` |
| `admin_revoke_review_qr_token(...)` | **INSTALLED (Step 96)** | **MISSING** | `404 PGRST202` |
| `admin_set_review_trek(...)` (Step 45) | **INSTALLED** | **MISSING / DIFF SIG** | `404 PGRST202` |
| `get_trek_rating_summary` / `get_public_trek_reviews` | **INSTALLED** | **INSTALLED (Step 12)** | `200 []` |
| `submit_trek_review` / `get_my_review_eligibility` | **INSTALLED** | **INSTALLED (Step 12)** | `401 42501` |
| `moderate_trek_review` / `admin_delete_trek_review` | **INSTALLED (Step 98)** | **INSTALLED (Step 12)** | `401 42501` |
| `has_admin_permission` / `admin_mfa_satisfied` | **INSTALLED** | **INSTALLED** | `401 42501` |
| `has_admin_role` / `fn_can_manage_ticketing` / `_require_admin_step_up` | **INSTALLED** | **INSTALLED** | `401 42501` |
| `review_system_settings` | **INSTALLED** | **MISSING** | `404 PGRST205` |
| `review_submission_rate_limits` | **INSTALLED** | **MISSING** | `404 PGRST205` |
| `review_account_cooldowns` | **INSTALLED** | **MISSING** | `404 PGRST205` |
| `trek_leaders` | **INSTALLED** | **MISSING** | `404 PGRST205` |
| `review_qr_tokens` | **INSTALLED** | **MISSING** | `404 PGRST205` |
| `public.testimonials` base (Step 12 cols) | **INSTALLED** | **INSTALLED** | `200 []` |
| `public.testimonials` Step `96` cols (10 probed) | **INSTALLED** | **ALL 10 MISSING** | `400 42703` |
| `public.testimonials` Step `98` cols (16 probed) | **INSTALLED** | **ALL 16 MISSING** | `400 42703` |
| `public.bookings`, `trek_departures`, `bus_assignments`, `departure_passenger_assignments`, `audit_log` | **INSTALLED** | **INSTALLED (locked)** | `401 42501` |
| `public.treks` (29 rows) / `public.batches` | **INSTALLED** | **INSTALLED** | `200` (`treks`: `0-0/29`) |
| `public.coupons`, `coupon_redemptions`, `booking_enquiries` | **INSTALLED** | **INSTALLED (locked)** | `401 42501` |
| `public.homestays`, `states`, `campaigns` (Step 50) | **INSTALLED** | **ALL 3 MISSING** | `404 PGRST205` |
| `extensions.digest(bytea,text)` (`pgcrypto`) | **INSTALLED** | **UNVERIFIED via anon API** | Must verify in `00_PROD_REVIEW_PREFLIGHT.sql` |
| `review-photos` storage bucket (`public=false`) | **INSTALLED (`103V #12`)** | **UNVERIFIED via anon API** | Both Staging & Prod return `400 NoSuchBucket` on `/object/public/` when private; verify in `00_PROD_REVIEW_PREFLIGHT.sql` |
| `OpenAPI /rest/v1/` disabled for anon | **YES (`401`)** | **YES (`401`)** | Hardened |
| Post-Step-103 Frontend Availability Guard | **Verified locally** | **NOT deployed** | Missing in `index-AzZP31Qb.js` & `ReviewPage-BIa79Ml3.js` |

*(Unverified items that only SQL Editor / dashboard access can inspect are explicitly marked **UNVERIFIED** — including `extensions.digest`, `storage.buckets` (`review-photos`), exact `public.testimonials` row count, CHECK constraints, triggers, `RLS` policies, `audit_log` columns, and `bookings` export columns. Also `preview_booking_pricing` and `_audit` returned `404 PGRST202` with test args; they are NOT needed by the minimal Production review rollout.)*

---

## 4. Missing Dependencies & Why Raw Staging SQL Cannot Be Copied

1. **Hard blocker for raw Staging Step `96`:** `public.homestays` (from Step `50`) is **missing** on Production, and `96` fails its preflight immediately if `homestays` is absent.
2. **Unnecessary blast radius of Step `50`:** Step `50` (`81 KB`) rewrites catalogue, states, coupons, campaigns, homestays, enquiry pricing, and triggers — completely outside fixing `/review`.
3. **Hard blocker for raw Staging Step `98`:** Depends on Step `96` tables/columns (`trek_leaders`, `review_qr_tokens`, `private_traveller_name`, `certificate_full_name`, `certificate_email`, `photo_paths`, etc.).
4. **Hard blocker for raw Staging Step `103`:** Depends on Steps `96` and `98` + `extensions.digest(bytea,text)`.
5. **Deferred items (intentionally NOT forced into the Production review rollout):**
   - Step `45` (`admin_set_review_trek`, `_review_visibility`) — not called by `/review`.
   - Step `50` (`states`, `campaigns`, `homestays`) — separate catalogue rollout.
   - Full Step `96` `bookings`/`trek_departures` FK links and `submit_detailed_trek_review` — not called by `ReviewPage.jsx` (`ReviewPage.jsx` uses `get_review_submission_policy`, `trek_leaders`, `resolve_review_qr_token`, `get_my_review_eligibility`, and `submit_open_trek_review`).
   - `admin_upsert_trek_leader`, `admin_issue_review_qr_token`, `admin_revoke_review_qr_token` — can be added in a follow-up admin QR rollout once Step `96` parity is scheduled.

---

## 5. Reviewed, Isolated Production SQL Package

Created under `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/` (**completely separate** from Staging SQL, **zero changes** to `bookings`, `booking_enquiries`, `coupons`, `trek_departures`, `states`, `campaigns`, or `homestays`):

| File | Purpose | PG 17 Parse |
| --- | --- | --- |
| `00_PROD_REVIEW_PREFLIGHT.sql` | 14 strictly read-only checks (tables, functions, `extensions.digest`, 25 `testimonials` base cols, 5 `audit_log` cols, 6 `bookings` export cols, row safety, triggers, `review-photos` bucket, existing CHECK constraints & RLS policies) | **PASS** (`1` stmt, `0` errors) |
| `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` | Atomic additive rollout (`begin; ... commit;`): fail-closed `DO` preflight (aborts with zero changes if any prereq or column is missing), `trek_leaders`, `review_qr_tokens`, `review_system_settings` (`id=1`), `review_account_cooldowns`, `review_submission_rate_limits`, additive `testimonials` columns (`homestay_id` without FK until Step `50`), widened `body` check (`2..1200`), all 3 unique indexes (including `testimonials_guest_idempotency_uidx`), scoped `anon` column grants & `testimonials_public_read`, private `review-photos` bucket & policies, `fn_testimonials_guard()`, `get_review_submission_policy()` (`submission_available` + `schema_version: 'prod-review-103'`), `submit_open_trek_review(jsonb)` (**with scoped idempotency replay check so guests cannot probe user keys**), `resolve_review_qr_token(text)`, `moderate_trek_review(uuid,text,text)`, `admin_verify_review_status(...)`, `admin_update_review_certificate_details(...)`, `admin_moderate_review_photos(...)`, `admin_get_review_overview()`, `admin_export_certificate_reviews(text)`, upgraded `get_public_trek_reviews(...)`, and `notify pgrst, 'reload schema';` | **PASS** (`92` stmts, `13` fns, `2` DO blocks, `0` errors) |
| `01V_PROD_REVIEW_READINESS_VERIFICATION.sql` | 14 strictly read-only checks (`check_name \| expected \| actual \| ok`) confirming tables, RLS, settings `id=1`, all 3 unique indexes, `extensions.digest`, triggers, `submit_open_trek_review`, `get_review_submission_policy` (`prod-review-103`), `resolve_review_qr_token`, 5 private PII cols blocked from `anon`, internal tables locked, 7 admin RPCs blocked from `anon`, `review-photos` private, and `testimonials_public_read` scoped to `{anon}` | **PASS** (`1` stmt, `0` errors) |
| `ROLLBACKS/01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql` | Safe zero-data-loss rollback: drops only the new RPC entrypoints and `testimonials_guest_idempotency_uidx`, leaves all tables/columns/submitted reviews intact, keeps `review-photos` private, and reloads schema cache | **PASS** (`13` stmts, `0` errors) |

*(Note: verify the 5 seeded `trek_leaders` display names in `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` — `Manoj`, `Harsh`, `Hari Krishna`, `Sunil`, `Devaraju` — match the intended Production roster before approving execution.)*

---

## 6. Safest Migration, Backup & Rollback Sequence (Owner Action)

### Step A — Backup & Snapshot (MANDATORY BEFORE ANY WRITE)
1. Confirm in Supabase Dashboard (`nyeuhreixmpajemmhhwb` — **double-check project ref!**) that a fresh daily backup / PITR restore point exists (or trigger a manual backup / `pg_dump --schema-only` + `testimonials` export).
2. Run this read-only snapshot query in Production SQL Editor and **save the output** (needed only for byte-for-byte rollback of the 3 replaced functions):
   ```sql
   select p.oid::regprocedure::text as sig, pg_get_functiondef(p.oid) as def
   from pg_catalog.pg_proc p
   where p.oid in (
     pg_catalog.to_regprocedure('public.fn_testimonials_guard()'),
     pg_catalog.to_regprocedure('public.moderate_trek_review(uuid,text,text)'),
     pg_catalog.to_regprocedure('public.get_public_trek_reviews(text,integer,integer)')
   );
   ```

### Step B — Read-Only Preflight (Safe Now)
3. Execute **`ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/00_PROD_REVIEW_PREFLIGHT.sql`** on `nyeuhreixmpajemmhhwb`.
4. Share all 14 rows back — confirm rows `01`–`11` have `ready: true`, inspect `13_testimonials_constraints` (no constraint blocking `source = 'guest'`), and confirm `14_testimonials_rls_policies` shows `testimonials_self_read` and `testimonials_admin_all`.

### Step C — Database Rollout (ONLY After Explicit Approval)
5. Execute **`01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql`** on `nyeuhreixmpajemmhhwb` (expect `Success. No rows returned`; single transaction aborts cleanly on any unmet prerequisite).
6. Execute **`01V_PROD_REVIEW_READINESS_VERIFICATION.sql`** on `nyeuhreixmpajemmhhwb` (expect **14/14 `ok: true`**).
7. Re-run our read-only external HTTP probe against `nyeuhreixmpajemmhhwb` to verify `get_review_submission_policy` → `HTTP 200` with `submission_available: true`, `schema_version: "prod-review-103"`, and private columns/tables still `401 42501`.

### Step D — Frontend Deployment (ONLY After `01V` Passes 14/14)
8. Review, commit, and deploy the Step 103 frontend changes (`src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`) to Vercel Production via normal approved PR/release workflow.
9. Verify `https://antharikshatrekkers.com/review` shows no pending-migration warning and keeps **Submit Trek Review** enabled only once `get_review_submission_policy()` confirms `submission_available: true`.
10. Perform one harmless controlled test review (or confirm via admin panel) — verify it lands in `pending` moderation queue (never auto-published) and clean up/reject test entry with audit reason.

### Rollback Plan
- **Immediate kill-switch (zero data loss):** Run `ROLLBACKS/01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql` in Production SQL Editor.
- **Exact pre-rollout function restore (if ever needed):** Re-run the 3 saved `pg_get_functiondef()` outputs from Step A.
- **Full DB restore (worst case):** Restore the Supabase backup / PITR snapshot recorded in Step A.

---

## 7. Re-Audit Findings — Resolving the Preflight Discrepancies (2026-12-20, 22:54 IST)

After the owner reported that `00_PROD_REVIEW_PREFLIGHT.sql` returned `14` rows all marked `ready=true` — including all 7 Step `96`/`98` review objects, 5 RLS policies (no `testimonials_admin_all`), and **two** body-length constraints (`10–600` and `2–1200`) — a second strictly read-only audit was executed against **both** `nyeuhreixmpajemmhhwb` (Production) and `uygidabjpzbcmmgwnrku` (Staging). Zero SQL was executed and zero writes were performed.

### 7.1 Investigation 1 — Why the Preflight Contradicted the Live Production HTTP Audit

**Smoking-gun finding (`task-4736` at `22:54 IST`, AFTER the preflight run):**
Fresh read-only probes against `https://nyeuhreixmpajemmhhwb.supabase.co` **still** return:
- `get_review_submission_policy()` → **`HTTP 404 PGRST202`**
- `submit_open_trek_review(p_payload)` → **`HTTP 404 PGRST202`**
- `resolve_review_qr_token(p_token)` → **`HTTP 404 PGRST202`**
- All 5 review tables (`review_system_settings`, `trek_leaders`, `review_qr_tokens`, `review_account_cooldowns`, `review_submission_rate_limits`) → **`HTTP 404 PGRST205`**
- All **26** probed Step `96`/`98` columns on `public.testimonials` → **`HTTP 400 42703` (`column ... does not exist`)**
- `homestays`, `states`, `campaigns` → **`HTTP 404 PGRST205`**

**Why this cannot be merely a stale PostgREST schema cache:**
- `PGRST202` and `PGRST205` can theoretically stem from a stale PostgREST cache.
- **`42703: column testimonials.trek_leader_id does not exist` is returned directly by PostgreSQL itself, not PostgREST's cache.**
- Meanwhile, a simultaneous read-only cross-check of **Staging (`uygidabjpzbcmmgwnrku`)** returned `HTTP 200` on `get_review_submission_policy` (`{"schema_version": "step-103", "submission_available": true, ...}`), `HTTP 400 22023` on `submit_open_trek_review` honeypot, and `HTTP 200 []` on `testimonials?select=id,overall_review,trek_leader_id&limit=0`.

**Most likely root cause:** The `00_PROD_REVIEW_PREFLIGHT.sql` output showing all 7 Step `96`/`98` objects and `testimonials_body_len_chk` (`2–1200`) was **almost certainly executed in the Staging (`uygidabjpzbcmmgwnrku`) SQL Editor tab instead of Production (`nyeuhreixmpajemmhhwb`)**. *(This remains **to be proved conclusively** by running `00B_PROD_DEEP_READONLY_AUDIT.sql` while verifying the Supabase URL contains `nyeuhreixmpajemmhhwb` — section `01_env_fingerprint` checks `homestays`, `states`, `campaigns`, and `testimonials_guest_idempotency_uidx`, which immediately separates Staging from Production.)*

#### Exact Per-Object Comparison Table

*(Function internals such as `SECURITY DEFINER`, `search_path`, and `pg_proc` signatures for `nyeuhreixmpajemmhhwb` cannot be read via anon HTTP; they are reported strictly as verified on Staging repo/103V vs HTTP-probed on Production.)*

| Schema & Object Name | Expected Signature / Return Type | Intended Role Access | `SECURITY DEFINER` & `search_path` | Production HTTP Probe (`nyeuhreixmpajemmhhwb`, 22:54 IST) | Staging HTTP Probe (`uygidabjpzbcmmgwnrku`) | Matches Staging Step `103`? |
| --- | --- | --- | --- | --- | --- | --- |
| `public.review_system_settings` | Table (`id=1` check) | `anon`/`auth`: `SELECT` safe cols only; writes revoked | RLS enabled | `404 PGRST205` (missing) | `200` (present, row `id=1`) | **NO on Prod** (YES on Staging) |
| `public.trek_leaders` | Table | `anon`/`auth`: `SELECT` active rows; admin: all active/inactive | RLS enabled | `404 PGRST205` (missing) | `200` (present, seeded) | **NO on Prod** (YES on Staging) |
| `public.review_qr_tokens` | Table | `anon`: blocked; `auth` admin: safe cols | RLS enabled | `404 PGRST205` (missing) | `401 42501` (locked) | **NO on Prod** (YES on Staging) |
| `public.review_account_cooldowns` | Table | `public`/`anon`/`auth`: revoked | RLS enabled | `404 PGRST205` (missing) | Locked (`103V #10`: `false/false`) | **NO on Prod** (YES on Staging) |
| `public.review_submission_rate_limits` | Table | `public`/`anon`/`auth`: revoked | RLS enabled | `404 PGRST205` (missing) | `401 42501` (locked) | **NO on Prod** (YES on Staging) |
| `public.get_review_submission_policy()` | `() → jsonb` | `anon`, `authenticated` | `true`, `pg_catalog, pg_temp` | `404 PGRST202` (missing) | `200` (`step-103`, `submission_available: true`) | **NO on Prod** (YES on Staging) |
| `public.submit_open_trek_review(p_payload)` | `(jsonb) → jsonb` | `anon`, `authenticated` | `true`, `pg_catalog, pg_temp` | `404 PGRST202` (missing) | `400 22023` (honeypot rejected, `103V #07`: `ok=true`) | **NO on Prod** (YES on Staging) |

---

### 7.2 Investigation 2 — RLS Policy Discrepancy (`testimonials_admin_all`)

**Why `testimonials_admin_all` is absent (intentional & safer):**
Verified directly from repository migration history:

| Policy Name | Source Migration | Cmd / Roles | Expression (from repo SQL) | Notes |
| --- | --- | --- | --- | --- |
| `testimonials_admin_all` | Pre-Step-05 (legacy) | Dropped | — | **Explicitly dropped** in `05_STAGE6_ADMIN_MIGRATION.sql:1263` |
| `testimonials_admin_select` | `05_STAGE6_ADMIN_MIGRATION.sql:1265–1266` | `SELECT` / `authenticated` | `USING (public.has_admin_role(null))` | Replaces broad admin `FOR ALL` read |
| `testimonials_admin_write` | `05_STAGE6_ADMIN_MIGRATION.sql:1268–1271` | `ALL` / `authenticated` | `has_admin_role(array['super_admin','content_admin'])` | **Explicitly dropped** in `47_BOOKING_CONSENT_AND_REVIEW_HARDENING.sql:666` so admins cannot bypass audited RPCs |
| `testimonials_editorial_insert` | `47_BOOKING_CONSENT_AND_REVIEW_HARDENING.sql:668–678` | `INSERT` / `authenticated` | `WITH CHECK (has_admin_permission('reviews','moderate') AND coalesce(source,'') <> 'customer' AND user_id IS NULL AND booking_id IS NULL AND moderation_status = 'pending' AND is_published = false AND permission_granted = false)` | Narrow editorial-only insert |
| `testimonials_perm_select` | `17_PERMISSION_POLICIES_AND_CONSENT_MIGRATION.sql:57,75–77` | `SELECT` / `authenticated` | `USING ((select public.has_admin_permission('reviews', 'view')))` | Permission-tier read |
| `testimonials_self_read` | `12_REVIEWS_CONSENT_RATINGS_MIGRATION.sql:229–231` | `SELECT` / `authenticated` | `USING (user_id = (select auth.uid()))` | Customer sees own rows |
| `testimonials_public_read` | `12` (all roles) → `96:211–214` (`anon` only) | `SELECT` / `anon` (post-96) | `USING (is_published = true AND moderation_status = 'approved' AND permission_granted = true)` | Public read |

- **Why the preflight mistakenly named `testimonials_admin_all` AND showed `ready=true`:**
  1. Step `96` line `209` contained a **stale comment** citing `testimonials_admin_all`. Both `00_PROD_REVIEW_PREFLIGHT.sql` (label text) and `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql:101–107` (hard `IF NOT EXISTS` abort check!) mistakenly copied that stale comment name.
  2. `00_PROD_REVIEW_PREFLIGHT.sql` check `14` hardcoded **`true` as `ready`** because it was written as an informational policy dump, so it showed `ready=true` even though `testimonials_admin_all` was missing.
- **Do admin moderation RPCs work safely without `testimonials_admin_all`?** **Yes — safer by design.** All admin updates/moderation/deletes execute via `SECURITY DEFINER` RPCs enforcing `has_admin_permission(...)`, `admin_mfa_satisfied()`, and `audit_log`. Admins read via `testimonials_admin_select` + `testimonials_perm_select`.
- **Unverified live detail:** Exact live `USING` / `WITH CHECK` expressions on `nyeuhreixmpajemmhhwb` require SQL Editor access — captured by `00B_PROD_DEEP_READONLY_AUDIT.sql` section `04_testimonials_rls_policies`.

---

### 7.3 Investigation 3 — Dual Body Constraints (`10–600` AND `2–1200`)

PostgreSQL enforces multiple `CHECK` constraints on the same column with logical **`AND`**:

- `testimonials_body_check` (`10–600`) **AND** `testimonials_body_len_chk` (`2–1200`) ⇒ **effective allowed range is strictly `10–600` characters**.
- **Root cause (confirmed bug in both Step `98:83` and `01_PROD:329`):**
  ```sql
  and pg_catalog.pg_get_constraintdef(oid) ~* '\bchar_length\(body\)\b|\blength\(body\)\b'
  ```
  If `testimonials_body_check` uses `char_length(btrim(body))`, `length(TRIM(BOTH FROM body))`, or another wrapped expression, PostgreSQL's `pg_get_constraintdef()` does **not** match that regex — so Step `98` failed to drop `testimonials_body_check` and added `testimonials_body_len_chk` (`2–1200`) alongside it. *(Note: `00B` section `05_testimonials_constraints` should also be checked on Staging `uygidabjpzbcmmgwnrku` to confirm whether Staging carries this exact same dual-constraint bug!)*
- **Validation comparison matrix:**

| Layer | Min Body | Max Body | Notes |
| --- | --- | --- | --- |
| `ReviewPage.jsx` (`overallBody`, line `1369`) | `0` (optional) | `1200` | Counter displays `{overallBody.length}/1200` |
| `src/lib/reviews.js` (`submitOpenTrekReview`, lines `25–26, 340–341`) | `0` | `1200` | `REVIEW_MIN_CHARS = 10` applies only to legacy `submitReview` / `updateMyReview` |
| `src/lib/reviewCompliance.js` (`validateOpenReviewPayload`) | `0` | `1200` | No min-length check for open review body |
| `submit_open_trek_review()` (Step `98:420–425`) | Substitutes `'Rating submitted'` (`16` chars) if `< 2` | Truncates to `1200` | Passes `2..1200`, **fails `10..600`!** |
| Effective DB constraint when both exist | **`10`** | **`600`** | **Incompatible with UI & RPC** |

- **Will legitimate submissions FAIL?** **YES.**
  - Any `2–9` character body (e.g., `"Great!"`, `"Loved it"`, `"Good"`) skips the `< 2` fallback and **fails with `23514` (`testimonials_body_check`)**.
  - Any `601–1200` character body (explicitly allowed by UI `/1200` and RPC `left(..., 1200)`) **fails with `23514`**.
  - Empty `overallBody` + a `2–9` character `enjoyed_most` copies `v_enjoyed` into `v_body` (`98:421`) and **fails with `23514`**.
  - *(Note: do NOT drop `testimonials_body_check` until `00B` confirms its exact definition and owner approves a targeted fix.)*

---

### 7.4 Investigation 4 — Statement-by-Statement Audit of `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql`

*(Kept unmodified for owner audit — **do not run as-is**.)*

| Location in `01_PROD` | Issue Type | Finding & Risk |
| --- | --- | --- |
| Lines `101–107` (`DO` preflight) | **Hard abort (bug)** | Requires `testimonials_admin_all`, which was intentionally dropped in Step `05`. Guaranteed to abort `01`. Must check `testimonials_admin_select` + `testimonials_perm_select` (+ `testimonials_self_read`) instead. |
| Lines `320–335` (body constraint loop) | **Silent bug (inherited from Step `98:83`)** | Regex `\bchar_length\(body\)\b\|\blength\(body\)\b` misses wrapped expressions like `btrim(body)` / `TRIM(BOTH FROM body)`, leaving `testimonials_body_check` (`10–600`) active alongside `2–1200`. |
| Lines `30–108` (`DO` preflight) | **Missing preflight guards** | Does not check: (a) duplicate `idempotency_key` values if column already exists; (b) any existing `CHECK` constraint rejecting `source = 'guest'`; (c) existence of `testimonials_self_read`. |
| Lines `111–240` (`create table`, `drop/create policy`, `insert trek_leaders`) | **Overwrite / roster check** | `on conflict (slug) do nothing` avoids duplicates, but `Manoj`/`Harsh`/`Hari Krishna`/`Sunil`/`Devaraju` must be confirmed for Production. `drop policy` + `create policy` overwrites existing policies if run on a DB that already has Step `96`/`98`. |
| Lines `306–317` (backfill `UPDATE`) | **Trigger / audit side effect** | Updates legacy `testimonials` rows inside migration transaction, firing `trg_testimonials_guard` and `trg_testimonials_audit` (bumps `updated_at`, writes `audit_log` rows with `actor = NULL`). Confirm `fn_testimonials_audit()` handles `auth.uid() IS NULL`. |
| Lines `370–384` (`revoke/grant select` on `testimonials`) | **Diff vs Step `96`** | Revokes `display_order` and `created_at` from direct `anon` `SELECT` (matches Step `98`; `get_public_trek_reviews()` is `SECURITY DEFINER`, safe unless client code queries those columns directly from `testimonials`). |
| Lines `387–398` (`storage.buckets` upsert) | **Config overwrite risk** | `on conflict (id) do update` resets `review-photos` to `public=false, 5MB, jpeg/png/webp`. Safe defaults, but would overwrite any deliberate Production custom limit/MIME config. Prefer `do nothing` if already private and inspect via `00B` first. |
| Lines `462–1343` (`create or replace function`, 13 functions) | **Overwrite risk if Step `96`/`98` already exist** | Replaces existing `fn_testimonials_guard`, `moderate_trek_review`, `get_public_trek_reviews`, and sets `schema_version = 'prod-review-103'` (would downgrade `'step-103'` label if ever mistakenly run on Staging!). |
| **Good safeguards already in `01_PROD`** | Verified clean | Zero changes to `bookings`, `booking_enquiries`, `coupons`, `trek_departures`, `states`, `campaigns`, `homestays`; scoped `idempotency_key` replay prevents guests from probing user keys; `coalesce(..., false)` on `submission_available`; `expires_at is null or expires_at > now()` in `submit_open_trek_review` QR lookup; MFA + permission + `audit_log` enforced on all admin RPCs. |

---

### 7.5 Corrected Readiness Matrix

| Item | Production (`nyeuhreixmpajemmhhwb`) | Owner Preflight Summary | Status |
| --- | --- | --- | --- |
| Step `96`/`98`/`103` review tables, 26 cols & RPCs | **ABSENT** (`404`/`42703` verified at `22:54 IST`) | **PRESENT** (conflicts with `nyeuhreixmpajemmhhwb`!) | **BLOCKED — wrong-tab discrepancy must be proved via `00B`** |
| `testimonials_admin_all` policy | Not expected (dropped in Step `05`) | Absent (has the 5 expected policies) | **RESOLVED (stale comment in Step `96` & bug in `00`/`01`)** |
| `testimonials_body_check` (`10–600`) | Unverified via anon HTTP | Present alongside `2–1200` | **BLOCKER if active (`2–9` & `601–1200` fail with `23514`)** |
| `extensions.digest(bytea,text)` | Unverified via anon HTTP | Not shown in summary | **UNVERIFIED — checked by `00B #10`** |
| `review-photos` bucket | Unverified via anon HTTP | Not shown in summary | **UNVERIFIED — checked by `00B #06`** |
| `public.testimonials` row count & body distribution | Unverified via anon HTTP | Not shown in summary | **UNVERIFIED — checked by `00B #08`** |
| Production frontend (`antharikshatrekkers.com/review`) | Pre-Step-103 bundle (`index-AzZP31Qb.js`) | — | **NOT DEPLOYED** |

---

### 7.6 Preserve vs. Recreate Recommendation & Revised Minimum-Change Proposal

1. **DO NOT recreate objects that already exist.** Run **[00B_PROD_DEEP_READONLY_AUDIT.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/00B_PROD_DEEP_READONLY_AUDIT.sql)** (PG 17 parser: `1` stmt, `0` errors) first in the **`nyeuhreixmpajemmhhwb`** SQL Editor tab (double-check URL bar!).
2. **If `00B` confirms `nyeuhreixmpajemmhhwb` truly lacks Steps `96`/`98`/`103` (Case A — expected):**
   - Prepare a **revised `01_PROD` v2** fixing ONLY the audit findings before owner approval:
     - Replace `testimonials_admin_all` check with `testimonials_admin_select` + `testimonials_perm_select` + `testimonials_self_read`.
     - Replace the flawed regex with an explicit `pg_constraint` match covering `body` / `btrim(body)` / `TRIM(...)` **after** inspecting `00B #05`.
     - Add preflight checks for `source = 'guest'` compatibility and `idempotency_key` duplicates.
     - Use `on conflict (id) do nothing` for `review-photos` if already present and private (never clobber custom bucket config).
     - Back up DB + save `pg_get_functiondef()` snapshot of the 3 existing functions before executing.
3. **If `00B` on `nyeuhreixmpajemmhhwb` unexpectedly shows Step `96`/`98` already exist (Case B):**
   - **Preserve ALL existing tables, policies, triggers, and functions!**
   - Prepare a tiny **delta-only** patch (no full rollout script!): add `testimonials_guest_idempotency_uidx` (if missing), drop only the conflicting `testimonials_body_check` (`10–600`) after backup & owner approval, add `submission_available` capability flag to `get_review_submission_policy()` (keeping existing logic), and run `notify pgrst, 'reload schema';`.
   - *(Note: Regardless of Case A or B, also inspect Staging `uygidabjpzbcmmgwnrku` with `00B` section `05` to verify whether `testimonials_body_check` `10–600` survived Step `98` on Staging too!)*

### 7.7 Explicit Recommendation

**NO-GO** for any Production SQL execution, rollout, or frontend deployment right now. **Next required action:** Run strictly read-only **[00B_PROD_DEEP_READONLY_AUDIT.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/00B_PROD_DEEP_READONLY_AUDIT.sql)** in the **`nyeuhreixmpajemmhhwb`** SQL Editor tab (confirm the project ref in the URL bar) and paste all returned rows back here.

---

## 8. Preflight Failure: Cause, Correction and Decision (2026-12-20, 23:20 IST)

This section replaces sections 1 and 5–7 where they differ.

### 8.1 Decision

**NO-GO for running the rollout on Production now.** The SQL files are corrected and tested locally. **GO only for the read-only preflight** (`00_PROD_REVIEW_PREFLIGHT.sql`) in the `nyeuhreixmpajemmhhwb` project.

The main reason: the policy list supplied with the failure does not match the real Production database. It matches Staging. The failed script was most likely run in the Staging project.

### 8.2 Evidence that the run was on Staging

| Observation | Meaning |
|---|---|
| The supplied list has `testimonials_editorial_insert` | Only Staging Step 47 creates it |
| Real Production has no `bookings.credit_due_paise` column (PostgreSQL error `42703`, read-only check) | Step 47 adds that column, so Step 47 has not run there |
| The supplied list limits `testimonials_public_read` to `anon` | Only Staging Step 96 and this rollout do that. Production's own script applies it to every role |
| Real Production has none of the Step 96 tables or columns checked | Step 96 has not run there |
| The supplied list has no `testimonials_admin_write` | Production's scripts create it and only Step 47 removes it |
| A local database built from the Staging scripts gives exactly the five supplied policies | It also gives the two conflicting body-length rules from the earlier preflight output |

A manual change in the Production dashboard could also explain the list. The corrected preflight settles it: its first row states which database it is running on.

### 8.3 Did the failed run change anything?

No change is visible, and none is expected:

- **Design:** the error is raised in the first block after `begin`, before any change, so PostgreSQL cancels the whole transaction. The local PostgreSQL 17 test gave the same error.
- **Production, read-only check at about 22:50 IST:** all 5 new tables, 7 of 7 new columns checked and 4 of 4 new functions checked are absent. Anonymous visitors still have the old column access.
- **Not checked directly:** policies, constraints and functions cannot be read with the public key. Staging was not queried for this check.

### 8.4 What the policies allow

Definitions come from the repository scripts and were confirmed on local databases. The exact live definitions will appear in preflight rows `14_policy_*`.

| Policy | Where | Allows |
|---|---|---|
| `testimonials_admin_select` | Both | Any active admin role except editor and viewer can read every review |
| `testimonials_perm_select` | Both | Admins with `reviews.view` can read every review |
| `testimonials_self_read` | Both | Customers can read their own reviews |
| `testimonials_public_read` | Both | Published, approved and permitted reviews only. Production: every role. Staging: `anon` |
| `testimonials_editorial_insert` | Staging | Moderators can add private, pending editorial entries |
| `testimonials_admin_write` | Production (expected) | Super and content admins can insert, change and delete reviews directly |

`testimonials_admin_all` was removed on purpose by the Stage 6 scripts in both environments. No application code uses it. The other references are in old setup scripts, the scripts that drop it, lists of replaced policies, and a wrong comment in Step 96 that was copied into this rollout.

Moderation does not need that policy. `moderate_trek_review` and `admin_delete_trek_review` are `SECURITY DEFINER`, use a fixed `search_path`, refuse anonymous visitors, and check both the admin permission and MFA.

### 8.5 Corrections

| File | Change |
|---|---|
| `00_PROD_REVIEW_PREFLIGHT.sql` | Database identity row. Full policy definitions, each classified by what it allows. Access and function checks. Fails if the new functions already exist |
| `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` | See below |
| `01V_PROD_REVIEW_READINESS_VERIFICATION.sql` | Real attempts as an anonymous visitor and as a customer, inside a read-only transaction |
| `ROLLBACKS/01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql` | Database identity check, so it cannot remove Staging's functions |

Changes in the rollout:

1. It refuses to run outside Production, using the same check as the earlier Production scripts. Without this, correcting only the policy name would have let it overwrite Staging's newer functions.
2. The policy name check is replaced by access checks. It stops if row security is off, if any policy is not clearly admin-only, own-rows-only or published-only, or if admin or own-review reading is missing.
3. Before committing, it acts as an anonymous visitor and as a customer, and cancels everything if either can reach private data.
4. The old 10–600 character rule is now removed. The old search pattern never matched, so short and long reviews were rejected.
5. Moderators can again revoke publication permission. The previous version refused it.
6. Moderating an older review no longer replaces its stored name with "Anonymous". The public list still hides the name.
7. Consent dates are recorded again, and reasons over 500 characters get a clear message.
8. The admin ID in `review_system_settings` is no longer readable by the public. An existing photo bucket is not modified.

No broad admin policy was added. The only existing policy changed is `testimonials_public_read`, which is narrowed to `anon`. The rollout does replace three existing functions, so save their definitions first (section 6, Step A).

### 8.6 Tests

PostgreSQL 17.5 (PGlite) with Supabase stand-ins, using databases built from the repository's real scripts. This is not a real Supabase project.

| Database | Result |
|---|---|
| Staging copy: rollout and rollback refused, nothing changed | 6 of 6 |
| Production copy, repository policies | 53 of 53 |
| Production copy with the five supplied policies | 53 of 53 |

Covered: failure at the last statement restores everything; eight unsafe setups are refused; submission, moderation, consent and rate limits work; rollback loses no review; the rollout can run again after a rollback; the verification detects a deliberately added leak.

### 8.7 Remaining blockers and decisions

| # | Item | Needed |
|---|---|---|
| 1 | Which database produced the failure | Run the corrected preflight in `nyeuhreixmpajemmhhwb` and share every row |
| 2 | Backup and copies of the three replaced functions | Owner, before any rollout |
| 3 | Admins can read reviewer e-mail addresses without MFA, including booking and content admins | Decide whether this is acceptable. Staging's scripts allow the same |
| 4 | A signed-in customer can read the staff's internal notes on their own review through the API | Do not write sensitive notes there until it is fixed. A fix needs a change to the admin screen |
| 5 | If Production has `testimonials_admin_write`, super and content admins can change or delete reviews without MFA or a reason | Approve a separate change that copies the Staging rule |
| 6 | The guest limit is three reviews per hour per e-mail address, so changing the address avoids it | Accept, or add a CAPTCHA |
| 7 | The five trek leader names added by the rollout | Confirm they are correct |
| 8 | Staging probably still has both body-length rules | Check with `00B` section 05, then prepare a small Staging fix |

### 8.8 Next steps

1. Open the Production project and confirm the URL contains `nyeuhreixmpajemmhhwb`.
2. Run `00_PROD_REVIEW_PREFLIGHT.sql`. Stop if `00_database_identity` is not `PRODUCTION` or any `ready` value is false.
3. Share the output and decide items 3–7.
4. Only then consider approving the backup, the rollout and the verification.
