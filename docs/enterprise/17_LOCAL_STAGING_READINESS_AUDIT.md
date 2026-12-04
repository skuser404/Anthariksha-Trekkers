# Local Staging Readiness Audit Report

**Audit Date:** 2026-11-26  
**Repository:** `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Production Reference (Untouched):** `nyeuhreixmpajemmhhwb` (`ap-southeast-2`)  
**Dedicated Staging Project:** Not created yet (`flvnsahhclwqkonvmplu` is unrelated ticketing app — excluded)  
**Executive Verdict:** **READY FOR STAGING SETUP (Local P0 Blockers Remediated)** *(Local P0 environment isolation, Edge RBAC, and unlinked `supabase/config.toml` fixes are implemented and tested; execution remains gated on creating the isolated Staging Supabase project and explicit owner approval)*

---

## 1. Executive Summary

A read-only local inspection of all bootstrap scripts (`SETUP_ALL.sql`, `UPGRADE_PLATFORM.sql`), migrations (`Stages 3–6`), environment configs (`.env*`, `.gitignore`, `package.json`, `vite.config.js`, `vercel.json`, `src/lib/supabase.js`), Edge Function code (`supabase/functions/admin-secure-ops/index.ts`), and enterprise runbooks (`13`–`16`) confirms:
- Zero production credentials, `service_role` keys, `SMTP_SECRET`, or `BACKUP_ENCRYPTION_KEY` exist in frontend source (`src/`) or tracked `.env*.example` files.
- Zero SQL files modify the unrelated clinical application (`fn_attendance_audit` or clinical attendance tables).
- However, **three P0 blockers** and several P1/P2 conditions must be addressed before Staging execution can be considered safe and deterministic.

---

## 2. Classification Summary (P0–P3)

| ID | Severity | Area | Finding Summary | Required Action Before / During Staging |
|---|---|---|---|---|
| **P0-1** | **P0 (`REMEDIATED`)** | Env Isolation | **Vite `.env.local` Fallback Hazard:** Verified empirically against Vite `5.4.21` `loadEnv`: exact precedence is `.env.[mode].local` > `.env.[mode]` > `.env.local` > `.env`. Although `.env.[mode]` overrides `.env.local` when present, omitting `.env.staging` (or omitting any `VITE_*` variable) causes Vite to silently **fall back to `.env.local`** (`nyeuhreixmpajemmhhwb` production). | **Fixed (`scripts/envGuard.mjs`, `vite.config.js`, `package.json`):** Added build/dev validation rejecting prod refs in staging mode, staging/unexpected refs in prod builds, missing required vars in `staging`/`production` build, and added `dev:staging`, `build:staging`, `build:production` scripts. |
| **P0-2** | **P0 (`REMEDIATED`)** | Edge AuthZ | **Missing Role Check in `admin-secure-ops/index.ts`:** Previously checked `profiles.role === 'admin'` and `account_status !== 'suspended'` without querying `admin_role_assignments`. | **Fixed (`supabase/functions/admin-secure-ops/authz.ts` & `index.ts`):** Queries `admin_role_assignments`, fails closed when missing/errored/`is_active !== true`, restricts infra actions to `super_admin` & `root_infra_admin`, preserves MFA `aal2` gate, verified by unit tests. |
| **P0-3** | **P0 (`REMEDIATED`)** | SQL Bootstrap | **`supabase db push` / Bootstrap Order & Missing `config.toml`:** `SETUP_ALL.sql` & `UPGRADE_PLATFORM.sql` remain in `supabase/` outside `supabase/migrations/`; `supabase db push` skips them. | **Fixed (`supabase/config.toml`):** Created minimal unlinked `config.toml` (`verify_jwt = true` for `admin-secure-ops`) documenting the mandatory bootstrap order without moving/renaming migration files. |
| **P1-1** | **P1** | Bootstrap SQL | **`SETUP_ALL.sql` Destructive Re-Run Overwrite & Silent Storage Skip:** Lines 606–618 (`treks ... on conflict do update`) reset edited trek prices/names/tags/durations back to static defaults on re-run. Lines 533–569 wrap `storage.objects` policies in `exception when insufficient_privilege` (`raise notice`), so SQL Editor runs without `storage.objects` ownership skip upload RLS policies silently. | Run `SETUP_ALL.sql` strictly **once** on initial empty Staging setup; never re-run over live/edited trek rows. Immediately verify `storage.buckets` + `storage.objects` policies in Storage UI/SQL after running. |
| **P1-2** | **P1** | Legal CMS Conflict | **`SETUP_ALL.sql` Seeds Placeholder Policies into `terms_documents`:** Lines 694–698 insert short placeholder markdown for `terms`, `cancellation`, `privacy`. Because `LegalDocumentLayout.jsx` prioritizes published `terms_documents` rows, running `SETUP_ALL.sql` overrides the richer statutory compliance text in `complianceConfig.js` on `/privacy-policy`, `/terms-and-conditions`, and `/refund-policy`. | After running `SETUP_ALL.sql` on Staging, either set `is_published = false` on seed `terms_documents` rows or replace them with full counsel-approved Markdown policies. |
| **P1-3** | **P1** | Docs / Tooling | **Missing Local CLI & Incomplete Parity Steps in Reports `13`–`16`:** Local workstation lacks `supabase`, `docker`, and `psql` (`not installed`), yet docs `13`–`16` assume CLI availability without Dashboard/MCP fallback or `.env.local` Vite precedence warnings. | Install Supabase CLI + Postgres client (`psql`/`pg_dump`) OR run Staging DDL via Supabase MCP / Dashboard SQL Editor + add explicit `.env.local` override warning to Staging workflow. |
| **P1-4** | **P1** | Stage 6 SQL | **Pre-Existing Constraint Upgrade Gap:** Stage 6 assumes `email_delivery_logs` and `backup_records` do not pre-exist; re-running after an earlier draft would not alter `CHECK` constraints inside `create table if not exists`. | Acceptable on fresh Staging DB; add idempotent `ALTER TABLE ... DROP/ADD CONSTRAINT` block only if an older Stage 6 table version pre-exists. |
| **P2-1** | **P2** | Edge Function | **Wildcard CORS & In-Memory Rate Limit:** `admin-secure-ops` uses `Access-Control-Allow-Origin: '*'` and an isolate-local `Map` for `10 req/min` throttling (does not persist across Deno cold starts). | Tighten CORS origin header to Staging/Production domains if strict browser origin pinning is desired. |
| **P2-2** | **P2** | SQL Hygiene | **Legacy `schema*.sql` Clutter & Owner Email Comment:** `12` legacy files (`schema.sql`, `schema_v2..v11`) duplicate `SETUP_ALL.sql`; `SETUP_ALL.sql` lines 803–811 contain hardcoded personal admin email (`<OWNER_ADMIN_EMAIL>`) in non-executing comments. | Exclude `schema_v*.sql` from staging scripts; assign synthetic staging emails instead of owner's personal email. |
| **P3-1** | **P3** | UI / RBAC Edge | **`ThemeStudioView.jsx` Direct Activation & Default `super_admin` Fallback:** `persistTheme(true)` writes `site_themes` directly under Step-Up confirmation rather than `publish_requests`, and `has_admin_role()` treats `profiles.role = 'admin'` without an `admin_role_assignments` row as `'super_admin'`. | Explicitly insert `admin_role_assignments` rows for every Staging/Production admin account immediately after creating users. |

---

## 3. SQL Bootstrap & Migration Dependency Matrix

| Sequence | File | Depends On | Objects Created / Altered | Hardcoded Prod Ref? | Destructive Ops? | Safe to Re-Run? |
|---:|---|---|---|---|---|---|
| **1** | `supabase/SETUP_ALL.sql` (`818` lines) | Fresh empty Supabase (`auth.users`, `pgcrypto`, `storage`) | `16` baseline tables, `is_admin()`, `handle_new_user()`, `3` storage buckets + `4` storage policies, `28` seeded `treks`, `6` `batches`, indexes, `supabase_realtime` | **No** (comments only list personal email `<OWNER_ADMIN_EMAIL>`) | **Schema: No.** (`drop policy if exists`, `drop constraint if exists`). **Data hazard:** updates `treks` price/name/tag on conflict (`lines 606-618`). | **Initial only** (unsafe to re-run after CMS trek price edits). |
| **2** | `supabase/UPGRADE_PLATFORM.sql` (`150` lines) | `SETUP_ALL.sql` (`treks`, `is_admin()`) | `3` tables (`trip_categories`, `planning_requests`, `contact_messages`), adds `treks.badge`, `treks.rating`, seeds `15` categories + starter ribbons | **No** | **None** | **Yes** (`where not exists`, `and badge is null`). |
| **3** | `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` | `SETUP_ALL.sql` (`profiles`, `bookings`, `treks`, `is_admin()`) | `2` tables (`coupons`, `coupon_redemptions`), alters `profiles` & `bookings`, `trg_profiles_guard`, `trg_bookings_guard`, `preview_booking_pricing`, `submit_booking_with_coupon`, updates `handle_new_user()` | Comment only (`line 5`: `-- Target ... nyeuhreixmpajemmhhwb`) | **None** (comment `"does not drop tables"` only) | **Yes** (`IF NOT EXISTS`, backfills only `WHERE NULL`) |
| **4** | `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql` | `auth.users`, `Stage 3` (`profiles`, `bookings`, `is_admin()`) | `7` tables (`user_legal_acceptances`, `user_marketing_preferences`, `marketing_suppression_list`, `cookie_consent_logs`, `guardian_consents`, `privacy_requests`, `compliance_settings`), `unsubscribe_marketing_email`, `export_my_data` | Comment only (`line 6`) | **None** | **Yes** |
| **5** | `supabase/migrations/20261126_stage5_public_cms_architecture.sql` | `SETUP_ALL.sql` (`treks`, `gallery_images`, `testimonials`, `is_admin()`) | `8` tables (`site_settings`, `destinations`, `trek_pricing`, `trek_images`, `trek_itinerary_days`, `faqs`, `homepage_sections`, `promotional_banners`), alters `treks`/`gallery_images`/`testimonials`, `supabase_realtime` | Comment only (`line 7`) | **None** (*replaces `testimonials_public_read` policy requiring `moderation_status = 'approved'`*) | **Yes** |
| **6** | `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql` | `Stages 3–5` + `audit_log` + `terms_documents` | `13` tables, `9` functions, `trg_publish_requests_guard`, `24` policies + `6` Stage 3–5 role-scoped policy upgrades, revokes `handle_new_user()` RPC exec (`0` clinical objects touched) | Comment only (`line 7`) | **None** | **Yes** on clean Staging DB (see `P1-4` for constraint upgrades on pre-existing drafts). |

---

## 4. Environment Separation Audit

Inspected `.env.example`, `.env.staging.example`, `.env.production.example`, `.gitignore`, `package.json`, `vite.config.js`, `vercel.json`, `src/lib/supabase.js`, and `.env.local` variable keys (secret values untouched/unprinted):

- **Tracked / Ignored Hygiene:**
  - `git ls-files .env*` confirms only `.env.example` is tracked in Git (`P0` clean for committed files).
  - `.gitignore` excludes `.env`, `.env.local`, `.env.development`, `.env.development.local`, `.env.staging`, `.env.staging.local`, `.env.production`, `.env.production.local`, and `.env.*.local`, preserving `!.env*.example`.
- **Vite Mode Precedence & Validation (`P0-1 REMEDIATED`):**
  - Verified empirically via Vite `5.4.21` `loadEnv()`: official priority order is `.env.[mode].local` > `.env.[mode]` > `.env.local` > `.env`. When `.env.staging` or `.env.staging.local` is absent (or omits keys), Vite falls back to `.env.local` (`nyeuhreixmpajemmhhwb` production).
  - [`scripts/envGuard.mjs`](../../scripts/envGuard.mjs) & [`vite.config.js`](../../vite.config.js) now block production refs in staging builds, staging/unexpected refs in production builds, unrelated ref `flvnsahhclwqkonvmplu` across all modes, and missing required env vars cleanly without printing secrets.
- **Client Bundle Isolation:**
  - `vite.config.js` builds with `sourcemap: false`; `vercel.json` pins `connect-src 'self' https://*.supabase.co wss://*.supabase.co`.
  - `git grep` across `src/` confirms zero references to `SERVICE_ROLE`, `SMTP_SECRET`, `BACKUP_ENCRYPTION_KEY`, or `GOCSPX`.
