# 58 — Admin Identity, Access Control & Security: Implementation Report

| | |
|---|---|
| Scope | Admin IAM for the Anthariksha Trekkers control room (staging) |
| Design | [57_ADMIN_IAM_INSPECTION_AND_DESIGN.md](57_ADMIN_IAM_INSPECTION_AND_DESIGN.md) |
| Target | Staging only — `uygidabjpzbcmmgwnrku`. Production (`nyeuhreixmpajemmhhwb`) was not touched. |
| Status | **Implemented and tested locally. Nothing has been executed against any database or deployed.** |
| **Superseded in part** | Staging remediation corrections (Step 17 delimiters, recovery-code step-up, resend counters, trigger detection, storage policies, rollbacks): see [59_IAM_STAGING_REMEDIATION_REPORT.md](59_IAM_STAGING_REMEDIATION_REPORT.md). Where they conflict, doc 59 wins. |
| Runbook | [ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md](../../ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md), section "Admin IAM — Steps 15 → 19" |

---

## 1. What was implemented

### 1.1 Gaps closed (from the inspection in doc 57)

| Gap | Severity | Fix |
|---|---|---|
| **G1** `ara_admin_manage` let `security_admin` / `root_infra_admin` rewrite any role assignment, including granting themselves `super_admin` | Critical | Policy dropped, client INSERT/UPDATE/DELETE on `admin_role_assignments` revoked (step 15). All changes go through audited RPCs, plus a guard trigger. |
| An AAL1 (password-only) admin could read admin data directly through the API | High | `has_admin_role`, `is_admin` and `has_admin_permission` now require `admin_mfa_satisfied()` **and** a valid registered session (step 15). |
| **G2** Step-up for role assignment was UI-only | High | Every member RPC calls `_require_admin_step_up()` in the database (step 16). |
| **G3** Role changes were not audited | High | Every IAM RPC writes `audit_log` with actor, target, reason and result. |
| **G4** No server-side session limits | High | `admin_sessions` registry with idle 30 min and max 8 h by default; enforced in SQL and configurable. |
| **G5** "Emergency revoke" only affected the caller's own sessions but was labelled as global | Medium | Relabelled "Sign Out My Other Devices". Per-member revocation added (server-side). |
| **G6** No MFA recovery | Medium | One-time recovery codes (bcrypt hashes) and an audited assisted reset. |
| **G7** CORS `*` and only in-memory rate limits on the Edge Function | Medium | `ALLOWED_ORIGINS` allow-list with 403 for other origins. Durable Postgres rate limits for invite, MFA reset and recovery. |
| **G8** Clients could set `created_at` on consent records | Medium | Column-restricted INSERT grant; `created_at` is set by the database (step 17). |
| **G9** `.env.staging.example` held a real-looking key | Low | Replaced with `sb_publishable_YOUR_STAGING_PUBLISHABLE_KEY`. |

### 1.2 Features

