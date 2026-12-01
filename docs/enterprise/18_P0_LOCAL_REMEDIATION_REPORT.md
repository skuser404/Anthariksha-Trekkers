# P0 Local Remediation Report

**Report Date:** 2026-11-26  
**Repository:** `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Scope:** Local-only P0 remediations (`P0-1`, `P0-2`, `P0-3`) and documentation updates prior to Staging provisioning. Zero database migrations, Edge deployments, Supabase linking, Vercel deploys, or Git commits were executed.

---

## 1. Issue-by-Issue Remediation Breakdown

### P0-1 — Vite Environment Precedence Correction & Cross-Environment Guard
- **Before Remediation:**
  - `docs/enterprise/17_LOCAL_STAGING_READINESS_AUDIT.md` inaccurately claimed `.env.local` overrides `.env.staging` and `.env.production`. Empirical inspection of Vite `5.4.21` (`loadEnv`) proved official priority is **`.env.[mode].local` > `.env.[mode]` > `.env.local` > `.env`**.
  - However, when `.env.staging` / `.env.staging.local` is missing (or omits `VITE_SUPABASE_URL`), Vite **falls back to `.env.local`**, which locally contains production `nyeuhreixmpajemmhhwb`.
  - `package.json` had no explicit `--mode staging` or `--mode production` scripts and `vite.config.js` performed no cross-environment validation.
- **After Remediation:**
  - Created [`scripts/envGuard.mjs`](../../scripts/envGuard.mjs) exporting `validateViteEnvironment({ mode, command, env })`.
  - Wired [`vite.config.js`](../../vite.config.js) to run `loadEnv(mode, process.cwd(), 'VITE_')` through `validateViteEnvironment()`:
    - **Staging (`--mode staging`):** Requires `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`, rejects `VITE_APP_ENV=production`, rejects production ref `nyeuhreixmpajemmhhwb`, and rejects unrelated ref `flvnsahhclwqkonvmplu`.
    - **Production (`build` / `--mode production`):** Requires `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`, rejects `VITE_APP_ENV=staging` or matching staging ref, and rejects non-production project refs unless explicitly overridden via `VITE_EXPECTED_SUPABASE_REF`.
    - **Development (`npm run dev`):** Preserved local static/offline fallback cleanly while blocking `flvnsahhclwqkonvmplu`.
    - Never logs secret/key values.
  - Added non-deploying scripts to [`package.json`](../../package.json): `dev:staging`, `build:staging`, `build:production`, and `test:p0`, and set `VITE_APP_ENV=staging|production` markers in `.env.staging.example` / `.env.production.example`.

---

### P0-2 — Fail-Closed Edge Function Authorization (`admin-secure-ops`)
- **Before Remediation:**
  - `supabase/functions/admin-secure-ops/index.ts` checked only `profiles.role === 'admin'` and `account_status !== 'suspended'`.
  - `admin_role_assignments` (`role_key`, `is_active`, `require_mfa`) was ignored, allowing `content_admin`, `booking_admin`, `read_only_auditor`, or `is_active = false` admins to invoke SMTP & AES-256-GCM backup operations.
- **After Remediation:**
  - Created [`supabase/functions/admin-secure-ops/authz.ts`](../../supabase/functions/admin-secure-ops/authz.ts) deriving exact roles & columns from Stage 6 (`profiles.role`, `profiles.account_status`, `admin_role_assignments.role_key`, `admin_role_assignments.is_active`):
    - **`health`:** `['super_admin', 'root_infra_admin', 'security_admin', 'read_only_auditor']`
    - **`test_smtp`, `send_test_email`, `generate_encrypted_backup_manifest`:** `['super_admin', 'root_infra_admin']` ONLY
  - Enforces strict fail-closed checks: valid user (`401`), valid active `'admin'` profile (`403`), non-errored explicit `admin_role_assignments` row with `is_active === true` (`403` when missing/deactivated/errored — zero fallback to `'super_admin'`), per-action role authorization (`403`), and `aal2` when verified MFA factors exist (`403`).
  - Ignores any client-supplied role/permission fields cleanly and wires `authorizeEdgeAdminAction()` into [`supabase/functions/admin-secure-ops/index.ts`](../../supabase/functions/admin-secure-ops/index.ts).

---

### P0-3 — Minimal Unlinked `supabase/config.toml` & Bootstrap Ordering
- **Before Remediation:**
  - Missing `supabase/config.toml` left Edge JWT settings implicit and lacked documentation alongside `supabase/migrations/` vs `SETUP_ALL.sql` / `UPGRADE_PLATFORM.sql`.
- **After Remediation:**
  - Created minimal unlinked [`supabase/config.toml`](../../supabase/config.toml) (`project_id = "anthariksha-trekkers"`, `[functions.admin-secure-ops] verify_jwt = true`), intentionally **not** linked to any Supabase project.
  - Preserved all existing filenames in `supabase/migrations/` untouched (`20261126_stage3..6.sql`) so existing ordering assumptions and documentation stay valid, while explicitly warning in `config.toml` and docs `17`/`18` that `supabase db push` does **not** run `SETUP_ALL.sql` or `UPGRADE_PLATFORM.sql` automatically.
  - Canonical execution sequence for a clean Staging project:
    1. `supabase/SETUP_ALL.sql`
    2. `supabase/UPGRADE_PLATFORM.sql`
    3. `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql`
    4. `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql`
    5. `supabase/migrations/20261126_stage5_public_cms_architecture.sql`
    6. `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql`

---

## 2. Files Modified & Created

| Action | File Path | Purpose |
|---|---|---|
| Created | `scripts/envGuard.mjs` | Cross-environment & missing-env validator for Vite |
| Modified | `vite.config.js` | Integrates `validateViteEnvironment()` at Vite config load |
| Modified | `package.json` | Adds `dev:staging`, `build:staging`, `build:production`, `test:p0` |
| Modified | `.env.staging.example`, `.env.production.example` | Adds explicit `VITE_APP_ENV` markers |
| Created | `supabase/functions/admin-secure-ops/authz.ts` | Fail-closed Edge RBAC & MFA policy engine |
| Modified | `supabase/functions/admin-secure-ops/index.ts` | Queries `admin_role_assignments` and calls `authorizeEdgeAdminAction()` |
| Created | `supabase/config.toml` | Unlinked minimal CLI & Edge JWT config (`verify_jwt = true`) |
| Created | `scripts/test_p0_remediation.mjs` | Automated 17-test verification suite (`npm run test:p0`) |
| Updated | `docs/enterprise/17_LOCAL_STAGING_READINESS_AUDIT.md` | Corrected Vite precedence & updated P0 statuses |
| Created | `docs/enterprise/18_P0_LOCAL_REMEDIATION_REPORT.md` | This P0 local remediation report |

---

## 3. Automated Tests & Build Results Executed After Final Edits

| Check / Command | Observed Result | Verified Details |
|---|---|---|
| `npm run test:p0` (`node scripts/test_p0_remediation.mjs`) | **PASS (`17 / 17` tests)** | Verified Vite `loadEnv()` precedence, missing env errors, blocking prod/unrelated refs in staging, blocking staging/mismatched refs in prod build, dev static fallback, and Edge RBAC decisions across `super_admin`, `root_infra_admin`, `content_admin`, `booking_admin`, `finance_admin`, `support_admin`, `read_only_auditor`, `is_active=false`, `suspended`, missing assignment (fail-closed), DB error (fail-closed), unauthenticated (`401`), and MFA `aal1` vs `aal2`. |
| `npm run build:staging` (`vite build --mode staging`) | **PASS (Expected Safety Block, exit code `1`)** | No `.env.staging.local` exists yet, so Vite fell back to `.env.local`; `envGuard` aborted cleanly with `Staging isolation error: staging mode cannot target production Supabase project (nyeuhreixmpajemmhhwb)` without exposing keys/secrets. |
| `npm run build:production` (`vite build --mode production`) | **PASS (exit code `0`, `24.02s`)** | Transformed `1993` modules cleanly using `.env.local` production ref (`0` errors, `0` source maps). |

---

## 4. Remaining Risks & Items Requiring Live Staging Verification

1. **Staging Infrastructure Still Required:** No dedicated Staging Supabase project exists yet; `supabase`, `docker`, and `psql` are not installed locally.
2. **Untested Live DB & Edge Runtime Behavior (Requires Staging Project):**
   - Sequential execution of `SETUP_ALL.sql` -> `UPGRADE_PLATFORM.sql` -> `Stages 3–6` against Postgres 17.
   - Verification of `SETUP_ALL.sql` `storage.objects` upload policies & `terms_documents` placeholder conflict review (`P1-1`, `P1-2`).
   - Live Deno runtime execution of deployed `admin-secure-ops` with real JWTs, Staging `SMTP_SECRET`, and Staging `BACKUP_ENCRYPTION_KEY`.
   - Live authenticated multi-role REST/RPC checks, dual-approval enforcement, revision rollback across logout/login, live SMTP delivery, and AES-256-GCM backup decryption & restore drill.
3. **Remaining Lower-Severity Items (`P2`–`P3`):** Wildcard CORS (`*`) and isolate-local rate buckets in `admin-secure-ops`, and direct `ThemeStudioView` activation bypassing `publish_requests` (still flagged honestly in [`17_LOCAL_STAGING_READINESS_AUDIT.md`](./17_LOCAL_STAGING_READINESS_AUDIT.md)).
