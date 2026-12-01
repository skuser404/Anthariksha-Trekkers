# P1 / P2 Security Remediation Report

**Remediation Date:** 2026-11-26  
**Repository:** `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Reference Review:** [`19_INDEPENDENT_SECURITY_CODE_REVIEW.md`](./19_INDEPENDENT_SECURITY_CODE_REVIEW.md)  
**Scope:** Strictly local code, SQL migration files, tests, and documentation (zero SQL execution, Edge deploys, DB linking, Git commits, or Vercel pushes performed).

---

## 1. Detailed Remediation Summary (`P1-1` through `P2-2`)

### P1-1 — SMTP SSRF, Arbitrary Host Exfiltration & Header Injection Prevention
- **Original finding:** `admin-secure-ops` (`index.ts:244-251, 368-381`) accepted `body.smtp_host`, `body.smtp_port`, `body.encryption`, `body.provider_type`, and `body.smtp_username` from caller JSON requests and passed server `SMTP_SECRET` to attacker-controllable relays, with unvalidated CR/LF headers.
- **Exact remediation:**
  - Extracted core handler into [`supabase/functions/admin-secure-ops/handler.ts`](../../supabase/functions/admin-secure-ops/handler.ts) (`lines 212–233`) and explicitly rejected any request containing client-supplied SMTP routing fields (`smtp_host`, `smtp_port`, `provider_type`, `encryption`, `smtp_username`, `sender_email`, `sender_name`) with `400 Bad Request`.
  - Implemented `validateTrustedSmtpConfig()` (`handler.ts:57-112`) loading config strictly from DB `email_settings` (`id = 1`), blocking `localhost`, `.local`, `.internal`, `.localhost`, `metadata.google.internal`, IPv4/IPv6 literals, non-allowed ports (`only 25, 465, 587, 2525`), `encryption === 'none'`, and unknown hosts outside optional server allowlist `APPROVED_SMTP_HOSTS`.
  - Added `hasCrLfOrNull()` checks (`handler.ts:53-55, 258-267`) rejecting `\r`/`\n`/`\0` in `recipient_email`, `subject`, `template_key`, and DB sender fields (`400`), and redacted raw SMTP error details from `502` responses (`line 367`).
  - Updated [`EmailSmtpView.jsx`](../../src/admin/modules/EmailSmtpView.jsx#L68-L110) so `testConnection` and `sendLiveTestEmail` send only `{ action, privileged_session_id, recipient_email, category }`.
- **Files changed:**
  - `supabase/functions/admin-secure-ops/handler.ts` (`lines 1–426`)
  - `supabase/functions/admin-secure-ops/index.ts` (`lines 1–78`)
  - `src/admin/modules/EmailSmtpView.jsx` (`lines 68–110`)

---

### P1-2 — Enforcement of `require_mfa`, Actual `aal` Claim & Bound `privileged_sessions`
- **Original finding:** `index.ts` fetched `assignment.require_mfa` without enforcing it and never queried `public.privileged_sessions` to enforce valid, non-revoked, non-expired, user-bound step-up sessions.
- **Exact remediation:**
  - Updated [`supabase/functions/admin-secure-ops/authz.ts`](../../supabase/functions/admin-secure-ops/authz.ts#L25-L120):
    - Enforces `(assignment.require_mfa !== false || hasVerifiedMfa) && currentAal !== 'aal2'` -> `403`.
    - For `STEP_UP_REQUIRED_ACTIONS` (`test_smtp`, `send_test_email`, `generate_encrypted_backup_manifest`), validates `privilegedSessionId` via strict UUID regex, checks DB query result fail-closed, confirms `privileged_sessions.user_id === actorId`, confirms `revoked_at === null`, and confirms `expires_at > now` (`403` on missing, malformed, mismatched, revoked, expired, or DB-errored sessions).
  - Updated `handler.ts` (`lines 146–198`) to query `privileged_sessions` cleanly alongside `profiles` and `admin_role_assignments`.
  - Updated [`EmailSmtpView.jsx`](../../src/admin/modules/EmailSmtpView.jsx#L70-L95) & [`CloudAndBackupView.jsx`](../../src/admin/modules/CloudAndBackupView.jsx#L170-L178) to pass `privileged_session_id: priv?.sessionId` from `requestStepUp()`.
- **Files changed:**
  - `supabase/functions/admin-secure-ops/authz.ts` (`lines 25–120`)
  - `supabase/functions/admin-secure-ops/handler.ts` (`lines 146–198`)
  - `src/admin/modules/EmailSmtpView.jsx` (`lines 70–95`)
  - `src/admin/modules/CloudAndBackupView.jsx` (`lines 169–178`)

---

### P1-3 — Environment Guard Hostname Bypass & Unintended Inheritance Fix
- **Original finding:** `extractSupabaseRef()` returned `null` for custom/non-`*.supabase.co` URLs, letting `validateViteEnvironment()` skip host checks whenever `parsedRef === null`.
- **Exact remediation:** Updated [`scripts/envGuard.mjs`](../../scripts/envGuard.mjs#L10-L129) (`parseSupabaseUrl`, `validateViteEnvironment`) to:
  - Reject arbitrary HTTPS endpoints, HTTP non-localhost URLs, malformed URLs, and unknown non-`*.supabase.co` hosts unless explicitly allowlisted in `VITE_APPROVED_CUSTOM_HOSTS`.
  - Enforce `staging` != production ref (`nyeuhreixmpajemmhhwb`) & `production` == expected/prod ref != `staging` ref, while blocking unrelated `flvnsahhclwqkonvmplu`.
  - Prevent `development` mode from inheriting `VITE_APP_ENV=production`, mismatched `VITE_EXPECTED_SUPABASE_REF`, or `VITE_STAGING_SUPABASE_REF` silently.
- **Files changed:** `scripts/envGuard.mjs` (`lines 1–129`)

---

### P1-4 — Backup Integrity, Pagination Truncation Guard & HTTP Method Hardening
- **Original finding:** `index.ts` permitted non-`POST` methods, discarded Supabase query errors on backup export & audit/log inserts, and capped queries silently at `5,000` rows.
- **Exact remediation (`handler.ts:119-145, 344-420`):**
  - Added strict `POST`-only guard returning `405 Method Not Allowed` (`OPTIONS` preflight preserved).
  - Replaced `limit(5000)` with paginated `.range(offset, offset + 999)` per table, aborting (`502` `{ ok: false, incomplete: true }`) immediately on any query `.error` and aborting (`500` `{ ok: false, incomplete: true }`) if any table exceeds `50,000` rows.
  - Checked `.error` on `backup_records`, `audit_log`, `email_settings`, and `email_delivery_logs` persistence calls.
  - Marked encrypted manifests explicitly `restorable_verified: false`.
- **Files changed:** `supabase/functions/admin-secure-ops/handler.ts` (`lines 119–145, 344–420`)

---

### P2-1 — Stage 6 SQL `has_admin_role()` Fail-Closed & `FOR ALL` `DELETE` Policy Hardening
- **Original finding & Schema Dependency Review:**
  - `has_admin_role()` in Stage 6 previously used `left join` + `coalesce(ara.role_key, 'super_admin')`, granting implicit `'super_admin'` if an admin lacked an `admin_role_assignments` row.
  - Reviewing all RLS policies in Stage 6 (`sec_inc_admin_all`, `visual_pages_admin_write`, `email_settings_priv_all`, `email_templates_admin_all`, `cmp_priv_all`, `bp_priv_all`, `br_priv_all`, and Section 7 policies) also revealed `read_only_auditor` (or non-writing admin roles) inside `FOR ALL` `USING(...)` predicates could execute PostgreSQL `DELETE` statements (since `DELETE` evaluates `USING`, ignoring `WITH CHECK`).
  - Furthermore, `site_themes_admin_all` allowed `content_admin` direct REST writes bypassing `publish_requests` dual approval.
- **Exact remediation ([`20261126_stage6_enterprise_admin_control_centre.sql`](../../supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql)):**
  - Bootstrapped explicit `'super_admin'` rows cleanly for existing active `profiles.role = 'admin'` accounts (`lines 41–45`) **before** changing `has_admin_role()` (`on conflict (user_id) do nothing`) so the initial admin is never locked out.
  - Changed `has_admin_role()` (`lines 47–65`) to strict `JOIN public.admin_role_assignments ara` + `ara.is_active = true` with zero `'super_admin'` fallback.
  - Split `visual_pages`, `site_themes`, `security_incidents`, `email_settings`, `email_templates`, `cloud_migration_plans`, `backup_policies`, `backup_records`, and Section 7 Stage 3–5 override policies into separate `FOR SELECT` policies (read-only auditors + allowed readers) vs strict writer-only `FOR ALL` policies; restricted `site_themes` writes exclusively to `super_admin` (`fn_apply_revision_payload` executes dual-approved `publish_requests` as `SECURITY DEFINER`), blocked `content_admin` from approving dual-approval high-risk requests (`line 403`), and synced [`adminSessionContext.jsx`](../../src/admin/adminSessionContext.jsx#L47-L76) + [`ThemeStudioView.jsx`](../../src/admin/modules/ThemeStudioView.jsx#L86-L135).
- **Files changed:**
  - `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql` (`lines 39–65, 102–112, 403–406, 537–549, 678–835, 897–950`)
  - `src/admin/adminSessionContext.jsx` (`lines 47–76`)
  - `src/admin/modules/ThemeStudioView.jsx` (`lines 14–16, 86–135`)

---

### P2-2 — Strengthened Real Implementation Tests ([`scripts/test_p0_remediation.mjs`](../../scripts/test_p0_remediation.mjs))
- **Exact remediation:** Extended [`scripts/test_p0_remediation.mjs`](../../scripts/test_p0_remediation.mjs) (`lines 1–466`) to drive `handleAdminSecureOpsRequest()`, `authorizeEdgeAdminAction()`, `validateTrustedSmtpConfig()`, `validateViteEnvironment()`, `vite.loadEnv()`, and Stage 6 SQL policy invariants across **15** automated assertions covering every requested scenario.

---

## 2. Automated Verification Results (Run After Final Code & SQL Edits)

| Verification Command | Result | Verified Evidence |
|---|---|---|
| `npm run test:p0` | **PASS (`15 / 15` assertions)** | Tested Vite `loadEnv()`, arbitrary HTTPS/non-HTTPS/malformed URL rejection, explicit `VITE_APPROVED_CUSTOM_HOSTS`, dev inheritance blocking, non-`POST` `405`, `401` unauthenticated, `profile.role='user'` & `profileErr` `403`, unknown `role_key` `403`, unsupported action `400`, `require_mfa=true` & `aal1` `403`, missing/malformed/mismatched/revoked/expired `privileged_sessions` `403`, `content_admin`/`booking_admin`/`read_only_auditor`/`is_active=false` blocks, SMTP override rejection (`400`), SSRF/metadata/localhost/cleartext rejections, CRLF injection blocking (`400`), backup table failure & pagination truncation abort (`incomplete: true`), audited backup insert checks, and Stage 6 SQL policy invariants. |
| `npm run build:staging` | **PASS (Expected Safety Block, exit `1`)** | Aborted cleanly with `Staging isolation error: staging mode cannot target production Supabase project (nyeuhreixmpajemmhhwb)`. |
| `npm run build:production` | **PASS (exit `0`, `17.08s`)** | Built `1993` modules cleanly with `0` `.map` files in `dist/`. |

---

## 3. Remaining Risks & Live Staging Verification Queue

- **P3 Items Remaining Unchanged:** Wildcard `CORS` (`*`) and isolate-local `rateBuckets` Map inside `admin-secure-ops` (`P3-1`), plus unpinned `@supabase/supabase-js@2` import in `index.ts`.
- **Requires Live Staging Verification (Not Verified Locally):**
  1. Actual Postgres execution of `SETUP_ALL.sql` -> `UPGRADE_PLATFORM.sql` -> `Stages 3–6`, confirming initial admin bootstrap row in `admin_role_assignments` and `DELETE` denials for `read_only_auditor`.
  2. Live Edge Function deployment (`admin-secure-ops`) verifying real Supabase JWT validation, `privileged_sessions` lookup, TLS SMTP dispatch, AES-256-GCM decryption & Staging restore drill.
  3. End-to-end `ThemeStudioView` dual-approval submission (`content_admin` -> `publish_requests` -> `super_admin` `approve_publish_request`) across logout/login.
