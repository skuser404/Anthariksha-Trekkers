# Anthariksha Trekkers — Staging Security Closure Plan & Live QA Playbook

**Environment:** Staging ONLY (`uygidabjpzbcmmgwnrku`)  
**Production Denylist (Strictly Untouched):** `nyeuhreixmpajemmhhwb`  
**Audit Basis:** Repository inspection (`ANTHARIKSHA_STAGING_SQL/`, `src/`, `supabase/functions/admin-secure-ops/`, `database-management/07_EXECUTION_RESULTS/BASELINE/`).  
**Critical Evidence Boundary:** No live post-execution SQL outputs from `02`, `04`, `06`, `07`, `08`, `09`, or `10` have been saved locally under `database-management/07_EXECUTION_RESULTS/` or provided for verification yet. Live Staging catalog claims are therefore explicitly marked **`NOT TESTED`** until the operator exports and shares those actual outputs.

---

## 1. Investigation of `BLOCKED` `supabase_admin` Default ACL Result

### Why `10_FINAL_STAGING_VERIFICATION.sql` Check 11 Reports `BLOCKED`
- On managed Supabase PostgreSQL, SQL Editor and standard migration connections run as role `postgres`.
- `postgres` is **not a superuser** and does **not** hold `SET` membership in the internal platform role `supabase_admin` (`pg_has_role(current_user, 'supabase_admin', 'SET') = false`).
- PostgreSQL enforces that `ALTER DEFAULT PRIVILEGES FOR ROLE <target_role> ...` may only be executed by `<target_role>` or a role with `SET` / superuser privilege over `<target_role>`. Consequently, `09_LEAST_PRIVILEGE_REMEDIATION.sql` (lines 439–466) skips `ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin ...` with:
  > `PARTIAL FUTURE-OBJECT PROTECTION — supabase_admin pg_default_acl REMAINS UNCHANGED: current_user "..." lacks superuser/SET on supabase_admin.`
- And `10_FINAL_STAGING_VERIFICATION.sql` (Check 11, lines 216–226) detects the untouched `supabase_admin` `pg_default_acl` entries (`anon`/`authenticated`/`PUBLIC` grants) and returns **`BLOCKED`**.

### Operational Impact on Existing Objects
- `pg_default_acl` only affects **newly created future objects** created by `supabase_admin` in global (`0`) or `public` scope.
- It does **not** re-grant privileges on existing `postgres`-owned application tables, functions, or sequences hardened by `09_LEAST_PRIVILEGE_REMEDIATION.sql`.

### Authorized Supabase Procedure (No Privilege Escalation / No Ownership Change)
1. **Disable Automatic API Table Exposure in Supabase Dashboard:**
   - Open **Supabase Dashboard → Project `uygidabjpzbcmmgwnrku` → Project Settings → API (Data API)** and toggle **OFF** **"Automatically expose new tables"**.
2. **Author All Schema Objects via `postgres` Migrations / SQL Editor Only:**
   - Because `09_LEAST_PRIVILEGE_REMEDIATION.sql` Section 4 hardened `pg_default_acl` for `ROLE postgres` (`ON FUNCTIONS` globally + `ON TABLES`/`FUNCTIONS`/`SEQUENCES` `IN SCHEMA public`), creating tables/functions via SQL migrations run as `postgres` automatically avoids default `PUBLIC`/`anon`/`authenticated` grants.
   - Avoid creating production/staging application tables through the Table Editor UI if that action creates objects under `supabase_admin`.
3. **Keep Extensions in the `extensions` Schema:**
   - Install or upgrade extensions via **Database → Extensions** (or `CREATE EXTENSION ... WITH SCHEMA extensions`), never inside `public`.
4. **Isolate Non-API Internal Tables Outside `public` (Optional Defense-in-Depth):**
   - Place backend-only tables in an unexposed schema (for example, `private`) rather than `public` (keeping `public` restricted to intentionally exposed schemas in **API Settings → Exposed Schemas**).
5. **Do NOT Attempt Role Escalation or Ownership Hacks:**
   - Never grant `supabase_admin`, alter `supabase_admin` ownership, or modify platform roles.

---

## 2. Verification Status: Broad Grants Removal (`08` vs `09`/`10`), Zero Auto-Admins, & 28 Treks