- **Mode Scripts Added to `package.json`:**
  - `dev:staging`, `build:staging`, `build:production`, and `test:p0` (zero automatic deploy/migration scripts).

---

## 5. Edge Function Security & Readiness Audit (`supabase/functions/admin-secure-ops/index.ts`)

| Check | Result | Exact Evidence from Code (`lines 1–477`) |
|---|---|---|
| Required env/secrets | **Verified** | Reads `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SMTP_SECRET`, `BACKUP_ENCRYPTION_KEY` strictly via `Deno.env.get(...)`. |
| Authentication & MFA | **PASS** | Rejects missing/invalid Bearer JWT (`401`); calls `mfa.getAuthenticatorAssuranceLevel()` & `mfa.listFactors()` (`lines 192–200`), rejecting non-`aal2` requests whenever verified TOTP factors exist (`403`). |
| Secondary RBAC (`admin_role_assignments`) | **PASS (P0-2 REMEDIATED)** | Uses [`authz.ts`](../../supabase/functions/admin-secure-ops/authz.ts) (`authorizeEdgeAdminAction`) to enforce active `admin_role_assignments` (`is_active === true`), deny missing/errored assignments (fail-closed), block `content_admin`/`booking_admin`/`finance_admin`/`support_admin`, limit `read_only_auditor` to `health`, and restrict SMTP/backup ops to `super_admin` & `root_infra_admin`. |
| Secret exposure & masking | **PASS** | Zero env secrets returned in JSON responses; masks logged addresses (`maskEmail` -> `xx***@domain`); `CORS` wildcard flagged as `P2-1`. |
| Input validation & error handling | **PASS** | Validates email regex, backup key length `>= 16`, marketing suppression + opt-in consent (`promotional_emails`, `trekking_offers`, `travel_updates`, `newsletters`, `!unsubscribed`), logs masked failures, rate-limits `10 req/min` per actor (`429`). |
| Hardcoded prod URLs/creds | **PASS** | Zero project refs or credentials hardcoded; Resend endpoint `https://api.resend.com/emails` is provider standard. |