| Area | What exists now |
|---|---|
| **Primary super admin bootstrap** | `bootstrap_primary_super_admin(email, username)` (step 16) is owner-only: no JWT, `session_user` must be the database owner, and EXECUTE is revoked from every API role including `service_role`. It is one-time (`admin_bootstrap_state`). The target must already exist, be email-confirmed, have a password and not be banned. It sets `is_primary = true` and `require_mfa = true`, and is audited. The email is typed into the SQL editor at run time (step 18 holds only placeholders). |
| **Invitations** | Email-bound, single-use, expiring (72 h default), one pending invite per email. The database authorises first (`admin_prepare_invitation`). The Edge Function then sends a Supabase invite, or a password-setup email for an existing confirmed account, and binds the invitation to that user id (`admin_bind_invitation`, service role only). Resend refreshes the expiry; revoke kills the link. A failed delivery withdraws the invitation automatically. |
| **Forced password setup** | `/control-room/setup` handles PKCE `?code=`, `?token_hash=&type=` and `#access_token` links. It requires 12+ characters with lower case, upper case, a digit and a symbol, not containing the email name. It then calls `complete_admin_onboarding()`, which checks the invitation is pending, unexpired and email-matched. Invite links landing on another path are forwarded there; customer recovery links are not. |
| **Mandatory TOTP MFA (AAL2)** | Enrollment and challenge use the Supabase MFA APIs only. AAL2 is enforced in Postgres, so the dashboard cannot be bypassed via the API. |
| **Google OAuth** | "Continue with Google" on the admin login. Google sign-in is AAL1, so the authenticator challenge still follows before any admin data is readable. |
| **Recovery** | Ten codes in the format `XXXXX-XXXXX`, shown once and stored as bcrypt hashes. Using one removes the factors, revokes sessions, forces re-enrollment, is audited and notifies by email. An assisted reset by a super admin (`security.manage`) needs a 10+ character reason and step-up, and notifies the member. |
| **Member management** | Invite, resend, revoke invitation, change role, per-member grant/deny overrides (with optional expiry), suspend (Auth ban plus database), reactivate, revoke sessions, reset MFA, remove. Each requires a reason and step-up and is audited. |
| **Roles** | Super Admin / Admin / Editor / Viewer, plus the 7 legacy roles kept as permission templates (11 role keys in total). There are 31 `module.action` permissions and access is deny-by-default. Four are super-only grants: `members.invite`, `members.suspend`, `members.manage_roles`, `security.manage`. |
| **Protections** | Nobody changes their own assignment. The primary cannot be demoted, suspended or removed via the API. Only the primary can create or modify a super admin. Non-super managers handle Editors and Viewers only. Super Admin is never offered in the invite form. |
| **Session security** | A server registry is keyed by the Auth `session_id`, with heartbeat (`touch_admin_session`), idle and maximum-lifetime expiry, revocation and a logout that ends the server session. Step-up sessions are bound to the Auth session. Warnings appear 2 minutes before idle expiry and 5 minutes before the maximum. Limits are configurable by a super admin. There is an owner-only kill switch, `session_registry_enforced`. |
| **Cookie consent** | Accept, reject, customise and withdraw. Records are versioned and validated on read (unknown actions, wrong version or non-boolean values cause a re-prompt). A server-published policy version re-prompts all visitors when bumped. `created_at` is set by the server. Aggregated stats are available. |
| **Audit** | `audit_log` gained `result` (`success` / `failure` / `denied`), `auth_session_id` and `request_id`. It is append-only from clients. Filters and pagination are in the dashboard. |
| **Dashboard** | A new **Identity & Access** module with ten tabs: Admin Overview, Members & Invitations, Roles & Permissions, MFA & Authentication, Active Sessions, Security Events, Audit Logs, Cookie Consent, Login & OAuth, Security Policies. Tabs are shown by permission; the server still decides. |

---

## 2. Changed files (this task)

### Database (staging SQL, not executed)
| File | Type |
|---|---|
| `ANTHARIKSHA_STAGING_SQL/15_ADMIN_IAM_CORE_MIGRATION.sql` | Migration — tiers, permissions, session registry, core authorisation, escalation fix |
| `ANTHARIKSHA_STAGING_SQL/16_ADMIN_MEMBERS_ONBOARDING_RECOVERY_MIGRATION.sql` | Migration — invitations, onboarding, bootstrap, member RPCs, recovery, rate limits, audit columns, `auth.*` triggers |
| `ANTHARIKSHA_STAGING_SQL/17_PERMISSION_POLICIES_AND_CONSENT_MIGRATION.sql` | Migration — permission RLS, publish/approve guards, storage, consent |
| `ANTHARIKSHA_STAGING_SQL/18_IAM_BOOTSTRAP_PRIMARY_ADMIN.sql` | Manual one-time bootstrap (placeholders only) |
| `ANTHARIKSHA_STAGING_SQL/19_IAM_VERIFICATION.sql` | Read-only verification (15 checks) |
| `ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md` | Steps 15–19, deploy commands, kill switch, rollback |