### Current Evidence Check on Disk
- `database-management/07_EXECUTION_RESULTS/BASELINE/` contains only Round 6 pre-change snapshots (`2026-11-27`).
- `database-management/07_EXECUTION_RESULTS/STAGE4/`, `STAGE5/`, `STAGE6/` contain only `.gitkeep`.
- Therefore, **the final live catalog state on Staging (`uygidabjpzbcmmgwnrku`) has NOT yet been inspected by this audit.**

### What Must Be Exported from Staging to Close Catalog Verification
Run/export the exact live outputs (read-only) in Supabase SQL Editor (`uygidabjpzbcmmgwnrku`) and save them under `database-management/07_EXECUTION_RESULTS/`:

| Target Verification Question | Exact Read-Only Script / Check to Export | Expected Passing Evidence |
|---|---|---|
| Pre- vs Post-remediation table grants (`08` → `09` → `10`) | 1) Full JSON output of `ANTHARIKSHA_STAGING_SQL/08_FINAL_SECURITY_AUDIT.sql`<br>2) Full output/notices of `09_LEAST_PRIVILEGE_REMEDIATION.sql`<br>3) Full 13-row table output of `ANTHARIKSHA_STAGING_SQL/10_FINAL_STAGING_VERIFICATION.sql` | `10` Check 9 (`schema_table_column_and_sequence_least_privilege`) = `PASS`; Check 3 (`all_17_functions_signature_secdef_search_path_acl`) = `PASS`; Check 6 (`zero_legacy_broad_or_anon_insert_policies`) = `PASS`; Check 10 (`postgres_default_acls_hardened`) = `PASS` |
| Zero auto-assigned administrators | `ANTHARIKSHA_STAGING_SQL/06_STAGE6_VERIFICATION.sql` (`admin_role_assignments_check`) | `assigned_rows = 0` and `profiles_admin_rows = 0` (until explicit owner approval for Staging QA onboarding) |
| Existing 28 trek records intact | 1) `ANTHARIKSHA_STAGING_SQL/04_STAGE5_VERIFICATION.sql` (`treks_28_data_integrity`)<br>2) `10_FINAL_STAGING_VERIFICATION.sql` Check 7 (`treks_28_records_and_slug_uidx_preserved`) | `treks_total = 28`, `treks_with_slug = 28`, `treks_slug_duplicates = 0`, Check 7 = `PASS` |

*(Optional read-only cross-check query if you want a compact direct table-ACL dump alongside Check 9 of `10`: inspect `pg_class.relacl` via `aclexplode` for `grantee = 0` (`PUBLIC`) or `TRUNCATE`/`REFERENCES`/`TRIGGER`/`MAINTAIN` across all 49 `public` tables, plus `SELECT count(*), count(nullif(btrim(slug), '')) FROM public.treks` and `SELECT (SELECT count(*) FROM public.admin_role_assignments) AS role_assignments, (SELECT count(*) FROM public.profiles WHERE role = 'admin') AS admin_profiles`.)*

---

## 3. Prerequisites Before Live Staging QA Can Run

Complete these operator-approved steps manually on **Staging (`uygidabjpzbcmmgwnrku`) ONLY**:

### A. Explicit Owner-Approved Staging Admin Onboarding (Do NOT Auto-Promote)
Before admin QA can test authenticated admin RBAC, MFA, approvals, or Edge Functions:
1. Obtain explicit owner approval for a dedicated **Staging test user UUID** (primary tester: e.g., `super_admin`; plus optionally a second Staging test user such as `content_admin` to test `submitted_by <> approved_by` dual approval).
2. In **Supabase Dashboard → Authentication → Users**, create/verify the Staging test user(s) with email + password and ensure their `public.profiles` row has `role = 'admin'` and `account_status = 'active'` (executed manually as owner/SQL Editor `postgres`, because `fn_profiles_guard()` blocks authenticated users from self-promoting `role`).
3. Insert the explicit `public.admin_role_assignments` row(s) with `is_active = true` and `require_mfa = true`.

