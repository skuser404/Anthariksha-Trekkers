# Admin Control Centre Acceptance Report (E8) — Anthariksha Trekkers

**Assessment Date:** 2026-11-27  
**Scope:** All Control Centre Views (`src/admin/Dashboard.jsx`, `AdminRouter.jsx`, `adminSessionContext.jsx`, `src/admin/editors/*`, `src/admin/modules/*`)  
**Status:** **CODE COMPLETE & LOCALLY HARDENED / LIVE DB-BACKED MUTATION E2E PENDING E5 & E7**  

---

## 1. Local Defects Found & Remediated During E8 Audit

| Module | Issue Identified | E8 Code Fix Applied |
|---|---|---|
| `src/admin/modules/EmailSmtpView.jsx` | Allowed selecting insecure `'none'` (plaintext) encryption despite Edge rejecting it (`400`); missed `canMutate()` check in `testConnection` & `sendLiveTestEmail`; delivery logs omitted timestamp & error summary. | Removed `'none'` option (`starttls` & `tls` only), added `canMutate()` guards, and surfaced `created_at` + redacted `error_message` in delivery logs. |
| `src/admin/modules/EnterpriseCmsViews.jsx` | `createFaq`, `createBanner`, `createDestination` omitted `canMutate()` UI guards; `MediaLibraryView.onDelete` deleted storage objects without user confirmation. | Added `canMutate()` guards on all 3 creation handlers and added explicit `window.confirm()` before storage deletion in `MediaLibraryView`. |
| `src/admin/modules/CloudAndBackupView.jsx` | Client backup export (`exportVerifiedBackup`) ignored `res.error` per table and risked exporting incomplete empty arrays silently; lacked visible restore-proof disclaimer badge; `saveBackupPolicy` lacked `canMutate()` guard. | Fail-closed error abort when any table read returns `res.error`, added `canMutate()` guard on `saveBackupPolicy`, and added explicit `Restore Proof Status: Unverified (restorable_verified = false)` banner. |
| `src/admin/modules/SecurityOperationsView.jsx` | `revokeOtherSessions` lacked confirmation dialog & `canMutate()` guard; `logIncident`/`advanceIncident` lacked `canMutate()`; active/MFA flags were hidden in `roles` table list. | Added `window.confirm()` + `canMutate()` guards and surfaced `Active/Deactivated` + `MFA Required/Optional` badges in RBAC assignment list. |
| `src/admin/modules/RevisionsApprovalsView.jsx` | `rollbackRevision` lacked confirmation dialog beyond step-up modal and showed no toast for blocked `read_only_auditor`. | Added `window.confirm()` confirmation before live snapshot restore + explicit read-only toast. |
| *Earlier Phase B Fixes Included* | `AdminRouter.jsx` (`account_status === 'suspended'` & `is_active === false` gate) and `PrivacyComplianceView.jsx` (`platformClient` + `canMutate()` guard). | Verified cleanly by `npm run test:p0` (`19/19` passed). |

---

## 2. Module-by-Module Capability & Verification Matrix

| Admin Area | Route / Component | Backend Integration & Guardrails | Verification State |
|---|---|---|---|
| **Authentication & Gate** | `/control-room` (`AdminRouter.jsx`, `Login.jsx`, `MfaEnroll.jsx`, `MfaChallenge.jsx`) | Checks `profiles.role === 'admin'`, `account_status !== 'suspended'`, and `admin_role_assignments.is_active !== false`; 30-min idle lock; 5-attempt lockout; real Supabase MFA (`TOTP`). | **Gate verified in Chromium** (`/control-room` blocks unauth & shows login gate); live DB login/MFA pending E5. |
| **Enterprise CMS Hub** | `VisualPageBuilderView`, `UnifiedCmsManagerView`, `MediaLibraryView` (`EnterpriseCmsViews.jsx`), legacy `editors/*` | Uses `platformClient.repository` + `storage`; `content_revisions` + `publish_requests`; Undo/Redo; mobile/tablet/desktop preview; upload validation & delete confirm. | **Implemented & guarded**; live DB persistence pending E5/E6. |
| **Theme Studio** | `ThemeStudioView.jsx` | 5 presets, token editor, `starts_at`/`ends_at` scheduling, CSS sanitizer (`sanitizeThemeCss`), strict `super_admin` Step-Up activation vs `content_admin` dual-approval queue. | **Implemented & guarded**; live activation/rollback pending E5. |
| **Revisions & Approvals** | `RevisionsApprovalsView.jsx` | `approve_publish_request` & `restore_content_revision` RPCs; backend dual-approval (`submitted_by <> auth.uid()`); Step-Up MFA enforcement + restore confirm. | **Implemented & SQL-verified**; live RPC run pending E5. |
| **Security Operations & Roles** | `SecurityOperationsView.jsx`, `adminSessionContext.jsx` | 8 RBAC roles (`ADMIN_ROLES`), Step-Up `open_privileged_session`, `revokeOtherSessions`, 7-stage `security_incidents`, `audit_log` stream, `privileged_sessions` table. | **Implemented & guarded**; live RBAC boundary test pending E5. |
| **Email & SMTP** | `EmailSmtpView.jsx` | Masked secret ref (`ENV:SMTP_SECRET`), TLS/STARTTLS-only UI, editable `email_templates`, masked `email_delivery_logs`, Edge `test_smtp` & `send_test_email` invocation. | **Implemented & SSRF-tested (`mocked`)**; live delivery pending E5 & E7 `SMTP_SECRET`. |
| **Cloud & Backup** | `CloudAndBackupView.jsx` | `platformClient.healthCheck()`, `inspect_database_readiness()`, AWS/GCP/Azure dry-run readiness planner (honestly marked `dry_run`), client JSON SHA-256 export, Edge AES-256-GCM export, DR `backup_policies`. | **Implemented & tested (`mocked` + code audit)**; live encrypted export & restore drill pending E5/E7. |
| **Business & Finance** | `BusinessFinanceView.jsx`, `BookingsView.jsx`, `PriceEditor.jsx` | Integer-paise `formatPaise` / `inrToPaise`, live `bookings` + `coupon_redemptions` rollup (**zero fabricated metrics**), `coupons` CRUD with Step-Up. | **Implemented**; live coupon/finance audit pending E5. |
| **Privacy Compliance** | `PrivacyComplianceView.jsx` | Views `privacy_requests`, `user_marketing_preferences`, `cookie_consent_logs`, `guardian_consents`, `user_legal_acceptances`, SDK & subprocessor audit tables; `platformClient` updates + `canMutate()`. *(Note: `compliance_settings` retention table is view-documented via `complianceConfig.js`, no direct Admin retention editor form today.)* | **Implemented & hardened**; live DSR triage pending E5. |
| **Dashboard Overview** | `Dashboard.jsx` | Responsive mobile drawer + sidebar module search filter + live `supabase` count metrics (`Active Treks`, `Recent Bookings 24h`, `Live Gallery Photos`, `Announcements Live`) + `realtime` subscription. | **Implemented**; live metrics hydration pending E5. |