### Edge Function
| File | Change |
|---|---|
| `supabase/functions/admin-secure-ops/iam.ts` | **New.** 7 IAM actions; the database authorises via the caller's JWT before any service-role Auth call |
| `supabase/functions/admin-secure-ops/handler.ts` | CORS allow-list wrapper; IAM routing; legacy actions now also require `admin_session_valid()`; security email notifications |

### Frontend
| File | Change |
|---|---|
| `src/admin/iamPolicy.js` | **New.** Pure mirror of the SQL rules (tested against the SQL seed) |
| `src/lib/adminIam.js` | **New.** RPC and Edge wrappers that surface the server's real error messages |
| `src/admin/AdminSetup.jsx` | **New.** Link consumption and forced password setup |
| `src/admin/iam/IamCenter.jsx`, `MembersPanel.jsx`, `MfaPanel.jsx`, `ActivityPanels.jsx`, `IamShared.jsx` | **New.** The Identity & Access module |
| `src/lib/consentCore.js` | **New.** Pure consent rules |
| `src/lib/authLinkRedirect.js` | **New.** Invite-link forwarding to `/control-room/setup` |
| `src/admin/AdminRouter.jsx` | Link → session → access → onboarding → MFA → server session flow; no remount on token refresh |
| `src/admin/adminSessionContext.jsx` | Permissions, `can()`, `isPrimary`, server heartbeat `SessionGuard`, secure logout |
| `src/admin/adminAccess.js` | 11 roles; onboarding state; clear "migration not installed" messages |
| `src/admin/Login.jsx` | Google button, sign-out reason notice, link errors, forgot-password link |
| `src/admin/MfaChallenge.jsx` | Recovery-code panel |
| `src/admin/Dashboard.jsx` | Identity & Access navigation item and view |
| `src/admin/modules/SecurityOperationsView.jsx` | Direct role upsert removed (now points to Identity & Access); revoke button relabelled accurately |
| `src/lib/consent.js` | Uses `consentCore`; honours the server policy version |
| `src/main.jsx` | Invite-link forwarding before render |
| `.env.staging.example` | Placeholder key |

### Tests and tooling
| File | Change |
|---|---|
| `scripts/test_iam.mjs` | **New.** 32 tests |
| `scripts/scan_secrets.mjs` | **New.** Secret scanner that prints fingerprints, never values; exits 1 on CRITICAL or HIGH |
| `scripts/test_p0_remediation.mjs` | `rpc` mock for `admin_session_valid`; honest pass/fail counter |
| `package.json` | `test:iam`, `scan:secrets` |

---

## 3. Database changes (summary)

| Object | Step | Notes |
|---|---|---|
| `admin_role_assignments` + columns `is_primary`, `onboarding_status`, `invited_at`, `activated_at`; role check covers 11 keys; single-primary index | 15 | Existing rows keep their role and become `onboarding_status = 'active'` |
| `profiles.username` (format check, unique) | 15 | Optional |
| `admin_permissions` (31), `admin_role_permissions` (9 seeded roles), `admin_member_permissions` | 15 | Super Admin is implicit-all; Viewer has no rows |
| `admin_security_settings` (single row), `admin_sessions` | 15 | |
| `has_admin_role`, `is_admin` (redefined), `has_admin_permission`, `admin_session_valid`, `_admin_member_role`, `_admin_effective_permissions`, `get_my_admin_access`, `touch_admin_session`, `end_my_admin_session` | 15 | All are `SECURITY DEFINER` with `search_path = pg_catalog, pg_temp` |
| `trg_admin_assignments_guard`; `fn_profiles_guard` applies only to API roles | 15 | |
| Policy `ara_admin_manage` **dropped**; `ara_members_view` added | 15 | |
| `audit_log.result` / `auth_session_id` / `request_id`; `_audit()` | 16 | |
| `admin_invitations`, `admin_password_events`, `admin_mfa_recovery_codes`, `admin_bootstrap_state`, `admin_rate_limits` | 16 | All have RLS |
| Member, invitation, onboarding, bootstrap, recovery, settings and overview RPCs; `open_privileged_session` redefined | 16 | Explicit grants; bootstrap granted to nobody |
| `trg_admin_password_changed`, `trg_admin_mfa_factor_changed`, `trg_admin_identity_linked` on `auth.*` | 16 | Each is wrapped and reports `BLOCKED` if not permitted |
| 58 additive `*_perm_*` policies; publish/approve triggers; permission-aware review and group-picture RPCs; 4 storage policies | 17 | Legacy Stage 6 policies untouched |
| `consent_policy_settings`; column-restricted consent insert; `admin_update_consent_policy`; `get_consent_stats` | 17 | |

