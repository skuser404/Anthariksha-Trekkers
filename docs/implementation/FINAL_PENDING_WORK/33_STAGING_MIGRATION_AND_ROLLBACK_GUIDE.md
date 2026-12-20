# 33 — Staging Migration & Rollback Guide (`STAGING` Only)

**Target Project:** Anthariksha Trekkers Staging (`uygidabjpzbcmmgwnrku`) — **NEVER run against Production (`nyeuhreixmpajemmhhwb`)**.  
**Execution Method:** Supabase Dashboard (Staging project) → **SQL Editor → New Query** → paste one script cleanly and click **Run**.  
**Hard Exclusions:** Never execute files in `ROLLBACKS/` as forward steps, and never run superseded Gemini migrations `84`, `84R`, or `85`.

All relative paths below reside under `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/`.

---

## 1. Audited SQL Fixes Applied Before Owner Execution

Static schema & dependency audit across Steps `98`–`101` caught and fixed the following blockers before handoff:

1. **Step `100` (`100_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS.sql`):**
   - Replaced non-existent `public.is_admin_authenticated()` in `google_integration_admin_read` RLS policy with real IAM helpers (`public.is_admin()`, `public.has_admin_permission('settings', 'edit') and public.admin_session_valid()`, `public.fn_can_manage_trek_operations()`).
   - Removed non-existent `updated_at = now()` inside `admin_retry_failed_campaign_emails` (`public.email_campaign_recipients` in Step `35` only defines `created_at` and `sent_at`).
   - Added fail-closed `do $$` preflight block verifying `public.group_communication_campaigns`, `public.email_campaign_recipients`, `public.audit_log`, `public.admin_session_valid()`, `public.is_admin()`, `public.has_admin_permission(text,text)`, and `public.fn_can_manage_trek_operations()`.
2. **Step `101` (`101_CERTIFICATE_BATCH_WORKFLOW.sql`):**
   - Replaced non-existent `public.is_admin_authenticated()` in `certificate_batches` and `certificate_batch_items` RLS policies and split `SELECT` / `INSERT` / `UPDATE` into explicit least-privilege policies aligned with `CertificateManagementView.jsx`.
   - Added fail-closed `do $$` preflight block verifying `public.treks`, `public.bookings`, `public.trek_certificates`, `public.audit_log`, `public.is_admin()`, `public.admin_session_valid()`, `public.has_admin_permission(text,text)`, and `public.fn_can_manage_trek_operations()`.
3. **Step `99` (`99_TREK_LEAD_OPERATIONS_SUITE.sql`):**
   - Hardened `fn_can_manage_trek_operations()` and its preflight to enforce `public.has_admin_role(array['super_admin','admin','booking_admin','support_admin'])` and `public.admin_session_valid()`, preventing suspended or non-MFA admin sessions from passing raw table lookups.

---

## 2. Prior Staging Prerequisite Order (`S00` → `97`, Unchanged)

Follow [`04_SQL_EXECUTION_ORDER.md`](./04_SQL_EXECUTION_ORDER.md): `S00` → `65` → read-only verifications (`63`, `69`, `71`, `73`, `S01`, `75`, `77`) → (`53` / `54` / `58` / `59` / `64`) → consolidated remediation (`78`..`83` + re-run `S01`) → `S02` *(must read `no` for `84_NY27`)* → `90` → `91` → `92` → `93` → `94` → `95` → `96` → `97`.

---

## 3. Steps `98` → `101` Preflight, Exact Order & Verification Matrix

Execute **one step at a time** in the exact order below ONLY after Steps `15`, `35`, `72`, `92`, `96`, and `97` have succeeded:

| Order | File | Required Installed Prerequisites (Fail-Closed Preflight) | Expected Success / Next Verification Query |
| --- | --- | --- | --- |
| **20** | `98_REVIEW_SETTINGS_AND_OPEN_SUBMISSION.sql` | `testimonials`, `audit_log`, `has_admin_permission(text,text)`, `admin_mfa_satisfied()`, `fn_testimonials_guard()` (Steps `12`, `15`, `17`, `45`, `96`) | Clean `COMMIT`. Run `98V_REVIEW_SETTINGS_AND_OPEN_SUBMISSION_VERIFICATION.sql` → all `5` check rows return `ok = true`. |
| **21** | `99_TREK_LEAD_OPERATIONS_SUITE.sql` | `trek_lead_profiles`, `trek_departures`, `collection_reports`, `audit_log`, `has_admin_permission(text,text)`, `has_admin_role(text[])`, `admin_session_valid()` (Steps `15`, `35`, `72`) | Clean `COMMIT`. Run `99V_TREK_LEAD_OPERATIONS_VERIFICATION.sql` → `9` `trek_lead_*` tables `'present'`, `7` functions present, `ops-evidence` bucket `is_public = false`. |
| **22** | `100_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS.sql` | `group_communication_campaigns`, `email_campaign_recipients`, `audit_log`, `admin_session_valid()`, `is_admin()`, `has_admin_permission(text,text)`, `fn_can_manage_trek_operations()` (Steps `15`, `35`, `99`) | Clean `COMMIT`. Run `100V_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS_VERIFICATION.sql` → `has_google_config_table`, `has_save_fn`, `has_retry_fn`, `has_rls_policy` all `true`; both RPCs `is_security_definer = true` with `search_path=pg_catalog, pg_temp`. |
| **23** | `101_CERTIFICATE_BATCH_WORKFLOW.sql` | `treks`, `bookings`, `trek_certificates`, `audit_log`, `is_admin()`, `admin_session_valid()`, `has_admin_permission(text,text)`, `fn_can_manage_trek_operations()` (Steps `15`, `35`, `92`, `99`) | Clean `COMMIT`. Run `101V_CERTIFICATE_BATCH_WORKFLOW_VERIFICATION.sql` → `has_batches_table`, `has_items_table`, `has_approve_fn`, `has_batches_rls_policies` (3 policies), `has_items_rls_policies` (3 policies) all `true`. |

---

## 4. Emergency Reverse Rollbacks (Do Not Run Forward)

1. `ROLLBACKS/101R_CERTIFICATE_BATCH_WORKFLOW_ROLLBACK.sql`
2. `ROLLBACKS/100R_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS_ROLLBACK.sql`
3. `ROLLBACKS/99R_TREK_LEAD_OPERATIONS_ROLLBACK.sql`
4. `ROLLBACKS/98R_REVIEW_SETTINGS_AND_OPEN_SUBMISSION_ROLLBACK.sql`

*(Deferred `60_ONLINE_PAYMENT_GATEWAY_MIGRATION.sql` / `61` / `60R` remains disabled pending Razorpay contract approval.)*
