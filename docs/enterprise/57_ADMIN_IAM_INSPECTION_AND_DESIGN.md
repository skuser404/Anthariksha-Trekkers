# Admin IAM: Phase A Inspection & Phase B Design

**Date:** 2026-11-28
**Status:** Inspection complete. Design proposed for approval. **Nothing has been implemented**, no source or SQL file was changed, and nothing was run remotely. Production `nyeuhreixmpajemmhhwb` was not contacted.
**Inputs reviewed:**
- Migrations 01–14 (`ANTHARIKSHA_STAGING_SQL/`)
- `src/lib/{supabase,auth,consent}.js`
- `src/admin/*` (router, context, MFA, login, Security Ops)
- `supabase/functions/admin-secure-ops/*`, `supabase/config.toml`, `vite.config.js`, `scripts/envGuard.mjs`
- `.gitignore` and env files (key names only)
- git history (14 commits)
- `dist/`
- Supabase Auth docs: identity linking, sessions, MFA, rate limits, password security (fetched 2026-11-28)

---

## Part A: Inspection findings

### A1. Current authentication
| Area | Today |
|---|---|
| Client | supabase-js 2.106, PKCE flow, session persisted in **localStorage** (`anth-auth`) with auto-refresh. The app sets **no cookies**, so tokens are JavaScript-readable and **not HttpOnly**. |
| Admin login (`/control-room`) | Email + password only (`src/admin/Login.jsx`). The 5-attempt / 10-minute lockout is **client-side only**. |
| Customer login (`/login`) | Email/password, sign-up, password reset, recovery mode, and **Google OAuth via `signInWithOAuth` (PKCE)** when the provider is enabled (`useAuthProviders` reads `/auth/v1/settings`). |
| Shared session | Customer and admin use the same session store. A Google sign-in on `/login` is also a session on `/control-room`, where the admin gate applies. |
| Admin gate | `AdminRouter` + `adminAccess.js`: active `admin_role_assignments` row + `profiles.role='admin'` + active account, then MFA per `require_mfa` (enrolled factor ⇒ AAL2). |
| Idle timeout | 30 min, **client timer only** (`AdminRouter`). No maximum session lifetime. |

### A2. Roles & permissions
- **8 role keys** in `admin_role_assignments.role_key`: super_admin, root_infra_admin, security_admin, content_admin, booking_admin, finance_admin, support_admin, read_only_auditor. There is one row per user and no per-permission grants.
- **Server enforcement:** `has_admin_role(text[])` is used in RLS across about 49 tables and Storage. `super_admin` passes every check. `is_admin()` excludes the auditor.
- **Client:** `ROLE_CAPABILITIES` in `adminSessionContext.jsx` (navigation only).
- **Making someone an admin needs the SQL editor:** `profiles.role` is writable only by owner or service role, because `authenticated` holds column UPDATE on only 4 self-edit columns.

### A3. MFA (after migration 11 and the Round-5 frontend)
- TOTP enrollment (QR + hidden setup key) and challenge, using the Supabase MFA APIs.
- AAL2 is required when `require_mfa` is set or a factor exists.
- Lockout signs the session out after 5 failures.
- `admin_mfa_satisfied()` applies the same rule server-side.
- **Missing:** recovery mechanism, factor management (list / add backup / remove), and audit of MFA changes.

### A4. `privileged_sessions` (after migration 11)
- Columns: `id, user_id, aal_level, operation_scope, expires_at, revoked_at, auth_session_id, created_at`.
- 15-minute step-up, bound to the JWT `session_id`. Open, validate, revoke and restore RPCs check MFA and binding, and open/revoke are audited.

### A5. `admin-secure-ops` Edge Function
- **Actions:** `health`, `test_smtp`, `send_test_email`, `generate_encrypted_backup_manifest`.
- **Checks:** verifies the token (`getUser(token)`), reads AAL from the verified claim, requires an active assignment, an action-role allowlist, AAL2 when MFA is required, and a step-up bound to the auth session.
- **Gaps:**
  - `Access-Control-Allow-Origin: *`
  - The rate limit is **in-memory per isolate**, so it isn't durable across instances.
  - There are no member-management actions, so service-role user administration doesn't exist yet.
- `config.toml` sets `verify_jwt = true`.

