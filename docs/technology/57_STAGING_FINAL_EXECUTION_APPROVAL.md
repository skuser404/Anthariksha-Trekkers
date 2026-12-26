# 57 — Staging Final Execution Approval Package

**Date:** `2026-12-23` (`2026-12-22T19:46:05Z` UTC live read-only fingerprint)
**Target Project (STAGING ONLY):** `uygidabjpzbcmmgwnrku` (`Anthariksha Trekkers Staging`, PG `17.12.0.002`, `ap-southeast-2`, `ACTIVE_HEALTHY`, locally linked)
**Production (DO NOT TOUCH):** `nyeuhreixmpajemmhhwb` (PG `17.11.0.003`, shared DB w/ 7 other-app marker tables)

> [!IMPORTANT]
> **Status: `BLOCKED` awaiting explicit owner approval for hosted Staging mutations.**
> Zero hosted SQL statements, Edge Function deployments, or Auth Dashboard changes were executed in Phase 5. Every migration below now carries an explicit 7-marker Production abort gate (including `102A`, upgraded in Phase 5) and parses cleanly under PostgreSQL `17.8.0`.

## Live Staging Pre-Execution State
- `tables_total`: **`164`** · `tables_rls`: **`164`** (`100%` RLS)
- Row counts (minimal blast radius): `coupons=3`, `testimonials=1`, `bookings=0`, `refunds=0`, `communication_consent_events=0`, `certificate_batches=0`, `group_communication_campaigns=0`.
- `s102a_has_chr0`: **`true`** (**active runtime bug on live Staging**)
- `step68_7arg_exists`: **`true`** · `draft106_6arg_exists`: **`false`** · `whatsapp_consents_exists`: **`false`**
- Live Edge Functions: `admin-secure-ops` (`v2`, `verify_jwt: true`, `ACTIVE`). `payment-gateway` and `whatsapp-messaging` NOT yet deployed.

## Exact Proposed Actions Requiring Explicit Owner Approval

### A. Hosted Staging SQL Sequence (`uygidabjpzbcmmgwnrku` only)
1. `102A_FIX_CHR0_RUNTIME_BUG.sql` → `102V_OPS_EVIDENCE_STORAGE_HARDENING_VERIFICATION.sql`
2. `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql` → `104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql`
3. `105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql` → `105V_CERTIFICATE_BATCH_LOCKDOWN_VERIFICATION.sql`
4. `106_VARIANT_ENQUIRY_CONTACT_CONSENT.sql` *(reconciled)* → `106V_VARIANT_ENQUIRY_CONTACT_CONSENT_VERIFICATION.sql`
5. `107_SECURITY_ADVISOR_HARDENING.sql` → `107V_SECURITY_ADVISOR_HARDENING_VERIFICATION.sql`
6. `108_COUPON_DIAGNOSTICS_AND_GUARDS.sql` → `108V_COUPON_DIAGNOSTICS_VERIFICATION.sql`
7. `109_PHASE2_BACKEND_SCHEMA_FIXES.sql` → `109V_PHASE2_BACKEND_SCHEMA_VERIFICATION.sql`

### B. Hosted Staging Edge Function Deployments (Keep Sending/Payments `OFF`)
```powershell
npx.cmd supabase functions deploy admin-secure-ops --project-ref uygidabjpzbcmmgwnrku
npx.cmd supabase functions deploy payment-gateway --project-ref uygidabjpzbcmmgwnrku --no-verify-jwt
npx.cmd supabase functions deploy whatsapp-messaging --project-ref uygidabjpzbcmmgwnrku --no-verify-jwt
```

### C. Hosted Staging Auth Dashboard Setting
- Enable **Leaked Password Protection** (`Authentication → Attack Protection`) on Staging `uygidabjpzbcmmgwnrku`.