Data safety: no rows are deleted. Each migration runs in one transaction and aborts unless exactly **28 treks** remain.

---

## 4. Security controls

- **The database is the authority.** RLS and SECURITY DEFINER RPCs check permission, AAL2, a valid session, step-up and target protections. The UI only hides controls.
- **Edge Function pattern.** The token is verified with `auth.getUser(token)`. The IAM action calls the RPC with the **caller's JWT** first; only on success does it use the service role for the Auth admin operation. Internal errors are not echoed (`rpcFailure`). Responses contain no tokens, codes or other users' data.
- **No secrets in the frontend or Git.** The only keys in the bundle and history are publishable (public by design). Server secrets live in Supabase Function secrets. `npm run scan:secrets` enforces this.
- **Nothing sensitive is logged.** Passwords, tokens, TOTP codes and recovery codes are never written to logs or the audit table (a test asserts this for recovery codes).
- **Token storage (honest statement).** The Supabase session is kept by supabase-js in `localStorage` (`anth-auth`). It is **not** an HttpOnly cookie, and the app sets no auth cookies. Mitigations: short server-side admin sessions, AAL2 in the database, step-up bound to the Auth session, revocation, and the Content-Security-Policy header in `vercel.json`.
- **Rate limits.** Supabase Auth limits, plus durable Postgres limits: invites 20/h per admin, resends 5/h per invitation, MFA resets 10/h, recovery attempts 5 per 15 min. The Edge Function also keeps its in-memory 10/min limit.
- **CORS.** With `ALLOWED_ORIGINS` set, other browser origins get 403.

---

## 5. Test results (local, 28 Nov 2026)

| Command | Result |
|---|---|
| `npm run test:iam` | **32 passed, 0 failed** |
| `npm run test:p0` | **26 passed, 0 failed** |
| `npm run scan:secrets` (working tree + `dist/`) | 0 blocking findings; 1 INFO (the staging publishable key in `dist/`) |
| `node scripts/scan_secrets.mjs --history` | 0 blocking findings; INFO only (publishable keys in old commits of `.env.example` and the deleted `public/diag.html`) |
| `npm run build:staging` | Succeeds. The bundle targets the staging project. The production ref appears only in two descriptive text strings (`complianceConfig.js`, `contracts.js`), not in any client configuration. |

`test:iam` covers:
- the permission catalogue and role templates against the SQL seed;
- deny-by-default;
- overrides and expiry;
- role-change protections;
- the invite role list;
- session, invitation and password rules;
- consent tampering and versioning;
- invite-link forwarding;
- Edge invite, suspend/reactivate, MFA reset, recovery code, CORS and URL validation, with mocked clients;
- SQL static checks: staging-only headers, a single transaction, no executable DROP TABLE or TRUNCATE, a pinned `search_path` on every definer function, owner-only bootstrap, no real email in step 18, escalation fix present, and the 28-trek guard.