### A6. Audit log
- Columns: `audit_log(id bigserial, actor, action, entity, entity_id, meta jsonb, created_at)`.
- After migration 11 it is **server-write-only** (no client INSERT/UPDATE/DELETE). Readers are super, security, root_infra and auditor.
- **Missing:** `result`, the session/request identifier, and events for role changes, member status, MFA changes, identity linking, password changes and logins.

### A7. Cookie consent: largely implemented already
- `CookieConsent.jsx` + `lib/consent.js`: Strictly Necessary, Functional, Analytics and Marketing. Optional categories default **off**.
- **Accept All / Reject Optional / Customize** are equally prominent. Withdrawal is supported, and choices are stored with policy version and timestamp (`anth:consent:v1`).
- Consent is logged to `cookie_consent_logs`, which is insert-only with `user_id` bound to `auth.uid()`.
- **No analytics or marketing trackers exist** in source, `index.html` or `public/`. The Google Maps embed is gated behind Functional consent.
- **Gaps:**
  - Anonymous clients can insert every column, including a back-dated `created_at`.
  - There's no admin configuration or statistics screen.

### A8. Google OAuth
- Code path exists for customers (`signInWithGoogle`, `/login?code=` exchange). Provider status is detected at runtime, and `VITE_GOOGLE_AUTH_ENABLED` is a client-only hint.
- **Provider configuration (Google Cloud client + Supabase Auth settings) can't be verified from the repo.** It lives in the Supabase dashboard.
- The admin login page has no Google option.
- **Supabase facts (docs):**
  - Social sign-in is **AAL1**, so Google never satisfies AAL2 by itself.
  - Supabase **automatically links identities with the same email** to one user. The exact verified-email conditions sit on a docs sub-page that couldn't be fetched, so they **must be confirmed in staging QA**.
  - Manual linking (`linkIdentity`) is in beta.

### A9. Session limits (Supabase facts)
- Access tokens last 5 minutes to 1 hour. Refresh tokens are single-use and never expire on their own.
- **Time-boxed sessions and inactivity timeout are only on Pro plans and above.** The staging plan is unknown.
- Auth rate limits are configurable:
  - `/verify` and sign-in endpoints: 30 requests / 5 min per IP;
  - token endpoint: 150 / 5 min;
  - built-in email provider: 2 emails per hour (so custom SMTP is needed for invitations at any volume).
- Leaked-password protection (HaveIBeenPwned) and minimum password length are Auth settings.

### A10. Secret exposure review (sanitized: types and locations only, no values)
| Scope | Result |
|---|---|
| Tracked files (330) | **No findings** |
| Untracked, not ignored (236; would be committed by `git add -A`) | 1 publishable key in `.env.staging.example` and doc 32. Public by design, but the example file should hold a placeholder. |
| Git history (14 commits, all refs) | 1 publishable key (production) in `public/diag.html` and old `.env.example` revisions. Public by design. |
| Build output `dist/` | Staging publishable key only (expected: it is the client key) |
| Critical types searched (none found anywhere) | Supabase service-role / `sb_secret_` keys, service-role JWTs, Postgres URLs with password, Google OAuth client secrets (`GOCSPX-`), Google API keys, private keys, AWS keys, GitHub tokens, Resend keys, assigned `SMTP_*` / `JWT_SECRET` / `BACKUP_ENCRYPTION_KEY` |
| Env files | `.env`, `.env.local` and `.env.staging.local` are git-ignored and hold `VITE_` keys only (URL, anon key, flags). No server secret appears in any `VITE_` variable. |
| `.github/` | Absent (no CI workflows) |

**Hazard:** `.env.local` points at **production**. A plain `npm run build` (production mode) builds against production; staging builds must use `npm run build:staging`. `envGuard` blocks cross-environment mismatches. **No rotation is required** by these findings.