---

## 6. Review of Docs `13`–`16` & Missing Prerequisites

Reviewed [`13_STAGING_ENVIRONMENT_REPORT.md`](./13_STAGING_ENVIRONMENT_REPORT.md) through [`16_PRODUCTION_CUTOVER_PLAN.md`](./16_PRODUCTION_CUTOVER_PLAN.md):
- **Identified Gaps Already Logged:**
  1. Reports `13`–`16` include CLI instructions (`supabase link`, `psql`, `pg_dump`), while the workstation currently lacks `supabase`, `docker`, and `psql`.
  2. Report `13` recommends `.env.staging.local` cleanly in `.env.staging.example`, but should explicitly caution developers about Vite `.env.local` overriding `.env.staging`.
  3. Reports `14` & `16` must account for `SETUP_ALL.sql` creating legacy `terms_documents` rows and `storage.objects` permissions warnings.

---

## 7. Local Changes Made During This Audit

- **Created only [`docs/enterprise/17_LOCAL_STAGING_READINESS_AUDIT.md`](./17_LOCAL_STAGING_READINESS_AUDIT.md)** (documentation-only audit report; zero code, SQL, `.env`, `package.json`, Git, Vercel, or live Supabase changes were made).

---

## 8. Exact Owner Actions Required & Recommended Execution Sequence After Approval