### B. TOTP MFA Enrollment & Frontend Gate Awareness (`MFA_REQUIRED`)
- **Important Code Finding (`src/admin/AdminRouter.jsx:10`):** `const MFA_REQUIRED = false;` is currently set in the frontend router.
  - Because `MFA_REQUIRED = false`, logging into `/antariksha-control-panel` or `/control-room` lands at **`aal1`** and skips `<MfaEnroll />` and `<MfaChallenge />` at login.
  - Meanwhile, **backend enforcement (`05_STAGE6_ADMIN_MIGRATION.sql:699-701`, `open_privileged_session`) and Edge Function (`supabase/functions/admin-secure-ops/authz.ts:91-97`)** strictly require **`aal2`** whenever `admin_role_assignments.require_mfa = true` (or a verified factor exists).
  - Therefore, for live AAL2 + Step-Up + `admin-secure-ops` QA, either:
    1. Temporarily set `MFA_REQUIRED = true` in a Staging-only preview branch (recommended for testing the built-in `<MfaEnroll />` and `<MfaChallenge />` UI flow), **or**
    2. Enroll & verify TOTP on the Staging admin account before running Step-Up (`StepUpAuthDialog` calls `verifyTotpStepUp` when a verified factor exists and upgrades the session to `aal2`).
- **Supabase Auth Settings Check (Dashboard → Authentication → Settings / Security):**
  - Enable **TOTP Multi-Factor Authentication**.
  - Enable **Leaked Password Protection** (surfaced as a posture checklist item in `SecurityOperationsView.jsx:144`).

### C. Deploy & Configure `admin-secure-ops` on Staging (`uygidabjpzbcmmgwnrku`)
Files involved:
- [supabase/functions/admin-secure-ops/index.ts](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/supabase/functions/admin-secure-ops/index.ts)
- [supabase/functions/admin-secure-ops/handler.ts](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/supabase/functions/admin-secure-ops/handler.ts)
- [supabase/functions/admin-secure-ops/authz.ts](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/supabase/functions/admin-secure-ops/authz.ts)

Required Staging CLI/Dashboard actions (run manually by operator targeting `--project-ref uygidabjpzbcmmgwnrku`):
1. Set Staging-only secrets:
   - `SMTP_SECRET` (sandbox/test SMTP password or Resend test key)
   - `BACKUP_ENCRYPTION_KEY` (Staging-only secret, minimum 16 chars; `.env.staging.example` recommends 32 chars)
   - `APPROVED_SMTP_HOSTS` (comma-separated allowlisted SMTP hostnames if testing `smtp` provider rather than `resend`; if omitted, `handler.ts` rejects unapproved SMTP hosts)
   - Verify `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` are available in the Edge Function runtime.
2. Deploy `admin-secure-ops` **to Staging only** (`supabase functions deploy admin-secure-ops --project-ref uygidabjpzbcmmgwnrku`).

### D. Configure Local / Preview Staging Frontend Environment
- Template: [.env.staging.example](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/.env.staging.example)
- Create gitignored `.env.staging.local` pointing `VITE_SUPABASE_URL`, `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`, and `VITE_SUPABASE_ANON_KEY` strictly to Staging, then run `npm run dev:staging` (defined in `package.json`).

---

## 4. Live Staging QA Test Matrix (`uygidabjpzbcmmgwnrku`)

### Suite 1 — Supabase Auth, JWT Claims & Unprivileged Isolation
1. **Sign-Up / Sign-In (`authenticated` non-admin user):**
   - Sign in as a non-admin customer account in Staging.
   - Verify JWT decodes to `role = 'authenticated'`, `aal = 'aal1'`.
   - Open `/antariksha-control-panel`: verify `AdminRouter.jsx` (`applyAdminCheck`) blocks dashboard access with the denied gate (`profiles.role !== 'admin'` / missing `admin_role_assignments`).
   - Negative test: attempt direct client `UPDATE` on own `profiles` setting `role = 'admin'` or `account_status = 'suspended'`; verify PostgreSQL rejects via column privileges + `fn_profiles_guard()`.
2. **Anonymous (`anon`) Boundary Check:**
   - Unauthenticated `GET` to public CMS (`treks`, `destinations`, `site_settings`, `faqs`) succeeds (`28` treks visible).
   - Unauthenticated `SELECT` on `profiles`, `bookings`, `coupons`, `audit_log`, `admin_role_assignments`, `privileged_sessions`, `email_settings` returns permission denied / empty blocked response.
   - Public booking preview (`preview_booking_pricing`) and booking submission (`submit_booking_with_coupon`) execute cleanly.

### Suite 2 — TOTP AAL2 MFA & Admin Login Flow
1. **AAL1 Rejection Check (with `require_mfa = true`):**
   - Authenticate as approved Staging `super_admin` while session is still `aal1` (before completing TOTP).
   - Attempt `open_privileged_session('security_operations')`: verify RPC rejects with `MFA verification required (aal2) to open a privileged root session`.