### A11. Security gaps discovered (ranked)
| # | Severity | Finding |
|---|---|---|
| G1 | **Critical** | **Privilege escalation:** the `ara_admin_manage` RLS policy lets `security_admin` and `root_infra_admin` insert or update **any** `admin_role_assignments` row. They can grant themselves or anyone `super_admin`, and demote or deactivate the primary admin. The UI does this with a direct `upsert` by UUID (`SecurityOperationsView.jsx`). |
| G2 | High | The step-up before role assignment is **UI-only**. The upsert isn't conditioned on a privileged session in the database. |
| G3 | High | Role changes are **not audited**, despite the "updated & audited" toast. |
| G4 | High | No server-side maximum session lifetime or idle timeout (client timer only). Suspension doesn't kill existing refresh tokens. |
| G5 | Medium | "Emergency revoke other sessions" revokes only the **caller's own** other sessions, not other members'. |
| G6 | Medium | No MFA recovery or factor management, so a lost device needs the dashboard owner. |
| G7 | Medium | Edge CORS `*` and an in-memory rate limit. |
| G8 | Low | The consent log accepts a client-supplied `created_at`. |
| G9 | Low | `.env.staging.example` contains a real publishable key, and `.env.local` targets production for the default build. |

---

## Part B: Proposed design

### B1. Principles
- Reuse `admin_role_assignments`, `has_admin_role`, `admin_mfa_satisfied`, `privileged_sessions`, `audit_log`, `admin-secure-ops`, the existing MFA screens and the existing consent system. **No parallel auth system.**
- Supabase Auth only: passwords, invites, OAuth and TOTP all go through its APIs. Nothing custom for password or TOTP.
- Every privilege decision is made in Postgres (RLS + SECURITY DEFINER RPCs) or in the Edge Function. The UI only reflects it.
- **Deny by default.** A permission exists only if granted. `super_admin` is the only implicit allow.

### B2. Role & permission model
**Tiers (new role keys):** `super_admin`, `admin`, `editor`, `viewer`. The 8 existing keys stay valid as **legacy templates**, so no existing policy breaks.

**Permission catalogue (`module.action`):**

| Module | Actions |
|---|---|
| treks | view, create, edit, publish, delete |
| bookings | view, update, approve, export |
| reviews | view, moderate, publish, unpublish |
| gallery (incl. group pictures) | view, upload, approve, publish, delete |
| cms | view, create, edit, publish |
| members | view, invite, suspend, manage_roles |
| analytics | view, export |
| security | view, manage |
| audit | view |

**Default grants (✓ = granted; members can receive extra per-person grants or explicit denies):**

| Permission | super_admin | admin | editor | viewer |
|---|---|---|---|---|
| treks.view / cms.view / gallery.view / reviews.view | ✓ | ✓ | ✓ | assigned only |
| treks.create / edit, cms.create / edit, gallery.upload | ✓ | ✓ | ✓ | – |
| treks / cms / gallery / reviews publish, gallery.approve, reviews.moderate | ✓ | ✓ | – (grantable) | – |
| treks.delete, gallery.delete | ✓ | ✓ | – | – |
| bookings.view / update / approve | ✓ | ✓ | – | assigned only |
| bookings.export, analytics.export | ✓ | grantable | – | – |
| analytics.view | ✓ | ✓ | – | assigned only |
| members.view | ✓ | ✓ | – | – |
| members.invite / suspend | ✓ | – (grantable, never for admins or super admins) | – | – |
| members.manage_roles | ✓ | – | – | – |
| security.view | ✓ | ✓ | – | – |
| security.manage | ✓ | – | – | – |
| audit.view | ✓ | grantable | – | – |
| Create a super_admin | **primary super admin only** (AAL2 + step-up) | never | never | never |
| Secrets / credentials | none of them in the browser; server secrets live in Supabase only | | | |

**Legacy mapping (unchanged behaviour):**
- content_admin ≈ editor + publish / moderate
- booking_admin ≈ bookings view / update / approve
- finance_admin ≈ bookings view / export + coupons
- support_admin ≈ bookings view / update
- security_admin ≈ security view / manage + audit view + members.view (**role management removed, closing G1**)
- root_infra_admin ≈ security / infra
- read_only_auditor ≈ viewer + audit.view

**New objects:**
- `admin_permissions` (catalogue)
- `admin_role_permissions` (defaults per role key)
- `admin_member_permissions` (per-user grant/deny, `granted_by`, `expires_at`)
- `has_admin_permission(module, action)`

`has_admin_permission` requires an active member, a valid admin session (B6) and MFA satisfied. It allows `super_admin`; otherwise it allows only if a grant exists and no deny does. Policies for the brief's modules move from `has_admin_role(...)` to `has_admin_permission(...)` table by table. INSERT maps to create, UPDATE to edit, DELETE to delete. Publish and approve state changes are checked in the existing guard triggers and RPCs.