**Not tested:** nothing has run against a real database, real Supabase Auth, real email or a real browser session. The SQL has been reviewed and statically checked but not executed. Run step 19 and the QA checklist (section 8) on staging.

---

## 6. Remaining manual setup (staging)

### 6.1 Supabase Dashboard → Authentication
1. **URL configuration:** set the Site URL to the staging site. Add these redirect URLs: `https://<staging-host>/control-room`, `https://<staging-host>/control-room/setup`, `https://<staging-host>/login`. Do not use wildcard domains.
2. **Custom SMTP:** configure it. The built-in sender allows only about 2 emails per hour, which is not enough for invitations.
3. **Passwords:** minimum length 12; require lower case, upper case, digits and symbols; turn on leaked-password protection (plan permitting).
4. **MFA:** TOTP enabled.
5. **Rate limits:** review sign-in, token refresh, email and OTP verification.
6. **Sessions (Pro plan only):** time-box and inactivity timeout can be set as an extra layer. The app registry enforces limits on any plan.

### 6.2 Google OAuth
1. Google Cloud Console → Credentials → OAuth client (Web).
2. **Authorised redirect URI:** `https://uygidabjpzbcmmgwnrku.supabase.co/auth/v1/callback`.
3. **Authorised JavaScript origin:** the staging site origin.
4. Supabase → Authentication → Providers → Google: paste the client ID and secret **in the Dashboard only**. Never put them in this repository or in a `VITE_` variable.
5. Optional: set `VITE_GOOGLE_AUTH_ENABLED=true` in the staging environment. Otherwise the button appears when the public Auth settings report Google as enabled.