2. **TOTP Enrollment (`MfaEnroll.jsx`) & Challenge (`MfaChallenge.jsx`):**
   - Complete TOTP enrollment (QR / secret) and 6-digit verification, then test fresh sign-in + challenge.
   - Verify Supabase session updates to `aal2` (`supabase.auth.mfa.getAuthenticatorAssuranceLevel()` returns `currentLevel: 'aal2'`).
   - Negative test on `MfaChallenge.jsx`: enter 5 invalid codes and confirm `10`-minute client lockout guard engages cleanly (`anth-mfa-lockout`), then clear/wait and verify valid TOTP succeeds.

### Suite 3 — Step-Up Privileged Sessions (`privileged_sessions`)
1. **Open Step-Up Session (`SecurityOperationsView.jsx` → `Step-Up Root Unlock`):**
   - Enter account password + live 6-digit TOTP code (`StepUpAuthDialog` calls `reauthenticatePassword` → `verifyTotpStepUp` → `open_privileged_session`).
   - Confirm UI displays `Active (aal2)`, `privileged_sessions` lists row with `expires_at` = `+15 minutes`, and `audit_log` records `privileged_step_up`.
2. **Validate & Revoke (`validate_privileged_session`, `revoke_privileged_session`):**
   - Lock root session (`clearPrivilegedSession` → `revoke_privileged_session`), confirm UI shows `Locked (Required for Root)`, and confirm subsequent step-up operations require a fresh unlock.
   - Test **Emergency Revoke Other Sessions** (`revokeOtherSessions`) using a second browser/incognito session; verify the other session is invalidated.

### Suite 4 — Dual-Approval Publishing Workflow (`publish_requests` + `approve_publish_request`)
1. **Direct Status Transition Blocked (`trg_publish_requests_guard`):**
   - Verify direct client `UPDATE` on `publish_requests` trying to set `status = 'published'` fails (`Permission denied: publish status transitions must go through approve_publish_request RPC`).
2. **Dual Approval Enforcement (`RevisionsApprovalsView.jsx` → `Approval Queue`):**
   - Submit a high-risk change (`requires_dual_approval = true`, e.g., `site_theme`, `site_settings`, `trek_pricing`, or `treks`) as Staging User A (`content_admin` or `super_admin`).
   - Have **same User A** click **Approve & Publish**: verify backend RPC rejects with `Dual approval enforced: a different administrator must approve high-risk changes`.
   - Test **Reject** without reason: blocked (`Enter a rejection reason.`); test **Reject** with reason: transitions cleanly to `rejected` and logs to `audit_log`.
   - Have **different User B** (`super_admin` / `security_admin`) complete Step-Up (`high_risk_publish`) and click **Approve & Publish**: verify `publish_requests.status = 'published'`, linked `content_revisions` marked `published`, target entity updated via `fn_apply_revision_payload`, and `audit_log` entry `publish_published` recorded.

### Suite 5 — Content Revision Restoration (`restore_content_revision`)
1. **Locked Session / AAL1 Rejection:**
   - Ensure no active `aal2` `privileged_sessions` row exists (or cancel `StepUpAuthDialog`), attempt **Restore Snapshot** on `RevisionsApprovalsView.jsx` → `Server Revision History`: confirm blocked (`Privileged step-up session (MFA verified where required) required to restore historical revisions`).
2. **Authorized Transactional Restore:**
   - Complete Step-Up (`revision_rollback`) as `super_admin` and restore an earlier non-destructive draft/published snapshot for `visual_page` or `site_settings` (avoid mutating live `treks` slugs permanently, or test on a cloned/revertible test snapshot and restore back).
   - Confirm: live table reflects restored payload, a **new monotonic `version_number`** row is appended to `content_revisions` with `change_summary = 'Restored snapshot v...'`, and `audit_log` records `revision_restored`.
3. **Role Boundary Check:**
   - If testing `content_admin`, verify `site_theme` revision restore is denied (`only super_admin may restore site_theme revisions`).

### Suite 6 — Edge Function `admin-secure-ops` (`EmailSmtpView.jsx`, `CloudAndBackupView.jsx`)
1. **Fail-Closed Auth / RBAC / Step-Up Checks:**
   - Call `admin-secure-ops` without Bearer JWT → HTTP `401`.
   - Call as authenticated non-admin or `read_only_auditor` for `test_smtp` → HTTP `403`.
   - Call `test_smtp` / `generate_encrypted_backup_manifest` with missing, expired, revoked, or another user's `privileged_session_id` → HTTP `403`.
   - Call `test_smtp` passing attacker-supplied `smtpHost`/`smtpSecret` overrides in request body → ignored/blocked per `handler.ts` trusted-DB + `APPROVED_SMTP_HOSTS` validation.