### B3. Member management & primary-admin protection
- **Direct table writes to `admin_role_assignments` are revoked for clients.** This closes G1 and G2. All changes go through audited RPCs: `admin_set_member_role`, `admin_set_member_permissions`, `admin_suspend_member`, `admin_reactivate_member`, `admin_remove_member`. Each requires `members.*`, AAL2 and a privileged session bound to the current auth session.
- `admin_role_assignments` gains:
  - `is_primary boolean` (unique where true);
  - `onboarding_status` (`invited` / `password_set` / `active`);
  - `invited_at`, `activated_at`.
- **Guard trigger:**
  - the primary row can't be demoted, deactivated, deleted or have `require_mfa` turned off by anyone except the database owner;
  - only the primary super admin can grant `super_admin`;
  - nobody can change their own role.
- Suspension:
  - sets `profiles.account_status='suspended'` and `is_active=false`, so the next query is denied;
  - revokes admin and privileged sessions;
  - the Edge Function **bans** the Auth user, so their refresh tokens stop working.

### B4. Primary super admin bootstrap (one time)
1. **Account and ownership:** the project owner invites the email from Supabase Dashboard → Auth → Invite user. Supabase sends a single-use, expiring link. The owner of the mailbox opens it, which confirms the email, and sets a password on `/control-room/setup`.
2. **Authorization:** the project owner runs `18_IAM_BOOTSTRAP_PRIMARY_ADMIN.sql` in the staging SQL editor. Only the project owner can do this, which is the explicit authorization. The email is entered **at run time and is not committed** (the GitHub repo is public).

   The function is executable **only by the database owner** (`postgres`), never by API roles. It checks:
   - no primary exists yet (a singleton `admin_bootstrap_state` row prevents a second run);
   - exactly one `auth.users` row has that email;
   - `email_confirmed_at` is set;
   - a password is set.

   It then sets `profiles.role='admin'` and inserts the assignment (`super_admin`, `is_primary=true`, `require_mfa=true`). It writes an audit row with actor = the database owner, records the target user id, and prints the user id for the owner to confirm.
3. **First admin sign-in:** MFA enrollment is forced (QR → code → AAL2) before any dashboard access.
4. **Username:** the owner's chosen username is stored as `profiles.username`. This is a new nullable, unique, validated column. Sign-in stays email-based, because Supabase Auth has no username login.

### B5. Member onboarding (invite → password → MFA)
1. A super admin (or an admin holding `members.invite`) invites by email and chooses a role (never `super_admin` unless primary). The Edge action `invite_member` calls `auth.admin.inviteUserByEmail` (service role) with redirect `/control-room/setup`. It creates an `admin_invitations` row: hashed email, role, `invited_by`, `expires_at` (configurable, default 72 h), status `pending`. It also creates an inactive assignment and writes an audit row.
2. **Link:** Supabase's invite token is single-use and expires per the Auth email-OTP expiry setting. `admin_invitations` adds an app-level expiry and single consumption. `resend_invitation` issues a new link, extends the expiry and is audited.
3. On `/control-room/setup` (PKCE exchange), the user must set a new password via `auth.updateUser`. Then the RPC `complete_admin_onboarding()` checks that:
   - the invitation is pending and not expired;
   - the auth email matches;
   - the email is confirmed;
   - a password is set.

   It activates the assignment, marks the invitation consumed, and writes an audit row. Until then `AdminRouter` routes only to setup; the dashboard and every `has_admin_*` check stay denied because the assignment is inactive.
4. MFA enrollment is forced (existing screen), then AAL2, then the dashboard.

