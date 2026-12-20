# 22 — Security & Row-Level Security (RLS) Audit

**Date:** 2026-12-20  
**Scope:** End-to-end verification of RBAC permissions (`iamPolicy.js` parity), RLS posture across existing and pending migrations (Steps `01`–`101`), SQLi/SSRF resistance, and Edge Function secret isolation.

---

## 1. IAM & RBAC Matrix Integrity (`node scripts/test_iam.mjs` — `55 passed, 0 failed`)

- Exact 11-role constraint (`admin_role_assignments`) and exact super-admin/viewer/editor permission templates verified against Step `15`.
- Step-up MFA (`AAL2`) and bound `privileged_sessions` required for infrastructure, IAM role changes, invitation dispatch, member suspension, and recovery code resets.
- Admin Control Room (`Dashboard.jsx`) groups reorganized into 8 domain sections while preserving every existing view `id` and `cap` RBAC gate.

---

## 2. Row-Level Security & `SECURITY DEFINER` Audit (Steps `99`, `100`, `101`)

All newly introduced staging tables enable RLS (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`) and all new `SECURITY DEFINER` functions pin `SET search_path = pg_catalog, pg_temp`:

| Step | New Tables (RLS Enabled) | Hardened `SECURITY DEFINER` Functions (`SET search_path = pg_catalog, pg_temp`) |
| --- | --- | --- |
| `99` | `trek_lead_plans`, `trek_lead_plan_guides`, `trek_lead_plan_participants`, `trek_lead_plan_tokens`, `trek_lead_attendance_logs`, `trek_lead_plan_collections`, `trek_lead_completion_reports`, `trek_lead_report_versions`, `trek_lead_evidence_photos` | `fn_can_manage_trek_operations`, `fn_lead_can_access_plan`, `resolve_lead_plan_token`, `lead_record_plan_attendance`, `lead_submit_plan_collection`, `lead_submit_plan_report`, `admin_review_plan_report` |
| `100` | `google_integration_configs` | `admin_save_google_integration_metadata`, `admin_retry_failed_campaign_emails` |
| `101` | `certificate_batches`, `certificate_batch_items` | `admin_approve_certificate_batch` |

---

## 3. Injection, Privilege Escalation & Security Regression Suites

- `node scripts/test_security.mjs`: `7 passed, 0 failed` (same-site open-redirect guard, lead error redaction, CSP without `unsafe-inline` scripts, HSTS, `nosniff`, frame denial).
- `node scripts/test_sqli_and_rls.mjs`: `6 passed, 0 failed` (zero SQL string concatenation across Steps `01`–`38` & runtime migrations, CSV formula-injection scrubbing, Edge SSRF/header-injection blocking, 28 `public.treks` protections).
- `node scripts/test_p0_remediation.mjs`: `33 passed, 0 failed` (EnvGuard cross-environment blocking, AAL2/privileged-session enforcement, SMTP SSRF & CR/LF protection, Stage 6 RLS hardening).
- `node scripts/test_consolidated_remediation.mjs`: `16 passed, 0 failed` (structured booking consent, server-enforced `_e164` validation, report export RPC audit gate, SQL `78`–`82` integrity).