2. **Authorized `health` Action:**
   - Invoke `{ action: 'health' }` as `super_admin` (at `aal2`): verify HTTP `200`, `smtpSecretPresent: true`, `backupKeyPresent: true`, and `roleKey: 'super_admin'`.
3. **Authorized `test_smtp` & `send_test_email` (`EmailSmtpView.jsx`):**
   - Save Staging test routing metadata (`email_settings` `id = 1`, `provider_type = 'resend'` or allowlisted SMTP host), click **Test Server Secret**, confirm `last_test_status = 'server_secret_present'`.
   - Enter a sandbox test recipient, click **Send Live Test Email**, confirm `email_delivery_logs` inserts `'sent'` with masked recipient (`a***@...`), and raw `SMTP_SECRET` is never returned to browser.
   - Verify sending `category: 'marketing'` to a non-opted-in or suppressed email returns HTTP `403`/`409` (`rejected_no_consent` / `suppressed`).
4. **Authorized Encrypted Backup (`CloudAndBackupView.jsx` → `generate_encrypted_backup_manifest`):**
   - Trigger Step-Up (`encrypted_backup_export`), confirm `.enc.json` download (`format: 'anthariksha-aes256gcm-v1'`, `algorithm: 'AES-256-GCM'`, `ivHex`, `sha256Checksum`, `rowCounts` across all `27` tables in `ANTHARIKSHA_BACKUP_TABLES`), new `backup_records` row, and `audit_log` entry `backup.encrypted_manifest_generated`.
   - Confirm `restorable_verified: false` flag is preserved honestly (restore drill remains a separate manual verification).

---

## 5. Final Security Closure Status Matrix (`PASS` / `FAIL` / `BLOCKED` / `NOT TESTED`)

| Item / Gate | Status | Evidence & Notes |
|---|---|---|
| Stage 4–6 & `07–10` SQL script preparation & pre-execution PG17 validation (`ANTHARIKSHA_STAGING_SQL/`) | **PASS** *(static / local PG17)* | Verified in local files: `05` contains no auto-promoted admins; `03` preserves `28` treks + unique slugs; `09` enforces fail-closed Section 6 assertions inside `BEGIN..COMMIT`. |
| Production environment (`nyeuhreixmpajemmhhwb`) untouched | **PASS** *(local actions)* | Zero scripts executed remotely; `.env.staging.example` explicitly denylists `nyeuhreixmpajemmhhwb`. |
| Live Staging removal of `08`-reported broad table grants by `09` / verified by `10` | **NOT TESTED** *(awaiting live export)* | **Gap:** No live output of `08`, `09`, or `10` exists in `database-management/07_EXECUTION_RESULTS/` or chat. Must inspect actual live `10` Checks 3, 6, 9, 10 + `08` output before marking `PASS`. |
| Zero administrator auto-assigned on live Staging | **NOT TESTED** *(awaiting live export)* | Source `05_STAGE6_ADMIN_MIGRATION.sql` inserts `0` rows (`L90-93`), **but** live `06_STAGE6_VERIFICATION.sql` (`admin_role_assignments_check`) / live `count(*)` has not been shared yet. |
| Existing 28 trek records intact on live Staging | **NOT TESTED** *(awaiting live export)* | Source `03_STAGE5_CMS_MIGRATION.sql` protects `28` treks, **but** live `04_STAGE5_VERIFICATION.sql` (`treks_28_data_integrity`) and `10` Check 7 outputs have not been shared yet. |
| `supabase_admin` future default privileges (`pg_default_acl`) | **BLOCKED** | Authorized architectural limitation: `postgres` lacks `SET` / membership in `supabase_admin`. Mitigate via Dashboard **API Settings → Automatically expose new tables = OFF**, SQL-only (`postgres`) migrations, `extensions` schema isolation, and optional private schema. |
| `storage.objects` `"Admin images write"` policy tightening (if owned by `supabase_admin`) | **NOT TESTED / POTENTIALLY BLOCKED** | Marked conditional (`PASS` or `BLOCKED`) in `06_STAGE6_VERIFICATION.sql` (`L120-123`) & `10` Check 12 (`L230-241`). Confirm via live `10` Check 12 output; if `BLOCKED`, update in **Dashboard → Storage → Policies**. |
| Live Auth / JWT / TOTP AAL2 MFA (`MFA_REQUIRED` vs `open_privileged_session`) | **NOT TESTED** | Pending owner-approved Staging admin onboarding, MFA setup/testing (noting `AdminRouter.jsx:10` has `MFA_REQUIRED = false`), and browser/API execution. |
| Live `privileged_sessions`, Dual-Approval Publishing & `restore_content_revision` | **NOT TESTED** | Pending Stage 6 UI QA with explicit Staging admin accounts (two users required to prove `submitted_by <> approved_by`). |
| Live `admin-secure-ops` Edge Function (`health`, `test_smtp`, `send_test_email`, AES-256-GCM backup) | **NOT TESTED** | Pending manual Edge Function deployment + Staging secrets (`SMTP_SECRET`, `BACKUP_ENCRYPTION_KEY`, `APPROVED_SMTP_HOSTS`) + live UI QA. |