### B6. Sessions (server-enforced)
- **`admin_sessions` registry** keyed by `(user_id, auth_session_id)`: `created_at`, `last_seen_at`, `revoked_at`, `revoked_reason`. It is created and refreshed by the RPC `touch_admin_session()`, which the client calls every 2 minutes while active.
- **`admin_security_settings`** (singleton, super-admin editable, audited): `idle_timeout_minutes` (default 30), `max_session_hours` (8), `invitation_expiry_hours` (72), `step_up_minutes` (15).
- **`admin_session_valid()`** is checked inside `has_admin_role` and `has_admin_permission`. The row must exist and not be revoked, `now - created_at < max`, and `now - last_seen_at < idle`. An expired session loses all admin data access **server-side**; the UI warns at 2 minutes and signs out.
- **Password change:** an `auth.users` trigger on `encrypted_password` revokes that user's admin and privileged sessions and writes an audit row. **This needs confirmation on staging** that triggers on `auth.users` columns are permitted; one already exists for sign-up.
- **Supabase Pro** time-box and inactivity settings should also be enabled if available, for defence in depth.
- **Already in place:** step-up binding, PKCE, refresh-token rotation, and Supabase Auth rate limits (configure as in B11).

### B7. MFA recovery & factor management
- A factor management screen lists factors, adds a **backup authenticator** (Supabase allows several factors), and removes a factor. Removal requires AAL2 and leaves at least one when MFA is required. All changes are audited, using an `auth.mfa_factors` trigger (confirm on staging).
- **Recovery codes (if approved):** `generate_admin_recovery_codes()` (AAL2) returns 10 codes **once**. They are stored as salted hashes (pgcrypto `crypt`) and regenerating revokes the old set. Use goes through the Edge `use_recovery_code` action (AAL1 + code + rate limit):
  1. a constant-time hash check consumes one code;
  2. the service role deletes the lost factors (`auth.admin.mfa.deleteFactor`);
  3. privileged sessions are revoked;
  4. an audit row is written and the owner is emailed;
  5. MFA re-enrollment is then forced.
- **Assisted reset** for other members: a super admin action (AAL2 + step-up + reason), audited and emailed.
- **Primary admin who has lost everything:** out-of-band reset by the Supabase project owner (documented runbook).

### B8. Google OAuth
- Add "Continue with Google" to the admin login (the same PKCE code path).
- An OAuth session is **AAL1**. `AdminRouter` still requires the TOTP challenge, so Google never bypasses MFA. Roles are keyed by user id, so the primary admin keeps the role across sign-in methods.
- **Linking:**
  - Supabase auto-links same-email identities;
  - admin access additionally requires `email_confirmed_at`;
  - every new identity is audited (`auth.identities` trigger, confirm on staging);
  - manual `linkIdentity` is offered only in an AAL2 session.
- **Manual configuration (owner):**
  1. Create a Google Cloud OAuth client (web).
  2. Set the authorized redirect URI to `https://uygidabjpzbcmmgwnrku.supabase.co/auth/v1/callback`.
  3. Enable Google in Supabase → Auth → Providers. The client secret goes there only.
  4. Set the Site URL and the redirect allow-list to the staging domain and `http://localhost:5173`.

### B9. Audit
- **New `audit_log` columns:** `result` (`success|failure|denied`), `auth_session_id`, `request_id`.
- **Writer:** one internal helper `fn_audit(...)`, not executable by clients. The table stays server-write-only.
- **Events:**
  - invitation sent, resent, accepted or expired;
  - first login / onboarding completion;
  - password change;
  - MFA enroll / remove / recovery;
  - identity linked;
  - privileged step-up, session create / revoke / expire;
  - role, permission and member-status changes;
  - security-settings changes;
  - content publish (existing triggers).
- **Never logged:** passwords, tokens, TOTP codes, recovery codes, OAuth secrets.
- **Login failures:** happen inside Supabase Auth, so the app can't log them trustworthily. Super admins get a **read-only view of `auth.audit_log_entries`** through a SECURITY DEFINER RPC (confirm availability on staging). Client-reported failures aren't accepted as audit records.

### B10. Cookie consent
Keep the existing system. Add:
- column-restricted inserts on `cookie_consent_logs` (server sets `created_at`; closes G8);
- an admin "Cookie Consent" screen showing the current policy version, aggregated accept/reject stats, and a "require re-consent" version bump (super admin, audited);
- tests for accept, reject, customize and withdraw, plus a "no optional script before consent" check.

**Cookie attributes:** the app sets no cookies. The Supabase session lives in localStorage and is **not HttpOnly**. Moving to HttpOnly cookie sessions needs a server tier (for example Vercel functions with `@supabase/ssr`), which is outside this static-SPA architecture. It's listed as future work rather than claimed.

