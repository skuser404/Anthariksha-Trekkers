# 40 — Staging Execution Runbook (Owner-Approved Rollout Checklist)

**Target Environment:** **STAGING ONLY** (`uygidabjpzbcmmgwnrku`, PG `17.12.0.002`, `ap-southeast-2`)
**Do NOT execute on Production:** `nyeuhreixmpajemmhhwb` (shared database with 7 other-app marker tables).
**Current Status:** Prepared locally. **Nothing executed or deployed yet.**

## Step 1 — Pre-Execution Identity & Safety Check
1. Confirm Supabase Dashboard project selector reads **`uygidabjpzbcmmgwnrku` (Staging)**.
2. Run read-only `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/S00_STAGING_STEP_STATUS_READ_ONLY.sql` and confirm `other-application tables: 0 of 7 present`.
3. Confirm Staging backup/snapshot timestamp exists before running migrations.

## Step 2 — Database Migrations (One at a Time, Stop on Any `ok = false`)
1. `102A_FIX_CHR0_RUNTIME_BUG.sql` → `102V_OPS_EVIDENCE_STORAGE_HARDENING_VERIFICATION.sql` (confirm `11/11 ok=true`)
2. `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql` → `104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql`
3. `105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql` → `105V_CERTIFICATE_BATCH_LOCKDOWN_VERIFICATION.sql`
4. `106_VARIANT_ENQUIRY_CONTACT_CONSENT.sql` *(reconciled)* → `106V_VARIANT_ENQUIRY_CONTACT_CONSENT_VERIFICATION.sql` (confirm `4/4 ok=true`, **no 6-arg overload**)
5. `107_SECURITY_ADVISOR_HARDENING.sql` → `107V_SECURITY_ADVISOR_HARDENING_VERIFICATION.sql`
6. `108_COUPON_DIAGNOSTICS_AND_GUARDS.sql` → `108V_COUPON_DIAGNOSTICS_VERIFICATION.sql` (confirm `4/4 ok=true`)
7. `109_PHASE2_BACKEND_SCHEMA_FIXES.sql` → `109V_PHASE2_BACKEND_SCHEMA_VERIFICATION.sql` (confirm `6/6 ok=true`)

## Step 3 — Supabase Auth & Edge Function Secrets (Never Commit Values)
1. Enable **Leaked Password Protection** in Staging Auth Dashboard (fixes Advisor WARN `auth_leaked_password_protection`).
2. Verify Staging Edge Function secrets are set (names only — never print values):
   - `ALLOWED_ORIGINS` (exact Vercel Preview + `http://localhost:5173`, **no `*`**)
   - `PUBLIC_SITE_URL`, `ADMIN_SITE_URL`
   - `BACKUP_ENCRYPTION_KEY` (`>= 32` random bytes for HKDF-SHA256 AES-256-GCM v2)
   - `APPROVED_SMTP_HOSTS` + `ENFORCE_SMTP_ALLOWLIST=true` (when testing live SMTP)
   - Keep `RAZORPAY_*` and `WHATSAPP_*` **OFF / disabled** until separate vendor QA approval.

## Step 4 — Deploy Staging Edge Functions & Vercel Preview (Separate Approval)
1. Deploy updated `admin-secure-ops`, `payment-gateway`, and `whatsapp-messaging` to **Staging (`uygidabjpzbcmmgwnrku`) only**.
2. Push reviewed branch (excluding `.claude/`, `CLAUDE.md`, `docs/seo/`, `docs/digital-growth/`) to trigger **Vercel Preview** (confirms `VERCEL_ENV=preview → vite build --mode staging`).
3. Confirm `scripts/health_probe.mjs` passes all HTTP security header checks against the Preview URL (`Referrer-Policy: no-referrer` on `/review` & `/trek-lead`).

## Step 5 — Execute Staging QA Plan
- Follow every scenario in [41_STAGING_QA_AND_ACCEPTANCE_PLAN.md](./41_STAGING_QA_AND_ACCEPTANCE_PLAN.md).
- Verify rollback scripts (`104R`–`109R`) remain available; if any step fails unexpectedly, stop and escalate before retrying.