---

## 6. Exact Files & Dashboard Locations for Next Steps

### Repository Files
- Final verification & audit scripts to export live results from:
  - [ANTHARIKSHA_STAGING_SQL/04_STAGE5_VERIFICATION.sql](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/04_STAGE5_VERIFICATION.sql)
  - [ANTHARIKSHA_STAGING_SQL/06_STAGE6_VERIFICATION.sql](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/06_STAGE6_VERIFICATION.sql)
  - [ANTHARIKSHA_STAGING_SQL/08_FINAL_SECURITY_AUDIT.sql](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/08_FINAL_SECURITY_AUDIT.sql)
  - [ANTHARIKSHA_STAGING_SQL/10_FINAL_STAGING_VERIFICATION.sql](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/10_FINAL_STAGING_VERIFICATION.sql)
- Edge Function (`admin-secure-ops`):
  - [supabase/functions/admin-secure-ops/index.ts](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/supabase/functions/admin-secure-ops/index.ts)
  - [supabase/functions/admin-secure-ops/handler.ts](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/supabase/functions/admin-secure-ops/handler.ts)
  - [supabase/functions/admin-secure-ops/authz.ts](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/supabase/functions/admin-secure-ops/authz.ts)
- Frontend Admin & Staging Env Modules (read-only reference for QA; note `MFA_REQUIRED = false` at line 10 of `AdminRouter.jsx`):
  - [src/App.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/App.jsx) (`ADMIN_PATHS`: `/antariksha-control-panel`, `/control-room`)
  - [src/admin/AdminRouter.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/AdminRouter.jsx)
  - [src/admin/MfaEnroll.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/MfaEnroll.jsx)
  - [src/admin/MfaChallenge.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/MfaChallenge.jsx)
  - [src/admin/adminSessionContext.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/adminSessionContext.jsx)
  - [src/admin/modules/RevisionsApprovalsView.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/RevisionsApprovalsView.jsx)
  - [src/admin/modules/SecurityOperationsView.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/SecurityOperationsView.jsx)
  - [src/admin/modules/EmailSmtpView.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/EmailSmtpView.jsx)
  - [src/admin/modules/CloudAndBackupView.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/CloudAndBackupView.jsx)
  - [.env.staging.example](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/.env.staging.example)

### Supabase Staging Dashboard (`uygidabjpzbcmmgwnrku`) Locations
1. **Project Settings → API (Data API):** Toggle OFF **Automatically expose new tables** (`supabase_admin` mitigation); verify **Exposed Schemas** includes only intended public API schemas.
2. **Database → Extensions:** Verify all extensions reside in `extensions` (or `pg_catalog`/`vault`), not `public`.
3. **Storage → Policies:** If `10` Check 12 shows `BLOCKED`, verify/restrict `"Admin images write"` on `storage.objects` using `public.has_admin_role(...)`.
4. **Authentication → Providers / MFA / Security:** Confirm TOTP MFA enabled, enable **Leaked Password Protection**, and manage owner-approved Staging test admin accounts.
5. **Edge Functions → `admin-secure-ops` (Secrets & Logs):** Verify `SMTP_SECRET`, `BACKUP_ENCRYPTION_KEY`, `APPROVED_SMTP_HOSTS` are set strictly for Staging (`uygidabjpzbcmmgwnrku`) after manual deployment.
