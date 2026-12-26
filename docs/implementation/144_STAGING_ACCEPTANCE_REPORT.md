# 144 — Staging Acceptance Report

**Date:** 2026-12-25 (IST)  
**Target Staging Supabase Project:** `uygidabjpzbcmmgwnrku`  
**Hosted SQL Executed by Agent:** **NONE** (strictly owner-gated)

## 1. Local Isolated Verification (Completed)
- **Step `112_` (Booking Lifecycle, Late-Capture, Cancellation Idempotency, `SEC-O1` MFA, Single-Use Lead Tokens):** PGlite `sim_112_lifecycle.mjs` **`13/13 PASS`**, PG 17.8 parse `0` errors.
- **Step `113_` (Finance, Expenses, Profitability, Permits, Executive KPIs, Notification Jobs):** PGlite `sim_113_phase3b.mjs` **`9/9 PASS`**, PG 17.8 parse `0` errors.
- **Step `114_` (Skandagiri `Coming Soon` Lockdown & Review Approval Diagnostics):** PGlite `sim_114_reviews_skandagiri.mjs` **`5/5 PASS`**, PG 17.8 parse `3/3` (`0` errors).
- **Local Chrome E2E (`scripts/e2e/e2e_routes_sweep.mjs`):** **`21/21 PASS`, `fail=0`, `pageErrors=0`**.

## 2. Hosted Staging Gates (Owner-Gated — **EXTERNAL BLOCKED**)
1. **PITR & Backup Confirmation:** Record active recovery timestamp on `uygidabjpzbcmmgwnrku` before any DDL.
2. **Pre-requisite MFA (`SEC-O1`):** Enroll MFA (`aal2`) on Staging `operations_manager` Trek Lead accounts before applying Step `112`.
3. **Sequential Migration Run (`uygidabjpzbcmmgwnrku` only):**
   - `102A → 102V`, `104 → 104V`, `105 → 105V`, `106 → 106V`, `107 → 107V`, `108 → 108V`, `109 → 109V`, `110 → 110V`, `111 → 111V`, `112 → 112V`, `113 → 113V`, `114 → 114V`.
   - Every script carries a 7-marker Production abort gate refusing `nyeuhreixmpajemmhhwb`.
4. **Edge Function Redeploy:** Deploy `admin-secure-ops` (`SEC-O2`, `SEC-O7`, `SEC-O8`, CORS `ALLOWED_ORIGINS`, `APPROVED_SMTP_HOSTS`) and `payment-gateway` to Staging.
5. **Authenticated Live Acceptance Checklist (after Vercel `C-2` + SQL + Edge redeploy):**
   - Google OAuth sign-in & email login + session persistence
   - Standard trek booking (`With Transport`) + unconfigured `Without Transport` block
   - Skandagiri booking & `svc_payment_prepare_order` refusal (`trek_not_bookable`)
   - Customer review submit → admin approve (without & with `reviews.publish`) → cross-tab live public display → unpublish/soft-delete hide
   - Cancellation/refund email uses DB-backed amounts (`SEC-O7`)
   - `ops-evidence` storage access isolation across Lead A / Lead B / Customer / Admin
   - Razorpay **test-mode** webhook signature & late-capture verification

**Live Staging Acceptance Verdict:** **NOT YET RUN (EXTERNAL BLOCKED)** — never treated as passed until executed on the deployed Preview + Staging DB.
