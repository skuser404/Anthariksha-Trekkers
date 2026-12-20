# 51 — MFA & Admin Role Decision Report (`F-SEC-01` & `F-SEC-03`)

**Date:** 2026-12-20  
**Repository:** `d:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`main` @ `e49853bdb2850be11a838feb0159ed73c41ba1f9`)  
**Findings Covered:** `F-SEC-01` (Step-Up MFA for Google OAuth Metadata), `F-SEC-03` (IAM `'admin'` Role Mapping in Edge `authz.ts`)  
**Status:** **DECISION DOCUMENTED — NO UNAPPROVED PRIVILEGE CHANGES MADE**

---

## 1. `F-SEC-01` — Step-Up MFA for `ops_save_google_integration`

### Current Evidence
- `supabase/functions/admin-secure-ops/authz.ts:41-46` defines:
  ```ts
  export const STEP_UP_REQUIRED_ACTIONS = new Set([
    'test_smtp',
    'send_test_email',
    'generate_encrypted_backup_manifest',
    'ops_save_sender_identity'
  ]);
  ```
- `ops_save_google_integration` is allowed only for `['super_admin', 'root_infra_admin']` and already enforces:
  - Verified Auth JWT + active `profiles` + active `admin_role_assignments`
  - MFA `AAL2` (`require_mfa !== false || hasVerifiedMfa`)
  - `admin_session_valid()`
  - `PROHIBITED_SECRET_FIELDS` check (rejects client-submitted `client_secret` / `refresh_token`)
- However, unlike `ops_save_sender_identity` (which calls `requestStepUp('sender_identity_management')` and passes `privileged_session_id`), [GoogleIntegrationsPanel.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/GoogleIntegrationsPanel.jsx#L72-L74) invokes `ops_save_google_integration` **without** `requestStepUp` or `privileged_session_id`.

### Security Impact
- **If left without step-up MFA (current):** A hijacked `AAL2` admin session that is still within its idle window could alter `oauth_client_id`, `google_workspace_domain`, `gmail_sender_email`, `drive_root_folder_id`, or `enabled_scopes` (redirecting future Drive uploads, OAuth consent flows, or Workspace domain restrictions) without fresh authenticator verification.
- **Note:** Non-secret metadata only; Google Client Secret & Refresh Token live exclusively in Edge Secrets and cannot be read or overwritten via this action.

### Recommendation (**YES — Require Step-Up MFA**)
1. Add `'ops_save_google_integration'` to `STEP_UP_REQUIRED_ACTIONS` in `supabase/functions/admin-secure-ops/authz.ts`.
2. Update `saveMetadata(...)` in `src/admin/modules/GoogleIntegrationsPanel.jsx` to call `const stepUp = await requestStepUp('google_integration_management');` and pass `privileged_session_id: stepUp?.sessionId || ''` (mirroring `ops_save_sender_identity`).
3. Leave `ops_check_google_integration` (read-only secret readiness check returning missing secret names only) exempt from step-up so diagnostics remain frictionless.
4. **Priority:** Required **before** enabling Google OAuth/Workspace integrations in Production.

---

## 2. `F-SEC-03` — IAM `'admin'` Role Mapping in `admin-secure-ops/authz.ts`

### Current Evidence
Comparing **three authoritative sources** in the repository:

| Role Key | Step `15` IAM DB Check | `src/admin/iamPolicy.js` Template | `authz.ts` `VALID_ADMIN_ROLE_KEYS` | Step `99` `fn_can_manage_trek_operations()` |
| --- | :---: | :--- | :---: | :---: |
| `super_admin` | Allowed | All 31 permissions | **Included** | **Included** |
| `admin` | Allowed | `treks.*`, `bookings.view/update/approve` (no export), `reviews.*`, `gallery.*`, `cms.*`, `analytics.view`, `members.view`, `security.view` | **Excluded** | **Included** |
| `editor` | Allowed | `treks.view/create/edit`, `cms.view/create/edit`, `gallery.view/upload`, `reviews.view` | **Excluded** | Excluded |
| `viewer` | Allowed | Empty (`[]`) | **Excluded** | Excluded |
| `root_infra_admin` (legacy) | Allowed | Security + audit + members.view + CMS edit/publish | **Included** | Via permissions |
| `security_admin` (legacy) | Allowed | Security + audit + members.view | **Included** | Excluded |
| `content_admin` (legacy) | Allowed | Treks + CMS + gallery + reviews + analytics.view | **Included** | Via `treks.edit` |
| `booking_admin` (legacy) | Allowed | `bookings.view/update/approve` + `analytics.view` | **Included** | **Included** |
| `finance_admin` (legacy) | Allowed | Treks + CMS + `bookings.*` + `analytics.*` | **Included** | Via permissions |
| `support_admin` (legacy) | Allowed | `bookings.view/update/approve` | **Included** | **Included** |
| `read_only_auditor` (legacy) | Allowed | Read-only `*.view` | **Included** | Excluded |

### Root Cause of Current Mismatch
- Migration `15_ADMIN_IAM_CORE_MIGRATION.sql` introduced four modern tier keys (`super_admin`, `admin`, `editor`, `viewer`), keeping the 7 legacy keys working.
- `supabase/functions/admin-secure-ops/authz.ts` still contains only the 8 pre-tier role keys (`super_admin` + 7 legacy roles).
- **Operational Impact Today:**
  - `editor` and `viewer` **correctly** receive `403` on all Edge Function ops (least privilege).
  - An IAM `'admin'` user **can** manage Trek Lead plans/evidence directly in Postgres (via Step `99` `fn_can_manage_trek_operations()`), **but** receives `403 Forbidden: unrecognized administrator role.` when calling `admin-secure-ops` for booking emails, Trek Lead invites/assignments, campaign batches, or certificate email dispatch.

### Recommendation (**Owner Decision Required — Narrow Opt-In Only**)
Choose one option:
- **Option A (Recommended if team uses the `'admin'` tier for daily operations):** Add `'admin'` to `VALID_ADMIN_ROLE_KEYS` and **ONLY** the operational/booking/comms actions that match its `iamPolicy.js` `bookings.update`/`approve` template:
  - `send_booking_email`, `retry_booking_email`
  - `ops_send_test_campaign_email`, `ops_process_campaign_batch`, `ops_retry_failed_campaign_emails`
  - `ops_send_certificate_batch_emails`
  - `ops_invite_trek_lead`, `ops_save_lead_assignment`, `ops_send_lead_plan_assignment`, `ops_process_lead_outbox`, `ops_expire_lead_assignments`, `ops_notify_lead_lifecycle`, `ops_record_email_status_event`
  - **Keep `'admin'` EXCLUDED from:** `health`, `test_smtp`, `send_test_email`, `generate_encrypted_backup_manifest`, `ops_save_sender_identity`, `ops_save_google_integration`, `ops_check_google_integration`.
  - **Keep `'editor'` and `'viewer'` EXCLUDED** from `VALID_ADMIN_ROLE_KEYS`.
- **Option B (Strictest least-privilege if only owner uses Edge ops):** Keep `'admin'` excluded from `authz.ts` and document `'admin'` as DB/CMS-only (note that staff assigned `'admin'` would then be unable to invite Trek Leads or send operational emails via Edge Function without also holding `super_admin` or `booking_admin`).

### Sprint Action Taken
Per strict sprint rules (*"Do not add broad privileges without evidence"*), **no changes** were made to `VALID_ADMIN_ROLE_KEYS`, `ACTION_ALLOWED_ROLES`, or `STEP_UP_REQUIRED_ACTIONS` in this sprint. Regression assertions in `test_security_remediation_sprint.mjs` confirm `editor`, `viewer`, and `admin` remain excluded pending explicit owner sign-off.
