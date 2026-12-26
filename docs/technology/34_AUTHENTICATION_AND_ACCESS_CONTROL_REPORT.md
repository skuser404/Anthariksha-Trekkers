# 34 — Authentication & Access Control Report

**Scope:** `src/lib/auth.js`, `src/admin/iamPolicy.js`, `src/admin/AdminRouter.jsx`, `src/admin/Login.jsx`, `src/admin/iam/`, `src/trekLead/TrekLeadPortal.jsx`, `src/components/auth/CustomerAuthPanel.jsx`, `src/app/AppRouter.jsx`, `supabase/functions/admin-secure-ops/{iam.ts,authz.ts}`, and `15_ADMIN_IAM_CORE_MIGRATION.sql`.

## 1. Actual Configured Role Architecture (11 Admin Roles + 1 Field Portal Role)
The codebase actually configures **11 admin roles** (the prompt asked for an 8-role matrix because SQL comment `15_ADMIN_IAM_CORE_MIGRATION.sql:9` mentions "8 legacy role keys" referring to the 7 legacy keys + `super_admin`):
- **4 Tier Roles:** `super_admin`, `admin`, `editor`, `viewer`
- **7 Legacy Roles:** `root_infra_admin`, `security_admin`, `content_admin`, `booking_admin`, `finance_admin`, `support_admin`, `read_only_auditor`
- **Separate Non-Admin Field Role:** `trek_lead` (isolated in `trek_lead_profiles`, never grants Control Room access)

### Exact Permission Matrix (`src/admin/iamPolicy.js:31-105` mirrored from `15_ADMIN_IAM_CORE_MIGRATION.sql:111-184`)
`★` = `super_admin_grant_only` · `coupons` capability is role-gated (`super_admin`, `admin`, `finance_admin`, `booking_admin`).

| Domain | Permissions | `super_admin` | `admin` | `editor` | `viewer` | `content_admin` | `finance_admin` | `booking_admin` | `support_admin` | `security_admin` | `root_infra_admin` | `read_only_auditor` |
|---|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Treks** | `view / create / edit / publish / delete` | All | All | `V,C,E` | — | All | `V,E,P` | — | — | — | — | `V` |
| **Bookings** | `view / update / approve / export` | All | `V,U,A` | — | — | — | All | `V,U,A` | `V,U,A` | — | — | `V` |
| **Reviews** | `view / moderate / publish / unpublish` | All | All | `V` | — | All | — | — | — | — | — | `V` |
| **Gallery** | `view / upload / approve / publish / delete` | All | All | `V,U` | — | All | — | — | — | — | — | `V` |
| **CMS** | `view / create / edit / publish` | All | All | `V,C,E` | — | All | `V,E,P` | — | — | — | `V,E,P` | `V` |
| **Members** | `view / invite★ / suspend★ / manage_roles★` | All | `V` | — | — | — | — | — | — | `V` | `V` | — |
| **Analytics** | `view / export` | All | `V` | — | — | `V` | All | `V` | — | — | — | `V` |
| **Security** | `view / manage★` | All | `V` | — | — | — | — | — | — | All | All | `V` |
| **Audit** | `audit.view` | ✅ | — | — | — | — | — | — | — | ✅ | ✅ | ✅ |

## 2. Phase 2 Remediations Applied
- **`use_recovery_code` hardened (`iam.ts:280-313`):** now verifies `profiles.role === 'admin' && (account_status || 'active') === 'active'` in addition to `admin_role_assignments`, revokes `admin_sessions` + `privileged_sessions` even if `deleteAllFactors` fails, and fails closed (`500`) if session revocation returns an error.
- **`GroupPicturesManager.jsx:19` RBAC drift fixed:** `MANAGER_ROLES` updated to `['super_admin', 'admin', 'content_admin']` matching `iamPolicy.js:76` and SQL `15_:158`.
- **`AdminRouter.jsx:55` health check timeout:** added 6-second `AbortController` cleanup so hung endpoints never leave health checks dangling.
- **`TrekLeadPortal.jsx:546` evidence upload path:** replaced user-supplied filename slice with UUID-safe naming (`plans/${activePlan.id}/${uuid}.${ext}`), removing `..` path sequence risk.

## 3. Verified Strong Controls & Open Backlog
- **Strong / Verified:** PKCE (`flowType: 'pkce'`, `detectSessionInUrl: false`), `anth-auth` storage key, fail-closed `AdminRouter` → `profiles` → `admin_role_assignments` → AAL2 MFA → DB-bound `admin_session_valid()`, `fn_admin_assignments_guard` & `fn_profiles_guard` blocking self-escalation, 15m AAL2 step-up TTL, safe redirect validation (`safeInternalPath`/`resolveReturnPath`), non-enumerating customer auth messages, `test:auth` `19/19`, `test:iam` `55/55`.
- **Open (Non-Blocking for Local/Staging):**
  1. Enable **Leaked Password Protection** in Supabase Auth Dashboard (Staging Advisor WARN `auth_leaked_password_protection`).
  2. Decide **Trek Lead MFA** policy and add client lockout/password-reset UX to `TrekLeadPortal.jsx` (`P2`).
  3. Add inner runtime `ErrorBoundary` inside `TrekLeadPortal` so runtime crashes don't show download error text (`P3`).
  4. `RecoveryCodesGate` 10s timeout fails open to dashboard UI (server DB still enforces AAL2/session/permissions — `P3`).
  5. Live authenticated multi-account Staging E2E (customer vs Trek Lead A vs Trek Lead B vs Admin + MFA) remains pending owner deploy approval.