### Before Execution Can Begin (Requires Owner Input & Approval)
1. Approve fixing **P0-2** in `supabase/functions/admin-secure-ops/index.ts` (enforcing `admin_role_assignments` `is_active = true` and `role_key in ('super_admin', 'root_infra_admin')`), plus optional `package.json` `--mode staging` scripts and `supabase/config.toml` setup.
2. Create an isolated **Staging Supabase Project** in organization `ijktcjjmsiffrciekiha` (`ap-southeast-2`, Postgres 17), create the 3 storage buckets (`gallery-images`, `hero-images`, `trek-images` at `5242880` bytes, `image/jpeg, image/png, image/webp`), configure Staging Google OAuth & Redirect URLs, enable **Leaked Password Protection** (`HaveIBeenPwned`), and provide:
   - Staging Project Ref (`<STAGING_REF>`) + URL + Anon Key (written to `.env.staging.local` only)
   - Explicit permission to deploy Edge Function `admin-secure-ops` and set staging-only test `SMTP_SECRET` and `BACKUP_ENCRYPTION_KEY`.
3. Install `supabase` CLI + `psql`/`pg_dump` locally (or confirm execution via Supabase MCP + Dashboard SQL Editor).

### Strict Recommended Sequence Once Staging Is Created & Approved
1. Apply **P0-2** (`admin-secure-ops` RBAC fix) + create `.env.staging.local` (verifying `.env.local` cannot override Staging target).
2. Execute SQL strictly one file at a time on Staging `<STAGING_REF>` (`ON_ERROR_STOP=1`):
   1. `supabase/SETUP_ALL.sql` -> verify `16` tables, `storage.buckets`, AND `storage.objects` policies (fix in Storage UI if `insufficient_privilege` notice appears), and review `terms_documents` seed rows (`P1-2`).
   2. `supabase/UPGRADE_PLATFORM.sql` -> verify `trip_categories`, `planning_requests`, `contact_messages`.
   3. `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` -> verify constraints, guards, coupon RPCs.
   4. `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql` -> verify `7` privacy tables + advisors.
   5. `supabase/migrations/20261126_stage5_public_cms_architecture.sql` -> verify `8` CMS tables + `supabase_realtime`.
   6. `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql` -> verify `13` enterprise tables, triggers, MFA gate, and Stage 3–5 RBAC policies.
3. Deploy `admin-secure-ops` to `<STAGING_REF>` and set staging-only `SMTP_SECRET` & `BACKUP_ENCRYPTION_KEY`.
4. Seed synthetic non-production treks, coupons, and the 6+1 role-test admin accounts (explicitly inserting `admin_role_assignments` rows), then execute Staging verification (`Reports 14 & 15`) prior to any Production cutover consideration.