### B11. Rate limiting & brute force
- **Supabase Auth limits:** recommend verify 10 / 5 min and sign-in 10 / 5 min per IP for staging, leaked-password protection on, and minimum password length 12.
- **Client lockouts:** the existing ones stay as UX.
- **Edge:** replace the in-memory limiter with a durable `admin_rate_limits` table for sensitive actions (invite, recovery-code use, MFA reset), and restrict CORS to an `ALLOWED_ORIGINS` secret.

### B12. Admin UI modules
- Admin Overview (security KPIs)
- Members & Invitations
- Roles & Permissions
- MFA & Authentication (own factors, recovery codes)
- Active Sessions
- Security Events
- Audit Logs (filterable, with result and session)
- Cookie Consent
- Login & OAuth (read-only provider status + setup checklist; **no secrets shown**)
- Security Policies (timeouts)

Destructive actions use confirmation and reason dialogs. Everything is responsive and accessible, using the existing admin primitives.

### B13. Migration & deployment plan (staging only, manual)
| File | Type | Contents |
|---|---|---|
| `15_ADMIN_IAM_CORE_MIGRATION.sql` | MIGRATION | permission catalogue and grants, assignment columns, guard trigger, primary protection, member RPCs, revoke direct writes (G1, G2, G3), `profiles.username` |
| `16_ADMIN_SESSIONS_RECOVERY_AUDIT_MIGRATION.sql` | MIGRATION | `admin_sessions`, `admin_security_settings`, session check in `has_admin_role` / `has_admin_permission`, auth triggers (password, MFA factors, identities), recovery codes, audit columns, `admin_rate_limits` |
| `17_POLICY_PERMISSION_AND_CONSENT_MIGRATION.sql` | MIGRATION | module policies → `has_admin_permission`; consent-log column grants |
| `18_IAM_BOOTSTRAP_PRIMARY_ADMIN.sql` | MANUAL / ONE-TIME | bootstrap function call with run-time email |
| `19_IAM_VERIFICATION.sql` | READ_ONLY | PASS / FAIL / BLOCKED checks for 15–18 + 28 treks |

**Edge Function changes:**
- new actions: `invite_member`, `resend_invitation`, `suspend_member`, `reactivate_member`, `revoke_member_sessions`, `reset_member_mfa`, `use_recovery_code`;
- CORS allowlist;
- durable rate limit.

**New secrets:** only `ALLOWED_ORIGINS` (not sensitive). The service role is already present in the Edge runtime. Deployment commands are written but **not executed**.

### B14. Testing: what can and can't be proven locally
- **Locally (Node tests):**
  - permission evaluation and role matrices;
  - primary-admin and privilege-escalation guards (logic mirror plus SQL static checks);
  - invitation expiry and reuse logic;
  - session idle / max / revocation logic;
  - Edge handler actions with mocked Supabase (AAL1 rejected, AAL2 accepted, suspended member, cross-session step-up, expired step-up);
  - consent state machine (accept, reject, customize, withdraw, no optional loader before consent);
  - secret scan over tracked files, history and `dist/`;
  - `npm run build:staging`.
- **Only on staging (manual QA checklist provided):** real invite email and link expiry, password setup, TOTP with a real authenticator, Google OAuth and linking behaviour, Auth triggers on `auth.*`, Pro session settings, and Auth rate limits. These can't honestly be marked "working" until run on staging.

### B15. Risks
- Adding the session check to `has_admin_role` touches every admin RLS evaluation. It's mitigated by a primary-key lookup and a staged rollout (the `16` verification runs before `17`).
- Triggers on `auth.users`, `auth.mfa_factors` and `auth.identities` depend on Supabase permissions for `postgres`. Each is wrapped so the migration still commits and reports `BLOCKED` if not permitted.
- The built-in Supabase email provider allows only 2 emails per hour, so invitations need custom SMTP configured in Supabase Auth.

### B16. Decisions needed before Phase C
1. Role model (B2): add the 4 tiers + permission grants while keeping the 8 legacy keys (recommended), or replace them.
2. Primary-admin email handling (B4): run-time entry, not committed (recommended, since the repo is public).
3. MFA recovery (B7): recovery codes + assisted reset (recommended), or a backup authenticator + owner reset only.
4. Session enforcement (B6): app-enforced registry (works on any plan; recommended), with or without Supabase Pro time-boxing.