### 6.3 Edge Function secrets (names only)
- `ADMIN_SITE_URL`: the staging site origin (https).
- `ALLOWED_ORIGINS`: a comma-separated list of staging origins.
- Existing: `SMTP_SECRET`, `BACKUP_ENCRYPTION_KEY`, optional `APPROVED_SMTP_HOSTS`. `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are injected by Supabase.

### 6.4 Local environment
`.env.local` points at **production**. Always build staging with `npm run build:staging`, which reads `.env.staging` / `.env.staging.local`. Never use `npm run build` for staging.

---

## 7. Staging deployment preparation (manual — not executed)

Order, all within one maintenance window:

1. Pre-flight locally: `npm run test:p0 && npm run test:iam && npm run scan:secrets && npm run build:staging`.
2. SQL editor (staging project, verify the ref in the URL): run **15**, then **16**, then **17**, one at a time. After each, record the notices. Stop on any error; the transaction rolls back by itself. Do **17B** only if step 17 printed `STEP17_STORAGE_NOTICE`.
3. Set the Edge secrets and deploy the function:
   ```bash
   supabase secrets set --project-ref uygidabjpzbcmmgwnrku ADMIN_SITE_URL=https://<staging-host>
   supabase secrets set --project-ref uygidabjpzbcmmgwnrku ALLOWED_ORIGINS=https://<staging-host>
   supabase functions deploy admin-secure-ops --project-ref uygidabjpzbcmmgwnrku
   ```
4. Deploy `dist/` from `npm run build:staging` to the staging or preview environment.
5. Bootstrap the primary (section 6 of the runbook):
   1. Dashboard → Invite user (the owner's email).
   2. The owner opens the link and sets a password at `/control-room/setup`.
   3. Run **18** with the email typed into the SQL editor only.
   4. The owner signs in, enrolls TOTP and generates recovery codes.
6. Run **19** and share the output. Then work through the QA checklist below.

Step 15 locks out an older admin build. If admins are locked out, the owner can run `update public.admin_security_settings set session_registry_enforced = false where id = 1;`. This keeps MFA enforced and only bypasses the registry.

---

## 8. QA checklist (staging, after step 19 passes)

- [ ] Primary signs in with password → TOTP challenge → dashboard. Without TOTP, admin data is not readable via the REST API.
- [ ] Google sign-in leads to the TOTP challenge, not straight to the dashboard.
- [ ] Invite an Editor. The email arrives and the link opens `/control-room/setup`. A weak password is rejected; a strong one leads to TOTP enrollment and then the dashboard with Editor modules only.
- [ ] Reusing the invite link fails. An expired invite (lower the expiry temporarily) fails. A resend invalidates the old link.
- [ ] The Editor cannot open Identity & Access → Members actions, publish treks or delete treks (try the API directly as well).
- [ ] A second Super Admin (created by the primary) cannot change the primary or create another super admin.
- [ ] Nobody can change their own role (UI and direct RPC).
- [ ] Suspend → the member is signed out and cannot sign in. Reactivate → sign-in works again with TOTP.
- [ ] Revoke sessions → the member's next request is rejected and they return to login.
- [ ] Idle for 30 minutes → warning, then sign-out. A session older than 8 hours → sign-out.
- [ ] Generate recovery codes. Using one removes the authenticator and forces re-enrollment. Reusing the same code fails.
- [ ] Assisted MFA reset by the primary → the member must re-enroll and receives an email.
- [ ] Every action above appears in Audit Logs with actor, reason and result.
- [ ] Cookie banner: accept, reject, customise and withdraw are logged. Publishing a new policy version re-prompts.
- [ ] A disallowed origin calling `admin-secure-ops` gets 403.
- [ ] `select count(*) from public.treks` returns 28.

---

## 9. Rollback

- **Fast:** set `session_registry_enforced = false` (above) and redeploy the previous frontend and Edge Function.
- **Full:** run the commented rollback blocks in reverse order: **18 → 17 → 16 → 15**. Each block is at the end of its file. Restoring step 15 means re-running the Stage 6 `has_admin_role` / `is_admin` definitions. **Do not** re-create `ara_admin_manage`; that would reopen the privilege-escalation gap. Role changes would then need SQL until IAM is re-applied.
- **Edge Function:** `supabase functions deploy admin-secure-ops --project-ref uygidabjpzbcmmgwnrku` from the previous commit.
- No data migration needs reversing. The added columns are inert without the functions.

---

## 10. Known limitations

1. **Tokens are in `localStorage`, not HttpOnly cookies.** This is the supabase-js browser default. An XSS bug could read them. The mitigations in section 4 reduce the window, but a backend-for-frontend with cookies would be needed to remove the risk.
2. **Revoking sessions does not invalidate Supabase refresh tokens.** Admin data access ends immediately (registry), but the user's Auth session can still refresh for non-admin use. **Suspend** (Auth ban) blocks sign-in completely.
3. **Failed logins are only visible through Supabase Auth audit logs.** The Security Events tab reads `auth.audit_log_entries` when the role permits; otherwise it says so and points to Dashboard → Authentication → Logs.
4. **Triggers on `auth.*` may be blocked** by the platform for the SQL editor role. Step 16 then reports `BLOCKED`. Effects: no automatic session revocation on password change, and no MFA-change or identity-link audit rows. Onboarding falls back to "password is set".
5. **Identity linking.** Supabase auto-links a Google identity to an existing account with the same email. Confirm in QA that only verified emails link. A linked Google sign-in is still AAL1 and still needs TOTP.
6. **Inactivity and time-box at the Auth layer are Pro-plan features.** The app enforces its own limits on any plan.
7. **Built-in email sender limits.** Invitations will fail beyond about 2 per hour until custom SMTP is configured.
8. **The client-side login lockout** (5 attempts) is advisory and lives in sessionStorage. The real limits are Supabase Auth's server-side rate limits.
9. **Nothing has been executed live.** All results in section 5 are local. Step 19 and the QA checklist are the acceptance gate.
10. **The production project ref appears in two descriptive text strings** (`src/config/complianceConfig.js`, `src/services/platform/contracts.js`). They are not used for connections, but should be generalised before a public launch.
